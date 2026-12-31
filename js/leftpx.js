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

  // 撲克段還不能開的桌（灰虛線橢圓＋深色蓋布）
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

  // ---- 撲克段緊湊版面（美術規範 24-1，搬自設計稿 mockup-left2 的 Left2Px）----
  const R = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  // 地毯：每格 86 高（＝桌距）、上下緊接；edge 邊、rug 底、inner 內線、dot 點
  const RUG_H = 86;
  const RUGS = {   // 照桌的種類（2 號桌和 1 號同色）
    plo: { edge: '#3A74B0', rug: '#17324E', inner: '#0F2238', dot: '#8FC8FF' },
    sd:  { edge: '#7A5AB0', rug: '#33214F', inner: '#22143A', dot: '#D8C0FF' },
    svip: { edge: '#D98A1E', rug: '#1A0F0C', inner: '#8A5A16', dot: '#FFD66B' },   // P13i 天字號：黑金
  };
  function drawRugSeg(c, kind, cy, first, last) {
    const K = RUGS[kind], y0 = cy - 43, x0 = 5, w = 158;
    R(c, x0, y0, w, RUG_H, OUT); R(c, x0 + 1, y0, w - 2, RUG_H, K.edge); R(c, x0 + 3, y0, w - 6, RUG_H, K.rug);
    R(c, x0 + 7, y0 + 18, w - 14, 1, K.inner); R(c, x0 + 7, y0 + RUG_H - 9, w - 14, 1, K.inner);
    R(c, x0 + 7, y0 + 18, 1, RUG_H - 27, K.inner); R(c, x0 + w - 8, y0 + 18, 1, RUG_H - 27, K.inner);
    for (let x = x0 + 12; x < x0 + w - 8; x += 8) { R(c, x, y0 + 14, 1, 1, K.dot); R(c, x + 4, y0 + RUG_H - 5, 1, 1, K.dot); }
    if (kind === 'svip') {   // P13i 天字號：雙金邊＋四角回紋＋雲紋點（設計稿 Left2Px.drawRugSeg）
      R(c, x0 + 1, y0 + 4, 1, RUG_H - 8, '#FFD66B'); R(c, x0 + w - 2, y0 + 4, 1, RUG_H - 8, '#FFD66B');
      for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { const x = x0 + 14 + i * 16 + (j % 2) * 8, y = y0 + 22 + j * 14; if (x > x0 + w - 14) continue; R(c, x, y, 5, 1, '#4A2E12'); R(c, x + 1, y - 1, 3, 1, '#4A2E12'); R(c, x + 4, y + 1, 3, 1, '#4A2E12'); }
      [[x0 + 5, y0 + 12, 1, 1], [x0 + w - 6, y0 + 12, -1, 1], [x0 + 5, y0 + RUG_H - 4, 1, -1], [x0 + w - 6, y0 + RUG_H - 4, -1, -1]].forEach(([x, y, sx, sy]) => {
        for (let q = 0; q < 7; q++) { R(c, x + sx * q, y, 1, 1, '#FFC23D'); R(c, x, y + sy * q, 1, 1, '#FFC23D'); }
        for (let q = 2; q < 5; q++) { R(c, x + sx * q, y + sy * 2, 1, 1, '#FFC23D'); R(c, x + sx * 2, y + sy * q, 1, 1, '#FFC23D'); }
      });
    }
    if (first) { R(c, x0, y0, w, 1, OUT); R(c, x0 + 1, y0 + 1, w - 2, 2, K.edge); }
    else { R(c, x0, y0 - 1, w, 3, OUT); R(c, x0 + 1, y0, w - 2, 1, PAL.brass); for (let x = x0 + 6; x < x0 + w - 4; x += 12) R(c, x, y0, 2, 1, PAL.brassHi); }   // 接縫：黃銅壓條
    if (last) { R(c, x0 + 1, y0 + RUG_H - 2, w - 2, 2, K.edge); R(c, x0, y0 + RUG_H, w, 1, OUT); }
  }
  // 6 人桌兩個下角的小邊几：左茶杯、右籌碼
  function drawSideTable(c, x, y, kind) {
    R(c, x + 3, y + 5, 2, 5, OUT); R(c, x + 1, y + 10, 6, 1, OUT); box(c, x, y + 2, 8, 3, '#B07040', '#D08A48');
    if (kind === 'chips') { CasinoPx.chipStack(c, x + 1, y + 1, '#8A4AD0', 3); CasinoPx.chipStack(c, x + 5, y + 1, '#FFC23D', 2); }
    else { box(c, x + 1, y - 1, 2, 3, PAL.cup); R(c, x + 1, y - 1, 2, 1, PAL.tea); box(c, x + 5, y, 2, 2, '#F08A2E'); }
  }
  // 店外街區（美術規範 24-1）：由上往下一條街看下去，每段只出現一次；y＝後巷路面的下緣，畫面到哪裡就切到哪裡，最後的河可以一直接下去
  // 視角同後巷：先看到屋頂、下面才是牆面。顏色壓暗，窗燈只用暗琥珀，不搶桌子
  const NIGHT = { lit: '#8A6236', litHi: '#A87C46', off: '#1A1822', walk: '#2C2B36', walkHi: '#36353F', line: '#4A4636' };
  // 一棟房子：屋頂 rh 高＋牆面 fh 高；win＝每扇窗 1 亮 0 暗
  function drawBlock(c, x, y, w, rh, fh, roof, wall, win) {
    R(c, x, y, w, rh + fh, OUT);
    R(c, x + 1, y + 1, w - 2, rh - 1, roof[1]); R(c, x + 3, y + 3, w - 6, rh - 5, roof[0]);   // 女兒牆＋屋面
    R(c, x + 1, y + rh + 1, w - 2, fh - 2, wall[0]); R(c, x + 1, y + rh + 1, w - 2, 1, wall[1]);
    const n = win.length, gap = (w - n * 6) / (n + 1);
    [...win].forEach((v, i) => { const wx = Math.round(x + gap + i * (6 + gap)), wy = y + rh + 5; R(c, wx - 1, wy - 1, 8, 8, OUT); R(c, wx, wy, 6, 6, v === '1' ? NIGHT.lit : NIGHT.off); if (v === '1') R(c, wx, wy, 6, 1, NIGHT.litHi); R(c, wx + 3, wy, 1, 6, OUT); });
  }
  function drawTree(c, x, y, r) {   // 俯視樹冠；r＝半徑
    const disc = (cx, cy, q, col) => { for (let j = -q; j <= q; j++) { const h = Math.round(Math.sqrt(q * q + q * .6 - j * j)); R(c, cx - h, cy + j, h * 2 + 1, 1, col); } };
    disc(x + 1, y + 2, r, '#10131A'); disc(x, y, r, OUT); disc(x, y, r - 1, '#1F3329'); disc(x - 1, y - 1, Math.max(1, r - 3), '#294236');
    R(c, x - 2, y - r + 3, 2, 1, '#36543F'); R(c, x + 2, y + 1, 2, 1, '#182820');
  }
  function drawCarTop(c, x, y, col, hi) {   // 直停的小車（俯視，車頭朝上）
    R(c, x + 1, y + 2, 13, 22, '#0E0F15'); R(c, x + 1, y, 10, 22, OUT); R(c, x, y + 2, 12, 18, OUT); R(c, x + 1, y + 1, 10, 20, col); R(c, x + 2, y + 1, 8, 1, hi);
    R(c, x + 2, y + 6, 8, 3, '#2A3648'); R(c, x + 2, y + 9, 8, 6, hi); R(c, x + 3, y + 16, 6, 2, '#222C3A');
  }
  function drawLampPool(c, x, y) {   // 路燈＋地上一圈淡光（畫死的，不進燈光層）
    [[15, 5], [11, 4], [6, 2]].forEach(([a, b]) => { c.fillStyle = 'rgba(200,144,74,.09)'; for (let j = -b; j <= b; j++) { const h = Math.round(a * Math.sqrt(1 - j * j / ((b + .5) * (b + .5)))); c.fillRect(x - h, y + j, h * 2 + 1, 1); } });
    R(c, x - 1, y - 14, 3, 15, OUT); R(c, x, y - 13, 1, 13, '#565A66'); box(c, x - 2, y - 16, 5, 2, '#B08A50', '#D0A868');
  }
  function drawStreet(c, y, W, H) {
    const at = (a, h) => y + a < H && h > 0;
    // 1. 唯一的一條馬路（0～46）：人行道、斑馬線、中線、對街行道樹
    R(c, 0, y, W, 6, NIGHT.walk); R(c, 0, y, W, 1, NIGHT.walkHi); for (let i = 9; i < W; i += 14) R(c, i, y + 1, 1, 4, '#22212B'); R(c, 0, y + 6, W, 1, OUT);
    R(c, 0, y + 7, W, 32, '#171820'); for (let i = 0; i < 26; i++) R(c, (i * 47) % W, y + 9 + (i * 17) % 28, 3, 1, i % 2 ? '#1E2029' : '#12131A');
    for (let i = 4; i < W; i += 22) if (i < 100 || i > 128) R(c, i, y + 22, 10, 1, NIGHT.line);
    for (let j = 9; j < 37; j += 5) R(c, 106, y + j, 20, 2, '#3A3B44');
    box(c, 52, y + 27, 6, 4, '#22242E'); R(c, 53, y + 29, 4, 1, '#14151C');
    R(c, 0, y + 39, W, 1, OUT); R(c, 0, y + 40, W, 9, NIGHT.walk); R(c, 0, y + 40, W, 1, NIGHT.walkHi); for (let i = 3; i < W; i += 14) R(c, i, y + 41, 1, 8, '#22212B');
    // 2. 對街一排樓（49～121）：天台水塔、曬衣天台、斜瓦小樓
    if (at(49, 1)) {
      const b = y + 49;
      drawBlock(c, -2, b, 58, 48, 24, ['#24202C', '#383242'], ['#352A32', '#4A3C44'], '0110');
      box(c, 9, b + 9, 16, 5, '#5A463C', '#705848'); box(c, 9, b + 15, 16, 12, '#46362F'); R(c, 9, b + 19, 16, 1, '#2C221E'); R(c, 14, b + 15, 1, 12, '#382B26'); R(c, 20, b + 15, 1, 12, '#382B26'); [10, 22].forEach(x => R(c, x, b + 28, 2, 6, OUT));   // 水塔
      box(c, 34, b + 27, 14, 10, '#3E3C4A', '#504E5E'); R(c, 37, b + 30, 5, 5, '#22202C'); R(c, 36, b + 10, 8, 1, '#302A3A'); R(c, 14, b + 40, 12, 1, '#302A3A');
      drawBlock(c, 55, b + 5, 50, 40, 27, ['#1E2630', '#303C48'], ['#28303A', '#3A4652'], '100');
      R(c, 61, b + 13, 1, 12, '#5A5A64'); R(c, 97, b + 13, 1, 12, '#5A5A64'); R(c, 61, b + 14, 37, 1, '#44464F'); [['#5E4048', 65, 6], ['#4C5668', 73, 8], ['#5E5648', 81, 5], ['#3E5650', 88, 7]].forEach(([k, x, h]) => R(c, x, b + 15, 6, h, k));   // 曬衣繩
      box(c, 64, b + 30, 13, 7, '#6E5030', '#8A6640'); R(c, 70, b + 30, 1, 7, OUT); R(c, 84, b + 31, 10, 1, '#28323E'); // 天窗
      const g = b - 1; R(c, 104, g, 66, 73, OUT); for (let j = 0; j < 44; j += 4) { R(c, 105, g + 1 + j, 64, 3, j < 20 ? '#3C2A2C' : '#4A3230'); for (let i = 105 + (j / 4 % 2) * 3; i < W; i += 6) R(c, i, g + 1 + j, 1, 3, j < 20 ? '#2E2022' : '#382626'); } R(c, 104, g + 21, 64, 1, '#644440');   // 斜瓦、屋脊
      box(c, 148, g + 7, 9, 10, '#52403C', '#6A544C'); R(c, 150, g + 9, 5, 4, OUT);
      R(c, 107, g + 46, 61, 26, '#302A34'); R(c, 107, g + 46, 61, 1, '#443C48'); [[112, 1], [126, 0], [154, 1]].forEach(([x, v]) => { box(c, x, g + 51, 7, 8, v ? NIGHT.lit : NIGHT.off, v ? NIGHT.litHi : null); R(c, x + 3, g + 51, 1, 8, OUT); }); box(c, 140, g + 54, 8, 17, '#3E2E2A', '#54403A');
    }
    // 3. 小公園（121～203）：草地、彎步道、水池、長椅
    if (at(121, 1)) {
      const b = y + 121; R(c, 0, b, W, 82, '#18231F'); R(c, 0, b, W, 5, NIGHT.walk); R(c, 0, b + 5, W, 1, OUT);
      for (let i = 0; i < 44; i++) R(c, (i * 61) % W, b + 8 + (i * 23) % 72, 2, 1, i % 3 ? '#20302A' : '#121B18');
      for (let j = 6; j < 82; j++) { const x = Math.round(82 + Math.sin(j / 15) * 15); R(c, x - 1, b + j, 15, 1, '#14191B'); R(c, x, b + j, 13, 1, '#35323A'); if (j % 6 === 0) R(c, x + (j * 5) % 10, b + j, 3, 1, '#403D45'); }
      [[18, 126, 32], [23, 121, 42], [26, 118, 48], [27, 117, 50], [27, 117, 50], [26, 118, 48], [23, 121, 42], [17, 127, 30]].forEach(([, x, w], j) => { R(c, x - 1, b + 28 + j * 3, w + 2, 3, '#3C3B46'); R(c, x + 1, b + 28 + j * 3, w - 2, 3, '#1B2A3C'); });   // 水池
      R(c, 128, b + 33, 12, 1, '#2C4058'); R(c, 144, b + 38, 14, 1, '#2C4058'); R(c, 126, b + 44, 9, 1, '#2C4058'); R(c, 150, b + 45, 5, 2, '#2C4A3A'); R(c, 137, b + 41, 4, 2, '#2C4A3A');
      drawLampPool(c, 71, b + 40);
      box(c, 48, b + 36, 16, 3, '#5A4030', '#72543C'); R(c, 49, b + 40, 2, 2, OUT); R(c, 61, b + 40, 2, 2, OUT);
      [[15, 21, 10], [38, 17, 7], [13, 47, 8], [33, 63, 10], [9, 70, 7], [58, 66, 6], [122, 16, 7], [148, 17, 9], [116, 68, 8], [139, 66, 6], [158, 65, 9]].forEach(t => drawTree(c, t[0], b + t[1], t[2]));
    }
    // 4. 第二排（203～279）：鋸齒屋頂舊倉庫、頂樓菜園
    if (at(203, 1)) {
      const b = y + 203; R(c, 0, b, W, 76, OUT);
      R(c, 0, b + 1, 99, 50, '#2A2C36'); for (let i = 0; i < 6; i++) { const x = i * 17 - 3; R(c, x, b + 3, 10, 46, '#333642'); R(c, x + 10, b + 3, 4, 46, i === 2 || i === 4 ? '#5E4A34' : '#202A38'); for (let j = 10; j < 46; j += 9) R(c, x + 10, b + 3 + j, 4, 1, OUT); R(c, x + 14, b + 3, 1, 46, OUT); R(c, x, b + 3, 1, 46, '#454958'); }
      R(c, 0, b + 52, 99, 23, '#33282A'); R(c, 0, b + 52, 99, 1, '#483A3A'); for (let j = 4; j < 22; j += 4) R(c, 0, b + 52 + j, 99, 1, '#292022');
      box(c, 10, b + 58, 26, 16, '#3C424C', '#4C5460'); for (let j = 3; j < 16; j += 3) R(c, 10, b + 58 + j, 26, 1, '#2C313A'); box(c, 48, b + 60, 9, 14, '#3E2E2A', '#54403A'); box(c, 68, b + 58, 20, 6, NIGHT.off); [73, 78, 83].forEach(x => R(c, x, b + 58, 1, 6, OUT)); R(c, 51, b + 55, 4, 2, '#B08A50');
      drawBlock(c, 100, b, 70, 51, 25, ['#2A2428', '#40363A'], ['#2C2E3A', '#404250'], '01011');
      [[107, 8], [107, 21], [107, 34]].forEach(([x, j], n) => { box(c, x, b + j, 26, 7, '#3A2A20', '#4C3828'); for (let i = 2; i < 25; i += 4) R(c, x + i, b + j + 2 + (i / 2 % 2), 2, 3, n === 1 ? '#4A4030' : '#2C4636'); });   // 菜圃
      box(c, 142, b + 9, 18, 14, '#2A3E40', '#3E5656'); R(c, 148, b + 9, 1, 14, '#3E5656'); R(c, 154, b + 9, 1, 14, '#3E5656'); box(c, 144, b + 31, 12, 11, '#3E3C4A', '#504E5E'); R(c, 147, b + 34, 6, 5, OUT);
    }
    // 5. 停車場（279～351）：車格、幾台沒有牌子的小車、收費亭
    if (at(279, 1)) {
      const b = y + 279; R(c, 0, b, W, 72, '#1D1E27'); R(c, 0, b, W, 5, NIGHT.walk); R(c, 0, b + 5, W, 1, OUT); for (let i = 0; i < 26; i++) R(c, (i * 43) % W, b + 9 + (i * 31) % 60, 3, 1, i % 2 ? '#24262F' : '#171820');
      for (let i = 0; i < 8; i++) R(c, 8 + i * 18, b + 8, 1, 26, '#3E3F48'); R(c, 8, b + 8, 127, 1, '#3E3F48');
      [[0, '#4A3436', '#5E4446'], [1, '#34404E', '#445262'], [3, '#46464E', '#5A5A62'], [6, '#34463E', '#46584E']].forEach(([i, k, h]) => drawCarTop(c, 11 + i * 18, b + 11, k, h));
      box(c, 145, b + 13, 16, 9, '#4C3C34', '#64504A'); box(c, 145, b + 23, 16, 10, '#3A3038'); box(c, 148, b + 25, 9, 5, NIGHT.lit, NIGHT.litHi); R(c, 118, b + 40, 28, 2, OUT); for (let i = 118; i < 145; i += 6) R(c, i, b + 40, 3, 1, '#6A4440');
      drawLampPool(c, 80, b + 58);
      R(c, 0, b + 64, W, 1, OUT); R(c, 0, b + 65, W, 7, '#1F3329'); for (let i = 0; i < W; i += 7) { R(c, i, b + 65, 4, 2, '#294236'); R(c, i + 5, b + 68, 1, 3, '#182820'); }   // 樹籬
    }
    // 6. 河堤＋河（351 以下）：步道、欄杆、小碼頭；河面往下接多長都可以
    if (at(351, 1)) {
      const b = y + 351; R(c, 0, b, W, 28, '#2A2832'); for (let j = 0; j < 28; j += 7) { R(c, 0, b + j, W, 1, '#211F28'); for (let i = (j / 7 % 2) * 9; i < W; i += 18) R(c, i, b + j, 1, 7, '#211F28'); }
      [[20, 11, 8], [146, 12, 9]].forEach(t => drawTree(c, t[0], b + t[1], t[2])); drawLampPool(c, 104, b + 19); box(c, 58, b + 9, 18, 3, '#5A4030', '#72543C'); R(c, 60, b + 13, 2, 2, OUT); R(c, 73, b + 13, 2, 2, OUT);
      R(c, 0, b + 28, W, 7, '#1E1D26'); R(c, 0, b + 34, W, 1, OUT); R(c, 0, b + 24, W, 1, '#50505C'); for (let i = 2; i < W; i += 10) R(c, i, b + 24, 1, 5, '#50505C');
      const q = b + 35; R(c, 0, q, W, Math.max(0, H - q), '#152030');
      for (let j = 3, n = 0; q + j < H; j += 5, n++) for (let k = 0; k < 4; k++) R(c, (n * 67 + k * 43 + (n * n * 7) % 31) % W, q + j + k % 2, 6 + (n * 5 + k * 3) % 9, 1, (n + k) % 3 ? '#1D2C40' : '#24364C');
      for (let j = 2; j < 34; j += 4) R(c, 101 + (j * 3) % 5, q + j, 7 - (j >> 3), 1, '#5E4A34');   // 路燈倒影
      box(c, 30, q - 9, 12, 40, '#46362F', '#5A463C'); for (let j = -5; j < 31; j += 4) R(c, 30, q + j, 12, 1, '#2C221E'); [29, 42].forEach(x => R(c, x, q + 27, 2, 7, OUT));   // 小碼頭
      R(c, 47, q + 7, 13, 22, OUT); R(c, 49, q + 4, 9, 27, OUT); R(c, 48, q + 8, 11, 20, '#54403A'); R(c, 50, q + 5, 7, 25, '#54403A'); R(c, 50, q + 9, 7, 18, '#2C2426'); R(c, 49, q + 13, 9, 2, '#6A544C'); R(c, 49, q + 21, 9, 2, '#6A544C'); R(c, 43, q + 10, 5, 1, '#6A6050');   // 小船
    }
  }
  // 底牆＋店外夜晚後巷：y＝牆頂（最後一格 cy＋47），畫到 H。這裡只畫不會動的（存進 wingBg），會動的在 drawBackAnim
  const WALL_TOP = 47;
  const wallY = o => o.slots.length ? o.slots[o.slots.length - 1].cy + WALL_TOP : null;
  function drawBack(c, y, W, H) {
    if (y >= H) return;
    c.save(); c.beginPath(); c.rect(0, y - 2, W, H - y + 2); c.clip();
    // 牆頂（店內看到的切面）
    R(c, 0, y - 1, W, 8, OUT); R(c, 0, y, W, 5, PAL.wall); R(c, 0, y, W, 1, PAL.trim); R(c, 0, y + 5, W, 1, PAL.brass);
    // 外牆磚面（夜色）
    const fy = y + 7; R(c, 0, fy, W, 34, '#3A2A2E');
    for (let j = 0; j < 34; j += 4) { R(c, 0, fy + j, W, 1, '#2A1C22'); for (let i = (j / 4 % 2) * 4; i < W; i += 8) R(c, i, fy + j, 1, 4, '#2A1C22'); }
    for (let i = 0; i < 22; i++) R(c, (i * 37) % W, fy + 1 + ((i * 5) % 8) * 4, 6, 2, '#4A383C');
    // 透光窗（看得到店裡是亮的）
    [[14, 22], [130, 22]].forEach(([x, w]) => { box(c, x, fy + 6, w, 13, '#C88A3A', '#FFD77A'); R(c, x + 1, fy + 8, w - 2, 5, '#E8A84A'); R(c, x + (w >> 1), fy + 6, 1, 13, OUT); R(c, x - 2, fy + 20, w + 4, 2, '#5A4448'); });
    // 後門＋雨棚＋門燈
    box(c, 76, fy + 9, 18, 25, '#4A3A30', '#6A5040'); R(c, 79, fy + 12, 12, 8, '#3A2C24'); R(c, 79, fy + 23, 12, 8, '#3A2C24'); R(c, 90, fy + 21, 2, 2, PAL.brassHi);
    box(c, 72, fy + 3, 26, 4, '#7A2626', '#B5452E'); for (let i = 74; i < 98; i += 6) R(c, i, fy + 4, 3, 3, '#E8CFA6');
    box(c, 102, fy + 9, 4, 5, '#FFE08A', '#FFF6C8'); R(c, 101, fy + 8, 6, 1, OUT);
    // 冷氣機、水管
    box(c, 44, fy + 13, 16, 11, '#8A8E98', '#B8BCC4'); R(c, 47, fy + 15, 7, 7, '#4A4E58');
    R(c, 116, fy, 3, 34, OUT); R(c, 117, fy, 1, 34, '#7A6A6A'); R(c, 113, fy + 32, 5, 2, OUT);
    // 巷子路面
    const gy = fy + 34; R(c, 0, gy, W, H - gy, '#1C1E28'); R(c, 0, gy, W, 1, OUT); R(c, 0, gy + 1, W, 4, '#3A3C48'); R(c, 0, gy + 5, W, 1, OUT);
    for (let i = 0; i < 40; i++) R(c, (i * 53) % W, gy + 8 + (i * 29) % 52, 2, 1, i % 3 ? '#262936' : '#14161E');
    // 水窪映著門燈
    R(c, 88, gy + 14, 26, 1, '#3A4058'); R(c, 84, gy + 15, 34, 3, '#2E3448'); R(c, 90, gy + 16, 14, 1, '#C8904A'); R(c, 88, gy + 18, 26, 1, '#262C3C');
    // 送貨小卡車（沒有任何牌子）
    const tx = 8, ty = gy + 13; R(c, tx + 2, ty + 25, 62, 3, 'rgba(0,0,0,.5)');
    box(c, tx + 18, ty, 44, 20, '#8A94A8', '#B0BACC'); R(c, tx + 18, ty + 14, 44, 2, '#D98A1E'); for (let i = tx + 24; i < tx + 60; i += 8) R(c, i, ty + 2, 1, 11, '#76809A');
    box(c, tx + 2, ty + 6, 16, 14, '#C86A3A', '#E08A5A'); box(c, tx + 4, ty + 8, 7, 5, '#BFE0F5', '#E8F4FF'); R(c, tx + 1, ty + 16, 2, 3, '#FFE08A');
    [tx + 8, tx + 48].forEach(x => { box(c, x, ty + 19, 7, 6, '#1E1A22'); R(c, x + 2, ty + 21, 3, 2, '#8A8E98'); });
    // 木箱、垃圾桶、貓
    box(c, 124, gy + 9, 11, 10, '#9C6534', '#C08A50'); R(c, 124, gy + 13, 11, 1, '#5E3820'); R(c, 129, gy + 9, 1, 10, '#5E3820');
    box(c, 140, gy + 8, 9, 12, '#3E5A4A', '#5A7A66'); box(c, 139, gy + 6, 11, 2, '#5A7A66');
    R(c, 125, gy + 1, 9, 7, OUT); R(c, 126, gy + 3, 7, 5, '#C88A50'); R(c, 126, gy + 1, 2, 2, '#C88A50'); R(c, 130, gy + 1, 2, 2, '#C88A50'); R(c, 127, gy + 4, 1, 1, '#FFE08A'); R(c, 130, gy + 4, 1, 1, '#FFE08A');
    // 路燈
    R(c, 153, gy + 2, 3, 46, OUT); R(c, 154, gy + 2, 1, 46, '#6A6E78'); box(c, 148, gy, 10, 3, '#FFE08A', '#FFF6C8'); box(c, 151, gy + 47, 7, 3, '#4A4E58');
    drawStreet(c, gy + 62, W, H);   // 後巷再往下的街區
    c.restore();
  }
  // 後巷會動的：冷氣扇、貓尾巴（tt＝null 時停住）
  function drawBackAnim(c, y, tt) {
    const fy = y + 7, gy = fy + 34;
    R(c, 48 + ((tt || 0) % 2) * 2, fy + 16, 2, 5, '#6A6E78');
    R(c, 134, gy + (((tt || 0) >> 3) % 2 ? 1 : 3), 1, 5, '#C88A50');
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
  // lg：4 個座位，每個 null 或 { g: 長相, wait: 0～1（娛樂桌等位的耐心；休息中的回流客沒有）, draw: 有的話改用這個畫他（正在摸店貓）}
  function drawLounge(c, t, lg) {
    const tt = t == null ? null : t >> 1, sy = 78;
    box(c, 6, 74, 122, 38, '#3A5A58'); c.fillStyle = '#E8DCC0'; c.fillRect(8, 76, 118, 34); c.fillStyle = '#C8B890'; for (let i = 12; i < 124; i += 6) { c.fillRect(i, 78, 1, 1); c.fillRect(i + 3, 107, 1, 1); }
    [[10, 0], [70, 2]].forEach(([sx, gi]) => {
      drawSofa(c, sx, sy, 48);
      [0, 1].forEach(q => { const w = lg[gi + q]; if (w && w.draw) w.draw(c); else if (w) Px.drawGuest(c, w.g, sx + 5 + q * 22, sy - 5, 'front', tt, 13); });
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
        o.slots.forEach((s, i) => drawRugSeg(c, s.kind, s.cy, i === 0, i === o.slots.length - 1));
        const wy = wallY(o); if (wy != null) drawBack(c, wy, W, H);
      }
    }
  }
  // ---- 左欄整條（每格畫）----
  // o：drawWingBg 的欄位＋{ prog（施工進度 0～1）, building（正在蓋第幾期，0＝沒有）, coffee, sofa（蓋好了沒）, lg（沙發 4 席）, cg（咖啡小桌兩位）}；撲克段 o.slots＝[{ k, kind, cy, v }]（由上往下，見 Left.column()）
  function drawWing(c, t, o) {
    const W = LW(), H = o.H, tt = t == null ? null : t >> 1;
    const seen = o.seen || (() => true);   // P13k 只畫鏡頭附近的（js/scene.js 給；參觀別人的店沒給＝全畫）
    if (o.vphase >= 1) {
      if (o.AH && seen(-20, o.AH + 20)) {
        if (o.coffee) drawCoffeeBar(c, t, o); else dashRect(c, 6, 36, 96, 28, PAL.brassHi);
        if (o.sofa) drawLounge(c, t, o.lg); else dashRect(c, 6, 72, 122, 40, PAL.brassHi);
      }
      // 娛樂段：三公（上）、妞妞（下）── P13b：o.sg／o.nn＝桌子的畫面資料（沒給＝防塵布）
      [['sg', o.BT + 30], ['nn', o.BT + 102]].forEach(([g, yy]) => {
        const v = o[g];
        if (!seen(yy - 50, yy + 80)) return;
        if (!v) { drawSmallLocked(c, 24, yy); return; }
        drawSmall(c, Object.assign({ game: g, x: 24, y: yy }, v), v.k, tt);
        if (o.hl === g) drawSmallHl(c, 24, yy);
      });
      if (o.vphase >= 2) {
        if (seen(o.HY - 20, o.HY + 50)) { c.save(); c.translate(0, o.HY); drawCashWin(c, tt); c.restore(); }
        const wy = wallY(o); if (wy != null) drawBackAnim(c, wy, tt);
        o.slots.forEach(({ kind, cy, v }) => {
          if (!seen(cy - 130, cy + 100)) return;   // 天字號的大底池演出最高（上 120、下 90）
          if (kind === 'svip') {   // P13i 天字號桌（js/svippx.js）：桌子 → 大底池演出 → 小葵的攝影機
            if (typeof SvipPx === 'undefined') return;
            SvipPx.drawSvip(c, Object.assign({ cy, state: 'lock' }, v || {}), tt);
            if (v && v.fx) SvipPx.drawPotFx(c, cy, v.fx, v.k || 0, tt, v.win);
            if (v && v.cam) SvipPx.drawCam(c, 112, cy + 29, tt);
            return;
          }
          if (!v) { drawSpecialLocked(c, LCX, cy); return; }   // 還不能開：蓋布
          drawSpecial(c, Object.assign({ cx: LCX, cy }, v), tt);
          if (v.seatSet && v.seatSet.length === 6) { drawSideTable(c, 9, cy + 24, 'tea'); drawSideTable(c, 151, cy + 24, 'chips'); }
        });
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
      if (o.phase >= 2) {   // 桌燈（開著的亮、鎖著或空位暗）、後門燈、路燈、窗戶
        o.slots.forEach(({ kind, cy, v }) => out.push(kind === 'svip' ? [LCX, cy - 4, 82, v && ['gather', 'run', 'end'].includes(v.state) ? .42 : .14] : [LCX, cy - 4, 78, v && v.state !== 'empty' ? .32 : .1]));
        const wy = wallY(o); if (wy != null) out.push([104, wy + 18, 30, .5], [153, wy + 43, 34, .5], [25, wy + 18, 18, .3], [141, wy + 18, 18, .3]);
      }
    }
    return out;
  }

  return { LCX, SG_W, SG_H, AXING, drawSmall, handAt, courtCard, numCard, drawAxing, axingCanvas, drawHoard, drawCake, dashRect, dashStadium, drawSmallLocked, drawSpecialLocked, drawSpecial, drawPlaque, drawCoffeeBar, drawLounge, drawCashWin, drawWingBg, drawWing, glows };
})();
