// 路人客人（沒有名字的客人）與街坊圖鑑（企劃 docs/企劃/13_路人與第二批荷官.md 第 98 節；老闆 2026-12-18 決定）
// - 路人的客人種類 id＝'npc:底子id'（例：'npc:m_office'），沿用原本「把 typeId 傳下去」的路徑，等位、沙發回流、奧馬哈、短牌都不用改
// - 見過次數存在 S.codexNpc（不放進 S.codex！Game.codexGotCount() 會把 S.codex 每一格算進抽水、名人牆、每日方針條件）
// - 數字、台詞在 CONFIG_NPC（js/config.js）；長相在 js/pixel.js 的 NPC_LOOKS／npcLook
// 會發出的 Bus 事件：npcCollect { cell, name, coins, set, setCoins, count }
const Npc = (() => {
  const C = () => CONFIG_NPC;
  const PRE = 'npc:';
  const cfgOn = () => typeof CONFIG_NPC !== 'undefined' && !!CONFIG_NPC.enabled;
  const on = () => cfgOn() && typeof Game !== 'undefined' && Game.p4On() && typeof P4 !== 'undefined';
  const isId = id => typeof id === 'string' && id.indexOf(PRE) === 0;
  const baseOf = id => (isId(id) ? id.slice(PRE.length) : null);
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const num = (v, def, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);

  // ================= 客人種類（臨時種類物件，每種建一次就快取）=================
  // 單人底子＋情侶的兩個半邊（'npc:m_couple'、'npc:f_couple'）＋情侶整組（'npc:couple'，只在「抽到」時出現，不會存進存檔）
  let map = null;
  function build() {
    map = {};
    if (!cfgOn()) return map;
    const mk = (b, id, name, extra) => Object.assign({ id: PRE + id, npc: id, walker: true, name, cell: b.cell, rarity: 'npc', mods: {}, whale: false,
      weight: 0, fameLv: 1, slotMult: b.slotMult || {} }, extra || {});
    C().bases.forEach(b => {
      if (b.pair) {
        map[b.id] = mk(b, b.id, b.name, { pair: b.pair.slice() });
        b.pair.forEach((pid, i) => { map[pid] = mk(b, pid, (b.pairNames && b.pairNames[i]) || b.name, { half: true }); });
      } else map[b.id] = mk(b, b.id, b.name);
    });
    return map;
  }
  const T = () => map || build();
  const typeOf = id => { const k = baseOf(id); return (k && T()[k]) || null; };
  // ---- 無名大戶（Thor 退回 1，Captain 決定）：抽到的大戶已在店裡、其他大戶也都在 → 來一位「沒有名字的大戶」----
  // id＝'anon:原大戶id'（例 'anon:tycoon'）；數值效果（大戶、底池加成、停留、bigPotChance）照原種類，長相用路人底子、名字「大戶」
  // 不算常客圖鑑、不算街坊、拿不到壞牌傳奇徽章、不算「在店裡」（可以同時有好幾位）
  const APRE = 'anon:';
  const isAnon = id => typeof id === 'string' && id.indexOf(APRE) === 0;
  const amap = {};
  function anonOf(id) {
    const k = isAnon(id) ? id.slice(APRE.length) : id;
    if (!k || typeof CONFIG_P4 === 'undefined') return null;
    if (amap[k] !== undefined) return amap[k];
    // 大戶種類，或高額廳客群（富二代 Kevin 不是撲克桌大戶，但在高額廳也是大客）
    const hi = typeof CONFIG_LEFT !== 'undefined' && CONFIG_LEFT.highStakes && CONFIG_LEFT.highStakes.guests || {};
    const b = CONFIG_P4.guests.types.find(x => x.id === k && (x.whale || hi[x.id]));
    return (amap[k] = b ? Object.assign({}, b, { id: APRE + k, base: k, name: '大戶', anon: true, rarity: 'anon', weight: 0 }) : null);
  }
  const anonId = id => (anonOf(id) ? APRE + (isAnon(id) ? id.slice(APRE.length) : id) : null);
  const baseId = id => (isAnon(id) ? id.slice(APRE.length) : id);   // 查 CONFIG_CASINO.guests 之類「照種類 id 查表」用
  const noName = id => isId(id) || isAnon(id);                      // 沒有名字的客人（路人、無名大戶）
  // 存檔裡可以出現的路人 id（單人；'npc:couple' 不算）＋無名大戶
  const okId = id => { if (isAnon(id)) return !!anonOf(id); const ty = typeOf(id); return !!ty && !ty.pair; };
  const cellOf = id => { const ty = typeOf(id); return ty ? ty.cell : null; };
  const cellCfg = cid => C().codex.cells.find(c => c.id === cid) || null;

  // 依權重（＋時段偏好）抽一種路人；only＝只從這幾種底子抽（阿桃姨的朋友）
  function pickType(only) {
    if (!cfgOn()) return null;
    const slot = typeof Game !== 'undefined' && Game.timeSlotsUnlocked() ? Game.slotAt().name : null;
    const list = C().bases.filter(b => !only || only.includes(b.id));
    const w = list.map(b => {
      const sm = b.slotMult || {};
      const k = slot ? (sm[slot] != null ? sm[slot] : (sm._other != null ? sm._other : 1)) : 1;
      return Math.max(0, b.w * k);
    });
    const sum = w.reduce((a, b) => a + b, 0);
    if (!sum) return null;
    let r = Math.random() * sum;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return T()[list[i].id]; }
    return T()[list[list.length - 1].id];
  }
  // 情侶整組 → 隨機一位（娛樂桌、單人進門的路徑用）
  const single = ty => (ty && ty.pair ? T()[pickOne(ty.pair)] : ty);
  const pickSingleId = only => { const ty = single(pickType(only)); return ty ? ty.id : null; };
  // P4.pickType 最後呼叫：抽到非大戶、非傳說的圖鑑客人 → 69% 改成路人
  // ================= 全店唯一（老闆 12/18：有名字的圖鑑角色是「同一個人」，整間店同時最多一位）=================
  // 算「在店裡」：撲克桌（含走進來中）、走出門中的、奧馬哈／短牌、娛樂桌、高額廳、門口等位、沙發回流
  function inClub() {
    const out = new Set(), s = typeof Game !== 'undefined' ? Game.S : null;
    if (!s) return out;
    const add = id => { if (id && !noName(id)) out.add(id); };
    const addT = t => { if (t && Array.isArray(t.guests)) t.guests.forEach(g => g && add(g.typeId)); };
    (s.tables || []).forEach(addT);
    if (typeof Sim !== 'undefined' && Sim.leavers) Sim.leavers.forEach(L => L && L.g && add(L.g.typeId));
    (s.waitlist || []).forEach(w => w && add(w.typeId));
    if (typeof XPoker !== 'undefined' && XPoker.list) try { XPoker.list().forEach(addT); } catch (e) {}
    if (s.casino && typeof s.casino === 'object') ['bj', 'bac', 'sg', 'nn'].forEach(k => addT(s.casino[k]));
    if (typeof HiCasino !== 'undefined' && HiCasino.list) try { HiCasino.list().forEach(addT); } catch (e) {}
    if (typeof Left !== 'undefined') try { (Left.sofaList || []).forEach(w => w && add(w.typeId)); } catch (e) {}
    if (typeof Svip !== 'undefined') try { Svip.inClubIds().forEach(add); } catch (e) {}   // P13i 天字號桌在座的
    return out;
  }
  const here = id => !!id && !noName(id) && inClub().has(id);
  const uniqOn = () => !(typeof CONFIG_NPC !== 'undefined' && CONFIG_NPC.uniqueNamed === false);   // 全店唯一的總開關（測試比較用）

  function convert(ty) {
    if (!on() || !ty || ty.walker || ty.whale || ty.rarity === 'legend') return ty;
    if (Math.random() >= C().share) return ty;
    return pickType() || ty;
  }
  // 娛樂桌的 pickType（回傳 id）用同一條規則
  function convertId(id) {
    if (!on() || !id || isId(id)) return id;
    const ty = P4.typeOf(id);
    if (!ty || ty.whale || ty.rarity === 'legend' || Math.random() >= C().share) return id;
    return pickSingleId() || id;
  }

  // ================= 情侶一起進門（企劃 98-4）=================
  // 先找空位 ≥ 2 的桌（原本想去的那桌優先，其次差最少人就能開桌的）；都沒有就一起進等位、共用耐心
  function arrivePair(t, ty) {
    const s = Game.S;
    const pc = pickOne(Px.NPC_PAL.tops);
    const [a, b] = ty.pair;
    let target = t && Sim.freeSeats(t).length >= 2 ? t : null;
    if (!target) {
      const cands = s.tables.filter(x => Sim.freeSeats(x).length >= 2);
      cands.sort((p, q) => Math.max(0, Game.tierOf(p).minPlayers - p.guests.length - 2) - Math.max(0, Game.tierOf(q).minPlayers - q.guests.length - 2));
      target = cands[0] || null;
    }
    if (target) {
      const lead = Sim.seatAt(target, PRE + a, { pc });
      Sim.seatAt(target, PRE + b, { pc, pf: true });
      return lead;
    }
    const until = s.clubAgeSec + CONFIG.guest.patienceSec;
    s.waitlist.push({ typeId: PRE + a, table: null, notBefore: s.clubAgeSec, until, pc }, { typeId: PRE + b, table: null, notBefore: s.clubAgeSec, until, pc, pf: true });
    return null;
  }

  // ================= 街坊圖鑑 =================
  function cx() { const s = Game.S; if (!s.codexNpc || typeof s.codexNpc !== 'object') s.codexNpc = {}; return s.codexNpc; }
  function cellState(cid) { const c = cx(); if (!c[cid]) c[cid] = { seen: 0, got: false, isNew: false }; return c[cid]; }
  const gotCount = () => { const c = Game.S && Game.S.codexNpc; return c ? C().codex.cells.filter(x => c[x.id] && c[x.id].got).length : 0; };
  const got = id => { const cid = cellOf(id), c = cid && Game.S && Game.S.codexNpc && Game.S.codexNpc[cid]; return !!(c && c.got); };
  // 見過 +n（進門、親切荷官、老主顧日 ×2、小心願、壞牌彩池、事件卡 sight 都走這裡）
  function see(id, n, g) {
    if (!on()) return;
    const cid = cellOf(id);
    if (!cid) return;
    if (typeof Policy !== 'undefined') n = Math.round(n * Policy.mult('sightMult'));
    if (!(n > 0)) return;
    const c = cellState(cid);
    c.seen = Math.min(1e9, c.seen + n);
    if (!c.got && c.seen >= C().codex.need) collect(cid, g);
  }
  function collect(cid, g) {
    const c = cellState(cid);
    c.got = true; c.isNew = true;
    const coins = Price.of(C().codex.perCollectU);   // 一次性 +3U（不加抽水）
    Game.earn(coins);
    if (g) g._heartAt = Game.S.clubAgeSec;
    const count = gotCount();
    const set = C().codex.sets.find(x => x.n === count) || null;
    let setCoins = 0;
    if (set && set.coinsU) { setCoins = Price.of(set.coinsU); Game.earn(setCoins); }
    const cc = cellCfg(cid);
    Bus.emit('npcCollect', { cell: cid, name: cc ? cc.name : cid, coins, set, setCoins, count });
  }
  // 街坊的永久抽水（只在收錄 6／12／18 格時給，合計最多 +1.0%）
  function rakeBonus() {
    if (!on() || !Game.S) return 0;
    const n = gotCount();
    return C().codex.sets.reduce((a, x) => a + (n >= x.n ? x.rake : 0), 0);
  }
  const title = () => { const n = gotCount(); const l = C().codex.sets.filter(x => n >= x.n).pop(); return l ? l.title : null; };
  const nextSet = () => { const n = gotCount(); return C().codex.sets.find(x => n < x.n) || null; };
  // 圖鑑「街坊」分頁籤要不要冒「新」：從沒打開過，或有剛收錄還沒看過的格
  const tabNew = () => { const s = Game.S; if (!s) return false; if (!s.flags.npcTabSeen) return true; const c = s.codexNpc || {}; return Object.keys(c).some(k => c[k] && c[k].got && c[k].isNew); };

  // ================= 點到路人的小卡台詞（企劃 98-5、98-7；每次打開重抽）=================
  function line(g, where) {
    const L = C().lines, ty = typeOf(g && g.typeId);
    const own = ty && L.byCell[ty.cell];
    let slot = null;
    try { slot = Game.slotAt().name; } catch (e) { slot = null; }
    const late = !!slot && L.lateSlots.includes(slot);
    if (g.phase === 'giveup') return pickOne(L.giveup);
    if (where === 'queue') return late && Math.random() < L.lateChance ? pickOne(L.late) : pickOne(L.queue);
    if (g.st0 > 0 && g.stayLeft < g.st0 * L.leavingStayRatio) return pickOne(L.leaving);
    if (g.phase === 'walkIn') return own && Math.random() < L.cellLineChance ? pickOne(own) : pickOne(L.walkIn);
    if (late && Math.random() < L.lateChance) return pickOne(L.late);
    return own && Math.random() < L.cellLineChance ? pickOne(own) : pickOne(L.seated);
  }

  // ================= 存檔 =================
  // 讀檔清洗：只收 18 個格 id、seen 整數 0～1e9；舊存檔沒有 → 空的（所有人都從 0 開始）
  // 同時處理企劃 98-9：圖鑑門檻調低後，見過次數已達新門檻、還沒收錄的常客直接收錄（照常 +10U；只跳一則通知）
  function sanitize(d, s) {
    const x = d && d.codexNpc && typeof d.codexNpc === 'object' && !Array.isArray(d.codexNpc) ? d.codexNpc : {};
    s.codexNpc = {};
    if (cfgOn()) C().codex.cells.forEach(cc => {
      const v = x[cc.id];
      if (!v || typeof v !== 'object') return;
      s.codexNpc[cc.id] = { seen: Math.round(num(v.seen, 0, 0, 1e9)), got: v.got === true, isNew: v.isNew === true };
    });
    if (typeof CONFIG_P4 === 'undefined' || !CONFIG_P4.enabled || !s.codex) return;
    let n = 0;
    CONFIG_P4.guests.types.forEach(ty => {
      if (ty.rarity !== 'common' && ty.rarity !== 'uncommon') return;
      const c = s.codex[ty.id], need = CONFIG_P4.guests.collectNeed[ty.rarity] || 5;
      if (c && !c.got && c.seen >= need) { c.got = true; c.isNew = true; n++; }
    });
    if (n) {
      const coins = n * Price.of(CONFIG_P4.guests.reward.perCollectM, Price.unitOf(s.tables));
      s.coins += coins; s.lifetimeEarned += coins;
      s.flags.firstCollect = true;
      s._lowerNeedN = n;   // 不存檔：開好遊戲後跳一則通知（p4ui.js）
    }
  }
  // 讀檔後那一則通知的文字（拿一次就清掉）
  function takeLowerNeedNotice() {
    const s = Game.S;
    if (!s || !s._lowerNeedN) return null;
    const n = s._lowerNeedN; delete s._lowerNeedN;
    return C().hints.lowerNeed.replace('{n}', n);
  }

  const debug = {
    fill(cid, n) { if (cellCfg(cid)) { const c = cellState(cid); c.seen = 0; c.got = false; see(PRE + (C().bases.find(b => b.cell === cid).pair ? 'm_couple' : C().bases.find(b => b.cell === cid).id), n == null ? C().codex.need : n, null); } return cellState(cid); },
    gotN(k) { C().codex.cells.slice(0, k).forEach(cc => { const c = cellState(cc.id); if (!c.got) { c.seen = C().codex.need; c.got = true; } }); return gotCount(); },
    clear() { if (Game.S) Game.S.codexNpc = {}; },
  };

  return {
    PRE, on, isId, baseOf, typeOf, okId, cellOf, cellCfg, pickType, pickSingleId, single, convert, convertId, arrivePair, inClub, here, uniqOn, isAnon, anonOf, anonId, baseId, noName,
    see, got, gotCount, rakeBonus, title, nextSet, tabNew, line, sanitize, takeLowerNeedNotice, debug,
  };
})();
