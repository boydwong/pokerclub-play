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

  // 發牌：n 位客人各 h 張（預設 2；P13c 奧馬哈 4／5／6）＋公牌 5 張（rnd：亂數函式，預設 Math.random）
  // minRank：牌組只用這個點數以上（P13c 短牌＝4，只用 6～A 共 36 張）；牌不夠（例如 PLO6 坐 8 人要 53 張）直接擋下來
  // h＝2、minRank＝0 時和原本完全一樣（同一副牌順序、同樣用掉的亂數）
  const deck = new Int8Array(52);
  function deal(n, rnd, h, minRank) {
    const R = rnd || Math.random, H = h || 2, lo = minRank || 0;
    let m = 0;
    for (let s = 0; s < 4; s++) for (let r = lo; r < 13; r++) deck[m++] = s * 13 + r;
    const need = n * H + 5;
    if (need > m) throw new Error('牌不夠：' + n + ' 人 × ' + H + ' 張＋5 張公牌 > ' + m + ' 張');
    for (let i = 0; i < need; i++) { const j = i + Math.floor(R() * (m - i)); const x = deck[i]; deck[i] = deck[j]; deck[j] = x; }
    const hands = [];
    for (let i = 0; i < n; i++) { const a = []; for (let k = 0; k < H; k++) a.push(deck[i * H + k]); hands.push(a); }
    const b = n * H;
    const board = [deck[b], deck[b + 1], deck[b + 2], deck[b + 3], deck[b + 4]];
    return { hands, board };
  }
  // 一副牌最多坐幾人（每人 h 張、牌組 52 或 36 張）：PLO4 11、PLO5 9、PLO6 7、短牌 15
  const maxPlayers = (h, minRank) => Math.floor(((13 - (minRank || 0)) * 4 - 5) / (h || 2));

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

  // ================= P13c 奧馬哈（企劃 88-1）：一定要剛好用 2 張手牌＋3 張公牌 =================
  const BTRI = [[0, 1, 2], [0, 1, 3], [0, 1, 4], [0, 2, 3], [0, 2, 4], [0, 3, 4], [1, 2, 3], [1, 2, 4], [1, 3, 4], [2, 3, 4]];
  const five = [0, 0, 0, 0, 0];
  // 最大牌型＋用到哪幾張（給金框動畫）：{ score, hole:[i, j]（手牌索引）, board:[a, b, c]（公牌索引）}
  // 組數：4 張 6×10＝60、5 張 10×10＝100、6 張 15×10＝150
  function bestOmaha(hole, board) {
    let best = -1, bh = null, bb = null;
    const n = hole.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      five[0] = hole[i]; five[1] = hole[j];
      for (let t = 0; t < 10; t++) {
        const T = BTRI[t];
        five[2] = board[T[0]]; five[3] = board[T[1]]; five[4] = board[T[2]];
        const sc = evaluate(five, 5);
        if (sc > best) { best = sc; bh = [i, j]; bb = T; }
      }
    }
    return { score: best, hole: bh, board: bb ? bb.slice() : null };
  }
  const evaluateOmaha = (hole, board) => bestOmaha(hole, board).score;
  // 會比到攤牌的奧馬哈手牌（企劃 88-1）：有對子、或 3 張以上 T＋、或 A 帶同花（同花色還有別張）、或有 4 張點數相連（最大減最小 ≤4）
  function playableOmaha(hole) {
    const n = hole.length;
    let rm = 0, hi = 0, pair = false;
    for (let i = 0; i < n; i++) {
      const r = hole[i] % 13;
      if (rm & (1 << r)) pair = true;
      rm |= 1 << r;
      if (r >= 8) hi++;
    }
    if (pair || hi >= 3) return true;
    for (let i = 0; i < n; i++) if (hole[i] % 13 === 12) {
      const s = (hole[i] / 13) | 0;
      for (let j = 0; j < n; j++) if (j !== i && ((hole[j] / 13) | 0) === s) return true;
    }
    for (let lo = 0; lo <= 8; lo++) { let k = 0; for (let r = lo; r < lo + 5; r++) if (rm & (1 << r)) k++; if (k >= 4) return true; }
    return false;
  }
  // 這手牌有沒有機會到四條或同花順（沒有就不用算 60～150 組；壞牌彩池只看四條以上）
  const bc = new Int8Array(13), bs = new Int8Array(4), hc = new Int8Array(13), hs = new Int8Array(4);
  function mayQuadsOrSF(hole, board) {
    bc.fill(0); bs.fill(0); hc.fill(0); hs.fill(0);
    for (let i = 0; i < 5; i++) { bc[board[i] % 13]++; bs[(board[i] / 13) | 0]++; }
    for (let i = 0; i < hole.length; i++) { hc[hole[i] % 13]++; hs[(hole[i] / 13) | 0]++; }
    for (let r = 0; r < 13; r++) if ((hc[r] >= 2 && bc[r] >= 2) || (hc[r] >= 1 && bc[r] >= 3)) return true;
    for (let s = 0; s < 4; s++) if (bs[s] >= 3 && hs[s] >= 2) return true;
    return false;
  }
  // 壞牌彩池的輸家夠不夠格（企劃 88-2）：同花順以上一律算；四條要 ≥ minQuadRank，而且是手上的口袋對子做成的
  // （公牌三條＋手上一張湊成的四條不算）
  function omahaLoserOk(score, hole, minQuadRank) {
    const cat = catOf(score);
    if (cat >= CAT.sflush) return true;
    if (cat !== CAT.quads) return false;
    const q = Math.floor(score / 65536) % 16;
    if (q < minQuadRank) return false;
    let k = 0;
    for (let i = 0; i < hole.length; i++) if (hole[i] % 13 === q) k++;
    return k >= 2;
  }
  // 奧馬哈壞牌：hands＝[[4～6 張], …]、board 5 張；minQuadRank：門檻四條的點數（4＝2、8＝6、J＝9）
  // opt.minSeated：拿到牌的人數至少幾人（預設 4）。只有會比到攤牌的人（playableOmaha）參加比牌
  // 回傳 null，或 { loser, winner, loserScore, winnerScore }
  function badBeatOmaha(hands, board, minQuadRank, opt) {
    const minSeated = opt && opt.minSeated != null ? opt.minSeated : 4;
    if (hands.length < minSeated) return null;
    bc.fill(0); bs.fill(0);
    for (let i = 0; i < 5; i++) { bc[board[i] % 13]++; bs[(board[i] / 13) | 0]++; }
    let canBig = false;
    for (let i = 0; i < 13; i++) if (bc[i] >= 2) canBig = true;
    for (let i = 0; i < 4; i++) if (bs[i] >= 3) canBig = true;
    if (!canBig) return null;   // 公牌沒有對子、也沒有 3 張同花色：不可能有四條、同花順
    // 只算有機會到四條／同花順的人：其他人一定比四條小（不會是輸家，也贏不了四條以上的輸家），結果和全部都算一樣
    const scores = hands.map(h => (playableOmaha(h) && mayQuadsOrSF(h, board)) ? evaluateOmaha(h, board) : -1);
    let best = -1, bestI = -1;
    scores.forEach((sc, i) => { if (sc > best) { best = sc; bestI = i; } });
    let lose = -1, loseSc = -1;
    for (let i = 0; i < hands.length; i++) {
      const sc = scores[i];
      if (sc < 0 || sc >= best || sc <= loseSc) continue;
      if (!omahaLoserOk(sc, hands[i], minQuadRank)) continue;
      lose = i; loseSc = sc;
    }
    if (lose < 0) return null;
    return { loser: lose, winner: bestI, loserScore: loseSc, winnerScore: best };
  }

  // ================= P13c 短牌（6+ 德州，企劃 87-1）=================
  // 36 張（6～A）；同花＞葫蘆、順子＞三條；A 可以當最小：A-6-7-8-9 是最小的順子
  const CAT_S = { high: 0, pair: 1, two: 2, trips: 3, straight: 4, full: 5, flush: 6, quads: 7, sflush: 8 };
  function straightHighShort(mask) {
    for (let hi = 12; hi >= 8; hi--) { const need = 31 << (hi - 4); if ((mask & need) === need) return hi; }
    const low = (1 << 12) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 7);   // A 6 7 8 9（9 當最高）
    if ((mask & low) === low) return 7;
    return -1;
  }
  function evaluateShort(cards, len) {
    const n = len == null ? cards.length : len;
    cnt.fill(0); sm.fill(0);
    let rm = 0;
    for (let i = 0; i < n; i++) { const c = cards[i], r = c % 13, s = (c / 13) | 0; cnt[r]++; sm[s] |= 1 << r; rm |= 1 << r; }
    let flushMask = 0;
    for (let s = 0; s < 4; s++) {
      let m = sm[s], k = 0;
      while (m) { m &= m - 1; k++; }
      if (k >= 5) { flushMask = sm[s]; const sf = straightHighShort(sm[s]); if (sf >= 0) return pack(CAT_S.sflush, sf); }
    }
    let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      const k = cnt[r];
      if (k === 4) quad = r;
      else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) { const k = topRanks(rm & ~(1 << quad), 1, []); return pack(CAT_S.quads, quad, k[0]); }
    if (flushMask) { const k = topRanks(flushMask, 5, []); return pack(CAT_S.flush, k[0], k[1], k[2], k[3], k[4]); }   // 同花在葫蘆前面
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return pack(CAT_S.full, t1, Math.max(t2, p1));
    const st = straightHighShort(rm);
    if (st >= 0) return pack(CAT_S.straight, st);
    if (t1 >= 0) { const k = topRanks(rm & ~(1 << t1), 2, []); return pack(CAT_S.trips, t1, k[0], k[1]); }
    if (p2 >= 0) { const k = topRanks(rm & ~(1 << p1) & ~(1 << p2), 1, []); return pack(CAT_S.two, p1, p2, k[0]); }
    if (p1 >= 0) { const k = topRanks(rm & ~(1 << p1), 3, []); return pack(CAT_S.pair, p1, k[0], k[1], k[2]); }
    const k = topRanks(rm, 5, []);
    return pack(CAT_S.high, k[0], k[1], k[2], k[3], k[4]);
  }
  // 短牌的牌型名稱（名稱和德州一樣，只是大小順序不同）
  function handNameShort(score) {
    const cat = catOf(score), a = Math.floor(score / 65536) % 16, b = Math.floor(score / 4096) % 16, R = r => RANKS[r];
    switch (cat) {
      case CAT_S.sflush: return a === 12 ? '皇家同花順' : '同花順';
      case CAT_S.quads: return '四條 ' + R(a);
      case CAT_S.flush: return '同花';
      case CAT_S.full: return R(a) + ' 葫蘆帶 ' + R(b);
      case CAT_S.straight: return '順子';
      case CAT_S.trips: return '三條 ' + R(a);
      case CAT_S.two: return '兩對';
      case CAT_S.pair: return '一對 ' + R(a);
      default: return '高牌';
    }
  }
  // 短牌：7 張裡組成最大牌型的那 5 張（索引）
  function bestFiveShort(cards) {
    const full = evaluateShort(cards);
    const n = cards.length, pick = [0, 0, 0, 0, 0];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      pick[0] = cards[a]; pick[1] = cards[b]; pick[2] = cards[c]; pick[3] = cards[d]; pick[4] = cards[e];
      if (evaluateShort(pick, 5) === full) return [a, b, c, d, e];
    }
    return [0, 1, 2, 3, 4];
  }

  return { RANKS, SUITS, CAT, CAT_S, rankOf, suitOf, parse, toText, evaluate, handName, thresholdOf, playable, usesBoth, badBeat, deal, maxPlayers, bestFive, catOf,
    bestOmaha, evaluateOmaha, playableOmaha, mayQuadsOrSF, omahaLoserOk, badBeatOmaha, evaluateShort, handNameShort, bestFiveShort };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = HandEval;
