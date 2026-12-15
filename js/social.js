// P7：俱樂部名稱（改名規則）、遊戲 ID、公開資料上傳、排行榜、好友
// 規格：docs/企劃/5_角色擴充與改名.md 第 39 節（改名）、docs/企劃/6_互動玩法.md 第 50 節（公開欄位）、docs/美術規範.md 第 13 節（畫面）
// 雲端資料結構（Firestore；模擬後端用同樣的結構放在 localStorage，見 js/cloud.js）：
//   ids/{8 位數字}         { uid, at }          遊戲 ID 佔用表：只能建立、不能改；保證不重複
//   myid/{uid}             { id }               我的遊戲 ID（換裝置時拿回來）
//   public/{uid}           { id, name, ownerName, life, look, av, codexMask, tierLv, tables, days, v, updatedAt, ex?, dn? }  公開資料（排行榜、參觀用）
//                          P9 修正 2 起多 ex（餐飲區、娛樂桌）、dn（荷官名字），v＝2；舊版上傳的 v1 沒有這兩欄
//   users/{uid}/friends/{好友 uid}  { id, at }  我的好友清單（我加你＝寫在我這邊；兩邊都有＝互相好友）

// ================= 名字規則（荷官／店員改名 P9 也會用）=================
const Names = (() => {
  const R = () => CONFIG_CHARS.rename;
  // 允許：中文、日文假名（含長音ー）、英文、數字、空白、・ - _ . ' & !
  const ALLOWED = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ーA-Za-z0-9 ・\-_.'&!]*$/u;
  const toHalf = s => s.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/　/g, ' ');
  // 整理：全形英數轉半形、頭尾空白刪掉、連續空白合併成一個
  const clean = s => toHalf(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim();
  // 格數：半形（英數、半形符號、空白）1 格，其他 2 格
  const unitOf = c => { const k = c.codePointAt(0); return k >= 0x20 && k <= 0x7E ? 1 : 2; };
  const units = s => [...String(s)].reduce((n, c) => n + unitOf(c), 0);
  function fit(s, max) {       // 超過格數就切掉後面
    let n = 0, out = '';
    for (const c of String(s)) { if (n + unitOf(c) > max) break; n += unitOf(c); out += c; }
    return out;
  }
  const charOk = s => ALLOWED.test(s);
  // 不雅字比對前的整理（企劃 39-4）
  function norm(s) {
    const L = R().leetMap, sym = R().allowedSymbols;
    return [...toHalf(String(s)).toLowerCase()].map(c => L[c] || c).filter(c => c !== ' ' && !sym.includes(c)).join('');
  }
  let badList = null;
  const bads = () => badList || (badList = (typeof BAD_WORDS !== 'undefined' ? BAD_WORDS : []).map(norm).filter(Boolean));
  function isBad(s, club) {
    const n = norm(s);
    if (bads().some(w => n.includes(w))) return true;
    if (!club) return false;
    // 中文保留字：包含比對；英文保留字：整個單字比對（Big Money、Bigmac 不誤擋），整串去符號後等於保留字也擋（G.M.）
    const low = toHalf(String(s)).toLowerCase();
    const sym = R().allowedSymbols;
    const stripped = [...low].filter(c => c !== ' ' && !sym.includes(c)).join('');
    return R().clubReserved.some(w => {
      const k = toHalf(String(w)).toLowerCase();
      if (!/^[a-z]+$/.test(k)) return n.includes(norm(w));
      return new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(low) || stripped === k;
    });
  }
  // 檢查：回傳 { name: 整理後的名字, err: ''|'empty'|'char'|'long'|'bad' }
  function check(raw, max, club) {
    const name = clean(raw);
    let err = '';
    if (!name) err = 'empty';
    else if (!charOk(name)) err = 'char';
    else if (units(name) > max) err = 'long';
    else if (isBad(name, club)) err = 'bad';
    return { name, err };
  }
  const checkClub = raw => check(raw, R().clubMaxUnits, true);
  const newTag = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  // 老闆暱稱：P11a 起可以改（存在 S.avatar.nick；null＝預設「老闆 3721」）。店名沒改過時，預設店名跟著暱稱走
  const ownerName = s => (s.avatar && typeof s.avatar.nick === 'string' && s.avatar.nick) || (R().ownerDefaultPrefix + s.ownerTag);
  const defaultClub = s => R().clubDefault.replace('{owner}', ownerName(s));
  const clubName = s => s.clubName || defaultClub(s);
  // 讀檔清洗（state.js 呼叫）：店名被改壞、太長、有不允許的字 → 回到預設
  function sanitizeState(d, s) {
    s.ownerTag = typeof d.ownerTag === 'string' && /^\d{4}$/.test(d.ownerTag) ? d.ownerTag : s.ownerTag;
    const c = typeof d.clubName === 'string' ? checkClub(d.clubName) : null;
    s.clubName = c && !c.err ? c.name : null;
    s.clubNameChangedAt = typeof d.clubNameChangedAt === 'number' && Number.isFinite(d.clubNameChangedAt) && d.clubNameChangedAt > 0 ? d.clubNameChangedAt : null;
    s.gameId = typeof d.gameId === 'string' && /^[1-9][0-9]{7}$/.test(d.gameId) ? d.gameId : null;
    s.gameIdUid = s.gameId && typeof d.gameIdUid === 'string' && d.gameIdUid ? d.gameIdUid.slice(0, 128) : null;
    if (!s.gameIdUid) s.gameId = null;
  }
  return { clean, units, fit, charOk, norm, isBad, check, checkClub, newTag, ownerName, defaultClub, clubName, sanitizeState };
})();

