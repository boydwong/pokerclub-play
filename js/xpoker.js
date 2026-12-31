// P13c 特殊撲克桌：奧馬哈桌（4／5／6 張手牌，可切換）、短牌桌（6+ 德州）
// 規格：docs/企劃/9_左側擴建.md 第 86～88、91、92-2 節；數字全部在 CONFIG_LEFT（omaha、shortdeck、bbjOmaha、xp）
// 放在左欄撲克段（不在 S.tables 裡）：不算「第 N 張桌」、不佔 8 張名額、不算進大盲加總（U、保險箱、公開資料 look 都不變），
//   但手數算進名氣（S.totalHands）。客人、抽水、大底池、座椅、荷官、時段、熱度沿用撲克桌那一套。
// P13h 多了奧馬哈 2 號、短牌 2 號（企劃 16 第 124-3、125 節；數字在 CONFIG_LEFT.second、column.unlock）
// 種類看 t.kind（'plo'／'sd'），位置看 t.id（'plo'／'sd'／'plo2'／'sd2'）：荷官、座標、跳字、離線明細一律用 id
// 存檔：S.xt = { plo, sd, plo2, sd2 }，每個是桌或 null（沒開）；桌＝撲克桌的欄位＋{ kind, id, variant, owned, switchAt, pend }
// 畫面：場景 js/leftpx.js（drawSpecial）＋js/scene.js（xpView）；面板、地圖標籤 js/leftui.js
// 會發出的 Bus 事件：xpOpen {k}、xpHand {k, table, rake, players, bigPot, bbj}、xpBuy {v}、xpSwitch {k, from, to}（k＝位置）
//   客人進出照樣發 guestArrive／guestLeave（table＝這張桌；圖鑑、沙發回流照常，S.tables.indexOf 會是 −1）
const XPoker = (() => {
  const C = () => CONFIG_LEFT;
  const KEYS = ['plo', 'sd', 'plo2', 'sd2'];   // 位置代號，順序同左欄由上往下
  const secondOf = k => (isKey(k) && C().second[k]) || null;                        // 2 號桌的設定；1 號桌＝null
  const kindOf = k => { const x = secondOf(k); return x ? x.kind : k; };             // 位置 → 種類
  const on = () => typeof Left !== 'undefined' && Left.on();
  const st = () => Game.S;
  const rand = (a, b) => a + Math.random() * (b - a);
  const p4 = () => Game.p4On() && typeof P4 !== 'undefined';
  const isKey = k => KEYS.includes(k);

  // ================= 資料 =================
  function newState() { return KEYS.reduce((o, k) => { o[k] = null; return o; }, {}); }
  const X = () => { const s = st(); if (!s.xt || typeof s.xt !== 'object') s.xt = newState(); return s.xt; };
  const T = k => (on() && st() && isKey(k) ? X()[k] : null);
  const isOpen = k => !!T(k);
  const list = () => (on() && st() ? KEYS.map(k => X()[k]).filter(Boolean) : []);
  const openCount = () => list().length;
  const cfgOf = k => kindOf(k) === 'plo' ? C().omaha : C().shortdeck;
  // s：要看的那份狀態（讀檔時 Game.S 還沒建好，一定要傳讀進來的那份；沒傳＝目前的遊戲）
  const topTierId = s => { const tb = s && Array.isArray(s.tables) ? s.tables : []; return tb.reduce((m, t) => Math.max(m, (t && t.tierId) || 1), 1); };
  // 開桌盲注：1 號＝店內最高；2 號＝前一級，最低第 1 級
  const startTierId = (k, s) => Math.max(1, topTierId(s || st()) + (secondOf(k) ? C().second.startTierOffset : 0));
  function newTable(k, s) {
    const plo = kindOf(k) === 'plo';
    return {
      kind: kindOf(k), id: k, tierId: startTierId(k, s), tableLevel: 1, serviceLv: 0, guests: [], state: 'waiting', handTimer: 0, hands: 0, noRake: 0, pausedUntil: 0,
      variant: plo ? C().omaha.startVariant : null,   // 奧馬哈現在幾張（4／5／6）
      owned: plo ? [C().omaha.startVariant] : [],      // 買過的張數
      switchAt: null,                                          // 上次切換生效的俱樂部秒數（冷卻用）
      pend: null,                                              // 等著切換成幾張（這手打完、人數夠少才換）
    };
  }

  // ================= 桌的數值 =================
  // 這張桌現在的設定：奧馬哈＝那個張數的 variants[v]；短牌＝shortdeck
  const V = t => t.kind === 'plo' ? C().omaha.variants[t.variant] : C().shortdeck;
  const seatsOf = t => V(t).seats;
  const seatSetOf = n => C().xp.seatSets[n] || C().xp.seatSets[9];
  const seatSet = t => seatSetOf(seatsOf(t));
  const minPlayers = t => V(t).minPlayers || Game.tierOf(t).minPlayers;
  const holeOf = t => t.kind === 'plo' ? t.variant : 2;
  const label = t => t.kind === 'plo' ? 'PLO' + t.variant : '6+';
  // 桌名（傳桌或位置代號）：2 號有自己的名字；同種類的 2 號開了之後，原本那張顯示「奧馬哈 1 號」
  function nameOf(t) {
    const k = typeof t === 'string' ? t : t.id, me = secondOf(k);
    if (me) return me.name;
    const k2 = KEYS.find(x => secondOf(x) && kindOf(x) === k && isOpen(x));
    return k2 ? secondOf(k2).firstName : cfgOf(k).name;
  }
  const seatedOf = t => t.guests.filter(g => g.phase === 'seated');
  function freeSeats(t) {
    const used = new Set(t.guests.map(g => g.seat));
    return seatSet(t).filter(i => !used.has(i));
  }
  // 參加壞牌彩池嗎：奧馬哈參加；短牌不參加（不提撥、不觸發、客人沒有停留扣減、看板不吸客；企劃 88-2）
  const bbjJoin = t => t.kind === 'plo';
  const jpOn = () => typeof Jackpot !== 'undefined';
  const attract = t => bbjJoin(t) && jpOn() ? Jackpot.attractMult() : 1;
  // 座椅舒適＋彩池停留扣減（短牌把彩池扣減拿掉）
  const stayBonus = t => Game.stayBonus(t) / (!bbjJoin(t) && jpOn() ? Jackpot.stayMult() : 1);
  // 每手秒數：荷官（沒有就是代班 12 秒）× 這種桌的倍率 × 事件效果（只有全店的）
  const baseHandSec = t => Game.baseHandSec(t) * V(t).handSecMult;
  const handSec = t => baseHandSec(t) * Game.modMult('handTimeMult', t);
  // 來客倍率：照種類；2 號桌再 ×0.85（線上、離線共用）
  const arrivalMultOf = t => V(t).arrivalMult * (secondOf(t.id) ? C().second.arrivalMult : 1);
  function arrivalPerMin(t) {
    return Game.tierOf(t).arrivalPerMin * arrivalMultOf(t) * Game.heatMult() * Game.fameMult() * Game.slotMult() * Game.openingMult()
      * Game.modMult('arrivalMult', t) * attract(t);
  }
  // 每手抽水：底池＝大盲 × 每人底池 × 人數（奧馬哈 3.6／4.2／5.5、短牌 3.5），抽水 5%、上限 3 大盲（和德州一樣）
  function rakeFor(t, n, potAdd) {
    const tier = Game.tierOf(t), c = CONFIG.table;
    const gs = seatedOf(t);
    const gm = gs.length ? gs.reduce((a, g) => a + (g.bim || 1), 0) / gs.length : 1;
    const pot = tier.bb * V(t).potPerPlayerBB * n * Math.max(0, 1 + (potAdd || 0)) * (typeof Policy !== 'undefined' ? Policy.potMult(gm) : 1);
    const base = Math.min(pot * c.rakeRate, tier.bb * c.rakeCapBB);
    return base * Game.levelMult(t.tableLevel) * Game.modMult('rakeMult', t) * (1 + Game.codexRakeBonus()) * (typeof Chars !== 'undefined' ? Chars.rakeMultAt(t) : 1)
      * (typeof Repute !== 'undefined' ? Repute.mult() : 1);   // 好口碑
  }
  // 面板用：坐滿時每分鐘抽水（不含大底池）
  const fullRakePerMin = t => rakeFor(t, seatsOf(t), 0) * 60 / handSec(t);

  // ================= 開桌 =================
  const phase2 = () => on() && !!st() && Left.phase() >= 2;
  const sdTablesOk = () => st().tables.length >= C().unlock.shortdeck.pokerTables;
  // 2 號桌的條件（企劃 124-3；順序就是鎖牌先寫哪個）：{ id, ok, n 條件名稱, v 現在, lock 鎖牌上的字 }；1 號桌回傳空的
  const fillT = (s, o) => Object.keys(o).reduce((a, k) => a.replace('{' + k + '}', o[k]), s);
  const wan = n => String(Math.floor(n / 1000) / 10);   // 幾萬手（小數一位、只捨不進，才不會還沒到就寫 35 萬）
  function condsOf(k) {
    const U = secondOf(k) && C().column.unlock[k], s = st(), T2 = C().text;
    if (!U || !s) return [];
    const out = [];
    if (Game.p4On()) { const lv = s.fameTierLv || 1; out.push({ id: 'fame', ok: lv >= U.fameLv, n: '名氣段位 ' + U.fameLv, v: String(lv), lock: fillT(T2.fameLock, { n: U.fameLv, m: lv }) }); }
    out.push({ id: 'hands', ok: s.totalHands >= U.totalHands, n: '累計 ' + wan(U.totalHands) + ' 萬手', v: wan(s.totalHands) + ' 萬', lock: fillT(T2.handsLock, { n: wan(U.totalHands), k: wan(s.totalHands) }) });
    out.push({ id: 'open', ok: isOpen(U.needOpen), n: nameOf(U.needOpen) + '已開', v: isOpen(U.needOpen) ? '' : '還沒開', lock: fillT(T2.openLock, { name: nameOf(U.needOpen) }) });
    return out;
  }
  const lockText = k => { const c = condsOf(k).find(x => !x.ok); return c ? c.lock : ''; };
  const unlocked = k => secondOf(k) ? phase2() && condsOf(k).every(c => c.ok) : k === 'plo' ? phase2() : phase2() && sdTablesOk();
  const canOpen = k => isKey(k) && !isOpen(k) && unlocked(k);
  const openCost = k => Price.of((secondOf(k) || cfgOf(k)).costU);
  function openTable(k) {
    if (!canOpen(k)) return false;
    if (!Game.spend(openCost(k))) return false;
    const t = newTable(k);
    if (t.kind === 'plo') t.owned = ownedOf(t).slice();   // 奧馬哈 2 號：1 號買過的張數直接能用
    X()[k] = t;
    Bus.emit('xpOpen', { k });
    return true;
  }

  // ================= 奧馬哈：張數買斷、切換（企劃 86-2）=================
  // 每張桌各自選張數、各自冷卻；買斷是兩張奧馬哈桌共用（shareVariants：買的時候每張桌都記）
  // 下面函式的 k＝哪張奧馬哈桌（沒傳＝1 號）
  const omTables = () => list().filter(t => t.kind === 'plo');
  const sharing = t => C().second.shareVariants ? omTables().concat(omTables().includes(t) ? [] : [t]) : [t];
  const ownedOf = t => sharing(t).reduce((a, x) => a.concat(x.owned), []).filter((v, i, a) => a.indexOf(v) === i).sort();
  const om = k => { const t = T(k || 'plo'); return t && t.kind === 'plo' ? t : null; };
  const VARIANTS = [4, 5, 6];
  const vcfg = v => C().omaha.variants[v];
  const buyCost = v => Price.of(vcfg(v).buyU || 0);
  const owns = (v, k) => { const t = om(k); return !!t && t.owned.includes(v); };
  const lvOk = (v, k) => { const t = om(k); return !!t && sharing(t).some(x => x.tableLevel >= (vcfg(v).atTableLv || 0)); };   // 任一張奧馬哈桌等級夠就能買（買了兩桌都能用）
  const canBuy = (v, k) => VARIANTS.includes(v) && !!om(k) && !owns(v, k) && lvOk(v, k);
  function buyVariant(v, k) {
    if (!canBuy(v, k)) return false;
    if (!Game.spend(buyCost(v))) return false;
    sharing(om(k)).forEach(t => { if (!t.owned.includes(v)) { t.owned.push(v); t.owned.sort(); } });
    Bus.emit('xpBuy', { v });
    return true;
  }
  const coolLeft = t => (t && t.switchAt != null) ? Math.max(0, t.switchAt + C().omaha.switchCooldownSec - st().clubAgeSec) : 0;
  // 等切換時還要幾位客人離開（0＝不用等）
  const waitFor = t => (t && t.pend) ? Math.max(0, t.guests.length - vcfg(t.pend).seats) : 0;
  // 點「N 張」：買過的才能點；冷卻中不能點；點目前的張數＝取消等待中的切換
  function requestSwitch(v, k) {
    const t = om(k);
    if (!t || !t.owned.includes(v)) return false;
    if (v === t.variant) { t.pend = null; return true; }
    if (coolLeft(t) > 0) return false;
    t.pend = v;
    if (t.state !== 'playing') tryApply(t);   // 沒在打牌：人數夠少就馬上換
    return true;
  }
  function cancelSwitch(k) { const t = om(k); if (!t || !t.pend) return false; t.pend = null; return true; }
  // 這手打完（或桌子沒在打）時呼叫：人數 ≤ 新座位才換，不趕人
  function tryApply(t) {
    if (!t || t.kind !== 'plo' || !t.pend) return false;
    const to = t.pend, set = seatSetOf(vcfg(to).seats);
    if (t.guests.length > set.length) return false;
    const from = t.variant;
    // 換座位：已經在新座位上的人不動，其他人搬到空的新座位
    const used = new Set();
    const stay = t.guests.filter(g => set.includes(g.seat) && !used.has(g.seat) && used.add(g.seat));
    t.guests.filter(g => !stay.includes(g)).forEach(g => { const s = set.find(i => !used.has(i)); used.add(s); g.seat = s; });
    t.variant = to; t.pend = null; t.switchAt = st().clubAgeSec;
    Bus.emit('xpSwitch', { k: t.id, from, to });
    return true;
  }
  // 「看板」上的彩池門檻名稱（跟著張數換）：四條 4 以上（奧馬哈 4 張）…
  const bbjRuleOf = v => C().bbjOmaha[vcfg(v).bbjRule];
  const bbjName = k => { const t = om(k); return t ? bbjRuleOf(t.variant).name : ''; };

  // ================= 客人 =================
  // 這種桌愛來的客人：在 P4 的抽客人結果上再照權重倍率篩一次（接受率＝倍率 ÷ 最大倍率，結果就是權重 × 倍率）
  function pickType(t) {
    if (!p4()) return null;
    const m = V(t).guestWeightMult || {};
    const max = Math.max(1, ...Object.values(m));
    let ty = null;
    for (let i = 0; i < 20; i++) {
      ty = P4.pickType(t);
      if (!ty) return null;
      if (Math.random() * max < (m[ty.id] != null ? m[ty.id] : 1)) return ty;
    }
    return ty;
  }
  function seatGuest(t, typeId, seat) {
    const g = Sim.makeGuest(t, seat, typeId);
    g.stayLeft = g.stayLeft * V(t).stayMult / (!bbjJoin(t) && jpOn() ? Jackpot.stayMult() : 1);
    g.st0 = g.stayLeft;
    g.wt = C().xp.walkInSec;
    t.guests.push(g);
    Bus.emit('guestArrive', { table: t, guest: g });
    return g;
  }
  function arrive(t) {
    const free = freeSeats(t);
    if (!free.length) return null;                                         // 坐滿：這位客人去別的地方（不算客滿流失）
    if (t.pend && t.guests.length >= vcfg(t.pend).seats) return null;      // 等著換成比較少的座位：先不收新客
    const ty = pickType(t);
    const nw = typeof Policy !== 'undefined' ? Policy.mult('nonWhale') : 1;
    if (nw < 1 && !(ty && ty.whale) && Math.random() > nw) return null;   // P10a 貴賓之夜
    return seatGuest(t, ty ? ty.id : undefined, free[Math.floor(Math.random() * free.length)]);
  }
  function leave(t, g, why) {
    const i = t.guests.indexOf(g);
    if (i >= 0) t.guests.splice(i, 1);
    Bus.emit('guestLeave', { table: t, guest: g, why });
  }

  // ================= 一手牌結束 =================
  function finishHand(t) {
    const s = st(), seated = seatedOf(t);
    let rake = rakeFor(t, seated.length, Sim.potAddOf(seated));
    s.totalHands++;          // 名氣手數照算
    t.hands++;
    let bigPot = null;
    if (t.noRake > 0) { t.noRake--; rake = 0; }
    else if (p4()) {
      bigPot = P4.rollBigPot(t, seated);
      if (bigPot) rake *= bigPot === 'royal' ? CONFIG_P4.bigPot.royalRakeMult : CONFIG_P4.bigPot.rakeMult;
    }
    if (typeof MtGame !== 'undefined') rake *= MtGame.mult;   // 今晚主桌的加成（沒有＝1）
    Game.earn(rake);
    if (typeof Policy !== 'undefined') Policy.earned(rake / (typeof Repute !== 'undefined' ? Repute.mult() : 1));   // 今日方針「約多賺」的紀錄（不含好口碑那一份）
    Sim.logEV(rake);
    if (rake > (s.bestHandRake || 0)) s.bestHandRake = rake;
    const bbj = bbjJoin(t) && jpOn() ? Jackpot.onHandOmaha(t, seated, t.variant) : null;
    Bus.emit('xpHand', { k: t.id, table: t, rake, players: seated.length, bigPot, bbj });
    seated.filter(g => g.stayLeft <= 0).forEach(g => leave(t, g, 'stay'));
    tryApply(t);
  }

  // ================= 每一步（Sim.step 呼叫）=================
  function stepTable(t, dt) {
    const s = st();
    if (Math.random() < arrivalPerMin(t) / 60 * dt) arrive(t);
    t.guests.forEach(g => {
      if (g.phase !== 'walkIn') return;
      g.wt = (g.wt == null ? C().xp.walkInSec : g.wt) - (Scene && Scene.reducedMotion ? 1e9 : dt);
      if (g.wt <= 0) { g.phase = 'seated'; delete g.wt; }
    });
    const seated = seatedOf(t), minP = minPlayers(t);
    if (t.pausedUntil > s.clubAgeSec) { /* 暫停：什麼都不倒數 */ }
    else if (t.state === 'playing') {
      if (seated.length < minP) { t.state = 'waiting'; t.handTimer = 0; tryApply(t); }
      else {
        const stayRate = 1 / Game.modMult('stayMult', t);
        const pro = p4() ? P4.tableStayTick(seated) : null;
        seated.forEach(g => { g.stayLeft -= dt * stayRate * (pro && pro.who !== g ? pro.mult : 1); });
        t.handTimer += dt;
        if (t.handTimer >= handSec(t)) {
          t.handTimer = 0;
          finishHand(t);
          if (seatedOf(t).length < minPlayers(t)) t.state = 'waiting';
        }
      }
    } else {
      tryApply(t);
      if (seated.length >= minPlayers(t)) { t.state = 'playing'; t.handTimer = 0; }
      else {
        const patRate = 1 / Game.modMult('patienceMult', t);
        seated.forEach(g => {
          g.patienceLeft -= dt * patRate;
          if (g.patienceLeft <= 0) { g.phase = 'giveup'; g._giveup = CONFIG.proto.giveUpBubbleSec; }
        });
      }
    }
    t.guests.filter(g => g.phase === 'giveup').forEach(g => {
      g._giveup = (g._giveup == null ? 0 : g._giveup) - dt;
      if (g._giveup <= 0) leave(t, g, 'patience');
    });
  }
  function tick(dt) {
    if (!on() || !st()) return;
    list().forEach(t => stepTable(t, dt));
  }

  // ================= 離線（只算平均；照離線前最後選的張數）=================
  function fillLookup(D, seats, minP) {
    if (seats >= 9) return Sim.fillLookup(D, minP);
    const tbl = C().xp.fill[seats + '_' + minP] || C().xp.fill['6_3'];
    if (D <= 0) return 0;
    const last = tbl.length - 1;
    if (D >= last) return Math.min(seats, tbl[last]);
    const i = Math.floor(D), f = D - i;
    return Math.min(seats, tbl[i] + (tbl[i + 1] - tbl[i]) * f);
  }
  function demandD(t, heat, slotM, fameM) {
    return Game.tierOf(t).arrivalPerMin * arrivalMultOf(t) * (heat / 100) * fameM * slotM * (CONFIG.offline.avgStaySec / 60)
      * stayBonus(t) * V(t).stayMult * attract(t) * (Left.offlineStayMult ? Left.offlineStayMult() : 1);   // 沙發回流同撲克桌
  }
  // 一格（w 分鐘）：回傳 { income, hands, per:[{ k 位置, income, n }] }
  // dry：只算數字，不動手數、彩池（方針「約多賺」試算用）
  function offlineMinute(w, heat, slotM, fameM, age, eff, dry) {
    const out = { income: 0, hands: 0, per: [] };
    const pol = typeof Policy !== 'undefined';
    const codexM = 1 + Game.codexRakeBonus();
    list().forEach(t => {
      const tier = Game.tierOf(t), minP = minPlayers(t);
      const n = fillLookup(demandD(t, heat, slotM, fameM), seatsOf(t), minP);
      const hs = baseHandSec(t);
      const rakeHand = Math.min(tier.bb * V(t).potPerPlayerBB * n * CONFIG.table.rakeRate * (pol ? Policy.potMult(1) : 1), tier.bb * CONFIG.table.rakeCapBB)
        * Game.levelMult(t.tableLevel) * codexM * (pol ? Policy.mult('rake') : 1);
      const inc = rakeHand * (60 / hs) * w * eff;
      out.income += inc;
      out.per.push({ k: t.id, income: inc, n: n * w, w });
      if (n > 0) {
        const h = (60 / hs) * Math.min(1, n / minP) * w;
        out.hands += h;
        if (dry) return;
        t.hands += h;
        if (bbjJoin(t) && jpOn()) Jackpot.offlineMinuteOmaha(t, n, h, age, t.variant);
      }
    });
    return out;
  }
  // 離線回來：擺上對照表人數的客人
  function repopulate() {
    const s = st();
    list().forEach(t => {
      t.hands = Math.round(t.hands); t.noRake = 0;
      if (t.pausedUntil < s.clubAgeSec) t.pausedUntil = 0;
      const set = seatSet(t), minP = minPlayers(t);
      const n = Math.min(set.length, Math.round(fillLookup(demandD(t, s.heat, Game.slotMult(), Game.fameMult()), set.length, minP)));
      t.guests = [];
      set.slice().sort(() => Math.random() - 0.5).slice(0, n).forEach(seat => {
        const g = Sim.makeGuest(t, seat);
        g.stayLeft = g.stayLeft * V(t).stayMult * Math.random();
        g.phase = 'seated';
        t.guests.push(g);
        Bus.emit('guestArrive', { table: t, guest: g, quiet: true });
      });
      t.state = n >= minP ? 'playing' : 'waiting';
      t.handTimer = Math.random() * handSec(t);
    });
  }

  // ================= 存檔清洗：舊存檔沒有 → 都還沒開（不白送）；壞資料逐欄修成合法值 =================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  // src＝整份 xt：奧馬哈買過的張數取兩桌聯集
  function sanitizeTable(x, k, s, src) {
    const t = newTable(k, s);   // 讀檔中：只能看傳進來的 s，不能碰 Game.S（冷啟動時還是 null）
    const U = CONFIG.upgrades;
    t.tierId = Number.isInteger(x.tierId) && x.tierId >= 1 && x.tierId <= CONFIG.tiers.length ? x.tierId : t.tierId;
    t.tableLevel = int(x.tableLevel, 1, 1, U.tableLevel.max);
    t.serviceLv = int(x.serviceLv, 0, 0, U.service.max);
    t.hands = num(x.hands, 0, 0);
    t.state = x.state === 'playing' ? 'playing' : 'waiting';
    t.handTimer = num(x.handTimer, 0, 0, 60);
    t.noRake = int(x.noRake, 0, 0, 100);
    t.pausedUntil = num(x.pausedUntil, 0, 0);
    if (t.kind === 'plo') {
      const from = C().second.shareVariants ? KEYS.filter(q => kindOf(q) === 'plo').map(q => src[q]) : [x];
      t.owned = [4].concat(from.reduce((a, q) => a.concat(q && Array.isArray(q.owned) ? q.owned : []), []).filter(v => v === 5 || v === 6)).filter((v, i, a) => a.indexOf(v) === i).sort();
      t.variant = t.owned.includes(x.variant) ? x.variant : 4;
      t.pend = t.owned.includes(x.pend) && x.pend !== t.variant ? x.pend : null;
      t.switchAt = x.switchAt == null ? null : num(x.switchAt, null, 0, num(s.clubAgeSec, 0, 0));
    }
    const used = new Set(), set = seatSet(t);
    t.guests = (Array.isArray(x.guests) ? x.guests : []).map(g => Game.sanitizeGuest(g, used)).filter(g => g && set.includes(g.seat));
    return t;
  }
  function sanitize(d, s) {
    const n = newState();
    const src = d && d.xt && typeof d.xt === 'object' ? d.xt : null;
    if (src && on() && s.left && s.left.phase >= 2) KEYS.forEach(k => { const x = src[k]; if (x && typeof x === 'object') n[k] = sanitizeTable(x, k, s, src); });
    s.xt = n;
  }

  const debug = {
    fill(k, n) { const t = T(k); if (!t) return 0; for (let i = 0; i < n; i++) { const f = freeSeats(t); if (!f.length) break; const g = seatGuest(t, undefined, f[0]); g.phase = 'seated'; delete g.wt; } return t.guests.length; },
    finishHand(k) { const t = T(k); if (t) finishHand(t); },
    stepTable,
  };

  return {
    on, KEYS, isKey, kindOf, isSecond: k => !!secondOf(k), condsOf, lockText, startTierId, arrivalMultOf, omTables, newState, T, isOpen, list, openCount, cfgOf, newTable, V, seatsOf, seatSet, seatSetOf, minPlayers, holeOf, label, nameOf, seatedOf, freeSeats,
    bbjJoin, stayBonus, baseHandSec, handSec, arrivalPerMin, rakeFor, fullRakePerMin, unlocked, canOpen, openCost, openTable,
    VARIANTS, vcfg, buyCost, owns, lvOk, canBuy, buyVariant, coolLeft, waitFor, requestSwitch, cancelSwitch, tryApply, bbjRuleOf, bbjName,
    pickType, arrive, leave, finishHand, tick, fillLookup, demandD, offlineMinute, repopulate, sanitize, debug,
  };
})();
