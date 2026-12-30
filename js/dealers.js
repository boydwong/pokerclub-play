// P9 荷官角色（取代「荷官熟練度」）、人力市場、座椅舒適、場務經理、店員名字（規則）
// 規格：docs/企劃/3_彩池餐飲荷官.md 第 23～26 節、docs/企劃/5_角色擴充與改名.md 第 38、39 節、docs/企劃/4_娛樂桌.md 第 31-3 節
// 數字在 CONFIG_P5.dealers／seat／staff（js/config.js）；畫面在 js/p9ui.js
// 存檔欄位（Game.S）：
//   dealers: [{ id 名冊 id, lv 等級, at 在哪（撲克桌的索引 0～／'bj'／'bac'／null＝替補）, nick 暱稱（沒改＝null）}]
//            P11c 起每位多 grade（稀有度 common／rare／epic／legendary）、skill（特殊技能，現在 null）
//   market:  { slots: [{ id, cost }｜{ id:null, refillAt }]（3 格）, nextRefreshAt（俱樂部秒數）, bonus: { id, until, cost }｜null }（cost＝產生時存好的招募價格）
//   manager: 有沒有請場務經理；staffNick: { bartender, chef, manager }（沒改＝null）
//   firedIds: 開除過的荷官名冊 id（開除功能 2026-12-16：人力市場不再抽到他們；名冊抽光時才例外）
// 會發出的 Bus 事件：dealerHire {d}、dealerMove {d}、dealerUp {d}、managerHire、dealerFire {d, at, wasAce}、managerFire
const Dealers = (() => {
  const C = () => CONFIG_P5.dealers;
  const st = () => Game.S;
  const on = () => typeof CONFIG_P5 !== 'undefined' && !!CONFIG_P5.enabled && !!CONFIG_P5.dealers;
  const HOUR = 3600;
  const roster = () => C().roster;
  const R = id => roster().find(x => x.id === id) || null;
  const ids = () => roster().map(x => x.id);
  const list = () => (st() && st().dealers) || [];
  const byId = id => list().find(d => d.id === id) || null;
  const starOf = d => (R(d.id) || { star: 1 }).star;
  // P11c 稀有度預留：每位荷官（存檔）帶 grade（common／rare／epic／legendary）、skill（特殊技能代號，現在一律 null）
  //   新請的荷官照名冊的 grade（P12 起 3★＝稀有、其他普通）；之後抽卡（P17）抽到的稀有荷官，存檔上的 grade 會和名冊不同
  const GRADES = () => (typeof CONFIG_GRADE !== 'undefined' ? CONFIG_GRADE.list : ['common', 'rare', 'epic', 'legendary']);
  const gradeDef = id => (R(id) && GRADES().includes(R(id).grade) ? R(id).grade : 'common');
  const gr = o => { o.grade = gradeDef(o.id); o.skill = null; return o; };
  const gradeOf = d => (d && GRADES().includes(d.grade) ? d.grade : d ? gradeDef(d.id) : 'common');
  const spOf = d => (R(d.id) || { sp: 'steady' }).sp;
  const specName = sp => C().specialties[sp] ? C().specialties[sp].name : '';
  const maxLv = d => C().maxLvByStar[starOf(d)] || 6;
  const fameOk = lv => !Game.p4On() || st().fameTierLv >= lv;
  // 穩定價格（企劃 8 第 73 節）：應徵者產生時用當下的 U 把價格算好存起來，畫面重畫、重開都不變
  const priceOf = (id, tables) => Price.of(C().market.hireCostM[R(id).star], tables ? Price.unitOf(tables) : undefined);
  const slotOf = id => ({ id, cost: priceOf(id) });
  // 讀檔時：存的價格不是正數、或比應有價格 ×10 還貴 → 壞資料，用讀檔當下的 U 重算
  const costOk = (id, c, tables) => typeof c === 'number' && Number.isFinite(c) && c > 0 && c <= C().market.hireCostM[R(id).star] * Price.unitOf(tables) * CONFIG_PRICE.badCostMult;

  // ================= 新遊戲 =================
  function fresh() {
    return {
      dealers: [gr({ id: C().starter, lv: 0, at: 0, nick: null })],
      market: { slots: [], nextRefreshAt: null, bonus: null },
      manager: false,
      staffNick: { bartender: null, chef: null, manager: null },
      firedIds: [],              // 開除過的荷官（不回人力市場）
      saveVer: 9,               // 存檔結構版本（P9 起）
    };
  }

  // ================= 名字、性別、在哪 =================
  // 顯示名字一律走這裡（企劃 39-2）：有暱稱用暱稱，沒有用名冊名字
  const nameOf = d => (d && d.nick) || (d && R(d.id) ? R(d.id).name : '');
  const genderOf = d => (d && R(d.id) && R(d.id).g) || 'm';
  const pron = d => (CONFIG_CHARS.pronoun || { f: '她', m: '他' })[genderOf(d)] || '他';
  const STAFF = ['bartender', 'chef', 'manager'];
  const staffName = k => (st() && st().staffNick && st().staffNick[k]) || CONFIG_P5.staff[k].name;
  const atTable = ti => list().find(d => d.at === ti) || null;
  const atCasino = k => list().find(d => d.at === k) || null;
  const CAS_NAME = { bj: '21 點桌', bac: '百家樂桌', sg: '三公桌', nn: '妞妞桌' };   // P13b 加三公、妞妞
  const isCas = at => typeof at === 'string' && !!CAS_NAME[at];
  // P13c 特殊撲克桌（奧馬哈、短牌；js/xpoker.js）：位置用桌的 id：'plo'／'sd'／'plo2'／'sd2'（種類是 t.kind，不能拿來當位置），發牌速度、升級費用照撲克桌
  const isXp = at => typeof at === 'string' && typeof XPoker !== 'undefined' && XPoker.isKey(at);
  const xpT = at => (typeof XPoker !== 'undefined' ? XPoker.T(at) : null);
  // P13i 天字號桌：位置 'svip'（每 2 級多打 1 手、專長效果見 js/svip.js；發牌秒數固定，不受荷官速度影響）
  const isSv = at => at === 'svip';
  const svOpen = () => typeof Svip !== 'undefined' && Svip.isOpen();
  const placeName = at => at == null ? '替補' : isCas(at) ? CAS_NAME[at] : isXp(at) ? XPoker.nameOf(at) : isSv(at) ? CONFIG_LEFT.svip.name : (at + 1) + ' 號桌';
  const tiOf = t => (t && isXp(t.id)) ? t.id : st().tables.indexOf(t);
  const dealerOf = t => atTable(tiOf(t));
  // P10b 好友互助：借來的客座荷官代替那桌的荷官上桌（效果、發牌速度照客座荷官）；升級、改名還是那桌自己的荷官
  const guestAt = ti => (typeof Help !== 'undefined' ? Help.guestDealerAt(ti) : null);
  const effAt = ti => guestAt(ti) || atTable(ti);
  // P10b：借給好友中的荷官（外借中不能派桌、升級；可以改名）
  const isLent = d => !!d && typeof Help !== 'undefined' && Help.lentDealerId() === d.id;

  // ================= 發牌速度 =================
  const U = () => CONFIG.upgrades.dealer;
  function fastMult(d) {
    if (!d || spOf(d) !== 'fast') return 1;
    return C().specialties.fast.handTimeMult[starOf(d)] || 1;
  }
  // 荷官本人的每手秒數倍率（等級 ×0.92^lv × 快手）
  const speedMult = d => Math.pow(U().handTimeMult, d.lv) * fastMult(d);
  // 撲克桌每手秒數（不含事件效果）：正式荷官 12 × 0.92^lv × 快手；代班荷官固定 12 秒
  function baseHandSec(t) {
    if (!on()) return CONFIG.time.baseHandSec * Math.pow(U().handTimeMult, t.dealerLv || 0);
    const d = effAt(tiOf(t));
    return d ? CONFIG.time.baseHandSec * speedMult(d) : C().tempDealerHandSec;
  }
  // 娛樂桌每局秒數：正式荷官照撲克的倍率；代班荷官固定 15／20 秒（企劃 31-3）
  function casinoRoundSec(k, base) {
    if (!on()) return base;
    const d = atCasino(k);
    return d ? base * speedMult(d) : base;
  }

  // ================= 升級費用 =================
  // P10a 省錢日；P10b 借給好友拿到的帶桌經驗：下次升級便宜（升級一次就用掉）
  const xpOff = d => (typeof Help !== 'undefined' ? Help.xpDiscount(d) : 0);
  // 固定價格表（企劃 19）：只看星級和目前等級，在哪張桌、有沒有上桌都一樣；滿級或查不到＝Infinity（不能升）
  function costOf(d) {
    const base = (C().upCostByStar[starOf(d)] || [])[d.lv];
    if (!base || d.lv >= maxLv(d)) return Infinity;
    return base * (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1) * (1 - xpOff(d));
  }
  function buyLevel(d) {
    if (!d || d.lv >= maxLv(d) || isLent(d)) return false;
    if (!Game.spendUp(costOf(d))) return false;
    if (d.xp) delete d.xp;
    d.lv++;
    Bus.emit('dealerUp', { d });
    Bus.emit('upgrade', { table: typeof d.at === 'number' ? st().tables[d.at] : null, kind: 'dealer' });
    return true;
  }

  // ================= 專長效果 =================
  const spAt = (d, sp) => !!d && spOf(d) === sp;
  // 招財：這桌大戶的權重 ×1.3／×1.6／×2
  function whaleMultOf(d) { return spAt(d, 'lucky') ? C().specialties.lucky.whaleMult[starOf(d)] : 1; }
  // 好運：這桌大底池機率 ×1.2／×1.4／×1.6
  function bigPotMultOf(d) { return spAt(d, 'fortune') ? C().specialties.fortune.bigPotMult[starOf(d)] : 1; }
  // 親切：還沒收錄的客人來這桌，圖鑑多算 1／1／2 次
  function extraSightOf(d) { return spAt(d, 'kind') ? C().specialties.kind.extraSight[starOf(d)] : 0; }
  const whaleMultAt = ti => on() ? whaleMultOf(effAt(ti)) : 1;
  const bigPotMultAt = ti => on() ? bigPotMultOf(effAt(ti)) : 1;
  const extraSightAt = ti => on() ? extraSightOf(effAt(ti)) : 0;
  // 穩重：這桌不會抽到「荷官發錯牌」；2★ 起負面事件對這桌效果減半
  const steadyAt = ti => on() && spAt(effAt(ti), 'steady');
  const negHalfAt = ti => { const d = on() ? effAt(ti) : null; return spAt(d, 'steady') && starOf(d) >= C().specialties.steady.negHalfFromStar; };
  // 娛樂桌（企劃 31-3）：招財＝大戶權重、好運＝客人大贏熱度 +2、親切同撲克、穩重沒有作用
  const casinoWhaleMult = k => on() ? whaleMultOf(atCasino(k)) : 1;
  const casinoFortune = k => on() && spAt(atCasino(k), 'fortune');
  const casinoExtraSight = k => on() ? extraSightOf(atCasino(k)) : 0;

  // 專長說明（畫面用；where：'poker'／'casino'）
  function specText(d, where) {
    const sp = spOf(d), s = starOf(d), S = C().specialties[sp];
    const pct = v => Math.round(Math.abs(1 - v) * 100);
    if (where === 'casino') {
      if (sp === 'fast') return `快手：每局時間再 −${pct(S.handTimeMult[s])}%`;
      if (sp === 'lucky') return `招財：大戶來這桌 ×${S.whaleMult[s]}`;
      if (sp === 'fortune') return '好運：客人大贏時熱度 +2';
      if (sp === 'kind') return `親切：新客第一次來，圖鑑多算 ${S.extraSight[s]} 次`;
      return '穩重：在娛樂桌沒有作用';
    }
    if (sp === 'fast') return `快手：每手時間再 −${pct(S.handTimeMult[s])}%`;
    if (sp === 'lucky') return `招財：這桌大戶來的機率 ×${S.whaleMult[s]}`;
    if (sp === 'fortune') return `好運：這桌大底池機率 ×${S.bigPotMult[s]}`;
    if (sp === 'kind') return `親切：新客第一次來，圖鑑多算 ${S.extraSight[s]} 次`;
    return s >= S.negHalfFromStar ? '穩重：這桌不會發錯牌，負面事件效果減半' : '穩重：這桌不會發錯牌';
  }

  // ================= 人數上限、人力市場 =================
  const casinoOpenCount = () => (typeof Casino !== 'undefined' && Casino.on() && st().casino) ? Casino.KINDS.filter(k => Casino.isOpen(k)).length : 0;
  const xpOpenCount = () => typeof XPoker !== 'undefined' ? XPoker.openCount() : 0;   // P13c 特殊撲克桌也各算一張
  const cap = () => st().tables.length + casinoOpenCount() + xpOpenCount() + (svOpen() ? 1 : 0) + C().market.rosterExtra;   // P13i 天字號也算一張
  const isFull = () => list().length >= cap();
  const marketUnlocked = () => on() && !!st() && st().tables.length >= C().market.unlockAtTables;
  const hired = id => !!byId(id);
  // 抽一位候選人：先依機率決定星等（沒開放的星等改抽 1★），再從「該星等、還沒招募、不在候選格」的人裡抽；
  // 該星等沒人就往低一級抽（企劃 38-2），全部沒人回傳 null（格子顯示「目前沒有應徵者」）
  function rollStar() {
    const P = C().market.starChance, r = Math.random();
    let s = r < P[3] ? 3 : r < P[3] + P[2] ? 2 : 1;
    if (!fameOk(C().market.starFameLv[s])) s = 1;
    return s;
  }
  // 候選人的預設名字已經被玩家拿去當暱稱（例如把小雨改名「阿凱」）→ 這一批不出現他
  const nickTaken = name => { const k = Names.clean(name).toLowerCase(); return list().some(d => d.nick && Names.clean(d.nick).toLowerCase() === k) || STAFF.some(x => st().staffNick && st().staffNick[x] && Names.clean(st().staffNick[x]).toLowerCase() === k); };
  // 開除過的人不回人力市場；只有「排除他們就完全抽不到人」時才例外（名冊 16 位、上限最多 12 位，避免開除太多人後市場永遠空著）
  const firedList = () => (st() && Array.isArray(st().firedIds) ? st().firedIds : []);
  function pickFrom(star, exclude, allowFired) {
    const fired = allowFired ? [] : firedList();
    const poolAt = s => roster().filter(r => r.star === s && !hired(r.id) && !exclude.includes(r.id) && !fired.includes(r.id) && !nickTaken(r.name));
    for (let s = star; s >= 1; s--) {
      const pool = poolAt(s);
      if (pool.length) return pool[Math.floor(Math.random() * pool.length)].id;
      if (!CONFIG_CHARS.marketFallbackLowerStar) break;
    }
    // 企劃 99-3：往低找也沒人 → 再往高一星找（只找已開放的星等），避免舊玩家把 1★ 招滿或開除後一直「沒有應徵者」
    const up = star + 1;
    if (CONFIG_CHARS.marketFallbackUpperStar && C().market.starFameLv[up] != null && fameOk(C().market.starFameLv[up])) {
      const pool = poolAt(up);
      if (pool.length) return pool[Math.floor(Math.random() * pool.length)].id;
    }
    return null;
  }
  const pickCandidate = (star, exclude) => pickFrom(star, exclude, false) || (firedList().length ? pickFrom(star, exclude, true) : null);
  const mk = () => { const s = st(); if (!s.market) s.market = { slots: [], nextRefreshAt: null, bonus: null }; return s.market; };
  const shownIds = () => { const m = mk(); return m.slots.map(x => x.id).filter(Boolean).concat(m.bonus ? [m.bonus.id] : []); };
  function refresh() {
    const m = mk(), s = st();
    const keep = m.bonus ? [m.bonus.id] : [];
    m.slots = [];
    for (let i = 0; i < C().market.slots; i++) {
      const id = pickCandidate(rollStar(), keep.concat(m.slots.map(x => x.id).filter(Boolean)));
      m.slots.push(id ? slotOf(id) : { id: null, refillAt: null });
    }
    m.nextRefreshAt = s.clubAgeSec + C().market.refreshHours * HOUR;
    Bus.emit('marketRefresh', {});
  }
  // 每一步（Sim.step 呼叫）：到時間換一批、招募後的空位 1 小時補上、2★ 面試候選人到期
  function tick() {
    if (!marketUnlocked()) return;
    const m = mk(), s = st();
    if (m.nextRefreshAt == null || s.clubAgeSec >= m.nextRefreshAt) { refresh(); return; }
    m.slots.forEach((x, i) => {
      if (x.id || x.refillAt == null || s.clubAgeSec < x.refillAt) return;
      const id = pickCandidate(rollStar(), shownIds());
      m.slots[i] = id ? slotOf(id) : { id: null, refillAt: null };   // 補上的這一位用當下的 U
    });
    if (m.bonus && (s.clubAgeSec >= m.bonus.until || hired(m.bonus.id))) m.bonus = null;
  }
  // 事件 #9「新荷官來應徵」：人力市場多一位 2★ 候選人（不佔原本 3 格，24 小時內有效）
  function addBonus(star, hours) {
    const m = mk(), s = st();
    const id = pickCandidate(star, shownIds());
    if (!id) return null;
    m.bonus = { id, until: s.clubAgeSec + hours * HOUR, cost: priceOf(id) };
    return id;
  }
  // 招募價格＝存著的價格（不重算）；萬一找不到（不在名單上）才照當下的 U 算
  function hireCost(id) {
    const m = mk(), x = m.slots.find(v => v.id === id) || (m.bonus && m.bonus.id === id ? m.bonus : null);
    return x && x.cost > 0 ? x.cost : priceOf(id);
  }
  // 招募：slot＝0～2 或 'bonus'。招來的人先補到「代班荷官」的撲克桌，沒有就當替補
  function hire(slot) {
    if (!marketUnlocked() || isFull()) return null;
    const m = mk();
    const src = slot === 'bonus' ? m.bonus : m.slots[slot];
    if (!src || !src.id || hired(src.id)) return null;
    if (!Game.spend(hireCost(src.id))) return null;
    const d = gr({ id: src.id, lv: 0, at: null, nick: null });
    // 保險：候選人出現後玩家才把別人改成同名 → 那位的暱稱還原成預設名字（不讓店裡出現兩個同名）
    const nm = Names.clean(R(src.id).name).toLowerCase();
    list().forEach(x => { if (x.nick && Names.clean(x.nick).toLowerCase() === nm) x.nick = null; });
    STAFF.forEach(k => { const v = st().staffNick && st().staffNick[k]; if (v && Names.clean(v).toLowerCase() === nm) st().staffNick[k] = null; });
    const empty = st().tables.findIndex((t, i) => !atTable(i));
    if (empty >= 0) d.at = empty;
    list().push(d);
    if (Array.isArray(st().firedIds)) st().firedIds = st().firedIds.filter(x => x !== d.id);   // 例外情況又招回來 → 不再算開除過
    if (slot === 'bonus') m.bonus = null;
    else m.slots[slot] = { id: null, refillAt: st().clubAgeSec + C().market.refillAfterHireHours * HOUR };
    st().flags.dealerHired = true;
    Bus.emit('dealerHire', { d });
    return d;
  }
  // 換桌（免費、不限次數）：目的地已經有人就兩人對調
  function validPlace(at) {
    if (at == null) return true;
    if (isCas(at)) return typeof Casino !== 'undefined' && Casino.on() && Casino.isOpen(at);
    if (isXp(at)) return !!xpT(at);
    if (isSv(at)) return svOpen();
    return Number.isInteger(at) && at >= 0 && at < st().tables.length;
  }
  function assign(id, at) {
    const d = byId(id);
    if (!d || !validPlace(at) || d.at === at || isLent(d)) return false;   // P10b 外借中不能派桌
    const other = at == null ? null : list().find(x => x !== d && x.at === at);
    if (other) other.at = d.at;
    d.at = at;
    Bus.emit('dealerMove', { d });
    return true;
  }

  // ================= 場務經理 =================
  const managerUnlocked = () => on() && Game.p4On() && st().fameTierLv >= CONFIG_P5.staff.manager.unlockFameLv;
  const managerCost = () => Price.of(CONFIG_P5.staff.manager.hireCostM);   // 只有一位、不用存：照當下的 U（買桌／升盲注才變）
  function hireManager() {
    if (!managerUnlocked() || st().manager) return false;
    if (!Game.spend(managerCost())) return false;
    st().manager = true;
    Bus.emit('managerHire', {});
    return true;
  }
  // 開除經理（老闆 2026-12-16）：不退錢；暱稱一起清掉；之後可以照當下價格再請
  function fireManager() {
    if (!on() || !st().manager) return false;
    st().manager = false;
    if (st().staffNick) st().staffNick.manager = null;
    Bus.emit('managerFire', {});
    return true;
  }
  // 事件卡沒處理時：有經理就用「經理建議」的選項，沒有回傳 null（照預設）
  function managerPick(cardId) {
    if (!on() || !st().manager) return null;
    const v = CONFIG_P5.staff.manager.autoPick[cardId];
    return Number.isInteger(v) ? v : null;
  }

  // ================= 開除荷官（老闆 2026-12-16，見 DECISIONS「開除員工」）=================
  // 只能開除「自己的」荷官（S.dealers 裡的人）；代班、客座（好友借來的）不在名單裡，本來就開除不了
  // 不能開除：借給好友中（回來後才能）、店裡最後一位荷官（讀檔清洗遇到 0 位會免費補回小雨，所以至少留一位）
  // 回傳 { ok, why: null|'none'|'lent'|'last' }
  function canFire(id) {
    const d = byId(id);
    if (!on() || !d) return { ok: false, why: 'none' };
    if (isLent(d)) return { ok: false, why: 'lent' };
    if (list().length <= 1) return { ok: false, why: 'last' };
    return { ok: true, why: null };
  }
  const raidOn = () => typeof RaidGame !== 'undefined' && RaidGame.on() && !!st().raid;
  // 確認視窗要的資料：名字、稀有度、在哪、是不是王牌（開除後防守少幾 %）
  function fireInfo(id) {
    const d = byId(id);
    if (!d) return null;
    const g = gradeOf(d);
    const ace = raidOn() && RaidGame.aceId() === id;
    let aceLoss = 0;
    if (ace) { const df = RaidGame.defense(); aceLoss = Math.max(0, df.total - Math.min(df.total, df.guard)); }   // 總防守有上限：少的是「實際」少掉的
    return { id, name: nameOf(d), pron: pron(d), grade: g, rare: g !== 'common', at: d.at, ace, aceLoss };
  }
  // 開除：不退錢、名額立刻空出來；他在的桌子改由代班荷官發牌（和「沒派人的桌」一樣）
  function fire(id) {
    if (!canFire(id).ok) return false;
    const s = st(), d = byId(id), at = d.at;
    const wasAce = raidOn() && RaidGame.aceId() === id;
    s.dealers = s.dealers.filter(x => x !== d);
    if (!Array.isArray(s.firedIds)) s.firedIds = [];
    if (!s.firedIds.includes(id)) s.firedIds.push(id);
    // 人力市場的候選格本來就不會有已招募的人；保險起見清一次
    const m = mk();
    m.slots = m.slots.map(x => (x && x.id === id ? { id: null, refillAt: s.clubAgeSec } : x));
    if (m.bonus && m.bonus.id === id) m.bonus = null;
    // 王牌荷官：清掉（setAce 會重算防守、存檔、通知公開資料更新）
    if (wasAce) RaidGame.setAce(null);
    Bus.emit('dealerFire', { d, at, wasAce });
    return true;
  }

  // ================= 座椅舒適（取代桌邊服務）=================
  const seatVisible = () => on() && st().tables.some(t => t.tableLevel >= CONFIG_P5.seat.unlockAtTableLevel || t.serviceLv > 0);
  const seatStayMult = t => 1 + CONFIG_P5.seat.stayBonusPerLv * t.serviceLv;

  // ================= 改名（荷官、吧台師傅、廚師、場務經理）=================
  // 誰可以改：已招募的荷官、蓋好的吧台／廚房的師傅、請來的經理（企劃 39-1）
  function staffAvailable(k) {
    if (k === 'manager') return !!st().manager;
    if (typeof Food === 'undefined') return false;
    return Food.built(k === 'bartender' ? 'bar' : 'kitchen');
  }
  // 店裡目前所有荷官、店員的名字（排除 self：{dealer:id} 或 {staff:k}）
  function takenNames(self) {
    const out = [];
    list().forEach(d => { if (!(self && self.dealer === d.id)) out.push(nameOf(d)); });
    STAFF.forEach(k => { if (!(self && self.staff === k)) out.push(staffName(k)); });
    return out.map(x => Names.clean(x).toLowerCase());
  }
  // 檢查：{ name, err: ''|'empty'|'char'|'long'|'bad'|'dup' }
  function checkName(raw, self) {
    const r = Names.check(raw, CONFIG_CHARS.rename.staffMaxUnits);
    if (!r.err && takenNames(self).includes(r.name.toLowerCase())) r.err = 'dup';
    return r;
  }
  const defaultName = self => self.dealer ? R(self.dealer).name : CONFIG_P5.staff[self.staff].name;
  // 改名：raw＝null 代表還原預設名字
  function rename(self, raw) {
    const restore = raw == null;
    const r = checkName(restore ? defaultName(self) : raw, self);
    if (r.err) return r;
    const nick = r.name === defaultName(self) ? null : r.name;
    if (self.dealer) { const d = byId(self.dealer); if (!d) return { name: r.name, err: 'empty' }; d.nick = nick; }
    else st().staffNick[self.staff] = nick;
    Bus.emit('staffRename', self);
    return r;
  }

  // ================= 舊存檔轉換、讀檔清洗 =================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  const cleanNick = v => { if (typeof v !== 'string') return null; const r = Names.check(v, CONFIG_CHARS.rename.staffMaxUnits); return r.err ? null : r.name; };
  // 舊存檔（P9 之前，每張桌有「荷官熟練度」dealerLv）：見 docs/DECISIONS.md「P9 修正」
  //  1 號桌 → 小雨（最多 Lv6；超過的部分退錢，企劃 26 實作備註）
  //  其他桌 Lv0 → 代班荷官（一樣 12 秒，沒有損失）
  //  其他桌 Lv1 以上 → 免費派一位穩重／親切的名冊荷官接手、等級照舊，發牌速度和收入都不變
  //  等級超過上限、或名冊派完 → 多的等級退錢
  // 退錢一律用「入門桌」的升級價（Thor 退回 1）：舊版升盲注不會把熟練度歸零，大多數等級是在便宜桌升的，
  // 用現在的盲注計價會退太多（頂級桌可以退到上兆）。寧可少退、不要白送。
  const refundOf = (from, to) => { const base = CONFIG.tiers[0].levelBase; let r = 0; for (let k = from; k < to; k++) r += base * U().costMult * Math.pow(U().costGrowth, k); return r; };
  // 接手的荷官只挑「不會讓收入變多」的專長（Thor 退回 2）：穩重優先、再來親切；不派快手、招財、好運。
  // 星等只決定等級上限，不影響速度；挑「上限夠用的最低星等」，都不夠就派上限最高的那位、多的等級退錢。
  const CONVERT_SP = ['steady', 'kind'];
  function convertOld(d, s) {
    const raw = Array.isArray(d.tables) ? d.tables : [];
    const lvOf = i => int(raw[i] && raw[i].dealerLv, 0, 0, U().max);
    const used = new Set([C().starter]);
    const out = [], handed = [];
    let refund = 0;
    const lv0 = lvOf(0), cap1 = C().maxLvByStar[1];
    out.push(gr({ id: C().starter, lv: Math.min(lv0, cap1), at: 0, nick: null }));
    refund += refundOf(cap1, lv0);
    const rank = r => CONVERT_SP.indexOf(r.sp);
    for (let i = 1; i < s.tables.length; i++) {
      const L = lvOf(i);
      if (L <= 0) continue;
      const pool = roster().filter(r => !used.has(r.id) && rank(r) >= 0);
      const fit = pool.filter(r => C().maxLvByStar[r.star] >= L).sort((a, b) => a.star - b.star || rank(a) - rank(b))[0];
      const pick = fit || pool.sort((a, b) => b.star - a.star || rank(a) - rank(b))[0];
      if (!pick) { refund += refundOf(0, L); continue; }
      const lv = Math.min(L, C().maxLvByStar[pick.star]);
      used.add(pick.id);
      out.push(gr({ id: pick.id, lv, at: i, nick: null }));
      handed.push({ t: i + 1, id: pick.id, lv });
      refund += refundOf(lv, L);
    }
    s.dealers = out;
    refund = Math.round(refund);
    if (refund > 0) { s.coins += refund; s.flags.p9Refund = true; }
    s.p9Refund = refund;
    // 讀檔後跳一次說明（P9UI 顯示，看過就清掉）；完全沒升過荷官的舊存檔不用說
    if (lv0 > 0 || handed.length || refund > 0) s.p9Notice = { rain: Math.min(lv0, cap1), oldRain: lv0, refund, handed };
  }
  // ================= 版本保護（Captain 要求 5）=================
  // 每次存檔另外在本機留一份「P9 才有的資料」。舊版程式（P8）讀了 P9 存檔再存回去，荷官資料會消失；
  // 這時讀到「舊格式」存檔、而本機有同一個帳號的 P9 備份 → 用備份還原，不重新轉換成 Lv0。
  const BK = () => CONFIG.save.key + '_p9';
  const P9_GUESTS = () => (CONFIG_CHARS.newGuests || []).map(g => g.id);
  function writeBackup(s) {
    if (!on() || !s || !Array.isArray(s.dealers)) return;
    try {
      const codex = {};
      P9_GUESTS().forEach(id => { if (s.codex && s.codex[id]) codex[id] = s.codex[id]; });
      localStorage.setItem(BK(), JSON.stringify({ v: SAVE_VER, uid: s.ownerUid || null, saveId: s.saveId || null, at: DeviceClock.now(), dealers: s.dealers, market: s.market, staffNick: s.staffNick, manager: !!s.manager, firedIds: s.firedIds || [], codex, codexNpc: s.codexNpc || {} }));   // 街坊圖鑑一起備份（企劃 98-9）
    } catch (e) { /* 忽略 */ }
  }
  function readBackup(uid) {
    try {
      const b = JSON.parse(localStorage.getItem(BK()) || 'null');
      if (!b || typeof b !== 'object' || !Array.isArray(b.dealers) || (b.uid || null) !== (uid || null)) return null;
      return b;
    } catch (e) { return null; }
  }
  const clearBackup = () => { try { localStorage.removeItem(BK()); } catch (e) { /* 忽略 */ } };
  const SAVE_VER = 9;
  function sanitize(d, s) {
    if (!on()) return;
    const known = ids();
    if (Array.isArray(d.dealers)) {
      const used = new Set(), places = new Set();
      s.dealers = [];
      d.dealers.slice(0, 40).forEach(x => {
        if (!x || typeof x !== 'object' || !known.includes(x.id) || used.has(x.id)) return;
        used.add(x.id);
        let at = null;
        if (Number.isInteger(x.at) && x.at >= 0 && x.at < s.tables.length) at = x.at;
        else if (isCas(x.at) && s.casino && s.casino[x.at] && s.casino[x.at].open) at = x.at;
        else if (isXp(x.at) && s.xt && s.xt[x.at]) at = x.at;   // P13c 特殊撲克桌（XPoker.sanitize 要在這之前）
        else if (isSv(x.at) && s.svip && s.svip.open) at = x.at;   // P13i 天字號桌（Svip.sanitize 要在這之前）
        if (at != null && places.has(at)) at = null;
        if (at != null) places.add(at);
        const r = R(x.id);
        const o = { id: x.id, lv: int(x.lv, 0, 0, C().maxLvByStar[r.star]), at, nick: cleanNick(x.nick) };
        o.grade = GRADES().includes(x.grade) ? x.grade : gradeDef(x.id);              // P11c 舊存檔沒有 → 照名冊
        // P12 Captain 決定：名冊 3★ 改成稀有 → 舊存檔存著「普通」的也補成名冊的等級（只往上補，不會把抽卡抽到的高等級降回去）
        if (GRADES().indexOf(o.grade) < GRADES().indexOf(gradeDef(x.id))) o.grade = gradeDef(x.id);
        o.skill = typeof x.skill === 'string' && /^[a-z0-9_]{1,24}$/.test(x.skill) ? x.skill : null;
        const xp = num(x.xp, 0, 0, 100);   // P10b 帶桌經驗（小時）：沒有就不加這個欄位
        if (xp > 0) o.xp = xp;
        s.dealers.push(o);
      });
      if (!s.dealers.length) s.dealers.push(gr({ id: C().starter, lv: 0, at: places.has(0) ? null : 0, nick: null }));
    } else {
      // 舊格式：先看本機有沒有同帳號的 P9 備份（被舊版程式蓋掉的情況），有就還原；沒有才是真的舊存檔 → 轉換
      // 只有「從那份 P9 存檔接下去」的舊格式存檔才還原（Thor 第 2 輪）：存檔代號一樣，或代號歷史（hist／roots，舊版同步會保留）裡有它。
      // 別台還沒更新的裝置用 P8 正常玩出來的較新進度，代號線不同 → 照舊存檔轉換。
      // 保險：舊格式存檔任一桌荷官熟練度 > 0（P8 真的花錢升過）→ 一律轉換，不用備份。
      const bk = readBackup(d.ownerUid);
      const strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
      const sameLine = bk && ((d.saveId || null) === (bk.saveId || null) || (bk.saveId && strs(d.hist).concat(strs(d.roots)).includes(bk.saveId)));
      const anyLv = (Array.isArray(d.tables) ? d.tables : []).some(t => t && Number(t.dealerLv) > 0);
      if (bk && sameLine && !anyLv) {
        const keep = Object.assign({}, d, { dealers: bk.dealers, market: bk.market, staffNick: bk.staffNick, manager: bk.manager, firedIds: bk.firedIds });
        sanitize(keep, s);
        // 舊版不認得的新客人，圖鑑紀錄也一起補回（舊格式那份沒有才補）
        if (bk.codex && s.codex) P9_GUESTS().forEach(id => { const c = bk.codex[id];
          if (c && typeof c === 'object' && !s.codex[id]) s.codex[id] = { seen: int(c.seen, 0, 0, 1e9), got: c.got === true, isNew: c.isNew === true, tc: (Array.isArray(c.tc) ? c.tc : []).slice(0, CONFIG.table.maxTables).map(v => int(v, 0, 0, 1e9)) };
        });
        // 街坊圖鑑（舊版不認得）：舊格式那份沒有才補回
        if (bk.codexNpc && typeof Npc !== 'undefined' && (!s.codexNpc || !Object.keys(s.codexNpc).length)) { const tmp = { codex: null }; Npc.sanitize({ codexNpc: bk.codexNpc }, tmp); s.codexNpc = tmp.codexNpc; }
        s.flags.p9Restored = true;
        return;
      }
      convertOld(d, s);
    }
    // 店員暱稱
    s.staffNick = { bartender: null, chef: null, manager: null };
    if (d.staffNick && typeof d.staffNick === 'object') STAFF.forEach(k => { s.staffNick[k] = cleanNick(d.staffNick[k]); });
    s.manager = d.manager === true;
    s.saveVer = SAVE_VER;   // 存檔結構版本（P9＝9）
    // 舊存檔轉換說明：沒看過就保留
    const N = d.p9Notice;
    if (N && typeof N === 'object' && !s.p9Notice) s.p9Notice = { rain: int(N.rain, 0, 0, 10), oldRain: int(N.oldRain, 0, 0, 99), refund: num(N.refund, 0, 0), handed: (Array.isArray(N.handed) ? N.handed : []).slice(0, 12).filter(h => h && R(h.id)).map(h => ({ t: int(h.t, 1, 1, 99), id: h.id, lv: int(h.lv, 0, 0, 10) })) };
    // 暱稱撞名（存檔被改過，或有人的暱稱不能用、剛換回原本的名字）：暱稱和別人的原名一樣 → 也換回原名；兩個暱稱一樣 → 後面的換。換了可能又撞到別人，做到沒有為止
    const keyOf = v => Names.clean(v).toLowerCase();
    const who = s.dealers.map(x => ({ def: R(x.id).name, get: () => x.nick, drop: () => { x.nick = null; } }))
      .concat(STAFF.map(k => ({ def: CONFIG_P5.staff[k].name, get: () => s.staffNick[k], drop: () => { s.staffNick[k] = null; } })));
    for (let again = true; again;) {
      again = false;
      const seen = new Set(who.filter(w => !w.get()).map(w => keyOf(w.def)));
      who.forEach(w => { if (!w.get()) return; const n = keyOf(w.get()); if (seen.has(n)) { w.drop(); again = true; } else seen.add(n); });
    }
    // 人力市場
    const m = d.market && typeof d.market === 'object' ? d.market : {};
    const hiredIds = new Set(s.dealers.map(x => x.id));
    const okId = v => known.includes(v) && !hiredIds.has(v) ? v : null;
    s.market = { slots: [], nextRefreshAt: m.nextRefreshAt == null ? null : num(m.nextRefreshAt, null, 0), bonus: null };
    const src = Array.isArray(m.slots) ? m.slots.slice(0, C().market.slots) : [];
    const inSlots = new Set();
    src.forEach(x => {
      const id = x && okId(x.id);
      if (id && !inSlots.has(id)) { inSlots.add(id); s.market.slots.push({ id, cost: costOk(id, x.cost, s.tables) ? x.cost : priceOf(id, s.tables) }); }   // 舊存檔沒有價格 → 用讀檔當下的 U 補上
      // refillAt：null＝抽不到人、等下次換一批（照存）；原本有人但不能用（已招募、名冊沒有）→ 0＝馬上補
      else s.market.slots.push({ id: null, refillAt: x && x.id == null && x.refillAt === null ? null : x && x.refillAt != null ? num(x.refillAt, 0, 0) : 0 });
    });
    if (s.market.slots.length && s.market.slots.length < C().market.slots) while (s.market.slots.length < C().market.slots) s.market.slots.push({ id: null, refillAt: 0 });
    // 開除過的人：名冊有、現在不在店裡的 id 才留
    s.firedIds = [...new Set((Array.isArray(d.firedIds) ? d.firedIds : []).filter(v => known.includes(v) && !hiredIds.has(v)))].slice(0, 40);
    if (m.bonus && typeof m.bonus === 'object' && okId(m.bonus.id) && !inSlots.has(m.bonus.id)) s.market.bonus = { id: m.bonus.id, until: num(m.bonus.until, 0, 0), cost: costOk(m.bonus.id, m.bonus.cost, s.tables) ? m.bonus.cost : priceOf(m.bonus.id, s.tables) };
  }

  // ================= 除錯 =================
  const debug = {
    hireFree(id) { if (hired(id) || !R(id)) return null; const d = gr({ id, lv: 0, at: null, nick: null }); list().push(d); return d; },
    refresh() { refresh(); },
  };

  return {
    on, roster, R, list, byId, effAt, isLent, isXp, isSv, tiOf, starOf, spOf, specName, maxLv, fresh, nameOf, genderOf, pron, staffName, STAFF, atTable, atCasino, placeName, dealerOf,
    speedMult, baseHandSec, casinoRoundSec, costOf, buyLevel,
    whaleMultAt, bigPotMultAt, extraSightAt, steadyAt, negHalfAt, casinoWhaleMult, casinoFortune, casinoExtraSight, specText,
    cap, isFull, marketUnlocked, refresh, tick, addBonus, hireCost, hire, assign, validPlace, pickCandidate,
    managerUnlocked, managerCost, hireManager, managerPick, fireManager, canFire, fireInfo, fire,
    writeBackup, readBackup, clearBackup, SAVE_VER,
    seatVisible, seatStayMult, staffAvailable, checkName, defaultName, rename, sanitize, convertOld, debug, gradeOf, gradeDef,
  };
})();
