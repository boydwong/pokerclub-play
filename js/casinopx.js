// 娛樂桌區的像素畫：21 點半圓桌、百家樂長圓角桌、拱門布簾拉開、小圖示
// 照 design/mockup-casino.html（老闆已核准）與 docs/美術規範.md 第 12 節；畫法幾乎原樣搬過來，
// 只把「設計稿 32 格循環」改成由遊戲給：k＝這局進行到第幾格（0～31，照 roundSec 等比拉長；null＝沒人在玩），tt＝待機動作格數
const CasinoPx = (() => {
  const { OUT, PAL, GAME, box, drawRows, drawGuest, drawChairBack, DEALER_ROWS, drawSpark, drawCoinPx, drawCarpet, drawFloor } = Px;
  const BJ_R = { rx: 42, ry: 32 };
  const BJ_A = [160, 135, 112, 90, 68, 45, 20];   // 21 點 7 座（角度，0° 在右邊、90° 在最下面）
  const BAC_W = 80, BAC_H = 34;
  const CHIPC = ['#E04A3A', '#3D7BE0', '#4CAF50', '#FFF1D6', '#E04A3A', '#3D7BE0', '#4CAF50'];

  // 一局的節奏：0～5 下注、6～13 發牌（百家樂 11～13 瞇牌）、14～23 結算、24～31 收注／賠付
  const roundPh = k => (k == null ? { k: 0, ph: 'idle' } : { k, ph: k < 6 ? 'bet' : k < 14 ? 'deal' : k < 24 ? 'result' : 'settle' });

  function fillHalf(c, cx, top, rx, ry, color) { c.fillStyle = color; for (let y = 0; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); if (w > 0) c.fillRect(cx - w, top + y, w * 2, 1); } }
  function fillStadium(c, x, y, w, h, color) { const r = h / 2; c.fillStyle = color; for (let j = 0; j < h; j++) { const dy = j - r + 0.5; const ins = Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy))); c.fillRect(x + ins, y + j, w - 2 * ins, 1); } }
  function faceCard(c, x, y, red) { c.fillStyle = OUT; c.fillRect(x - 1, y - 1, 5, 6); c.fillStyle = PAL.card; c.fillRect(x, y, 3, 4); c.fillStyle = red ? '#D9483A' : '#1E1210'; c.fillRect(x + 1, y + 1, 1, 2); }
  function chipStack(c, x, y, col, n) { for (let i = 0; i < n; i++) { c.fillStyle = OUT; c.fillRect(x - 1, y - i * 2 - 1, 5, 3); c.fillStyle = col; c.fillRect(x, y - i * 2, 3, 1); c.fillStyle = '#FFF1D6'; c.fillRect(x + 1, y - i * 2, 1, 1); } }
  function backCard(c, x, y) { c.fillStyle = OUT; c.fillRect(x - 1, y - 1, 5, 6); c.fillStyle = PAL.cardBack; c.fillRect(x, y, 3, 4); c.fillStyle = '#F08A7A'; c.fillRect(x + 1, y + 1, 1, 1); }
  function bentCard(c, x, y) { backCard(c, x, y); c.fillStyle = PAL.card; c.fillRect(x + 2, y, 1, 2); c.fillRect(x + 1, y, 1, 1); c.fillStyle = OUT; c.fillRect(x + 3, y - 1, 1, 1); }
  function goldCard(c, x, y, red) { c.fillStyle = '#FFC23D'; c.fillRect(x - 1, y - 1, 5, 6); c.fillStyle = PAL.card; c.fillRect(x, y, 3, 4); c.fillStyle = red ? '#D9483A' : '#1E1210'; c.fillRect(x + 1, y + 1, 1, 2); }

  // 空位／鎖住：地上虛線（黃銅＝可以開；灰＝還沒開放）
  function dashHalf(c, cx, top, rx, ry, col) {
    for (let q = 0; q <= 80; q++) { if (q % 6 > 2) continue; const a = q / 80 * Math.PI; const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(top + Math.sin(a) * ry); c.fillStyle = OUT; c.fillRect(x, y + 1, 1, 1); c.fillStyle = col; c.fillRect(x, y, 1, 1); }
    for (let x = cx - rx; x <= cx + rx; x++) { if (((x - cx + rx) % 6) > 2) continue; c.fillStyle = OUT; c.fillRect(x, top + 1, 1, 1); c.fillStyle = col; c.fillRect(x, top, 1, 1); }
  }
  function dashStadium(c, x, y, w, h, col) {
    const r = h / 2; const pts = [];
    for (let i = x + r; i <= x + w - r; i++) { pts.push([i, y]); pts.push([i, y + h]); }
    for (let q = 0; q <= 40; q++) { const a = -Math.PI / 2 + q / 40 * Math.PI; pts.push([Math.round(x + w - r + Math.cos(a) * r), Math.round(y + r + Math.sin(a) * r)]); pts.push([Math.round(x + r - Math.cos(a) * r), Math.round(y + r + Math.sin(a) * r)]); }
    pts.forEach(([px, py]) => { if (((px + py) >> 1) % 3 === 2) return; c.fillStyle = OUT; c.fillRect(px, py + 1, 1, 1); c.fillStyle = col; c.fillRect(px, py, 1, 1); });
  }

  /* 21 點桌（半圓，荷官在直邊後方）
     tb = {cx, top, state:'run'|'idle'|'empty'|'locked', seated:[座位], guests:{座位:長相}, dealer:{長相},
           res:{座位:'win'|'lose'|'push'|'bj'|'dbl'|'dbl-l'}, bigwin} */
  function drawBJ(c, tb, k0, tt) {
    const { cx, top } = tb; const { rx, ry } = BJ_R; const F = GAME.blackjack;
    if (tb.state === 'empty' || tb.state === 'locked') { dashHalf(c, cx, top, rx, ry, tb.state === 'empty' ? PAL.brassHi : '#8A7A6A'); return; }
    const idle = tb.state === 'idle' || !tb.seated.length; const { k, ph } = idle ? roundPh(null) : roundPh(k0);
    const dealing = ph === 'deal' && k % 2 === 0;
    drawRows(c, Px.styleRows(DEALER_ROWS(dealing), tb.dealer, false), cx - 6, top - 12, tb.dealer, 16);
    fillHalf(c, cx, top + 3, rx + 2, ry + 2, OUT); fillHalf(c, cx, top + 2, rx + 1, ry + 1, PAL.skirt);
    c.fillStyle = OUT; c.fillRect(cx - rx - 2, top - 1, rx * 2 + 4, 2);
    fillHalf(c, cx, top, rx + 1, ry + 1, OUT); fillHalf(c, cx, top, rx, ry, PAL.rail); fillHalf(c, cx, top + 1, rx - 2, ry - 2, PAL.railHi); fillHalf(c, cx, top, rx - 2, ry - 2, PAL.rail);
    fillHalf(c, cx, top, rx - 4, ry - 4, PAL.track); fillHalf(c, cx, top, rx - 6, ry - 6, OUT); fillHalf(c, cx, top, rx - 7, ry - 7, F.felt); fillHalf(c, cx, top + 2, rx - 18, ry - 15, F.hi);
    c.fillStyle = PAL.rail; c.fillRect(cx - rx + 2, top, rx * 2 - 4, 3);
    box(c, cx - 12, top + 3, 24, 4, '#2A170C'); ['#E04A3A', '#3D7BE0', '#4CAF50', '#FFC23D', '#1E1A22', '#FFF1D6'].forEach((col, i) => { c.fillStyle = col; c.fillRect(cx - 11 + i * 4, top + 3, 3, 4); });
    box(c, cx + 15, top + 2, 6, 5, '#5C3A20', '#7A4A28'); c.fillStyle = PAL.cardBack; c.fillRect(cx + 15, top + 4, 2, 3);
    for (let q = 0; q <= 48; q++) { if (q % 3 === 2) continue; const a = q / 48 * Math.PI; c.fillStyle = F.line; c.fillRect(Math.round(cx + Math.cos(a) * (rx - 20)), Math.round(top + 6 + Math.sin(a) * (ry - 16)), 1, 1); }
    if (!idle && ph !== 'bet' && !(ph === 'settle' && k >= 30)) { faceCard(c, cx - 4, top + 9, true); if (ph === 'deal') backCard(c, cx + 1, top + 9); else faceCard(c, cx + 1, top + 9, false); }
    const seats = BJ_A.map((deg, i) => {
      const a = deg * Math.PI / 180; const ex = Math.round(cx + Math.cos(a) * rx), ey = Math.round(top + Math.sin(a) * ry);
      const px = Math.round(cx + Math.cos(a) * (rx - 12)), py = Math.round(top + Math.sin(a) * (ry - 9));
      return { i, ex, ey, px, py, qx: Math.round(cx + Math.cos(a) * (rx - 20)), qy: Math.max(top + 5, Math.round(top + Math.sin(a) * (ry - 16))) };
    });
    seats.forEach(s => { c.fillStyle = F.line; c.fillRect(s.px - 2, s.py + 2, 5, 1); c.fillRect(s.px - 2, s.py - 2, 1, 4); c.fillRect(s.px + 2, s.py - 2, 1, 4); });
    seats.forEach(s => {
      if (!tb.seated.includes(s.i) || idle) return; const r = (tb.res || {})[s.i] || 'lose'; const col = CHIPC[s.i];
      const order = tb.seated.indexOf(s.i);
      const betIn = ph !== 'bet' || k >= order; const lost = (r === 'lose' || r === 'dbl-l') && ph === 'settle';
      const take = ph === 'settle' && k >= 29;
      if (betIn && !lost && !take) chipStack(c, s.px - 1, s.py + 1, col, (r === 'dbl' || r === 'dbl-l') ? 3 : 2);
      if (lost && k < 26) { const f = (k - 24) / 2; chipStack(c, Math.round(s.px - 1 + (cx - s.px) * f), Math.round(s.py + 1 + (top + 5 - s.py) * f), col, 1); }
      if ((ph === 'result' && k >= 17 || ph === 'settle' && !take) && (r === 'win' || r === 'bj' || r === 'dbl')) chipStack(c, s.px + 3, s.py + 1, '#FFC23D', r === 'bj' ? 3 : 2);
      const n = ph === 'bet' ? 0 : ph === 'deal' ? (k >= 10 + order * 0.4 ? 2 : k >= 6 + order * 0.4 ? 1 : 0) : (ph === 'settle' && k >= 30 ? 0 : 2);
      for (let h = 0; h < n; h++) faceCard(c, s.qx - 3 + h * 4, s.qy, (s.i + h) % 2 === 0);
      if (n === 2 && (r === 'dbl' || r === 'dbl-l')) { c.fillStyle = OUT; c.fillRect(s.qx - 3, s.qy - 4, 7, 4); c.fillStyle = PAL.card; c.fillRect(s.qx - 2, s.qy - 3, 5, 2); }
      if (r === 'bj' && ph === 'result' && k % 2 === 0) drawSpark(c, s.qx + 4, s.qy - 4, true);
    });
    [...seats].sort((a, b) => a.ey - b.ey).forEach(s => {
      if (!tb.seated.includes(s.i)) { drawChairBack(c, s.ex - 6, s.ey + 2); return; }
      const r = (tb.res || {})[s.i]; const win = r === 'win' || r === 'bj' || r === 'dbl';
      const g = tb.guests[s.i]; const cheer = !idle && ph === 'result' && (r === 'bj' || (tb.bigwin && win));
      drawGuest(c, cheer ? Object.assign({}, g, { cheer: true }) : g, s.ex - 6, s.ey - 4, 'back', tt, 13); drawChairBack(c, s.ex - 6, s.ey + 8);
    });
    if (tb.bigwin && (ph === 'result' || (ph === 'settle' && k < 30))) coinBurst(c, cx, top + 8, k);
  }

  /* 百家樂桌（長圓角，荷官在上方凹口）
     tb = {x, y, state, seated:[0～8], guests, dealer, pick:{座位:'B'|'P'}, tie:[加押和局的座位], result:'B'|'P'|'T', pair, bigwin}
     座位 0～3：遠側（看到臉）；4～8：近側（背影） */
  function drawBac(c, tb, k0, tt) {
    const { x, y } = tb; const w = BAC_W, h = BAC_H; const cx = x + (w >> 1); const F = GAME.baccarat;
    if (tb.state === 'empty' || tb.state === 'locked') {
      dashStadium(c, x, y, w, h, tb.state === 'empty' ? PAL.brassHi : '#8A7A6A');
      if (tb.state === 'locked') { box(c, x + 6, y + 8, w - 12, h - 16, '#D8CFC0', '#EEE6D8'); c.fillStyle = '#B8AE9E'; for (let j = y + 12; j < y + h - 8; j += 5) c.fillRect(x + 8, j, w - 16, 1); c.fillRect(cx, y + 10, 1, h - 20); }
      return;
    }
    const idle = tb.state === 'idle' || !tb.seated.length; const { k, ph } = idle ? roundPh(null) : roundPh(k0);
    const FAR = [x + 4, x + 18, x + 52, x + 66], NEAR = [0, 1, 2, 3, 4].map(i => x + 10 + i * 15);
    const res = tb.result || 'B'; const showRes = ph === 'result' || (ph === 'settle' && k < 30);
    const pk = i => (tb.pick || {})[i] || 'B';
    const cheerAll = !idle && ph === 'result' && tb.pair;
    FAR.forEach((fx, i) => { if (tb.seated.includes(i)) { const g = tb.guests[i]; drawGuest(c, cheerAll ? Object.assign({}, g, { cheer: true }) : g, fx, y - 11, 'front', tt, 16); } else drawChairBack(c, fx, y - 6); });
    const dealing = ph === 'deal' && k < 11 && k % 2 === 0;
    drawRows(c, Px.styleRows(DEALER_ROWS(dealing), tb.dealer, false), cx - 6, y - 12, tb.dealer, 16);
    fillStadium(c, x - 2, y + 2, w + 4, h + 3, OUT); fillStadium(c, x - 1, y + 2, w + 2, h + 1, PAL.skirt);
    fillStadium(c, x - 1, y - 1, w + 2, h + 2, OUT); fillStadium(c, x, y, w, h, PAL.rail); fillStadium(c, x + 2, y + 1, w - 4, h - 3, PAL.railHi); fillStadium(c, x + 2, y + 2, w - 4, h - 4, PAL.rail);
    fillStadium(c, x + 4, y + 4, w - 8, h - 8, PAL.track); fillStadium(c, x + 6, y + 6, w - 12, h - 12, OUT); fillStadium(c, x + 7, y + 7, w - 14, h - 14, F.felt);
    c.fillStyle = F.hi; c.fillRect(cx - 20, y + 9, 40, 1);
    c.fillStyle = PAL.rail; c.fillRect(cx - 9, y + 4, 18, 5); c.fillStyle = OUT; c.fillRect(cx - 9, y + 9, 18, 1);
    box(c, cx - 7, y + 5, 14, 3, '#2A170C'); ['#E04A3A', '#3D7BE0', '#FFC23D'].forEach((col, i) => { c.fillStyle = col; c.fillRect(cx - 6 + i * 5, y + 5, 4, 3); });
    const blink = k % 2 === 0;
    const lineP = showRes && res === 'P', lineB = showRes && res === 'B', lineT = showRes && res === 'T';
    c.fillStyle = lineP && blink ? '#8FB4FF' : '#3D7BE0'; c.fillRect(cx - 18, y + 12, 14, lineP ? 2 : 1);
    c.fillStyle = lineB && blink ? '#FF8A7A' : '#E04A3A'; c.fillRect(cx + 5, y + 12, 14, lineB ? 2 : 1);
    c.fillStyle = lineT && blink ? '#9AE89A' : '#4CAF50'; c.fillRect(cx - 2, y + 12, 4, lineT ? 2 : 1);
    if (!idle && ph !== 'bet' && !(ph === 'settle' && k >= 30)) {
      const P1 = [cx - 15, y + 15], P2 = [cx - 10, y + 15], B1 = [cx + 7, y + 15], B2 = [cx + 12, y + 15];
      const up = q => ph !== 'deal' || k >= q;
      const gp = tb.pair && ph !== 'deal';
      if (ph !== 'deal' || k >= 6) { up(11) ? faceCard(c, ...P1, false) : backCard(c, ...P1); }
      if (ph !== 'deal' || k >= 7) { up(12) ? (gp ? goldCard(c, ...B1, true) : faceCard(c, ...B1, true)) : backCard(c, ...B1); }
      if (ph !== 'deal' || k >= 8) { up(11) ? faceCard(c, ...P2, true) : backCard(c, ...P2); }
      if (ph !== 'deal' || k >= 9) { ph === 'deal' ? (k >= 12 ? bentCard(c, ...B2) : backCard(c, ...B2)) : (gp ? goldCard(c, ...B2, true) : faceCard(c, ...B2, false)); }
      if (lineB && k % 4 < 2) drawSpark(c, cx + 12, y + 12, true); if (lineP && k % 4 < 2) drawSpark(c, cx - 11, y + 12, true);
    }
    NEAR.forEach(bx => { c.fillStyle = '#4CAF50'; c.fillRect(bx - 3, y + h - 12, 7, 1); c.fillStyle = '#E04A3A'; c.fillRect(bx - 3, y + h - 10, 7, 1); c.fillStyle = '#3D7BE0'; c.fillRect(bx - 3, y + h - 8, 7, 1); });
    tb.seated.forEach(i => {
      if (idle) return; const p = pk(i); const order = tb.seated.indexOf(i);
      if (ph === 'bet' && k < order * 0.6) return;
      const won = showRes && (p === res); const lost = ph === 'settle' && res !== 'T' && p !== res; const gone = ph === 'settle' && k >= 29;
      let sx = i < 4 ? (i < 2 ? FAR[i] + 7 : FAR[i] + 3) : NEAR[i - 4] - 1;
      const sy = i < 4 ? y + 11 : y + h - (p === 'B' ? 10 : 8);
      if (!lost && !gone) chipStack(c, sx, sy, p === 'B' ? '#E04A3A' : '#3D7BE0', 2);
      if (won && k >= 17 && !gone) chipStack(c, sx + 3, sy, '#FFC23D', 2);
      if ((tb.tie || []).includes(i) && !gone) { const ty = i >= 4 ? y + h - 12 : sy; const tx = i >= 4 ? sx : sx - 3; if (!(ph === 'settle' && res !== 'T')) chipStack(c, tx, ty, '#4CAF50', 1); }
      if (tb.pair && showRes && k >= 17 && !gone && i >= 4) chipStack(c, sx - 3, y + h - 10, '#FFC23D', 3);
    });
    NEAR.forEach((bx, j) => {
      const i = j + 4;
      if (tb.seated.includes(i)) {
        const g = tb.guests[i]; const ch = cheerAll || (!idle && ph === 'result' && tb.bigwin && pk(i) === res);
        drawGuest(c, ch ? Object.assign({}, g, { cheer: true }) : g, bx - 6, y + h - 4, 'back', tt, 13); drawChairBack(c, bx - 6, y + h + 8);
      } else drawChairBack(c, bx - 6, y + h + 1);
    });
    if (tb.bigwin && showRes) coinBurst(c, cx, y + 8, k);
  }
  // 客人大贏：桌心冒金幣（同大底池的小金幣，8 枚）
  function coinBurst(c, cx, y, k) {
    for (let i = 0; i < 8; i++) { const age = (k + i * 2) % 12; const xx = Math.round(cx - 8 + i * 2 + (i - 3.5) * age * 0.8), yy = Math.round(y - 3 * age + 0.3 * age * age); if (age < 10) drawCoinPx(c, xx, yy, (age + i) % 4 === 0); }
  }

  /* 拱門開張：布簾 open（0＝拉上、0～1 往兩邊拉、1＝綁起來），flash＝黃銅光；band＝拱門裡看得到娛樂區地毯
     a＝拱門 {x, w}，y0＝牆上緣（牆高 34） */
  function drawArchOpen(c, open, flash, band, a, y0) {
    const h = 34; if (open <= 0) return;
    c.save(); c.translate(0, y0);
    c.save(); c.beginPath(); c.rect(a.x, 3, a.w, h - 2); c.clip();
    if (band) { drawCarpet(c, a.x, -20, a.w, 60); c.fillStyle = 'rgba(10,6,4,.4)'; c.fillRect(a.x, 3, a.w, 4); } else { c.fillStyle = '#1A0E0A'; c.fillRect(a.x, 3, a.w, h); }
    c.restore();
    const half = a.w >> 1;
    const bundle = left => {
      for (let y = 3; y <= h; y++) {
        let wy;
        if (open >= 1) wy = y < h - 14 ? Math.round(8 - (y - 3) * 4 / (h - 17)) : Math.round(4 + (y - (h - 14)) * 3 / 14);
        else wy = Math.round(half - (half - 8) * open);
        const x0 = left ? a.x : a.x + a.w - wy;
        for (let x = x0; x < x0 + wy; x++) { const kk = (left ? x - a.x : a.x + a.w - 1 - x) % (open >= 1 ? 3 : 5); c.fillStyle = kk === 0 ? '#C0435A' : kk < 2 ? '#8A2232' : '#6E1A28'; c.fillRect(x, y, 1, 1); }
        c.fillStyle = OUT; c.fillRect(left ? x0 + wy : x0 - 1, y, 1, 1);
      }
      if (open >= 1) { const tx = left ? a.x : a.x + a.w - 5; c.fillStyle = '#FFC23D'; c.fillRect(tx, h - 14, 5, 2); c.fillStyle = '#D98A1E'; c.fillRect(tx + (left ? 3 : 1), h - 12, 1, 4); }
    };
    bundle(true); bundle(false);
    // 紅繩收起來：地上那段拿掉，繩子掛在左邊柱子上
    if (open >= 1) {
      c.save(); c.beginPath(); c.rect(a.x + 4, h + 2, a.w - 8, 4); c.clip(); drawFloor(c, 195, 60, 34); c.restore();
      c.fillStyle = '#B5452E'; c.fillRect(a.x + 4, h + 3, 1, 6); c.fillStyle = '#7A2626'; c.fillRect(a.x + 5, h + 4, 1, 5);
    }
    if (flash) {
      c.fillStyle = '#FFF6C8'; c.fillRect(a.x - 4, 0, 1, h + 1); c.fillRect(a.x + a.w + 3, 0, 1, h + 1); c.fillRect(a.x - 4, 0, a.w + 8, 1);
      drawSpark(c, a.x - 4, 2, true); drawSpark(c, a.x + a.w + 3, 2, true); drawSpark(c, a.x - 4, h - 2, false); drawSpark(c, a.x + a.w + 3, h - 2, false);
    }
    c.restore();
  }

  // 小圖示（14×14）：21 點桌、百家樂桌、對子邊注
  Px.ICONS.bj = { p: { o: OUT, w: '#A86A36', r: '#8A2232', c: '#FFF1D6', y: '#FFC23D' }, r: ['..............', '..............', 'oooooooooooooo', 'owwwwwwwwwwwwo', 'owrrrccrrrrrwo', 'owrrrccrrrrrwo', '.owrrrrrrrrwo.', '.owryrrrryrwo.', '..owryyyyrwo..', '...owwwwwwo...', '....oooooo....', '..............', '..............', '..............'] };
  Px.ICONS.bac = { p: { o: OUT, w: '#A86A36', g: '#145C50', b: '#3D7BE0', r: '#E04A3A', c: '#FFF1D6' }, r: ['..............', '..............', '..oooooooooo..', '.owwwwwwwwwwo.', 'owgbbbgggrrrwo', 'owgccgggggccwo', 'owgccgggggccwo', 'owggggggggggwo', '.owwwwwwwwwwo.', '..oooooooooo..', '..............', '..............', '..............', '..............'] };
  Px.ICONS.pair = { p: { o: OUT, c: PAL.card, r: '#D9483A', y: '#FFC23D' }, r: ['............y.', '.ooooooo...yyy', '.occcccco...y.', '.ocrcrcco.....', '.ocrooooooo...', '.occocccccco..', '.occocrcrcco..', '.occocrcrcco..', '.ooooccrccco..', '....occccco...', '....occccco...', '....ooooooo...', '..............', '..............'] };

  return { BJ_R, BJ_A, BAC_W, BAC_H, drawBJ, drawBac, drawArchOpen, chipStack, faceCard, backCard, fillStadium, roundPh, dashStadium };   // P13b：左欄三公／妞妞桌共用畫法
})();
