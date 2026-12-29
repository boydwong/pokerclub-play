// P13d 高額百家樂桌、高額 21 點桌（主店娛樂段下排）的規則：開放條件、來客、每局真實輸贏、準備金上限、統計、存檔清洗
// 規格：docs/企劃/9_左側擴建.md 第 93 節（每注、準備金以 93-13 為準）；數字全部在 CONFIG_LEFT.highStakes（js/config.js）
// 放在 S.hs = { hbj: 桌 | null, hbac: 桌 | null, nextId }（不在 S.casino 的四張普通桌裡）：
//   普通娛樂桌的 KINDS、離線、荷官、踢館 look 旗標、保險箱全部不受影響（企劃 93-8）
// 跟普通娛樂桌不一樣的地方：
//   - 照真實輸贏（波動 1.0）；每局全桌一起抽「照常／加碼 ×3／梭哈 ×10」；高額百家樂全桌押同一門
//   - 每局全桌總下注 ≤ 現金 × 5%（準備金上限）；現金連最小一注都不夠 → 大戶不上桌
//   - 離線打烊：離線收益不算、背景快轉時也不開局；回來時桌上沒有客人
//   - 累計總收入、M 只加期望值；店大輸時熱度 +2（每桌 3 分鐘最多一次）
// 畫面：場景 js/hipx.js＋js/scene.js（hiView、hiTags、hiFx）；面板 js/hiui.js
// 會發出的 Bus 事件：hiOpen {k}、hiAllin {k}、hiRound {k, amt, R, E, big('win'|'lose'|null), heat, allin}、hiBuy {k}
const HiCasino = (() => {
  const C = () => CONFIG_LEFT.highStakes;
  const KEYS = ['hbj', 'hbac'];
  const isKey = k => KEYS.includes(k);
  const st = () => Game.S;
  const on = () => typeof CONFIG_LEFT !== 'undefined' && !!CONFIG_LEFT.enabled && !!CONFIG_LEFT.highStakes
    && typeof Casino !== 'undefined' && Casino.on() && typeof Left !== 'undefined' && Left.on();
  const cfgOf = k => k === 'hbj' ? C().hiBj : C().hiBac;
  const rand = (a, b) => a + Math.random() * (b - a);
  const RING = 60;   // 輸贏紀錄：最近 60 分鐘，每分鐘一格

  // ================= 資料 =================
  // hallShown：VIP 高額廳剪綵演過了沒（P13g，企劃 96-9）；hallHint：剪綵後那則提示等著出
  function newState() { return { hbj: null, hbac: null, nextId: 1, hallShown: false, hallHint: false }; }
  function newTable(k) {
    return {
      kind: k,
      betLv: 1,          // 下注上限等級（1～10）
      guests: [],        // 在座大戶 {id, typeId, seed, seat, stay}
      timer: 0, rolled: false,
      raise: 1,          // 這局的豪賭倍率（1／3／10）
      pick: 'B',         // 高額百家樂：這局全桌押哪一門
      rounds: 0, win: 0, lose: 0, push: 0,
      pl: new Array(RING).fill(0), plMin: null,   // 每分鐘店實際輸贏（環形）
      ev: 0,             // 累計期望值收入
      maxWin: 0, maxLoss: 0,                      // 開桌以來單局最大贏／輸
      day: null, dayWin: 0, dayLoss: 0,           // 今天（每日 05:00 換日）單局最大贏／輸
      bigWin: 0, bigLoss: 0, bigHeat: 0, lastHeatAt: -1e9,
    };
  }
  const X = () => { const s = st(); if (!s.hs || typeof s.hs !== 'object') s.hs = newState(); return s.hs; };
  const T = k => (on() && st() && isKey(k) ? X()[k] : null);
  const isOpen = k => !!T(k);
  const list = () => KEYS.map(T).filter(Boolean);

  // ================= 開放條件、價格 =================
  // 左側擴建一期完成 且 對應的一般桌下注上限升滿（Lv30）
  const normalOf = k => k === 'hbj' ? 'bj' : 'bac';
  const needLv = k => k === 'hbj' ? C().hiBj.needBjBetLv : C().hiBac.needBacBetLv;
  const wingOk = () => on() && !!st() && Left.phase() >= 1;
  const normalLv = k => (Casino.isOpen(normalOf(k)) ? Casino.T(normalOf(k)).betLv : 0);
  // P13g（企劃 96-4）：再加「名氣段位 6（VIP 高額廳開張）」；P4 關掉時不看段位
  const needFame = () => C().needFameLv || 0;
  const fameOk = () => !Game.p4On() || (st().fameTierLv || 1) >= needFame();
  const unlocked = k => isKey(k) && wingOk() && fameOk() && normalLv(k) >= needLv(k);
  const canOpen = k => isKey(k) && !isOpen(k) && unlocked(k);
  const openCost = k => Price.of(cfgOf(k).costU);
  function openTable(k) {
    if (!canOpen(k)) return false;
    if (!Game.spend(openCost(k))) return false;
    X()[k] = newTable(k);
    const c = st().casino;
    if (c && c.lifeAt == null) c.lifeAt = st().lifetimeEarned;
    Bus.emit('hiOpen', { k });
    return true;
  }

  // ================= 下注 =================
  const B = () => C().betLevel;
  const betMult = lv => 1 + B().step * (lv - 1);
  const avgRaise = () => C().raise.reduce((a, r) => a + r.p * r.m, 0);
  // 一位客人的標準每注 ＝ 店規模大盲 × 400 × 下注上限倍率（不含豪賭）
  const baseBet = (k, lv) => Casino.storeBB() * C().perSeatBB * betMult(lv == null ? (T(k) ? T(k).betLv : 1) : lv);
  // P13e：有黑桃夫人／方塊先生的桌照他們的準備金上限（黑桃 5% 照舊、方塊 8%）；不給 k＝一般 5%
  const suitMods = k => (k && typeof Suits !== "undefined" ? Suits.tableMods(k) : null);
  const capRate = k => { const m = suitMods(k); return m && m.capOfCash ? m.capOfCash : C().maxBetOfCash; };
  const capBet = k => Math.max(0, st().coins) * capRate(k);            // 每局全桌最多下注
  const minBet = k => baseBet(k) * C().minBetFrac;
  const reserveOk = k => capBet(k) >= minBet(k);
  const needCash = k => minBet(k) / C().maxBetOfCash;                          // 現金至少要多少才有大戶上桌
  const pcost = () => (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);
  const betCost = (k, fromLv) => Casino.topBase() * B().costFactor * Math.pow(B().costGrowth, fromLv - 1) * pcost();
  // P13g（企劃 97-4）：下注上限最多到幾級：店內最高 VIP 桌（以下）→ Lv6、頂級 VIP → Lv10；舊存檔超過的保留
  function betCap() {
    const M = C().betCapByTopTier;
    if (!M) return B().max;
    const top = Casino.topTier().id;
    let cap = 0;
    Object.keys(M).map(Number).sort((a, b) => a - b).forEach((tr, i) => { if (i === 0 || top >= tr) cap = M[tr]; });
    return Math.min(B().max, cap || B().max);
  }
  function buyBet(k) {
    const t = T(k);
    if (!t || t.betLv >= B().max || t.betLv >= betCap()) return false;
    if (!Game.spendUp(betCost(k, t.betLv))) return false;
    t.betLv++;
    Bus.emit('hiBuy', { k });
    return true;
  }
  const roundSec = k => cfgOf(k).roundSec;

  // ================= 來客（只有大戶）=================
  function pickType() {
    if (!Game.p4On() || typeof CONFIG_P4 === 'undefined') return null;
    const G = C().guests, s = st();
    const all = CONFIG_P4.guests.types.filter(ty => G[ty.id]);
    const ok = all.filter(ty => ty.fameLv <= s.fameTierLv);
    const L0 = ok.length ? ok : all;
    const draw = L => {
      if (!L.length) return null;
      const sum = L.reduce((a, ty) => a + G[ty.id], 0);
      let r = Math.random() * sum;
      for (const ty of L) { r -= G[ty.id]; if (r < 0) return ty.id; }
      return L[L.length - 1].id;
    };
    const id = draw(L0);
    // 全店唯一（老闆 12/18；高額廳沒有路人）：抽到已在店裡的 → 改抽別種不在店裡的大戶（照原權重）；
    // 全都在店裡 → 無名大戶 'anon:id'（數值照原大戶、沒有名字，Thor 退回 1）
    if (!id || typeof Npc === 'undefined' || !Npc.uniqOn()) return id;
    const inside = Npc.inClub();
    if (!inside.has(id)) return id;
    return draw(L0.filter(ty => !inside.has(ty.id))) || Npc.anonId(id) || id;
  }
  function seatGuest(k, typeId) {
    const t = T(k);
    if (!t) return null;
    const used = new Set(t.guests.map(g => g.seat));
    const free = []; for (let i = 0; i < C().seats; i++) if (!used.has(i)) free.push(i);
    if (!free.length) return null;
    const x = X();
    const g = { id: x.nextId++, typeId, seed: Math.floor(Math.random() * 1e9), seat: free[Math.floor(Math.random() * free.length)], stay: rand(C().stayMinSec, C().stayMaxSec) };
    t.guests.push(g);
    if (typeId && Game.p4On() && typeof P4 !== 'undefined') P4.seeType(typeId, 1, null, null);   // 圖鑑：坐高額桌也算來過
    return g;
  }

  // ================= 每局 =================
  // P13e 方塊先生那桌：梭哈機率 2% → 6%（多出來的從「照常」扣）
  function raiseTable(k) {
    const m = suitMods(k), R = C().raise;
    if (!m || m.allin == null) return R;
    const base = R.find(x => x.m >= 10), d = m.allin - (base ? base.p : 0);
    return R.map(x => x.m >= 10 ? Object.assign({}, x, { p: m.allin }) : x.m === 1 ? Object.assign({}, x, { p: Math.max(0, x.p - d) }) : x);
  }
  function drawRaise(k) {
    const R = raiseTable(k);
    let r = Math.random();
    for (const x of R) { r -= x.p; if (r < 0) return x.m; }
    return R[0].m;
  }
  // 這局開始：抽豪賭倍率、高額百家樂全桌押哪一門
  function startRound(k, t) {
    t.raise = drawRaise(k);
    t.pick = Math.random() < C().hiBac.pickBanker ? 'B' : 'P';
    t._last = null;
    if (t.raise >= 10) Bus.emit('hiAllin', { k });
  }
  // 一局的真實輸贏 R（店的角度）、期望值 E；bet＝每位客人這局的注（已經被準備金上限壓過）
  function rollBJ(t, bet) {
    const F = CONFIG_CASINO.blackjack;
    let R = 0, E = 0;
    const res = {};
    t.guests.forEach(g => {
      let r = Math.random(), o = F.outcomes[F.outcomes.length - 1];
      for (const x of F.outcomes) { r -= x.p; if (r < 0) { o = x; break; } }
      R += o.v * bet; E += bet * C().hiBj.edge;
      res[g.seat] = o.key;
    });
    return { R, E, view: { res } };
  }
  function rollBac(t, bet) {
    const P = CONFIG_CASINO.baccarat.result, pays = C().hiBac.bankerWinPays;
    const r0 = Math.random();
    const result = r0 < P.banker ? 'B' : r0 < P.banker + P.player ? 'P' : 'T';
    const n = t.guests.length, pick = t.pick;
    let R = 0, E = 0;
    if (pick === 'B') { R = (result === 'B' ? -pays : result === 'P' ? 1 : 0) * bet * n; E = (P.player - P.banker * pays) * bet * n; }
    else { R = (result === 'P' ? -1 : result === 'B' ? 1 : 0) * bet * n; E = (P.banker - P.player) * bet * n; }
    return { R, E, view: { result, pick } };
  }
  let forceNext = null;   // 除錯／測試：{k, R}（下一局真實輸贏指定成 R）
  function settle(k) {
    const t = T(k), s = st();
    if (!t || !t.guests.length) return null;
    const n = t.guests.length;
    const sm = suitMods(k);
    const want = baseBet(k) * t.raise * (sm ? sm.betMult : 1);   // P13e 黑桃夫人那桌每注 ×2、方塊先生那桌 ×3
    const cap = capBet(k);
    const bet = want * n > cap ? cap / n : want;              // 準備金上限：全桌總下注 ≤ 現金 × 5%（豪賭也一樣被壓）
    const out = k === 'hbj' ? rollBJ(t, bet) : rollBac(t, bet);
    if (forceNext && forceNext.k === k) { out.R = forceNext.R; forceNext = null; }
    const amt = Math.round(out.E + C().swing * (out.R - out.E));
    s.coins = Math.max(CONFIG_CASINO.maxCoinsFloor, s.coins + amt);
    s.lifetimeEarned += out.E;                                 // 累計總收入只加期望值
    if (typeof Sim !== 'undefined' && Sim.logEV) Sim.logEV(out.E);
    if (s.casino) s.casino.ev = (s.casino.ev || 0) + out.E;    // 店務面板「收入來源」：娛樂桌（期望值）
    t.ev += out.E;
    record(t, amt, out.R);
    // 大輸／大贏：單局輸贏 ≥ 平均一局總下注 × 3（平均＝在座人數 × 標準每注 × 平均豪賭倍率，同樣受準備金壓）
    const avgRound = Math.min(n * baseBet(k) * avgRaise() * (sm ? sm.betMult : 1), cap);
    const th = C().bigSwingVsAvgRound * avgRound;
    let big = null, heat = 0;
    if (amt < 0 && -amt >= th) {
      big = 'lose'; t.bigLoss++;
      if (s.clubAgeSec - t.lastHeatAt >= C().bigLossCooldownSec) {
        heat = C().bigLossHeat; t.lastHeatAt = s.clubAgeSec; t.bigHeat += heat;
        if (Game.p4On() && typeof P4 !== 'undefined') P4.addHeat(heat, 'casino'); else Game.addHeat(heat, 'casino');
      }
      s.flags.hiBigLoss = true;
    } else if (amt > 0 && amt >= th) { big = 'win'; t.bigWin++; }
    t._last = Object.assign({ house: big, amt, heat, allin: t.raise >= 10 }, out.view);
    Bus.emit('hiRound', { k, amt, R: out.R, E: out.E, big, heat, allin: t.raise >= 10, bet, n });
    return { amt, R: out.R, E: out.E, big, heat, bet, n, cap };
  }

  // ================= 統計 =================
  const curMin = () => Math.floor(st().clubAgeSec / 60);
  const today = () => (typeof Social !== 'undefined' && Social.dayKey ? Social.dayKey() : new Date().toDateString());
  function advance(t, m) {
    if (t.plMin == null || m - t.plMin >= RING || m < t.plMin) { t.pl.fill(0); t.plMin = m; return; }
    while (t.plMin < m) { t.plMin++; t.pl[t.plMin % RING] = 0; }
  }
  function record(t, amt, R) {
    const m = curMin();
    advance(t, m);
    t.pl[m % RING] += amt;
    if (R < 0) t.lose++; else if (R > 0) t.win++; else t.push++;
    t.rounds++;
    if (amt > t.maxWin) t.maxWin = amt;
    if (-amt > t.maxLoss) t.maxLoss = -amt;
    const d = today();
    if (t.day !== d) { t.day = d; t.dayWin = 0; t.dayLoss = 0; }
    if (amt > t.dayWin) t.dayWin = amt;
    if (-amt > t.dayLoss) t.dayLoss = -amt;
    sessAt();
    t._sess = (t._sess || 0) + amt;          // 本次上線（不存檔）
  }
  // 本次上線從俱樂部第幾秒算起（不存檔：讀檔清洗會丟掉 → 重開遊戲、換成雲端存檔都重新起算；離線結算回來也重新起算）
  function sessAt() { const x = X(); if (x._sessAt == null) x._sessAt = st().clubAgeSec; return x._sessAt; }
  // 面板用：h1＝最近 1 小時盈虧，一定等於 line 的最後一點；sess＝本次上線盈虧、sessSec＝本次上線幾秒
  // { sess, sessSec, h1, line[61]（1 小時前→現在的累計盈虧）, dayWin, dayLoss, bigLoss, bigHeat }
  function stats(k) {
    const t = T(k), m = curMin();
    advance(t, m);
    const line = [0]; let acc = 0;
    for (let j = RING - 1; j >= 0; j--) { const mm = m - j; acc += (mm >= 0 && t.plMin - mm < RING) ? t.pl[mm % RING] : 0; line.push(acc); }
    const d = today();
    return { sess: t._sess || 0, sessSec: Math.max(0, st().clubAgeSec - sessAt()), h1: acc, line, dayWin: t.day === d ? t.dayWin : 0, dayLoss: t.day === d ? t.dayLoss : 0, bigLoss: t.bigLoss, bigWin: t.bigWin, bigHeat: t.bigHeat, rounds: t.rounds };
  }

  // ================= 每一步（Sim.step 最後呼叫；背景快轉＝離線，打烊）=================
  function tick(dt) {
    if (!on() || !st()) return;
    if (typeof Sim !== 'undefined' && Sim.backgroundFF) return;
    sessAt();
    KEYS.forEach(k => {
      const t = T(k);
      if (!t) return;
      if (t.guests.length < C().seats && reserveOk(k) && Math.random() < C().arrivalPerMin / 60 * dt) seatGuest(k, pickType());
      t.guests.forEach(g => { g.stay -= dt; });
      if (!t.guests.length && t.timer === 0) return;
      if (t.timer === 0) startRound(k, t);
      t.timer += dt;
      const rs = roundSec(k);
      if (!t.rolled && t.timer >= rs * CONFIG_CASINO.proto.resultAt) { t.rolled = true; settle(k); }
      if (t.timer >= rs) {
        t.timer = 0; t.rolled = false; t.raise = 1;
        // 停留時間到、或準備金不足（大戶不玩了）：打完這局就走
        const ok = reserveOk(k);
        t.guests = t.guests.filter(g => g.stay > 0 && ok);
      }
    });
  }
  // 離線回來：高額桌打烊過，桌上沒有客人、這局重來；算新的一次上線（累計與起算時間歸零）
  function afterOffline() {
    if (!on() || !st()) return;
    list().forEach(t => { t.guests = []; t.timer = 0; t.rolled = false; t.raise = 1; t._last = null; t._sess = 0; });
    X()._sessAt = st().clubAgeSec;
  }

  // ================= 存檔清洗（只看傳進來的 d、s，不能碰 Game.S：冷啟動讀檔時它還是 null）=================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  function sanitizeTable(d, k) {
    const t = newTable(k);
    t.betLv = int(d.betLv, 1, 1, CONFIG_LEFT.highStakes.betLevel.max);
    const ids = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : [];
    const used = new Set(), H = CONFIG_LEFT.highStakes;
    t.guests = (Array.isArray(d.guests) ? d.guests : []).filter(g => g && typeof g === "object" && !g.suit).map(g => {   // P13e 花色人物不存檔（讀檔一律離開）
      const seat = Number.isInteger(g.seat) ? g.seat : -1;
      if (seat < 0 || seat >= H.seats || used.has(seat)) return null;   // 5 座以外的座位丟掉
      used.add(seat);
      return { id: int(g.id, 0, 0), typeId: ids.includes(g.typeId) || (typeof Npc !== 'undefined' && Npc.isAnon(g.typeId) && Npc.okId(g.typeId)) ? g.typeId : null, seed: int(g.seed, 1, 0), seat, stay: num(g.stay, H.stayMinSec, -1, H.stayMaxSec * 10) };
    }).filter(Boolean);
    const rs = k === 'hbj' ? H.hiBj.roundSec : H.hiBac.roundSec;
    t.timer = num(d.timer, 0, 0, rs);
    t.rolled = d.rolled === true;
    t.raise = [1, 3, 10].includes(d.raise) ? d.raise : 1;
    t.pick = d.pick === 'P' ? 'P' : 'B';
    ['rounds', 'win', 'lose', 'push', 'bigWin', 'bigLoss', 'bigHeat'].forEach(f => { t[f] = int(d[f], 0, 0, 1e12); });
    const src = Array.isArray(d.pl) ? d.pl : [];
    t.pl = new Array(RING).fill(0).map((_, i) => num(src[i], 0, -1e18, 1e18));
    t.plMin = Number.isFinite(d.plMin) ? int(d.plMin, null, 0) : null;
    t.ev = num(d.ev, 0, 0);
    t.maxWin = num(d.maxWin, 0, 0); t.maxLoss = num(d.maxLoss, 0, 0);
    t.day = typeof d.day === 'string' ? d.day.slice(0, 20) : null;
    t.dayWin = num(d.dayWin, 0, 0); t.dayLoss = num(d.dayLoss, 0, 0);
    t.lastHeatAt = num(d.lastHeatAt, -1e9);
    return t;
  }
  function sanitize(d, s) {
    const x = newState();
    const src = d && d.hs && typeof d.hs === 'object' ? d.hs : null;
    // 一期沒蓋（存檔裡 left.phase < 1）的存檔不會有高額桌
    const wing = !!(d && d.left && typeof d.left === 'object' && (d.left.phase === 1 || d.left.phase === 2));
    if (src && wing) KEYS.forEach(k => { if (src[k] && typeof src[k] === 'object') x[k] = sanitizeTable(src[k], k); });
    const maxId = KEYS.reduce((m, k) => (x[k] ? x[k].guests.reduce((a, g) => Math.max(a, g.id), m) : m), 0);
    x.nextId = Math.max(src ? int(src.nextId, 1, 1) : 1, maxId + 1);
    // P13g：剪綵只演一次。內部測試存檔照舊條件已經開了高額桌 → 桌子保留、當作已演過（老闆決定，企劃 96-9）
    x.hallShown = !!(src && src.hallShown === true) || KEYS.some(k => !!x[k]);
    x.hallHint = !!(src && src.hallHint === true);
    s.hs = x;
  }

  const debug = {
    forceR(k, R) { forceNext = { k, R }; },
    fill(k, n) { for (let i = 0; i < n; i++) seatGuest(k, pickType()); },
    // 直接打完一局（不管計時）：回傳 settle 的結果
    round(k) { const t = T(k); if (!t || !t.guests.length) return null; startRound(k, t); t.rolled = true; const r = settle(k); t.timer = 0; t.rolled = false; return r; },
  };

  return {
    KEYS, isKey, on, cfgOf, newState, T, isOpen, list, unlocked, canOpen, openCost, openTable, normalOf, needLv, normalLv, needFame, fameOk, betCap,
    betMult, baseBet, capBet, capRate, raiseTable, minBet, reserveOk, needCash, betCost, buyBet, roundSec, avgRaise,
    pickType, seatGuest, settle, stats, tick, afterOffline, sanitize, debug,
  };
})();
