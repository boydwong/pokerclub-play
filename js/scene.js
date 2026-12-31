// 俱樂部地圖：版面位置、客人走路路線、每 125ms 畫一格、浮動標籤、跳字、鏡頭捲動、點擊
// 場景畫在「邏輯像素」小畫布（寬 195），再整數倍放大到螢幕（美術規範第 6 節）
const Scene = (() => {
  const W = 195;
  const TABLE_CX = 78, TOP_CY = 90, GAP = 86;   // 桌子位置：一欄往下排，間隔 86
  const AISLE_X = 150;                           // 右側直走道
  const DOOR_X = 90;                             // 門口
  const reducedMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  let mapEl, canvas, layer, ctx;
  let S = 2;                  // 1 邏輯像素 = 幾個 CSS 像素
  let viewWpx = 390, viewHpx = 664;
  let camY = 0, camAnim = null, camExtra = 0;
  let off = null, offCtx = null;
  let bg = null, bgKey = '';
  let tick = 0;
  let highlight = -1;         // 被選取的桌子（畫黃銅虛線框）
  const lookCache = new Map();
  const tagEls = new Map();
  let onTableTap = null, onEmptyTap = null;

  const st = () => Game.S;
  const catHome = () => typeof Cat !== 'undefined' && Cat.home();   // P13i 店貓住在店裡
  // ---- P6 娛樂桌區：開放後在整個撲克大廳上面插進一條（沒做 P5：上面一面 34 高的牆＋96 高的娛樂區，美術規範 12-1）----
  // OY＝撲克大廳整個往下移多少（0＝還沒開放）；BAND＝娛樂區上緣
  // P8 餐飲擴建區（美術規範 11-4、12-1）：蓋好飲料吧台後，最上面多一塊 116 高的擴建區（ANNEX），
  // 由上到下：餐飲區 0～116 →（娛樂區 116～212）→ 撲克大廳。沒有擴建區時照 P6：娛樂區上面是一面 34 高的牆
  const casinoOn = () => typeof Casino !== 'undefined' && Casino.on();
  const foodOn = () => typeof Food !== 'undefined' && Food.on();
  const annexShown = () => foodOn() && !!st().food && st().food.annexShown;
  const ANNEX = () => annexShown() ? CONFIG_P5.proto.annexH : 0;
  const bandShown = () => casinoOn() && Casino.areaOpen() && st().casino && st().casino.areaShown;
  const BAND = () => ANNEX() || CONFIG_CASINO.proto.topWallH;
  // ---- P13a 左側擴建（美術規範 17-1、17-2）：整間店往左多一欄（寬 LW＝168），主店畫在 x LW 之後 ----
  // 主店的座標全部照舊（0～195）；左欄自己的座標 0～LW，換成主店座標就是 x − LW（負的）
  // 鏡頭左右兩個停點：xo＝往左滑了多少（0＝主店，和以前完全一樣；LW＝左欄）
  const leftOn = () => typeof Left !== 'undefined' && Left.on();
  const LW = () => leftOn() && st() && Left.wingShown() ? CONFIG_LEFT.wing.width : 0;
  const leftPhase = () => leftOn() && st() ? Left.phase() : 0;
  // 一期蓋好後娛樂區整條加高（96 → 152）；主店多出來的下排放高額百家樂、高額 21 點（P13d，美術規範 17-10）
  const BAND_H = () => leftPhase() >= 1 ? CONFIG_LEFT.wing.casinoBandH : CONFIG_CASINO.proto.bandH;
  const OY = () => bandShown() ? BAND() + BAND_H() : ANNEX();
  let xo = 0, xAnim = null;
  const jpOn = () => typeof Jackpot !== 'undefined' && Jackpot.on() && Jackpot.unlocked();
  const ARCH = { x: 106, w: 46 };
  const BJ_CX = 147, BAC_X = 2;
  const casTop = () => BAND() + 30;          // 21 點檯面上緣、百家樂桌上緣（y）
  const slotCy = i => OY() + TOP_CY + GAP * i;
  const viewH = () => viewHpx / S;
  const slotCount = () => Math.min(CONFIG.table.maxTables, st().tables.length + 1);
  const hasEmptySlot = () => st().tables.length < CONFIG.table.maxTables;
  // 場景總高度：至少填滿畫面
  const sceneH = () => Math.max(Math.ceil(viewH()), slotCy(slotCount() - 1) + 70);
  const LOBBY_Y = () => sceneH() - 26;            // 門口前面那條橫走道

  // ---- 客人走路路線（只走橫或直）----
  function seatPos(ti, si) { return Px.seatHead({ cx: TABLE_CX, cy: slotCy(ti) }, Px.SEATS[si]); }
  function seatRoutePts(ti, si) {
    const cy = slotCy(ti), s = Px.SEATS[si];
    const [sx, sy] = seatPos(ti, si);
    const rowY = s.side === 'far' ? cy - 52 : cy + 34;   // 遠側從桌子上方的走道過去，其他從下方
    const H = sceneH();
    return [
      { x: DOOR_X, y: H }, { x: DOOR_X, y: LOBBY_Y() }, { x: AISLE_X, y: LOBBY_Y() },
      { x: AISLE_X, y: rowY }, { x: sx, y: rowY }, { x: sx, y: sy },
    ];
  }
  function finishPts(pts) {
    // 去掉重複點，最後一點不要繞回起點
    const out = [];
    pts.forEach(p => { const l = out[out.length - 1]; if (!l || l.x !== p.x || l.y !== p.y) out.push(Object.assign({}, p)); });
    out[out.length - 1].tp = true;
    const path = Px.buildPath(out);
    if (!path.length) path.push({ x: out[0].x, y: out[0].y, m: 0, dir: 'down' });
    return path;
  }
  function pathToSeat(ti, si) { return finishPts(seatRoutePts(ti, si)); }
  // P10a 小心願「換桌」：從原本的座位沿走道走到新座位（不經過門口）
  function pathSeatToSeat(fromTi, fromSi, toTi, toSi) {
    const a = seatRoutePts(fromTi, fromSi).reverse().slice(0, 3);   // 座位 → 桌邊走道 → 右側直走道
    const b = seatRoutePts(toTi, toSi).slice(3);                     // 右側直走道 → 桌邊走道 → 新座位
    return finishPts(a.concat(b));
  }
  function pathToDoor(ti, si) {
    const pts = seatRoutePts(ti, si).reverse();
    pts[pts.length - 1].y += 4; // 走出畫面下緣
    return finishPts(pts);
  }

  // ---- 餐飲區服務生送餐路線（修正 2026-12-15：以前從門口直直往下走、站在桌子遠側邊緣上，會穿過牌桌）----
  // 只走走道：擴建區那道門（x86，娛樂區中間走道 x84～100 也是這一條）→ 第 1 桌上方的橫走道 → 右側直走道
  // → 目標桌的橫走道（遠側座位走桌子上方那條、其他走下方那條）→ 站在座位外側（往桌子中間偏 8 格，不整個被客人擋住）
  const WAITER_X = 86;
  function serveStand(ti, si) {
    const cy = slotCy(ti), s = Px.SEATS[si], [sx] = seatPos(ti, si);
    const far = s.side === 'far';
    const x = Math.max(2, Math.min(W - 14, sx + (s.dx < 0 ? 8 : -8)));
    // 遠側：盡量靠近桌子、但腳不踩到桌子木框（照桌子橢圓逐格算），排在桌子之前畫 → 被桌子、遠側客人擋住一點；
    // 其他：桌子下方走道
    return { x, y: far ? farStandY(cy, x) : cy + 34, lane: far ? cy - 52 : cy + 34, far };
  }
  // 桌子本體（含外框，跟 Px.drawTable 的兩個最大橢圓一樣）有沒有蓋到 (px, py)
  function onTable(px, py, cy) {
    const inE = (ey, rx, ry) => { const dy = py - ey; if (Math.abs(dy) > ry) return false; const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy / (ry * ry)))); return w > 0 && px >= TABLE_CX - w && px < TABLE_CX + w; };
    return inE(cy + 4, Px.T.rx + 2, Px.T.ry + 2) || inE(cy, Px.T.rx + 1, Px.T.ry + 1);
  }
  // 遠側站位的 y：人（左上角 x、身體 x+1～x+10、高 16）往桌子靠，靠到再下去一格就碰到桌子為止
  function farStandY(cy, x) {
    let y = cy - 52;
    const hits = yy => { for (let px = x + 1; px <= x + 10; px++) if (onTable(px, yy + 16, cy)) return true; return false; };
    while (y < cy - 20 && !hits(y)) y++;
    return y;
  }
  // 從擴建區門口（x86, an−16）走到座位旁站好的路點（不含回程）
  function servePts(ti, si, carry, wait) {
    const P = serveStand(ti, si), top = slotCy(0) - 52;
    const pts = [{ x: WAITER_X, y: top }];
    if (P.lane !== top) pts.push({ x: AISLE_X, y: top }, { x: AISLE_X, y: P.lane });
    pts.push({ x: P.x, y: P.lane }, { x: P.x, y: P.y, w: wait, face: P.far ? 'down' : 'up' });
    return pts.map(p => Object.assign(p, { c: carry }));
  }
  // 一趟完整的送餐（出餐口 → 座位 → 回出餐口），給畫面與測試用
  function serveTrip(ti, si) {
    const an = ANNEX() || 116;
    const go = servePts(ti, si, 'tray', 16);
    const back = servePts(ti, si).reverse().map(p => ({ x: p.x, y: p.y }));   // 第一點跟站的位置同一格：放下托盤再走
    return [{ x: 104, y: 44, w: 10 }, { x: 104, y: 45, c: 'tray' }, { x: 104, y: an - 16, c: 'tray' }, { x: WAITER_X, y: an - 16, c: 'tray' }]
      .concat(go, back, [{ x: WAITER_X, y: an - 16 }, { x: 104, y: an - 16 }]);
  }
  // 測試用：送餐到第 ti 桌第 si 座的整條路線（逐格）
  function serveRoute(ti, si) { return Px.buildPath(serveTrip(ti, si)); }
  // 畫的前後：走路的人如果站在某張桌子後面、身體跟那張桌子的客人／荷官／桌面重疊，就要在那張桌子之前畫（被擋住）
  // 回傳那張桌子的編號；不用提前畫就回傳 −1
  function behindTable(p) {
    if (!p) return -1;
    const n = st().tables.length;
    for (let i = 0; i < n; i++) {
      const cy = slotCy(i);
      if (p.y + 16 <= cy - 18 && p.y + 15 >= cy - 36 && p.x + 11 >= TABLE_CX - 72 && p.x < AISLE_X) return i;   // 右側直走道上的人不算（不然主吧台服務生的托盤會被吧台蓋住）
    }
    return -1;
  }

  // ---- 尺寸 ----
  function resize() {
    const r = mapEl.getBoundingClientRect();
    viewWpx = r.width; viewHpx = r.height;
    S = viewWpx / W;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(viewWpx * dpr);
    canvas.height = Math.round(viewHpx * dpr);
    canvas.style.width = viewWpx + 'px';
    canvas.style.height = viewHpx + 'px';
    bgKey = '';
    tagEls.forEach(el => el.remove()); tagEls.clear();
    clampCam();
    cover = null;   // P13k 大小變了：先整張畫好，有沒有蓋住下一格再看
    render();
  }

  // P7 牆上招牌：x6、y4、寬 78（美術規範 13-2）
  // 名氣段位 5：門口上方有金色招牌（x75 起）→ 右邊縮到 x72；圖鑑全收錄的名人牆（x4～30）也在牆上 → 招牌從 x33 開始
  const fameWallOn = () => { const s = st(); return !!s && Game.p4On() && s.fameTierLv >= 5 && Game.codexGotCount() >= CONFIG_P4.guests.types.length; };
  const SIGN = { get x() { return fameWallOn() ? 33 : 6; }, y: 4 };
  const signW = () => (st() && st().fameTierLv >= 5 ? 72 : 84) - SIGN.x;
  // P8：牆上 BBJ 看板（x4、y2，美術規範 10-2）會佔掉左邊牆 → 招牌搬家（Stark 決定，記在 DECISIONS）：
  //   有餐飲擴建區：掛到擴建區後牆中間（取代展示架）
  //   還沒擴建（P8 修正，原本縮成寬 36 掛酒櫃上，10 字店名被截斷）：掛在拱門上方 x108～190、寬 82
  //     （左邊讓出段位 5 金招牌 x75～105；拱門標籤在 y20 以下，招牌 y4～18 不重疊）
  //     娛樂區開放後拱門布簾每格都重畫，所以這個位置的招牌改在 render 裡畫在拱門之後（over:true）
  //   回傳 { x, y（整個場景的 y）, w, over? }
  function signRect() {
    if (!jpOn()) return { x: SIGN.x, y: OY() + SIGN.y, w: signW() };
    if (ANNEX()) return { x: 100, y: 4, w: 60 };   // 中心不變（x130），左右各放寬 2：菜單板到 x98、飲料櫃從 x161
    return { x: 108, y: OY() + 4, w: 82, over: true };
  }
  // 名人牆（段位 5＋圖鑑全收錄）：有看板時改掛到右邊酒櫃上（招牌在擴建區時才放得下）
  function fameWallSpot() {
    if (!jpOn()) return { x: 4, y: OY() + 8 };
    return ANNEX() ? { x: 162, y: OY() + 8 } : null;
  }
  const BOARD = () => ({ x: CONFIG_P5.proto.board.x, y: OY() + CONFIG_P5.proto.board.y });
  // ---- 靜態背景（地板、牆、地毯、鎖住區域、植物）：版面變了才重畫 ----
  function buildBg(H) {
    const n = st().tables.length;
    const oy = OY(), an = ANNEX(), jp = jpOn(), sg = signRect();
    const key = H + '|' + n + '|' + oy + '|' + an + '|' + jp + '|' + sg.x + '|' + sg.y + '|' + sg.w + '|' + BAND_H() + '|' + LW();
    if (key === bgKey && bg) return;
    bgKey = key;
    const HX = H + 400; // 下面多畫一段地板：開面板時鏡頭可以往下移
    bg = document.createElement('canvas'); bg.width = W; bg.height = HX;
    const c = bg.getContext('2d');
    Px.drawFloor(c, W, HX, oy + 34);
    if (an) {
      // P8 餐飲擴建區：焦糖色格子磚＋後牆（菜單板、飲料櫃；出菜口與吧台會動，在 render 畫）
      P5Px.drawTiles(c, 34, an);
      Px.drawWall(c, W, { wallH: 34, shelfX: 161, artX: 66, lamps: [], arch: null });
      P5Px.drawMenuBoard(c, 62, 5); P5Px.drawFridge(c, 161, 2);
      if (!(jp && typeof SocialPx !== 'undefined')) P5Px.drawShelf(c, 104, 6, 50);   // 招牌搬來擴建區時，展示架讓位
      [12, 30, 48, 66].forEach(x => P5Px.drawStool(c, x, 62));
    }
    if (bandShown()) {
      // 娛樂區：有擴建區時上緣是矮隔板（開口 x83～101）；沒有時是一面牆（不放拱門）
      Px.drawCarpet(c, 0, BAND(), W, BAND_H());
      if (an) Px.drawPartition(c, BAND(), 83, 19, W);
      else {
        Px.drawWall(c, W, { wallH: 34, shelfX: 4, artX: 150, lamps: [60, 130], arch: null });
        c.fillStyle = 'rgba(10,6,4,.35)'; c.fillRect(0, BAND(), W, 3);   // 牆下的影子
      }
      // P13a 加高後多出來的下排：P13d 放高額桌（每幀畫，見 drawCasino），原本的盆栽拿掉
    }
    c.save(); c.translate(0, oy);
    Px.drawWall(c, W, { wallH: 34, shelfX: 162, artX: 40, lamps: [20, 88], arch: ARCH });
    c.restore();
    if (an) {
      // 舊後牆打通一道門（x83～101）：兩邊黃銅柱，門內鋪擴建區的地磚（中間有娛樂區時鋪地毯）
      c.save(); c.beginPath(); c.rect(83, oy - 2, 19, 36); c.clip();
      if (bandShown()) Px.drawCarpet(c, 0, oy - 2, W, 36); else P5Px.drawTiles(c, oy - 2, oy + 34);
      c.restore();
      [80, 102].forEach(x => Px.box(c, x, oy - 4, 3, 38, Px.PAL.brass, Px.PAL.brassHi));
    }
    if (typeof SocialPx !== 'undefined' && !sg.over) SocialPx.drawSign(c, sg.x, sg.y, sg.w);   // P7 牆上招牌（取代掛畫，美術規範 13-2 選項 A）
    for (let i = 0; i < n; i++) Px.drawRug(c, TABLE_CX, slotCy(i));
    Px.drawLockedZone(c, 164, oy + 80, 31, H - 134 - oy);
    Px.drawPlant(c, 182, H - 30); Px.drawPlant(c, 138, H - 12);
    off = document.createElement('canvas'); off.width = W + LW(); off.height = HX;   // P13a：左欄畫在 x 0～LW，主店往右移 LW
    offCtx = off.getContext('2d');
  }

  function look(g) {
    let L = lookCache.get(g.id);
    if (!L) {
      if (g.suit && typeof SuitPx !== 'undefined') L = suitLook(g.suit);   // P13e 花色貴客（紅心先生）
      else if (g.friend && typeof Avatar !== 'undefined' && Avatar.on()) L = Avatar.gOfPub({ av: g.av, id: g.id8, uid: g.uid }, { phase: g.seed % 16 });   // P11b 好友來店：他的化身（沒 av → 遊戲 ID 算預設）
      else if (g.typeId && Px.hasLook(g.typeId)) L = Px.typedLook(g.typeId, g.seed % 100000, g.pc);   // P4：圖鑑客人固定造型；路人照底子＋seed（情侶同色上衣 pc）
      else {
        L = Px.makeGuest(g.seed % 100000);
        if (g.kind === 'whale') { L.c = '#FFC23D'; L.p = '#1E1A22'; L.a = '#D98A1E'; } // 大戶：金色小人
      }
      lookCache.set(g.id, L);
      if (lookCache.size > 400) lookCache.delete(lookCache.keys().next().value);
    }
    return L;
  }
  // 大底池時同桌客人站起來歡呼（另外存一份 cheer 版的長相，不改到原本的）
  const cheerCache = new Map();
  function cheerLook(g) {
    let L = cheerCache.get(g.id);
    if (!L) { L = Object.assign({}, look(g), { cheer: true }); cheerCache.set(g.id, L); if (cheerCache.size > 60) cheerCache.delete(cheerCache.keys().next().value); }
    return L;
  }
  // ---- P4 大底池／皇家同花順動畫狀態：{ ti, kind, tick0, endAt(performance.now 毫秒) } ----
  let fx = null;
  // P8 壞牌彩池開出：全店小人起立歡呼（bbjFx：{ ti, tick0, endAt, amount }）
  let bbjFx = null;
  const bbjActive = () => !!bbjFx && performance.now() < bbjFx.endAt;
  const cheering = i => (fx && fx.ti === i && performance.now() < fx.endAt) || bbjActive();
  function bigPot(ti, kind, rake) {
    const P = CONFIG_P4.bigPot;
    const ms = (kind === 'royal' ? P.royalAnimSec : P.animSec) * 1000;
    fx = { ti, kind, tick0: tick, endAt: performance.now() + ms };
    if (!layer) return;
    const old = layer.querySelector('.bigpot'); if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'bigpot' + (kind === 'royal' ? ' royal' : '');
    el.innerHTML = kind === 'royal'
      ? `<div class="bp-t pop">皇家同花順！</div><div class="bp-x num">這手抽水 ×${P.royalRakeMult}</div><div class="bp-v num">+${Fmt.round(rake)}</div>`
      : `<div class="bp-t pop">大底池！</div><div class="bp-x num">這手抽水 ×${P.rakeMult}</div><div class="bp-v num">+${Fmt.round(rake)}</div>`;
    el.style.left = (TABLE_CX * S) + 'px';
    el.style.top = ((slotCy(ti) - (kind === 'royal' ? 6 : 30)) * S) + 'px';
    layer.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }
  // 大底池動畫：籌碼堆高、金幣跳出；皇家同花順再加光芒、五張大牌、全店驚嘆號
  function drawBigPotFx(c) {
    if (!fx || performance.now() >= fx.endAt || fx.ti >= st().tables.length) return;
    const k = Math.max(0, tick - fx.tick0), cx = TABLE_CX, cy = slotCy(fx.ti);
    const royal = fx.kind === 'royal';
    if (royal) {
      c.save(); c.globalAlpha = .20; c.fillStyle = '#FFD77A';
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + k * 0.04; c.beginPath(); c.moveTo(cx, cy - 4); c.lineTo(cx + Math.cos(a - .12) * 180, cy - 4 + Math.sin(a - .12) * 180); c.lineTo(cx + Math.cos(a + .12) * 180, cy - 4 + Math.sin(a + .12) * 180); c.closePath(); c.fill(); }
      c.restore();
    }
    const h = Math.min(7, 2 + (k >> 1));
    Px.chipPile(c, cx - 9, cy + 6, h, '#D9483A'); Px.chipPile(c, cx - 3, cy + 7, Math.min(8, h + 1), '#FFC23D'); Px.chipPile(c, cx + 3, cy + 6, Math.max(2, h - 1), '#3D7BE0');
    const n = royal ? 18 : 6;
    for (let i = 0; i < n; i++) {
      if (royal) { const L = 20, age = (k + i * 3) % L, vx = (i - 8.5) * 0.42, vy = -3.4 - (i % 3) * 0.5; const x = Math.round(cx + vx * age), y = Math.round(cy - 6 + vy * age + 0.2 * age * age); if (y <= cy + 34) Px.drawCoinPx(c, x - 2, y - 2, (age + i) % 4 === 0); }
      else { const age = (k + i * 3) % 12; const x = Math.round(cx - 10 + i * 4 + (i - 2.5) * age * 0.6), y = Math.round(cy - 4 - 3 * age + 0.3 * age * age); if (age < 10) Px.drawCoinPx(c, x, y, (age + i) % 4 === 0); }
    }
    if (royal) {
      ['10', 'J', 'Q', 'K', 'A'].forEach((r, i) => Px.drawBigCard(c, cx - 52 + i * 21, cy - 74, r, k > i * 3));
      // 全店轉頭：其他桌客人頭上冒驚嘆號
      st().tables.forEach((t, ti) => { if (ti === fx.ti) return; t.guests.forEach(g => { if (g.phase === 'walkIn') return; const [x, y] = seatPos(ti, g.seat); Px.drawExcl(c, x + 5, y - 9); }); });
    }
  }
  // P9：荷官是角色 → 畫那桌荷官本人的造型；沒人就是代班荷官（單數桌男、雙數桌女）
  function dealerLookAt(i) {
    const d = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atTable(i) : null;
    return d ? Px.dealerLook(d.id) : Px.tempDealerLook(i + 1);
  }

  // ---- A4 牌桌小動畫（升盲注、換桌邊、開新桌；美術規範 31-4）----
  // 只是畫面：桌子的等級當下就換了，這裡只記「哪張桌、播哪一種、幾點開始」，不存檔、不擋點擊。一張桌只記一筆，新的蓋掉舊的
  // 用桌子物件當鑰匙：換存檔（雲端、離線結算）就是新的物件，不會把別份進度的動畫播出來
  let tableFx = new WeakMap();
  const tableFxClear = () => { tableFx = new WeakMap(); };
  // 現在這張桌播到第幾格（用時間算，不看 tick）；沒在播或播完了＝null
  function tableFxOf(t) {
    const f = tableFx.get(t);
    if (!f) return null;
    const k = Math.floor((performance.now() - f.t0) / CONFIG.table.fxFrameMs);
    if (k >= 0 && k < Px.FX_LEN[f.kind]) return { kind: f.kind, from: f.from, k };
    tableFx.delete(t);
    return null;
  }
  // 看不到地圖時（切到背景、停住、正在參觀別人的店）不記，回來就是新樣子，不補播
  const mapUnseen = () => document.hidden || (typeof Tab !== 'undefined' && Tab.idle) || (typeof SocialUI !== 'undefined' && !!SocialUI.visiting);
  function playTableFx(t, kind, from) {
    const T = st().tables;
    if (reducedMotion || mapUnseen() || !T.includes(t)) return;   // 不在 T 裡＝左欄的奧馬哈、短牌：維持自己的樣子
    if (!tableFxOf(t) && T.filter(tableFxOf).length >= CONFIG.table.fxMaxAtOnce) return;
    tableFx.set(t, { kind, from, t0: performance.now() });
  }
  // 這張桌子的「桌身」現在會不會自己動：'fx' 小動畫播放中、'glint' 金邊閃光、null 不會動（之後做地圖省電用；客人、荷官的待機動作不算）
  function tableMoving(i) {
    const t = st().tables[i];
    if (!t) return null;
    return tableFxOf(t) ? 'fx' : !reducedMotion && Px.trimOf(t.tableLevel) === 3 ? 'glint' : null;
  }

  // 把一張桌子的遊戲資料轉成畫圖用的樣子
  function tableView(t, i) {
    const v = { cx: TABLE_CX, cy: slotCy(i), state: t.state === 'playing' ? 'run' : 'wait', game: 'holdem', seated: [], guests: {}, patience: {}, leaving: {}, dealer: dealerLookAt(i),
      tier: t.tierId, trim: Px.trimOf(t.tableLevel), fx: tableFxOf(t), still: reducedMotion };
    const full = CONFIG.guest.patienceSec * Game.patienceBonus(t);
    t.guests.forEach(g => {
      if (g.phase === 'walkIn') return;
      v.seated.push(g.seat);
      v.guests[g.seat] = cheering(i) ? cheerLook(g) : look(g);
      v.patience[g.seat] = Math.max(0, Math.min(1, g.patienceLeft / full));
      if (g.phase === 'giveup') v.leaving[g.seat] = true;
    });
    return v;
  }

  // 排隊紅繩（等位客人在原型是坐在桌邊等，所以這裡只畫繩子）
  function drawRope(c, x0, y) {
    const x1 = x0 + 52;
    [x0, x1].forEach(x => { Px.box(c, x, y - 6, 2, 10, Px.PAL.brass, Px.PAL.brassHi); Px.box(c, x - 1, y + 4, 4, 2, '#3A2212'); });
    c.fillStyle = '#B5452E'; c.fillRect(x0 + 2, y - 4, x1 - x0 - 2, 1);
    c.fillStyle = '#7A2626'; c.fillRect(x0 + 2, y - 3, x1 - x0 - 2, 1);
  }

  // 店裡的工作人員與閒晃的客人（裝飾，跟著畫面格數走）
  let ambient = null, ambientKey = '';
  function buildAmbient(H) {
    const key = H + '|' + st().tables.length + '|' + OY() + '|' + ANNEX();
    if (key === ambientKey) return;
    ambientKey = key;
    const oy = OY(), an = ANNEX();
    const rowA = slotCy(0) + 34;
    const rowB = st().tables.length > 1 ? slotCy(1) + 34 : rowA;
    // P9：服務生依出現順序男女交替（企劃 38-3）
    let waiterN = 0;
    const waiter = () => (waiterN++ % 2 === 0) ? { v2: true, h: '#2A1A12', s: '#F0B080', p: '#1E1A22', a: '#000', hair: 'short' } : { v2: true, fem: true, h: '#2A1A12', s: '#F0B080', p: '#1E1A22', a: '#000', hair: 'bun' };
    const Wk = (seed, offT, pts, staff) => ({ g: staff ? waiter() : Px.makeGuest(seed), off: offT, staff, path: Px.buildPath(pts) });
    ambient = [
      // 服務生：吧台 ↔ 桌邊，端托盤
      Wk(0, 0, [{ x: 150, y: oy + 50, w: 10, c: 'tray' }, { x: 150, y: rowA, c: 'tray' }, { x: 110, y: rowA, w: 14, c: 'tray' }, { x: 150, y: rowA }, { x: 150, y: oy + 50 }], true),
      // 閒晃的客人：在走道上看別桌
      Wk(104, 60, [{ x: 150, y: oy + 62 }, { x: 150, y: rowB }, { x: 14, y: rowB, w: 20 }, { x: 150, y: rowB }, { x: 150, y: oy + 62, w: 16 }]),
    ];
    // P6：娛樂區開了以後，一位客人走進拱門、站在走道上看熱鬧（美術規範 12-1：中間 x84～100 是走道）
    // P13d 下排有高額桌時（一期蓋好後）：拱門進來貼著 oy−2 往左到 x86 再往上，不穿過高額 21 點的近側座位
    const wy = hiRow() ? oy - 2 : oy - 14;
    if (bandShown()) ambient.push(Wk(211, 40, [{ x: 123, y: oy + 40, w: 6 }, { x: 123, y: wy }, { x: 86, y: wy }, { x: 86, y: BAND() + 44, w: 30, face: 'up' }, { x: 86, y: wy }, { x: 123, y: wy }, { x: 123, y: oy + 40, w: 10 }]));
    if (an) {
      // P8：服務生端托盤從餐飲區穿過那道門送到牌桌（每 3 張桌 1 位，至少 1 位，美術規範 11-4）
      // 修正 2026-12-15：改走走道（serveTrip），一圈送兩趟，都送遠側兩端的座位（站在座位後面、被椅背擋住腳）。
      // 不送近側：近側的走道剛好在下一張桌的名牌底下，服務生會被名牌蓋住；遠側中間兩座也一樣會被這張桌的名牌蓋住頭
      const n = st().tables.length, k = Math.max(1, Math.floor(n / CONFIG_P5.food.servedPerTables));
      for (let i = 0; i < k; i++) {
        const ti = Math.min(n - 1, i * CONFIG_P5.food.servedPerTables);
        const odd = i % 2 === 1;
        ambient.push(Wk(0, i * 37, serveTrip(ti, odd ? 0 : 3).concat(serveTrip(ti, odd ? 3 : 0)), true));
      }
      // 客人自己走去吧台買紅茶再拿回來
      ambient.push(Wk(311, 40, [{ x: 150, y: oy + 50, w: 10 }, { x: 96, y: oy + 50 }, { x: 96, y: an - 20 }, { x: 84, y: an - 20 }, { x: 84, y: 62, w: 16, face: 'up' }, { x: 84, y: 63, c: 'cup' }, { x: 84, y: an - 20, c: 'cup' }, { x: 96, y: an - 20, c: 'cup' }, { x: 96, y: oy + 50, c: 'cup' }]));
    }
  }

  // ================= P13k 地圖省電（體檢第 10 項；開關和數字在 CONFIG.mapSaver）=================
  const SV = () => CONFIG.mapSaver;
  // ---- 被蓋住就停畫：看「地圖真的整塊被不透明的東西蓋住了嗎」，不看面板名單 ----
  // cover＝null 沒蓋住（照畫）；{ els 蓋住地圖的那個元素和它的上層, edge 地圖上緣還露出幾個 CSS 像素（面板的切角；0＝完全看不到）}
  let cover = null, coverMo = null, coverRo = null;
  // el 是不是把 m（地圖的範圍）整個蓋住：不透明、沒在動、沒被裁掉。底色透明的外框往裡面找（例如踢館過場的 .raid-layer > .cut）
  function coverOf(el, m, depth, els, edge) {
    if (el.classList.contains('hidden')) return null;
    const r = el.getBoundingClientRect(), e = 0.1;
    if (!r.width || r.left > m.left + e || r.right < m.right - e || r.top > m.top + e || r.bottom < m.bottom - e) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || cs.opacity !== '1' || cs.filter !== 'none' || parseFloat(cs.borderTopLeftRadius)) return null;
    // 滑入、淡出中的不算（剛開始淡出那一刻透明度還是 1，所以看有沒有動畫在跑）
    if (el.getAnimations ? el.getAnimations().some(a => a.playState !== 'finished') : el.classList.contains('closing')) return null;
    if (cs.clipPath && cs.clipPath !== 'none') {
      if (!el.classList.contains('px-top')) return null;
      edge = Math.max(edge, r.top + SV().cornerPx - m.top);   // .px-top：上緣左右各切掉一角，會露出地圖
    }
    els = els.concat(el);
    if (/^rgb\(/.test(cs.backgroundColor)) return { els, edge };
    if (depth > 0) for (const k of el.children) { const c = coverOf(k, m, depth - 1, els, edge); if (c) return c; }
    return null;
  }
  function findCover() {
    if (!SV().cover) return null;
    const m = mapEl.getBoundingClientRect();
    if (m.width) for (let el = mapEl.nextElementSibling; el; el = el.nextElementSibling) { const c = coverOf(el, m, 2, [], 0); if (c) return c; }
    return null;
  }
  // 重新看一次有沒有蓋住；露出來的比剛才多 → 馬上補一格（回傳 true）
  function checkCover() {
    const o = cover, n = findCover();
    cover = n;
    if (!o && !n) return false;
    if (!o || !n || o.els.length !== n.els.length || o.els.some((el, i) => el !== n.els[i])) watchCover();
    if (!o || (n && n.edge <= o.edge)) return false;
    render();
    return true;
  }
  // 盯著蓋住地圖的那個元素：它的樣式、大小一變，或被拿掉，瀏覽器會在「畫到螢幕之前」通知 → 關面板時看不到黑畫面和停住的舊畫面
  function watchCover() {
    if (coverMo) coverMo.disconnect();
    if (coverRo) coverRo.disconnect();
    if (!cover) return;
    const again = () => { if (cover) checkCover(); };
    if (typeof MutationObserver !== 'undefined') {
      coverMo = coverMo || new MutationObserver(again);
      cover.els.forEach(el => { coverMo.observe(el, { attributes: true }); coverMo.observe(el.parentNode, { childList: true }); });
    }
    if (typeof ResizeObserver !== 'undefined') { coverRo = coverRo || new ResizeObserver(again); cover.els.forEach(el => coverRo.observe(el)); }
  }
  // 停畫時給畫圖程式用的「空畫布」：怎麼畫都沒事。店貓、巡桌老闆、花色貴客的時間和動作寫在畫圖程式裡，照樣呼叫、照樣走，只是不真的畫
  const NUL = (() => {
    const o = { canvas: { width: 0, height: 0 } }, P = typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : {};
    Object.getOwnPropertyNames(P).forEach(k => { if (typeof (Object.getOwnPropertyDescriptor(P, k) || {}).value === 'function') o[k] = () => {}; });
    o.createRadialGradient = o.createLinearGradient = () => ({ addColorStop() {} });
    o.measureText = () => ({ width: 0 });
    return o;
  })();
  // 這一格要畫的範圍（整個場景的 y，y1 不含）；整個蓋住＝空的
  let band = { y0: 0, y1: 0, wing: false };   // wing＝左欄要不要畫
  let painted = null, camPrev = 0;            // painted＝畫好的店（off）現在哪一段是新的：{ y0, y1, wing, off, key }；camPrev＝上次畫的時候鏡頭在哪
  const layoutKey = () => [OY(), ANNEX(), LW(), sceneH(), st().tables.length].join();
  function bandNow(HX) {
    if (cover && cover.edge <= 0) return { y0: 0, y1: 0, wing: false };
    const wing = LW() > 0 && (!SV().cull || xo > 0);   // 停在主店：左欄整條在畫面外
    if (!cover) {
      if (!SV().cull) return { y0: 0, y1: HX, wing };
      const d = SV().drag ? camY - camPrev : 0, m = SV().marginY, far = Math.max(m, SV().dragAheadY);
      camPrev = camY;
      return { y0: Math.max(0, Math.floor(camY) - (d < 0 ? far : m)), y1: Math.min(HX, Math.ceil(camY + viewH()) + (d > 0 ? far : m)), wing };
    }
    return { y0: Math.max(0, Math.floor(camY) - 1), y1: Math.min(HX, Math.ceil(camY + cover.edge / S) + 2), wing };   // 只露出上緣切角：只畫那一條
  }
  // y0～y1 的東西這一格要不要畫
  const seen = (y0, y1) => y1 > band.y0 && y0 < band.y1;

  // ---- 畫一格 ----
  function render() {
    if (!ctx || !st()) return;
    const H = sceneH(), oy0 = OY();
    buildBg(H); buildAmbient(H);
    const tt = tick >> 1; // 待機動作、發牌每 250ms 換一格
    const lw = LW();
    clampX();
    checkLeftLayout();
    band = bandNow(off.height);
    const show = band.y1 > band.y0, c = show ? offCtx : NUL;   // P13k 被蓋住：下面照樣走一遍（時間、動作、存檔的狀態都在裡面），只是不真的畫
    c.save(); c.translate(lw, 0);   // P13a：主店畫在左欄右邊（主店座標照舊）
    if (show) c.drawImage(bg, 0, band.y0, W, band.y1 - band.y0, 0, band.y0, W, band.y1 - band.y0);
    checkAnnexOpen();
    if (seen(-20, ANNEX() + 20)) drawAnnex(c, tt);
    drawBoardFx(c);
    const tables = st().tables;
    // 走動的裝飾人物（服務生、閒晃客人）：站在某張桌子後面、會跟那張桌子重疊的，在那張桌子之前畫（被桌子、遠側客人擋住）；其他照舊最後畫
    const behind = tables.map(() => []), walkFront = [];
    if (!reducedMotion) ambient.forEach(wk => {
      if (wk.hold) return;   // P13i 店貓：被借去摸貓的逛店客人由 js/cat.js 畫
      const w = Object.assign({}, wk, { st: wk.path[(tick + wk.off) % wk.path.length] });
      const bi = behindTable(w.st);
      (bi >= 0 ? behind[bi] : walkFront).push(w);
    });
    tables.forEach((t, i) => { if (!seen(slotCy(i) - 80, slotCy(i) + 60)) return; behind[i].forEach(w => Px.drawWalker(c, w, tick)); Px.drawTable(c, tableView(t, i), tt); });
    drawFoodItems(c);
    if (hasEmptySlot() && seen(slotCy(tables.length) - 40, slotCy(tables.length) + 40)) Px.drawTable(c, { cx: TABLE_CX, cy: slotCy(tables.length), state: 'empty' }, tt);
    if (seen(OY(), OY() + 110)) Px.drawBar(c, tt, 164, OY() + 48);
    drawCasino(c, tt);
    { const sg = signRect(); if (sg.over && typeof SocialPx !== 'undefined') SocialPx.drawSign(c, sg.x, sg.y, sg.w); }   // 拱門上方的招牌（畫在拱門之後）
    if (seen(H - 80, H + 20)) { Px.drawDesk(c, tt, 164, H - 36); drawRope(c, 4, H - 26); Px.drawDoorMat(c, 72, H); }
    if (typeof SvipUI !== 'undefined') { try { SvipUI.drawBranch(c, H, reducedMotion ? null : tt); } catch (e) { console.warn(e); } }   // P13i 大門旁的分店籌備牌（走動的人之前畫）
    overlays.forEach(o => { if (o.under) { try { o.under(c, tick); } catch (e) { console.warn(e); } } });   // P13i 店貓（地板、分店牌 → 貓 → 走路的人）
    // 走動的人最後畫
    const walker = (w, p) => { if (seen(p.y - 30, p.y + 30)) Px.drawWalker(c, w, tick); };
    walkFront.forEach(w => walker(w, w.st));
    tables.forEach(t => t.guests.forEach(g => {
      if (g.phase !== 'walkIn' || !g._path) return;
      const p = g._path[Math.min(g._path.length - 1, Math.floor(g.d || 0))];
      walker({ g: look(g), st: p }, p);
    }));
    Sim.leavers.forEach(L => {
      const p = L.path[Math.min(L.path.length - 1, Math.floor(L.d))];
      walker({ g: look(L.g), st: p }, p);
    });
    drawGuardAtDoor(c, H, st().raid ? st().raid.guardLv : 0);   // P12 保全石頭（Lv1 起站在門口右邊）
    drawBigPotFx(c);
    drawBbjHitFx(c);
    drawFoodBubbles(c);
    drawCoinFlights(c);
    drawP4Marks(c, H);
    overlays.forEach(o => { if (o.draw) { try { o.draw(c, reducedMotion ? 0 : tick); } catch (e) { console.warn(e); } } });   // P10a 心願泡泡、可坐的桌亮框
    if (highlight >= 0) Px.strokeEllipse(c, TABLE_CX, slotCy(highlight) + 2, Px.T.rx + 16, Px.T.ry + 18, Px.PAL.brassHi, true);
    if (casHighlight === 'bj') Px.strokeEllipse(c, BJ_CX, casTop() + 14, 58, 42, Px.PAL.brassHi, true);
    if (casHighlight === 'bac') Px.strokeEllipse(c, BAC_X + 40, casTop() + 14, 52, 40, Px.PAL.brassHi, true);
    if (casHighlight === 'hbac') Px.strokeEllipse(c, HI.hbac.x, BAND() + HI.hbac.cy, 52, 40, Px.PAL.brassHi, true);
    if (casHighlight === 'hbj') Px.strokeEllipse(c, HI.hbj.x, BAND() + HI.hbj.cy - 2, 58, 42, Px.PAL.brassHi, true);
    c.restore();
    if (lw) drawWingNow(c, H);   // P13a 左欄（畫在主店之後：主店畫出界的東西被左欄蓋掉）
    if (OY() !== oy0) { render(); return; }   // 這一格剛好插進新的一區（娛樂區、餐飲區）：上面畫的位置已經不對，用新的版面重畫
    painted = cover ? null : Object.assign({ off, key: layoutKey() }, band);
    if (show) present(H); else moveLayer();
    updateTags(H);
    const sg = signRect();
    if (typeof SocialUI !== 'undefined') SocialUI.placeSign(layer, S, sg.x, sg.y, sg.w);   // 招牌上的店名（textContent）
  }

  // ---- 拖曳、滾輪、鏡頭滑動：店沒變，只把畫好的那張（off，地圖小格、和像素比無關）重貼到新位置，燈光重打、桌牌整層跟著移 ----
  // 店裡的人照舊每 125 毫秒動一格（frame 會呼叫 render）。鏡頭超出畫好的範圍、版面變了、剪綵的彩帶（跟著鏡頭灑）→ 當場整個重畫
  function pan() {
    if (!ctx || !st() || (cover && cover.edge <= 0)) return;
    clampX();
    const P = painted, cam = Math.round(camY);
    if (!SV().drag || !P || P.off !== off || cam < P.y0 || (P.y1 < off.height && cam + viewH() + 1 > P.y1) || (xo > 0 && !P.wing)
      || P.key !== layoutKey() || (typeof Hall !== 'undefined' && Hall.busy)) { render(); return; }
    const H = sceneH();
    present(H);   // present 裡已經把標籤那層移到新位置
    if (xo > 0 && leftPhase() < 2) updateTags(H);   // 左欄露出來、一期或二期還沒蓋好：施工牌高度用鏡頭算（釘在螢幕上），要跟著鏡頭重算，不然會先跟地圖跑再彈回來
  }

  // ---- 把畫好的店放大貼到螢幕＋燈光＋標籤跟著鏡頭 ----
  function present(H) {
    const lw = LW(), tables = st().tables;
    const dpr = window.devicePixelRatio || 1, SS = S * dpr;
    const cw = canvas.width, ch = canvas.height;
    const cam = Math.round(camY), xoR = Math.round(xo);
    ctx.save();
    if (cover) { ctx.beginPath(); ctx.rect(0, 0, cw, Math.ceil(cover.edge * dpr) + 1); ctx.clip(); }   // 只露出上緣切角：只貼那一條
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, lw - xoR, cam, W, ch / SS, 0, 0, cw, ch);
    const evening = Game.timeSlotsUnlocked() && Game.slotAt().name === '傍晚';
    ctx.fillStyle = evening ? 'rgba(30,20,50,.34)' : 'rgba(20,8,0,.26)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.save(); ctx.translate(xoR * SS, 0);   // P13a：下面的燈光、暗區都用主店座標（左欄的再往左移 LW）
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    const oy = OY();
    ctx.fillRect(164 * SS, (oy + 80 - cam) * SS, 31 * SS, (H - 134 - oy - (catHome() ? 16 : 0)) * SS);   // 鎖住區域再暗（P13i 店貓住店：暗幕下緣往上縮 16 格，圍板上緣的貓才看得到，美術規範 26-3）
    if (bandShown() && !Casino.isOpen('bac') && !Casino.canOpen('bac')) ctx.fillRect(0, (BAND() + 8 - cam) * SS, 88 * SS, (CONFIG_CASINO.proto.bandH - 8) * SS);   // 百家樂還沒開放：那半邊再暗
    ctx.globalCompositeOperation = 'lighter';
    const vh = cover ? cover.edge / S + 1 : ch / SS;   // 看得到的高度（地圖小格）；照不進來的燈不畫
    const glow = (x, y, r, a) => { if (y + r > 0 && y - r < vh) Px.drawGlow(ctx, SS, x, y, r, a); };
    if (bandShown()) casinoGlows(ctx, SS, cam, glow);
    overlays.forEach(o => { if (o.glow) { try { o.glow(ctx, SS, cam, reducedMotion ? 0 : tick); } catch (e) { console.warn(e); } } });   // P13e 花色貴客的桌邊光
    tables.forEach((t, i) => {
      const run = t.state === 'playing';
      const bp = fx && fx.ti === i && performance.now() < fx.endAt;
      if (bbjActive() && bbjFx.ti === i) glow(TABLE_CX, slotCy(i) - 4 - cam, 110, .5);   // 彩池開出那桌
      else if (bp) glow(TABLE_CX, slotCy(i) - 4 - cam, fx.kind === 'royal' ? 150 : 96, fx.kind === 'royal' ? .5 : .45);
      else glow(TABLE_CX, slotCy(i) - 4 - cam, run ? 78 : 52, run ? .32 : .12);
    });
    const sg = signRect(), jp = jpOn();
    // 牆上的燈：有 BBJ 看板時左邊壁燈被蓋掉，改成看板的暖光（美術規範 10-2：半徑 40、強度 .32；開出時放大）
    const glows = [[jp ? 42 : 22, jp ? 16 : 10, jp ? (bbjActive() ? 70 : 40) : 18, jp ? (bbjActive() ? .5 : .32) : .28], [90, 10, 18, .28], [178, 52, 28, .2], [129, 20, 22, .14]];
    glows.forEach(([x, y, r, a]) => glow(x, y + oy - cam, r, a));
    glow(sg.x + sg.w * .78, sg.y + 3 - cam, 18, .3);   // 招牌上的小燈
    if (ANNEX()) [[30, 14, 26, .3], [177, 16, 22, .15], [52, 50, 40, .18], [140, 70, 34, .22], [92, ANNEX() + 16, 22, .3]].forEach(([x, y, r, a]) => glow(x, y - cam, r, a));
    if (lw && (xoR > 0 || !SV().cull)) { ctx.translate(-lw * SS, 0); ctx.beginPath(); ctx.rect(0, 0, lw * SS, ch); ctx.clip(); LeftPx.glows(wingGeom(H)).forEach(([x, y, r, a]) => glow(x, y - cam, r, a)); }   // 裁在左欄內，光不漏到主店
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(cw / 2, ch / 2, cw * .4, cw / 2, ch / 2, Math.max(ch, cw) * .75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
    ctx.restore();
    moveLayer();
  }
  const moveLayer = () => { layer.style.transform = `translate(${Math.round(xo) * S}px, ${-Math.round(camY) * S}px)`; };   // 桌牌那層跟著鏡頭（停畫時也要：新手箭頭、紅點會量它的位置）

  // ================= P8 餐飲擴建區、BBJ 看板 =================
  let annexFx = false;
  // 蓋好飲料吧台：最上面插進擴建區（鏡頭往下補 116，畫面不跳），再往上捲到餐飲區
  function checkAnnexOpen() {
    if (!foodOn() || !st().food || st().food.annexShown || !st().food.bar.built) return;
    const before = OY();
    st().food.annexShown = true;
    st().tables.forEach(t => t.guests.forEach(g => { g._path = null; }));
    camY += OY() - before;
    annexFx = true;
    setTimeout(() => { animateCam(0, reducedMotion ? 1 : CONFIG_P5.proto.annexScrollMs); annexFx = false; }, reducedMotion ? 0 : 250);
    Bus.emit('annexOpen', {});
  }
  const annexAnimDone = () => !annexFx && !camAnim;
  const annexLooks = [201, 202, 203, 204, 205, 206].map(n => Px.makeGuest(n));
  function drawAnnex(c, tt) {
    const an = ANNEX();
    if (!an) return;
    const motion = reducedMotion ? null : tt;
    const f = st().food;
    P5Px.drawPass(c, motion, 4, 4, f.kitchen.built);
    P5Px.drawCounter(c, motion, 4, 44, 98);
    Px.drawGuest(c, annexLooks[0], 10, 48, 'back', motion, 13); Px.drawGuest(c, annexLooks[1], 46, 48, 'back', motion, 13);
    if (motion == null || (tick >> 3) % 3 !== 2) P5Px.drawFoodBubble(c, 22, 32, f.kitchen.built ? 'rice' : 'tea');
    P5Px.drawCafeTable(c, motion, 118, 64, annexLooks[2], annexLooks[3], 'rice', 'tea');
    P5Px.drawCafeTable(c, motion, 148, 64, annexLooks[4], annexLooks[5], 'tea', 'rice');
  }
  // 擴建區的地圖標籤：區名＋設施等級；廚房還沒蓋時鐵捲門上寫開放條件
  function annexTags() {
    if (!ANNEX()) return;
    const f = st().food;
    setTag('annex', 60, 84, 'tag annex', `<span class="dot"></span>擴建：餐飲區<span class="seat num">吧台 Lv.${f.bar.lv}` + (f.kitchen.built ? `・廚房 Lv.${f.kitchen.lv}` : '') + '</span>');
    if (!f.kitchen.built) {
      const need = CONFIG_P5.food.kitchen.unlockLifetime;   // 左上角有今晚主桌小條時，牌子往下讓開（跟「來客效果」一樣）
      setTag('lockKitchen', 54, typeof MtEntry !== 'undefined' && MtEntry.bufOn ? 40 : 13, 'tag locked', Food.kitchenUnlocked() ? '簡餐廚房・可以蓋了' : `${LOCK}簡餐廚房・累計 ${Fmt.num(need)}`);
    }
  }
  // 桌邊小物：點過餐的客人右手邊放紅茶杯或滷肉飯碗（美術規範 11-4）
  function drawFoodItems(c) {
    if (!foodOn()) return;
    const s = st(), keep = CONFIG_P5.proto.itemKeepSec;
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (!g._order || g.phase === 'walkIn' || s.clubAgeSec - g._order.at > keep) return;
      const [x, y] = P5Px.itemPos({ cx: TABLE_CX, cy: slotCy(ti) }, g.seat);
      P5Px.drawItem(c, x, y, g._order.icon);
    }));
  }
  // 點餐泡泡：客人頭上冒米白泡泡（裡面畫紅茶或滷肉飯）
  function drawFoodBubbles(c) {
    if (!foodOn()) return;
    const s = st(), sec = CONFIG_P5.proto.orderBubbleSec;
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (!g._order || g.phase === 'walkIn' || s.clubAgeSec - g._order.at > sec) return;
      const [x, y] = seatPos(ti, g.seat);
      P5Px.drawFoodBubble(c, x + 1, y - 11, g._order.icon);
    }));
  }
  // 賣出一份：在客人旁邊跳綠色「+12」（和抽水的金色分開）
  function foodFloat(ti, seat, amt) {
    if (ti < 0 || ti >= st().tables.length) return;
    const [x, y] = seatPos(ti, seat);
    floatText(x + 6, y - 8, '+' + Fmt.round(amt), 'food');
  }

  // ---- BBJ 看板：每手一枚小金幣從桌上飛進看板；飛到時看板閃兩下、數字往上跳；金額「跳動數字」慢慢靠近目標 ----
  const flights = [];
  let boardFlashUntil = -1, shownPool = null, lastPerf = 0, lastShown = 0;
  function coinFly(ti) {
    if (!jpOn() || reducedMotion || flights.length >= 10 || typeof ti !== 'number') return;   // P13c 奧馬哈桌（ti＝'plo'）在左欄：不飛
    flights.push({ ti, t0: tick });
  }
  function boardValue() {
    const b = st().bbj;
    if (!b) return 0;
    const now = performance.now(), dt = lastPerf ? Math.min(1, (now - lastPerf) / 1000) : 1;
    lastPerf = now;
    if (bbjActive()) return (lastShown = bbjFx.amount);
    if (shownPool == null || reducedMotion || shownPool > b.pool) shownPool = b.pool;
    else shownPool += (b.pool - shownPool) * Math.min(1, dt / CONFIG_P5.proto.boardEaseSec);
    if (Math.abs(b.pool - shownPool) < 1) shownPool = b.pool;
    return (lastShown = shownPool);
  }
  function drawBoardFx(c) {
    if (!jpOn()) return;
    const B = BOARD();
    const flash = bbjActive() || tick < boardFlashUntil, v = boardValue();   // 數字照樣往上跳（P13k 看不到看板時只是不畫）
    if (seen(B.y - 10, B.y + 50)) P5Px.drawBoard(c, B.x, B.y, v, bbjActive() ? tick : (reducedMotion ? 0 : tick >> 1), flash);
  }
  function drawCoinFlights(c) {
    if (!flights.length) return;
    const B = BOARD(), N = CONFIG_P5.proto.coinFlyFrames;
    for (let i = flights.length - 1; i >= 0; i--) {
      const fl = flights[i], k = tick - fl.t0;
      if (fl.ti >= st().tables.length || k > N + 4) { flights.splice(i, 1); continue; }
      if (k >= N) {   // 飛到了：看板閃兩下、旁邊冒閃光
        if (k === N && boardFlashUntil < tick) boardFlashUntil = tick + 3;
        Px.drawSpark(c, B.x + 8, B.y + 14, true); Px.drawSpark(c, B.x + 68, B.y + 12, k % 2 === 0);
        continue;
      }
      const f = k / N, x0 = TABLE_CX, y0 = slotCy(fl.ti) - 6, x1 = B.x + 38, y1 = B.y + 28;
      const x = Math.round(x0 + (x1 - x0) * f), y = Math.round(y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * 14);
      Px.drawCoinPx(c, x - 2, y - 2, k % 4 === 0);
    }
  }
  // 彩池開出：全店起立歡呼、那桌一直噴金幣、看板爆閃（6 秒，動畫期間不暫停發牌）
  function bbjHit(ti, amount) {
    bbjFx = { ti, tick0: tick, endAt: performance.now() + CONFIG_P5.bbj.onHit.animSec * 1000, amount };
    shownPool = null;
  }
  function drawBbjHitFx(c) {
    if (!bbjActive() || typeof bbjFx.ti !== 'number' || bbjFx.ti >= st().tables.length) return;
    const k = Math.max(0, tick - bbjFx.tick0), cx = TABLE_CX, cy = slotCy(bbjFx.ti);
    for (let i = 0; i < 10; i++) {
      const age = (k + i * 2) % 14;
      const x = Math.round(cx - 12 + i * 3 + (i - 4.5) * age * .7), y = Math.round(cy - 6 - 4 * age + .35 * age * age);
      if (age < 12) Px.drawCoinPx(c, x, y, (age + i) % 4 === 0);
    }
  }
  // 點到看板、擴建區
  function hitBoard(lx, ly) {
    if (!jpOn()) return false;
    const B = BOARD();
    return lx >= B.x - 2 && lx <= B.x + 78 && ly >= B.y - 2 && ly <= B.y + 32;
  }
  const hitAnnex = (lx, ly) => ANNEX() > 0 && ly >= 0 && ly < ANNEX() - 4;
  const boardAtCorner = () => jpOn() && OY() === 0;   // 看板就在地圖最左上角（還沒蓋餐飲區、娛樂桌區也還沒開）：今晚主桌的小條要換邊（js/mtentry.js）
  const boardPoint = () => { const B = BOARD(); return { x: B.x + 38, y: B.y + 30, y2: B.y + 32 }; };
  const annexPoint = () => ({ x: 52, y: 34, y2: 70 });

  // ---- P12 保全「石頭」：Lv0 不出現；Lv1 起站在門口地墊右邊、和門底對齊（美術規範 16-7）----
  // 待機：每 3 秒呼吸下沉 1px、每 6 秒轉頭一次；減少動態時不動。只站著，不做抓人、打架的動作
  // 參觀別人的店也用這個（js/socialui.js 傳對方公開資料的 gl）
  function drawGuardAtDoor(c, H, lv, t) {
    if (!lv || lv < 1 || typeof RaidPx === 'undefined') return;
    const P = (typeof CONFIG_RAID !== 'undefined' && CONFIG_RAID.proto) || { guardBreathSec: 3, guardTurnSec: 6, guardDoorDx: 42 };
    const tk = reducedMotion ? 0 : (t == null ? tick : t);
    const br = Math.round(P.guardBreathSec * 8), tu = Math.round(P.guardTurnSec * 8);   // 一格 125ms
    const sink = tk % br >= br - 4 ? 1 : 0;
    const turn = tk % tu >= tu - 4 ? ((Math.floor(tk / tu) % 2) ? 1 : -1) : 0;
    RaidPx.drawGuard(c, lv, 72 + P.guardDoorDx, H - 17 + sink, 1, { turn });
  }

  // ---- P4 場上記號：收錄愛心、事件驚嘆號、門口等位的客人、段位 5 金色招牌、名人牆 ----
  let legendFx = 0;   // 黑桃夫人進門光暈結束的時間（performance.now 毫秒）
  if (typeof Bus !== 'undefined') Bus.on('legendArrive', () => { legendFx = performance.now() + CONFIG_P5.proto9.legendAuraSec * 1000; });
  let queueHide = -1;   // P13i 店貓：排隊第幾位正在彎腰摸貓（js/cat.js 畫），這裡先不畫
  function drawP4Marks(c, H) {
    if (!Game.p4On() || typeof P4 === 'undefined') return;
    const s = st();
    // 收錄當下：客人頭上冒愛心 2 秒
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (g._heartAt == null || s.clubAgeSec - g._heartAt > 2.5 || g.phase === 'walkIn') return;
      const [x, y] = seatPos(ti, g.seat); Px.drawHeart(c, x + 3, y - 10 - ((tick >> 1) % 2));
    }));
    // 事件卡等著處理：相關的桌上方冒驚嘆號
    const P = s.events && s.events.pending;
    if (P && P.table != null && P.table < s.tables.length) Px.drawAlert(c, TABLE_CX + 48, slotCy(P.table) - 44, reducedMotion ? null : tick);
    // 門口紅繩：事件叫來、在等位的客人
    const q = (s.waitlist || []).filter(w => s.clubAgeSec >= w.notBefore).slice(0, CONFIG_P4.proto.queueShowMax);
    q.forEach((w, i) => i !== queueHide && Px.drawGuest(c, Px.typedLook(w.typeId, 7 + i, w.pc), 9 + i * 16, H - 40 + (i % 2), 'back', reducedMotion ? null : tick >> 1));
    if (s.fameTierLv >= 5) {
      Px.drawGoldSign(c, DOOR_X - 15, OY() + 1);
      if (Game.codexGotCount() >= CONFIG_P4.guests.types.length && CONFIG_P4.guests.types.length >= 20) Px.drawSpadeCard(c, DOOR_X + 17, OY() + 2);   // P9：圖鑑全滿 → 招牌多一張黑桃 A
    }
    const fw = fameWallSpot();
    // 名人牆：收錄 12 位（P9 起不用全滿）；20 位全滿換金框（企劃 37-4）
    const need12 = typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.enabled ? 12 : CONFIG_P4.guests.types.length;
    if (fw && s.fameTierLv >= 5 && Game.codexGotCount() >= need12) {
      Px.drawFameWall(c, fw.x, fw.y);
      if (Game.codexGotCount() >= CONFIG_P4.guests.types.length && need12 < CONFIG_P4.guests.types.length) { c.fillStyle = '#FFD77A'; c.fillRect(fw.x - 1, fw.y - 1, 28, 1); c.fillRect(fw.x - 1, fw.y + 14, 28, 1); c.fillRect(fw.x - 1, fw.y - 1, 1, 16); c.fillRect(fw.x + 26, fw.y - 1, 1, 16); }
    }
    // P9 黑桃夫人：坐下後桌邊淡淡一圈紫黑光暈；剛進門時門口亮 1 秒（企劃 37-2）
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (g.typeId !== 'spade' || g.phase === 'walkIn') return;
      const [x, y] = seatPos(ti, g.seat); Px.drawSpadeAura(c, x + 6, y + 14, reducedMotion ? 0 : tick, 0);
    }));
    if (legendFx && performance.now() < legendFx) Px.drawSpadeAura(c, DOOR_X + 6, H - 14, tick, 1);
    // 搭檔（小琪＋小陳）：坐下時頭上冒小對話泡泡
    s.tables.forEach((t, ti) => t.guests.forEach(g => {
      if (g._chatAt == null || s.clubAgeSec - g._chatAt > CONFIG_P5.proto9.sharkHintSec || g.phase === 'walkIn') return;
      const [x, y] = seatPos(ti, g.seat); Px.drawBubble(c, x + 8, y - 12, reducedMotion ? null : tick);
    }));
  }

  // ================= P6 娛樂桌區 =================
  let casHighlight = null;     // 面板打開的娛樂桌（'bj'／'bac'）畫黃銅虛線框
  let openFx = null;           // 開張動畫 { t0 }（performance.now 毫秒）
  const casLooks = new Map();
  function casLook(g) {
    let L = casLooks.get(g.id);
    if (!L) {
      L = g.typeId && Px.hasLook(g.typeId) ? Px.typedLook(g.typeId, g.seed % 100000, g.pc) : Px.makeGuest(g.seed % 100000);
      casLooks.set(g.id, L);
      if (casLooks.size > 120) casLooks.delete(casLooks.keys().next().value);
    }
    return L;
  }
  // P9：娛樂桌也照派的荷官畫；代班荷官 21 點男、百家樂女
  const casDealerOf = k => { const d = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atCasino(k) : null; return d ? Px.dealerLook(d.id) : Px.tempDealerLook(k === 'bj' ? 1 : 2); };
  // 一局進行到第幾格（0～31，照 roundSec 等比拉長）
  const roundFrame = k => { const t = Casino.T(k); return Math.min(31, Math.floor(t.timer / Casino.roundSec(k) * 32)); };
  function casState(k) {
    const t = Casino.T(k);
    if (!t.open) return Casino.canOpen(k) ? 'empty' : 'locked';
    return t.guests.length ? 'run' : 'idle';
  }
  function casView(k) {
    const t = Casino.T(k), L = t._last || {};
    const v = { state: casState(k), seated: [], guests: {}, dealer: casDealerOf(k), res: L.res, result: L.result, pair: L.pair, tie: L.tie, pick: {}, bigwin: L.bigWin };
    t.guests.forEach(g => { v.seated.push(g.seat); v.guests[g.seat] = casLook(g); if (g.pick) v.pick[g.seat] = g.pick; });
    v.seated.sort((a, b) => a - b);
    return v;
  }
  // 開張動畫的進度：布簾 0～1、黃銅光
  function openState() {
    if (!openFx) return { open: 1, flash: false };
    const P = CONFIG_CASINO.proto, e = performance.now() - openFx.t0;
    if (reducedMotion) return { open: 1, flash: false };
    const open = e >= P.openCurtainMs ? 1 : Math.floor(e / (P.openCurtainMs / 4)) / 4;
    return { open, flash: e >= P.openCurtainMs && e < P.openCurtainMs + P.openFlashMs };
  }
  // 第 6 張撲克桌開了：插進娛樂區（鏡頭往下補同樣的距離，畫面不跳）→ 布簾拉開 → 黃銅光 → 鏡頭往上捲到娛樂區
  function checkCasinoOpen() {
    if (!casinoOn() || !Casino.areaOpen() || !st().casino || st().casino.areaShown) return;
    const before = OY();
    st().casino.areaShown = true;
    // OY 變了：走路中的客人事先算好的路徑作廢，讓 sim.js 重算
    st().tables.forEach(t => t.guests.forEach(g => { g._path = null; }));
    const P = CONFIG_CASINO.proto;
    camY += OY() - before;   // 插進來多少高度，鏡頭就往下補多少（沒擴建區 130、有擴建區 96）
    openFx = { t0: performance.now() };
    if (layer) {
      const fl = document.createElement('div');
      fl.className = 'archflash';
      Object.assign(fl.style, { left: ((ARCH.x - 4) * S) + 'px', top: ((OY()) * S) + 'px', width: ((ARCH.w + 8) * S) + 'px', height: (35 * S) + 'px', animationDelay: (reducedMotion ? 0 : P.openCurtainMs) + 'ms' });
      layer.appendChild(fl);
      setTimeout(() => fl.remove(), P.openCurtainMs + P.openFlashMs + 50);
    }
    setTimeout(() => { if (!camAnim) animateCam(ANNEX() ? Math.max(0, BAND() - 32) : 0, P.openScrollMs); }, reducedMotion ? 0 : P.openCurtainMs + P.openFlashMs);
    setTimeout(() => { openFx = null; }, P.openCurtainMs + P.openFlashMs + 50);
    Bus.emit('casinoArea', {});
  }
  const casinoAnimDone = () => !openFx;
  function drawCasino(c, tt) {
    if (!casinoOn()) return;
    checkCasinoOpen();
    const oy = OY();
    if (!bandShown()) return;
    if (hiRow()) hiAllinSync();
    if (!seen(BAND() - 30, oy + 50)) return;
    const o = openState();
    CasinoPx.drawArchOpen(c, o.open, o.flash, true, ARCH, oy);
    const top = casTop();
    const kb = casState('bac') === 'run' ? roundFrame('bac') : null, kj = casState('bj') === 'run' ? roundFrame('bj') : null;
    const motion = reducedMotion ? null : tt;
    CasinoPx.drawBac(c, Object.assign(casView('bac'), { x: BAC_X, y: top }), kb, motion);
    CasinoPx.drawBJ(c, Object.assign(casView('bj'), { cx: BJ_CX, top }), kj, motion);
    // P13d 下排：高額百家樂、高額 21 點
    if (hiRow()) {
      const vb = hiView('hbac'), vj = hiView('hbj');
      HiPx.drawHiBac(c, Object.assign(vb, { x: 2, y: BAND() + 100 }), vb.k, motion);
      HiPx.drawHiBJ(c, Object.assign(vj, { cx: 147, top: BAND() + 100 }), vj.k, motion);
    }
  }
  // P13e 花色貴客的長相：drawGuest／drawWalker 看到 g.suit 就改畫 SuitPx.drawFig（含頭上徽章）
  const suitLook = id => Object.assign({ phase: { spade: 3, heart: 11, diamond: 19, club: 27 }[id] }, SuitPx.lookOf(id), { suit: id });
  // ================= P13d 高額桌（美術規範 17-10）=================
  const hiOn = () => typeof HiCasino !== 'undefined' && typeof HiPx !== 'undefined' && HiCasino.on();
  const hiRow = () => hiOn() && bandShown() && BAND_H() > CONFIG_CASINO.proto.bandH;
  const HI = { hbac: { x: 42, cy: 117, sy: 118 }, hbj: { x: 147, cy: 116, sy: 116 } };   // 桌子中心（y＝BAND 之後幾格）、灰牌位置
  const hiDealers = { hbac: Px.dealerOf(61), hbj: Px.dealerOf(19) };
  const hiLooks = new Map();
  function hiLook(g) {
    let L = hiLooks.get(g.id);
    if (!L) { L = g.suit && typeof SuitPx !== 'undefined' ? suitLook(g.suit) : g.typeId && Px.hasLook(g.typeId) ? Px.typedLook(g.typeId, g.seed % 100000, g.pc) : Px.makeGuest(g.seed % 100000); hiLooks.set(g.id, L); if (hiLooks.size > 40) hiLooks.delete(hiLooks.keys().next().value); }
    return L;
  }
  // P13g 剪綵進行中、還沒翻面（TL.swap 之前）→ 沒開的高額桌一律畫上鎖
  const hallView = () => (typeof Hall !== 'undefined' && typeof HallPx !== 'undefined' ? Hall.view() : null);
  function hiState(k) {
    const t = HiCasino.T(k);
    if (!t) { const hv = hallView(); if (hv && hv.ms < HallPx.TL.swap) return 'locked'; return HiCasino.canOpen(k) ? 'empty' : 'locked'; }
    if (t.guests.length) return 'run';
    return HiCasino.reserveOk(k) ? 'idle' : 'noreserve';
  }
  const hiFrame = k => { const t = HiCasino.T(k); return Math.min(31, Math.floor(t.timer / HiCasino.roundSec(k) * 32)); };
  function hiView(k) {
    const s = hiState(k), t = HiCasino.T(k), L = (t && t._last) || {};
    const v = { state: s, seated: [], guests: {}, dealer: hiDealers[k], k: null, allin: !!t && t.raise >= 10, raise: !!t && t.raise === 3,
      house: L.house || null, pick: L.pick || (t ? t.pick : 'B'), result: L.result || 'B', res: L.res || {} };
    if (!t) return v;
    t.guests.forEach(g => { v.seated.push(g.seat); v.guests[g.seat] = hiLook(g); });
    v.seated.sort((a, b) => a - b);
    if (s === 'run') v.k = hiFrame(k);
    return v;
  }
  // 大贏／大輸／梭哈：桌上大字（HTML）＋地上光；鏡頭看不到那桌時出邊緣小標
  const hiFxAt = { hbac: -1e9, hbj: -1e9 }, hiFxKind = { hbac: null, hbj: null }, hiAllinEl = { hbac: null, hbj: null }, hiBigEl = { hbac: null, hbj: null };
  const hiMoney = v => (v < 0 ? '−' : '+') + Fmt.num(Math.abs(Math.round(v)));
  function hiEl(k, cls, html) {
    const d = document.createElement('div');
    d.className = 'hifx ' + cls;
    d.innerHTML = html;
    d.style.left = (HI[k].x * S) + 'px'; d.style.top = ((BAND() + HI[k].cy) * S) + 'px';
    d.querySelectorAll('canvas[data-icon]').forEach(cv => Px.paintIcon(cv, cv.dataset.icon));
    layer.appendChild(d);
    return d;
  }
  function hiFx(k, e) {
    if (!layer || !hiRow() || !HI[k]) return;
    if (e.type === 'allin') {
      if (hiAllinEl[k]) hiAllinEl[k].remove();
      hiAllinEl[k] = hiEl(k, 'allin', '<b>梭哈！</b><span>這局全桌 ×10</span>');
      hiPing(k, 'allin');
      return;
    }
    if (!e.big) return;
    hiFxAt[k] = performance.now(); hiFxKind[k] = e.big;
    if (hiBigEl[k]) hiBigEl[k].remove();
    const html = e.big === 'win' ? `<b class="num">${hiMoney(e.amt)}</b><span>店家大贏！</span>`
      : `<b class="num">${hiMoney(e.amt)}</b><span>大戶贏走了！${e.heat ? `<i class="heatb"><canvas data-icon="flame" width="8" height="8"></canvas>熱度 +${e.heat}</i>` : ''}</span>`;
    const el = hiBigEl[k] = hiEl(k, e.big, html);
    const done = () => { el.remove(); if (hiBigEl[k] === el) hiBigEl[k] = null; };
    el.addEventListener('animationend', ev => { if (ev.target === el && ev.animationName === 'hiPop') done(); });   // 只認大字自己的動畫（小牌的 hiLate 不算）
    setTimeout(done, reducedMotion ? 2000 : 2700);
    hiPing(k, e.big);
  }
  // 梭哈大字：下注階段（k 0～5）亮著，發牌（k ≥ 6）時加 .out 0.2 秒後移除
  function hiAllinSync() {
    ['hbac', 'hbj'].forEach(k => {
      const el = hiAllinEl[k];
      if (!el) return;
      const t = HiCasino.T(k);
      if (!t || !t.guests.length || t.raise < 10 || hiFrame(k) >= 6) {
        hiAllinEl[k] = null; el.classList.add('out'); setTimeout(() => el.remove(), 220);
      }
    });
  }
  function hiGlows(ctx, SS, cam) {
    if (!hiRow()) return;
    const now = performance.now();
    ['hbac', 'hbj'].forEach(k => {
      const s = hiState(k);
      if (s === 'locked' || s === 'empty') return;
      const ms = now - hiFxAt[k], f = s === 'run' ? hiFrame(k) : 0;
      const kind = hiFxKind[k] === 'lose' && ms < 1300 ? 'lose' : hiFxKind[k] === 'win' && ms < 2200 && f >= 14 ? 'win' : s === 'run' ? 'run' : 'idle';
      HiPx.drawGlow(ctx, SS, HI[k].x, BAND() + HI[k].cy - cam, 62, kind, ms);
    });
  }
  const hiLockW = { hbac: 0, hbj: 0 };   // 高額桌鎖牌上一格的寬度（螢幕像素）：窄螢幕把鎖牌夾在畫面內
  const hiBtnW = { hbac: 0, hbj: 0 };   // 開桌鈕上一格的寬度（螢幕像素）：用來把按鈕夾在畫面內
  function hiTags() {
    if (!hiRow()) return;
    const H = CONFIG_LEFT.highStakes;
    // P13g（企劃 96-6、設計稿第 3 節）：段位 6 之前兩桌共用一塊「VIP 高額廳・名氣段位 6 開張」預告牌；剪綵翻面前也是這塊
    const hv = hallView(), TL = typeof HallPx !== 'undefined' ? HallPx.TL : null;
    const fame = st().fameTierLv || 1, needF = HiCasino.needFame();
    const pre = Game.p4On() && needF > 0 && (fame < needF || (hv && hv.ms < TL.swap));
    const flipIn = hv && !hv.rm && hv.ms >= TL.swap && hv.ms < TL.flipIn[1] ? ' flip-in' : '';
    const bothShut = !HiCasino.T('hbac') && !HiCasino.T('hbj');
    if (pre && bothShut) {
      const lvTxt = ['bj', 'bac'].map(n => (Casino.isOpen(n) ? 'Lv' + Casino.T(n).betLv : '還沒開'));
      const allOk = ['hbj', 'hbac'].every(k => HiCasino.normalLv(k) >= HiCasino.needLv(k));
      const out = hv && !hv.rm && hv.ms >= TL.flipOut[0] ? ' flip-out' : '';
      const el = setTag('hihall', 92, BAND() + 80, 'tag locked stack hall-soon' + out,
        `<span class="l1">${LOCK}${H.text.hallSoon}<span class="vipb">VIP</span></span><span class="l2">名氣段位 ${needF} 開張<i>（現在 ${Math.min(fame, needF - 1)}）</i></span>`
        + (allOk ? '' : `<small>另需一般 21 點・百家樂下注上限 Lv${HiCasino.needLv('hbj')}（現在 ${lvTxt.join('／')}）</small>`));
      el.dataset.casino = 'hbac';
      return;
    }
    ['hbac', 'hbj'].forEach(k => {
      const s = hiState(k), x = HI[k].x, F = HiCasino.cfgOf(k), t = HiCasino.T(k);
      if (s === 'locked') {
        const lv = HiCasino.normalLv(k);
        // 段位還沒到（只會在「測試存檔已開另一張」時走到這裡）→ 寫段位；到了 → 寫還差的一般桌下注上限（設計稿第 3 節縮短的寫法）
        const cond = pre ? `名氣段位 ${needF} 開張（現在 ${fame}）` : `還差：下注上限 Lv${HiCasino.needLv(k)}（${lv ? '現在 ' + lv : '還沒開'}）`;
        // 窄螢幕（手機直式 375）：鎖牌比較寬時左右會被切掉 → 夾在畫面內（左右各留 2 格），寬度用上一格量到的
        const halfL = hiLockW[k] / 2 / S, xl = Math.max(halfL + 2, Math.min(W - halfL - 2, x));
        const elL = setTag('hi' + k + 'l', xl, BAND() + 85, 'tag locked stack' + flipIn, `<span class="l1">${LOCK}${F.short}</span><small>${cond}</small>`);
        hiLockW[k] = elL.offsetWidth || hiLockW[k];
        elL.dataset.casino = k;
      } else if (s === 'empty') {
        const cost = HiCasino.openCost(k), ok = st().coins >= cost, label = '開' + F.short;
        const html = ok ? `${label} <canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>${Fmt.num(cost)}`
          : `<span>${label} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
        // P13d 既有問題：高額百家樂（x42）的開桌鈕比較寬時左邊超出畫面 → 夾在畫面內（左右各留 3 格）
        const half = hiBtnW[k] / 2 / S, xx = Math.max(half + 3, Math.min(W - half - 3, x));
        const el = setTag('hi' + k + 'b', xx, BAND() + 110, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn' + flipIn, html, 'button');
        hiBtnW[k] = el.offsetWidth || hiBtnW[k];
        el.dataset.act = 'casinoOpen'; el.dataset.casino = k;
      } else {
        const n = t.guests.length;
        const st2 = s === 'run' ? (t.raise >= 10 && hiFrame(k) < 6 ? '梭哈！' : '營業中') : s === 'idle' ? '沒有客人' : '';
        const cls = 'tag hi' + (s === 'run' ? '' : ' off') + (s === 'run' && t.raise >= 10 && hiFrame(k) < 6 ? ' allin' : '');
        setTag('hi' + k + 't', x, BAND() + 79, cls, `<span class="vipb">VIP</span>${F.short}${st2 ? '・' + st2 : ''} <span class="seat num">${n}/${H.seats}</span>`).dataset.casino = k;
        if (s === 'noreserve') setTag('hi' + k + 's', x, BAND() + HI[k].sy, 'hsign', '準備金不足<small>大戶不上桌</small>');
      }
    });
  }
  // 鏡頭看不到高額桌時的邊緣小標：在左欄 → 右邊緣；在主店但捲到下面 → 資訊列下方置中（美術規範 17-10）
  const hiPings = [];
  function hiVisible(k) {
    if (atLeft()) return false;
    const y = BAND() + HI[k].cy;
    return y >= camY + 10 && y <= camY + viewH() - 10;
  }
  function hiPing(k, kind) {
    if (!mapEl || hiVisible(k)) return;
    const text = '高額桌 ' + (kind === 'lose' ? '大輸' : kind === 'win' ? '大贏' : '梭哈！');
    const W = CONFIG_LEFT.swipe, side = atLeft() ? 'r' : 'top';
    const old = hiPings.findIndex(p => p.text === text);
    if (old >= 0) { hiPings[old].el.remove(); hiPings.splice(old, 1); }
    while (hiPings.length >= W.pingMax) { hiPings[0].el.remove(); hiPings.shift(); }
    const el = document.createElement('div');
    el.className = 'edge-ping ' + side + ' ' + (kind === 'lose' ? 'hi-lose' : 'hi-win');
    const wy = BAND() + HI[k].cy;
    el.innerHTML = side === 'r' ? text + '<i>▶</i>' : (wy < camY ? '▲ ' : '▼ ') + text;
    el.addEventListener('pointerdown', ev => ev.stopPropagation());
    el.addEventListener('pointerup', ev => { ev.stopPropagation(); if (atLeft()) snapX('main'); animateCam(Math.max(0, Math.min(maxCam(), wy - viewH() * .35)), 220); el.remove(); const i = hiPings.findIndex(p => p.el === el); if (i >= 0) hiPings.splice(i, 1); });
    mapEl.appendChild(el);
    const now = performance.now();
    hiPings.push({ el, text, k, side, wy, flashUntil: now + W.pingFlashSec * 1000, until: now + (W.pingFlashSec + W.pingHoldSec) * 1000 });
    updateEdge();
  }
  function updateHiPings(now) {
    for (let i = hiPings.length - 1; i >= 0; i--) {
      const p = hiPings[i];
      // 時間到、或已經看得到那桌、或換了停點（左欄的小標回到主店、主店的小標滑到左欄）就收掉
      if (now > p.until || hiVisible(p.k) || (p.side === 'r') !== atLeft()) { p.el.remove(); hiPings.splice(i, 1); }
    }
    hiPings.forEach((p, i) => {
      if (p.side === 'r') p.el.style.top = Math.round(Math.max(8, Math.min(viewHpx - 60, (p.wy - camY) * S - 22)) + i * 50) + 'px';
      else p.el.style.marginTop = (i * 50) + 'px';
      p.el.classList.toggle('still', now > p.flashUntil);
    });
  }
  function casinoGlows(ctx, SS, cam, glow) {
    const top = casTop(), on = s => s === 'run' || s === 'idle';
    const g = (x, y, r, a) => glow(x, y - cam, r, a);
    g(97, BAND() + 50, 120, 0.12);                 // 整區淡淡的暖光
    g(ARCH.x + ARCH.w / 2, OY() + 18, 30, openFx && openState().flash ? 0.6 : 0.3);   // 拱門開著
    [['bj', BJ_CX], ['bac', BAC_X + 40]].forEach(([k, x]) => {
      const s = casState(k);
      g(x, top + 18, on(s) ? 74 : 56, on(s) ? 0.44 : s === 'empty' ? 0.30 : 0.05);
    });
    hiGlows(ctx, SS, cam);   // P13d 高額桌
  }
  // 地圖標籤、開桌按鈕（每次 updateTags 呼叫）
  function casinoTags() {
    const oy = OY();
    if (!bandShown()) {
      // 還沒開放：牆上拱門寫開放條件與進度（和俱樂部分頁一致）
      const need = casinoOn() ? Casino.areaNeed() : CONFIG.unlocks.casinoAtTables;
      // P7：y 9 → 20，讓出左邊牆上的招牌（招牌在 y4～18）
      // P8：牆左邊有 BBJ 看板時，標籤往右靠、字縮短一點（條件與進度照寫），才不會蓋到看板
      if (jpOn()) setTag('lockArch', 139, oy + 20, 'tag locked', `${LOCK}娛樂桌區・${need} 張桌開放 ${Math.min(st().tables.length, need)}/${need}`);
      else setTag('lockArch', 129, oy + 20, 'tag locked', `${LOCK}娛樂桌區・擁有 ${need} 張撲克桌開放・現在 ${Math.min(st().tables.length, need)}/${need}`);
      return;
    }
    const y = BAND() + 8;
    [['bj', 140], ['bac', 45]].forEach(([k, x]) => {
      const t = Casino.T(k), F = Casino.cfg(k), s = casState(k);
      if (s === 'run' || s === 'idle') {
        const html = s === 'run'
          ? `<span class="dot ${k}"></span>${F.name}・營業中<span class="seat num">${t.guests.length}/${F.seats}</span>`
          : `<span class="dot idle"></span>${F.name}・沒有客人`;
        setTag('cas' + k + 't', x, y, 'tag cas', html).dataset.casino = k;
      } else if (s === 'empty') {
        const cost = Casino.openCost(k), ok = st().coins >= cost;
        const label = k === 'bj' ? '開 21 點桌' : '開百家樂桌';
        const html = ok ? `${label} <canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>${Fmt.num(cost)}`
          : `<span>${label} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
        const el = setTag('cas' + k + 'b', k === 'bj' ? BJ_CX : BAC_X + 40, casTop() + 6, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', html, 'button');
        el.dataset.act = 'casinoOpen'; el.dataset.casino = k;
      } else {
        const cond = Casino.bacByFame() ? '名氣段位 ' + CONFIG_CASINO.unlock.baccaratFameLv + ' 開放' : '擁有 ' + CONFIG_CASINO.unlock.baccaratFallbackTables + ' 張撲克桌開放';
        setTag('cas' + k + 'l', BAC_X + 40, casTop() + 4, 'tag locked stack', `<span class="l1">${LOCK}百家樂桌</span><small>${cond}</small>`).dataset.casino = k;
      }
    });
    hiTags();   // P13d 下排高額桌
  }
  // 每局結算跳字（美術規範 12-6）：店贏金色、店輸珊瑚色（全形負號）；特殊結果多一行小標；客人大贏是熱度徽章
  function casinoFloat(k, e) {
    const left = k === 'sg' || k === 'nn';       // P13b 三公、妞妞：跳在左欄（座標＝左欄 x − LW）
    if (!layer || (left ? !LW() : !bandShown())) return;
    if (e.R === 0 && !e.bigWin) return;          // 平手、和局沒人押：不跳字
    const x = left ? 84 - LW() : k === 'bj' ? BJ_CX : BAC_X + 40, y = left ? leftCasTop(k) + 2 : k === 'bj' ? casTop() + 8 : casTop() + 2;
    const neg = e.amt < 0;
    const amt = (neg ? '−' : '+') + Fmt.round(Math.abs(e.amt));
    let top = '';
    if (e.bigWin) top = `<span class="big"><canvas data-icon="flame" width="8" height="8"></canvas>客人大贏！<b>熱度 +${e.heat}</b></span>`;
    if (e.label && !(e.label === '加倍贏' && !e.bigWin)) top += `<span class="lb${e.bigWin ? '' : ' gold'}">${e.label}</span>`;
    const f = document.createElement('div');
    f.className = 'cf' + (reducedMotion ? '' : ' anim');
    f.innerHTML = `${top}<span class="amt num${neg ? ' neg' : ''}${e.bigWin ? ' sm' : ''}">${amt}</span>`;
    f.querySelectorAll('canvas[data-icon]').forEach(cv => Px.paintIcon(cv, cv.dataset.icon));
    f.style.left = (x * S) + 'px';
    f.style.top = ((y - (e.bigWin ? 22 : top ? 10 : 0)) * S) + 'px';
    layer.appendChild(f);
    setTimeout(() => f.remove(), 1250);
  }
  function focusCasino(k, panelPx) {
    casHighlight = k; highlight = -1;
    const visible = (viewHpx - panelPx) / S;
    const left = typeof Casino !== 'undefined' && Casino.isLeft && Casino.isLeft(k);
    if (left && LW() && !atLeft()) snapX('left');   // P13b 三公、妞妞在左欄：先滑過去
    const hi = !!HI[k];
    if (hi && atLeft()) snapX('main');               // P13d 高額桌在主店下排
    const target = (left ? leftCasTop(k) : hi ? BAND() + HI[k].cy - 14 : casTop()) + 14 - Math.max(50, visible * 0.5);
    camExtra = 0;
    animateCam(Math.max(0, Math.min(maxCam(), target)), 220);
  }
  // P13b 左欄娛樂段：三公、妞妞桌上緣（左欄自己的座標，y 和主店同一套）
  const leftCasTop = k => BAND() + (k === 'nn' ? 102 : 30);
  function hitCasino(lx, ly) {
    if (!bandShown()) return null;
    // P13d 下排高額桌：y BAND+74～BAND+150，x 0～86＝高額百家樂、102～193＝高額 21 點
    if (hiRow() && ly >= BAND() + 74 && ly <= BAND() + 150) {
      if (lx >= 0 && lx <= 86) return 'hbac';
      if (lx >= 102 && lx <= 193) return 'hbj';
      return null;
    }
    const top = casTop();
    if (ly < top - 26 || ly > top + 48) return null;
    if (lx >= 102 && lx <= 193) return 'bj';
    if (lx >= 0 && lx <= 86) return 'bac';
    return null;
  }
  const casinoPoint = k => (k === 'sg' || k === 'nn') ? leftPoint(k) : HI[k] ? { x: HI[k].x, y: BAND() + 80, y2: BAND() + 150 } : ({ x: k === 'bj' ? BJ_CX : BAC_X + 40, y: BAND() + 6, y2: casTop() + 50 });

  // ================= P13a 左側擴建：左欄、左右滑（美術規範 17-1、17-2）=================
  let wingBg = null, wingBgKey = '', lastBandH = null, wingFlashUntil = 0, peekT = null;
  const cafeLooks = [Px.makeGuest(311), Px.makeGuest(312)];
  const sofaLooks = new Map();
  function sofaLook(w) {
    let L = sofaLooks.get(w);
    if (!L) { L = w.typeId && Px.hasLook(w.typeId) ? Px.typedLook(w.typeId, w.seed % 100000, w.pc) : Px.makeGuest(w.seed % 100000); sofaLooks.set(w, L); if (sofaLooks.size > 40) sofaLooks.delete(sofaLooks.keys().next().value); }
    return L;
  }
  // 左欄的版面（左欄自己的座標）：餐飲段 0～AH、娛樂段 BT～BT+CB、撲克段 HY 以下（和主店同一排對齊）
  // P13b 三公、妞妞桌的畫面資料（LeftPx.drawSmall）：開著＝照真的牌；可以開＝黃銅虛線空位；還不能開＝null（防塵布）
  function leftCasView(k) {
    if (!casinoOn() || !st().casino) return null;
    const t = Casino.T(k);
    if (!t.open) return Casino.canOpen(k) ? { state: 'empty' } : null;
    const L = t._last || {};
    const d = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atCasino(k) : null;
    const v = { state: t.guests.length ? 'run' : 'idle', seated: [], guests: {}, dealer: d ? Px.dealerLook(d.id) : Px.tempDealerLook(k === 'sg' ? 1 : 2),
      hands: L.hands || null, win: L.win || null, special: L.special || null, bigwin: !!L.bigWin, k: null };
    t.guests.forEach(g => { v.seated.push(g.seat); v.guests[g.seat] = casLook(g); });
    v.seated.sort((a, b) => a - b);
    if (v.state === 'run') v.k = roundFrame(k);
    return v;
  }
  // P13c 奧馬哈、短牌（LeftPx.drawSpecial）：開著＝照真的客人；可以開＝黃銅虛線空位；還不能開＝null（蓋布）
  let xpHl = null;
  const xpOn = () => typeof XPoker !== 'undefined';
  // 撲克段第幾格（Left.column() 決定顯示哪幾張、順序照 CONFIG_LEFT.column.order）
  // 不在左欄上的桌（還沒輪到）回傳 null，呼叫的地方要先確認
  const xpCy = k => { const i = Left.column().indexOf(k); return i < 0 ? null : slotCy(i); };
  function xpView(k) {
    if (!xpOn()) return null;
    const t = XPoker.T(k);
    if (!t) return XPoker.canOpen(k) ? { state: 'empty' } : null;
    const d = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atTable(k) : null;
    const v = { state: t.state === 'playing' ? 'run' : 'wait', game: t.kind === 'plo' ? 'omaha' : 'short', hole: XPoker.holeOf(t), seatSet: XPoker.seatSet(t),
      seated: [], guests: {}, patience: {}, leaving: {}, dealer: d ? Px.dealerLook(d.id) : Px.tempDealerLook(t.kind === 'plo' ? 1 : 2),
      plaque: t.kind === 'plo' ? String(t.variant) : '6+', hl: xpHl === k };
    const full = CONFIG.guest.patienceSec * Game.patienceBonus(t);
    t.guests.forEach(g => {
      if (g.phase === 'walkIn') return;
      v.seated.push(g.seat);
      v.guests[g.seat] = look(g);
      v.patience[g.seat] = Math.max(0, Math.min(1, g.patienceLeft / full));
      if (g.phase === 'giveup') v.leaving[g.seat] = true;
    });
    return v;
  }
  function focusXp(k, panelPx) {
    const cy = xpCy(k);
    if (cy == null) return;
    xpHl = k; highlight = -1; casHighlight = null;
    if (LW() && !atLeft()) snapX('left');
    const visible = (viewHpx - panelPx) / S;
    const target = cy - Math.max(50, visible * 0.5);
    camExtra = Math.max(0, target - Math.max(0, sceneH() - viewH()));
    animateCam(Math.max(0, target), 220);
  }
  // 左欄撲克段的跳字（抽水、底池翻倍）：座標＝左欄 x − LW
  function xpFloat(k, text, cls) { const cy = xpCy(k); if (cy != null) floatText(LeftPx.LCX + (cls === 'big' ? 0 : 26) - LW(), cy - (cls === 'big' ? 10 : 30), text, cls); }
  function wingGeom(H) {
    const l = Left.S, b = Left.building();
    const ph = Left.phase();
    return {
      // 撲克段每格：{ k 桌的代號（位置）, kind 種類（地毯顏色）, cy, v 畫面資料（null＝還不能開，蓋布）}
      slots: Left.column().map((k, i) => k === 'svip'
        ? { k, kind: 'svip', cy: slotCy(i), v: ph >= 2 && typeof SvipUI !== 'undefined' ? SvipUI.view(slotCy(i)) : null }   // P13i 天字號桌（js/svipui.js）
        : { k, kind: XPoker.kindOf(k), cy: slotCy(i), v: ph >= 2 ? xpView(k) : null }),
      sg: ph >= 1 ? leftCasView('sg') : null, nn: ph >= 1 ? leftCasView('nn') : null, hl: casHighlight === 'sg' || casHighlight === 'nn' ? casHighlight : null,
      H, AH: ANNEX(), BT: BAND(), CB: BAND_H(), HY: OY(), phase: Left.phase(), vphase: b ? Math.max(b.phase, Left.phase()) : Left.phase(), building: b ? b.phase : 0, prog: Left.buildProgress(),
      coffee: l.coffee.built, sofa: l.sofa.built, flash: performance.now() < wingFlashUntil,
      cam: camY, vh: viewH(), lw: LW(), at: xo > LW() / 2 ? 'left' : 'main',
    };
  }
  function drawWingNow(c, H) {
    if (!band.wing) { wingLayers(NUL); return; }   // P13k 看不到左欄：店貓在左欄的位置（點擊範圍、愛心用）照樣更新，只是不真的畫
    const o = wingGeom(off.height), lw = LW();
    const key = [o.H, o.AH, o.BT, o.CB, o.HY, o.vphase, lw, o.slots.map(s => s.k).join()].join('|');
    if (key !== wingBgKey || !wingBg) {
      wingBgKey = key;
      wingBg = document.createElement('canvas'); wingBg.width = lw; wingBg.height = o.H;
      LeftPx.drawWingBg(wingBg.getContext('2d'), o);
    }
    const W4 = CONFIG_LEFT.sofa.casinoWaitSec;
    o.lg = [0, 1, 2, 3].map(i => { const w = Left.sofaList[i]; return w ? { g: sofaLook(w), wait: w.who === 'cas' ? Math.max(0, w.wait / W4) : null, draw: typeof Cat !== 'undefined' ? Cat.sofaSitter(i) : null } : null; });   // draw：正在摸店貓的那位（js/cat.js）
    o.cg = cafeLooks;
    c.save(); c.beginPath(); c.rect(0, 0, lw, o.H); c.clip();
    if (band.y1 > band.y0) {
      c.drawImage(wingBg, 0, band.y0, lw, band.y1 - band.y0, 0, band.y0, lw, band.y1 - band.y0);
      o.seen = seen;
      LeftPx.drawWing(c, reducedMotion ? null : tick, o);
    }
    wingLayers(c);
    c.restore();
  }
  const wingLayers = c => overlays.forEach(q => { if (q.wing) { try { q.wing(c, tick); } catch (e) { console.warn(e); } } });   // 店貓在休息沙發區（座標＝左欄自己的）
  // 一期蓋好娛樂區加高：下面整段往下推 → 鏡頭跟著補、走路中的客人重算路線（和娛樂區開張同一套）
  function checkLeftLayout() {
    const h = BAND_H();
    if (lastBandH == null) { lastBandH = h; return; }
    if (h === lastBandH) return;
    const d = bandShown() ? h - lastBandH : 0;
    lastBandH = h;
    if (!d) return;
    st().tables.forEach(t => t.guests.forEach(g => { g._path = null; }));
    if (camY > BAND()) camY += d;
    clampCam();
  }
  // ---- 鏡頭左右：xo＝往左滑了多少（0＝主店、LW＝左欄）----
  function clampX() { const lw = LW(); if (!lw) { xo = 0; xAnim = null; return; } xo = Math.max(0, Math.min(lw, xo)); }
  // peek＝完工時自動「看一下左欄再滑回來」的那次滑動；其他任何換停點（玩家拖、點把手／小標、程式）都會取消待滑回
  function snapX(to, ms, peek) {
    if (!peek) clearTimeout(peekT);
    clampX();
    const target = to === 'left' ? LW() : 0;
    xAnim = { from: xo, target, t0: performance.now(), ms: reducedMotion ? 1 : (ms == null ? CONFIG_LEFT.swipe.snapMs : ms) };
  }
  function updateX() {
    if (!xAnim) return;
    const k = Math.min(1, (performance.now() - xAnim.t0) / xAnim.ms);
    xo = Math.round(xAnim.from + (xAnim.target - xAnim.from) * (1 - Math.pow(1 - k, 3)));   // 整數邏輯像素（不糊）
    if (k >= 1) { xo = xAnim.target; xAnim = null; }
  }
  const atLeft = () => LW() > 0 && xo > LW() / 2;
  // 左右滑把手、左邊緣小標（HTML，固定在地圖上，不跟著鏡頭）
  // 底部「左欄｜主店」停點小條：老闆 12/17 決定拿掉
  let edgeEl = null;
  const pings = [];
  function updateEdge() {
    if (!mapEl) return;
    const lw = LW();
    if (!edgeEl) {
      edgeEl = document.createElement('div'); edgeEl.className = 'edge-h hidden'; mapEl.appendChild(edgeEl);
      const tap = (el, fn) => {
        el.addEventListener('pointerdown', e => e.stopPropagation());
        el.addEventListener('pointerup', e => { e.stopPropagation(); fn(e); });
      };
      tap(edgeEl, () => { snapX(atLeft() ? 'main' : 'left'); });
    }
    edgeEl.classList.toggle('hidden', !lw || !!xAnim);
    if (lw) {
      const left = atLeft(), cls = 'edge-h ' + (left ? 'r' : 'l') + (xAnim ? ' hidden' : '');
      if (edgeEl.className !== cls) { edgeEl.className = cls; edgeEl.innerHTML = left ? '主店<i>▶</i>' : '<i>◀</i>左欄'; }
      const top = Math.round(viewHpx * .42) + 'px';
      if (edgeEl.style.top !== top) edgeEl.style.top = top;
    }
    // 左邊緣小標：只有停在主店時才出現；閃 3 秒、再停 10 秒；同時最多 2 個
    const now = performance.now();
    updateHiPings(now);   // P13d 高額桌的邊緣小標
    for (let i = pings.length - 1; i >= 0; i--) { const p = pings[i]; if (now > p.until || !lw || atLeft()) { p.el.remove(); pings.splice(i, 1); } }
    pings.forEach((p, i) => {
      const y = Math.max(8, Math.min(viewHpx - 60, (p.wy - camY) * S - 22)) + i * 50;
      p.el.style.top = Math.round(y) + 'px';
      p.el.classList.toggle('still', now > p.flashUntil);
    });
  }
  // 左欄有事：主店畫面左邊緣跳一個小標（點了就滑過去）；wy＝左欄那件事的 y
  let dragX = null;
  function leftPing(text, wy, sub, cls) {   // cls：P13i 天字號用 'sv'（黑金小標）
    if (!mapEl || !LW() || atLeft()) return;
    if (pings.some(p => p.text === text)) return;
    const W = CONFIG_LEFT.swipe;
    while (pings.length >= W.pingMax) { pings[0].el.remove(); pings.shift(); }
    const el = document.createElement('div');
    el.className = 'edge-ping' + (cls ? ' ' + cls : '');
    el.innerHTML = '◀ ' + text + (sub ? `<small>${sub}</small>` : '');
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('pointerup', e => { e.stopPropagation(); snapX('left'); animateCam(Math.max(0, Math.min(maxCam(), wy - viewH() * .35)), 220); });
    mapEl.appendChild(el);
    const now = performance.now();
    pings.push({ el, text, wy, flashUntil: now + W.pingFlashSec * 1000, until: now + (W.pingFlashSec + W.pingHoldSec) * 1000 });
    updateEdge();
  }
  // 擴建完成：黃銅柱亮一下；停在主店的話鏡頭往左滑一次，停 2.5 秒再滑回來（玩家自己動過就不滑回）
  function leftBuilt(phase) {
    wingFlashUntil = performance.now() + 1200;
    const y = phase === 1 ? (ANNEX() ? 0 : Math.max(0, BAND() - 20)) : Math.max(0, OY() - 20);
    if (atLeft()) { animateCam(Math.max(0, Math.min(maxCam(), y)), 300); return; }
    snapX('left', 420, true);
    animateCam(Math.max(0, Math.min(maxCam(), y)), 420);
    clearTimeout(peekT);
    peekT = setTimeout(() => { if (atLeft() && !dragX && !xAnim) snapX('main', 420, true); }, (CONFIG_LEFT.swipe.peekBackSec * 1000) + 420);
  }
  // 點左欄（左欄自己的座標）
  let onLeftTap = null, onMapAct = null;
  function hitWing(wx, wy) {
    if (Left.phase() < 1) return null;
    // P13b 三公、妞妞桌（含荷官、客人背影的範圍）
    for (const k of ['sg', 'nn']) { const top = leftCasTop(k); if (wx >= 18 && wx <= 150 && wy >= top - 14 && wy <= top + 50) return k; }
    // 撲克段每一格：範圍同主店撲克桌（牆和後巷不能點）
    if (Left.phase() >= 2) for (const k of Left.column()) { const cy = xpCy(k); if (Math.abs(wx - LeftPx.LCX) <= 78 && wy >= cy - 46 && wy <= cy + 38) return k; }
    if (!ANNEX()) return null;
    if (wx >= 4 && wx <= 104 && wy >= 28 && wy <= 66) return 'coffee';
    if (wx >= 4 && wx <= 132 && wy >= 68 && wy <= 114) return 'sofa';
    return null;
  }
  const leftPoint = k => {
    const lw = LW();
    if (k === 'coffee') return { x: 52 - lw + xo, y: 34, y2: 66 };
    if (k === 'sofa') return { x: 66 - lw + xo, y: 72, y2: 114 };
    if (k === 'sg' || k === 'nn') return { x: 84 - lw + xo, y: leftCasTop(k) - 14, y2: leftCasTop(k) + 50 };
    if (((xpOn() && XPoker.isKey(k)) || k === 'svip') && xpCy(k) != null) { const cy = xpCy(k); return { x: 84 - lw + xo, y: cy - 46, y2: cy + 38 }; }
    return { x: 84 - lw + xo, y: 60, y2: 120 };
  };

  // ---- 浮動 HTML 標籤 ----
  const LOCK = '<canvas class="pxicon lk" data-icon="lock" width="14" height="14"></canvas>';
  function setTag(key, x, y, cls, html, tagName) {
    let el = tagEls.get(key);
    if (!el) {
      el = document.createElement(tagName || 'div');
      layer.appendChild(el);
      tagEls.set(key, el);
    }
    const left = (x * S) + 'px', top = (y * S) + 'px';
    if (el.style.left !== left) el.style.left = left;
    if (el.style.top !== top) el.style.top = top;
    if (el._cls !== cls) { el.className = cls; el._cls = cls; }
    if (el._html !== html) {
      el.innerHTML = html; el._html = html;
      el.querySelectorAll('canvas[data-icon]').forEach(cv => Px.paintIcon(cv, cv.dataset.icon));
    }
    el._seen = true;
    return el;
  }
  function pips(have, need) {
    let s = '<span class="pips">';
    for (let k = 0; k < need; k++) s += `<u class="${k < have ? 'on' : ''}"></u>`;
    return s + '</span>';
  }
  function updateTags(H) {
    tagEls.forEach(el => { el._seen = false; });
    st().tables.forEach((t, i) => {
      const tier = Game.tierOf(t);
      const n = Sim.seatedOf(t).length;
      if (t.state === 'playing') {
        setTag('t' + i, TABLE_CX, slotCy(i) - 47, 'tag', `<span class="dot"></span>${t.id} 號桌・${tier.name} ${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)}<span class="seat num">${t.guests.length}/9</span>`);
      } else {
        setTag('t' + i, TABLE_CX, slotCy(i) - 47, 'tag wait', `<span class="dot"></span>${t.id} 號桌・等待開桌 ${pips(n, tier.minPlayers)}<span class="num">${n}/${tier.minPlayers}</span>`);
      }
    });
    if (hasEmptySlot()) {
      const cost = Game.newTableCost();
      const ok = st().coins >= cost;
      const html = ok
        ? `開新桌 <canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>${cost ? Fmt.num(cost) : '免費'}`
        : `<span>開新桌 ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
      const el = setTag('empty', TABLE_CX, slotCy(st().tables.length) - 24, ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn', html, 'button');
      el.dataset.act = 'newTable';
    }
    // 和俱樂部分頁一致：寫開放條件（老闆要求）；娛樂桌區開了以後換成兩張娛樂桌的標籤／開桌按鈕
    const p4 = Game.p4On();
    casinoTags();
    setTag('lockZone', 180, OY() + 100, 'tag locked vert', `${LOCK}錦標賽區<small>之後的版本推出</small>`);
    if (p4) updateBuffTags();
    annexTags();
    if (LW() && typeof LeftUI !== 'undefined') { try { LeftUI.tags(setTag, wingGeom(H)); } catch (e) { console.warn(e); } }   // P13a 左欄標籤（座標＝左欄 x − LW）
    overlays.forEach(o => { if (o.tags) { try { o.tags(setTag); } catch (e) { console.warn(e); } } });
    tagEls.forEach((el, k) => { if (!el._seen) { el.remove(); tagEls.delete(k); } });
  }

  // P4 暫時效果：指定桌的效果在桌名標籤右邊顯示小圖示＋倒數；全店的效果顯示在地圖左上
  function buffLabel(m) {
    const left = Math.max(0, Math.ceil((m.until - st().clubAgeSec) / 60)) + '分';
    if (m.guestWeight) return '客人變多 ' + left;
    const k = ['arrivalMult', 'stayMult', 'patienceMult', 'rakeMult', 'handTimeMult'].find(x => m[x] != null);
    if (!k) return null;
    const v = m[k], name = { arrivalMult: '來客', stayMult: '停留', patienceMult: '耐心', rakeMult: '抽水', handTimeMult: '發牌' }[k];
    const good = k === 'handTimeMult' ? v < 1 : v > 1;
    return { text: name + '×' + (Math.round(v * 100) / 100) + ' ' + left, good };
  }
  function updateBuffTags() {
    const s = st(), mods = Game.activeMods();
    s.tables.forEach((t, i) => {
      const parts = [];
      mods.filter(m => m.table === i).forEach(m => { const b = buffLabel(m); if (b && b.text) parts.push(`<span class="${b.good ? 'bu' : 'bd'}">${b.text}</span>`); });
      if (t.pausedUntil > s.clubAgeSec) parts.push(`<span class="bd">暫停 ${Math.ceil((t.pausedUntil - s.clubAgeSec) / 60)}分</span>`);
      if (t.noRake > 0) parts.push(`<span class="bd">不抽水 ${t.noRake}手</span>`);
      // 桌子右上角（錦標賽區左邊）一欄小標，最多 3 個
      if (parts.length) setTag('bf' + i, 162, slotCy(i) - 40, 'tag buff side', parts.slice(0, 3).join('') + (parts.length > 3 ? '<span>…</span>' : ''));
    });
    const span = b => typeof b === 'string' ? `<span class="bu">${b}</span>` : `<span class="${b.good ? 'bu' : 'bd'}">${b.text}</span>`;
    const all = mods.filter(m => m.table == null && m.kind !== 'repute').map(buffLabel).filter(Boolean).slice(0, CONFIG_P4.proto.buffIconsMax).map(span);
    // 好口碑會掛好幾小時，不能一直蓋住東西：有看板時貼在其他效果右邊（同一行，不壓到 1 號桌名牌）；
    // 還沒有看板時其他效果在牆的最上面（那裡有店名招牌），好口碑改放招牌下面、1 號桌名牌上面
    const rep = typeof Repute !== 'undefined' ? Repute.label() : '';
    const low = jpOn() || (typeof MtEntry !== 'undefined' && MtEntry.bufOn);   // 今晚主桌的小條佔著左上角時，也跟有看板一樣放到牆下面同一行（不疊到小條、廚房牌子）
    if (rep && low) all.push(`<span class="bu${all.length ? ' bf-rep' : ''}">${rep}</span>`);
    else if (rep) setTag('bfRep', 3, OY() + 34, 'tag buff left', span(rep));
    // P8：牆上有 BBJ 看板時，全店效果的小標改放在看板正下方（不蓋住看板）
    if (all.length) setTag('bfAll', 3, low ? OY() + 34 : 3, 'tag buff left', all.join(''));
  }

  // ---- 跳字 ----
  // 大字（cls='big'）同一桌（同位置）不疊：前一個還在播就排在它後面播（每個 1.8 秒）
  const bigNext = {};
  function floatText(lx, ly, text, cls) {
    if (!layer) return;
    if (cls === 'big') {
      const key = Math.round(lx) + '_' + Math.round(ly), now = performance.now(), at = Math.max(now, bigNext[key] || 0);
      bigNext[key] = at + 1800;
      if (at > now + 16) { setTimeout(() => floatNow(lx, ly, text, cls), at - now); return; }
    }
    floatNow(lx, ly, text, cls);
  }
  function floatNow(lx, ly, text, cls) {
    if (!layer) return;
    const f = document.createElement('div');
    f.className = 'float num ' + (cls || '');
    f.textContent = text;
    f.style.left = (lx * S) + 'px';
    f.style.top = (ly * S) + 'px';
    layer.appendChild(f);
    setTimeout(() => f.remove(), cls === 'big' ? 1800 : 1000);
  }
  function rakeFloat(ti, amount) { floatText(TABLE_CX + 26, slotCy(ti) - 30, '+' + Fmt.round(amount)); }
  function fullFloat() { floatText(DOOR_X + 6, sceneH() - 40, '客滿', 'full'); }
  function bigText(ti, text) { floatText(TABLE_CX, slotCy(ti) - 10, text, 'big'); }

  // ---- 鏡頭 ----
  const maxCam = () => Math.max(0, sceneH() - viewH()) + camExtra;
  function clampCam() { camY = Math.max(0, Math.min(maxCam(), camY)); }
  function scrollBy(dy) { camAnim = null; camY += dy; clampCam(); pan(); }
  function animateCam(target, ms) {
    const from = camY, t0 = performance.now();
    camAnim = { from, target, t0, ms };
  }
  function updateCam() {
    if (!camAnim) return;
    const k = Math.min(1, (performance.now() - camAnim.t0) / camAnim.ms);
    camY = camAnim.from + (camAnim.target - camAnim.from) * (1 - Math.pow(1 - k, 3));
    if (k >= 1) camAnim = null;
  }
  // 面板打開時：把那張桌子移到畫面上半部
  function focusTable(i, panelPx) {
    highlight = i;
    const visible = (viewHpx - panelPx) / S;           // 面板上方看得到的高度（邏輯像素）
    const target = slotCy(i) - Math.max(50, visible * 0.5);
    camExtra = Math.max(0, target - Math.max(0, sceneH() - viewH()));
    animateCam(Math.max(0, target), 220);
  }
  function unfocus() {
    highlight = -1; casHighlight = null; xpHl = null;
    const t = Math.max(0, Math.min(Math.max(0, sceneH() - viewH()), camY));
    animateCam(t, 180);
    setTimeout(() => { camExtra = 0; }, 200);
  }
  function scrollToEmptySlot() {
    const y = slotCy(st().tables.length);
    if (y - camY > viewH() - 40) animateCam(Math.min(Math.max(0, sceneH() - viewH()), y - viewH() * 0.6), 220);
  }

  // 邏輯座標 → 畫面座標（給提示泡泡用）
  function toScreen(lx, ly) {
    const r = mapEl.getBoundingClientRect();
    return { x: r.left + (lx + xo) * S, y: r.top + (ly - camY) * S, inView: ly - camY > 0 && ly - camY < viewH() };
  }
  // 提示泡泡指向桌子：y 是桌子上緣（泡泡在上方時用），y2 是桌子下緣（泡泡在下方時用，才不會蓋住桌子）
  const tablePoint = i => ({ x: TABLE_CX, y: slotCy(i) - 47, y2: slotCy(i) + 38 });
  const emptyPoint = () => ({ x: TABLE_CX, y: slotCy(st().tables.length) - 24, y2: slotCy(st().tables.length) + 2 });

  // ---- 點擊與拖曳 ----
  function hitGuest(lx, ly) {
    const tables = st().tables;
    for (let i = 0; i < tables.length; i++) {
      for (const g of tables[i].guests) {
        if (g.phase === 'walkIn') continue;
        const [x, y] = seatPos(i, g.seat);
        if (lx >= x - 1 && lx <= x + 13 && ly >= y - 1 && ly <= y + 14) return { t: tables[i], g, x, y };
      }
    }
    return null;
  }
  function hitTable(lx, ly) {
    for (let i = 0; i < st().tables.length; i++) {
      const cy = slotCy(i);
      if (Math.abs(lx - TABLE_CX) <= 78 && ly >= cy - 46 && ly <= cy + 38) return i;
    }
    return -1;
  }
  function onTap(clientX, clientY) {
    const r = mapEl.getBoundingClientRect();
    const lx = (clientX - r.left) / S - xo, ly = (clientY - r.top) / S + camY;
    if (lx < 0) {   // P13a 點到左欄
      const k = hitWing(lx + LW(), ly);
      if ((!k || k === 'sofa') && overlays.some(o => o.tapWing && o.tapWing(lx, ly))) return;   // 店貓在沙發區：整塊都是沙發面板的點擊範圍，所以貓身上先問貓（桌子、咖啡櫃照樣先）
      if (k && onLeftTap) onLeftTap(k);
      return;
    }
    if (overlays.some(o => o.tap && o.tap(lx, ly))) return;   // P10a：心願泡泡、選桌
    if (hitBoard(lx, ly) && onBoardTap) { onBoardTap(); return; }
    if (hitAnnex(lx, ly) && onAnnexTap) { onAnnexTap(); return; }
    const gh = hitGuest(lx, ly);
    const ti = hitTable(lx, ly);
    if (gh && onGuestTap) onGuestTap(gh);
    if (ti >= 0 && onTableTap) onTableTap(ti);
    const ck = ti < 0 ? hitCasino(lx, ly) : null;
    if (ck && onCasinoTap) onCasinoTap(ck);
    if (!gh && ti < 0 && !ck) overlays.some(o => o.tapLast && o.tapLast(lx, ly));   // P13i 店貓：什麼都沒點到才輪到貓（排在最後）
  }
  // ---- P10a：外掛圖層（畫在場景最上層、地圖標籤、優先處理點擊）----
  const overlays = [];
  function addOverlay(o) { overlays.push(o); }
  // P11a 巡桌的老闆要讓路：現在正在走動的人（裝飾用的服務生／閒晃客人、走進來的客人、走出去的客人）的位置（人物左上角）
  function movers() {
    const out = [];
    if (!st()) return out;
    if (!reducedMotion && ambient) ambient.forEach(wk => { if (wk.hold) return; const p = wk.path[(tick + wk.off) % wk.path.length]; if (p) out.push({ x: p.x, y: p.y, amb: 1 }); });   // amb＝裝飾用的人（不是真的在進出的客人）
    st().tables.forEach(t => t.guests.forEach(g => {
      if (g.phase !== 'walkIn' || !g._path) return;
      const p = g._path[Math.min(g._path.length - 1, Math.floor(g.d || 0))];
      if (p) out.push({ x: p.x, y: p.y });
    }));
    Sim.leavers.forEach(L => { const p = L.path[Math.min(L.path.length - 1, Math.floor(L.d))]; if (p) out.push({ x: p.x, y: p.y }); });
    overlays.forEach(o => { if (o.movers) { try { o.movers(out); } catch (e) { console.warn(e); } } });   // P13i 走過去摸貓的客人
    return out;
  }
  let onGuestTap = null, onCasinoTap = null, onCasinoOpen = null, onBoardTap = null, onAnnexTap = null;
  function bindInput() {
    let down = null;
    mapEl.addEventListener('pointerdown', e => {
      down = { x: e.clientX, y: e.clientY, cam: camY, xo, moved: false, id: e.pointerId, axis: null, t: performance.now(), lx: e.clientX, lt: performance.now(), vx: 0 };
      clearTimeout(peekT);   // P13a：玩家一摸畫面就不再自動滑回主店（不然正要點左欄的按鈕時畫面被拉走）
    });
    mapEl.addEventListener('pointermove', e => {
      if (!down || down.id !== e.pointerId) return;
      const dy = e.clientY - down.y, dx = e.clientX - down.x;
      if (!down.moved && (Math.abs(dy) > 8 || Math.abs(dx) > 8)) {
        down.moved = true;
        // P13a 鎖定方向：橫向拖（有左欄時）＝左右滑；其他＝上下捲（兩種不會同時發生）
        down.axis = LW() && Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (down.axis === 'x') { xAnim = null; dragX = down; clearTimeout(peekT); }
      }
      if (!down.moved) return;
      if (down.axis === 'x') {
        // 甩動速度（螢幕像素／毫秒，平滑一下）
        const now = performance.now(), dt = Math.max(1, now - down.lt);
        down.vx = down.vx * 0.5 + ((e.clientX - down.lx) / dt) * 0.5; down.lx = e.clientX; down.lt = now;
        xo = Math.round(down.xo + dx / S); clampX(); pan();
      }
      else { camAnim = null; camY = down.cam - dy / S; clampCam(); pan(); }
    });
    const end = e => {
      if (!down || down.id !== e.pointerId) return;
      const wasTap = !down.moved, axis = down.axis, startXo = down.xo, dxPx = e.clientX - down.x;
      // 手指停住太久才放手＝不算甩（速度當 0）
      const vx = (performance.now() - down.lt) > CONFIG_LEFT.swipe.flingMaxIdleMs ? 0 : down.vx;
      down = null; dragX = null;
      if (axis === 'x') {
        // 放手自動對齊（以螢幕像素為準，各種手機手感一樣）：拖超過 48px，或甩得夠快（≥0.5px/ms）且方向一致，就換停點；不然彈回
        const W2 = CONFIG_LEFT.swipe, lw = LW();
        const far = Math.abs(dxPx) >= W2.switchPx, fling = Math.abs(vx) >= W2.flingPxPerMs && Math.sign(vx) === Math.sign(dxPx);
        const to = far || fling ? (dxPx > 0 ? 'left' : 'main') : (startXo > lw / 2 ? 'left' : 'main');
        snapX(to);
        return;
      }
      if (wasTap && e.type === 'pointerup') {
        const btn = e.target.closest && e.target.closest('[data-act]');
        if (btn) {
          if (btn.dataset.act === 'newTable' && onEmptyTap) onEmptyTap();
          else if (btn.dataset.act === 'casinoOpen' && onCasinoOpen) onCasinoOpen(btn.dataset.casino);
          else if (onMapAct) onMapAct(btn.dataset.act, btn);   // P13a 左欄的按鈕（開工、蓋咖啡櫃／沙發）
          return;
        }
        onTap(e.clientX, e.clientY);
      }
    };
    mapEl.addEventListener('pointerup', end);
    mapEl.addEventListener('pointercancel', end);
    // 觸控：手指放開後瀏覽器會補發 mouse／click 事件，可能打到剛打開的面板遮罩而把面板關掉。
    // 地圖的捲動、點擊都自己處理（touch-action:none），所以直接取消補發的事件。
    mapEl.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    // 拖曳也要取消瀏覽器的預設動作：不取消的話，就算 touch-action:none 不捲頁面，Chrome 放開後仍會自己跑一段看不見的慣性捲動，
    // 這時點信封、分頁那類靠 click 的按鈕，會被當成「按住煞車」把點擊吃掉（手指甩得越快越容易中；地圖畫得順反而更常發生）
    mapEl.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    mapEl.addEventListener('wheel', e => {
      e.preventDefault();
      // P13a：觸控板橫向滑、Shift＋滾輪＝換停點（不縮放）
      const h = LW() && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey);
      if (h) { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) > 4 && !xAnim) snapX(d < 0 ? 'left' : 'main'); return; }
      scrollBy(e.deltaY / S);
    }, { passive: false });
  }

  function init(opts) {
    mapEl = document.getElementById('map');
    canvas = document.getElementById('mapCanvas');
    layer = document.getElementById('mapLayer');
    ctx = canvas.getContext('2d');
    onTableTap = opts.onTableTap; onEmptyTap = opts.onEmptyTap; onGuestTap = opts.onGuestTap; onCasinoTap = opts.onCasinoTap; onCasinoOpen = opts.onCasinoOpen;
    onBoardTap = opts.onBoardTap; onAnnexTap = opts.onAnnexTap;
    onLeftTap = opts.onLeftTap; onMapAct = opts.onMapAct;   // P13a
    if (typeof Bus !== 'undefined') {
      Bus.on('leftBuilt', e => leftBuilt(e.phase));
      // A4 牌桌小動畫（事件發出時等級已經加好了，所以原本的盲注＝現在 − 1）
      Bus.on('tierUp', e => playTableFx(e.table, 'tier', e.table.tierId - 1));
      Bus.on('milestone', e => { if (CONFIG.table.trimAt.includes(e.level)) playTableFx(e.table, 'trim'); });
      Bus.on('buyTable', e => playTableFx(e.table, 'new'));
      Bus.on('rest', tableFxClear);
      document.addEventListener('visibilitychange', () => { if (document.hidden) tableFxClear(); });
      Bus.on('leftFac', () => { render(); });
      Bus.on('coffeeSold', e => {
        if (e.kind === 'sg' || e.kind === 'nn') { if (LW()) floatText(84 - LW() + 10, leftCasTop(e.kind) - 6, '+' + Fmt.round(e.amt), 'food'); return; }   // P13b 左欄
        if (bandShown()) floatText((e.kind === 'bj' ? BJ_CX : BAC_X + 40) + 10, casTop() - 6, '+' + Fmt.round(e.amt), 'food');
      });
    }
    bindInput();
    window.addEventListener('resize', resize);
    resize();
  }

  // 每次主迴圈呼叫：到 125ms 就畫下一格
  let acc = 0;
  function frame(dtMs) {
    acc += dtMs;
    const fm = CONFIG.proto.renderFrameMs, moving = camAnim || xAnim;
    if (camAnim) updateCam();
    if (xAnim) updateX();
    if (acc >= fm) {
      acc %= fm;
      if (!reducedMotion) tick++;
      if (!checkCover()) render();
    } else if (!(cover && checkCover()) && moving) pan();   // 蓋住時每一幀都看：面板一關就補一格（平常由 watchCover 先通知，這裡是保險）
    updateEdge();
  }

  return {
    LW, get xo() { return xo; }, snapX, leftPing, leftPoint, atLeft, BAND_H, wingGeom, focusXp, xpFloat, xpView,   // P13c
    svipCy: () => (Left.on() ? xpCy('svip') : null),   // P13i 天字號桌在左欄的 cy（不在左欄上＝null）   // P13a 左側擴建
    init, frame, render, resize, bigPot, pathToSeat, pathToDoor, rakeFloat, fullFloat, bigText, floatText,
    tableView, tableFxOf, tableMoving,   // A4 牌桌長相
    focusTable, unfocus, scrollToEmptySlot, toScreen, tablePoint, emptyPoint, seatPos, slotCy,
    pathSeatToSeat, addOverlay, hitTable, hitGuest, TABLE_CX,   // P10a
    movers, AISLE_X, get tick() { return tick; },      // P11a 老闆巡桌
    sofaLook,   // 店貓：沙發客人的長相
    set tick(v) { tick = v; }, get ambient() { return ambient; }, serveRoute, behindTable,   // 測試用：服務生路線檢查、指定格數截圖
    casinoFloat, focusCasino, casinoPoint, hiFx, hiRow, hitCasino, casinoAnimDone, OY, drawGuardAtDoor,
    ANNEX, BAND, sceneH, maxCam, annexAnimDone, coinFly, bbjHit, foodFloat, boardPoint, boardAtCorner, annexPoint, signRect, fameWallSpot,   // P8
    get camY() { return camY; }, get boardShown() { return Math.round(lastShown); },
    get reducedMotion() { return reducedMotion; },
    get scale() { return S; },
    get cover() { return cover; }, get band() { return band; }, get offCanvas() { return off; },   // P13k 地圖省電（測試用）
    DOOR_X, suitLook, hiTableGeom: k => (k === 'hbac' ? { kind: 'bac', x: 2, y: BAND() + 100, gx: HI.hbac.x, gy: BAND() + HI.hbac.cy, tx: 76, ty: BAND() + 96 } : { kind: 'bj', cx: 147, top: BAND() + 100, gx: HI.hbj.x, gy: BAND() + HI.hbj.cy, tx: 174, ty: BAND() + 96 }),   // P13e
    panTo(wy, main, ms) { if (main !== false && atLeft()) snapX('main'); animateCam(Math.max(0, Math.min(maxCam(), wy - viewH() * .35)), ms || 260); },   // P13g 剪綵：ms 自訂   // P13e 上方小卡：點了鏡頭移過去
    get layerEl() { return layer; },
    get queueHide() { return queueHide; }, set queueHide(v) { queueHide = v; },   // P13i 店貓
  };
})();
