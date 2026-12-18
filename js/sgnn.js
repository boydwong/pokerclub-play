// P13b 三公、妞妞的規則（純函式：不碰畫面、不讀存檔；Node／bun 也能 require 來測）
// 規格：docs/企劃/9_左側擴建.md 第 83 節（三公）、第 84 節（妞妞）、第 89-4 節（踢館過場的牌）
// 一張牌＝{ r: 1～13（1＝A、11＝J、12＝Q、13＝K）, s: 0～3（0 黑桃、1 紅心、2 方塊、3 梅花）}
const SgNn = (() => {
  const SUITS = ['♠', '♥', '♦', '♣'];          // 花色順序也是妞妞比大小的順序：黑桃＞紅心＞方塊＞梅花
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  // ================= 牌 =================
  // 一副 52 張，不用鬼牌；每局洗一副，發 n 張（只洗用得到的那幾張：部分 Fisher-Yates）
  function deal(n, rnd) {
    const r = typeof rnd === 'function' ? rnd : Math.random;
    const d = [];
    for (let s = 0; s < 4; s++) for (let k = 1; k <= 13; k++) d.push({ r: k, s });
    for (let i = 0; i < n; i++) { const j = i + Math.floor(r() * (52 - i)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    return d.slice(0, n);
  }
  // 'K♠'、'10♥'、'A♣' ↔ { r, s }（測試、過場的牌用）
  function parse(str) {
    const m = /^(A|[2-9]|10|J|Q|K)([♠♥♦♣shdc])$/.exec(String(str).trim());
    if (!m) return null;
    const s = '♠♥♦♣'.indexOf(m[2]) >= 0 ? '♠♥♦♣'.indexOf(m[2]) : 'shdc'.indexOf(m[2]);
    return { r: RANKS.indexOf(m[1]), s };
  }
  const hand = list => (Array.isArray(list) ? list : String(list).split(/\s+/)).map(x => (typeof x === 'string' ? parse(x) : x));
  const name = c => RANKS[c.r] + SUITS[c.s];
  const isFace = c => c.r >= 11;                // 公＝J、Q、K（10 不是公）
  const red = c => c.s === 1 || c.s === 2;

  // ================= 三公（第 83-1 節）=================
  // 點數：A＝1、2～9 照牌面、10／J／Q／K＝0；三張加總取個位數
  // 大小：三公（三張都是公）最大 → 9 點 → … → 0 點；同點數比公的張數；點數和公數都一樣（含兩手都是三公）＝和局；不比花色
  function sgEval(h) {
    const faces = h.filter(isFace).length;
    const pts = h.reduce((a, c) => a + (c.r >= 10 ? 0 : c.r), 0) % 10;
    const san = faces === 3;
    const label = san ? '三公' : faces === 2 ? '雙公 ' + pts : faces === 1 ? '單公 ' + pts : pts + ' 點';
    return { pts, faces, san, score: san ? 100 : pts * 10 + faces, label };
  }
  // a 對 b：1＝a 贏、−1＝b 贏、0＝和局
  function sgCmp(a, b) { const x = sgEval(a).score, y = sgEval(b).score; return x > y ? 1 : x < y ? -1 : 0; }

  // ================= 妞妞（第 84-1 節）=================
  // 點數：A＝1、2～9 照牌面、10／J／Q／K＝10
  // 5 張挑 3 張加起來是 10 的倍數＝有牛；剩 2 張相加個位數＝牛幾（0＝牛牛）；挑不出＝無牛；好幾種挑法取最大
  // 大小：五小牛（5 張都小於 5、總和 ≤10）＞ 五花牛（5 張都是 J／Q／K）＞ 牛牛 ＞ 牛九 … 牛一 ＞ 無牛
  // 同牌型：比最大的那一張（K＞Q＞J＞10＞…＞A），同點數再比那張的花色（黑桃＞紅心＞方塊＞梅花）→ 不會平手
  const nnVal = c => Math.min(10, c.r);
  const cardKey = c => c.r * 4 + (3 - c.s);     // 單張大小：先比點數，再比花色
  function nnEval(h) {
    const v = h.map(nnVal);
    let best = 0, group = null;
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (let k = j + 1; k < 5; k++) {
      if ((v[i] + v[j] + v[k]) % 10) continue;
      const rest = v.reduce((a, x, q) => (q === i || q === j || q === k ? a : a + x), 0) % 10 || 10;
      if (rest > best) { best = rest; group = [i, j, k]; }
    }
    const top = h.reduce((m, c) => (cardKey(c) > cardKey(m) ? c : m), h[0]);
    let rank = best, key = best === 0 ? 'none' : best === 10 ? 'nn' : 'n' + best;
    let label = best === 0 ? '無牛' : best === 10 ? '牛牛' : '牛' + CN[best];
    if (h.every(c => c.r < 5) && v.reduce((a, x) => a + x, 0) <= 10) { rank = 12; key = 'fiveSmall'; label = '五小牛'; }
    else if (h.every(isFace)) { rank = 11; key = 'fiveFace'; label = '五花牛'; }
    // 畫面排法：湊成牛的 3 張在前、算點的 2 張在後（無牛＝照原順序 5 張一排）
    const order = group ? group.concat([0, 1, 2, 3, 4].filter(q => !group.includes(q))) : [0, 1, 2, 3, 4];
    return { niu: best, rank, key, label, top: cardKey(top), group: group ? 3 : 0, order };
  }
  function nnCmp(a, b) {
    const x = nnEval(a), y = nnEval(b);
    if (x.rank !== y.rank) return x.rank > y.rank ? 1 : -1;
    return x.top > y.top ? 1 : x.top < y.top ? -1 : 0;
  }
  // 翻倍的倍數（照贏的那一手）：無牛～牛六 ×1、牛七～牛八 ×2、牛九～牛牛 ×3、五花／五小 ×5
  const nnMult = (e, cfg) => ((cfg && cfg.doubleMult) || { none: 1, n1: 1, n2: 1, n3: 1, n4: 1, n5: 1, n6: 1, n7: 2, n8: 2, n9: 3, nn: 3, fiveFace: 5, fiveSmall: 5 })[e.key] || 1;

  // ================= 一局（一莊三閒，全桌看同一副牌）=================
  // 回傳 { B: 莊的牌, P: [閒 1, 閒 2, 閒 3], eB, eP: [評牌], res: [閒 1～3 對莊：1 贏、−1 輸、0 和] }
  function roundSg(rnd) {
    const d = deal(12, rnd), B = d.slice(0, 3), P = [d.slice(3, 6), d.slice(6, 9), d.slice(9, 12)];
    return { B, P, eB: sgEval(B), eP: P.map(sgEval), res: P.map(p => sgCmp(p, B)) };
  }
  function roundNn(rnd) {
    const d = deal(20, rnd), B = d.slice(0, 5), P = [d.slice(5, 10), d.slice(10, 15), d.slice(15, 20)];
    return { B, P, eB: nnEval(B), eP: P.map(nnEval), res: P.map(p => nnCmp(p, B)) };
  }
  // 一位押「閒 door」的客人這局店的輸贏（下注＝1；正＝店贏）
  // 三公：閒贏 −0.95、輸 +1、和 0。妞妞平倍：贏 −0.95、輸 +1；翻倍：客人贏 −倍數(閒那手)×0.95、輸 +倍數(莊那手)
  function houseSg(rd, door, pays) { const r = rd.res[door]; return r > 0 ? -(pays == null ? 0.95 : pays) : r < 0 ? 1 : 0; }
  function houseNn(rd, door, dbl, cfg) {
    const r = rd.res[door], pays = cfg && cfg.winPays != null ? cfg.winPays : 0.95;
    if (!dbl) return r > 0 ? -pays : 1;
    return r > 0 ? -nnMult(rd.eP[door], cfg) * pays : nnMult(rd.eB, cfg);
  }

  return { SUITS, RANKS, deal, parse, hand, name, isFace, red, sgEval, sgCmp, nnEval, nnCmp, nnMult, roundSg, roundNn, houseSg, houseNn };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SgNn;
