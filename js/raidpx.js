// P12 踢館的像素圖：保全「石頭」（12×16）、盾牌、保險箱小圖示
// 點陣照設計稿 design/mockup-raid.html 的 guardRows／GUARD_PAL／ICON（美術規範 16-7、16-8）
const RaidPx = (() => {
  const O = '#160D08';
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // 保全石頭：平頭黑髮、黑 T、右耳耳麥＋捲線、雙手交叉；Lv4 起加墨鏡、Lv7 加胸口金徽章
  function guardRows(lv) {
    const r = [
      '..oooooooo..',
      '..ohhhhhho..',
      '..ohhhhhho..',
      '..osssssso..',
      lv >= 4 ? '..obbwbbbof.' : '..osessesof.',
      '..ossssssof',
      '..osmmmsso.f',
      '...osssso.f.',
      '.occcccccco.',
      'occcccccccco',
      'osssssssssso',
      'occsssssscco',
      'occcccccccco',
      '.oppppppppo.',
      '.opppoopppo.',
      'okkko..okkko'];
    r[5] = '..osssssso.f';
    if (lv >= 7) r[9] = 'occggcccccco';
    return r;
  }
  const GUARD_PAL = { o: O, h: '#141018', s: '#D48C5A', e: O, m: '#6A2A1A', b: '#0E0C10', w: '#6A7080', f: '#5A5A60', c: '#1E1A22', g: '#FFC23D', p: '#2A2A30', k: O };
  // 畫保全：x,y＝左上角；s＝放大倍數；opt.turn＝頭往旁邊偏幾格（轉頭，-1／0／1）、opt.rows＝只畫前幾列
  function drawGuard(g, lv, x, y, s, opt) {
    s = s || 1; opt = opt || {};
    const rows = guardRows(lv), n = opt.rows || rows.length;
    for (let yy = 0; yy < n; yy++) {
      const dx = opt.turn && yy <= 7 ? opt.turn : 0;
      const row = rows[yy];
      for (let xx = 0; xx < 12; xx++) {
        const ch = row[xx];
        if (!ch || ch === '.') continue;
        const col = GUARD_PAL[ch];
        if (col) R(g, x + (xx + dx) * s, y + yy * s, s, s, col);
      }
    }
    if (lv >= 7 && n > 9) R(g, x + 3 * s, y + 9 * s, s, s, '#FFE08A');   // 徽章左上亮點
  }
  // 盾牌 8×9（防守青）
  function shield(g) {
    R(g, 0, 0, 8, 6, O); R(g, 1, 6, 6, 1, O); R(g, 2, 7, 4, 1, O); R(g, 3, 8, 2, 1, O);
    R(g, 1, 1, 6, 5, '#46C2B4'); R(g, 2, 6, 4, 1, '#46C2B4'); R(g, 3, 7, 2, 1, '#1E5650'); R(g, 1, 1, 6, 1, '#A8F0E4'); R(g, 1, 1, 1, 4, '#A8F0E4'); R(g, 6, 2, 1, 4, '#1E5650'); R(g, 2, 6, 4, 1, '#2E8E84');
    R(g, 3, 2, 2, 4, '#D9A441'); R(g, 3, 2, 1, 1, '#FFD77A');
  }
  // 保險箱 10×10
  function safe(g) {
    R(g, 0, 0, 10, 10, O); R(g, 1, 1, 8, 8, '#6A7080'); R(g, 1, 1, 8, 1, '#9AA0B0'); R(g, 2, 2, 6, 6, '#4A5060'); R(g, 4, 4, 2, 2, '#FFC23D'); R(g, 8, 3, 1, 4, '#D9A441'); R(g, 1, 9, 2, 1, O); R(g, 7, 9, 2, 1, O);
  }

  // ================= P12b\uFF1A\u8CED\u5BA2\u3001\u5C0F\u5716\u793A\u3001\u904E\u5834\uFF08\u8A2D\u8A08\u7A3F SPR\uFF0FICON\uFF0FdrawRaidCut\uFF09=================
  const SPR = {
    street: { pal: { o: O, h: '#2A1A12', c: '#3E6E8E', d: '#2A4E68', s: '#F0B080', e: O, m: '#8A3A2A', x: '#C08A60', y: '#E8D8A8', w: '#F0ECE4', p: '#2E4A78', k: '#F0ECE4' }, rows: [
      '..oooooooo..', '.occcccccco.', '.ochhhhhhco.', '.ochsssshco.', '.ocsessesco.', '.ocssssssco.', '.ocsxmmxyyy.', '.occsssscco.',
      '.occcwwccco.', 'occccwwcccco', 'occccwwcccco', 'oscddddddcso', 'osccccccccso', '.oppppppppo.', '.opppoopppo.', 'okkko..okkko'] },
    pro: { pal: { o: O, h: '#141018', s: '#FFD3A8', b: '#1A1D26', w: '#9AA8C0', m: '#8A3A2A', c: '#2A2E3A', d: '#1A1D26', t: '#6A1E2E', p: '#1E2030', k: O }, rows: [
      '...oooooo...', '..ohhhhhho..', '..ohhhhhhho.', '..ohssssho..', '..owbbwbbo..', '..osssssso..', '..osmmmsso..', '...osssso...',
      '.occcttccco.', 'occcdttdccco', 'occcdttdccco', 'osccdttdccso', 'osccccccccso', '.oppppppppo.', '.opppoopppo.', 'okkko..okkko'] },
    god: { pal: { o: O, h: '#2A1A12', l: '#7A6A5A', v: '#C8C8D0', s: '#F0B080', e: O, x: '#2A1A12', m: '#8A3A2A', c: '#F0ECE4', d: '#C8BEB0', t: '#1E1A22', r: '#B5452E', g: '#FFC23D', p: '#E0D8CC', k: '#6B3A1E' }, rows: [
      '...oooooo...', '..ohllhhho..', '..ohhhhhho..', '..ovssssvo..', '..osesseso..', '..osssssso..', '..osxmmxso..', '...osxxso...',
      '.occcttccco.', 'occcdttdccco', 'occcrttdccco', 'ogcccttcccso', 'osccccccccso', '.oppppppppo.', '.opppoopppo.', 'okkko..okkko'] },
  };
  // \u756B\u8CED\u5BA2\uFF1Aopt.rows\uFF1D\u53EA\u756B\u524D\u5E7E\u5217\uFF08\u80F8\u50CF 14\uFF09\u3001opt.step\uFF1D\u8D70\u8DEF\u8173\u6B65 1\uFF0F2\u3001opt.flip\uFF1D\u5DE6\u53F3\u7FFB
  function drawGambler(g, k, ox, oy, s, opt) {
    const sp = SPR[k] || SPR.street; s = s || 1; opt = opt || {};
    const n = opt.rows || sp.rows.length;
    for (let y = 0; y < n; y++) {
      let row = sp.rows[y];
      if (opt.step && y === sp.rows.length - 1) row = opt.step === 1 ? '.okko.okkko.' : 'okkko.okko..';
      for (let x = 0; x < 12; x++) { const ch = row[x]; if (!ch || ch === '.') continue; const col = sp.pal[ch]; if (col) R(g, ox + (opt.flip ? 11 - x : x) * s, oy + y * s, s, s, col); }
    }
  }
  const rowsIcon = (g, rows, pal) => rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = pal[r[x]]; if (c) R(g, x, y, 1, 1, c); } });
  function fist(g) { rowsIcon(g, ['.oooooo.', 'ohhhhhho', 'osdsdsdo', 'osdsdsdo', 'ottsssso', '.ottssso', '.occccco', '.ooooooo'], { o: O, h: '#FFD3A8', s: '#F0B080', d: '#C08A60', t: '#D48C5A', c: '#B5452E' }); }
  // 皇冠 8×8（本週踢館王；美術規範 16-8、設計稿 ICON.crown）
  function crown(g) { rowsIcon(g, ['oo.oo.oo', 'oy.yy.yo', 'oyoggoyo', 'oggggggo', 'ogrggrgo', 'oggggggo', 'oddddddo', 'oooooooo'], { o: O, y: '#FFE08A', g: '#FFC23D', r: '#E04A3A', d: '#D98A1E' }); }
  function coin(g) { R(g, 2, 0, 5, 1, O); R(g, 1, 1, 7, 7, O); R(g, 0, 2, 9, 5, O); R(g, 2, 8, 5, 1, O); R(g, 1, 2, 7, 5, '#FFC23D'); R(g, 2, 1, 5, 7, '#FFC23D'); R(g, 2, 1, 4, 1, '#FFE08A'); R(g, 1, 2, 1, 3, '#FFE08A'); R(g, 3, 6, 5, 1, '#D98A1E'); R(g, 7, 3, 1, 4, '#D98A1E'); R(g, 4, 3, 1, 3, '#D98A1E'); }
  function coinhalf(g) { R(g, 2, 0, 3, 1, O); R(g, 1, 1, 4, 7, O); R(g, 0, 2, 5, 5, O); R(g, 2, 8, 3, 1, O); R(g, 1, 2, 3, 5, '#8A8078'); R(g, 2, 1, 2, 7, '#8A8078'); R(g, 2, 1, 2, 1, '#B8B0A8'); R(g, 4, 1, 1, 1, O); R(g, 4, 3, 1, 1, O); R(g, 4, 5, 1, 1, O); }
  function clock(g) { R(g, 1, 0, 5, 1, O); R(g, 0, 1, 7, 5, O); R(g, 1, 6, 5, 1, O); R(g, 1, 1, 5, 5, '#FFB08A'); R(g, 3, 2, 1, 2, O); R(g, 3, 3, 2, 1, O); }
  // \u8377\u5B98\u80F8\u50CF\uFF08\u904A\u6232\u672C\u8EAB\u7684\u8377\u5B98\u9020\u578B\uFF09\u5148\u756B\u5230 16\u00D714 \u7684\u5C0F\u756B\u5E03\uFF0C\u518D\u653E\u5927
  function dealerBust(g, id, ox, oy, s) {
    if (typeof Px === 'undefined') return;
    const c = document.createElement('canvas'); c.width = 16; c.height = 14;
    const look = id && Px.dealerLook ? Px.dealerLook(id) : Px.tempDealerLook(1);
    Px.drawRows(c.getContext('2d'), Px.styleRows(Px.DEALER_ROWS(false), look, false), 2, 1, look, 13);
    g.imageSmoothingEnabled = false;
    g.drawImage(c, ox, oy, 16 * s, 14 * s);
  }
  // \u5E97\u9580\u53E3\uFF08\u4FDD\u5168\u7AD9\u9580\u53E3\uFF09
  function storeFront(g, W, dx, guardLv) {
    R(g, 0, 0, W, 72, '#4A2C17'); for (let y = 6; y < 56; y += 8) R(g, 0, y, W, 1, '#3C2414'); R(g, 0, 54, W, 2, '#9C6534');
    R(g, 0, 56, W, 16, '#3A332C'); for (let x = 0; x < W; x += 12) R(g, x, 56, 1, 16, '#2A241F'); R(g, 0, 56, W, 1, '#5A5048');
    R(g, dx - 2, 18, 32, 38, O); R(g, dx - 1, 19, 30, 37, '#D9A441'); R(g, dx, 20, 28, 36, '#1E1008');
    for (let i = 0; i < 4; i++) { R(g, dx + i * 7, 20, 7, 36, i % 2 ? '#6E1A28' : '#8A2232'); R(g, dx + i * 7 + 2, 20, 1, 36, '#C0435A'); }
    R(g, dx - 6, 6, 40, 10, O); R(g, dx - 5, 7, 38, 8, '#1E4A36'); R(g, dx - 5, 7, 38, 1, '#2E6A4E'); R(g, dx - 4, 8, 1, 1, '#FFD77A'); R(g, dx + 31, 8, 1, 1, '#FFD77A');
    [dx - 10, dx + 36].forEach(x => { R(g, x, 22, 4, 6, O); R(g, x + 1, 23, 2, 4, '#FFD77A'); });
    R(g, 6, 24, 20, 18, O); R(g, 7, 25, 18, 16, '#FFC86E'); R(g, 15, 25, 2, 16, O); R(g, 7, 32, 18, 1, O);
    if (guardLv >= 1) drawGuard(g, guardLv, dx + 32, 40, 1);
  }
  const DIG = { A: ['.o.', 'o.o', 'ooo', 'o.o', 'o.o'], 2: ['oo.', '..o', '.o.', 'o..', 'ooo'], 3: ['oo.', '..o', '.o.', '..o', 'oo.'], 4: ['o.o', 'o.o', 'ooo', '..o', '..o'], 5: ['ooo', 'o..', 'oo.', '..o', 'oo.'],
    7: ['ooo', '..o', '.o.', '.o.', '.o.'], 8: ['.o.', 'o.o', '.o.', 'o.o', '.o.'], 9: ['.o.', 'o.o', '.oo', '..o', '.o.'], K: ['o.o', 'oo.', 'o..', 'oo.', 'o.o'], Q: ['.o.', 'o.o', 'o.o', 'oo.', '.oo'] };
  function card(g, x, y, rank, red, face) {
    R(g, x, y, 10, 14, O);
    if (!face) { R(g, x + 1, y + 1, 8, 12, '#D9483A'); R(g, x + 2, y + 2, 6, 10, '#B5352A'); R(g, x + 3, y + 3, 4, 8, '#D9483A'); return; }
    R(g, x + 1, y + 1, 8, 12, '#FFF1D6'); const col = red ? '#D9483A' : '#1E1A22'; const d = DIG[rank] || DIG.A;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (d[j][i] === 'o') R(g, x + 2 + i, y + 2 + j, 1, 1, col);
    R(g, x + 5, y + 8, 3, 3, col); R(g, x + 6, y + 7, 1, 1, col);
  }
  DIG[6] = ['.oo', 'o..', 'ooo', 'o.o', 'ooo'];   // P13b：妞妞過場會用到 6
  function chips(g, x, y, n) { const cs = ['#E04A3A', '#3D7BE0', '#FFC23D']; for (let i = 0; i < n; i++) { R(g, x, y - i * 2, 8, 3, O); R(g, x + 1, y - i * 2, 6, 2, cs[i % 3]); } }
  // ---- P13b 三公、妞妞的過場（設計稿 f2、f3）：莊家牌在上、我方在下；妞妞翻開後湊牛的 3 張在左、算點的 2 張在右（中間空 6 格），3 張下面一條金線 ----
  const CUT_FELT = { sg: '#6E4A1A', nn: '#5E2450' };
  function cutHand(g, cards, cx, y, split, face) {
    const step = 12, gap = split ? 6 : 0, n = cards.length, W = n * step - 2 + gap;
    const x = cx - (W >> 1);
    const pos = cards.map((c, i) => x + i * step + (split && i >= split ? gap : 0));
    cards.forEach((c, i) => card(g, pos[i], y, c[0], c[1], face));
    if (face && split) R(g, pos[0] - 1, y + 16, split * step, 2, '#FFC23D');
    return [pos[0], pos[n - 1] + 10];
  }
  function drawCutSgNn(g, t, o) {
    const W = 180, H = 150;
    R(g, 0, 0, W, H, '#22140C'); for (let y = 0; y < 60; y += 10) R(g, 0, y, W, 1, '#2E1B10');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,200,110,.16)'; g.beginPath(); g.ellipse(90, 70, 80, 40, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    dealerBust(g, o.ad || null, 66, 12, 3);
    R(g, 0, 52, W, 4, O); R(g, 0, 56, W, 3, '#A86A36'); R(g, 0, 57, W, 1, '#D08A48'); R(g, 0, 59, W, H - 59, CUT_FELT[o.style]);
    const fr = (x, y, w, h) => { R(g, x, y, w, 1, '#FFC23D'); R(g, x, y + h, w, 1, '#FFC23D'); R(g, x, y, 1, h, '#FFC23D'); R(g, x + w - 1, y, 1, h + 1, '#FFC23D'); };
    fr(40, 62, 100, 22); fr(56, 100, 92, 24);
    const bx = 4, by = 108, pal = (SPR[o.kind] || SPR.street).pal, hc = o.kind === 'street' ? pal.c : pal.h;
    R(g, bx + 10, by, 18, 3, O); R(g, bx + 7, by + 3, 24, 18, O); R(g, bx + 10, by + 3, 18, 3, hc); R(g, bx + 8, by + 5, 22, 15, hc);
    if (o.kind !== 'street') { R(g, bx + 5, by + 9, 3, 6, O); R(g, bx + 6, by + 10, 2, 4, pal.s); R(g, bx + 30, by + 9, 3, 6, O); R(g, bx + 30, by + 10, 2, 4, pal.s); R(g, bx + 11, by + 17, 16, 3, pal.s); }
    if (o.kind === 'god') { R(g, bx + 12, by + 5, 6, 2, pal.l); R(g, bx + 8, by + 12, 2, 6, pal.v); R(g, bx + 28, by + 12, 2, 6, pal.v); }
    if (o.kind === 'street') R(g, bx + 11, by + 6, 16, 1, pal.d);
    R(g, bx, by + 20, 38, 22, O); R(g, bx + 1, by + 21, 36, 21, pal.c); R(g, bx + 1, by + 21, 36, 2, pal.d || pal.c); R(g, bx + 18, by + 21, 2, 21, pal.d || pal.c);
    const h = o.hands, n = h.a.length;
    const dealt = Math.max(0, Math.min(n * 2, Math.floor((t - 1.1) / 0.15) + 1)), face = t >= 1.75;
    const A = h.a.slice(0, Math.ceil(dealt / 2)), B = h.b.slice(0, Math.floor(dealt / 2));
    const pa = A.length ? cutHand(g, A, 102, 105, face && A.length === n ? h.ga : 0, face) : null;
    const pb = B.length ? cutHand(g, B, 90, 66, face && B.length === n ? h.gb : 0, face) : null;
    if (t >= 2.4) {
      const blink = Math.floor((t - 2.4) / 0.12) % 2 === 0, P = o.win ? pa : pb, y = o.win ? 105 : 66;
      if (blink && P) { g.strokeStyle = '#FFD77A'; g.lineWidth = 2; g.strokeRect(P[0] - 3, y - 3, P[1] - P[0] + 6, 20); }
      const k = Math.min(1, (t - 2.4) / 0.4), tx = o.win ? 60 : 90, ty = o.win ? 132 : 40;
      chips(g, Math.round(150 + (tx - 150) * k), Math.round(98 + (ty - 98) * k), 2);
    } else chips(g, 150, 98, 3);
  }
  // \u904E\u5834\uFF1A\u821E\u53F0 180\u00D7150\uFF1Bt\uFF1D\u79D2\uFF080\uFF5E3\uFF09\uFF1Bo\uFF1D{ kind, style, win, ad\uFF08\u5C0D\u65B9\u738B\u724C\u8377\u5B98 id\uFF1Bnull\uFF1D\u4EE3\u73ED\u8377\u5B98\uFF09, guardLv, hands\uFF08Raid.hands \u5DF2\u7167\u52DD\u8CA0\u6311\u597D\u7684\u724C\uFF09}
  function drawRaidCut(g, t, o) {
    const W = 180, H = 150; g.clearRect(0, 0, W, H);
    if (t < 1.0) {   // \u2460 \u5E97\u9580\u53E3\uFF1A\u8CED\u5BA2\u8D70\u5230\u9580\u53E3
      R(g, 0, 0, W, H, '#120C0A');
      g.save(); g.translate(0, 30); storeFront(g, W, 76, o.guardLv || 0); R(g, 0, 72, W, 48, '#2A241F'); for (let x = 0; x < W; x += 12) R(g, x, 72, 1, 48, '#221D19'); g.restore();
      g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,200,110,.12)'; g.beginPath(); g.ellipse(90, 90, 46, 26, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
      const p = Math.min(1, t / 0.8), x = Math.round(4 + p * 72), step = Math.floor(t / 0.1) % 2 + 1;
      if (t < 0.85) drawGambler(g, o.kind, x, 60, 2, { step });
      if (t >= 0.8) { const k = Math.min(5, Math.floor((t - 0.8) / 0.04)); for (let i = 0; i < k; i++) R(g, 0, i * 30, W, 30, '#0B0706'); }
      return;
    }
    // \u2461 \u724C\u684C\u7279\u5BEB
    if ((o.style === 'sg' || o.style === 'nn') && o.hands && o.hands.a) { drawCutSgNn(g, t, o); return; }   // P13b
    const bj = o.style === 'bj';
    R(g, 0, 0, W, H, '#22140C'); for (let y = 0; y < 60; y += 10) R(g, 0, y, W, 1, '#2E1B10');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,200,110,.16)'; g.beginPath(); g.ellipse(90, 70, 80, 40, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    dealerBust(g, o.ad || null, 66, 12, 3);
    const felt = bj ? '#8A2232' : '#145C50', rim = '#A86A36';
    R(g, 0, 52, W, 4, O); R(g, 0, 56, W, 3, rim); R(g, 0, 57, W, 1, '#D08A48'); R(g, 0, 59, W, H - 59, felt);
    if (bj) { g.strokeStyle = '#FFC23D'; g.lineWidth = 1; g.beginPath(); g.ellipse(90, 60, 70, 50, 0, 0.15, Math.PI - 0.15); g.stroke(); }
    else { R(g, 20, 64, 1, 40, '#0E4A40'); R(g, 159, 64, 1, 40, '#0E4A40'); R(g, 60, 100, 60, 1, '#0E4A40'); }
    // \u8CED\u5BA2\u80CC\u5F71\uFF08\u5DE6\u4E0B\uFF09
    const bx = 4, by = 108, pal = (SPR[o.kind] || SPR.street).pal, hc = o.kind === 'street' ? pal.c : pal.h;
    R(g, bx + 10, by, 18, 3, O); R(g, bx + 7, by + 3, 24, 18, O); R(g, bx + 10, by + 3, 18, 3, hc); R(g, bx + 8, by + 5, 22, 15, hc);
    if (o.kind !== 'street') { R(g, bx + 5, by + 9, 3, 6, O); R(g, bx + 6, by + 10, 2, 4, pal.s); R(g, bx + 30, by + 9, 3, 6, O); R(g, bx + 30, by + 10, 2, 4, pal.s); R(g, bx + 11, by + 17, 16, 3, pal.s); }
    if (o.kind === 'god') { R(g, bx + 12, by + 5, 6, 2, pal.l); R(g, bx + 8, by + 12, 2, 6, pal.v); R(g, bx + 28, by + 12, 2, 6, pal.v); }
    if (o.kind === 'street') R(g, bx + 11, by + 6, 16, 1, pal.d);
    R(g, bx, by + 20, 38, 22, O); R(g, bx + 1, by + 21, 36, 21, pal.c); R(g, bx + 1, by + 21, 36, 2, pal.d || pal.c); R(g, bx + 18, by + 21, 2, 21, pal.d || pal.c);
    // \u724C\uFF08\u52DD\u8CA0\u5148\u7B97\u597D\uFF0C\u724C\u7167\u52DD\u8CA0\u6311\uFF09
    const h = o.hands || { a: [['A', 0], ['A', 0]], b: [['A', 0], ['A', 0]] };
    const posA = bj ? [[78, 110], [90, 110]] : [[34, 72], [46, 72]], posB = bj ? [[78, 66], [90, 66]] : [[124, 72], [136, 72]];
    const order = [[posA[0], h.a[0]], [posB[0], h.b[0]], [posA[1], h.a[1]], [posB[1], h.b[1]]];
    order.forEach((c, i) => { if (t < 1.1 + i * 0.15) return; card(g, c[0][0], c[0][1], c[1][0], c[1][1], t >= 1.75 + (i % 2) * 0.15); });
    if (!bj) { chips(g, 40, 96, 3); chips(g, 130, 96, 2); } else chips(g, 86, 132, 3);
    if (t >= 2.4) {   // \u2462 \u63ED\u66C9\uFF1A\u8D0F\u7684\u90A3\u624B\u91D1\u6846\u9583\u3001\u7C4C\u78BC\u63A8\u904E\u53BB
      const blink = Math.floor((t - 2.4) / 0.12) % 2 === 0, P = o.win ? posA : posB;
      if (blink) { g.strokeStyle = '#FFD77A'; g.lineWidth = 2; g.strokeRect(P[0][0] - 3, P[0][1] - 3, 26, 20); }
      const k = Math.min(1, (t - 2.4) / 0.4), tx = o.win ? (bj ? 60 : 40) : 90, ty = o.win ? (bj ? 130 : 100) : 40;
      chips(g, Math.round(110 + (tx - 110) * k), Math.round(98 + (ty - 98) * k), 2);
    }
  }
  const ICONS = { shield, safe, fist, coin, coinhalf, clock, crown };
  // 畫面上的 <canvas data-ricon="shield"> / <canvas data-rguard="3">
  function paint(root) {
    root.querySelectorAll('canvas[data-ricon]').forEach(cv => { if (cv._rp) return; const f = ICONS[cv.dataset.ricon]; if (f) { f(cv.getContext('2d')); cv._rp = 1; } });
    root.querySelectorAll('canvas[data-rguard]').forEach(cv => {
      const k = cv.dataset.rguard; if (cv._rp === k) return; cv._rp = k;
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); drawGuard(c, Number(k) || 1, 0, 0, 1);
    });
    // 賭客 <canvas data-gmb="pro"> 全身 12×16；data-bust 胸像 16×16（前 14 列、偏移 2,2）
    root.querySelectorAll('canvas[data-gmb]').forEach(cv => {
      const k = cv.dataset.gmb + (cv.dataset.bust ? 'b' : ''); if (cv._rp === k) return; cv._rp = k;
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      if (cv.dataset.bust) drawGambler(c, cv.dataset.gmb, 2, 2, 1, { rows: 14 }); else drawGambler(c, cv.dataset.gmb, 0, 0, 1);
    });
  }
  return { guardRows, GUARD_PAL, drawGuard, shield, safe, paint, SPR, drawGambler, drawRaidCut, ICONS, storeFront };
})();
