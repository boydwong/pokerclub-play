// 娛樂桌區（21 點、百家樂；P13b 加三公 sg、妞妞 nn，桌子畫在左欄娛樂段）的規則：開放條件、來客、每局輸贏、統計、離線收益、購買、存檔清洗
// 規格：docs/企劃/4_娛樂桌.md 第 27～35 節；數字全部在 CONFIG_CASINO（js/config.js）
// 三公、妞妞：docs/企劃/9_左側擴建.md 第 83～85 節；數字在 CONFIG_LEFT.sangong／niuniu；比牌規則在 js/sgnn.js
// 畫面：場景在 js/casinopx.js＋js/scene.js，面板在 js/casinoui.js
// 會發出的 Bus 事件：casinoRound {kind, amt, R, E, label, bigWin, heat}、casinoOpen {kind}、casinoBuy {kind, what}
const Casino = (() => {
  const C = () => CONFIG_CASINO;
  const st = () => Game.S;
  const on = () => typeof CONFIG_CASINO !== 'undefined' && !!CONFIG_CASINO.enabled;
  const KINDS = ['bj', 'bac', 'sg', 'nn'];
  const LEFT_KINDS = ['sg', 'nn'];                 // P13b：左欄娛樂段的兩張（開放跟著左側擴建一期）
  const isKind = k => KINDS.includes(k);
  const isLeft = k => LEFT_KINDS.includes(k);
  const cfg = k => k === 'bj' ? C().blackjack : k === 'bac' ? C().baccarat : k === 'sg' ? CONFIG_LEFT.sangong : CONFIG_LEFT.niuniu;
  const leftOn = () => typeof Left !== 'undefined' && Left.on() && typeof CONFIG_LEFT !== 'undefined';
  const rand = (a, b) => a + Math.random() * (b - a);
  const RING = () => C().proto.ringMin;

  // ================= 新資料 =================
  function newTable() {
    const z = () => new Array(RING()).fill(0);
    return {
      open: false,      // 開了沒（付過開桌費）
      betLv: 1,         // 下注上限等級
      side: false,      // 對子邊注買了沒
      guests: [],       // 在座客人 {id, typeId, seed, seat, stay(剩幾秒), habit(下注習慣), pick('B'/'P'，百家樂)}
      timer: 0,         // 這局進行了幾秒
      rolled: false,    // 這局結算過了沒（結算在 resultAt，之後是收注動畫）
      rounds: 0, win: 0, lose: 0, push: 0,   // 累計局數：店贏／店輸／平手（看真實輸贏 R）
      pl: z(), wc: z(), lc: z(), pc: z(),    // 每分鐘一格（環形）：店實際輸贏、店贏局數、店輸局數、平手局數
      plMin: null,      // 環形陣列最新那一格是俱樂部第幾分鐘
      bigWins: 0, bigHeat: 0, lastBigAt: -1e9,   // 客人大贏次數、因此加的熱度、上次客人大贏（俱樂部秒數）
      ev: 0,            // 這張桌累計的期望值收入
      maxWin: 0, maxLoss: 0,                     // 單局店最大贏／最大輸
    };
  }
  function newCasino() {
    return { bj: newTable(), bac: newTable(), sg: newTable(), nn: newTable(), areaShown: false, lossDue: false, ev: 0, lifeAt: null, startMin: null, nextId: 1 };
  }
  const S = () => { const s = st(); if (!s.casino) s.casino = newCasino(); return s.casino; };
  const T = k => S()[k];

  // ================= 開放條件 =================
  const pokerTables = () => st().tables.length;          // 娛樂桌不算在桌數裡（企劃 27）
  const areaNeed = () => C().unlock.areaAtPokerTables;
  const areaOpen = () => on() && (pokerTables() >= areaNeed() || T('bj').open);
  // 百家樂：名氣段位 5（P4 關掉時：第 7 張撲克桌）
  const bacByFame = () => Game.p4On();
  function bacUnlocked() {
    if (!areaOpen()) return false;
    if (T('bac').open) return true;
    return bacByFame() ? st().fameTierLv >= C().unlock.baccaratFameLv : pokerTables() >= C().unlock.baccaratFallbackTables;
  }
  // P13b 三公：左側擴建一期完成；妞妞：一期完成＋任一撲克桌升到頂級 VIP 桌盲注（企劃 79-1）
  const wingDone = () => leftOn() && Left.phase() >= 1;
  const nnTierOk = () => st().tables.some(t => t.tierId >= CONFIG_LEFT.unlock.niuniu.anyTableTier);
  function canOpen(k) {
    if (k === 'bj') return areaOpen();
    if (k === 'bac') return bacUnlocked();
    if (!on() || !isLeft(k) || !wingDone()) return false;
    return k === 'sg' || T('nn').open || nnTierOk();
  }
  const isOpen = k => on() && isKind(k) && !!T(k) && T(k).open;
  const anyOpen = () => KINDS.some(isOpen);

  // ================= 價格與倍率（一律用「店內最高盲注」那一級）=================
  function topTier() {
    const id = st().tables.reduce((m, t) => Math.max(m, t.tierId), 1);
    return CONFIG.tiers[id - 1];
  }
  const topBB = () => topTier().bb;
  // P13d 店規模大盲（企劃 93-13-2）＝ Σ（每張撲克桌大盲 × 牌桌等級倍率）× 0.01，奧馬哈／短牌特殊桌也算；最少 1
  // 娛樂桌每注的基準（取代 topBB）；topBB 本身（咖啡價格、開桌費等）不動
  function storeBB() {
    const F = C().storeBB || { factor: 0.01, includeSpecial: true };
    const s = st();
    if (!s || !Array.isArray(s.tables)) return 1;
    const one = t => { const tr = Game.tierOf(t); return tr ? tr.bb * Game.levelMult(t.tableLevel || 1) : 0; };
    let sum = s.tables.reduce((a, t) => a + one(t), 0);
    if (F.includeSpecial && typeof XPoker !== 'undefined' && XPoker.list) sum += XPoker.list().reduce((a, t) => a + one(t), 0);
    return Math.max(1, sum * F.factor);
  }
  const topBase = () => topTier().levelBase;
  const pcost = () => (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);   // P10a 省錢日
  // 開桌費：21 點、百家樂＝levelBase 倍數；三公、妞妞＝U 的倍數（企劃 79-2：一次性費用一律用 U；同左側擴建，不受省錢日影響）
  const openCost = k => isLeft(k) ? Price.of(cfg(k).costU) : topBase() * cfg(k).openCostLevelBase * pcost();
  // 下注上限倍率 =(1 + 0.10 ×(等級 − 1))× 1.5^(達到的里程碑數)
  function betMult(lv) {
    const B = C().betLevel;
    const ms = B.milestones.filter(m => lv >= m).length;
    return (1 + B.step * (lv - 1)) * Math.pow(B.milestoneMult, ms);
  }
  const nextBetMilestone = lv => C().betLevel.milestones.find(m => m > lv) || null;
  const betCost = (k, fromLv) => topBase() * cfg(k).costFactor * Math.pow(C().betLevel.costGrowth, fromLv - 1) * pcost();
  function betCostN(k, n) { let s = 0; for (let i = 0; i < n; i++) s += betCost(k, T(k).betLv + i); return s; }
  // P13g（企劃 97-4）：下注上限最多到「店內最高盲注等級 × 5」（最多 30）；舊存檔超過的保留、只是不能再升
  const betCap = k => { const B = C().betLevel; return B.capPerTier ? Math.min(B.max, B.capPerTier * topTier().id) : B.max; };
  function betMaxAffordable(k, coins) {
    const t = T(k), max = betCap(k);
    let n = 0, sum = 0;
    while (t.betLv + n < max) { const c = betCost(k, t.betLv + n); if (sum + c > coins) break; sum += c; n++; }
    return { n, cost: sum };
  }
  // 邊注（21 點、百家樂＝對子；三公＝三公邊注；妞妞＝開放翻倍，面板上同一格）
  const sideCfg = k => k === 'nn' ? cfg(k).doubleUnlock : cfg(k).sideBet;
  const sideAtLv = k => k === 'nn' ? cfg(k).doubleUnlock.atBetLv : C().unlock.sideBetAtBetLv;
  const sideCost = k => topBase() * sideCfg(k).costLevelBase * pcost();
  const sideAvailable = k => T(k).betLv >= sideAtLv(k);
  // P9：派了正式荷官 → 每級 ×0.92、快手再快；代班荷官固定 15／20 秒（企劃 31-3）
  const roundSec = k => typeof Dealers !== 'undefined' ? Dealers.casinoRoundSec(k, cfg(k).roundSec) : cfg(k).roundSec;
  // P9 事件 #19：這張娛樂桌下注上限 ×2（30 分）
  const betBuff = k => Game.activeMods().reduce((m, x) => x.casino === k && x.betMult ? m * x.betMult : m, 1);
  // 平均每注（畫面與離線用）：店規模大盲 × betBB × 下注上限倍率 × 平均下注習慣
  const avgBet = (k, lv) => storeBB() * cfg(k).betBB * betMult(lv == null ? T(k).betLv : lv) * cfg(k).avgBetHabit;
  // 平均莊家優勢（每 1 單位主注）
  function avgEdge(k) {
    if (k === 'sg') return T(k).side ? cfg(k).edgeWithSide : cfg(k).edge;
    if (k === 'nn') return T(k).side ? cfg(k).edgeWithDouble : cfg(k).edgeFlat;
    return T(k).side ? C().edgeWithSide[k === 'bj' ? 'blackjack' : 'baccarat'] : cfg(k).edge;
  }
  // 波動倍率：妞妞開放翻倍後 0.25（企劃 84-3）
  const swingOf = k => k === 'nn' && T(k).side ? cfg(k).swingDouble : cfg(k).swing;

  // ================= 來客 =================
  // 娛樂桌來客率（人/分）= 基礎來客 × 熱度倍率 × 口碑倍率 × 時段倍率（× 全店的來客效果）
  const arrivalPerMin = k => cfg(k).arrivalPerMin * Game.heatMult() * Game.fameMult() * Game.slotMult() * Game.modMult('arrivalMult');
  const avgStaySec = k => (cfg(k).stayMinSec + cfg(k).stayMaxSec) / 2;

  // 依權重抽客人種類（只抽已開放的；P4 關掉時都是一般散客）
  // 路人（企劃 13 第 98-2 節）：抽到非大戶、非傳說 → 同樣 69% 改成路人（'npc:底子'；下注習慣同一般客人、不受「只玩某種桌」限制）
  function pickType(k) {
    let id = pickType0(k);
    if (typeof Npc === 'undefined') return id;
    id = Npc.convertId(id);
    // 全店唯一（老闆 12/18）：這位圖鑑角色已經在店裡 →
    //   大戶：改抽另一種不在店裡的大戶（照原權重），全都在店裡 → 無名大戶 'anon:id'（Thor 退回 1）
    //   其他：改成路人；路人關掉時重抽別人，抽不到就照原本
    if (id && !Npc.noName(id) && Npc.uniqOn()) {
      const inside = Npc.inClub();
      if (inside.has(id)) {
        const ty = P4.typeOf(id);
        let alt = null;
        if (ty && ty.whale) alt = pickType0(k, x => x.whale && !inside.has(x.id)) || Npc.anonId(id);
        else {
          alt = pickType0(k, x => !x.whale && !inside.has(x.id));   // 先從不在店裡的非大戶角色重抽
          if (!alt && Npc.on()) alt = Npc.pickSingleId();            // 全都在店裡才轉路人
        }
        if (alt) id = alt;
      }
    }
    return id;
  }
  function pickType0(k, only) {
    if (!Game.p4On() || typeof P4 === 'undefined') return null;
    const s = st(), top = topTier().id, key = { bj: 'w21', bac: 'wBac', sg: 'wSg', nn: 'wNn' }[k];
    const gw = id => Game.activeMods().reduce((m, x) => m * (x.guestWeight && x.guestWeight[id] ? x.guestWeight[id] : 1), 1);
    const list = CONFIG_P4.guests.types.filter(ty => ty.fameLv <= s.fameTierLv && (!ty.minTier || top >= ty.minTier) && C().guests[ty.id] && C().guests[ty.id][key] > 0 && (!only || only(ty)));
    // P9 招財荷官：大戶（科技新貴、陳董、王總、Vivi）來這桌的權重 ×1.3／×1.6／×2
    const lucky = typeof Dealers !== 'undefined' ? Dealers.casinoWhaleMult(k) : 1;
    const big = typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.proto9 ? CONFIG_P5.proto9.bigBettors : ['techie', 'tycoon'];
    const pw = typeof Policy !== 'undefined' ? Policy.mult('whale') : 1;   // P10a 每日方針的大戶出現
    const w = list.map(ty => C().guests[ty.id][key] * gw(ty.id) * (big.includes(ty.id) ? lucky : 1) * (ty.whale ? pw : 1));
    const sum = w.reduce((a, b) => a + b, 0);
    if (!sum) return null;
    let r = Math.random() * sum;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i].id; }
    return list[list.length - 1].id;
  }
  const freeSeats = k => { const used = new Set(T(k).guests.map(g => g.seat)); const out = []; for (let i = 0; i < cfg(k).seats; i++) if (!used.has(i)) out.push(i); return out; };
  // 百家樂：大戶坐遠側（看得到臉，美術規範 12-5）
  const BIG = ['techie', 'tycoon'];
  function seatGuest(k, typeId, quiet) {
    const free = freeSeats(k);
    if (!free.length) return null;               // 坐滿：新客直接離開，不算「因客滿流失」
    let seats = free;
    const bid = typeof Npc !== 'undefined' ? Npc.baseId(typeId) : typeId;   // 無名大戶照原種類查表
    if (k === 'bac' && BIG.includes(bid) && free.some(i => i < 4)) seats = free.filter(i => i < 4);
    const seat = seats[Math.floor(Math.random() * seats.length)];
    const c = S(), t = T(k);
    const g = {
      id: c.nextId++, typeId, seed: Math.floor(Math.random() * 1e9), seat,
      stay: rand(cfg(k).stayMinSec, cfg(k).stayMaxSec),
      habit: bid && C().guests[bid] ? C().guests[bid].betMult : (typeof Npc !== 'undefined' && Npc.isId(typeId) ? CONFIG_NPC.casino.betMult : 1),   // 路人：CONFIG_NPC.casino
      pick: k === 'bac' ? (Math.random() < cfg('bac').pickBanker ? 'B' : 'P') : null,
    };
    // P13b 三公、妞妞：押哪一門閒＝座位（0、1＝閒 1；2、3＝閒 2；4、5＝閒 3）；座位隨機所以門也隨機、整場固定
    // 妞妞開放翻倍後：坐下時 35% 選翻倍（整場固定）
    if (k === 'nn') g.dbl = t.side && Math.random() < cfg('nn').doubleUnlock.pickDouble;
    t.guests.push(g);
    // 圖鑑：坐娛樂桌一樣算「走進店裡」；直播主進門熱度 +2（企劃 30-1）
    if (typeId && Game.p4On() && typeof P4 !== 'undefined') {
      // P9 親切荷官：還沒收錄的客人第一次來，圖鑑多算幾次
      const ex = typeof Dealers !== 'undefined' && !P4.got(typeId) ? Dealers.casinoExtraSight(k) : 0;
      P4.seeType(typeId, 1, null, null);
      if (ex && !P4.got(typeId)) P4.seeType(typeId, ex, null, null);
      const ty = P4.typeOf(typeId);
      if (!quiet && ty && ty.mods.heatOnArrive && Game.heatVisible()) Game.addHeat(ty.mods.heatOnArrive, 'streamer');
    }
    return g;
  }

  // ================= 每局 =================
  // 每位客人下注 = 店規模大盲 × betBB × 下注上限倍率 × 下注習慣 × 隨機 0.5～1.5
  const betOf = (k, g) => storeBB() * cfg(k).betBB * betMult(T(k).betLv) * g.habit * rand(0.5, 1.5) * betBuff(k);
  function rollBJ(k) {
    const F = cfg(k), t = T(k);
    let R = 0, E = 0, sumBet = 0;
    const res = {}, labels = new Set();
    t.guests.forEach(g => {
      const bet = betOf(k, g);
      sumBet += bet;
      let r = Math.random(), o = F.outcomes[F.outcomes.length - 1];
      for (const x of F.outcomes) { r -= x.p; if (r < 0) { o = x; break; } }
      R += o.v * bet;
      E += bet * F.edge * (g.typeId === 'prof' ? F.profEdgeMult : 1);   // 數學教授：他那份優勢減半
      res[g.seat] = o.key;
      if (o.key === 'bj') labels.add('bj');
      if (o.key === 'dbl') labels.add('dbl');
      if (t.side && Math.random() < F.sideBet.chance) {
        const sb = bet * F.sideBet.size;
        const hit = Math.random() < F.sideBet.hitP;
        R += hit ? -F.sideBet.pays * sb : sb;
        E += sb * (1 - F.sideBet.hitP * (F.sideBet.pays + 1));
        if (hit) labels.add('pair');
      }
    });
    const label = labels.has('pair') ? F.sideBet.label : labels.has('bj') ? '黑傑克！' : labels.has('dbl') ? '加倍贏' : '';
    return { R, E, avgBet: sumBet / Math.max(1, t.guests.length), label, view: { res } };
  }
  function rollBac(k) {
    const F = cfg(k), t = T(k), P = F.result;
    const r0 = Math.random();
    const result = r0 < P.banker ? 'B' : r0 < P.banker + P.player ? 'P' : 'T';
    const pair = t.side && Math.random() < F.sideBet.hitP;           // 莊對：全桌共用一次
    const eB = P.player - P.banker * F.bankerWinPays, eP = P.banker - P.player;
    const eT = (1 - P.tie) - P.tie * F.tieBet.pays, ePair = (1 - F.sideBet.hitP) - F.sideBet.hitP * F.sideBet.pays;
    let R = 0, E = 0, sumBet = 0, anyTie = false, anySide = false;
    const tie = [], pick = {};
    t.guests.forEach(g => {
      const bet = betOf(k, g);
      sumBet += bet;
      pick[g.seat] = g.pick;
      if (g.pick === 'B') { R += result === 'B' ? -F.bankerWinPays * bet : result === 'P' ? bet : 0; E += bet * eB; }
      else { R += result === 'P' ? -bet : result === 'B' ? bet : 0; E += bet * eP; }
      if (Math.random() < F.tieBet.chance) {
        const tb = bet * F.tieBet.size;
        R += result === 'T' ? -F.tieBet.pays * tb : tb; E += tb * eT; tie.push(g.seat); anyTie = true;
      }
      if (t.side && Math.random() < F.sideBet.chance) {
        const sb = bet * F.sideBet.size;
        R += pair ? -F.sideBet.pays * sb : sb; E += sb * ePair; anySide = true;
      }
    });
    const label = pair && anySide ? F.sideBet.label : result === 'T' && anyTie ? F.tieBet.label : '';
    return { R, E, avgBet: sumBet / Math.max(1, t.guests.length), label, view: { result, pair: pair && anySide, tie, pick } };
  }

  // P13b 三公：一局真的發 4 手（莊＋閒 1～3），每位客人看自己那一門對莊（企劃 91 實作備註）
  const doorOf = seat => seat >> 1;    // 0～2
  function rollSg(k, rd) {
    const F = cfg(k), t = T(k);
    rd = rd || SgNn.roundSg();
    let R = 0, E = 0, sumBet = 0;
    const S = F.sideBet, eSide = 1 - S.hitP * (S.pays + 1);
    const doors = new Set();
    t.guests.forEach(g => {
      const bet = betOf(k, g), d = doorOf(g.seat);
      sumBet += bet; doors.add(d);
      R += SgNn.houseSg(rd, d, F.winPays) * bet;
      E += bet * F.edge;
      if (t.side && Math.random() < S.chance) {        // 三公邊注：押「自己那一門拿到三公」，中了賠 90 倍
        const sb = bet * S.size;
        R += rd.eP[d].san ? -S.pays * sb : sb;
        E += sb * eSide;
      }
    });
    const sp = [0, 1, 2].find(d => doors.has(d) && rd.eP[d].san);
    const label = sp != null ? S.label : '';
    return { R, E, avgBet: sumBet / Math.max(1, t.guests.length), label, view: viewOf(rd, sp, doors) };
  }
  // P13b 妞妞：一局發 4 手、每手 5 張；平倍／翻倍
  function rollNn(k, rd) {
    const F = cfg(k), t = T(k);
    rd = rd || SgNn.roundNn();
    let R = 0, E = 0, sumBet = 0;
    const doors = new Set();
    t.guests.forEach(g => {
      const bet = betOf(k, g), d = doorOf(g.seat);
      sumBet += bet; doors.add(d);
      R += SgNn.houseNn(rd, d, !!g.dbl, F) * bet;
      E += bet * (g.dbl ? F.edgeDouble : F.edgeFlat);
    });
    // 畫面小字：客人拿五小牛／五花牛／牛牛贏（企劃 84-2）
    const won = [0, 1, 2].filter(d => doors.has(d) && rd.res[d] > 0).sort((a, b) => rd.eP[b].rank - rd.eP[a].rank);
    const e = won.length ? rd.eP[won[0]] : null;
    const label = e && e.rank >= 10 ? e.label + '！' : '';
    return { R, E, avgBet: sumBet / Math.max(1, t.guests.length), label, view: viewOf(rd, label ? won[0] : null, doors) };
  }
  // 畫面用：{ hands: { B, 1, 2, 3 }（每手 { cards, label, group＝湊牛幾張 }）, win: { 1～3: 閒贏 }, special: 開出三公／牛牛的那一門（1～3）}
  function viewOf(rd, sp, doors) {
    const one = (cards, e) => ({ cards: (e.order || [0, 1, 2]).map(i => cards[i]), label: e.label, group: e.group || 0 });
    const hands = { B: one(rd.B, rd.eB) }, win = {};
    [0, 1, 2].forEach(d => { hands[d + 1] = one(rd.P[d], rd.eP[d]); win[d + 1] = rd.res[d] > 0; });
    return { hands, win, special: sp != null ? sp + 1 : null, doors: [...doors].map(d => d + 1) };
  }

  // 結算一局：店實際拿到 = E + 波動倍率 ×(R − E)；金幣最多扣到 0；累計總收入、M 只加 E
  let forceNext = null;   // 除錯／測試：下一局指定真實輸贏 R（數字）
  function settle(k) {
    const t = T(k), s = st(), c = S();
    if (!t.guests.length) return null;
    const out = k === 'bj' ? rollBJ(k) : k === 'bac' ? rollBac(k) : k === 'sg' ? rollSg(k) : rollNn(k);
    if (forceNext && forceNext.k === k) { out.R = forceNext.R; forceNext = null; }
    const pi = typeof Policy !== 'undefined' ? Policy.mult('casinoIncome') : 1;   // P10a 娛樂桌之夜：店的輸贏 ×1.4
    out.E *= pi; out.R *= pi;
    const rp = typeof Repute !== 'undefined' ? Repute.mult() : 1;   // 好口碑（沒有＝1）
    const mt = typeof MtGame !== 'undefined' ? MtGame.mult : 1;     // 今晚主桌（沒有＝1；已經除掉好口碑，兩個乘起來就是相加的結果）
    const amt = Math.round(out.E + swingOf(k) * (out.R - out.E) + out.E * (rp * mt - 1));   // 兩種加成都只多給「平均會賺的那份」，輸的那幾局不會因此輸更多
    out.E *= rp * mt;
    s.coins = Math.max(C().maxCoinsFloor, s.coins + amt);
    s.lifetimeEarned += out.E;
    if (typeof Policy !== 'undefined') Policy.earned(out.E / rp);   // 今日方針「約多賺」的紀錄（和累計總收入一樣只看期望值；不含好口碑那一份）
    if (typeof Sim !== 'undefined' && Sim.logEV) Sim.logEV(out.E);
    c.ev += out.E; t.ev += out.E;
    record(k, amt, out.R);
    // 客人大贏：真實輸贏 R 店輸 ≥ 6 倍平均每注（每張桌 3 分鐘最多一次）
    const B = C().bigWin;
    let bigWin = false, heat = 0;
    if (out.R <= -B.lossVsAvgBet * out.avgBet && s.clubAgeSec - t.lastBigAt >= B.cooldownSec) {
      bigWin = true; heat = typeof Dealers !== 'undefined' && Dealers.casinoFortune(k) ? 2 : B.heat;   // P9 好運荷官：+1 改 +2
      t.lastBigAt = s.clubAgeSec; t.bigWins++; t.bigHeat += heat;
      if (Game.p4On() && typeof P4 !== 'undefined') P4.addHeat(heat, 'casino'); else Game.addHeat(heat, 'casino');
      s.flags.casinoBigWin = true;
    }
    t._last = Object.assign({ bigWin, amt, label: out.label }, out.view);
    Bus.emit('casinoRound', { kind: k, amt, R: out.R, E: out.E, label: out.label, bigWin, heat });
    return { amt, R: out.R, E: out.E, bigWin, label: out.label };
  }

  // ================= 統計（每分鐘一格，最近 60 分鐘）=================
  const curMin = () => Math.floor(st().clubAgeSec / 60);
  function advance(t, m) {
    const N = RING();
    if (t.plMin == null || m - t.plMin >= N || m < t.plMin) {
      ['pl', 'wc', 'lc', 'pc'].forEach(a => t[a].fill(0));   // plMin 壞掉（null）時舊格子不知道是哪一分鐘，也一起清掉
      t.plMin = m; return;
    }
    while (t.plMin < m) { t.plMin++; const i = t.plMin % N; t.pl[i] = 0; t.wc[i] = 0; t.lc[i] = 0; t.pc[i] = 0; }
  }
  function record(k, amt, R) {
    const t = T(k), m = curMin(), c = S();
    const before = t.plMin;
    advance(t, m);
    const i = m % RING();
    t.pl[i] += amt;
    if (R < 0) { t.lc[i]++; t.lose++; } else if (R > 0) { t.wc[i]++; t.win++; } else { t.pc[i]++; t.push++; }
    t.rounds++;
    if (amt > t.maxWin) t.maxWin = amt;
    if (-amt > t.maxLoss) t.maxLoss = -amt;
    sessAt();
    t._sess = (t._sess || 0) + amt;          // 這次上線（不存檔）
    if (c.startMin == null) c.startMin = m;
    // 第一次某段 10 分鐘結算是負的：每過一分鐘檢查一次「剛結束的 10 分鐘」（兩張桌合計）
    if (before != null && before < m && !c.lossDue && !st().seenHints.includes('casinoFirstLoss') && m - c.startMin >= C().proto.barsMin) {
      const sum = KINDS.reduce((a, kk) => a + windowSum(T(kk), C().proto.barsMin, m - 1), 0);
      if (sum < 0) c.lossDue = true;
    }
  }
  // 這次上線從俱樂部第幾秒算起（不存檔；重開遊戲、離線結算回來都重新起算，和高額桌一樣）
  function sessAt() { const c = S(); if (c._sessAt == null) c._sessAt = st().clubAgeSec; return c._sessAt; }
  // 到第 endMin 分鐘（含）為止、最近 mins 分鐘的合計（陣列 a：pl／wc／lc／pc）
  function windowSum(t, mins, endMin, a) {
    if (t.plMin == null) return 0;
    const N = RING(), arr = t[a || 'pl'];
    let s = 0;
    for (let j = 0; j < mins; j++) { const m = endMin - j; if (m > t.plMin || t.plMin - m >= N || m < 0) continue; s += arr[m % N]; }
    return s;
  }
  // 面板用：{ m10, h1, sess, sessSec（這次上線幾秒）, bars[10]（舊→新）, w, l, p }
  function stats(k) {
    const t = T(k), m = curMin(), B = C().proto.barsMin;
    advance(t, m);
    const bars = [];
    for (let j = B - 1; j >= 0; j--) bars.push(windowSum(t, 1, m - j));
    return {
      m10: windowSum(t, B, m), h1: windowSum(t, RING(), m), sess: t._sess || 0, sessSec: Math.max(0, st().clubAgeSec - sessAt()), bars,
      w: windowSum(t, B, m, 'wc'), l: windowSum(t, B, m, 'lc'), p: windowSum(t, B, m, 'pc'),
      bigWins: t.bigWins, bigHeat: t.bigHeat, rounds: t.rounds,
    };
  }

  // ================= 每一步（Sim.step 最後呼叫）=================
  function tick(dt) {
    if (!on()) return;
    sessAt();
    KINDS.forEach(k => {
      const t = T(k);
      if (!t.open) return;
      if (Math.random() < arrivalPerMin(k) / 60 * dt) {
        const tid = pickType(k);
        // P10a 貴賓之夜：一般來客 ×0.85（大戶不受影響，和離線一致）
        const nw = typeof Policy !== 'undefined' ? Policy.mult('nonWhale') : 1;
        const isWhale = !!tid && !!(P4.typeOf(tid) || {}).whale;
        // P13a 休息沙發區：坐滿時新客改坐沙發等位（沒蓋沙發或沙發滿了照舊直接離開）
        if (!(nw < 1 && !isWhale && Math.random() > nw) && !seatGuest(k, tid) && typeof Left !== 'undefined') Left.casinoWait(k, tid);
      }
      const stayRate = 1 / Game.modMult('stayMult');
      t.guests.forEach(g => { g.stay -= dt * stayRate; });
      if (!t.guests.length && t.timer === 0) return;          // 沒客人：荷官等著
      t.timer += dt;
      const rs = roundSec(k);
      if (!t.rolled && t.timer >= rs * C().proto.resultAt) { t.rolled = true; settle(k); }
      if (t.timer >= rs) {
        t.timer = 0; t.rolled = false;
        // 停留時間用完的人，打完這局就走
        const before = t.guests.length;
        t.guests = t.guests.filter(g => g.stay > 0);
        if (before !== t.guests.length) Bus.emit('casinoLeave', { kind: k });
      }
    });
  }

  // ================= 離線（企劃 33：只算平均，不算運氣，不會是負的）=================
  function fillLookup(D, seats) {
    const tbl = C().casinoFill[seats] || C().casinoFill[7];
    if (D <= 0) return 0;
    const last = tbl.length - 1;
    if (D >= last) return tbl[last];
    const i = Math.floor(D), f = D - i;
    return tbl[i] + (tbl[i + 1] - tbl[i]) * f;
  }
  const demandD = (k, heat, slotM, fameM) => cfg(k).arrivalPerMin * (heat / 100) * fameM * slotM * (avgStaySec(k) / 60);
  // 一格（w 分鐘）的離線收入：在座人數 × (60 ÷ 每局秒數) × 平均每注 × 平均莊家優勢
  function offlineMinute(w, heat, slotM, fameM) {
    const out = { bj: 0, bac: 0, sg: 0, nn: 0 };
    if (!on()) return out;
    KINDS.forEach(k => {
      if (!T(k).open) return;
      let n = fillLookup(demandD(k, heat, slotM, fameM), cfg(k).seats);
      if (typeof Left !== 'undefined' && Left.on()) n = Left.offlineCasinoFill(n, cfg(k).seats);   // P13a 沙發等位：在座 ×1.05
      out[k] = n * (60 / roundSec(k)) * avgBet(k) * avgEdge(k) * w * (typeof Policy !== 'undefined' ? Policy.mult('casinoIncome') : 1);
    });
    return out;
  }
  function afterOffline(income) {
    if (!on()) return;
    const c = S();
    KINDS.forEach(k => { const v = income[k] || 0; c.ev += v; T(k).ev += v; T(k)._sess = 0; });
    c._sessAt = st().clubAgeSec;   // 離線回來＝新的一次上線
    repopulate();
  }
  // 離線回來：每張開著的娛樂桌直接擺上對照表人數的客人
  function repopulate() {
    if (!on()) return;
    KINDS.forEach(k => {
      const t = T(k);
      if (!t.open) return;
      const n = Math.min(cfg(k).seats, Math.round(fillLookup(demandD(k, st().heat, Game.slotMult(), Game.fameMult()), cfg(k).seats)));
      t.guests = [];
      for (let i = 0; i < n; i++) { const g = seatGuest(k, pickType(k), true); if (g) g.stay *= Math.random(); }
      t.timer = 0; t.rolled = false;
    });
  }

  // ================= 購買 =================
  function openTable(k) {
    if (!canOpen(k) || T(k).open) return false;
    if (!(isLeft(k) ? Game.spend : Game.spendUp)(openCost(k))) return false;
    const c = S();
    T(k).open = true;
    if (c.lifeAt == null) c.lifeAt = st().lifetimeEarned;
    Bus.emit('casinoOpen', { kind: k });
    return true;
  }
  function buyBet(k, n) {
    const t = T(k), max = betCap(k);   // P13g 這時候的上限
    n = Math.min(n, max - t.betLv);
    if (!t.open || n <= 0) return false;
    if (!Game.spendUp(betCostN(k, n))) return false;
    t.betLv += n;
    Bus.emit('casinoBuy', { kind: k, what: 'bet', n });
    return true;
  }
  function buySide(k) {
    const t = T(k);
    if (!t.open || t.side || !sideAvailable(k)) return false;
    if (!Game.spendUp(sideCost(k))) return false;
    t.side = true;
    Bus.emit('casinoBuy', { kind: k, what: 'side' });
    return true;
  }
  // 娛樂桌佔收入（開張後，用期望值算，不會是負的；P13d 高額桌的期望值也加進 ev）
  function share() {
    const c = S();
    if (c.lifeAt == null) return 0;
    const total = st().lifetimeEarned - c.lifeAt;
    return total > 0 ? Math.max(0, Math.min(1, c.ev / total)) : 0;
  }

  // ================= 存檔清洗：舊存檔沒有 casino → 預設值；壞資料逐欄修成合法值 =================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  function sanitizeTable(d, k) {
    const t = newTable();
    if (!d || typeof d !== 'object') return t;
    const F = cfg(k), N = RING();
    t.open = d.open === true;
    t.betLv = int(d.betLv, 1, 1, C().betLevel.max);
    t.side = d.side === true && t.betLv >= sideAtLv(k);
    const ids = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : [];
    const used = new Set();
    t.guests = (Array.isArray(d.guests) ? d.guests : []).filter(g => g && typeof g === 'object').map(g => {
      const seat = int(g.seat, -1, -1, F.seats - 1);
      if (seat < 0 || used.has(seat)) return null;
      used.add(seat);
      return {
        id: int(g.id, 0, 0), typeId: ids.includes(g.typeId) || (typeof Npc !== 'undefined' && Npc.okId(g.typeId)) ? g.typeId : null, seed: int(g.seed, 1, 0), seat,
        stay: num(g.stay, F.stayMinSec, -1, F.stayMaxSec * 10), habit: num(g.habit, 1, 0.1, 20),
        pick: k === 'bac' ? (g.pick === 'P' ? 'P' : 'B') : null,
        ...(k === 'nn' ? { dbl: g.dbl === true && t.side } : {}),
      };
    }).filter(Boolean);
    if (!t.open) t.guests = [];
    t.timer = num(d.timer, 0, 0, F.roundSec);
    t.rolled = d.rolled === true;
    ['rounds', 'win', 'lose', 'push', 'bigWins', 'bigHeat'].forEach(f => { t[f] = int(d[f], 0, 0, 1e12); });
    ['pl', 'wc', 'lc', 'pc'].forEach(a => {
      const src = Array.isArray(d[a]) ? d[a] : [];
      t[a] = new Array(N).fill(0).map((_, i) => a === 'pl' ? num(src[i], 0, -1e18, 1e18) : int(src[i], 0, 0, 1e6));
    });
    t.plMin = Number.isFinite(d.plMin) ? int(d.plMin, null, 0) : null;
    t.lastBigAt = num(d.lastBigAt, -1e9);
    t.ev = num(d.ev, 0, 0);
    t.maxWin = num(d.maxWin, 0, 0); t.maxLoss = num(d.maxLoss, 0, 0);
    return t;
  }
  function sanitize(d, s) {
    const c = newCasino();
    const src = d && d.casino && typeof d.casino === 'object' ? d.casino : null;
    if (src) {
      c.bj = sanitizeTable(src.bj, 'bj');
      c.bac = sanitizeTable(src.bac, 'bac');
      // P13b 三公、妞妞：舊存檔沒有 → 沒開；要先有左側擴建一期（存檔裡 left.phase ≥ 1）才算開著
      const wing = !!(d.left && typeof d.left === 'object' && (d.left.phase === 1 || d.left.phase === 2));
      c.sg = sanitizeTable(src.sg, 'sg'); c.nn = sanitizeTable(src.nn, 'nn');
      LEFT_KINDS.forEach(k => { if (!wing && c[k].open) c[k] = newTable(); });
      c.areaShown = src.areaShown === true;
      c.lossDue = src.lossDue === true;
      c.ev = num(src.ev, 0, 0);
      c.lifeAt = src.lifeAt == null ? null : num(src.lifeAt, null, 0);
      c.startMin = Number.isFinite(src.startMin) ? int(src.startMin, null, 0) : null;
      const maxId = KINDS.reduce((m, k) => c[k].guests.reduce((a, g) => Math.max(a, g.id), m), 0);
      c.nextId = Math.max(int(src.nextId, 1, 1), maxId + 1);
    }
    s.casino = c;
  }

  // ================= 除錯 =================
  const debug = {
    forceR(k, R) { forceNext = { k, R }; },
    fill(k, n) { for (let i = 0; i < n; i++) seatGuest(k, pickType(k), true); },
    // P13b 測試用：用指定的一局（SgNn.roundSg／roundNn 的結果）算這桌在座客人的輸贏（不動金幣、不記錄）
    roll(k, rd) { return k === 'sg' ? rollSg(k, rd) : k === 'nn' ? rollNn(k, rd) : k === 'bj' ? rollBJ(k) : rollBac(k); },
  };

  return {
    on, KINDS, LEFT_KINDS, isKind, isLeft, cfg, swingOf, sideAtLv, sideCfg, nnTierOk, wingDone, newCasino, newTable, areaOpen, bacUnlocked, canOpen, isOpen, anyOpen, bacByFame, areaNeed, pokerTables,
    topTier, topBB, topBase, storeBB, openCost, betMult, nextBetMilestone, betCost, betCostN, betMaxAffordable, betCap, sideCost, sideAvailable,
    roundSec, betBuff, avgBet, avgEdge, arrivalPerMin, pickType, seatGuest, settle, stats, tick, offlineMinute, afterOffline, repopulate,
    openTable, buyBet, buySide, share, sanitize, fillLookup, demandD, debug,
    T,
  };
})();
