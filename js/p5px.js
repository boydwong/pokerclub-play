// P8 像素圖：BBJ 電視看板、LED 數字、撲克大牌、大金幣、菜單圖示、桌邊小物、餐飲擴建區的家具與店員
// 大部分直接沿用 Wanda 設計稿 design/mockup-p5.html 的畫法（美術規範第 10、11 節）
const P5Px = (() => {
  const { OUT, PAL, box, setCh } = Px;

  // ---- LED 點陣字（3×5）：BBJ 看板用 ----
  const LED = { '0': ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'], '1': ['.x.', 'xx.', '.x.', '.x.', 'xxx'], '2': ['xxx', '..x', 'xxx', 'x..', 'xxx'], '3': ['xxx', '..x', '.xx', '..x', 'xxx'],
    '4': ['x.x', 'x.x', 'xxx', '..x', '..x'], '5': ['xxx', 'x..', 'xxx', '..x', 'xxx'], '6': ['xxx', 'x..', 'xxx', 'x.x', 'xxx'], '7': ['xxx', '..x', '..x', '.x.', '.x.'],
    '8': ['xxx', 'x.x', 'xxx', 'x.x', 'xxx'], '9': ['xxx', 'x.x', 'xxx', '..x', 'xxx'], ',': ['.', '.', '.', 'x', 'x'], 'B': ['xx.', 'x.x', 'xx.', 'x.x', 'xx.'], 'J': ['..x', '..x', '..x', 'x.x', '.x.'], ' ': ['.', '.', '.', '.', '.'] };
  function ledW(s, k) { let w = 0; for (const ch of s) w += ((LED[ch] || LED[' '])[0].length + 1) * k; return w - k; }
  function drawLED(c, s, x, y, k, on, ghost, shadow) {
    let cx = x;
    for (const ch of s) {
      const G = LED[ch] || LED[' '], w = G[0].length;
      if (ghost && w === 3) { c.fillStyle = ghost; LED['8'].forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === 'x') c.fillRect(cx + i * k, y + j * k, k, k); }); }
      if (shadow) { c.fillStyle = shadow; G.forEach((r, j) => { for (let i = 0; i < w; i++) if (r[i] === 'x') c.fillRect(cx + i * k, y + j * k + 1, k, k); }); }
      c.fillStyle = on; G.forEach((r, j) => { for (let i = 0; i < w; i++) if (r[i] === 'x') c.fillRect(cx + i * k, y + j * k, k, k); });
      cx += (w + 1) * k;
    }
  }
  const fmtN = n => Math.floor(Math.max(0, n)).toLocaleString('en-US');

  // ---- BBJ 電視看板：76×30 格。外黑框 → 金色跑馬燈框（燈泡輪流亮）→ 酒紅底 → 金色 LED 數字 ----
  const BBJ = { w: 76, h: 30 };
  function drawBoard(c, x, y, amount, t, flash) {
    const { w, h } = BBJ; const tt = t || 0; const on = flash && (tt % 2 === 0);
    c.fillStyle = OUT; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = '#D9A441'; c.fillRect(x, y, w, h); c.fillStyle = '#8A4E12'; c.fillRect(x, y + h - 1, w, 1); c.fillRect(x + w - 1, y, 1, h);
    c.fillStyle = OUT; c.fillRect(x + 3, y + 3, w - 6, h - 6);
    c.fillStyle = on ? '#FFC23D' : '#3A0606'; c.fillRect(x + 4, y + 4, w - 8, h - 8);
    if (!on) { c.fillStyle = '#4E0C0A'; c.fillRect(x + 12, y + 8, w - 24, h - 16); }
    // 燈泡：沿框每 4 格一顆，三顆一組輪流亮（爆閃時全亮）
    let i = 0;
    const bulb = (bx, by) => { const lit = flash ? true : ((i + tt) % 3 !== 0); c.fillStyle = lit ? '#FFF6C8' : '#9A5A16'; c.fillRect(bx, by, 1, 1); if (lit && flash) { c.fillStyle = '#FFE08A'; c.fillRect(bx - 1, by, 3, 1); c.fillRect(bx, by - 1, 1, 3); c.fillStyle = '#FFFFFF'; c.fillRect(bx, by, 1, 1); } i++; };
    for (let bx = x + 2; bx < x + w - 1; bx += 4) bulb(bx, y + 1);
    for (let by = y + 5; by < y + h - 2; by += 4) bulb(x + w - 2, by);
    for (let bx = x + w - 3; bx > x; bx -= 4) bulb(bx, y + h - 2);
    for (let by = y + h - 5; by > y + 2; by -= 4) bulb(x + 1, by);
    // 標題 BBJ ＋左右小籌碼
    const lbl = 'BBJ', lx = x + Math.round((w - ledW(lbl, 1)) / 2); drawLED(c, lbl, lx, y + 6, 1, on ? '#3A0606' : '#FFD77A');
    [[lx - 7, '#E04A3A'], [lx + ledW(lbl, 1) + 3, '#3D7BE0']].forEach(([cx, col]) => { c.fillStyle = OUT; c.fillRect(cx, y + 6, 5, 5); c.fillStyle = col; c.fillRect(cx + 1, y + 7, 3, 3); c.fillStyle = '#FFF1D6'; c.fillRect(cx + 2, y + 7, 1, 1); });
    // 金額（2 倍 LED，暗格顯示沒亮的燈）；位數太多放不下就改 1 倍
    const s = fmtN(amount);
    const k = ledW(s, 2) <= w - 10 ? 2 : 1;
    const dx = x + Math.round((w - ledW(s, k)) / 2);
    drawLED(c, s, dx, y + (k === 2 ? 13 : 16), k, on ? '#3A0606' : '#FFE27A', on ? null : '#561410', on ? null : '#A8650A');
  }

  // ---- 撲克大牌（18×24）四種花色 ----
  const SUIT = { s: ['...x...', '..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', '.x.x.x.', '...x...'], h: ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...', '.......'],
    c: ['..xxx..', '..xxx..', 'xx.x.xx', 'xxxxxxx', 'xx.x.xx', '...x...', '..xxx..'], d: ['...x...', '..xxx..', '.xxxxx.', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'] };
  const RANKG = Object.assign({}, LED, { J: ['..x', '..x', '..x', 'x.x', '.x.'], Q: ['xxx', 'x.x', 'x.x', 'xxx', '..x'], K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'], A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'] });
  // card：'Ah'、'Ts' 這種文字；hi：組成牌型的牌加金框
  function drawCard(c, x, y, card, hi) {
    const rank = card[0] === 'T' ? '10' : card[0], suit = card[1];
    const red = suit === 'h' || suit === 'd';
    c.fillStyle = hi ? '#FFC23D' : OUT; c.fillRect(x - 1, y - 1, 20, 26); c.fillStyle = OUT; c.fillRect(x, y, 18, 24);
    c.fillStyle = PAL.card; c.fillRect(x + 1, y + 1, 16, 22); c.fillStyle = '#E8CFA6'; c.fillRect(x + 1, y + 22, 16, 1);
    c.fillStyle = red ? '#D9483A' : '#1E1210';
    let cx = x + 2;
    rank.split('').forEach(ch => { (RANKG[ch] || RANKG['0']).forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === 'x') c.fillRect(cx + i, y + 2 + j, 1, 1); }); cx += 4; });
    (SUIT[suit] || SUIT.s).forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === 'x') c.fillRect(x + 6 + i, y + 11 + j, 1, 1); });
  }
  // 一排牌畫在一張 canvas 上（K 倍放大）；list：[[card, hi], …]
  function cardsCanvas(cv, list, K) {
    const W = list.length * 21 + 1, H = 27, dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const c = off.getContext('2d'); list.forEach(([cd, hi], i) => drawCard(c, 1 + i * 21, 1, cd, hi));
    cv.width = W * K * dpr; cv.height = H * K * dpr; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
  }

  // ---- 金幣（大，7×7，會翻轉）----
  const COIN7 = ['.ooooo.', 'olllyyo', 'olyyyyo', 'oyyyydo', 'oyyyydo', 'oyddddo', '.ooooo.'], COIN7E = ['..ooo..', '..oyo..', '..oyo..', '..oyo..', '..oyo..', '..odo..', '..ooo..'];
  function drawCoin7(c, x, y, edge) { (edge ? COIN7E : COIN7).forEach((r, j) => { for (let i = 0; i < 7; i++) { const ch = r[i]; if (ch === '.') continue; c.fillStyle = ch === 'o' ? OUT : ch === 'l' ? '#FFF6C8' : ch === 'd' ? '#D98A1E' : '#FFC23D'; c.fillRect(x + i, y + j, 1, 1); } }); }

  // ---- 菜單圖示（12×12）----
  const FOOD = {
    tea: { p: { o: OUT, y: '#C0602A', l: '#E08A4A', w: '#E8F4FF', r: '#E04A3A' }, r: ['........rr..', '.......r....', '..oooooroo..', '..owwyyryo..', '..owwyyyyo..', '..oyyywwyo..', '..olyywwyo..', '..olyyyyyo..', '..olyyyyyo..', '..oyyyyyyo..', '...oyyyyo...', '...oooooo...'] },
    lemon: { p: { o: OUT, y: '#FFD23D', g: '#8ACB3A', c: '#F6F0A0', w: '#FFFFFF' }, r: ['......oyyo..', '..oooooygo..', '..owccwcco..', '..occcccwo..', '..ocwcccco..', '..occccwco..', '..occwccco..', '..occcccco..', '..ocwcccco..', '...occcco...', '...oooooo...', '............'] },
    cocoa: { p: { o: OUT, s: '#E8CFA6', b: '#6B3A1E', w: '#FFF1D6', m: '#FFFFFF', d: '#C9B48E', r: '#D9483A' }, r: ['...s..s.....', '....s..s....', '...mm.mm....', '.ooooooooo..', '.obbbbbbbooo', '.orrwrrwro.o', '.orwrrwrro.o', '.orrwrrwrooo', '..orrrrro...', 'oooooooooooo', '.odddddddddo', '..oooooooo..'] },
    braised: { p: { o: OUT, b: '#7A3E1A', m: '#B8743A', y: '#F2C14E', w: '#FFF1D6', u: '#3D7BE0', g: '#4CAF50' }, r: ['............', '............', '...oooooo...', '..obbmbbbo..', '.owybbgbwwo.', '.owwwwwwwwo.', 'oooooooooooo', 'owwuwwuwwuwo', '.owwwwwwwwo.', '..owwwwwwo..', '...oooooo...', '............'] },
    sandwich: { p: { o: OUT, w: '#F5E6C0', g: '#4CAF50', y: '#F2C14E', r: '#E04A3A', d: '#C9A060' }, r: ['............', '.......oo...', '.....oowwo..', '...oowwwwo..', '.oowwwwwwo..', 'ogggggggggo.', 'oyyyyyyyyyo.', 'orrrrrrrrro.', 'owwwwwwwwwo.', 'oddddddddddo', 'oooooooooooo', '............'] },
    noodle: { p: { o: OUT, s: '#E8CFA6', b: '#8A3A1A', n: '#F2DDA0', m: '#5A2A14', g: '#4CAF50', r: '#D9483A', w: '#FFF1D6' }, r: ['....s..s....', '.....s..s...', 'oooooooooooo', 'obnnbmmbgnbo', 'onnbnmmbnnbo', '.orrrrrrrro.', '.orwrrwrrwo.', '..orrrrrro..', '...oooooo...', '..oooooooo..', '............', '............'] },
    chicken: { p: { o: OUT, y: '#E0A040', l: '#F2C870', g: '#4CAF50', w: '#FFF1D6', r: '#D9483A' }, r: ['............', '............', '...oo.oo....', '..oyloylo...', '.oylyyyyyo..', '.oyygyylyyo.', 'oooooooooooo', 'owrwwrwwrwwo', 'owrwwrwwrwwo', '.owrwwrwwro.', '..oooooooo..', '............'] },
    pot: { p: { o: OUT, s: '#E8CFA6', n: '#F2DDA0', e: '#FFF1D6', y: '#FFC23D', r: '#F08A6A', g: '#4CAF50', k: '#2A2A30', h: '#4A4A50' }, r: ['...s...s....', '....s...s...', '.oooooooooo.', 'oonneynrnnoo', 'oknnnggnnnko', '.okhkkkkkko.', '.okkkkkkkko.', '..okkkkkko..', '...oooooo...', '............', '............', '............'] } };
  function paintFood(cv, name) {
    const I = FOOD[name]; if (!I) return;
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    I.r.forEach((row, j) => { for (let i = 0; i < 12; i++) { const ch = row[i]; if (ch === '.') continue; c.fillStyle = I.p[ch] || OUT; c.fillRect(i, j, 1, 1); } });
  }

  // ---- 桌邊小物（紅茶杯、滷肉飯碗）、點餐泡泡、熱氣 ----
  function drawItem(c, x, y, kind) {
    if (kind === 'coffee') { box(c, x, y, 3, 3, '#FFF1D6'); c.fillStyle = '#6B3A1E'; c.fillRect(x, y, 3, 1); }
    else if (kind === 'tea') { box(c, x, y, 3, 4, '#E08A2E'); c.fillStyle = '#E8F4FF'; c.fillRect(x, y, 1, 1); c.fillStyle = '#E04A3A'; c.fillRect(x + 2, y - 3, 1, 2); }
    else if (kind === 'rice') { c.fillStyle = OUT; c.fillRect(x, y - 1, 6, 1); box(c, x, y, 6, 1, '#7A3E1A'); box(c, x + 1, y + 1, 4, 2, '#FFF1D6'); c.fillStyle = '#3D7BE0'; c.fillRect(x + 1, y + 2, 4, 1); c.fillStyle = '#F2C14E'; c.fillRect(x + 2, y, 1, 1); }
  }
  function drawFoodBubble(c, x, y, kind) {
    c.fillStyle = OUT; c.fillRect(x, y - 1, 11, 9); c.fillRect(x - 1, y, 13, 7); c.fillRect(x + 1, y + 8, 3, 2);
    c.fillStyle = '#FFF1D6'; c.fillRect(x, y, 11, 7); c.fillRect(x + 2, y + 7, 2, 1); drawItem(c, x + (kind === 'rice' ? 3 : 4), y + 2, kind);
  }
  function drawSteam(c, x, y, t) { for (let i = 0; i < 3; i++) { const a = ((t || 0) + i * 3) % 9; c.fillStyle = `rgba(255,241,214,${.75 - a * .08})`; c.fillRect(x + i * 2 + ((a >> 1) % 2), y - a, 1, 1); } }
  // 桌邊小物的位置（照設計稿 tableItems：放在客人右手邊的桌緣上）
  function itemPos(tb, si) {
    const s = Px.SEATS[si];
    if (s.side === 'far') return [tb.cx + s.dx + 6, tb.cy + Px.edgeY(s.dx, -1) + 1];
    if (s.side === 'end') return [tb.cx + Math.sign(s.dx) * 54 - (s.dx > 0 ? 3 : 0), tb.cy - 6];
    return [tb.cx + s.dx + 7, tb.cy + Px.edgeY(s.dx, 1) - 6];
  }

  // ---- 店員：小麥（吧台）、胖叔（廚房）、服務生 ----
  const MAI = { hair: 'short', h: '#2A1A12', s: '#F0B080', c: '#F5EBD8', a: '#3A3A40', y: '#5A5A60', d: '#1E1A22', z: '#C8C8D0', p: '#1E1A22', acc: ['beanie', 'apron', 'shaker'], phase: 3, habit: 'none' };
  const PANG = { hair: 'short', h: '#2A1A12', s: '#F0B080', c: '#F5EBD8', a: '#FFFFFF', z: '#C8C8D0', p: '#1E1A22', acc: ['chef', 'round', 'ladle'], phase: 2, habit: 'none' };
  const has = (g, k) => Array.isArray(g.acc) ? g.acc.includes(k) : g.acc === k;
  // 在 Px.styleRows 之上加 P5 店員的服裝道具（圍裙、毛帽、廚師帽、圓身形、雪克杯、湯勺）
  function staffRows(g) {
    const R = Px.styleRows(Px.BASE_FRONT, g, false);
    const S = (r, cc, ch) => { if (r >= 0 && r < R.length && cc >= 0 && cc < 12) setCh(R, r, cc, ch); };
    if (has(g, 'apron')) { R[10] = '.ccddddddcc.'; R[11] = '.sddddddddsy'.slice(0, 12).replace(/y$/, '.'); R[12] = '..dddddddd..'; R[13] = '..dddddddd..'; }
    if (has(g, 'chef')) { R[0] = '..aaaaaaaa..'; R[1] = '..aaaaaaaa..'; R[2] = '.aaaaaaaaaa.'; R[3] = '.hhhhhhhhhh.'; }
    if (has(g, 'beanie')) { R[0] = '...aaaaaa...'; R[1] = '..aaaaaaaa..'; R[2] = '.aaaaaaaaaa.'; R[3] = '.yyyyyyyyyy.'; }
    if (has(g, 'round')) { R[9] = '.cccccccccc.'; R[10] = 'cccccccccccc'; R[11] = 'sccccccccccs'; R[12] = '.cccccccccc.'; }
    if (has(g, 'shaker')) { const up = g._shk ? 2 : 0; [7, 8, 9].forEach(r => S(r - up, 11, 'z')); S(6 - up, 11, 'g'); S(10, 10, 's'); S(11, 10, '.'); }
    if (has(g, 'ladle')) { S(3, 10, 'z'); S(3, 11, 'z'); S(4, 10, 'z'); S(4, 11, 'z'); [5, 6, 7, 8, 9].forEach(r => S(r, 11, 'z')); S(10, 11, 's'); }
    return R;
  }
  function drawStaff(c, g, x, y, maxRow) { Px.drawRows(c, staffRows(g), x, y, g, maxRow); }
  // 店員頭像（面板用）：16×19 放大 K 倍
  function staffCanvas(g, K) {
    const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas'); off.width = 16; off.height = 19;
    drawStaff(off.getContext('2d'), g, 2, 1);
    cv.width = 16 * K * dpr; cv.height = 19 * K * dpr; cv.style.width = 16 * K + 'px'; cv.style.height = 19 * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }

  // ---- 餐飲擴建區的家具（美術規範 11-4、設計稿 k1）----
  function drawTiles(c, y0, y1) {
    for (let y = y0, j = 0; y < y1; y += 6, j++) for (let x = 0, i = 0; x < 195; x += 6, i++) { c.fillStyle = (i + j) % 2 ? '#B98E5E' : '#8E6238'; c.fillRect(x, y, 6, Math.min(6, y1 - y)); }
    c.fillStyle = 'rgba(30,16,8,.25)'; for (let y = y0; y < y1; y += 6) c.fillRect(0, y, 195, 1);
  }
  // 出菜口：看得到廚房與胖叔（廚房還沒蓋：拉下鐵捲門）
  function drawPass(c, t, x, y, open) {
    box(c, x, y, 52, 24, '#A8B0BC', '#E8EEF6');
    if (!open) {
      c.fillStyle = '#6E747E'; c.fillRect(x + 2, y + 2, 48, 18);
      c.fillStyle = '#5A6068'; for (let j = y + 3; j < y + 20; j += 3) c.fillRect(x + 2, j, 48, 1);
      c.fillStyle = '#3A3A40'; c.fillRect(x + 22, y + 17, 8, 2);
      box(c, x, y + 18, 52, 3, '#C8C8D0', '#FFFFFF');
      return;
    }
    c.fillStyle = '#E4DCCC'; c.fillRect(x + 2, y + 2, 48, 16);
    c.fillStyle = '#C8BEAE'; for (let i = x + 2; i < x + 50; i += 6) c.fillRect(i, y + 2, 1, 16); for (let j = y + 5; j < y + 18; j += 5) c.fillRect(x + 2, j, 48, 1);
    c.fillStyle = '#3A3A40'; c.fillRect(x + 30, y + 10, 14, 8); c.fillStyle = '#E04A3A'; c.fillRect(x + 32, y + 9, 3, 1); c.fillRect(x + 39, y + 9, 3, 1);
    const stir = t != null && (t >> 1) % 2 === 0;
    drawStaff(c, PANG, x + 10, y + 3 + (stir ? -1 : 0), 13);
    c.fillStyle = OUT; c.fillRect(x + 32, y + 6, 10, 4); c.fillStyle = '#8A3A1A'; c.fillRect(x + 33, y + 7, 8, 2); c.fillStyle = '#F2DDA0'; c.fillRect(x + 34 + (stir ? 1 : 0), y + 7, 3, 1);   // 湯鍋
    box(c, x, y + 18, 52, 3, '#C8C8D0', '#FFFFFF'); [x + 4, x + 14].forEach(px => drawItem(c, px, y + 15, 'rice'));
    c.fillStyle = '#E04A3A'; c.fillRect(x + 3, y + 1, 46, 1);
    drawSteam(c, x + 5, y + 13, t); drawSteam(c, x + 15, y + 13, t == null ? null : t + 4); drawSteam(c, x + 35, y + 3, t == null ? null : t + 2);
  }
  // 菜單板：深綠黑板，用小餐點圖加粉筆線，不寫字
  function drawMenuBoard(c, x, y) {
    box(c, x, y, 36, 22, '#1E3A2A'); c.fillStyle = PAL.brass; c.fillRect(x, y, 36, 1); c.fillRect(x, y + 21, 36, 1);
    [[y + 4, 'tea'], [y + 10, 'rice'], [y + 16, 'tea']].forEach(([yy, k]) => { drawItem(c, x + 3, yy, k); c.fillStyle = '#E8F0E0'; c.fillRect(x + 12, yy + 1, 12, 1); c.fillStyle = '#FFD77A'; c.fillRect(x + 28, yy + 1, 5, 1); });
  }
  // 飲料櫃（玻璃門、三層彩色瓶罐，不畫品牌）
  function drawFridge(c, x, y) {
    box(c, x, y, 33, 30, '#3A4450', '#5A6672'); c.fillStyle = '#9CC8E0'; c.fillRect(x + 2, y + 2, 29, 26);
    const cols = ['#E04A3A', '#F2C14E', '#4CAF50', '#F08A2E', '#3D7BE0', '#FFF1D6', '#9B59D0'];
    [y + 3, y + 12, y + 21].forEach((sy, r) => { for (let i = 0; i < 7; i++) { c.fillStyle = cols[(i + r * 3) % 7]; const tall = (i + r) % 2 === 0; c.fillRect(x + 3 + i * 4, sy + (tall ? 0 : 2), 3, tall ? 7 : 5); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x + 3 + i * 4, sy + (tall ? 0 : 2), 1, 1); } c.fillStyle = '#E8EEF6'; c.fillRect(x + 2, sy + 8, 29, 1); });
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 4, y + 3, 1, 24); c.fillRect(x + 6, y + 3, 1, 10); c.fillStyle = OUT; c.fillRect(x + 16, y + 2, 1, 26);
  }
  // 展示架（紅茶與滷肉飯）
  function drawShelf(c, x, y, w) {
    box(c, x, y, w, 20, '#3C2414'); c.fillStyle = PAL.brass; c.fillRect(x, y, w, 1);
    for (let i = 0; i < Math.floor((w - 4) / 9); i++) drawItem(c, x + 4 + i * 9, y + 10, i % 2 ? 'rice' : 'tea');
  }
  // 飲料吧台：小麥搖雪克杯（兩格輪流上下）、收銀機、紅茶桶
  function drawCounter(c, t, x, y, w) {
    const g = Object.assign({}, MAI, { _shk: t != null && t % 2 === 0 });
    drawStaff(c, g, x + 40, y - 13, 13);
    box(c, x, y, w, 4, '#B07040', '#D08A48'); box(c, x, y + 4, w, 10, PAL.chairWood); c.fillStyle = PAL.brass; c.fillRect(x, y + 9, w, 1);
    box(c, x + 60, y - 5, 9, 5, '#3A3A40', '#5A5A60'); c.fillStyle = '#7EE07A'; c.fillRect(x + 62, y - 4, 4, 1);
    box(c, x + 76, y - 9, 10, 9, '#C8C8D0', '#E8EEF6'); c.fillStyle = '#C0602A'; c.fillRect(x + 78, y - 7, 6, 4);   // 紅茶桶
    drawItem(c, x + 6, y - 4, 'tea'); drawItem(c, x + 12, y - 4, 'tea'); drawItem(c, x + 24, y - 4, 'tea');
  }
  function drawStool(c, x, y) { box(c, x, y, 6, 3, '#B5452E', '#D9603E'); c.fillStyle = OUT; c.fillRect(x + 2, y + 4, 2, 3); }
  function drawCafeTable(c, t, x, y, gA, gB, ka, kb) {
    Px.drawChairBack(c, x + 2, y - 8); Px.drawGuest(c, gA, x + 2, y - 13, 'front', t, 13);
    box(c, x, y, 18, 8, '#B07040', '#D08A48'); c.fillStyle = '#7A4A28'; c.fillRect(x, y + 6, 18, 2); drawItem(c, x + 3, y + 2, ka); drawItem(c, x + 11, y + 2, kb);
    Px.drawGuest(c, gB, x + 3, y + 6, 'back', t, 13); Px.drawChairBack(c, x + 3, y + 17);
  }

  return { LED, ledW, drawLED, fmtN, BBJ, drawBoard, drawCard, cardsCanvas, drawCoin7, FOOD, paintFood, drawItem, drawFoodBubble, drawSteam, itemPos,
    MAI, PANG, staffRows, drawStaff, staffCanvas, drawTiles, drawPass, drawMenuBoard, drawFridge, drawShelf, drawCounter, drawStool, drawCafeTable };
})();
