// P7 畫面：牆上招牌、俱樂部改名小視窗、排行榜分頁（全服／好友、加好友）、參觀別人的俱樂部（唯讀）
// 照 design/mockup-social.html、docs/美術規範.md 第 13 節（招牌用選項 A）。
// 別人輸入的名字（店名、暱稱）一律用 textContent 放進畫面，不經過 innerHTML。

// ================= 小圖（從設計稿 DRAW 搬過來）=================
const SocialPx = (() => {
  const OUT = Px.OUT || '#160D08';
  Px.ICONS.rank = { p: { o: OUT, y: '#FFC23D', l: '#FFE08A', d: '#D98A1E', w: '#7A4A28' }, r: ['..oooooooooo..', 'ooolyyyyyydooo', 'oyolyyyyyydoyo', 'oyolyyyyyydoyo', '.oolyyyyyydoo.', '...olyyyydo...', '....oyyydo....', '.....oydo.....', '.....oydo.....', '....oyyydo....', '...oooooooo...', '...owwwwwwo...', '...oooooooo...', '..............'] };
  Px.ICONS.pen = { p: { o: OUT, r: '#E86AA0', y: '#FFC23D', c: '#E8CFA6', k: '#3A3A40' }, r: ['........ooo.', '.......orrro', '......oyyoro', '.....oyyyoo.', '....oyyyyo..', '...oyyyyo...', '..oyyyyo....', '.ocyyyo.....', '.occyo......', 'okcco.......', 'okoo........', 'oo..........'] };
  const MEDAL = ['.rrr....bbb.', '..rrr..bbb..', '...rr..bb...', '...oooooo...', '..ollllllo..', '.olmmmmmmdo.', 'olmmmmmmmmdo', 'olmmmmmmmmdo', 'olmmmmmmmmdo', '.ommmmmmmdo.', '..oddddddo..', '...oooooo...'];
  [{ m: '#FFC23D', l: '#FFE08A', d: '#D98A1E' }, { m: '#C8D0DC', l: '#F2F6FA', d: '#7A8494' }, { m: '#D08A48', l: '#F0B080', d: '#7A4A1E' }]
    .forEach((c, i) => { Px.ICONS['medal' + (i + 1)] = { p: Object.assign({ o: OUT, r: '#E04A3A', b: '#3D7BE0' }, c), r: MEDAL }; });
  const box = Px.box, fe = Px.fillEllipse;
  const DRAW = {
    copy: c => { box(c, 1, 1, 6, 7, '#B39270'); box(c, 5, 4, 6, 7, '#FFF1D6'); c.fillStyle = '#B39270'; c.fillRect(6, 6, 4, 1); c.fillRect(6, 8, 4, 1); },
    friend: c => { const p = (x, y, sh, hr) => { box(c, x + 1, y, 4, 4, '#F0B080'); c.fillStyle = hr; c.fillRect(x + 1, y, 4, 1); box(c, x, y + 5, 6, 4, sh); }; p(8, 2, '#3D7BE0', '#6B3A1E'); p(3, 4, '#2E9A62', '#2A1A12'); },
    globe: c => { fe(c, 8, 8, 7, 7, OUT); fe(c, 8, 8, 6, 6, '#3D7BE0'); c.fillStyle = '#4CAF50'; c.fillRect(5, 4, 3, 2); c.fillRect(4, 6, 4, 2); c.fillRect(9, 8, 3, 3); c.fillRect(6, 10, 2, 2); c.fillStyle = '#8FB4FF'; c.fillRect(5, 3, 1, 1); },
    offline: c => { [2, 4, 6, 8].forEach((h, i) => box(c, 1 + i * 3, 15 - h, 2, h, i < 1 ? '#B39270' : '#55331C')); c.fillStyle = OUT; for (let k = 0; k < 6; k++) { c.fillRect(9 + k, 1 + k, 2, 2); c.fillRect(14 - k, 1 + k, 2, 2); } c.fillStyle = '#FF5A47'; for (let k = 0; k < 5; k++) { c.fillRect(10 + k, 2 + k, 1, 1); c.fillRect(14 - k, 2 + k, 1, 1); } },
    // P11c 刪除好友的小垃圾桶（7×7，淡紅）
    trash: c => { c.fillStyle = '#C98A78'; c.fillRect(2, 0, 3, 1); c.fillRect(0, 1, 7, 1); c.fillRect(1, 2, 5, 5); c.fillStyle = '#5A2A1E'; c.fillRect(2, 3, 1, 3); c.fillRect(4, 3, 1, 3); },
    spin: c => { fe(c, 8, 8, 7, 7, OUT); fe(c, 8, 8, 6, 6, '#E04A3A'); c.fillStyle = '#FFF1D6'; c.fillRect(7, 2, 2, 2); c.fillRect(2, 7, 2, 2); c.fillRect(12, 7, 2, 2); c.fillStyle = '#FFC23D'; c.fillRect(7, 12, 2, 2); fe(c, 8, 8, 3, 3, '#B5352A'); c.fillStyle = '#FFF1D6'; c.fillRect(7, 7, 2, 2); },
  };
  function paint(root) {
    root.querySelectorAll('canvas[data-draw]').forEach(cv => { if (cv._p) return; const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); DRAW[cv.dataset.draw](c); cv._p = 1; });
    root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
    root.querySelectorAll('canvas[data-badge]').forEach(cv => { if (!cv._p) { Px.paintBadge(cv, Number(cv.dataset.badge)); cv._p = 1; } });
  }
  // 招牌（美術規範 13-2 選項 A）：墨綠底＋黃銅框＋四角鉚釘＋上方兩盞小燈；字用 HTML 疊上去
  function drawSign(c, x, y, w) {
    const h = 14, B = Px.PAL.brass;
    box(c, x, y, w, h, '#1E4A36'); c.fillStyle = B; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
    c.fillStyle = '#2E6A4E'; c.fillRect(x + 2, y + 2, w - 4, 1); c.fillStyle = '#163828'; c.fillRect(x + 2, y + h - 3, w - 4, 1);
    c.fillStyle = '#FFE08A'; [[x + 2, y + 2], [x + w - 3, y + 2], [x + 2, y + h - 3], [x + w - 3, y + h - 3]].forEach(([a, b]) => c.fillRect(a, b, 1, 1));
    [x + Math.round(w * .22), x + Math.round(w * .78)].forEach(lx => { c.fillStyle = OUT; c.fillRect(lx - 3, y - 2, 7, 3); c.fillStyle = B; c.fillRect(lx - 2, y - 2, 5, 2); c.fillStyle = '#FFF6C8'; c.fillRect(lx - 1, y + 1, 3, 1); });
  }
  // 招牌字大小：≤7 字 14px、8～10 字 12px、11 字以上 11px
  function signFont(el, name) {
    const L = [...name].length;
    const fs = L > 10 ? '11px' : L > 7 ? '12px' : '14px', ls = L > 10 ? '0px' : L > 7 ? '1px' : '2px';
    if (el.style.fontSize !== fs) el.style.fontSize = fs;
    if (el.style.letterSpacing !== ls) el.style.letterSpacing = ls;
  }
  return { paint, drawSign, signFont, DRAW };
})();

