// P13i 天字號桌、分店籌備牌的像素畫（從設計稿 design/mockup-left2.html 的 VipPx、Left2Px 原樣搬過來；美術規範第 24 節）
// VipPx：天字號專用造型（6 款無名大戶＋Ace、老 K、科技新貴的正式打扮）；SvipPx：天字號桌、大底池演出、小葵攝影機、分店籌備牌
// 座標：天字號＝左欄自己的 x 0～168、y＝撲克段那一格的 cy；分店籌備牌＝主店座標（x 8～64、H−19～H−1）
const VipPx = (() => {
  const TUX = { F: { 9: '..jdwffwdj..', 10: '.jjdwwwwdjj.', 11: '.sjjdwwdjjs.', 12: '..jjjddjjj..' }, B: { 9: '..jjjjjjjj..', 10: '.jjjjjjjjjj.', 11: '.sjjjjjjjjs.', 12: '..jjjjjjjj..' } };
  const GOWN = { F: { 8: '...ssssss...', 9: '..siiiiiis..', 10: '.sscciiccss.', 11: '.scccddcccs.', 12: '..ccdccdcc..', 13: '..cccccccc..', 14: '.cccdccdccc.', 15: '.cccccccccc.' }, B: { 9: '..ssssssss..', 10: '.sscccccc ss'.replace(' ', '').slice(0, 11) + '.', 11: '.scccddcccs.', 12: '..cccccccc..', 13: '..cccccccc..', 14: '.cccdccdccc.', 15: '.cccccccccc.' } };
  GOWN.B[10] = '.ssccccccss.';
  const dots = (o, pts) => Object.assign({}, o, { pts });
  const LOOKS = {
    // ---- 無名大戶 6 款（男 3、女 3；同一場不重複）----
    v_silver: { name: '銀髮大老闆', g: { v2: true, h: '#E4E6EE', s: '#FFD3A8', j: '#17141E', d: '#4A4458', f: '#B8202A', p: '#17141E', m: '#C8CAD4', hair: 'slick', np: ['mustache'], acc: [], phase: 2 }, rows: dots(TUX, [[10, 9, 'x'], [12, 4, 'q'], [12, 5, 'q']]) },
    v_ivory: { name: '白禮服紳士', g: { v2: true, h: '#141018', s: '#F0B080', j: '#F4EBDC', d: '#C9B48E', f: '#17141E', p: '#17141E', hair: 'slick', acc: [], phase: 9 }, rows: dots(TUX, [[10, 9, 'r'], [11, 5, 'q'], [12, 6, 'q']]) },
    v_banker: { name: '外國銀行家', g: { v2: true, h: '#E0B050', s: '#FFE0C4', j: '#1E2A5A', d: '#3A4C94', f: '#FFC23D', p: '#141C40', hair: 'short', acc: [], phase: 15 }, rows: dots(TUX, [[11, 4, 'q'], [11, 7, 'q'], [12, 4, 'q'], [12, 7, 'q'], [6, 3, 'q'], [6, 5, 'q'], [6, 6, 'q'], [6, 8, 'q']]) },
    v_ruby: { name: '紅寶石夫人', g: { v2: true, fem: true, h: '#2A1210', s: '#FFE0C4', c: '#C01E34', d: '#7A0E20', i: '#D8F6FF', l: '#C0202E', y: '#FF4A5A', hair: 'updo', acc: ['earrings'], phase: 21 }, rows: dots(GOWN, [[10, 5, 'r'], [0, 8, 'y'], [1, 9, 'q']]) },
    v_emerald: { name: '祖母綠名媛', g: { v2: true, fem: true, h: '#F0C860', s: '#FFE0C4', c: '#0E7A52', d: '#5AD8A0', i: '#FFF6E8', l: '#D0304A', hair: 'wavy', acc: ['pearl'], phase: 27 }, rows: dots(GOWN, [[9, 2, 's'], [11, 1, 'x'], [11, 10, 'x'], [10, 5, 'd'], [10, 6, 'd']]) },
    v_tiara: { name: '皇冠貴婦', g: { v2: true, fem: true, h: '#D8D8E4', s: '#F5D8C0', c: '#5A2A8A', d: '#9A6ACA', i: '#FFFFFF', j: '#F4F0EA', l: '#B02838', hair: 'updo', acc: ['pearl'], phase: 33 }, rows: { F: Object.assign({}, GOWN.F, { 9: '.jjjiiiijjj.', 10: '.jjjccccjjj.', 0: '...q.qq.q...', 1: '.hqqiqqiqqh.' }), B: Object.assign({}, GOWN.B, { 9: '.jjjjjjjjjj.', 10: '.jjjjjjjjjj.', 0: '...q.qq.q...', 1: '.hqqqqqqqqh.' }) } },
    // ---- 熟面孔的正式版（招牌特徵都留著）----
    // Ace：深灰西裝＋壓低的黑禮帽紅帽帶，脖子上的紅耳機還在，面無表情
    shark: { name: 'Ace', g: { v2: true, h: '#2A1A12', s: '#D48C5A', j: '#3A4050', d: '#5A6276', a: '#1E1A22', f: '#D9483A', c: '#17141E', p: '#2A2A30', y: '#D9483A', hair: 'short', face: 'poker', acc: [], phase: 6 }, rows: { F: { 0: '............', 1: '...aaaaaa...', 2: '..aaaaaaaa..', 3: '..ayyyyyya..', 4: 'aaaaaaaaaaaa', 9: '..ffccccff..', 10: '.jjdccccdjj.', 11: '.sjjdccdjjs.', 12: '..jjjjjjjj..' }, B: { 0: '............', 1: '...aaaaaa...', 2: '..aaaaaaaa..', 3: '..ayyyyyya..', 4: 'aaaaaaaaaaaa', 9: '..ffjjjjff..', 10: '.jjjjjjjjjj.', 11: '.sjjjjjjjjs.', 12: '..jjjjjjjj..' } } },
    // 老 K：平頭、墨鏡、大鬍子不變；皮衣換成黑緞面禮服＋紅領結
    pro: { name: '老 K', g: { v2: true, h: '#C8C8D0', s: '#D48C5A', j: '#17141E', d: '#4A4458', f: '#B8202A', p: '#17141E', m: '#C8C8D0', hair: 'buzz', acc: ['sunglasses'], phase: 12 }, rows: { F: Object.assign({}, TUX.F, { 7: '.hsmmmmmmsh.', 8: '...smmmms...' }), B: TUX.B, pts: [[11, 9, 'q']] } },
    // 科技新貴：帽 T 換成同色西裝外套＋黑 T，手錶、平板還在
    techie: { name: '科技新貴', g: { v2: true, h: '#141018', s: '#F0B080', j: '#5A6A7A', d: '#7E90A2', c: '#17141E', p: '#1E2840', z: '#1E1A22', n: '#8FB4FF', hair: 'short', acc: [], phase: 18 }, rows: { F: { 9: '..jdccccdj..', 10: '.jjdccccdjj.', 11: '.sjjdccdjjq.', 12: '..jjjjjjjj..' }, B: TUX.B, pts: [[10, 0, 'z'], [11, 0, 'n'], [12, 0, 'z']] } },
  };
  const ANON = ['v_silver', 'v_ruby', 'v_ivory', 'v_emerald', 'v_banker', 'v_tiara'];
  function rowsOf(id, view, t) {
    const L = LOOKS[id], back = view === 'back', R = Px.styleRows(back ? Px.BASE_BACK : Px.BASE_FRONT, L.g, back), P = back ? L.rows.B : L.rows.F;
    Object.keys(P).forEach(k => { if (P[k] && P[k].length === 12) R[k] = P[k]; });
    // 長髮蓋在禮服肩膀上
    if (!back) (L.rows.pts || []).forEach(([r, c, ch]) => Px.setCh(R, r, c, ch));
    if (L.g.hair === 'wavy') [9, 10, 11].forEach(r => { Px.setCh(R, r, 1, 'h'); Px.setCh(R, r, 10, 'h'); });
    return R;
  }
  const look = id => ({ vip: id, phase: LOOKS[id].g.phase });
  function draw(c, g, x, y, view, t, maxRow) {
    if (!g.vip) { Px.drawGuest(c, g, x, y, view, t, maxRow); return; }
    const L = LOOKS[g.vip].g; let R = rowsOf(g.vip, view, t);
    if (g.cheer) { R = Px.cheerRows(R); const jump = t != null && (t + L.phase) % 4 < 2 ? 2 : 0; Px.drawRows(c, R, x, y - 4 - jump, L, maxRow == null ? null : Math.min(16, maxRow + 4)); return; }
    const b = t != null && (t + L.phase) % 12 < 1 ? 1 : 0; Px.drawRows(c, R, x, y + b, L, maxRow);
    // 珠寶閃光：每位輪流一顆十字
    if (view !== 'back' && t != null && g.vip[0] === 'v') { const k = (t + L.phase) % 20; if (k < 3) { c.fillStyle = '#FFFFFF'; const p = L.fem ? [6, 9] : [9, 10]; c.fillRect(x + p[0], y + p[1] - 1, 1, 3); c.fillRect(x + p[0] - 1, y + p[1], 3, 1); } }
  }
  return { LOOKS, ANON, look, draw, rowsOf };
})();

