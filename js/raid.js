// P12 踢館：計算用的純函式（企劃 docs/企劃/7_踢館.md 第 55～61 節）
// 原則（DECISIONS「P12 踢館：先用手機算」）：這個檔案不碰畫面（DOM）、不讀遊戲存檔（Game.S），輸入全部用參數，
// 之後 P15 改成伺服器算時，整個檔案可以直接搬去 Cloud Functions（Node 用 module.exports 載入）。
// 每個函式最後一個參數 cfg＝CONFIG_RAID；沒給時才用全域的 CONFIG_RAID（瀏覽器裡方便呼叫）。
// 金額一律整數；勝率、防守一律整數 %（避免 0.30 − 0.14 這種小數誤差）。
const Raid = (() => {
  const CFG = cfg => cfg || (typeof CONFIG_RAID !== 'undefined' ? CONFIG_RAID : null);
  const HOUR = 3600000, DAY = 86400000;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const pct = r => Math.round(r * 100);                       // 0.30 → 30
  const GRADES = ['common', 'rare', 'epic', 'legendary'];
  const gradeOk = g => (GRADES.includes(g) ? g : 'common');

  // ================= 保險箱（企劃 56-2）=================
  // Σbb：每張撲克桌目前盲注的大盲加起來。tables＝[{ tierId }]、tiers＝CONFIG.tiers（[{ bb }]）
  function sumBB(tables, tiers) {
    if (!Array.isArray(tables) || !Array.isArray(tiers)) return 0;
    return tables.reduce((a, t) => {
      const tr = t && Number.isInteger(t.tierId) ? tiers[t.tierId - 1] : null;
      return a + (tr && isNum(tr.bb) ? tr.bb : 0);
    }, 0);
  }
  // 公開資料 look 版：別人的店只有 [{ tier }]（Social.cleanPub 的 tables）
  const sumBBOfLook = (tables, tiers) => sumBB((tables || []).map(t => ({ tierId: t && t.tier })), tiers);
  // 每日營運費（只用來算保底，不會真的扣錢）＝ Σbb × 200
  const dailyOps = (sbb, cfg) => Math.max(0, Math.round((sbb || 0) * CFG(cfg).vault.opsPerTableBB));
  // 保險箱（保底線）＝ 每日營運費 × 7 ＝ Σbb × 1400
  const vault = (sbb, cfg) => dailyOps(sbb, cfg) * CFG(cfg).vault.days;

  // ================= 獎金、出場費（企劃 56-3）=================
  // 比例換成萬分比整數（0.075 → 750），金額一律用整數算，大金額也不會有小數誤差（2^53 以內完全準）
  const bp = r => Math.round(r * 10000);
  // floor(x × b / 10000)、ceil(x × b / 10000)：x 拆成「萬的倍數」＋「餘數」分開乘，中間值不會超過 2^53
  const mulFloor = (x, b) => Math.floor(x / 10000) * b + Math.floor((x % 10000) * b / 10000);
  const mulCeil = (x, b) => Math.floor(x / 10000) * b + Math.ceil((x % 10000) * b / 10000);
  // 可贏部分＝max(0, 對方現金 − 對方保險箱)；獎金＝floor(min(現金 × 賭客比例, 可贏部分))
  function prize(cash, floorAmt, kind, cfg) {
    const g = CFG(cfg).gamblers[kind];
    if (!g || !isNum(cash) || cash <= 0) return 0;
    const c = Math.floor(cash);
    const free = Math.max(0, c - (isNum(floorAmt) ? Math.max(0, Math.ceil(floorAmt)) : 0));
    return Math.max(0, Math.min(mulFloor(c, bp(g.take)), free));
  }
  // 出場費的萬分比：一般＝出場費比例（1500／3000／4500）；復仇再 × 0.5（750／1500／2250）
  function feeBp(kind, revenge, cfg) {
    const c = CFG(cfg), g = c.gamblers[kind];
    return g ? bp(g.feeRate * (revenge ? c.revenge.feeMult : 1)) : 0;
  }
  // 出場費＝ceil(獎金 × 出場費比例)；復仇再 × 0.5（半價）
  // 純整數運算（P12a 用 Math.round(raw × 1e6)，獎金 1.28 兆以上中間值超過 2^53，會多算 1）
  function fee(prizeAmt, kind, revenge, cfg) {
    const b = feeBp(kind, revenge, cfg);
    if (!b || !isNum(prizeAmt) || prizeAmt <= 0) return 0;
    return mulCeil(Math.floor(prizeAmt), b);
  }
  // ---- 給規則（firestore.rules、模擬後端）用的整數比例：規則裡沒有小數 ----
  // 獎金上限：prize × den ≤ cash × num（街頭 1/20、職業 3/40、賭神 1/10）
  const PRIZE_FRAC = { street: [1, 20], pro: [3, 40], god: [1, 10] };
  // 出場費：fee × den 在 [prize × num, prize × num + den) 之間（＝無條件進位）；一般 den 100、復仇 den 200
  const FEE_NUM = { street: 15, pro: 30, god: 45 };
  const feeFrac = (kind, revenge) => [FEE_NUM[kind] || 0, revenge ? 200 : 100];
  // 用 BigInt 檢查（大金額也準）；回傳 true＝合規則
  const big = v => BigInt(Math.floor(v));
  function prizeOk(prizeAmt, cash, kind) {
    const f = PRIZE_FRAC[kind];
    if (!f || !Number.isSafeInteger(prizeAmt) || prizeAmt < 1 || !isNum(cash) || cash < 0) return false;
    return big(prizeAmt) * BigInt(f[1]) <= big(cash) * BigInt(f[0]);
  }
  function feeOk(prizeAmt, feeAmt, kind, revenge) {
    const [n, d] = feeFrac(kind, revenge);
    if (!n || !Number.isSafeInteger(prizeAmt) || !Number.isSafeInteger(feeAmt) || prizeAmt < 1 || feeAmt < 0) return false;
    const lo = big(prizeAmt) * BigInt(n), f = big(feeAmt) * BigInt(d);
    return f >= lo && f < lo + BigInt(d);
  }
  // 反殺：踢失敗時防守方拿到 floor(出場費 × 0.5)
  const counterGain = (feeAmt, cfg) => Math.max(0, Math.floor((feeAmt || 0) * CFG(cfg).counter.feeShare + 1e-7));
  // 被踢的人上線實際被拿走（企劃 56-4）：max(0, min(獎金, 現在現金 − 現在保險箱))，不會扣成負數、不會扣進保險箱
  const took = (prizeAmt, coinsNow, floorNow) => Math.max(0, Math.floor(Math.min(prizeAmt || 0, (coinsNow || 0) - Math.max(0, floorNow || 0))));

  // ================= 勝率（企劃 55-2）=================
  // 實際勝率 %＝max(最低勝率, 基本勝率 − 對方防守%)；df＝對方公開資料的防守 %（0～20 整數）
  function winPct(kind, df, cfg) {
    const c = CFG(cfg), g = c.gamblers[kind];
    if (!g) return 0;
    return Math.max(pct(c.minWinRate), pct(g.winRate) - clampDef(df, c));
  }
  // 期望值（以獎金 P 為單位的 %）＝勝率 − 出場費比例（企劃 55-4 表）
  const evPct = (kind, df, revenge, cfg) => {
    const c = CFG(cfg), g = c.gamblers[kind];
    if (!g) return 0;
    return winPct(kind, df, c) - Math.round(pct(g.feeRate) * (revenge ? c.revenge.feeMult : 1) * 100) / 100;
  };
  // 勝負：rnd＝0～1 的亂數（Math.random()）；rnd < 勝率 → 成功
  const roll = (ratePct, rnd) => isNum(rnd) && rnd < ratePct / 100;

  // ================= 防守（企劃 55-3、57、58）=================
  const clampDef = (df, cfg) => (isNum(df) ? Math.max(0, Math.min(CFG(cfg).defense.totalCap, Math.floor(df))) : 0);
  // 保全最多升到幾級：取「這個 grade 的等級上限」和「名氣段位允許」比較小的（段位 < 3＝0）
  function guardMaxLv(grade, fameTier, cfg) {
    const g = CFG(cfg).guard;
    let byTier = 0;
    Object.keys(g.lvByFameTier).forEach(t => { if ((fameTier || 0) >= Number(t)) byTier = Math.max(byTier, g.lvByFameTier[t]); });
    return Math.min(g.maxLvByGrade[gradeOk(grade)], byTier);
  }
  // 要升到第 n 級，名氣段位最少要幾段（null＝這個 grade 升不到）
  function guardNeedTier(n, grade, cfg) {
    const g = CFG(cfg).guard;
    if (n > g.maxLvByGrade[gradeOk(grade)]) return null;
    const ts = Object.keys(g.lvByFameTier).map(Number).sort((a, b) => a - b);
    for (const t of ts) if (g.lvByFameTier[t] >= n) return t;
    return null;
  }
  // 第 n 級的價格＝Σbb × 300 × 1.8^(n−1)，四捨五入成整數（Σbb：買的當下所有撲克桌的大盲總和）
  function guardCost(sbb, n, cfg) {
    const g = CFG(cfg).guard;
    if (!Number.isInteger(n) || n < 1) return 0;
    return Math.round((sbb || 0) * g.costSumBB * Math.pow(g.costGrowth, n - 1));
  }
  // 保全防守%＝min(單項上限[grade], 等級 × 1 + grade 加成)；Lv0（還沒請）＝0
  function guardPct(lv, grade, cfg) {
    const c = CFG(cfg), gr = gradeOk(grade);
    if (!Number.isInteger(lv) || lv <= 0) return 0;
    const l = Math.min(lv, c.guard.maxLvByGrade[gr]);
    return Math.max(0, Math.min(c.defense.itemCapByGrade[gr], l * c.guard.pctPerLv + c.guard.gradeBonus[gr]));
  }
  // 王牌荷官防守%＝min(單項上限[grade], 星等基礎 + floor(等級 × 0.4) + grade 加成)；外借中＝0
  function acePct(star, lv, grade, lent, cfg) {
    const c = CFG(cfg), gr = gradeOk(grade), a = c.ace;
    if (lent && a.lentCountsZero) return 0;
    const base = a.starBase[star];
    if (!base) return 0;
    const l = Number.isInteger(lv) && lv > 0 ? lv : 0;
    const add = Math.floor(Math.round(l * a.perLv * 1e6) / 1e6);   // 3 × 0.4＝1.2000000000000002 → 1
    return Math.max(0, Math.min(c.defense.itemCapByGrade[gr], base + add + a.gradeBonus[gr]));
  }
  // 合計防守%＝min(總上限 20, 保全% + 荷官%)
  // o＝{ guardLv, guardGrade, ace: { star, lv, grade, lent } | null }
  function defense(o, cfg) {
    const c = CFG(cfg);
    o = o || {};
    const g = guardPct(o.guardLv, o.guardGrade, c);
    const a = o.ace ? acePct(o.ace.star, o.ace.lv, o.ace.grade, !!o.ace.lent, c) : 0;
    return { guard: g, ace: a, total: Math.min(c.defense.totalCap, g + a) };
  }

  // ================= 能不能踢（企劃 54-3；照順序只回傳第一個原因）=================
  // o＝{ myTier, bound（綁定 Google＋有遊戲 ID）, rv（復仇）, cash（對方公開現金；null＝舊版）, tierLv（對方段位）, vaultAmt（對方保險箱）,
  //      casino（對方公開資料 look 最後的 c 旗標：1＝21 點桌開了、2＝百家樂桌開了；不是數字＝看不出來＝當作沒開）,
  //      shield（對方 raidshield { last 毫秒, day, wins } 或 null）, now（伺服器毫秒）, day（今天）, hit（今天踢過他）, used（今天派了幾次）, coins（我的現金）}
  // 回傳 { why: null|'tier'|'bind'|'old'|'newbie'|'noCasino'|'shield'|'full'|'hit'|'used'|'vault'|'coins', left（保護剩幾毫秒）}
  // 對方開了哪幾種娛樂桌（踢館只能用對方開了的那種玩）：照 CONFIG_RAID.styles 的順序（百家樂在前）
  // casino＝look 的 c 旗標（Social.cleanPub 的 casino）：位元 1＝21 點、2＝百家樂、4＝三公、8＝妞妞（P13b）；和 firestore.rules validRaid 的 look 檢查一樣
  const STYLE_BIT = { bj: 1, bac: 2, sg: 4, nn: 8 };
  const STYLE_ORDER = ['bac', 'bj', 'sg', 'nn'];
  function openStyles(casino) {
    const c = Number.isInteger(casino) ? casino : 0;
    return STYLE_ORDER.filter(s => (c & STYLE_BIT[s]) !== 0);
  }
  const styleOpen = (casino, style) => openStyles(casino).includes(style);
  function kickBlock(o, cfg) {
    const c = CFG(cfg), L = c.limits, need = c.unlockFameLv;
    if ((o.myTier || 0) < need) return { why: 'tier' };
    if (!o.bound) return { why: 'bind' };
    if (!isNum(o.cash)) return { why: 'old' };
    if ((o.tierLv || 0) < need) return { why: 'newbie' };
    if (!openStyles(o.casino).length) return { why: 'noCasino' };   // P12 修正（老闆）：對方娛樂桌都沒開＝不能踢
    const sh = o.shield;
    // P12 補充 2（老闆）：復仇不管對方的 6 小時保護（一天 4 次、保險箱照樣擋）
    if (!o.rv && sh && isNum(sh.last)) {
      const left = sh.last + L.shieldHours * HOUR - o.now;
      if (left > 0) return { why: 'shield', left };
    }
    if (sh && sh.day === o.day && (sh.wins || 0) >= L.maxLossesPerDay) return { why: 'full' };
    if (!o.rv && o.hit) return { why: 'hit' };
    if (!o.rv && (o.used || 0) >= L.perDay) return { why: 'used' };
    const p = prize(o.cash, o.vaultAmt, c.order[0], c);
    if (p <= 0) return { why: 'vault' };
    if ((o.coins || 0) < fee(p, c.order[0], !!o.rv, c)) return { why: 'coins' };
    return { why: null };
  }

  // ================= 過場的牌（美術規範 16-5：勝負先算、再挑牌）=================
  // 回傳 { a: 我方兩張, b: 對方兩張, sa, sb（點數）}；每張 [牌面, 紅色]；只用 A、2～9、K、Q
  // 百家樂：點數＝和的個位數（K、Q＝0）；21 點：K、Q＝10、A＝11
  function hands(style, win, rnd) {
    const r = isNum(rnd) ? rnd : 0;
    if (style === 'sg' || style === 'nn') return handsSgNn(style, win, r);
    const BAC = { win: [[['3', 0], ['5', 1], ['2', 1], ['3', 0]], [['4', 1], ['4', 0], ['A', 0], ['5', 1]], [['9', 0], ['K', 1], ['3', 1], ['3', 0]]],
      lose: [[['A', 1], ['3', 0], ['4', 0], ['5', 1]], [['2', 0], ['Q', 1], ['K', 0], ['7', 1]], [['5', 1], ['A', 0], ['9', 0], ['Q', 1]]] };
    const BJ = { win: [[['K', 0], ['Q', 1], ['9', 0], ['9', 1]], [['A', 1], ['9', 0], ['K', 1], ['8', 0]], [['K', 1], ['9', 0], ['8', 0], ['9', 1]]],
      lose: [[['7', 1], ['K', 0], ['K', 1], ['Q', 0]], [['8', 0], ['9', 1], ['A', 1], ['8', 0]], [['K', 0], ['7', 1], ['9', 1], ['Q', 0]]] };
    const set = (style === 'bj' ? BJ : BAC)[win ? 'win' : 'lose'];
    const h = set[Math.min(set.length - 1, Math.floor(r * set.length))];
    const v = style === 'bj' ? (x => x === 'A' ? 11 : (x === 'K' || x === 'Q') ? 10 : Number(x)) : (x => x === 'A' ? 1 : (x === 'K' || x === 'Q') ? 0 : Number(x));
    const sum = cs => { const t = cs.reduce((a, x) => a + v(x[0]), 0); return style === 'bj' ? t : t % 10; };
    const a = [h[0], h[1]], b = [h[2], h[3]];
    return { a, b, sa: sum(a), sb: sum(b) };
  }

  // P13b 三公、妞妞的過場牌（企劃 89-4）：每種玩法贏、輸各 3 組固定牌，照 rnd 挑一組
  // 回傳 { a: 我方, b: 對方（每張 [牌面, 紅色, 花色]）, sa, sb（三公＝點數、妞妞＝牛幾 0～10）, la, lb（牌型文字）, ga, gb（妞妞湊牛的 3 張在前＝3，無牛＝0）}
  // la、lb 用 js/sgnn.js 的規則算出來（不是手寫），測試會檢查「贏的組合真的贏」
  const SG_CUT = {
    win: ['K♠ Q♥ K♦|9♠ 9♥ A♣', 'Q♠ 4♥ 5♣|3♦ 4♠ A♥', 'K♣ Q♦ 8♠|5♥ 2♠ Q♣'],
    lose: ['2♠ 3♥ A♣|K♦ Q♠ 7♥', '9♠ 9♦ 9♣|K♥ K♣ Q♦', 'Q♠ 5♥ 2♣|Q♥ 4♠ 4♦'],
  };
  const NN_CUT = {
    win: ['7♠ 3♥ K♦ K♣ Q♥|9♠ 8♥ 2♣ 5♦ A♠', '4♥ 6♠ K♣ 9♦ 8♠|3♠ 7♦ Q♣ A♥ 2♠', '2♦ 8♣ K♠ 6♥ 3♣|A♦ 9♥ K♥ 2♣ 4♠'],
    lose: ['A♣ 2♥ 3♠ 4♦ K♠|7♥ 3♣ Q♠ 5♠ K♥', '6♦ 4♣ Q♥ 3♥ 2♦|K♦ Q♣ K♣ 5♥ 5♣', '9♣ A♠ K♥ 3♦ 3♠|8♦ 2♥ Q♦ 4♥ 4♣'],
  };
  const SG_LIB = () => (typeof SgNn !== 'undefined' ? SgNn : (typeof require === 'function' ? require('./sgnn.js') : null));
  function handsSgNn(style, win, r) {
    const L = SG_LIB(), set = (style === 'sg' ? SG_CUT : NN_CUT)[win ? 'win' : 'lose'];
    const [A, B] = set[Math.min(set.length - 1, Math.floor(r * set.length))].split('|').map(x => L.hand(x));
    const out = c => [L.RANKS[c.r], L.red(c) ? 1 : 0, L.SUITS[c.s]];
    if (style === 'sg') {
      const ea = L.sgEval(A), eb = L.sgEval(B);
      return { a: A.map(out), b: B.map(out), sa: ea.pts, sb: eb.pts, la: ea.label, lb: eb.label, ga: 0, gb: 0 };
    }
    // 妞妞：湊牛的 3 張排前面（固定牌本來就這樣排；無牛照原順序）
    const ea = L.nnEval(A), eb = L.nnEval(B);
    const ord = (h, e) => e.order.map(i => h[i]);
    return { a: ord(A, ea).map(out), b: ord(B, eb).map(out), sa: ea.niu, sb: eb.niu, la: ea.label, lb: eb.label, ga: ea.group, gb: eb.group };
  }

  // ================= 日期、週（企劃 59、61-2）=================
  // 換日：台灣時間 05:00（和 Help.dayOf、firestore.rules twDay() 同一套）→ 'YYYY-MM-DD'
  function dayOf(ms, twOffsetHours, resetHour) {
    const tw = isNum(twOffsetHours) ? twOffsetHours : 8, rs = isNum(resetHour) ? resetHour : 5;
    const d = new Date(ms + (tw - rs) * HOUR);
    const p2 = n => (n < 10 ? '0' : '') + n;
    return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
  }
  // 週編號 W＝floor((毫秒 + 8 小時 − 4 天) / 7 天)：1970-01-05（週一）台灣 00:00 是第 0 週
  function weekOf(ms, cfg) {
    const t = CFG(cfg).titles;
    return Math.floor((ms + (8 - t.weekStartTwHour) * HOUR - t.epochOffsetDays * DAY) / (7 * DAY));
  }
  // ================= 稱號（企劃 61-1、61-3）：上週第 1 名 =================
  // list＝雲端查到的前幾名 [{ uid, rw, rb, at }]（照 field 由大到小，最多 topN 筆）；field＝'rw'（踢館王）｜'rb'（最強防守）
  // 成績要 ≥ minScore；平手比 at（最後更新時間）早的贏，再比 uid 字串小的贏；沒人 → null
  function pickTop(list, field, cfg) {
    const t = CFG(cfg).titles;
    const ok = (Array.isArray(list) ? list : []).filter(x => x && typeof x.uid === 'string' && x.uid && isNum(x[field]) && x[field] >= t.minScore);
    if (!ok.length) return null;
    const at = x => (isNum(x.at) ? x.at : Infinity);
    ok.sort((a, b) => b[field] - a[field] || at(a) - at(b) || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));
    return { uid: ok[0].uid, v: ok[0][field] };
  }
  // 那一週開始的毫秒（顯示用）
  const weekStartMs = (w, cfg) => w * 7 * DAY + CFG(cfg).titles.epochOffsetDays * DAY - (8 - CFG(cfg).titles.weekStartTwHour) * HOUR;

  return { sumBB, sumBBOfLook, dailyOps, vault, prize, fee, feeBp, prizeOk, feeOk, feeFrac, PRIZE_FRAC, kickBlock, openStyles, styleOpen, hands, counterGain, took, winPct, evPct, roll, clampDef,
    guardMaxLv, guardNeedTier, guardCost, guardPct, acePct, defense, dayOf, weekOf, weekStartMs, pickTop, GRADES };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Raid;
