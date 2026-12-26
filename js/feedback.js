// T6 遊戲內「回報問題」＋截圖縮小＋「GM 來信／我的回報」（docs/測試後台與存檔帶上架.md A1、A2、A4；docs/GM後台規劃.md 1-3；畫面 docs/美術規範.md 22-7）
// 資料（規則見 firestore.rules 的 feedback、feedbackimg、mail）：
//   feedback/{uid}_{遊戲日}_{0～4}  一天最多 5 則：文件 ID 只能是這 5 個，已經存在的不能蓋 → 第 6 則一定被伺服器拒絕（不是只靠這裡擋）
//   feedbackimg/{同一個 ID}         截圖另外放（後台列表才不會一次下載所有圖），跟回報同一批寫入
//   mail/{uid}/items/{id}            GM 來信 { t 標題, body 內容, at, seen, by, ref?（回覆哪一則回報）, q?（引用的原回報）}；玩家只能讀、標成看過
// 省讀取（A2）：不開即時監聽。開遊戲比對完雲端後查一次「未讀」（沒有新信只算 1 次讀取），之後每 30 分鐘一次；
//   打開「GM 來信」才讀信件清單（最多 30 封）、「我的回報」才讀自己的回報（10 分鐘內不重讀）
// 安全：GM 寫的信、玩家自己寫的回報，一律 esc() 後才放進畫面；截圖只在玩家自己這台縮好、預覽用本機的圖
// 訪客也能回報（匿名登入一樣有 uid）；還沒連上雲端時不能送
// T9：停權中（js/live.js Live.banned()）類別只剩「停權申訴」（規則只放行這一種）；設定分頁多一列紅色「停權中」
// T8：有線上公告時，設定分頁多一列「老闆的公告」（看過也能再點開）
const FB = (() => {
  const C = CONFIG_FB;
  const KIND = Object.fromEntries(C.kinds.concat([C.appeal]).map(x => [x.k, x]));   // T9：停權申訴也算一種（只有停權中才出現在類別裡）
  const st = () => Game.S;
  // 字數：用「一個字一個」算（emoji 不會算成 2 個）；上限用 JS 長度（比規則嚴一點，不會超過）
  const chars = s => [...String(s || '')].length;
  const textOk = s => { const t = String(s || '').trim(); return chars(t) >= C.textMin && t.length <= C.textMax; };
  const serverNow = () => { const t = typeof Cloud !== 'undefined' && Cloud.serverEstimate ? Cloud.serverEstimate() : null; return t != null ? t : Date.now(); };
  const today = () => Cloud.twDay(serverNow());
  const ver = () => (typeof CHANGELOG !== 'undefined' && CHANGELOG[0] ? String(CHANGELOG[0].id).slice(0, 20) : '?');

  // 裝置：給老闆看的白話（「iPhone・Safari」），存進回報的 plat（規則最多 200 字）
  function device() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const os = /iPhone|iPod/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ? 'iPad'
      : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '其他';
    const br = / Line\//.test(ua) ? 'LINE 裡開' : /FBAN|FBAV/.test(ua) ? 'FB 裡開' : /Instagram/.test(ua) ? 'IG 裡開'
      : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? '三星瀏覽器' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
      : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '瀏覽器';
    let app = '';
    try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) app = '・主畫面 App'; } catch (e) { /* 忽略 */ }
    return (os + '・' + br + app).slice(0, 200);
  }
  // 目前畫面：入口在設定分頁，所以多記「剛剛看的是哪一個面板」（10 分鐘內）
  const SCR = { table: '撲克桌', casino: '娛樂桌', rank: '排行榜', club: '俱樂部', clubStats: '營業數據', mgr: '場務經理', codex: '客人圖鑑', fame: '名氣段位', market: '人力市場', defense: '防守',
    defAce: '王牌荷官', cat: '店貓', xp: '奧馬哈／短牌', svip: '天字號桌', svipBuy: '天字號桌', jackpot: '壞牌彩池', food: '餐飲區' };
  function screen() {
    const L = typeof UI !== 'undefined' ? UI.lastSheet : null;
    const prev = L && Date.now() - L.at < 10 * 60000 ? (SCR[L.kind] || String(L.kind)) : '';
    return ('設定分頁' + (prev ? '（之前看：' + prev + '）' : '')).slice(0, 40);
  }
  function gid() {
    const s = st(), u = Cloud.user;
    return s && u && typeof s.gameId === 'string' && Cloud.ID_RE.test(s.gameId) && s.gameIdUid === u.uid ? s.gameId : null;
  }
  // 要送出的那一份（規則 feedback 的欄位白名單）
  function docOf(kind, text, shot) {
    const d = { uid: Cloud.user.uid, kind, text: String(text).trim(), ver: ver(), plat: device(), scr: screen(), shot: !!shot, st: 'new' };
    const g = gid();
    if (g) d.gid = g;
    return d;
  }

  // ---- 截圖縮小：長邊縮到 1000 像素、轉 JPG；太大就降畫質、再縮小，直到不超過 270,000 字（約 200KB）----
  // src：Image／ImageBitmap／canvas（有 width、height 就好）。回傳 { url, kb, w, h }；縮不下去回傳 null
  function shrink(src) {
    let w = src.width, h = src.height;
    if (!(w > 0 && h > 0)) return null;
    let sc = Math.min(1, C.imgLong / Math.max(w, h));
    for (let round = 0; round < 6; round++) {
      const cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const g = cv.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, cw, ch);   // 透明的 PNG 轉 JPG 不會變黑底
      g.drawImage(src, 0, 0, cw, ch);
      for (const q of [0.72, 0.6, 0.48]) {
        const url = cv.toDataURL('image/jpeg', q);
        if (url.startsWith('data:image/jpeg;base64,') && url.length <= C.imgMaxChars) return { url, kb: Math.round((url.length - 23) * 3 / 4 / 1024), w: cw, h: ch };
      }
      sc *= 0.75;
    }
    return null;
  }
  // 從手機相簿選的檔案 → 縮好的 JPG
  async function shrinkFile(file) {
    if (!file || !/^image\//.test(file.type || 'image/')) return null;
    let img;
    if (typeof createImageBitmap === 'function') { try { img = await createImageBitmap(file); } catch (e) { img = null; } }
    if (!img) {
      const url = URL.createObjectURL(file);
      try { img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
      catch (e) { return null; }
      finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
    }
    const r = shrink(img);
    if (img.close) img.close();
    return r;
  }

  // ---- 自己的回報（我的回報、今天還能送幾則）----
  let mine = null, mineAt = 0, mineUid = null, mineErr = '';
  async function loadMine(force) {
    const u = Cloud.user;
    if (!u) throw Object.assign(new Error('還沒登入'), { code: 'no-user' });
    if (!force && mine && mineUid === u.uid && Date.now() - mineAt < C.mineCacheMin * 60000) return mine;
    const L = await Cloud.fb.mine();
    if (Cloud.user !== u) return mine;
    mine = (L || []).filter(x => x && typeof x.id === 'string').sort((a, b) => (b.at || 0) - (a.at || 0));
    mineAt = Date.now(); mineUid = u.uid; mineErr = '';
    return mine;
  }
  const mineOk = () => !!(mine && Cloud.user && mineUid === Cloud.user.uid);
  // 今天（遊戲日，早上 5:00 換日）用掉了哪幾格
  function usedToday() {
    if (!mineOk()) return null;
    const pre = Cloud.user.uid + '_' + today() + '_';
    return mine.filter(x => x.id.startsWith(pre)).map(x => Number(x.id.slice(pre.length))).filter(n => Number.isInteger(n));
  }
  const leftToday = () => { const u = usedToday(); return u ? Math.max(0, C.perDay - u.length) : null; };
  const nextSlot = () => { const u = usedToday() || []; for (let n = 0; n < C.perDay; n++) if (!u.includes(n)) return n; return -1; };

  // 送出：回傳 { ok:true, id } 或 { ok:false, why:'full'|'denied'|'net'|'nouser' }
  //   被拒（格子被別台用掉、停權、規則還沒發布）→ 重讀一次自己的回報：其實已經送到（上次逾時但有寫進去）就當成功；還有空格就換下一格再試一次
  let sending = false;
  async function send(kind, text, img) {
    if (sending) return { ok: false, why: 'busy' };
    if (!Cloud.user || !Sync.reconciled) return { ok: false, why: 'nouser' };
    if (!KIND[kind] || !textOk(text)) return { ok: false, why: 'bad' };
    sending = true;
    try {
      if (!mineOk()) await loadMine(true);
      for (let tries = 0; tries < 2; tries++) {
        const n = nextSlot();
        if (n < 0) return { ok: false, why: 'full' };
        const id = Cloud.user.uid + '_' + today() + '_' + n, doc = docOf(kind, text, !!img);
        try {
          await Cloud.fb.send(id, doc, img || null);
          mine.unshift(Object.assign({}, doc, { id, at: serverNow() }));
          return { ok: true, id };
        } catch (e) {
          const code = e && e.code;
          try { await loadMine(true); } catch (e2) { return { ok: false, why: 'net' }; }
          const got = mine.find(x => x.id === id);
          if (got && got.text === doc.text) return { ok: true, id };             // 其實已經寫進去了
          if (code !== 'permission-denied') return { ok: false, why: 'net' };
          if (got) continue;                                                     // 這格被別台用掉了：換下一格
          return { ok: false, why: leftToday() === 0 ? 'full' : 'denied' };
        }
      }
      return { ok: false, why: 'denied' };
    } finally { sending = false; }
  }

  // ---- GM 來信 ----
  let mails = null, mailUid = null, unread = 0, unreadUid = null, pollNext = 0, polling = false;
  async function loadMail() {
    const u = Cloud.user;
    if (!u) throw Object.assign(new Error('還沒登入'), { code: 'no-user' });
    const L = await Cloud.fb.mail(C.mailN);
    if (Cloud.user !== u) return mails;
    mails = (L || []).filter(x => x && typeof x.id === 'string').sort((a, b) => (b.at || 0) - (a.at || 0));
    mailUid = u.uid;
    unread = mails.filter(x => x.seen === false).length; unreadUid = u.uid;
    pollNext = Date.now() + C.mailPollMin * 60000;
    return mails;
  }
  const mailOk = () => !!(mails && Cloud.user && mailUid === Cloud.user.uid);
  async function seen(id) {
    const m = mailOk() && mails.find(x => x.id === id);
    if (!m || m.seen !== false) return;
    m.seen = true;
    unread = Math.max(0, unread - 1);
    try { await Cloud.fb.seen(id); } catch (e) { /* 標不成功沒關係：下次打開又是未讀，不影響內容 */ }
  }
  const unreadN = () => (Cloud.user && unreadUid === Cloud.user.uid ? unread : 0);
  // 查有沒有新信：比對完雲端之後才查；被規則拒絕（規則還沒發布）1 小時後再試、其他失敗 2 分鐘後
  async function poll(force) {
    const u = typeof Cloud !== 'undefined' ? Cloud.user : null;
    if (polling || !u || typeof Sync === 'undefined' || !Sync.reconciled || Gate.halted || Tab.idle || (!force && (document.hidden || Date.now() < pollNext))) return;
    polling = true;
    try {
      const n = await Cloud.fb.unread();
      if (Cloud.user !== u) return;
      unread = n; unreadUid = u.uid;
      pollNext = Date.now() + C.mailPollMin * 60000;
    } catch (e) {
      pollNext = Date.now() + (e && e.code === 'permission-denied' ? 3600000 : 2 * 60000);
    } finally { polling = false; }
  }
  // 換帳號：清掉上一個人的
  function reset() { mine = null; mails = null; unread = 0; unreadUid = null; mineUid = null; mailUid = null; pollNext = 0; }

  return { KIND, chars, textOk, device, screen, gid, ver, docOf, shrink, shrinkFile, loadMine, usedToday, leftToday, nextSlot, send, loadMail, seen, poll, unreadN, reset,
    get mine() { return mineOk() ? mine : null; }, get mails() { return mailOk() ? mails : null; }, get mineErr() { return mineErr; }, set mineErr(v) { mineErr = v; } };
})();

