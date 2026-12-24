// 場務經理處理信封（企劃 docs/企劃/15_經理處理信封.md 第 114～118 節）
// - 畫面開著：信封出現 60 秒（或「馬上處理」3 秒）沒點 → 經理照建議清單選（js/p4.js tick 會問這裡要等幾秒、選哪個）
// - 離開 60 秒～30 分鐘：桌上那封在「剩下的等待秒數」到時處理；不產生新信封
// - 離開 30 分鐘以上：先處理桌上那封，再照 114-2 的頻率產生離線信封（只算前 8 小時、一次最多 6 封、24 小時最多 12 封）
// - 每封都記在 S.events.mgr.log（只存卡號和數字，畫面在 js/mgrui.js 組句子）
// 數字全部在 CONFIG_P5.staff.manager（js/config.js）
const Mgr = (() => {
  const M = () => CONFIG_P5.staff.manager;
  const st = () => Game.S;
  const E = () => st().events;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];
  const on = () => typeof CONFIG_P5 !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on() && Game.p4On();
  const hired = () => on() && st().manager === true;

  // 存檔欄位（舊存檔讀檔時已在 js/state.js 補好；保險起見這裡再補）
  function data() {
    const e = E();
    if (!e.mgr || typeof e.mgr !== 'object') e.mgr = { mode: M().defaultMode, log: [], boost: 0, seenAt: 0, offAt: [] };
    return e.mgr;
  }
  const mode = () => (M().waitSec[data().mode] != null ? data().mode : M().defaultMode);
  const waitSec = () => M().waitSec[mode()];
  function setMode(m) { if (M().waitSec[m] == null) return false; data().mode = m; return true; }
  // 紀錄的時間用伺服器時間（S.simServerTime 跟著畫面前的真實時間往前走）；還沒拿到伺服器時間才用裝置時間
  const serverNow = () => (st().simServerTime != null ? st().simServerTime : DeviceClock.now());

  // ================= 選哪個選項、花錢上限（企劃 116）=================
  const defaultIdx = card => Math.max(0, card.options.findIndex(o => o.isDefault));
  // 一次最多花當時現金的 10%，而且錢要夠
  const okCost = (cost, cash) => cost <= 0 || (cost <= cash * M().maxCostOfCash + 1e-6 && cost <= cash + 1e-6);
  // 免費選項：autoPickFree → 預設選項 → 第一個不花錢的
  function freeIdx(card, P) {
    const f = M().autoPickFree[card.id];
    if (f != null && card.options[f] && P4.costOf(card.options[f], P) <= 0) return f;
    const d = defaultIdx(card);
    if (P4.costOf(card.options[d], P) <= 0) return d;
    const i = card.options.findIndex(o => P4.costOf(o, P) <= 0);
    return i < 0 ? d : i;
  }
  // 線上：經理選哪個（超過現金一成或錢不夠 → 免費選項）
  function pickOnline(card, P) {
    let idx = M().autoPick[card.id];
    if (idx == null || !card.options[idx]) idx = defaultIdx(card);
    if (!okCost(P4.costOf(card.options[idx], P), st().coins)) idx = freeIdx(card, P);
    return idx;
  }

  // ================= 紀錄 =================
  function record(x) {
    const m = data(), L = M().log;
    m.log.push(x);
    m.log.sort((a, b) => a.at - b.at);
    const newest = m.log[m.log.length - 1].at;
    m.log = m.log.filter(y => y.at >= newest - L.days * 86400e3).slice(-L.max);
  }
  const r2 = v => Math.round(v * 100) / 100;
  // 線上經理代選完（P4.autoResolve 呼叫）：p／e 只算卡片直接的金幣效果
  let lastNote = null;
  function logOnline(card, idx, P, happened, heatDelta) {
    const opt = card.options[idx];
    let p = 0, e = 0;
    const coin = f => {
      if (f.t === 'roll') { if (happened === true || happened === false) (happened ? f.win : f.lose).forEach(coin); return; }   // 企劃 17：擲中的那一邊
      if (f.t !== 'coins') return;
      if (f.chance != null && happened === false) return;
      const v = Price.of(Math.abs(f.m), P.u > 0 ? P.u : undefined);
      if (f.m < 0) { if (f.chance == null) p += v; } else e += v;
    };
    opt.effects.forEach(coin);
    const x = { at: serverNow(), id: card.id, o: idx, p, e, h: r2(heatDelta || 0), off: false };
    if (happened === true || happened === false) x.r = happened;
    if (P.table != null) x.tb = P.table;
    if (P.guest) x.g = P.guest;
    record(x);
    lastNote = x;
    return x;
  }

  // ================= 離線（Sim.offlineCalc 呼叫）=================
  // 熱度直接改 S.heat（夾在 0～150），不走會跳動畫或小提示的路徑；回傳實際增減
  function heatRaw(v) {
    if (!v) return 0;
    const H = CONFIG.heat, b = st().heat;
    st().heat = Math.max(H.min, Math.min(H.max, b + v));
    return st().heat - b;
  }
  // 離線抽卡條件：只看不需要真實桌況的（段位、桌數、擁有的盲注、圖鑑收錄、當時熱度）；「有桌滿了」「有人在打」這類當作成立
  function offCond(card) {
    const c = card.cond || {}, s = st(), T = s.tables;
    if (!T.length) return null;
    if (card.chain || P4.isChainCat(card)) return null;            // 企劃 17：連續事件離線不出（留給老闆親自看）
    if (c.npcSeated || c.casinoSeated) return null;                 // 要看真的誰坐在哪，離線不抽
    if (!P4.condMisc(c)) return null;                               // 蓋了設施、收錄、特殊桌、花色人物、踢館…
    if (c.minTables && T.length < c.minTables) return null;
    if (c.minFameLv && s.fameTierLv < c.minFameLv) return null;
    if (c.fameLvMin && s.fameTierLv < c.fameLvMin) return null;
    if (c.minTierOwned && !T.some(t => t.tierId >= c.minTierOwned)) return null;
    if (c.hasTierMin && !T.some(t => t.tierId >= c.hasTierMin)) return null;
    if (c.heatBarShown && !Game.heatVisible()) return null;
    if (c.heatBelow != null && s.heat >= c.heatBelow) return null;
    if (c.collected && !P4.got(c.collected)) return null;
    let table = null, guest = null, dealer = null;
    const idx = T.map((t, i) => i);
    if (c.dealerSeated) { const l = P4.seatedDealers(); if (!l.length) return null; const p = pickOne(l); table = p.ti; dealer = p.id; }
    if (card.id === 15) { let b = 0; T.forEach((t, i) => { if (t.tierId > T[b].tierId) b = i; }); table = b; }        // 盲注最高的桌
    else if (card.id === 17) { let lo = 0; T.forEach((t, i) => { if (t.tierId < T[lo].tierId) lo = i; }); table = lo; } // 盲注最低的桌
    else if (card.id === 3) {                                                                                          // 排除穩重荷官的桌
      const ok = idx.filter(i => !(typeof Dealers !== 'undefined' && Dealers.steadyAt(i)));
      if (!ok.length) return null;
      table = pickOne(ok);
    } else if (table == null && (P4.hasPh(card, '{table}') || c.anyTableFull || c.anyTablePlaying || c.tableSeatedAtLeast)) table = pickOne(idx);
    // {guest}：隨機一位已收錄的常客（#6 從林伯、阿明裡挑已收錄的）；沒有人已收錄 → 不抽
    if (c.collectedAny) { const l = c.collectedAny.filter(P4.got); if (!l.length) return null; guest = pickOne(l); }
    else if (P4.hasPh(card, '{guest}') && P4.guestOfPool(card, []) !== undefined) guest = P4.guestOfPool(card, []);   // 企劃 17：指定的路人
    else if (P4.hasPh(card, '{guest}')) {
      const all = CONFIG_P4.guests.types.filter(ty => P4.got(ty.id));
      const reg = all.filter(ty => !ty.whale);
      const l = reg.length ? reg : all;
      if (!l.length) return null;
      guest = pickOne(l).id;
    }
    return dealer ? { table, guest, dealer } : { table, guest };
  }
  // 照 115-2 結算一封（u：價格單位；桌上那封用它出現時的 u）
  function applySettle(plan, card, set, ctx, at, u) {
    const pay = set.pay ? Price.of(set.pay, u) : 0, gain = set.gain ? Price.of(set.gain, u) : 0;
    const h = heatRaw(set.heat || 0);
    if (set.sight && ctx.guest) P4.seeType(ctx.guest, set.sight, null, null);
    plan.net += gain - pay; plan.pay += pay; plan.gain += gain;
    const o = M().autoPick[card.id];
    const x = { at, id: card.id, o: card.options[o] ? o : defaultIdx(card), p: pay, e: gain, h: r2(h), off: true };
    if (ctx.table != null) x.tb = ctx.table;
    if (ctx.guest) x.g = ctx.guest;
    plan.log.push(x);
  }
  // 離線信封：抽一張可抽的卡（權重、冷卻、最近 5 張不重複和線上共用；太貴的這次不抽）
  function drawOffline(plan, at, ageAt, cash) {
    const m = data(), O = M().offline, e = E();
    m.offAt = m.offAt.filter(x => x > at - 86400e3);
    if (m.offAt.length >= O.maxPer24h) return;
    const pool = [];
    Object.keys(O.settle).forEach(k => {
      const id = Number(k), card = P4.cardOf(id), set = O.settle[k];
      if (!card) return;
      if (!okCost(set.pay ? Price.of(set.pay) : 0, cash)) return;
      const ctx = offCond(card);
      if (ctx) pool.push({ card, set, ctx });
    });
    // 企劃 17 第 135 節：冷卻、最近看過降權、沒看過優先、分類輪替，和線上同一套（P4.weighPick）
    // 但離線只用第 0 層（44 小時），不放寬：抽不到這一封就不處理（Thor 12/23：一晚 6 封會很快把冷卻短的舊卡重複抽）
    const pick = P4.weighPick(pool, ageAt, 0);
    if (!pick) return;
    P4.markSeen(pick.card, ageAt, P4.pickTx(pick.card));
    m.offAt.push(at);
    applySettle(plan, pick.card, pick.set, pick.ctx, at, undefined);
  }
  // 離開時桌上那封（114-4）：在離線清單裡 → 照清單；不在（或太貴）→ 免費選項，只結算金幣和熱度
  function settleDesk(plan, P, at, cash) {
    const card = P4.cardOf(P.id);
    if (!card) return;
    const set = M().offline.settle[card.id], u = P.u > 0 ? P.u : undefined;
    const ctx = { table: P.table, guest: P.guest };
    if (set && okCost(set.pay ? Price.of(set.pay, u) : 0, cash)) { applySettle(plan, card, set, ctx, at, u); plan.desk = plan.log[plan.log.length - 1]; return; }
    const idx = freeIdx(card, P);
    let pay = 0, gain = 0, h = 0, hap;
    const walk = f => {
      if (f.t === 'roll') { const hit = Math.random() < f.p; hap = hit; (hit ? f.win : f.lose).forEach(walk); return; }   // 企劃 17：擲一次
      if (f.t === 'later') return;
      if (f.chance != null) { const hit = Math.random() < f.chance; hap = hit; if (!hit) return; }
      if (f.t === 'coins') { const v = Price.of(Math.abs(f.m), u); if (f.m < 0) pay += v; else gain += v; }
      else if (f.t === 'heat') h += heatRaw(f.v);
      else if (f.t === 'leave' && f.alsoHeat) h += heatRaw(f.alsoHeat);
    };
    card.options[idx].effects.forEach(walk);
    if (!okCost(pay, cash)) pay = 0;   // 保險：免費選項本來就不花錢
    plan.net += gain - pay; plan.pay += pay; plan.gain += gain;
    const x = { at, id: card.id, o: idx, p: pay, e: gain, h: r2(h), off: true };
    if (hap === true || hap === false) x.r = hap;
    if (P.table != null) x.tb = P.table;
    if (P.guest) x.g = P.guest;
    plan.log.push(x);
    plan.desk = x;
  }

  // offlineCalc 一開始：排好這次離開的信封時刻（從離開那一刻起算第幾秒）。沒請經理 → null（和以前完全一樣）
  function offBegin(awaySec, capSec) {
    if (!hired() || !P4.eventsUnlocked()) return null;
    const s = st();
    const plan = { leaveAt: serverNow() - awaySec * 1000, ageStart: s.clubAgeSec, ev: [], log: [], boost: 0, net: 0, pay: 0, gain: 0, desk: null, away: awaySec };
    // 桌上那封：卡片正打開、頁面也沒重新整理 → 經理不碰
    const P = E().pending, cardOpen = typeof P4UI !== 'undefined' && P4UI.cardOpen;
    if (P && !cardOpen && !P4.isChainCat(P4.cardOf(P.id))) {   // 企劃 17：連續事件的卡留給老闆親自看，經理離線不碰
      const rem = Math.max(0, Math.min(capSec - 0.001, waitSec() - (P.shown || 0)));
      plan.ev.push({ sec: rem, desk: Object.assign({}, P) });
      E().pending = null;
      E().nextAt = (s.onSec || 0) + rand(CONFIG_P4.events.intervalMinSec, CONFIG_P4.events.intervalMaxSec);   // 處理完照舊等 8～15 分鐘
    }
    const O = M().offline;
    if (awaySec >= O.minAwaySec) {
      // 第 1 封一定落在離開時間內（離開剛好 30 分鐘也有 1 封）
      let t = Math.min(rand(O.firstMinSec, Math.min(O.firstMaxSec, capSec)), capSec - 1);
      for (let n = 0; t < capSec && n < O.maxPerAway; n++) { plan.ev.push({ sec: t }); t += rand(O.intervalMinSec, O.intervalMaxSec); }
    }
    plan.ev.sort((a, b) => a.sec - b.sec);
    return plan;
  }
  // 每一分鐘（el＝離開後第幾秒，cash＝離開時的金幣＋到這一刻為止的離線收益）：處理落在這一分鐘的信封
  function offStep(plan, el, dtSec, cash) {
    while (plan.ev.length && plan.ev[0].sec < el + dtSec) {
      const ev = plan.ev.shift();
      const at = Math.round(plan.leaveAt + ev.sec * 1000), money = cash + plan.net;
      if (ev.desk) settleDesk(plan, ev.desk, at, money);
      else drawOffline(plan, at, plan.ageStart + ev.sec, money);
    }
  }
  // offlineCalc 最後（離線收益已入帳）：信封的花費、收入當場入帳，紀錄寫進存檔（和離線收益同一次存檔）
  // 花費直接扣（不呼叫 Game.spend：那會記成「同步後花過錢」，換裝置時多跳一次選進度；這筆是離線結算，不是玩家花的）
  function offEnd(plan, cash) {
    while (plan.ev.length) offStep(plan, plan.ev[0].sec, 1, cash);   // 保險：理論上迴圈都處理完了
    const s = st();
    if (plan.gain > 0) Game.earn(plan.gain);
    if (plan.pay > 0) s.coins = Math.max(0, s.coins - plan.pay);
    plan.log.forEach(record);
    data().boost += Math.max(0, plan.boost);
    return { n: plan.log.length, pay: plan.pay, gain: plan.gain, boost: Math.max(0, plan.boost), desk: plan.desk, log: plan.log.slice() };
  }

  // ================= 查詢 =================
  const unseen = () => data().log.filter(x => x.at > (data().seenAt || 0));
  function markSeen() {
    const m = data();
    if (m.log.length) m.seenAt = Math.max(m.seenAt || 0, m.log[m.log.length - 1].at);
    m.boost = 0;
  }
  // 開除經理：紀錄、累計清空，模式回預設；24 小時額度（offAt）保留，開除再請不會重算
  function reset() {
    const m = data();
    m.log = []; m.boost = 0; m.seenAt = 0; m.mode = M().defaultMode;
  }
  if (typeof Bus !== 'undefined') Bus.on('managerFire', () => { if (Game.S) reset(); });

  return {
    hired, data, mode, waitSec, setMode, pickOnline, freeIdx, logOnline, record, offBegin, offStep, offEnd, offCond,
    unseen, markSeen, reset, serverNow,
    takeNote() { const x = lastNote; lastNote = null; return x; },
  };
})();
