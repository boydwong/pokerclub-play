// P11a 玩家化身畫面：俱樂部標題頭像（紅點、第 3 張桌閃 3 次）、帳號區、化身編輯器（分頁、鎖住剪影、NEW、完成／隨機／還原、改暱稱）、
// 解鎖提示、自己的化身在店裡巡桌（老闆 52-3 選 C；標記照美術規範 14-7 選項 B：腳下金光圈＋頭上小金鑰匙）
// 設計稿：design/mockup-avatar.html c1、c2、c3、d1、d2。名字一律用 textContent。
const AvatarUI = (() => {
  const $ = sel => document.querySelector(sel);
  const st = () => Game.S;
  const P = () => CONFIG_SOCIAL.avatarProto;
  const H = () => CONFIG_SOCIAL.hints;
  const on = () => typeof Avatar !== 'undefined' && Avatar.on() && !!st();
  function el(tag, cls, text, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
    return e;
  }

  // ================= 頭像 =================
  // 自己的頭像畫布：<canvas data-avself>；造型改了才重畫
  function paintSelf(root) {
    if (!on() || !root) return;
    const key = Avatar.encode(Avatar.myAv());
    root.querySelectorAll('canvas[data-avself]').forEach(cv => { if (cv._avk !== key) { Avatar.paintHead(cv, Avatar.myG()); cv._avk = key; } });
  }
  // 別人的頭像（公開資料）：回傳一個畫好的 <canvas>
  function pubHead(pub, cls) {
    const cv = el('canvas', 'pxicon ' + (cls || ''), null, { width: 14, height: 13 });
    Avatar.paintHead(cv, pub && pub.me ? Avatar.myG() : Avatar.gOfPub(pub));
    return cv;
  }
  const selfCanvas = () => '<canvas class="pxicon" data-avself="1" width="14" height="13"></canvas>';
  // 俱樂部分頁標題左邊的圓形頭像（48px，點擊範圍 ≥ 44px）＋右上紅點
  function headHtml() {
    return `<button class="avwrap" data-act="avatar" aria-label="捏老闆的樣子"><span class="avbtn">${selfCanvas()}</span><i class="rd hidden"></i></button>`;
  }
  let hintOn = false;   // 第 3 張桌的提示「幫老闆捏個樣子吧！」（打開編輯器就收起來）
  function updateClub(sh) {
    if (!on()) return;
    const w = sh.querySelector('.avwrap');
    if (!w) return;
    paintSelf(sh);
    const rd = w.querySelector('.rd');
    const dot = Avatar.newKeys().length > 0;
    if (rd.classList.contains('hidden') === dot) rd.classList.toggle('hidden', !dot);
    const s = st();
    if (s.tables.length >= CONFIG_SOCIAL.avatar.hintAtTables && !s.flags.avatarHint) {   // 第一次：頭像閃 3 次＋小提示
      s.flags.avatarHint = true; Game.save();
      hintOn = true;
      w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash');
    }
    const hint = sh.querySelector('[data-k="avHint"]');
    const t = hintOn ? H().avatarHint : '';
    if (hint && hint.textContent !== t) hint.textContent = t;
    if (hintOn) { const cn = sh.querySelector('[data-k="cnHint"]'); if (cn && cn.textContent) cn.textContent = ''; }   // 和店名提示錯開：同時只顯示一個
  }
  // 帳號區：頭像＋暱稱＋遊戲 ID（ui.js acctHtml 呼叫；暱稱之後用 textContent 填）
  function acctHtml(idLine) {
    return `<div class="acct-me"><button class="avwrap sm" data-act="avatar" aria-label="捏老闆的樣子"><span class="avbtn">${selfCanvas()}</span></button>
      <div class="acct-me-t"><div class="acct-nick" data-k="acctNick"></div>${idLine || ''}</div></div>`;
  }
  function updateAcct(root) {
    if (!on() || !root) return;
    paintSelf(root);
    const n = root.querySelector('[data-k="acctNick"]');
    if (n && n.textContent !== Avatar.nick()) n.textContent = Avatar.nick();
  }
  // 底部「俱樂部」分頁上的小紅點（有還沒看過的新造型）
  function updateNavDot() {
    const tab = $('.tab[data-tab="club"]');
    if (!tab) return;
    let d = tab.querySelector('.avdot');
    if (!d) { d = el('i', 'avdot hidden'); tab.appendChild(d); }
    const want = on() && Avatar.newKeys().length > 0;
    if (d.classList.contains('hidden') === want) d.classList.toggle('hidden', !want);
  }

  // ================= 化身編輯器（c1；全螢幕）=================
  const TABS = [{ k: 'body', n: '身形', rows: ['body', 'skin'] }, { k: 'face', n: '臉', rows: ['face'] }, { k: 'hair', n: '頭髮', rows: ['hair', 'hairColor'] },
    { k: 'top', n: '衣服', rows: ['top', 'topColor'] }, { k: 'acc', n: '配件', rows: ['acc'] }];
  const SWATCH = { skin: 1, hairColor: 1, topColor: 1 };
  let ED = null;   // { a, saved, tab, pick, root, prev, t, acc, nick }
  function open(from) {
    if (!on() || ED) return false;
    hintOn = false;
    if (from === 'owner') { st().flags.ownerTip = true; }
    if (typeof UI !== 'undefined' && UI.hideHint) UI.hideHint();
    const a = Avatar.myAv();
    const news = Avatar.newKeys();
    const tab = (TABS.find(t => t.rows.some(k => news.some(x => x.startsWith(k + ':')))) || TABS[0]).k;
    ED = { a: a.slice(), saved: a.slice(), tab, pick: null, t: 0, acc: 0, nick: null };
    const r = el('div', 'aved');
    r.id = 'avEditor';
    r.innerHTML = `<div class="ed-top"><h2>捏老闆的樣子</h2><button class="x px" data-av="close" aria-label="關閉">×</button></div>
      <button class="nickrow" data-av="nick"><span class="nk"><span class="k">老闆暱稱（排行榜、好友都看得到）</span><span class="v" data-k="nick"></span></span>
        <span class="pen px"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas></span></button>
      <div class="stage"><div class="floor"></div><div class="lbl">預覽・會眨眼呼吸</div><canvas class="prev pxicon" width="14" height="18"></canvas></div>
      <div class="etabs"></div><div class="ebody"></div>
      <div class="efoot"><button class="btn btn-ghost px" data-av="reset">還原</button><button class="btn btn-ghost px" data-av="rand">隨機</button><button class="btn btn-felt px" data-av="done">完成</button></div>`;
    r.querySelectorAll('canvas[data-icon]').forEach(cv => Px.paintIcon(cv, cv.dataset.icon));
    ED.root = r; ED.prev = r.querySelector('.prev');
    const sc = P().previewScale;
    ED.prev.style.width = 14 * sc + 'px'; ED.prev.style.height = 18 * sc + 'px';
    r.addEventListener('click', onEdClick);
    $('#app').appendChild(r);
    render();
    return true;
  }
  function close(save) {
    if (!ED) return;
    if (ED.nick) closeNick();
    if (save) {
      if (Avatar.setAv(ED.a) && typeof UI !== 'undefined') UI.toast('老闆換好造型了！');
    }
    Avatar.markSeen();   // 看過了：NEW、紅點都收起來
    Game.save();
    ED.root.remove();
    ED = null;
    updateNavDot();
    if (typeof UI !== 'undefined') UI.refreshSheet();
    if (typeof Scene !== 'undefined') Scene.render();
  }
  function drawPrev() {
    if (!ED) return;
    const c = ED.prev.getContext('2d'), g = Avatar.gOf(ED.a);
    c.clearRect(0, 0, 14, 18);
    const bob = ((ED.t + g.phase) % 24 < 2) ? 1 : 0;   // 每 3 秒呼吸下沉 1px
    Avatar.drawFull(c, g, 1, 1 + bob, ED.t);
  }
  function cellEl(k, i) {
    const locked = Avatar.isLocked(k, i), sel = ED.a[Avatar.ORDER.indexOf(k)] === i, p = Avatar.PARTS[k][i];
    let e;
    if (SWATCH[k]) {
      e = el('button', 'sw' + (sel ? ' on' : '') + (locked ? ' lk' : '') + (ED.pick && ED.pick.k === k && ED.pick.i === i ? ' pick' : ''), null, { 'data-k': k, 'data-i': i, 'aria-label': p.n + (locked ? '（還沒解鎖）' : '') });
      if (!locked) { e.style.background = p.v; if (p.trim) e.appendChild(el('i', 'stripe')); }
      else e.appendChild(lockIcon());
    } else {
      e = el('button', 'cell' + (sel ? ' on' : '') + (locked ? ' lk' : '') + (ED.pick && ED.pick.k === k && ED.pick.i === i ? ' pick' : ''), null, { 'data-k': k, 'data-i': i });
      const a = ED.a.slice(); a[Avatar.ORDER.indexOf(k)] = i;
      const g = Avatar.gOf(a); if (locked) g._mode = 'sil';
      const head = k === 'face' || k === 'hair' || k === 'acc';
      const cv = el('canvas', 'pxicon', null, head ? { width: 14, height: 12 } : { width: 14, height: 18 });
      cv.style.cssText = head ? 'width:56px;height:48px' : 'width:42px;height:54px';
      const c = cv.getContext('2d');
      Px.drawRows(c, Px.styleRows(Px.clone(Px.BASE_FRONT), g, false), 1, 1, g, head ? 10 : null);
      e.appendChild(cv);
      e.appendChild(el('span', null, p.n));
      if (locked) { const L = lockIcon(); L.classList.add('lki'); e.appendChild(L); }
    }
    if (!locked && Avatar.isNew(k, i)) e.appendChild(el('i', 'newt', 'NEW'));
    return e;
  }
  function lockIcon() { const cv = el('canvas', 'pxicon', null, { width: 14, height: 14 }); cv.style.cssText = 'width:16px;height:16px'; Px.paintIcon(cv, 'lock'); return cv; }
  function render() {
    if (!ED) return;
    const r = ED.root;
    r.querySelector('[data-k="nick"]').textContent = Avatar.nick();
    drawPrev();
    const et = r.querySelector('.etabs');
    et.textContent = '';
    const news = Avatar.newKeys();
    TABS.forEach(tb => {
      const b = el('button', 'etab' + (ED.tab === tb.k ? ' on' : ''), tb.n, { 'data-tab': tb.k });
      if (tb.rows.some(k => news.some(x => x.startsWith(k + ':')))) b.appendChild(el('i', 'nd'));
      et.appendChild(b);
    });
    const eb = r.querySelector('.ebody');
    const keepScroll = {};
    eb.querySelectorAll('.erow').forEach(x => { keepScroll[x.dataset.k] = x.scrollLeft; });
    eb.textContent = '';
    TABS.find(x => x.k === ED.tab).rows.forEach(k => {
      const parts = Avatar.PARTS[k];
      const lk = parts.filter((p, i) => Avatar.isLocked(k, i)).length;
      const t = el('div', 'erow-t', Avatar.NAME[k]);
      t.appendChild(el('span', null, (parts.length - lk) + ' / ' + parts.length + ' 已解鎖' + (parts.length > 4 ? '　← 左右滑 →' : '')));
      eb.appendChild(t);
      const row = el('div', 'erow'); row.dataset.k = k;
      parts.forEach((p, i) => row.appendChild(cellEl(k, i)));
      eb.appendChild(row);
      if (keepScroll[k]) row.scrollLeft = keepScroll[k];
    });
    // 點了鎖住的格子：底部浮出解鎖條件小卡
    if (ED.pick && ED.pick.k && TABS.find(x => x.k === ED.tab).rows.includes(ED.pick.k)) {
      const p = Avatar.PARTS[ED.pick.k][ED.pick.i], pr = Avatar.progress(ED.pick.k, ED.pick.i);
      const card = el('div', 'ulk');
      const L = el('canvas', 'pxicon', null, { width: 14, height: 14 }); L.style.cssText = 'width:42px;height:42px;flex:none'; Px.paintIcon(L, 'lock');
      const m = el('div', 'm');
      m.appendChild(el('div', 't', '「' + p.n + '」還沒解鎖'));
      if (pr) {
        m.appendChild(el('div', 'c', '解鎖條件：' + pr.text));
        const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = Math.round(pr.cur / pr.need * 100) + '%'; bar.appendChild(fill); m.appendChild(bar);
        m.appendChild(el('div', 'p', '目前 ' + pr.cur + ' / ' + pr.need));
      }
      card.append(L, m, el('button', 'xx', '×', { 'data-av': 'unpick', 'aria-label': '關閉' }));
      eb.appendChild(card);
    }
  }
  function onEdClick(e) {
    if (!ED) return;
    if (ED.nick && ED.nick.root.contains(e.target)) return;   // 暱稱小視窗自己處理
    const b = e.target.closest('button');
    if (!b || !ED.root.contains(b)) return;
    if (b.dataset.av === 'close') { close(false); return; }
    if (b.dataset.av === 'done') { close(true); return; }
    if (b.dataset.av === 'reset') { ED.a = ED.saved.slice(); ED.pick = null; render(); return; }
    if (b.dataset.av === 'rand') {
      ED.a = Avatar.ORDER.map(k => { const ok = Avatar.PARTS[k].map((p, i) => i).filter(i => !Avatar.isLocked(k, i)); return ok[Math.floor(Math.random() * ok.length)]; });
      ED.pick = null; render(); return;
    }
    if (b.dataset.av === 'unpick') { ED.pick = null; render(); return; }
    if (b.dataset.av === 'nick') { openNick(); return; }
    if (b.dataset.tab) { ED.tab = b.dataset.tab; ED.pick = null; render(); return; }
    if (b.dataset.k && b.dataset.i != null) {
      const k = b.dataset.k, i = Number(b.dataset.i);
      if (Avatar.isLocked(k, i)) ED.pick = { k, i };
      else { ED.a[Avatar.ORDER.indexOf(k)] = i; ED.pick = null; Avatar.markSeen([k + ':' + i]); }
      render();
    }
  }

  // ---- 暱稱小視窗（c3；規則同荷官名字 12 格＋店名保留字，企劃 46-1）----
  function openNick() {
    if (!ED || ED.nick) return;
    const CH = CONFIG_CHARS.hints, max = CONFIG_SOCIAL.avatar.nickMaxUnits;
    const w = el('div', 'avn-wrap');
    w.innerHTML = `<div class="avn-dim" data-n="cancel"></div><div class="avn px">
      <div class="ribbon px rn-rib"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas>幫老闆取暱稱</div>
      <div class="rn-sub">會顯示在排行榜、好友小卡、好友店裡的名牌</div>
      <div class="rn-box px"><input class="rn-in" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-label="老闆暱稱"><button class="rn-clr" data-n="clear" aria-label="清空">×</button></div>
      <div class="rn-line"><span class="rn-msg"></span><span class="rn-cnt num"></span></div>
      <button class="rn-restore" data-n="restore"></button>
      <div class="rn-btns"><button class="btn btn-ghost px" data-n="cancel">取消</button><button class="btn btn-felt px" data-n="ok">確定</button></div></div>`;
    w.querySelectorAll('canvas[data-icon]').forEach(cv => Px.paintIcon(cv, cv.dataset.icon));
    const inp = w.querySelector('.rn-in'), msg = w.querySelector('.rn-msg'), cnt = w.querySelector('.rn-cnt'), ok = w.querySelector('[data-n=ok]'), box = w.querySelector('.rn-box');
    const rb = w.querySelector('[data-n=restore]');
    const def = Avatar.ownerDefault(st());
    rb.textContent = '還原預設暱稱「' + def + '」';
    rb.disabled = !Avatar.S.nick;
    inp.value = Avatar.nick();
    let bad = false, composing = false;
    function refresh() {
      if (!composing) { const f = Names.fit(inp.value.replace(/[\r\n]/g, ''), max); if (f !== inp.value) inp.value = f; }
      const name = Names.clean(inp.value), u = Names.units(name);
      cnt.textContent = u + ' / ' + max;
      cnt.classList.toggle('full', u >= max - 1);
      let err = '', cls = '';
      if (!name) { err = CH.emptyName; cls = 'empty'; }
      else if (!Names.charOk(name)) { err = CH.badChar; cls = 'bad'; }
      else if (bad) { err = CH.badName; cls = 'bad'; }
      msg.textContent = err || '最多 ' + max + ' 格（中文算 2 格）';
      msg.className = 'rn-msg ' + (err ? 'err ' + cls : '');
      box.className = 'rn-box px ' + (cls === 'bad' ? 'bad' : cls === 'empty' ? 'empty' : '');
      ok.className = 'btn px ' + (err ? 'btn-off' : 'btn-felt');
      ok.disabled = !!err;
    }
    function submit() {
      if (ok.disabled) return;
      const r = Avatar.setNick(inp.value);
      if (!r.ok) { if (r.err === 'bad') bad = true; refresh(); return; }
      closeNick();
      if (!r.same) UI.toast('老闆暱稱改成「' + r.name + '」');   // toast 用 textContent
      render();
    }
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; refresh(); });
    inp.addEventListener('input', () => { bad = false; refresh(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
    w.addEventListener('click', e => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      const a = b.dataset.n;
      if (a === 'clear') { inp.value = ''; bad = false; refresh(); inp.focus(); }
      else if (a === 'cancel') closeNick();
      else if (a === 'ok') submit();
      else if (a === 'restore' && !b.disabled) { Avatar.restoreNick(); closeNick(); UI.toast('老闆暱稱改回「' + Avatar.nick() + '」'); render(); }
    });
    ED.root.appendChild(w);
    ED.nick = { root: w, inp };
    refresh();
    try { inp.focus(); inp.select(); } catch (e) { /* 忽略 */ }
  }
  function closeNick() { if (ED && ED.nick) { ED.nick.root.remove(); ED.nick = null; } }

  // ================= 自己的化身在店裡巡桌（老闆 52-3 選 C；美術規範 14-7）=================
  // 只走走道：右側直走道上下移動，在桌子和桌子之間的橫走道走到桌子左邊或右邊停 3 秒看牌。
  // 只是畫面：不佔座位、不碰任何遊戲資料、不用 Math.random（用自己的亂數），所以不影響收入。
  const OW = { x: 0, y: 0, lane: 0, key: '', plan: [], mode: 'rest', k: 0, view: 'front', pose: null, wait: 0, last: -1, walkT: 0, tipStops: 0, seed: 12345 };
  const orng = () => { OW.seed = (Math.imul(OW.seed, 1103515245) + 12345) >>> 0; return (OW.seed >>> 8) / 16777216; };
  const nLanes = () => st().tables.length;   // 橫走道：0＝第 1 桌上方，k＝第 k 桌下方（第 k、k+1 桌之間）
  const laneY = k => k <= 0 ? Scene.slotCy(0) - 54 : Scene.slotCy(k - 1) + 32;
  const STOP_X = { left: 4, right: 130 };
  function layoutKey() { return st().tables.length + '|' + Scene.slotCy(0); }
  function resetOwner() {
    OW.key = layoutKey();
    OW.lane = Math.min(OW.lane, nLanes());
    OW.x = Scene.AISLE_X; OW.y = laneY(OW.lane);
    OW.plan = []; OW.mode = 'rest'; OW.k = 8; OW.view = 'front'; OW.pose = null; OW.wait = 0;
    if (OW.trip) { OW.trip = null; if (typeof Cat !== 'undefined') Cat.bossRelease(); }   // P13i 摸貓走到一半：取消（人不卡在半路）
  }
  // ---- P13i 店貓：巡完一圈約三分之一機會，特地走過去蹲下摸貓（企劃 18 第 159 節；美術規範 26-7）----
  // 走右側直走道 → 最後一個桌位下面那條橫走道（人物上緣 H−38）→ 貓旁邊；摸完照原路走回來再繼續巡桌。只是畫面，不碰遊戲資料
  function maybeCatTrip() {
    if (typeof Cat === 'undefined' || !Cat.home() || typeof CONFIG_CATS === 'undefined') return false;
    const P = CONFIG_CATS.petCat;
    OW.laps = (OW.laps || 0) + 1;
    if (OW.laps < Math.max(P.bossLapStops, nLanes())) return false;
    OW.laps = 0;
    if (orng() >= P.bossChance) return false;
    const t = Cat.bossTarget(OW.x, OW.y);
    if (!t) return false;
    const plan = [], sp = P.bossTripPxPerTick;
    let x = OW.x, y = OW.y;
    [[Scene.AISLE_X, OW.y], [Scene.AISLE_X, t.laneTop], [t.px, t.laneTop], [t.px, t.top]].forEach(([tx, ty]) => {
      while (x !== tx) { x += Math.sign(tx - x) * Math.min(sp, Math.abs(tx - x)); plan.push({ x, y }); }
      while (y !== ty) { y += Math.sign(ty - y) * Math.min(sp, Math.abs(ty - y)); plan.push({ x, y }); }
    });
    OW.trip = { plan, back: [], dir: t.dir };
    OW.mode = 'trip'; OW.wait = 0; OW.pose = null;
    return true;
  }
  function tripStep() {
    const Q = CONFIG_CATS.petCat, T = OW.trip;
    if (OW.mode === 'catpet') {
      OW.k++;
      Cat.bossPetTick(OW.k, Scene.tick);
      if (OW.k >= Math.round(Q.bossSec * 8) || !Cat.bossHeld() || Cat.bossShouldYield(OW.x, OW.y + 16)) { Cat.bossRelease(); OW.mode = 'tripBack'; OW.wait = 0; }   // 摸完（或有人要經過 B 區）就站起來走回去
      return;
    }
    if (OW.mode === 'trip' && !Cat.bossHeld()) { OW.mode = 'tripBack'; OW.wait = 0; }   // 貓被叫走了：取消
    const go = OW.mode === 'trip', nx = go ? T.plan[0] : T.back[T.back.length - 1];
    if (!nx) {
      if (go) { if (Cat.bossArrive()) { OW.mode = 'catpet'; OW.k = 0; OW.view = 'front'; } else OW.mode = 'tripBack'; return; }
      OW.trip = null; OW.mode = 'rest'; OW.k = 8; OW.view = 'front'; return;   // 回到原本的位置，接著巡桌
    }
    if (blocked(nx.x, nx.y)) {
      OW.wait++;
      if (go && OW.wait > Math.round(Q.giveUpSec * 8)) { Cat.bossRelease(); OW.mode = 'tripBack'; OW.wait = 0; }   // 擋住超過 3 秒就放棄走回去
      if (!go && OW.wait < P().yieldMaxTicks) return;
      if (go) return;
    }
    OW.wait = 0;
    if (go) { T.back.push({ x: OW.x, y: OW.y }); T.plan.shift(); } else T.back.pop();
    OW.view = nx.y < OW.y ? 'back' : 'front';
    OW.x = nx.x; OW.y = nx.y; OW.pose = null;
  }
  // 下一段路：沿現在的橫走道走到右側直走道 → 直走道上下 → 目標橫走道 → 桌子左邊或右邊停下
  function planNext() {
    const n = nLanes(), reach = P().laneReach;
    // 下一條橫走道：離現在最多 reach 條（含原地換另一邊）
    const lo = Math.max(0, OW.lane - reach), hi = Math.min(n, OW.lane + reach);
    const lane = lo + Math.floor(orng() * (hi - lo + 1));
    const side = orng() < P().rightStopShare ? 'right' : 'left';
    const tx = STOP_X[side], ty = laneY(lane);
    const pts = [{ x: Scene.AISLE_X, y: OW.y }, { x: Scene.AISLE_X, y: ty }, { x: tx, y: ty }];
    const plan = [], sp = P().stepPx;
    let x = OW.x, y = OW.y;
    pts.forEach(p => {
      while (x !== p.x) { x += Math.sign(p.x - x) * Math.min(sp, Math.abs(p.x - x)); plan.push({ x, y, view: 'front' }); }
      while (y !== p.y) { const d = Math.sign(p.y - y); y += d * Math.min(sp, Math.abs(p.y - y)); plan.push({ x, y, view: d < 0 ? 'back' : 'front' }); }
    });
    OW.plan = plan; OW.lane = lane; OW.mode = 'walk';
    // 停下來看哪一桌：第 1 桌上方＝往下看第 1 桌（正面托下巴）；最下面＝往上看最後一桌（背面雙手背後）；中間隨機
    OW.stopView = lane === 0 ? 'front' : lane >= n ? 'back' : (orng() < 0.5 ? 'front' : 'back');
  }
  function blocked(nx, ny) {
    const [dx, dy] = P().yieldDist;
    return Scene.movers().some(m => {
      if (Math.abs(m.x - nx) >= dx || Math.abs(m.y - ny) >= dy) return false;
      return Math.hypot(m.x - nx, m.y - ny) <= Math.hypot(m.x - OW.x, m.y - OW.y);   // 對方在前面（離下一步比離現在近）才讓
    });
  }
  function stepOwner() {
    if (OW.key !== layoutKey()) resetOwner();
    if (OW.mode === 'rest') { if (--OW.k <= 0) planNext(); OW.view = 'front'; OW.pose = null; return; }
    if (OW.mode === 'stop') {
      OW.k++;
      if (OW.k >= P().stopTicks) { OW.mode = 'rest'; const [a, b] = P().restTicks; OW.k = a + Math.floor(orng() * (b - a + 1)); OW.pose = null; OW.view = 'front'; maybeCatTrip(); }
      return;
    }
    if (OW.mode === 'trip' || OW.mode === 'tripBack' || OW.mode === 'catpet') { tripStep(); return; }   // P13i 去摸貓
    // 走路
    OW.walkT++;
    if (OW.walkT % P().walkEveryTicks) return;
    const nx = OW.plan[0];
    if (!nx) {
      OW.mode = 'stop'; OW.k = 0; OW.view = OW.stopView; OW.pose = OW.stopView === 'back' ? 'behind' : 'chin';
      if (!st().flags.ownerTip) OW.tipStops++;
      if (OW.tipStops > P().tipMaxStops && !st().flags.ownerTip) st().flags.ownerTip = true;
      return;
    }
    if (blocked(nx.x, nx.y) && OW.wait < P().yieldMaxTicks) { OW.wait++; return; }   // 有人要經過：先停下等
    OW.wait = 0;
    OW.plan.shift();
    OW.x = nx.x; OW.y = nx.y; OW.view = nx.view; OW.pose = null;
  }
  // 腳下金色光圈（rx7 ry2，每 4 格交換顏色）
  function drawRing(c, x, y, t) {
    const a = (t % 8) < 4;
    Px.strokeEllipse(c, x, y, 7, 2, a ? '#FFD77A' : '#D9A441');
    Px.strokeEllipse(c, x, y, 6, 2, a ? '#D9A441' : '#8A4E12');
  }
  const KEY = ['.yyy.', 'y...y', '.yyy.', '..y..', '..yy.', '..y..', '..yy.'];
  function drawKey(c, x, y) { c.fillStyle = '#FFC23D'; KEY.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'y') c.fillRect(x + i, y + j, 1, 1); }); }
  function drawThought(c, x, y) {   // 想法泡泡：兩張小牌一紅一黑
    const bx = x + 11, by = y - 12, O = Px.OUT;
    c.fillStyle = O; c.fillRect(bx - 1, by - 1, 15, 10);
    c.fillStyle = '#FFF1D6'; c.fillRect(bx, by, 13, 8); c.fillRect(bx - 2, by + 8, 2, 1);
    c.fillStyle = O; c.fillRect(bx - 3, by + 9, 1, 1);
    c.fillStyle = '#E8CFA6'; c.fillRect(bx + 2, by + 1, 4, 6); c.fillRect(bx + 7, by + 1, 4, 6);
    c.fillStyle = '#fff'; c.fillRect(bx + 2, by + 1, 3, 5); c.fillRect(bx + 7, by + 1, 3, 5);
    c.fillStyle = '#D9483A'; c.fillRect(bx + 3, by + 3, 1, 1);
    c.fillStyle = '#1E1210'; c.fillRect(bx + 8, by + 3, 1, 1);
  }
  let ownerOn = true;   // 測試用開關（比較有沒有巡桌時收入一樣）
  function overlayDraw(c, tick) {
    if (!on() || !ownerOn) return;
    if (OW.key !== layoutKey()) resetOwner();
    if (OW.last < 0) OW.last = tick;
    let n = Math.min(8, Math.max(0, tick - OW.last));   // 每 125ms 一格（切背景回來最多補 8 格）
    OW.last = tick;
    while (n-- > 0) stepOwner();
    const g = Avatar.myG({ phase: 7 });
    const t = tick;
    if (OW.mode === 'catpet' && typeof Cat !== 'undefined') {   // P13i 蹲下摸貓：光圈 → 人＋貓＋手（js/cat.js）→ 鑰匙；蹲下時不出想法泡泡
      drawRing(c, OW.x + 6, OW.y + 16, t);
      if (Cat.drawBoss(c, g, OW.x, OW.y + 16, OW.trip ? OW.trip.dir : -1, t)) { drawKey(c, OW.x + 3, OW.y + 16 - 23 + ((t >> 2) % 2)); return; }
    }
    const walking = (OW.mode === 'walk' && OW.plan.length && OW.wait === 0) || ((OW.mode === 'trip' || OW.mode === 'tripBack') && OW.wait === 0);
    const walk = walking ? (((t >> 1) % 2) ? 1 : 2) : 0;
    const nod = OW.mode === 'stop' && OW.k >= P().stopTicks - 6 && OW.k < P().stopTicks - 3 ? 1 : 0;
    drawRing(c, OW.x + 6, OW.y + 16, t);
    Avatar.drawFull(c, g, OW.x, OW.y + (walk === 1 ? -1 : 0) + nod, OW.view === 'back' ? null : t, { view: OW.view, walk, pose: OW.pose });
    drawKey(c, OW.x + 3, OW.y - 10 + ((t >> 2) % 2));
    if (OW.mode === 'stop' && OW.k > 2) drawThought(c, OW.x, OW.y);
  }
  function overlayTags(setTag) {
    if (!on() || !ownerOn) return;
    // 新手第一次：停下時腳邊出「點老闆 → 換造型」（點過老闆或停過幾次就不再出）
    if (OW.mode === 'stop' && !st().flags.ownerTip) {
      const cx = OW.x + 6, cy = OW.y + 19, el = setTag('ownerTip', cx, cy, 'tag ownertip', '點老闆 → 換造型');
      // 牌子不超出畫面左右邊（老闆停在最左邊時會被切掉）
      const hw = el && el.offsetWidth ? el.offsetWidth / Scene.scale / 2 : 0;
      if (hw) setTag('ownerTip', Math.max(hw + 1, Math.min(195 - hw - 1, cx)), cy, 'tag ownertip', '點老闆 → 換造型');
    }
  }
  function overlayTap(lx, ly) {
    if (!on() || !ownerOn || ED) return false;
    if (Scene.hitGuest(lx, ly)) return false;   // 點到客人優先（老闆停在右邊時點擊範圍會蓋到遠側座位客人）
    const pad = P().tapPad;
    if (lx >= OW.x - pad && lx <= OW.x + 12 + pad && ly >= OW.y - 10 - pad && ly <= OW.y + 17 + pad) {
      if (typeof UI !== 'undefined' && (UI.modalOpen() || UI.sheetOpen)) return false;
      open('owner');
      return true;
    }
    return false;
  }

  // ================= 參觀好友：櫃台後面站著好友的化身（d6）=================
  // Px.drawDesk 的 who：x,y＝原本櫃台人員的位置；只畫到第 13 列（下面被櫃台擋住），每 8 秒揮一次手
  function counterDrawer(pub, tt, frameMs) {
    const g = Avatar.gOfPub(pub, { phase: 9 });
    const cyc = Math.max(8, Math.round(P().waveEverySec * 1000 / frameMs));
    const k = tt % cyc;
    const wave = k < Math.max(2, Math.round(cyc / 6)) && (k >> 1) % 2 === 0;
    return (c, x, y) => Avatar.drawFull(c, g, x, y, tt, { pose: wave ? 'wave' : null, maxRow: 13 });
  }

  // ================= 每幀 =================
  let chkAcc = 1e9, prevAcc = 0;
  function frame(dtMs) {
    if (!on()) return;
    chkAcc += dtMs;
    if (chkAcc >= P().checkSec * 1000) { chkAcc = 0; Avatar.check(); updateNavDot(); }
    if (ED) { prevAcc += dtMs; if (prevAcc >= 125) { prevAcc = 0; ED.t++; drawPrev(); } }
  }
  function init() {
    if (typeof Avatar === 'undefined' || !Avatar.on()) return;
    Scene.addOverlay({ draw: overlayDraw, tags: overlayTags, tap: overlayTap });
    Bus.on('avatarUnlock', e => {
      const names = e.keys.map(Avatar.partName).filter(Boolean);
      if (!names.length) return;
      const txt = names.length > 2 ? names.slice(0, 2).join('、') + ' 等 ' + names.length + ' 種' : names.join('、');
      UI.toast(H().avatarUnlock.replace('{part}', txt));   // toast 用 textContent
      updateNavDot();
      if (ED) render();
    });
    updateNavDot();
  }

  return {
    init, frame, open, close, render, headHtml, updateClub, acctHtml, updateAcct, paintSelf, pubHead, counterDrawer, updateNavDot,
    get isOpen() { return !!ED; },
    get ED() { return ED; },
    get owner() { return { x: OW.x, y: OW.y, mode: OW.mode, lane: OW.lane, view: OW.view, pose: OW.pose, wait: OW.wait }; },
    forceCatTrip() { if (OW.mode !== 'rest' && OW.mode !== 'stop') return false; OW.mode = 'rest'; OW.laps = 1e9; const P0 = CONFIG_CATS.petCat.bossChance; CONFIG_CATS.petCat.bossChance = 2; const r = maybeCatTrip(); CONFIG_CATS.petCat.bossChance = P0; return r; },   // 測試用：馬上去摸貓
    setOwner(v) { ownerOn = !!v; },
    get hintOn() { return hintOn; },
  };
})();
