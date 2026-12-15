// P11b 好友來店的畫面：頭上藍色名牌、進門橫幅、離開泡泡、點好友化身開好友小卡、好友頁「今天來過你店裡」
// 照 design/mockup-avatar.html d1（.plate.friend、.banner）與 docs/美術規範.md 14-6。規則在 js/friendvisit.js
// 好友的暱稱是別人輸入的：一律用 textContent（不經過 innerHTML）
const FriendVisitUI = (() => {
  const st = () => Game.S;
  const H = () => CONFIG_SOCIAL.hints;
  const P = () => CONFIG_SOCIAL.visitProto;
  const on = () => typeof FriendVisit !== 'undefined' && FriendVisit.on();

  // ================= 場景：名牌、離開泡泡 =================
  const leaving = [];   // 剛離開的好友 { g, x, y, until（performance.now 毫秒）}
  // 夾在場景範圍內（坐右側座位時名牌、泡泡不被切掉）
  function clampX(e) {
    const W = e.parentNode ? e.parentNode.clientWidth : 0;
    if (!W) return;
    const half = e.offsetWidth / 2, l = parseFloat(e.style.left);
    const v = Math.max(half + 2, Math.min(W - half - 2, l));
    if (v !== l) e.style.left = v + 'px';
  }
  function plate(setTag, key, x, y, text) {
    const e = setTag(key, x, y, 'plate friend', '');
    if (e.textContent !== text) e.textContent = text;
    clampX(e);
  }
  function overlayTags(setTag) {
    if (!on()) return;
    const s = st();
    // 在店裡的好友（走進來的跟著走、坐下的在座位上）：頭頂上方 3 格藍名牌
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (!g.friend) return;
      let x, y;
      if (g.phase === 'walkIn') {
        if (!g._path) return;
        const p = g._path[Math.min(g._path.length - 1, Math.floor(g.d || 0))];
        if (!p) return;
        x = p.x; y = p.y;
      } else [x, y] = Scene.seatPos(ti, g.seat);
      plate(setTag, 'fvp' + g.id, x + 6, y - 3, g.ownerName);
    }));
    // 離開中的好友：前 3 秒頭上泡泡「下次換你來我店裡！」，之後照樣掛名牌走出去
    const now = performance.now();
    for (let i = leaving.length - 1; i >= 0; i--) {
      const L = leaving[i];
      const w = Sim.leavers.find(q => q.g === L.g);
      if (!w && now >= L.until) { leaving.splice(i, 1); continue; }
      let x = L.x, y = L.y;
      if (w) { const p = w.path[Math.min(w.path.length - 1, Math.floor(w.d))]; if (p) { x = p.x; y = p.y; } }
      if (now < L.until) {
        const e = setTag('fvs' + L.g.id, x + 6, y - 4, 'say blue fv-say', '');
        if (e.textContent !== H().friendLeave) e.textContent = H().friendLeave;
        clampX(e);
      } else plate(setTag, 'fvp' + L.g.id, x + 6, y - 3, L.g.ownerName);
    }
  }
  function onLeave(e) {
    const g = e && e.guest;
    if (!g || !g.friend) return;
    const ti = st().tables.indexOf(e.table);
    const [x, y] = ti >= 0 ? Scene.seatPos(ti, g.seat) : [Scene.TABLE_CX, Scene.sceneH() - 30];
    leaving.push({ g, x, y, until: performance.now() + P().leaveSaySec * 1000 });
    if (leaving.length > 12) leaving.shift();
  }

  // ================= 點好友化身 → 好友小卡（js/helpui.js 的，有「去參觀他的店」）=================
  // 點擊順序：心願泡泡（P10UI）→ 巡桌老闆（AvatarUI，點到客人時讓給客人）→ 這裡（好友）→ 一般客人／桌子
  function overlayTap(lx, ly) {
    if (!on()) return false;
    const h = Scene.hitGuest(lx, ly);
    if (!h || !h.g.friend) return false;
    if (typeof UI !== 'undefined' && (UI.modalOpen() || UI.sheetOpen)) return false;
    openCard(h.g.uid);
    return true;
  }
  function openCard(uid) {
    if (typeof HelpUI === 'undefined') return false;
    if (HelpUI.openCard(uid)) return true;
    // 好友清單還沒讀過（剛開遊戲、快取還新所以沒重讀）：讀一次再開；讀不到就說一聲
    if (!Social.bound()) { UI.toast('綁定 Google 後才能看好友資料'); return false; }
    Social.loadFriends(false).then(() => { if (!HelpUI.openCard(uid)) UI.toast('讀不到這位好友的資料，請稍後再試'); });
    return false;
  }

  // ================= 進門橫幅「{name} 來捧場了！」（地圖上方，幾秒後消失）=================
  let banEl = null, banTimer = 0;
  function showBanner(e) {
    const map = document.getElementById('map');
    if (!map || !e || !e.names || !e.names.length) return;
    if (banEl) { banEl.remove(); clearTimeout(banTimer); }
    const el = document.createElement('div');
    el.className = 'fv-banner px';
    const tpl = e.n > 1 ? H().friendArriveN : H().friendArrive;
    const [a, b] = tpl.split('{name}');
    if (a) el.appendChild(document.createTextNode(a));
    const nm = document.createElement('b');
    nm.textContent = e.names[0];
    el.appendChild(nm);
    el.appendChild(document.createTextNode(String(b || '').replace('{n}', String(e.n - 1))));
    map.appendChild(el);
    banEl = el;
    banTimer = setTimeout(() => { el.remove(); if (banEl === el) banEl = null; }, P().bannerSec * 1000);
  }

  // ================= 好友頁「今天來過你店裡：小明、阿嘉」=================
  function visitedLine() {
    if (!on()) return null;
    const names = FriendVisit.visitedNames();
    if (!names.length) return null;
    const d = document.createElement('div');
    d.className = 'fr-visited';
    d.textContent = '今天來過你店裡：' + names.join('、');
    return d;
  }

  function frame(dtMs) { if (on()) FriendVisit.tick(dtMs); }
  function init() {
    if (!on()) return;
    Scene.addOverlay({ tags: overlayTags, tap: overlayTap });
    Bus.on('friendVisit', showBanner);
    Bus.on('guestLeave', onLeave);
  }

  return {
    init, frame, openCard, visitedLine, showBanner,
    get banner() { return banEl; },
    get leaving() { return leaving.slice(); },
  };
})();
