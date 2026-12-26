// T8 線上公告、T9 停權說明（docs/測試後台與存檔帶上架.md A1「公告」「停權」、A2 省讀寫；畫面：design/mockup-gm.html W14 的「遊戲裡長這樣」、docs/美術規範.md 22-4）
// 資料（規則見 firestore.rules 的 app/live、banned；只有 GM 後台能寫）：
//   app/live      { newsOn, newsT 標題, newsBody 內容, newsFrom/newsTo 上下架時間（可以沒有）, newsMode 'pop'（開遊戲跳一次）|'bar'（頂部跑馬燈）, newsAt }
//                 全部玩家共用一份；之後的「最低版本」等也放這份（GM 後台用合併寫入，不會蓋掉）
//   banned/{uid}  { until 到期, perm 永久, days, why 原因, at, liftAt? 解除時間 }：只有本人讀得到自己那份
// 省讀取（A2）：不開即時監聽。開遊戲比對完雲端後各讀 1 次（共 2 次讀取），之後每 30 分鐘併在 GM 來信的輪詢裡再讀一次（js/feedback.js 每秒那一圈）
// 看過：公告用「標題＋內容」算指紋存 localStorage（內容改了才再顯示；只改上下架時間不再跳）；停權說明用「停權時間＋到期」記
// 安全：公告內容、停權原因都是後台寫的字，一律 esc() 後才放進畫面
// T9 停權期間（照規格 A1）：不能上排行榜、踢館、加好友、好友互助、一般回報；照常單機玩、照常雲端存檔；可以送「停權申訴」（規則只放行這一種）
const Live = (() => {
  const C = CONFIG_LIVE;
  let news = null, ban = null, banUid = null, next = 0, busy = false, ver = 0, got = false;
  const srv = () => { const t = typeof Cloud !== 'undefined' && Cloud.serverEstimate ? Cloud.serverEstimate() : null; return t != null ? t : Date.now(); };
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  // 指紋（FNV-1a）：內容一樣＝看過了
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function cleanNews(d) {
    if (!d || typeof d !== 'object') return null;
    const t = typeof d.newsT === 'string' ? d.newsT.slice(0, C.titleMax) : '', body = typeof d.newsBody === 'string' ? d.newsBody.slice(0, C.bodyMax) : '';
    if (!t && !body) return null;
    return { on: d.newsOn === true, t, body, from: num(d.newsFrom), to: num(d.newsTo), mode: d.newsMode === 'bar' ? 'bar' : 'pop', at: num(d.newsAt) };
  }
  function cleanBan(d) {
    if (!d || typeof d !== 'object' || num(d.until) == null) return null;
    return { until: d.until, perm: d.perm === true, why: typeof d.why === 'string' ? d.why.slice(0, 200) : '', at: num(d.at) || 0, days: num(d.days) };
  }
  // 現在要顯示的公告（開關打開、在上下架時間內）
  function active(now) {
    const n = news;
    if (!n || !n.on) return null;
    now = now == null ? srv() : now;
    if (n.from != null && now < n.from) return null;
    if (n.to != null && now >= n.to) return null;
    return n;
  }
  const keyOf = n => (n ? hash(n.t + '\n' + n.body) : '');
  // 停權中（還沒到期、是目前登入的這個人）
  function banned(now) {
    if (!ban || typeof Cloud === 'undefined' || !Cloud.user || banUid !== Cloud.user.uid) return null;
    return ban.until > (now == null ? srv() : now) ? ban : null;
  }
  // 讀公告＋自己的停權：比對完雲端才讀；被規則拒絕（規則還沒發布）1 小時後再試、其他失敗 2 分鐘後
  async function poll(force) {
    const u = typeof Cloud !== 'undefined' ? Cloud.user : null;
    if (busy || !u || typeof Sync === 'undefined' || !Sync.reconciled || Gate.halted || Tab.idle || (!force && (document.hidden || Date.now() < next))) return;
    busy = true;
    try {
      const wrap = p => p.then(x => ({ ok: true, x }), e => ({ ok: false, e }));
      const [a, b] = await Promise.all([wrap(Cloud.live.get()), wrap(Cloud.live.ban())]);
      if (Cloud.user !== u) return;
      if (a.ok) news = cleanNews(a.x);
      if (b.ok) { ban = cleanBan(b.x); banUid = u.uid; }
      const bad = [a, b].find(x => !x.ok);
      next = Date.now() + (!bad ? C.pollMin * 60000 : bad.e && bad.e.code === 'permission-denied' ? 3600000 : 2 * 60000);
      if (a.ok || b.ok) { got = true; ver++; }
    } finally { busy = false; }
  }
  function reset() { ban = null; banUid = null; next = 0; ver++; }
  // 停權到什麼時候（白話）
  function untilTxt(b, now) {
    if (!b) return '';
    if (b.perm) return '永久（不會自動解除）';
    const d = new Date(b.until), p2 = x => String(x).padStart(2, '0');
    const left = Math.max(0, b.until - (now == null ? srv() : now)), dd = Math.floor(left / 86400000), hh = Math.floor(left % 86400000 / 3600000), mm = Math.ceil(left % 3600000 / 60000);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + '（還有 ' + (dd ? dd + ' 天 ' + hh + ' 小時' : hh ? hh + ' 小時' : Math.max(1, mm) + ' 分鐘') + '）';
  }
  return { poll, reset, active, banned, keyOf, untilTxt, hash, cleanNews, cleanBan,
    get ver() { return ver; }, get got() { return got; }, get news() { return news; },
    _set(n, b) { news = n === undefined ? news : n; if (b !== undefined) { ban = b; banUid = Cloud.user ? Cloud.user.uid : null; } ver++; } };   // 測試用
})();

