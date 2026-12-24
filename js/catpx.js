// 店貓像素畫 CatPx（從 design/mockup-cats.html 原封不動搬過來；美術規範第 26 節，14 種長相老闆 2026-12-21 定案）
// ===================== 店貓像素畫 CatPx 第 2 版（可整段搬進 js/catpx.js；不依賴別的檔案）=====================
// CatPx.draw(ctx, 品種, 姿勢, x, y, 倍數, 第幾格, 朝左, 剪影色, 項圈)　姿勢：walk(0/1)、sit、meow、sleep(0/1)、big（特寫）、bigmeow
// x,y＝含 1 格外框的左上角。每種貓有自己的頭型、耳朵、身形、尾巴（下面 B 裡的數字），不共用骨架。
const CatPx = (() => {
  const isBig = p => p === 'big' || p === 'bigmeow', isSit = p => p === 'sit' || p === 'meow';
  const hex = c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16));
  const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const inTri = (x, y, a, b, c) => { const s = (p, q) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]), d = s(a, b), e = s(b, c), f = s(c, a); return !((d < 0 || e < 0 || f < 0) && (d > 0 || e > 0 || f > 0)); };
  function grid() {
    const m = new Map(), K = (x, y) => x + ',' + y;
    const g = {
      m, set: (x, y, c) => m.set(K(x, y), c), get: (x, y) => m.get(K(x, y)), has: (x, y) => m.has(K(x, y)),
      // 畫一塊：on(x,y) 是形狀、col(x,y) 是顏色；自動在下緣加暗、左上緣加亮，看起來圓圓的
      part(on, col, o = {}) {
        const L = []; for (let y = -4; y < 40; y++) for (let x = -4; x < 44; x++) if (on(x, y)) L.push([x, y]);
        L.forEach(([x, y]) => { let c = col(x, y); if (o.flat !== 1) { if (!on(x, y + 1) || (o.r !== 0 && !on(x + 1, y))) c = mix(c, o.dk || '#3A1828', o.sd || .2); else if (!on(x, y - 1) && o.hi !== 0) c = mix(c, '#FFFFFF', o.hl || .22); } g.set(x, y, c); });
      },
      art(rows, x0, y0, map) { rows.forEach((r, y) => [...r].forEach((q, x) => { if (q !== '.' && map[q]) g.set(x0 + x, y0 + y, map[q]); })); },
    };
    return g;
  }
  // 尾巴：一串 [x, y, 粗細]，中間自動補滿；t＝離尾根的比例（0～1），用來畫環紋和尾尖
  function tail(g, pts, col, o) {
    const C = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; for (let k = 0; k < 8; k++) { const t = k / 8; C.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (i + t) / (pts.length - 1)]); } }
    const e = pts[pts.length - 1]; C.push([e[0], e[1], e[2], 1]);
    const near = (x, y) => { let r = null, d = 1e9; C.forEach(c => { const q = Math.hypot(x + .5 - c[0], y + .5 - c[1]); if (q <= c[2] && q / c[2] < d) { d = q / c[2]; r = c; } }); return r; };
    g.part((x, y) => !!near(x, y), (x, y) => col(near(x, y)[3], x, y), o);
  }
  // ---------- 特寫 ----------
  function big(id, meow, collar) {
    const b = B[id], p = b.pal, g = grid(), H = b.head, S = { dk: b.dk, sd: b.sd, hl: b.hl };
    const X = 14, inHead = (x, y) => { const dy = (y + .5 - H.y) / H.ry; if (Math.abs(dy) > 1) return false; const rx = H.rx * (dy > 0 ? 1 - (H.jaw || 0) * dy : 1 - (H.top || 0) * -dy), dx = Math.abs(x + .5 - X) / rx; return Math.pow(dx, H.p || 2.4) + Math.pow(Math.abs(dy), H.p || 2.4) <= 1; };
    const F = b.fur || (() => null), f = (r, base) => (x, y) => F.call(b, r, x, y, 'big') || base;
    const BD = b.body, hw = y => { const t = (y + .5 - BD.y0) / (BD.y1 - BD.y0); return BD.w0 + (BD.w1 - BD.w0) * Math.pow(Math.max(0, t), BD.e || .8); };
    const inBody = (x, y) => y >= BD.y0 && y < BD.y1 && Math.abs(x + .5 - X) <= hw(y) - (y === BD.y1 - 1 ? 1 : 0);
    if (!b.tailFront) tail(g, b.tail, (t, x, y) => F.call(b, 'T', x, y, 'big', t) || p.T || p.a, S);
    g.part(inBody, b.sweater ? (x, y) => b.sweater(x, y) : f('B', p.a), S);
    if (b.chest) { const c = b.chest; g.part((x, y) => inBody(x, y) && y >= c.y0 && y < c.y1 && Math.abs(x + .5 - X) <= c.w * Math.sqrt(Math.max(0, 1 - Math.pow((y + .5 - c.y0) / (c.y1 - c.y0), 2))) + (c.zig && y % 2 ? .9 : 0), () => p.W, { flat: 1 }); }
    // 前腳：兩隻圓圓的小腳掌，中間一條縫
    const PW = b.paw; [-1, 1].forEach(s => { const cx = X + s * PW.d; g.part((x, y) => y < BD.y1 && y >= BD.y1 - PW.h && Math.abs(x + .5 - cx) <= PW.w - (y === BD.y1 - PW.h ? 1 : 0), (x, y) => F.call(b, 'P', x, y, 'big') || p.P, { ...S, hi: 0 }); });
    for (let y = BD.y1 - PW.h - (PW.up || 1); y < BD.y1; y++) [X - 1, X].forEach(x => { if (PW.d - PW.w < .6 && x === X) g.set(x, y, mix(g.get(x, y) || p.a, b.dk || '#3A1828', .35)); });
    if (b.tailFront) tail(g, b.tail, (t, x, y) => F.call(b, 'T', x, y, 'big', t) || p.T || p.a, S);
    if (b.mane) g.part(b.mane, (x, y) => F.call(b, 'W', x, y, 'big') || p.W, S);
    // 頭在身體上的影子
    for (let x = 0; x < 28; x++) for (let y = 27; y > 0; y--) if (inHead(x, y)) { if (g.has(x, y + 1)) g.set(x, y + 1, mix(g.get(x, y + 1), b.dk || '#3A1828', .3)); break; }
    // 耳朵
    const E = b.ear; [-1, 1].forEach(s => {
      const q = v => [X + s * v[0], v[1]], T = [q(E.o), q(E.t), q(E.n)], c = [(E.o[0] + E.t[0] + E.n[0]) / 3, (E.o[1] + E.t[1] + E.n[1]) / 3], I = [E.o, E.t, E.n].map(v => q([v[0] + (c[0] - v[0]) * .42, v[1] + (c[1] - v[1]) * .42 + .8]));
      g.part((x, y) => inTri(x + .5, y + .5, ...T), (x, y) => F.call(b, 'E', x, y, 'big') || p.E || p.a, { ...S, r: 0 });
      g.part((x, y) => inTri(x + .5, y + .5, ...I), (x, y) => (b.inner && b.inner(x)) || p.i, { flat: 1 });
      if (E.tuft) E.tuft.forEach(([dx, y, k]) => g.set(s < 0 ? X - dx - 1 : X + dx, y, p[k || 't']));
    });
    if (b.back) b.back(g, X);
    g.part((x, y) => inHead(x, y) || (b.cheek && b.cheek.some(([dx, y0]) => y === y0 && (x === X + dx || x === X - 1 - dx))), f('H', p.a), S);
    // 口鼻：淺色小圓墊
    const M = b.muz; if (M) g.part((x, y) => { const q = (x + .5 - X) / M.rx, r = (y + .5 - M.y) / M.ry; return q * q + r * r <= 1 && inHead(x, y); }, (x, y) => F.call(b, 'M', x, y, 'big') || p.M, { flat: 1 });
    // 眼睛
    const Y = b.eye, eye = EYE[Y.k || 'round'], ew = eye[0].length, lx = X - Y.d - ew, rx = X + Y.d;
    [lx, rx].forEach((x, i) => { const R = i && Y.mir ? eye.map(r => [...r].reverse().join('').replace(/(k*)(w+)/, '$2$1')) : eye; const c = i && p.c2 ? p.c2 : p.c; g.art(R, x, Y.y, { K: p.K || '#2A1420', k: p.pu || '#1E1018', w: '#FFFFFF', c, C: mix(c, '#FFFFFF', .45), v: mix('#FFFFFF', c, .25) }); });
    // 腮紅、鼻、嘴
    if (p.b) [-1, 1].forEach(s => [0, 1].forEach(k => { const x = s < 0 ? lx - 1 + k + (Y.bx || 0) : rx + ew - 1 + k - (Y.bx || 0), y = Y.y + eye.length + (Y.by || 0); if (inHead(x, y)) g.set(x, y, p.b); }));
    const n = b.nose, mm = p.m || '#7A3A34'; g.set(X - 1, n, p.n); g.set(X, n, p.n);
    if (meow) { g.art(['m.mm.m', '.mrrm.', '.mrrm.', '..mm..'], X - 3, n + 1, { m: mm, r: '#E86A6A' }); }
    else g.art(['q.qq.q', '.m..m.'], X - 3, n + 1, { m: mm, q: mix(mm, (M && p.M) || p.a, .3) });
    if (b.top) b.top(g, X);
    if (collar) { const y = Math.floor(H.y + H.ry), [a, d] = collar === 'gold' ? ['#FFC23D', '#FFF0A8'] : ['#E0382E', '#FFC23D'], w = Math.round(hw(y) + .5); for (let x = X - w; x < X + w; x++) if (g.has(x, y) && !inHead(x, y)) g.set(x, y, a); for (let x = X - w + 1; x < X + w - 1; x++) g.set(x, y + 1 - (inHead(x, y) ? 0 : 0), a); g.art(['dd', 'dk'], X - 1, y + 2, { d, k: '#8A4E12' }); }
    return g;
  }
  const EYE = {
    round: ['.KKK.', 'KwwkK', 'KwkkK', 'ckkkc', '.CCC.'],
    huge: ['.KKK.', 'KwwkK', 'cwkkc', 'ckkkc', 'cCkCc', '.CCC.'],
    almond: ['KKKK.', 'KwwkK', 'cwkkc', '.cCc.'],
    soft: ['KKKKK', 'cwwkc', 'cwkkc', '.CCC.'],
  };
  const B = {
    // 橘貓：大餅臉、胖胖的，額頭 M 字紋，尾巴翹起來捲一圈
    orange: { dk: '#8A3010', rim: '#5A2410', pal: { a: '#F6A54A', M: '#FFF3DE', W: '#FFF3DE', P: '#FFF3DE', i: '#FFB8A8', c: '#6FB04A', n: '#F0788A', b: '#FF8E6A' }, d: '#DB7626',
      head: { y: 11.5, rx: 10.4, ry: 7.4, p: 2.6 }, ear: { o: [10, 9], t: [8.4, .4], n: [2.8, 5.6] }, body: { y0: 17, y1: 27, w0: 6, w1: 8.6 }, chest: { y0: 17, y1: 24, w: 4 }, paw: { d: 2.6, w: 2.4, h: 2 }, muz: { y: 15.6, rx: 4.6, ry: 2.9 }, eye: { d: 2, y: 9 }, nose: 14, tail: [[20, 25, 1.7], [24, 24, 1.8], [25, 20.5, 1.8], [23.6, 18, 1.6]],
      fur(r, x, y, p, t) { const d = this.d; if (r === 'T') return t > .85 ? this.pal.W : (t * 5 | 0) % 2 ? d : null; if (r === 'H') return y < 8 && (x === 13 || x === 14 || ((x === 10 || x === 17) && y < 7)) || (y === 12 || y === 14) && (x < 6 || x > 21) ? d : null; if (r === 'B') return (y === 20 || y === 23) && (x < 9 || x > 18) ? d : null; },
      s: { shape: 'std', hp: (x, y, d) => y === 2 && (x === 3 || x === 4) || y === 4 && (x === 0 || x === 7) ? d : null, bp: (x, y, p, d) => (p === 'sit' ? y > 0 && y < 3 && (x < 2 || x > 5) && y % 2 : y < 3 && x % 2) ? d : null, tp: (i, d) => i % 2 ? d : null } },
    // 玳瑁貓：左右臉一黑一橘（中分臉），身體三大塊色，沒有白色
    tortie: { dk: '#1E0C18', rim: '#1E1016', pal: { a: '#4A3440', M: '#F3B878', W: '#EE9440', P: '#EE9440', i: '#E89A8A', c: '#F2C63C', n: '#D8606A', b: '#E8785A', K: '#1A0C14', ec: '#F7D24A', es: '#1A0C14' }, o: '#EE9440',
      head: { y: 11.6, rx: 9.6, ry: 7.2, p: 2.3 }, ear: { o: [9.4, 9], t: [8, .2], n: [2.4, 5.4] }, body: { y0: 17, y1: 27, w0: 5, w1: 7.6 }, paw: { d: 2.4, w: 2.2, h: 2 }, muz: { y: 15.8, rx: 4, ry: 2.6 }, eye: { d: 2, y: 9 }, nose: 14, cheek: [[9, 14], [10, 14]], tail: [[19, 25, 1.8], [23, 25, 1.9], [25, 22, 2], [24.6, 18, 1.7], [23.4, 16.4, 1.2]],
      inner: x => x < 14 ? '#B8707A' : '#FFC0A0',
      fur(r, x, y, p, t) { const o = this.o; if (r === 'T') return t > .35 && t < .75 ? o : null; if (r === 'P') return x < 14 ? o : '#4A3440'; if (r === 'E') return x > 13 ? o : null; if (r === 'H') return x > 13 || (y < 7 && x > 10 && x > 17 - y) ? (x > 20 && y > 7 && y < 11 ? null : o) : null; if (r === 'B') return x < 11 ? (y > 20 ? o : null) : x > 15 && y < 22 ? o : null; },
      s: { shape: 'std', hp: (x, y, d, o) => x > 3 ? o : null, bp: (x, y, p, d, o) => x > 2 && x < 6 ? o : null, tp: (i, d, o) => i > 1 ? o : null } },
    // 英短：圓球頭、耳朵小又開、沒有脖子、矮胖身體
    british: { dk: '#3A3230', sd: .22, hl: .26, rim: '#38322F', pal: { a: '#9A9591', M: '#C9C4BE', W: '#B8B3AD', P: '#C9C4BE', i: '#E8B4B0', c: '#FFA62B', n: '#8A6E6C', m: '#4C4442', b: '#EBA59C', K: '#2A2422', ec: '#FFB03A', es: '#2A2422' }, g2: '#87827E', g3: '#ACA7A2',
      head: { y: 11.8, rx: 11.6, ry: 8.6, p: 2.3 }, ear: { o: [11, 7.4], t: [9.4, 1.4], n: [4.6, 4.6] }, body: { y0: 17, y1: 27, w0: 9, w1: 10.6, e: .5 }, chest: { y0: 18, y1: 25, w: 5 }, paw: { d: 4, w: 2.6, h: 2 }, muz: { y: 16.2, rx: 5.2, ry: 3 }, eye: { d: 2.99 | 0, y: 8, k: 'huge' }, nose: 14, tailFront: 1, tail: [[23.5, 24.5, 1.6], [21, 25.6, 1.6], [18.6, 25.8, 1.5]],
      fur(r, x, y) { const dx = Math.abs(x + .5 - 14); if (r === 'T') return this.g2; if (r === 'H') return y > 13 && dx > 5 && dx < 10 ? this.g3 : y < 6 && dx < 4 ? this.g3 : null; if (r === 'B') return dx > 8 || y > 24 ? this.g2 : null; }, s: { shape: 'british', hp: (x, y) => y === 5 && (x < 2 || x > 7) ? '#ACA7A2' : null, bp: (x, y, p) => y > 3 ? '#87827E' : null, tp: () => '#7C7773' } },
    // 緬因：獅子一樣的大毛領、耳尖長毛、方下巴、大掃把尾
    mainecoon: { dk: '#2E1410', rim: '#321A12', pal: { a: '#A9764A', M: '#FFF0D8', W: '#F2DDB8', P: '#F2DDB8', t: '#FFF0D8', i: '#E8A898', c: '#9CCB4A', n: '#D8707A', b: '#E08868' }, d: '#5E3A24',
      head: { y: 11.8, rx: 9.6, ry: 7, p: 2.8, jaw: .04 }, ear: { o: [10, 9.4], t: [8.6, .2], n: [2.2, 5.2], tuft: [[8, 0], [8, -1], [9, -2]] }, body: { y0: 17, y1: 28, w0: 8, w1: 10 }, paw: { d: 3, w: 2.6, h: 2 }, muz: { y: 15.7, rx: 5, ry: 3 }, eye: { d: 2, y: 9 }, nose: 14,
      tail: [[22, 26, 2], [27, 25, 3.2], [29, 20, 3.8], [28, 15, 3.2], [26.4, 11.4, 1.8]],
      mane: (x, y) => { const dx = Math.abs(x + .5 - 14), k = [9.4, 10, 11.2, 10.8, 12, 11.4, 11, 9.6, 9.8, 8, 6.4, 6.6, 4.4, 2][y - 13]; return y > 12 && k !== undefined && dx <= k; },
      fur(r, x, y, p, t) { const d = this.d; if (r === 'T') return t > .9 ? '#7A4E30' : (t * 6 | 0) % 2 ? d : null; if (r === 'H') return y < 9 && ((x === 13 || x === 14) || ((x === 10 || x === 17) && y < 8)) || (y === 12 || y === 14) && (x < 6 || x > 21) ? d : null; if (r === 'B') return y === 24 && (x < 8 || x > 19) ? d : null; if (r === 'W') return ((x === 6 || x === 21) && y > 17 && y < 20 || (x === 10 || x === 17) && y > 20 && y < 23) ? '#D9BB8C' : null; },
      s: { shape: 'maine', hp: (x, y, d) => y === 3 && (x === 3 || x === 5 || x === 7) ? d : null, bp: (x, y, p, d) => x % 3 === 1 && y < 3 ? d : null, tp: (i, d) => i % 4 > 1 ? d : null } },
    // 黑貓：線條滑順、尖耳朵，尾巴像問號。毛是帶藍紫的深灰，邊緣一點柔光，不用整圈亮線
    black: { dk: '#120E20', hl: .16, rim: '#14101C', pal: { a: '#45415F', M: '#565273', W: '#45415F', P: '#565273', i: '#9A7088', c: '#FFCB2E', n: '#C08098', m: '#1C1626', b: '#8A5A78', K: '#1A1428', ec: '#FFCB2E', es: '#FFE07A', z: '#C9C4E6' },
      head: { y: 11.6, rx: 9.4, ry: 7, p: 2.2 }, ear: { o: [9.4, 9], t: [8.8, -.6], n: [2.6, 5.4] }, body: { y0: 17, y1: 27, w0: 4.2, w1: 6.8 }, paw: { d: 2.2, w: 2, h: 2 }, muz: { y: 15.8, rx: 3.8, ry: 2.4 }, eye: { d: 2, y: 8, k: 'huge' }, nose: 14, tail: [[18, 26, 1.3], [23, 26, 1.4], [25.4, 23, 1.4], [23.8, 19, 1.4], [24.6, 15.6, 1.4], [27.4, 15.4, 1.2]],
      fur() {}, s: { shape: 'std', hp: () => null, bp: () => null, tp: () => null, o: { wt: [[1, 5], [0, 4], [0, 3], [0, 2], [0, 1], [1, 0], [2, 1]], st: [[8, 9], [9, 8], [9, 7], [8, 6], [9, 5], [9, 4]] } } },
    // 白貓：軟軟的棉花糖，一眼藍一眼金，尾巴繞到前面蓋住腳
    white: { dk: '#8A78A8', sd: .26, rim: '#54445E', pal: { a: '#FFFAF4', M: '#FFFFFF', W: '#FFFAF4', P: '#FFFFFF', T: '#F1E6F0', i: '#FFB0BE', c: '#4FB4EA', c2: '#F2B437', n: '#FF8FA2', b: '#FFB9C4', m: '#8A5A68', K: '#3A2838' },
      head: { y: 11.6, rx: 10.2, ry: 7.6, p: 2.1 }, cheek: [[10, 13], [10, 14], [9, 16]], ear: { o: [9.6, 8.6], t: [7.6, .8], n: [3, 5] }, body: { y0: 17, y1: 27, w0: 6.4, w1: 8.8, e: .6 }, paw: { d: 2.4, w: 2.2, h: 2 }, muz: { y: 15.8, rx: 4.4, ry: 2.6 }, eye: { d: 2, y: 9 }, nose: 14, tailFront: 1, tail: [[23, 23, 1.8], [22, 25.6, 2], [17, 25.6, 2], [12.4, 25.4, 1.6]],
      fur() {}, s: { shape: 'std', hp: (x, y) => y === 1 && (x === 1 || x === 6) ? '#FFB0BE' : null, bp: () => null, tp: () => '#EADFE8', o: { sb: [0, 5, 9, 5], st: [[9, 8], [9, 9], [8, 9]], wb: [1, 4, 9, 5], wt: [[0, 4], [0, 3], [0, 2]] } } },
    // 虎斑貓：方臉大叔，瞇瞇眼，尾巴一節一節直直豎起來
    tabby: { dk: '#33261E', rim: '#33261E', pal: { a: '#BBAB92', M: '#FFFFFF', W: '#FBF4E6', P: '#FBF4E6', i: '#F0B0A8', c: '#7CC04A', n: '#E07884', b: '#E8A08C' }, d: '#64523F',
      head: { y: 11.7, rx: 10.6, ry: 6.9, p: 3.2 }, ear: { o: [10, 8.4], t: [9, 1.4], n: [3.6, 5.6] }, body: { y0: 17, y1: 27, w0: 6.4, w1: 7.6 }, chest: { y0: 17, y1: 23, w: 3.4 }, paw: { d: 2.4, w: 2.2, h: 2 }, muz: { y: 15.8, rx: 5, ry: 2.7 }, eye: { d: 2, y: 9 }, nose: 14, tail: [[19, 25.6, 1.7], [23, 25, 1.7], [24.4, 20, 1.7], [24.4, 13.6, 1.6]],
      fur(r, x, y, p, t) { const d = this.d; if (r === 'T') return t > .9 || (t * 7 | 0) % 2 ? d : null; if (r === 'H') return y < 9 && (x === 13 || x === 14 || x === 10 || x === 17 || (y < 7 && (x === 7 || x === 20))) || (y === 12 || y === 14) && (x < 7 || x > 20) ? d : null; if (r === 'B') return (y === 19 || y === 21 || y === 23) && (x < 10 || x > 17) ? d : null; },
      s: { shape: 'std', hp: (x, y, d) => (y === 2 || y === 3) && (x === 2 || x === 5) || y === 5 && (x === 0 || x === 7) ? d : null, bp: (x, y, p, d) => (p === 'sit' ? y % 2 === 1 && (x < 2 || x > 5) : x % 2 === 1 && y < 4) ? d : null, tp: (i, d) => i % 2 ? d : null } },
    // 燕尾服貓：瘦高挺直的紳士，臉中間一道白、白襯衫、白手套、白尾尖
    tuxedo: { dk: '#120E20', hl: .14, rim: '#14101C', pal: { a: '#3E3B55', M: '#FFFFFF', W: '#FFFFFF', P: '#FFFFFF', i: '#B08096', c: '#84D65A', n: '#F08A9A', b: '#F2A6B0', K: '#1A1428', ec: '#9BE06A', z: '#C9C4E6' },
      head: { y: 10.8, rx: 9, ry: 6.7, p: 2.4, jaw: .1 }, ear: { o: [8.8, 8], t: [7.8, -.6], n: [2.4, 5] }, body: { y0: 16, y1: 27, w0: 4.4, w1: 6.6 }, chest: { y0: 16, y1: 24, w: 3.6 }, paw: { d: 2.4, w: 2, h: 3 }, muz: { y: 15, rx: 5, ry: 3 }, eye: { d: 2, y: 8 }, nose: 13, tail: [[18, 25.6, 1.4], [22, 25, 1.4], [23.4, 21, 1.4], [22.4, 17, 1.4]],
      fur(r, x, y, p, t) { const dx = Math.abs(x + .5 - 14); if (r === 'T') return t > .8 ? '#FFFFFF' : null; if (r === 'H') return y > 5 && dx < (y - 5) * .34 + .2 && y < 13 || (y > 12 && dx < 5.4) ? '#FFFFFF' : null; },
      s: { shape: 'std', hp: (x, y) => (x === 3 || x === 4) && y > 3 ? '#FFFFFF' : null, bp: (x, y, p) => p === 'walk' && y === 3 && x > 2 || p === 'sleep' && x < 3 ? '#FFFFFF' : null, tp: (i, d, o) => null, L: 1, o: { st: [[8, 9], [9, 8], [9, 7], [9, 6]] } } },
    // 乳牛貓：中分瀏海、圓滾滾，白身體上兩塊大黑斑
    cow: { dk: '#7A6A90', sd: .24, rim: '#30263A', pal: { a: '#FFFAF2', M: '#FFFFFF', W: '#FFFAF2', P: '#FFFFFF', i: '#FFB0BE', c: '#D9A62E', n: '#FF8FA2', b: '#FFB9C4', K: '#241828' }, d: '#37334A',
      head: { y: 11.5, rx: 10.6, ry: 7.3, p: 2.3 }, ear: { o: [10, 8.8], t: [8.4, 1], n: [3.4, 5.2] }, body: { y0: 17, y1: 27, w0: 7, w1: 9.4, e: .6 }, paw: { d: 2.8, w: 2.4, h: 2 }, muz: { y: 15.8, rx: 4.8, ry: 2.7 }, eye: { d: 2, y: 9 }, nose: 14, tail: [[22, 25, 2], [25, 23.6, 2], [26, 20.6, 1.8]],
      fur(r, x, y, p, t) { const d = this.d, dx = Math.abs(x + .5 - 14); if (r === 'T' || r === 'E') return d; if (r === 'H') return y < 4.6 + dx * .62 && y < 10 ? d : null; if (r === 'B') return (x < 10 && y > 18 && y < 25 && Math.hypot(x - 6, y - 21.5) < 3.6) || (x > 17 && Math.hypot(x - 22, y - 24) < 3.4) ? d : null; },
      s: { shape: 'std', hp: (x, y, d) => y < 2 || y === 2 && x !== 3 && x !== 4 || y === 3 && (x < 2 || x > 5) ? d : null, bp: (x, y, p, d) => (p === 'sit' ? x < 3 && y > 0 && y < 3 || x > 6 && y > 1 : p === 'sleep' ? x > 3 && x < 8 && y < 4 : x > 1 && x < 5 && y < 3) ? d : null, tp: (i, d) => d, o: { sb: [0, 5, 9, 5], st: [[9, 9], [9, 8], [9, 7]], wb: [1, 4, 9, 5], wt: [[1, 5], [0, 4], [0, 3], [0, 2]] } } },
    // 三花貓：左耳橘、右耳黑，身體是白的，短短的毛球尾巴
    calico: { dk: '#8A6A88', sd: .24, rim: '#4A3038', pal: { a: '#FFFAF2', M: '#FFFFFF', W: '#FFFAF2', P: '#FFFFFF', i: '#FFB0A8', c: '#8CC255', n: '#FF8FA2', b: '#FFB0A8', K: '#301C24' }, d: '#4A3A48', o: '#F59A3C',
      head: { y: 11.7, rx: 9.8, ry: 7.3, p: 2.2 }, cheek: [[9, 15]], ear: { o: [9.4, 8.8], t: [8, .6], n: [2.8, 5.2] }, body: { y0: 17, y1: 27, w0: 5.6, w1: 7.8 }, paw: { d: 2.4, w: 2.2, h: 2 }, muz: { y: 15.8, rx: 4.4, ry: 2.6 }, eye: { d: 2, y: 9 }, nose: 14, tail: [[21.4, 23.4, 2.2], [23, 22, 2.7]],
      fur(r, x, y, p, t) { const { d, o } = this; if (r === 'T') return y < 22 ? d : o; if (r === 'E') return x < 14 ? o : d; if (r === 'H') return Math.hypot(x + .5 - 6.4, (y + .5 - 6.6) * 1.1) < 5.6 ? o : Math.hypot(x + .5 - 21.4, (y + .5 - 5.6) * 1.1) < 5.2 ? d : null; if (r === 'B') return Math.hypot(x - 7, y - 24) < 3.4 ? d : Math.hypot(x - 21, y - 21) < 3.6 ? o : null; },
      s: { shape: 'std', hp: (x, y, d, o) => y < 4 && x < 3 ? o : y < 3 && x > 4 ? d : null, bp: (x, y, p, d, o) => p === 'sit' ? (x < 2 && y > 1 ? d : x > 5 && y > 0 && y < 3 ? o : null) : (x < 4 && y < 3 ? o : x > 4 && x < 8 && y < 2 ? d : null), tp: (i, d, o) => i > 1 ? d : o, o: { wt: [[0, 5], [0, 4], [1, 4], [0, 3]], st: [[8, 8], [9, 8], [8, 7], [9, 7]], lt: [[12, 5], [12, 6]] } } },
    // 暹羅貓：小尖臉、超大耳朵、細長脖子和身體，臉腳尾是巧克力色
    siamese: { dk: '#4A2418', rim: '#3A2018', pal: { a: '#FBEBD2', M: '#946650', W: '#FFF6E6', P: '#8A5C48', E: '#8A5C48', T: '#8A5C48', L: '#B08A70', i: '#E2A698', c: '#3FA4FF', n: '#4A2A24', m: '#4A2A24', b: '#F0A294', K: '#2E1A18', ec: '#3FA4FF', es: '#2A5CA8', z: '#4A2A24' }, d: '#946650', h: '#D9B598',
      head: { y: 11.2, rx: 8.2, ry: 6.7, p: 2.1, jaw: .3 }, ear: { o: [8.6, 10], t: [11, 0], n: [1.8, 5] }, body: { y0: 16, y1: 28, w0: 2.9, w1: 5.4, e: 1.1 }, paw: { d: 2, w: 1.8, h: 2 }, muz: { y: 15, rx: 3.4, ry: 2.7 }, eye: { d: 2, y: 8, k: 'huge' }, nose: 13, tail: [[17, 27, 1], [21.6, 26.6, 1.1], [23.4, 22.6, 1.1], [22.4, 18.6, 1.1], [24.6, 15.6, 1]],
      fur(r, x, y) { if (r === 'H') { const q = Math.hypot((x + .5 - 14) / 4.6, (y + .5 - 14.4) / 4); return q < .9 ? this.d : q < 1.25 ? this.h : null; } if (r === 'B') return null; },
      s: { shape: 'slim', hp: (x, y) => y < 3 ? '#8A5C48' : y === 4 && x === 3 ? '#D9B598' : null, bp: () => null, tp: () => null } },
    // 孟加拉豹貓：精瘦、小頭長脖子，圓耳朵、圓眼睛，身上是豹斑
    bengal: { dk: '#5A2A10', rim: '#3E200E', pal: { a: '#EDBB62', M: '#FFFBEA', W: '#FFF3D2', P: '#EDBB62', i: '#D88E78', c: '#4FC48C', n: '#D06858', b: '#E8946A', K: '#2E160A', ec: '#4FC48C' }, d: '#70401E', o: '#C98638',
      head: { y: 10.2, rx: 8.3, ry: 6, p: 2.3, jaw: .12 }, ear: { o: [8, 7.4], t: [6.6, 1.2], n: [2.8, 4.8] }, body: { y0: 15, y1: 28, w0: 4.4, w1: 7.4, e: 1 }, chest: { y0: 15, y1: 21, w: 2 }, paw: { d: 2.2, w: 2, h: 2 }, muz: { y: 13.8, rx: 4, ry: 2.4 }, eye: { d: 2, y: 7 }, nose: 12, tail: [[18, 26.6, 1.4], [23, 26, 1.4], [25.4, 22, 1.4], [25, 17, 1.4], [26.6, 13.4, 1.3]],
      fur(r, x, y, p, t) { const { d, o } = this; if (r === 'T') return t > .86 || (t * 7 | 0) % 2 ? d : null; if (r === 'H') return y < 7 && (x === 12 || x === 15) ? d : null; if (r === 'B') { const c = [[9, 19], [17, 20], [8, 24], [13, 23], [18, 24]].find(([a, b]) => x >= a && x < a + 3 && y >= b - 1 && y < b + 2); if (!c) return null; const u = x - c[0], v = y - c[1] + 1; return u === 1 && v === 1 ? o : u === 2 && v === 0 ? null : d; } },
      s: { shape: 'lean', eye: (x, low) => x === 1 || x === 4 ? (low ? '#4FC48C' : '#FFFFFF') : '#2E160A', hp: (x, y, d) => y === 2 && (x === 2 || x === 4) ? d : null, bp: (x, y, p, d, o) => (p === 'sit' ? [[0, 1], [6, 1], [1, 3], [5, 3]] : [[1, 0], [4, 0], [7, 0], [2, 2], [5, 2], [8, 2]]).some(q => q[0] === x && q[1] === y) ? d : null, tp: (i, d) => i % 2 ? d : null } },
    // 布偶貓：蓬鬆公主，臉頰一圈毛、八字色塊、溫柔藍眼、超大毛尾巴
    ragdoll: { dk: '#7A5A70', sd: .2, rim: '#543C40', pal: { a: '#FFF6EA', M: '#FFFFFF', W: '#FFFFFF', P: '#FFFFFF', E: '#A98672', T: '#C4A48E', i: '#F2BDB4', c: '#4C9EF2', n: '#F08A9A', b: '#FFB4BC', m: '#8A5A54', K: '#3E2830', ec: '#4C9EF2' }, d: '#C4A48E',
      head: { y: 11.6, rx: 10, ry: 7.2, p: 2.3 }, cheek: [[10, 13], [10, 14], [11, 14], [10, 15], [9, 16], [10, 16]], ear: { o: [9.4, 8.6], t: [8, 1], n: [3, 5.2] }, body: { y0: 17, y1: 27, w0: 7.6, w1: 9 }, paw: { d: 2.6, w: 2.4, h: 2 }, muz: { y: 15.6, rx: 4.6, ry: 2.9 }, eye: { d: 2, y: 9 }, nose: 14,
      mane: (x, y) => { const k = [9.4, 9, 8.4, 8.6, 7, 6.2, 4.6, 3][y - 17]; return y > 16 && k !== undefined && Math.abs(x + .5 - 14) <= k; }, tail: [[21, 25.6, 1.8], [25.4, 24.6, 3], [27, 20, 3.6], [26, 15.6, 2.6], [25, 13, 1.4]],
      fur(r, x, y, p, t) { const dx = Math.abs(x + .5 - 14); if (r === 'T') return t > .8 || (x + y * 2) % 9 === 0 && y % 2 ? '#A98672' : null; if (r === 'H') return y < 13 && dx > 1 + (y - 5) * .42 && dx < 9 ? this.d : null; },
      s: { shape: 'fluffy', hp: (x, y, d) => y < 2 ? '#A98672' : y < 5 && x !== 4 && x !== 5 ? d : null, bp: (x, y, p) => null, tp: i => i % 5 === 4 ? '#A98672' : null } },
    // 無毛貓：外星寶寶大耳朵、大眼睛、尖下巴，穿紅毛衣
    sphynx: { dk: '#8A3A4A', sd: .22, rim: '#5A2A30', pal: { a: '#FBCFBA', M: '#FFE2D4', W: '#FFE2D4', P: '#FFE2D4', i: '#FF9FA6', c: '#46C2B8', n: '#E87888', m: '#A04E54', b: '#FF9A9A', T: '#F0B8A4' }, d: '#E5A893',
      head: { y: 12, rx: 8.6, ry: 6.8, p: 2.1, jaw: .26 }, ear: { o: [9, 11.6], t: [12.4, 1], n: [1.8, 5.8] }, body: { y0: 17, y1: 27, w0: 4.6, w1: 6.8 }, paw: { d: 2.2, w: 2, h: 2 }, muz: { y: 16, rx: 3.6, ry: 2.4 }, eye: { d: 2, y: 9, k: 'huge' }, nose: 15, tail: [[18, 26.6, .9], [22, 26.6, .9], [24.4, 24, .9], [24, 20.6, .9], [22.4, 20.4, .8]],
      sweater: (x, y) => y > 24 ? '#FBCFBA' : y < 19 ? '#C22A34' : y === 22 ? (x % 2 ? '#FFF1D6' : '#E8434A') : y === 21 || y === 23 ? (x % 2 ? '#E8434A' : '#FFF1D6') : '#E8434A',
      fur(r, x, y) { if (r === 'H') return y === 7 && x > 10 && x < 17 || y === 5 && x > 11 && x < 16 ? this.d : null; },
      s: { shape: 'sphynx', hp: () => null, bp: () => null, tp: () => null, sw: (x, y, p) => (p === 'sit' ? y === 1 : p === 'sleep' ? x === 4 : y === 2) ? (x % 2 || p === 'sleep' ? '#FFF1D6' : '#E8434A') : (p === 'sit' && y > 2) || (p === 'walk' && x < 2) || (p === 'sleep' && x > 6) ? '#FBCFBA' : '#E8434A' } },
  };
  // ---------- 店裡 1 倍小圖 ----------
  // hd＝頭（E 耳 i 內耳 t 耳尖毛 H 頭 e 眼 M 口鼻 n 鼻 W 毛領）；wb＝走路身體 [x,y,寬,高]；wh＝走路時頭的位置；sb／sh＝坐；lb／lh＝睡；wt／st＝尾巴一格一格的位置
  const SH = {
    std: { hd: ['E......E', 'EE....EE', 'HHHHHHHH', 'HHHHHHHH', 'HeHHHHeH', 'HeMnnMeH', '.HMMMMH.'], n: 3, W: 14, H: 10, wb: [1, 5, 9, 4], wh: [6, 0], legs: [[2, 4, 7, 9], [1, 5, 6, 8]], wt: [[1, 5], [0, 4], [0, 3], [0, 2], [1, 1]], SW: 10, SH: 10, sb: [0, 6, 8, 4], sh: [0, 0], st: [[8, 9], [9, 8], [9, 7], [9, 6], [8, 5]], LW: 13, LH: 7, lb: [4, 1, 9, 6], lh: [0, 0], lt: [[12, 5], [11, 6], [10, 6], [9, 6], [8, 6]] },
    british: { hd: ['.E......E.', '.EEHHHHEE.', 'HHHHHHHHHH', 'HHeHHHHeHH', 'HHeMnnMeHH', 'HHMMMMMMHH', '.HHHHHHHH.'], n: 4, W: 15, H: 10, wb: [0, 3, 12, 6], wh: [5, 0], legs: [[1, 3, 8, 10], [2, 4, 7, 9]], wt: [[0, 3], [0, 2]], SW: 11, SH: 10, sb: [0, 5, 10, 5], sh: [0, 0], st: [[10, 9], [10, 8]], LW: 14, LH: 8, lb: [3, 1, 11, 7], lh: [0, 1], lt: [[13, 6], [12, 7], [11, 7]] },
    maine: { hd: ['.t.......t.', '.E.......E.', '.EE.....EE.', '.HHHHHHHHH.', 'HHHHHHHHHHH', 'WHeHHHHHeHW', 'WHeMMnMMeHW', 'WWMMMMMMMWW', '.WWWWWWWWW.'], n: 5, W: 18, H: 12, wb: [2, 5, 11, 5], wh: [7, 0], legs: [[3, 4, 6, 9, 11, 12], [2, 3, 7, 8, 10, 11]], wt: [[3, 6], [2, 6], [2, 5], [1, 5], [2, 4], [1, 4], [0, 4], [2, 3], [1, 3], [0, 3], [2, 2], [1, 2], [0, 2], [2, 1], [1, 1], [0, 1], [1, 0], [2, 0]], SW: 15, SH: 12, sb: [0, 7, 11, 5], sh: [0, 0], st: [[11, 11], [12, 11], [11, 10], [12, 10], [13, 10], [12, 9], [13, 9], [14, 9], [12, 8], [13, 8], [14, 8], [12, 7], [13, 7], [14, 7], [12, 6], [13, 6], [14, 6], [13, 5]], LW: 18, LH: 9, lb: [5, 1, 13, 7], lh: [0, 0], lt: [[17, 6], [16, 6], [17, 7], [16, 7], [15, 7], [14, 7], [15, 8], [14, 8], [13, 8], [12, 8], [13, 7], [12, 7], [11, 8], [10, 8], [11, 7], [10, 7]] },
    slim: { hd: ['E.....E', 'EE...EE', 'EEE.EEE', 'HHHHHHH', 'HeHHHeH', 'HeMnMeH', '.MMMMM.'], n: 3, W: 14, H: 10, wb: [2, 5, 8, 3], wh: [7, 0], legs: [[2, 4, 7, 9], [1, 5, 6, 10]], wt: [[2, 5], [1, 5], [0, 4], [0, 3], [1, 2], [1, 1], [0, 0]], SW: 10, SH: 10, sb: [1, 6, 5, 4], sh: [0, 0], st: [[6, 9], [7, 9], [8, 8], [8, 7], [9, 6], [9, 5]], LW: 13, LH: 7, lb: [4, 2, 8, 5], lh: [0, 0], lt: [[12, 5], [12, 6], [11, 6], [10, 6], [9, 6], [8, 6], [7, 6]] },
    lean: { hd: ['.E...E.', 'EEE.EEE', 'HHHHHHH', 'HeeHeeH', 'HeeneeH', '.MMMMM.'], n: 3, W: 14, H: 10, wb: [1, 4, 9, 4], wh: [7, 0], legs: [[1, 3, 8, 9], [0, 4, 7, 10]], wt: [[1, 4], [0, 4], [0, 3], [0, 2], [0, 1], [1, 0]], SW: 10, SH: 10, sb: [0, 5, 7, 5], sh: [0, 0], st: [[7, 9], [8, 9], [9, 8], [9, 7], [9, 6], [8, 5]], LW: 13, LH: 7, lb: [4, 2, 9, 5], lh: [0, 0], lt: [[12, 5], [12, 6], [11, 6], [10, 6], [9, 6], [8, 6]] },
    fluffy: { hd: ['.E......E.', '.EE....EE.', '.HHHHHHHH.', 'HHHHHHHHHH', 'HHeHHHHeHH', 'WHeMnnMeHW', 'WWMMMMMMWW', '.WWWWWWWW.'], n: 4, W: 16, H: 10, wb: [2, 4, 9, 5], wh: [6, 0], legs: [[2, 4, 8, 10], [3, 5, 7, 9]], wt: [[2, 5], [2, 4], [1, 5], [1, 4], [0, 4], [2, 3], [1, 3], [0, 3], [2, 2], [1, 2], [0, 2], [1, 1], [0, 1], [1, 0]], SW: 13, SH: 11, sb: [0, 7, 10, 4], sh: [0, 0], st: [[10, 10], [11, 10], [10, 9], [11, 9], [12, 9], [10, 8], [11, 8], [12, 8], [10, 7], [11, 7], [12, 7], [11, 6], [12, 6], [11, 5]], LW: 15, LH: 8, lb: [4, 1, 11, 7], lh: [0, 0], lt: [[14, 5], [14, 6], [13, 6], [12, 6], [14, 7], [13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [11, 6], [10, 6]] },
    sphynx: { hd: ['E........E', 'EE......EE', 'EiE....EiE', '.EHHHHHHE.', '.HeHHHHeH.', '.HeHnnHeH.', '..HMMMMH..'], n: 4, W: 14, H: 11, wb: [1, 6, 8, 3], wh: [5, 0], legs: [[1, 3, 7, 8], [2, 4, 6, 9]], wt: [[0, 6], [0, 5], [0, 4], [1, 3]], SW: 11, SH: 11, sb: [1, 7, 7, 4], sh: [0, 0], st: [[8, 10], [9, 10], [10, 9], [10, 8], [9, 7]], LW: 14, LH: 7, lb: [5, 2, 8, 5], lh: [0, 0], lt: [[13, 5], [13, 6], [12, 6], [11, 6]] },
  };
  // pet＝被摸（坐著瞇眼，頭一上一下）；sleeppet＝睡著被摸（只有尾巴尖動）
  function small(id, pose, f, collar) {
    const pet = pose === 'pet', wag = pose === 'sleeppet' && f, lines = []; if (pose === 'sleeppet') { pose = 'sleep'; f = 0; }
    const b = B[id], p = b.pal, s = b.s, h = Object.assign({}, SH[s.shape], s.o || {}), g = grid(), d = b.d, o = b.o, S = { dk: b.dk, sd: .18, hl: .18 };
    const box = ([x0, y0, w, hh], cut) => (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + hh && !((y === y0 || (cut && y === y0 + hh - 1)) && (x === x0 || x === x0 + w - 1));
    const bd = (R, pp, cut) => g.part(box(R, cut), (x, y) => (b.sweater && s.sw ? s.sw(x - R[0], y - R[1], pp) : s.bp(x - R[0], y - R[1], pp, d, o)) || p.a, S);
    const tl = L => L.forEach(([x, y], i) => g.set(x, y, s.tp(i, d, o) || p.T || p.a));
    const slp = pose === 'sleep', eyeC = p.es || '#241018';
    const hd = ([x0, y0]) => h.hd.forEach((r, y) => { if (slp && r.includes('t') && h.hd.length > 8 && y > 7) return; [...r].forEach((q, x) => {
      if (q === '.') return; let c = p.a; const hc = s.hp(x, y, d, o);
      if (q === 'H') c = hc || p.a; if (q === 'E') c = hc || p.E || p.a; if (q === 't') c = p.t; if (q === 'i') c = p.i; if (q === 'M') c = (s.mp && s.mp(x, y)) || p.M; if (q === 'W') c = p.W; if (q === 'n') c = p.n;
      if (q === 'e' && pet) { const L = x < r.length / 2, out = r[x + (L ? -1 : 1)] !== 'e', low = !h.hd[y + 1] || h.hd[y + 1][x] !== 'e'; c = hc || p.a; if (out) lines.push(...(low ? [[x - 1, y], [x + 1, y]] : [[x, y]])); }
      else if (q === 'e') { const second = !h.hd[y + 1] || h.hd[y + 1][x] !== 'e'; c = slp ? (second ? (p.z || eyeC) : hc || p.a) : s.eye ? s.eye(x, second) : second && p.ec ? p.ec : eyeC; }
      g.set(x0 + x, y0 + y, c); if (slp && q === 'e' && c === (p.z || eyeC)) g.set(x0 + x + (x < r.length / 2 ? -1 : 1), y0 + y, c); }); lines.forEach(([x, y]) => g.set(x0 + x, y0 + y, p.z || eyeC)); });
    if (pose === 'walk') {
      tl(f ? h.wt.map(([x, y]) => [x, y]) : h.wt); bd(h.wb, 'walk'); const y = h.wb[1] + h.wb[3];
      h.legs[f].forEach((x, i) => { for (let q = y; q < h.H; q++) g.set(x, q, q === h.H - 1 ? (s.pp && s.pp(i)) || p.P : mix(p.L || p.a, b.dk, i % 2 ? .25 : .05)); }); hd([h.wh[0], h.wh[1] + 0]);
    } else if (slp) {
      const L = h.lb.slice(); if (f) { L[1]++; L[3]--; } bd(L, 'sleep', 1); hd([h.lh[0], h.LH - h.hd.length + h.lh[1] * 0]); tl(wag ? h.lt.map(([x, y], i) => i >= h.lt.length * .6 ? [x, y - 2] : [x, y]) : h.lt);
    } else {
      tl(h.st); bd(h.sb, 'sit'); const y = h.SH - 1, m = h.sb[0] + (h.sb[2] >> 1); const od = h.sb[2] % 2;
      [m - 2, m - 1, m + od, m + 1 + od].forEach((x, i) => g.set(x, y, (s.pp && s.pp(i >> 1)) || p.P));
      if (p.W !== p.a) for (let q = h.hd.length; q < y; q++) for (let x = m - 1; x < m + 1 + od; x++) g.set(x, q, b.sweater ? g.get(x, q) : p.W);
      hd([h.sh[0], h.sh[1] + (pet && f ? 1 : 0)]);
      if (pose === 'meow') { const r = h.hd.findIndex(q => q.includes('n')), q = h.hd[r], a = q.indexOf('n'), n = q.lastIndexOf('n') - a + 1; for (let x = 0; x < n; x++) { g.set(h.sh[0] + a + x, r + 1, '#D8484E'); g.set(h.sh[0] + a + x, r + 2, '#D8484E'); } }
    }
    if (collar) { const [a, k] = collar === 'gold' ? ['#FFC23D', '#FFF0A8'] : ['#E0382E', '#FFC23D']; const q = pose === 'walk' ? h.wh : slp ? [0, 0] : h.sh, y = h.hd.length + (slp ? h.LH - h.hd.length : q[1]) - (slp ? 1 : 0), w = h.hd[0].length; for (let x = q[0] + 2; x < q[0] + w - 2; x++) g.set(x, y, a); if (!slp) g.set(q[0] + (w >> 1), y, k); }
    return g;
  }
  const NM = 'orange black white tabby tuxedo cow calico tortie siamese british bengal ragdoll mainecoon sphynx'.split(' ').filter(i => B[i]);
  const cache = new Map();
  // 回傳畫好的小畫布（含 1 格外框）；每個動作只畫一次就存起來
  function sprite(id, pose, f = 0, flip = false, sil, collar) {
    const key = [id, pose, f ? 1 : 0, flip ? 1 : 0, sil || '', collar || ''].join('|'); if (cache.has(key)) return cache.get(key);
    const g = isBig(pose) ? big(id, pose === 'bigmeow', collar) : small(id, pose, f ? 1 : 0, collar);
    let x0 = 99, y0 = 99, x1 = -99, y1 = -99; g.m.forEach((_, k) => { const [x, y] = k.split(',').map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    if (pose === 'walk') { x0 = 0; y0 = Math.min(y0, 0); } if (pose.startsWith('sleep') || pose === 'pet') y0 = Math.min(y0, 0);
    const w = x1 - x0 + 3, h = y1 - y0 + 3, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
    if (flip) { c.translate(w, 0); c.scale(-1, 1); }
    c.fillStyle = sil ? '#160D08' : B[id].rim;
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) if (!g.has(x, y) && (g.has(x - 1, y) || g.has(x + 1, y) || g.has(x, y - 1) || g.has(x, y + 1))) c.fillRect(x - x0 + 1, y - y0 + 1, 1, 1);
    g.m.forEach((v, k) => { const [x, y] = k.split(',').map(Number); c.fillStyle = sil || v; c.fillRect(x - x0 + 1, y - y0 + 1, 1, 1); });
    if (!isBig(pose)) { const n = (B[id].s.o && B[id].s.o.hd || SH[B[id].s.shape].hd)[0].length / 2 + 1; cv.hx = Math.round(flip ? w - n : n); } cv.mid = 15 - x0; cv.nose = isBig(pose) ? B[id].nose - y0 + 1 : 0; cache.set(key, cv); return cv;   // mid＝特寫的臉中心在第幾格，nose＝鼻子在第幾排；小圖 hx＝頭頂中心（手放的位置）
  }
  function draw(c, id, pose, x, y, k = 1, f = 0, flip = false, sil, collar) { const s = sprite(id, pose, f, flip, sil, collar); c.imageSmoothingEnabled = false; c.drawImage(s, x, y, s.width * k, s.height * k); return s; }
  return { draw, sprite, IDS: NM, B };
})();