// ================= 社交（遊戲 ID、公開資料、排行榜、好友）=================
const Social = (() => {
  const C = () => CONFIG.social;
  const st = () => Game.S;
  const has = () => typeof Cloud !== 'undefined' && typeof Sync !== 'undefined';
  let ver = 0;                     // 資料版本：畫面看到它變了才重畫
  const bump = () => { ver++; };
  const now = () => (has() && Cloud.serverEstimate() != null) ? Cloud.serverEstimate() : DeviceClock.now();

  // ---- 俱樂部名稱 ----
  const R = () => CONFIG_CHARS.rename;
  const clubName = () => Names.clubName(st());
  const isDefault = () => !st().clubName;
  function cooldownLeftMs() {
    const t = st().clubNameChangedAt;
    if (!t) return 0;                                   // 第一次改不受限
    return Math.max(0, t + R().clubCooldownMin * 60000 - now());
  }
  // 改名：回傳 { ok, err: 'empty'|'char'|'long'|'bad'|'cool', name }
  function rename(raw) {
    const s = st();
    if (Names.clean(raw) === Names.defaultClub(s)) { restore(); return { ok: true, name: Names.defaultClub(s) }; }   // 改回預設名字＝還原，不算一次改名（預設名超過店名上限也一樣，先比對再檢查長度）
    const r = Names.checkClub(raw);
    if (r.err) return { ok: false, err: r.err, name: r.name };
    if (r.name === Names.defaultClub(s)) { restore(); return { ok: true, name: r.name }; }
    if (r.name === s.clubName) return { ok: true, name: r.name, same: true };
    if (cooldownLeftMs() > 0) return { ok: false, err: 'cool', name: r.name };
    s.clubName = r.name;
    s.clubNameChangedAt = now();
    afterNameChange();
    return { ok: true, name: r.name };
  }
  // 還原預設名字：不算一次改名（不觸發冷卻）
  function restore() {
    st().clubName = null;
    afterNameChange();
  }
  let nameAt = 0;
  // P11a：化身、暱稱改了 → 幾秒後上傳公開資料（和改店名一樣）
  function publishSoon() { pubPriority = true; nameAt = Date.now(); bump(); }
  function afterNameChange() {
    Game.save();
    pubPriority = true; nameAt = Date.now();
    bump();
    if (typeof Bus !== 'undefined') Bus.emit('clubRenamed', { name: clubName() });
  }

  // ---- 遊戲 ID ----
  const bound = () => has() && !!Cloud.user && !Cloud.user.isAnonymous;
  function myId() {
    const s = st();
    return bound() && s.gameId && s.gameIdUid === Cloud.user.uid ? s.gameId : null;
  }
  let idBusy = false, idRetryAt = 0;
  async function ensureId() {
    if (!bound() || myId() || idBusy || Date.now() < idRetryAt) return;
    idBusy = true;
    const uid = Cloud.user.uid;
    try {
      let id = await Cloud.social.getMyId();
      if (!id) id = await Cloud.social.claimId(() => api.genId(), C().idClaimTries);
      if (!Cloud.user || Cloud.user.uid !== uid) return;   // 等待中換了帳號
      const s = st();
      s.gameId = id; s.gameIdUid = uid;
      Game.save();
      pubPriority = true;
      bump();
    } catch (e) {
      idRetryAt = Date.now() + C().idRetrySec * 1000;
    } finally { idBusy = false; }
  }

  // ---- 公開資料 ----
  function codexMask(s) {
    if (typeof CONFIG_P4 === 'undefined') return 0;
    return CONFIG_P4.guests.types.slice(0, 20).reduce((m, t, i) => (s.codex && s.codex[t.id] && s.codex[t.id].got) ? (m | (1 << i)) : m, 0);
  }
  function lookStr(s) {
    const tb = s.tables.slice(0, 8).map(t => Math.min(7, Math.max(1, t.tierId | 0)) + '.' + Math.min(9, t.guests.length)).join(',');
    let c = 0;
    if (typeof Casino !== 'undefined' && s.casino) { if (Casino.isOpen('bj')) c |= 1; if (Casino.isOpen('bac')) c |= 2; }
    return 'v1;' + tb + ';c' + c;
  }
  function publicDoc() {
    const s = st();
    // 上傳前再檢查一次店名（存檔被改過也不會傳出奇怪的名字）
    const chk = Names.checkClub(clubName());
    return {
      id: myId(),
      name: chk.err ? Names.defaultClub(s) : chk.name,
      ownerName: Names.ownerName(s),
      life: Math.floor(s.lifetimeEarned),
      look: lookStr(s),
      av: typeof Avatar !== 'undefined' ? Avatar.publicAv() : null,   // P11a 玩家化身（沒捏過＝null，別人那邊用遊戲 ID 算預設化身）
      codexMask: codexMask(s),
      tierLv: Math.max(1, Math.min(10, s.fameTierLv | 0 || 1)),
      tables: Math.max(1, Math.min(8, s.tables.length)),
      days: Math.floor(s.clubAgeSec / 86400),
      ex: exStr(s),                                   // P9 修正 2：餐飲區＋娛樂桌（參觀畫面用）
      dn: dnStr(s),                                   // P9 修正 2：荷官名字
      v: 2,
    };
  }
  // ---- P9 修正 2：公開資料新欄位（舊版 P9 只看 look，不受影響）----
  // ex＝'v2;a{娛樂區出現了 0/1};f{吧台等級}.{廚房等級};g{21 點客人}.{百家樂客人}'（沒蓋＝0、沒開＝0）
  const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || 0));
  function exStr(s) {
    const cas = typeof Casino !== 'undefined' && Casino.on() && s.casino;
    const area = cas && Casino.areaOpen() && s.casino.areaShown ? 1 : 0;
    const fd = typeof Food !== 'undefined' && Food.on() && s.food;
    const bar = fd && s.food.bar.built ? clampI(s.food.bar.lv, 1, 99) : 0;
    const kit = bar && s.food.kitchen.built ? clampI(s.food.kitchen.lv, 1, 99) : 0;
    const g = k => cas && area && Casino.isOpen(k) ? clampI(s.casino[k].guests.length, 0, 9) : 0;
    return 'v2;a' + area + ';f' + bar + '.' + kit + ';g' + g('bj') + '.' + g('bac');
  }
  // dn＝撲克桌荷官名字（照桌號，用 | 隔開；代班荷官＝空白）＋ ';' ＋ 21 點荷官 | 百家樂荷官
  // 名字上傳前再用改名的規則檢查一次（不雅、太長、怪字 → 空白，看的人那邊會顯示成代班荷官）
  function dnStr(s) {
    const on = typeof Dealers !== 'undefined' && Dealers.on();
    const nm = d => {
      if (!d) return '';
      const r = Names.check(Dealers.nameOf(d), CONFIG_CHARS.rename.staffMaxUnits, false);
      return r.err ? '' : r.name;
    };
    const poker = s.tables.slice(0, 8).map((t, i) => on ? nm(Dealers.atTable(i)) : '');
    return poker.join('|') + ';' + ['bj', 'bac'].map(k => on ? nm(Dealers.atCasino(k)) : '').join('|');
  }
  // 讀別人的 ex／dn（亂寫的一律當作沒有）
  const EX_RE = /^v2;a([01]);f([0-9]{1,2})\.([0-9]{1,2});g([0-9])\.([0-9])$/;
  function parseEx(v) {
    const m = typeof v === 'string' ? EX_RE.exec(v) : null;
    if (!m) return null;
    const bar = Math.min(99, Number(m[2]));
    return { area: m[1] === '1', bar, kitchen: bar ? Math.min(99, Number(m[3])) : 0, bj: Math.min(7, Number(m[4])), bac: Math.min(9, Number(m[5])) };
  }
  function parseDn(v) {
    if (typeof v !== 'string' || v.length > 300) return null;
    const max = CONFIG_CHARS.rename.staffMaxUnits;
    const one = x => { const r = Names.check(x, max, false); return r.err ? '' : r.name; };
    const [p, c] = v.split(';');
    const cs = String(c || '').split('|');
    return { poker: String(p || '').split('|').slice(0, 8).map(one), bj: one(cs[0] || ''), bac: one(cs[1] || '') };
  }
  let pubBusy = false, pubPriority = false, lastPubAt = 0, lastPubKey = '';
  // force：不管間隔（排行榜打開時用），內容沒變一樣不傳
  async function maybePublish(force) {
    if (!bound() || !myId() || pubBusy) return false;
    if (Sync.status().deleting || Game.saveDisabled()) return false;
    const t = Date.now();
    const due = force || (pubPriority ? t - nameAt >= C().publicNameDelaySec * 1000 : t - lastPubAt >= C().publicUploadSec * 1000);
    if (!due) return false;
    const doc = publicDoc();
    const key = JSON.stringify(doc);
    if (key === lastPubKey) { pubPriority = false; lastPubAt = t; return true; }
    pubBusy = true;
    const uid = Cloud.user.uid;
    try {
      await Cloud.social.putPublic(doc);
      if (Cloud.user && Cloud.user.uid === uid) { lastPubKey = key; lastPubAt = Date.now(); pubPriority = false; }
      return true;
    } catch (e) {
      lastPubAt = Date.now() - (C().publicUploadSec - C().idRetrySec) * 1000;   // 失敗：1 分鐘後再試
      return false;
    } finally { pubBusy = false; }
  }

  async function poll() {
    if (!has() || document.hidden || !Cloud.user || !Sync.reconciled) return;
    await ensureId();
    await maybePublish(false);
  }
  const kick = () => { idRetryAt = 0; poll(); };

  // ---- 別人的公開資料：顯示前先整理（別人可能亂寫）----
  function cleanPub(d) {
    if (!d || typeof d !== 'object') return null;
    const str = (v, n) => typeof v === 'string' && v ? v.slice(0, n) : '';
    const tables = [];
    const m = typeof d.look === 'string' ? /^v1;([0-9.,]+);c([0-3])$/.exec(d.look) : null;
    if (m) m[1].split(',').slice(0, 8).forEach(x => { const [a, b] = x.split('.').map(Number); if (a >= 1 && a <= 7 && b >= 0 && b <= 9) tables.push({ tier: a, n: b }); });
    const id = str(d.id, 8);
    return {
      uid: str(d.uid, 128), id,
      name: str(d.name, 40) || ('玩家 ' + id.slice(-4)),
      ownerName: str(d.ownerName, 24) || ('玩家 ' + id.slice(-4)),
      life: typeof d.life === 'number' && Number.isFinite(d.life) && d.life >= 0 ? d.life : 0,
      tierLv: Number.isInteger(d.tierLv) ? Math.max(1, Math.min(5, d.tierLv)) : 1,
      days: Number.isInteger(d.days) && d.days >= 0 ? d.days : 0,
      tablesN: Number.isInteger(d.tables) ? Math.max(1, Math.min(8, d.tables)) : Math.max(1, tables.length),
      tables: tables.length ? tables : [{ tier: 1, n: 0 }],
      casino: m ? Number(m[2]) : 0,
      av: typeof d.av === 'string' ? d.av.slice(0, 40) : null,
      codexMask: Number.isInteger(d.codexMask) ? d.codexMask : 0,
      ex: parseEx(d.ex),           // P9 修正 2：null＝舊版（v1）資料，參觀畫面不畫餐飲區、娛樂桌照 look 的旗標
      dn: parseDn(d.dn),           // P9 修正 2：null＝舊版，沒有荷官名字
    };
  }
  // 自己（畫面用，即時）
  function selfRow() {
    const d = publicDoc();
    return Object.assign(cleanPub(Object.assign({ uid: Cloud.user ? Cloud.user.uid : '' }, d, { id: d.id || '' })), { me: true });
  }

  // ---- 排行榜 ----
  const rank = { list: null, at: 0, err: '', loading: false, myRank: null };
  async function loadRank(force) {
    if (rank.loading) return;
    if (!force && rank.at && Date.now() - rank.at < C().rankCacheMin * 60000) return;
    rank.loading = true; bump();
    try {
      await Cloud.ensureUser();
      if (bound()) { await ensureId(); await maybePublish(true); }   // 先把自己的最新資料傳上去，名次才準
      const list = (await Cloud.social.top(C().rankTop)).map(cleanPub).filter(Boolean);
      rank.list = list; rank.at = Date.now(); rank.err = '';
      rank.myRank = null;
      if (myId()) {
        const i = list.findIndex(r => r.uid === Cloud.user.uid);
        if (i >= 0) rank.myRank = i + 1;
        else { try { rank.myRank = await Cloud.social.rankOf(Math.floor(st().lifetimeEarned)); } catch (e) { rank.myRank = null; } }
      }
    } catch (e) {
      rank.err = e.code || e.message || 'error';
    } finally { rank.loading = false; bump(); }
  }

  // ---- 好友 ----
  const fr = { list: null, at: 0, err: '', loading: false, fresh: new Set() };   // fresh：剛加的（畫面掛「新」）
  // P11b：讀取中又有人要求「強制重讀」（例如剛加了好友）→ 這次讀完再讀一次，回傳的 Promise 等到最後一次讀完
  let frP = null, frAgain = false;
  function loadFriends(force) {
    if (!bound()) { fr.list = []; return Promise.resolve(); }
    if (fr.loading) { if (force) frAgain = true; return frP; }
    frP = loadFriends0(force).then(() => { if (frAgain) { frAgain = false; return loadFriends(true); } });
    return frP;
  }
  async function loadFriends0(force) {
    if (!force && fr.list && fr.at && Date.now() - fr.at < C().friendCacheMin * 60000) return;
    fr.loading = true; bump();
    try {
      const rows = await Cloud.social.listFriends();
      const uids = rows.map(r => r.uid);
      const [pubs, back] = await Promise.all([Cloud.social.getPublics(uids), Cloud.social.friendsBack(uids)]);
      fr.list = rows.map((r, i) => Object.assign(cleanPub(pubs[i] ? Object.assign({ uid: r.uid }, pubs[i]) : { uid: r.uid, id: r.id }), { uid: r.uid, mutual: !!back[i], missing: !pubs[i] }))
        .sort((a, b) => b.life - a.life);
      fr.at = Date.now(); fr.err = '';
    } catch (e) {
      fr.err = e.code || e.message || 'error';
    } finally { fr.loading = false; bump(); }
  }
  const isFriend = uid => !!(fr.list && fr.list.some(f => f.uid === uid));
  // 輸入 ID 加好友：回傳 { code: 'short'|'nobind'|'self'|'notfound'|'already'|'full'|'ok'|'error', uid, name }
  async function addFriendById(raw) {
    const id = String(raw || '').replace(/\D/g, '');
    if (id.length !== 8) return { code: 'short', left: 8 - id.length };
    if (!bound()) return { code: 'nobind' };
    if (id === myId()) return { code: 'self' };
    try {
      await loadFriends(false);
      const uid = await Cloud.social.lookupId(id);
      if (!uid) return { code: 'notfound', id };
      if (uid === Cloud.user.uid) return { code: 'self' };
      if (isFriend(uid)) return { code: 'already', uid };
      if (fr.list && fr.list.length >= C().friendMax) return { code: 'full' };
      await Cloud.social.addFriend(uid, id);
      fr.fresh.add(uid);
      await loadFriends(true);
      const f = fr.list && fr.list.find(x => x.uid === uid);
      return { code: 'ok', uid, name: f ? f.name : ('玩家 ' + id.slice(-4)) };
    } catch (e) {
      return { code: 'error', err: e.code || e.message };
    }
  }
  async function removeFriend(uid) {
    await Cloud.social.removeFriend(uid);
    fr.fresh.delete(uid);
    await loadFriends(true);
  }

  // ---- 參觀：讀對方的公開資料 ----
  async function fetchVisit(uid) {
    await Cloud.ensureUser();
    const d = await Cloud.social.getPublic(uid);
    return d ? cleanPub(Object.assign({ uid }, d)) : null;
  }

  function start() {
    setInterval(poll, C().pollSec * 1000);
    setTimeout(poll, 1500);
  }

  // ---- P10 每日重置：一律用這個（裝置時間減 5 小時後的日期，企劃 50「共用」）----
  const resetH = () => (typeof CONFIG_SOCIAL !== 'undefined' ? CONFIG_SOCIAL.dayResetHour : 5);
  const pad2 = n => (n < 10 ? '0' : '') + n;
  function dayKey(ms) {
    const d = new Date((ms == null ? DeviceClock.now() : ms) - resetH() * 3600000);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  // 下一次換日（下一個 05:00）的時間（毫秒）
  function nextResetMs(ms) {
    const now = ms == null ? DeviceClock.now() : ms;
    const d = new Date(now);
    const r = new Date(d.getFullYear(), d.getMonth(), d.getDate(), resetH(), 0, 0, 0);
    if (r.getTime() <= now) r.setDate(r.getDate() + 1);
    return r.getTime();
  }

  const api = {
    dayKey, nextResetMs,
    start, poll, kick, clubName, isDefault, cooldownLeftMs, rename, restore, publishSoon,
    bound, myId, ensureId, publicDoc, maybePublish, cleanPub, selfRow,
    loadRank, loadFriends, addFriendById, removeFriend, isFriend, fetchVisit, parseEx, parseDn,
    // 8 位數字、第一位不是 0（測試可以換掉，模擬撞號）
    genId: () => String(10000000 + Math.floor(Math.random() * 90000000)),
    get rank() { return rank; }, get friends() { return fr; }, get ver() { return ver; }, bump,
    get lastPubAt() { return lastPubAt; },
  };
  return api;
})();
