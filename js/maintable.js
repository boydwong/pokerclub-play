// P13k 今晚主桌的規則（企劃 docs/企劃/21_今晚主桌.md 第 184～187 節；數字在 CONFIG_MAINTABLE）
// 這裡全部是「算出結果」的函式：不碰畫面、不讀也不改 Game.S、不用 Math.random、不自己看時間（now 都由外面傳進來，毫秒）
//
// 一場（ses）＝ { sd 抽客人的種子, g 目標, n 來的客人（9 位）, w 心願 [想, 同桌的對象, 不想, 同桌的對象], ds 發牌的種子 }，欄位名和存檔 S.mt.cur 一樣
// 流程：draw 抽一場 → 玩家選 6 位（picks）→ 按「開打」才產生 ds → play 打牌 → moment 關鍵時刻 → settle 結算
// 兩個種子分開（191 節）：sd 由存檔底數 k、打過幾場 n 算出來（seedOf），還原舊存檔也是同一組客人；ds 按「開打」才有，誰都不能先看牌再排座位
// 誠實規則（185-1）：每次發牌的亂數只看「發牌的種子＋第幾次發牌」，和選了誰、怎麼打都沒有關係；
//   第 i 個位子拿到的牌，不管坐誰都一樣。個性只決定要不要進場、跟不跟、底池多大
const MainTable = (() => {
  const C = () => CONFIG_MAINTABLE;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const EPS = 1e-9;

  // ---- 亂數：同一個種子、同一條線（line）、同一個編號（k）永遠一樣 ----
  const LINE = { draw: 1, deal: 2, moment: 3, seed: 4, text: 5 };
  function rng(sd, line, k) {
    let s = (sd >>> 0) ^ Math.imul(line, 0x9E3779B1) ^ Math.imul((k || 0) + 1, 0x85EBCA6B);
    s = Math.imul(s ^ (s >>> 16), 0x45D9F3B); s = Math.imul(s ^ (s >>> 16), 0x45D9F3B); s ^= s >>> 16;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pickOne = (a, R) => a[Math.floor(R() * a.length)];
  function shuffle(a, R) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

  // 存檔底數 k、打過幾場 n → 這場抽客人的種子（同一場永遠一樣）
  const seedOf = (k, n) => Math.floor(rng(k, LINE.seed, n)() * 4294967296);
  // 發牌的種子合格嗎：0～4294967295 的整數。還沒按「開打」是 null，這時不能打牌
  const validDs = ds => Number.isInteger(ds) && ds >= 0 && ds <= 4294967295;
  // 三選一的句子：同一場、同一個位置（k＝第幾手；結算用 0）永遠同一句
  const oneOf = (list, ds, k) => pickOne(list, rng(ds, LINE.text, k));

  // ---- 查表 ----
  const person = id => C().people.find(p => p.id === id) || null;
  const goalOf = id => C().goals.find(g => g.id === id) || null;
  const momentOf = id => C().moments.find(m => m.id === id) || null;
  const has = (id, trait) => { const p = person(id); return !!p && p.t.includes(trait); };
  // 名單整理：不認得的、重複的拿掉
  const cleanIds = list => (Array.isArray(list) ? list : []).filter((id, i, a) => typeof id === 'string' && person(id) && a.indexOf(id) === i);
  // 這個名氣段位會來的人
  const poolOf = fameLv => C().people.filter(p => p.lv <= fameLv).map(p => p.id);

  // ================= 抽一場 =================
  // o：{ sd 種子（整數）, fameLv 名氣段位, last 上一場坐的 6 位, lastGoal 上一場的目標, first 第一場固定那一組, goal 指定目標（除錯用） }
  // 能來的人湊不到 6 位 → null
  function draw(o) {
    const c = C(), sd = (Number(o.sd) || 0) >>> 0;
    if (o.first) return { sd, g: c.first.g, n: c.first.n.slice(), w: c.first.w.slice() };
    const R = rng(sd, LINE.draw), pool = poolOf(o.fameLv);
    const last = cleanIds(o.last).filter(id => pool.includes(id));
    const back = shuffle(last, R), rest = shuffle(pool.filter(id => !last.includes(id)), R);
    const k = Math.min(back.length, Math.floor(R() * (c.returnMax + 1)));   // 上一場的人這場回來幾位：0～3
    let n = back.slice(0, k).concat(rest).slice(0, c.guests);
    if (n.length < c.guests) n = n.concat(back.slice(k)).slice(0, c.guests);   // 沒坐過的人不夠：才多請上一場的人
    if (n.length < c.seats) return null;
    n = shuffle(n, R);
    const goals = c.goals.filter(g => g.id !== o.lastGoal);                    // 同一種目標不連續兩場
    const g = goalOf(o.goal) ? o.goal : pickOne(goals.length ? goals : c.goals, R).id;
    return { sd, g, n, w: shuffle(n, R).slice(0, 4) };
  }

  // ================= 選人分數（184-7）=================
  const goalScore = (id, g) => { const G = goalOf(g), P = C().goalPoints, p = person(id); return p.t.reduce((s, t) => s + (G.love.includes(t) ? P.love : G.like.includes(t) ? P.like : G.bad.includes(t) ? P.bad : 0), 0); };
  // 兩個人符合哪幾條關係
  const pairRules = (a, b) => C().rules.filter(r => (has(a, r.a) && has(b, r.b)) || (has(a, r.b) && has(b, r.a)));
  // 兩個人是不是筆記裡的一對：回傳 'a+b'（順序照設定），不是就空字串
  const duoKey = (a, b) => { const d = C().duos.find(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a)); return d ? d.join('+') : ''; };
  const both = (picks, a, b) => picks.includes(a) && picks.includes(b);

  // 桌上這些人的明細（還沒坐滿 6 位也能算，選人畫面的關係列用）
  // rel：每條關係一筆 { a, b, v, text, k 哪一條規則 }；duo：同桌的筆記 'a+b'；goal：每人的目標分；wish：心願 { a, b, v, on 兩位都坐下了 }
  function detail(ses, picks) {
    const c = C(), P = cleanIds(picks).filter(id => ses.n.includes(id)), rel = [], duo = [], w = ses.w || [];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      pairRules(P[i], P[j]).forEach(r => rel.push({ a: P[i], b: P[j], v: r.v, text: r.text, k: r.a + '+' + r.b }));
      const k = duoKey(P[i], P[j]); if (k) duo.push(k);
    }
    const goal = P.map(id => ({ id, v: goalScore(id, ses.g) }));
    const wish = [];
    if (w.length === 4) wish.push({ a: w[0], b: w[1], v: c.wish, on: both(P, w[0], w[1]) }, { a: w[2], b: w[3], v: -c.wish, on: both(P, w[2], w[3]) });
    // 基本分：玩家查得到的規則全部加起來（不含筆記）
    const base = goal.reduce((s, x) => s + x.v, 0) + rel.reduce((s, x) => s + x.v, 0) + wish.reduce((s, x) => s + (x.on ? x.v : 0), 0);
    return { picks: P, goal, rel, wish, duo, base, full: base + duo.length * c.duo };
  }

  // 從 list 挑 k 個的所有組合
  function combos(list, k) {
    const out = [], cur = [];
    (function go(i) { if (cur.length === k) { out.push(cur.slice()); return; } for (let j = i; j <= list.length - (k - cur.length); j++) { cur.push(list[j]); go(j + 1); cur.pop(); } })(0);
    return out;
  }
  // 這 9 位所有 84 種坐法的基本分：最差、最好、最好的那一組
  // 基本分＝每個人自己的分＋每兩個人的分，所以先用 detail 算好 1 人、2 人的，再相加（和 84 種各跑一次 detail 結果相同，快很多）
  function range(ses) {
    const N = ses.n, one = N.map(a => detail(ses, [a]).base), two = N.map((a, i) => N.map((b, j) => (j > i ? detail(ses, [a, b]).base - one[i] - one[j] : 0)));
    let min = Infinity, max = -Infinity, best = null;
    combos(N.map((_, i) => i), C().seats).forEach(x => {
      let b = 0;
      for (let i = 0; i < x.length; i++) { b += one[x[i]]; for (let j = i + 1; j < x.length; j++) b += two[x[i]][x[j]]; }
      if (b < min) min = b;
      if (b > max) { max = b; best = x.map(i => N[i]); }
    });
    return { min, max, best };
  }
  // 原始分 → 0～70 的整數。四捨五入，但沒有真的到滿分就最多顯示 69
  function scale(v, r) {
    const top = C().points.pick;
    if (!(r.max > r.min)) return top;          // 怎麼選都一樣
    const x = top * (v - r.min) / (r.max - r.min);
    return x >= top - EPS ? top : Math.max(0, Math.min(top - 1, Math.round(x)));
  }
  // 六位是不是可以開打：剛好 6 位、都是這場的客人、沒有重複
  const validPicks = (ses, picks) => Array.isArray(picks) && picks.length === C().seats && cleanIds(picks).length === C().seats && picks.every(id => ses.n.includes(id));
  // 選人分：{ points 0～70, d 明細 }；r（range 的結果）可以先算好傳進來
  function pickScore(ses, picks, r) {
    const d = detail(ses, picks);
    return { points: scale(d.full, r || range(ses)), d };
  }
  // 結算的「一個建議」：只換一位，最多能提高多少。只看查得到的規則＋玩家已經發現的筆記（同桌的這次就會公布，也算）
  // 回傳 { out 換掉誰, in 換成誰, points 換完幾分 }；已經滿分、或換一位沒有更好 → null
  function suggest(ses, picks, known, r) {
    r = r || range(ses);
    const now = pickScore(ses, picks, r), seen = (known || []).concat(now.d.duo);
    if (now.points >= C().points.pick) return null;
    let top = now.d.full + EPS, ans = null;
    picks.forEach((out, i) => ses.n.filter(id => !picks.includes(id)).forEach(id => {
      const p = picks.slice(); p[i] = id;
      const d = detail(ses, p), v = d.base + d.duo.filter(k => seen.includes(k)).length * C().duo;
      if (v > top) { top = v; ans = { out, in: id, points: scale(v, r) }; }
    }));
    return ans;
  }

  // 結算那一句建議（183-3 第 6 點）：full 選人滿分／one 換一位／two 得一次換兩位／many 得一次換 n 位
  // 後兩種：換哪一位都不會更好，就找「換最少位就滿分」的組合；一樣多時挑 9 位順序排前面的
  function advice(ses, picks, known, r) {
    r = r || range(ses);
    const now = pickScore(ses, picks, r), seen = (known || []).concat(now.d.duo);
    if (now.points >= C().points.pick) return { k: 'full' };
    const s = suggest(ses, picks, known, r);
    if (s) return { k: 'one', out: [s.out], in: [s.in], n: s.points - now.points };
    let ans = null;
    combos(ses.n, C().seats).forEach(p => {
      const d = detail(ses, p), into = p.filter(id => !picks.includes(id));
      if (d.base + d.duo.filter(k => seen.includes(k)).length * C().duo >= r.max - EPS && (!ans || into.length < ans.in.length)) ans = { in: into, out: picks.filter(id => !p.includes(id)) };
    });
    return ans.in.length === 2 ? { k: 'two', out: ans.out, in: ans.in } : { k: 'many', n: ans.in.length };
  }

  // ================= 牌局（185-2）=================
  // 進場用的手牌分
  function holeScore(h) {
    const L = C().play, a = HandEval.rankOf(h[0]), b = HandEval.rankOf(h[1]), hi = Math.max(a, b), lo = Math.min(a, b);
    return hi + lo * L.lowRank + (hi === lo ? L.pair : 0) + (HandEval.suitOf(h[0]) === HandEval.suitOf(h[1]) ? L.suited : 0) + (hi - lo <= L.nearGap ? L.near : 0);
  }
  const enterNeed = id => C().play.enter + C().play.enterMods.reduce((s, m) => s + (m.any.some(t => has(id, t)) ? m.v : 0), 0);
  const maxOf = (seats, sc) => Math.max(...seats.map(i => sc[i]));

  // 誰亮牌（183-2）：贏家（最多 3 位）→ 只有一位贏家時加第二名 → 第 4 張、前 3 張領先的人至少各一位 → 不到 3 位照牌的大小補
  // order 留到最後的人（牌大的在前）、win 贏家、steps 每翻一次誰領先
  function openOf(order, win, steps) {
    const max = C().openMax, o = win.slice(0, max);
    if (win.length === 1) o.push(order[1]);
    [steps[1], steps[0]].forEach(s => { if (!s.lead.some(i => o.includes(i))) o.push(s.lead[0]); });
    order.forEach(i => { if (o.length < max && !o.includes(i)) o.push(i); });
    return o;
  }

  // 打一手：cards＝{ hands, board }（HandEval.deal 的結果），R＝這一手剩下的亂數（只用在敢拚的人要不要硬跟）
  // 進場不到 2 人、攤牌不到 2 人 → null（不算，重發）
  function playHand(picks, cards, R) {
    const L = C().play, H = HandEval, all = picks.map((_, i) => i);
    const enter = all.filter(i => holeScore(cards.hands[i]) >= enterNeed(picks[i]));
    if (enter.length < 2) return null;
    let pot = L.potBase + enter.length * L.potPer, live = enter;
    const st = [], scores = [];
    for (let k = 0; k < 3; k++) {
      const bd = cards.board.slice(0, 3 + k), sc = all.map(i => (live.includes(i) ? H.evaluate(cards.hands[i].concat(bd)) : -1)), top = maxOf(live, sc);
      const lead = live.filter(i => sc[i] === top);
      live = live.filter(i => sc[i] === top || (H.catOf(sc[i]) >= H.CAT.pair && sc[i] >= top * L.stayShare) || (has(picks[i], 'bold') && R() < L.boldCall));
      let bet = 0;
      if (live.length >= 2) {
        const cat = H.catOf(top), any = t => live.some(i => has(picks[i], t));
        bet = pot * L.bet[k] * Math.min(live.length, L.betMaxPeople)
          * (cat >= H.CAT.two ? L.betBig : cat === H.CAT.high ? L.betHigh : 1) * (any('bold') ? L.betBold : 1) * (any('rich') ? L.betRich : 1);
        pot += bet;
      }
      st.push({ lead, stay: live, bet, pot }); scores.push(sc);
      if (live.length < 2) return null;
    }
    // 攤牌：留到最後的人比大小
    const sc = scores[2], order = live.slice().sort((a, b) => sc[b] - sc[a]), win = order.filter(i => sc[i] === sc[order[0]]);
    const second = H.catOf(sc[order[1]]);
    // 畫面用：每翻一次，「留到最後的人」裡誰領先（皇冠）、各自的牌型分數
    const view = scores.map(s => { const m = maxOf(live, s); return { lead: live.filter(i => s[i] === m), sc: live.map(i => s[i]) }; });
    // 河牌換人領先（逆轉）：贏家沒有一位是轉牌時領先的。只看留到最後的人，跟畫面上皇冠有沒有換人一定一致
    const flip = !win.some(i => view[1].lead.includes(i));
    const fun = (second >= H.CAT.two ? 1 : 0) + (second >= H.CAT.trips ? 1 : 0) + (flip ? 1 : 0);
    return { hands: cards.hands, board: cards.board, enter, st, show: order, win, tie: win.length > 1, share: pot / win.length, name: H.handName(sc[order[0]]), scores: order.map(i => sc[i]),
      pot0: L.potBase + enter.length * L.potPer, pot, fun, flip, open: openOf(order, win, view), view: { seats: live, steps: view } };
  }
  const cardsAt = (ds, d) => { const R = rng(ds, LINE.deal, d); return { cards: HandEval.deal(C().seats, R), R }; };

  // 整場牌局：發到有 12 手為止（最多發 60 次），挑最精彩的 3 手，由普通到精彩排好
  // 位子 i＝picks[i]。回傳 { hands 打了幾手, deals 發了幾次, show:[3 手], fun 精彩度合計, points 0～20 }；選人不合格、還沒開打（沒有 ds）→ null
  function play(ses, picks) {
    const c = C();
    if (!validPicks(ses, picks) || !validDs(ses.ds)) return null;
    const list = [];
    let d = 0;
    while (list.length < c.hands && d < c.maxDeal) {
      const x = cardsAt(ses.ds, d), h = playHand(picks, x.cards, x.R);
      if (h) { h.no = list.length + 1; list.push(h); }
      d++;
    }
    const show = list.slice().sort((a, b) => b.fun - a.fun || b.pot - a.pot || a.no - b.no).slice(0, c.show).reverse();
    const fun = show.reduce((s, h) => s + h.fun, 0);
    return { hands: list.length, deals: d, show, fun, points: Math.round(fun * c.points.cards / c.play.funMax) };
  }

  // ---- 牌局畫面要說的事（183-2）：只回傳「代號＋哪幾位」，文字由畫面填 ----
  const CATS = ['high', 'pair', 'two', 'trips', 'straight', 'flush', 'full', 'quads', 'sflush'];
  const rankTx = r => HandEval.RANKS[r].replace('T', '10');
  // 牌型分數 → { id 牌型代號（A 最大的同花順＝royal）, kind 種類, A, B 點數 }。B 只有兩對、葫蘆有
  function handInfo(score) {
    const kind = CATS[HandEval.catOf(score)], a = Math.floor(score / 65536) % 16, b = Math.floor(score / 4096) % 16;
    return { id: kind === 'sflush' && a === 12 ? 'royal' : kind, kind, A: rankTx(a), B: kind === 'two' || kind === 'full' ? rankTx(b) : '' };
  }
  const sameHand = (x, y) => { const a = handInfo(x), b = handInfo(y); return a.id === b.id && a.A === b.A && a.B === b.B; };
  // 皇冠：第 k 次翻牌（0 前三張、1 第 4 張、2 最後一張）領先、而且亮牌的人
  const crownOf = (h, k) => h.view.steps[k].lead.filter(i => h.open.includes(i));
  // 翻牌那一行：one 一位領先、same 領先的人沒變、move 換人、two 兩位一樣大、many 三位以上。who＝位子，n＝幾位
  function stepOf(h, k) {
    const lead = h.view.steps[k].lead;
    if (lead.length > 2) return { k: 'many', who: [], n: lead.length };
    const who = crownOf(h, k);                      // 兩位一樣大、其中一位蓋著牌：只說亮牌的那位
    if (who.length === 2) return { k: 'two', who, n: 2 };
    return { k: !k ? 'one' : h.view.steps[k - 1].lead.includes(who[0]) ? 'same' : 'move', who, n: 1 };
  }
  // 結尾那一句用哪一種（由上往下，符合第一個就用）。lose＝句子裡的 {輸}；close＝後面要不要接「…差一點」
  function endOf(h) {
    const top = h.scores[0], n = h.win.length, H = HandEval;
    if (n > 1) return { k: H.evaluate(h.board) === top ? 'board' : n > 2 ? 'tie3' : 'tie2', lose: null, close: false };
    const lose = h.show[1], s2 = h.scores[1], cat = H.catOf(top);
    if (sameHand(top, s2)) return { k: 'kick', lose, close: false };
    if (h.flip) return { k: 'flip', lose: crownOf(h, 1)[0], close: false };
    if (cat === H.catOf(s2)) return { k: 'same', lose, close: false };
    return { k: cat >= H.CAT.full ? 'big' : 'norm', lose, close: H.catOf(s2) >= H.CAT.two };
  }
  // 結果要打金框的牌：亮牌的贏家各自組成牌型的 5 張（公牌先算，公牌最大時就是 5 張公牌）
  function hotCards(h) {
    const out = new Set();
    h.win.filter(i => h.open.includes(i)).forEach(i => { const seven = h.board.concat(h.hands[i]); HandEval.bestFive(seven).forEach(x => out.add(seven[x])); });
    return [...out];
  }

  // ================= 關鍵時刻（第 186 節）：每場剛好一次 =================
  // 甲、乙怎麼挑。h＝玩家剛看完的第 1 手（沒有就全部隨機）；mix＝6 位洗過的順序
  function whoOf(kind, picks, h, mix) {
    const at = i => picks[i], rest = id => [id, mix.find(x => x !== id)];
    if (!h || kind === 'any') return mix.slice(0, 2);
    if (kind === 'winner') return rest(at(h.win[0]));
    if (kind === 'pair') return [at(h.show[0]), at(h.show[1])];
    const seat = id => picks.indexOf(id);          // cold：沒跟到底的 → 沒贏的 → 隨機
    return rest(mix.find(id => !h.show.includes(seat(id))) || mix.find(id => !h.win.includes(seat(id))) || mix[0]);
  }
  // last＝上一場的狀況（不連續兩場一樣）；game＝play 的結果，先算好可以傳進來
  // 回傳 { id, a 甲, b 乙, opts:[適合的目標代號]（順序隨機） }；玩家選了哪個就記代號。文字由畫面填
  function moment(ses, picks, last, game) {
    game = game || play(ses, picks);
    if (!game) return null;
    const R = rng(ses.ds, LINE.moment), list = C().moments.filter(m => m.id !== last), m = pickOne(list.length ? list : C().moments, R);
    const who = whoOf(m.who, picks, game.show[C().momentAfter - 1], shuffle(picks, R));
    return { id: m.id, a: who[0], b: who[1], opts: shuffle(Object.keys(m.opts), R) };
  }
  // 選了 choice（目標代號）：對味 10 分，選別的 4 分；還沒選或不認得 → null
  const momentScore = (ses, choice) => (goalOf(choice) ? (choice === ses.g ? C().points.momentHit : C().points.momentMiss) : null);

  // ================= 結算（第 187 節）=================
  const starOf = total => { let s = 1; C().stars.forEach((x, i) => { if (total >= x.min) s = i + 1; }); return s; };
  const starInfo = star => C().stars[star - 1] || null;
  // 「為什麼」（183-3）：最多 3 行、加分在前。回傳 [{ ok 加分嗎, k 代號, a, b 哪兩位, n 幾對／幾位 }]
  //   k：rel 關係（另有 rule＝哪一條）、wishOk、wishNo、love、bad、cardsGood、cardsLow、momentOk、miss、played（文字在 CONFIG_MAINTABLE.text）
  function whyOf(ses, d, pick, game, hit) {
    const W = C().why, G = goalOf(ses.g), good = [], less = [], by = {};
    d.rel.forEach(r => {
      // {甲} 要是有 a 個性的那位
      const ab = r.k.split('+'), turn = !(has(r.a, ab[0]) && has(r.b, ab[1])), x = by[r.k] || (by[r.k] = { k: 'rel', rule: r.k, a: turn ? r.b : r.a, b: turn ? r.a : r.b, n: 0, w: 0 });
      x.n++; x.w += r.v;
    });
    const all = Object.values(by);
    d.wish.forEach(w => { if (w.on) all.push({ k: w.v > 0 ? 'wishOk' : 'wishNo', a: w.a, b: w.b, n: 1, w: w.v }); });
    const love = d.picks.filter(id => G.love.some(t => has(id, t))).length;
    if (love >= W.loveMin) all.push({ k: 'love', n: love, w: love });
    const worst = d.goal.reduce((m, x) => (x.v < m.v ? x : m), d.goal[0]);
    if (worst.v < 0) all.push({ k: 'bad', a: worst.id, n: 1, w: worst.v });
    all.sort((x, y) => Math.abs(y.w) - Math.abs(x.w));
    all.forEach(x => { if (x.w > 0) good.push(x); });
    if (game.points >= W.cardsGood) good.push({ k: 'cardsGood' });
    if (hit) good.push({ k: 'momentOk' });
    if (!good.length) good.push({ k: 'played', n: game.hands });
    if (!hit) less.push({ k: 'miss' });
    if (pick < C().points.pick) { const m = all.find(x => x.w < 0); if (m) less.push(m); }   // 選人滿分就不列關係的少拿，不然兩句話打架
    if (game.points <= W.cardsLow) less.push({ k: 'cardsLow' });
    const L = less.slice(0, W.lessMax);
    return good.slice(0, W.max - L.length).map(x => ({ ok: true, ...x })).concat(L.map(x => ({ ok: false, ...x })));
  }
  // known：玩家已經發現的筆記 ['a+b', …]；last：上一場的狀況；game：play 的結果（先算好可以傳進來）。還沒選關鍵時刻、還沒開打、選人不合格 → null（不能結算）
  // 回傳 { star, total, pick, cards, moment（三項分數）, rate 加成, tipU 小費幾個 U, d 選人明細, newDuo 新發現的筆記, tip 建議（advice）, why 為什麼, mo 關鍵時刻, game 牌局 }
  function settle(ses, picks, choice, known, last, game) {
    game = game || play(ses, picks);
    const mo = momentScore(ses, choice);
    if (!game || mo == null) return null;
    const r = range(ses), p = pickScore(ses, picks, r), total = p.points + game.points + mo, star = starOf(total), old = known || [];
    return { star, total, pick: p.points, cards: game.points, moment: mo, rate: starInfo(star).rate, tipU: starInfo(star).tipU,
      d: p.d, newDuo: p.d.duo.filter(k => !old.includes(k)), tip: advice(ses, picks, old, r), why: whyOf(ses, p.d, p.points, game, choice === ses.g), mo: moment(ses, picks, last, game), game };
  }

  // ================= 場次（187-3）。now 用伺服器時間 =================
  const chargeMs = () => C().chargeHours * 3600000;
  // 補場次：m＝{ ch 剩幾場, at 上次補的時間 }（沒有就給滿 3 場）；回傳新的 { ch, at }。at 在未來、壞掉 → 當作現在
  // now 不是正常數字（還沒拿到伺服器時間）→ 什麼都不補，原樣退回
  function recharge(m, now) {
    const max = C().chargeMax;
    if (!isNum(now)) return m;
    if (!m || !isNum(m.ch)) return { ch: max, at: now };
    const ch = Math.max(0, Math.min(max, Math.floor(m.ch))), at = isNum(m.at) && m.at <= now ? m.at : now;
    const add = Math.floor((now - at) / chargeMs());
    return ch + add >= max ? { ch: max, at: now } : { ch: ch + add, at: at + add * chargeMs() };
  }
  // 還要幾毫秒補下一場（滿了＝0）
  const nextIn = (m, now) => { if (!isNum(now)) return null; const x = recharge(m, now); return x.ch >= C().chargeMax ? 0 : x.at + chargeMs() - now; };
  // 按「開打」扣一場；沒場次 → null。滿場時從現在開始算下一場
  function spend(m, now) { if (!isNum(now)) return null; const x = recharge(m, now); return x.ch > 0 ? { ch: x.ch - 1, at: x.at } : null; }

  // ================= 加成（187-2、187-4）。seg＝[{ s 星數, left 剩幾秒 }]，排第一的先用 =================
  const segSec = () => C().segHours * 3600;
  const segFull = seg => seg.length >= C().segMax;
  const rateOf = seg => (seg.length ? starInfo(seg[0].s).rate : 0);          // 現在這一刻的加成
  const segLeft = seg => seg.reduce((a, x) => a + x.left, 0);                // 全部加起來剩幾秒
  // 排進一段：1 星沒有加成不排；已經排滿也不排。回傳新的 seg
  const addSeg = (seg, star) => { const x = starInfo(star); return x && x.rate > 0 && !segFull(seg) ? seg.concat({ s: star, left: segSec() }) : seg.slice(); };
  // 營業 sec 秒：從前面開始扣。回傳 { seg 剩下的, rate 這段時間的平均加成 }（中間換段、用完都照秒數分開算）
  function useSeg(seg, sec) {
    const out = seg.map(x => ({ s: x.s, left: x.left }));
    let rest = sec > 0 ? sec : 0, sum = 0;
    while (rest > 0 && out.length) {
      const t = Math.min(rest, out[0].left);
      sum += t * rateOf(out); out[0].left -= t; rest -= t;
      if (out[0].left <= EPS) out.shift();
    }
    return { seg: out, rate: sec > 0 ? sum / sec : 0 };
  }
  // 和其他加成合起來的總倍率：方針 ×（1＋好口碑＋主桌），相加的部分最多 +30%，整個最多 ×1.5（不會比只有方針還少）
  function totalMult(rate, repute, policy) {
    const c = C(), p = policy == null ? 1 : policy;
    return Math.max(p, Math.min(c.totalCap, p * (1 + Math.min(c.addCapWithRepute, (rate || 0) + (repute || 0)))));
  }

  return {
    person, goalOf, momentOf, poolOf, cleanIds, draw,
    seedOf, validDs, oneOf, goalScore, pairRules, duoKey, detail, combos, range, validPicks, pickScore, suggest, advice,
    holeScore, enterNeed, cardsAt, playHand, play, openOf, handInfo, crownOf, stepOf, endOf, hotCards, moment, momentScore,
    starOf, starInfo, settle,
    recharge, nextIn, spend, segFull, rateOf, segLeft, addSeg, useSeg, totalMult,
  };
})();
