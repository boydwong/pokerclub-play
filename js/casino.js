// 娛樂桌區（21 點、百家樂）的規則：開放條件、來客、每局輸贏、統計、離線收益、購買、存檔清洗
// 規格：docs/企劃/4_娛樂桌.md 第 27～35 節；數字全部在 CONFIG_CASINO（js/config.js）
// 畫面：場景在 js/casinopx.js＋js/scene.js，面板在 js/casinoui.js
// 會發出的 Bus 事件：casinoRound {kind, amt, R, E, label, bigWin, heat}、casinoOpen {kind}、casinoBuy {kind, what}
const Casino = (() => {
  const C = () => CONFIG_CASINO;
  const st = () => Game.S;
  const on = () => typeof CONFIG_CASINO !== 'undefined' && !!CONFIG_CASINO.enabled;
  const KINDS = ['bj', 'bac'];
  const cfg = k => k === 'bj' ? C().blackjack : C().baccarat;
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
    return { bj: newTable(), bac: newTable(), areaShown: false, lossDue: false, ev: 0, lifeAt: null, startMin: null, nextId: 1 };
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
  const canOpen = k => k === 'bj' ? areaOpen() : bacUnlocked();
  const isOpen = k => on() && T(k).open;
  const anyOpen = () => isOpen('bj') || isOpen('bac');

  // ================= 價格與倍率（一律用「店內最高盲注」那一級）=================
  function topTier() {
    const id = st().tables.reduce((m, t) => Math.max(m, t.tierId), 1);
    return CONFIG.tiers[id - 1];
  }
  const topBB = () => topTier().bb;
  const topBase = () => topTier().levelBase;
  const pcost = () => (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);   // P10a 省錢日
  const openCost = k => topBase() * cfg(k).openCostLevelBase * pcost();
  // 下注上限倍率 =(1 + 0.10 ×(等級 − 1))× 1.5^(達到的里程碑數)
  function betMult(lv) {
    const B = C().betLevel;
    const ms = B.milestones.filter(m => lv >= m).length;
    return (1 + B.step * (lv - 1)) * Math.pow(B.milestoneMult, ms);
  }
  const nextBetMilestone = lv => C().betLevel.milestones.find(m => m > lv) || null;
  const betCost = (k, fromLv) => topBase() * cfg(k).costFactor * Math.pow(C().betLevel.costGrowth, fromLv - 1) * pcost();
  function betCostN(k, n) { let s = 0; for (let i = 0; i < n; i++) s += betCost(k, T(k).betLv + i); return s; }
  function betMaxAffordable(k, coins) {
    const t = T(k), max = C().betLevel.max;
    let n = 0, sum = 0;
    while (t.betLv + n < max) { const c = betCost(k, t.betLv + n); if (sum + c > coins) break; sum += c; n++; }
    return { n, cost: sum };
  }
  const sideCost = k => topBase() * cfg(k).sideBet.costLevelBase * pcost();
  const sideAvailable = k => T(k).betLv >= C().unlock.sideBetAtBetLv;
  // P9：派了正式荷官 → 每級 ×0.92、快手再快；代班荷官固定 15／20 秒（企劃 31-3）
  const roundSec = k => typeof Dealers !== 'undefined' ? Dealers.casinoRoundSec(k, cfg(k).roundSec) : cfg(k).roundSec;
  // P9 事件 #19：這張娛樂桌下注上限 ×2（30 分）
  const betBuff = k => Game.activeMods().reduce((m, x) => x.casino === k && x.betMult ? m * x.betMult : m, 1);
  // 平均每注（畫面與離線用）：最高大盲 × betBB × 下注上限倍率 × 平均下注習慣
  const avgBet = (k, lv) => topBB() * cfg(k).betBB * betMult(lv == null ? T(k).betLv : lv) * cfg(k).avgBetHabit;
  // 平均莊家優勢（每 1 單位主注）
  const avgEdge = k => T(k).side ? C().edgeWithSide[k === 'bj' ? 'blackjack' : 'baccarat'] : cfg(k).edge;

  // ================= 來客 =================
  // 娛樂桌來客率（人/分）= 基礎來客 × 熱度倍率 × 口碑倍率 × 時段倍率（× 全店的來客效果）
  const arrivalPerMin = k => cfg(k).arrivalPerMin * Game.heatMult() * Game.fameMult() * Game.slotMult() * Game.modMult('arrivalMult');
  const avgStaySec = k => (cfg(k).stayMinSec + cfg(k).stayMaxSec) / 2;

  // 依權重抽客人種類（只抽已開放的；P4 關掉時都是一般散客）
  function pickType(k) {
    if (!Game.p4On() || typeof P4 === 'undefined') return null;
    const s = st(), top = topTier().id, key = k === 'bj' ? 'w21' : 'wBac';
    const gw = id => Game.activeMods().reduce((m, x) => m * (x.guestWeight && x.guestWeight[id] ? x.guestWeight[id] : 1), 1);
    const list = CONFIG_P4.guests.types.filter(ty => ty.fameLv <= s.fameTierLv && (!ty.minTier || top >= ty.minTier) && C().guests[ty.id] && C().guests[ty.id][key] > 0);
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
    if (k === 'bac' && BIG.includes(typeId) && free.some(i => i < 4)) seats = free.filter(i => i < 4);
    const seat = seats[Math.floor(Math.random() * seats.length)];
    const c = S(), t = T(k);
    const g = {
      id: c.nextId++, typeId, seed: Math.floor(Math.random() * 1e9), seat,
      stay: rand(cfg(k).stayMinSec, cfg(k).stayMaxSec),
      habit: typeId && C().guests[typeId] ? C().guests[typeId].betMult : 1,
      pick: k === 'bac' ? (Math.random() < cfg('bac').pickBanker ? 'B' : 'P') : null,
    };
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
  // 每位客人下注 = 最高大盲 × betBB × 下注上限倍率 × 下注習慣 × 隨機 0.5～1.5
  const betOf = (k, g) => topBB() * cfg(k).betBB * betMult(T(k).betLv) * g.habit * rand(0.5, 1.5) * betBuff(k);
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

  // 結算一局：店實際拿到 = E + 波動倍率 ×(R − E)；金幣最多扣到 0；累計總收入、M 只加 E
  let forceNext = null;   // 除錯／測試：下一局指定真實輸贏 R（數字）
  function settle(k) {
    const t = T(k), s = st(), c = S();
    if (!t.guests.length) return null;
    const out = k === 'bj' ? rollBJ(k) : rollBac(k);
    if (forceNext && forceNext.k === k) { out.R = forceNext.R; forceNext = null; }
    const pi = typeof Policy !== 'undefined' ? Policy.mult('casinoIncome') : 1;   // P10a 娛樂桌之夜：店的輸贏 ×1.4
    out.E *= pi; out.R *= pi;
    const amt = Math.round(out.E + cfg(k).swing * (out.R - out.E));
    s.coins = Math.max(C().maxCoinsFloor, s.coins + amt);
    s.lifetimeEarned += out.E;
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
      if (t.plMin != null && (m - t.plMin >= N || m < t.plMin)) ['pl', 'wc', 'lc', 'pc'].forEach(a => t[a].fill(0));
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
    t._sess = (t._sess || 0) + amt;          // 這次上線（不存檔）
    if (c.startMin == null) c.startMin = m;
    // 第一次某段 10 分鐘結算是負的：每過一分鐘檢查一次「剛結束的 10 分鐘」（兩張桌合計）
    if (before != null && before < m && !c.lossDue && !st().seenHints.includes('casinoFirstLoss') && m - c.startMin >= C().proto.barsMin) {
      const sum = KINDS.reduce((a, kk) => a + windowSum(T(kk), C().proto.barsMin, m - 1), 0);
      if (sum < 0) c.lossDue = true;
    }
  }
  // 到第 endMin 分鐘（含）為止、最近 mins 分鐘的合計（陣列 a：pl／wc／lc／pc）
  function windowSum(t, mins, endMin, a) {
    if (t.plMin == null) return 0;
    const N = RING(), arr = t[a || 'pl'];
    let s = 0;
    for (let j = 0; j < mins; j++) { const m = endMin - j; if (m > t.plMin || t.plMin - m >= N || m < 0) continue; s += arr[m % N]; }
    return s;
  }
  // 面板用：{ m10, h1, sess, bars[10]（舊→新）, w, l, p }
  function stats(k) {
    const t = T(k), m = curMin(), B = C().proto.barsMin;
    advance(t, m);
    const bars = [];
    for (let j = B - 1; j >= 0; j--) bars.push(windowSum(t, 1, m - j));
    return {
      m10: windowSum(t, B, m), h1: windowSum(t, RING(), m), sess: t._sess || 0, bars,
      w: windowSum(t, B, m, 'wc'), l: windowSum(t, B, m, 'lc'), p: windowSum(t, B, m, 'pc'),
      bigWins: t.bigWins, bigHeat: t.bigHeat, rounds: t.rounds,
    };
  }

  // ================= 每一步（Sim.step 最後呼叫）=================
  function tick(dt) {
    if (!on()) return;
    KINDS.forEach(k => {
      const t = T(k);
      if (!t.open) return;
      if (Math.random() < arrivalPerMin(k) / 60 * dt) {
        const tid = pickType(k);
        // P10a 貴賓之夜：一般來客 ×0.85（大戶不受影響，和離線一致）
        const nw = typeof Policy !== 'undefined' ? Policy.mult('nonWhale') : 1;
        const isWhale = tid && CONFIG_P4.guests.types.some(ty => ty.id === tid && ty.whale);
        if (!(nw < 1 && !isWhale && Math.random() > nw)) seatGuest(k, tid);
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
    const out = { bj: 0, bac: 0 };
    if (!on()) return out;
    KINDS.forEach(k => {
      if (!T(k).open) return;
      const n = fillLookup(demandD(k, heat, slotM, fameM), cfg(k).seats);
      out[k] = n * (60 / roundSec(k)) * avgBet(k) * avgEdge(k) * w * (typeof Policy !== 'undefined' ? Policy.mult('casinoIncome') : 1);
    });
    return out;
  }
  function afterOffline(income) {
    if (!on()) return;
    const c = S();
    c.ev += income.bj + income.bac;
    T('bj').ev += income.bj; T('bac').ev += income.bac;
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
    if (!Game.spend(openCost(k))) return false;
    const c = S();
    T(k).open = true;
    if (c.lifeAt == null) c.lifeAt = st().lifetimeEarned;
    Bus.emit('casinoOpen', { kind: k });
    return true;
  }
  function buyBet(k, n) {
    const t = T(k), max = C().betLevel.max;
    n = Math.min(n, max - t.betLv);
    if (!t.open || n <= 0) return false;
    if (!Game.spend(betCostN(k, n))) return false;
    t.betLv += n;
    Bus.emit('casinoBuy', { kind: k, what: 'bet', n });
    return true;
  }
  function buySide(k) {
    const t = T(k);
    if (!t.open || t.side || !sideAvailable(k)) return false;
    if (!Game.spend(sideCost(k))) return false;
    t.side = true;
    Bus.emit('casinoBuy', { kind: k, what: 'side' });
    return true;
  }
  // 娛樂桌佔收入（開張後，用期望值算，不會是負的）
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
    t.side = d.side === true && t.betLv >= C().unlock.sideBetAtBetLv;
    const ids = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : [];
    const used = new Set();
    t.guests = (Array.isArray(d.guests) ? d.guests : []).filter(g => g && typeof g === 'object').map(g => {
      const seat = int(g.seat, -1, -1, F.seats - 1);
      if (seat < 0 || used.has(seat)) return null;
      used.add(seat);
      return {
        id: int(g.id, 0, 0), typeId: ids.includes(g.typeId) ? g.typeId : null, seed: int(g.seed, 1, 0), seat,
        stay: num(g.stay, F.stayMinSec, -1, F.stayMaxSec * 10), habit: num(g.habit, 1, 0.1, 20),
        pick: k === 'bac' ? (g.pick === 'P' ? 'P' : 'B') : null,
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
      c.areaShown = src.areaShown === true;
      c.lossDue = src.lossDue === true;
      c.ev = num(src.ev, 0, 0);
      c.lifeAt = src.lifeAt == null ? null : num(src.lifeAt, null, 0);
      c.startMin = Number.isFinite(src.startMin) ? int(src.startMin, null, 0) : null;
      const maxId = ['bj', 'bac'].reduce((m, k) => c[k].guests.reduce((a, g) => Math.max(a, g.id), m), 0);
      c.nextId = Math.max(int(src.nextId, 1, 1), maxId + 1);
    }
    s.casino = c;
  }

  // ================= 除錯 =================
  const debug = {
    forceR(k, R) { forceNext = { k, R }; },
    fill(k, n) { for (let i = 0; i < n; i++) seatGuest(k, pickType(k), true); },
  };

  return {
    on, KINDS, cfg, newCasino, newTable, areaOpen, bacUnlocked, canOpen, isOpen, anyOpen, bacByFame, areaNeed, pokerTables,
    topTier, topBB, openCost, betMult, nextBetMilestone, betCost, betCostN, betMaxAffordable, sideCost, sideAvailable,
    roundSec, betBuff, avgBet, avgEdge, arrivalPerMin, pickType, seatGuest, settle, stats, tick, offlineMinute, afterOffline, repopulate,
    openTable, buyBet, buySide, share, sanitize, fillLookup, demandD, debug,
    T,
  };
})();
