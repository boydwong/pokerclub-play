// M3 背景音樂：設定（開關、選曲、音量）、喇叭鈕、設定分頁「背景音樂」區塊
// - 音樂引擎在 js/music.js（window.PCMusic）；可調數字在 js/config.js 的 CONFIG_MUSIC
// - 設定只存在這台裝置：localStorage「<存檔 key>_music」（不放進遊戲存檔、不上雲端）
// - 預設開：瀏覽器規定要先點一下才有聲音，所以第一次點畫面任何地方才開始放
// - 出任何錯都安靜失敗（不跳錯誤、不影響遊戲）；音樂排程跟遊戲迴圈分開，不會拖慢遊戲
const MusicUI = (() => {
  const C = typeof CONFIG_MUSIC !== 'undefined' ? CONFIG_MUSIC : { defaultOn: true, defaultTrack: 'jazz', defaultVolume: 0.6, tracks: [], cycle: { name: '輪流播放', desc: '' }, cycleCheckSec: 2 };
  const KEY = () => ((typeof CONFIG !== 'undefined' && CONFIG.save && CONFIG.save.key) || 'pokerclub') + '_music';
  const E = () => (typeof PCMusic !== 'undefined' ? PCMusic : null);
  const AC_OK = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext) && !!E();
  // 聖誕節期間（js/config.js 的 CONFIG_XMAS，玩家本機日期）：選單多一首聖誕歌，沒自己選過曲目的人預設放它
  const inXmas = () => {
    try {
      const X = typeof CONFIG_XMAS !== 'undefined' ? CONFIG_XMAS : null, d = new Date();
      if (!X || X.on === false || !X.from || !X.to) return false;
      const now = (d.getMonth() + 1) * 100 + d.getDate(), a = X.from[0] * 100 + X.from[1], b = X.to[0] * 100 + X.to[1];
      return a <= b ? now >= a && now <= b : now >= a || now <= b;   // 跨年（例如 12/20～1/1）也算得對
    } catch (e) { return false; }
  };
  const XT = C.xmasTrack && inXmas() && typeof PCMusic !== 'undefined' && PCMusic._songs && PCMusic._songs[C.xmasTrack.id] ? C.xmasTrack : null;
  const tracks = () => (XT ? [XT].concat(C.tracks) : C.tracks);
  const ids = () => tracks().map(t => t.id);
  const validTrack = v => v === 'cycle' || ids().indexOf(v) >= 0;

  // ---- 設定（跟裝置走）----
  const readSet = () => {
    const def = C.defaultTrack || 'jazz';
    const d = { on: C.defaultOn !== false, track: XT ? XT.id : def, vol: C.defaultVolume == null ? 0.6 : C.defaultVolume, picked: false };
    try {
      const o = JSON.parse(localStorage.getItem(KEY()) || 'null');
      if (o && typeof o === 'object') {
        if (typeof o.on === 'boolean') d.on = o.on;
        // picked＝玩家自己點過曲目。舊設定沒有這個欄位：存的不是原本預設曲，就當作玩家選過
        const picked = o.picked === true || (o.picked === undefined && typeof o.track === 'string' && o.track !== def);
        // 存的曲目現在不存在（例如過了聖誕節的聖誕歌）→ 退回預設；聖誕期間沒選過的人放聖誕歌
        if (picked && validTrack(o.track)) { d.track = o.track; d.picked = true; }
        if (typeof o.vol === 'number' && isFinite(o.vol)) d.vol = Math.max(0, Math.min(1, o.vol));
      }
    } catch (e) { /* 忽略：用預設 */ }
    return d;
  };
  const set = readSet();
  function saveSet() { try { localStorage.setItem(KEY(), JSON.stringify({ on: set.on, track: set.track, vol: set.vol, picked: !!set.picked })); } catch (e) { /* 忽略 */ } }

  // ---- 播放控制 ----
  let halted = false;       // 擋門畫面出現後：不再放任何音樂（重新整理才恢復）
  let paused = false;       // 這個分頁停住中（輪到別的分頁，js/state.js Tab）
  let resumeId = null;      // 停住前正在放哪一首（null＝沒在放）
  let started = false;      // 這次開遊戲已經開始放過，而且聲音真的出來了（之後點畫面不會再觸發）
  let cycleTimer = null, cycleStart = 0, cycleId = null;
  const safe = f => { try { return f(); } catch (e) { return null; } };
  function nextOf(id) { const a = ids(); return a[(a.indexOf(id) + 1) % a.length]; }
  function trackToPlay() { return set.track === 'cycle' ? (cycleId || ids()[0]) : set.track; }
  function playNow(id) {
    const M = E(); if (halted || paused || !M || !AC_OK) return;
    safe(() => {
      M.setVolume(set.vol);
      const pr = M.play(id);
      if (pr && pr.catch) pr.catch(() => {});
      started = true;
      if (set.track === 'cycle') { cycleId = id; cycleStart = M.ctx ? M.ctx.currentTime : 0; ensureCycle(); } else stopCycle();
    });
    refresh();
  }
  function stopNow() {
    const M = E(); stopCycle();
    if (M) safe(() => M.stop());
    refresh();
  }
  // 輪流播放：用音訊時鐘算這首放完了沒（切到背景分頁暫停時時鐘也停，不會亂跳）
  function ensureCycle() {
    if (cycleTimer) return;
    cycleTimer = setInterval(() => safe(() => {
      const M = E();
      if (!M || !M.ctx || set.track !== 'cycle' || !M.current()) return;
      const len = (M.info(M.current()) || {}).seconds || 90;
      if (M.ctx.currentTime - cycleStart >= len) playNow(nextOf(M.current()));
    }), (C.cycleCheckSec || 2) * 1000);
  }
  function stopCycle() { if (cycleTimer) { clearInterval(cycleTimer); cycleTimer = null; } }

  // 第一次點畫面：設定是開的就開始放（點喇叭鈕、音樂區自己的按鈕時交給它們處理）
  const GESTURES = ['click', 'touchend', 'keydown'];
  // 只認玩家真的點（程式自己觸發的 click 瀏覽器不算「使用者點擊」，聲音解鎖不了）
  function onFirstGesture(e) {
    if (e && e.isTrusted === false) return;
    const M = E();
    if (started && M && M.ctx && M.ctx.state === 'running') { unhook(); return; }
    const t = e && e.target;
    if (t && t.closest && t.closest('#musBtn, .mus-box')) return;
    if (!set.on) return;   // 靜音：點畫面不會自己響（之後按喇叭鈕才開）
    if (M && M.current()) { safe(() => M.unlock()); return; }   // 已經在放但聲音被瀏覽器擋住：這次點擊再解鎖一次
    playNow(trackToPlay());
  }
  function hook() { GESTURES.forEach(ev => document.addEventListener(ev, onFirstGesture, true)); }
  function unhook() { GESTURES.forEach(ev => document.removeEventListener(ev, onFirstGesture, true)); }

  // 擋門畫面（state.js 的 Gate.stop）：停掉音樂、點畫面不再觸發；不改玩家的開關設定，重新整理後照舊
  function halt() {
    if (halted) return;
    halted = true;
    safe(unhook);
    safe(stopNow);
  }

  // 分頁停住（true）：停音樂，不改玩家的開關。接手（false）：設定重讀一次（可能在另一個分頁改過），
  // 開著、而且停住前有在放才接著放；還沒點過畫面的不硬播，照舊等第一次點擊（iOS 規定）
  function pause(v) {
    if (halted || paused === v) return;
    if (v) { const M = E(); resumeId = M ? safe(() => M.current()) : null; paused = true; safe(stopNow); return; }
    paused = false;
    Object.assign(set, readSet());
    const id = resumeId; resumeId = null;
    started = false; safe(hook);             // 萬一瀏覽器擋住聲音，下次點畫面再解鎖
    if (set.on && id) playNow(set.track === 'cycle' ? id : set.track); else refresh();
  }

  // ---- 對外操作 ----
  function toggle() {
    set.on = !set.on; saveSet();
    if (set.on) playNow(trackToPlay()); else stopNow();
  }
  function pick(id) {
    if (!validTrack(id)) return;
    set.track = id; set.on = true; set.picked = true; saveSet();
    const M = E(), cur = M ? safe(() => M.current()) : null;
    if (id === 'cycle' && cur) {   // 改成輪流：正在放的這首不中斷，放完一輪再換下一首
      cycleId = cur; cycleStart = safe(() => M.ctx.currentTime) || 0; ensureCycle(); refresh(); return;
    }
    if (id !== 'cycle' && cur === id) { stopCycle(); refresh(); return; }   // 點正在放的那首：照放，不重頭
    playNow(id === 'cycle' ? ids()[0] : id);
  }
  function setVol(v, save) {
    set.vol = Math.max(0, Math.min(1, v));
    const M = E(); if (M) safe(() => M.setVolume(set.vol));
    if (save) saveSet();
    const box = document.querySelector('#sheet .mus-box'), n = Math.round(set.vol * 100);
    if (box && box.querySelector('.mus-vv')) { box.querySelector('.mus-vv').textContent = n; box.querySelector('.mus-vol input').style.setProperty('--v', n + '%'); }
  }

  // ---- 小圖（像素風，畫法同 js/pixel.js 的 ICONS）----
  function addIcons() {
    if (typeof Px === 'undefined' || !Px.ICONS) return;
    const p = { o: '#160D08', w: '#FFD77A', r: '#FF5A47' };
    Px.ICONS.spk = { p, r: ['......o.....', '.....oo.....', '....owo...w.', '...owwo.w..w', 'ooowwwo..w.w', 'owwwwwo..w.w', 'owwwwwo..w.w', 'ooowwwo..w.w', '...owwo.w..w', '....owo...w.', '.....oo.....', '......o.....'] };
    Px.ICONS.spkOff = { p: { o: '#160D08', w: '#9C8A74', r: '#FF5A47' }, r: ['......o.....', '.....oo.....', '....owo.....', '...owwo.....', 'ooowwwo.r..r', 'owwwwwo..rr.', 'owwwwwo..rr.', 'ooowwwo.r..r', '...owwo.....', '....owo.....', '.....oo.....', '......o.....'] };
    Px.ICONS.note = { p: { n: '#FFD77A', d: '#D98A1E' }, r: ['..............', '.....nnnnnnnn.', '.....dddddddd.', '.....n......n.', '.....n......n.', '.....n......n.', '.....n......n.', '.....n......n.', '..nnnn...nnnn.', '.nnnnn..nnnnn.', '.nnnnn..nnnnn.', '..ddd....ddd..', '..............', '..............'] };
  }

  // ---- 喇叭鈕（畫面右上，HUD 第二列最右邊；開／靜音）----
  let btn = null;
  function makeBtn() {
    btn = document.createElement('button');
    btn.id = 'musBtn'; btn.className = 'mus-btn'; btn.type = 'button';
    btn.innerHTML = '<span class="mus-in px"><canvas width="12" height="12"></canvas></span>';
    btn.addEventListener('click', e => { e.stopPropagation(); toggle(); });
    const host = document.querySelector('.hud .heat') || document.querySelector('.hud-in') || document.body;
    host.appendChild(btn);
  }
  function paintBtn() {
    if (!btn) return;
    const on = set.on && AC_OK;
    const icon = on ? 'spk' : 'spkOff';
    const cv = btn.querySelector('canvas');
    if (cv._icon !== icon && typeof Px !== 'undefined' && Px.ICONS[icon]) { Px.paintIcon(cv, icon); cv._icon = icon; }
    btn.classList.toggle('off', !on);
    btn.setAttribute('aria-label', on ? '背景音樂：開（點一下靜音）' : '背景音樂：關（點一下打開）');
    btn.title = on ? '背景音樂：開' : '背景音樂：關';
  }

  // ---- 設定分頁「背景音樂」區塊（ui.js 的 buildSettings 呼叫；選歌收在 data-fold="mus" 裡，開合由 ui.js 管）----
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function clubHtml() {
    if (!AC_OK) return `<div class="mus-box px"><div class="mus-h"><canvas data-icon="note" width="14" height="14"></canvas>背景音樂</div><div class="mus-na">這個瀏覽器不支援背景音樂，遊戲照常可以玩。</div></div>`;
    const row = (id, nm, ds) => `<button class="mus-row" data-act="music" data-v="${id}"><span class="mus-mid"><span class="mus-nm">${esc(nm)}</span><span class="mus-ds">${esc(ds)}</span></span><span class="mus-st"></span></button>`;
    const v = Math.round(set.vol * 100);
    return `<div class="mus-box px">
      <div class="mus-h"><span class="ic px"><canvas data-icon="note" width="14" height="14"></canvas></span><span class="mus-ti">背景音樂<small class="mus-tip">只記在這台裝置</small></span><button class="mus-tg px" data-act="musicToggle"></button></div>
      <label class="mus-vol"><span>音量</span><input type="range" min="0" max="100" step="1" value="${v}" style="--v:${v}%" aria-label="背景音樂音量"><b class="mus-vv num">${v}</b></label>
      <button class="cl-fold mus-pick px" data-act="fold" data-v="mus" data-more="換一首 ▾" aria-expanded="false"><span class="mus-now"></span><u>換一首 ▾</u></button>
      <div class="mus-list hidden" data-fold="mus">${tracks().map(t => row(t.id, t.name, t.desc)).join('')}${row('cycle', C.cycle.name, C.cycle.desc)}</div>
    </div>`;
  }
  // 更新播放中標示（狀態有變才改字，不會一直重畫）
  function updateClub(root) {
    root = root || document.querySelector('#sheet');
    const box = root && root.querySelector('.mus-box');
    if (!box || !AC_OK) return;
    const M = E(), cur = M ? safe(() => M.current()) : null;
    box.querySelectorAll('.mus-row').forEach(r => {
      const id = r.dataset.v, sel = set.track === id;
      const playing = set.on && (id === 'cycle' ? sel && !!cur : cur === id);
      const txt = playing ? (id === 'cycle' ? '輪流中' : '播放中') : sel ? (set.on ? '已選・點畫面就放' : '已選') : '';
      r.classList.toggle('sel', sel); r.classList.toggle('on', playing);
      const st = r.querySelector('.mus-st');
      if (st.textContent !== txt) st.textContent = txt;
    });
    // 收合列：現在選的是哪一首
    const now = box.querySelector('.mus-now'), nm = (set.track === 'cycle' ? C.cycle : tracks().find(t => t.id === set.track) || C.cycle).name;
    const nt = nm + (!set.on ? '・關著' : cur ? (set.track === 'cycle' ? '・輪流中' : cur === set.track ? '・播放中' : '') : '');
    if (now && now.textContent !== nt) now.textContent = nt;
    const tg = box.querySelector('.mus-tg'), tt = set.on ? '開' : '關';
    if (tg && tg.textContent !== tt) { tg.textContent = tt; tg.classList.toggle('off', !set.on); }
  }
  function refresh() { paintBtn(); safe(() => updateClub()); }

  // 設定面板裡的點擊（ui.js 的 onSheetClick 先交給這裡；處理了回 true）
  function onAct(act, b) {
    if (act === 'music') { pick(b.dataset.v); return true; }
    if (act === 'musicToggle') { toggle(); return true; }
    return false;
  }

  function init() {
    safe(addIcons);
    safe(makeBtn);
    paintBtn();
    hook();
    // 音量滑桿：拖的時候即時改音量，放開才存
    const sh = document.getElementById('sheet');
    if (sh) {
      sh.addEventListener('input', e => { if (e.target.matches && e.target.matches('.mus-vol input')) setVol(+e.target.value / 100, false); });
      sh.addEventListener('change', e => { if (e.target.matches && e.target.matches('.mus-vol input')) setVol(+e.target.value / 100, true); });
    }
  }
  try { init(); } catch (e) { /* 音樂出錯不影響遊戲 */ }

  return { clubHtml, updateClub, onAct, toggle, pick, halt, pause, settings: () => Object.assign({}, set), started: () => started };
})();
