// P10a 每日經營方針的規則（企劃 docs/企劃/6_互動玩法.md 第 45 節；數字在 CONFIG_SOCIAL.policy）
// 效果是一種「到換日（05:00）為止」的暫時效果：和事件卡的 buff 一起算（Game.modMult），同一種效果相乘後夾在 ×0.5～×2。
// 存檔：S.policy = { day, cond, offered[], pick, pickedAt, lastPick, asked, days, est, gain, prev }
//   asked＝今天已經跳過視窗（按了「等等再選」或選了）；days＝累計選過幾天（化身解鎖用）；
//   est＝選卡當下算出的「約多賺」倍率（0.06＝6%；null＝舊存檔還沒算）；gain＝到現在約多賺多少（省錢日＝省下多少）。只拿來顯示，不影響收入
//   prev＝前一天的 { day, pick, cond, est, gain }（離線收益要用「離開時」的方針，換日重抽後還找得到）
// 離線（企劃 20 第 174 節）：有 off 的卡不套用好處／代價，改成撲克桌抽水、娛樂桌收入直接 ×off
// 會發出的 Bus 事件：policyNewDay {first}、policyPick {id}
const Policy = (() => {
  const C = () => CONFIG_SOCIAL.policy;
  const st = () => Game.S;
  const on = () => typeof CONFIG_SOCIAL !== 'undefined' && !!CONFIG_SOCIAL.enabled && Game.p4On() && typeof P4 !== 'undefined';
  const unlocked = () => on() && !!st() && st().fameTierLv >= C().unlockFameLv;
  const cardOf = id => C().cards.find(c => c.id === id) || null;
  const condOf = id => C().conditions.find(c => c.id === id) || null;
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

  function fresh() { return { day: null, cond: null, offered: [], pick: null, pickedAt: null, lastPick: null, asked: false, days: 0, est: 0, gain: 0, prev: null }; }
  const P = () => { const s = st(); if (!s.policy || typeof s.policy !== 'object') s.policy = fresh(); return s.policy; };

  // ---- 時鐘：離線結算時暫時換成「那一分鐘」的時間 ----
  let clock = null;
  const now = () => (clock != null ? clock : DeviceClock.now());
  function setClock(ms) { clock = ms; cache = null; }
  const dayKey = ms => Social.dayKey(ms);

  // ---- 出現條件 ----
  function reqOk(card) {
    const r = card.req || {}, s = st();
    if (r.fameLv && s.fameTierLv < r.fameLv) return false;
    if (r.codex && Game.codexGotCount() < r.codex) return false;
    if (r.timeSlots && !Game.timeSlotsUnlocked()) return false;
    if (r.heatBar && !Game.heatVisible()) return false;
    if (r.codexNotFull && codexFull()) return false;
    if (r.casino && !(typeof Casino !== 'undefined' && Casino.on() && Casino.KINDS.some(k => Casino.isOpen(k)))) return false;
    return true;
  }
  // 常客圖鑑、街坊圖鑑都收錄滿了
  const codexFull = () => Game.codexGotCount() >= CONFIG_P4.guests.types.length && (typeof Npc === 'undefined' || !Npc.on() || Npc.gotCount() >= CONFIG_NPC.codex.cells.length);
  const matches = (card, cond) => !!(card && cond && cond.tags.includes(card.tag));

  // 抽今日狀況與 3 張卡：卡要符合條件、昨天選的不出現、至少 1 張和狀況對上
  function draw(lastPick) {
    const pool = C().cards.filter(c => reqOk(c) && !(C().noRepeatYesterday && c.id === lastPick));
    const conds = C().conditions.filter(cd => pool.some(c => realHit(c, cd)));
    const cond = conds.length ? pickOne(conds) : pickOne(C().conditions);
    const hit = pool.filter(c => realHit(c, cond));
    const out = [];
    if (hit.length) out.push(pickOne(hit));
    const rest = pool.filter(c => !out.includes(c)).sort(() => Math.random() - 0.5);
    while (out.length < C().offerCount && rest.length) out.push(rest.shift());
    return { cond: cond.id, offered: out.sort(() => Math.random() - 0.5).map(c => c.id) };
  }

  // 今天的資料：不是今天（或還沒抽）→ 重抽。回傳 true＝剛換了新的一天
  function ensureDay() {
    if (!unlocked()) return false;
    const p = P(), today = dayKey(DeviceClock.now());
    if (p.day === today && p.cond && p.offered.length) return false;
    if (p.day && p.day !== today) {
      p.prev = p.pick ? { day: p.day, pick: p.pick, cond: p.cond, est: p.est, gain: p.gain } : null;
      p.lastPick = p.pick || null;
    }
    const d = draw(p.lastPick);
    p.day = today; p.cond = d.cond; p.offered = d.offered; p.pick = null; p.pickedAt = null; p.asked = false; p.est = 0; p.gain = 0;
    cache = null;
    Bus.emit('policyNewDay', { first: !st().flags.policyIntro });
    return true;
  }

  // ---- 選卡 ----
  // 「對上今日狀況」且真的有加成（×1.5 後被夾回上限、等於沒加成的不算）
  const realHit = (c, cond) => {
    if (!matches(c, cond)) return false;
    const g = c.good;
    if (g.kind && g.mult != null) { const cl = v => Math.max(C().buffClamp[0], Math.min(C().buffClamp[1], v)); return cl(boost(g.mult)) !== cl(g.mult); }
    return true;
  };
  const isMatch = id => { const p = P(); return realHit(cardOf(id), condOf(p.cond)); };
  const boost = m => 1 + (m - 1) * C().matchBoost;
  // 這張卡實際的好處／代價（對上今日狀況：好處 ×1.5）
  function effectsOf(id, cond) {
    const c = cardOf(id);
    if (!c) return [];
    const hit = realHit(c, condOf(cond === undefined ? P().cond : cond));
    const good = Object.assign({ good: true }, c.good), bad = Object.assign({ good: false }, c.bad);
    if (hit) {
      if (good.kind) good.mult = clamp(boost(good.mult));
      if (good.t === 'heat') good.v = Math.round(good.v * C().matchBoost);
      good.boosted = true;
    }
    return [good, bad];
  }
  // est：視窗上顯示的那個倍率（沒給就現在算）
  function choose(id, est) {
    ensureDay();
    const p = P();
    if (!unlocked() || p.pick || !p.offered.includes(id)) return false;
    const e = cleanEst(est != null ? est : estimate(id));
    p.pick = id; p.pickedAt = DeviceClock.now(); p.asked = true; p.est = e; p.gain = 0; p.days = (p.days || 0) + 1;
    st().flags.policyIntro = true;
    cache = null;
    effectsOf(id).forEach(f => { if (f.t === 'heat') P4.addHeat(f.v, 'policy'); });   // 宣傳日：選的當下一次給
    Bus.emit('policyPick', { id });
    return true;
  }
  function later() { const p = P(); p.asked = true; st().flags.policyIntro = true; }

  // ---- 效果查詢 ----
  // 某個時間（毫秒）有效的方針卡 id（今天選的，或離線算到前一天的）
  function activeAt(ms) {
    if (!on() || !st()) return null;
    if (trial) return trial.id ? trial : null;   // 試算中：只看指定的那張
    const p = st().policy;
    if (!p) return null;
    const k = dayKey(ms);
    if (p.pick && p.day === k) return { id: p.pick, cond: p.cond };
    if (p.prev && p.prev.pick && p.prev.day === k) return { id: p.prev.pick, cond: p.prev.cond };
    return null;
  }
  let cache = null;   // 同一秒內重複查詢不用一直算日期
  function activeEffects() {
    const t = now(), key = clock != null ? 'c' + Math.floor(t / 1000) : 'n' + Math.floor(Date.now() / 1000);
    const p = st() && st().policy;
    const sig = key + '|' + (p ? p.day + p.pick + p.cond + (p.prev ? p.prev.day + p.prev.pick : '') : '');
    if (cache && cache.sig === sig) return cache;
    const a = activeAt(t);
    cache = { sig, fx: a ? effectsOf(a.id, a.cond) : [], off: a ? offOf(a.id, a.cond) : 0 };
    return cache;
  }
  // 這張卡的離線倍率（對上今日狀況：超出 1 的部分 ×1.5）；沒有 off＝0
  function offOf(id, cond) {
    const c = cardOf(id);
    if (!c || !(c.off > 0)) return 0;
    return realHit(c, condOf(cond)) ? boost(c.off) : c.off;
  }
  const offlineNow = () => clock != null || !!trial;
  const active = () => { const a = activeAt(now()); return a ? a.id : null; };
  const clamp = v => Math.max(C().buffClamp[0], Math.min(C().buffClamp[1], v));
  // ctx：{ poker:true 撲克桌／false 娛樂桌, slot:'晚間'（不給＝現在的時段）, nonWhale:true 只算「一般來客」那種 }
  function mult(kind, ctx) {
    const a = activeEffects(), fx = a.fx;
    if (!fx.length) return 1;
    if (a.off && offlineNow()) {   // 離線、有 off 的卡：好處和代價都不算，收入直接 ×off（熱度下降、圖鑑次數不是收入，照舊）
      if (kind === 'rake' || kind === 'casinoIncome') return a.off;
      if (kind !== 'heatDecay' && kind !== 'sightMult') return 1;
    }
    ctx = ctx || {};
    let m = 1, any = false;
    fx.forEach(f => {
      if (!f.kind) return;
      if (kind === 'arrival') {
        if (f.kind === 'arrival' && !f.nonWhale && (!f.pokerOnly || ctx.poker)) { m *= f.mult; any = true; }
        if (f.kind === 'slotArrival' && Game.timeSlotsUnlocked()) {
          const slot = ctx.slot || Game.slotAt(ctx.age).name;
          if (f.slots.includes(slot)) { m *= f.mult; any = true; }
        }
        return;
      }
      if (kind === 'nonWhale') { if (f.kind === 'arrival' && f.nonWhale) { m *= f.mult; any = true; } return; }
      if (f.kind === kind) { m *= f.mult; any = true; }
    });
    return any ? clamp(m) : 1;
  }
  // Game.modMult 用：事件卡 buff 的 key → 方針的 kind（t 有給＝撲克桌，沒給＝娛樂桌／全店）
  const KEY_KIND = { arrivalMult: 'arrival', stayMult: 'stay', patienceMult: 'patience', rakeMult: 'rake' };
  function modFor(key, t) {
    const k = KEY_KIND[key];
    return k ? mult(k, { poker: !!t }) : 1;
  }
  // 「買入」反映到底池的倍率（gm：在座客人自己的買入倍率平均，小心願「玩大一點」用）
  function potMult(gm) {
    const share = CONFIG_SOCIAL.proto.buyInPotShare;
    const b = mult('buyIn') * (gm || 1);
    return Math.max(0.1, 1 + share * (b - 1));
  }
  // 離線一分鐘的需求倍率（來客 × 一般來客 × 停留）
  const offDemand = (age, poker) => mult('arrival', { poker, age }) * mult('nonWhale') * mult('stay');
  // ---- 約多賺（企劃 20 第 174-5、174-6 節）----
  let trial = null;   // 試算中：{ id 卡片（null＝沒選）, cond }
  // 現在這間店（現在的桌、熱度、人數）離開一整段（8 小時）照離線公式的收入；熱度照離線規則慢慢降，6 個時段都會輪到
  // 每 5 分鐘取一格（＝遊戲 5 小時，24 格剛好把一天每個整點都走過一次）。熱度算完就放回去，不改任何存檔資料
  const EST_STEP_MIN = 5;
  function awayIncome(t) {
    const s = st(), keep = trial, heat = s.heat, step = EST_STEP_MIN * 60;
    trial = t; cache = null;
    try {
      const h = t.id && effectsOf(t.id, t.cond).find(f => f.t === 'heat');
      if (h) s.heat = Math.max(heat, Math.min(CONFIG.heat.max, heat + h.v));   // 宣傳日：選的當下熱度就會加
      let sum = 0, hands = 0;   // 手數也會慢慢累積（名氣越高客人越多）
      for (let sec = 0; sec < CONFIG.offline.maxHours * 3600; sec += step) { Game.decayHeat(step / 2); const r = Sim.offlineRate(s.clubAgeSec + sec, hands); sum += r.income; hands += r.hands * EST_STEP_MIN; Game.decayHeat(step / 2); }
      return sum;
    } finally { s.heat = heat; trial = keep; cache = null; }
  }
  // 選這張卡比不選多賺多少（0.06＝多 6%；可能是負的）。省錢日不加收入 → 0
  function estimate(id, cond) {
    const c = cardOf(id);
    if (!c || c.good.kind === 'upgradeCost') return 0;
    const base = awayIncome({ id: null });
    return base > 0 ? awayIncome({ id, cond: cond === undefined ? P().cond : cond }) / base - 1 : 0;
  }
  const cleanEst = v => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(0.5, v)) : 0);
  // 現在這一刻（離線結算時＝那一分鐘）該記在哪一天
  function book() {
    const p = st() && st().policy;
    if (!p || !on()) return null;
    const k = dayKey(now());
    const r = p.pick && p.day === k ? p : p.prev && p.prev.pick && p.prev.day === k ? p.prev : null;
    if (r && r.est == null) r.est = cleanEst(estimate(r.pick, r.cond));   // 更新當天已經選好的舊方針：從現在開始補記
    return r;
  }
  // 現在這一刻有效的那張方針大約多賺幾成（0～0.5；沒選、還沒算過＝0）。只看不改（今晚主桌算總上限用）
  function estNow() {
    const p = st() && st().policy;
    if (!p || !on()) return 0;
    const k = dayKey(now()), r = p.pick && p.day === k ? p : p.prev && p.prev.pick && p.prev.day === k ? p.prev : null;
    return r ? cleanEst(r.est) : 0;
  }
  // 一筆撲克桌抽水或娛樂桌收入（已經含方針效果）→ 記下其中約多少是方針帶來的
  function earned(amount) {
    if (!(amount > 0)) return;
    const r = book();
    if (r && r.est > 0) r.gain += amount * r.est / (1 + r.est);
  }
  // 省錢日：付了 amount → 記下省了多少（原價 − 實付）
  function paid(amount) {
    const m = mult('upgradeCost');
    if (!(amount > 0) || !(m < 1)) return;
    const r = book();
    if (r) r.gain += amount / m - amount;
  }
  // 還有沒有會打折的東西可以買（全部買滿時，省錢日沒有用處）
  function anyToBuy() {
    const s = st();
    if (Game.canAddTable()) return true;
    const T = s.tables.concat(typeof XPoker !== 'undefined' ? XPoker.list() : []);
    if (T.some(t => t.tierId < CONFIG.tiers.length || t.tableLevel < Game.levelCap(t) || t.serviceLv < Game.seatCap(t))) return true;
    if (typeof Dealers !== 'undefined' && Dealers.on() && Dealers.list().some(d => d.lv < Dealers.maxLv(d))) return true;
    if (typeof Casino !== 'undefined' && Casino.on() && Casino.KINDS.some(k => (Casino.isOpen(k) ? Casino.T(k).betLv < Casino.betCap(k) || !Casino.T(k).side : Casino.canOpen(k) && !Casino.isLeft(k)))) return true;   // 三公、妞妞開桌是固定價、不打折，不算
    if (typeof Food !== 'undefined' && Food.on() && Food.KINDS.some(k => (Food.built(k) ? Food.S[k].lv < CONFIG_P5.food.level.max : Food.unlockedOf(k)))) return true;
    if (typeof HiCasino !== 'undefined' && HiCasino.on() && HiCasino.list().some(t => t.betLv < HiCasino.betCap())) return true;
    if (typeof Left !== 'undefined' && Left.on() && ['coffee', 'sofa'].some(k => Left.S[k].built && Left.S[k].lv < Left.maxLv(k))) return true;
    return typeof Svip !== 'undefined' && Svip.canUp();
  }
  const pctOf = v => Math.floor(v * 100 + 1e-6);   // 無條件捨去（1e-6：7% 不要因為小數誤差變成 6%）
  // 卡片上那行字；e＝estimate 的結果
  function estText(id, e, cond) {
    const c = cardOf(id);
    if (c.good.kind === 'upgradeCost') return anyToBuy() ? saveText(id, cond) : '目前沒有東西要買，今天選別張比較好';
    const p = pctOf(e), t = p >= 1 ? '約多賺 ' + p + '%' : e > 1e-9 ? '約多賺不到 1%' : '以現在的店，不會多賺';
    return t + (c.good.kind === 'sightMult' ? '・圖鑑進度 ×' + effectsOf(id, cond)[0].mult : '');
  }
  const saveText = (id, cond) => '買東西便宜 ' + pctOf(1 - effectsOf(id, cond)[0].mult) + '%';
  // 今天選好的那張：「約多賺 6%」（選完的提示、說明視窗用）
  function pickText() {
    const p = P();
    if (!p.pick) return '';
    if (cardOf(p.pick).good.kind === 'upgradeCost') return saveText(p.pick);
    if (p.est == null) p.est = cleanEst(estimate(p.pick));
    return estText(p.pick, p.est);
  }
  // 昨天那張實際多賺（省下）多少；昨天沒選、沒資料 → 空字串
  function prevText() {
    const p = P(), v = p.prev;
    if (!v || !v.pick || !(v.gain >= 1) || dayKey(Date.parse(p.day + 'T12:00:00') - 86400000) !== v.day) return '';
    const c = cardOf(v.pick);
    return '昨天「' + c.name + '」' + (c.good.kind === 'upgradeCost' ? '省下 ' : '約多賺 ') + Fmt.num(v.gain);
  }
  // 現實時間還剩多久換日
  const leftMs = () => Math.max(0, Social.nextResetMs(DeviceClock.now()) - DeviceClock.now());

  // ---- 文字（卡片、資訊列說明）----
  const KIND_NAME = { arrival: '來客', whale: '大戶出現', upgradeCost: '升級、買桌', heatDecay: '熱度下降速度', stay: '停留', buyIn: '買入',
    patience: '等位耐心', bigPot: '大底池機率', rake: '抽水', sightMult: '圖鑑見過次數', casinoIncome: '娛樂桌收入' };
  const multTxt = m => '×' + m.toFixed(2);
  function fxText(f) {
    if (f.t === 'heat') return '選的當下熱度 +' + f.v;
    if (f.kind === 'upgradeCost') { const pct = Math.round((1 - f.mult) * 1000) / 10; return '所有升級、買桌 ' + (pct >= 0 ? '−' : '+') + Math.abs(pct) + '%'; }
    let name = KIND_NAME[f.kind] || f.kind;
    if (f.kind === 'slotArrival') name = f.slots.join('、') + '來客';
    if (f.kind === 'arrival' && f.nonWhale) name = '一般來客';
    if (f.kind === 'arrival' && f.pokerOnly) name = '撲克桌來客';
    return name + ' ' + multTxt(f.mult);
  }
  // 「現在 → 之後」：沒有方針時 ×1.00 → 選了之後
  function fxChange(f) {
    if (f.t === 'heat') return '熱度 +' + f.v + '（一次）';
    if (f.kind === 'upgradeCost') return fxText(f);
    return fxText(f).replace(/ ×/, ' ×1.00 → ×');
  }

  // ---- 存檔清洗 ----
  const cleanGain = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  function sanitize(d, s) {
    const n = fresh(), x = d && d.policy && typeof d.policy === 'object' ? d.policy : null;
    const ids = C().cards.map(c => c.id), cids = C().conditions.map(c => c.id);
    const cid = v => (typeof v === 'string' && ids.includes(v)) ? v : null;
    if (x) {
      n.day = typeof x.day === 'string' && DAY_RE.test(x.day) ? x.day : null;
      n.cond = typeof x.cond === 'string' && cids.includes(x.cond) ? x.cond : null;
      n.offered = (Array.isArray(x.offered) ? x.offered : []).filter((v, i, a) => cid(v) && a.indexOf(v) === i).slice(0, C().offerCount);
      n.pick = cid(x.pick) && n.offered.includes(x.pick) ? x.pick : null;
      n.est = n.pick ? (x.est == null ? null : cleanEst(x.est)) : 0;   // 舊存檔沒有這欄 → 之後補算
      n.gain = n.pick ? cleanGain(x.gain) : 0;
      n.pickedAt = n.pick && typeof x.pickedAt === 'number' && Number.isFinite(x.pickedAt) ? x.pickedAt : null;
      n.lastPick = cid(x.lastPick);
      n.asked = x.asked === true;
      n.days = Number.isInteger(x.days) && x.days >= 0 ? Math.min(x.days, 1e6) : 0;
      const pv = x.prev && typeof x.prev === 'object' ? x.prev : null;
      if (pv && typeof pv.day === 'string' && DAY_RE.test(pv.day) && cid(pv.pick)) n.prev = { day: pv.day, pick: pv.pick, cond: cids.includes(pv.cond) ? pv.cond : null, est: cleanEst(pv.est), gain: cleanGain(pv.gain) };
      if (!n.day || !n.cond || !n.offered.length) { n.day = null; n.cond = null; n.offered = []; n.pick = null; n.pickedAt = null; n.asked = false; n.est = 0; n.gain = 0; }   // 缺資料：今天重抽
    }
    s.policy = n;
  }

  const debug = {
    // 重抽今天（不算換日：今天選的清掉、昨天的不變）
    reroll() { const p = P(); p.day = null; p.pick = null; p.asked = false; cache = null; return ensureDay(); },
    // 模擬換日：把今天當成昨天
    nextDay() { const p = P(); if (p.day) { const d = new Date(p.day + 'T12:00:00'); d.setDate(d.getDate() - 1); p.day = Social.dayKey(d.getTime() + 5 * 3600000); } cache = null; return ensureDay(); },
    unlock() { const s = st(); if (s.fameTierLv < C().unlockFameLv) P4.debug.tierUp(); return ensureDay(); },
  };

  return {
    on, unlocked, fresh, cardOf, condOf, reqOk, draw, ensureDay, isMatch, effectsOf, choose, later, activeAt, active, mult, modFor, potMult, offDemand,
    setClock, estimate, estText, pickText, prevText, estNow, earned, paid, anyToBuy, offOf, leftMs, fxText, fxChange, sanitize, debug, KIND_NAME,
    get S() { return P(); },
  };
})();