// ================= 畫面（美術規範 22-7）=================
const FbUI = (() => {
  const C = CONFIG_FB;
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const NEW_KEY = 'pokerclub_fb_new_seen';   // 「回報問題」那一列的「新」小牌：打開過一次就不再顯示（只存這台）
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } };

  // 點陣小圖（自動補 1px 深色外框；同設計稿 mockup-gm.html）
  const PEN = ['......rr', '.....rrr', '....yyr.', '...yyy..', '..yyy...', '.yyy....', 'ww......', 'w.......'];
  const PENP = { r: '#E04A3A', y: '#FFC23D', w: '#FFF1D6' };
  const CROWN = ['w....y....w', 'yw..yyy..wy', 'yy.yyyyy.yy', 'yyyyyyyyyyy', 'yyryyyyybyy', 'yyyyyyyyyyy', 'ddddddddddd'];
  const CROWNP = { y: '#FFC23D', w: '#FFE08A', d: '#D98A1E', r: '#E04A3A', b: '#3D7BE0' };
  const ENVL = ['cccccccccccc', 'dcccccccccdc', 'cdccccccccdc', 'ccdccccccdcc', 'cccddrrddccc', 'ccccdrrdcccc', 'cccccddccccc', 'cccccccccccc'];
  const ENVLP = { c: '#FFF1D6', d: '#B39270', r: '#D9483A' };
  const urlCache = {};
  function pix(name, map, pal, sc) {
    const key = name + sc;
    if (!urlCache[key]) {
      const h = map.length, w = map[0].length, c = document.createElement('canvas');
      c.width = w + 2; c.height = h + 2;
      const g = c.getContext('2d'), at = (x, y) => y >= 0 && y < h && x >= 0 && x < w && map[y][x] !== '.';
      g.fillStyle = '#160D08';
      for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) g.fillRect(x + 1, y + 1, 1, 1);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = map[y][x]; if (k !== '.') { g.fillStyle = pal[k]; g.fillRect(x + 1, y + 1, 1, 1); } }
      urlCache[key] = { url: c.toDataURL(), w: (w + 2) * sc, h: (h + 2) * sc };
    }
    const u = urlCache[key];
    return `<img class="pxi" alt="" src="${u.url}" width="${u.w}" height="${u.h}">`;
  }
  const pen = sc => pix('pen', PEN, PENP, sc), crown = sc => pix('crown', CROWN, CROWNP, sc), envl = sc => pix('envl', ENVL, ENVLP, sc);
  const p2 = x => String(x).padStart(2, '0');
  function whenTxt(ms) {
    if (!(ms > 0)) return '';
    const d = new Date(ms), n = new Date();
    if (d.toDateString() === n.toDateString()) return '今天 ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  // 玩家看到的狀態：已收到（藍）／處理中（橘）／已處理（綠）；不處理顯示「已看過」（灰），不說「已處理」騙他
  const ST = { new: ['已收到', 'a'], read: ['已收到', 'a'], doing: ['處理中', 'b'], done: ['已處理', 'c'], wont: ['已看過', 'd'] };

  // ---- 設定分頁的停權通知、老闆的公告、GM 來信、回報問題（js/ui.js renderSettings 每 0.2 秒呼叫；內容沒變就不重畫）----
  const banned = () => (typeof Live !== 'undefined' ? Live.banned() : null);
  const kindsNow = () => (banned() ? [C.appeal] : C.kinds);
  // T9 停權中：設定頁最上面一列紅色（點開停權說明）
  function banHtml() {
    const ban = banned();
    return ban ? `<button class="up px p4row ban-row" data-act="banInfo" data-row="ban"><div class="ic px ban-ic">!</div>
        <div class="up-mid"><div class="nm">帳號停權中</div><div class="ef">到期：${esc(Live.untilTxt(ban))}・點這裡看原因、申訴</div></div><span class="go">›</span></button>` : '';
  }
  function rowsHtml() {
    const n = FB.unreadN(), isNew = lsGet(NEW_KEY) !== '1', ban = banned(), live = typeof Live !== 'undefined' ? Live.active() : null;
    // T8 線上公告：一列（點開看全文）
    const liveRow = live ? `<button class="up px p4row live-row" data-act="liveOpen" data-row="live"><div class="ic px">${envl(2)}</div>
        <div class="up-mid"><div class="nm">老闆的公告${liveUnseen() ? '<em class="fb-new">新</em>' : ''}</div><div class="ef">${esc(live.t || live.body.slice(0, 30))}</div></div><span class="go">›</span></button>` : '';
    return liveRow + `<button class="up px p4row fb-row" data-act="mailOpen" data-row="gmmail"><div class="ic px fb-ic">${crown(2)}${n ? `<span class="fb-cnt num">${n > 99 ? '99+' : n}</span>` : ''}</div>
        <div class="up-mid"><div class="nm">GM 來信</div><div class="ef">老闆的回覆、通知都寄到這裡${n ? `・<span class="fb-unread">${n} 封未讀</span>` : ''}</div></div><span class="go">›</span></button>
      <button class="up px p4row fb-row${isNew ? ' new' : ''}" data-act="fbOpen" data-row="feedback"><div class="ic px">${pen(3)}</div>
        <div class="up-mid"><div class="nm">${ban ? '停權申訴・給老闆的話' : '回報問題・給老闆的話'}${isNew ? '<em class="fb-new">新</em>' : ''}</div><div class="ef">${ban ? '停權中只能送申訴，老闆會回覆到 GM 來信' : '遇到 bug、有建議都可以跟老闆說'}</div></div><span class="go">›</span></button>`;
  }
  function updateSettings(banEl, el) {
    [[banEl, banHtml()], [el, rowsHtml()]].forEach(([e, html]) => { if (e && e._html !== html) { e.innerHTML = html; e._html = html; } });
  }
  function onAct(act) {
    if (act === 'fbOpen') { open('form'); return true; }
    if (act === 'mailOpen') { open('mail'); return true; }
    if (act === 'banInfo') { if (typeof LiveUI !== 'undefined') LiveUI.showBan(); return true; }
    if (act === 'liveOpen') { if (typeof LiveUI !== 'undefined') LiveUI.showNews(); return true; }
    return false;
  }
  // 底部「設定」的點：紅＝有未讀信、沒看過的公告（老闆的公告、更新公告）、停權中；
  // 橘＝有進度了還沒綁定 Google（打開過設定就消失，js/ui.js bindDot）。兩種都有就只放紅的
  const liveUnseen = () => typeof LiveUI !== 'undefined' && LiveUI.unseen();
  function navDot() {
    const tab = $('.tab[data-tab="settings"]');
    if (!tab) return;
    let d = tab.querySelector('.dotnew.fb-dot');
    if (!d) { d = document.createElement('i'); d.className = 'dotnew fb-dot hidden'; tab.appendChild(d); }
    const red = FB.unreadN() > 0 || !!banned() || liveUnseen() || UI.newsUnseen(), want = red || UI.bindDot();
    d.classList.toggle('warn', want && !red);
    if (d.classList.contains('hidden') === want) d.classList.toggle('hidden', !want);
  }

  // ---- 整頁面板（蓋住整個畫面；右上 × 關掉回到設定分頁）----
  let page = null, view = null, tab = 'mail', letterId = null;
  const form = { kind: null, text: '', img: null, err: '' };
  function el() {
    if (page && document.body.contains(page)) return page;
    page = document.createElement('div');
    page.className = 'fbp hidden'; page.id = 'fbPage';
    page.addEventListener('click', onClick);
    page.addEventListener('input', onInput);
    page.addEventListener('change', onChange);
    ($('#app') || document.body).appendChild(page);
    return page;
  }
  const isOpen = () => !!(page && !page.classList.contains('hidden'));
  function open(v) {
    if (UI.hideHint) UI.hideHint();
    el().classList.remove('hidden');
    if (v === 'form') { lsSet(NEW_KEY, '1'); form.err = ''; if (!kindsNow().some(x => x.k === form.kind)) form.kind = banned() ? 'appeal' : null; }
    if (v === 'mail') { tab = 'mail'; letterId = null; }
    show(v);
    if (v === 'mail' && !loadingMail) fetchMail();   // 打開 GM 來信一定重讀（有新信才看得到）；其他時候每 30 分鐘只查未讀數
  }
  function close() { if (page) { page.classList.add('hidden'); page.innerHTML = ''; } view = null; }
  const head = (icon, title, sub, back) => `<div class="fbp-head"><div class="ph-row">${back ? '<button class="back px" data-fb="back" aria-label="回上一頁">‹</button>' : ''}<div class="hic px">${icon}</div>
    <div class="fbp-tt"><h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div><button class="x px" data-fb="close" aria-label="關閉">×</button></div></div>`;
  function show(v) {
    view = v;
    const p = el();
    if (v === 'form') { p.innerHTML = head(pen(3), banned() ? '停權申訴' : '回報問題', banned() ? '停權中只能送申訴，老闆會親自看' : '老闆會親自看每一則') + `<div class="fbp-body" id="fbBody">${formHtml()}</div>`; afterForm(); loadForLimit(); }
    else if (v === 'mail') { p.innerHTML = head(crown(2), 'GM 來信', '老闆寄給你的信') + `<div class="fbp-body" id="fbBody"></div>`; renderMail(); }
    p.scrollTop = 0;
  }

  // ---- 回報畫面 ----
  function formHtml() {
    const s = Game.S, g = FB.gid();
    return `<div class="glab">類別</div>
      ${banned() ? `<div class="fb-tip ban-tip" id="fbBanTip">你的帳號停權中（原因：${esc(banned().why || '沒有寫')}），只能送「停權申訴」。說說你覺得哪裡停錯了。</div>` : ''}
      <div class="fb-cats">${kindsNow().map(x => `<button class="fb-cat px${form.kind === x.k ? ' on' : ''}" data-fb="kind" data-k="${x.k}"><i style="background:${x.color}"></i>${esc(x.name)}</button>`).join('')}</div>
      <div class="glab">想說的話<span class="num" id="fbCount"></span></div>
      <textarea class="fb-ta" id="fbText" maxlength="${C.textMax}" placeholder="發生了什麼事、在哪個畫面、大概幾點…（至少 ${C.textMin} 個字）"></textarea>
      <div class="fb-tip hidden" id="fbBad">這段話裡有不雅的字，老闆一樣收得到；檢舉別人時照實寫沒關係。</div>
      <div class="glab">截圖<span>選填・1 張</span></div>
      <div class="fb-shot" id="fbShot"></div>
      <input type="file" accept="image/*" id="fbFile" class="hidden">
      <div class="glab">會一起附上</div>
      <div class="fb-attach">遊戲版本 <b>${esc(FB.ver())}</b>・遊戲 ID <b>${g ? esc(g) : (Cloud.user && Cloud.user.isAnonymous ? '訪客（沒有）' : '還沒有')}</b><br>
        裝置 <b>${esc(FB.device())}</b><br>目前畫面 <b>${esc(FB.screen())}</b><br><span class="mut">不會附上你的存檔內容。</span></div>
      <div class="fb-lim" id="fbLim"></div>
      <div class="note warn fb-err hidden" id="fbErr"></div>
      <button class="btn px fb-send" id="fbSend" data-fb="send"></button>`;
  }
  function afterForm() {
    const ta = $('#fbText');
    if (ta) ta.value = form.text;
    paintShot(); paintState();
  }
  let shrinking = false;
  function paintShot() {
    const b = $('#fbShot');
    if (!b) return;
    if (form.img) b.innerHTML = `<div class="fb-thumb"><img alt="截圖預覽" src="${form.img.url}"><button class="fb-del" data-fb="unshot" aria-label="移除截圖">×</button></div>
      <div class="fb-shot-r"><button class="btn btn-ghost px" data-fb="pick">換一張</button><div class="mut">已縮小（${form.img.kb} KB）</div></div>`;
    else b.innerHTML = `<button class="btn btn-ghost px fb-pick" data-fb="pick"${shrinking ? ' disabled' : ''}>${shrinking ? '縮小中…' : '選一張截圖'}</button><div class="mut fb-shot-n">會自動縮小再送出</div>`;
  }
  // 字數、按鈕、今天還能送幾則（打字時只改這幾個，不重畫整頁）
  function paintState() {
    if (view !== 'form') return;
    const t = form.text.trim(), n = FB.chars(t), ok = FB.textOk(t), left = FB.leftToday();
    const cnt = $('#fbCount');
    if (cnt) { cnt.textContent = n + ' / ' + C.textMax; cnt.classList.toggle('bad', n < C.textMin); }
    const bad = $('#fbBad');
    if (bad) bad.classList.toggle('hidden', !(t && typeof Names !== 'undefined' && Names.isBad(t)));
    const lim = $('#fbLim');
    if (lim) lim.innerHTML = left == null ? (FB.mineErr ? '<span class="mut">連上網路後才能送</span>' : '<span class="mut">讀取中…</span>')
      : `今天還能送 <b class="${left ? '' : 'zero'}">${left}</b> 則（每天 ${C.perDay} 則）`;
    const btn = $('#fbSend');
    if (!btn) return;
    let cls, html, off = true;
    if (left === 0) { cls = 'btn btn-off btn-col px fb-send'; html = `<span>今天已送 ${C.perDay} 則</span><small>明天再來</small>`; }
    else if (busy) { cls = 'btn btn-off px fb-send'; html = '送出中…'; }
    else if (!Cloud.user || !Sync.reconciled || left == null) { cls = 'btn btn-off btn-col px fb-send'; html = '<span>送出給老闆</span><small>連上網路後才能送</small>'; }
    else if (!form.kind) { cls = 'btn btn-off btn-col px fb-send'; html = '<span>送出給老闆</span><small>先選一個類別</small>'; }
    else if (!ok) { cls = 'btn btn-off btn-col px fb-send'; html = `<span>送出給老闆</span><small>至少寫 ${C.textMin} 個字</small>`; }
    else { cls = 'btn btn-felt px fb-send'; html = '送出給老闆'; off = false; }
    if (btn.className !== cls) btn.className = cls;
    if (btn._html !== html) { btn.innerHTML = html; btn._html = html; }
    btn.disabled = off;
    const er = $('#fbErr');
    if (er) { er.textContent = form.err; er.classList.toggle('hidden', !form.err); }
  }
  async function loadForLimit() {
    if (FB.mine) { paintState(); return; }
    try { await FB.loadMine(false); FB.mineErr = ''; } catch (e) { FB.mineErr = (e && e.code) || 'err'; }
    paintState();
  }
  let busy = false;
  const WHY = { full: '今天已經送了 ' + C.perDay + ' 則，明天（早上 5:00 換日）再來。', denied: '送不出去：伺服器拒絕了（可能是停權中，或回報功能還沒開放）。',
    net: '連不上伺服器，等一下再按一次。', nouser: '還沒連上雲端，等一下再送。', bad: '先選類別、寫至少 ' + C.textMin + ' 個字。', busy: '' };
  async function doSend() {
    if (busy) return;
    busy = true; form.err = ''; paintState();
    const r = await FB.send(form.kind, form.text, form.img ? form.img.url : null);
    busy = false;
    if (r.ok) { form.kind = null; form.text = ''; form.img = null; if (view === 'form') { page.querySelectorAll('.fb-cat').forEach(x => x.classList.remove('on')); afterForm(); } showDone(); return; }
    form.err = WHY[r.why] || WHY.net;
    paintState();
  }
  function showDone() {
    if (view !== 'form' || !page) return;
    const box = document.createElement('div');
    box.className = 'fb-done'; box.id = 'fbDone';
    box.innerHTML = `<div class="fb-dbox px"><div class="ribbon px">送出了！</div><div class="fb-env">${envl(4)}</div>
      <p>謝謝你！老闆會看每一則回報。<br>回覆會寄到 <b>設定 › GM 來信</b>。</p>
      <button class="btn btn-gold px" data-fb="toMine">看我的回報</button><button class="btn btn-ghost px" data-fb="close">回到遊戲</button></div>`;
    page.appendChild(box);
  }

  // ---- GM 來信／我的回報 ----
  let mailErr = '', mineErr2 = '', loadingMail = false, loadingMine = false;
  function tabsHtml() {
    const n = FB.unreadN();
    return `<div class="fb-tabs"><button class="px${tab === 'mail' ? ' on' : ''}" data-fb="tab" data-t="mail">GM 來信${n ? ` <b class="n num">${n}</b>` : ''}</button>
      <button class="px${tab === 'mine' ? ' on' : ''}" data-fb="tab" data-t="mine">我的回報</button></div>`;
  }
  function renderMail() {
    const body = $('#fbBody');
    if (!body || view !== 'mail') return;
    if (letterId) { body.innerHTML = letterHtml(); return; }
    let list = '';
    if (tab === 'mail') {
      const L = FB.mails;
      if (!L) list = mailErr ? `<div class="fb-empty">${esc(mailErr)}</div>` : '<div class="fb-empty">讀取中…</div>';
      else if (!L.length) list = '<div class="fb-empty">還沒有信。老闆回覆你的回報、或有通知時，會寄到這裡。</div>';
      else list = L.map(m => `<button class="fb-mail px${m.seen === false ? '' : ' read'}" data-fb="letter" data-id="${esc(m.id)}"><div class="gmic">${crown(2)}</div>
        <div class="fb-mt"><div class="t1">${esc(String(m.t || '老闆的信').slice(0, 60))}</div><div class="t2">老闆・${esc(whenTxt(m.at))}</div></div>${m.seen === false ? '<i class="ud"></i>' : ''}</button>`).join('')
        + '<div class="fb-foot">讀過的信會變暗</div>';
      if (!L && !mailErr && !loadingMail) fetchMail();
    } else {
      const L = FB.mine;
      if (!L) list = mineErr2 ? `<div class="fb-empty">${esc(mineErr2)}</div>` : '<div class="fb-empty">讀取中…</div>';
      else if (!L.length) list = '<div class="fb-empty">最近 ' + C.mineDays + ' 天沒有送過回報。<br><button class="btn btn-ghost px" data-fb="toForm" style="margin-top:12px">回報問題</button></div>';
      else list = L.map(mineCard).join('') + '<div class="fb-foot">只列最近 ' + C.mineDays + ' 天的回報；老闆回覆過的也會寄到「GM 來信」</div>';
      if (!L && !mineErr2 && !loadingMine) fetchMine();
    }
    body.innerHTML = tabsHtml() + `<div class="fb-list" id="fbList" data-tab="${tab}">${list}</div>`;
  }
  function mineCard(x) {
    const K = FB.KIND[x.kind] || { short: '其他', color: '#9B59D0' }, s = ST[x.st] || ST.new;
    return `<div class="fb-my px" data-id="${esc(x.id)}"><div class="r1"><span class="fb-tag" style="--c:${K.color}">${esc(K.short)}</span>${esc(whenTxt(x.at))}<span class="gst ${s[1]}">${s[0]}</span></div>
      <div class="tx">${esc(x.text)}</div>${x.reply ? `<div class="rp"><b>老闆回覆</b>　${esc(String(x.reply).slice(0, 2000))}</div>` : ''}</div>`;
  }
  function letterHtml() {
    const m = (FB.mails || []).find(x => x.id === letterId);
    if (!m) return '<div class="fb-empty">找不到這封信</div>';
    return `<div class="fb-letter" id="fbLetter"><div class="lh">${crown(2)}<b>${esc(String(m.t || '老闆的信').slice(0, 60))}</b><small>${esc(whenTxt(m.at))}</small></div>
      ${m.q ? `<div class="fb-q">${esc(String(m.q).slice(0, 200))}</div>` : ''}<div class="lb">${esc(String(m.body || '').slice(0, 3000))}</div><div class="sig">— 撲克俱樂部 老闆</div></div>`;
  }
  const errTxt = e => (e && e.code === 'permission-denied' ? '現在讀不到（功能可能還沒開放），晚點再看看。' : '連不上伺服器，晚點再看看。');
  async function fetchMail() {
    if (loadingMail) return;
    loadingMail = true; mailErr = '';
    try { await FB.loadMail(); } catch (e) { mailErr = errTxt(e); }
    loadingMail = false;
    renderMail();
  }
  async function fetchMine() {
    if (loadingMine) return;
    loadingMine = true; mineErr2 = '';
    try { await FB.loadMine(false); } catch (e) { mineErr2 = errTxt(e); }
    loadingMine = false;
    renderMail();
  }
  function openLetter(id) {
    letterId = id;
    show('mail');
    const p = el(), h = p.querySelector('.fbp-head');
    if (h) h.outerHTML = head(crown(2), 'GM 來信', '', true);
    FB.seen(id);
  }

  // ---- 點擊、打字、選檔 ----
  function onClick(e) {
    const b = e.target.closest('[data-fb]');
    if (!b || b.disabled) return;
    const a = b.dataset.fb;
    if (a === 'close') { close(); return; }
    if (a === 'back') { letterId = null; show('mail'); return; }
    if (a === 'kind') { form.kind = b.dataset.k; page.querySelectorAll('.fb-cat').forEach(x => x.classList.toggle('on', x === b)); paintState(); return; }
    if (a === 'pick') { const f = $('#fbFile'); if (f) { f.value = ''; f.click(); } return; }
    if (a === 'unshot') { form.img = null; paintShot(); return; }
    if (a === 'send') { doSend(); return; }
    if (a === 'toMine') { tab = 'mine'; letterId = null; show('mail'); return; }
    if (a === 'toForm') { open('form'); return; }
    if (a === 'tab') { tab = b.dataset.t === 'mine' ? 'mine' : 'mail'; if (tab === 'mail' && FB.mails && !loadingMail) fetchMail(); renderMail(); return; }
    if (a === 'letter') { openLetter(b.dataset.id); }
  }
  function onInput(e) {
    if (e.target && e.target.id === 'fbText') { form.text = String(e.target.value || '').slice(0, C.textMax); form.err = ''; paintState(); }
  }
  async function onChange(e) {
    if (!e.target || e.target.id !== 'fbFile') return;
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    shrinking = true; paintShot();
    let r = null;
    try { r = await FB.shrinkFile(f); } catch (er) { r = null; }
    shrinking = false;
    if (r) { form.img = r; form.err = ''; } else form.err = '這張圖讀不出來，換一張試試。';
    paintShot(); paintState();
  }

  function init() {
    // 點底部分頁、或面板外的遮罩 → 整頁也關掉
    document.addEventListener('click', e => { if (isOpen() && e.target.closest && (e.target.closest('.nav') || e.target.id === 'scrim')) close(); }, true);
    setInterval(() => {
      try {
        FB.poll(false);
        if (typeof Live !== 'undefined') Live.poll(false);   // T8 公告、T9 停權：跟 GM 來信同一圈（開遊戲 1 次，之後每 30 分鐘）
        navDot();
        if (Cloud.user && FB._uid !== Cloud.user.uid) { if (FB._uid) { FB.reset(); if (typeof Live !== 'undefined') Live.reset(); } FB._uid = Cloud.user.uid; }   // 換帳號：清掉上一個人的
      } catch (e) { /* 忽略 */ }
    }, 1000);
  }
  if (typeof document !== 'undefined') init();
  return { updateSettings, onAct, open, close, navDot, get isOpen() { return isOpen(); }, get view() { return view; }, _form: form };
})();
