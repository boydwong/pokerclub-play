// P13i 店貓（企劃 18 第 146～159 節；畫面照美術規範第 26 節、design/mockup-cats.html）
// 測試期間只有橘貓：事件 #46 選「正式收編」就住進店裡（js/p4.js 呼叫 Cat.adopt）。
// 純外觀：不加收入、名氣、熱度、防守，不影響客人路線、停留時間和牌局速度。
//
// 存檔 S.cats＝{ orange: 收編時間（毫秒）或 null, nick: { 品種: 名字 }, shown: [正在上班的品種，最多 3 隻] }
//   之後開「貓咪認養所」時，別的品種的「有沒有」由伺服器記（cats/{uid}），手機存檔格式不用改：
//   ownedIn() 多認得伺服器確認過的品種、shown／nick 就能放別的品種。
// 公開資料：lf 字串後面接一段 ;c{品種代號}[.{品種代號}…]（最多 3 隻；代號見 CONFIG_CATS.breeds 的 code）
//
// 畫面（都不寫進存檔）：
//   - 貓在 A 大門左邊、B 大門右邊（小墊子）、C 施工圍板上緣走、坐、睡；換區只在貓不在畫面內時換（不在玩家眼前瞬移）
//   - 點貓：坐好瞇眼、「喵」泡泡、名牌、紅色愛心（最快每 0.6 秒一顆）。點擊排在最後：按鈕、分店牌、心願泡泡、客人、牌桌都先
//   - 老闆巡完一圈有機會特地走過去蹲下摸（走路在 js/avatarui.js，這裡給目標、畫蹲下的樣子）
//   - 逛店的客人、排隊第 3 位的客人偶爾彎腰摸（全店同時最多 1 組）
//   - 不用遊戲共用的亂數（用自己的亂數），所以開不開這個功能，客人和收入都一樣
const Cat = (() => {
  const C = () => CONFIG_CATS, PC = () => CONFIG_CATS.petCat;
  const on = () => typeof CONFIG_CATS !== 'undefined' && !!CONFIG_CATS.enabled && typeof CatPx !== 'undefined';
  const st = () => (typeof Game !== 'undefined' ? Game.S : null);
  const D = () => (st() && st().cats) || null;
  const breed = id => C().breeds.find(b => b.id === id) || null;
  const byCode = ch => C().breeds.find(b => b.code === ch) || null;
  const now = () => (typeof DeviceClock !== 'undefined' ? DeviceClock.now() : Date.now());
  const LIVE = ['orange'];   // 測試期間看得到的品種（認養所開了以後才會有別的）

  // ================= 存檔 =================
  function fresh() { return { orange: null, nick: {}, shown: [] }; }
  // 有沒有這隻：橘貓看存檔；別的品種之後由伺服器確認（現在一律沒有）
  function ownedIn(c, id) { return id === 'orange' ? !!(c && c.orange) : false; }
  // 讀檔清洗：沒有 cats＝沒有貓；不認得的品種、沒有的貓、超過 3 隻、名字不合格、貓和貓同名都清掉，不報錯
  function sanitize(d, s) {
    const x = d && d.cats && typeof d.cats === 'object' && !Array.isArray(d.cats) ? d.cats : null;
    const c = fresh();
    if (x) {
      const t = x.orange;
      c.orange = typeof t === 'number' && Number.isFinite(t) && t > 0 ? Math.floor(t) : null;
      if (x.nick && typeof x.nick === 'object' && !Array.isArray(x.nick)) {
        Object.keys(x.nick).slice(0, 20).forEach(id => {
          const v = x.nick[id];
          if (!breed(id) || !ownedIn(c, id) || typeof v !== 'string' || typeof Names === 'undefined') return;
          const r = Names.check(v, C().nickMaxUnits, false);
          if (!r.err && r.name && !Object.values(c.nick).includes(r.name)) c.nick[id] = r.name;
        });
      }
      if (Array.isArray(x.shown)) x.shown.slice(0, 20).forEach(id => {
        if (typeof id === 'string' && breed(id) && ownedIn(c, id) && !c.shown.includes(id) && c.shown.length < C().maxShown) c.shown.push(id);
      });
      // 已收編但上班名單是空的（舊存檔／壞檔）：自動補上橘貓，不然貓和 #45 都救不回來
      if (c.orange && c.shown.length === 0) c.shown.push('orange');
    }
    s.cats = c;
  }
  const adopted = () => !!(D() && D().orange);
  // 事件 #46「正式收編當店貓」：記下收編時間；有空位就自動上班（企劃 152-1）
  function adopt() {
    const c = D();
    if (!c || c.orange) return false;
    c.orange = now();
    if (!c.shown.includes('orange') && c.shown.length < C().maxShown) c.shown.push('orange');
    actors = null;
    if (typeof Bus !== 'undefined') Bus.emit('catAdopt', {});
    return true;
  }
  const shownIds = () => (on() && D() ? D().shown.filter(id => ownedIn(D(), id)) : []);
  const home = () => shownIds().length > 0;
  const nickOf = id => (D() && D().nick && D().nick[id]) || (breed(id) || {}).nick || '';

  // ================= 公開資料（參觀看得到）=================
  // ;c0＝橘貓在上班；多隻用 . 隔開。沒有貓＝''（不寫這一段）
  function pubSeg() {
    const ids = shownIds().filter(id => breed(id)).slice(0, C().maxShown);
    return ids.length ? ';c' + ids.map(id => breed(id).code).join('.') : '';
  }
  const SEG_RE = /;c([0-9a-z](?:\.[0-9a-z]){0,2})(?:;|$)/;
  // 讀別人的：舊版、沒有貓、資料壞掉＝[]（當沒有貓，不顯示空位）；測試期間只認橘貓
  function parsePub(lf) {
    const m = typeof lf === 'string' && lf.length <= 200 ? SEG_RE.exec(lf) : null;
    if (!m) return [];
    const out = [];
    m[1].split('.').forEach(ch => { const b = byCode(ch); if (b && LIVE.includes(b.id) && !out.includes(b.id)) out.push(b.id); });
    return out.slice(0, C().maxShown);
  }

  // ================= 走動（企劃 152-2）=================
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; }; }
  const T = sec => Math.max(1, Math.round(sec * 8));              // 秒 → 格（一格 125ms）
  const span = (r, ab) => ab[0] + r() * (ab[1] - ab[0]);
  function zoneOf(z, H, id) {
    const Z = C().zones[z], cut = C().wideCut[id] || 0;
    return { z, x0: Z.x0, x1: Math.max(Z.x0, Z.x1 - cut), foot: H + Z.dy, noSleep: !!Z.noSleep, cushion: Z.cushion ? [Z.cushion[0], H + Z.cushion[1]] : null };
  }
  // 一隻貓在畫面上的狀態（不存檔）
  function newActor(id, r) { return { id, r, zone: 'A', x: 0, dir: 1, mode: 'sit', left: 1, zoneLeft: 1, acc: 0, tx: null, bed: false, paused: false, hold: null, tapUntil: 0, plateUntil: 0, lastHeart: -1e9, box: null }; }
  // 放進一個合法位置（坐著）：zones＝這個畫面能用的區，一區最多 1 隻
  function place(a, zones, H, list) {
    const used = list.filter(b => b !== a).map(b => b.zone);
    const free = zones.filter(z => !used.includes(z) && z !== a.zone);
    const pool = free.length ? free : zones.filter(z => !used.includes(z));
    a.zone = pool.length ? pool[Math.floor(a.r() * pool.length)] : zones[0];
    const Z = zoneOf(a.zone, H, a.id);
    a.x = Math.round(Z.x0 + a.r() * (Z.x1 - Z.x0));
    a.dir = a.r() < 0.5 ? -1 : 1;
    a.mode = 'sit'; a.left = T(span(a.r, C().sitSec)); a.zoneLeft = T(span(a.r, C().zoneSec)); a.tx = null; a.bed = false; a.acc = 0;
  }
  // 下一個動作：走 → 坐 →（一半機會）睡 → 走…；只有 B 區有小墊子可以睡（沒蓋沙發時睡 B 區的小墊子；C 區圍板上不睡）
  function nextMode(a, Z) {
    const c = C();
    if (a.mode === 'walk') { a.mode = 'sit'; a.left = T(span(a.r, c.sitSec)); return; }
    if (a.mode === 'sit' && Z.cushion && a.r() < c.sleepChance) { a.mode = 'walk'; a.bed = true; a.tx = Z.cushion[0] + 1; a.left = T(30); return; }
    a.mode = 'walk'; a.bed = false; a.tx = null; a.left = T(span(a.r, c.walkSec));
  }
  // 走一格（125ms）。opt：{ still 減少動態, near(a, Z) 有人靠近, canHop(a, Z) 貓不在畫面內（可以換區）, zones, H, list }
  function stepActor(a, opt) {
    const Z = zoneOf(a.zone, opt.H, a.id);
    if (a.x < Z.x0 || a.x > Z.x1) a.x = Math.max(Z.x0, Math.min(Z.x1, a.x));   // 版面變了：收回範圍內
    if (opt.still) { if (a.mode === 'walk') a.mode = 'sit'; return; }        // 減少動態：只坐著
    if (a.hold) { a.paused = true; if (a.mode === 'walk') { a.mode = 'sit'; a.left = T(4); } return; }   // 有人要來摸：停下坐好
    // 換區：時間到、而且貓不在畫面內才換（要穿過整間店，不能在玩家眼前瞬移）
    if (--a.zoneLeft <= 0 && opt.zones.length > 1) {
      if (opt.canHop(a, Z)) { place(a, opt.zones, opt.H, opt.list); return; }
      a.zoneLeft = T(5);
    }
    a.paused = a.mode === 'walk' && opt.near(a, Z);   // 客人走近就停下（人永遠先走）
    if (a.mode === 'walk' && !a.paused) {
      if (a.tx == null) a.tx = Math.round(Z.x0 + a.r() * (Z.x1 - Z.x0));
      a.acc += C().walkPxPerSec / 8;
      while (a.acc >= 1) {
        a.acc -= 1;
        if (a.x === a.tx) break;
        a.dir = a.tx > a.x ? 1 : -1; a.x += a.dir;
      }
      if (a.x === a.tx) {
        if (a.bed) { a.mode = 'sleep'; a.bed = false; a.tx = null; a.left = T(span(a.r, C().sleepSec)); return; }
        a.tx = null;
      }
    }
    if (a.paused) return;
    if (--a.left <= 0) {
      if (a.mode === 'sleep') { a.mode = 'walk'; a.tx = null; a.left = T(span(a.r, C().walkSec)); return; }
      nextMode(a, Z);
    }
  }

  // ================= 畫 =================
  const R = (c, x, y, w, h, k) => { c.fillStyle = k; c.fillRect(x, y, w, h); };
  const O = '#160D08';
  function cushion(c, x, y) { Px.box(c, x + 1, y + 1, 14, 4, '#B84A68', '#E88AA4'); R(c, x + 3, y + 3, 10, 1, '#8A2E4A'); }
  function zz(c, x, y) { R(c, x, y, 4, 1, '#fff'); R(c, x + 2, y + 1, 1, 1, '#fff'); R(c, x + 1, y + 2, 1, 1, '#fff'); R(c, x, y + 3, 4, 1, '#fff'); }
  // 一隻貓（姿勢、腳下影子、睡覺的 Z）；回傳畫在哪 [x, y, w, h]
  function drawActor(c, a, H, t, nowMs) {
    const Z = zoneOf(a.zone, H, a.id), tap = nowMs < a.tapUntil, sleep = a.mode === 'sleep';
    let pose = 'sit', f = 0;
    if (sleep) { pose = tap ? 'sleeppet' : 'sleep'; f = tap ? (t >> 1) % 2 : (t >> 3) % 2; }
    else if (tap) { pose = 'pet'; f = (t >> 1) % 2; }
    else if (a.mode === 'walk' && !a.paused) { pose = 'walk'; f = (t >> 1) % 2; }
    const s = CatPx.sprite(a.id, pose, f, a.dir < 0);
    const onBed = sleep && !!Z.cushion;
    const X = Math.round(a.x), y = Z.foot - s.height - (onBed ? 3 : 0);
    if (!onBed) R(c, X + 2, Z.foot - 1, s.width - 4, 1, 'rgba(0,0,0,.3)');
    c.drawImage(s, X, y);
    if (sleep) zz(c, X + 13, y - 5 - (t >> 3) % 2);
    a.box = [X, y, s.width, s.height];
    return a.box;
  }
  // ---- 愛心（美術規範 26-7）：7×6＋外框，一顆 10 格（1.25 秒），每格往上 1、左右晃 1，最後 3 格變淡 ----
  const HEART = ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrd.', '..rrd..', '...d...'], HEART_S = ['.r.r.', 'rrrrr', '.rrd.', '..d..'];
  const HP = { r: '#FF3F5E', w: '#FFDCE2', d: '#C4203F' }, HO = '#3A0812';
  const HSWAY = [0, 0, 1, 1, 1, 0, 0, -1, -1, -1], HALPHA = [1, 1, 1, 1, 1, 1, 1, .7, .45, .2];
  const heartCache = new Map();
  function heartSprite(small) {
    const k = small ? 's' : 'b';
    if (heartCache.has(k)) return heartCache.get(k);
    const rows = small ? HEART_S : HEART, w = rows[0].length, h = rows.length;
    const cv = document.createElement('canvas'); cv.width = w + 2; cv.height = h + 2; const c = cv.getContext('2d');
    const f = (a, b) => rows[b] && rows[b][a] && rows[b][a] !== '.';
    for (let b = -1; b <= h; b++) for (let a = -1; a <= w; a++) { const v = f(a, b); if (v || f(a - 1, b) || f(a + 1, b) || f(a, b - 1) || f(a, b + 1)) R(c, a + 1, b + 1, 1, 1, v ? HP[rows[b][a]] : HO); }
    heartCache.set(k, cv); return cv;
  }
  function drawHeart(c, x, y, age) {
    if (age < 0 || age > 9) return;
    c.save(); c.globalAlpha = HALPHA[age];
    c.drawImage(heartSprite(!age), x - 1 + (age ? 0 : 1) + HSWAY[age], y - 1 - age + (age ? 0 : 1));
    c.restore();
  }
  // ---- 摸貓的人（美術規範 26-7；設計稿 lowRows／low／arm／petPair）----
  // 蹲（老闆，13 高）：頭和上身照原本造型，只換最下面 2 列；彎腰（客人，14 高）：少 2 列、上身往貓移 2 格。dir＝貓在哪邊（-1 左、1 右）
  function lowRows(g, boss, dir) {
    const Rw = boss && typeof Avatar !== 'undefined' ? Avatar.rows(g, 'front', 0, null) : Px.styleRows(Px.clone(Px.BASE_FRONT), g, false), a = dir < 0 ? 1 : 10;
    [10, 11].forEach(r => { if (Rw[r][a] !== 'h') Px.setCh(Rw, r, a, '.'); });
    const m = String(Rw[14] || '').match(/[a-z]/), L = m ? m[0] : 'p';
    return boss ? Rw.slice(0, 11).concat(['.' + L.repeat(10) + '.', L + L + '.kk..kk.' + L + L]) : Rw.slice(0, 12).concat(Rw.slice(14));
  }
  function lowDraw(c, g, boss, x, y, dir) {
    const r = lowRows(g, boss, dir);
    if (boss) { Px.drawRows(c, r, x, y - 13, g, null); return; }
    Px.drawRows(c, ['............'].concat(r.slice(12)), x, y - 3, g, null);
    Px.drawRows(c, r.slice(0, 12), x + dir * 2, y - 14, g, 12);
  }
  function arm(c, g, x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const pt = []; for (let i = 0; i <= n; i++) pt.push([Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n)]);
    pt.forEach(([x, y]) => { R(c, x - 1, y, 4, 2, O); R(c, x, y - 1, 2, 4, O); });
    pt.forEach(([x, y], i) => R(c, x, y, 2, 2, i > n - 3 ? (g.s || '#F0B080') : (g.c || '#3A6EA5')));
  }
  // 人＋貓＋手（順序照 26-7：人 → 貓 → 手）。p＝{ g, boss, px 人的左緣, py 腳底, dir }，a＝貓
  function drawPetPair(c, p, a, H, t) {
    const Z = zoneOf(a.zone, H, a.id), sleep = a.mode === 'sleep', onBed = sleep && !!Z.cushion;
    const stroke = (t >> 1) % 2, f = sleep ? (t >> 1) % 2 : stroke;
    const s = CatPx.sprite(a.id, sleep ? 'sleeppet' : 'pet', f, a.dir < 0);
    const X = Math.round(a.x), cy = Z.foot - (onBed ? 3 : 0), top = cy - s.height;
    if (!p.boss) R(c, p.px + 1, p.py - 1, 10, 1, 'rgba(0,0,0,.3)');
    lowDraw(c, p.g, p.boss, p.px, p.py, p.dir);
    if (!onBed) R(c, X + 2, Z.foot - 1, s.width - 4, 1, 'rgba(0,0,0,.3)');
    c.drawImage(s, X, top);
    if (sleep) zz(c, X + 13, top - 5 - (t >> 3) % 2);
    const sx = p.px + (p.dir < 0 ? 1 : 9) + (p.boss ? 0 : p.dir * 2), sy = p.boss ? p.py - 4 : p.py - 5;
    arm(c, p.g, sx, sy, X + (s.hx || 6) - 1 + stroke, top + (sleep ? 2 : 1) + (sleep ? 0 : f));
    a.box = [X, top, s.width, s.height];
  }

  // ================= 自己店裡 =================
  let actors = null, actorsKey = '', last = -1, hearts = [], R0 = rng(0x5eed1);
  const ZONES = ['A', 'B', 'C'];
  const H = () => Scene.sceneH();
  const reduced = () => !!Scene.reducedMotion;
  function ensureActors() {
    const ids = shownIds(), key = ids.join(',');
    if (actors && key === actorsKey) return actors;
    const old = actors || [];
    actorsKey = key;
    actors = ids.map((id, i) => old.find(a => a.id === id) || newActor(id, rng(0xC47 + i * 7919 + (id.charCodeAt(0) << 8))));
    actors.forEach(a => { if (!old.includes(a)) place(a, ZONES, H(), actors); });
    return actors;
  }
  // 貓在畫面內嗎（換區只在看不到時換）
  function inView(a) {
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (Scene.atLeft && Scene.atLeft()) return false;
    const foot = zoneOf(a.zone, H(), a.id).foot;   // 用現在的位置算（不用上一格畫的框）
    return Scene.toScreen(a.x, foot).inView || Scene.toScreen(a.x, foot - 14).inView;
  }
  function near(a, Z) {
    const [dx, dy] = C().nearPx, top = Z.foot - 16;
    return Scene.movers().some(m => Math.abs(m.x - a.x) < dx && Math.abs(m.y - top) < dy);
  }
  const optOwn = () => ({ still: reduced(), near, canHop: a => !inView(a), zones: ZONES, H: H(), list: actors });
  let heartsMade = 0;   // 測試用：總共冒過幾顆
  function addHeart(x, y, tk) { if (reduced()) return; heartsMade++; hearts.push({ x, y, t0: tk }); if (hearts.length > 12) hearts.shift(); }
  // 每格：畫在走動的人之前（地板、分店牌 → 貓 → 走路的人）
  function under(c, tick) {
    if (!home()) { endGuest(); actors = null; return; }
    ensureActors();
    if (last < 0 || tick < last) last = tick;
    let n = Math.min(8, Math.max(0, tick - last)); last = tick;
    while (n-- > 0) { actors.forEach(a => stepActor(a, optOwn())); stepGuest(); }
    const h = H(), nowMs = performance.now();
    const Bz = zoneOf('B', h, 'orange');
    cushion(c, Bz.cushion[0], Bz.cushion[1]);   // B 區的小墊子（沒蓋沙發時貓睡這裡）
    actors.forEach(a => { if (a.hold && a.hold.drawn) return; drawActor(c, a, h, reduced() ? 0 : tick, nowMs); });
  }
  // 最上層：摸貓的客人、愛心（比名牌、按鈕低一層）
  function draw(c, tick) {
    if (!home() || !actors) return;
    if (G && G.phase === 'pet') drawPetPair(c, G.person(), G.a, H(), tick);
    else if (G && G.phase !== 'pet' && G.walker) Px.drawWalker(c, { g: G.g, st: G.walker }, tick);
    hearts = hearts.filter(q => tick - q.t0 <= 9);
    hearts.forEach(q => drawHeart(c, q.x, q.y, tick - q.t0));
  }
  // 泡泡「喵」和名牌（DOM，textContent 等級：只放設定檔裡的字和檢查過的名字；不擋點擊）
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  function tagsOf(setTag, list, S, Wd, nowMs, nickFn, keyPre) {
    list.forEach((a, i) => {
      if (!a.box) return;
      const [x, y, w, h] = a.box, cx = x + w / 2, m = 30 / S, clamp = v => Math.max(m, Math.min(Wd - m, v));
      if (nowMs < a.tapUntil) setTag(keyPre + 'b' + i, clamp(cx), y - 5 / S, 'ct-bub', esc((breed(a.id) || {}).meow || '喵'));
      if (nowMs < a.plateUntil) {
        const side = a.zone === 'A';
        setTag(keyPre + 'p' + i, clamp(side ? cx + 19 : cx), side ? y + 1 : y + h + 5 / S, 'ct-plate', esc(nickFn(a.id)));
      }
    });
  }
  function tags(setTag) { if (home() && actors) tagsOf(setTag, actors, Scene.scale, 195, performance.now(), nickOf, 'cat'); }
  // 點貓：44×44px 範圍。由 Scene 在客人、牌桌、娛樂桌都沒點到時才問（排在最後）
  function hitActor(list, lx, ly, S) {
    const half = C().hitPx / 2 / S;
    let best = null, bd = 1e9;
    list.forEach(a => {
      if (!a.box) return;
      const cx = a.box[0] + a.box[2] / 2, cy = a.box[1] + a.box[3] / 2, dx = Math.abs(lx - cx), dy = Math.abs(ly - cy);
      if (dx <= Math.max(half, a.box[2] / 2) && dy <= Math.max(half, a.box[3] / 2) && dx + dy < bd) { bd = dx + dy; best = a; }
    });
    return best;
  }
  function tapReact(a, tk, Wd) {
    const t = performance.now();
    a.tapUntil = t + C().tapPetMs; a.plateUntil = t + C().plateMs;
    if (t - a.lastHeart >= C().tapHeartGapSec * 1000) {
      a.lastHeart = t;
      const b = a.box, hx = b[0] + (b[0] > Wd * 2 / 3 ? -18 : 20);
      return { x: hx, y: b[1] - 3, t0: tk };
    }
    return null;
  }
  function tapLast(lx, ly) {
    if (!home() || !actors) return false;
    const a = hitActor(actors, lx, ly, Scene.scale);
    if (!a) return false;
    const h = tapReact(a, Scene.tick, 195);
    if (h) addHeart(h.x, h.y, h.t0);
    taps++;
    return true;
  }
  let taps = 0;

  // ================= 老闆來摸（走路在 js/avatarui.js）=================
  let bossLast = {};   // 品種 → 上次被老闆摸的時間（performance.now）
  // 門口附近（場景最下面 60 格：進門、走到右側直走道、付帳離場那一段）有客人在走＝不出發（人永遠先走；別處的客人在路上遇到再讓路）
  function doorBusy() {
    const lim = H() - 60, near = p => p && p.y >= lim;
    if (st().tables.some(t => t.guests.some(g => g.phase === 'walkIn' && g._path && near(g._path[Math.min(g._path.length - 1, Math.floor(g.d || 0))])))) return true;
    return typeof Sim !== 'undefined' && Sim.leavers.some(L => near(L.path[Math.min(L.path.length - 1, Math.floor(L.d))]));
  }
  // 巡完一圈後問：要不要去摸？要的話回傳目標（人的左上角 x、站著的上緣 top、蹲下的腳底 foot、貓在哪邊 dir），並請貓停下等
  function bossTarget(ox, oy) {
    if (!home() || !actors || reduced() || G || doorBusy()) return null;
    const P = PC(), h = H(), laneTop = h - 38, t = performance.now();
    const cand = actors.filter(a => !a.hold && (a.zone === 'A' || a.zone === 'B') && t - (bossLast[a.id] || -1e9) >= P.bossCatGapSec * 1000);
    for (const a of cand) {
      const Z = zoneOf(a.zone, h, a.id);
      let px, foot, dir;
      if (a.zone === 'A') { px = Math.round(a.x) + 12; foot = h - 21; dir = -1; if (px + 11 > 88) continue; }   // 人的右緣不超過 x88（客人進出門走 x90～101）
      else { px = 157; foot = Z.foot; dir = 1; }
      const dist = Math.abs(Scene.AISLE_X - ox) + Math.abs(laneTop - oy) + Math.abs(Scene.AISLE_X - px) + Math.abs(foot - 16 - laneTop);
      if (dist > P.bossMaxTripPx) continue;
      a.hold = { by: 'boss' };
      return { px, top: foot - 16, foot, dir, laneTop, zone: a.zone, id: a.id };
    }
    return null;
  }
  const bossActor = () => (actors || []).find(a => a.hold && a.hold.by === 'boss') || null;
  // 老闆到了：開始摸（之後由 AvatarUI 每格呼叫 bossPetTick）
  function bossArrive() { const a = bossActor(); if (!a) return false; a.hold.drawn = true; bossLast[a.id] = performance.now(); return true; }
  // 第 k 格（從 0 起）：到了冒愛心的時間就冒一顆（貓睡著只冒 1 顆）
  function bossPetTick(k, tk) {
    const a = bossActor(); if (!a || !a.box) return;
    const P = PC(), at = (a.mode === 'sleep' ? P.bossHeartsSec.slice(0, 1) : P.bossHeartsSec).map(s => Math.round(s * 8));
    if (!at.includes(k)) return;
    const b = a.box, side = a.zone === 'A' ? -1 : 1;   // 放在人的另一邊
    addHeart(side < 0 ? b[0] - 4 : b[0] + 10, (zoneOf(a.zone, H(), a.id).foot) - (a.mode === 'sleep' ? 17 : 15), tk);
  }
  function drawBoss(c, g, px, foot, dir, tick) {
    const a = bossActor(); if (!a) return false;
    drawPetPair(c, { g, boss: true, px, py: foot, dir }, a, H(), reduced() ? 0 : tick);
    return true;
  }
  function bossRelease() { const a = bossActor(); if (a) { a.hold = null; a.paused = false; } }
  const bossHeld = () => !!bossActor();
  // B 區摸到一半有人要經過（進門轉彎會碰到腳邊）→ 站起來讓開
  function bossShouldYield(px, foot) {
    const a = bossActor(); if (!a || a.zone !== 'B') return false;
    return Scene.movers().some(m => Math.abs(m.x - px) < 12 && Math.abs(m.y - (foot - 16)) < 16);
  }

  // ================= 客人來摸（逛店的客人／排隊第 3 位）=================
  let G = null, guestWait = -1;
  const guestBusy = () => !!G;
  function resetGuestTimer() { guestWait = T(span(R0, PC().guestGapSec)); }
  // 逛店的客人＝店裡閒晃的那位（Scene.ambient 第 2 位）：從右側直走道借出來，走過去摸，再走回原路線
  function wanderer() { const am = Scene.ambient; const w = am && am[1]; return w && !w.staff && !w.hold ? w : null; }
  function startGuest() {
    const h = H(), A = (actors || []).find(a => a.zone === 'A' && !a.hold && a.mode !== 'sleep');
    if (!A || doorBusy()) return false;
    const q = (st().waitlist || []).filter(w => st().clubAgeSec >= w.notBefore).slice(0, CONFIG_P4.proto.queueShowMax);
    // 排隊第 3 位（x41）：貓在 x 59～61 才摸得到；不離開位子
    if (q.length >= 3 && A.x >= 59 && A.x <= 61 && R0() < 0.5) {
      const w = q[2];
      A.hold = { by: 'queue', drawn: true };
      G = { kind: 'queue', a: A, w, g: Px.typedLook(w.typeId, 7 + 2, w.pc), phase: 'pet', k: 0, person: () => ({ g: G.g, boss: false, px: 45, py: h - 24, dir: 1 }) };
      Scene.queueHide = 2;
      return true;
    }
    const wk = wanderer(), am = Scene.ambient;
    if (!wk) return false;
    const idx = ((Scene.tick + wk.off) % wk.path.length + wk.path.length) % wk.path.length, p = wk.path[idx];
    if (!p || p.x !== Scene.AISLE_X) return false;   // 只從右側直走道出發
    const px = Math.round(A.x) + 14;
    if (px + 11 > 88) return false;                  // 人的右緣不超過 x88
    const laneTop = h - 38, top = h - 21 - 16;
    const plan = [], sp = PC().guestTripPxPerTick;
    let x = p.x, y = p.y;
    [[Scene.AISLE_X, laneTop], [px, laneTop], [px, top]].forEach(([tx, ty]) => {
      while (x !== tx) { x += Math.sign(tx - x) * Math.min(sp, Math.abs(tx - x)); plan.push({ x, y, m: 1, dir: 'side' }); }
      while (y !== ty) { const d = Math.sign(ty - y); y += d * Math.min(sp, Math.abs(ty - y)); plan.push({ x, y, m: 1, dir: d < 0 ? 'up' : 'down' }); }
    });
    wk.hold = true;
    A.hold = { by: 'guest' };
    G = { kind: 'wander', a: A, wk, am, idx, g: wk.g, phase: 'go', plan, back: [], walker: { x: p.x, y: p.y, m: 0, dir: 'down' }, wait: 0, k: 0,
      person: () => ({ g: G.g, boss: false, px, py: h - 21, dir: -1 }) };
    return true;
  }
  function endGuest() {
    if (!G) return;
    if (G.a) { G.a.hold = null; G.a.paused = false; }
    if (G.kind === 'wander' && G.wk) {
      // 放回原路線：同一格（tick＋off 對到借出去那一格），畫面上接得起來
      const L = G.wk.path.length; G.wk.off = (((G.idx - Scene.tick) % L) + L) % L; G.wk.hold = false;
    }
    if (G.kind === 'queue') Scene.queueHide = -1;
    G = null; resetGuestTimer();
  }
  function blockedAt(x, y, cur) {
    const [dx, dy] = CONFIG_SOCIAL.avatarProto.yieldDist;
    const mv = Scene.movers().filter(m => !(m.self === 'catGuest'));
    return mv.some(m => Math.abs(m.x - x) < dx && Math.abs(m.y - y) < dy && Math.hypot(m.x - x, m.y - y) <= Math.hypot(m.x - cur.x, m.y - cur.y));
  }
  function stepGuest() {
    if (reduced()) { if (G) endGuest(); return; }
    if (!G) { if (guestWait < 0) resetGuestTimer(); if (--guestWait <= 0) { if (!startGuest()) guestWait = T(PC().retrySec); } return; }
    const P = PC();
    if (G.kind === 'wander' && (Scene.ambient !== G.am || !G.am.includes(G.wk))) { G.wk = null; G.a.hold = null; G = null; resetGuestTimer(); return; }   // 版面變了（開新桌）：取消
    if (!actors || !actors.includes(G.a)) { endGuest(); return; }
    if (G.kind === 'queue') {
      // 輪到他入座（排隊的人換了、或不在第 3 位）就立刻中斷
      const q = (st().waitlist || []).filter(w => st().clubAgeSec >= w.notBefore).slice(0, CONFIG_P4.proto.queueShowMax);
      if (q[2] !== G.w || ++G.k >= T(P.guestSec)) { endGuest(); return; }
      if (P.guestHeartsSec.map(s => Math.round(s * 8)).includes(G.k)) addHeart(G.a.box ? G.a.box[0] + 14 : 73, H() - 34, Scene.tick);
      return;
    }
    if (G.phase === 'go' || G.phase === 'back') {
      const list = G.phase === 'go' ? G.plan : G.back, nx = list[list.length && G.phase === 'go' ? 0 : list.length - 1];
      if (!nx) {
        if (G.phase === 'go' && G.a.hold) { G.phase = 'pet'; G.k = 0; G.a.hold.drawn = true; return; }
        endGuest(); return;
      }
      if (blockedAt(nx.x, nx.y, G.walker)) {
        ++G.wait;
        if (G.phase === 'go') { if (G.wait > T(P.giveUpSec)) { G.phase = 'back'; G.wait = 0; G.a.hold = null; G.a.paused = false; } return; }   // 擋住超過 3 秒就放棄走回去
        if (G.wait < CONFIG_SOCIAL.avatarProto.yieldMaxTicks) return;   // 回程：最多等 4 秒，還擋住就照走（同巡桌老闆，不會卡死）
      }
      G.wait = 0;
      if (G.phase === 'go') { G.back.push(Object.assign({}, G.walker, { dir: flip(nx.dir) })); G.plan.shift(); }
      else G.back.pop();
      G.walker = Object.assign({}, nx, { dir: G.phase === 'back' ? nx.dir : nx.dir });
      return;
    }
    if (G.phase === 'pet') {
      G.k++;
      const at = (G.a.mode === 'sleep' ? P.guestHeartsSec.slice(0, 1) : P.guestHeartsSec).map(s => Math.round(s * 8));
      if (at.includes(G.k) && G.a.box) addHeart(G.a.box[0] - 4, H() - 19 - 15, Scene.tick);
      if (G.k >= T(P.guestSec)) { G.phase = 'back'; G.a.hold = null; G.a.paused = false; }
    }
  }
  const flip = d => (d === 'up' ? 'down' : d === 'down' ? 'up' : d);
  // 讓老闆巡桌也會讓路給走過去摸貓的客人
  function movers(out) { if (G && G.kind === 'wander' && G.walker && G.phase !== 'pet') out.push({ x: G.walker.x, y: G.walker.y, self: 'catGuest' }); if (G && G.kind === 'wander' && G.phase === 'pet') { const p = G.person(); out.push({ x: p.px, y: p.py - 16, self: 'catGuest' }); } }

  // ================= 參觀別人的店（js/socialui.js）=================
  // 看得到正在上班的貓和名字（預設名字）、點了會喵、冒愛心；不給任何東西，也不通知對方
  function visitInit(V, ids, seed) {
    const r = rng(seed || 1), list = ids.map(id => newActor(id, r));
    V.catList = list; V.catLast = -1; V.catHearts = [];
  }
  const VZONES = ['A', 'B'];   // 參觀畫面沒有施工圍板
  function visitDraw(c, V, Hs, tt, frameMs) {
    const list = V.catList; if (!list || !list.length) return;
    if (!V.catPlaced) { list.forEach(a => place(a, VZONES, Hs, list)); V.catPlaced = true; }
    const per = Math.max(1, Math.round(frameMs / 125));
    if (V.catLast < 0 || tt < V.catLast) V.catLast = tt;
    let n = Math.min(8, tt - V.catLast) * per; V.catLast = tt;
    const opt = { still: reduced(), near: () => false, canHop: () => false, zones: VZONES, H: Hs, list };
    while (n-- > 0) list.forEach(a => stepActor(a, opt));
    const t = reduced() ? 0 : tt * per, nowMs = performance.now();
    const Bz = zoneOf('B', Hs, 'orange');
    cushion(c, Bz.cushion[0], Bz.cushion[1]);
    list.forEach(a => drawActor(c, a, Hs, t, nowMs));
    V.catHearts = V.catHearts.filter(q => t - q.t0 <= 9);
    V.catHearts.forEach(q => drawHeart(c, q.x, q.y, t - q.t0));
  }
  function visitTap(V, lx, ly, S, tt, frameMs) {
    const list = V.catList; if (!list || !list.length) return false;
    const a = hitActor(list, lx, ly, S); if (!a) return false;
    const h = tapReact(a, tt * Math.max(1, Math.round(frameMs / 125)), 195);
    if (h && !reduced()) V.catHearts.push(h);
    return true;
  }
  // 參觀的泡泡、名牌（tag＝socialui 的 tag(key, x, y, cls, parts)，一律 textContent）
  function visitTags(tag, V, S) {
    const list = V.catList; if (!list) return;
    const nowMs = performance.now();
    list.forEach((a, i) => {
      if (!a.box) return;
      const [x, y, w, h] = a.box, cx = x + w / 2, m = 30 / S, clamp = v => Math.max(m, Math.min(195 - m, v));
      if (nowMs < a.tapUntil) tag('catb' + i, clamp(cx), y - 5 / S, 'ct-bub', [[null, (breed(a.id) || {}).meow || '喵']]);
      if (nowMs < a.plateUntil) { const side = a.zone === 'A'; tag('catp' + i, clamp(side ? cx + 19 : cx), side ? y + 1 : y + h + 5 / S, 'ct-plate', [[null, (breed(a.id) || {}).nick || '']]); }
    });
  }

  // ================= 開機 =================
  function init() {
    if (!on() || typeof Scene === 'undefined' || !Scene.addOverlay) return;
    Scene.addOverlay({ under, draw, tags, tapLast, movers });
    // 切到背景再回來：貓隨機放在一個合法位置（背景時不計算）；摸到一半的取消
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (G) endGuest(); return; }
      if (actors) actors.forEach(a => { if (!a.hold) place(a, ZONES, H(), actors); });
      last = -1;
    });
  }

  return {
    on, fresh, sanitize, adopt, adopted, home, shownIds, nickOf, breed, ownedIn, pubSeg, parsePub, init,
    bossTarget, bossArrive, bossPetTick, drawBoss, bossRelease, bossHeld, bossShouldYield, guestBusy,
    visitInit, visitDraw, visitTap, visitTags,
    // 測試用
    get actors() { return actors; }, get hearts() { return hearts; }, get guest() { return G; }, get taps() { return taps; }, get heartsMade() { return heartsMade; },
    debugGuestNow() { guestWait = 1; }, debugEndGuest() { endGuest(); }, debugPlace(zone, x, mode) { ensureActors(); const a = actors && actors[0]; if (!a) return null; a.zone = zone; a.x = x; a.mode = mode || 'sit'; a.left = T(30); a.zoneLeft = T(9999); a.tx = null; a.bed = false; return a; },
    debugBossGapReset() { bossLast = {}; }, zoneOf,
  };
})();
