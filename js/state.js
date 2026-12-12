// 遊戲狀態、規則計算（費用、倍率）、購買動作、存檔讀檔
// 規則數字全部來自 CONFIG（docs/企劃.md 第 11 節）

// ---- 簡單的事件廣播：之後的隨機事件卡、圖鑑、名氣等級（P4）可以掛在這裡 ----
// 目前會發出的事件：hand（每手結束）、guestArrive、guestLeave、full（客滿流失）、
//                   buyTable、upgrade、tierUp、milestone、heat（人氣變化）
const Bus = {
  handlers: {},
  on(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); },
  emit(name, data) { (this.handlers[name] || []).forEach(fn => { try { fn(data); } catch (e) { console.warn(e); } }); },
};

// ---- 裝置時間：只用來顯示（最後遊玩時間）與存檔紀錄，不拿來算離線收益（離線收益用伺服器時間，見 sync.js）----
// 除錯面板可以設定「裝置時間偏移」，模擬玩家把手機時間往後調
const DeviceClock = {
  offsetKey: 'pokerclub_debug_device_offset',
  offset() { try { return Number(localStorage.getItem(this.offsetKey)) || 0; } catch (e) { return 0; } },
  now() { return Date.now() + this.offset(); },
};

const Game = (() => {
  let S = null; // 目前的存檔狀態

  // ---- 倍率加成掛勾：P4 的事件卡可以往這裡丟「暫時效果」 ----
  // 每個效果：{ id, until(俱樂部秒數), arrivalMult, rakeMult, stayMult }，沒寫的視為 1
  function activeMods() {
    if (!S.mods) S.mods = [];
    S.mods = S.mods.filter(m => m.until == null || m.until > S.clubAgeSec);
    return S.mods;
  }
  function modMult(key) {
    return activeMods().reduce((m, x) => m * (x[key] == null ? 1 : x[key]), 1);
  }

  // ---- 新存檔 ----
  function newTable(idx) {
    const names = CONFIG.proto.dealerNames;
    return {
      id: idx + 1,            // 第幾號桌
      tierId: 1,              // 盲注等級
      tableLevel: 1,          // 牌桌等級
      dealerLv: 0,            // 荷官熟練度
      serviceLv: 0,           // 桌邊服務
      guests: [],             // 這桌的客人（含正在走過來的）
      state: 'waiting',       // 'waiting' 等人中 ／ 'playing' 發牌中
      handTimer: 0,           // 這一手已經打了幾秒
      hands: 0,               // 這桌累計手數
      dealerName: names[idx % names.length],
      dealerSeed: 3 + idx * 4,
    };
  }

  function newState() {
    const now = DeviceClock.now();
    return {
      version: 1,
      coins: 0,
      lifetimeEarned: 0,      // 累計總收入（解鎖用）
      totalHands: 0,          // 累計手數（名氣用）
      heat: CONFIG.heat.start,
      regulars: 0,            // 熟客數（階段二用）
      tables: [newTable(0)],
      seenHints: [],
      flags: {},              // 各種「第一次」：firstRake、firstFull、dealerUnlocked…
      lastSaveTime: now,
      gameStartTime: now,
      clubAgeSec: 0,          // 俱樂部開了幾秒（含離線時間；時鐘、開幕期用）
      lostToFull: 0,          // 今日因客滿流失
      lostDay: 0,             // 上面這個數字是第幾天的
      nextGuestId: 1,
      mods: [],               // 暫時效果（P4 事件卡用）
      // 名氣不另外存：一律用 Game.fameLevel() 由累計手數算出（P4 要擴充時從這個函式改）
      tutorialSpawnAt: CONFIG.proto.firstGuestDelaySec, // 開局第 4 位客人進門的時間
      isNew: true,
      // ---- 雲端存檔用（A1）----
      rev: 0,                 // 存檔版本號：每存一次 +1
      syncedRev: 0,           // 最後一次成功上傳雲端時的版本號
      ownerUid: null,         // 這份進度屬於哪個帳號（還沒上傳過＝null）
      saveId: null,           // 最近一次送上雲端（或從雲端接來）的版本代號（隨機字串）
      syncedId: null,         // 確定已經傳到雲端的版本代號
      syncedPlaySec: 0,       // 那時候的 playSec（之後多玩了多久＝playSec − 這個）
      sentRev: 0,             // 送出 saveId 那一刻的 rev；rev 還等於它＝之後沒有新進度
      hist: [],               // 這條進度線最近送出過的版本代號（新的在前）
      roots: [],              // 這條進度線從雲端接過來的版本代號（換裝置接續時記下）
      simServerTime: null,    // 模擬已經跑到的「伺服器時間」（毫秒）；離線收益＝伺服器現在 − 這個
      playSec: 0,             // 實際在畫面前玩了幾秒（綁定提示用）
    };
  }

  // ---- 規則計算 ----
  const tierOf = t => CONFIG.tiers[t.tierId - 1];
  const nextTierOf = t => CONFIG.tiers[t.tierId] || null;

  // 發牌秒數 = 12 × 0.92^荷官等級
  const handSec = t => CONFIG.time.baseHandSec * Math.pow(CONFIG.upgrades.dealer.handTimeMult, t.dealerLv);

  // 牌桌等級倍率 = (1 + 0.1 ×(等級−1)) × 2^(已達里程碑數)
  function levelMult(lv) {
    const u = CONFIG.upgrades.tableLevel;
    const ms = u.milestones.filter(m => lv >= m).length;
    return (1 + u.potStep * (lv - 1)) * Math.pow(2, ms);
  }
  function nextMilestone(lv) {
    return CONFIG.upgrades.tableLevel.milestones.find(m => m > lv) || null;
  }

  // 桌邊服務加成
  const stayBonus = t => 1 + CONFIG.upgrades.service.stayBonus * t.serviceLv;
  const patienceBonus = t => 1 + CONFIG.upgrades.service.patienceBonus * t.serviceLv;

  // 每手抽水（n 在座人數，whales 在座大戶數）
  function rakeFor(t, n, whales) {
    const tier = tierOf(t), c = CONFIG.table;
    const pot = tier.bb * c.potPerPlayerBB * n * (1 + CONFIG.guest.whale.potBonus * (whales || 0));
    const base = Math.min(pot * c.rakeRate, tier.bb * c.rakeCapBB);
    return base * levelMult(t.tableLevel) * modMult('rakeMult');
  }

  // 名氣等級 = floor(√(累計手數 ÷ 200))，最高 20
  function fameLevel(hands) {
    const f = CONFIG.fame;
    return Math.min(f.maxLevel, Math.floor(Math.sqrt((hands == null ? S.totalHands : hands) / f.handsPerLevelSq)));
  }
  const fameMult = hands => 1 + CONFIG.fame.stepMult * fameLevel(hands);

  // 遊戲內時間（分鐘，從第 0 天 00:00 算）
  const gameMinutes = (age) => CONFIG.time.startGameHour * 60 + (age == null ? S.clubAgeSec : age) * CONFIG.time.gameMinutesPerRealSec;

  // 時段：解鎖了嗎、現在是哪個時段
  const timeSlotsUnlocked = () => CONFIG.timeSlots.enabled && S.tables.length >= CONFIG.timeSlots.unlockAtTables;
  function slotAt(age) {
    const h = Math.floor(gameMinutes(age) / 60) % 24;
    return CONFIG.timeSlots.slots.find(s => s.from < s.to ? (h >= s.from && h < s.to) : (h >= s.from || h < s.to));
  }
  const slotMult = age => timeSlotsUnlocked() ? slotAt(age).mult : 1.0;

  const heatMult = () => S.heat / 100;
  const openingMult = () => S.clubAgeSec < CONFIG.guest.openingBoostSec ? CONFIG.guest.openingBoostMult : 1;
  const heatDecays = () => S.tables.length >= CONFIG.heat.startDecayAtTables;

  // 每桌來客率（人/分）
  function arrivalPerMin(t) {
    return tierOf(t).arrivalPerMin * heatMult() * fameMult() * slotMult() * openingMult() * modMult('arrivalMult');
  }

  // 人氣自然下降（dtSec 秒）
  function decayHeat(dtSec) {
    const h = CONFIG.heat;
    if (!heatDecays() || S.heat <= h.floor) return;
    S.heat = h.floor + (S.heat - h.floor) * Math.pow(0.5, dtSec / 60 / h.halfLifeMin);
  }
  // 預留給活動系統：增加人氣
  function addHeat(amount, source) {
    const h = CONFIG.heat;
    const before = S.heat;
    S.heat = Math.max(h.min, Math.min(h.max, S.heat + amount));
    Bus.emit('heat', { from: before, to: S.heat, source });
  }

  // ---- 費用 ----
  function tableLevelCost(t, fromLv) {
    const u = CONFIG.upgrades.tableLevel;
    return tierOf(t).levelBase * u.costMult * Math.pow(u.costGrowth, fromLv - 1);
  }
  // 一次升 n 級的總價
  function tableLevelCostN(t, n) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += tableLevelCost(t, t.tableLevel + i);
    return sum;
  }
  // 現在的錢最多能升幾級
  function tableLevelMaxAffordable(t, coins) {
    const max = CONFIG.upgrades.tableLevel.max;
    let n = 0, sum = 0;
    while (t.tableLevel + n < max) {
      const c = tableLevelCost(t, t.tableLevel + n);
      if (sum + c > coins) break;
      sum += c; n++;
    }
    return { n, cost: sum };
  }
  function dealerCost(t) {
    const u = CONFIG.upgrades.dealer;
    return tierOf(t).levelBase * u.costMult * Math.pow(u.costGrowth, t.dealerLv);
  }
  function serviceCost(t) {
    const u = CONFIG.upgrades.service;
    return tierOf(t).levelBase * u.costMult * Math.pow(u.costGrowth, t.serviceLv);
  }
  const newTableCost = () => CONFIG.table.newTableCost[S.tables.length];
  const canAddTable = () => S.tables.length < CONFIG.table.maxTables;

  // ---- 解鎖狀態 ----
  const dealerVisible = () => !!S.flags.dealerUnlocked;
  const serviceVisible = () => S.tables.length >= CONFIG.unlocks.serviceAtTables;
  const tierUpVisible = () => S.lifetimeEarned >= CONFIG.tiers[1].unlockLifetime || S.tables.some(t => t.tierId > 1);
  const heatVisible = () => S.tables.length >= CONFIG.unlocks.heatBarAtTables;
  const eventsTeaser = () => S.tables.length >= CONFIG.unlocks.eventsTeaserAtTables;

  // ---- 收錢 ----
  function earn(amount) {
    S.coins += amount;
    S.lifetimeEarned += amount;
  }
  function spend(amount) {
    if (S.coins + 1e-6 < amount) return false;
    S.coins = Math.max(0, S.coins - amount);
    return true;
  }

  // ---- 購買動作（成功回傳 true）----
  function buyTableLevels(t, n) {
    const max = CONFIG.upgrades.tableLevel.max;
    n = Math.min(n, max - t.tableLevel);
    if (n <= 0) return false;
    const cost = tableLevelCostN(t, n);
    if (!spend(cost)) return false;
    const before = t.tableLevel;
    t.tableLevel += n;
    if (t.tableLevel >= CONFIG.unlocks.dealerAtTableLevel) S.flags.dealerUnlocked = true;
    CONFIG.upgrades.tableLevel.milestones.forEach(m => {
      if (before < m && t.tableLevel >= m) Bus.emit('milestone', { table: t, level: m });
    });
    Bus.emit('upgrade', { table: t, kind: 'tableLevel', n });
    return true;
  }
  function buyDealer(t) {
    if (t.dealerLv >= CONFIG.upgrades.dealer.max) return false;
    if (!spend(dealerCost(t))) return false;
    t.dealerLv++;
    Bus.emit('upgrade', { table: t, kind: 'dealer' });
    return true;
  }
  function buyService(t) {
    if (t.serviceLv >= CONFIG.upgrades.service.max) return false;
    if (!spend(serviceCost(t))) return false;
    t.serviceLv++;
    Bus.emit('upgrade', { table: t, kind: 'service' });
    return true;
  }
  function tierUpState(t) {
    const nx = nextTierOf(t);
    if (!nx) return { ok: false, reason: 'max' };
    if (S.lifetimeEarned < nx.unlockLifetime) return { ok: false, reason: 'locked', next: nx };
    return { ok: true, next: nx, cost: nx.upgradeCost };
  }
  function buyTierUp(t) {
    const st = tierUpState(t);
    if (!st.ok) return false;
    if (!spend(st.cost)) return false;
    t.tierId++;
    if (S.tables.length >= CONFIG.heat.startDecayAtTables) addHeat(CONFIG.heat.tierUpBonus, 'tierUp');
    Bus.emit('tierUp', { table: t });
    return true;
  }
  function buyNewTable() {
    if (!canAddTable()) return false;
    if (!spend(newTableCost())) return false;
    const t = newTable(S.tables.length);
    S.tables.push(t);
    if (S.tables.length >= CONFIG.heat.startDecayAtTables) addHeat(CONFIG.heat.newTableBonus, 'newTable');
    Bus.emit('buyTable', { table: t });
    return true;
  }

  // ---- 存檔 ----
  function toSave() {
    const copy = JSON.parse(JSON.stringify(S, (k, v) => (k.startsWith('_') ? undefined : v)));
    // 正在走路或離開中的客人，存檔時當作已經坐好（下次打開直接在位子上）
    copy.tables.forEach(t => {
      t.guests = t.guests.filter(g => g.phase !== 'giveup').map(g => {
        const o = Object.assign({}, g);
        o.phase = 'seated'; delete o.d;
        return o;
      });
    });
    delete copy.isNew;
    return copy;
  }
  let saveOff = false; // 重置存檔時關掉，避免關頁前又把舊進度存回去
  // 存到本機（localStorage 當快取）。離線收益不看 lastSaveTime（裝置時間），看 simServerTime（伺服器時間）。
  function save() {
    if (saveOff) return false;
    try {
      S.lastSaveTime = DeviceClock.now();
      S.rev = (S.rev || 0) + 1;
      localStorage.setItem(CONFIG.save.key, JSON.stringify(toSave()));
      return true;
    } catch (e) {
      console.warn('存檔失敗（不影響遊戲）', e);
      return false;
    }
  }

  // ---- 讀檔清洗：壞掉或被改過的存檔，逐欄位修成合法值 ----
  const num = (v, def, lo, hi) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return def;
    if (lo != null && v < lo) v = lo;
    if (hi != null && v > hi) v = hi;
    return v;
  };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  function sanitizeGuest(g, used) {
    if (!g || typeof g !== 'object') return null;
    const seat = int(g.seat, -1, -1, CONFIG.table.seats - 1);
    if (seat < 0 || used.has(seat)) return null;  // 座位不合法或重複就丟掉
    used.add(seat);
    const c = CONFIG.guest;
    return {
      id: int(g.id, 0, 0),
      kind: g.kind === 'whale' ? 'whale' : 'normal',
      typeId: typeof g.typeId === 'string' ? g.typeId : null,
      seed: int(g.seed, Math.floor(Math.random() * 1e9), 0),
      seat,
      buyIn: num(g.buyIn, 0, 0),
      stayLeft: num(g.stayLeft, c.stayMinSec, -1, c.stayMaxSec * 10),
      patienceLeft: num(g.patienceLeft, c.patienceSec, -1, c.patienceSec * 10),
      phase: 'seated',
      isRegular: g.isRegular === true,
      visits: int(g.visits, 1, 1),
    };
  }
  function sanitizeTable(t, i) {
    const base = newTable(i);
    if (!t || typeof t !== 'object') return base;
    const U = CONFIG.upgrades;
    // 盲注等級不是 1～7 的整數 → 當作壞資料，回到入門桌（不夾到 7，免得壞存檔反而變最高級）
    base.tierId = (Number.isInteger(t.tierId) && t.tierId >= 1 && t.tierId <= CONFIG.tiers.length) ? t.tierId : 1;
    base.tableLevel = int(t.tableLevel, 1, 1, U.tableLevel.max);
    base.dealerLv = int(t.dealerLv, 0, 0, U.dealer.max);
    base.serviceLv = int(t.serviceLv, 0, 0, U.service.max);
    base.hands = num(t.hands, 0, 0);
    base.state = t.state === 'playing' ? 'playing' : 'waiting';
    base.handTimer = num(t.handTimer, 0, 0, CONFIG.time.baseHandSec);
    if (typeof t.dealerName === 'string' && t.dealerName) base.dealerName = t.dealerName.slice(0, 8);
    base.dealerSeed = int(t.dealerSeed, base.dealerSeed, 0);
    const used = new Set();
    base.guests = (Array.isArray(t.guests) ? t.guests : []).map(g => sanitizeGuest(g, used)).filter(Boolean);
    base.id = i + 1;                                // 桌號一律依順序重編（數字）
    return base;
  }
  function sanitize(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.tables) || !d.tables.length) return null;
    const s = newState();
    const now = DeviceClock.now();
    s.rev = int(d.rev, 0, 0);
    s.syncedRev = int(d.syncedRev, 0, 0);
    s.ownerUid = typeof d.ownerUid === 'string' && d.ownerUid ? d.ownerUid.slice(0, 128) : null;
    const sid = v => typeof v === 'string' && v ? v.slice(0, 40) : null;
    const ids = v => (Array.isArray(v) ? v : []).map(sid).filter(Boolean).slice(0, CONFIG.account ? CONFIG.account.lineageMax : 20);
    s.saveId = sid(d.saveId);
    s.syncedId = sid(d.syncedId);
    s.sentRev = int(d.sentRev, 0, 0);
    s.syncedPlaySec = num(d.syncedPlaySec, 0, 0);
    s.hist = ids(d.hist);
    s.roots = ids(d.roots);
    s.simServerTime = (typeof d.simServerTime === 'number' && Number.isFinite(d.simServerTime) && d.simServerTime > 0) ? d.simServerTime : null;
    s.playSec = num(d.playSec, 0, 0);
    s.coins = num(d.coins, s.coins, 0);
    s.lifetimeEarned = num(d.lifetimeEarned, s.lifetimeEarned, 0);
    s.totalHands = num(d.totalHands, s.totalHands, 0);
    s.heat = num(d.heat, s.heat, CONFIG.heat.min, CONFIG.heat.max);
    s.regulars = int(d.regulars, 0, 0);
    s.clubAgeSec = num(d.clubAgeSec, 0, 0);
    s.lastSaveTime = num(d.lastSaveTime, now, 0);
    s.gameStartTime = num(d.gameStartTime, now, 0);
    s.lostToFull = int(d.lostToFull, 0, 0);
    s.lostDay = int(d.lostDay, 0, 0);
    s.seenHints = Array.isArray(d.seenHints) ? d.seenHints.filter(x => typeof x === 'string') : [];
    s.flags = {};
    if (d.flags && typeof d.flags === 'object') Object.keys(d.flags).forEach(k => { s.flags[k] = !!d.flags[k]; });
    // 暫時效果（P4 事件卡）：倍率只收正數，結束時間要是數字
    s.mods = (Array.isArray(d.mods) ? d.mods : []).filter(m => m && typeof m === 'object').map(m => {
      const o = { id: typeof m.id === 'string' ? m.id : 'mod', until: m.until == null ? null : num(m.until, 0, 0) };
      ['arrivalMult', 'rakeMult', 'stayMult'].forEach(k => { if (m[k] != null) o[k] = num(m[k], 1, 0, 100); });
      return o;
    });
    s.tables = d.tables.slice(0, CONFIG.table.maxTables).map(sanitizeTable);
    // 客人 id 不能跟已有的重複
    const maxId = s.tables.reduce((m, t) => t.guests.reduce((a, g) => Math.max(a, g.id), m), 0);
    s.nextGuestId = Math.max(int(d.nextGuestId, 1, 1), maxId + 1);
    s.isNew = false;
    s.tutorialSpawnAt = null;
    return s;
  }

  const BACKUP_KEY = () => CONFIG.save.key + '_broken';
  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(CONFIG.save.key);
      if (!raw) return null;
      const s = sanitize(JSON.parse(raw));
      if (!s) backupBroken(raw);
      return s;
    } catch (e) {
      console.warn('讀檔失敗，開新遊戲', e);
      backupBroken(raw);
      return null;
    }
  }
  // 壞存檔先備份到另一個位置（之後要救資料還找得到），再清掉
  function backupBroken(raw) {
    try {
      if (raw) localStorage.setItem(BACKUP_KEY(), raw);
      localStorage.removeItem(CONFIG.save.key);
    } catch (e) { /* 忽略 */ }
  }
  function clearSave() {
    try { localStorage.removeItem(CONFIG.save.key); } catch (e) { /* 忽略 */ }
  }

  return {
    get S() { return S; }, set S(v) { S = v; },
    newState, newTable, tierOf, nextTierOf, handSec, levelMult, nextMilestone, stayBonus, patienceBonus,
    rakeFor, fameLevel, fameMult, gameMinutes, timeSlotsUnlocked, slotAt, slotMult, heatMult, openingMult,
    heatDecays, arrivalPerMin, decayHeat, addHeat, modMult, activeMods,
    tableLevelCost, tableLevelCostN, tableLevelMaxAffordable, dealerCost, serviceCost, newTableCost, canAddTable,
    dealerVisible, serviceVisible, tierUpVisible, heatVisible, eventsTeaser,
    earn, spend, buyTableLevels, buyDealer, buyService, tierUpState, buyTierUp, buyNewTable,
    save, load, clearSave, sanitize, snapshot: () => toSave(), backupBroken, disableSave: () => { saveOff = true; }, saveDisabled: () => saveOff,
  };
})();
