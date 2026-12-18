// P13e 四花色人物的像素畫（Wanda 設計稿 docs/設計稿/P13e_花色人物/suitpx.js 整份搬來；docs/美術規範.md 第 18 節、企劃第 95 節）
// 在 pixel.js、hipx.js 後面載入（只用到 Px 已經匯出的東西）。
//
// 人物和一般客人同一套：12×16 點陣＋1px 外框、v2 造型（Px.styleRows）。
// 黑桃夫人沿用 Px.GUEST_LOOKS.spade，不改長相；紅心先生、方塊先生、梅花夫人是新的（LOOKS），
// 先用 v2 現有的上衣／髮型／臉，再用 patch() 補少數幾格（金框圓眼鏡、口袋紅心、鑽石袖扣、籌碼、扇子…）。
//
// 主要用法：
//   SuitPx.drawFig(ctx, id, x, y, view, t, maxRow, opt)   畫人（id：'spade'|'heart'|'diamond'|'club'；view：'front'|'back'；
//                                                       opt.walk＝走路腳、opt.cheer＝站起來歡呼、opt.badge＝頭上徽章（預設 true））
//   SuitPx.drawBadge(ctx, id, x, y, t)                   頭上花色徽章（x,y＝人物左上角；畫在頭頂上方 2 格）
//   SuitPx.drawAura(ctx, id, cx, cy, t, strong)          腳下光暈（進門 strong=1：1 秒＋4 顆小花色往上飄；坐下＝淡淡一圈）
//   SuitPx.drawTableFx(ctx, id, tb, t)                   高額桌邊的效果（spade：紫黑小黑桃往上飄；diamond：鑽石閃光沿桌邊跑）
//   SuitPx.drawTableGlow(ctx, S, x, y, r, id, t)         放大後畫面上的桌邊光（同 HiPx.drawGlow 的做法，疊在金光上面）
//   SuitPx.paintDex(c, id, x, y, mode)                   圖鑑格（mode：'got'|'seen'|'sil'）
//   SuitPx.paintHead(cv, id)                             上方小卡、彈窗用的頭像（只畫第 0～11 列）
// t＝待機動作格數（遊戲裡的 tick，每 125ms 一格）。
const SuitPx = (() => {
  const { OUT, setCh, clone, styleRows, poseRows, drawRows, BASE_FRONT, BASE_BACK, LEGS_WALK, cheerRows, drawSpark } = Px;

  // ---- 四位的代表色（美術規範 18-1）----
  //   ink：徽章裡的花色顏色；theme：小卡框、橫幅、標籤用的主色；glow：光暈 RGB；soft：淡色字
  const SUITS = {
    spade:   { name: '黑桃夫人', ch: '♠', ink: '#1E1210', theme: '#9A6ACA', dark: '#2A1838', soft: '#E6D2FF', glow: '120,60,190', kind: 'good' },
    heart:   { name: '紅心先生', ch: '♥', ink: '#D9302A', theme: '#FF6A80', dark: '#4A1020', soft: '#FFC8D0', glow: '255,90,120', kind: 'good' },
    diamond: { name: '方塊先生', ch: '♦', ink: '#D9302A', theme: '#8FE0FF', dark: '#10303E', soft: '#CFF4FF', glow: '150,225,255', kind: 'gamble' },
    club:    { name: '梅花夫人', ch: '♣', ink: '#1E1210', theme: '#4CC08A', dark: '#0E2E1E', soft: '#B8F0D0', glow: '60,190,120', kind: 'bad' },
  };
  const ORDER = ['spade', 'heart', 'diamond', 'club'];

  // ---- 新三位的造型（欄位同 Px.GUEST_LOOKS；keepSkin＝膚色固定）----
  const LOOKS = {
    // 紅心先生：酒紅西裝、粉紅領帶、胸前口袋紅心手帕、金框圓眼鏡、圓臉笑咪咪、棕色側分
    heart: { v2: true, keepSkin: true, h: '#5A3420', s: '#FFD3A8', c: '#9A2438', d: '#6A1424', n: '#F07A8A', p: '#3A1820',
      top: 'suit', hair: 'sidepart', face: 'smile', habit: 'tea' },
    // 方塊先生：香檳金西裝（金滾邊）、深紅領帶、油頭、墨鏡掛胸前、鑽石袖扣＋大鑽戒（會閃）、左手一疊高額籌碼、張嘴大笑
    diamond: { v2: true, keepSkin: true, h: '#141018', s: '#F0B080', c: '#E0C478', d: '#A8884A', n: '#A8202E', y: '#FFF1B0', p: '#7A6232',
      f: '#BFF0FF', j: '#8A4AD0', top: 'goldsuit', hair: 'slick', face: 'laugh', habit: 'chips' },
    // 梅花夫人：墨綠旗袍（金色盤扣）、黑髮包頭＋粉白梅花髮簪、黑蕾絲扇子遮住下半臉、黑長手套、細長銳利的眼
    club: { v2: true, fem: true, keepSkin: true, h: '#141018', s: '#F5DCC8', c: '#1E5A3A', d: '#123A26', a: '#1A1A1E', i: '#6A5A78',
      y: '#F8C8D8', l: '#B02838', m: '#141018', p: '#1E5A3A', top: 'qipao', hair: 'bun', face: 'cool', habit: 'none' },
  };
  const lookOf = id => id === 'spade' ? Px.GUEST_LOOKS.spade : LOOKS[id];

  // ---- 補格子（在 Px.styleRows 之後）----
  const put = (R, r, c, ch) => { if (r >= 0 && r < R.length && c >= 0 && c < 12) setCh(R, r, c, ch); };
  function patch(id, R, F, t) {
    if (id === 'heart') {
      if (F) {
        // 金框眼鏡：同現有 glasses 的格子，只是框換成金色 q（眼睛在第 6 列）
        for (let c = 3; c <= 8; c++) put(R, 5, c, 'q');
        [[6, 3], [6, 5], [6, 6], [6, 8]].forEach(([r, c]) => put(R, r, c, 'q')); put(R, 6, 4, 'e'); put(R, 6, 7, 'e');
        put(R, 8, 2, 's'); put(R, 8, 9, 's');                 // 圓臉：下巴寬一格
        put(R, 10, 8, 'r'); put(R, 10, 9, 'r'); put(R, 9, 9, 'x');   // 胸前口袋：紅心手帕（白邊）
      }
    }
    if (id === 'diamond') {
      if (F) {
        put(R, 10, 2, 'g'); put(R, 10, 3, 'g');               // 墨鏡掛在胸前口袋
        put(R, 10, 1, 'f'); put(R, 10, 10, 'f');              // 鑽石袖扣
        put(R, 11, 10, 'f');                                  // 大鑽戒
        put(R, 10, 0, 'j'); put(R, 11, 0, 'o'); put(R, 12, 0, 'j');   // 左手一疊高額籌碼（紫金紫）
      } else { put(R, 10, 1, 'f'); put(R, 10, 10, 'f'); }
    }
    if (id === 'club') {
      put(R, 0, 8, 'y'); put(R, 0, 9, 'y'); put(R, 1, 9, 'y'); put(R, 0, 3, 'q');   // 梅花髮簪（粉白花＋金簪頭）
      // 黑長手套
      put(R, 10, 10, 'a'); put(R, 11, 10, 'a');
      // 長旗袍到腳踝、右側開衩
      R[13] = '..cccccccc..'; R[14] = F ? '..ccccccsc..' : '..cccccccc..'; R[15] = '..kk....kk..';
      if (F) {
        put(R, 5, 2, 'e'); put(R, 5, 9, 'e');                // 眼尾上挑（銳利的細長眼）
        // 舉起的手（戴手套）拿扇子；扇子每 4 格搖一下
        put(R, 11, 1, '.'); put(R, 10, 1, 'a'); put(R, 9, 1, 'a');
        const wave = t != null && ((t >> 2) % 2 === 1);
        const fan = wave
          ? [[7, 2], [7, 3], [7, 4], [7, 5], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 2]]
          : [[7, 1], [7, 2], [7, 3], [7, 4], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 2]];
        fan.forEach(([r, c]) => put(R, r, c, 'a'));
        put(R, wave ? 7 : 8, 3, 'i');   // 蕾絲小洞（搖的時候換位置，看得出在動）
      } else {
        put(R, 10, 1, 'a'); put(R, 11, 1, 'a');
      }
    }
  }
  function rowsOf(id, view, t, opt) {
    const g = lookOf(id), back = view === 'back';
    let R = styleRows(back ? BASE_BACK : BASE_FRONT, g, back);
    patch(id, R, !back, t);
    if (opt && opt.walk) {
      const step = ((t || 0) >> 1) % 2;
      if (id === 'spade') R[15] = step ? 'cccccccccc..' : '..cccccccccc';   // 黑桃夫人：裙擺左右擺（14-3）
      else if (step) {
        if (id === 'club') R[15] = '...kk..kk...';
        else { R[13] = LEGS_WALK[0]; R[14] = LEGS_WALK[1]; R[15] = LEGS_WALK[2]; }
      }
    }
    if (opt && opt.cheer) R = cheerRows(R);
    else if (!back && t != null && id === 'heart') { if ((t + phaseOf(id)) % 22 === 0) { put(R, 5, 4, 's'); put(R, 5, 7, 's'); } }   // 戴眼鏡：只眨眼、不張望（張望會吃掉金框）
    else if (!back && t != null && id !== 'club') R = poseRows(R, Object.assign({}, g, { phase: phaseOf(id), habit: g.habit || 'none' }), t, '');
    return R;
  }
  function phaseOf(id) { return { spade: 3, heart: 11, diamond: 19, club: 27 }[id]; }

  // ---- 頭上花色徽章：9×9 金邊圓牌、米白底、7×7 花色（下面一列淡影子）（♠♣ 黑、♥♦ 紅）----
  const GLYPH = {   // 7×7
    spade:   ['...x...', '..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', '.x.x.x.', '..xxx..'],
    heart:   ['.xx.xx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'],
    diamond: ['...x...', '..xxx..', '.xxxxx.', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'],
    club:    ['..xxx..', '..xxx..', 'xxxxxxx', 'xxxxxxx', 'xx.x.xx', '...x...', '..xxx..'],
  };
  // 9×10：金邊圓牌（G 亮金、g 金、d 暗金）＋米白底 w；最下一列 o 是影子（不另加黑外框，徽章才不會比頭大）
  const BADGE = [
    '..GGGGG..',
    '.GwwwwwG.',
    'Gwwwwwwwg',
    'Gwwwwwwwg',
    'Gwwwwwwwd',
    'Gwwwwwwwd',
    'gwwwwwwwd',
    '.dwwwwwd.',
    '..ddddd..',
    '..ooooo..'];
  const BADGE_P = { o: 'rgba(22,13,8,.7)', G: '#FFE08A', g: '#FFC23D', d: '#D98A1E', w: '#FFF1D6' };
  function glyph(c, id, x, y, col) { c.fillStyle = col; GLYPH[id].forEach((row, j) => { for (let i = 0; i < 7; i++) if (row[i] === 'x') c.fillRect(x + i, y + j, 1, 1); }); }
  function badgeAt(c, id, bx, by) {
    BADGE.forEach((row, j) => { for (let i = 0; i < 9; i++) { const ch = row[i]; if (ch === '.') continue; c.fillStyle = BADGE_P[ch]; c.fillRect(bx + i, by + j, 1, 1); } });
    glyph(c, id, bx + 1, by + 1, SUITS[id].ink);
    if (id === 'heart' || id === 'diamond') { c.fillStyle = '#FF9A8A'; c.fillRect(bx + 2, by + (id === 'heart' ? 2 : 4), 1, 1); }   // 紅色花色的小亮點
  }
  // x,y＝人物左上角；徽章在頭頂上方 2 格、左右置中，每 8 格上下浮 1 格
  function drawBadge(c, id, x, y, t) { const b = t != null && ((t >> 3) % 2) ? 1 : 0; badgeAt(c, id, x + 2, y - 12 - b); }

  // ---- 畫人 ----
  function drawFig(c, id, x, y, view, t, maxRow, opt) {
    opt = opt || {};
    const g = Object.assign({ phase: phaseOf(id) }, lookOf(id));
    const R = rowsOf(id, view, t, opt);
    const lift = opt.cheer ? 4 + (t != null && ((t + g.phase) % 4 < 2) ? 2 : 0) : opt.walk && ((t || 0) >> 1) % 2 ? 1 : (!opt.walk && t != null && ((t + g.phase) % 12 < 1) ? -1 : 0);
    const mr = maxRow == null ? null : opt.cheer ? Math.min(16, maxRow + 4) : maxRow;
    drawRows(c, R, x, y - lift, g, mr);
    // 方塊先生：鑽戒、袖扣輪流閃（冰藍十字）
    if (id === 'diamond' && view !== 'back' && t != null) {
      const k = t % 16; const pts = [[10, 11], [1, 10], [10, 10]]; const p = pts[(k >> 2) % 3];
      if (k % 4 < 3 && (mr == null || p[1] < mr)) { c.fillStyle = '#FFFFFF'; c.fillRect(x + p[0], y - lift + p[1] - 1, 1, 3); c.fillRect(x + p[0] - 1, y - lift + p[1], 3, 1); }
    }
    if (opt.badge !== false) drawBadge(c, id, x, y - lift, t);
  }

  // ---- 光暈（畫在邏輯小畫布上，同 Px.drawSpadeAura）----
  function miniSuit(c, id, x, y) {   // 3×4 小花色（往上飄用）
    const M = { spade: ['.x.', 'xxx', 'xxx', '.x.'], heart: ['x.x', 'xxx', 'xxx', '.x.'], diamond: ['.x.', 'xxx', 'xxx', '.x.'], club: ['.x.', 'xxx', 'xxx', '.x.'] }[id];
    const col = id === 'spade' ? '#120A18' : id === 'club' ? '#0E2E1E' : id === 'heart' ? '#FF4A6A' : '#BFF0FF';
    M.forEach((row, j) => { for (let i = 0; i < 3; i++) if (row[i] === 'x') { c.fillStyle = col; c.fillRect(x + i, y + j, 1, 1); } });
    c.fillStyle = SUITS[id].theme; c.fillRect(x + 1, y, 1, 1);
    if (id === 'diamond') { c.fillStyle = '#FFFFFF'; c.fillRect(x + 1, y + 1, 1, 1); }
  }
  function drawAura(c, id, cx, cy, t, strong) {
    const k = (t || 0) % 16, rgb = SUITS[id].glow;
    const gr = c.createRadialGradient(cx, cy, 1, cx, cy, strong ? 18 : 12);
    gr.addColorStop(0, `rgba(${rgb},${strong ? 0.75 : 0.45})`); gr.addColorStop(0.6, `rgba(${rgb},${strong ? 0.35 : 0.2})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = gr; c.beginPath(); c.ellipse(cx, cy, strong ? 18 : 14, strong ? 8 : 5, 0, 0, Math.PI * 2); c.fill();
    if (strong) [[cx - 12, 0], [cx + 10, 5], [cx - 6, 10], [cx + 14, 13]].forEach(([x, o]) => { const yy = cy - 4 - ((k + o) % 16); if ((k + o) % 4 < 3) miniSuit(c, id, x, yy); });
  }

  // ---- 高額桌邊效果（邏輯小畫布）----
  // tb：高額百家樂 {kind:'bac', x, y}（80×34）或高額 21 點 {kind:'bj', cx, top}（半圓 rx42 ry32）
  function rimPoints(tb) {
    const pts = [];
    if (tb.kind === 'bac') { const { x, y } = tb; for (let i = 0; i <= 80; i += 4) { pts.push([x + i, y - 1]); } for (let j = 0; j <= 34; j += 4) pts.push([x + 81, y + j]); for (let i = 80; i >= 0; i -= 4) pts.push([x + i, y + 36]); for (let j = 34; j >= 0; j -= 4) pts.push([x - 2, y + j]); }
    else { const { cx, top } = tb; for (let q = 0; q <= 24; q++) { const a = q / 24 * Math.PI; pts.push([Math.round(cx + Math.cos(a) * 44), Math.round(top + Math.sin(a) * 34)]); } }
    return pts;
  }
  function drawTableFx(c, id, tb, t) {
    const k = t || 0, P = rimPoints(tb);
    if (id === 'diamond') {
      // 鑽石閃光：4 顆冰藍十字沿桌邊跑（每格前進 1 點），一顆大的每 8 格一閃
      for (let n = 0; n < 4; n++) { const p = P[(k + n * Math.floor(P.length / 4)) % P.length]; if ((k + n) % 3 === 2) continue; diaSpark(c, p[0], p[1], (k + n) % 8 === 0); }
    }
    if (id === 'spade') {
      // 紫黑小黑桃：3 顆從桌邊往上飄，飄 12 格消失
      for (let n = 0; n < 3; n++) { const p = P[(n * 7 + 3) % P.length]; const o = (k + n * 5) % 12; if (o < 10) miniSuit(c, 'spade', p[0] - 1, p[1] - 4 - o); }
    }
  }
  function diaSpark(c, x, y, big) {
    c.fillStyle = '#BFF0FF'; c.fillRect(x, y - 1, 1, 3); c.fillRect(x - 1, y, 3, 1);
    if (big) { c.fillRect(x, y - 3, 1, 7); c.fillRect(x - 3, y, 7, 1); c.fillStyle = '#FFFFFF'; c.fillRect(x, y, 1, 1); c.fillRect(x - 1, y - 1, 1, 1); c.fillRect(x + 1, y + 1, 1, 1); }
    else { c.fillStyle = '#FFFFFF'; c.fillRect(x, y, 1, 1); }
  }
  // 放大後畫面上的桌邊光（S＝放大倍數，x,y＝邏輯座標中心）；黑桃＝紫，方塊＝冰藍，每 8 格亮暗呼吸一次
  function drawTableGlow(ctx, S, x, y, r, id, t) {
    const a = 0.2 + 0.1 * (((t || 0) >> 2) % 2), rgb = SUITS[id].glow;
    const gr = ctx.createRadialGradient(x * S, y * S, r * S * 0.35, x * S, y * S, r * S);
    gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.7, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gr; ctx.fillRect((x - r) * S, (y - r) * S, r * 2 * S, r * 2 * S);
  }

  // ---- 圖鑑格（34×24 邏輯，同 P4UI.dexCanvas 的版型）；花色貴客的格子底是該花色的深色 ----
  function paintDex(c, id, x, y, mode) {
    const W = c.canvas.width, H = c.canvas.height, S = SUITS[id];
    c.fillStyle = S.dark; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.05)'; for (let j = 0; j < H; j += 4) for (let i = (j >> 2) % 2 * 4; i < W; i += 8) c.fillRect(i, j, 2, 2);
    if (mode !== 'sil') { const gr = c.createRadialGradient(x + 7, y + 16, 1, x + 7, y + 16, 14); gr.addColorStop(0, `rgba(${S.glow},.55)`); gr.addColorStop(1, `rgba(${S.glow},0)`); c.fillStyle = gr; c.fillRect(0, 0, W, H); }
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + 1, y + 16, 12, 2);
    const g = Object.assign({ phase: 0 }, lookOf(id), mode === 'sil' ? { _mode: 'sil' } : {});
    const R = rowsOf(id, 'front', null);
    drawRows(c, R, x + 1, y + 1, g);
    if (mode === 'sil') { c.fillStyle = 'rgba(6,3,2,.45)'; c.fillRect(0, 0, W, H); Px.drawBubbleQ(c, x + 15, y); }
    else badgeAt(c, id, x + 16, y);
  }
  function paintHead(cv, id) {
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); c.imageSmoothingEnabled = false;
    const g = Object.assign({ phase: 0 }, lookOf(id));
    drawRows(c, rowsOf(id, 'front', null), 1, 1, g, 12);
  }

  return { SUITS, ORDER, LOOKS, GLYPH, lookOf, rowsOf, drawFig, drawBadge, badgeAt, glyph, drawAura, miniSuit, drawTableFx, drawTableGlow, diaSpark, paintDex, paintHead };
})();
