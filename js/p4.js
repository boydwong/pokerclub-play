// P4 留存四項的規則：名氣段位、隨機事件卡、客人圖鑑、大底池（docs/企劃.md 第 13～20 節）
// 數字全部在 CONFIG_P4（js/config.js）；畫面在 js/p4ui.js
// 會發出的 Bus 事件：fameUp {lv}、eventPending、eventResolved {card, opt, result, auto}、collect {id, guest}
const P4 = (() => {
  const C = () => CONFIG_P4;
  const st = () => Game.S;
  const on = () => Game.p4On();
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];

  // ================= 客人種類 =================
  // 路人（'npc:底子'）→ js/npc.js 的臨時種類物件 { walker:true, rarity:'npc', mods:{}, whale:false }；沒載入 npc.js 的舊頁面當一般散客
  const NPC = () => typeof Npc !== 'undefined';
  const isNpc = id => NPC() && Npc.isId(id);
  const isAnon = id => typeof Npc !== 'undefined' && Npc.isAnon(id);   // 無名大戶 'anon:原大戶id'
  const noName = id => isNpc(id) || isAnon(id);
  const typeOf = id => (isNpc(id) ? Npc.typeOf(id) : isAnon(id) ? Npc.anonOf(id) : (id && C().guests.types.find(x => x.id === id)) || null);
  const needOf = ty => (ty && ty.walker ? CONFIG_NPC.codex.need : C().guests.collectNeed[ty.rarity] || 5);
  const typeName = id => { const ty = typeOf(id); return ty ? ty.name : '一位客人'; };

  // 依段位、桌子盲注、時段、事件效果，抽一位走進門的客人種類
  // 路人（企劃 13 第 98 節）：抽到的不是大戶、不是傳說 → 69% 改成路人（opts.noWalker：壞牌彩池離線紀錄等不要路人）
  function pickType(t, opts) {
    let ty = pickType0(t);
    if (opts && opts.noWalker) return ty;   // 離線紀錄用（不是真的有人進門）
    if (NPC()) ty = Npc.convert(ty);
    // 全店唯一（老闆 12/18）：抽到的圖鑑角色已經在店裡 →
    //   大戶：改抽另一種不在店裡、這桌可出現的大戶（照原權重）；全都在店裡 → 無名大戶（數值照原大戶，Thor 退回 1）
    //   其他：改成路人；路人關掉時重抽別人，抽不到就照原本
    if (ty && !ty.walker && !ty.anon && typeof Npc !== 'undefined' && Npc.uniqOn()) {
      const inside = Npc.inClub();
      if (inside.has(ty.id)) {
        let alt = null;
        if (ty.whale) alt = pickType0(t, x => x.whale && !inside.has(x.id)) || Npc.anonOf(ty.id);
        else {
          alt = pickType0(t, x => !x.whale && !inside.has(x.id));   // 先從不在店裡的非大戶角色重抽
          if (!alt && NPC()) alt = Npc.pickType();                   // 全都在店裡才轉路人
        }
        if (alt) ty = alt;
      }
    }
    return ty;
  }
  function pickType0(t, only) {
    const s = st();
    const slot = Game.timeSlotsUnlocked() ? Game.slotAt().name : null;
    // P8：宵夜菜單供應時，夜貓設計師、計程車司機阿明更常來（Food.guestWeight）
    const gw = id => Game.activeMods().reduce((m, x) => m * (x.guestWeight && x.guestWeight[id] ? x.guestWeight[id] : 1), 1) * (typeof Food !== 'undefined' ? Food.guestWeight(id) : 1)
      * (typeof Suits !== 'undefined' ? Suits.guestWeight(id) : 1);   // P13e 方塊先生在店：撲克桌大戶 ×2
    const list = C().guests.types.filter(ty => ty.fameLv <= s.fameTierLv && (!ty.minTier || (t && t.tierId >= ty.minTier)) && ty.weight > 0 && (!only || only(ty)));
    // P9 招財荷官：這桌大戶的權重 ×1.3／×1.6／×2
    const lucky = t && typeof Dealers !== 'undefined' ? Dealers.whaleMultAt(Dealers.tiOf ? Dealers.tiOf(t) : s.tables.indexOf(t)) : 1;
    const w = list.map(ty => {
      let k = 1;
      if (slot && ty.slotMult) k = ty.slotMult[slot] != null ? ty.slotMult[slot] : (ty.slotMult._other != null ? ty.slotMult._other : 1);
      if (ty.whale) k *= lucky * (typeof Policy !== 'undefined' ? Policy.mult('whale') : 1);   // 招財和時段倍率相乘（Thor 退回 3：原本被時段蓋掉）；P10a 每日方針的大戶出現
      return ty.weight * k * gw(ty.id);
    });
    const sum = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i]; }
    return list[list.length - 1] || null;
  }
  // 老 K 在桌上：同桌其他人停留倒數 ×0.9 速度
  function tableStayTick(seated) {
    const who = seated.find(g => { const ty = typeOf(g.typeId); return ty && ty.mods.tableStayTick; });
    return who ? { who, mult: typeOf(who.typeId).mods.tableStayTick } : null;
  }

  // ================= M＝目前每分鐘收入（只給除錯面板看）=================
  // 最近 5 分鐘抽水 ÷ 5，最少 baseM。剛開機／剛從離線回來（紀錄不到 1 分鐘）先用上次記下的 M。
  // 穩定價格（企劃 8）之後，所有價格、獎勵都改用 Price（js/price.js 的 U），不能再用 M()
  function M() {
    const s = st(), w = Sim.rakeWindow(), base = C().M.baseM;
    if (w.coverSec >= C().proto.mMinCoverSec) {
      const mins = Math.min(C().M.windowMin, w.coverSec / 60);
      const m = Math.max(base, w.sum / mins);
      s.lastM = m;
      return m;
    }
    return Math.max(base, s.lastM || 0);
  }

  // ================= 熱度（人氣）與暫時效果 =================
  const KIND_KEY = { arrival: 'arrivalMult', stay: 'stayMult', patience: 'patienceMult', rake: 'rakeMult', handTime: 'handTimeMult' };
  let modSeq = 0;
  function addBuff(kind, mult, min, tableIdx, src) {
    const s = st();
    const m = { id: 'ev' + Date.now().toString(36) + (modSeq++), kind, until: s.clubAgeSec + min * 60, table: tableIdx == null ? null : tableIdx };
    m[KIND_KEY[kind]] = mult;
    if (src) m.src = String(src).slice(0, 20);
    Game.activeMods().push(m);
    return m;
  }
  // 熱度增減（企劃 15-6）：熱度條出現前改成「來客 ×(1 ± X/100)，20 分鐘」，避免開幕熱潮期間加的熱度永遠留著
  function addHeat(v, src) {
    if (!v) return;
    if (!Game.heatVisible()) addBuff('arrival', 1 + v / 100, C().events.preHeatBarBuffMin, null, src);
    else Game.addHeat(v, src);
  }

  // ================= 名氣段位 =================
  const tierInfo = lv => C().fameTiers[Math.max(1, Math.min(C().fameTiers.length, lv)) - 1];
  // 下一段還差多少：{ next, hands:[有,要], tables:[有,要], ratio（兩個條件裡完成度較低的）}
  function nextTierProgress() {
    const s = st();
    const next = C().fameTiers[s.fameTierLv];   // fameTierLv 從 1 算，剛好是下一段的索引
    if (!next) return null;
    const h = Math.min(1, s.totalHands / Math.max(1, next.needHands)), t = Math.min(1, s.tables.length / Math.max(1, next.needTables));
    return { next, hands: [Math.floor(s.totalHands), next.needHands], tables: [s.tables.length, next.needTables], ratio: Math.min(h, t) };
  }
  function checkFame() {
    const s = st();
    for (;;) {
      const next = C().fameTiers[s.fameTierLv];
      if (!next || s.tables.length < next.needTables || s.totalHands < next.needHands) return;
      s.fameTierLv = next.lv;
      addHeat(C().fameTierUp.heatBonus, 'fameUp');
      if (next.lv === C().events.unlockFameLv) scheduleFirstCard();
      Bus.emit('fameUp', { lv: next.lv });
    }
  }

  // ================= 客人圖鑑 =================
  function codexOf(id) {
    const s = st();
    if (!s.codex[id]) s.codex[id] = { seen: 0, got: false, isNew: false, tc: [] };
    return s.codex[id];
  }
  const got = id => (isNpc(id) ? Npc.got(id) : isAnon(id) ? false : !!(st().codex[id] && st().codex[id].got));
  // 見過次數 +n（ti：在第幾張桌；g：場上的那位客人，收錄時頭上冒愛心）
  function seeType(id, n, ti, g) {
    if (isNpc(id)) { Npc.see(id, n, g); return; }   // 路人：進街坊圖鑑（S.codexNpc），絕對不寫進 S.codex
    if (isAnon(id)) return;                           // 無名大戶：不算任何圖鑑
    const ty = typeOf(id);
    if (!ty) return;
    const c = codexOf(id);
    if (typeof Policy !== 'undefined') n = Math.round(n * Policy.mult('sightMult'));   // P10a 老主顧日：圖鑑見過次數 ×2
    c.seen += n;
    if (ti != null && ti >= 0) c.tc[ti] = (c.tc[ti] || 0) + 1;
    if (!c.got && c.seen >= needOf(ty)) collect(id, g);
  }
  function collect(id, g) {
    const c = codexOf(id);
    c.got = true; c.isNew = true;
    const coins = Price.of(C().guests.reward.perCollectM);   // 穩定價格：10U（企劃 8 第 72-3 節）
    Game.earn(coins);
    const s = st();
    s.flags.firstCollect = true;
    if (g) g._heartAt = s.clubAgeSec;
    Bus.emit('collect', { id, guest: g || null, coins, count: Game.codexGotCount() });
  }
  Bus.on('guestArrive', e => {
    if (!on() || !e.guest || !e.guest.typeId) return;
    const s = st();
    if (!e.guest.by && !e.guest.ret && !e.guest.pf) seeType(e.guest.typeId, 1, s.tables.indexOf(e.table), e.guest);   // P10b 好友介紹來的：門口已經加過 +2
    // 直播主小葵走進門：熱度 +2（熱度條出現後才有）
    const ty = typeOf(e.guest.typeId);
    if (!e.quiet && ty && ty.mods.heatOnArrive && Game.heatVisible()) Game.addHeat(ty.mods.heatOnArrive, 'streamer');
  });
  Bus.on('buyTable', () => { if (on()) checkFame(); });

  // ================= 大底池 =================
  let forceBigPot = null;   // 除錯：下一手指定開出大底池／皇家同花順
  function rollBigPot(t, seated) {
    const bp = C().bigPot, s = st();
    let kind = null;
    if (forceBigPot) { kind = forceBigPot; forceBigPot = null; }
    else if (s.totalHands - 1 < bp.guaranteedAtHand && s.totalHands >= bp.guaranteedAtHand) kind = 'big';   // 全遊戲第 40 手保證一次（離線後手數有小數，用「剛跨過」判斷）
    else if (Math.random() < bp.royalChance) kind = 'royal';          // 先判斷皇家同花順
    else {
      let chance = bp.chance + bp.perWhaleAdd * seated.filter(g => g.kind === 'whale').length;
      // 阿哲在桌 ×1.5、陳董在桌 ×2（同種類只算一次，乘在最後）
      const seen = new Set();
      seated.forEach(g => { const ty = typeOf(g.typeId); const bid = typeof Npc !== 'undefined' && Npc.baseId ? Npc.baseId(g.typeId) : g.typeId; if (ty && ty.mods.bigPotChance && !seen.has(bid)) { seen.add(bid); chance *= ty.mods.bigPotChance; } });
      // P9：好運荷官 ×1.2／×1.4／×1.6；Ace 和老 K 同桌（宿敵對決）×2（乘在最後）
      if (typeof Dealers !== 'undefined') chance *= Dealers.bigPotMultAt(Dealers.tiOf ? Dealers.tiOf(t) : s.tables.indexOf(t));   // P13c 特殊撲克桌用 'plo'／'sd'
      if (typeof Chars !== 'undefined') chance *= Chars.bigPotMultAt(seated);
      if (typeof Policy !== 'undefined') chance *= Policy.mult('bigPot');   // P10a 精彩牌局日
      if (Math.random() < chance) kind = 'big';
    }
    if (kind === 'big') s.bigPotCount++;
    if (kind === 'royal') s.royalCount++;
    if (kind) s.flags.firstBigPot = true;
    return kind;
  }

  // ================= 隨機事件卡 =================
  const E = () => st().events;
  const cardOf = id => C().events.cards.find(c => c.id === id) || null;
  const eventsUnlocked = () => on() && st().fameTierLv >= C().events.unlockFameLv;
  const tableName = ti => (ti == null ? '' : (ti + 1) + ' 號桌');
  const randInterval = () => rand(C().events.intervalMinSec, C().events.intervalMaxSec);
  function scheduleFirstCard() { const e = E(); if (!e.pending && e.nextAt == null) e.nextAt = st().onSec + C().events.firstCardDelaySec; }

  // 條件符合就回傳卡片要用的「哪張桌、哪位客人」，不符合回傳 null
  function condCtx(card) {
    const c = card.cond || {}, s = st(), T = s.tables;
    const idxs = f => T.map((t, i) => f(t) ? i : -1).filter(i => i >= 0);
    let table = null, guest = null;
    if (c.minTables && T.length < c.minTables) return null;
    if (c.minFameLv && s.fameTierLv < c.minFameLv) return null;
    if (c.minTierOwned && !T.some(t => t.tierId >= c.minTierOwned)) return null;
    if (c.heatBarShown && !Game.heatVisible()) return null;
    if (c.heatBelow != null && s.heat >= c.heatBelow) return null;
    if (c.collected && !got(c.collected)) return null;
    if (c.fameLvMin && s.fameTierLv < c.fameLvMin) return null;
    if (c.hasTierMin && !T.some(t => t.tierId >= c.hasTierMin)) return null;
    // P9 #19：大戶坐在娛樂桌 → 卡片作用在那張娛樂桌
    if (c.bigBettorAtCasino) {
      if (typeof Casino === 'undefined' || !Casino.on() || !s.casino) return null;
      const big = CONFIG_P5.proto9.bigBettors, pool = [];
      Casino.KINDS.forEach(k => { if (Casino.isOpen(k)) Casino.T(k).guests.forEach(g => { if (big.includes(g.typeId)) pool.push({ k, id: g.typeId }); }); });
      if (!pool.length) return null;
      const p = pickOne(pool);
      return { table: null, guest: p.id, casino: p.k };
    }
    // P9 #20：Ace 坐在某撲克桌、該桌在座 ≥ 5
    if (c.guestSeated) { const ti = typeof Chars !== 'undefined' ? Chars.condTable(c) : false; if (ti === false || ti == null) return null; table = ti; }
    if (c.collectedAny) { const l = c.collectedAny.filter(got); if (!l.length) return null; guest = pickOne(l); }
    const need = (cond, f) => { if (!cond) return true; const l = idxs(f); if (!l.length) return false; table = pickOne(l); return true; };
    if (!need(c.anyTableFull, t => t.guests.length >= CONFIG.table.seats)) return null;
    // P9：#3「荷官發錯牌」不會抽到穩重荷官的桌
    const noSteady = card.id === 3 && typeof Dealers !== 'undefined' && CONFIG_P5.eventOverrides[3] && CONFIG_P5.eventOverrides[3].excludeSteadyDealer;
    if (!need(c.anyTablePlaying, t => t.state === 'playing' && !(noSteady && Dealers.steadyAt(T.indexOf(t))))) return null;
    if (!need(c.tableSeatedAtLeast, t => Sim.seatedOf(t).length >= c.tableSeatedAtLeast)) return null;
    if (!need(c.tablePlayingServiceBelow != null, t => t.state === 'playing' && t.serviceLv < c.tablePlayingServiceBelow)) return null;
    // 卡片文字有 {guest}：從那桌在座的客人挑一位
    if (!guest && /\{guest\}/.test(card.text)) {
      const pool = (table != null ? Sim.seatedOf(T[table]) : T.reduce((a, t) => a.concat(Sim.seatedOf(t)), [])).filter(g => g.typeId);
      const named = pool.filter(g => !noName(g.typeId));   // 路人（企劃 98-3）：先挑在座的圖鑑客人，沒有才挑路人
      if (pool.length) guest = pickOne(named.length ? named : pool).typeId;
    }
    return { table, guest };
  }
  // 依權重抽一張（offline：只抽離線安全卡）
  function drawCard(offline) {
    const e = E(), s = st();
    const recent = e.recent.slice(0, C().events.noRepeatLast);
    let pool = [];
    if (!e.firstDone) {
      const first = cardOf(C().events.firstCardId), ctx = first && condCtx(first);
      if (ctx) pool = [{ card: first, ctx }];
    }
    if (!pool.length) C().events.cards.forEach(card => {
      if (offline && C().events.offline.onlySafe && !card.safe) return;
      if ((e.cooldown[card.id] || 0) > s.clubAgeSec || recent.includes(card.id)) return;
      const ctx = condCtx(card);
      if (ctx) pool.push({ card, ctx });
    });
    if (!pool.length) return false;
    const sum = pool.reduce((a, x) => a + (x.card.weight || 10), 0);
    let r = Math.random() * sum, pick = pool[pool.length - 1];
    for (const x of pool) { r -= (x.card.weight || 10); if (r < 0) { pick = x; break; } }
    startCard(pick.card, pick.ctx, offline);
    return true;
  }
  function startCard(card, ctx, offline) {
    const e = E(), s = st();
    e.pending = { id: card.id, table: ctx.table, guest: ctx.guest, u: Price.unit(), shown: 0, offline: !!offline };   // u＝卡片出現當下的價格單位，處理完之前價格不變
    if (ctx.casino) e.pending.casino = ctx.casino;   // P9 #19：哪張娛樂桌
    e.recent = [card.id].concat(e.recent.filter(x => x !== card.id)).slice(0, 10);
    e.cooldown[card.id] = s.clubAgeSec + card.cooldownH * 3600;
    e.firstDone = true;
    e.nextAt = null;
    Bus.emit('eventPending', { card });
  }

  // 效果要作用在哪張桌：卡片指定的桌，或依 pick（等級最高／最低的桌）
  function effTable(eff, P) {
    const T = st().tables;
    if (eff.pick === 'highestTier' || eff.to === 'highest') {
      let best = 0; T.forEach((t, i) => { const b = T[best]; if (t.tierId > b.tierId || (t.tierId === b.tierId && t.tableLevel > b.tableLevel)) best = i; }); return best;
    }
    if (eff.pick === 'lowestTier') { let lo = 0; T.forEach((t, i) => { if (t.tierId < T[lo].tierId) lo = i; }); return lo; }
    return P.table != null && P.table < T.length ? P.table : null;
  }
  // 事件叫來的客人，優先去「還沒開桌、差最少人就能開」的桌
  function bestOpenTable() {
    const T = st().tables;
    const free = T.filter(t => Sim.freeSeats(t).length);
    if (!free.length) return null;
    const waiting = free.filter(t => t.state !== 'playing');
    const pool = waiting.length ? waiting : free;
    pool.sort((a, b) => (Game.tierOf(a).minPlayers - Sim.seatedOf(a).length) - (Game.tierOf(b).minPlayers - Sim.seatedOf(b).length));
    return pool[0];
  }
  function queueGuest(typeId, tableIdx, waitSec, delaySec) {
    const s = st(), now = s.clubAgeSec + (delaySec || 0);
    s.waitlist.push({ typeId, table: tableIdx, notBefore: now, until: now + waitSec });
  }

  // 這張卡的價格單位（舊存檔沒有 u → 讀檔時已補；保險起見再用現在的 U）
  const uOf = P => (P && typeof P.u === 'number' && P.u > 0 ? P.u : Price.unit());
  // 一個金幣效果的金額（倍數 × U，取整）
  const coinsOf = (f, P) => Price.of(Math.abs(f.m), uOf(P));
  // 選項的花費（金幣）
  function costOf(opt, P) { return opt.effects.reduce((a, f) => a + (f.t === 'coins' && f.m < 0 && f.chance == null ? coinsOf(f, P) : 0), 0); }

  // 套用一個效果；回傳畫面要顯示的效果小標
  // P9 穩重荷官 2★ 起：負面事件對這桌效果減半（壞的 buff 倍率差一半、客人離開人數一半）
  const halfN = n => Math.floor(n / 2) + (n % 2 && Math.random() < 0.5 ? 1 : 0);
  const halfMult = m => 1 + (m - 1) / 2;
  const LEGEND = () => typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.legend ? CONFIG_CHARS.legend.id : 'spade';
  function applyEffect(f, P) {
    const s = st(), T = s.tables;
    const ti = effTable(f, P), t = ti != null ? T[ti] : null;
    const half = t && typeof Dealers !== 'undefined' && Dealers.negHalfAt(ti);
    switch (f.t) {
      case 'coins':
        if (f.m < 0) Game.spend(coinsOf(f, P)); else Game.earn(coinsOf(f, P));
        break;
      case 'heat': addHeat(f.v, 'event'); break;
      case 'buff': {
        if (f.kind === 'bet') {   // P9 #19：娛樂桌下注上限 ×2
          if (!P.casino) break;
          Game.activeMods().push({ id: 'bet' + Date.now().toString(36) + (modSeq++), kind: 'bet', betMult: f.mult, until: s.clubAgeSec + f.min * 60, table: null, casino: P.casino, src: 'event' });
          break;
        }
        const bad = f.kind === 'handTime' ? f.mult > 1 : f.mult < 1;
        addBuff(f.kind, half && bad && f.scope === 'table' ? halfMult(f.mult) : f.mult, f.min, f.scope === 'table' ? ti : null, 'event');
        break;
      }
      case 'noRake': if (t) t.noRake = (t.noRake || 0) + f.hands; break;
      case 'leave':
        if (t) Sim.seatedOf(t).filter(g => g.kind !== 'whale' && g.typeId !== LEGEND() && !g.friend && !g.suit).sort(() => Math.random() - 0.5).slice(0, half ? halfN(f.n) : f.n).forEach(g => Sim.leave(t, g, 'event'));
        if (f.alsoHeat) addHeat(f.alsoHeat, 'event');
        break;
      case 'spawn':
        for (let k = 0; k < (f.n || 1); k++) {
          if (f.guest === '_common') {   // P9 #21：從已開放的普通客人抽
            const id = typeof Chars !== 'undefined' ? Chars.pickCommon() : null;
            if (id) { if (t && Sim.freeSeats(t).length) Sim.seatAt(t, id); else queueGuest(id, ti, f.patienceSec || 1800, 0); }
            continue;
          }
          // 全店唯一（老闆 12/18）：指定的圖鑑角色已經在店裡 → 不生第二位（事件照樣成立）；
          // 一次叫多位的（例：3 位觀光客）多出來的改成路人一起上門，人數不變
          if (typeof Npc !== 'undefined' && Npc.here(f.guest)) {
            const w = (f.n || 1) > 1 && Npc.on() ? Npc.pickSingleId(CONFIG_NPC.eventExtra) : null;   // 多出來的觀光客改成路人背包客
            if (w) { const target = f.to === 'table' && t ? (Sim.freeSeats(t).length ? t : null) : bestOpenTable(); if (target) Sim.seatAt(target, w); else queueGuest(w, f.to === 'table' ? ti : null, f.patienceSec || C().proto.bestOpenPatienceSec, 0); }
            continue;
          }
          if (f.to === 'highest' && f.guest === 'boss' && t && Sim.freeSeats(t).length) { Sim.seatAt(t, f.guest); continue; }   // #21 王總馬上入座
          if (f.to === 'queue') queueGuest(f.guest, ti, f.patienceSec || C().proto.bestOpenPatienceSec, 0);
          else if (f.to === 'highest') queueGuest(f.guest, ti, f.patienceSec || 1800, Math.random() * (f.delaySecMax || 0));
          else {
            const target = f.to === 'table' && t ? (Sim.freeSeats(t).length ? t : null) : bestOpenTable();
            if (target) Sim.seatAt(target, f.guest);
            else queueGuest(f.guest, f.to === 'table' ? ti : null, f.patienceSec || C().proto.bestOpenPatienceSec, 0);
          }
        }
        break;
      case 'sight': { const id = f.guest === 'target' ? P.guest : f.guest; if (id) seeType(id, f.n, null, null); break; }
      case 'pauseTable': if (t) { t.pausedUntil = s.clubAgeSec + f.min * 60; } break;
      case 'marketCandidate': if (typeof Dealers !== 'undefined') Dealers.addBonus(f.star, f.hours); break;   // P9 #9
      case 'moveGuest': if (typeof Chars !== 'undefined') Chars.moveGuest(f.guest, P.table, f.patienceSec); break;   // P9 #20
      case 'clearSeats': if (typeof Chars !== 'undefined' && ti != null) Chars.clearSeats(ti); break;               // P9 #21
      case 'guestWeight': {
        const m = { id: 'gw' + Date.now().toString(36) + (modSeq++), kind: 'guestWeight', until: s.clubAgeSec + f.min * 60, table: null, guestWeight: {} };
        m.guestWeight[f.guest] = f.mult;
        Game.activeMods().push(m);
        break;
      }
    }
  }

  // 玩家選了第 idx 個選項（auto：沒處理、店員照預設）。回傳結果 { text, tags } 或 null（錢不夠）
  function choose(idx, auto) {
    const e = E(), P = e.pending;
    if (!P) return null;
    const card = cardOf(P.id), opt = card && card.options[idx];
    if (!opt) return null;
    if (!auto && st().coins + 1e-6 < costOf(opt, P)) return null;
    let happened = null;
    const tags = [];
    opt.effects.forEach(f => {
      if (f.chance != null) { const hit = Math.random() < f.chance; happened = hit; if (!hit) return; }
      applyEffect(f, P);
      fxTagsOf(f, P, false).forEach(x => tags.push(x));
    });
    const R = C().resultText, k = card.id + '-' + idx;
    let text = R[k + (happened === false ? '-no' : '-ok')] || R[k] || '處理好了。';
    text = text.replace(/\{guest\}/g, typeName(P.guest)).replace(/\{table\}/g, P.casino ? casinoName(P.casino) : tableName(P.table));
    e.pending = null;
    e.nextAt = st().onSec + randInterval();
    const result = { text, tags, auto: !!auto };
    Bus.emit('eventResolved', { card, opt, result, auto: !!auto });
    return result;
  }
  let managerDid = false;
  function autoResolve() {
    const P = E().pending, card = P && cardOf(P.id);
    if (!card) { E().pending = null; return; }
    // P9：有場務經理時改用「經理建議」的選項（每張卡最不吃虧的那個）
    const mp = typeof Dealers !== 'undefined' ? Dealers.managerPick(card.id) : null;
    const idx = mp != null && card.options[mp] ? mp : Math.max(0, card.options.findIndex(o => o.isDefault));
    managerDid = mp != null;
    choose(idx, true);
  }

  // ---- 效果小標（畫面用）：好處綠 fxu、壞處紅 fxd、有機會的事橘 fxr ----
  const KIND_NAME = { arrival: '來客', stay: '停留時間', patience: '耐心', rake: '抽水', handTime: '發牌時間', bet: '下注上限' };
  const sign = v => (v > 0 ? '+' : '−') + Math.abs(v);
  const multTxt = m => '×' + (Math.round(m * 100) / 100);
  function fxTagsOf(f, P, preview) {
    const ti = effTable(f, P), tn = tableName(ti);
    const out = [];
    const chance = preview && f.chance != null;
    const add = (cls, text) => out.push({ cls: chance ? 'fxr' : cls, text: (chance ? '有機會 ' : '') + text });
    const heatTag = v => Game.heatVisible() ? add(v > 0 ? 'fxu' : 'fxd', '熱度 ' + sign(v)) : add(v > 0 ? 'fxu' : 'fxd', '來客 ' + sign(v) + '%（' + C().events.preHeatBarBuffMin + ' 分）');
    switch (f.t) {
      case 'coins': if (f.m > 0) add('fxu', '金幣 +' + Fmt.num(coinsOf(f, P))); break;
      case 'heat': heatTag(f.v); break;
      case 'buff': {
        const good = f.kind === 'handTime' ? f.mult < 1 : f.mult > 1;
        const where = f.kind === 'bet' ? casinoName(P.casino) + ' ' : (f.scope === 'table' && tn ? tn + ' ' : '');
        add(good ? 'fxu' : 'fxd', where + KIND_NAME[f.kind] + ' ' + multTxt(f.mult) + '（' + f.min + ' 分）');
        break;
      }
      case 'noRake': add('fxd', (tn || '這桌') + ' ' + f.hands + ' 手不抽水'); break;
      case 'leave': add('fxd', (tn || '這桌') + ' ' + f.n + ' 位客人離開'); if (f.alsoHeat) heatTag(f.alsoHeat); break;
      case 'spawn': {
        const nm = f.guest === '_common' ? '一般客人' : typeName(f.guest);
        if (f.to === 'queue') add('fxu', nm + '等位（耐心 ' + Math.round((f.patienceSec || 300) / 60) + ' 分）');
        else if (f.to === 'table') add('fxu', nm + '馬上入座');
        else if (f.to === 'highest') add('fxu', nm + '晚點會到' + (tn ? '（' + tn + '）' : ''));
        else add('fxu', (f.n || 1) + ' 位' + nm + '上門');
        break;
      }
      case 'sight': add('fxu', typeName(f.guest === 'target' ? P.guest : f.guest) + ' 圖鑑 +' + f.n + ' 次'); break;
      case 'pauseTable': add('fxd', (tn || '一張桌') + ' 暫停發牌 ' + f.min + ' 分'); break;
      case 'guestWeight': add('fxu', typeName(f.guest) + '更常來（' + f.min + ' 分）'); break;
      case 'marketCandidate': add('fxu', '人力市場多一位 ' + f.star + '★ 候選人（' + f.hours + ' 小時）'); break;
      case 'moveGuest': add('fxu', typeName(f.guest) + ' 換到盲注最高的桌'); break;
      case 'clearSeats': add('fxd', (tn || '最好的那桌') + ' 散客全部起身'); break;
    }
    return out;
  }
  // 選項的預覽：{ tags, cost（扣得到的金幣，用來判斷買不買得起）, pay（畫面上顯示的花費金額；0＝免費）, afford }
  function optionView(card, idx, P) {
    const opt = card.options[idx];
    const tags = [];
    opt.effects.forEach(f => fxTagsOf(f, P, true).forEach(x => tags.push(x)));
    const pay = opt.effects.reduce((a, f) => a + (f.t === 'coins' && f.m < 0 ? coinsOf(f, P) : 0), 0);
    const cost = costOf(opt, P);
    return { label: opt.label, isDefault: !!opt.isDefault, tags, pay, cost, afford: st().coins + 1e-6 >= cost };
  }
  // 卡片文字：{table}、{guest} 換成實際的桌號與客人名字
  const casinoName = k => ({ bac: '百家樂桌', bj: '21 點桌', sg: '三公桌', nn: '妞妞桌' })[k] || '娛樂桌';
  function cardText(card, P) {
    return card.text.replace(/\{table\}/g, P.casino ? casinoName(P.casino) : (tableName(P.table) || '一張桌')).replace(/\{guest\}/g, typeName(P.guest));
  }

  // ================= 每一步（Sim.step 最後呼叫）=================
  let offlineDue = false;
  function tick(dt) {
    const s = st();
    const away = Sim.backgroundFF;          // 切背景回來補時間：不算「畫面開著」
    if (!away) s.onSec = (s.onSec || 0) + dt;
    checkFame();
    // 門口等位的客人：有空位就入座，等太久就走
    if (s.waitlist.length) {
      for (let i = s.waitlist.length - 1; i >= 0; i--) {
        const w = s.waitlist[i];
        if (s.clubAgeSec < w.notBefore) continue;
        if (s.clubAgeSec > w.until) { s.waitlist.splice(i, 1); continue; }
        let t = w.table != null ? s.tables[w.table] : null;
        if (t && !Sim.freeSeats(t).length) t = null;
        if (!t && w.table == null) t = s.tables.filter(x => Sim.freeSeats(x).length && (!(typeOf(w.typeId) || {}).minTier || x.tierId >= typeOf(w.typeId).minTier)).sort((a, b) => b.tierId - a.tierId)[0] || null;
        if (t) { s.waitlist.splice(i, 1); Sim.seatAt(t, w.typeId, w.by ? { by: w.by } : w.pc ? { pc: w.pc, pf: !!w.pf } : undefined); }
      }
    }
    if (!eventsUnlocked()) return;
    const e = E();
    const cardOpen = typeof P4UI !== 'undefined' && P4UI.cardOpen;
    if (e.pending) {
      if (!cardOpen && !away) e.pending.shown += dt;
      if (e.pending.shown >= C().events.autoResolveSec && !cardOpen) { autoResolve(); Bus.emit('autoResolved', {}); }
      return;
    }
    const modal = (typeof UI !== 'undefined' && UI.modalOpen && UI.modalOpen()) || (typeof P10UI !== 'undefined' && P10UI.policyOpen);
    if (offlineDue && !modal) { offlineDue = false; if (drawCard(true)) return; }
    if (e.nextAt == null) { if (!e.firstDone) scheduleFirstCard(); else e.nextAt = s.onSec + randInterval(); return; }
    if (s.onSec >= e.nextAt && !modal) { if (!drawCard(false)) e.nextAt = s.onSec + randInterval(); }
  }
  // 離線回來：離開超過 30 分鐘，收下離線收益後給 1 張「離線安全卡」
  function onOffline(awaySec) {
    if (eventsUnlocked() && awaySec >= C().events.offline.minAwaySec && !E().pending) offlineDue = true;
  }

  // ================= 除錯 =================
  const debug = {
    event(id) {
      const e = E();
      if (!eventsUnlocked()) { st().fameTierLv = Math.max(st().fameTierLv, C().events.unlockFameLv); }
      e.pending = null;
      if (id) { const card = cardOf(id), ctx = card && (condCtx(card) || { table: st().tables.length ? 0 : null, guest: card.cond.collectedAny ? card.cond.collectedAny[0] : (card.cond.collected || null) }); if (card) { startCard(card, ctx, false); return true; } }
      e.firstDone = true;
      return drawCard(false);
    },
    clearCooldown() { E().cooldown = {}; E().recent = []; },
    cond(id) { const c = cardOf(id); return c ? condCtx(c) : null; },   // P9 測試用：這張卡現在抽不抽得到、作用在哪
    auto() { return autoResolve(); },                                       // P9 測試用：當作沒處理（經理代處理）
    tierUp() {
      const s = st(), next = C().fameTiers[s.fameTierLv];
      if (!next) return false;
      while (s.tables.length < next.needTables && Game.canAddTable()) { Game.earn(Game.newTableCost()); Game.buyNewTable(); }
      if (s.totalHands < next.needHands) s.totalHands = next.needHands;
      checkFame();
      return true;
    },
    codexAll() { C().guests.types.forEach(ty => { const c = codexOf(ty.id); if (!c.got) seeType(ty.id, Math.max(1, needOf(ty) - c.seen), null, null); }); },
    codexOne() { const ty = C().guests.types.find(x => !got(x.id)); if (ty) seeType(ty.id, needOf(ty) - codexOf(ty.id).seen, null, null); return ty ? ty.name : null; },
    bigPot(kind) { forceBigPot = kind || 'big'; },
  };

  return {
    typeOf, typeName, needOf, pickType, tableStayTick, M, addHeat, addBuff, tierInfo, nextTierProgress, checkFame,
    codexOf, got, seeType, isNpc, noName, rollBigPot, eventsUnlocked, cardOf, choose, optionView, cardText, costOf, tableName,
    tick, onOffline, debug, KIND_NAME, casinoName,
    get managerDid() { return managerDid; },
    get offlineDue() { return offlineDue; },
  };
})();
