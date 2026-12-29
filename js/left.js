// P13a 左側擴建的規則：兩期擴建工程、咖啡甜點櫃、休息沙發區、舊存檔解鎖佇列、離線、存檔清洗
// 規格：docs/企劃/9_左側擴建.md 第 78～82、90～92 節；數字全部在 CONFIG_LEFT（js/config.js）
// 畫面：場景在 js/leftpx.js＋js/scene.js，面板、左右滑把手在 js/leftui.js
// 三公、妞妞（P13b）：桌子本身在 js/casino.js（Casino.KINDS 的 'sg'、'nn'），這裡只管開放提示；奧馬哈、短牌（P13c）與 2 號桌（P13h）在 js/xpoker.js
// 會發出的 Bus 事件：leftBuildStart {phase}、leftBuilt {phase}、leftFac {kind}（蓋好咖啡／沙發）、leftUp {kind, lv}、
//                    coffeeSold {kind（'bj'／'bac'）, amt, guest}、leftNotice {id}、sofaChange {}
const Left = (() => {
  const C = () => CONFIG_LEFT;
  const on = () => typeof CONFIG_LEFT !== 'undefined' && !!CONFIG_LEFT.enabled;
  const st = () => Game.S;
  const rand = (a, b) => a + Math.random() * (b - a);
  const casinoOn = () => typeof Casino !== 'undefined' && Casino.on();
  const pcost = () => (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);   // P10a 省錢日（只用在升級）

  // ================= 新資料 =================
  // 存檔欄位（企劃 91 實作備註）：left: { phase:0|1|2, build, bjAt, sofa:{built,lv}, coffee:{built,lv}, q:[], shown:[] }
  function newState() {
    return {
      phase: 0,             // 0＝還沒擴建、1＝一期（餐飲段＋娛樂段）完成、2＝二期（撲克段）完成
      build: null,          // 施工中：{ phase: 這次蓋第幾期, until: 俱樂部第幾秒完成 }
      bjAt: null,           // 21 點桌開張那一刻（俱樂部秒數，含離線）；一期條件「開張滿 20 小時」用
      sofa: { built: false, lv: 1, kept: 0 },                // 休息沙發區；kept＝累計留住幾位客人
      coffee: { built: false, lv: 1, sold: 0, earned: 0 },    // 咖啡甜點櫃；累計賣出幾份、收入
      q: [],                // 還沒跳出來的開放提示（舊存檔同時符合好幾個條件時，一則一則出）
      shown: [],            // 已經跳過的開放提示
      nextAt: 0,            // 下一則提示最早什麼時候出（俱樂部秒數）
    };
  }
  const L = () => { const s = st(); if (!s.left) s.left = newState(); return s.left; };

  // ================= 擴建工程 =================
  // 左邊什麼時候開始出現施工圍板：21 點桌開張後（一期條件要算 21 點開張時間）
  const wingShown = () => on() && !!st() && (L().phase >= 1 || !!L().build || (casinoOn() && Casino.isOpen('bj')));
  const phase = () => (on() && st() ? L().phase : 0);
  const building = () => (on() && st() ? L().build : null);
  const bjOpenSec = () => { const a = L().bjAt; return a == null ? 0 : Math.max(0, st().clubAgeSec - a); };
  // 條件列（施工牌、測試用）：{ n 名稱, v 現在／目標, p 進度 0～1, ok }
  function p1Conds() {
    const P = C().wing.phase1, needH = P.needCasinoOpenSec / 3600, hrs = bjOpenSec() / 3600;
    const lv = casinoOn() ? Casino.T('bj').betLv : 1;
    return [
      { id: 'bjTime', n: `21 點開張 ${needH} 小時`, v: `${Math.min(needH, Math.floor(hrs))}/${needH}`, p: Math.min(1, hrs / needH), ok: bjOpenSec() >= P.needCasinoOpenSec },
      { id: 'bjLv', n: `21 點下注上限 Lv${P.needBjBetLv}`, v: 'Lv' + lv, p: Math.min(1, lv / P.needBjBetLv), ok: lv >= P.needBjBetLv },
    ];
  }
  function p2Conds() {
    const need = C().wing.phase2.needPokerTables, n = st().tables.length;   // 撲克桌（奧馬哈、短牌之後也不算在這裡）
    return [{ id: 'tables', n: `擁有第 ${need} 張撲克桌`, v: `${Math.min(n, need)}/${need}`, p: Math.min(1, n / need), ok: n >= need }];
  }
  const condsOf = ph => ph === 1 ? p1Conds() : p2Conds();
  const ready = ph => wingShown() && L().phase === ph - 1 && !L().build && condsOf(ph).every(c => c.ok);
  const buildCost = ph => Price.of(ph === 1 ? C().wing.phase1.costU : C().wing.phase2.costU);
  function startBuild(ph) {
    if (!ready(ph)) return false;
    if (!Game.spend(buildCost(ph))) return false;
    L().build = { phase: ph, until: st().clubAgeSec + C().wing.buildSec };
    Bus.emit('leftBuildStart', { phase: ph });
    return true;
  }
  // 施工進度 0～1（沒有在施工＝0）
  function buildProgress() {
    const b = building();
    if (!b) return 0;
    return Math.max(0, Math.min(1, 1 - (b.until - st().clubAgeSec) / C().wing.buildSec));
  }
  const buildLeftSec = () => { const b = building(); return b ? Math.max(0, Math.ceil(b.until - st().clubAgeSec)) : 0; };

  // ================= 咖啡甜點櫃、休息沙發區 =================
  const foodOk = () => !C().coffee.needBar || (typeof Food !== 'undefined' && Food.built('bar'));
  const facUnlocked = () => on() && !!st() && L().phase >= 1 && foodOk();   // 一期完成＋有餐飲擴建區
  const coffeeOn = () => on() && !!st() && L().coffee.built;
  const sofaOn = () => on() && !!st() && L().sofa.built;
  const facCost = k => Price.of(k === 'coffee' ? C().coffee.costU : C().sofa.costU);
  function topTier() { const id = st().tables.reduce((m, t) => Math.max(m, t.tierId), 1); return CONFIG.tiers[id - 1]; }
  // 升級費：咖啡照餐飲（levelBase × 1.2 × 1.15^(Lv−1)）、沙發 levelBase × 0.8 × 1.15^(Lv−1)
  function upCost(k, lv) {
    const F = k === 'coffee' ? C().coffee : C().sofa;
    const g = k === 'coffee' ? CONFIG_P5.food.level.costGrowth : C().sofa.costGrowth;
    return topTier().levelBase * F.costFactor * Math.pow(g, (lv == null ? L()[k].lv : lv) - 1) * pcost();
  }
  const maxLv = k => k === 'coffee' ? CONFIG_P5.food.level.max : C().sofa.maxLv;
  function buildFac(k) {
    if ((k !== 'coffee' && k !== 'sofa') || L()[k].built || !facUnlocked()) return false;
    if (!Game.spend(facCost(k))) return false;
    L()[k].built = true; L()[k].lv = 1;
    Bus.emit('leftFac', { kind: k });
    return true;
  }
  function upgradeFac(k) {
    const f = L()[k];
    if (!f || !f.built || f.lv >= maxLv(k)) return false;
    if (!Game.spendUp(upCost(k))) return false;
    f.lv++;
    Bus.emit('leftUp', { kind: k, lv: f.lv });
    return true;
  }
  // 咖啡：菜單、售價（大盲倍數 × 設施倍率，和吧台廚房同一套）、下午茶
  const coffeeMenu = () => coffeeOn() ? C().coffee.menu.filter(m => L().coffee.lv >= m.atLv) : [];
  const coffeePriceBB = (item, lv) => item.priceBB * Food.facMult(lv == null ? L().coffee.lv : lv);
  const coffeeAvgBB = () => { const m = coffeeMenu(); return m.length ? m.reduce((a, x) => a + coffeePriceBB(x), 0) / m.length : 0; };
  const teaTime = age => Game.timeSlotsUnlocked() && C().coffee.teaSlots.includes(Game.slotAt(age).name);
  const teaMult = age => teaTime(age) ? C().coffee.teaMult : 1;
  // 撲克客人每分鐘點幾次咖啡（給 js/food.js：算進撲克桌的餐飲、受 foodCapOfRake 上限）
  const pokerRate = age => coffeeOn() ? C().coffee.pokerOrdersPerMin * teaMult(age) : 0;
  // 娛樂桌客人：每張娛樂桌最多＝那張桌期望收入 × 0.25（企劃 81）。每位在座客人每分鐘的期望值 vs 每分鐘咖啡
  const casinoEvPerGuestMin = k => (60 / Casino.roundSec(k)) * Casino.avgBet(k) * Casino.avgEdge(k);
  function casinoCapScale(k, age) {
    const f = C().coffee.casinoOrdersPerMin * teaMult(age) * coffeeAvgBB() * Casino.topBB();
    if (!(f > 0)) return 1;
    return Math.min(1, C().coffee.capOfCasinoEV * casinoEvPerGuestMin(k) / f);
  }
  // 沙發：回流率（Lv1 10%，每級 +1%，最多 30%）
  const returnRate = lv => { const S = C().sofa; return Math.min(S.returnMax, S.returnBase + S.returnPerLv * ((lv == null ? L().sofa.lv : lv) - 1)); };
  // 等開桌的耐心：沙發 +10%（不升級；和吧台合計最多 +70%，合計在 js/food.js patienceMult）
  const sofaPatience = () => sofaOn() ? C().sofa.waitPatience : 0;

  // ================= 沙發上的客人（不存檔：讀檔、離線回來時沙發是空的）=================
  // { who:'cas', k, typeId, seed, wait } 娛樂桌客滿在等位；{ who:'ret', typeId, seed, from, rest, wait } 撲克客人休息一下再回來
  let sofaQ = [];
  const sofaFree = () => C().sofa.seats - sofaQ.length;
  // 娛樂桌坐滿：新客改坐沙發等（js/casino.js 呼叫）；回傳有沒有坐下
  function casinoWait(k, typeId) {
    if (!sofaOn() || sofaFree() <= 0) return false;
    sofaQ.push({ who: 'cas', k, typeId: typeId || null, seed: Math.floor(Math.random() * 1e9), wait: C().sofa.casinoWaitSec });
    Bus.emit('sofaChange', {});
    return true;
  }
  // 把沙發上的這位請走（天字號組局，js/svip.js）：從真的名單拿掉，回傳那位（不在沙發上＝null）
  function takeSofa(typeId) {
    const i = typeId ? sofaQ.findIndex(w => w && w.typeId === typeId) : -1;
    if (i < 0) return null;
    const w = sofaQ.splice(i, 1)[0];
    Bus.emit('sofaChange', {});
    return w;
  }
  // 撲克客人停留時間到要走：有回流率的機率先去沙發坐 60～120 秒；沙發滿了直接走
  if (typeof Bus !== 'undefined') Bus.on('guestLeave', e => {
    if (!on() || !Game.S || !sofaOn() || e.why !== 'stay' || !e.guest || e.guest.friend) return;
    if (sofaFree() <= 0 || Math.random() >= returnRate()) return;
    const R = C().sofa.returnRestSec;
    sofaQ.push({ who: 'ret', typeId: e.guest.typeId || null, seed: e.guest.seed, pc: e.guest.pc || null, from: st().tables.indexOf(e.table), rest: rand(R[0], R[1]), wait: C().sofa.returnSeatWaitSec });
    Bus.emit('sofaChange', {});
  });
  // 回流客要去的桌：別張桌（不是剛剛那張）、有空位，越接近開桌人數越好
  function returnTarget(from) {
    const s = st();
    const cands = s.tables.filter((t, i) => i !== from && Sim.freeSeats(t).length);
    cands.sort((a, b) => Math.abs(Game.tierOf(a).minPlayers - a.guests.length) - Math.abs(Game.tierOf(b).minPlayers - b.guests.length));
    return cands[0] || null;
  }
  function tickSofa(dt) {
    if (!sofaQ.length) return;
    if (!sofaOn()) { sofaQ = []; return; }
    let changed = false;
    sofaQ = sofaQ.filter(w => {
      if (w.who === 'cas') {
        const g = casinoOn() && Casino.isOpen(w.k) ? Casino.seatGuest(w.k, w.typeId) : null;
        if (g) { L().sofa.kept++; changed = true; return false; }
        w.wait -= dt;
        if (w.wait <= 0) { changed = true; return false; }
        return true;
      }
      w.rest -= dt;
      if (w.rest > 0) return true;
      const t = returnTarget(w.from);
      if (t) { Sim.seatAt(t, w.typeId, { ret: true, seed: w.seed, ...(w.pc ? { pc: w.pc } : {}) }); L().sofa.kept++; changed = true; return false; }   // 回門口排隊打另一張桌（不算新客、不算圖鑑）
      w.wait -= dt;
      if (w.wait <= 0) { changed = true; return false; }
      return true;
    });
    if (changed) Bus.emit('sofaChange', {});
  }

  // ================= 開放提示（企劃 79-3：舊存檔一則一則出，間隔 60 秒）=================
  // P13b：一期完成後依序跳三公、妞妞（舊存檔已經符合條件也一樣一則一則來）；P13c 在這裡加奧馬哈、短牌
  const casOk = k => casinoOn() && Casino.canOpen(k);
  const xpOn = () => typeof XPoker !== 'undefined';
  const NOTICES = [
    { id: 'leftP1', when: () => wingShown() && L().phase === 0 && !L().build && p1Conds().every(c => c.ok) },
    { id: 'leftP1Done', when: () => L().phase >= 1 },
    { id: 'leftSg', when: () => L().phase >= 1 && casOk('sg') },
    { id: 'leftNn', when: () => L().phase >= 1 && casOk('nn') },
    { id: 'leftP2', when: () => L().phase === 1 && !L().build && p2Conds().every(c => c.ok) },
    { id: 'leftP2Done', when: () => L().phase >= 2 },
    // P13c 奧馬哈、短牌；奧馬哈桌牌桌等級到了 Lv15／Lv25 → 5 張／6 張可以買
    { id: 'leftPlo', when: () => L().phase >= 2 && xpOn() && XPoker.canOpen('plo') },
    { id: 'leftSd', when: () => L().phase >= 2 && xpOn() && XPoker.canOpen('sd') },
    // P13h 奧馬哈 2 號、短牌 2 號（條件在 CONFIG_LEFT.column.unlock；手數早就夠的舊玩家也是一則一則來，間隔 60 秒）
    { id: 'leftPlo2', when: () => L().phase >= 2 && xpOn() && XPoker.canOpen('plo2') },
    { id: 'leftSd2', when: () => L().phase >= 2 && xpOn() && XPoker.canOpen('sd2') },
    // P13i 天字號桌：條件都到了（「最裡面那間包廂整理好了…」）
    { id: 'leftSvip', when: () => L().phase >= 2 && typeof Svip !== 'undefined' && Svip.canOpen() },
    { id: 'leftPlo5', when: () => xpOn() && XPoker.canBuy(5) },
    { id: 'leftPlo6', when: () => xpOn() && XPoker.canBuy(6) },
  ];
  const NOTICE_IDS = NOTICES.map(n => n.id);
  function tickNotices() {
    const l = L(), s = st();
    NOTICES.forEach(n => { if (!l.shown.includes(n.id) && !l.q.includes(n.id) && n.when()) l.q.push(n.id); });
    while (l.q.length && s.clubAgeSec >= l.nextAt) {
      const id = l.q.shift(), n = NOTICES.find(x => x.id === id);
      if (!n || !n.when()) continue;            // 排隊時條件已經不成立（例如已經開工了）：這則不出
      l.shown.push(id);
      l.nextAt = s.clubAgeSec + C().wing.unlockToastGapSec;
      Bus.emit('leftNotice', { id });
      break;
    }
  }
  const noticeShown = id => on() && !!st() && L().shown.includes(id);

  // ================= 每一步（Sim.step 最後呼叫）=================
  function tick(dt) {
    if (!on() || !st()) return;
    const l = L();
    if (l.bjAt == null && casinoOn() && Casino.isOpen('bj')) l.bjAt = st().clubAgeSec;
    if (l.build && st().clubAgeSec >= l.build.until) {
      const ph = l.build.phase;
      l.phase = Math.max(l.phase, ph); l.build = null;
      Bus.emit('leftBuilt', { phase: ph });
    }
    tickNotices();
    tickSofa(dt);
    // 咖啡：娛樂桌（21 點、百家樂；之後的三公、妞妞也算）的客人會點；撲克客人的部分在 js/food.js
    if (coffeeOn() && casinoOn()) {
      const list = coffeeMenu();
      if (list.length) Casino.KINDS.forEach(k => {
        if (!Casino.isOpen(k)) return;
        const rate = C().coffee.casinoOrdersPerMin * teaMult() / 60 * dt * (typeof Suits !== 'undefined' ? Suits.foodMult() : 1);   // P13e 紅心先生：點單 ×1.5
        Casino.T(k).guests.forEach(g => {
          if (Math.random() >= rate) return;
          const item = list[Math.floor(Math.random() * list.length)];
          sellCasino(k, g, item);
        });
      });
    }
  }
  function sellCasino(k, g, item) {
    const amt = Casino.topBB() * coffeePriceBB(item) * casinoCapScale(k);
    Game.earn(amt);
    if (typeof Sim !== 'undefined' && Sim.logEV) Sim.logEV(amt);
    noteSale(amt);
    g._order = { icon: 'coffee', at: st().clubAgeSec };
    Bus.emit('coffeeSold', { kind: k, amt, guest: g, item });
    return amt;
  }
  // 咖啡賣出一份（娛樂桌、撲克桌都算）：累計份數與收入（咖啡面板用）
  function noteSale(amt) { const c = L().coffee; c.sold++; c.earned += amt; }

  // ================= 離線（只算平均）=================
  // 娛樂桌在座人數 ×1.05（沙發等位；不超過座位數）
  const offlineCasinoFill = (n, seats) => sofaOn() ? Math.min(seats, n * C().sofa.offlineCasinoFillMult) : n;
  // 撲克平均停留 ×(1 ＋ 0.5 × 回流率)
  const offlineStayMult = () => sofaOn() ? 1 + C().sofa.offlineStayMult * returnRate() : 1;
  // 娛樂桌客人點咖啡（一格 w 分鐘）：在座人數 × 0.10 × 下午茶 × 平均售價 × 最高大盲 × 上限係數
  function offlineMinute(w, heat, slotM, fameM, age) {
    if (!coffeeOn() || !casinoOn() || !coffeeMenu().length) return 0;
    let inc = 0;
    Casino.KINDS.forEach(k => {
      if (!Casino.isOpen(k)) return;
      const F = Casino.cfg(k);
      const n = offlineCasinoFill(Casino.fillLookup(Casino.demandD(k, heat, slotM, fameM), F.seats), F.seats);
      inc += n * C().coffee.casinoOrdersPerMin * teaMult(age) * coffeeAvgBB() * Casino.topBB() * casinoCapScale(k, age) * w;
    });
    return inc;
  }
  function afterOffline(coffeeIncome) {
    if (!on() || !st()) return;
    if (coffeeIncome > 0) { L().coffee.earned += coffeeIncome; }
    sofaQ = [];
  }

  // ================= 存檔清洗：舊存檔沒有 left → 預設值（什麼都不白送）；壞資料逐欄修成合法值 =================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  function sanitize(d, s) {
    const n = newState();
    const src = d && d.left && typeof d.left === 'object' ? d.left : null;
    if (src && on()) {
      n.phase = [0, 1, 2].includes(src.phase) ? src.phase : 0;
      const b = src.build;
      if (b && typeof b === 'object' && b.phase === n.phase + 1 && n.phase < 2 && Number.isFinite(b.until)) n.build = { phase: b.phase, until: num(b.until, 0, 0, s.clubAgeSec + C().wing.buildSec) };
      n.bjAt = src.bjAt == null ? null : num(src.bjAt, null, 0, s.clubAgeSec);
      const fac = (x, k) => {
        const o = n[k];
        if (!x || typeof x !== 'object') return;
        o.built = x.built === true && n.phase >= 1;          // 先有一期才有咖啡、沙發
        o.lv = o.built ? int(x.lv, 1, 1, k === 'coffee' ? CONFIG_P5.food.level.max : C().sofa.maxLv) : 1;
        if (k === 'sofa') o.kept = int(x.kept, 0, 0, 1e12);
        else { o.sold = int(x.sold, 0, 0, 1e12); o.earned = num(x.earned, 0, 0); }
      };
      fac(src.sofa, 'sofa'); fac(src.coffee, 'coffee');
      const ids = v => (Array.isArray(v) ? v : []).filter((x, i, a) => NOTICE_IDS.includes(x) && a.indexOf(x) === i);
      n.shown = ids(src.shown);
      n.q = ids(src.q).filter(x => !n.shown.includes(x));
      n.nextAt = num(src.nextAt, 0, 0, s.clubAgeSec + 60);
    }
    // 舊存檔：21 點開著但沒有開張時間 → 用娛樂桌第一次結算的那一分鐘估（沒有就從現在開始算）
    const bj = s.casino && s.casino.bj;
    if (n.bjAt == null && bj && bj.open) n.bjAt = Number.isFinite(s.casino.startMin) ? Math.min(s.clubAgeSec, s.casino.startMin * 60) : s.clubAgeSec;
    if (bj && !bj.open && n.phase === 0) n.bjAt = null;
    s.left = n;
  }

  // ================= 除錯、測試 =================
  const debug = {
    // 21 點已經開張幾秒
    setBjOpenSec(sec) { L().bjAt = st().clubAgeSec - sec; },
    finishBuild() { if (L().build) L().build.until = st().clubAgeSec; },
    get sofaQ() { return sofaQ; },
    clearSofa() { sofaQ = []; },
    sellCasino,
  };

  // ================= 撲克段格子（企劃 16 第 124 節）=================
  // 由上往下要畫哪幾張桌：已開的桌＋下一張（可開桌或鎖牌）；回傳桌的代號，第幾個就是第幾格
  // 唯一例外：第 1 張還沒開時，第 2 張一起顯示。程式還沒做的桌（不在 XPoker.KEYS）跳過
  function column() {
    if (!on() || !xpOn()) return [];
    // P13i 天字號桌（js/svip.js）：要等前置的桌（短牌 2 號）開了才出現在左欄
    const sv = k => k === 'svip' && typeof Svip !== 'undefined' && Svip.on() && (Svip.isOpen() || XPoker.isOpen(C2.unlock.svip.needOpen));
    const C2 = CONFIG_LEFT.column;
    const ks = C2.order.filter(k => XPoker.isKey(k) || sv(k)).slice(0, C2.slotMax);
    let waiting = 0;   // 前面有幾張還沒開
    return ks.filter((k, i) => {
      if (sv(k) ? Svip.isOpen() : XPoker.isOpen(k)) return true;
      const show = waiting === 0 || i === 1;
      waiting++;
      return show;
    });
  }

  return {
    on, newState, column, wingShown, phase, building, bjOpenSec, p1Conds, p2Conds, condsOf, ready, buildCost, startBuild, buildProgress, buildLeftSec,
    facUnlocked, foodOk, coffeeOn, sofaOn, facCost, upCost, maxLv, buildFac, upgradeFac,
    coffeeMenu, coffeePriceBB, coffeeAvgBB, teaTime, teaMult, pokerRate, casinoCapScale, casinoEvPerGuestMin, returnRate, sofaPatience,
    casinoWait, takeSofa, sofaFree, noteSale, noticeShown, NOTICE_IDS,
    tick, offlineCasinoFill, offlineStayMult, offlineMinute, afterOffline, sanitize, debug,
    get S() { return L(); },
    get sofaList() { return sofaQ.slice(); },
  };
})();
