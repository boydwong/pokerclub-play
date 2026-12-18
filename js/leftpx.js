// P13a 左側擴建的像素畫：施工圍板、咖啡甜點櫃、休息沙發區、籌碼兌換窗口、「即將開放」的空位（照 design/mockup-left.html）
// P13b：三公（古銅）、妞妞（梅紫）6 席小檯 drawSmall（設計稿 d、美術規範 17-4）
// 座標：左欄自己的座標 x 0～168（場景會把主店畫在 x 168 之後）；y 和主店同一套（整個場景的 y）
const LeftPx = (() => {
  const OUT = Px.OUT, PAL = Px.PAL, box = Px.box;
  const LW = () => CONFIG_LEFT.wing.width;
  const LCX = 84;                 // 左欄桌子中心 x
  const SG_W = 120, SG_H = 34;    // 三公／妞妞 6 席小檯（P13b 才真的開）
  // 咖啡師阿杏（美術規範 17-7：圍裙 #2E5A3A）
  const AXING = { hair: 'bob', h: '#3A2418', s: '#FFD3A8', c: '#F5EBD8', d: '#2E5A3A', y: '#4CAF50', p: '#1E1A22', acc: ['apron'], phase: 6, habit: 'none' };
  // 阿杏：餐飲店員的圍裙＋綠色頭巾
  function axingRows() { const R = P5Px.staffRows(AXING); R[3] = '.yyyyyyyyyy.'; return R; }
  function drawAxing(c, x, y, maxRow) { Px.drawRows(c, axingRows(), x, y, AXING, maxRow); }
  // 阿杏頭像（面板用）：16×19 放大 K 倍
  function axingCanvas(K) {
    const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas'); off.width = 16; off.height = 19;
    drawAxing(off.getContext('2d'), 2, 1);
    cv.width = 16 * K * dpr; cv.height = 19 * K * dpr; cv.style.width = 16 * K + 'px'; cv.style.height = 19 * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }

  // ---- 新小圖（14×14）：咖啡、沙發、三公、妞妞、奧馬哈、短牌（設計稿 mockup-left）；咖啡甜點櫃菜單（12×12）----
  { const ICONS = Px.ICONS;
  Object.assign(ICONS, {
    sg:{p:{o:OUT,w:'#A86A36',f:'#6E4A1A',c:'#FFF1D6',y:'#FFC23D',r:'#D9483A'},r:['..............','..............','.oooooooooooo.','owwwwwwwwwwwwo','owffffffffffwo','owfocococoffwo','owfocococoffwo','owfoyoyoyoffwo','owfoooooooffwo','owffffffffffwo','owwwwwwwwwwwwo','.oooooooooooo.','..............','..............']},
    nn:{p:{o:OUT,w:'#A86A36',f:'#5E2450',c:'#FFF1D6',y:'#FFC23D',r:'#D9483A'},r:['..............','..............','.oooooooooooo.','owwwwwwwwwwwwo','owfffffffffffo','owoooooooooofo','owocococooco.o','owocococooco.o','owoooooooooofo','owfyyyyyffffwo','owwwwwwwwwwwwo','.oooooooooooo.','..............','..............']},
    plo:{p:{o:OUT,w:'#7A4A28',f:'#1F5E9C',c:'#FFF1D6',r:'#D9483A',h:'#4A90D9'},r:['..oooooooooo..','.owwwwwwwwwwo.','owwffffffffwwo','owfhhffffffwwo','owfoooooooffwo','owforororofwwo','owforororofwwo','owfoooooooffwo','owwffffffffwwo','.owwwwwwwwwwo.','..oooooooooo..','..............','..............','..............']},
    sd:{p:{o:OUT,w:'#7A4A28',f:'#5A3A8A',c:'#FFF1D6',h:'#9A7AD0',y:'#D8C0FF'},r:['..oooooooooo..','.owwwwwwwwwwo.','owwffffffffwwo','owfhhffyfffwwo','owffyyfyyyffwo','owfyffffyfffwo','owfyyyffyfffwo','owfyffyffffwwo','owwfyyfffffwwo','.owwwwwwwwwwo.','..oooooooooo..','..............','..............','..............']},
    cafe:{p:{o:OUT,c:'#FFF1D6',b:'#6B3A1E',s:'#B39270',d:'#E8CFA6'},r:['....s..s......','.....s..s.....','....s..s......','..oooooooo....','..obbbbbboooo.','..occccccoo.o.','..occccccoo.o.','..occccccoooo.','...occcco.....','....oooo......','.oooooooooooo.','.oddddddddddo.','.oooooooooooo.','..............']},
    sofa:{p:{o:OUT,t:'#2A5A5A',h:'#3E7A7A',y:'#D9A441',d:'#1E4040'},r:['..............','..............','..oooooooooo..','..ohhhhhhhho..','.oothytyhttoo.','ohotttottttoho','ohotttottttoho','ohoooooooooooho'.slice(0,14),'ohhhhhhhhhhhho','oddddddddddddo','oooooooooooooo','.od........do.','.oo........oo.','..............']}
  });
  const FOOD = P5Px.FOOD;
  FOOD.americano={p:{o:OUT,c:'#FFF1D6',b:'#6B3A1E',l:'#9A6A3A',d:'#E8CFA6'},r:['............','...oooooo...','..obbbbbbo..','..olbbbbbooo','..occcccco.o','..occcccco.o','..occcccccoo','...occccco..','....oooooo..','.oooooooooo.','.odddddddddo','.oooooooooo.']};
  FOOD.tira={p:{o:OUT,b:'#4A2A14',c:'#F5E6C0',m:'#8A5530',w:'#FFFFFF'},r:['............','............','............','.oooooooooo.','.obbbbbbbbbo','.occcccccccco'.slice(0,12),'.ommmmmmmmmo','.occcccccccco'.slice(0,12),'.ommmmmmmmmo','.oooooooooo.','oooooooooooo','............']};
  FOOD.mango={p:{o:OUT,y:'#FFC23D',l:'#FFE08A',w:'#FFF1D6',r:'#E04A3A',g:'#4CAF50'},r:['.....g......','....oro.....','...oyyyoo...','..oylyyyyo..','..oyyyyyyo..','.oyyylyyyyo.','.oyyyyyyyyo.','oooooooooooo','owwwwwwwwwwo','.owwwwwwwwo.','..oooooooo..','............']};
  FOOD.tiramisu = FOOD.tira; FOOD.mangoice = FOOD.mango; }

  // ---- 施工圍板：prog 0～1＝從左往右拆掉多少（後面露出蓋好的樣子）----
  function drawHoard(c, x, y, w, h, t, prog) {
    prog = prog || 0; const cut = Math.round(w * prog);
    c.save(); c.beginPath(); c.rect(x + cut, y, w - cut, h); c.clip();
    c.fillStyle = '#3A332C'; c.fillRect(x, y, w, h); c.fillStyle = '#463E35'; for (let j = y + 3; j < y + h; j += 7) for (let i = x + ((j * 3) % 5); i < x + w; i += 9) c.fillRect(i, j, 2, 1);
    for (let i = x, n = 0; i < x + w; i += 10, n++) {
      c.fillStyle = n % 2 ? '#C9A060' : '#B88E50'; c.fillRect(i, y + 4, 10, h - 8); c.fillStyle = '#E0BC7A'; c.fillRect(i, y + 4, 10, 1); c.fillStyle = '#8A6A38'; c.fillRect(i + 9, y + 4, 1, h - 8);
      c.fillStyle = '#6A5030'; for (let j = y + 14; j < y + h - 8; j += 26) { c.fillRect(i + 2, j, 1, 1); c.fillRect(i + 7, j, 1, 1); }
    }
    for (let j = y + 40; j < y + h - 20; j += 64) box(c, x, j, w, 3, '#9C7A44', '#C9A060');   // 橫向補強木條
    const stripe = yy => { for (let i = 0; i < w; i++) for (let q = 0; q < 4; q++) { c.fillStyle = ((i + q) % 8 < 4) ? '#FFC23D' : '#1E1612'; c.fillRect(x + i, yy + q, 1, 1); } c.fillStyle = OUT; c.fillRect(x, yy - 1, w, 1); c.fillRect(x, yy + 4, w, 1); };
    stripe(y); stripe(y + h - 4);
    for (let i = x + 8; i < x + w - 4; i += 40) { const on = t == null || ((t >> 2) + i) % 2 === 0; box(c, i, y + 5, 4, 3, on ? '#FFA62B' : '#8A4E12'); if (on) { c.fillStyle = '#FFF1D6'; c.fillRect(i + 1, y + 5, 1, 1); } }   // 警示燈
    for (let i = x + 14; i < x + w - 10; i += 46) {   // 三角錐
      c.fillStyle = OUT; c.fillRect(i + 2, y + h - 16, 3, 1); c.fillRect(i + 1, y + h - 15, 5, 5); c.fillRect(i, y + h - 10, 7, 3);
      c.fillStyle = '#F08A2E'; c.fillRect(i + 3, y + h - 15, 1, 1); c.fillRect(i + 2, y + h - 14, 3, 4); c.fillStyle = '#FFF1D6'; c.fillRect(i + 2, y + h - 12, 3, 1); c.fillStyle = '#F08A2E'; c.fillRect(i + 1, y + h - 9, 5, 1);
    }
    c.restore();
    if (prog > 0 && prog < 1) {   // 拆到一半：揚起灰塵、正在拆的那塊木板
      for (let i = 0; i < 10; i++) { const a = ((t || 0) + i * 3) % 12; c.fillStyle = `rgba(216,207,192,${.8 - a * .06})`; c.fillRect(x + cut - 4 + ((i * 7) % 9) + a % 3, y + 20 + ((i * 53) % Math.max(1, h - 40)) - a, 3, 3); }
      box(c, x + cut, y + 4, 3, h - 8, '#B88E50');
    }
  }

  // ---- 小東西 ----
  function drawCake(c, x, y, kind) {
    if (kind === 'tira') { box(c, x, y, 4, 3, '#6B3A1E'); c.fillStyle = '#F5E6C0'; c.fillRect(x, y + 1, 4, 1); c.fillStyle = '#4A2A14'; c.fillRect(x, y, 4, 1); }
    else { c.fillStyle = OUT; c.fillRect(x - 1, y + 1, 6, 3); c.fillStyle = '#FFF1D6'; c.fillRect(x, y + 2, 4, 1); c.fillStyle = OUT; c.fillRect(x, y - 2, 4, 3); c.fillStyle = '#FFC23D'; c.fillRect(x + 1, y - 1, 2, 2); c.fillStyle = '#FFE08A'; c.fillRect(x + 1, y - 1, 1, 1); }
  }
  function dashRect(c, x, y, w, h, col) {
    for (let i = x; i < x + w; i++) { if ((i - x) % 6 > 2) continue; c.fillStyle = OUT; c.fillRect(i, y + 1, 1, 1); c.fillRect(i, y + h + 1, 1, 1); c.fillStyle = col; c.fillRect(i, y, 1, 1); c.fillRect(i, y + h, 1, 1); }
    for (let j = y; j < y + h; j++) { if ((j - y) % 6 > 2) continue; c.fillStyle = OUT; c.fillRect(x + 1, j, 1, 1); c.fillRect(x + w + 1, j, 1, 1); c.fillStyle = col; c.fillRect(x, j, 1, 1); c.fillRect(x + w, j, 1, 1); }
  }
  function dashStadium(c, x, y, w, h, col) {
    const r = h / 2, pts = [];
    for (let i = x + r; i <= x + w - r; i++) { pts.push([i, y]); pts.push([i, y + h]); }
    for (let q = 0; q <= 40; q++) { const a = -Math.PI / 2 + q / 40 * Math.PI; pts.push([Math.round(x + w - r + Math.cos(a) * r), Math.round(y + r + Math.sin(a) * r)]); pts.push([Math.round(x + r - Math.cos(a) * r), Math.round(y + r + Math.sin(a) * r)]); }
    pts.forEach(([px, py]) => { if (((px + py) >> 1) % 3 === 2) return; c.fillStyle = OUT; c.fillRect(px, py + 1, 1, 1); c.fillStyle = col; c.fillRect(px, py, 1, 1); });
  }
  // 三公／妞妞的位置（P13a 還沒開：灰虛線＋防塵布）
  function drawSmallLocked(c, x, y) {
    const w = SG_W, h = SG_H, cx = x + (w >> 1);
    dashStadium(c, x, y, w, h, '#8A7A6A');
    box(c, x + 8, y + 8, w - 16, h - 16, '#D8CFC0', '#EEE6D8'); c.fillStyle = '#B8AE9E'; for (let j = y + 12; j < y + h - 8; j += 5) c.fillRect(x + 10, j, w - 20, 1); c.fillRect(cx, y + 10, 1, h - 20);
  }
  // ---- P13b 三公／妞妞 6 席小檯（長圓角 120×34，荷官在上方凹口，6 位客人坐近側＝背影）----
  // tb＝{ game:'sg'|'nn', x, y, state:'run'|'idle'|'empty'|'locked', seated:[0～5], guests:{座位:長相}, dealer,
  //       hands:{ B, 1, 2, 3: { cards:[{r,s}], group } }, win:{ 1～3: 閒贏 }, special: 開出三公／牛牛的那一門, hl＝面板開著（黃銅虛線框）}
  // 座位 0、1＝閒 1；2、3＝閒 2；4、5＝閒 3；k0＝這局第幾格（0～31），tt＝待機動作格數
  // 公牌（J、Q、K）：牌面中間金＋紅一點（小到看不出字，用顏色分辨「公」）；gold＝整張金框
  function courtCard(c, x, y, gold) { c.fillStyle = gold ? '#FFC23D' : OUT; c.fillRect(x - 1, y - 1, 5, 6); c.fillStyle = PAL.card; c.fillRect(x, y, 3, 4); c.fillStyle = '#FFC23D'; c.fillRect(x + 1, y + 1, 1, 1); c.fillStyle = '#D9483A'; c.fillRect(x + 1, y + 2, 1, 1); }
  function numCard(c, x, y, red, gold) { c.fillStyle = gold ? '#FFC23D' : OUT; c.fillRect(x - 1, y - 1, 5, 6); c.fillStyle = PAL.card; c.fillRect(x, y, 3, 4); c.fillStyle = red ? '#D9483A' : '#1E1210'; c.fillRect(x + 1, y + 1, 1, 2); }
  // 一手牌：mode 'back'｜'face'｜'gold'（整手金框）｜'gold3'（妞妞湊牛的 3 張金框）；shown＝發到第幾張；妞妞翻開後 3＋2 分開排、3 張下面一條金線
  function handAt(c, cx, y, h, mode, shown) {
    const cards = h.cards, split = mode !== 'back' && h.group === 3 && cards.length === 5 ? 3 : 0;
    const W = cards.length * 4 - 1 + (split ? 2 : 0); let x = cx - (W >> 1);
    cards.forEach((cd, i) => {
      if (split && i === split) x += 2;
      if (shown == null || i < shown) {
        const g = mode === 'gold' || (mode === 'gold3' && i < 3);
        if (mode === 'back') CasinoPx.backCard(c, x, y); else if (cd.r >= 11) courtCard(c, x, y, g); else numCard(c, x, y, cd.s === 1 || cd.s === 2, g);
      }
      x += 4;
    });
    if (split && (shown == null || shown >= 3)) { c.fillStyle = '#FFC23D'; c.fillRect(cx - (W >> 1) - 1, y + 5, 13, 1); }
  }
  function drawSmall(c, tb, k0, tt) {
    const { x, y } = tb, w = SG_W, h = SG_H, cx = x + (w >> 1), F = CONFIG_LEFT.felt[tb.game];
    const { fillStadium, chipStack, roundPh } = CasinoPx;
    if (tb.state === 'empty' || tb.state === 'locked') {
      if (tb.state === 'locked') { drawSmallLocked(c, x, y); return; }
      dashStadium(c, x, y, w, h, PAL.brassHi);
      return;
    }
    const idle = tb.state === 'idle' || !tb.seated.length; const { k, ph } = idle ? roundPh(null) : roundPh(k0);
    const HX = [x + 22, x + 60, x + 98]; const seatX = i => HX[i >> 1] + (i % 2 ? 9 : -9);
    const showRes = ph === 'result' || (ph === 'settle' && k < 30);
    const blink = tt == null || k % 2 === 0;
    // 1) 荷官
    const dealing = ph === 'deal' && k % 2 === 0;
    Px.drawRows(c, Px.styleRows(Px.DEALER_ROWS(dealing), tb.dealer, false), cx - 6, y - 12, tb.dealer, 16);
    // 2) 桌子（同百家樂的層次）
    fillStadium(c, x - 2, y + 2, w + 4, h + 3, OUT); fillStadium(c, x - 1, y + 2, w + 2, h + 1, PAL.skirt);
    fillStadium(c, x - 1, y - 1, w + 2, h + 2, OUT); fillStadium(c, x, y, w, h, PAL.rail); fillStadium(c, x + 2, y + 1, w - 4, h - 3, PAL.railHi); fillStadium(c, x + 2, y + 2, w - 4, h - 4, PAL.rail);
    fillStadium(c, x + 4, y + 4, w - 8, h - 8, PAL.track); fillStadium(c, x + 6, y + 6, w - 12, h - 12, OUT); fillStadium(c, x + 7, y + 7, w - 14, h - 14, F.felt);
    c.fillStyle = F.hi; c.fillRect(cx - 36, y + 8, 72, 1);
    c.fillStyle = PAL.rail; c.fillRect(cx - 9, y + 4, 18, 5); c.fillStyle = OUT; c.fillRect(cx - 9, y + 9, 18, 1);
    box(c, cx - 7, y + 5, 14, 3, '#2A170C'); ['#E04A3A', '#3D7BE0', '#FFC23D'].forEach((col, i) => { c.fillStyle = col; c.fillRect(cx - 6 + i * 5, y + 5, 4, 3); });
    // 三門閒的下注框（金線）：三公 3 張寬、妞妞 5 張寬
    const bw = tb.game === 'sg' ? 19 : 29;
    HX.forEach((hx, i) => {
      const hot = showRes && tb.win && tb.win[i + 1] && blink; c.fillStyle = hot ? '#FFF6C8' : F.line;
      c.fillRect(hx - (bw >> 1), y + 14, bw, 1); c.fillRect(hx - (bw >> 1), y + 24, bw, 1); c.fillRect(hx - (bw >> 1), y + 14, 1, 11); c.fillRect(hx + (bw >> 1), y + 14, 1, 11);
    });
    // 3) 牌：莊在荷官前、三門閒在框裡
    if (!idle && ph !== 'bet' && !(ph === 'settle' && k >= 30) && tb.hands && tb.hands.B) {
      const n = tb.game === 'sg' ? 3 : 5; const dealt = ph === 'deal' ? Math.max(0, Math.floor((k - 6) * n / 6) + 1) : n;
      const face = ph !== 'deal';   // 第 14 格才結算（resultAt），之前翻開會是上一局的牌
      const modeOf = key => !face ? 'back' : !showRes ? 'face' : tb.special === key ? (tb.game === 'sg' ? 'gold' : 'gold3') : 'face';
      handAt(c, cx, y + 10, tb.hands.B, modeOf('B'), dealt);
      [1, 2, 3].forEach((q, i) => { if (tb.hands[q]) handAt(c, HX[i], y + 17, tb.hands[q], modeOf(q), dealt); });
      if (showRes && tb.special && tt != null && k % 4 < 2) { const hx = HX[tb.special - 1]; Px.drawSpark(c, hx - 8, y + 15, true); Px.drawSpark(c, hx + 9, y + 18, false); }
    }
    // 4) 客人的籌碼（框下緣）；贏的那門多一疊金籌碼
    tb.seated.forEach(i => {
      if (idle) return; const q = (i >> 1) + 1; const sx = seatX(i) - 1;
      if (ph === 'bet' && k < tb.seated.indexOf(i) * 0.8) return;
      const gone = ph === 'settle' && k >= 29; const lost = ph === 'settle' && tb.win && !tb.win[q];
      if (!lost && !gone) chipStack(c, sx, y + h - 8, i % 2 ? '#3D7BE0' : '#E04A3A', 2);
      if (showRes && tb.win && tb.win[q] && k >= 17 && !gone) chipStack(c, sx + 4, y + h - 8, '#FFC23D', tb.special === q ? 4 : 2);
    });
    // 5) 近側 6 位客人背影＋椅背；開出三公／牛牛那一門的兩位站起來歡呼
    for (let i = 0; i < 6; i++) {
      const bx = seatX(i);
      if (tb.seated.includes(i)) {
        const g = tb.guests[i]; const ch = !idle && ph === 'result' && (tb.special === ((i >> 1) + 1) || (tb.bigwin && tb.win && tb.win[(i >> 1) + 1]));
        Px.drawGuest(c, ch ? Object.assign({}, g, { cheer: true }) : g, bx - 6, y + h - 4, 'back', tt, 13); Px.drawChairBack(c, bx - 6, y + h + 8);
      } else Px.drawChairBack(c, bx - 6, y + h + 1);
    }
    // 冒金幣
    if (tb.special && showRes && tt != null) { const hx = HX[tb.special - 1]; for (let i = 0; i < 8; i++) { const age = (k + i * 2) % 12; const xx = Math.round(hx - 8 + i * 2 + (i - 3.5) * age * 0.8), yy = Math.round(y + 12 - 3 * age + 0.3 * age * age); if (age < 10) Px.drawCoinPx(c, xx, yy, (age + i) % 4 === 0); } }
  }
  // 面板開著：黃銅虛線框（同主店娛樂桌）
  function drawSmallHl(c, x, y) { dashStadium(c, x - 6, y - 16, SG_W + 12, SG_H + 30, PAL.brassHi); }

  // 奧馬哈／短牌／第 3 格的位置（P13a 還沒開：灰虛線橢圓＋深色蓋布）
  function drawSpecialLocked(c, cx, cy) {
    const T = Px.T;
    Px.strokeEllipse(c, cx, cy, T.rx, T.ry, '#8A7A6A', true); Px.strokeEllipse(c, cx, cy + 1, T.rx, T.ry, OUT, true);
    Px.fillEllipse(c, cx, cy, T.rx - 14, T.ry - 8, '#2A2420'); Px.strokeEllipse(c, cx, cy, T.rx - 14, T.ry - 8, '#6E6259', true);
  }

  // ---- P13c 奧馬哈／短牌（設計稿 drawSpecial）：沿用德州桌 Px.drawTable，換檯面顏色、座位、手牌張數；桌旁黃銅立牌寫張數 ----
  // tb：{ cx, cy, state:'run'|'wait'|'empty', game:'omaha'|'short', hole, seatSet, seated, guests, patience, leaving, dealer, plaque:'4'|'5'|'6'|'6+', hl }
  const PDIG = { 4: ['o.o', 'o.o', 'ooo', '..o', '..o'], 5: ['ooo', 'o..', 'oo.', '..o', 'oo.'], 6: ['.oo', 'o..', 'ooo', 'o.o', 'ooo'], '+': ['...', '.o.', 'ooo', '.o.', '...'] };
  function drawPlaque(c, x, y, str, col) {
    const w = str.length * 4 + 3;
    c.fillStyle = OUT; c.fillRect(x + (w >> 1) - 1, y + 9, 3, 8); c.fillStyle = PAL.brass; c.fillRect(x + (w >> 1), y + 9, 1, 7); c.fillStyle = OUT; c.fillRect(x + (w >> 1) - 3, y + 16, 7, 2); c.fillStyle = PAL.brass; c.fillRect(x + (w >> 1) - 2, y + 16, 5, 1);
    c.fillStyle = OUT; c.fillRect(x - 1, y - 1, w + 2, 11); c.fillStyle = PAL.brass; c.fillRect(x, y, w, 9); c.fillStyle = '#1E1A22'; c.fillRect(x + 1, y + 1, w - 2, 7); c.fillStyle = PAL.brassHi; c.fillRect(x, y, w, 1);
    [...str].forEach((ch, i) => { const d = PDIG[ch]; if (!d) return; for (let j = 0; j < 5; j++) for (let q = 0; q < 3; q++) if (d[j][q] === 'o') { c.fillStyle = col || '#FFD77A'; c.fillRect(x + 2 + i * 4 + q, y + 2 + j, 1, 1); } });
  }
  function drawSpecial(c, tb, t) {
    const T = Px.T;
    if (tb.state === 'empty') { Px.strokeEllipse(c, tb.cx, tb.cy, T.rx, T.ry, PAL.brassHi, true); Px.strokeEllipse(c, tb.cx, tb.cy + 1, T.rx, T.ry, OUT, true); return; }
    Px.drawTable(c, tb, t);
    const P = CONFIG_LEFT.xp.plaque;
    drawPlaque(c, tb.cx - 71, tb.cy - 36, tb.plaque, tb.game === 'omaha' ? P.plo : P.sd);
    if (tb.hl) Px.strokeEllipse(c, tb.cx, tb.cy + 2, T.rx + 16, T.ry + 18, PAL.brassHi, true);   // 面板開著：黃銅虛線框（同主店選取的桌）
  }

  // ---- 餐飲段上半：咖啡甜點櫃（y 0～66）----
  function drawCoffeeBar(c, t, o) {
    const tt = t == null ? null : t >> 1;
    // 牆上：咖啡豆架＋黑板菜單
    box(c, 6, 4, 52, 24, '#3C2414'); c.fillStyle = PAL.brass; c.fillRect(6, 15, 52, 1); c.fillRect(6, 27, 52, 1);
    for (let i = 0; i < 6; i++) { box(c, 9 + i * 8, 7, 5, 7, '#E8EEF6'); c.fillStyle = i % 2 ? '#6B3A1E' : '#8A5530'; c.fillRect(9 + i * 8, 9, 5, 5); box(c, 9 + i * 8, 19, 5, 7, '#FFF1D6'); }
    box(c, 64, 5, 34, 22, '#1E3A2A'); c.fillStyle = PAL.brass; c.fillRect(64, 5, 34, 1); c.fillRect(64, 26, 34, 1);
    [[9, 'coffee'], [15, 'tira'], [21, 'mango']].forEach(([yy, kd]) => { if (kd === 'coffee') P5Px.drawItem(c, 67, yy, 'coffee'); else drawCake(c, 67, yy, kd); c.fillStyle = '#E8F0E0'; c.fillRect(75, yy + 1, 12, 1); c.fillStyle = '#FFD77A'; c.fillRect(90, yy + 1, 5, 1); });
    // 吧台後的阿杏
    drawAxing(c, 40, 33 + ((tt || 0) % 8 === 0 ? 1 : 0), 13);
    // 吧台
    box(c, 4, 46, 96, 4, '#B07040', '#D08A48'); box(c, 4, 50, 96, 10, PAL.chairWood); c.fillStyle = PAL.brass; c.fillRect(4, 55, 96, 1);
    // 義式咖啡機（銀）＋蒸氣
    box(c, 12, 37, 18, 9, '#C8C8D0', '#E8EEF6'); c.fillStyle = '#3A3A40'; c.fillRect(14, 41, 14, 3); c.fillStyle = '#E04A3A'; c.fillRect(26, 38, 2, 1); c.fillStyle = OUT; c.fillRect(17, 44, 1, 2); c.fillRect(23, 44, 1, 2);
    P5Px.drawSteam(c, 15, 36, tt);
    // 甜點玻璃櫃：提拉米蘇、芒果冰
    box(c, 64, 36, 32, 10, '#9CC8E0', '#E8F4FF'); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(66, 37, 1, 8);
    drawCake(c, 68, 40, 'tira'); drawCake(c, 75, 40, 'tira'); drawCake(c, 83, 41, 'mango'); drawCake(c, 89, 41, 'mango');
    P5Px.drawItem(c, 34, 43, 'coffee'); P5Px.drawItem(c, 52, 43, 'coffee');
    [14, 34].forEach(x => P5Px.drawStool(c, x, 63));
    // 吧台前兩人小桌（客人吃甜點）
    P5Px.drawCafeTable(c, tt, 118, 56, o.cg[0], o.cg[1], 'coffee', 'coffee'); drawCake(c, 124, 59, 'tira');
    if (t == null || (t >> 3) % 3 !== 1) P5Px.drawFoodBubble(c, 104, 26, 'coffee');
  }
  // ---- 餐飲段下半：休息沙發區（y 70～116，兩張雙人沙發＝4 席）----
  function drawSofa(c, x, y, w) { box(c, x, y, w, 8, '#2A5A5A', '#3E7A7A'); c.fillStyle = '#1E4040'; c.fillRect(x + (w >> 1), y + 2, 1, 6); c.fillStyle = '#D9A441'; c.fillRect(x + 3, y + 3, 3, 3); c.fillRect(x + w - 6, y + 3, 3, 3); }
  function drawSofaFront(c, x, y, w) { box(c, x, y + 9, w, 5, '#2E6464', '#4A8A8A'); c.fillStyle = '#1E4040'; c.fillRect(x, y + 13, w, 1); box(c, x - 3, y + 4, 3, 10, '#245050', '#3E7A7A'); box(c, x + w, y + 4, 3, 10, '#245050', '#3E7A7A'); }
  // lg：4 個座位，每個 null 或 { g: 長相, wait: 0～1（娛樂桌等位的耐心；休息中的回流客沒有）}
  function drawLounge(c, t, lg) {
    const tt = t == null ? null : t >> 1, sy = 78;
    box(c, 6, 74, 122, 38, '#3A5A58'); c.fillStyle = '#E8DCC0'; c.fillRect(8, 76, 118, 34); c.fillStyle = '#C8B890'; for (let i = 12; i < 124; i += 6) { c.fillRect(i, 78, 1, 1); c.fillRect(i + 3, 107, 1, 1); }
    [[10, 0], [70, 2]].forEach(([sx, gi]) => {
      drawSofa(c, sx, sy, 48);
      [0, 1].forEach(q => { const w = lg[gi + q]; if (w) Px.drawGuest(c, w.g, sx + 5 + q * 22, sy - 5, 'front', tt, 13); });
      drawSofaFront(c, sx, sy, 48);
      [0, 1].forEach(q => { const w = lg[gi + q]; if (w && w.wait != null) Px.drawPatience(c, sx + 6 + q * 22, sy - 10, w.wait); });   // 等位耐心條
      box(c, sx + 12, sy + 19, 24, 5, '#B07040', '#D08A48');
      if (lg[gi]) P5Px.drawItem(c, sx + 15, sy + 19, 'coffee');
      if (lg[gi + 1]) P5Px.drawItem(c, sx + 28, sy + 19, 'coffee');
    });
    box(c, 131, 72, 9, 6, '#FFE08A', '#FFF6C8'); c.fillStyle = OUT; c.fillRect(135, 78, 1, 30); box(c, 132, 107, 7, 2, '#3A2212');   // 立燈
    Px.drawPlant(c, 146, 96);
  }
  // ---- 撲克段後牆：籌碼兌換窗口（嵌在牆上，不佔走道；y 相對撲克段上緣）----
  function drawCashWin(c, tt) {
    const x = 26, w = 96, ch = CasinoPx.chipStack;
    box(c, x - 2, 3, w + 4, 28, '#3C2414'); c.fillStyle = PAL.brass; c.fillRect(x - 2, 3, w + 4, 1);
    box(c, x, 5, w, 17, '#22140C');
    const A = { h: '#6B3A1E', s: '#FFD3A8', c: '#F5EBD8', p: '#1E1A22', hair: 'bun' }, B = { h: '#141018', s: '#D48C5A', c: '#F5EBD8', p: '#1E1A22' };
    Px.drawRows(c, Px.styleRows(Px.DEALER_ROWS(false), A, false), x + 22, 6, A, 12);
    Px.drawRows(c, Px.styleRows(Px.DEALER_ROWS(false), B, false), x + 62, 6, B, 12);
    c.fillStyle = PAL.brass; for (let i = x + 2; i < x + w; i += 4) c.fillRect(i, 5, 1, 17); c.fillRect(x, 21, w, 1);
    c.fillStyle = PAL.brassHi; c.fillRect(x + 46, 5, 4, 17);   // 中間黃銅柱：兩個窗口
    box(c, x - 4, 22, w + 8, 4, '#B07040', '#D08A48'); box(c, x - 4, 26, w + 8, 5, PAL.chairWood);
    ch(c, x + 6, 25, '#E04A3A', 3); ch(c, x + 12, 25, '#FFC23D', 4); ch(c, x + 36, 25, '#3D7BE0', 2); ch(c, x + 56, 25, '#1E1A22', 4); ch(c, x + 84, 25, '#4CAF50', 3);
    box(c, x + 38, 0, 20, 4, '#1E1408'); c.fillStyle = '#FFC23D'; [[x + 42, 1], [x + 46, 2], [x + 50, 1], [x + 54, 2]].forEach(([a, b]) => c.fillRect(a, b, 2, 1));   // 招牌燈條
  }

  // ---- 左欄整條（不會動的部分：地板、牆、地毯；版面變了才重畫）----
  // o：{ H, AH（餐飲段高，0＝還沒擴建餐飲區）, BT（娛樂段上緣）, CB（娛樂段高）, HY（撲克段上緣）, vphase（畫成第幾期：施工中＝蓋好的樣子，圍板拆掉就露出來）}
  function drawWingBg(c, o) {
    const W = LW(), H = o.H;
    c.fillStyle = '#1A1410'; c.fillRect(0, 0, W, H);   // 空店面地（美術規範 17-7）
    if (o.vphase >= 1) {
      if (o.AH) { P5Px.drawTiles(c, 34, o.AH); Px.drawWall(c, W, { wallH: 34, shelfX: 900, artX: 128, lamps: [108, 160], arch: null }); }
      else Px.drawWall(c, W, { wallH: 34, shelfX: 900, artX: 128, lamps: [60, 130], arch: null });
      Px.drawCarpet(c, 0, o.BT, W, o.CB); c.fillStyle = 'rgba(10,6,4,.35)'; c.fillRect(0, o.BT + 5, W, 2);
      if (o.AH) Px.drawPartition(c, o.BT, 146, 19, W);
      if (o.vphase >= 2) {
        c.save(); c.translate(0, o.HY);
        Px.drawFloor(c, W, H - o.HY, 34); Px.drawWall(c, W, { wallH: 34, shelfX: 900, artX: 900, lamps: [10, 134], arch: null });
        c.save(); c.beginPath(); c.rect(146, -2, 19, 36); c.clip(); Px.drawCarpet(c, 146, -2, 19, 36); c.restore();
        [143, 165].forEach(x => box(c, x, -4, 3, 38, PAL.brass, PAL.brassHi));
        c.restore();
      }
    }
  }
  // ---- 左欄整條（每格畫）----
  // o：drawWingBg 的欄位＋{ prog（施工進度 0～1）, building（正在蓋第幾期，0＝沒有）, coffee, sofa（蓋好了沒）, lg（沙發 4 席）, cg（咖啡小桌兩位）, slots:[撲克段每格 cy] }
  function drawWing(c, t, o) {
    const W = LW(), H = o.H, tt = t == null ? null : t >> 1;
    if (o.vphase >= 1) {
      if (o.AH) {
        if (o.coffee) drawCoffeeBar(c, t, o); else dashRect(c, 6, 36, 96, 28, PAL.brassHi);
        if (o.sofa) drawLounge(c, t, o.lg); else dashRect(c, 6, 72, 122, 40, PAL.brassHi);
      }
      // 娛樂段：三公（上）、妞妞（下）── P13b：o.sg／o.nn＝桌子的畫面資料（沒給＝防塵布）
      [['sg', o.BT + 30], ['nn', o.BT + 102]].forEach(([g, yy]) => {
        const v = o[g];
        if (!v) { drawSmallLocked(c, 24, yy); return; }
        drawSmall(c, Object.assign({ game: g, x: 24, y: yy }, v), v.k, tt);
        if (o.hl === g) drawSmallHl(c, 24, yy);
      });
      if (o.vphase >= 2) {
        c.save(); c.translate(0, o.HY); drawCashWin(c, tt); c.restore();
        // P13c：第 1 格奧馬哈、第 2 格短牌（o.plo／o.sd＝畫面資料；null＝還不能開，蓋布）；第 3 格一直是上鎖
        o.slots.forEach((cy, i) => { const v = i === 0 ? o.plo : i === 1 ? o.sd : null; if (v) drawSpecial(c, Object.assign({ cx: LCX, cy }, v), tt); else drawSpecialLocked(c, LCX, cy); });
      }
    }
    // 施工圍板：一期前整條；一期後撲克段（施工中從左往右拆，後面露出蓋好的樣子）
    if (o.phase < 1) drawHoard(c, 0, 0, W, H, t, o.building === 1 ? o.prog : 0);
    else if (o.phase < 2) drawHoard(c, 0, o.HY, W, H - o.HY, t, o.building === 2 ? o.prog : 0);
    // 和主店接縫：每一段上緣一根黃銅柱（舊外牆打通）；剛蓋好時亮一下
    const segs = o.phase >= 1 ? [0, o.BT, o.HY] : [0];
    segs.forEach(yy => box(c, W - 3, yy, 3, yy === 0 ? 38 : 8, o.flash ? '#FFE08A' : PAL.brass, o.flash ? '#FFF6C8' : PAL.brassHi));
  }
  // 左欄的燈光（加在場景燈光層，座標是左欄自己的）
  function glows(o) {
    const out = [];
    if (o.vphase >= 1) {
      if (o.AH) out.push([30, 40, 30, o.coffee ? .25 : .1], [135, 74, 22, o.sofa ? .35 : .1]);
      out.push([LCX, o.BT + 50, 70, .12], [LCX, o.BT + 120, 70, .08]);
      if (o.vphase >= 2) out.push([10, o.HY + 10, 14, .25], [134, o.HY + 10, 14, .25], [74, o.HY + 16, 46, .35]);
    }
    return out;
  }

  return { LCX, SG_W, SG_H, AXING, drawSmall, handAt, courtCard, numCard, drawAxing, axingCanvas, drawHoard, drawCake, dashRect, dashStadium, drawSmallLocked, drawSpecialLocked, drawSpecial, drawPlaque, drawCoffeeBar, drawLounge, drawCashWin, drawWingBg, drawWing, glows };
})();
