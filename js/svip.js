// P13i 天字號桌（超級 VIP 德州）的規則：開放條件、開桌、包廂檔次、組局／打牌／散場、收入、角色與花色效果、上下線、存檔清洗
// 規格：docs/企劃/16_左欄新桌與超級VIP.md 第 124、126、127、131 節；數字全部在 CONFIG_LEFT.svip（js/config.js）
// 放在左欄撲克段最後一格（Left.column() 的 'svip'），不在 S.tables、也不在 XPoker：
//   不算桌數、不算 U、不算店規模大盲（Casino.storeBB 只加 XPoker.list）、不進公開資料的錢、不能被踢館、不參加壞牌彩池
//   收入直接加現金（S.coins +=），不呼叫 Game.earn（不加累計總收入、排行榜不變）、不算進每秒收入；手數照算名氣
//   只有老闆在線時組局：背景快轉（Sim.backgroundFF）、離線計算一律不動；離線不營業、不進「歡迎回來」
// 存檔 S.svip = { open, lv, openAt, maxDay, maxCount, lastEndAt, hi, game, best, total, sessions }
//   場數：maxDay＝用到最遠的那一天（只往後走，跟 hi 拉不拉回無關）、maxCount＝那天開了幾場。今天 < maxDay 一律當作打滿
//   時間（openAt、lastEndAt、hi、game.seenAt）＝伺服器時間毫秒（Help.now；拿不到用裝置時間），換日看 Help.dayOf（台灣時間 05:00）
//   game＝這一場：{ st 'gather'|'run'|'end', bb, hands, hand, timer, left, want, seats:[…], fee, rake, tip, big, best, bestWho, seenAt, pause, hold, heat, club, cnt }
//   seats 每位：{ i 座位 0～5, id 客人代號（'tycoon'…／花色 'spade'、'diamond'／無名大戶 null）, look 無名大戶造型, at 第幾秒走進來, paid 付了幾份場地費, rebuy, out }
// 會發出的 Bus 事件：svOpen {}、svUp {lv}、svGather {first}、svStart {}、svHand {kind, pot, rake, tip, win, lose, bust}、svEnd {why, sum, best, who}、svClub {}、svBanner {id}
const Svip = (() => {
  const C = () => CONFIG_LEFT.svip;
  const st = () => Game.S;
  const on = () => typeof CONFIG_LEFT !== 'undefined' && !!CONFIG_LEFT.svip && typeof Left !== 'undefined' && Left.on();
  const rand = (a, b) => a + Math.random() * (b - a);
  const p4 = () => Game.p4On() && typeof P4 !== 'undefined';
  const now = () => (typeof Help !== 'undefined' && Help.now ? Help.now() : (typeof DeviceClock !== 'undefined' ? DeviceClock.now() : Date.now()));
  const dayOf = ms => (typeof Help !== 'undefined' && Help.dayOf ? Help.dayOf(ms) : new Date(ms + 3 * 3600000).toISOString().slice(0, 10));   // 備用：台灣時間 UTC+8 減 05:00 換日＝UTC+3，格式 YYYY-MM-DD
  const ANON = ['v_silver', 'v_ruby', 'v_ivory', 'v_emerald', 'v_banker', 'v_tiara'];   // 無名大戶 6 款造型（js/svippx.js VipPx.LOOKS）
  const SUIT_IDS = ['spade', 'diamond'];

  // ================= 資料 =================
  function newState() { return { open: false, lv: 1, openAt: null, maxDay: null, maxCount: 0, lastEndAt: null, hi: 0, game: null, best: null, total: 0, sessions: 0 }; }
  const X = () => { const s = st(); if (!s.svip || typeof s.svip !== 'object') s.svip = newState(); return s.svip; };
  const isOpen = () => on() && !!st() && X().open === true;
  const G = () => (isOpen() ? X().game : null);
  // 現在的伺服器時間（不會倒退：存檔記住看過最大的時間，裝置時間往回調也不能多拿場數）
  // hi＝看過的最大時間（防裝置時鐘往回調）。拿得到伺服器時間時，hi 比伺服器快超過 1 天＝裝置時鐘曾經錯很久 → 拉回伺服器時間（不然會卡死等不到下一局）
  const serverT = () => (typeof Cloud !== 'undefined' && Cloud.serverEstimate ? Cloud.serverEstimate() : null);
  function tnow() {
    const x = X(), t = now(), sv = serverT();
    if (sv != null && x.hi > sv + 864e5) {
      x.hi = sv;
      if (x.openAt != null && x.openAt > sv) x.openAt = sv;
      if (x.lastEndAt != null && x.lastEndAt > sv) x.lastEndAt = sv;
      // 這裡只處理時間（解開「等 8 分鐘」卡死）；場數看 maxDay（只往後走），拉回後今天 < maxDay＝打滿（企劃 131-4 第 7 點）。
      // 組局中的直接取消（不算場數）；開打中的讓它打完，但不會再開下一場
      const g = x.game;
      if (g && g.st === 'gather') x.game = null;
      else if (g && g.seenAt > sv) g.seenAt = sv;
    }
    if (t > x.hi) x.hi = t;
    return x.hi;
  }
  // 換日：今天開過幾場（台灣時間 05:00 換日；一場跨過 05:00 算在開始那天）
  // 換日（台灣時間 05:00）：今天 > maxDay → 新的一天從 0 開始；今天＝maxDay → 沿用；今天 < maxDay（時鐘曾經調快過）→ 當作已打滿
  function rollDay() { const x = X(), d = dayOf(tnow()); if (!x.maxDay || d > x.maxDay) { x.maxDay = d; x.maxCount = 0; } return x; }
  function todayCount() { if (!isOpen()) return 0; const x = rollDay(), d = dayOf(tnow()); return d === x.maxDay ? x.maxCount : C().dailyMax; }

  // ================= 開放條件（企劃 124-3）=================
  const fillT = (s, o) => Object.keys(o).reduce((a, k) => a.split('{' + k + '}').join(o[k]), s);
  const wan = n => String(Math.floor(n / 1000) / 10);
  const topTierId = () => CONFIG.tiers.length;
  const topTables = () => (st() ? st().tables.filter(t => t.tierId >= topTierId()).length : 0);
  const U = () => CONFIG_LEFT.column.unlock.svip;
  const xpOpen = k => typeof XPoker !== 'undefined' && XPoker.isOpen(k);
  const xpName = k => (typeof XPoker !== 'undefined' ? XPoker.nameOf(k) : k);
  // 條件列（順序就是鎖牌先寫哪個：名氣段位 → 累計手數 → 頂級 VIP 桌數 → 前一張）
  function condsOf() {
    const s = st(), u = U(), T = CONFIG_LEFT.text;
    if (!s || !u) return [];
    const out = [];
    if (Game.p4On()) { const lv = s.fameTierLv || 1; out.push({ id: 'fame', ok: lv >= u.fameLv, n: '名氣段位 ' + u.fameLv, v: String(lv), lock: fillT(T.fameLock, { n: u.fameLv, m: lv }) }); }
    out.push({ id: 'hands', ok: s.totalHands >= u.totalHands, n: '累計 ' + wan(u.totalHands) + ' 萬手', v: wan(s.totalHands) + ' 萬', lock: fillT(T.handsLock, { n: wan(u.totalHands), k: wan(s.totalHands) }) });
    const tt = topTables();
    out.push({ id: 'top', ok: tt >= u.topTierTables, n: u.topTierTables + ' 張頂級 VIP 桌', v: String(tt), lock: fillT(T.topLock, { n: u.topTierTables, m: tt }) });
    out.push({ id: 'open', ok: xpOpen(u.needOpen), n: xpName(u.needOpen) + '已開', v: xpOpen(u.needOpen) ? '' : '還沒開', lock: fillT(T.openLock, { name: xpName(u.needOpen) }) });
    return out;
  }
  const lockText = () => { const c = condsOf().find(x => !x.ok); return c ? c.lock : ''; };
  const unlocked = () => on() && !!st() && Left.phase() >= 2 && condsOf().every(c => c.ok);
  const canOpen = () => on() && !!st() && !X().open && unlocked();
  const openCost = () => Price.of(C().costU);
  function openTable() {
    if (!canOpen()) return false;
    if (!Game.spend(openCost())) return false;
    const x = X();
    x.open = true; x.lv = 1; x.openAt = tnow(); x.lastEndAt = null; x.game = null;
    onlineSec = Math.max(onlineSec, C().loginDelaySec);   // 剛開桌：照「30 秒後第一場」，不用再等上線滿 1 分鐘
    Bus.emit('svOpen', {});
    return true;
  }

  // ================= 包廂檔次（企劃 126-7）=================
  const LV = () => C().level;
  const maxLv = () => LV().mult.length;
  const lvMult = lv => LV().mult[Math.max(1, Math.min(maxLv(), lv || X().lv)) - 1];
  const upNeed = lv => LV().topTables[lv - 1];          // 升到 lv 要幾張頂級 VIP 桌
  const upCost = lv => Price.of(LV().costU[(lv || X().lv + 1) - 1] || 0) * (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);
  const canUp = () => isOpen() && X().lv < maxLv() && topTables() >= upNeed(X().lv + 1);
  function upgrade() {
    if (!canUp()) return false;
    if (!Game.spend(upCost())) return false;
    X().lv++;
    Bus.emit('svUp', { lv: X().lv });
    return true;
  }

  // ================= 盲注（企劃 126-4）=================
  // 大盲 = 店規模大盲 × 80 × 檔次倍率 → 取前 2 位數；每場開始時定死
  function two(v) { if (!(v > 0)) return 0; const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; }
  const storeBB = () => (typeof Casino !== 'undefined' && Casino.storeBB ? Casino.storeBB() : 1);
  const bbNow = lv => Math.max(2, two(storeBB() * C().storeFactor * lvMult(lv)));
  const bb = () => { const g = G(); return g && g.bb ? g.bb : bbNow(); };
  const buyIn = () => bb() * C().buyInBB;

  // ================= 荷官（企劃 126-8）=================
  const dOn = () => typeof Dealers !== 'undefined' && Dealers.on();
  const dealer = () => (dOn() ? Dealers.effAt('svip') : null);
  const dSp = (d, sp) => !!d && Dealers.spOf(d) === sp;
  function dealerHands(d) {
    d = d === undefined ? dealer() : d;
    if (!d) return 0;
    const D = C().dealer;
    return Math.floor(d.lv / 2) * D.handsPer2Lv + (dSp(d, 'fast') ? (D.fast[Dealers.starOf(d)] || 0) : 0);
  }
  const dealerLucky = d => (dSp(d, 'lucky') ? (C().dealer.luckyNamed[Dealers.starOf(d)] || 0) : 0);
  const dealerBig = d => (d && dSp(d, 'fortune') ? Dealers.bigPotMultAt('svip') : 1);
  const dealerSteady = d => dSp(d, 'steady') && Dealers.starOf(d) >= C().dealer.steadyFromStar;

  // ================= 客人 =================
  const suitsOn = () => typeof Suits !== 'undefined' && Suits.on();
  const suitHere = id => (suitsOn() ? Suits.here(id) : null);
  // 組局中：已經過的組局秒數（gsec − left）到了這位的 at 才算坐下（一位一位走進來）
  const gElapsed = g => Math.max(0, (g.gsec || C().gatherSec) - g.left);
  const seated = g => (g ? g.seats.filter(p => !p.out && p.at <= (g.st === 'gather' ? gElapsed(g) : 1e9)) : []);
  const active = g => (g ? g.seats.filter(p => !p.out) : []);
  const has = (g, id) => active(g).some(p => p.id === id);
  const named = g => active(g).filter(p => p.id && !SUIT_IDS.includes(p.id));
  // 在座的有名字客人（Npc.inClub 用：同一位全店只有一位）
  function inClubIds() { const g = G(); return g && g.st !== 'end' ? active(g).filter(p => p.id).map(p => p.id) : []; }
  // 這位現在能不能被拉來：不在店裡 → 可以；在撲克桌（主店、特殊桌）、等位、休息沙發 → 起身換過來（原桌會因此少於開桌人數就不拉；企劃 127-1）；在娛樂桌、高額桌 → 不拉
  function whereIs(id) {
    const s = st();
    const tbs = s.tables.concat(typeof XPoker !== 'undefined' ? XPoker.list() : []);
    for (const t of tbs) { const gi = t.guests.find(x => x.typeId === id); if (gi) return { t, g: gi }; }
    const wi = (s.waitlist || []).findIndex(w => w && w.typeId === id);
    if (wi >= 0) return { wait: wi };
    const sq = typeof Left !== 'undefined' && Array.isArray(Left.sofaQ) ? Left.sofaQ : [];
    const si = sq.findIndex(w => w && w.typeId === id);
    if (si >= 0) return { sofa: si };
    if (typeof Npc !== 'undefined' && Npc.inClub().has(id)) return { busy: true };   // 娛樂桌、高額桌、沙發、走出門中
    return null;
  }
  function canPull(id) {
    const w = whereIs(id);
    if (!w) return true;
    if (w.busy) return false;
    if (w.wait != null || w.sofa != null) return true;
    const t = w.t, minP = t.kind && typeof XPoker !== 'undefined' && XPoker.isKey(t.id) ? XPoker.minPlayers(t) : Game.tierOf(t).minPlayers;
    const n = t.guests.filter(x => x.phase === 'seated').length;
    return !(t.state === 'playing' && w.g.phase === 'seated' && n - 1 < minP);
  }
  function pull(id) {
    const w = whereIs(id);
    if (!w) return;
    if (w.wait != null) { st().waitlist.splice(w.wait, 1); return; }
    if (w.sofa != null) { Left.sofaQ.splice(w.sofa, 1); Bus.emit('sofaChange', {}); return; }
    if (w.t) { const i = w.t.guests.indexOf(w.g); if (i >= 0) w.t.guests.splice(i, 1); Bus.emit('guestLeave', { table: w.t, guest: w.g, why: 'svip' }); }
  }
  const pickW = obj => { const ks = Object.keys(obj), sum = ks.reduce((a, k) => a + obj[k], 0); let r = Math.random() * sum; for (const k of ks) { r -= obj[k]; if (r < 0) return Number(k); } return Number(ks[ks.length - 1]); };
  function pickNamed(exclude) {
    const Gs = C().guests, ids = Object.keys(Gs).filter(id => !exclude.includes(id) && canPull(id) && (!p4() || !P4.typeOf(id) || P4.typeOf(id).fameLv <= st().fameTierLv));
    const sum = ids.reduce((a, id) => a + Gs[id].w, 0);
    if (!sum) return null;
    let r = Math.random() * sum;
    for (const id of ids) { r -= Gs[id].w; if (r < 0) return id; }
    return ids[ids.length - 1];
  }
  const freeLook = g => { const used = g.seats.map(p => p.look).filter(Boolean); const L = ANON.filter(a => !used.includes(a)); return L.length ? L[Math.floor(Math.random() * L.length)] : ANON[Math.floor(Math.random() * ANON.length)]; };
  const freeSeat = g => [0, 1, 2, 3, 4, 5].find(i => !active(g).some(p => p.i === i));
  function addSeat(g, id, at) {
    const i = freeSeat(g);
    if (i == null) return null;
    const p = { i, id: id || null, look: id ? null : freeLook(g), at: at || 0, paid: 0, rebuy: false, out: false };
    g.seats.push(p);
    return p;
  }

  // ================= 組局（企劃 126-2、127-1）=================
  let onlineSec = 0;         // 這次上線開著畫面多久（不存檔；切背景、離開、重新整理後從 0 算）
  let lastLive = null;       // 上一次在線 tick 的 performance.now()（偵測切背景、睡眠）
  function gatherSec() { const L = LV(); let s = X().lv >= 3 ? L.gatherSecFromLv3 : C().gatherSec; if (suitHere('heart')) s *= C().suits.heart.gather; return s; }
  function startGather() {
    const x = X(), L = LV(), s = st(), d = dealer();
    let n = pickW(C().players);
    if (x.lv >= 4) n = Math.max(n, L.minArriveLv4);
    if (x.lv >= 5 && L.fullLv5) n = C().seats;
    let m = pickW(C().named);
    if (Math.random() < dealerLucky(d)) m++;
    const g = { st: 'gather', bb: bbNow(), hands: 0, hand: 0, timer: 0, left: 0, want: n, seats: [], fee: 0, rake: 0, tip: 0, big: 0, best: 0, bestWho: null,
      seenAt: tnow(), pause: 0, hold: 0, heat: 0, club: false, cnt: false, gsec: gatherSec(), streamer: false, banners: [] };
    // 有名字的（全店唯一：起身換過來）
    const ids = [];
    for (let k = 0; k < Math.min(m, n); k++) { const id = pickNamed(ids); if (!id) break; ids.push(id); }
    if (ids.includes('madam')) n = Math.min(C().seats, n + C().guests.madam.bring);   // Vivi 帶閨蜜：到場 +1
    if (suitHere('heart')) n = Math.min(C().seats, n + C().suits.heart.bring);        // 紅心先生起鬨：到場 +1
    g.want = n;
    ids.forEach(id => { pull(id); addSeat(g, id); });
    while (active(g).length < n) addSeat(g, null);
    // 一位一位走進來：平均分在組局時間裡
    const order = g.seats.slice().sort(() => Math.random() - 0.5);
    order.forEach((p, k) => { p.at = g.gsec * (k + 1) / (order.length + 1); });
    g.left = g.gsec;
    x.game = g;
    const first = !x.sessions;
    Bus.emit('svGather', { first });
    return g;
  }
  // 組局結束 → 開打：收場地費、算一場、立刻存檔（重新整理不會再收一次）
  function startRun() {
    const x = rollDay(), g = x.game, d = dealer(), Gs = C().guests;
    if (todayCount() >= C().dailyMax) { x.game = null; return; }   // 組局中換到「打滿的一天」（時鐘拉回）：這局取消、不算場數
    g.st = 'run'; g.timer = 0; g.hand = 0;
    g.hands = Math.min(C().cap.hands, C().hands + dealerHands(d) + (has(g, 'pro') ? Gs.pro.hands : 0));
    g.cnt = true; x.maxCount++; x.sessions++;   // 能開打＝今天就是 maxDay
    active(g).forEach(p => chargeSeat(g, p));
    // 圖鑑：坐下算見過 1 次（親切荷官：還沒收錄的多算）
    if (p4()) named(g).forEach(p => { const extra = dOn() && !P4.got(p.id) ? Dealers.extraSightAt('svip') : 0; P4.seeType(p.id, 1 + extra, null, null); });
    // 直播主小葵在店裡：跑來拍，這場熱度 +3
    if (typeof Npc !== 'undefined' && Npc.inClub().has('streamer')) { g.streamer = true; addHeat(g, C().watcher.streamer.heat, 'svStreamer'); }
    const cb = C().combos;
    if (cb.treat.ids.every(id => has(g, id))) g.banners.push('treat');
    if (cb.rival.ids.every(id => has(g, id))) g.banners.push('rival');
    Bus.emit('svStart', {});
    g.banners.forEach(id => Bus.emit('svBanner', { id }));
    Game.save();
  }
  function addHeat(g, v, src) {
    const room = C().cap.heat - g.heat;
    const a = Math.max(0, Math.min(v, room));
    if (!a) return;
    g.heat += a;
    if (p4()) P4.addHeat(a, src);
  }
  // 入帳（只加現金；單場總收入上限 350 大盲）
  function earn(g, amt, kind) {
    const cap = g.bb * C().fee.sessionCapBB - (g.fee + g.rake + g.tip);
    const a = Math.max(0, Math.min(amt, cap));
    if (!(a > 0)) return 0;
    st().coins += a;
    g[kind] += a;
    X().total += a;
    return a;
  }
  function chargeSeat(g, p) {
    const n = p.id === 'boss' ? C().guests.boss.seatFee : 1;   // 王總場地費付兩份
    p.paid += n;
    return earn(g, g.bb * C().fee.seatBB * n, 'fee');
  }

  // ================= 每手（企劃 126-5、127）=================
  // 倍率（已夾在上限）：底池倍率、大底池機率倍率、打賞倍率
  function mults(g) {
    const Gs = C().guests, Su = C().suits, cap = C().cap;
    let pot = 1, big = 1, tip = 1;
    active(g).forEach(p => {
      const q = Gs[p.id] || Su[p.id];
      if (!q) return;
      if (q.pot) pot *= q.pot;
      if (q.big) big *= q.big;
    });
    const club = suitHere('club');
    if (club) pot *= Su.club.pot;
    if (C().combos.rival.ids.every(id => has(g, id))) big *= C().combos.rival.big;
    big *= dealerBig(dealer());
    if (suitHere('heart') || C().combos.treat.ids.every(id => has(g, id))) tip = Math.max(Su.heart.tip, C().combos.treat.tip);   // 紅心和搶買單不相乘
    return { pot: Math.min(cap.pot, pot), big: Math.min(cap.big, big), tip: Math.min(cap.tip, tip) };
  }
  // 抽這手的底池（大盲數）：先決定種類，再決定大小
  function rollPot(g, last) {
    const P = C().pots, m = mults(g);
    const pr = {}; P.forEach(q => { pr[q.id] = q.p; });
    pr.big *= m.big; pr.mega *= m.big;
    pr.normal = Math.max(0, 1 - pr.busy - pr.big - pr.mega);
    let kind;
    if (last && C().combos.duel.ids.every(id => has(g, id))) kind = C().combos.duel.lastHand;   // 黑方對賭：最後一手保證天價底池
    else if (last && !g.big) kind = C().lastHandGuarantee;                                     // 每場保底：最後一手一定是大底池
    else { let r = Math.random(); kind = 'normal'; for (const id of ['mega', 'big', 'busy']) { if (r < pr[id]) { kind = id; break; } r -= pr[id]; } }
    const q = P.find(x => x.id === kind), [a, b] = q.bb;
    let v = q.dist === 'tri' ? a + (b - a) * (Math.random() + Math.random()) / 2 : rand(a, b);
    if (kind === 'normal' || kind === 'busy') v *= m.pot;      // 底池倍率只放大一般和熱鬧底池
    return { kind, pot: Math.min(1200, v), m };
  }
  function finishHand(g) {
    const F = C().fee, s = st();
    const last = g.hand + 1 >= g.hands;
    const r = rollPot(g, last), big = r.kind === 'big' || r.kind === 'mega';
    const potBB = r.pot, potAmt = potBB * g.bb;
    g.hand++;
    s.totalHands++;   // 名氣手數照算（一手算 1 手）
    const rake = earn(g, Math.min(potBB * F.rakeRate, F.rakeCapBB) * g.bb, 'rake');
    const ps = active(g), win = ps[Math.floor(Math.random() * ps.length)];
    let tip = 0, lose = null, bust = false;
    if (big) {
      g.big++;
      tip = earn(g, Math.min(potBB * F.tipRate * r.m.tip, F.tipCapBB * r.m.tip) * g.bb, 'tip');
      const others = ps.filter(p => p !== win);
      lose = others[Math.floor(Math.random() * others.length)] || null;
      if (lose) {
        let ch = C().bustChance;
        if (has(g, 'shark') && lose.id !== 'shark') ch = C().guests.shark.othersBust;
        if (lose.id === 'heir') ch = 1;                           // Kevin 輸掉大底池一定離桌
        if (SUIT_IDS.includes(lose.id)) ch = 0;                   // 花色貴客坐到時間到或散場
        if (Math.random() < ch) bust = bustOut(g, lose);
      }
      // 王總請客：熱度 +3（沿用主店 10 分鐘一次）
      if (has(g, 'boss') && (s.treatAt == null || s.clubAgeSec - s.treatAt >= C().treatGapSec)) { s.treatAt = s.clubAgeSec; addHeat(g, C().treatHeat, 'svTreat'); }
      g.hold = r.kind === 'mega' ? C().megaShowSec : C().bigShowSec;   // 演出時手數計時暫停（點一下可以跳過）
    }
    if (potAmt > g.best) { g.best = potAmt; g.bestWho = win ? whoName(win) : null; }
    const x = X();
    if (big && (!x.best || potAmt > x.best.pot)) x.best = { pot: potAmt, at: tnow(), who: win ? whoName(win) : '' };
    Bus.emit('svHand', { kind: r.kind, pot: potAmt, potBB, rake, tip, win: win ? win.i : null, winName: win ? whoName(win) : '', lose: lose ? lose.i : null, bust });
  }
  // 大底池輸家輸光：科技新貴第一次會再買入（多付一份場地費）；要少於 4 人就補一位無名大戶
  function bustOut(g, p) {
    if (p.id === 'techie' && !p.rebuy) { p.rebuy = true; chargeSeat(g, p); return false; }
    p.out = true;
    if (active(g).length < C().minPlayers) { const q = addSeat(g, null, 0); if (q) chargeSeat(g, q); }
    return true;
  }
  const whoName = p => (p.id ? (SUIT_IDS.includes(p.id) ? (typeof SuitPx !== 'undefined' ? SuitPx.SUITS[p.id].name : p.id) : (p4() ? P4.typeName(p.id) : p.id)) : '無名大戶');
  function endGame(why) {
    const x = X(), g = x.game;
    if (!g || g.st === 'end') return;
    const sum = g.fee + g.rake + g.tip;
    g.st = 'end'; g.left = C().endSec;
    x.lastEndAt = why === 'away' ? Math.min(tnow(), g.seenAt || tnow()) : tnow();
    if (suitsOn() && Suits.leaveAt) Suits.leaveAt('svip', 'time');   // 黑桃、方塊坐到散場
    Bus.emit('svEnd', { why, sum, best: g.best, who: g.bestWho });
    if (why === 'away') x.game = null;
    Game.save();
  }

  // ================= 梅花夫人（企劃 127-2）：在場超過 1 分鐘帶走這桌 1 位大戶（一場最多 1 位，剩 4 人就不帶；穩重荷官 2★ 擋）=================
  function tickClub(g) {
    if (g.club || g.st !== 'run') return;
    const e = suitHere('club');
    if (!e || !Suits.state || Suits.state.clock - e.at < C().suits.club.afterSec) return;
    if (dealerSteady(dealer())) return;
    const cands = active(g).filter(p => !SUIT_IDS.includes(p.id));
    if (active(g).length <= C().minPlayers || !cands.length) return;
    const p = cands[Math.floor(Math.random() * cands.length)];
    p.out = true; g.club = true;
    Bus.emit('svClub', { i: p.i });
  }

  // ================= 花色貴客坐天字號（js/suits.js 問這裡）=================
  // 進門時天字號正在組局、或還剩 8 手以上 → 50% 坐這裡
  const suitSeatOk = () => { const g = G(); return !!g && (g.st === 'gather' || (g.st === 'run' && g.hands - g.hand >= C().suits.minHandsLeft)); };
  const suitJoinRoll = () => suitSeatOk() && Math.random() < C().suits.joinChance;
  function seatSuit(id) {
    const g = G();
    if (!g || !suitSeatOk() || !SUIT_IDS.includes(id)) return null;
    if (freeSeat(g) == null) {   // 滿座：請一位無名大戶讓座；沒有無名大戶就改坐高額桌
      const a = active(g).filter(p => !p.id);
      if (!a.length) return null;
      a[Math.floor(Math.random() * a.length)].out = true;
    }
    const p = addSeat(g, id, g.st === 'gather' ? gElapsed(g) : 0);   // 組局中途加入：現在這一刻坐下
    if (!p) return null;
    if (g.st === 'run') chargeSeat(g, p);
    if (C().combos.duel.ids.every(x => has(g, x)) && !g.banners.includes('duel')) { g.banners.push('duel'); Bus.emit('svBanner', { id: 'duel' }); }
    return 'sv:' + id;
  }
  const suitSeated = gid => { const g = G(); return !!g && g.st !== 'end' && active(g).some(p => 'sv:' + p.id === gid); };
  function removeSuit(gid) { const g = G(); if (!g) return; active(g).forEach(p => { if ('sv:' + p.id === gid) p.out = true; }); }

  // ================= 上下線（企劃 126-3）=================
  // 偵測切背景、睡眠、重新整理：離開 30 分鐘以內＝5 秒後同一手繼續；超過＝這場散了（收過的錢照留、算用掉 1 場）；組局中離開＝取消、不算場數
  function away(sec) {
    onlineSec = 0;
    const x = X(), g = x.game;
    if (!g) return;
    if (g.st === 'gather') { x.game = null; return; }
    if (g.st === 'end') { x.game = null; return; }
    if (sec > C().resumeWithinSec) { endGame('away'); Bus.emit('svAway', {}); return; }
    g.pause = C().resumeDelaySec; g.hold = 0;
  }
  function liveCheck() {
    const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const g = X().game;
    if (lastLive == null) {   // 這次開網頁的第一個 tick：看存檔裡這場最後在線的時間
      lastLive = t;
      if (g && g.seenAt) { const gap = (tnow() - g.seenAt) / 1000; if (gap > 5) away(gap); else if (g.st === 'run') g.pause = C().resumeDelaySec; }
      return;
    }
    const gap = (t - lastLive) / 1000;
    lastLive = t;
    if (gap > 5) away(gap);
  }

  // ================= 每一步（Sim.step 呼叫）=================
  function tick(dt) {
    if (!on() || !st()) return;
    if (typeof Sim !== 'undefined' && Sim.backgroundFF) return;   // 背景快轉＝不在畫面前：天字號不動
    const x = X();
    if (!x.open) return;
    liveCheck();
    rollDay();
    onlineSec += dt;
    let g = x.game;
    if (g) g.seenAt = tnow();
    if (!g) {
      const t = tnow(), since = x.lastEndAt == null ? (t - (x.openAt != null ? x.openAt : t)) / 1000 : (t - x.lastEndAt) / 1000;
      const need = x.lastEndAt == null ? C().firstDelaySec : C().gapSec;
      if (todayCount() < C().dailyMax && onlineSec >= C().loginDelaySec && since >= need) g = startGather();
      return;
    }
    if (g.pause > 0) { g.pause -= dt; return; }
    if (g.st === 'gather') {
      g.left -= dt;
      if (g.left <= 0) startRun();
      return;
    }
    if (g.st === 'run') {
      tickClub(g);
      if (g.hold > 0) { g.hold -= dt; return; }   // 大底池演出中：手數計時暫停
      g.timer += dt;
      if (g.timer >= C().handSec) {
        g.timer = 0;
        finishHand(g);
        if (g.hand >= g.hands) endGame('done');
      }
      return;
    }
    if (g.st === 'end') {
      if (g.hold > 0) { g.hold -= dt; return; }
      g.left -= dt;
      if (g.left <= 0) x.game = null;
    }
  }
  const skipFx = () => { const g = G(); if (g) g.hold = 0; };

  // ================= 畫面用 =================
  // 'lock' 鎖著｜'empty' 可以開桌｜'idle' 沒開局（倒數）｜'gather' 組局中｜'run' 打牌中｜'end' 散場｜'ended' 今晚打完了
  function state() {
    if (!on() || !st()) return 'lock';
    const x = X();
    if (!x.open) return canOpen() ? 'empty' : 'lock';
    const g = x.game;
    if (g) return g.st;
    return todayCount() >= C().dailyMax ? 'ended' : 'idle';
  }
  // 下一局還要幾秒（沒開局時；0＝條件到了、等上線滿 1 分鐘）
  function nextIn() {
    const x = X();
    if (!isOpen() || x.game) return 0;
    const t = tnow(), base = x.lastEndAt == null ? (x.openAt != null ? x.openAt : t) + C().firstDelaySec * 1000 : x.lastEndAt + C().gapSec * 1000;
    return Math.max(0, (base - t) / 1000, C().loginDelaySec - onlineSec);
  }
  const seatedNow = () => { const g = G(); return g ? (g.st === 'gather' ? seated(g) : active(g)) : []; };
  // 這手底池的大小（畫面上籌碼高低三段用；0～2）
  const potLevel = () => { const g = G(); if (!g || g.st !== 'run') return 0; const f = g.hand / Math.max(1, g.hands); return f < .34 ? 0 : f < .67 ? 1 : 2; };
  // 角色效果說明（面板在座名單）
  function effText(id) {
    const E = { tycoon: '底池 +20%・大底池 ×1.3', boss: '場地費付兩份・開大底池請客', heir: '大底池 ×1.5・輸了大底池馬上走', techie: '輸光會再買入一次', madam: '帶一位閨蜜一起來',
      shark: '底池 +10%・別人更容易輸光', pro: '大家捨不得走，多打 3 手', spade: '底池 ×1.5・大底池 ×2', diamond: '底池 ×1.3・大底池 ×3' };
    return id ? E[id] || '' : '不說名字，只打大的';
  }
  const kindOfGuest = id => (!id ? 'anon' : SUIT_IDS.includes(id) ? 'suit' : (id === 'shark' || id === 'pro') ? 'pro' : 'rich');

  // ================= 存檔清洗（只看 d、s，不碰 Game.S）=================
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  const GIDS = () => Object.keys(C().guests).concat(SUIT_IDS);
  function cleanGame(src, x) {
    if (!src || typeof src !== 'object' || !['gather', 'run', 'end'].includes(src.st)) return null;
    const b = num(src.bb, 0, 0);
    if (!(b > 0)) return null;
    const seen = new Set(), ids = new Set();
    const seats = (Array.isArray(src.seats) ? src.seats : []).slice(0, 12).map(p => {
      if (!p || typeof p !== 'object') return null;
      const i = int(p.i, -1, -1, 5), out = p.out === true;
      if (i < 0 || (!out && seen.has(i))) return null;
      const id = typeof p.id === 'string' && GIDS().includes(p.id) ? p.id : null;
      if (id && !out && ids.has(id)) return null;
      if (!out) { seen.add(i); if (id) ids.add(id); }
      return { i, id, look: id ? null : (ANON.includes(p.look) ? p.look : ANON[i % ANON.length]), at: num(p.at, 0, 0, 1e4), paid: int(p.paid, 0, 0, 10), rebuy: p.rebuy === true, out };
    }).filter(Boolean);
    if (!seats.some(p => !p.out)) return null;
    const g = { st: src.st, bb: b, hands: int(src.hands, C().hands, 1, C().cap.hands), hand: 0, timer: num(src.timer, 0, 0, C().handSec), left: num(src.left, 0, 0, 120),
      want: int(src.want, 4, 1, 6), seats, fee: num(src.fee, 0, 0), rake: num(src.rake, 0, 0), tip: num(src.tip, 0, 0), big: int(src.big, 0, 0, 100),
      best: num(src.best, 0, 0), bestWho: typeof src.bestWho === 'string' ? src.bestWho.slice(0, 20) : null, seenAt: num(src.seenAt, 0, 0, x.hi || 9e15),
      pause: 0, hold: 0, heat: num(src.heat, 0, 0, C().cap.heat), club: src.club === true, cnt: src.cnt === true, gsec: num(src.gsec, C().gatherSec, 1, 120), streamer: src.streamer === true,
      banners: (Array.isArray(src.banners) ? src.banners : []).filter(v => ['treat', 'rival', 'duel'].includes(v)) };
    g.hand = int(src.hand, 0, 0, g.hands);
    if (g.st === 'run' && !g.cnt) return null;   // 開打了一定算過場數；沒算＝壞資料
    return g;
  }
  function sanitize(d, s) {
    const x = newState();
    const src = d && d.svip && typeof d.svip === 'object' ? d.svip : null;
    // 一定要有左側擴建二期才會有天字號；舊存檔沒有 → 還沒開（不白送）
    if (src && on() && s.left && s.left.phase >= 2) {
      x.open = src.open === true;
      x.hi = num(src.hi, 0, 0, 9e15);
      x.lv = x.open ? int(src.lv, 1, 1, LV().mult.length) : 1;
      x.lastEndAt = src.lastEndAt == null ? null : num(src.lastEndAt, null, 0, 9e15);
      x.openAt = x.open ? num(src.openAt, null, 0, 9e15) : null;
      if (x.open && x.openAt == null) x.openAt = x.lastEndAt != null ? x.lastEndAt : 0;   // 開了卻沒有開桌時間（補償單補的、壞資料）：當作早就開好了，不然永遠等不到第一局
      // 舊存檔（day／count）：maxDay＝day、maxCount＝count
      const md = typeof src.maxDay === 'string' ? src.maxDay : typeof src.day === 'string' ? src.day : null;
      x.maxDay = md && /^\d{4}-\d{2}-\d{2}$/.test(md) ? md : null;
      x.maxCount = x.maxDay ? int(src.maxDay != null ? src.maxCount : src.count, 0, 0, C().dailyMax) : 0;
      x.total = num(src.total, 0, 0);
      x.sessions = int(src.sessions, 0, 0, 1e9);
      const B = src.best;
      x.best = B && typeof B === 'object' && num(B.pot, 0, 0) > 0 ? { pot: num(B.pot, 0, 0), at: num(B.at, 0, 0, 9e15), who: typeof B.who === 'string' ? B.who.slice(0, 20) : '' } : null;
      x.game = x.open ? cleanGame(src.game, x) : null;   // 壞資料整個 game 丟掉（lv、best 保留）
    }
    s.svip = x;
  }

  // ================= 除錯、測試 =================
  const debug = {
    today: () => dayOf(tnow()),
    // 立刻組局（不管倒數、場數）
    gather() { if (!isOpen()) return null; X().game = null; onlineSec = Math.max(onlineSec, C().loginDelaySec); return startGather(); },
    startRun() { const g = G(); if (g && g.st === 'gather') { if (todayCount() >= C().dailyMax) { const x = X(); x.maxDay = dayOf(tnow()); x.maxCount = 0; } startRun(); } return G(); },   // 測試用：今天打滿也照開（從 0 重算）
    hand() { const g = G(); if (g && g.st === 'run') { g.hold = 0; finishHand(g); if (g.hand >= g.hands) endGame('done'); } return G(); },
    away(sec) { lastLive = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - sec * 1000; const g = X().game; if (g) g.seenAt = tnow() - sec * 1000; },
    setOnline(sec) { onlineSec = sec; },
    touch() { lastLive = typeof performance !== 'undefined' ? performance.now() : Date.now(); const g = X().game; if (g) g.seenAt = tnow(); },   // 測試用：當作剛剛還在線（手動 tick 前先叫）
    resetLive() { lastLive = null; },
    rollPot, mults, finishHand, startGather, bustOut, endGame,
    get onlineSec() { return onlineSec; },
  };

  return {
    on, newState, isOpen, state, condsOf, lockText, unlocked, canOpen, openCost, openTable, topTables,
    maxLv, lvMult, upNeed, upCost, canUp, upgrade, bb, bbNow, buyIn, two, dealer, dealerHands, nextIn, todayCount, seatedNow, potLevel, effText, kindOfGuest, whoName,
    inClubIds, suitSeatOk, suitJoinRoll, seatSuit, suitSeated, removeSuit, skipFx, tick, sanitize, debug, tnow,
    get S() { return on() && st() ? X() : null; },
    get game() { return G(); },
    ANON, SUIT_IDS,
  };
})();
