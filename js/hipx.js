// P13d 高額百家樂、高額 21 點的像素畫（Wanda 設計稿 docs/設計稿/P13d_高額桌/hipx.js 搬進來；美術規範 17-10）
// 在 casinopx.js 後面載入（只用到 Px、CasinoPx 已經匯出的東西）。
// 座標都是「主店娛樂段」的邏輯像素：高額百家樂 tb.x=2、tb.y=BAND()+100；高額 21 點 tb.cx=147、tb.top=BAND()+100。
//
// tb 共同欄位：
//   state: 'run'（營業中）| 'idle'（沒客人）| 'noreserve'（準備金不足：空桌）| 'empty'（可以開）| 'locked'（上鎖）
//   seated: [0～4]（在座的座位）, guests: {座位: 長相}, dealer: 長相
//   allin: true＝這局梭哈 ×10；raise: true＝這局加碼 ×3
//   house: 'win'（店家大贏）| 'lose'（店家大輸）| null（一般一局）
// 百家樂另外：pick: 'B'|'P'（全桌押同一門）, result: 'B'|'P'|'T'
// 21 點另外：res: {座位: 'win'|'lose'|'push'|'bj'|'dbl'|'dbl-l'}
// k＝這局第幾格（0～31，和一般娛樂桌同一套 CasinoPx.roundPh）；tt＝待機動作格數（金幣灑落、閃光用 tt，比較順）
const HiPx = (() => {
  const { OUT, PAL, box, drawRows, drawGuest, drawChairBack, DEALER_ROWS, drawSpark, drawCoinPx } = Px;
  const { fillStadium, chipStack, faceCard, backCard, roundPh, dashStadium, BJ_R } = CasinoPx;

  // ---- 高額桌色票（美術規範 17-10）----
  const C = {
    felt: '#17151A', feltHi: '#2A2430', print: '#FFC23D',          // 黑金檯面＋金色印刷線
    rail: '#9A6A1A', railHi: '#FFD66B', track: '#3A2A10', skirt: '#140C06',   // 金色桌邊
    rug: '#1E0E16', rugEdge: '#9A6A1A', rugDot: '#4A1E30',          // 桌下的 VIP 酒紅黑地毯
    chipBlack: '#1E1A22', chipPurple: '#8A4AD0', chipGold: '#FFC23D', // 高額籌碼：黑、紫、金
    lock: '#8A7A6A', cloth: '#D8CFC0', clothHi: '#EEE6D8', clothLine: '#B8AE9E',
  };
  const BJ_A5 = [150, 118, 90, 62, 30];          // 21 點 5 座（角度，0° 在右、90° 在最下面）
  const BAC_W = 80, BAC_H = 34;

  function fillHalf(c, cx, top, rx, ry, color) { c.fillStyle = color; for (let y = 0; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); if (w > 0) c.fillRect(cx - w, top + y, w * 2, 1); } }
  function dashHalf(c, cx, top, rx, ry, col) {
    for (let q = 0; q <= 80; q++) { if (q % 6 > 2) continue; const a = q / 80 * Math.PI; const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(top + Math.sin(a) * ry); c.fillStyle = OUT; c.fillRect(x, y + 1, 1, 1); c.fillStyle = col; c.fillRect(x, y, 1, 1); }
    for (let x = cx - rx; x <= cx + rx; x++) { if (((x - cx + rx) % 6) > 2) continue; c.fillStyle = OUT; c.fillRect(x, top + 1, 1, 1); c.fillStyle = col; c.fillRect(x, top, 1, 1); }
  }
  function bentCard(c, x, y) { backCard(c, x, y); c.fillStyle = PAL.card; c.fillRect(x + 2, y, 1, 2); c.fillRect(x + 1, y, 1, 1); c.fillStyle = OUT; c.fillRect(x + 3, y - 1, 1, 1); }

  // 桌下的 VIP 地毯：酒紅黑底＋金邊＋暗紅菱點（一般娛樂桌是藍色地毯，高額桌一眼分出來）
  function drawRug(c, x, y, w, h) {
    c.fillStyle = OUT; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = C.rug; c.fillRect(x, y, w, h);
    c.fillStyle = C.rugEdge; c.fillRect(x + 1, y + 1, w - 2, 1); c.fillRect(x + 1, y + h - 2, w - 2, 1); c.fillRect(x + 1, y + 1, 1, h - 2); c.fillRect(x + w - 2, y + 1, 1, h - 2);
    for (let j = y + 5; j < y + h - 3; j += 6) for (let i = x + 5 + (((j - y) / 6 | 0) % 2) * 3; i < x + w - 3; i += 6) { c.fillStyle = C.rugDot; c.fillRect(i - 1, j, 3, 1); c.fillRect(i, j - 1, 1, 3); }
    [[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]].forEach(([a, b]) => { c.fillStyle = C.railHi; c.fillRect(a, b, 1, 1); });   // 四角亮金點
  }
  // 高籌碼塔：黑＋紫＋金三疊（一般桌只有 2 層彩色籌碼）
  function vipTower(c, x, y, n) { chipStack(c, x, y, C.chipBlack, n); chipStack(c, x + 4, y + 1, C.chipPurple, Math.max(1, n - 1)); chipStack(c, x + 2, y + 3, C.chipGold, Math.max(1, n - 2)); }
  // 籌碼移動：from 各點 → to（f 0～1），每點一疊
  function flow(c, pts, to, f, col, n, back) {
    pts.forEach(([px, py], i) => { const ff = Math.max(0, Math.min(1, f * 1.3 - i * 0.08)); const a = back ? to : [px, py], b = back ? [px, py] : to;
      chipStack(c, Math.round(a[0] + (b[0] - a[0]) * ff), Math.round(a[1] + (b[1] - a[1]) * ff), col, n); });
  }
  // 店家大贏：金幣從桌子上方灑下（12 枚，tt 每格往下 2 格，循環）
  function coinRain(c, x0, y0, w, tt) {
    for (let i = 0; i < 12; i++) { const yy = y0 + ((tt * 2 + i * 7) % 30); drawCoinPx(c, x0 + ((i * 13 + (i >> 2) * 5) % (w - 5)), yy, (i + tt) % 3 === 0); }
  }
  // 荷官面前的收回籌碼堆（店家大贏）
  function housePile(c, cx, y) { [C.chipBlack, C.chipGold, C.chipPurple, '#E04A3A'].forEach((col, i) => chipStack(c, cx - 9 + i * 5, y, col, 4)); }

  /* ============ 高額百家樂（長圓角 80×34，荷官在上方凹口；只坐近側 5 位，遠側沒有椅子）============ */
  function drawHiBac(c, tb, k0, tt) {
    const { x, y } = tb, w = BAC_W, h = BAC_H, cx = x + (w >> 1);
    if (tb.state === 'locked') {
      dashStadium(c, x, y, w, h, C.lock);
      box(c, x + 6, y + 8, w - 12, h - 16, C.cloth, C.clothHi); c.fillStyle = C.clothLine; for (let j = y + 12; j < y + h - 8; j += 5) c.fillRect(x + 8, j, w - 16, 1); c.fillRect(cx, y + 10, 1, h - 20);
      return;
    }
    drawRug(c, x - 2, y - 8, w + 4, h + 24);
    if (tb.state === 'empty') { dashStadium(c, x, y, w, h, PAL.brassHi); return; }
    const idle = tb.state !== 'run' || !tb.seated.length;
    const { k, ph } = idle ? roundPh(null) : roundPh(k0);
    const NEAR = [0, 1, 2, 3, 4].map(i => x + 10 + i * 15);
    const res = tb.result || 'B', pick = tb.pick || 'B';
    const showRes = ph === 'result' || (ph === 'settle' && k < 30);
    const guestsWin = !idle && (tb.house === 'lose' || (tb.house !== 'win' && pick === res));
    // 荷官
    const dealing = ph === 'deal' && k < 11 && k % 2 === 0;
    drawRows(c, Px.styleRows(DEALER_ROWS(dealing), tb.dealer, false), cx - 6, y - 12, tb.dealer, 16);
    // 桌體：金色桌邊
    fillStadium(c, x - 2, y + 2, w + 4, h + 3, OUT); fillStadium(c, x - 1, y + 2, w + 2, h + 1, C.skirt);
    fillStadium(c, x - 1, y - 1, w + 2, h + 2, OUT); fillStadium(c, x, y, w, h, C.rail); fillStadium(c, x + 2, y + 1, w - 4, h - 3, C.railHi); fillStadium(c, x + 2, y + 2, w - 4, h - 4, C.rail);
    fillStadium(c, x + 4, y + 4, w - 8, h - 8, C.track); fillStadium(c, x + 6, y + 6, w - 12, h - 12, OUT); fillStadium(c, x + 7, y + 7, w - 14, h - 14, C.felt);
    // 金色印刷線（內圈一條 1 格金線）＋檯面亮線
    fillStadium(c, x + 10, y + 9, w - 20, h - 18, C.print); fillStadium(c, x + 11, y + 10, w - 22, h - 20, C.felt);
    c.fillStyle = C.feltHi; c.fillRect(cx - 18, y + 11, 36, 1);
    // 荷官籌碼盤：黑紫金
    c.fillStyle = C.rail; c.fillRect(cx - 9, y + 4, 18, 5); c.fillStyle = OUT; c.fillRect(cx - 9, y + 9, 18, 1);
    box(c, cx - 7, y + 5, 14, 3, '#0E0A08'); [C.chipBlack, C.chipPurple, C.chipGold].forEach((col, i) => { c.fillStyle = col; c.fillRect(cx - 6 + i * 5, y + 5, 4, 3); });
    // 閒／莊結果線（沒有和局綠線）
    const blink = k % 2 === 0, lineP = showRes && res === 'P', lineB = showRes && res === 'B';
    c.fillStyle = lineP && blink ? '#8FB4FF' : '#3D7BE0'; c.fillRect(cx - 18, y + 13, 14, lineP ? 2 : 1);
    c.fillStyle = lineB && blink ? '#FF8A7A' : '#E04A3A'; c.fillRect(cx + 5, y + 13, 14, lineB ? 2 : 1);
    // 兩端高籌碼塔（梭哈那局加到 8 層）
    vipTower(c, x + 12, y + 18, tb.allin ? 8 : 5); vipTower(c, x + 61, y + 18, tb.allin ? 8 : 5);
    // 牌：同一般百家樂的發牌節奏（6～9 發、11～12 翻、12 起瞇最後一張）
    if (!idle && ph !== 'bet' && !(ph === 'settle' && k >= 30)) {
      const P1 = [cx - 15, y + 16], P2 = [cx - 10, y + 16], B1 = [cx + 7, y + 16], B2 = [cx + 12, y + 16];
      const up = q => ph !== 'deal' || k >= q;
      if (ph !== 'deal' || k >= 6) up(11) ? faceCard(c, ...P1, false) : backCard(c, ...P1);
      if (ph !== 'deal' || k >= 7) up(12) ? faceCard(c, ...B1, true) : backCard(c, ...B1);
      if (ph !== 'deal' || k >= 8) up(11) ? faceCard(c, ...P2, true) : backCard(c, ...P2);
      if (ph !== 'deal' || k >= 9) ph === 'deal' ? (k >= 12 ? bentCard(c, ...B2) : backCard(c, ...B2)) : faceCard(c, ...B2, false);
      if (lineB && k % 4 < 2) drawSpark(c, cx + 12, y + 13, true); if (lineP && k % 4 < 2) drawSpark(c, cx - 11, y + 13, true);
    }
    // 近側下注格：每位一條藍（閒）一條紅（莊），全桌押的那一門亮
    NEAR.forEach(bx => { c.fillStyle = pick === 'P' && !idle ? '#8FB4FF' : '#3D7BE0'; c.fillRect(bx - 3, y + h - 11, 7, 1); c.fillStyle = pick === 'B' && !idle ? '#FF8A7A' : '#E04A3A'; c.fillRect(bx - 3, y + h - 9, 7, 1); });
    // 客人的注
    const seatPt = j => [NEAR[j] - 1, y + h - (pick === 'B' ? 9 : 11)];
    const n = tb.allin ? 6 : tb.raise ? 4 : 3;
    const col = tb.allin ? C.chipGold : C.chipPurple;   // 平常紫色（黑籌碼放在黑檯面上看不到）
    tb.seated.forEach((j, order) => {
      if (idle) return; if (ph === 'bet' && k < order * 0.8) return;
      const [sx, sy] = seatPt(j);
      const lost = ph === 'settle' && !guestsWin && res !== 'T';
      const gone = ph === 'settle' && k >= 29;
      if (!lost && !gone) chipStack(c, sx, sy, col, n);
      if (showRes && guestsWin && k >= 17 && !gone && tb.house !== 'lose') chipStack(c, sx + 3, sy, C.chipGold, 2);
    });
    // 店家大贏：結算時籌碼飛向荷官、荷官面前堆 4 疊、金幣灑下
    if (!idle && tb.house === 'win') {
      const pts = tb.seated.map(seatPt);
      if (ph === 'settle' && k < 29) flow(c, pts, [cx - 1, y + 6], (k - 24) / 5, col, 2);
      if (ph === 'settle' && k >= 27 || (ph === 'result' && k >= 20)) housePile(c, cx, y + 3);
      if (showRes) coinRain(c, x + 4, y - 14, w - 8, tt || 0);
    }
    // 店家大輸：荷官把金籌碼推給客人（k 17～23），每位面前多一大疊金籌碼
    if (!idle && tb.house === 'lose' && showRes) {
      const pts = tb.seated.map(seatPt).map(([a, b]) => [a + 3, b]);
      if (ph === 'result' && k < 23) flow(c, pts, [cx - 1, y + 7], (k - 16) / 6, C.chipGold, 3, true);
      else pts.forEach(([a, b]) => chipStack(c, a, b, C.chipGold, 5));
    }
    // 近側 5 位（背影）；店家大輸時贏的客人站起來歡呼
    NEAR.forEach((bx, j) => {
      if (tb.seated.includes(j) && !idle) {
        const g = tb.guests[j]; const ch = ph === 'result' && (tb.house === 'lose' || (guestsWin && tb.allin));
        drawGuest(c, ch ? Object.assign({}, g, { cheer: true }) : g, bx - 6, y + h - 4, 'back', tt, 13); drawChairBack(c, bx - 6, y + h + 8);
      } else drawChairBack(c, bx - 6, y + h + 1);
    });
  }

  /* ============ 高額 21 點（半圓 rx42 ry32，5 座）============ */
  function drawHiBJ(c, tb, k0, tt) {
    const { cx, top } = tb; const { rx, ry } = BJ_R;
    if (tb.state === 'locked') {
      dashHalf(c, cx, top, rx, ry, C.lock);
      fillHalf(c, cx, top + 4, rx - 12, ry - 12, OUT); fillHalf(c, cx, top + 4, rx - 13, ry - 13, C.cloth);
      c.fillStyle = C.clothHi; c.fillRect(cx - rx + 14, top + 4, (rx - 14) * 2, 1);
      c.fillStyle = C.clothLine; for (let j = top + 9; j < top + ry - 10; j += 5) c.fillRect(cx - rx + 20, j, (rx - 20) * 2, 1); c.fillRect(cx, top + 6, 1, ry - 18);
      return;
    }
    drawRug(c, cx - 44, top - 14, 88, 64);
    if (tb.state === 'empty') { dashHalf(c, cx, top, rx, ry, PAL.brassHi); return; }
    const idle = tb.state !== 'run' || !tb.seated.length;
    const { k, ph } = idle ? roundPh(null) : roundPh(k0);
    const dealing = ph === 'deal' && k % 2 === 0;
    drawRows(c, Px.styleRows(DEALER_ROWS(dealing), tb.dealer, false), cx - 6, top - 12, tb.dealer, 16);
    fillHalf(c, cx, top + 3, rx + 2, ry + 2, OUT); fillHalf(c, cx, top + 2, rx + 1, ry + 1, C.skirt);
    c.fillStyle = OUT; c.fillRect(cx - rx - 2, top - 1, rx * 2 + 4, 2);
    fillHalf(c, cx, top, rx + 1, ry + 1, OUT); fillHalf(c, cx, top, rx, ry, C.rail); fillHalf(c, cx, top + 1, rx - 2, ry - 2, C.railHi); fillHalf(c, cx, top, rx - 2, ry - 2, C.rail);
    fillHalf(c, cx, top, rx - 4, ry - 4, C.track); fillHalf(c, cx, top, rx - 6, ry - 6, OUT); fillHalf(c, cx, top, rx - 7, ry - 7, C.felt); fillHalf(c, cx, top + 2, rx - 18, ry - 15, C.feltHi);
    c.fillStyle = C.rail; c.fillRect(cx - rx + 2, top, rx * 2 - 4, 3);
    box(c, cx - 12, top + 3, 24, 4, '#0E0A08'); [C.chipBlack, C.chipPurple, C.chipGold, C.chipBlack, C.chipPurple, C.chipGold].forEach((col, i) => { c.fillStyle = col; c.fillRect(cx - 11 + i * 4, top + 3, 3, 4); });
    box(c, cx + 15, top + 2, 6, 5, C.rail, C.railHi); c.fillStyle = PAL.cardBack; c.fillRect(cx + 15, top + 4, 2, 3);   // 金色牌靴
    // 金色印刷弧線（實線，一般桌是虛線）
    for (let q = 0; q <= 64; q++) { const a = q / 64 * Math.PI; c.fillStyle = C.print; c.fillRect(Math.round(cx + Math.cos(a) * (rx - 20)), Math.round(top + 6 + Math.sin(a) * (ry - 16)), 1, 1); }
    vipTower(c, cx - 36, top + 12, tb.allin ? 8 : 5); vipTower(c, cx + 29, top + 12, tb.allin ? 8 : 5);
    if (!idle && ph !== 'bet' && !(ph === 'settle' && k >= 30)) { faceCard(c, cx - 4, top + 9, true); if (ph === 'deal') backCard(c, cx + 1, top + 9); else faceCard(c, cx + 1, top + 9, false); }
    const seats = BJ_A5.map((deg, i) => {
      const a = deg * Math.PI / 180;
      return { i, ex: Math.round(cx + Math.cos(a) * rx), ey: Math.round(top + Math.sin(a) * ry), px: Math.round(cx + Math.cos(a) * (rx - 12)), py: Math.round(top + Math.sin(a) * (ry - 9)),
        qx: Math.round(cx + Math.cos(a) * (rx - 20)), qy: Math.max(top + 5, Math.round(top + Math.sin(a) * (ry - 16))) };
    });
    seats.forEach(s => { c.fillStyle = C.print; c.fillRect(s.px - 2, s.py + 2, 5, 1); c.fillRect(s.px - 2, s.py - 2, 1, 4); c.fillRect(s.px + 2, s.py - 2, 1, 4); });
    const n = tb.allin ? 6 : tb.raise ? 4 : 3, col = tb.allin ? C.chipGold : C.chipPurple;
    const win = r => r === 'win' || r === 'bj' || r === 'dbl';
    seats.forEach(s => {
      if (!tb.seated.includes(s.i) || idle) return; const r = (tb.res || {})[s.i] || 'lose'; const order = tb.seated.indexOf(s.i);
      const betIn = ph !== 'bet' || k >= order; const lost = (r === 'lose' || r === 'dbl-l') && ph === 'settle'; const take = ph === 'settle' && k >= 29;
      if (betIn && !lost && !take) chipStack(c, s.px - 1, s.py + 1, col, (r === 'dbl' || r === 'dbl-l') ? n + 2 : n);
      if ((ph === 'result' && k >= 17 || ph === 'settle' && !take) && win(r) && tb.house !== 'lose') chipStack(c, s.px + 3, s.py + 1, C.chipGold, r === 'bj' ? 3 : 2);
      const nc = ph === 'bet' ? 0 : ph === 'deal' ? (k >= 10 + order * 0.4 ? 2 : k >= 6 + order * 0.4 ? 1 : 0) : (ph === 'settle' && k >= 30 ? 0 : 2);
      for (let q = 0; q < nc; q++) faceCard(c, s.qx - 3 + q * 4, s.qy, (s.i + q) % 2 === 0);
      if (nc === 2 && (r === 'dbl' || r === 'dbl-l')) { c.fillStyle = OUT; c.fillRect(s.qx - 3, s.qy - 4, 7, 4); c.fillStyle = PAL.card; c.fillRect(s.qx - 2, s.qy - 3, 5, 2); }
      if (r === 'bj' && ph === 'result' && k % 2 === 0) drawSpark(c, s.qx + 4, s.qy - 4, true);
    });
    const showRes = ph === 'result' || (ph === 'settle' && k < 30);
    const pts = seats.filter(s => tb.seated.includes(s.i)).map(s => [s.px - 1, s.py + 1]);
    if (!idle && tb.house === 'win') {
      if (ph === 'settle' && k < 29) flow(c, pts, [cx - 1, top + 6], (k - 24) / 5, col, 2);
      if (ph === 'settle' && k >= 27 || (ph === 'result' && k >= 20)) housePile(c, cx, top + 2);
      if (showRes) coinRain(c, cx - 38, top - 16, 76, tt || 0);
    }
    if (!idle && tb.house === 'lose' && showRes) {
      const p2 = pts.map(([a, b]) => [a + 4, b]);
      if (ph === 'result' && k < 23) flow(c, p2, [cx - 1, top + 7], (k - 16) / 6, C.chipGold, 3, true);
      else p2.forEach(([a, b]) => chipStack(c, a, b, C.chipGold, 5));
    }
    [...seats].sort((a, b) => a.ey - b.ey).forEach(s => {
      if (!tb.seated.includes(s.i) || idle) { drawChairBack(c, s.ex - 6, s.ey + 2); return; }
      const r = (tb.res || {})[s.i]; const g = tb.guests[s.i];
      const cheer = ph === 'result' && (r === 'bj' || (tb.house === 'lose' && win(r)));
      drawGuest(c, cheer ? Object.assign({}, g, { cheer: true }) : g, s.ex - 6, s.ey - 4, 'back', tt, 13); drawChairBack(c, s.ex - 6, s.ey + 8);
    });
  }

  // 地上的光（畫在放大後的畫面上，同 Px.drawGlow）：營業中金光比一般桌亮；店家大輸時改紅光閃 2 下
  //   kind: 'run'（金 .5）| 'idle'（金 .15）| 'lose'（紅，ms＝大輸開始後幾毫秒）| 'win'（金 .7）
  function drawGlow(ctx, S, x, y, r, kind, ms) {
    let rgb = '255,205,110', a = kind === 'run' ? 0.5 : kind === 'win' ? 0.7 : 0.15;
    if (kind === 'lose') { rgb = '255,60,40'; const on = ms < 200 || (ms >= 400 && ms < 600); a = ms >= 1200 ? 0 : on ? 0.75 : ms >= 600 ? 0.75 * (1 - (ms - 600) / 600) : 0.15; }
    if (a <= 0) return;
    const gr = ctx.createRadialGradient(x * S, y * S, 0, x * S, y * S, r * S);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.5, `rgba(${rgb},${a * 0.4})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gr; ctx.fillRect((x - r) * S, (y - r) * S, r * 2 * S, r * 2 * S);
  }

  // 小圖示 14×14：高額百家樂、高額 21 點（一般桌圖示換成黑檯面＋金框）
  Px.ICONS.hbac = { p: Object.assign({}, Px.ICONS.bac.p, { w: '#FFC23D', g: '#17151A' }), r: Px.ICONS.bac.r };
  Px.ICONS.hbj = { p: Object.assign({}, Px.ICONS.bj.p, { w: '#FFC23D', r: '#17151A' }), r: Px.ICONS.bj.r };

  return { C, BJ_A5, drawHiBac, drawHiBJ, drawGlow, drawRug };
})();