const SvipPx = (() => {
  const OUT = Px.OUT, PAL = Px.PAL, box = Px.box, LCX = 84;
  const R = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const stad = CasinoPx.fillStadium;
  const SV = { w: 148, h: 44, dy: 6 };
  const SVS = [-60, -41, -22, 22, 41, 60].map((dx, i) => ({ dx, side: 'far', cx: [-50, -36, -22, 22, 36, 50][i] }));
  const svHead = (cy, i) => { const s = SVS[i], y = cy + SV.dy; return s.side === 'far' ? [LCX + s.dx - 6, y - 39] : [LCX + s.dx - 6, y + 16]; };
  function throneBack(c, x, y) { R(c, x - 2, y + 2, 16, 14, OUT); R(c, x - 1, y + 3, 14, 13, '#D98A1E'); R(c, x - 1, y + 3, 14, 1, '#FFE08A'); R(c, x + 1, y + 5, 10, 11, '#8A1418'); R(c, x + 4, y, 4, 3, OUT); R(c, x + 5, y + 1, 2, 2, '#FFE08A'); }
  function throneFront(c, x, y) { box(c, x, y, 12, 6, '#D98A1E', '#FFE08A'); R(c, x + 2, y + 2, 8, 3, '#8A1418'); R(c, x + 5, y + 2, 2, 2, '#FFD66B'); }
  // 皇冠（桌名換了也不用重畫：圖案不寫字）
  const CROWN = ['g...g...g', 'gg.ggg.gg', 'ggggggggg', 'grggrggrg', 'ggggggggg'];
  function crown(c, x, y, s) { s = s || 1; CROWN.forEach((r, j) => { for (let i = 0; i < 9; i++) if (r[i] !== '.') R(c, x + i * s, y + j * s, s, s, r[i] === 'r' ? '#D9302A' : j ? '#FFC23D' : '#FFF6C8'); }); }
  // 長方大籌碼牌（只有天字號有）：金／玉／象牙
  function plaque(c, x, y, col) { R(c, x - 1, y - 1, 8, 5, OUT); R(c, x, y, 6, 3, col); R(c, x, y, 6, 1, '#FFF6C8'); R(c, x + 2, y + 1, 2, 1, '#8A1418'); }
  // 底池籌碼：lv 0 小／1 中／2 高／3 大底池（籌碼山）／4 天價（金山）
  function potPile(c, cx, y, lv, t) {
    const S = [[[-6, 2], [0, 3], [6, 2]], [[-12, 3], [-6, 4], [0, 3], [6, 4], [12, 3]], [[-24, 3], [-18, 5], [-12, 4], [-6, 4], [0, 4], [6, 4], [12, 4], [18, 5], [24, 3]]][Math.min(2, lv)];
    const cols = ['#8A4AD0', '#FFC23D', '#1E1A22', '#D9302A', '#2FB56A'];
    if (lv >= 3) { const h = lv === 4 ? 13 : 10; [[-26, 4], [-20, 7], [-14, h - 2], [-8, h], [-2, h + 1], [4, h], [10, h - 1], [16, 7], [22, 4]].forEach(([dx, n], i) => Px.chipPile(c, cx + dx - 2, y - 2, n, lv === 4 && i % 2 ? '#FFC23D' : cols[i % 5])); }
    S.forEach(([dx, n], i) => Px.chipPile(c, cx + dx - 2, y + (i % 2), lv >= 3 ? Math.max(2, n - 3) : n, cols[i % 5]));
    if (lv >= 1) { plaque(c, cx - 24, y + 2, '#FFC23D'); plaque(c, cx + 20, y + 2, '#2FB56A'); }
    if (lv >= 2) { plaque(c, cx - 34, y + 1, '#FFF1D6'); plaque(c, cx + 29, y + 1, '#FFC23D'); }
  }
  function decor(c, cy, lv, t, back) {
    if (back) {
      if (lv >= 5) {   // 金龍屏風（六折，在椅子後面）
        for (let i = 0; i < 8; i++) { const x = 20 + i * 16, yy = cy - 46 + (i % 2); R(c, x - 1, yy - 1, 18, 26, OUT); R(c, x, yy, 16, 24, i % 2 ? '#D98A1E' : '#E8A83A'); R(c, x, yy, 16, 2, '#FFE08A'); R(c, x + 1, yy + 3, 14, 20, '#8A1418'); R(c, x + 2, yy + 4, 12, 18, '#6A0E14'); }
        // 龍身：一條金色波浪貫穿屏風
        for (let x = 24; x < 146; x++) { const y = Math.round(cy - 32 + Math.sin(x / 7) * 5); R(c, x, y, 1, 3, '#FFC23D'); if (x % 3 === 0) R(c, x, y - 1, 1, 1, '#FFE08A'); if (x % 9 === 0) R(c, x, y + 3, 2, 2, '#D98A1E'); }
        R(c, 22, cy - 38, 7, 6, '#FFC23D'); R(c, 20, cy - 35, 4, 3, '#FFC23D'); R(c, 23, cy - 41, 1, 3, '#FFE08A'); R(c, 27, cy - 41, 1, 3, '#FFE08A'); R(c, 24, cy - 36, 1, 1, OUT);
      }
      return;
    }
    if (lv >= 2) [13, 155].forEach(x => {   // 黃銅吊燈一對
      R(c, x, cy - 43, 1, 7, PAL.brass); box(c, x - 4, cy - 36, 9, 2, PAL.brass, PAL.brassHi); box(c, x - 3, cy - 33, 7, 6, '#FFE08A', '#FFF6C8'); R(c, x - 3, cy - 30, 7, 1, '#D98A1E'); R(c, x, cy - 26, 1, 3, '#D9302A');
    });
    if (lv >= 3) {   // 酒櫃（左下）
      const x = 7, y = cy + 17; box(c, x, y, 16, 22, '#3C1A10', '#D98A1E'); R(c, x + 1, y + 7, 14, 1, PAL.brass); R(c, x + 1, y + 14, 14, 1, PAL.brass);
      ['#4CAF50', '#D9302A', '#FFC23D', '#8A4AD0', '#3D7BE0', '#FFF1D6'].forEach((k, i) => { const xx = x + 2 + (i % 3) * 5, yy = y + 2 + (i > 2 ? 7 : 0); R(c, xx, yy + 1, 2, 4, k); R(c, xx, yy, 1, 1, '#FFF1D6'); }); R(c, x + 2, y + 16, 5, 4, '#6A3A20'); R(c, x + 9, y + 16, 5, 4, '#6A3A20');
    }
    if (lv >= 4) {   // 名畫（右下，金框立架）
      const x = 143, y = cy + 17; R(c, x + 3, y + 16, 1, 6, OUT); R(c, x + 12, y + 16, 1, 6, OUT); box(c, x, y, 17, 16, '#FFC23D', '#FFF6C8'); R(c, x + 2, y + 2, 13, 12, '#2E4A6A'); R(c, x + 2, y + 9, 13, 5, '#3E6A4A'); R(c, x + 10, y + 3, 3, 3, '#FFE08A'); R(c, x + 4, y + 7, 5, 4, '#8FA0B8'); R(c, x + 6, y + 5, 2, 3, '#E8EEF6');
    }
    // 紅絨繩（Lv1 起，桌子正前方；）
    const ry = cy + 33; [67, 99].forEach(x => { box(c, x, ry - 1, 2, 7, PAL.brass, PAL.brassHi); R(c, x - 1, ry + 6, 4, 1, OUT); });
    for (let x = 69; x < 99; x++) { const d = Math.round(3 * (1 - Math.pow((x - 84) / 15, 2))); R(c, x, ry + d, 1, 2, '#B8202A'); R(c, x, ry + d + 2, 1, 1, OUT); }
  }
  // tb：{ cy, state:'lock'|'empty'|'idle'|'gather'|'run'|'ended', seated:[0～5], guests:{i:look}, dealer, lv, pot:0～4, fx:null|'big'|'mega', win:贏家座位, k }
  function drawSvip(c, tb, t) {
    const { cy } = tb, x = LCX - SV.w / 2, y = cy + SV.dy - SV.h / 2, w = SV.w, h = SV.h, lv = tb.lv || 1, my = cy + SV.dy;
    if (tb.state === 'empty' || tb.state === 'lock') {
      CasinoPx.dashStadium(c, x, y, w, h, tb.state === 'empty' ? PAL.brassHi : '#8A7A6A');
      if (tb.state === 'lock') { stad(c, x + 10, y + 7, w - 20, h - 14, OUT); stad(c, x + 11, y + 8, w - 22, h - 16, '#2A2420'); CasinoPx.dashStadium(c, x + 15, y + 11, w - 30, h - 22, '#6E6259'); }
      return;
    }
    const covered = tb.state === 'idle' || tb.state === 'ended';
    decor(c, cy, lv, t, true);
    const occ = i => (tb.seated || []).includes(i);
    // 遠側金椅＋大戶
    SVS.forEach((s, i) => { if (s.side === 'near') return; const [gx, gy] = svHead(cy, i); throneBack(c, gx, gy); });
    SVS.forEach((s, i) => { if (s.side === 'near' || !occ(i)) return; const [gx, gy] = svHead(cy, i); VipPx.draw(c, tb.fx && tb.win === i ? Object.assign({}, tb.guests[i], { cheer: true }) : tb.guests[i], gx, gy, 'front', t, 16); });
    if (!covered || tb.state === 'idle') Px.drawRows(c, Px.styleRows(Px.DEALER_ROWS(tb.state === 'run' && t != null && (t >> 1) % 4 < 2), tb.dealer, false), LCX - 6, my - 38, tb.dealer, 16);
    // 桌身：黑漆裙＋金流蘇 → 亮金桌邊 → 黑漆軟墊 → 金內圈 → 朱紅檯面
    stad(c, x - 3, y + 2, w + 6, h + 5, OUT); stad(c, x - 2, y + 2, w + 4, h + 4, '#7A4A12'); stad(c, x - 2, y + 1, w + 4, h + 2, '#2A0E0A');
    stad(c, x - 2, y - 2, w + 4, h + 3, OUT); stad(c, x - 1, y - 1, w + 2, h + 1, '#D98A1E'); stad(c, x, y - 1, w, h - 1, '#FFD66B'); stad(c, x + 1, y + 1, w - 2, h - 3, '#D98A1E');
    stad(c, x + 3, y + 3, w - 6, h - 7, OUT); stad(c, x + 4, y + 4, w - 8, h - 9, '#2E1216'); stad(c, x + 4, y + 4, w - 8, 14, '#4A2026');
    stad(c, x + 9, y + 8, w - 18, h - 16, '#FFC23D'); stad(c, x + 10, y + 9, w - 20, h - 18, OUT); stad(c, x + 11, y + 10, w - 22, h - 20, '#9A1A1A'); stad(c, x + 22, y + 11, w - 44, h - 28, '#B82A22');
    for (let i = 0; i < 17; i++) { const px = x + 26 + i * 6; if (px > x + w - 24) break; const on = t == null || (i + (t >> 1)) % 3 !== 0; R(c, px, y + 1, 2, 1, on ? '#FFF6C8' : '#D98A1E'); R(c, px, y + h - 4, 2, 1, on ? '#FFF6C8' : '#8A4E12'); }   // 桌邊金鉚釘
    CasinoPx.dashStadium && (() => { const a = x + 17, b = y + 13, ww = w - 34, hh = h - 27; stad; for (let i = a + 12; i < a + ww - 12; i++) { R(c, i, b, 1, 1, '#FFC23D'); R(c, i, b + hh, 1, 1, '#FFC23D'); } })();
    // 兩端雲紋
    [[x + 16, 1], [x + w - 17, -1]].forEach(([q, s]) => { [[0, 0], [1, -1], [2, -2], [3, -2], [4, -1], [4, 0], [3, 1], [2, 1], [1, 3], [2, 4], [3, 4], [4, 3]].forEach(([a, b]) => R(c, q + a * s, my - 1 + b, 1, 1, '#FFC23D')); });
    if (covered) {   // 蓋絨布：深紅絨布垂到桌邊、金流蘇、中間皇冠
      stad(c, x - 1, y - 1, w + 2, h + 5, OUT); stad(c, x, y, w, h + 3, '#D98A1E'); stad(c, x, y, w, h + 1, '#5A0E16'); stad(c, x + 3, y + 1, w - 6, h - 10, '#7A1620'); stad(c, x + 12, y + 3, w - 24, h - 24, '#8E1E28');
      for (let i = x + 14; i < x + w - 12; i += 11) { R(c, i, y + h - 13, 1, 12, '#3E0810'); R(c, i + 4, y + h - 12, 1, 11, '#8E1E28'); }
      for (let i = x + 26; i < x + w - 24; i += 4) R(c, i, y + h + 1, 2, 2, '#FFD66B');
      crown(c, LCX - 13, my - 13, 3);
      if (tb.state === 'ended') { [[2, 0, 4], [1, 1, 3], [0, 2, 3], [0, 3, 3], [0, 4, 3], [0, 5, 4], [1, 6, 7], [2, 7, 5]].forEach(([a, b, n]) => R(c, x + 104 + a, my - 11 + b, n, 1, '#FFE08A')); }   // 月亮：今晚散了
    } else {
      const spot = i => { const s = SVS[i]; return [LCX + s.cx, my - 9]; };
      const mini = (px, py) => { R(c, px - 1, py - 1, 5, 6, OUT); R(c, px, py, 3, 4, PAL.cardBack); R(c, px + 1, py + 1, 1, 1, '#F08A7A'); };
      if (tb.state === 'run') {
        const shown = tb.fx || t == null ? 5 : 3 + ((t >> 3) % 3);
        if (!tb.fx) { for (let q = 0; q < shown; q++) { const cx0 = LCX - 14 + q * 6; R(c, cx0 - 1, my - 9, 6, 8, OUT); R(c, cx0, my - 8, 4, 6, PAL.card); R(c, cx0 + 1, my - 6, 2, 2, q % 2 ? '#D9483A' : '#1E1210'); }
          if (!tb.zoomHide) potPile(c, LCX, my + 8, tb.pot || 0, t); }
        SVS.forEach((s, i) => { if (!occ(i) || tb.fx) return; const [px, py] = spot(i); mini(px - 3, py - 2); mini(px, py - 2); plaque(c, px - 3, py + 6, i % 2 ? '#FFC23D' : '#2FB56A'); });
      } else crown(c, LCX - 9, my - 7, 2);   // 組局中：檯面乾淨，看得到金皇冠
    }
    // 近側：背影＋金椅
    SVS.forEach((s, i) => { if (s.side !== 'near') return; const [gx, gy] = svHead(cy, i); if (occ(i)) { VipPx.draw(c, tb.guests[i], gx, gy, 'back', t, 13); throneFront(c, gx, gy + 10); } else throneFront(c, gx, gy + (covered ? 10 : 8)); });
    decor(c, cy, lv, t, false);
  }
  // 大底池／天價底池場景演出（k＝第幾格，125ms；big 32 格、mega 48 格）
  function drawPotFx(c, cy, kind, k, t, win) {
    const my = cy + SV.dy, mega = kind === 'mega', gold = ['#FFC23D', '#FFE08A', '#FFF6C8'];
    if (mega) { c.save(); c.beginPath(); c.rect(0, cy - 120, 168, 210); c.clip(); c.globalAlpha = .22; c.fillStyle = '#FFD77A'; for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7 + k * .04; c.beginPath(); c.moveTo(LCX, my); c.lineTo(LCX + Math.cos(a - .11) * 190, my + Math.sin(a - .11) * 190); c.lineTo(LCX + Math.cos(a + .11) * 190, my + Math.sin(a + .11) * 190); c.closePath(); c.fill(); } c.restore(); }
    potPile(c, LCX, my + 12, mega ? 4 : 3, t);
    for (let i = 0; i < (mega ? 20 : 10); i++) { const age = (k + i * 3) % 14, n = mega ? 20 : 10; const xx = Math.round(LCX + (i - n / 2) * age * (mega ? .75 : .8)), yy = Math.round(my - 8 - 4.2 * age + .3 * age * age); if (age < 12 && xx > 3 && xx < 162) Px.drawCoinPx(c, xx, yy, (age + i) % 4 === 0); }
    if (mega) for (let i = 0; i < 26; i++) { const yy = cy - 118 + ((k * 3 + i * 23) % 160); R(c, 4 + (i * 37) % 160, yy, 1, 3, gold[i % 3]); }
    if (win != null) { const [gx, gy] = svHead(cy, win); Px.drawSpark(c, gx - 4, gy + 2, true); Px.drawSpark(c, gx + 15, gy + 6, true); }
  }
  // 小葵拍攝圖示（11×9 小攝影機，紅點閃）
  function drawCam(c, x, y, t) { box(c, x, y, 9, 7, '#3A3A46', '#5A5A6A'); box(c, x + 10, y + 2, 3, 3, '#5A5A6A'); R(c, x + 2, y + 2, 3, 3, '#BFE0F5'); R(c, x + 7, y + 1, 1, 1, t == null || (t >> 2) % 2 ? '#FF3A2A' : '#5A1A1A'); R(c, x + 3, y + 8, 1, 4, OUT); R(c, x + 6, y + 8, 1, 4, OUT); }

  // ---- 4) 分店籌備牌（主店座標；x 8～64、H−19～H−1）ver：5 蓋布／6 地圖／17 前往分店 ----
  function drawBranch(c, H, ver, t) {
    const x = 9, y = H - 18, w = 54, h = 14, P17 = ver === 17;
    [[x + 6], [x + w - 8]].forEach(([q]) => { R(c, q - 1, y + h, 4, 4, OUT); R(c, q, y + h, 2, 3, PAL.brass); });
    box(c, x, y, w, h, P17 ? '#FFC23D' : '#7A4A28', P17 ? '#FFF6C8' : '#B07040'); R(c, x + 1, y + 1, w - 2, h - 2, P17 ? '#2A1E05' : '#16283A');
    // 地圖：兩座城市＋路線
    const mx = x + 2, my = y + 2;
    if (ver !== 5) {
      R(c, mx, my, 21, 10, '#1E3A4E'); for (let i = 0; i < 21; i += 4) R(c, mx + i, my + 2 + (i % 3), 2, 1, '#2A4C62');
      const lampOn = q => { R(c, q - 1, my + 2, 5, 6, OUT); R(c, q, my + 3, 3, 4, '#FFE08A'); R(c, q, my + 1, 3, 2, '#D9483A'); R(c, q + 1, my + 5, 1, 2, '#8A4E12'); };
      const lampOff = q => { R(c, q - 1, my + 2, 5, 6, OUT); R(c, q, my + 3, 3, 4, '#4A5664'); R(c, q, my + 1, 3, 2, '#5A6674'); R(c, q + 1, my + 5, 1, 2, '#2A323C'); };
      for (let i = 7; i < 15; i += 2) R(c, mx + i, my + 6, 1, 1, P17 ? '#FFD66B' : '#8FA0B8');
      lampOn(mx + 2); (P17 ? lampOn : lampOff)(mx + 16);
      if (P17 && (t == null || (t >> 2) % 2)) Px.drawSpark(c, mx + 20, my + 1, false);
    } else {
      // 半塊防塵布蓋住左邊，旁邊小三角錐
      R(c, x - 2, y - 2, 27, h + 5, OUT); R(c, x - 1, y - 1, 25, h + 3, '#D8CFC0'); R(c, x - 1, y - 1, 25, 1, '#F4EEE2'); [3, 9, 16, 21].forEach((q, i) => R(c, x + q, y + 2, 1, h - 1 - i % 2, '#B8AE9E')); R(c, x + 24, y + 6, 2, h - 3, OUT); R(c, x + 24, y + 6, 1, h - 5, '#C8BEAE');
      const q = x + w + 3, r = y + 6; R(c, q + 2, r - 1, 3, 2, OUT); R(c, q + 1, r + 1, 5, 6, OUT); R(c, q, r + 7, 7, 3, OUT); R(c, q + 3, r, 1, 1, '#F08A2E'); R(c, q + 2, r + 1, 3, 5, '#F08A2E'); R(c, q + 2, r + 3, 3, 1, '#FFF1D6'); R(c, q + 1, r + 8, 5, 1, '#F08A2E');
    }
  }
  return { LCX, SV, SVS, svHead, drawSvip, drawPotFx, potPile, drawCam, drawBranch, crown, plaque };
})();
