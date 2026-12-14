// 德州撲克牌型判斷（P8 壞牌彩池用）：發真的牌、比真的牌型，觸發機率就是真實組合的機率
// 牌的編號 0～51：點數 = 編號 % 13（0＝2 … 8＝T … 12＝A），花色 = 編號 ÷ 13（0 黑桃 s、1 紅心 h、2 方塊 d、3 梅花 c）
// 牌型分數：數字越大牌越大（類別 × 16^5 ＋ 五個比大小用的點數），可以直接用 > < 比
const HandEval = (() => {
  const RANKS = '23456789TJQKA';
  const SUITS = 'shdc';
  const rankOf = c => c % 13;
  const suitOf = c => Math.floor(c / 13);
  const CAT = { high: 0, pair: 1, two: 2, trips: 3, straight: 4, flush: 5, full: 6, quads: 7, sflush: 8 };
  const pack = (cat, a, b, c, d, e) => cat * 1048576 + (a || 0) * 65536 + (b || 0) * 4096 + (c || 0) * 256 + (d || 0) * 16 + (e || 0);
  const catOf = score => Math.floor(score / 1048576);

  // 文字 ↔ 編號：'Ah' → 51-…（大小寫都可以；T 或 10 都代表 10）
  function parse(s) {
    const t = String(s).replace('10', 'T');
    const r = RANKS.indexOf(t[0].toUpperCase()), su = SUITS.indexOf(t[1].toLowerCase());
    return su * 13 + r;
  }
  const toText = c => RANKS[rankOf(c)] + SUITS[suitOf(c)];

  // 一個點數集合（bitmask）裡最大的順子：回傳最高那張的點數；沒有順子回傳 -1（A 可以當 1：A2345）
  function straightHigh(mask) {
    for (let hi = 12; hi >= 4; hi--) {
      const need = 31 << (hi - 4);
      if ((mask & need) === need) return hi;
    }
    if ((mask & 0b1000000001111) === 0b1000000001111) return 3;   // A 2 3 4 5
    return -1;
  }
  // 由大到小取 n 個點數（bitmask 裡）
  function topRanks(mask, n, out) {
    for (let r = 12; r >= 0 && out.length < n; r--) if (mask & (1 << r)) out.push(r);
    return out;
  }

  const cnt = new Int8Array(13), sm = new Int32Array(4);
  // 5～7 張牌的最大牌型分數
  function evaluate(cards, len) {
    const n = len == null ? cards.length : len;
    cnt.fill(0); sm.fill(0);
    let rm = 0;
    for (let i = 0; i < n; i++) { const c = cards[i], r = c % 13, s = (c / 13) | 0; cnt[r]++; sm[s] |= 1 << r; rm |= 1 << r; }
    // 同花／同花順
    let flushMask = 0;
    for (let s = 0; s < 4; s++) {
      let m = sm[s], k = 0;
      while (m) { m &= m - 1; k++; }
      if (k >= 5) { flushMask = sm[s]; const sf = straightHigh(sm[s]); if (sf >= 0) return pack(CAT.sflush, sf); }
    }
    let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      const k = cnt[r];
      if (k === 4) quad = r;
      else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) { const k = topRanks(rm & ~(1 << quad), 1, []); return pack(CAT.quads, quad, k[0]); }
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return pack(CAT.full, t1, Math.max(t2, p1));
    if (flushMask) { const k = topRanks(flushMask, 5, []); return pack(CAT.flush, k[0], k[1], k[2], k[3], k[4]); }
    const st = straightHigh(rm);
    if (st >= 0) return pack(CAT.straight, st);
    if (t1 >= 0) { const k = topRanks(rm & ~(1 << t1), 2, []); return pack(CAT.trips, t1, k[0], k[1]); }
    if (p2 >= 0) { const k = topRanks(rm & ~(1 << p1) & ~(1 << p2), 1, []); return pack(CAT.two, p1, p2, k[0]); }
    if (p1 >= 0) { const k = topRanks(rm & ~(1 << p1), 3, []); return pack(CAT.pair, p1, k[0], k[1], k[2]); }
    const k = topRanks(rm, 5, []);
    return pack(CAT.high, k[0], k[1], k[2], k[3], k[4]);
  }

  // 牌型名稱（白話）：A 葫蘆帶 T、四條 6、同花順、皇家同花順…
  function handName(score) {
    const cat = catOf(score), a = Math.floor(score / 65536) % 16, b = Math.floor(score / 4096) % 16;
    const R = r => RANKS[r];
    switch (cat) {
      case CAT.sflush: return a === 12 ? '皇家同花順' : '同花順';
      case CAT.quads: return '四條 ' + R(a);
      case CAT.full: return R(a) + ' 葫蘆帶 ' + R(b);
      case CAT.flush: return '同花';
      case CAT.straight: return '順子';
      case CAT.trips: return '三條 ' + R(a);
      case CAT.two: return '兩對';
      case CAT.pair: return '一對 ' + R(a);
      default: return '高牌';
    }
  }

  // 觸發門檻（企劃 21-1、21-5「彩池規則」）：分數 ≥ 這個數字才算
  const THRESHOLD = {
    AAATT: pack(CAT.full, 12, 8),        // A 葫蘆帶 T（AAATT）
    QUADS: pack(CAT.quads, 0, 0),        // 任何四條
    QUAD8: pack(CAT.quads, 6, 0),        // 四條 8 以上
  };
  const thresholdOf = rule => THRESHOLD[rule] != null ? THRESHOLD[rule] : THRESHOLD.AAATT;

  // 「會進場的牌」（企劃 21-2）：對子、同花、兩張都 T 以上、有 A、相差 ≤2 的連張 → 比到攤牌；其餘當作棄牌
  function playable(c1, c2) {
    const r1 = c1 % 13, r2 = c2 % 13;
    return r1 === r2 || ((c1 / 13) | 0) === ((c2 / 13) | 0) || (r1 >= 8 && r2 >= 8) || r1 === 12 || r2 === 12 || Math.abs(r1 - r2) <= 2;
  }

  // 輸家的兩張手牌都要用到：拿掉任何一張手牌，牌型都會變小
  const tmp6 = [0, 0, 0, 0, 0, 0];
  function usesBoth(hole, board, full) {
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 5; i++) tmp6[i] = board[i];
      tmp6[5] = hole[k];
      if (evaluate(tmp6, 6) >= full) return false;
    }
    return true;
  }

  // 一手牌結束時判斷有沒有壞牌（bad beat）。hands：[[c1,c2], …]（第 i 位客人的手牌），board：5 張公牌
  // 回傳 null，或 { loser, winner（hands 的索引）, loserScore, winnerScore }
  function badBeat(hands, board, rule) {
    const th = thresholdOf(rule);
    const seven = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) seven[i] = board[i];
    let best = -1, bestI = -1;
    const scores = [];
    for (let i = 0; i < hands.length; i++) {
      const h = hands[i];
      if (!playable(h[0], h[1])) { scores.push(-1); continue; }   // 棄牌，不比到攤牌
      seven[5] = h[0]; seven[6] = h[1];
      const sc = evaluate(seven, 7);
      scores.push(sc);
      if (sc > best) { best = sc; bestI = i; }
    }
    // 找出夠大、輸掉、而且兩張手牌都用到的輸家（有好幾位時挑最大的那位）
    let lose = -1, loseSc = -1;
    for (let i = 0; i < hands.length; i++) {
      const sc = scores[i];
      if (sc < th || sc >= best || sc <= loseSc) continue;
      if (!usesBoth(hands[i], board, sc)) continue;
      lose = i; loseSc = sc;
    }
    if (lose < 0) return null;
    return { loser: lose, winner: bestI, loserScore: loseSc, winnerScore: best };
  }

  // 發牌：n 位客人各 2 張＋公牌 5 張（rnd：亂數函式，預設 Math.random）
  const deck = new Int8Array(52);
  function deal(n, rnd) {
    const R = rnd || Math.random;
    for (let i = 0; i < 52; i++) deck[i] = i;
    const need = n * 2 + 5;
    for (let i = 0; i < need; i++) { const j = i + Math.floor(R() * (52 - i)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    const hands = [];
    for (let i = 0; i < n; i++) hands.push([deck[i * 2], deck[i * 2 + 1]]);
    const board = [deck[n * 2], deck[n * 2 + 1], deck[n * 2 + 2], deck[n * 2 + 3], deck[n * 2 + 4]];
    return { hands, board };
  }

  // 7 張裡組成最大牌型的那 5 張（動畫裡用金框標出來）：回傳 7 張牌裡的索引
  function bestFive(cards) {
    const full = evaluate(cards);
    const n = cards.length, pick = [0, 0, 0, 0, 0];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      pick[0] = cards[a]; pick[1] = cards[b]; pick[2] = cards[c]; pick[3] = cards[d]; pick[4] = cards[e];
      if (evaluate(pick, 5) === full) return [a, b, c, d, e];
    }
    return [0, 1, 2, 3, 4];
  }

  return { RANKS, SUITS, CAT, rankOf, suitOf, parse, toText, evaluate, handName, thresholdOf, playable, usesBoth, badBeat, deal, bestFive, catOf };
})();
