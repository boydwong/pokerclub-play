// P13g 段位 6「國際 VIP 俱樂部」徽章方案＋VIP 高額廳剪綵的像素畫（Wanda 設計稿 docs/設計稿/P13g_段位6與升級門檻/，美術規範第 19 節）
// 在 pixel.js、casinopx.js、hipx.js 後面載入（只用到 Px 已經匯出的東西）。
// 徽章：老闆選方案 A，第 6 枚已寫進 pixel.js 的 BADGE_TIERS（這裡的 BADGE_X／paintBadgeX 留給之後段位 7～9 算顏色用）。
// 剪綵：js/hall.js 在主店畫布上呼叫 drawRibbon／drawScissors／drawConfetti／drawSwapSparks（座標＝主店邏輯像素，RIBBON_Y 相對 BAND()）；時間軸 HallPx.TL。
// 圖示：Px.ICONS.hall（紅絲帶蝴蝶結 14×11）給升段慶祝「新區域｜VIP 高額廳」卡片用。
const HallPx = (() => {
  const { OUT } = Px;

  /* ================= 1. 名氣段位徽章 6（三個方案）＋之後 7～9 的預留 =================
     底圖沿用 pixel.js 的 BADGE（12×12 盾牌，b 本體、l 左亮邊、d 右暗邊、g 寶石、寶石中心 2×2 用 l）。
     c＝寶石中心色（不給就用 l）；x＝額外補格 [[x,y,色], …]。 */
  const RUBY = '#E0304A', RUBY_HI = '#FF9AAA', RUBY_DK = '#8A1A2A';
  const VIP_BK = '#26202C', VIP_BK2 = '#17151A';
  // 寶石色（之後段位用；暫定，只是證明「還有空間往上」）
  const GEMS = {
    6: { g: RUBY, c: RUBY_HI, name: '紅寶石' },
    7: { g: '#2FB56A', c: '#A8F0C8', name: '祖母綠' },
    8: { g: '#3D7BE0', c: '#BFD8FF', name: '藍寶石' },
    9: { g: '#BFF0FF', c: '#FFFFFF', name: '鑽石' },
  };
  const SPARK2 = [[2, 2, '#FFF6C8'], [9, 2, '#FFF6C8']];          // 段位 5 原本就有的兩顆亮點
  // A 黑金紅寶石：本體換成高額桌的黑金（和 VIP 高額廳同一套顏色），金邊＋紅寶石；下緣一條金線＝VIP 帶
  function tierA(n) {
    const G = GEMS[n];
    const x = SPARK2.concat([[3, 8, '#FFC23D'], [4, 8, '#FFC23D'], [5, 8, '#FFC23D'], [6, 8, '#FFC23D'], [7, 8, '#FFC23D'], [8, 8, '#FFC23D']]);
    if (n >= 7) x.push([3, 1, '#FFF6C8']);                       // 7：多一顆亮點
    if (n >= 8) x.push([8, 1, '#FFF6C8'], [5, 9, G.g], [6, 9, G.g]);   // 8：下面多一顆小寶石
    if (n >= 9) x.push([1, 4, '#FFF6C8'], [10, 4, '#FFF6C8']);   // 9：兩側亮點
    return { b: VIP_BK, l: '#FFD66B', d: '#9A6A1A', g: G.g, c: G.c, x };
  }
  // B 金盾紅寶石環：保留段位 5 的金盾，寶石換紅寶石，四周加 4 顆小紅寶石（一圈）
  function tierB(n) {
    const G = GEMS[n];
    const x = SPARK2.concat([[5, 1, G.g], [6, 1, G.g], [2, 4, G.g], [9, 4, G.g], [5, 8, G.g], [6, 8, G.g]]);
    if (n >= 7) x.push([3, 7, G.g], [8, 7, G.g]);
    if (n >= 8) x.push([2, 1, '#FFF6C8'], [9, 1, '#FFF6C8']);
    if (n >= 9) x.push([4, 10, '#FFF6C8'], [7, 10, '#FFF6C8']);
    return { b: '#FFC23D', l: '#FFF6C8', d: '#8A4E12', g: G.g, c: G.c, x };
  }
  // C 上金下黑：上半金盾、下半黑金（像 VIP 卡），中間紅寶石
  function tierC(n) {
    const G = GEMS[n];
    const x = SPARK2.slice();
    for (let j = 7; j <= 10; j++) for (let i = 0; i < 12; i++) x.push([i, j, '?']);   // 標記：下半本體改黑（paint 時處理）
    if (n >= 7) x.push([5, 8, G.g], [6, 8, G.g]);
    if (n >= 8) x.push([3, 8, '#FFC23D'], [8, 8, '#FFC23D']);
    if (n >= 9) x.push([1, 3, '#FFF6C8'], [10, 3, '#FFF6C8']);
    return { b: '#FFC23D', l: '#FFF6C8', d: '#8A4E12', g: G.g, c: G.c, x, lowerBlack: true };
  }
  const BADGE_X = { A: tierA, B: tierB, C: tierC };

  // 現有 1～5 枚（和 pixel.js 一樣，段位 5 的兩顆亮點改用 x 欄位表示）
  const BASE5 = [
    { b: '#9C6534', l: '#D08A48', d: '#5E3820', g: '#E8CFA6' },
    { b: '#C77B30', l: '#F0A860', d: '#7A4A1E', g: '#FFF1D6' },
    { b: '#A8B0BC', l: '#E8EEF6', d: '#5A6270', g: '#3D7BE0' },
    { b: '#FFC23D', l: '#FFE08A', d: '#D98A1E', g: '#E04A3A' },
    { b: '#FFC23D', l: '#FFF6C8', d: '#8A4E12', g: '#9B59D0', x: SPARK2 }];
  const SHAPE = ['.oooooooooo.', 'olbbbbbbbbdo', 'olbbbggbbbdo', 'olbbgllgbbdo', 'olbbgllgbbdo', 'olbbbggbbbdo', 'olbbbbbbbbdo', '.olbbbbbbdo.', '.olbbbbbbdo.', '..olbbbbdo..', '...oddddo...', '....oooo....'];

  // 建議的 paintBadge：tiers＝徽章清單；tier（0 起算）超過清單 → 退回最後一枚（不會壞、不會空白）
  function paintBadgeX(cv, tier, tiers) {
    const T = tiers || BASE5;
    const P = T[Math.max(0, Math.min(T.length - 1, tier | 0))];
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    SHAPE.forEach((row, j) => {
      for (let i = 0; i < 12; i++) {
        const ch = row[i]; if (ch === '.') continue;
        let col = ch === 'o' ? OUT : P[ch];
        if (ch === 'l' && (j === 3 || j === 4) && i > 3 && i < 8) col = P.c || P.l;     // 寶石中心
        if (P.lowerBlack && j >= 7 && ch === 'b') col = VIP_BK;
        if (P.lowerBlack && j >= 7 && ch === 'l') col = '#FFD66B';
        if (P.lowerBlack && j >= 7 && ch === 'd') col = '#9A6A1A';
        c.fillStyle = col; c.fillRect(i, j, 1, 1);
      }
    });
    if (P.lowerBlack) { c.fillStyle = '#FFD66B'; c.fillRect(2, 7, 8, 1); }          // 金黑交界一條亮金線
    (P.x || []).forEach(([x, y, col]) => { if (col === '?') return; c.fillStyle = col; c.fillRect(x, y, 1, 1); });
  }
  // 方便預覽：某方案的 1～n 段清單
  const tiersFor = (opt, upTo) => { const out = BASE5.slice(); for (let n = 6; n <= (upTo || 6); n++) out.push(BADGE_X[opt](n)); return out; };

  /* ================= 2. 圖示：紅絲帶蝴蝶結（升段慶祝「新區域｜VIP 高額廳」） ================= */
  Px.ICONS.hall = {
    p: { o: OUT, r: '#D9302A', h: '#FF7A6A', m: '#8A1A2A', y: '#FFC23D' },
    r: ['.oo........oo.',
      'ohro......orho',
      'ohrro....orrmo',
      'ohrrroooorrrmo',
      'ohrrroyyorrrmo',
      'ohrrroyyorrrmo',
      'ohrrroooorrrmo',
      'ohro.orro.ormo',
      '.oo.orrmmo.oo.',
      '...orro.orro..',
      '...ooo...ooo..'] };

  /* ================= 3. 剪綵 =================
     時間軸（毫秒，從升段慶祝按「去看看！」關掉那一刻起算；全部用 steps，整數格）：*/
  const TL = {
    cam: [0, 600],          // 鏡頭滑到高額桌那排（6 格，每 100ms 一格，先快後慢）
    scIn: [600, 1100],      // 金剪刀從右邊飛到蝴蝶結（5 格）
    snip: 1200,             // 喀嚓：剪刀合起來＋白色火花 2 格
    fall: [1250, 1750],     // 絲帶從中間斷開往兩邊垂下（5 格），蝴蝶結掉到地上
    confetti: [1250, 2900], // 金色彩帶從畫面上方灑下
    flipOut: [1700, 1900],  // 上鎖牌翻面：縮成一條線（2 格）
    swap: 1900,             // 換狀態：防塵布拿掉、VIP 地毯鋪好、金虛線框＋火花
    flipIn: [1900, 2100],   // 新牌子／開桌鈕從一條線打開（2 格）
    banner: [2100, 4600],   // 橫幅「VIP 高額廳 開張！」2.5 秒
    hint: 4700,             // 一則提示泡泡（指著高額 21 點桌位）
  };
  const RIBBON_Y = 141, RIBBON_X0 = 4, RIBBON_X1 = 190, BOW_X = 93;   // 相對 BAND()；蝴蝶結在兩桌中間走道（x84～100）
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const stepT = (ms, a, b, n) => Math.floor(clamp01((ms - a) / (b - a)) * n) / n;   // 0～1，n 格

  function post(c, x, y) {   // 黃銅立柱（紅絲帶兩端）
    c.fillStyle = OUT; c.fillRect(x - 2, y - 10, 5, 13); c.fillRect(x - 3, y + 2, 7, 3);
    c.fillStyle = '#D9A441'; c.fillRect(x - 1, y - 9, 3, 12); c.fillStyle = '#FFD77A'; c.fillRect(x - 1, y - 9, 1, 12);
    c.fillStyle = '#8A4E12'; c.fillRect(x - 2, y + 3, 5, 1);
    c.fillStyle = OUT; c.fillRect(x - 2, y - 13, 5, 4); c.fillStyle = '#FFD77A'; c.fillRect(x - 1, y - 12, 3, 2); c.fillStyle = '#FFF6C8'; c.fillRect(x - 1, y - 12, 1, 1);
  }
  // 一段絲帶：從 (x0,y0) 到 (x1,y1)，中間往下垂 sag 格；3 格粗（亮／紅／暗）＋上下外框
  function band(c, x0, y0, x1, y1, sag) {
    const n = Math.max(1, Math.abs(x1 - x0));
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * sag)]); }
    pts.forEach(([x, y]) => { c.fillStyle = OUT; c.fillRect(x, y - 1, 1, 5); });
    pts.forEach(([x, y]) => { c.fillStyle = '#FF7A6A'; c.fillRect(x, y, 1, 1); c.fillStyle = '#D9302A'; c.fillRect(x, y + 1, 1, 1); c.fillStyle = '#8A1A2A'; c.fillRect(x, y + 2, 1, 1); });
  }
  function bow(c, x, y) {   // 蝴蝶結 14×11，(x,y)＝中心
    const I = Px.ICONS.hall; I.r.forEach((row, j) => { for (let i = 0; i < 14; i++) { const ch = row[i]; if (ch === '.') continue; c.fillStyle = I.p[ch]; c.fillRect(x - 7 + i, y - 5 + j, 1, 1); } });
  }
  // 絲帶本體：ms＝剪綵開始後幾毫秒（< snip 完整；之後斷開往兩邊垂）
  function drawRibbon(c, top, ms) {
    const y = top + RIBBON_Y;
    post(c, RIBBON_X0, y); post(c, RIBBON_X1, y);
    if (ms < TL.snip) { band(c, RIBBON_X0, y, BOW_X, y, 2); band(c, BOW_X, y, RIBBON_X1, y, 2); bow(c, BOW_X, y + 2); return; }
    const f = stepT(ms, TL.fall[0], TL.fall[1], 5);                 // 0 → 1
    const drop = Math.round(f * 9), pull = Math.round(f * 26);
    band(c, RIBBON_X0, y, BOW_X - 2 - pull, y + 2 + drop, 2 + Math.round(f * 2));
    band(c, BOW_X + 2 + pull, y + 2 + drop, RIBBON_X1, y, 2 + Math.round(f * 2));
    // 蝴蝶結掉到地上（往下 6 格後停住，再 1 秒後消失）
    if (ms < TL.fall[1] + 1000) bow(c, BOW_X, y + 2 + Math.round(f * 6));
  }
  // 金剪刀（18×11 點陣、畫成 2 倍＝36×22，刀尖朝左），open＝打開；(x,y)＝刀尖
  const SC_OPEN = [
    'oo................',
    'olo...............',
    '.olyo.............',
    '..olyyo.....oooo..',
    '...oolyyoooooyyyo.',
    '......oooyyoo...yo',
    '...oolyyoooooyyyo.',
    '..olyyo.....oooo..',
    '.olyo.............',
    'olo...............',
    'oo................'];
  const SC_SHUT = [
    '..................',
    '..................',
    '..................',
    '...........oooo...',
    'oooooooooooyyyyo..',
    'olllllyyoooo...yo.',
    'oddddddyoooo...yo.',
    'oooooooooooyyyyo..',
    '...........oooo...',
    '..................',
    '..................'];
  function drawScissors(c, top, ms) {
    if (ms < TL.scIn[0] || ms > TL.fall[0] + 300) return;
    const y = top + RIBBON_Y + 2 - 11;   // 剪刀是特寫道具：每格畫成 2×2（36×22），才看得清楚
    const f = stepT(ms, TL.scIn[0], TL.scIn[1], 5);
    const x = Math.round(BOW_X + 4 + (1 - f) * 110);
    const shut = ms >= TL.snip;
    const rows = shut ? SC_SHUT : ((ms / 100 | 0) % 2 && ms > TL.scIn[1] ? SC_SHUT : SC_OPEN);   // 到位後開合一下再剪
    const pal = { o: OUT, l: '#FFF6C8', y: '#FFC23D', d: '#D98A1E' };
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.') continue; c.fillStyle = pal[ch]; c.fillRect(x + i * 2 - 4, y + j * 2, 2, 2); } });
    if (shut && ms < TL.snip + 200) { Px.drawSpark(c, BOW_X - 3, top + RIBBON_Y - 4, true); Px.drawSpark(c, BOW_X + 5, top + RIBBON_Y + 6, false); }
  }
  // 金色彩帶：畫面可見範圍 [vy0, vy0+vh) 從上方往下灑（每 50ms 落 2 格）；w＝場景寬
  const CONF_COL = ['#FFC23D', '#FFE08A', '#D9302A', '#FFF1D6', '#8A4AD0', '#FFC23D'];
  function drawConfetti(c, vy0, vh, w, ms) {
    if (ms < TL.confetti[0] || ms > TL.confetti[1]) return;
    const t = ((ms - TL.confetti[0]) / 50) | 0;
    for (let i = 0; i < 46; i++) {
      const y = vy0 - 10 - ((i * 23) % 70) + t * 2 + (i % 3);
      if (y < vy0 - 2 || y > vy0 + vh) continue;
      const x = (i * 41 + 7) % w + Math.round(Math.sin((t + i * 3) * 0.5) * 2);
      const tall = (t + i) % 4 < 2;
      c.fillStyle = OUT; c.fillRect(x - 1, y - 1, tall ? 3 : 4, tall ? 4 : 3);
      c.fillStyle = CONF_COL[i % CONF_COL.length]; c.fillRect(x, y, tall ? 1 : 2, tall ? 2 : 1);
    }
  }
  // 換狀態那一刻：兩張桌位四周跳火花（3 格，每 100ms）
  function drawSwapSparks(c, top, ms) {
    if (ms < TL.swap || ms > TL.swap + 300) return;
    const k = ((ms - TL.swap) / 100) | 0;
    [[6, 104], [78, 102], [42, 96], [108, 100], [186, 100], [147, 94], [20, 140], [170, 140]].forEach(([x, y], i) => { if ((i + k) % 2 === 0) Px.drawSpark(c, x, top + y, k === 1); });
  }
  // 鏡頭：從 fromY 滑到 toY（6 格，先快後慢）
  function camY(fromY, toY, ms) { const f = stepT(ms, TL.cam[0], TL.cam[1], 6); const e = 1 - (1 - f) * (1 - f); return Math.round(fromY + (toY - fromY) * e); }

  return { BADGE_X, BASE5, GEMS, tiersFor, paintBadgeX, TL, RIBBON_Y, BOW_X, drawRibbon, drawScissors, drawConfetti, drawSwapSparks, camY };
})();
