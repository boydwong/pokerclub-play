// P10a 客人小心願的規則（企劃 docs/企劃/6_互動玩法.md 第 44 節；數字在 CONFIG_SOCIAL.wishes）
// 泡泡本身不存檔（重新整理就消失），只存統計 S.wishes = { done, firstShown }。
// 計時只用「畫面開著」的真實時間（main.js 每幀呼叫 frame，切到背景時主迴圈不跑＝自動暫停）。
// 客人身上的小記號（存檔）：wd＝這次來店已經冒過泡泡、bim＝自己的買入倍率（玩大一點 ×1.5）、st0＝坐下時的停留秒數
// 會發出的 Bus 事件：wishShow {w}、wishDone {w, g, ti, tip, open}、wishGone {w}
const Wishes = (() => {
  const W = () => CONFIG_SOCIAL.wishes;
  const PR = () => CONFIG_SOCIAL.proto;
  const st = () => Game.S;
  const on = () => typeof CONFIG_SOCIAL !== 'undefined' && !!CONFIG_SOCIAL.enabled && Game.p4On() && typeof P4 !== 'undefined';
  const unlocked = () => on() && !!st() && st().tables.length >= W().unlockTables;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const typeCfg = id => W().types.find(x => x.id === id);
  const LEGEND = () => typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.legend ? CONFIG_CHARS.legend.id : 'spade';

  let list = [];          // 畫面上的泡泡 { id, type, gid, ti, other:{gid, ti}, age }
  let seq = 0;
  let spawnLeft = null;   // 還要幾秒冒下一個（null＝還沒排）
  let paused = false;     // 小卡開著：所有泡泡停止倒數
  const moves = [];       // 等這手打完才走過去的客人 { gid, fromTi, toTi, h0, wait, done(ok) }

  function fresh() { return { done: 0, firstShown: false }; }
  const WS = () => { const s = st(); if (!s.wishes || typeof s.wishes !== 'object') s.wishes = fresh(); return s.wishes; };

  // ---- 找客人 ----
  function locate(gid) {
    const T = st().tables;
    for (let i = 0; i < T.length; i++) { const g = T[i].guests.find(x => x.id === gid); if (g) return { t: T[i], ti: i, g }; }
    return null;
  }
  const seated = t => t.guests.filter(g => g.phase === 'seated');
  const hasFree = t => Sim.freeSeats(t).length > 0;
  const fullPatience = t => CONFIG.guest.patienceSec * Game.patienceBonus(t);
  const stayRatio = g => g.stayLeft / Math.max(1, g.st0 || (CONFIG.guest.stayMinSec + CONFIG.guest.stayMaxSec) / 2);
  const moving = gid => moves.some(m => m.gid === gid);
  function eligible(g) {
    if (g.phase !== 'seated' || g.wd || moving(g.id) || list.some(w => w.gid === g.id || (w.other && w.other.gid === g.id))) return false;
    if (W().excludeWhale && g.kind === 'whale') return false;
    if (W().excludeLegend && (g.legend || g.typeId === LEGEND())) return false;
    if (W().excludeFriend && g.friend) return false;
    if (g.suit) return false;   // P13e 花色人物不冒心願
    return true;
  }
  const otherTables = (ti, f) => st().tables.map((t, i) => (i !== ti && hasFree(t) && (!f || f(t))) ? i : -1).filter(i => i >= 0);

  // 這種心願的候選人：[{ g, ti, other? }]
  function candidates(type) {
    const out = [], T = st().tables;
    T.forEach((t, ti) => seated(t).forEach(g => {
      if (!eligible(g)) return;
      switch (type) {
        case 'drink': if (stayRatio(g) > 0.3) out.push({ g, ti }); break;
        case 'wait': if (t.state !== 'playing' && g.patienceLeft < fullPatience(t) * (1 - typeCfg('wait').minWaitRatio)) out.push({ g, ti }); break;
        case 'lively': if ((seated(t).length <= typeCfg('lively').maxSeated || t.state !== 'playing') && otherTables(ti).length) out.push({ g, ti }); break;
        case 'raise': if (otherTables(ti, x => x.tierId > t.tierId).length) out.push({ g, ti }); break;
        case 'buddy': {
          T.forEach((t2, ti2) => {
            if (ti2 === ti || !hasFree(t2)) return;
            seated(t2).forEach(b => { if (b.typeId && b.typeId !== LEGEND() && !b.friend && !moving(b.id)) out.push({ g, ti, other: { gid: b.id, ti: ti2 } }); });
          });
          break;
        }
        case 'snack': if (typeof Food !== 'undefined' && Food.built('kitchen')) out.push({ g, ti }); break;
      }
    }));
    return out;
  }
  function weightOf(ty) {
    if (ty.id === 'snack') return typeof Food !== 'undefined' && Food.built('kitchen') ? ty.p5KitchenWeight : ty.weight;
    return ty.weight;
  }
  // 先依權重抽種類，再從符合的客人裡隨機挑一位；都沒人 → null
  function pick(onlyType) {
    let pool = W().types.filter(ty => (onlyType ? ty.id === onlyType : weightOf(ty) > 0));
    while (pool.length) {
      const sum = pool.reduce((a, ty) => a + (onlyType ? 1 : weightOf(ty)), 0);
      let r = Math.random() * sum, ty = pool[pool.length - 1];
      for (const x of pool) { r -= onlyType ? 1 : weightOf(x); if (r < 0) { ty = x; break; } }
      const c = candidates(ty.id);
      if (c.length) { const x = pickOne(c); return { type: ty.id, g: x.g, ti: x.ti, other: x.other || null }; }
      pool = pool.filter(x => x !== ty);
    }
    return null;
  }
  function spawn(onlyType) {
    if (list.length >= W().maxOnScreen) return null;
    const p = pick(onlyType);
    if (!p) return null;
    if (W().oncePerGuestVisit) p.g.wd = true;
    const w = { id: ++seq, type: p.type, gid: p.g.id, ti: p.ti, other: p.other, age: 0 };
    list.push(w);
    WS().firstShown = true;
    Bus.emit('wishShow', { w });
    return w;
  }
  function remove(w, why) {
    const i = list.indexOf(w);
    if (i < 0) return;
    list.splice(i, 1);
    Bus.emit('wishGone', { w, why });
  }

  // 下一個小心願隔幾秒：剛開始玩的前 30 分鐘比較密（W().early）
  function nextGap() {
    const e = W().early, near = e && (st().playSec || 0) < e.playMin * 60;
    return near ? rand(e.intervalSec[0], e.intervalSec[1]) : rand(W().intervalMinSec, W().intervalMaxSec);
  }
  // ---- 每幀（真實時間）。ctx：{ quiet 不冒新泡泡（彈窗、事件卡、升段慶祝、面板開著）}----
  function frame(dtSec, ctx) {
    if (!st()) return;
    if (!unlocked()) { if (list.length) list.slice().forEach(w => remove(w, 'lock')); spawnLeft = null; return; }
    // 泡泡的客人走了、換桌了、開始冒「…」→ 泡泡跟著消失
    list.slice().forEach(w => {
      const L = locate(w.gid);
      if (!L || L.g.phase !== 'seated') { remove(w, 'left'); return; }
      w.ti = L.ti;
      if (w.other) { const O = locate(w.other.gid); if (!O || O.g.phase !== 'seated' || !hasFree(O.t)) { remove(w, 'left'); return; } w.other.ti = O.ti; }
    });
    if (!paused) list.slice().forEach(w => { w.age += dtSec; if (w.age >= W().expireSec) remove(w, 'expire'); });
    runMoves(dtSec);
    // 冒新泡泡
    if (spawnLeft == null) spawnLeft = WS().firstShown ? nextGap() : W().firstDelaySec;
    if (paused || (ctx && ctx.quiet)) return;
    spawnLeft -= dtSec;
    if (spawnLeft > 0) return;
    if (list.length >= W().maxOnScreen) { spawnLeft = W().retrySec; return; }
    spawnLeft = spawn() ? nextGap() : W().retrySec;
  }

  // ---- 完成 ----
  // 可以付錢嗎（花費 U 的倍數 → 金幣；企劃 8 穩定價格）
  const costCoins = m => Price.of(m || 0);
  const canPay = m => st().coins + 1e-6 >= costCoins(m);
  function finish(w, L, tipM, extra) {
    const tip = Price.of(tipM || 0);
    if (tip > 0) Game.earn(tip);
    WS().done++;
    if (L.g.typeId) P4.seeType(L.g.typeId, W().sightOnDone, L.ti, L.g);
    remove(w, 'done');
    const ev = Object.assign({ w, g: L.g, ti: L.ti, tip }, extra || {});
    Bus.emit('wishDone', ev);
    return ev;
  }
  function sellOne(L, cat) {
    const list2 = Food.menuOf(cat);
    if (!list2.length) return 0;
    return Food.sell(L.t, L.ti, L.g, cat, pickOne(list2));
  }
  // 按鈕型的心願（drink、wait A、buddy、snack）。回傳 { ok, err }
  function act(w, opt) {
    if (!list.includes(w)) return { ok: false, err: 'gone' };
    const L = locate(w.gid);
    if (!L) { remove(w, 'left'); return { ok: false, err: 'gone' }; }
    const cfg = typeCfg(w.type);
    if (w.type === 'drink') {
      const bar = typeof Food !== 'undefined' && Food.built('bar') && cfg.p5Bar;
      if (!bar && !canPay(cfg.cost.m)) return { ok: false, err: 'money' };
      if (bar) sellOne(L, 'bar'); else Game.spend(costCoins(cfg.cost.m));
      L.g.stayLeft *= cfg.stayMult;
      return { ok: true, ev: finish(w, L, bar ? cfg.p5Bar.tipM : cfg.tipM) };
    }
    if (w.type === 'wait' && opt === 'tea') {
      if (!canPay(cfg.cost.m)) return { ok: false, err: 'money' };
      Game.spend(costCoins(cfg.cost.m));
      L.g.patienceLeft = Math.max(L.g.patienceLeft, fullPatience(L.t));
      return { ok: true, ev: finish(w, L, cfg.tipM) };
    }
    if (w.type === 'snack') {
      if (typeof Food === 'undefined' || !Food.built('kitchen')) return { ok: false, err: 'gone' };
      sellOne(L, 'kitchen');
      L.g.stayLeft *= cfg.stayMult;
      return { ok: true, ev: finish(w, L, cfg.tipM) };
    }
    if (w.type === 'buddy') {
      const O = w.other && locate(w.other.gid);
      if (!O || !hasFree(O.t)) { remove(w, 'left'); return { ok: false, err: 'noseat' }; }
      queueMove(w, L, O.ti, cfg.tipM, { stayM: cfg.stayMult, otherGid: O.g.id });
      return { ok: true, moving: true };
    }
    return { ok: false, err: 'bad' };
  }
  // 換桌型（lively、raise、wait B）：哪些桌可以點（i → { ok, free }）
  function targets(w) {
    const L = locate(w.gid);
    if (!L) return [];
    return st().tables.map((t, i) => {
      if (i === L.ti) return null;
      const free = Sim.freeSeats(t).length;
      let ok = free > 0;
      if (w.type === 'raise' && t.tierId <= L.t.tierId) return null;
      if (!['lively', 'raise', 'wait'].includes(w.type)) return null;
      return { i, ok, free };
    }).filter(Boolean);
  }
  const needsTable = w => w && ['lively', 'raise', 'wait'].includes(w.type) && (w.type !== 'wait' || targets(w).some(x => x.ok));
  function chooseTable(w, toTi) {
    if (!list.includes(w)) return { ok: false, err: 'gone' };
    const L = locate(w.gid);
    if (!L) { remove(w, 'left'); return { ok: false, err: 'gone' }; }
    const tg = targets(w).find(x => x.i === toTi);
    if (!tg) return { ok: false, err: 'bad' };
    if (!tg.ok) return { ok: false, err: 'full' };
    const cfg = typeCfg(w.type);
    queueMove(w, L, toTi, w.type === 'lively' ? 0 : cfg.tipM, { lively: w.type === 'lively', buyInM: w.type === 'raise' ? cfg.buyInMult : 0 });
    return { ok: true, moving: true };
  }

  // ---- 換桌：這手打完才起身（不算離開、不會被算成流失），保留剩餘停留和買入 ----
  function queueMove(w, L, toTi, tipM, opt) {
    remove(w, 'moving');
    moves.push({ w, gid: L.g.id, fromTi: L.ti, toTi, h0: L.t.hands, wait: 0, tipM, lively: !!opt.lively, stayM: opt.stayM || 0, otherGid: opt.otherGid || null, buyInM: opt.buyInM || 0 });
    runMoves(0);
  }
  function runMoves(dtSec) {
    for (let i = moves.length - 1; i >= 0; i--) {
      const m = moves[i];
      const L = locate(m.gid);
      if (!L || L.g.phase !== 'seated') { moves.splice(i, 1); continue; }   // 這段時間他自己走了
      m.wait += dtSec;
      const handOver = L.t.state !== 'playing' || L.t.hands > m.h0 || m.wait >= PR().policyMaxMoveWaitSec;
      if (!handOver) continue;
      moves.splice(i, 1);
      doMove(m, L);
    }
  }
  function doMove(m, L) {
    const T = st().tables, to = T[m.toTi];
    const free = to ? Sim.freeSeats(to) : [];
    if (!free.length) { Bus.emit('wishNoSeat', { ti: L.ti, g: L.g }); return; }
    const fromN = seated(L.t).length - 1;
    const before = seated(to).length, minP = Game.tierOf(to).minPlayers;
    L.t.guests.splice(L.t.guests.indexOf(L.g), 1);
    const g = L.g, fromSeat = g.seat;
    // 真的換到目標桌這一刻才給效果
    if (m.buyInM) { g.bim = Math.max(g.bim || 1, m.buyInM); g.buyIn = Math.round(g.buyIn * m.buyInM); }
    if (m.stayM) { g.stayLeft *= m.stayM; const O = m.otherGid && locate(m.otherGid); if (O) O.g.stayLeft *= m.stayM; }
    g.seat = free[Math.floor(Math.random() * free.length)];
    g.phase = 'walkIn';
    g._path = Scene.pathSeatToSeat ? Scene.pathSeatToSeat(L.ti, fromSeat, m.toTi, g.seat) : null;
    g.d = 0;
    to.guests.push(g);
    let tipM = m.tipM, open = false;
    if (m.lively) {
      const cfg = typeCfg('lively');
      if (to.state !== 'playing' && before < minP && before + 1 >= minP) { open = true; tipM = cfg.tipOpenM; P4.addHeat(cfg.heatOnOpen, 'wish'); }
      else if (before + 1 > fromN) tipM = cfg.tipBetterM;
      else tipM = 0;
    }
    finish(m.w, { t: to, ti: m.toTi, g }, tipM, { open, moved: true });
  }

  // 卡片開著：所有泡泡停止倒數
  function setPaused(v) { paused = !!v; }

  // ---- 存檔清洗 ----
  function sanitize(d, s) {
    const x = d && d.wishes && typeof d.wishes === 'object' ? d.wishes : {};
    s.wishes = { done: Number.isInteger(x.done) && x.done >= 0 ? Math.min(x.done, 1e9) : 0, firstShown: x.firstShown === true };
  }
  function reset() { list = []; moves.length = 0; spawnLeft = null; paused = false; }

  const debug = {
    spawn(type) { const w = spawn(type || null); return w ? { id: w.id, type: w.type, gid: w.gid } : null; },
    clear() { list.slice().forEach(w => remove(w, 'debug')); },
    setSpawnLeft(v) { spawnLeft = v; },
    candidates: type => candidates(type).length,
  };

  return {
    on, unlocked, fresh, frame, act, targets, needsTable, chooseTable, locate, canPay, costCoins, typeCfg, setPaused, sanitize, reset, remove, debug,
    get list() { return list; }, get moves() { return moves; }, get spawnLeft() { return spawnLeft; }, get paused() { return paused; },
    get S() { return WS(); },
  };
})();
