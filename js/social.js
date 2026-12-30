// P7：俱樂部名稱（改名規則）、遊戲 ID、公開資料上傳、排行榜、好友
// 規格：docs/企劃/5_角色擴充與改名.md 第 39 節（改名）、docs/企劃/6_互動玩法.md 第 50 節（公開欄位）、docs/美術規範.md 第 13 節（畫面）
// 雲端資料結構（Firestore；模擬後端用同樣的結構放在 localStorage，見 js/cloud.js）：
//   ids/{8 位數字}         { uid, at }          遊戲 ID 佔用表：只能建立、不能改；保證不重複
//   myid/{uid}             { id }               我的遊戲 ID（換裝置時拿回來）
//   public/{uid}           { id, name, ownerName, life, look, av, codexMask, tierLv, tables, days, v, updatedAt, ex?, dn? }  公開資料（排行榜、參觀用）
//                          P9 修正 2 起多 ex（餐飲區、娛樂桌）、dn（荷官名字），v＝2；舊版上傳的 v1 沒有這兩欄
//   users/{uid}/friends/{好友 uid}  { id, at, by? }  我的好友清單（P11c 起只有接受申請時，接受的人同一批寫入兩邊；by＝誰寫的）
//   freq/{申請者}_{對象}     { from, to, fromId, toId, st:'p'|'x', at, conv }  P11c 好友申請（等待／被拒；被拒 3 天冷卻、7 天過期）
//   public 另有 fn（好友人數）、rq（等他回覆的申請數）：P11c，可有可無
//   public 另有 lf（左欄：擴建期數、咖啡／沙發、三公／妞妞、奧馬哈／短牌、高額桌）：P13i，可有可無；沒有＝舊版或還沒有左欄（參觀畫面不畫左欄）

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
  // 比對用：長得一樣的相容字換回一般字（例如部首字「⽅」→「方」）
  const flat = s => toHalf(String(s).normalize('NFKC'));
  // 不雅字比對前的整理（企劃 39-4）
  function norm(s) {
    const L = R().leetMap, sym = R().allowedSymbols;
    return [...flat(s).toLowerCase()].map(c => L[c] || c).filter(c => c !== ' ' && !sym.includes(c)).join('');
  }
  let badList = null;
  const bads = () => badList || (badList = (typeof BAD_WORDS !== 'undefined' ? BAD_WORDS : []).map(norm).filter(Boolean));
  // club＝true：連冒充官方的名字一起擋（取名一律用這種；意見回報的內文只看不雅字）
  function isBad(s, club) {
    const n = norm(s);
    if (bads().some(w => n.includes(w))) return true;
    return !!club && isReserved(s);
  }
  // 冒充官方的名字：規則見企劃 176-5
  const WORDS = /[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+/g;
  function isReserved(s) {
    const f = flat(s), L = R().leetMap, { zh, en } = R().reserved;
    const solid = f.replace(/[\s\p{P}\p{S}]/gu, '').toLowerCase();
    if (zh.some(w => solid.includes(w)) || en.includes(solid)) return true;
    if ((f.match(WORDS) || []).some(w => en.includes(w.toLowerCase()))) return true;
    return f.toLowerCase().split(/[^a-z0-9]+/).some(w => en.includes([...w].map(c => L[c] || c).join('')));
  }
  // 檢查：回傳 { name: 整理後的名字, err: ''|'empty'|'char'|'long'|'bad' }。所有取名都走這裡：店名、老闆、荷官、店員、貓
  function check(raw, max) {
    const name = clean(raw);
    let err = '';
    if (!name) err = 'empty';
    else if (!charOk(name)) err = 'char';
    else if (units(name) > max) err = 'long';
    else if (isBad(name, true)) err = 'bad';
    return { name, err };
  }
  const checkClub = raw => check(raw, R().clubMaxUnits);
  // ---- 別人的名字（P13j-1）：別人的名字顯示前一律再檢查一次 ----
  // 所有「來自別人」的店名、老闆暱稱都走 others()，不要在別的地方另外寫一份。只管顯示，不拿來比對身分。
  // 中性名字：「玩家 1234」（對方遊戲 ID 後 4 碼）；沒有正確的 8 位數 ID 就只寫「玩家」
  const neutral = id => R().othersNeutral + (typeof id === 'string' && /^[1-9][0-9]{7}$/.test(id) ? ' ' + id.slice(-4) : '');
  // 老闆暱稱：和自己取暱稱同一套（js/avatar.js setNick：12 格＋保留字）
  const checkOwner = raw => check(raw, typeof CONFIG_SOCIAL !== 'undefined' && CONFIG_SOCIAL.avatar ? CONFIG_SOCIAL.avatar.nickMaxUnits : R().staffMaxUnits);
  // kind：'club' 店名（預設）｜'owner' 老闆暱稱。合格回傳名字，不合格回傳中性名字（重複檢查結果不變）
  function others(raw, id, kind) {
    if (typeof raw !== 'string' || !raw || raw.length > 80) return neutral(id);   // 太長的不用整理，直接換掉
    const r = kind === 'owner' ? checkOwner(raw) : checkClub(raw);
    if (!r.err) return r.name;
    // 沒改過店名的人是「{暱稱} 的俱樂部」：暱稱取滿 12 格時整串 21 格，比店名上限多 1 格 → 暱稱合格就照常顯示
    const tail = R().clubDefault.replace('{owner}', '');
    if (kind !== 'owner' && r.err === 'long' && r.name.endsWith(tail) && !checkOwner(r.name.slice(0, -tail.length)).err) return r.name;
    return neutral(id);
  }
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
    if (c && c.err && typeof d.clubName === 'string' && d.clubName.trim()) s.clubNameChangedAt = null;   // 店名被清掉：改名冷卻一起清，玩家才能馬上取新名字
    s.gameId = typeof d.gameId === 'string' && /^[1-9][0-9]{7}$/.test(d.gameId) ? d.gameId : null;
    s.gameIdUid = s.gameId && typeof d.gameIdUid === 'string' && d.gameIdUid ? d.gameIdUid.slice(0, 128) : null;
    if (!s.gameIdUid) s.gameId = null;
  }
  // 打開自己的存檔時（Game.load）：d＝存檔原文、s＝清洗後。有名字被清掉 → 記下來，畫面有空時提示一次（js/ui.js checkNameNote）
  let dropped = false;
  function noteDropped(d, s) {
    const obj = v => (v && typeof v === 'object' ? v : {}), was = v => typeof v === 'string' && !!v.trim();
    const cats = obj(obj(d.cats).nick), kept = obj(obj(s.cats).nick), own = Array.isArray(s.dealers) ? s.dealers : [];
    dropped = (was(d.clubName) && !s.clubName)
      || (was(obj(d.avatar).nick) && isBad(d.avatar.nick, true) && !obj(s.avatar).nick)
      || (Array.isArray(d.dealers) ? d.dealers : []).some(x => x && was(x.nick) && own.some(o => o.id === x.id && !o.nick))
      || Object.keys(obj(d.staffNick)).some(k => was(d.staffNick[k]) && obj(s.staffNick)[k] === null)
      || Object.keys(cats).some(k => was(cats[k]) && isBad(cats[k], true) && !kept[k]);
  }
  return { get dropped() { return dropped; }, seeDropped: () => { dropped = false; }, noteDropped, isReserved, clean, units, fit, charOk, norm, isBad, check, checkClub, neutral, others, newTag, ownerName, defaultClub, clubName, sanitizeState };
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
    // c 旗標：1＝21 點、2＝百家樂、4＝三公、8＝妞妞（P13b；企劃 89-3）；踢館能選哪種玩法看這個
    if (typeof Casino !== 'undefined' && s.casino) { if (Casino.isOpen('bj')) c |= 1; if (Casino.isOpen('bac')) c |= 2; if (Casino.isOpen('sg')) c |= 4; if (Casino.isOpen('nn')) c |= 8; }
    return 'v1;' + tb + ';c' + c;
  }
  function publicDoc() {
    const s = st();
    // 上傳前再檢查一次店名（存檔被改過也不會傳出奇怪的名字）
    const chk = Names.checkClub(clubName());
    const doc = {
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
    // P13i：左欄（參觀時往左看得到）；還沒有左欄＝不傳。規則還沒發布、被拒過的話這一小時先不傳（見 maybePublish）
    const lf = Date.now() < lfOffUntil ? null : lfStr(s);
    if (lf) doc.lf = lf;
    // P11c：讀過好友清單才附上好友人數、等我回覆的申請數（別人送申請前看我滿了沒）
    if (fr.list && fr.at) { doc.fn = Math.min(999, fr.list.length); doc.rq = Math.min(999, fr.inc.length); }
    // P12 踢館（企劃 56-1）：現金、防守 %、保全等級、王牌荷官
    if (typeof RaidGame !== 'undefined' && RaidGame.on()) { const rf = RaidGame.publicFields(); if (rf) Object.assign(doc, rf); }
    return doc;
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
      const r = Names.check(Dealers.nameOf(d), CONFIG_CHARS.rename.staffMaxUnits);
      return r.err ? '' : r.name;
    };
    const poker = s.tables.slice(0, 8).map((t, i) => on ? nm(Dealers.atTable(i)) : '');
    return poker.join('|') + ';' + ['bj', 'bac'].map(k => on ? nm(Dealers.atCasino(k)) : '').join('|');
  }
  // ---- P13i 左欄公開資料（參觀畫面畫左欄用；只放畫外觀需要的，不放存檔）----
  // lf＝'v1;p{擴建期數 0～2};b{正在蓋第幾期 0～2};f{咖啡甜點櫃 0/1}{休息沙發區 0/1};s{三公}.{妞妞};x{左欄撲克桌…};h{高額百家樂}.{高額 21 點}'
  //   三公、妞妞、高額桌：n＝沒開，數字＝開著、坐了幾位
  //   x：照 XPoker.KEYS 的順序（plo、sd、plo2、sd2；以後新桌接在後面，最多 8 張），每張 n＝沒開，或「張數＋人數＋r 打牌中／w 等開桌」（短牌張數寫 6）
  //   後面可以再接最多 4 段「;小寫字母開頭」的新區域（以後加新桌、新區域用；舊版看不懂的段落直接略過，規則不用改）
  //   P13i ;c{品種代號}[.{品種代號}…]＝正在上班的店貓（最多 3 隻；代號見 CONFIG_CATS.breeds 的 code，0＝橘貓；js/cat.js pubSeg）。放在 ;z 之後
  //   ;n{品種代號}{編碼的名字}＝那隻貓改過的名字（沒改名就不寫；編法見 js/cat.js encName，最多 25 字）。放在 ;c 之後
  //   目前最多用掉 3 段（;z、;c、;n）、約 95 字；規則上限 4 段、200 字
  //   P13i ;z{狀態}{包廂檔次 1～5}{在座人數 0～6}{底池大小 0～2}＝天字號桌（左欄有這一格才寫）；狀態 k 鎖著／e 可以開／i 沒開局／g 組局中／r 打牌中／d 今晚散了（不放錢）
  let lfOffUntil = 0;
  function lfStr(s) {
    const cat = typeof Cat !== 'undefined' ? Cat.pubSeg() : '';   // P13i 店貓 ;c 段（沒有貓＝''）
    // 還沒有左欄、但有店貓：照樣傳一份「左欄全空」的 lf（p0、b0，參觀那邊不會畫左欄），朋友才看得到貓
    if (typeof Left === 'undefined' || !Left.on() || !s.left || !Left.wingShown()) return cat ? 'v1;p0;b0;f00;sn.n;xn;hn.n' + cat : null;
    const b = Left.building();
    const cas = typeof Casino !== 'undefined' && Casino.on() && s.casino;
    const cg = k => (cas && Casino.isOpen(k) ? String(clampI(s.casino[k].guests.length, 0, 9)) : 'n');
    const xp = typeof XPoker !== 'undefined' ? XPoker.KEYS.slice(0, 8).map(k => {
      const t = XPoker.T(k);
      if (!t) return 'n';
      return String(t.kind === 'plo' ? clampI(t.variant, 4, 6) : 6) + clampI(t.guests.length, 0, 9) + (t.state === 'playing' ? 'r' : 'w');
    }) : [];
    const hi = k => (typeof HiCasino !== 'undefined' && HiCasino.on() && HiCasino.T(k) ? String(clampI(HiCasino.T(k).guests.length, 0, 9)) : 'n');
    return 'v1;p' + clampI(Left.phase(), 0, 2) + ';b' + (b ? clampI(b.phase, 1, 2) : 0) + ';f' + (s.left.coffee.built ? 1 : 0) + (s.left.sofa.built ? 1 : 0)
      + ';s' + cg('sg') + '.' + cg('nn') + ';x' + (xp.length ? xp.join('.') : 'n') + ';h' + hi('hbac') + '.' + hi('hbj') + svSeg() + cat;
  }
  function svSeg() {
    if (typeof Svip === 'undefined' || !Svip.on() || Left.phase() < 2 || !Left.column().includes('svip')) return '';
    const st = { lock: 'k', empty: 'e', idle: 'i', gather: 'g', run: 'r', end: 'r', ended: 'd' }[Svip.state()] || 'k';
    const x = Svip.S, open = st !== 'k' && st !== 'e';
    return ';z' + st + (open ? clampI(x.lv, 1, 5) : 1) + (open ? clampI(Svip.seatedNow().length, 0, 6) : 0) + (st === 'r' ? clampI(Svip.potLevel(), 0, 2) : 0);
  }
  const SV_RE = /;z([keigrd])([1-5])([0-6])([0-2])(?:;|$)/;
  const LF_RE = /^v1;p([0-2]);b([0-2]);f([01])([01]);s([n0-9])\.([n0-9]);x((?:n|[0-9][0-9][rw])(?:\.(?:n|[0-9][0-9][rw])){0,7});h([n0-9])\.([n0-9])(?:;[a-z][0-9a-z.]{0,30}){0,4}$/;
  function parseLf(v) {
    const m = typeof v === 'string' && v.length <= 200 ? LF_RE.exec(v) : null;
    if (!m) return null;
    const cnt = (x, max) => (x === 'n' ? null : Math.min(max, Number(x)));
    const xp = m[7].split('.').map(e => (e === 'n' ? null : { v: Math.max(4, Math.min(6, Number(e[0]))), n: Number(e[1]), run: e[2] === 'r' }));
    return { phase: Number(m[1]), build: Number(m[2]), coffee: m[3] === '1', sofa: m[4] === '1',
      sg: cnt(m[5], 6), nn: cnt(m[6], 6), xp, hbac: cnt(m[8], 5), hbj: cnt(m[9], 5), sv: parseSv(v) };
  }
  // P13i 天字號那一段（沒有＝null：舊版的 lf、或左欄還沒輪到天字號）
  function parseSv(v) {
    const z = SV_RE.exec(v);
    if (!z) return null;
    const st = { k: 'lock', e: 'empty', i: 'idle', g: 'gather', r: 'run', d: 'ended' }[z[1]];
    return { st, lv: Number(z[2]), n: Number(z[3]), pot: Number(z[4]) };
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
    const one = x => { const r = Names.check(x, max); return r.err ? '' : r.name; };
    const [p, c] = v.split(';');
    const cs = String(c || '').split('|');
    return { poker: String(p || '').split('|').slice(0, 8).map(one), bj: one(cs[0] || ''), bac: one(cs[1] || '') };
  }
  let pubBusy = false, pubPriority = false, lastPubAt = 0, lastPubKey = '', banCheckAt = 0;
  // force：不管間隔（排行榜打開時用），內容沒變一樣不傳
  async function maybePublish(force) {
    if (!bound() || !myId() || pubBusy) return false;
    if (Sync.status().deleting || Game.saveDisabled()) return false;
    if (typeof Live !== 'undefined' && Live.banned()) return false;   // T9 停權中不上榜（規則也會擋；不用一直重試）
    const t = Date.now();
    const due = force || (pubPriority ? t - nameAt >= C().publicNameDelaySec * 1000 : t - lastPubAt >= C().publicUploadSec * 1000);
    if (!due) return false;
    const doc = publicDoc();
    let key = JSON.stringify(doc);
    if (key === lastPubKey) { pubPriority = false; lastPubAt = t; return true; }
    pubBusy = true;
    const uid = Cloud.user.uid;
    try {
      try { await Cloud.social.putPublic(doc); } catch (e) {
        // P13i：雲端規則還沒發布（不認得 lf）→ 拿掉 lf 再傳一次，排行榜照常更新；這一小時先不傳 lf
        if (!doc.lf || !e || e.code !== 'permission-denied') throw e;
        lfOffUntil = Date.now() + 3600000;
        delete doc.lf; key = JSON.stringify(doc);
        await Cloud.social.putPublic(doc);
      }
      if (Cloud.user && Cloud.user.uid === uid) { lastPubKey = key; lastPubAt = Date.now(); pubPriority = false; }
      return true;
    } catch (e) {
      // T9：被規則拒絕可能是剛被停權 → 提早查一次停權（10 分鐘最多一次，不用等 30 分鐘那一圈）
      if (e && e.code === 'permission-denied' && typeof Live !== 'undefined' && Date.now() - banCheckAt >= 600000) { banCheckAt = Date.now(); try { Live.poll(true); } catch (e2) { /* 忽略 */ } }
      lastPubAt = Date.now() - (C().publicUploadSec - C().idRetrySec) * 1000;   // 失敗：1 分鐘後再試
      return false;
    } finally { pubBusy = false; }
  }

  async function poll() {
    const ok = () => has() && !document.hidden && Cloud.user && Sync.reconciled && !Tab.check() && !Tab.resting;   // T11：停住的分頁不做；每等一次都再確認
    if (!ok()) return;
    await ensureId();
    if (!ok()) return;
    await maybePublish(false);
    if (!ok()) return;
    await pollReqs(false);   // P11c 好友申請紅點、被接受的通知
  }
  const kick = () => { idRetryAt = 0; poll(); };

  // 段位最多到幾（跟著 CONFIG_P4.fameTiers 長度；雲端規則允許到 10）
  const maxTierLv = () => Math.min(10, typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.fameTiers.length : 5);
  // ---- 別人的公開資料：顯示前先整理（別人可能亂寫）----
  function cleanPub(d) {
    if (!d || typeof d !== 'object') return null;
    const str = (v, n) => typeof v === 'string' && v ? v.slice(0, n) : '';
    const tables = [];
    const m = typeof d.look === 'string' ? /^v1;([0-9.,]+);c([0-9]|1[0-5])$/.exec(d.look) : null;   // P13b：c 0～15
    if (m) m[1].split(',').slice(0, 8).forEach(x => { const [a, b] = x.split('.').map(Number); if (a >= 1 && a <= 7 && b >= 0 && b <= 9) tables.push({ tier: a, n: b }); });
    const id = str(d.id, 8);
    // 名字：別人的一律再檢查（Names.others）；自己那一列照原樣
    const mine = has() && !!Cloud.user && !!d.uid && d.uid === Cloud.user.uid;
    return {
      uid: str(d.uid, 128), id,
      name: (mine && str(d.name, 40)) || Names.others(d.name, id),
      ownerName: (mine && str(d.ownerName, 24)) || Names.others(d.ownerName, id, 'owner'),
      life: typeof d.life === 'number' && Number.isFinite(d.life) && d.life >= 0 ? d.life : 0,
      tierLv: Number.isInteger(d.tierLv) ? Math.max(1, Math.min(maxTierLv(), d.tierLv)) : 1,   // P13g：上限跟著段位清單長度（之前寫死 5，段位 6 會被壓成 5）
      days: Number.isInteger(d.days) && d.days >= 0 ? d.days : 0,
      tablesN: Number.isInteger(d.tables) ? Math.max(1, Math.min(8, d.tables)) : Math.max(1, tables.length),
      tables: tables.length ? tables : [{ tier: 1, n: 0 }],
      casino: m ? Number(m[2]) : 0,
      av: typeof d.av === 'string' ? d.av.slice(0, 40) : null,
      codexMask: Number.isInteger(d.codexMask) ? d.codexMask : 0,
      ex: parseEx(d.ex),           // P9 修正 2：null＝舊版（v1）資料，參觀畫面不畫餐飲區、娛樂桌照 look 的旗標
      dn: parseDn(d.dn),           // P9 修正 2：null＝舊版，沒有荷官名字
      lf: parseLf(d.lf),           // P13i：null＝舊版或還沒有左欄 → 參觀畫面不畫左欄
      cats: typeof Cat !== 'undefined' ? Cat.parsePub(d.lf) : [],   // P13i 店貓：[]＝舊版、沒有貓、資料壞掉（當沒有貓）
      catNick: typeof Cat !== 'undefined' ? Cat.parseNames(d.lf) : {},   // 店貓改過的名字 { 品種: 名字 }；沒寫、解不開、不合規則＝用預設名字
      fn: Number.isInteger(d.fn) && d.fn >= 0 ? d.fn : null,   // P11c 好友人數（null＝舊版沒傳）
      rq: Number.isInteger(d.rq) && d.rq >= 0 ? d.rq : null,   // P11c 等他回覆的申請數
      // P12 踢館：舊版沒傳 → null（企劃 54-3 第 3 條「對方還沒更新遊戲」）
      cash: typeof d.cash === 'number' && Number.isFinite(d.cash) && d.cash >= 0 ? Math.floor(d.cash) : null,
      df: Number.isInteger(d.df) ? Math.max(0, Math.min(20, d.df)) : 0,
      gl: Number.isInteger(d.gl) ? Math.max(0, Math.min(10, d.gl)) : 0,
      ad: typeof d.ad === 'string' && /^[a-z0-9_]{1,24}$/.test(d.ad) ? d.ad : null,
    };
  }
  // 自己（畫面用，即時）
  function selfRow() {
    const d = publicDoc();
    return Object.assign(cleanPub(Object.assign({ uid: Cloud.user ? Cloud.user.uid : '' }, d, { id: d.id || '' })), { me: true, name: d.name, ownerName: d.ownerName });   // 自己看自己的名字不變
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

  // ---- 好友（P11c 起改成申請制：送申請 → 對方接受 → 接受的人同一批寫入兩邊；規則見 firestore.rules）----
  // fr.list：好友（兩邊都有＝互相好友；對方那份讀不到時先當好友）
  // fr.inc：別人送給我、等我回覆的申請（公開資料＋{ uid, id, at }）；fr.out：我送出、還在等的申請（＋{ uid, id, at, conv }）
  // fr.raw：我送出的申請原始資料（含被拒的 st:'x'，算 3 天冷卻用）
  // 存檔 S.frq = { mig: 哪個帳號已經做過舊關係轉換, okSeen: 「XX 已成為你的好友」通知看到哪個時間, rqSeen: 好友申請紅點看到哪個時間 }
  const DAYMS = 86400000;
  const EXP = () => Cloud.REQ_EXP_DAYS * DAYMS, COOL = () => Cloud.REQ_COOL_DAYS * DAYMS;
  const fr = { list: null, at: 0, err: '', loading: false, fresh: new Set(), inc: [], out: [], raw: [] };   // fresh：剛成為好友（畫面掛「新」）
  const FRQ0 = () => ({ mig: null, okSeen: 0, rqSeen: 0 });
  const frq = () => { const s = st(); if (!s.frq || typeof s.frq !== 'object') s.frq = FRQ0(); return s.frq; };
  function sanitizeFrq(d, s) {
    const x = d && d.frq && typeof d.frq === 'object' ? d.frq : {};
    const t = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, Date.now() + 365 * DAYMS) : 0;
    s.frq = { mig: typeof x.mig === 'string' && x.mig ? x.mig.slice(0, 128) : null, okSeen: t(x.okSeen), rqSeen: t(x.rqSeen) };
  }
  let bootAt = Date.now();
  const adoptNote = new Set();   // 這次讀取時發現「對方已經接受」而補寫的好友（也要通知）
  // P11b：讀取中又有人要求「強制重讀」（例如剛加了好友）→ 這次讀完再讀一次，回傳的 Promise 等到最後一次讀完
  let frP = null, frAgain = false;
  function loadFriends(force) {
    if (!bound()) { fr.list = []; fr.inc = []; fr.out = []; fr.raw = []; return Promise.resolve(); }
    if (fr.loading) { if (force) frAgain = true; return frP; }
    frP = loadFriends0(force).then(() => { if (frAgain) { frAgain = false; return loadFriends(true); } });
    return frP;
  }
  // 對方有沒有也加我：true／false／null（讀不到，不動）
  async function backOf(rows, rq) {
    const set = new Set(rows.map(r => r.uid));
    rq.out.forEach(o => { if (o.st === 'p') set.add(o.to); });
    const uids = [...set];
    const arr = await Cloud.social.friendsBack(uids);
    const m = {};
    uids.forEach((u, i) => { m[u] = arr[i] === true ? true : arr[i] === false ? false : null; });
    return m;
  }
  const pend = r => !!r && r.st === 'p' && r.at > now() - EXP();
  // 整理雙方資料（每次讀好友都做；有動到雲端回傳 true → 重讀一次）
  //  - 我有他、他沒有我：他申請過我＝我接受到一半 → 補完；還沒做過舊關係轉換 → 轉成我送給他的申請；做過了 → 他刪了我（舊版只刪一邊）→ 我這邊也刪
  //  - 我送出的申請、他那邊已經有我（舊版程式接受、或只寫了一半）→ 補上我這邊（算他接受了，會通知）
  //  - 過期（7 天）、已經是好友的舊申請、過了 3 天的拒絕紀錄 → 刪掉
  async function reconcile(me, rows, rq, back) {
    const my = myId();
    if (!my) return false;
    const F = frq(), mig = F.mig === me, t = now();
    const rowSet = new Set(rows.map(r => r.uid));
    const jobs = [];
    let migOk = true;
    const job = (p, isMig) => jobs.push(p.then(() => true, e => { if (isMig) migOk = false; return false; }));
    rows.forEach(r => {
      if (back[r.uid] == null) { migOk = false; return; }   // 讀不到對方那份（網路）→ 這次不算轉換完成，下次再判斷（不能把讀不到當成「對方沒加我」）
      if (back[r.uid] !== false) return;
      const i = rq.inc.find(x => x.from === r.uid && pend(x));
      if (i) job(Cloud.social.acceptReq(r.uid, my, i.fromId, pend(rq.out.find(o => o.to === r.uid))));
      else if (!mig) job(Cloud.social.convertOneWay(r.uid, my, r.id).catch(async e => {
        // 對方帳號已經刪了（ID 不見）→ 轉不成申請，直接刪掉我這邊
        const u = await Cloud.social.lookupId(r.id).catch(() => undefined);
        if (u === null || (u && u !== r.uid)) return Cloud.social.removeFriend(r.uid);
        throw e;
      }), true);
      else job(Cloud.social.removeFriend(r.uid));
    });
    rq.out.forEach(o => {
      if (o.st !== 'p') { if (o.at <= t - COOL()) job(Cloud.social.cancelReq(o.to)); return; }
      if (rowSet.has(o.to)) { if (back[o.to] !== false) job(Cloud.social.cancelReq(o.to)); return; }
      if (back[o.to] === true) { adoptNote.add(o.to); job(Cloud.social.adoptBack(o.to, o.toId, true)); }
      else if (o.at <= t - EXP()) job(Cloud.social.cancelReq(o.to));
    });
    rq.inc.forEach(i => {
      const stale = i.st === 'p' ? (i.at <= t - EXP() || (rowSet.has(i.from) && back[i.from] === true)) : i.at <= t - COOL();
      if (stale) job(Cloud.social.dropReq(i.from));
    });
    await Promise.all(jobs);
    if (!mig && migOk && Cloud.user && Cloud.user.uid === me) { F.mig = me; Game.save(); }
    return jobs.length > 0;
  }
  async function loadFriends0(force) {
    if (!force && fr.list && fr.at && Date.now() - fr.at < C().friendCacheMin * 60000) return;
    fr.loading = true; bump();
    try {
      const me = Cloud.user.uid;
      let rows, rq, back;
      for (let pass = 0; ; pass++) {
        [rows, rq] = await Promise.all([Cloud.social.listFriends(), Cloud.social.listReqs()]);
        back = await backOf(rows, rq);
        if (pass >= 1 || !(await reconcile(me, rows, rq, back))) break;
      }
      if (!Cloud.user || Cloud.user.uid !== me) return;
      const friends = rows.filter(r => back[r.uid] !== false);
      const fs = new Set(friends.map(r => r.uid));
      const inc = rq.inc.filter(r => pend(r) && !fs.has(r.from)).sort((a, b) => b.at - a.at);
      const out = rq.out.filter(r => pend(r) && !fs.has(r.to)).sort((a, b) => b.at - a.at);
      const uids = friends.map(r => r.uid).concat(inc.map(r => r.from), out.map(r => r.to));
      const pubs = await Cloud.social.getPublics(uids);
      const pubOf = (uid, id, i) => cleanPub(pubs[i] ? Object.assign({ uid }, pubs[i]) : { uid, id });
      fr.list = friends.map((r, i) => Object.assign(pubOf(r.uid, r.id, i), { uid: r.uid, mutual: true, missing: !pubs[i], since: r.at || 0, by: r.by || null }))
        .sort((a, b) => b.life - a.life);
      const n = friends.length;
      fr.inc = inc.map((r, k) => Object.assign(pubOf(r.from, r.fromId, n + k), { uid: r.from, id: r.fromId, at: r.at, missing: !pubs[n + k] }));
      fr.out = out.map((r, k) => Object.assign(pubOf(r.to, r.toId, n + inc.length + k), { uid: r.to, id: r.toId, at: r.at, conv: !!r.conv, missing: !pubs[n + inc.length + k] }));
      fr.raw = rq.out.slice();
      fr.at = Date.now(); fr.err = '';
      notifyAccepted(me);
    } catch (e) {
      fr.err = e.code || e.message || 'error';
    } finally { fr.loading = false; bump(); }
  }
  // 「XX 已成為你的好友」：別人幫我寫的好友（by 不是我）、時間比上次通知新；離線期間的合成一則
  function notifyAccepted(me) {
    const F = frq();
    const news = fr.list.filter(f => (f.by && f.by !== me && f.since > F.okSeen) || adoptNote.has(f.uid));
    adoptNote.clear();
    if (!news.length) return;
    F.okSeen = Math.max(F.okSeen, ...news.map(f => f.since || 0));
    Game.save();
    news.forEach(f => fr.fresh.add(f.uid));
    const away = news.length > 1 || news.some(f => f.since && f.since < bootAt);
    if (typeof Bus !== 'undefined') Bus.emit('friendAccepted', { list: news, away });
  }
  const isFriend = uid => !!(fr.list && fr.list.some(f => f.uid === uid));
  // 和這個人的關係：'me'｜'friend'｜'sent'（我送了申請在等）｜'asked'（他申請了我）｜'none'
  function relation(uid) {
    if (Cloud.user && uid === Cloud.user.uid) return 'me';
    if (isFriend(uid)) return 'friend';
    if (fr.inc.some(r => r.uid === uid)) return 'asked';
    if (fr.out.some(r => r.uid === uid)) return 'sent';
    return 'none';
  }
  const nameOfPub = (p, id) => (p && p.ownerName) || Names.neutral(id);   // p 是 cleanPub 整理過的
  // 輸入 ID 送好友申請：回傳 { code, uid, name, left }
  //   code：'short'|'nobind'|'self'|'notfound'|'error'|'ok'|'already'（已經是好友）|'sent'（送過了，left＝還有多久過期）
  //        |'asked'（他也申請過我）|'cool'（被拒 3 天內，left＝還要多久）|'theirReqFull'|'mySentFull'|'myFull'|'theirFull'
  async function requestById(raw) {
    const id = String(raw || '').replace(/\D/g, '');
    if (id.length !== 8) return { code: 'short', left: 8 - id.length };
    if (!bound()) return { code: 'nobind' };
    if (id === myId()) return { code: 'self' };
    if (typeof Live !== 'undefined' && Live.banned()) return { code: 'banned' };   // T9
    try {
      const uid = await Cloud.social.lookupId(id);
      if (!uid) return { code: 'notfound', id };
      return await requestUid(uid, id);
    } catch (e) {
      return { code: 'error', err: e.code || e.message };
    }
  }
  async function requestUid(uid, id) {
    if (!bound()) return { code: 'nobind' };
    if (!myId()) return { code: 'error', err: 'noid' };
    if (uid === Cloud.user.uid) return { code: 'self' };
    if (typeof Live !== 'undefined' && Live.banned()) return { code: 'banned' };   // T9 停權中不能加好友
    try {
      await loadFriends(false);
      if (!fr.list) throw new Error(fr.err || 'error');
      const p = cleanPub(await Cloud.social.getPublic(uid));
      const name = nameOfPub(p, id);
      if (isFriend(uid)) return { code: 'already', uid, name };
      const inc = fr.inc.find(r => r.uid === uid);
      if (inc) return { code: 'asked', uid, name };
      const t = now(), mine = fr.raw.find(r => r.to === uid);
      if (mine && pend(mine)) return { code: 'sent', uid, name, left: mine.at + EXP() - t };
      if (mine && mine.st === 'x' && mine.at > t - COOL()) return { code: 'cool', uid, name, left: mine.at + COOL() - t };
      if (fr.list.length >= C().friendMax) return { code: 'myFull', uid, name };
      if (fr.out.length >= C().reqMax) return { code: 'mySentFull', uid, name };
      if (p && p.fn != null && p.fn >= C().friendMax) return { code: 'theirFull', uid, name };
      if (p && p.rq != null && p.rq >= C().reqMax) return { code: 'theirReqFull', uid, name };
      await Cloud.social.sendReq(uid, myId(), id || (p && p.id), false);
      await loadFriends(true);
      return { code: 'ok', uid, name };
    } catch (e) {
      return { code: 'error', err: e.code || e.message };
    }
  }
  // 接受：回傳 { code: 'ok'|'gone'|'myFull'|'theirFull'|'error', name }
  async function accept(uid) {
    const r = fr.inc.find(x => x.uid === uid);
    if (!r) return { code: 'gone' };
    const name = nameOfPub(r.missing ? null : r, r.id);
    if (typeof Live !== 'undefined' && Live.banned()) return { code: 'banned', name };   // T9 停權中也不能接受好友申請（規則沒擋這條，由遊戲擋）
    if (fr.list && fr.list.length >= C().friendMax) return { code: 'myFull', name };
    if (r.fn != null && r.fn >= C().friendMax) return { code: 'theirFull', name };
    try {
      await Cloud.social.acceptReq(uid, myId(), r.id, pend(fr.raw.find(o => o.to === uid)));
    } catch (e) {
      loadFriends(true);
      return { code: 'error', err: e.code || e.message, name };
    }
    fr.fresh.add(uid);
    fr.inc = fr.inc.filter(x => x.uid !== uid);
    bump();
    publishSoon();
    await loadFriends(true);
    return { code: 'ok', name };
  }
  // 拒絕：不通知對方（他 3 天內不能再申請我）
  async function reject(uid) {
    const r = fr.inc.find(x => x.uid === uid);
    if (!r) return { code: 'gone' };
    try { await Cloud.social.rejectReq(uid); } catch (e) { return { code: 'error', err: e.code || e.message }; }
    fr.inc = fr.inc.filter(x => x.uid !== uid);
    bump(); publishSoon();
    return { code: 'ok', name: nameOfPub(r.missing ? null : r, r.id) };
  }
  // 取消我送出的申請
  async function cancel(uid) {
    const r = fr.out.find(x => x.uid === uid);
    try { await Cloud.social.cancelReq(uid); } catch (e) { return { code: 'error', err: e.code || e.message }; }
    fr.out = fr.out.filter(x => x.uid !== uid);
    fr.raw = fr.raw.filter(x => x.to !== uid);
    bump();
    return { code: 'ok', name: r ? nameOfPub(r.missing ? null : r, r.id) : '' };
  }
  // 刪好友：兩邊一起刪、不通知；借出／借來的荷官提早回去；好友來店的快取也拿掉
  async function unfriend(uid) {
    await Cloud.social.unfriend(uid);
    fr.fresh.delete(uid);
    if (fr.list) fr.list = fr.list.filter(f => f.uid !== uid);
    if (typeof Help !== 'undefined' && Help.endWith) Help.endWith(uid);
    const c = st().friendCache;
    if (c && Array.isArray(c.list)) c.list = c.list.filter(e => e.uid !== uid);
    bump(); publishSoon();
    await loadFriends(true);
  }
  // 定時看有沒有新的申請（紅點）、我送出的申請有沒有被接受（通知）：清單變了才整個重讀
  let lastReqPoll = 0, reqBusy = false;
  async function pollReqs(force) {
    if (!bound() || !myId() || reqBusy || fr.loading) return;
    if (!force && Date.now() - lastReqPoll < C().reqPollSec * 1000) return;
    lastReqPoll = Date.now();
    if (!fr.at) { await loadFriends(true); return; }
    reqBusy = true;
    try {
      const rq = await Cloud.social.listReqs();
      if (Tab.check()) return;
      const key = a => a.slice().sort().join(',');
      const k1 = key(rq.inc.filter(pend).map(r => r.from)), o1 = key(rq.out.filter(pend).map(r => r.to));
      if (k1 !== key(fr.inc.map(r => r.uid)) || o1 !== key(fr.out.map(r => r.uid))) { reqBusy = false; await loadFriends(true); }
    } catch (e) { /* 下次再看 */ } finally { reqBusy = false; }
  }
  // 紅點：有比上次看過還新的申請；看過好友分頁就清掉（數字跟著還沒處理的申請數走）
  const reqBadge = () => fr.inc.some(r => r.at > frq().rqSeen);
  function markReqSeen() {
    if (!reqBadge()) return;
    frq().rqSeen = Math.max(...fr.inc.map(r => r.at));
    Game.save(); bump();
  }
  // 剩餘時間（美術規範 15-4）：超過 1 天「N 天 M 小時」、1 天內「M 小時」、1 小時內「不到 1 小時」
  function fmtLeft(ms) {
    const h = Math.floor(Math.max(0, ms) / 3600000);
    if (h < 1) return '不到 1 小時';
    if (h < 24) return h + ' 小時';
    return Math.floor(h / 24) + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小時' : '');
  }
  // 多久以前（15-2）：1 小時內「剛剛」、24 小時內「N 小時前」、昨天、「N 天前」
  function ago(at) {
    const h = Math.floor(Math.max(0, now() - at) / 3600000);
    if (h < 1) return '剛剛';
    if (h < 24) return h + ' 小時前';
    if (h < 48) return '昨天';
    return Math.floor(h / 24) + ' 天前';
  }
  const expLeft = r => r.at + EXP() - now();

  // ---- 參觀：讀對方的公開資料 ----
  async function fetchVisit(uid) {
    await Cloud.ensureUser();
    const d = await Cloud.social.getPublic(uid);
    return d ? cleanPub(Object.assign({ uid }, d)) : null;
  }

  function start() {
    bootAt = now();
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
    loadRank, loadFriends, isFriend, fetchVisit, parseEx, parseDn, parseLf, lfStr,
    // P11c 好友申請
    requestById, requestUid, accept, reject, cancel, unfriend, relation, pollReqs, reqBadge, markReqSeen, fmtLeft, ago, expLeft, sanitizeFrq, frq,
    addFriendById: requestById, removeFriend: unfriend,   // 舊名字（P7～P11b 的呼叫處、測試）
    setBootAt: t => { bootAt = t; },
    // 8 位數字、第一位不是 0（測試可以換掉，模擬撞號）
    genId: () => String(10000000 + Math.floor(Math.random() * 90000000)),
    get rank() { return rank; }, get friends() { return fr; }, get ver() { return ver; }, bump,
    get lastPubAt() { return lastPubAt; },
  };
  return api;
})();
