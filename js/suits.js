// P13e 四花色人物（花色貴客）的規則：解鎖、出現（只算在線時間）、四位的效果、停留、兩位同時的上限、下線離開、存檔清洗
// 規格：docs/企劃/10_花色人物.md 第 95 節；數字全部在 CONFIG_LEFT.suits（js/config.js）
// 存檔 S.suits = { next, clock, introAt, introDone, present:[…], seen:{}, dia:{day, cash0, lost}, owed, away, title, capHint }
//   clock＝花色貴客的「在線時鐘」（只在畫面開著、不是背景快轉時走），next／until／introAt 都用這個時鐘
//   present 讀檔一律清空（下線就離開）；讀檔時有黑桃夫人在 → owed（回來時 +30U 照給）
// 效果不放進 S.mods（讀檔清空 present 時不會留下殘效）：Game.modMult('arrivalMult', t)、P4.pickType、Food.tick、
//   HiCasino（每注倍率、準備金、梭哈機率）直接問這裡
// 畫面在 js/suitui.js、js/suitpx.js
// 會發出的 Bus 事件：suitArrive {id, e, pair, half}、suitLeave {id, why, e, coins, ti, seat}、suitSteal {from, typeId, ti, seat, x, y}、
//                   suitTitle {}、suitHeat {v}
const Suits = (() => {
  const C = () => CONFIG_LEFT.suits;
  const IDS = ['spade', 'heart', 'diamond', 'club'];
  const st = () => Game.S;
  const rand = (a, b) => a + Math.random() * (b - a);
  const on = () => typeof CONFIG_LEFT !== 'undefined' && !!CONFIG_LEFT.suits && typeof HiCasino !== 'undefined' && HiCasino.on()
    && Game.p4On() && typeof P4 !== 'undefined' && !!st();

  // ================= 資料 =================
  function newState() {
    return { next: null, clock: 0, introAt: null, introDone: false, present: [], seen: {}, dia: { day: null, cash0: 0, lost: 0 },
      owed: 0, away: false, title: false, capHint: false, introHint: false, capHintDue: false };
  }
  const X = () => { const s = st(); if (!s.suits || typeof s.suits !== 'object') s.suits = newState(); return s.suits; };
  const unlocked = () => on() && HiCasino.list().length > 0;
  const present = () => (on() ? X().present : []);
  const here = id => present().find(e => e.id === id) || null;
  const today = () => (typeof Chars !== 'undefined' && Chars.realDay ? Chars.realDay() : new Date().toDateString());
  const legendState = () => { const s = st(); if (!s.legend || typeof s.legend !== 'object') s.legend = { lastDay: null, rollDay: null }; return s.legend; };
  const gap = () => rand(C().gapMinSec, C().gapMaxSec);
  const nameOf = id => (typeof SuitPx !== 'undefined' ? SuitPx.SUITS[id].name : id);
  const leftSec = e => Math.max(0, e.until - X().clock);

  // ================= 效果（給別的模組問）=================
  // 來客倍率（撲克桌：Game.modMult('arrivalMult', t) 乘進去）：好的取最大、壞的取最小，相乘後夾在 ×0.7～×1.25
  function arrivalMult() {
    if (!on()) return 1;
    const P = present();
    if (!P.length) return 1;
    let good = 1, bad = 1;
    P.forEach(e => {
      if (e.id === 'heart') good = Math.max(good, C().heart.arrivalMult);
      if (e.id === 'club') bad = Math.min(bad, clubCfg(e).arrivalMult);
    });
    return Math.max(C().cap.arrivalMin, Math.min(C().cap.arrivalMax, good * bad));
  }
  // 撲克桌大戶來客 ×2（P4.pickType 的權重；不受梅花影響）
  const guestWeight = id => (on() && here('diamond') && C().diamond.whaleIds.includes(id) ? C().diamond.whaleArrivalMult : 1);
  // 餐飲點單 ×1.5（吧台、廚房、宵夜、咖啡甜點櫃）
  const foodMult = () => (on() && here('heart') ? C().heart.foodOrderMult : 1);
  // 高額桌：這桌有黑桃夫人／方塊先生 → { id, betMult, capOfCash, allin }；沒有 → null
  function tableMods(k) {
    if (!on()) return null;
    const e = present().find(x => x.where === k && (x.id === 'spade' || x.id === 'diamond'));
    if (!e) return null;
    if (e.id === 'spade') return { id: 'spade', betMult: C().spade.tableBetMult, capOfCash: CONFIG_LEFT.highStakes.maxBetOfCash, allin: null };
    const D = C().diamond;
    return { id: 'diamond', betMult: D.tableBetMult, capOfCash: D.maxBetOfCash, allin: D.allinChance };
  }
  // 梅花夫人這一趟的數字（和方塊先生同時在過就減半）
  const clubCfg = e => (e && e.half ? Object.assign({}, C().club, C().club.withDiamond) : C().club);
  const buyOffCost = e => Price.of(clubCfg(e || here('club')).buyOffU);

  // ================= 方塊先生的每日額度 =================
  function dia() {
    const x = X(), d = today();
    if (!x.dia || x.dia.day !== d) x.dia = { day: d, cash0: Math.max(0, st().coins), lost: 0 };
    return x.dia;
  }
  const diaCap = () => { const D = dia(); return D.cash0 * C().diamond.dayLossCapOfCash; };
  // 今天還能輸給他多少（還沒來過＝null：第一次進門時才定下 cash0）
  function diaRemain() {
    const x = X();
    if (!x.dia || x.dia.day !== today()) return null;
    return Math.max(0, diaCap() - x.dia.lost);
  }
  const diaOk = () => { const r = diaRemain(); return r == null || r > diaCap() * 0.01; };

  // ================= 坐哪 =================
  const isNight = () => {
    const h = Math.floor(Game.gameMinutes() / 60) % 24;
    return h >= C().nightFromHour || h < C().nightToHour;
  };
  // 高額桌可以坐的：開著、準備金夠、沒有另一位花色人物
  function hiChoices() {
    return HiCasino.KEYS.filter(k => HiCasino.isOpen(k) && HiCasino.reserveOk(k) && !present().some(e => e.where === k));
  }
  function hiTableFor(id) {
    const L = hiChoices();
    if (!L.length) return null;
    if (id === 'spade' && L.includes(C().spade.prefer)) return C().spade.prefer;
    return L[Math.floor(Math.random() * L.length)];
  }
  // 紅心先生：撲克桌優先坐「差 1～2 人就能開桌」的桌；都開著就坐空位最多的
  function heartTable() {
    const T = st().tables.filter(t => Sim.freeSeats(t).length);
    if (!T.length) return null;
    const need = t => Game.tierOf(t).minPlayers - t.guests.length;
    const rank = t => (t.state !== 'playing' && need(t) >= 1 && need(t) <= 2) ? 0 : t.state !== 'playing' ? 1 : 2;
    T.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? need(a) - need(b) : 0) || Sim.freeSeats(b).length - Sim.freeSeats(a).length);
    return T[0];
  }
  // P13i 天字號桌正在組局、或還剩 8 手以上 → 黑桃夫人、方塊先生也可以坐那裡（企劃 127-2）
  const svOk = () => typeof Svip !== 'undefined' && Svip.isOpen() && Svip.suitSeatOk();
  function eligible(id) {
    if (here(id)) return false;
    if (id === 'spade') return legendState().lastDay !== today() && (!!hiTableFor('spade') || svOk());
    if (id === 'diamond') return (diaOk() && !!hiTableFor('diamond')) || svOk();
    if (id === 'heart') return !!heartTable();
    return true;   // 梅花夫人站門口
  }
  function weightOf(id) {
    let w = C().weights[id] || 0;
    if (id === 'spade' && isNight()) w *= C().spadeNightMult;
    return w;
  }
  function pickId() {
    const L = IDS.filter(eligible);
    const sum = L.reduce((a, id) => a + weightOf(id), 0);
    if (!sum) return null;
    let r = Math.random() * sum;
    for (const id of L) { r -= weightOf(id); if (r < 0) return id; }
    return L[L.length - 1];
  }

  // ================= 進門 =================
  function seeSuit(id) {
    const x = X();
    x.seen[id] = true;
    if (id === 'spade') P4.seeType('spade', 1, null, null);   // 圖鑑照舊：見到就收錄
    if (!x.title && seenCount() >= 4) { x.title = true; Bus.emit('suitTitle', {}); }
  }
  const seenOne = id => !!((st().suits && st().suits.seen && st().suits.seen[id]) || (id === 'spade' && P4.got('spade')));
  const seenCount = () => (st() ? IDS.filter(seenOne).length : 0);
  function spawn(id, opt) {
    opt = opt || {};
    const x = X(), s = st(), cfg = C()[id];
    const e = { id, at: x.clock, until: x.clock + cfg.staySec, where: null, cashAtArrive: Math.max(0, s.coins), day: today(), pl: 0, stolen: 0, heat: 0, gid: null };
    // P13i 天字號：50% 坐天字號（高額桌沒得坐、或方塊先生今天額度用完 → 一定坐天字號）；坐不下（滿座又沒有無名大戶）→ 照舊坐高額桌
    const hiOk = (id === 'spade' || id === 'diamond') && !!hiTableFor(id) && (id !== 'diamond' || diaOk());
    const svGid = (id === 'spade' || id === 'diamond') && svOk() && (!hiOk || Svip.suitJoinRoll()) ? Svip.seatSuit(id) : null;
    if (svGid) {
      e.where = 'svip'; e.gid = svGid;   // 坐天字號：沒有高額桌加成、不碰方塊先生的每日額度（店不跟他賭）
      if (id === 'spade') legendState().lastDay = today();
    } else if (id === 'spade' || id === 'diamond') {
      if (!hiOk) return null;
      const k = hiTableFor(id);
      if (!k) return null;
      const t = HiCasino.T(k);
      if (t.guests.length >= CONFIG_LEFT.highStakes.seats) {
        // 那桌滿了：請一位大戶讓座（不扣熱度）
        const out = t.guests.filter(g => !g.suit);
        if (!out.length) return null;
        t.guests.splice(t.guests.indexOf(out[Math.floor(Math.random() * out.length)]), 1);
      }
      const g = HiCasino.seatGuest(k, null);
      if (!g) return null;
      g.suit = id; g.stay = 1e9;
      e.where = k; e.gid = g.id;
      if (id === 'spade') legendState().lastDay = today();
      if (id === 'diamond') {
        const D = dia();
        const rem = Math.max(0, diaCap() - D.lost);
        e.stopLoss = Math.min(e.cashAtArrive * C().diamond.stopLossOfCash, rem);
        e.stopWin = e.cashAtArrive * C().diamond.stopWinOfCash;
      }
    } else if (id === 'heart') {
      const t = heartTable();
      if (!t) return null;
      const g = Sim.seatAt(t, undefined, { suit: 'heart' });
      e.where = s.tables.indexOf(t); e.gid = g.id;
      // 帶 3 位朋友（普通客人，照揪團坐法：同一桌坐得下就一起坐，不然各自照一般規則坐）
      for (let i = 0; i < cfg.friends; i++) {
        const fid = typeof Chars !== 'undefined' ? Chars.pickCommon() : null;
        if (!fid) continue;
        if (Sim.freeSeats(t).length) Sim.seatAt(t, fid); else Sim.routeGuest(t, fid);
      }
    } else {
      e.where = 'door';
      e.half = !!here('diamond');
      e.nextSteal = x.clock + cfg.stealEverySec;
      e.nextHeat = x.clock + cfg.heatEverySec;
    }
    x.present.push(e);
    seeSuit(id);
    const halfNow = (id === 'club' && e.half) || (id === 'diamond' && !!here('club'));
    if (id === 'diamond') { const c = here('club'); if (c) c.half = true; }
    Bus.emit('suitArrive', { id, e, pair: !!opt.pair, half: halfNow, intro: !!opt.intro });
    return e;
  }
  function arrive() {
    const x = X();
    const id = pickId();
    if (!id) { x.next = x.clock + C().retrySec; return null; }
    const e = spawn(id);
    if (!e) { x.next = x.clock + C().retrySec; return null; }
    x.next = x.clock + gap();   // gapFrom 'arrive'：從這位進門開始算
    // 兩張高額桌都開了：25% 再多來一位（不同花色）
    const P = C().pair;
    if ((!P.needBothHighTables || HiCasino.list().length >= 2) && Math.random() < P.chance) {
      const id2 = pickId();
      if (id2 && !(P.never || []).some(pr => pr.includes(id) && pr.includes(id2))) spawn(id2, { pair: true });
    }
    return e;
  }

  // ================= 離開 =================
  function guestOf(e) {
    if (e.where === 'svip') return typeof Svip !== 'undefined' && Svip.suitSeated(e.gid) ? { sv: true, g: { id: e.gid } } : {};   // P13i 坐天字號
    if (e.id === 'spade' || e.id === 'diamond') { const t = HiCasino.T(e.where); return t ? { t, g: t.guests.find(g => g.id === e.gid) } : {}; }
    if (e.id === 'heart') {
      for (const t of st().tables) { const g = t.guests.find(x => x.id === e.gid); if (g) return { t, g }; }
    }
    return {};
  }
  // why：'time' 時間到／'win' 方塊停損（店輸）／'lose' 方塊停損（店贏）／'paid' 梅花被送走／'gone' 人不見了（準備金不足）／'offline' 下線
  function leave(e, why) {
    const x = X();
    const i = x.present.indexOf(e);
    if (i < 0) return null;
    x.present.splice(i, 1);
    const out = { id: e.id, why, e, coins: 0 };
    const { t, g } = guestOf(e);
    if (e.where === 'svip') {
      if (typeof Svip !== 'undefined') Svip.removeSuit(e.gid);   // P13i 從天字號起身（散場、時間到）
    } else if (e.id === 'spade' || e.id === 'diamond') {
      if (t && g) t.guests.splice(t.guests.indexOf(g), 1);
      lastLine[e.where] = { id: e.id, pl: e.pl, stopLoss: e.stopLoss, stopWin: e.stopWin, rounds: t ? t.rounds : 0, at: Date.now(), gone: true };
    } else if (e.id === 'heart' && t && g) {
      out.ti = st().tables.indexOf(t); out.seat = g.seat;
      if (why === 'offline') t.guests.splice(t.guests.indexOf(g), 1);
      else Sim.leave(t, g, 'suit');
    }
    if (e.id === 'spade') {
      // 她離開時留下一張黑桃 A：+30U（下線時也照給）
      out.coins = Price.of(CONFIG_CHARS.legend.leaveCoinsM);
      Game.earn(out.coins);
    }
    if (e.id === 'diamond' && (!e.day || e.day === today())) {   // 跨半夜那趟：輸額屬於進場那天，不記到新的一天
      const D = dia();
      D.lost += Math.max(0, -e.pl);
      if (D.lost >= diaCap() * 0.99 && !x.capHint) { x.capHint = true; x.capHintDue = true; }
    }
    if (why === 'offline') { x.away = true; x.awayCoins = (x.awayCoins || 0) + out.coins; }
    else Bus.emit('suitLeave', out);
    return out;
  }
  // P13i 天字號散場：坐那裡的花色貴客一起離開
  function leaveAt(where, why) { if (!on() || !st() || !st().suits) return; X().present.filter(e => e.where === where).forEach(e => leave(e, why)); }
  function leaveAll(why) { if (!st() || !st().suits) return; X().present.slice().forEach(e => leave(e, why)); }
  // 梅花夫人：付錢送她走
  function buyOff() {
    const e = here('club');
    if (!e) return false;
    if (!Game.spend(buyOffCost(e))) return false;
    leave(e, 'paid');
    return true;
  }

  // ================= 梅花夫人：帶走客人、扣熱度 =================
  function stealOne(e) {
    const s = st();
    const bad = id => { const ty = P4.typeOf(id); return !ty || ty.whale || ty.rarity === 'legend'; };
    // 先帶走等位中的客人
    const qi = s.waitlist.findIndex(w => s.clubAgeSec >= w.notBefore && !bad(w.typeId));
    if (qi >= 0) {
      const w = s.waitlist.splice(qi, 1)[0];
      e.stolen++;
      Bus.emit('suitSteal', { from: 'queue', typeId: w.typeId });
      return true;
    }
    // 沒人等位：帶走一位散客（不帶大戶、傳說、花色人物、好友）
    const cands = [];
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (g.phase === 'seated' && g.kind !== 'whale' && !g.legend && g.typeId !== 'spade' && !g.friend && !g.suit) cands.push({ t, g, ti });
    }));
    if (!cands.length) return false;
    const c = cands[Math.floor(Math.random() * cands.length)];
    const seat = c.g.seat;
    Sim.leave(c.t, c.g, 'club');
    e.stolen++;
    Bus.emit('suitSteal', { from: 'seat', typeId: c.g.typeId, ti: c.ti, seat, g: c.g });
    return true;
  }
  function tickClub(e) {
    const x = X(), F = clubCfg(e);
    if (here('diamond')) e.half = true;
    while (x.clock >= e.nextSteal) {
      e.nextSteal += F.stealEverySec;
      if (e.stolen < F.stealMax) stealOne(e);
    }
    while (x.clock >= e.nextHeat) {
      e.nextHeat += F.heatEverySec;
      if (e.heat + F.heatStep >= F.heatMax) { e.heat += F.heatStep; P4.addHeat(F.heatStep, 'suit-club'); Bus.emit('suitHeat', { v: F.heatStep }); }
    }
  }

  // ================= 高額桌每局（HiCasino.settle 發 hiRound）=================
  function onRound(ev) {
    if (!on()) return;
    const e = present().find(x => x.where === ev.k && (x.id === 'spade' || x.id === 'diamond'));
    if (!e) return;
    e.pl += ev.amt;   // 店的角度：+ 店贏、− 店輸
    if (e.id === 'diamond') {
      if (-e.pl >= e.stopLoss) leave(e, 'win');        // 店輸到停損：他「贏夠了！」
      else if (e.pl >= e.stopWin) leave(e, 'lose');    // 店贏到 25%：他「手氣背」
    }
  }
  if (typeof Bus !== 'undefined') Bus.on('hiRound', onRound);
  // 面板「這一趟」那一行：人走後保留到下一局結束（最多 60 秒）
  const lastLine = {};
  function panelLine(k) {
    const e = present().find(x => x.where === k && (x.id === 'spade' || x.id === 'diamond'));
    if (e) return { id: e.id, pl: e.pl, stopLoss: e.stopLoss, stopWin: e.stopWin, left: leftSec(e), live: true };
    const L = lastLine[k], t = HiCasino.T(k);
    if (!L || !L.gone || !t || Date.now() - L.at > 60000 || t.rounds > L.rounds) return null;
    return Object.assign({ live: false }, L);
  }

  // ================= 每一步（Sim.step 最後呼叫）=================
  function tick(dt) {
    if (!on()) return;
    const x = X();
    // 背景快轉＝不在畫面前：在店裡的當場離開、倒數暫停
    if (typeof Sim !== 'undefined' && Sim.backgroundFF) { if (x.present.length) leaveAll('offline'); return; }
    if (x.owed) {   // 讀檔前黑桃夫人在店裡：+30U 照給
      const c = Price.of(CONFIG_CHARS.legend.leaveCoinsM) * x.owed;
      Game.earn(c); x.awayCoins = (x.awayCoins || 0) + c; x.owed = 0; x.away = true;
    }
    if (!unlocked()) return;
    x.clock += dt;
    x.present.slice().forEach(e => {
      if (e.id !== 'club' && !guestOf(e).g) { leave(e, 'gone'); return; }
      if (e.id === 'club') tickClub(e);
      if (x.present.includes(e) && x.clock >= e.until) leave(e, 'time');
    });
    if (x.introAt == null) x.introAt = x.clock + C().introDelaySec;
    if (!x.introDone) {
      if (x.clock >= x.introAt) {
        if (spawn(C().introGuest, { intro: true })) { x.introDone = true; x.introHint = true; x.next = x.clock + gap(); }
        else x.introAt = x.clock + C().retrySec;
      }
      return;
    }
    if (x.next == null) x.next = x.clock + gap();
    if (x.clock >= x.next) arrive();
  }
  // 離線結算完（Sim.offlineCalc）：在店裡的當場離開
  function afterOffline() { if (on()) leaveAll('offline'); }
  // 畫面要顯示「你不在的時候…」：回傳 { coins } 一次（拿了就清掉）
  function takeAway() {
    if (!on() || !X().away) return null;
    const x = X(), r = { coins: x.awayCoins || 0 };
    x.away = false; x.awayCoins = 0;
    return r;
  }
  function takeFlag(f) { if (!on() || !X()[f]) return false; X()[f] = false; return true; }

  // ================= 存檔清洗（只看 d、s，不碰 Game.S）=================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  function sanitize(d, s) {
    const x = newState();
    const src = d && d.suits && typeof d.suits === 'object' ? d.suits : null;
    if (src) {
      x.clock = num(src.clock, 0, 0);
      x.next = src.next == null ? null : num(src.next, null, 0);
      x.introAt = src.introAt == null ? null : num(src.introAt, null, 0);
      x.introDone = src.introDone === true;
      if (src.seen && typeof src.seen === 'object') IDS.forEach(id => { if (src.seen[id] === true) x.seen[id] = true; });
      const D = src.dia && typeof src.dia === 'object' ? src.dia : {};
      x.dia = { day: typeof D.day === 'string' ? D.day.slice(0, 12) : null, cash0: num(D.cash0, 0, 0), lost: num(D.lost, 0, 0) };
      x.title = src.title === true;
      x.capHint = src.capHint === true;
      x.introHint = src.introHint === true; x.capHintDue = src.capHintDue === true;   // 一次性提示還沒跳就讀檔：照樣會跳
      x.owed = Math.min(1, num(src.owed, 0, 0, 1));
      // 讀檔一律清空 present（下線就離開）；黑桃夫人在的話 +30U 照給（回來時入帳）
      const P = Array.isArray(src.present) ? src.present : [];
      if (P.some(e => e && e.id === 'spade')) x.owed = 1;
      // 方塊先生在場時重整：這一趟店輸的錢要算進今天的額度（不然重整就能繞過 40% 上限；同一天才加）
      if (x.dia.day === today()) P.forEach(e => { if (e && e.id === 'diamond' && typeof e.pl === 'number' && e.pl < 0 && (!e.day || e.day === today())) x.dia.lost += -e.pl; });
      if (P.length || src.away === true) x.away = true;
      x.awayCoins = 0;
    }
    s.suits = x;
  }

  const debug = {
    // 立刻來一位（不管倒數）；回傳那一趟
    spawn(id, pair) { if (!unlocked()) return null; if (id === 'spade') legendState().lastDay = null; return spawn(id, { pair: !!pair }); },
    arrive() { return arrive(); },
    leave(id, why) { const e = here(id); return e ? leave(e, why || 'time') : null; },
    time(sec) { const x = X(); x.present.forEach(e => { e.until -= sec; if (e.nextSteal != null) { e.nextSteal -= sec; e.nextHeat -= sec; } }); },
    next(sec) { X().next = X().clock + (sec || 0); X().introDone = true; },
  };

  return {
    IDS, on, newState, unlocked, present, here, arrivalMult, guestWeight, foodMult, tableMods, clubCfg, buyOffCost, buyOff,
    diaRemain, diaCap, dia, isNight, weightOf, eligible, hiChoices, leftSec, seenOne, seenCount, nameOf,
    tick, afterOffline, takeAway, takeFlag, panelLine, sanitize, leaveAll, leaveAt, debug,
    get state() { return on() ? X() : null; },
  };
})();
