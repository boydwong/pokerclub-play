// 錯誤紀錄（P13j）：在這台裝置記住最近 10 筆程式錯誤，之後要查問題時看得到。只存本機，不上傳。
// - 要最先載入（index.html 第一支），後面的檔出錯才接得到
// - 每筆 { m 內容, v 公告版本, n 出現幾次, a 第一次時間, t 最後一次時間 }；同樣的錯誤只加次數
// - 每格都出錯時（一秒 30 次）最快 2 秒才寫一次，不會把手機空間寫爆
// - 不記個人資料：Email、帳號代碼、登入權杖、網址參數都會先塗掉（clean）
const ErrLog = (() => {
  const KEY = 'pokerclub_errlog', MAX = 10, LEN = 300, GAP_MS = 2000;
  let list = read(), lastWrite = -1e9, timer = null;

  function read() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return (Array.isArray(a) ? a : []).filter(x => x && typeof x.m === 'string').slice(0, MAX);
    } catch (e) { return []; }
  }
  function write() {
    timer = null; lastWrite = performance.now();
    const v = ver();
    list.forEach(x => { if (!x.v) x.v = v; });      // 公告檔載入之前就出錯的：這時候才知道版本
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* 空間滿、被擋：只留在記憶體 */ }
  }
  function saveSoon() {
    if (timer) return;
    const wait = lastWrite + GAP_MS - performance.now();
    if (wait <= 0) write(); else timer = setTimeout(write, wait);
  }
  const ver = () => { try { return typeof CHANGELOG !== 'undefined' && CHANGELOG[0] ? String(CHANGELOG[0].id).slice(0, 20) : ''; } catch (e) { return ''; } };

  const MAXIN = 2000;                                 // 太長的先截短再塗（幾萬字的訊息整串塗會卡住畫面）
  // 截短：剛好切在英數字串中間的話，那半截也拿掉（半個信箱、半個權杖會認不出來）
  const cut = s => (s.length > MAXIN ? s.slice(0, MAXIN).replace(/[\w.@%+/-]+$/, '') + '…' : s);
  // JSON 讀不懂時，瀏覽器會把那段內容（可能是存檔裡的店名）寫進錯誤訊息 → 只留錯誤種類和位置
  function noJson(m) {
    if (!/JSON/.test(m) || !/valid JSON|JSON\.parse|JSON Parse error|(?:in|after) JSON at|JSON (?:input|data)/.test(m)) return m;
    const kind = /Unexpected (?:token|end|identifier|non-whitespace|number|string|character|EOF)|Unterminated string|Expected|Bad (?:control|escaped|Unicode)|Unrecognized token/i.exec(m);
    const pos = /position (\d+)/.exec(m) || /line \d+ column (\d+)/.exec(m), at = / @[\w-]+\.(?:js|html):\d+$/.exec(m);
    return 'JSON 讀不懂（' + (kind ? kind[0] : '格式不對') + (pos ? '，第 ' + pos[1] + ' 個字' : '') + '）' + (at ? at[0] : '');
  }
  // 塗掉個人資料。寧可多塗：太長的英數字串一律當成帳號代碼或權杖
  function clean(s) {
    return cut(String(s))
      .replace(/\b[a-z][a-z-]*:\/\/[^\s"'<>)]+/gi, u => { const m = /([^/?#]+\.(?:js|html))(?:[?#][^\s]*?)?((?::\d+){0,2})$/i.exec(u); return m ? m[1] + m[2] : '[網址]'; })   // 網址只留檔名和行號
      .replace(/[^\s"'<>()=:,;]+(?:@|%40)[^\s"'<>(),;]+/gi, '[信箱]')
      .replace(/\b(token|secret|password|passwd|authorization|api_?key|uid|email)\b["']?\s*[=:]\s*["']?(?:bearer\s+)?[^\s"',;&})]+/gi, '$1=[塗掉]')
      .replace(/\bbearer\s+\S+/gi, '[塗掉]')
      .replace(/\bmock_\w+/g, '[帳號]')
      .replace(/[\w-]{16,}/g, w => (w.length >= 24 || /\d/.test(w)) && !/^[a-z]+(-[a-z]+)+$/.test(w) ? '[代碼]' : w)   // 像 permission-denied 這種錯誤代號留著
      .replace(/\d{8,}/g, '[數字]')
      .replace(/\s+/g, ' ').trim().slice(0, LEN);
  }
  // 錯誤物件 → 一行字：代號、訊息、出錯的檔名和行號
  function textOf(e) {
    if (e == null) return '（沒有內容）';
    if (typeof e !== 'object') return cut(noJson(String(e)));
    // 出錯的位置從 stack 找；stack 開頭會重複一次訊息，先跳過（訊息可能很長）
    const msg = String(e.message || ''), st = String(e.stack || ''), i = msg ? st.indexOf(msg) : -1;
    const at = /([\w-]+\.js)(?:\?[^\s:)]*)?(:\d+(?::\d+)?)/.exec(st.slice(i < 0 ? 0 : i + msg.length).slice(0, MAXIN));
    const code = typeof e.code === 'string' ? '[' + e.code + '] ' : '';
    return code + (e.name && e.name !== 'Error' ? e.name + ': ' : '') + (cut(noJson(msg)) || '（沒有訊息）') + (at ? ' @' + at[1] + at[2] : '');
  }
  const keyOf = m => m.replace(/\d+/g, '#');          // 只差數字的當成同一種

  function add(kind, e) {
    try {
      const m = clean(kind + '：' + textOf(e)), now = Date.now(), k = keyOf(m);
      const old = list.find(x => keyOf(x.m) === k && (!x.v || x.v === ver() || !ver()));
      if (old) { old.n = (Number(old.n) || 1) + 1; old.t = now; list = [old].concat(list.filter(x => x !== old)); }
      else list = [{ m, v: ver(), n: 1, a: now, t: now }].concat(list).slice(0, MAX);
      saveSoon();
    } catch (e2) { /* 記錄錯誤本身不能再出錯 */ }
  }

  window.addEventListener('error', ev => {
    const t = ev.target;
    if (t && t !== window) {                          // 檔案載入失敗（圖片等其他東西不記）
      if (t.tagName === 'SCRIPT' || t.tagName === 'LINK') add('載入失敗', String(t.src || t.href || '').split(/[?#]/)[0].split('/').pop());
      return;
    }
    const where = ev.filename ? ' @' + String(ev.filename).split(/[?#]/)[0].split('/').pop() + ':' + ev.lineno : '';
    add('錯誤', ev.error && ev.error.stack ? ev.error : (ev.message || '不明') + where);
  }, true);
  window.addEventListener('unhandledrejection', ev => add('沒接住的錯誤', ev.reason));
  window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); write(); } });

  return { add, clean, textOf, list: () => list.map(x => Object.assign({}, x)), KEY };
})();
