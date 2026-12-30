// 事件卡插圖（11 組＋橘貓）：企劃 17、美術規範第 25 節，從 design/mockup-cards.html 搬來（Wanda 的繪圖程式，原樣搬，不改畫法）
// 載入順序：pixel、casinopx、suitpx、p5px、leftpx 之後。js/p4ui.js 開卡時呼叫 CardPx.paint
// CardPx.paint(cv, 卡號, { dealer, guest, seed }, K)   畫一張卡的插圖（150×56 邏輯像素，放大 K 倍；遊戲用 K=2）
// CardPx.CARD[卡號] = [組, 變化]                       換圖只改這張表
// 遠景用 1 倍小人；主角與道具用 2 倍（特寫），同一張圖裡主角和道具的格子一樣大
const CardPx = (() => {
  const OUT = Px.OUT, PAL = Px.PAL, box = Px.box, W = 150, H = 56;
  const R = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const mk = (w, h) => { const o = document.createElement('canvas'); o.width = w; o.height = h; return o; };

  // ---------- 共用工具 ----------
  // 點陣小圖：自動補 1 格外框；k＝放大倍數；line=false 不要外框
  function spr(c, rows, pal, x, y, k = 2, line = true) {
    const h = rows.length, f = (i, j) => j >= 0 && j < h && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    const w = Math.max(...rows.map(r => r.length));
    if (line) { c.fillStyle = OUT; for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!f(i, j) && (f(i - 1, j) || f(i + 1, j) || f(i, j - 1) || f(i, j + 1))) c.fillRect(x + i * k, y + j * k, k, k); }
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { c.fillStyle = pal[r[i]] || OUT; c.fillRect(x + i * k, y + j * k, k, k); } });
  }
  // 小人（預設 2 倍）。look：眼睛看左 -1／右 1；cheer：雙手舉高；back：背影；dealer：荷官制服；max：只畫到第幾列；k：倍數；sad：垂眼
  function fig(c, g, x, y, o = {}) {
    let A = Px.styleRows(o.back ? Px.BASE_BACK : o.dealer ? Px.DEALER_ROWS(false) : Px.BASE_FRONT, g, !!o.back);
    if (o.sad) A[5] = A[5].replace(/e/g, 's');
    if (o.look) [5, 6].forEach(r => { const src = A[r], a = src.split(''); for (let i = 0; i < 12; i++) if (src[i] === 'e') a[i] = 's'; for (let i = 0; i < 12; i++) if (src[i] === 'e') { const t = i + o.look; if (src[t] === 's' || src[t] === 'e') a[t] = 'e'; else a[i] = 'e'; } A[r] = a.join(''); });
    if (o.cheer) A = Px.cheerRows(A);
    const k = o.k || 2, q = mk(18, 22); Px.drawRows(q.getContext('2d'), A, 3, 3, g, o.max == null ? null : o.max);
    c.imageSmoothingEnabled = false; c.drawImage(q, x - 3 * k, y - 3 * k, 18 * k, 22 * k);
  }
  const dl = id => (id && Px.DEALER_LOOKS[id] ? Px.dealerLook(id) : Px.tempDealerLook(1));   // 找不到荷官（被開除）→ 代班荷官
  const gl = (id, s = 5) => Px.typedLook(id || 'clerk', s);
  const bright = (g, s, c) => Object.assign({}, g, { s, c });   // 特寫主角：膚色、上衣換亮一點，才不會跟深色牆混在一起
  // 店內後牆＋木地板（遠景，壓暗）
  function room(c, o = {}) {
    Px.drawFloor(c, W, H, 26); Px.drawWall(c, W, { wallH: 27, shelfX: o.shelf == null ? 112 : o.shelf, artX: o.art == null ? 8 : o.art, lamps: o.lamps || [44, 100] });
    R(c, 0, 0, W, H, `rgba(20,8,0,${o.dim == null ? .38 : o.dim})`);
  }
  // 前景大桌的上半（檯面換色）
  function table(c, F, cx = 75, cy = 56, rx = 72, ry = 17) {
    const E = Px.fillEllipse, M = F.edge;   // M：A4 銅、銀、金桌邊（js/pixel.js TRIM）；沒有＝木邊
    E(c, cx, cy, rx + 1, ry + 1, OUT);
    if (M) { E(c, cx, cy, rx, ry, M.mid); E(c, cx, cy, rx - 1, ry - 1, M.hi); E(c, cx, cy + 1, rx - 2, ry - 1, M.mid); E(c, cx, cy, rx - 5, ry - 3, OUT); E(c, cx, cy, rx - 6, ry - 4, M.pad); E(c, cx, cy, rx - 9, ry - 5, M.ring); }
    else { E(c, cx, cy, rx, ry, PAL.rail); E(c, cx, cy - 1, rx - 3, ry - 2, PAL.railHi); E(c, cx, cy, rx - 3, ry - 2, PAL.rail); E(c, cx, cy, rx - 6, ry - 4, PAL.trackHi); E(c, cx, cy + 1, rx - 6, ry - 4, PAL.track); }
    E(c, cx, cy, rx - 10, ry - 6, OUT); E(c, cx, cy + 1, rx - 11, ry - 6, F.felt); E(c, cx, cy + 2, rx - 22, ry - 9, F.hi);
  }
  const FELT = { omaha: Px.GAME.omaha, short: Px.GAME.short, blackjack: Px.GAME.blackjack, baccarat: Px.GAME.baccarat, sg: { felt: '#6E4A1A', hi: '#8A5E24' }, nn: { felt: '#5E2450', hi: '#7A3068' } };
  // A4：卡片指定了哪一桌 → 德州桌照那桌的桌布、桌邊；沒指定＝草綠、木邊（和以前一樣）
  const holdem = o => { const F = Px.feltOf(o.tier), M = Px.edgeOf(o.trim); return { felt: F.felt, hi: F.hi, edge: M.hi ? M : null }; };
  // 櫃台（前景）
  function counter(c, y, x = 0, w = W) { R(c, x, y - 1, w, H, OUT); R(c, x, y, w, 5, '#B07040'); R(c, x, y, w, 1, '#D08A48'); R(c, x, y + 5, w, 1, OUT); R(c, x, y + 6, w, H, PAL.chairWood); R(c, x, y + 9, w, 1, PAL.brass); for (let i = x + 18; i < x + w; i += 30) R(c, i, y + 11, 1, H, '#5E3820'); }
  // 正面撲克牌 13×19（1 倍細節；d=null 畫牌背；ghost＝虛線的「不見的牌」）
  const DIG = { 2: ['xx.', '..x', '.x.', 'x..', 'xxx'], 3: ['xx.', '..x', '.x.', '..x', 'xx.'], 4: ['x.x', 'x.x', 'xxx', '..x', '..x'], 5: ['xxx', 'x..', 'xx.', '..x', 'xx.'], 9: ['xxx', 'x.x', 'xxx', '..x', 'xx.'], K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'], A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'], Q: ['xxx', 'x.x', 'x.x', 'xxx', '..x'], J: ['..x', '..x', '..x', 'x.x', '.x.'] };
  function card(c, x, y, d, suit, ghost) {
    const red = suit === 'heart' || suit === 'diamond';
    if (ghost) { R(c, x, y, 13, 19, 'rgba(8,20,12,.45)'); c.fillStyle = '#FFF1D6'; for (let i = 0; i < 13; i += 3) { c.fillRect(x + i, y, 2, 1); c.fillRect(x + i, y + 18, 2, 1); } for (let j = 0; j < 19; j += 3) { c.fillRect(x, y + j, 1, 2); c.fillRect(x + 12, y + j, 1, 2); } }
    else {
      R(c, x - 1, y - 1, 15, 21, OUT); R(c, x, y, 13, 19, d ? PAL.card : PAL.cardBack);
      if (!d) { c.fillStyle = '#F08A7A'; for (let j = 2; j < 18; j += 4) for (let i = 2; i < 12; i += 4) c.fillRect(x + i, y + j, 2, 2); return; }
      R(c, x, y + 18, 13, 1, '#E8CFA6');
    }
    const col = ghost ? '#FFF1D6' : red ? '#D9302A' : '#1E1210'; c.fillStyle = col;
    DIG[d].forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === 'x') c.fillRect(x + 2 + i, y + 2 + j, 1, 1); });
    SuitPx.glyph(c, suit, x + 3, y + 9, col);
  }
  const chips = (c, x, y, n, col) => { for (let i = 0; i < n; i++) { R(c, x - 1, y - i * 3 - 1, 12, 5, OUT); R(c, x, y - i * 3, 10, 3, col); R(c, x + 2, y - i * 3, 2, 3, '#FFF1D6'); R(c, x + 7, y - i * 3, 2, 3, '#FFF1D6'); } };
  // 情緒小符號：汗、怒、愛心、問號、驚嘆號、音符、破碎的心、想睡
  const MARK = {
    sweat: [['..b..', '.bbb.', 'bbbbb', 'bbblb', '.bbb.'], { b: '#6AB8F0', l: '#E8F6FF' }], anger: [['.r.r.', 'rr.rr', '.....', 'rr.rr', '.r.r.'], { r: '#FF5A47' }],
    heart: [['r.r', 'rrr', '.r.'], { r: '#F0506A' }], q: [['yyy', '..y', '.yy', '...', '.y.'], { y: '#FFE08A' }], ex: [['y', 'y', 'y', '.', 'y'], { y: '#FFE08A' }],
    note: [['.nn', '.n.', '.n.', 'nn.', 'nn.'], { n: '#FFE08A' }], broke: [['rr.rr', 'rrr.r', '.r.r.', '..r..'], { r: '#F0506A' }], z: [['zzzz', '..zz', '.zz.', 'zzzz'], { z: '#CFE4FF' }] };
  const mark = (c, id, x, y, k = 2) => spr(c, MARK[id][0], MARK[id][1], x, y, k);
  const lines = (c, pts, col) => pts.forEach(([x, y, w, h]) => R(c, x, y, w, h, col || 'rgba(255,241,214,.8)'));
  const confetti = (c, y1 = 30, s = 3) => { const r = Px.rng(s), cs = ['#E04A3A', '#4CAF50', '#3D7BE0', '#E86AA0', '#FFF1D6']; for (let i = 0; i < 34; i++) R(c, Math.floor(r() * W), Math.floor(r() * y1), 2, 2, cs[i % 5]); };

  // ---------- 道具（畫的時候放大 2 倍；全部自動補外框）----------
  const P = {
    cake: [['..f...f...f..', '..c...c...c..', '..c...c...c..', '.wwwwwwwwwww.', 'wwwwwwwwwwwww', 'wrwwwrwwwrwww', 'pwppwppwppwpp', 'ppppppppppppp', 'wwwwwwwwwwwww', 'ppppppppppppp', 'ddddddddddddd'], { f: '#FFB03A', c: '#6AB8F0', w: '#FFF6E8', r: '#E04A3A', p: '#F4A6B8', d: '#C97A90' }],
    drink: [['.....rr', '....r..', 'wbbbbbw', 'wblbbbw', 'wbbblbw', 'wbbbbbw', 'wblbbbw', '.wbbbw.', '..wbw..', '...w...', '.wwwww.'], { r: '#FF7AB6', w: '#DDF4FF', b: '#35B8FF', l: '#C8F4FF' }],
    rice: [['..mmmmmm..', '.mmbmyymm.', 'mmbmmyymbm', 'wwwwwwwwww', 'wuwwuwwuww', '.wwwwwwww.', '..wwwwww..'], { m: '#7A3E1A', b: '#B8743A', y: '#F2C14E', w: '#FFF1D6', u: '#3D7BE0' }],
    tira: [['bbbbbbb', 'ccccccc', 'mmmmmmm', 'ccccccc'], { b: '#5A3218', c: '#F5E6C0', m: '#9A6238' }],
    bento: [['wwwwwwwwwww', 'wwwwrwwwwww', 'ddddrdddddd', 'ddddrdddddd'], { w: '#E8C890', d: '#B8854A', r: '#D9483A' }],
    laptop: [['ggggggggggggg', 'gsssssssssssg', 'gsyysssgggssg', 'gssysssssssgg'.replace('gg', 'sg'), 'gsyysssgggssg', 'gssysssssssgg'.replace('gg', 'sg'), 'gsyysssgggssg', 'gsssssssssssg', 'ggggggggggggg', 'kkkkkkkkkkkkk'], { g: '#9CA6B4', s: '#1E3A5A', y: '#FFE08A', k: '#C8D0DC' }],
    pot: [['..ee...ee...ee..', '.ewee.ewee.ewee.', '.eeee.eeee.eeee.', '.bbbbbbbbbbbbbb.', 'hkkkkkkkkkkkkkkh', 'h.kkkkkkkkkkkk.h', '..kkkkkkkkkkkk..', '..kddddddddddk..'], { e: '#D08A4A', w: '#F2C48A', b: '#6A3818', k: '#8A939E', d: '#6A727C', h: '#5A3218' }],
    cup: [['.....r.', 'wwwwrww', 'wooooow', 'wooooow', 'wooooow', '.wooow.', '.wwwww.'], { r: '#E04A3A', w: '#E8F4FF', o: '#E08A2E' }],
    cocoa: [['wwwwww..', 'cbbbbcoo', 'cccccc.o', 'crccrcoo', 'cccccc..', '.cccc...'], { w: '#FFFFFF', c: '#FFF1D6', b: '#6B3A1E', r: '#D9483A', o: '#E8CFA6' }],
    cookies: [['..yy.yy.yy..', '.ybyyybyyby.', 'yyyyyyyyyyyy', 'wwwwwwwwwwww', '..wwwwwwww..'], { y: '#E0A860', b: '#5A3218', w: '#E8EEF6' }],
    flag: [['prrrrr.', 'prrwrrr', 'prrrrr.', 'p......', 'p......', 'p......', 'p......', 'p......', 'p......'], { p: '#C8A060', r: '#E04A3A', w: '#FFF1D6' }],
    leaflet: [['wwwwww', 'wrrrrw', 'wwwwww', 'wggggw', 'wggggw', 'wwwwww'], { w: '#FFF1D6', r: '#D9483A', g: '#B39270' }],
    phone: [['.kkkkkkkkk.', 'kkk.....kkk', 'kk.......kk', '...rrrrr...', '..rrwwwrr..', '.rrwwkwwrr.', '.rrrwwwrrr.', 'rrrrrrrrrrr', 'rrrrrrrrrrr'], { k: '#3A3A44', r: '#A82A3C', w: '#FFF1D6' }],
    shuffler: [['....wwwww....', '....wwwww....', 'kkkkkkkkkkkkk', 'khhhhhhhhhhhk', 'kbbbbbbbbbbbk', 'kbssssbbgbrbk', 'kbssssbbbbbbk', 'kbbbbbbbbbbbk', 'kbdddddddddbk', 'kbdwwwwwwwdbk', 'kbdddddddddbk', 'kkkkkkkkkkkkk', '.nn.......nn.', '.nn.......nn.'], { w: '#FFF1D6', k: '#2A3440', h: '#9FB4C8', b: '#5A7088', s: '#8AF0C0', g: '#7EE07A', r: '#FF5A47', d: '#1E2832', n: '#8A8A92' }],
    trophy: [['..ggggggggg..', 'gglgggggggdgg', 'g.lgggggggd.g', 'g.lgggrgggd.g', 'g.lggrrrggd.g', '.gglggrggdgg.', '...lgggggd...', '....lgggd....', '.....lgd.....', '....lgggd....', '..wwwwwwwww..', '..wwwwwwwww..'], { g: '#F2B83A', l: '#FFF0B0', d: '#B87A1E', r: '#D9302A', w: '#6B3A1E' }],
    form: [['...kkk...', 'bbbkkkbbb', 'bwwwwwwwb', 'bwrrrrrwb', 'bwwwwwwwb', 'bwgggggwb', 'bwwwwwwwb', 'bwgggwwwb', 'bwwwwwwwb', 'bbbbbbbbb'], { k: '#8A939E', b: '#9C6534', w: '#FFF6E8', r: '#D9483A', g: '#B39270' }],
    badge: [['b.....b', '.b...b.', '..b.b..', '...b...', 'uuuuuuu', 'uuuwuuu', 'wwwwwww', 'wsswggw', 'wsswwww', 'wwwwggw', 'wwwwwww'], { b: '#D9483A', u: '#3D7BE0', w: '#FFF6E8', s: '#E0A878', g: '#B39270' }],
    basket: [['...r.p.y...', '.y.rrpyyr..', '.yyprrrppy.', 'gprryyprrpg', 'grpprryyprg', '.gyrrpprrg.', '..gggggggg.', '...tttttt..', '...tdtdtd..', '...tttttt..', '....w..w...', '...w....w..', '..w......w.'], { r: '#E04A3A', p: '#F4A6C8', y: '#FFE070', g: '#3E8A48', t: '#C89858', d: '#9A6A34', w: '#8A5A30' }],
    mega: [['......rr', '....wwrr', '..wwwwrr', 'kkwwwwrr', 'kkwwwwrr', '..wwwwrr', '..k.wwrr', '..kk..rr'], { r: '#E04A3A', w: '#F5EBD8', k: '#3A3A40' }],
    gift: [['..rr.rr..', '...rrr...', 'ppppppppp', 'pppprpppp', 'rrrrrrrrr', 'pppprpppp', 'pppprpppp'], { p: '#F5E0B8', r: '#D9483A' }],
    fruit: [['....g....', '.rr.yy.o.', 'rrryyyyoo', 'rrryyyooo', 'ttttttttt', 'tdtdtdtdt', '.ttttttt.'], { g: '#3E8A48', r: '#E04A3A', y: '#FFD84A', o: '#F08A2E', t: '#C89858', d: '#8A5A30' }],
    plugs: [['.oo.....oo.', 'oooo...oooo', 'oooo...oooo', '.dd.....dd.', '.dd.....dd.', '.b.......b.', '..bb...bb..', '....bbb....'], { o: '#FF9A3A', d: '#D06A1E', b: '#6AB8F0' }],
    cam: [['..kkk....', 'kkkkkkkkk', 'kkkwwwkkr', 'kkwbbbwkk', 'kkwblbwkk', 'kkkwwwkkk'], { k: '#3A3A44', w: '#C8C8D0', b: '#2A5A8A', l: '#BFEAF5', r: '#FF5A47' }],
    mob: [['kkkkk', 'kbbbk', 'kbwbk', 'kbbbk', 'kbbbk', 'kkkkk'], { k: '#3A3A44', b: '#6AB8F0', w: '#FFFFFF' }],
    chair: [['wwwwwwwwwww', 'wcccccccccw', 'wccccxccccw', 'wcccxcccccw', 'wccccxccccw', 'wwwwwwwwwww', '.w.......w.', 'ccccccccccc', 'wwwwwwwwwww', 'w.........w', 'w.........w', 'w.........w'], { w: '#9C6534', c: '#B5452E', x: '#FFE8C0' }],
    note: [['wwwwwwwwwww', 'wwrrwrrwwww', 'wwrrrrrwggw', 'wwwrrrwwggw', 'wwwwrwwwwww', 'wgggggggwww', 'wwwwwwwwwww', 'wgggggwwwww', 'wwwwwwwwwww'], { w: '#FFF6E8', r: '#E04A3A', g: '#B39270' }],
    medal: [['r.....r', '.r...r.', '..rrr..', '.ggggg.', 'gglllgg', 'gglgggg', 'ggggggg', '.ggggg.'], { r: '#3D7BE0', g: '#F2B83A', l: '#FFF0B0' }],
    candle: [['.f.', '.f.', '.y.', '.y.', 'www', 'www', 'www', 'www'], { f: '#FF9A3A', y: '#FFF6C8', w: '#FFF1D6' }],
    chat: [['kkkkkkkkkkk', 'kbbbbbbbbbk', 'kbwwwwbbbbk', 'kbbbbbbbbbk', 'kbbbbggggbk', 'kbbbbbbbbbk', 'kbwwwwwbbbk', 'kbbbbbbbbbk', 'kbbbbbgggbk', 'kbbbbbbbbbk', 'kkkkkkkkkkk'], { k: '#3A3A44', b: '#24405A', w: '#FFF1D6', g: '#7EE07A' }],
    nightcap: [['.....aaa....', '...aaaaaa...', '..aaaaaaaaaw', '.aaaaaaaaaww', '.wwwwwwwwww.'], { a: '#5A7AB0', w: '#FFF1D6' }],
    bolt: [['...yyyy', '..yyyy.', '.yyyy..', 'yyyyyy.', '...yyy.', '..yyy..', '..yy...', '.yy....', '.y.....'], { y: '#FFE070' }],
    cloud: [['..bbbb..', '.bbbbbb.', '..b.b.b.'], { b: '#7A8AA0' }],
    star: [['..y..', '.yyy.', 'yyyyy', '.yyy.', '.y.y.'], { y: '#FFE070' }],
  };
  const prop = (c, id, x, y, k = 2) => spr(c, P[id][0], P[id][1], x, y, k);
  function envelope(c, x, y, seal, wax, hi) {   // 60×34 大信封＋火漆（seal：花色；wax：火漆色；hi：亮色）
    R(c, x - 2, y - 2, 64, 38, OUT); R(c, x, y, 60, 34, '#F6E6C4'); R(c, x, y + 32, 60, 2, '#C9A878');
    c.fillStyle = '#E4CFA0'; for (let i = 0; i < 22; i += 2) { c.fillRect(x + i, y + 32 - i / 2, 2, 2); c.fillRect(x + 58 - i, y + 32 - i / 2, 2, 2); }
    c.fillStyle = '#B8935E'; for (let i = 0; i < 30; i += 2) { const q = Math.floor(i * .6); c.fillRect(x + i, y + q, 2, 2); c.fillRect(x + 58 - i, y + q, 2, 2); }
    spr(c, ['..xxxxxx..', '.xxxxxxxx.', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', 'xxxxxxxxxx', '.xxxxxxxx.', '..xxxxxx..'], { x: wax }, x + 20, y + 9, 2); R(c, x + 24, y + 9, 12, 2, hi);
    const q = mk(7, 7); SuitPx.glyph(q.getContext('2d'), seal, 0, 0, '#FFF1D6'); c.drawImage(q, x + 23, y + 13, 14, 14);
  }

  // ---------- 橘貓「同花」：插圖裡 2 倍，店裡走動 1 倍 ----------
  const CP = { o: '#F09A3E', d: '#C0661E', w: '#FFF4E0', e: '#1E1210', p: '#F08A7A', l: '#8A3A2A' };
  const HEAD = ['.o........o.', '.oo......oo.', '.opo....opo.', '.oooddddooo.', 'oooooddooooo', 'ooeooooooeoo', 'ooeoowwooeoo', 'ddoowppwoodd', '.ooowllwooo.', '..oowwwwoo..'];
  const closed = () => { const a = HEAD.slice(); a[5] = 'oooooooooooo'; a[6] = 'oeeeowwoeeeo'; return a; };
  const meow = () => { const a = HEAD.slice(); a[7] = 'ddoowppwoodd'; a[8] = '.oowllllwoo.'; a[9] = '..owlpplwo..'; return a; };
  const SITB = ['..oowwwwoo....', '.ooowwwwooo...', '.dooowwoood.oo', 'ooooowwooooo.o', 'dooooooooood.d', 'oooowoowooooo.', '.wwwodddowww..'];
  const CAT = {
    sit: () => HEAD.concat(SITB),
    meow: () => meow().concat(SITB),
    lie: sl => { const b = ['', '', '', '', '...oooooo..', '.odoodoodooo', 'oodoodoodoooo', 'oodoodoodoooood', 'oooooooooooooood', 'oooooooooooooooo']; return (sl ? closed() : HEAD).map((x, i) => x + b[i]).concat(['.wwwooooooooooooooddddo.', '.wwwwoooooooooodwwwwoo..']); },
    ball: f => [...(f ? ['..................'] : []), '.......ooooooo....', '.....oodoodoodoo..', '.o.o.oodoodoodoo..', '.oooooodoodoodooo.', ...(f ? [] : ['oodoooooooooooooo.']), 'ooooooooooooooooo.', 'oeeoeeooooooooooo.', 'owppwooooooooodd..', '.wwwwdddddddddd...'],
    walk: f => ['d..............o..o', 'dd.............oooo', '.o............odddo', '.o............oooeo', '.oo.ooooooooooooopp'.slice(0, 19), '..oodoodoodooooowww', '..oodoodoodooooooo.', '..ooooooooooooooo..', '..oowwwwwwwwwoooo..', ...(f ? ['..ooo.oo..ooo.oo...', '.oo....oo.oo...oo..', '.ww....ww.ww...ww..'] : ['...ooo.....oooo....', '...oooo....oooo....', '...wwww....wwww....'])],
  };
  const cat = (c, pose, x, y, k = 1, f = 0) => spr(c, CAT[pose](f), CP, x, y, k);

  // 店裡走動用的小貓（1 倍；比客人小）：walk 兩格、ball 睡覺兩格、meow 坐著喵。頭朝右，往左走時左右翻轉
  const STORE = {
    walk: f => ['.........o...o', '.d.......oo.oo', 'd........ooooo', 'o........oeoeo', 'o.odododowwpww', '.ooooooooowww.', '..oooooooooo..', '..ooooooooow..', ...(f ? ['..oo.o...o.oo.', '..w..w...w..w.'] : ['...oo.....oo..', '...ww.....ww..'])],
    ball: f => f ? ['.............', 'o.o.ooooo....', 'oodooodododo.', 'oeeoooooooooo', 'owpwooooooodd', '.wwwddddddd..'] : ['....oooooo...', 'o.oododododo.', 'oodooodododoo', 'oeeoooooooooo', 'owpwooooooodd', '.wwwddddddd..'],
    meow: () => ['o......o..', 'oo....oo..', 'oooddooo..', 'oeooooeo..', 'oowppwoo..', 'oowllwoo.o', '.oollooo.d', '.oowwoooo.', 'oowwwwooo.', 'owwoowwoo.'],
  };

  // ---------- 街景（A6、A11 共用）----------
  function lamp(c, x, on = true) { R(c, x - 1, 13, 4, 33, OUT); R(c, x, 14, 2, 32, '#3A4450'); R(c, x - 5, 9, 12, 6, OUT); R(c, x - 4, 10, 10, 4, on ? '#FFE9A8' : '#4A5058'); }
  function house(c, x, w, col, hi) { R(c, x, 4, w, 42, OUT); R(c, x + 1, 5, w - 2, 41, col); R(c, x + 1, 5, w - 2, 1, hi); for (let y = 9; y < 44; y += 4) R(c, x + 1, y, w - 2, 1, 'rgba(0,0,0,.18)'); }
  function win(c, x, y, w, h, lit) { R(c, x - 1, y - 1, w + 2, h + 2, OUT); R(c, x, y, w, h, lit ? '#FFD07A' : '#2A3448'); R(c, x + (w >> 1), y, 1, h, OUT); R(c, x, y + (h >> 1), w, 1, OUT); }
  // 82 寬的店面：body 牆色、sign 招牌底、door 門簾三色、aw 遮陽棚兩色、lit 有沒有電
  function shop(c, x, o) {
    house(c, x, 82, o.body, o.hi);
    R(c, x + 16, 5, 50, 11, OUT); R(c, x + 17, 6, 48, 9, o.sign); R(c, x + 17, 6, 48, 1, o.signHi);
    ['spade', 'heart', 'club'].forEach((s, i) => SuitPx.glyph(c, s, x + 26 + i * 11, 7, !o.lit ? '#5A6A60' : i === 1 ? '#FF8A7A' : '#FFE9A8'));
    R(c, x + 1, 17, 80, 1, OUT); for (let i = 0; i < 80; i++) { const q = Math.floor(i / 8); R(c, x + 1 + i, 18, 1, i % 8 === 0 || i % 8 === 7 ? 5 : 6, o.aw[q % 2]); }
    win(c, x + 6, 27, 20, 13, o.lit); win(c, x + 56, 27, 20, 13, o.lit);
    if (o.lit) [x + 9, x + 18, x + 59, x + 68].forEach(a => { R(c, a + 1, 32, 4, 4, '#7A4A20'); R(c, a, 36, 6, 4, '#7A4A20'); });
    R(c, x + 31, 25, 20, 21, OUT); R(c, x + 32, 26, 18, 20, PAL.brass); for (let i = 0; i < 16; i++) R(c, x + 33 + i, 27, 1, 19, i % 4 === 0 ? o.door[2] : i % 4 < 3 ? o.door[0] : o.door[1]); R(c, x + 41, 27, 1, 19, OUT);
  }
  const HOME = { body: '#6A3E26', hi: '#8A5636', sign: '#1E4A36', signHi: '#2E6A4E', door: ['#8A2232', '#6E1A28', '#C0435A'], aw: ['#F5EBD8', '#B5342A'] };
  const RIVAL = { body: '#3E3466', hi: '#5A4C8A', sign: '#7A1E5A', signHi: '#C04A9A', door: ['#2A5A8A', '#1E4468', '#5A9AD0'], aw: ['#F5EBD8', '#5A48A8'], lit: true };
  function street(c, mode) {
    const lit = mode !== 'dark';
    R(c, 0, 0, W, 46, mode === 'cold' ? '#3A5474' : mode === 'rain' ? '#33414E' : '#161C38');
    house(c, -2, 34, '#4A5A5A', '#6A7E7C'); win(c, 5, 8, 8, 7, lit); win(c, 18, 8, 8, 7, false);   // 左：雜貨店
    R(c, 0, 18, 32, 1, OUT); for (let i = 0; i < 32; i++) R(c, i, 19, 1, 5, ((i / 5) | 0) % 2 ? '#F5EBD8' : '#3E8A60');
    R(c, 2, 26, 27, 20, OUT); R(c, 4, 28, 23, 10, lit ? '#E8B868' : '#2A3448'); ['#E04A3A', '#F2C14E', '#7AB848', '#F08A2E'].forEach((k, i) => { R(c, 4 + i * 6, 35, 5, 3, k); R(c, 4 + i * 6, 41, 5, 3, k); }); R(c, 4, 38, 23, 2, '#9C6534'); R(c, 4, 44, 23, 2, '#9C6534');
    house(c, 118, 34, '#6E5A48', '#8E7860'); win(c, 124, 9, 8, 8, lit); win(c, 138, 9, 8, 8, lit); win(c, 124, 25, 8, 8, false); R(c, 137, 26, 11, 20, OUT); R(c, 138, 27, 9, 19, '#3E5A6A');
    shop(c, 34, Object.assign({}, HOME, { lit }));
    R(c, 0, 45, W, 1, OUT); R(c, 0, 46, W, 5, '#8A8078'); R(c, 0, 46, W, 1, '#A89C90'); for (let x = 7; x < W; x += 14) R(c, x, 46, 1, 5, '#6A625C'); R(c, 0, 51, W, 5, '#2E2E36'); R(c, 0, 51, W, 1, OUT);
  }

  // ---------- 11 組 ----------
  const A = {
    // A1 荷官站在桌邊特寫
    A1(c, v, o) {
      const g = dl(o.dealer); room(c, { art: 10, shelf: 108 });
      if (v === 'cake') [[8, 'd_kai'], [26, 'd_rain'], [122, 'd_bear'], [136, 'd_fang']].forEach(([x, id]) => { if (id !== o.dealer) fig(c, dl(id), x, 22, { dealer: true, k: 1, cheer: true }); });
      fig(c, g, 56, 9, { dealer: true, max: 14, look: v === 'cake' ? 1 : v === 'wrist' ? 1 : 0 });
      table(c, holdem(o));
      if (v === 'cake') { prop(c, 'cake', 88, 27); mark(c, 'note', 42, 8); mark(c, 'heart', 86, 8); return { glow: [[100, 26, 26, .45]] }; }
      if (v === 'wrist') {   // 舉起的手＋藍色護腕
        spr(c, ['.s.s.s.', '.s.s.s.', '.sssss.', 'ssssss.', '.sssss.', '.bbbbb.', '.bnnnb.', '.bbbbb.', '.wwwww.', '.wwwww.', '.kkkkk.'], { s: g.s, b: '#3D7BE0', n: '#9CC4FF', w: '#F5EBD8', k: '#2A2630' }, 86, 14);
        lines(c, [[104, 14, 6, 2], [106, 22, 7, 2], [104, 30, 6, 2], [80, 24, 4, 2]], '#FF7A5A'); mark(c, 'sweat', 46, 12); }
      if (v === 'extra') { card(c, 44, 37, 'K', 'spade'); card(c, 60, 37, 'K', 'heart'); card(c, 102, 18, 'A', 'diamond'); lines(c, [[84, 38, 5, 2], [90, 34, 5, 2], [95, 30, 5, 2]]); mark(c, 'ex', 122, 14); mark(c, 'sweat', 46, 12); }
      if (v === 'try') { [['9', 'spade'], ['J', 'heart'], ['Q', 'club'], ['K', 'diamond'], ['A', 'spade']].forEach(([d, s], i) => card(c, 86 + i * 9, 32 - [0, 3, 4, 3, 0][i], d, s)); mark(c, 'ex', 44, 12); }
    },
    // A2 吧台與廚房出菜口：遠景出菜口、菜單板；店員＋餐點 2 倍
    A2(c, v) {
      R(c, 0, 0, W, H, '#5A3A22'); for (let y = 0; y < 48; y += 6) for (let x = (y / 6 % 2) * 6; x < W; x += 12) R(c, x, y, 6, 6, '#674529');
      if (v === 'rice') P5Px.drawFridge(c, 114, 4); else P5Px.drawPass(c, null, v === 'cake6' ? 200 : 94, 6, true);
      if (v !== 'rice') P5Px.drawMenuBoard(c, v === 'cake6' ? 200 : 4, 5); R(c, 0, 0, W, H, 'rgba(20,8,0,.32)');
      const st = (id, x, y) => { const q = mk(18, 22), k = q.getContext('2d'); if (id === 'xing') LeftPx.drawAxing(k, 3, 3); else P5Px.drawStaff(k, id === 'mai' ? MAI : PANG, 3, 3); c.drawImage(q, x - 6, y - 6, 36, 44); };
      if (v === 'drink') { st('mai', 40, 9); counter(c, 40); prop(c, 'drink', 76, 17); Px.drawSpark(c, 71, 16, true); Px.drawSpark(c, 96, 26, true); prop(c, 'cup', 14, 27); return { glow: [[84, 28, 26, .3, '60,170,255']] }; }
      if (v === 'rice') { st('pang', 8, 10); mark(c, 'sweat', 38, 8); counter(c, 45); [[70, 6], [59, 19], [81, 19], [48, 32], [70, 32], [92, 32]].forEach(([x, y]) => prop(c, 'rice', x, y)); return; }
      if (v === 'cake6') { st('xing', 14, 9); counter(c, 43); R(c, 44, 13, 66, 30, OUT); R(c, 46, 15, 62, 28, '#9CC8E0'); R(c, 46, 15, 62, 2, '#E8F4FF'); R(c, 46, 28, 62, 2, '#E8EEF6'); for (let i = 0; i < 6; i++) spr(c, P.tira[0], P.tira[1], 49 + (i % 3) * 20, i < 3 ? 19 : 34, 2); fig(c, gl('npc:f_office', 3), 118, 9, { look: -1, max: 15 }); mark(c, 'ex', 143, 2); R(c, 112, 43, 38, 5, '#B07040'); R(c, 112, 43, 38, 1, '#D08A48'); R(c, 112, 48, 38, 1, OUT); R(c, 112, 49, 38, 9, PAL.chairWood); R(c, 112, 52, 38, 1, PAL.brass); return; }
      if (v === 'snack') { fig(c, gl('student'), 18, 12, { max: 14, look: 1 }); counter(c, 42); prop(c, 'cookies', 52, 32); prop(c, 'cocoa', 84, 30); prop(c, 'rice', 110, 28); mark(c, 'ex', 48, 14); }
    },
    // A3 門口與櫃台：左邊大門、右邊櫃台（遠景），客人＋手上的東西 2 倍
    A3(c, v, o) {
      Px.drawFloor(c, W, H, 28); R(c, 0, 0, W, 28, PAL.wall); for (let x = 46; x < W; x += 26) { R(c, x, 3, 22, 19, OUT); R(c, x + 1, 4, 20, 17, PAL.wallPanel); R(c, x + 1, 4, 20, 1, '#55331C'); } R(c, 0, 25, W, 2, PAL.trim); R(c, 0, 27, W, 1, OUT);
      R(c, 2, 0, 38, 37, OUT); R(c, 4, 1, 34, 35, PAL.brass); R(c, 6, 3, 30, 33, '#2A4468'); R(c, 6, 24, 30, 12, '#4A4650'); R(c, 8, 10, 10, 14, '#7A5A44'); R(c, 10, 13, 5, 5, '#FFD07A'); R(c, 23, 6, 13, 18, '#5A4A6A'); R(c, 26, 9, 4, 4, '#FFD07A'); R(c, 31, 15, 4, 4, '#FFD07A'); R(c, 20, 3, 2, 33, PAL.brass);
      R(c, 0, 37, 44, 10, OUT); R(c, 1, 38, 41, 8, '#5A3420'); for (let i = 3; i < 41; i += 4) R(c, i, 40, 2, 4, '#8A5A34');   // 地墊
      if (v !== 'tour' && v !== 'couple') { Px.drawGuest(c, { h: '#6B3A1E', s: '#FFD3A8', c: '#2FB5A8', p: '#2E3448', a: '#000', hair: 'long', acc: 'none', phase: 9 }, 130, 18, 'front', null, 13); box(c, 120, 30, 40, 4, '#B07040', '#D08A48'); box(c, 120, 34, 40, 11, PAL.chairWood); R(c, 120, 39, 40, 1, PAL.brass); }
      R(c, 0, 0, W, H, 'rgba(20,8,0,.26)');
      const G = gl(o.guest || ({ bento: 'npc:m_rider', laptop: 'npc:m_gamer', eggs: 'npc:f_granny', newbie: 'npc:f_student', lucky: 'npc:m_student' })[v] || 'clerk', o.seed || 5);
      if (['laptop', 'newbie', 'lucky'].includes(v)) Object.assign(G, { s: '#F2BE90', c: v === 'laptop' ? '#4FA8A0' : v === 'newbie' ? '#F2A0B8' : '#7FB0E8' });
      if (v === 'bento') { fig(c, G, 40, 16); for (let i = 0; i < 5; i++) [68, 93].forEach(x => prop(c, 'bento', x, 45 - i * 9)); mark(c, 'sweat', 30, 14); return; }
      if (v === 'newbie') { fig(c, G, 48, 16, { look: 1 }); card(c, 82, 20, 'A', 'spade'); card(c, 99, 20, '9', 'heart'); chips(c, 82, 50, 1, '#E04A3A'); chips(c, 98, 50, 2, '#3D7BE0'); mark(c, 'q', 72, 1); mark(c, 'sweat', 38, 14); return; }
      if (v === 'couple') { const pc = o.pc || '#A85A48'; fig(c, Px.npcLook('m_couple', 3, pc), 50, 16, { look: 1 }); fig(c, Px.npcLook('f_couple', 6, pc), 104, 16, { look: 1 }); mark(c, 'broke', 84, 6); mark(c, 'anger', 132, 14); mark(c, 'sweat', 40, 16); prop(c, 'cup', 82, 34); return; }
      if (v === 'laptop') { fig(c, G, 46, 16); prop(c, 'laptop', 78, 29); Px.drawSpark(c, 76, 22, true); Px.drawSpark(c, 108, 23, true); return { glow: [[91, 38, 22, .3, '120,200,255']] }; }
      if (v === 'eggs') { fig(c, G, 46, 16); prop(c, 'pot', 76, 34); [[82, 29], [92, 27], [102, 30]].forEach(([x, y]) => { R(c, x, y - 5, 2, 4, 'rgba(255,241,214,.8)'); R(c, x + 2, y - 10, 2, 4, 'rgba(255,241,214,.55)'); R(c, x, y - 15, 2, 4, 'rgba(255,241,214,.3)'); }); mark(c, 'heart', 72, 10); return; }
      if (v === 'whale') { fig(c, gl('techie', 5), 48, 16); mark(c, 'ex', 80, 6); chips(c, 88, 50, 9, '#9B59D0'); chips(c, 101, 50, 6, '#4A4A54'); Px.drawSpark(c, 76, 34, true); return; }
      if (v === 'lucky') { fig(c, G, 48, 18, { cheer: true }); [['#E04A3A', 9], ['#3D7BE0', 6], ['#4CAF50', 3]].forEach(([k, n], i) => chips(c, 78 + i * 13, 50, n, k)); Px.drawSpark(c, 96, 20, true); Px.drawSpark(c, 112, 28, true); return; }
      if (v === 'fair') { fig(c, gl('npc:f_auntie', 4), 50, 16); prop(c, 'leaflet', 80, 24); prop(c, 'leaflet', 88, 32); prop(c, 'leaflet', 98, 26); for (let i = 0; i < 30; i++) if (i % 6 < 5) R(c, 6 + i, 4, 1, 4 - Math.abs(i % 6 - 2), ['#E04A3A', '#FFE070', '#4CAF50', '#3D7BE0', '#E86AA0'][(i / 6 | 0) % 5]); return; }
      if (v === 'tour') { [[90, 'npc:m_pack', 2], [118, 'npc:f_pack', 5]].forEach(([x, id, s]) => fig(c, gl(id, s), x, 16)); fig(c, gl('tourist'), 60, 16); prop(c, 'flag', 44, 8); return; }
      if (v === 'birthday') { fig(c, gl(o.guest || 'teacher'), 48, 16); prop(c, 'cake', 80, 30); mark(c, 'note', 72, 6); mark(c, 'note', 110, 12); return { glow: [[93, 28, 24, .45]] }; }
    },
    // A4 兩位常客面對面，中間一張桌（換人就好）
    A4(c, v, o) {
      room(c, { art: 62, shelf: 4, lamps: [44, 104], dim: v === 'duel' ? .3 : .38 });
      const [a, b] = o.pair || ({ duel: ['pro', 'shark'], date: ['clerk', 'ol'], fight: ['driver', 'npc:m_uncle'], shark: ['shark', 'student'] })[v];
      if (v === 'duel') { ['owl', 'mom', 'student', 'teacher'].forEach((id, i) => Px.drawGuest(c, gl(id, i), 45 + i * 16, 18 + (i % 2) * 2, 'front', null, 13)); R(c, 0, 0, W, H, 'rgba(20,8,0,.3)'); }
      fig(c, gl(a), 14, 10, { look: 1, max: 15 }); fig(c, gl(b, 7), 112, 10, { look: -1, max: 15 });
      table(c, holdem(o), 75, 56, 58, 18);
      if (v === 'duel') { card(c, 40, 37, null); card(c, 46, 38, null); card(c, 90, 37, null); card(c, 96, 38, null); chips(c, 70, 50, 3, '#E04A3A'); prop(c, 'bolt', 71, 14); }
      if (v === 'date') { prop(c, 'cocoa', 50, 36); prop(c, 'cup', 84, 34); mark(c, 'heart', 72, 14); mark(c, 'sweat', 5, 14); }
      if (v === 'fight') { chips(c, 48, 47, 1, '#E04A3A'); chips(c, 68, 45, 1, '#3D7BE0'); chips(c, 60, 51, 1, '#F2C14E'); chips(c, 86, 49, 1, '#4CAF50'); prop(c, 'bolt', 71, 12); mark(c, 'anger', 4, 10); mark(c, 'anger', 140, 10); }
      if (v === 'shark') { chips(c, 42, 49, 9, '#E04A3A'); chips(c, 55, 49, 7, '#3D7BE0'); chips(c, 68, 49, 4, '#4CAF50'); chips(c, 98, 48, 1, '#E04A3A'); mark(c, 'sweat', 140, 8); }
    },
    // A5 櫃台上一封花色火漆信
    A5(c, v, o) {
      room(c, { art: 60, shelf: 112, dim: .5 }); counter(c, 38);
      if (v === 'diamond') { envelope(c, 45, 14, 'diamond', '#C0282A', '#F0706A'); card(c, 114, 24, 'A', 'diamond'); card(c, 124, 27, 'K', 'diamond'); chips(c, 14, 48, 6, '#3A8AB0'); chips(c, 28, 50, 4, '#E04A3A'); Px.drawSpark(c, 108, 12, true); Px.drawSpark(c, 40, 20, true); return { glow: [[75, 32, 34, .2, '150,225,255']] }; }
      if (v === 'club') { fig(c, dl(o.dealer), 10, 8, { dealer: true, max: 15, look: 1 }); counter(c, 40); envelope(c, 56, 15, 'club', '#1E6A48', '#4CC08A'); mark(c, 'sweat', 2, 10); mark(c, 'q', 128, 16); return; }
      const p = v === 'party'; fig(c, gl(p ? 'boss' : 'tycoon'), 10, 8, { max: 15, look: 1 }); counter(c, 40); prop(c, 'phone', 54, 24); lines(c, [[78, 18, 5, 2], [80, 23, 5, 2], [47, 20, 5, 2]], '#FFE08A');
      if (p) { chips(c, 94, 49, 8, '#E04A3A'); chips(c, 107, 49, 6, '#9B59D0'); chips(c, 120, 49, 7, '#4CAF50'); }
      else { R(c, 90, 20, 46, 26, OUT); R(c, 92, 22, 42, 22, '#F5EBD8'); R(c, 92, 22, 42, 3, '#8A2232'); SuitPx.glyph(c, 'spade', 109, 29, '#1E1210'); R(c, 97, 39, 32, 1, '#B39270'); }   // 訂位立牌
    },
    // A6 店門口街景：同一張圖換天氣
    A6(c, v) {
      street(c, v);
      const walk = (id, x, s) => Px.drawGuest(c, gl(id, s), x, 34, 'front', null);
      if (v === 'cold') {
        lamp(c, 114); walk('clerk', 52, 3); walk('mom', 92, 4); walk('teacher', 12, 2);
        c.fillStyle = 'rgba(80,140,220,.2)'; c.fillRect(0, 0, W, H);
        [[52, '#F0503A'], [92, '#4A8AF0'], [12, '#5AC060']].forEach(([x, k]) => { R(c, x + 1, 42, 10, 3, OUT); R(c, x + 2, 42, 8, 2, k); R(c, x + 7, 43, 2, 6, k); });   // 圍巾
        [[65, 40], [105, 40], [25, 40]].forEach(([x, y]) => { R(c, x, y, 4, 2, 'rgba(240,248,255,.95)'); R(c, x + 3, y - 3, 5, 3, 'rgba(240,248,255,.7)'); });   // 呼出的白氣
        [[2, 16, 24], [30, 25, 20], [84, 16, 22], [112, 31, 24], [60, 2, 20], [118, 6, 22], [8, 3, 18]].forEach(([x, y, w]) => { R(c, x, y, w, 1, '#EBF6FF'); R(c, x + w, y - 2, 1, 2, '#EBF6FF'); R(c, x + w - 3, y - 3, 3, 1, '#EBF6FF'); });
        [[40, 21], [80, 50], [132, 22], [108, 19]].forEach(([x, y]) => { R(c, x, y, 3, 2, '#E8953A'); R(c, x + 1, y - 1, 2, 1, '#F5C060'); });
        return { tint: .03, glow: [[50, 33, 18, .25], [100, 33, 18, .25]] }; }
      if (v === 'dark') {
        lamp(c, 114, false); walk('owl', 105, 3); walk('student', 62, 4); R(c, 0, 0, W, H, 'rgba(4,6,24,.62)');
        R(c, 131, 1, 5, 7, '#F5EFC8'); R(c, 130, 2, 7, 5, '#F5EFC8'); [[6, 2], [20, 1], [112, 2]].forEach(([x, y]) => R(c, x, y, 1, 1, '#FFF6C8'));
        [42, 52, 92, 101].forEach(x => prop(c, 'candle', x, 32, 1)); R(c, 73, 42, 5, 6, OUT); R(c, 74, 43, 3, 4, '#E8F8FF'); mark(c, 'ex', 118, 28, 1); mark(c, 'q', 57, 30, 1);
        return { tint: 0, glow: [[49, 33, 22, .7], [100, 33, 22, .7], [74, 43, 16, .6, '170,220,255']] }; }
      if (v === 'lights') {
        lamp(c, 114); walk('ol', 50, 3); walk('student', 90, 4); walk('mom', 10, 5);
        const cs = ['#FF6A5A', '#FFE070', '#7EE07A', '#6AC0FF', '#FF9AD0']; let n = 0;
        [[-4, 34, 1, 5], [32, 74, 1, 4], [74, 118, 1, 4], [114, 154, 1, 5], [-4, 36, 16, 5], [33, 75, 22, 4], [75, 117, 22, 4], [114, 154, 18, 5]].forEach(([x0, x1, y, d]) => { for (let x = x0; x <= x1; x++) { const q = (x - x0) / (x1 - x0), yy = Math.round(y + d * 4 * q * (1 - q)); R(c, x, yy, 1, 1, '#0E0A08'); if ((x - x0) % 6 === 3) { R(c, x - 1, yy + 1, 4, 4, OUT); R(c, x, yy + 2, 2, 2, cs[n++ % 5]); } } });
        prop(c, 'star', 11, 8, 1); prop(c, 'star', 134, 6, 1);
        return { tint: 0, glow: [[16, 12, 24, .35], [54, 8, 26, .35], [96, 8, 26, .35], [134, 12, 24, .35], [75, 34, 34, .25]] }; }
      if (v === 'rain') {
        lamp(c, 114); [['clerk', 48, '#3D7BE0'], ['mom', 92, '#E04A3A'], ['teacher', 11, '#F2C14E']].forEach(([id, x, k], i) => { walk(id, x, i); R(c, x + 6, 24, 1, 12, OUT); spr(c, ['......k......', '...kkkkkkk...', '..kkkkkkkkkk.', '.kkkkkkkkkkkk', 'kkkkkkkkkkkkkk', 'kk.kkk.kkk.kk'], { k }, x - 1, 26, 1); });
        const r = Px.rng(8); c.fillStyle = 'rgba(200,226,250,.7)'; for (let i = 0; i < 75; i++) { const x = Math.floor(r() * W), y = Math.floor(r() * 50); c.fillRect(x, y, 1, 2); c.fillRect(x - 1, y + 2, 1, 2); }
        [[34, 53, 18], [74, 54, 16], [112, 53, 22], [4, 54, 14]].forEach(([x, y, w]) => { R(c, x, y, w, 1, '#9CC4E4'); R(c, x + 3, y - 1, w - 6, 1, '#6A8AA8'); });
        return { tint: .03, glow: [[50, 33, 18, .25], [100, 33, 18, .25]] }; }
      lamp(c, 114); R(c, 0, 0, W, H, 'rgba(10,8,20,.2)'); fig(c, gl('streamer'), 8, 16, { look: 1 }); prop(c, 'cam', 120, 36); mark(c, 'heart', 42, 14); mark(c, 'heart', 128, 18); return { tint: .03, glow: [[75, 24, 40, .25]] };   // 直播主拍店門口
    },
    // A7 桌邊圍觀（桌色換）
    A7(c, v, o) {
      room(c, { art: 4, shelf: 116, lamps: [38, 108] });
      const crowd = ['student', 'npc:f_office', 'driver', 'npc:m_club', 'mom', 'teacher', 'npc:f_arty', 'tourist'];
      [3, 17, 31, 45, 93, 107, 121, 135].forEach((x, i) => { const g = Object.assign({}, gl(crowd[i], i + 2)); if (v === 'streak' && i % 3 === 1) g.cheer = true; Px.drawGuest(c, g, x, 19 + (i % 2) * 2, 'front', null, 15); });
      fig(c, gl(o.guest || ({ streak: 'madam', four: 'npc:m_uncle', short: 'npc:m_office', teach: 'pro', match: 'npc:f_sport' })[v], o.seed || 4), 63, 8, { max: 14, cheer: v === 'streak' });
      table(c, FELT[o.felt || ({ streak: 'baccarat', four: 'omaha' })[v]] || holdem(o));
      if (v === 'streak') { [['#E04A3A', 7], ['#3D7BE0', 5], ['#4CAF50', 6]].forEach(([k, n], i) => chips(c, 92 + i * 12, 50, n, k)); card(c, 42, 37, '9', 'heart'); card(c, 28, 38, 'K', 'spade'); Px.drawSpark(c, 92, 16, true); Px.drawSpark(c, 60, 16, true); }
      if (v === 'four') { [['A', 'spade'], ['K', 'heart'], ['Q', 'club'], ['J', 'diamond']].forEach(([d, s], i) => card(c, 47 + i * 15, 36, d, s)); mark(c, 'q', 90, 4); mark(c, 'q', 52, 4); }
      if (v === 'short') { ['2', '3', '4', '5'].forEach((d, i) => card(c, 43 + i * 17, 36, d, ['spade', 'heart', 'club', 'diamond'][i], true)); mark(c, 'q', 90, 4); mark(c, 'sweat', 52, 8); }
      if (v === 'teach') { [['A', 'spade'], ['A', 'heart']].forEach(([d, s], i) => card(c, 61 + i * 15, 36, d, s)); prop(c, 'leaflet', 100, 41); prop(c, 'leaflet', 38, 41); mark(c, 'ex', 91, 6); }
      if (v === 'match') { prop(c, 'medal', 68, 36); [['#E04A3A', 4], ['#3D7BE0', 3]].forEach(([k, n], i) => chips(c, 38 + i * 13, 49, n, k)); chips(c, 92, 49, 4, '#4CAF50'); chips(c, 105, 49, 2, '#E04A3A'); mark(c, 'ex', 91, 6); }
    },
    // A8 店內一角：機器／牆面
    A8(c, v) {
      Px.drawFloor(c, W, H, 38); R(c, 0, 0, W, 38, PAL.wall); for (let x = 2; x < W; x += 37) { R(c, x, 4, 34, 27, OUT); R(c, x + 1, 5, 32, 25, PAL.wallPanel); R(c, x + 1, 5, 32, 1, '#55331C'); } R(c, 0, 34, W, 2, PAL.trim); R(c, 0, 36, W, 1, OUT); R(c, 0, 0, W, H, 'rgba(20,8,0,.22)');
      if (v === 'machine') { Px.drawPlant(c, 134, 36); fig(c, SALES, 32, 18); prop(c, 'shuffler', 74, 22); lines(c, [[67, 26, 4, 2], [65, 34, 5, 2], [104, 26, 4, 2], [104, 34, 5, 2]]); [[80, 9, 0], [88, 5, 1], [96, 9, 0]].forEach(([x, y, r]) => box(c, x, y, 6, 8, r ? '#FFF1D6' : PAL.cardBack)); return; }
      if (v === 'neighbor') {   // 樓上鄰居：睡衣、睡帽、耳塞；背後是門
        R(c, 36, 2, 38, 44, OUT); R(c, 38, 4, 34, 42, '#7A5030'); R(c, 41, 7, 28, 14, '#5E3A20'); R(c, 41, 26, 28, 18, '#5E3A20'); R(c, 66, 24, 3, 3, PAL.brass);
        fig(c, NEIGHBOR, 43, 18); prop(c, 'nightcap', 43, 14); prop(c, 'plugs', 82, 34); mark(c, 'z', 84, 16); mark(c, 'anger', 24, 14); mark(c, 'note', 114, 8); mark(c, 'note', 128, 18); return; }
      if (v === 'poster') { R(c, 31, 0, 88, 33, OUT); R(c, 33, 1, 84, 30, '#8A5A34'); R(c, 35, 3, 80, 26, '#C89A62'); [['A', 'spade'], ['A', 'heart'], ['K', 'club'], ['9', 'diamond'], ['9', 'spade']].forEach(([d, s], i) => { card(c, 39 + i * 15, 7, d, s); R(c, 44 + i * 15, 5, 3, 3, '#D9483A'); }); [[10, 'student'], [58, 'npc:f_office'], [112, 'driver']].forEach(([x, id]) => fig(c, gl(id), x, 33, { back: true })); mark(c, 'ex', 90, 38); mark(c, 'note', 128, 8); return; }
      if (v === 'ac') { R(c, 46, 2, 62, 20, OUT); R(c, 48, 4, 58, 16, '#E4E8EA'); R(c, 48, 4, 58, 2, '#FFFFFF'); R(c, 52, 13, 44, 4, '#6A727C'); R(c, 100, 8, 3, 3, '#FF5A47'); [[58, 25], [74, 30], [92, 25]].forEach(([x, y]) => mark(c, 'sweat', x, y)); fig(c, gl('student'), 14, 18); mark(c, 'sweat', 4, 14); mark(c, 'sweat', 42, 28, 1); fig(c, gl('driver'), 118, 18); mark(c, 'sweat', 110, 26, 1); return { glow: [[75, 40, 60, .25, '255,110,40']] }; }
      if (v === 'chair') { fig(c, gl('teacher'), 36, 18, { look: 1 }); mark(c, 'anger', 26, 16); prop(c, 'chair', 74, 27); lines(c, [[66, 28, 4, 2], [101, 28, 4, 2], [66, 38, 4, 2], [101, 38, 4, 2]], '#FF7A5A'); return; }
      if (v === 'thanks') { R(c, 48, 1, 58, 34, OUT); R(c, 50, 3, 54, 30, '#8A5A34'); R(c, 52, 5, 50, 26, '#C89A62'); prop(c, 'note', 66, 10); R(c, 75, 6, 4, 4, '#D9483A'); fig(c, gl('npc:f_office', 3), 14, 18, { look: 1 }); mark(c, 'heart', 112, 12); mark(c, 'heart', 124, 24); return; }
      fig(c, dl('d_rain'), 24, 18, { dealer: true, look: 1 }); prop(c, 'chat', 62, 24); mark(c, 'z', 94, 12); [106, 122].forEach(x => Px.drawChairBack(c, x, 42));   // 牌友群組
    },
    // A9 橘貓
    A9(c, v, o) {
      room(c, { art: 62, shelf: v === 'home' ? 4 : 112, lamps: [44, 104] });
      if (v === 'table') { [[6, 'teacher'], [22, 'npc:f_office'], [38, 'driver'], [98, 'mom'], [114, 'student'], [132, 'npc:m_office']].forEach(([x, id], i) => Px.drawGuest(c, gl(id, i), x, 20 + i % 2, 'front', null, 15)); table(c, holdem(o)); chips(c, 26, 50, 3, '#E04A3A'); chips(c, 116, 50, 3, '#3D7BE0'); card(c, 46, 37, 'K', 'heart'); card(c, 92, 37, '9', 'spade'); cat(c, 'sit', 62, 17, 2); mark(c, 'q', 54, 6); mark(c, 'ex', 92, 6); return; }
      if (v === 'tray') { counter(c, 47); R(c, 34, 38, 82, 13, OUT); R(c, 36, 40, 78, 9, '#5A3420'); for (let i = 0; i < 9; i++) { R(c, 38 + i * 9, 41, 5, 7, ['#E04A3A', '#3D7BE0', '#4CAF50'][i % 3]); R(c, 38 + i * 9, 43, 5, 2, '#FFF1D6'); } cat(c, 'lie', 48, 13, 2, 1); mark(c, 'heart', 82, 5); [[12, '#F0B080'], [128, '#D48C5A']].forEach(([x, s]) => { R(c, x, 34, 10, 20, OUT); R(c, x + 2, 36, 6, 18, s); prop(c, 'mob', x, 24); Px.drawSpark(c, x + 4, 17, true); }); return; }
      const g = bright(gl(o.guest || 'npc:f_mom', 7), '#F2BE90', '#E88AA8'); fig(c, g, 56, 1, { max: 13 }); R(c, 58, 26, 20, 12, g.c);   // 主人抱著
      spr(c, HEAD.concat(['..oowwwwoo..', '.oowwwwwwoo.', '.ooowwwwooo.', '..oooooooo..', '..ww....ww..']), CP, 56, 31, 2); [[46, g.c], [80, g.c]].forEach(([x, k]) => { R(c, x - 2, 26, 12, 26, OUT); R(c, x, 28, 8, 16, k); R(c, x, 44, 8, 6, g.s); }); R(c, 54, 46, 6, 6, g.s); R(c, 76, 46, 6, 6, g.s);
      mark(c, 'heart', 90, 8); mark(c, 'heart', 40, 16); prop(c, 'fruit', 106, 38);
    },
    // A10 荷官大賽
    A10(c, v, o) {
      const g = dl(o.dealer);
      if (v === 'win') { room(c, { art: 4, shelf: 116, lamps: [38, 108], dim: .3 }); ['student', 'npc:f_office', 'driver', 'mom', 'teacher', 'npc:m_club', 'npc:f_arty', 'tourist'].forEach((id, i) => Px.drawGuest(c, Object.assign({}, gl(id, i), { cheer: true }), [2, 15, 28, 41, 95, 108, 121, 134][i], 34 + (i % 2) * 3, 'front', null)); confetti(c, 30); fig(c, g, 63, 27, { dealer: true, cheer: true }); prop(c, 'trophy', 62, 1); Px.drawSpark(c, 56, 8, true); Px.drawSpark(c, 94, 14, true); return { glow: [[75, 14, 34, .3]] }; }
      room(c, { art: 104, shelf: 4, lamps: [44, 92] });
      if (v === 'form') { fig(c, g, 52, 16, { dealer: true }); prop(c, 'form', 84, 26); Px.drawSpark(c, 50, 18, true); Px.drawSpark(c, 78, 18, true); Px.drawSpark(c, 106, 22, true); mark(c, 'ex', 82, 6); return; }
      fig(c, g, 48, 18, { dealer: true, sad: true, look: 1 }); R(c, 86, 4, 18, 6, OUT); R(c, 88, 5, 14, 3, PAL.brass); prop(c, 'badge', 88, 11); mark(c, 'sweat', 36, 20); return { tint: .2 };
    },
    // A11 隔著馬路看對面新店
    A11(c, v) {
      R(c, 0, 0, W, 46, '#161C38'); house(c, -4, 34, '#3E4A50', '#5A6A70'); win(c, 6, 11, 8, 8, true); win(c, 19, 11, 8, 8, false); house(c, 120, 34, '#584A40', '#74645A'); win(c, 132, 11, 8, 8, true); win(c, 132, 27, 8, 8, false);
      shop(c, 34, RIVAL); R(c, 0, 45, W, 1, OUT); R(c, 0, 46, W, 3, '#8A8078'); R(c, 0, 49, W, 7, '#2E2E36'); R(c, 0, 49, W, 1, OUT); for (let x = 2; x < W; x += 16) R(c, x, 53, 9, 1, '#E8CFA6');
      if (v === 'open') { for (let i = 0; i < 82; i++) { const y = Math.round(16 + 12 * (i % 41) / 41 * (1 - (i % 41) / 41)); R(c, 34 + i, y, 1, 1, OUT); if (i % 7 < 5) R(c, 34 + i, y + 1, 1, 5 - Math.abs(i % 7 - 2) * 2, ['#E04A3A', '#FFE070', '#7EE07A', '#6AC0FF'][(i / 7 | 0) % 4]); }
        [36, 102].forEach(x => prop(c, 'basket', x, 33, 1)); Px.drawGuest(c, Object.assign({}, BOSS, { cheer: true }), 69, 36, 'front', null); [['student', 52], ['npc:f_office', 87]].forEach(([id, x]) => Px.drawGuest(c, gl(id), x, 34, 'back', null)); prop(c, 'basket', 6, 28); return { tint: .04, glow: [[75, 16, 44, .3, '220,120,255']] }; }
      R(c, 0, 0, W, H, 'rgba(10,6,20,.28)');
      if (v === 'visit') { fig(c, BOSS, 52, 16); prop(c, 'gift', 82, 34); mark(c, 'note', 82, 12); prop(c, 'basket', 118, 28); return { tint: .04, glow: [[75, 16, 44, .2, '220,120,255']] }; }
      R(c, 30, 1, 90, 18, OUT); R(c, 32, 3, 86, 14, '#D0202A'); R(c, 32, 3, 86, 1, '#FF6A5A'); R(c, 32, 16, 86, 1, '#8A1018'); [['cocoa', 38], ['cookies', 51], ['rice', 69], ['cup', 85], ['cookies', 98]].forEach(([id, x]) => prop(c, id, x, 7, 1));
      ['npc:m_office', 'driver', 'npc:f_mom', 'student', 'teacher'].forEach((id, i) => Px.drawGuest(c, gl(id, i), 76 + i * 14, 34, 'back', null)); fig(c, BOSS, 8, 18); prop(c, 'mega', 38, 33); lines(c, [[58, 34, 5, 2], [59, 41, 8, 2], [58, 48, 5, 2]], '#FFE08A'); return { tint: .04, glow: [[75, 12, 44, .2, '255,120,90']] };
    },
  };
  // 只出現在插圖裡的新人物：對面老闆（油頭、小鬍子、紫西裝）、洗牌機業務、樓上鄰居
  const BOSS = { v2: true, hair: 'slick', h: '#3A2A22', s: '#F0B080', c: '#7A4AB0', n: '#FFE070', p: '#2A2040', m: '#3A2A22', top: 'suit', np: ['mustache'], phase: 0 };
  const SALES = { v2: true, hair: 'sidepart', h: '#2A1A12', s: '#F0B080', c: '#4A6A8A', n: '#F2C14E', p: '#2E3448', top: 'suit', acc: ['glasses'], face: 'laugh', phase: 0 };
  const NEIGHBOR = { v2: true, hair: 'short', h: '#5A5A60', s: '#FFD3A8', c: '#8AB4D8', d: '#F0F6FF', p: '#8AB4D8', acc: ['floral'], face: 'serious', phase: 0 };
  // 小麥、胖叔的造型（P5Px 沒有匯出，照 js/p5px.js 抄；搬進遊戲時改成由 P5Px 匯出 MAI、PANG）
  const MAI = { hair: 'short', h: '#2A1A12', s: '#F0B080', c: '#F5EBD8', a: '#3A3A40', y: '#5A5A60', d: '#1E1A22', z: '#C8C8D0', p: '#1E1A22', acc: ['beanie', 'apron', 'shaker'], phase: 3 };
  const PANG = { hair: 'short', h: '#2A1A12', s: '#F0B080', c: '#F5EBD8', a: '#FFFFFF', z: '#C8C8D0', p: '#1E1A22', acc: ['chef', 'round', 'ladle'], phase: 2 };

  // ---------- 卡號 → [組, 變化] ----------
  const CARD = {
    22: ['A1', 'cake'], 23: ['A1', 'wrist'], 24: ['A2', 'drink'], 25: ['A2', 'rice'], 26: ['A2', 'cake6'], 27: ['A3', 'bento'], 28: ['A3', 'newbie'], 29: ['A3', 'couple'], 30: ['A3', 'laptop'], 31: ['A3', 'eggs'],
    32: ['A4', 'duel'], 33: ['A4', 'date'], 34: ['A5', 'diamond'], 35: ['A5', 'club'], 36: ['A6', 'cold'], 37: ['A6', 'dark'], 38: ['A6', 'lights'], 39: ['A7', 'streak'], 40: ['A7', 'four'], 41: ['A7', 'short'],
    42: ['A8', 'machine'], 43: ['A8', 'neighbor'], 44: ['A8', 'poster'], 45: ['A9', 'table'], 46: ['A9', 'tray'], 47: ['A9', 'home'], 48: ['A10', 'form'], 49: ['A10', 'win'], 50: ['A10', 'lose'], 51: ['A11', 'open'], 52: ['A11', 'visit'], 53: ['A11', 'banner'],
    1: ['A3', 'whale'], 2: ['A3', 'lucky'], 3: ['A1', 'extra'], 4: ['A8', 'ac'], 5: ['A3', 'fair'], 6: ['A3', 'birthday'], 7: ['A6', 'film'], 8: ['A2', 'snack'], 9: ['A1', 'try'], 10: ['A8', 'chair'], 11: ['A8', 'group'],
    12: ['A7', 'teach'], 13: ['A4', 'fight'], 14: ['A3', 'tour'], 15: ['A5', 'book'], 16: ['A6', 'rain'], 17: ['A7', 'match'], 18: ['A8', 'thanks'], 19: ['A7', 'streak'], 20: ['A4', 'shark'], 21: ['A5', 'party'] };
  function paint(cv, id, o = {}, K = 2) {
    const e = CARD[id] || CARD[2], off = mk(W, H), c = off.getContext('2d'); c.imageSmoothingEnabled = false;
    const fx = A[e[0]](c, e[1], o) || {};
    const dpr = window.devicePixelRatio || 1, S = K * dpr; cv.width = Math.round(W * S); cv.height = Math.round(H * S); cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
    const tint = fx.tint == null ? .08 : fx.tint; if (tint) { x.fillStyle = `rgba(20,8,0,${tint})`; x.fillRect(0, 0, cv.width, cv.height); }
    x.globalCompositeOperation = 'lighter';
    (fx.glow || [[75, 26, 60, .16]]).forEach(([gx, gy, r, a, rgb = '255,200,110']) => { const q = x.createRadialGradient(gx * S, gy * S, 0, gx * S, gy * S, r * S); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(.5, `rgba(${rgb},${a * .35})`); q.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = q; x.fillRect((gx - r) * S, (gy - r) * S, r * 2 * S, r * 2 * S); });
    x.globalCompositeOperation = 'source-over';
  }
  return { W, H, paint, CARD, cat, CAT, STORE, CP, spr, prop, mark };
})();