// ================= 畫面：公告彈窗／頂部條、停權說明 =================
const LiveUI = (() => {
  const C = CONFIG_LIVE;
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } };
  const banKey = b => (b ? b.at + '_' + b.until : '');
  let showing = null;   // 'news'｜'ban'：現在 #modal 是我們開的
  const p2 = x => String(x).padStart(2, '0');
  const md = ms => { const d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };

  function open(html, cls) {
    if (UI.hideHint) UI.hideHint();
    const m = $('#modal');
    m.classList.remove('mgl', 'fix-modal');
    m.innerHTML = html;
    m.classList.add('live-modal');
    if (cls) m.dataset.live = cls;
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
  }
  function close() {
    const m = $('#modal');
    m.classList.add('hidden'); m.classList.remove('live-modal'); delete m.dataset.live;
    $('#modalScrim').classList.add('hidden');
    showing = null;
  }
  const mine = () => { const m = $('#modal'); return !!(showing && m && !m.classList.contains('hidden') && m.querySelector('[data-live]')); };

  // ---- 公告 ----
  function showNews() {
    const n = Live.active();
    if (!n) return false;
    const span = n.from || n.to ? `<div class="live-d">${n.from ? esc(md(n.from)) : ''}${n.to ? ' ～ ' + esc(md(n.to)) : ' 起'}</div>` : '';
    open(`<div class="ribbon px live-rb">老闆的公告</div>
      <div class="live-box px" id="liveBox">${n.t ? `<div class="live-t">${esc(n.t)}</div>` : ''}<div class="live-b">${esc(n.body).replace(/\n/g, '<br>')}</div>${span}</div>
      <button class="btn btn-gold px" data-live="newsOk">知道了</button>`, 'news');
    showing = 'news';
    return true;
  }
  const newsSeen = n => lsGet(C.seenKey) === Live.keyOf(n);
  function markNews() { const n = Live.active(); if (n) lsSet(C.seenKey, Live.keyOf(n)); paintBar(); }

  // 頂部跑馬燈（設計稿 W14「遊戲裡長這樣」）：點文字看全文、× 收起（記成看過）
  let barEl = null, barKey = '';
  function paintBar() {
    const n = Live.active(), want = n && n.mode === 'bar' && !newsSeen(n) && !(typeof Gate !== 'undefined' && Gate.halted);
    const key = want ? Live.keyOf(n) : '';
    if (key === barKey) return;
    barKey = key;
    if (!want) { if (barEl) barEl.classList.add('hidden'); return; }
    if (!barEl) {
      barEl = document.createElement('div');
      barEl.className = 'live-bar px'; barEl.id = 'liveBar';
      barEl.addEventListener('click', e => { if (e.target.closest('[data-live="barX"]')) { markNews(); return; } showNews(); });
      ($('#app') || document.body).appendChild(barEl);
    }
    barEl.innerHTML = `<b>公告</b><span class="lt">${esc(n.t)}${n.t && n.body ? '・' : ''}${esc(n.body.replace(/\s+/g, ' '))}</span><button class="lx" data-live="barX" aria-label="收起公告">×</button>`;
    barEl.classList.remove('hidden');
  }

  // ---- 停權說明 ----
  function showBan() {
    const b = Live.banned();
    if (!b) return false;
    open(`<div class="ribbon red px">帳號停權中</div>
      <div class="ban-box px" id="banBox">
        <div class="ban-l"><span>原因</span><b id="banWhy">${esc(b.why || '（老闆沒有寫原因）')}</b></div>
        <div class="ban-l"><span>到期</span><b id="banUntil">${esc(Live.untilTxt(b))}</b></div>
      </div>
      <div class="ban-what">停權期間<b>不能</b>：上排行榜、踢館、加好友、好友互助、送一般回報。<br>你的店<b>照常營業</b>，可以自己玩，進度照常存到雲端。</div>
      <div class="ban-ap">覺得停錯了？按「我要申訴」寫給老闆（一天最多 ${CONFIG_FB.perDay} 則），老闆的回覆會寄到「設定 › GM 來信」。</div>
      <div class="two"><button class="btn btn-ghost px" data-live="banOk">知道了</button><button class="btn btn-gold px" data-live="appeal">我要申訴</button></div>`, 'ban');
    showing = 'ban';
    return true;
  }
  const markBan = () => { const b = Live.banned(); if (b) lsSet(C.banSeenKey, banKey(b)); };

  function onClick(e) {
    const b = e.target.closest('#modal [data-live]');
    if (!b || !showing) return;
    const a = b.dataset.live;
    if (a === 'newsOk') { markNews(); close(); }
    else if (a === 'banOk') { markBan(); close(); }
    else if (a === 'appeal') { markBan(); close(); if (typeof FbUI !== 'undefined') FbUI.open('form'); }
  }

  // 每秒：自動跳的時機（同 js/fix.js：彈窗沒被別的佔用、雲端比對結算完、升段慶祝沒在跑）
  // 新手提示顯示中公告讓路；但同一則提示掛超過 hintHoldMs 還沒關，就不再等（免得公告永遠出不來）
  let hintSeen = '', hintSince = 0;
  function hintHolds() {
    const id = UI.hintId || '';
    if (id !== hintSeen) { hintSeen = id; hintSince = Date.now(); }
    return !!id && Date.now() - hintSince < 10000;
  }
  function tick() {
    if (showing && !mine()) showing = null;   // 被別的彈窗蓋掉了：沒按「知道了」不算看過，之後再跳
    paintBar();
    if (barEl) barEl.classList.toggle('hint-hide', typeof UI !== 'undefined' && hintHolds());   // 新手提示顯示中：跑馬燈先躲起來（不互蓋）
    if (showing || typeof UI === 'undefined' || UI.modalOpen() || UI.newsOpen) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;
    if (typeof FbUI !== 'undefined' && FbUI.isOpen) return;
    if (Gate.halted || Tab.idle || !Sync.reconciled || !Sync.status().settled) return;
    if (!$('#bindCard') || !$('#bindCard').classList.contains('hidden')) return;
    const b = Live.banned();
    if (b && lsGet(C.banSeenKey) !== banKey(b)) { showBan(); return; }
    const n = Live.active();
    if (n && n.mode === 'pop' && !newsSeen(n) && !hintHolds()) showNews();   // 新手提示正在顯示：一般公告讓路（提示關掉或提示間的空檔再出）；停權說明不讓
  }
  function init() {
    document.addEventListener('click', onClick);
    setInterval(() => { try { tick(); } catch (e) { /* 忽略 */ } }, 1000);
  }
  if (typeof document !== 'undefined') init();
  // 被擋下時的一句話（排行榜、好友、互助、踢館的提示用）
  const BLOCK_TXT = '停權中，不能使用這個功能（設定分頁可以看原因、申訴）';
  const unseen = () => { const n = Live.active(); return !!n && !newsSeen(n); };   // 設定紅點、設定頁「新」標
  return { showNews, showBan, close, tick, paintBar, unseen, BLOCK_TXT, get showing() { return showing; } };
})();