const SocialUI = (() => {
  const $ = sel => document.querySelector(sel);
  const st = () => Game.S;
  const H = CONFIG_CHARS.hints;
  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k] != null ? o[k] : m);
  // 建立元素：text 一律用 textContent
  function el(tag, cls, text, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
    return e;
  }
  const cvs = (kind, name, w, h, css) => { const c = el('canvas', 'pxicon', null, { width: w, height: h }); c.dataset[kind] = name; if (css) c.style.cssText = css; return c; };
  const tierName = lv => typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.fameTiers[Math.max(1, Math.min(CONFIG_P4.fameTiers.length, lv)) - 1].name : '';
  const fmtId = id => id ? id.slice(0, 4) + ' ' + id.slice(4) : '';
  const hhmm = t => { const d = new Date(t); return Fmt.clock(d.getHours() * 60 + d.getMinutes()); };

  // ================= 改名小視窗（企劃 39-5、美術規範 13-1）=================
  let rnOpen = false;
  function openRename() {
    const s = st(), R = CONFIG_CHARS.rename, max = R.clubMaxUnits;
    const m = $('#modal');
    m.innerHTML = `
      <div class="ribbon px rn-rib"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas>幫俱樂部取名字</div>
      <div class="rn-sub">會顯示在招牌、排行榜，好友也看得到</div>
      <div class="rn-box px"><input class="rn-in" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-label="俱樂部名稱"><button class="rn-clr" data-rn="clear" aria-label="清空">×</button></div>
      <div class="rn-line"><span class="rn-msg"></span><span class="rn-cnt num"></span></div>
      <button class="rn-restore" data-rn="restore"></button>
      <div class="rn-btns"><button class="btn btn-ghost px" data-rn="cancel">取消</button><button class="btn btn-felt px" data-rn="ok">確定</button></div>`;
    m.classList.add('rn');
    SocialPx.paint(m);
    const inp = m.querySelector('.rn-in'), msg = m.querySelector('.rn-msg'), cnt = m.querySelector('.rn-cnt'), ok = m.querySelector('[data-rn=ok]'), box = m.querySelector('.rn-box');
    const restoreBtn = m.querySelector('[data-rn=restore]');
    restoreBtn.textContent = '還原預設名稱「' + Names.defaultClub(s) + '」';
    restoreBtn.disabled = Social.isDefault();
    inp.value = Social.isDefault() && Names.units(Social.clubName()) > max ? '' : Social.clubName();   // 預設名超過上限就不填入被截掉的名字（用 placeholder 顯示；留空時確定鈕是灰的）
    inp.placeholder = Social.clubName();
    let badShown = false, composing = false;
    function refresh() {
      if (!composing) {                                     // 超過長度：不讓再打字（切掉多的）
        const v = inp.value.replace(/[\r\n]/g, '');
        const f = Names.fit(v, max);
        if (f !== inp.value) inp.value = f;
      }
      const name = Names.clean(inp.value), u = Names.units(name);
      cnt.textContent = Math.ceil(u / 2) + ' / ' + (max / 2);
      cnt.classList.toggle('full', u >= max - 1);
      let err = '', cls = '';
      const cool = Social.cooldownLeftMs();
      if (!name) { err = H.emptyName; cls = 'empty'; }
      else if (!Names.charOk(name)) { err = H.badChar; cls = 'bad'; }
      else if (badShown) { err = H.badName; cls = 'bad'; }
      else if (cool > 0 && name !== Social.clubName() && name !== Names.defaultClub(s)) { err = fill(H.clubCooldown, { min: Math.ceil(cool / 60000) }); cls = 'cool'; }
      msg.textContent = err || '最多 ' + (max / 2) + ' 個中文字（英文、數字算半個）';
      msg.className = 'rn-msg ' + (err ? 'err ' + cls : '');
      box.className = 'rn-box px ' + (cls === 'bad' ? 'bad' : cls === 'empty' ? 'empty' : '');
      const off = !!err;
      ok.className = 'btn px ' + (off ? 'btn-off' : 'btn-felt');
      ok.disabled = off;
    }
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; refresh(); });
    inp.addEventListener('input', () => { badShown = false; refresh(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
    function submit() {
      if (ok.disabled) return;
      const r = Social.rename(inp.value);
      if (!r.ok) { if (r.err === 'bad') badShown = true; refresh(); return; }
      close();
      done(r.same ? null : Social.clubName());
    }
    function onClick(e) {
      const b = e.target.closest('[data-rn]');
      if (!b) return;
      const a = b.dataset.rn;
      if (a === 'clear') { inp.value = ''; badShown = false; refresh(); inp.focus(); }
      else if (a === 'cancel') close();
      else if (a === 'ok') submit();
      else if (a === 'restore' && !b.disabled) { Social.restore(); close(); done(Social.clubName()); }
    }
    function close() {
      m.removeEventListener('click', onClick);
      m.classList.add('hidden'); m.classList.remove('rn');
      $('#modalScrim').classList.add('hidden');
      rnOpen = false;
    }
    m.addEventListener('click', onClick);
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
    UI.hideHint();
    rnOpen = true;
    refresh();
    try { inp.focus(); inp.select(); } catch (e) { /* 忽略 */ }
  }
  function done(name) {
    if (name == null) return;
    UI.toast(fill(H.renamed, { name }));                    // toast 用 textContent
    flashSign();
    UI.refreshSheet();
  }

  // ================= 牆上招牌（主場景，Scene 呼叫）=================
  let signEl = null;
  function signEl0(layer) {
    if (!signEl || !signEl.isConnected) {
      signEl = el('div', 'signtx'); layer.appendChild(signEl);
      const e = signEl;
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { e._fitKey = null; });   // 字型載入後重量一次
    }
    return signEl;
  }
  function placeSign(layer, S, x, y, w) { fitSign(signEl0(layer), Social.clubName(), S, x, y, w); }
  // 招牌字：放到招牌中間、自動縮字（自己的店、參觀別人的店共用）
  function fitSign(e, name, S, x, y, w) {
    if (e.textContent !== name) e.textContent = name;
    const left = ((x + w / 2) * S) + 'px', top = ((y + 7) * S) + 'px', mw = ((w - 6) * S) + 'px';
    if (e.style.left !== left) e.style.left = left;
    if (e.style.top !== top) e.style.top = top;
    if (e.style.maxWidth !== mw) e.style.maxWidth = mw;
    // 字級照美術規範 13-2；店名或招牌寬度變了才重算。還是放不下（例如擴建區招牌較窄、英文字很寬）→ 字距歸 0、
    // 每次縮 1px，最小 10px，盡量讓整個店名顯示完整（不出現「…」）
    const key = name + '|' + mw;
    if (e._fitKey !== key) {
      SocialPx.signFont(e, name);
      if (e.clientWidth > 0) e._fitKey = key;   // 還沒排版（看不到）時下次再量
      if (e.scrollWidth > e.clientWidth) {
        e.style.letterSpacing = '0px';
        let fs = parseFloat(e.style.fontSize) || 14;
        while (e.scrollWidth > e.clientWidth && fs > 10) { fs -= 1; e.style.fontSize = fs + 'px'; }
      }
    }
  }
  function flashSign() {
    if (!signEl) return;
    signEl.classList.remove('flash'); void signEl.offsetWidth; signEl.classList.add('flash');
  }

  // ================= 俱樂部分頁：標題換成店名＋鉛筆 =================
  function clubHeadHtml() {
    return `<button class="cname" data-act="rename" aria-label="俱樂部改名"><h2 data-k="cname"></h2><span class="pen px"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas></span></button>`;
  }
  function updateClubHead(sh) {
    const s = st();
    const h = sh.querySelector('[data-k="cname"]');
    if (h && h.textContent !== Social.clubName()) h.textContent = Social.clubName();
    const hint = sh.querySelector('[data-k="cnHint"]');
    const want = s.tables.length >= CONFIG_CHARS.rename.clubHintAtTables && !s.clubName;
    if (hint) { const t = want ? H.renameClub : ''; if (hint.textContent !== t) hint.textContent = t; }
    const pen = sh.querySelector('.cname .pen');
    if (pen && want && !s.flags.clubNameHint) {            // 第一次：鉛筆閃 3 次
      s.flags.clubNameHint = true;
      pen.classList.add('blink3');
    }
  }
  // 帳號區：遊戲 ID 一行
  function acctIdLine() {
    if (!Social.bound()) return '';
    const id = Social.myId();
    return `<div class="acct-id">遊戲 ID：<b class="num">${id ? fmtId(id) : '取得中…'}</b></div>`;
  }

  // ================= 排行榜分頁 =================
  let tab = 'all';
  let builtKey = '';
  // 加好友那一行的狀態字（P11c：off＝按鈕變灰、acc＝對方也申請過我 → 鈕字變「接受」）
  let fStatus = { text: '', cls: '', uid: null };
  // P11c 好友申請區的畫面狀態：rqDone＝剛按過的那列（0.8 秒後收起）、rqMore＝展開超過 3 筆、sqOpen＝「我送出的申請」展開、busy＝送出中
  const rqDone = {}, rqBusy = new Set();
  let rqMore = false, sqOpen = false, uiVer = 0;
  function openRank() {
    builtKey = '';
    Social.loadRank(false);
    if (Social.bound()) Social.loadFriends(false);
  }
  function render(sh, force) {
    const b = Social.bound(), key = [tab, Social.ver, uiVer, b, Social.myId(), fStatus.text, typeof Help !== 'undefined' ? Help.unlocked() : '', typeof FriendVisit !== 'undefined' ? FriendVisit.ver : '', typeof RaidUI !== 'undefined' ? RaidUI.kickKey() : '', typeof Live !== 'undefined' ? Live.ver + ':' + !!Live.banned() : ''].join('|');
    if (!force && key === builtKey) return;
    builtKey = key;
    const keepVal = sh.querySelector('.fr-in') ? sh.querySelector('.fr-in').value : '';
    const hadFocus = document.activeElement && document.activeElement.classList.contains('fr-in');
    const top = sh.scrollTop;
    sh.textContent = '';
    sh.appendChild(headEl());
    const body = el('div', 'rk-body');
    if (tab === 'all') buildAll(body); else buildFriends(body);
    sh.appendChild(body);
    sh.appendChild(meEl());
    SocialPx.paint(sh);
    if (typeof RaidPx !== 'undefined') RaidPx.paint(sh);   // P12c 稱號圖示（皇冠、盾牌）
    const inp = sh.querySelector('.fr-in');
    if (inp) {
      inp.value = keepVal;
      inp.addEventListener('input', () => { inp.value = fmtInput(inp.value); setStatus(); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addFriend(); } });
      if (hadFocus) inp.focus();
      setStatus(true);
    }
    sh.scrollTop = top;
  }
  function headEl() {
    const h = el('div', 'page-head rk-head');
    const row = el('div', 'ph-row');
    const ic = el('div', 'hic'); ic.appendChild(cvs('icon', 'rank', 14, 14, 'width:28px;height:28px'));
    const t = el('div'); t.appendChild(el('h2', null, '排行榜')); t.appendChild(el('div', 'sub', '比比看誰的俱樂部賺最多'));
    const R = Social.rank;
    const upd = el('div', 'rk-upd', '每 ' + CONFIG.social.rankCacheMin + ' 分鐘更新');
    if (R.at) { upd.appendChild(el('br')); upd.appendChild(document.createTextNode(hhmm(R.at))); }
    row.append(ic, t, upd);
    h.appendChild(row);
    const seg = el('div', 'rk-seg');
    const nF = Social.friends.list ? Social.friends.list.length : 0;
    const b1 = el('button', 'px' + (tab === 'all' ? ' on' : ''), null, { 'data-act': 'rk-tab', 'data-v': 'all' });
    b1.append(cvs('draw', 'globe', 16, 16), document.createTextNode('全服'));
    const b2 = el('button', 'px' + (tab === 'fr' ? ' on' : ''), null, { 'data-act': 'rk-tab', 'data-v': 'fr' });
    b2.append(cvs('draw', 'friend', 16, 16), document.createTextNode('好友' + (nF ? ' ' + nF : '')));
    const nR = Social.bound() ? Social.friends.inc.length : 0;   // P11c 還沒處理的好友申請數
    if (nR) b2.appendChild(el('span', 'seg-n num', String(nR)));
    seg.append(b1, b2);
    h.appendChild(seg);
    // 沒網路但有舊資料：橘色條
    if (tab === 'all' && R.err && R.list) h.appendChild(el('div', 'rk-stale', '沒有網路・顯示 ' + hhmm(R.at) + ' 的排行'));
    // T9 停權中：紅色條（點了看停權說明）
    if (typeof Live !== 'undefined' && Live.banned()) h.appendChild(el('button', 'rk-ban px', '停權中：你的店不會出現在排行榜，也不能加好友、踢館、互助。點這裡看原因 ›', { 'data-act': 'banInfo', id: 'rkBan' }));
    return h;
  }
  // 一列（52 高；前三名 60 高、獎牌）
  function rowEl(r, no, opt) {
    opt = opt || {};
    const cls = ['rk-row', 'px'];
    if (no >= 1 && no <= 3) cls.push('top' + no);
    if (r.me) cls.push('me');
    // P10b：互加好友、好友互助開放後，點好友 → 好友小卡（三個互助鈕＋去參觀）；其他照舊直接參觀
    const b = el('button', cls.join(' '), null, { 'data-act': opt.card ? 'fr-card' : 'rk-visit' });
    b.dataset.uid = r.uid || '';
    b.dataset.name = r.name;
    const noEl = el('span', 'rk-no num');
    if (no >= 1 && no <= 3) { noEl.appendChild(cvs('icon', 'medal' + no, 12, 12, 'width:36px;height:36px')); noEl.appendChild(el('i', null, String(no))); }
    else noEl.textContent = no == null ? '—' : typeof no === 'string' ? no : no.toLocaleString('en-US');
    // P11a：段位徽章換成小頭像（40px 圓框）；暱稱放在第二行（企劃 46-4：小頭像＋暱稱＋店名＋累計收入）
    const av = typeof AvatarUI !== 'undefined' && Avatar.on();
    let badge;
    if (av) { badge = el('span', 'rk-av'); badge.appendChild(AvatarUI.pubHead(r)); }
    else { badge = cvs('badge', String(r.tierLv - 1), 12, 12, 'width:28px;height:28px'); badge.className = 'pxicon rk-badge'; }
    const mid = el('div', 'rk-mid');
    const nm = el('div', 'rk-nm');
    nm.appendChild(el('span', 'rk-nmt', r.name));
    if (typeof RaidUI !== 'undefined') nm.appendChild(RaidUI.titleIcons(r.uid));   // P12c 稱號圖示（名字截斷、圖示永遠露出）
    if (r.me) nm.appendChild(el('span', 'rk-tag me', '你'));
    else if (opt.friend) nm.appendChild(el('span', 'rk-tag fr', '好友'));   // P11c：好友都是互相的，沒有「已加」了
    else if (opt.req) nm.appendChild(el('span', 'rk-tag req', '已申請'));
    if (opt.fresh) nm.appendChild(el('span', 'rk-tag new', '新'));
    mid.appendChild(nm);
    mid.appendChild(el('div', 'rk-tier', (av ? r.ownerName + '・' : '') + 'Lv.' + r.tierLv + ' ' + tierName(r.tierLv) + (opt.sub ? '・' + opt.sub : '')));
    // P12b 踢館鈕：有鈕的列拿掉 ›；不能踢的原因放在名字下面
    const kv = !r.me && typeof RaidUI !== 'undefined' ? RaidUI.kickEl(r, 'rank') : null;
    if (kv && kv.w) mid.appendChild(kv.w);
    b.append(noEl, badge, mid, el('span', 'rk-life num', Fmt.num(r.life)), kv ? kv.k : el('span', 'go', '›'));
    return b;
  }
  function stateCard(body, kind, retryAct) {
    if (kind === 'loading') {
      for (let i = 0; i < 6; i++) body.appendChild(el('div', 'rk-row sk px'));
      const l = el('div', 'rk-loading px'); l.appendChild(cvs('draw', 'spin', 16, 16, 'width:32px;height:32px')); l.appendChild(el('span', null, '讀取排行榜…'));
      body.appendChild(l);
      return;
    }
    const c = el('div', 'rk-card px');
    c.appendChild(cvs('draw', 'offline', 16, 16, 'width:48px;height:48px'));
    c.appendChild(el('div', 'rk-card-t', '沒有網路'));
    c.appendChild(el('div', 'rk-card-s', '連上網路後就能看排行榜'));
    c.appendChild(el('button', 'btn btn-ghost px', '再試一次', { 'data-act': retryAct }));
    c.appendChild(el('div', 'rk-card-ok', '你的店照常營業，收入不受影響'));
    body.appendChild(c);
  }
  function buildAll(body) {
    const R = Social.rank;
    if (!R.list) { stateCard(body, R.loading || !R.err ? 'loading' : 'error', 'rk-retry'); return; }
    if (!R.list.length) body.appendChild(el('div', 'rk-empty', '還沒有人上榜，綁定 Google 後你就是第一名！'));
    const me = Cloud.user ? Cloud.user.uid : '';
    const F = Social.friends.list || [];
    if (typeof RaidUI !== 'undefined') { const ki = RaidUI.kickInfoEl(); if (ki) body.appendChild(ki); RaidGame.wantShields(R.list.map(r => r.uid)); }   // P12b
    R.list.forEach((r, i) => {
      const f = F.find(x => x.uid === r.uid);
      const row = r.uid === me ? Object.assign(Social.selfRow(), { life: r.life }) : r;
      body.appendChild(rowEl(row, i + 1, { friend: f ? 'mutual' : null, req: !f && Social.bound() && Social.relation(r.uid) === 'sent' }));
    });
  }
  // 好友分頁：加好友卡 → 好友申請（N）→ 我送出的申請 → 好友之間的排名（自己也在裡面）（美術規範 15-1）
  function buildFriends(body) {
    if (!Social.bound()) { body.appendChild(lockCard()); return; }
    body.appendChild(addCard());
    const F = Social.friends;
    if (!F.list) { if (F.loading || !F.err) stateCard(body, 'loading'); else stateCard(body, 'error', 'fr-retry'); return; }
    Social.markReqSeen();   // P11c 看過好友分頁 → 底部分頁的紅點清掉（數字牌跟著還沒處理的申請數走）
    if (F.err) body.appendChild(el('div', 'rk-stale', '沒有網路・顯示之前讀到的好友'));
    const rq = reqSection(); if (rq) body.appendChild(rq);
    const sq = sentSection(); if (sq) body.appendChild(sq);
    const helpOn = typeof Help !== 'undefined' && Help.unlocked();
    // P11c：好友都是互相的；點好友 → 好友小卡（互助鈕、去參觀、刪除好友）
    const cardOk = typeof HelpUI !== 'undefined';
    const rows = F.list.map(f => ({ r: f, opt: { friend: 'mutual', fresh: F.fresh.has(f.uid), card: cardOk } }));
    rows.push({ r: Social.selfRow(), opt: {} });
    rows.sort((a, b) => b.r.life - a.r.life);
    body.appendChild(el('div', 'rk-cap', '好友之間的排名'));
    // P10b：還沒有好友 → 提示可以互相幫忙；有了 → 提示點好友可以互助
    if (typeof Help !== 'undefined' && Help.on()) {
      const tip = !F.list.length ? HelpUI.NO_HELP_HINT : helpOn ? '點好友：介紹客人、借荷官、按讚' : '名氣段位 ' + CONFIG_SOCIAL.help.unlockFameLv + ' 開放好友互助';
      body.appendChild(el('div', 'fr-help-tip', tip));
    }
    // P11b：今天來過你店裡的好友；還沒有好友時提示「成為好友後他會來你店裡捧場」（企劃 48-4）
    const fvOn = typeof FriendVisit !== 'undefined' && FriendVisit.on();
    const vl = fvOn ? FriendVisitUI.visitedLine() : null;
    if (vl) body.insertBefore(vl, body.children[1] || null);   // 加好友卡下面
    if (fvOn && !F.list.length) body.appendChild(el('div', 'rk-empty fv-empty', CONFIG_SOCIAL.hints.noFriend));
    else if (!F.list.length) body.appendChild(el('div', 'rk-empty', '輸入朋友的遊戲 ID 送出申請，對方接受後就是好友'));
    if (typeof RaidGame !== 'undefined' && RaidGame.on()) RaidGame.wantShields(F.list.map(f => f.uid));   // P12b
    rows.forEach((x, i) => body.appendChild(rowEl(x.r, i + 1, x.opt)));
  }
  // 小頭像（40px；small＝32px）：有化身用化身，沒有用好友小圖
  function avEl(r, small) {
    const a = el('span', 'rk-av' + (small ? ' s32' : ''));
    if (typeof AvatarUI !== 'undefined' && Avatar.on()) a.appendChild(AvatarUI.pubHead(r));
    else a.appendChild(cvs('draw', 'friend', 16, 16, small ? 'width:24px;height:24px;margin:4px' : 'width:30px;height:30px;margin:5px'));
    return a;
  }
  const DAY = 86400000;
  // P11c-1 好友申請區（收到的，美術規範 15-2）
  function reqSection() {
    const F = Social.friends, list = F.inc, done = Object.keys(rqDone);
    if (!list.length && !done.length) return null;
    const sec = el('div', 'rq-sec px');
    const h = el('div', 'rq-h');
    h.appendChild(el('b', null, '好友申請'));
    if (list.length) h.appendChild(el('span', 'rq-n num', String(list.length)));
    h.appendChild(el('small', null, '7 天沒回覆會自動消失'));
    sec.appendChild(h);
    const L = el('div', 'rq-list');
    done.forEach(u => L.appendChild(el('div', 'rq-row done ' + rqDone[u].k, rqDone[u].text)));
    const todo = list.filter(r => !rqDone[r.uid]);
    (rqMore ? todo : todo.slice(0, 3)).forEach(r => {
      const row = el('div', 'rq-row');
      row.dataset.uid = r.uid;
      const t = el('div', 't');
      t.appendChild(el('div', 'nm', r.ownerName));
      const idl = el('div', 'id');
      idl.append(document.createTextNode('ID '), el('i', 'num', fmtId(r.id)), document.createTextNode('・' + Social.ago(r.at)));
      t.appendChild(idl);
      const no = el('button', 'btn btn-ghost px rq-no', '拒絕', { 'data-act': 'rq-no' });
      const yes = el('button', 'btn btn-felt px rq-yes', '接受', { 'data-act': 'rq-yes' });
      no.dataset.uid = yes.dataset.uid = r.uid;
      if (rqBusy.has(r.uid)) no.disabled = yes.disabled = true;
      row.append(avEl(r), t, no, yes);
      L.appendChild(row);
    });
    sec.appendChild(L);
    if (!rqMore && todo.length > 3) sec.appendChild(el('button', 'rq-more', '再看 ' + (todo.length - 3) + ' 筆 ▾', { 'data-act': 'rq-more' }));
    return sec;
  }
  // P11c-2 我送出的申請（預設收起，15-3）
  function sentSection() {
    const out = Social.friends.out;
    if (!out.length) return null;
    const w = el('div', 'sq-wrap');
    const h = el('button', 'sq-h px', null, { 'data-act': 'sq-tog' });
    h.append(document.createTextNode('我送出的申請 '), el('span', 'c num', String(out.length)), el('span', 'ar', sqOpen ? '▾' : '▸'));
    w.appendChild(h);
    if (sqOpen) {
      const L = el('div', 'sq-list');
      out.forEach(r => {
        const row = el('div', 'sq-row');
        const t = el('div', 't');
        t.appendChild(el('div', 'nm', r.ownerName));
        const left = Social.expLeft(r), fresh = Date.now() - r.at < 3600000 && !r.conv;
        const soon = !fresh && left <= DAY;
        t.appendChild(el('div', 'st' + (soon ? ' soon' : ''), fresh ? '剛剛送出' : soon ? '明天到期' : '等待回覆・還有 ' + Math.ceil(left / DAY) + ' 天'));
        const c = el('button', 'btn btn-ghost px sq-cancel', '取消', { 'data-act': 'sq-cancel' });
        c.dataset.uid = r.uid;
        if (rqBusy.has(r.uid)) c.disabled = true;
        row.append(avEl(r, true), t, c);
        L.appendChild(row);
      });
      w.appendChild(L);
    }
    return w;
  }
  // 好友申請區的按鈕
  async function onReq(act, uid) {
    if (act === 'rq-more') { rqMore = true; uiVer++; return; }
    if (act === 'sq-tog') { sqOpen = !sqOpen; uiVer++; return; }
    if (!uid || rqBusy.has(uid)) return;
    rqBusy.add(uid); uiVer++;
    let r;
    try {
      if (act === 'rq-yes') r = await Social.accept(uid);
      else if (act === 'rq-no') r = await Social.reject(uid);
      else r = await Social.cancel(uid);
    } finally { rqBusy.delete(uid); uiVer++; }
    if (act === 'sq-cancel') { UI.toast(r.code === 'ok' ? '已取消給「' + r.name + '」的申請' : '取消失敗，請稍後再試'); return; }
    if (r.code === 'ok') {
      const y = act === 'rq-yes';
      rqDone[uid] = { k: y ? 'y' : 'n', text: y ? '✓ 你和「' + r.name + '」成為好友了' : '已拒絕' };
      if (y) UI.toast('你和「' + r.name + '」成為好友了', 'ok');
      setTimeout(() => { delete rqDone[uid]; uiVer++; }, 800);   // 0.8 秒後收起
    } else UI.toast(acceptMsg(r.code));
  }
  const acceptMsg = code => code === 'banned' ? LiveUI.BLOCK_TXT : code === 'myFull' ? '好友已滿 ' + CONFIG.social.friendMax + ' 位，刪掉一些才能再加'
    : code === 'theirFull' ? '對方的好友已經滿了' : code === 'gone' ? '這筆申請已經不見了（可能過期或被取消）' : '連不上網路，請稍後再試';
  function lockCard() {
    const c = el('div', 'rk-lock px');
    c.appendChild(cvs('icon', 'lock', 14, 14, 'width:42px;height:42px'));
    c.appendChild(el('div', 'rk-lock-t', '綁定 Google 才能加好友'));
    c.appendChild(el('div', 'rk-lock-s', '綁定後會拿到自己的遊戲 ID，朋友輸入 ID 就能申請加你、參觀你的俱樂部。'));
    const steps = el('div', 'rk-steps');
    ['① 綁定 Google', '② 拿到遊戲 ID', '③ 送出好友申請'].forEach(t => steps.appendChild(el('span', 'px', t)));
    c.appendChild(steps);
    c.appendChild(el('button', 'btn btn-felt px', '綁定 Google', { 'data-act': 'bind' }));
    if (typeof HelpUI !== 'undefined') c.appendChild(el('div', 'fr-help-tip', HelpUI.NO_HELP_HINT));   // P10b
    if (typeof FriendVisit !== 'undefined' && FriendVisit.on()) c.appendChild(el('div', 'fr-help-tip fv-tip', CONFIG_SOCIAL.hints.noBind));   // P11b 企劃 48-4
    return c;
  }
  function addCard() {
    const c = el('div', 'fr-add px');
    const id = Social.myId();
    c.appendChild(el('div', 'fr-lbl', '我的遊戲 ID'));
    const r1 = el('div', 'fr-idrow');
    r1.appendChild(el('span', 'fr-id num', id ? fmtId(id) : '取得中…'));
    const cp = el('button', 'btn btn-ghost px fr-copy', null, { 'data-act': 'fr-copy' });
    cp.append(cvs('draw', 'copy', 12, 12, 'width:20px;height:20px'), document.createTextNode('複製'));
    if (!id) cp.disabled = true;
    r1.appendChild(cp);
    c.appendChild(r1);
    const r2 = el('div', 'fr-inrow');
    const inp = el('input', 'fr-in num', null, { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: '輸入朋友的遊戲 ID', 'aria-label': '朋友的遊戲 ID' });
    r2.appendChild(inp);
    r2.appendChild(el('button', 'btn btn-off px fr-btn', '送出申請', { 'data-act': 'fr-add' }));
    c.appendChild(r2);
    const stl = el('div', 'fr-st');
    c.appendChild(stl);
    return c;
  }
  const fmtInput = v => { const d = String(v).replace(/\D/g, '').slice(0, 8); return d.length > 4 ? d.slice(0, 4) + ' ' + d.slice(4) : d; };
  // 加好友那一行：沒打完＝灰＋「還差 N 位數字」；沒輸入＝「輸入 8 位數字，對方接受後就是好友」
  function setStatus(keep) {
    const sh = $('#sheet'), inp = sh.querySelector('.fr-in'), btn = sh.querySelector('.fr-btn'), line = sh.querySelector('.fr-st');
    if (!inp) return;
    const d = inp.value.replace(/\D/g, '');
    if (!keep && fStatus.text && !busyAdd) fStatus = { text: '', cls: '', uid: null };
    const ready = !busyAdd && !(Cloud.offline) && (fStatus.acc ? true : d.length === 8 && !fStatus.off);
    btn.className = 'btn px fr-btn ' + (ready ? 'btn-felt' : 'btn-off');
    btn.textContent = busyAdd ? '查詢中…' : fStatus.acc ? '接受' : '送出申請';
    line.textContent = '';
    line.className = 'fr-st';
    if (fStatus.text) {
      line.className = 'fr-st ' + fStatus.cls;
      line.appendChild(document.createTextNode(fStatus.text));
      if (fStatus.uid) { const go = el('button', 'fr-go', '去參觀 ›', { 'data-act': 'rk-visit' }); go.dataset.uid = fStatus.uid; line.appendChild(go); }
    } else if (d.length > 0 && d.length < 8) line.textContent = '還差 ' + (8 - d.length) + ' 位數字';
    else if (!d.length) line.textContent = '輸入 8 位數字，對方接受後就是好友';
    inp.parentNode.classList.toggle('bad', fStatus.cls === 'bad');
  }
  let busyAdd = false;
  // 送出申請的結果字（美術規範 15-4 表）；紅色只留給「找不到這個 ID」
  function statusOf(r, d) {
    const q = '「' + (r.name || '') + '」';
    switch (r.code) {
      case 'ok': return { text: '已送出申請給' + q + '，等他接受', cls: 'ok' };
      case 'sent': return { text: '已經送過申請了，等' + q + '回覆（還有 ' + Social.fmtLeft(r.left) + '）', cls: 'cold' };
      case 'asked': return { text: q + '也申請加你了，按「接受」就是好友', cls: 'ok', acc: r.uid };
      case 'cool': return { text: '對方婉拒了申請，' + Social.fmtLeft(r.left) + '後才能再申請他', cls: 'warn', off: true };
      case 'theirReqFull': return { text: '對方的好友申請已經滿了，過幾天再試試', cls: 'warn' };
      case 'mySentFull': return { text: '你送出的申請已滿 ' + CONFIG.social.reqMax + ' 筆，先等對方回覆或取消幾筆', cls: 'warn', off: true };
      case 'myFull': return { text: '好友已滿 ' + CONFIG.social.friendMax + ' 位，刪掉一些才能再加', cls: 'warn', off: true };
      case 'theirFull': return { text: '對方的好友已經滿了', cls: 'warn' };
      case 'already': return { text: '你們已經是好友了 ', cls: 'cold', uid: r.uid };
      case 'notfound': return { text: '找不到遊戲 ID ' + fmtId(d) + ' 的玩家，再確認一下', cls: 'bad' };
      case 'self': return { text: '這是你自己的 ID 喔', cls: 'warn' };
      case 'nobind': return { text: '綁定 Google 才能加好友', cls: 'warn' };
      case 'banned': return { text: LiveUI.BLOCK_TXT, cls: 'bad', off: true };   // T9
      default: return { text: '連不上網路，請稍後再試', cls: 'bad' };
    }
  }
  async function addFriend() {
    const sh = $('#sheet'), inp = sh.querySelector('.fr-in');
    if (!inp || busyAdd) return;
    const clear = () => { const i2 = $('#sheet .fr-in'); if (i2) i2.value = ''; };
    // 對方也申請過我 → 這顆鈕變「接受」
    if (fStatus.acc) {
      const uid = fStatus.acc;
      busyAdd = true; setStatus(true);
      const r = await Social.accept(uid);
      busyAdd = false;
      if (r.code === 'ok') { fStatus = { text: '', cls: '', uid: null }; clear(); UI.toast('你和「' + r.name + '」成為好友了', 'ok'); }
      else fStatus = { text: acceptMsg(r.code), cls: r.code === 'error' ? 'bad' : 'warn' };
      builtKey = ''; UI.refreshSheet();
      return;
    }
    const d = inp.value.replace(/\D/g, '');
    if (d.length !== 8 || fStatus.off) { setStatus(true); return; }
    busyAdd = true; fStatus = { text: '', cls: '', uid: null }; setStatus(true);
    const r = await Social.requestById(d);
    busyAdd = false;
    fStatus = Object.assign({ uid: null }, statusOf(r, d));
    if (r.code === 'ok') { clear(); UI.toast('已送出好友申請'); }
    builtKey = '';
    UI.refreshSheet();
  }
  function copyId() {
    const id = Social.myId();
    if (!id) return;
    const ok = () => UI.toast('已複製遊戲 ID ' + id);
    const fallback = () => {
      try { const t = el('textarea'); t.value = id; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); ok(); }
      catch (e) { UI.toast('複製失敗，請手動記下：' + id); }
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(id).then(ok, fallback); else fallback(); } catch (e) { fallback(); }
  }
  // 底部「我的名次」（固定在底部）
  function meEl() {
    const w = el('div', 'rk-me');
    if (!Social.bound()) {
      w.classList.add('lock');
      const ic = cvs('icon', 'lock', 14, 14, 'width:28px;height:28px');
      const t = el('div', 'rk-me-t'); t.appendChild(el('b', null, '你還沒上榜')); t.appendChild(el('small', null, '綁定 Google 後就會出現在排行榜'));
      w.append(ic, t, el('button', 'btn btn-felt px', '綁定 Google', { 'data-act': 'bind' }));
      return w;
    }
    w.appendChild(el('div', 'rk-me-h', '我的名次'));
    let no;
    if (tab === 'fr') {
      const F = Social.friends.list || [];
      const life = Social.selfRow().life;
      no = F.filter(f => f.life > life).length + 1;
    } else {
      const R = Social.rank;
      no = R.myRank != null ? R.myRank : (R.list && Social.myId() ? '榜外' : '—');
    }
    w.appendChild(rowEl(Social.selfRow(), no));
    return w;
  }

  // ================= 參觀別人的俱樂部（唯讀，藍色系，美術規範 13-6）=================
  let V = null;   // { uid, name, pub, state:'loading'|'ok'|'error', timer, cam, tick }
  function visit(uid, nameHint) {
    if (!uid) return;
    closeVisit();
    const root = el('div', 'visit');
    root.id = 'visit';
    $('#app').appendChild(root);
    V = { uid, name: nameHint || '', pub: null, state: 'loading', timer: 0, cam: 0, tick: 0, root, xo: 0, lw: 0, raf: 0 };
    drawVisit();
    Social.fetchVisit(uid).then(p => {
      if (!V || V.uid !== uid) return;
      if (!p) { V.state = 'error'; V.why = '這間俱樂部還沒有公開資料，或已經關店了'; }
      else { V.state = 'ok'; V.pub = p; V.name = p.name; }
      drawVisit();
    }, e => {
      if (!V || V.uid !== uid) return;
      V.state = 'error'; V.why = '沒有網路，或伺服器暫時連不上';
      drawVisit();
    });
    if (Social.bound()) Social.loadFriends(false).then(() => { if (V && V.uid === uid && V.state === 'ok') drawTop(); });
  }
  function closeVisit() {
    if (!V) return;
    clearInterval(V.timer);
    cancelAnimationFrame(V.raf);
    V.root.remove();
    V = null;
  }
  function drawVisit() {
    const r = V.root;
    r.textContent = '';
    r.className = 'visit ' + V.state;
    if (V.state === 'loading') {
      const c = el('div', 'v-center');
      c.appendChild(cvs('draw', 'spin', 16, 16, 'width:48px;height:48px'));
      c.appendChild(el('span', 'v-chip', '參觀中'));
      c.appendChild(el('div', 'v-msg', '正在前往 ' + (V.name || '好友') + ' 的俱樂部…'));
      c.appendChild(el('button', 'btn btn-ghost px v-back2', '‹ 返回', { 'data-v': 'back' }));
      r.appendChild(c);
    } else if (V.state === 'error') {
      const c = el('div', 'v-center');
      c.appendChild(cvs('draw', 'offline', 16, 16, 'width:48px;height:48px'));
      c.appendChild(el('div', 'v-msg', '讀不到這間俱樂部'));
      c.appendChild(el('div', 'v-why', V.why || ''));
      c.appendChild(el('button', 'btn btn-ghost px v-back2', '‹ 返回排行榜', { 'data-v': 'back' }));
      r.appendChild(c);
    } else {
      r.appendChild(el('div', 'v-top'));
      const map = el('div', 'v-map');
      map.appendChild(el('canvas'));
      map.appendChild(el('div', 'v-layer'));
      map.appendChild(el('span', 'v-only', '參觀中・只能看'));
      r.appendChild(map);
      const p = V.pub, inStore = p.tables.reduce((a, t) => a + t.n, 0) + (p.ex && p.ex.area ? p.ex.bj + p.ex.bac : 0);
      const bot = el('div', 'v-bot');
      const info = el('div', 'v-info');
      info.appendChild(el('div', null, p.tablesN + ' 張桌・店內 ' + inStore + ' 人'));
      info.appendChild(el('div', null, '開業 ' + p.days + ' 天・名氣段位 ' + p.tierLv));
      const home = el('button', 'btn btn-felt px v-home', null, { 'data-v': 'home' });
      home.append(cvs('icon', 'club', 14, 14, 'width:22px;height:22px'), document.createTextNode('回我的俱樂部'));
      bot.append(info, home);
      r.appendChild(bot);
      drawTop();
      bindMap(map);
      clearInterval(V.timer);
      V.timer = setInterval(() => { if (V && !document.hidden) { V.tick++; paintMap(); if (typeof RaidUI !== 'undefined' && V.state === 'ok' && V.kk !== RaidUI.kickKey()) drawTop(); } }, CONFIG.social.visitFrameMs);
      paintMap();
    }
    SocialPx.paint(r);
    if (!r._click) { r._click = 1; r.addEventListener('click', onVisitClick); }
  }
  // 頂部參觀列：返回／參觀中＋店名／好友狀態；第二列：段位＋累計收入（沒有金幣、沒有每秒收入）
  function drawTop() {
    const t = V.root.querySelector('.v-top');
    if (!t) return;
    const p = V.pub;
    t.textContent = '';
    const r1 = el('div', 'v-r1');
    r1.appendChild(el('button', 'v-back px', '‹ 返回', { 'data-v': 'back' }));
    const mid = el('div', 'v-mid');
    mid.appendChild(el('span', 'v-chip', '參觀中'));
    if (typeof RaidUI !== 'undefined') mid.appendChild(RaidUI.nameWithTitle('v-name', p.name, V.uid));   // P12c 標題後面只放稱號圖示
    else mid.appendChild(el('div', 'v-name', p.name));
    r1.appendChild(mid);
    const me = Cloud.user && Cloud.user.uid === V.uid;
    const fs = el('div', 'v-fr');
    if (me) fs.appendChild(el('span', 'rk-tag me', '你的俱樂部'));
    else if (Social.bound()) {
      // P11c 參觀列右邊的好友狀態（美術規範 15-5）：不是好友＝「＋申請好友」、已送申請＝灰牌、他申請過我＝「接受申請」、好友＝綠牌（點了開小卡）
      const rel = Social.relation(V.uid);
      if (rel === 'friend') {
        if (typeof Help !== 'undefined' && Help.unlocked()) fs.appendChild(el('button', 'v-help px', '互助', { 'data-v': 'help' }));   // P10b
        fs.appendChild(el('button', 'vchip fr px', '好友', { 'data-v': 'card' }));
      } else if (rel === 'sent') fs.appendChild(el('span', 'vchip req px', '已申請・等回覆'));
      else if (rel === 'asked') fs.appendChild(el('button', 'btn btn-felt px v-add', '接受申請', { 'data-v': 'accept' }));
      else fs.appendChild(el('button', 'btn btn-felt px v-add', '＋申請好友', { 'data-v': 'add' }));
    }
    r1.appendChild(fs);
    const r2 = el('div', 'v-r2');
    const lv = el('div', 'v-lv');
    lv.append(cvs('badge', String(p.tierLv - 1), 12, 12, 'width:24px;height:24px'), el('span', null, 'Lv.' + p.tierLv + ' ' + tierName(p.tierLv)));
    const life = el('div', 'v-life num');
    life.append(cvs('icon', 'coin', 9, 9, 'width:18px;height:18px'), el('span', null, '累計收入 ' + Fmt.num(p.life)));
    r2.append(lv, life);
    t.append(r1, r2);
    // P12b 參觀列下面一排：踢館鈕＋不能踢的原因（v-fr 保持原樣）
    const kv = !me && typeof RaidUI !== 'undefined' ? RaidUI.kickEl(p, 'visit') : null;
    if (kv) {
      const r3 = el('div', 'v-acts');
      r3.appendChild(kv.k);
      if (kv.w) r3.appendChild(kv.w);
      t.appendChild(r3);
      RaidGame.wantShields([V.uid]);
    }
    if (V) V.kk = typeof RaidUI !== 'undefined' ? RaidUI.kickKey() : '';
    SocialPx.paint(t);
    if (typeof RaidPx !== 'undefined') RaidPx.paint(t);
  }
  async function onVisitClick(e) {
    const b = e.target.closest('[data-v]');
    if (!b || !V) return;
    const a = b.dataset.v;
    if (a === 'back') closeVisit();
    else if (a === 'help') HelpUI.openCard(V.uid);   // P10b
    else if (a === 'kick') { if (typeof RaidUI !== 'undefined') RaidUI.kickClick(V.uid, V.pub); }   // P12b
    else if (a === 'home') { closeVisit(); UI.closeSheet(); }
    else if (a === 'add') {
      b.disabled = true;
      const r = await Social.requestUid(V.uid, V.pub.id);
      const msg = { ok: '已送出好友申請', already: '你們已經是好友了', self: '這是你自己的俱樂部', sent: '已經送過申請了，等對方回覆',
        asked: '對方也申請加你了，按「接受申請」就是好友', cool: '對方婉拒了申請，' + Social.fmtLeft(r.left || 0) + '後才能再申請他',
        theirReqFull: '對方的好友申請已經滿了，過幾天再試試', mySentFull: '你送出的申請已滿 ' + CONFIG.social.reqMax + ' 筆，先等對方回覆或取消幾筆',
        myFull: '好友已滿 ' + CONFIG.social.friendMax + ' 位，刪掉一些才能再加', theirFull: '對方的好友已經滿了' }[r.code];
      UI.toast(msg || '送不出去，請稍後再試');
      if (V) drawTop();
      builtKey = '';
    } else if (a === 'accept') {
      b.disabled = true;
      const r = await Social.accept(V.uid);
      if (r.code === 'ok') UI.toast('你和「' + r.name + '」成為好友了', 'ok'); else UI.toast(acceptMsg(r.code));
      if (V) drawTop();
      builtKey = '';
    } else if (a === 'card') { if (typeof HelpUI === 'undefined' || !HelpUI.openCard(V.uid)) UI.toast('讀不到這位好友的資料，請稍後再試'); }
  }
  // 地圖：畫他的店面快照（版面照自己店面的畫法：擴建區在最上面 → 娛樂區 → 撲克大廳，鏡頭可以上下捲）；
  // 客人只有待機動作，點了不會有任何動作。對方沒蓋的（吧台、娛樂區）不畫；舊版（v1）資料沒有 ex → 只畫撲克大廳（照 P7）
  const VW = 195, TOP_CY = 90, GAP = 86, TCX = 78;
  const V_ARCH = { x: 106, w: 46 }, V_BJ_CX = 147, V_BAC_X = 2;
  // P13i：對方有左欄時也能左右拖（先看手指往哪個方向動得多：橫的＝左右滑、直的＝上下捲；放開後停在主店或左欄）
  function bindMap(map) {
    let down = null;
    map.addEventListener('pointerdown', e => { try { map.setPointerCapture(e.pointerId); } catch (_) {} if (V) cancelAnimationFrame(V.raf); down = { x: e.clientX, y: e.clientY, cam: V ? V.cam : 0, xo: V ? V.xo || 0 : 0, ax: null }; });
    map.addEventListener('pointermove', e => {
      if (!down || !V) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.ax && Math.hypot(dx, dy) > 6) down.ax = V.lw && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (down.ax === 'x') V.xo = Math.max(0, Math.min(V.lw, down.xo + dx / V.S));
      else V.cam = down.cam - dy / V.S;
      paintMap();
    });
    const up = e => {
      const d = down; down = null;
      if (d && V && !d.ax && e && e.type === 'pointerup' && typeof Cat !== 'undefined' && V.catList && V.catList.length) {   // P13i 點對方的店貓
        const r = map.getBoundingClientRect(), lx = (e.clientX - r.left) / V.S - (V.xo || 0), ly = (e.clientY - r.top) / V.S + V.cam;
        if (Cat.visitTap(V, lx, ly, V.S, V.tick, CONFIG.social.visitFrameMs)) paintMap();
      }
      if (!d || !V || d.ax !== 'x') return;
      const dx = e && e.clientX != null ? e.clientX - d.x : 0, W = CONFIG_LEFT.swipe;
      const far = Math.abs(dx) > (W.switchPx || 48);
      visitSnap(far ? (dx > 0 ? 'left' : 'main') : (V.xo > V.lw / 2 ? 'left' : 'main'));
    };
    map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
    map.addEventListener('wheel', e => {
      if (!V) return; e.preventDefault();
      if (V.lw && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { visitSnap(e.deltaX < 0 ? 'left' : 'main'); return; }
      V.cam += e.deltaY / (V.S || 2); paintMap();
    }, { passive: false });
  }
  let seedOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const SEAT_ORDER = [0, 4, 7, 2, 5, 1, 8, 3, 6];
  // 對方店面的版面（和 js/scene.js 的 ANNEX／BAND／OY 同一套算法）
  // P13i：對方有左欄（公開資料 lf）→ 一期蓋好娛樂區加高（CB）、下排畫高額桌（hi）、店面往左多一欄（LW）；舊版沒有 lf＝照舊只畫主店
  const visitLeftOk = () => typeof LeftPx !== 'undefined' && typeof CONFIG_LEFT !== 'undefined' && !!CONFIG_LEFT.enabled;
  function visitLayout(p) {
    const ex = p.ex;
    const an = ex && ex.bar > 0 && typeof CONFIG_P5 !== 'undefined' ? CONFIG_P5.proto.annexH : 0;
    const band = !!(ex && ex.area && typeof CONFIG_CASINO !== 'undefined');
    const BAND = band ? (an || CONFIG_CASINO.proto.topWallH) : 0;
    const lf = visitLeftOk() && p.lf ? p.lf : null;
    const wing = !!lf && (lf.phase >= 1 || lf.build > 0 || !!(p.casino & 1));   // 同 Left.wingShown：21 點開張後左邊出現圍板
    const CB = band && wing && lf.phase >= 1 ? CONFIG_LEFT.wing.casinoBandH : band ? CONFIG_CASINO.proto.bandH : 0;
    const oy = band ? BAND + CB : an;
    return { an, band, BAND, CB, oy, casTop: BAND + 30, kitchen: ex ? ex.kitchen > 0 : false, sign: an ? { x: 100, y: 4, w: 60 } : { x: 6, y: oy + 4, w: 78 },
      lf: wing ? lf : null, LW: wing ? CONFIG_LEFT.wing.width : 0, hi: band && CB > CONFIG_CASINO.proto.bandH && typeof HiPx !== 'undefined' };
  }
  const visitCy = (L, i) => L.oy + TOP_CY + GAP * i;
  // 荷官長相：名字和名冊的預設名字一樣就用那位的造型；改過名字或代班 → 代班荷官／一般荷官
  function visitDealerLook(name, fallbackN) {
    if (!name) return Px.tempDealerLook(fallbackN);
    const r = typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.dealers ? CONFIG_P5.dealers.roster.find(x => x.name === name) : null;
    return r ? Px.dealerLook(r.id) : Px.dealerOf(3 + fallbackN * 4);
  }
  // 靜態背景（地板、牆、擴建區後牆、娛樂區地毯、招牌、地毯）：版面變了才重畫
  function visitBg(L, Hs) {
    const key = Hs + '|' + L.an + '|' + L.band + '|' + V.pub.tables.length;
    if (V.bg && V.bgKey === key) return V.bg;
    const bg = document.createElement('canvas'); bg.width = VW; bg.height = Hs;
    const c = bg.getContext('2d');
    Px.drawFloor(c, VW, Hs, L.oy + 34);
    if (L.an) {
      P5Px.drawTiles(c, 34, L.an);
      Px.drawWall(c, VW, { wallH: 34, shelfX: 161, artX: 66, lamps: [], arch: null });
      P5Px.drawMenuBoard(c, 62, 5); P5Px.drawFridge(c, 161, 2);
      [12, 30, 48, 66].forEach(x => P5Px.drawStool(c, x, 62));
    }
    if (L.band) {
      Px.drawCarpet(c, 0, L.BAND, VW, L.CB);
      if (L.an) Px.drawPartition(c, L.BAND, 83, 19, VW);
      else {
        Px.drawWall(c, VW, { wallH: 34, shelfX: 4, artX: 150, lamps: [60, 130], arch: null });
        c.fillStyle = 'rgba(10,6,4,.35)'; c.fillRect(0, L.BAND, VW, 3);
      }
    }
    c.save(); c.translate(0, L.oy);
    Px.drawWall(c, VW, { wallH: 34, shelfX: 162, artX: 40, lamps: [20, 88], arch: V_ARCH });
    c.restore();
    if (L.an) {
      c.save(); c.beginPath(); c.rect(83, L.oy - 2, 19, 36); c.clip();
      if (L.band) Px.drawCarpet(c, 0, L.oy - 2, VW, 36); else P5Px.drawTiles(c, L.oy - 2, L.oy + 34);
      c.restore();
      [80, 102].forEach(x => Px.box(c, x, L.oy - 4, 3, 38, Px.PAL.brass, Px.PAL.brassHi));
    }
    SocialPx.drawSign(c, L.sign.x, L.sign.y, L.sign.w);
    V.pub.tables.forEach((t, i) => Px.drawRug(c, TCX, visitCy(L, i)));
    Px.drawPlant(c, 182, Hs - 30); Px.drawPlant(c, 138, Hs - 12);
    V.bg = bg; V.bgKey = key;
    return bg;
  }
  // 娛樂桌（21 點、百家樂）的畫圖資料：有開的照客人數坐人，沒開的畫成還沒開放的樣子
  function visitCasView(k, L, open, n, dname, base) {
    if (!open) return { state: 'locked', seated: [], guests: {}, dealer: null };
    const v = { state: n > 0 ? 'run' : 'idle', seated: [], guests: {}, dealer: visitDealerLook(dname, k === 'bj' ? 1 : 2), res: {}, result: 'B', pick: {}, tie: [], pair: false, bigwin: false };
    const order = k === 'bj' ? [3, 1, 5, 0, 6, 2, 4] : [0, 4, 2, 6, 1, 8, 3, 5, 7];
    for (let j = 0; j < n; j++) {
      const s = order[j];
      v.seated.push(s);
      v.guests[s] = Px.makeGuest((base + (k === 'bj' ? 701 : 907) + s * 17) % 100000);
      v.res[s] = s % 3 === 0 ? 'win' : 'lose';
      v.pick[s] = s % 2 ? 'P' : 'B';
    }
    v.seated.sort((a, b) => a - b);
    return v;
  }
  const annexLooks = [201, 202, 203, 204, 205, 206].map(n => Px.makeGuest(n));
  // ---- P13i 左欄（照 js/scene.js wingGeom 的格式組出 LeftPx 要的資料；全部從對方的公開資料 lf 來，唯讀）----
  // 撲克段要畫哪幾格：同 Left.column()（已開的桌＋下一張；第 1 張還沒開時第 2 張一起顯示），沒開的一律畫蓋布
  const vxpE = (lf, k) => lf.xp[XPoker.KEYS.indexOf(k)] || null;
  function visitCol(lf) {
    if (typeof XPoker === 'undefined') return [];
    const svK = k => k === 'svip' && typeof SvipPx !== 'undefined' && !!CONFIG_LEFT.svip;   // P13i 天字號桌（lf 的 ;z 段）
    const C2 = CONFIG_LEFT.column, ks = C2.order.filter(k => XPoker.isKey(k) || svK(k)).slice(0, C2.slotMax);
    let waiting = 0;
    return ks.filter((k, i) => { if (svK(k) ? vsvOpen(lf) : vxpE(lf, k)) return true; const show = waiting === 0 || i === 1; waiting++; return show; });
  }
  // 桌名（同 XPoker.nameOf：2 號有自己的名字；同種類的 2 號開了，原本那張叫「1 號」）
  function visitXpName(lf, k) {
    const C2 = CONFIG_LEFT.second, me = C2[k];
    if (me) return me.name;
    const k2 = XPoker.KEYS.find(x => C2[x] && C2[x].kind === k && vxpE(lf, x));
    return k2 ? C2[k2].firstName : (k === 'plo' ? CONFIG_LEFT.omaha : CONFIG_LEFT.shortdeck).name;
  }
  const visitXpSeats = (kind, e) => (kind === 'plo' ? CONFIG_LEFT.omaha.variants[e.v].seats : CONFIG_LEFT.shortdeck.seats);
  function visitXpView(lf, k, i, base) {
    const e = vxpE(lf, k);
    if (!e) return null;
    const kind = XPoker.kindOf(k), plo = kind === 'plo', set = XPoker.seatSetOf(visitXpSeats(kind, e));
    const v = { state: e.run ? 'run' : 'wait', game: plo ? 'omaha' : 'short', hole: plo ? e.v : 2, seatSet: set, seated: [], guests: {}, patience: {}, leaving: {},
      dealer: Px.tempDealerLook(plo ? 1 : 2), plaque: plo ? String(e.v) : '6+', hl: false };
    SEAT_ORDER.filter(q => set.includes(q)).slice(0, e.n).forEach(q => { v.seated.push(q); v.guests[q] = Px.makeGuest((base + 3001 + i * 97 + q * 13) % 100000); v.patience[q] = 1; });
    return v;
  }
  // 三公、妞妞（6 席）：沒開＝null（防塵布）；開著照人數坐人（只有待機動作，不發牌）
  function visitSmall(k, n, base, tt) {
    if (n == null) return null;
    const v = { state: n > 0 ? 'run' : 'idle', seated: [], guests: {}, dealer: Px.tempDealerLook(k === 'sg' ? 1 : 2), hands: null, win: null, special: null, bigwin: false, k: n > 0 ? tt % 32 : null };
    [0, 3, 5, 1, 4, 2].slice(0, n).forEach(q => { v.seated.push(q); v.guests[q] = Px.makeGuest((base + (k === 'sg' ? 1301 : 1409) + q * 17) % 100000); });
    v.seated.sort((a, b) => a - b);
    return v;
  }
  // 高額桌（5 席）：沒開＝上鎖蓋布
  function visitHi(k, n, base, tt) {
    if (n == null) return { state: 'locked', seated: [], guests: {}, dealer: null, k: null };
    const v = { state: n > 0 ? 'run' : 'idle', seated: [], guests: {}, dealer: Px.dealerOf(k === 'hbac' ? 61 : 19), k: n > 0 ? tt % 32 : null,
      allin: false, raise: false, house: null, pick: 'B', result: 'B', res: {} };
    [2, 0, 4, 1, 3].slice(0, n).forEach(q => { v.seated.push(q); v.guests[q] = Px.makeGuest((base + (k === 'hbac' ? 1601 : 1703) + q * 17) % 100000); });
    v.seated.sort((a, b) => a - b);
    return v;
  }
  // P13i 天字號桌：開著照人數坐無名大戶（參觀看不到是誰，只看得到熱不熱鬧）；鎖著、空位一律蓋布（參觀不能開桌）
  const vsvOpen = lf => !!(lf.sv && !['lock', 'empty'].includes(lf.sv.st));
  function visitSv(lf, base, tt) {
    const z = lf.sv;
    if (!vsvOpen(lf)) return { state: 'lock' };
    const v = { state: z.st, seated: [], guests: {}, dealer: Px.tempDealerLook(1), lv: z.lv, pot: z.pot, fx: null, win: null };
    if (z.st === 'gather' || z.st === 'run') [1, 4, 0, 5, 2, 3].slice(0, z.n).forEach((q, j) => { v.seated.push(q); v.guests[q] = VipPx.look(VipPx.ANON[(base + q) % VipPx.ANON.length]); });
    v.seated.sort((a, b) => a - b);
    return v;
  }
  const sofaLooks = [401, 402].map(n => Px.makeGuest(n)), cafeLooks = [311, 312].map(n => Px.makeGuest(n));
  function visitWing(L, Hs, tt, base) {
    const lf = L.lf, ph = lf.phase;
    return {
      slots: visitCol(lf).map((k, i) => (k === 'svip' ? { k, kind: 'svip', cy: visitCy(L, i), v: ph >= 2 ? visitSv(lf, base, tt) : null }   // P13i
        : { k, kind: XPoker.kindOf(k), cy: visitCy(L, i), v: ph >= 2 ? visitXpView(lf, k, i, base) : null })),
      sg: ph >= 1 ? visitSmall('sg', lf.sg, base, tt) : null, nn: ph >= 1 ? visitSmall('nn', lf.nn, base, tt) : null, hl: null,
      H: Hs, AH: L.an, BT: L.BAND || L.an || CONFIG_CASINO.proto.topWallH, CB: L.CB || CONFIG_LEFT.wing.casinoBandH, HY: L.oy,
      phase: ph, vphase: lf.build ? Math.max(lf.build, ph) : ph, building: lf.build, prog: 0,
      coffee: lf.coffee && !!L.an, sofa: lf.sofa && !!L.an, flash: false, cam: V.cam, vh: 0, lw: L.LW, at: V.xo > L.LW / 2 ? 'left' : 'main',
      lg: [sofaLooks[0] && lf.sofa ? { g: sofaLooks[0], wait: null } : null, null, lf.sofa ? { g: sofaLooks[1], wait: null } : null, null], cg: cafeLooks,
    };
  }
  // 左右滑（同自己店面的 Scene.snapX：xo＝往左滑了多少，0＝主店、LW＝左欄）
  function visitSnap(to) {
    if (!V || !V.lw) return;
    cancelAnimationFrame(V.raf);
    const target = to === 'left' ? V.lw : 0, from = V.xo, t0 = performance.now();
    const ms = typeof Scene !== 'undefined' && Scene.reducedMotion ? 1 : CONFIG_LEFT.swipe.snapMs;
    const step = () => {
      if (!V) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      V.xo = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
      paintMap();
      if (k < 1) V.raf = requestAnimationFrame(step);
    };
    step();
  }
  // 左右滑把手（同自己店面的 .edge-h：停在主店＝「◀ 左欄」、停在左欄＝「主店 ▶」）
  function visitEdge(map, lw) {
    let e = map.querySelector('.edge-h');
    if (!lw) { if (e) e.remove(); return; }
    if (!e) {
      e = el('div', 'edge-h');
      e.addEventListener('pointerdown', ev => ev.stopPropagation());
      e.addEventListener('pointerup', ev => { ev.stopPropagation(); if (V) visitSnap(V.xo > V.lw / 2 ? 'main' : 'left'); });
      map.appendChild(e);
    }
    const left = V.xo > lw / 2, cls = 'edge-h ' + (left ? 'r' : 'l');
    if (e.className !== cls) {
      e.className = cls; e.textContent = '';
      const i = el('i', null, left ? '▶' : '◀');
      if (left) e.append(document.createTextNode('主店'), i); else e.append(i, document.createTextNode('左欄'));
    }
    const top = Math.round(map.clientHeight * .42) + 'px';
    if (e.style.top !== top) e.style.top = top;
  }
  function paintMap() {
    if (!V || V.state !== 'ok') return;
    const map = V.root.querySelector('.v-map'), cv = map.querySelector('canvas'), layer = map.querySelector('.v-layer');
    const r = map.getBoundingClientRect();
    if (!r.width) return;
    const S = r.width / VW; V.S = S;
    const dpr = window.devicePixelRatio || 1;
    const p = V.pub, n = p.tables.length, L = visitLayout(p), ex = p.ex, dn = p.dn;
    const viewH = r.height / S;
    const lw = L.LW, col = L.lf ? visitCol(L.lf).length : 0;
    V.lw = lw; V.xo = Math.max(0, Math.min(lw, V.xo || 0));
    const Hs = Math.max(Math.ceil(viewH), visitCy(L, Math.max(n, col) - 1) + 70);
    V.cam = Math.max(0, Math.min(Hs - viewH, V.cam));
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) {
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    }
    // P13i：有左欄時畫布往左多 LW 寬：左欄畫在 x 0～LW，主店往右移 LW（同 js/scene.js）
    if (!V.off || V.off.height !== Hs || V.off.width !== VW + lw) { V.off = document.createElement('canvas'); V.off.width = VW + lw; V.off.height = Hs; }
    const c = V.off.getContext('2d');
    const tt = V.tick;
    const base = seedOf(V.uid);
    let wo = null;
    if (lw) {
      wo = visitWing(L, Hs, tt, base);
      const wk = [Hs, wo.AH, wo.BT, wo.CB, wo.HY, wo.vphase, lw, wo.slots.map(q => q.k).join()].join('|');
      if (!V.wbg || V.wbgKey !== wk) { V.wbgKey = wk; V.wbg = document.createElement('canvas'); V.wbg.width = lw; V.wbg.height = Hs; LeftPx.drawWingBg(V.wbg.getContext('2d'), wo); }
      c.save(); c.beginPath(); c.rect(0, 0, lw, Hs); c.clip();
      c.drawImage(V.wbg, 0, 0);
      LeftPx.drawWing(c, tt * 2, wo);
      c.restore();
    }
    c.save(); c.translate(lw, 0);
    c.drawImage(visitBg(L, Hs), 0, 0);
    // 擴建區：出菜口（廚房沒蓋＝鐵捲門）、吧台、吧台前兩位客人、兩張小餐桌
    if (L.an) {
      P5Px.drawPass(c, tt, 4, 4, L.kitchen);
      P5Px.drawCounter(c, tt, 4, 44, 98);
      Px.drawGuest(c, annexLooks[0], 10, 48, 'back', tt, 13); Px.drawGuest(c, annexLooks[1], 46, 48, 'back', tt, 13);
      if ((tt >> 2) % 3 !== 2) P5Px.drawFoodBubble(c, 22, 32, L.kitchen ? 'rice' : 'tea');
      P5Px.drawCafeTable(c, tt, 118, 64, annexLooks[2], annexLooks[3], 'rice', 'tea');
      P5Px.drawCafeTable(c, tt, 148, 64, annexLooks[4], annexLooks[5], 'tea', 'rice');
    }
    p.tables.forEach((t, i) => {
      const tier = CONFIG.tiers[t.tier - 1] || CONFIG.tiers[0];
      const dname = dn ? dn.poker[i] || '' : null;
      const v = { cx: TCX, cy: visitCy(L, i), state: t.n >= tier.minPlayers ? 'run' : 'wait', game: 'holdem', seated: [], guests: {}, patience: {}, leaving: {},
        dealer: dname == null ? Px.dealerOf(3 + i * 4) : visitDealerLook(dname, i + 1) };
      for (let k = 0; k < t.n; k++) { const seat = SEAT_ORDER[k]; v.seated.push(seat); v.guests[seat] = Px.makeGuest((base + i * 97 + seat * 13) % 100000); v.patience[seat] = 1; }
      Px.drawTable(c, v, tt);
    });
    Px.drawBar(c, tt, 164, L.oy + 48);
    if (L.band) {
      CasinoPx.drawArchOpen(c, 1, false, true, V_ARCH, L.oy);
      const top = L.casTop, kf = tt % 32;
      CasinoPx.drawBac(c, Object.assign(visitCasView('bac', L, !!(p.casino & 2), ex.bac, dn && dn.bac, base), { x: V_BAC_X, y: top }), kf, tt);
      CasinoPx.drawBJ(c, Object.assign(visitCasView('bj', L, !!(p.casino & 1), ex.bj, dn && dn.bj, base), { cx: V_BJ_CX, top }), kf, tt);
      // P13i 一期蓋好後娛樂區加高的下排：高額百家樂、高額 21 點（位置同 js/scene.js drawCasino）
      if (L.hi) {
        const lf = L.lf || {}, vb = visitHi('hbac', lf.hbac, base, tt), vj = visitHi('hbj', lf.hbj, base, tt);
        HiPx.drawHiBac(c, Object.assign(vb, { x: 2, y: L.BAND + 100 }), vb.k, tt);
        HiPx.drawHiBJ(c, Object.assign(vj, { cx: 147, top: L.BAND + 100 }), vj.k, tt);
      }
    }
    // P11a：好友的化身站在店門口櫃台後面（只是擺著，每 8 秒揮一次手）
    const avOn = typeof AvatarUI !== 'undefined' && Avatar.on();
    Px.drawDesk(c, tt, 164, Hs - 36, avOn ? AvatarUI.counterDrawer(p, tt, CONFIG.social.visitFrameMs) : null);
    Px.drawDoorMat(c, 72, Hs);
    // P13i 對方的店貓（公開資料 lf 的 ;c、;n 段）：大門左右兩邊（參觀畫面沒有施工圍板）、對方蓋了沙發就也會在左欄沙發區；點了會喵、冒愛心，不通知對方
    if (typeof Cat !== 'undefined' && Cat.on()) {
      if (V.catList === undefined) Cat.visitInit(V, p.cats || [], base, p.catNick);
      Cat.visitDraw(c, V, Hs, tt, CONFIG.social.visitFrameMs, { lw, sofa: !!(wo && wo.phase >= 1 && wo.sofa) });
    }
    if (p.gl) Scene.drawGuardAtDoor(c, Hs, p.gl, tt * 2);   // P12：對方的保全（公開資料 gl）
    c.restore();
    const SS = S * dpr, ctx = cv.getContext('2d'), cam = Math.round(V.cam), xo = V.xo;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(V.off, lw - xo, cam, VW, cv.height / SS, 0, 0, cv.width, cv.height);
    ctx.fillStyle = 'rgba(10,16,40,.28)'; ctx.fillRect(0, 0, cv.width, cv.height);   // 參觀：整體偏藍暗一點
    ctx.globalCompositeOperation = 'lighter';
    p.tables.forEach((t, i) => Px.drawGlow(ctx, SS, TCX + xo, visitCy(L, i) - 4 - cam, 70, .25));
    [[23, 7, 18, .3], [67, 7, 18, .3]].forEach(([x, y, rr, a]) => Px.drawGlow(ctx, SS, x + xo, y + L.oy - cam, rr, a));
    if (L.an) [[30, 14, 26, .3], [52, 50, 40, .18], [140, 70, 34, .22]].forEach(([x, y, rr, a]) => Px.drawGlow(ctx, SS, x + xo, y - cam, rr, a));
    if (L.band) {
      Px.drawGlow(ctx, SS, 97 + xo, L.BAND + 50 - cam, 120, .12);
      [[V_BJ_CX, p.casino & 1], [V_BAC_X + 40, p.casino & 2]].forEach(([x, o]) => Px.drawGlow(ctx, SS, x + xo, L.casTop + 18 - cam, o ? 70 : 50, o ? .38 : .05));
      if (L.hi) [[42, 'hbac'], [147, 'hbj']].forEach(([x, k]) => { const o = L.lf && L.lf[k] != null; Px.drawGlow(ctx, SS, x + xo, L.BAND + 117 - cam, o ? 62 : 46, o ? .3 : .05); });
    }
    // 左欄的燈光（裁在左欄內，光不漏到主店；同 js/scene.js）
    if (wo && xo > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, xo * SS, cv.height); ctx.clip();
      LeftPx.glows(wo).forEach(([x, y, rr, a]) => Px.drawGlow(ctx, SS, x - lw + xo, y - cam, rr, a));
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    // 浮動字（一律 textContent）：招牌店名、桌名＋荷官名字、餐飲區、娛樂桌
    layer.style.transform = `translate(${xo * S}px, ${-cam * S}px)`;
    let sign = layer.querySelector('.signtx');
    if (!sign) { sign = el('div', 'signtx'); layer.appendChild(sign); }
    fitSign(sign, p.name, S, L.sign.x, L.sign.y, L.sign.w);
    const seen = new Set();
    const tag = (key, x, y, cls, parts) => {
      seen.add(key);
      let e = layer.querySelector('[data-t="' + key + '"]');
      if (!e) { e = el('div'); e.dataset.t = key; layer.appendChild(e); }
      if (e.className !== cls) e.className = cls;
      const k = JSON.stringify(parts);
      if (e._k !== k) {
        e._k = k; e.textContent = '';
        parts.forEach(([c2, txt]) => e.appendChild(c2 === 'dot' ? el('span', 'dot' + (txt ? ' ' + txt : '')) : el('span', c2 || null, txt)));
      }
      e.style.left = (x * S) + 'px'; e.style.top = (y * S) + 'px';
    };
    const dealerPart = name => name == null ? [] : [['vdn', name ? '荷官 ' + name : '代班荷官']];
    p.tables.forEach((t, i) => {
      const tier = CONFIG.tiers[t.tier - 1] || CONFIG.tiers[0];
      tag('t' + i, TCX, visitCy(L, i) - 47, 'tag', [['dot', ''], [null, (i + 1) + ' 號桌・' + tier.name], ['seat num', t.n + '/9']].concat(dealerPart(dn ? dn.poker[i] || '' : null)));
    });
    // P11a 櫃台上好友化身頭上的藍色名牌（暱稱；textContent）
    if (avOn) tag('owner', 164 + 10 + 6, Hs - 36 - 12 - 3, 'plate friend', [[null, p.ownerName]]);
    if (typeof Cat !== 'undefined' && V.catList) Cat.visitTags(tag, V, S);   // P13i 店貓的「喵」和名牌（textContent）
    if (L.an) tag('annex', 60, 84, 'tag annex', [['dot', ''], [null, '餐飲區'], ['seat num', '吧台 Lv.' + ex.bar + (ex.kitchen ? '・廚房 Lv.' + ex.kitchen : '')]]);
    if (L.band) {
      [['bj', 140, 1, ex.bj, 7], ['bac', 45, 2, ex.bac, 9]].forEach(([k, x, bit, gn, seats]) => {
        const name = k === 'bj' ? '21 點' : '百家樂';
        const parts = (p.casino & bit)
          ? [['dot', gn ? k : 'idle'], [null, name + (gn ? '・營業中' : '・沒有客人')]].concat(gn ? [['seat num', gn + '/' + seats]] : []).concat(dealerPart(dn ? dn[k] || '' : null))
          : [[null, name + '・還沒開']];
        tag('c' + k, x, L.BAND + 8, (p.casino & bit) ? 'tag cas' : 'tag locked', parts);
      });
    }
    if (L.hi) {
      [['hbac', 42], ['hbj', 147]].forEach(([k, x]) => {
        const n2 = L.lf ? L.lf[k] : null, F = CONFIG_LEFT.highStakes, nm = k === 'hbac' ? F.hiBac.short : F.hiBj.short;
        tag('h' + k, Math.max(30, Math.min(VW - 30, x)), L.BAND + 85, n2 == null ? 'tag locked' : 'tag cas',
          n2 == null ? [[null, nm + '・還沒開']] : n2 ? [['dot', k === 'hbac' ? 'bac' : 'bj'], [null, nm + '・營業中'], ['seat num', n2 + '/' + F.seats]] : [['dot', 'idle'], [null, nm + '・沒有客人']]);
      });
    }
    if (wo) visitWingTags(tag, wo, L.lf);
    visitEdge(map, lw);
    layer.querySelectorAll('[data-t]').forEach(e => { if (!seen.has(e.dataset.t)) e.remove(); });
  }
  // P13i 左欄的浮動字（座標＝左欄 x − LW；文字同 js/leftui.js tags，但沒有任何按鈕，只寫開了沒）
  function visitWingTags(tag, o, lf) {
    const X = x => x - o.lw, LCX = 84;
    if (o.phase < 1) {
      tag('lfS1', X(LCX), Math.max(40, Math.min(o.H - 130, o.cam + 24)), 'tag locked', [[null, lf.build === 1 ? '左側擴建・施工中' : '隔壁空店面・還沒擴建']]);
      return;
    }
    if (o.AH) {
      tag('lfCof', X(52), o.coffee ? 29 : 42, o.coffee ? 'tag' : 'tag locked', o.coffee ? [['dot', ''], [null, '咖啡甜點櫃']] : [[null, '咖啡甜點櫃・還沒蓋']]);
      tag('lfSofa', X(66), o.sofa ? 64 : 84, o.sofa ? 'tag' : 'tag locked', o.sofa ? [['dot', ''], [null, '休息沙發區']] : [[null, '休息沙發區・還沒蓋']]);
    }
    [['sg', o.BT + 30], ['nn', o.BT + 102]].forEach(([k, top]) => {
      const n = lf[k], F = typeof Casino !== 'undefined' ? Casino.cfg(k) : { name: k, seats: 6 };
      if (n == null) tag('lfT' + k, X(LCX), top + 8, 'tag locked', [[null, F.name + '・還沒開']]);
      else tag('lfT' + k, X(LCX), top - 22, 'tag cas', n ? [['dot', k === 'sg' ? 'bj' : 'bac'], [null, F.name + '・營業中'], ['seat num', n + '/' + F.seats]] : [['dot', 'idle'], [null, F.name + '・沒有客人']]);
    });
    if (o.phase >= 2) {
      tag('lfCash', X(74), o.HY - 3, 'tag', [['dot', ''], [null, '籌碼兌換']]);
      o.slots.forEach(({ k, kind, cy }) => {
        if (k === 'svip') {   // P13i 天字號桌（不寫錢、不寫是誰）
          const z = lf.sv, nm = CONFIG_LEFT.svip.name;
          if (!vsvOpen(lf)) { tag('lfXsvip', X(LCX), cy - 9, 'tag locked', [[null, nm + '・還沒開']]); return; }
          const T = { idle: ['tag sv off', '休息中'], gather: ['tag sv', '組局中'], run: ['tag sv', '打牌中'], ended: ['tag sv off', '今晚散了'] }[z.st] || ['tag sv off', '休息中'];
          tag('lfXsvip', X(LCX), cy - 47, T[0], z.st === 'gather' || z.st === 'run' ? [[null, nm + '・' + T[1]], ['seat num', z.n + '/6']] : [[null, nm + '・' + T[1]]]);
          return;
        }
        const e = vxpE(lf, k), nm = visitXpName(lf, k).replace(/桌$/, '');
        if (!e) { tag('lfX' + k, X(LCX), cy - 8, 'tag locked', [[null, nm + '・還沒開']]); return; }
        const lb = nm + ' ' + (kind === 'plo' ? 'PLO' + e.v : '6+');
        tag('lfX' + k, X(LCX), cy - 47, e.run ? 'tag' : 'tag wait', e.run ? [['dot', ''], [null, lb], ['seat num', Math.min(e.n, visitXpSeats(kind, e)) + '/' + visitXpSeats(kind, e)]] : [['dot', ''], [null, lb + '・等待開桌']]);
      });
    } else {
      tag('lfS2', X(LCX), Math.max(o.HY + 14, Math.min(o.H - 130, o.cam + 24)), 'tag locked', [[null, lf.build === 2 ? '撲克區擴建・施工中' : '撲克區・還沒擴建']]);
    }
  }

  // ================= 面板點擊（ui.js 的 onSheetClick 先問這裡）=================
  function onAct(act, b) {
    if (act === 'rename') { openRename(); return true; }
    if (act === 'rk-tab') { tab = b.dataset.v === 'fr' ? 'fr' : 'all'; fStatus = { text: '', cls: '', uid: null }; builtKey = ''; if (tab === 'fr') Social.loadFriends(false); UI.refreshSheet(); $('#sheet').scrollTop = 0; return true; }
    if (act === 'rk-retry') { Social.loadRank(true); return true; }
    if (act === 'fr-retry') { Social.loadFriends(true); return true; }
    if (act === 'rk-visit') { visit(b.dataset.uid, b.dataset.name); return true; }
    if (act === 'fr-card') { if (!HelpUI.openCard(b.dataset.uid)) visit(b.dataset.uid, b.dataset.name); return true; }   // P10b 好友小卡
    if (act === 'fr-add') { addFriend(); return true; }
    if (act === 'fr-copy') { copyId(); return true; }
    if (['rq-yes', 'rq-no', 'rq-more', 'sq-tog', 'sq-cancel'].includes(act)) { onReq(act, b.dataset.uid); return true; }   // P11c 好友申請區
    return false;
  }

  // ================= P11c 刪除好友（確認視窗，美術規範 15-5）=================
  // 從好友小卡最下面的「刪除好友」打開；名字一律 textContent
  function askUnfriend(uid) {
    const f = (Social.friends.list || []).find(x => x.uid === uid);
    if (!f) return false;
    const h = typeof Help !== 'undefined' && Help.on() ? Help.S() : null;
    const lent = !!(h && ((h.lend && h.lend.toUid === uid) || (h.guest && h.guest.from === uid)));
    const m = $('#modal');
    m.innerHTML = `<h3>要刪除這位好友嗎？</h3><div class="who"></div>
      <p>刪除後你們<b>兩邊都不再是好友</b>${lent ? '（借出、借來的荷官會提早回去）' : ''}。對方<b>不會收到通知</b>。之後想再當好友，要重新送申請。</p>
      <div class="row2"><button class="btn btn-ghost px" data-del="no">取消</button><button class="btn btn-red px" data-del="yes">刪除</button></div>`;
    const who = m.querySelector('.who'), t = el('div', 't');
    t.appendChild(el('div', 'nm', f.ownerName));
    t.appendChild(el('div', 'id', f.name + '・ID ' + fmtId(f.id)));
    who.append(avEl(f), t);
    SocialPx.paint(m);
    m.classList.add('del');
    const close = () => { m.removeEventListener('click', onClick); m.classList.add('hidden'); m.classList.remove('del'); $('#modalScrim').classList.add('hidden'); $('#modalScrim').classList.remove('del'); };
    async function onClick(e) {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      close();
      if (b.dataset.del !== 'yes') return;
      if (typeof HelpUI !== 'undefined') HelpUI.closeCard();
      try { await Social.unfriend(uid); UI.toast('已刪除好友「' + f.ownerName + '」', 'mute'); }   // 不慶祝、灰框
      catch (err) { UI.toast('刪除失敗，請稍後再試'); }
      if (V && V.uid === uid) drawTop();
      builtKey = '';
    }
    m.addEventListener('click', onClick);
    $('#modalScrim').classList.add('del');
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
    UI.hideHint();
    return true;
  }

  // ================= P11c 紅點、「XX 已成為你的好友」通知條（每幀，ui.js 呼叫）=================
  const okQ = [];
  let okEl = null, okBound = false;
  function navDot() {
    const t = $('.tab[data-tab="rank"]');
    if (!t) return;
    let d = t.querySelector('.dotnew');
    if (!d) { d = el('i', 'dotnew hidden'); t.appendChild(d); }
    const want = Social.bound() && Social.reqBadge();
    if (d.classList.contains('hidden') === want) d.classList.toggle('hidden', !want);
  }
  function hideOk() { if (okEl) { okEl.remove(); okEl = null; } }
  // e：{ list: [好友…], away: 離線期間被接受（合成一條）}
  function showOk(e) {
    hideOk();
    const f = e.list[0], n = e.list.length;
    const root = el('div', 'fr-ok');
    root.id = 'frOk';
    const pair = el('div', 'pair');
    pair.append(avEl({ me: true, uid: Cloud.user ? Cloud.user.uid : '', id: Social.myId() || '' }), avEl(f));
    const t = el('div', 't');
    t.append(el('b', null, f.ownerName), document.createTextNode(n > 1 ? ' 等 ' + n + ' 人已成為你的好友！' : ' 已成為你的好友！'));
    t.appendChild(el('small', null, e.away ? '你不在的時候接受了你的申請' : '可以去參觀、互相幫忙了'));
    const go = el('button', 'btn btn-felt px go2', '看看 ›');
    root.append(pair, t, go);
    root.addEventListener('click', ev => {
      hideOk();
      if (ev.target.closest('.go2') && (typeof HelpUI === 'undefined' || !HelpUI.openCard(f.uid))) visit(f.uid, f.name);
    });
    $('#app').appendChild(root);
    SocialPx.paint(root);
    const me = root;
    setTimeout(() => { if (okEl === me) hideOk(); }, 4000);   // 停 4 秒或點一下消失
    okEl = root;
  }
  function frame() {
    if (!okBound && typeof Bus !== 'undefined') { okBound = true; Bus.on('friendAccepted', e => { if (e && e.list && e.list.length) okQ.push(e); }); }
    navDot();
    if (okQ.length && !okEl && !UI.modalOpen()) showOk(okQ.shift());
  }

  return {
    openRename, placeSign, flashSign, clubHeadHtml, updateClubHead, acctIdLine,
    openRank, render, onAct, visit, closeVisit, askUnfriend, frame, showOk,
    get renameOpen() { return rnOpen; },
    get visiting() { return V ? { uid: V.uid, state: V.state } : null; },
    debugV: () => V,   // 測試用：參觀畫面的狀態（店貓）
    get tab() { return tab; },
  };
})();
