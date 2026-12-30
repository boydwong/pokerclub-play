// P10b 好友互助的規則：介紹客人、借荷官、按讚（企劃 docs/企劃/6_互動玩法.md 第 47、50 節；數字在 CONFIG_SOCIAL.help／helpProto）
// 畫面在 js/helpui.js；雲端收件匣在 js/cloud.js（Firestore inbox/{收件人}/items/{文件 ID}，規則見 firestore.rules）
// 存檔：S.social = {
//   day          今天（台灣時間減 5 小時的日期；和 firestore.rules 算法一樣）
//   sentIntro[]  今天介紹過客人的好友 uid       sentLike[]  今天按過讚的好友 uid
//   lend         我借出去的荷官 { dealerId, toUid, toName, until（毫秒）}｜null       lendDay  上次借出是哪一天
//   recvIntroToday  今天收了幾位介紹的客人      recvLikeHeatToday  今天因讚得到多少熱度
//   stats        { helps 我幫過別人幾次, visits 好友來店次數（P11）}
//   guest        借來的荷官 { id（名冊 id）, lv, nick, from, fromName, until, ti（在哪張撲克桌）}｜null
//   arrive[]     介紹來、還沒進門的客人 { typeId, by（好友店名）, at（俱樂部秒數；null＝等收件卡關掉才排時間）}
//   card[]       還沒看的收件匣小卡內容（重新整理也會再跳）
//   done[]       最近處理過的收件匣文件 ID（刪除失敗時不會重複領）
// }
// 會發出的 Bus 事件：helpSent {type, uid}、helpInbox {n}、helpLendBack {d}、helpGuestBack {}
const Help = (() => {
  const C = () => CONFIG_SOCIAL.help;
  const P = () => CONFIG_SOCIAL.helpProto;
  const st = () => Game.S;
  const on = () => typeof CONFIG_SOCIAL !== 'undefined' && !!CONFIG_SOCIAL.enabled && !!CONFIG_SOCIAL.help && Game.p4On() && typeof P4 !== 'undefined';
  const unlocked = () => on() && !!st() && st().fameTierLv >= C().unlockFameLv;
  const bound = () => typeof Social !== 'undefined' && Social.bound();
  const lendOn = () => typeof Dealers !== 'undefined' && Dealers.on();
  let ver = 0;
  const bump = () => { ver++; };
  const HOUR = 3600000;

  // ---- 時間：伺服器時間（拿不到就用裝置時間）；離線結算時暫時換成「那一分鐘」 ----
  let clock = null;
  const now = () => clock != null ? clock : (typeof Cloud !== 'undefined' && Cloud.serverEstimate() != null ? Cloud.serverEstimate() : DeviceClock.now());
  function setClock(ms) { clock = ms; }
  // 今天：台灣時間（UTC+8）減 5 小時的日期（不看裝置時區，和 firestore.rules 用 request.time 算的一樣）
  const pad2 = n => (n < 10 ? '0' : '') + n;
  function dayOf(ms) {
    const d = new Date((ms == null ? now() : ms) + (P().twOffsetHours - CONFIG_SOCIAL.dayResetHour) * HOUR);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const dayNum = k => Math.round(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 86400000);

  // ================= 存檔 =================
  function fresh() {
    return { day: null, sentIntro: [], sentLike: [], lend: null, lendDay: null, recvIntroToday: 0, recvLikeHeatToday: 0,
      stats: { helps: 0, visits: 0 }, guest: null, arrive: [], card: [], done: [] };
  }
  const S = () => { const s = st(); if (!s.social || typeof s.social !== 'object') s.social = fresh(); return s.social; };
  function ensureDay() {
    const h = S(), d = dayOf();
    if (h.day === d) return false;
    h.day = d; h.sentIntro = []; h.sentLike = []; h.recvIntroToday = 0; h.recvLikeHeatToday = 0;
    bump();
    return true;
  }

  // ================= 讀檔清洗（舊存檔沒有 → 預設值；壞資料清掉）=================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  const uidOk = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  // 好友店名（別人寫的）：和其他地方同一套檢查（Names.others）；沒有名字回傳 ''
  const nameClean = (v, id) => (typeof v === 'string' && v ? Names.others(v, id) : '');
  // 收件匣文件只有對方的帳號、沒有遊戲 ID → 從好友清單找（找不到＝''）
  function id8Of(uid) {
    const f = typeof Social !== 'undefined' && Social.friends.list && Social.friends.list.find(x => x.uid === uid);
    if (f) return f.id;
    const c = st() && st().friendCache, e = c && Array.isArray(c.list) && c.list.find(x => x.uid === uid);
    return e ? e.id8 : '';
  }
  const typeOk = id => typeof id === 'string' && !!P4.typeOf(id) && !P4.noName(id);   // 好友介紹的一定是圖鑑客人（路人、無名大戶不收）
  const rosterOk = id => typeof Dealers !== 'undefined' && typeof id === 'string' && !!Dealers.R(id);
  function sanitize(d, s) {
    const x = d && d.social && typeof d.social === 'object' ? d.social : {};
    const h = fresh();
    h.day = typeof x.day === 'string' && DAY_RE.test(x.day) ? x.day : null;
    const uids = v => (Array.isArray(v) ? v : []).filter(uidOk).slice(0, 50);
    h.sentIntro = uids(x.sentIntro); h.sentLike = uids(x.sentLike);
    h.lendDay = typeof x.lendDay === 'string' && DAY_RE.test(x.lendDay) ? x.lendDay : null;
    h.recvIntroToday = int(x.recvIntroToday, 0, 0, 1000);
    h.recvLikeHeatToday = num(x.recvLikeHeatToday, 0, 0, 1000);
    const sx = x.stats && typeof x.stats === 'object' ? x.stats : {};
    h.stats = { helps: int(sx.helps, 0, 0, 1e9), visits: int(sx.visits, 0, 0, 1e9) };
    const L = x.lend;
    // 借出的荷官：要是我店裡真的有的人
    if (L && typeof L === 'object' && Array.isArray(s.dealers) && s.dealers.some(q => q.id === L.dealerId) && uidOk(L.toUid) && typeof L.until === 'number' && Number.isFinite(L.until)) {
      h.lend = { dealerId: L.dealerId, toUid: L.toUid, toName: nameClean(L.toName), until: Math.min(L.until, Date.now() + 48 * HOUR) };
    }
    const G = x.guest;
    if (G && typeof G === 'object' && rosterOk(G.id) && typeof G.until === 'number' && Number.isFinite(G.until)) {
      const r = Dealers.R(G.id);
      const nick = typeof G.nick === 'string' ? Names.check(G.nick, CONFIG_CHARS.rename.staffMaxUnits) : null;
      h.guest = { id: G.id, lv: int(G.lv, 0, 0, CONFIG_P5.dealers.maxLvByStar[r.star] || 6), nick: nick && !nick.err ? nick.name : null,
        from: uidOk(G.from) ? G.from : '', fromName: nameClean(G.fromName) || '好友', until: Math.min(G.until, Date.now() + 48 * HOUR),
        ti: Number.isInteger(G.ti) && G.ti >= 0 && G.ti < s.tables.length ? G.ti : 0, guest: true };
    }
    h.arrive = (Array.isArray(x.arrive) ? x.arrive : []).filter(a => a && typeOk(a.typeId)).slice(0, 20)
      .map(a => ({ typeId: a.typeId, by: nameClean(a.by) || '好友', at: a.at == null ? null : num(a.at, 0, 0) }));
    h.card = (Array.isArray(x.card) ? x.card : []).filter(c => c && typeof c === 'object' && ['intro', 'lend', 'lendDone', 'like'].includes(c.k)).slice(0, 20).map(c => ({
      k: c.k, name: nameClean(c.name) || '好友', what: typeof c.what !== 'string' ? '' : Names.isBad(c.what, true) ? CONFIG_P4.events.text.dealer : Names.fit(Names.clean(c.what), 40),   // 好友荷官的名字不能用 → 只寫「荷官」
      until: c.until == null ? null : num(c.until, 0, 0), n: int(c.n, 1, 1, 99), heat: num(c.heat, 0, 0, 100), coins: num(c.coins, 0, 0),
    }));
    h.done = (Array.isArray(x.done) ? x.done : []).filter(v => typeof v === 'string' && v.length <= 200).slice(-P().doneKeep);
    s.social = h;
  }

  // ================= 我借出去的荷官（企劃 47-6：外借中不能派桌、升級、解雇；可以改名）=================
  const lentDealerId = () => { const s = st(); return s && s.social && s.social.lend ? s.social.lend.dealerId : null; };
  const lendLeftMs = () => { const L = st() && st().social && st().social.lend; return L ? Math.max(0, L.until - now()) : 0; };
  function fmtLeft(ms) {
    const m = Math.max(0, Math.ceil(ms / 60000));
    return Math.floor(m / 60) + ':' + pad2(m % 60);
  }
  // 「還剩 2 小時 40 分」
  function fmtLeftLong(ms) {
    const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60);
    return (h ? h + ' 小時 ' : '') + (m % 60) + ' 分';
  }
  const xpDiscount = d => Math.min(P().xpDiscountMax, (d && d.xp ? d.xp : 0) * P().xpDiscountPerHour);

  // ================= 借來的荷官：在哪張桌 =================
  // 代班荷官的撲克桌優先；都有人就挑星等最低（同星等挑等級最低）那桌，客座荷官代替他上桌（他本人暫時讓位）
  function pickGuestTable() {
    const T = st().tables;
    if (!T.length) return null;
    const empty = T.findIndex((t, i) => !Dealers.atTable(i));
    if (empty >= 0) return empty;
    let best = 0;
    T.forEach((t, i) => {
      const a = Dealers.atTable(i), b = Dealers.atTable(best);
      if (Dealers.starOf(a) < Dealers.starOf(b) || (Dealers.starOf(a) === Dealers.starOf(b) && a.lv < b.lv)) best = i;
    });
    return best;
  }
  function guestDealerAt(ti) {
    const s = st(), g = s && s.social && s.social.guest;
    return g && g.ti === ti && now() < g.until ? g : null;
  }
  const guestActive = () => { const g = st() && st().social && st().social.guest; return !!g && now() < g.until; };

  // ================= 送出 =================
  const friendName = f => (f && f.name) || '好友';
  // 我可以介紹給這位好友的客人：我已收錄、他還沒收錄、開放段位 ≤ 他的段位、不是傳說客人（只看圖鑑前 20 位，codexMask 只有 20 個位元）
  function introCands(f) {
    if (!f) return [];
    const s = st(), mask = Number.isInteger(f.codexMask) ? f.codexMask : 0;
    return CONFIG_P4.guests.types.slice(0, 20).filter((ty, i) => s.codex[ty.id] && s.codex[ty.id].got && !(mask & (1 << i))
      && ty.fameLv <= (f.tierLv || 1) && !(C().intro.noLegend && ty.rarity === 'legend'));
  }
  // 可以借出的荷官：替補（沒在任何桌）、沒有外借中
  const benchCands = () => lendOn() ? Dealers.list().filter(d => d.at == null && d.id !== lentDealerId()) : [];
  // 這個按鈕現在能不能按：{ ok, why: 'nobind'|'locked'|'mutual'|'today'|'dayMax'|'none'|'noP5'|'out'|'noBench' }
  function canSend(type, f) {
    if (!bound()) return { ok: false, why: 'nobind' };
    if (!unlocked()) return { ok: false, why: 'locked' };
    if (!f || !f.mutual) return { ok: false, why: 'mutual' };
    ensureDay();
    const h = S();
    if (type === 'intro') {
      if (h.sentIntro.includes(f.uid)) return { ok: false, why: 'today' };
      if (h.sentIntro.length >= C().intro.sendPerDay) return { ok: false, why: 'dayMax' };
      if (!introCands(f).length) return { ok: false, why: 'none' };
      return { ok: true };
    }
    if (type === 'lend') {
      if (C().lend.needP5 && !lendOn()) return { ok: false, why: 'noP5' };
      if (h.lend) return { ok: false, why: 'out' };
      if (h.lendDay === h.day) return { ok: false, why: 'today' };
      if (!benchCands().length) return { ok: false, why: 'noBench' };
      return { ok: true };
    }
    if (type === 'like') {
      if (h.sentLike.includes(f.uid)) return { ok: false, why: 'today' };
      return { ok: true };
    }
    return { ok: false, why: 'none' };
  }
  const feeOf = type => Price.of(type === 'intro' ? C().intro.feeM : type === 'lend' ? C().lend.feeM : 0);   // 送出那一刻的 U（企劃 8）
  const busy = new Set();
  let sending = false;   // 送出中鎖：任何一筆互助還沒寫完雲端前，其他互助按鈕都不動作
  // 送出一次互助。arg：intro → 客人 id；lend → 荷官 id。回傳 { ok, err, fee }
  // 介紹費、借出報酬：雲端寫入成功後才發（失敗不發）
  async function send(type, f, arg) {
    if (typeof Live !== 'undefined' && Live.banned()) return { ok: false, err: 'banned' };   // T9 停權中不能互助
    const c = canSend(type, f);
    if (!c.ok) return { ok: false, err: c.why };
    const key = type + '|' + f.uid;
    if (sending || busy.has(key)) return { ok: false, err: 'busy' };
    const h = S(), uid = Cloud.user.uid, day = h.day;
    let payload = {};
    if (type === 'intro') {
      if (!introCands(f).some(t => t.id === arg)) return { ok: false, err: 'none' };
      payload = { guest: arg };
    } else if (type === 'lend') {
      const d = benchCands().find(x => x.id === arg);
      if (!d) return { ok: false, err: 'noBench' };
      payload = { dealerId: d.id, nick: d.nick || null, star: Dealers.starOf(d), sp: Dealers.spOf(d), g: Dealers.genderOf(d), lv: d.lv,
        until: Math.floor(now() + C().lend.hours * HOUR) };
    }
    const chk = Names.checkClub(Social.clubName());
    const doc = { type, from: uid, fromName: chk.err ? Names.defaultClub(st()) : chk.name, day, payload };
    const docId = day + '_' + uid + '_' + type + '_0';
    busy.add(key); sending = true; bump();
    try {
      await Cloud.social.sendHelp(f.uid, docId, doc);
    } catch (e) {
      busy.delete(key); sending = false; bump();
      return { ok: false, err: (e && e.code) || 'error' };
    }
    busy.delete(key); sending = false;
    if (!Cloud.user || Cloud.user.uid !== uid) { bump(); return { ok: false, err: 'user' }; }   // 等待中換了帳號
    ensureDay();
    if (!canSend(type, f).ok) { bump(); return { ok: false, err: 'busy' }; }   // 等待中上限已被占用：不覆蓋、不重複發報酬
    let fee = 0;
    if (type === 'intro') { if (!h.sentIntro.includes(f.uid)) h.sentIntro.push(f.uid); fee = feeOf('intro'); }
    else if (type === 'like') { if (!h.sentLike.includes(f.uid)) h.sentLike.push(f.uid); }
    else if (type === 'lend') {
      h.lend = { dealerId: payload.dealerId, toUid: f.uid, toName: nameClean(friendName(f), f.id), until: payload.until };
      h.lendDay = day;
      const d = Dealers.byId(payload.dealerId);
      if (d) d.at = null;
      fee = feeOf('lend');
    }
    if (fee > 0) Game.earn(fee);
    h.stats.helps++;
    Game.save();
    bump();
    Bus.emit('helpSent', { type, uid: f.uid, fee });
    return { ok: true, fee };
  }
  const isBusy = (type, uid) => busy.has(type + '|' + uid);

  // ================= 收件匣 =================
  let lastAway = null;      // 最近一次離線的時間範圍（毫秒）{ from, to }：借來的荷官在離線時就到期，要補那段重疊時間
  function noteAway(from, to) { lastAway = { from, to }; }
  // 離線期間借來的荷官幫忙帶桌：那段重疊時間，荷官讓那桌每手變快多賺的錢（照第 6 節平均算法，只加不扣）
  function overlapBonus(item, ti) {
    if (!lastAway || ti == null) return 0;
    const a = Math.max(item.createdAt || 0, lastAway.from), b = Math.min(item.payload.until, lastAway.to);
    const sec = (b - a) / 1000;
    if (!(sec > 0)) return 0;
    const s = st(), t = s.tables[ti];
    if (!t) return 0;
    const tier = Game.tierOf(t);
    const n = Sim.fillLookup(Sim.demandD(t, s.heat, 1, Game.fameMult(s.totalHands)), tier.minPlayers);
    if (n <= 0) return 0;
    const pol = typeof Policy !== 'undefined';
    const rakeHand = Math.min(tier.bb * CONFIG.table.potPerPlayerBB * n * CONFIG.table.rakeRate, tier.bb * CONFIG.table.rakeCapBB) * Game.levelMult(t.tableLevel) * (1 + Game.codexRakeBonus()) * (pol ? Policy.mult('rake') : 1);
    const own = Game.baseHandSec(t);
    const gd = { id: item.payload.dealerId, lv: item.payload.lv };
    const hs = CONFIG.time.baseHandSec * Dealers.speedMult(gd);
    const perSec = rakeHand * (1 / hs - 1 / own) * Math.min(1, n / tier.minPlayers) * CONFIG.offline.efficiency;
    return perSec > 0 ? Math.round(perSec * sec) : 0;
  }
  // 收件匣文件整理（別人寫的，可能亂寫）：不合格回傳 null
  function cleanItem(it) {
    if (!it || typeof it !== 'object' || typeof it.id !== 'string') return null;
    if (!['intro', 'lend', 'like'].includes(it.type) || !uidOk(it.from) || typeof it.day !== 'string' || !DAY_RE.test(it.day)) return null;
    const p = it.payload && typeof it.payload === 'object' ? it.payload : {};
    const o = { id: it.id, type: it.type, from: it.from, fromName: Names.others(it.fromName, id8Of(it.from)), day: it.day,
      createdAt: typeof it.createdAt === 'number' && Number.isFinite(it.createdAt) ? it.createdAt : 0, payload: {} };
    if (it.type === 'intro') { if (!typeOk(p.guest)) return null; o.payload = { guest: p.guest }; }
    if (it.type === 'lend') {
      if (!rosterOk(p.dealerId) || typeof p.until !== 'number' || !Number.isFinite(p.until)) return null;
      const r = Dealers.R(p.dealerId);
      const nk = typeof p.nick === 'string' ? Names.check(p.nick, CONFIG_CHARS.rename.staffMaxUnits) : null;
      // 結束時間最多是送出後 4 小時（多一點寬限）
      const cap = (o.createdAt || now()) + C().lend.hours * HOUR + P().lendSlackMin * 60000;
      o.payload = { dealerId: p.dealerId, nick: nk && !nk.err ? nk.name : null, lv: int(p.lv, 0, 0, CONFIG_P5.dealers.maxLvByStar[r.star] || 6), until: Math.min(p.until, cap) };
    }
    return o;
  }
  let inboxBusy = false, lastRead = 0, readOnce = false;
  async function readInbox() {
    if (!on() || !bound() || inboxBusy) return false;
    if (typeof Sync !== 'undefined' && (!Sync.reconciled || Sync.status().deleting || Game.saveDisabled() || Tab.check())) return false;   // T11：停住的分頁存不了檔，不能收（收了又刪掉就弄丟）
    inboxBusy = true;
    const uid = Cloud.user.uid;
    try {
      const raw = await Cloud.social.listInbox();
      if (!Cloud.user || Cloud.user.uid !== uid) return false;
      if (Tab.check() || Game.saveDisabled()) return false;   // 等待中輪到別的分頁：留給它收
      lastRead = Date.now(); readOnce = true;
      const del = processItems(raw);
      // 處理完就刪掉（失敗沒關係：done 記著，下次讀到直接刪）
      await Promise.all(del.map(id => Cloud.social.deleteInbox(id).catch(() => {})));
      return true;
    } catch (e) {
      lastRead = Date.now() - (P().inboxPollSec - 60) * 1000;   // 失敗：1 分鐘後再試
      return false;
    } finally { inboxBusy = false; }
  }
  // 處理讀到的文件，回傳要刪掉的文件 ID（除錯「模擬收到」也直接呼叫這裡）
  function processItems(raw) {
    raw = (Array.isArray(raw) ? raw : []).slice(0, P().inboxMax);
    ensureDay();
    const h = S(), today = dayNum(h.day);
    const items = raw.map(cleanItem);
    const del = [], lines = [], likes = [];
    // 壞掉的文件直接刪
    raw.forEach((r, i) => { if (!items[i] && r && typeof r.id === 'string') del.push(r.id); });
    items.filter(Boolean).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).forEach(it => {
      if (h.done.includes(it.id)) { del.push(it.id); return; }          // 處理過了（上次刪除失敗）
      if (today - dayNum(it.day) >= C().intro.expireDays) { del.push(it.id); return; }   // 3 天沒處理就作廢
      let used = false;
      if (it.type === 'intro') {
        if (h.recvIntroToday >= C().intro.recvPerDay) return;          // 今天收滿了：留到隔天
        h.recvIntroToday++;
        h.arrive.push({ typeId: it.payload.guest, by: it.fromName, at: null });
        lines.push({ k: 'intro', name: it.fromName, what: P4.typeName(it.payload.guest) });
        used = true;
      } else if (it.type === 'like') {
        const gain = Math.min(C().like.heat, C().like.recvHeatCapPerDay - h.recvLikeHeatToday);
        if (gain <= 0) return;                                          // 今天因讚得到的熱度滿了：留到隔天
        h.recvLikeHeatToday += gain;
        P4.addHeat(gain, 'like');
        likes.push({ name: it.fromName, heat: gain });
        used = true;
      } else if (it.type === 'lend') {
        if (!lendOn()) return;
        const p = it.payload, nm = p.nick || Dealers.R(p.dealerId).name;
        if (p.until <= now()) {
          // 我不在的時候就已經到期：顯示「你不在時幫你帶了桌」，離線收益補上重疊那段時間的荷官效果
          const coins = overlapBonus(it, pickGuestTable());
          if (coins > 0) Game.earn(coins);
          lines.push({ k: 'lendDone', name: it.fromName, what: nm, coins, n: C().lend.hours });
          used = true;
        } else {
          if (guestActive() && C().lend.recvMax <= 1) return;           // 同時只收 1 位：等現在這位回去
          // 離線時已經開始幫忙的那一段（送出後我才上線）：一樣補重疊時間
          const ti = pickGuestTable();
          const coins = overlapBonus(it, ti);
          if (coins > 0) Game.earn(coins);
          h.guest = { id: p.dealerId, lv: p.lv, nick: p.nick, from: it.from, fromName: it.fromName, until: p.until, ti: ti == null ? 0 : ti, guest: true };
          lines.push({ k: 'lend', name: it.fromName, what: nm, until: p.until, coins });
          used = true;
        }
      }
      if (used) { del.push(it.id); h.done.push(it.id); }
    });
    // 讚：同一次讀到的合成一行「{friend} 等 3 人幫你按讚（熱度 +6）」
    if (likes.length) lines.push({ k: 'like', name: likes[0].name, n: likes.length, heat: likes.reduce((a, x) => a + x.heat, 0) });
    if (h.done.length > P().doneKeep) h.done = h.done.slice(-P().doneKeep);
    if (lines.length) { h.card = h.card.concat(lines).slice(-20); Bus.emit('helpInbox', { n: lines.length }); }
    if (lines.length || del.length) Game.save();
    bump();
    return del;
  }
  function poll() {
    if (document.hidden || Tab.idle || !bound()) return;
    const due = !readOnce ? true : Date.now() - lastRead >= P().inboxPollSec * 1000;
    if (due) readInbox();
  }

  // ================= 收件小卡關掉後：介紹的客人 5～20 秒內一位一位進門 =================
  function scheduleArrivals() {
    const h = S(), s = st();
    const [a, b] = C().arriveDelaySec;
    const wait = h.arrive.filter(x => x.at == null);
    const ds = wait.map(() => a + Math.random() * (b - a)).sort((x, y) => x - y);
    wait.forEach((x, i) => { x.at = s.clubAgeSec + ds[i]; });
    h.card = [];
    Game.save();
    bump();
  }
  // 有空位的撲克桌（照客人的最低盲注；優先差最少人就能開桌的）
  function freeTableFor(typeId) {
    const ty = P4.typeOf(typeId);
    const T = st().tables.filter(t => Sim.freeSeats(t).length && (!ty || !ty.minTier || t.tierId >= ty.minTier));
    T.sort((x, y) => (t => Game.tierOf(t).minPlayers - Sim.seatedOf(t).length)(x) - (t => Game.tierOf(t).minPlayers - Sim.seatedOf(t).length)(y));
    return T[0] || null;
  }
  function arriveOne(x) {
    const s = st();
    // 圖鑑見過 +2（他是來過的；沒位子等不到就走也照樣算）
    P4.seeType(x.typeId, C().intro.sightGain, null, null);
    if (typeof Npc !== 'undefined' && Npc.here(x.typeId)) return;   // 全店唯一（老闆 12/18）：他本人已經在店裡 → 圖鑑照加、不生第二位
    const t = freeTableFor(x.typeId);
    if (t) Sim.seatAt(t, x.typeId, { by: x.by });
    else s.waitlist.push({ typeId: x.typeId, table: null, notBefore: s.clubAgeSec, until: s.clubAgeSec + CONFIG.guest.patienceSec * C().intro.queuePatienceMult, by: x.by });
  }

  // ================= 每一步（Sim.step 呼叫）=================
  function tick() {
    if (!on() || !st()) return;
    const h = S(), s = st(), t = now();
    // 借出的荷官回來了：拿到 4 小時帶桌經驗（下次升級便宜）
    if (h.lend) {
      const d = lendOn() ? Dealers.byId(h.lend.dealerId) : null;
      if (!d) h.lend = null;
      else if (t >= h.lend.until) {
        d.xp = Math.min(100, (d.xp || 0) + C().lend.expHours);
        h.lend = null;
        bump();
        Bus.emit('helpLendBack', { d });
      } else if (d.at != null) d.at = null;               // 外借中一定是替補（保險）
    }
    // 借來的荷官：到期回去；桌子變了就重新挑一桌
    if (h.guest) {
      if (t >= h.guest.until || !s.tables.length) { const g = h.guest; h.guest = null; bump(); Bus.emit('helpGuestBack', { g }); }
      else if (clock == null) {
        const ti = pickGuestTable();
        if (ti != null && ti !== h.guest.ti && (h.guest.ti >= s.tables.length || Dealers.atTable(h.guest.ti))) { h.guest.ti = ti; bump(); }
      }
    }
    // 介紹的客人進門
    if (h.arrive.length && clock == null) {
      for (let i = h.arrive.length - 1; i >= 0; i--) {
        const x = h.arrive[i];
        if (x.at != null && s.clubAgeSec >= x.at) { h.arrive.splice(i, 1); arriveOne(x); }
      }
    }
  }
  // P11c 刪好友：借給他的荷官、他借我的荷官都提早回去（照到期處理：借出的一樣拿到帶桌經驗）。回傳有沒有動到
  function endWith(uid) {
    if (!on() || !st() || !uid) return false;
    const h = S();
    let hit = false;
    if (h.lend && h.lend.toUid === uid) { h.lend.until = now() - 1; hit = true; }
    if (h.guest && h.guest.from === uid) { h.guest.until = now() - 1; hit = true; }
    if (hit) { tick(); Game.save(); }
    return hit;
  }

  function start() {
    setInterval(poll, 5000);
    setTimeout(poll, P().inboxFirstSec * 1000);
  }
  const kick = () => { readOnce = false; poll(); };

  // ================= 除錯（?debug=1 面板、測試用）=================
  const fakeFriend = () => ({ uid: 'dbg_friend', name: '阿嘉的深夜牌局' });
  const debug = {
    // 模擬收到：直接當作讀到收件匣（不經過雲端）
    recv(type, opt) {
      opt = opt || {};
      const f = fakeFriend();
      const it = { id: 'dbg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), type, from: f.uid, fromName: opt.name || f.name, day: dayOf(), createdAt: opt.createdAt || now(), payload: {} };
      if (type === 'intro') {
        const pool = CONFIG_P4.guests.types.filter(ty => ty.rarity !== 'legend' && ty.fameLv <= st().fameTierLv);
        it.payload.guest = opt.guest || pool[Math.floor(Math.random() * pool.length)].id;
      }
      if (type === 'lend') {
        const r = Dealers.roster().find(x => x.star === 2) || Dealers.roster()[0];
        it.payload = { dealerId: opt.dealerId || r.id, nick: null, lv: opt.lv == null ? 3 : opt.lv, until: opt.until || Math.floor(now() + C().lend.hours * HOUR) };
      }
      return processItems([it]).length > 0;
    },
    // 模擬借出的荷官到期（立刻回來）
    lendExpire() { const h = S(); if (!h.lend) return false; h.lend.until = now() - 1; tick(); return true; },
    guestExpire() { const h = S(); if (!h.guest) return false; h.guest.until = now() - 1; tick(); return true; },
    resetDay() { const h = S(); h.day = null; h.lendDay = null; ensureDay(); Game.save(); bump(); return true; },
    readNow() { lastRead = 0; readOnce = false; return readInbox(); },
    setAway(from, to) { noteAway(from, to); },
  };
  return {
    on, unlocked, fresh, sanitize, ensureDay, dayOf, now, setClock, S,
    introCands, benchCands, canSend, send, isBusy, feeOf, readInbox, processItems, poll, start, kick, scheduleArrivals, tick,
    lentDealerId, lendLeftMs, fmtLeft, fmtLeftLong, xpDiscount, guestDealerAt, guestActive, pickGuestTable, noteAway, overlapBonus, endWith,
    debug, bump,
    get ver() { return ver; },
  };
})();
