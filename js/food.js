// P8 餐飲（第二份收入）的規則：飲料吧台、簡餐廚房、宵夜菜單；點餐、售價、升級、等開桌耐心、收入比例、離線、存檔清洗
// 規格：docs/企劃/3_彩池餐飲荷官.md 第 22 節；數字全部在 CONFIG_P5.food（js/config.js）
// 會發出的 Bus 事件：foodSold {table, ti, guest, item, cat, amt}、foodBuild {kind}、foodUpgrade {kind, lv}
const Food = (() => {
  const C = () => CONFIG_P5.food;
  const on = () => typeof CONFIG_P5 !== 'undefined' && !!CONFIG_P5.enabled;
  const st = () => Game.S;
  const P = () => CONFIG_P5.proto;
  const KINDS = ['bar', 'kitchen'];

  function newState() {
    return {
      bar: { built: false, lv: 1 },       // 飲料吧台（小麥）
      kitchen: { built: false, lv: 1 },   // 簡餐廚房（胖叔）
      annexShown: false,                  // 擴建區已經出現在地圖上（擴建動畫播過了）
      sold: 0,                            // 累計賣出幾份
      earned: 0,                          // 累計餐飲收入
    };
  }
  const F = () => { const s = st(); if (!s.food) s.food = newState(); return s.food; };

  // ================= 開放條件 =================
  const fameOk = lv => !Game.p4On() || st().fameTierLv >= lv;     // P4 關掉時不看名氣段位
  function barUnlocked() {
    if (!on() || !st()) return false;
    const f = F();
    return f.bar.built || (st().lifetimeEarned >= C().bar.unlockLifetime && fameOk(C().bar.unlockFameLv));
  }
  function kitchenUnlocked() {
    if (!on() || !st()) return false;
    const f = F();
    return f.kitchen.built || (f.bar.built && st().lifetimeEarned >= C().kitchen.unlockLifetime);
  }
  const unlockedOf = k => k === 'bar' ? barUnlocked() : kitchenUnlocked();
  const built = k => on() && !!st() && F()[k].built;
  // 宵夜菜單：廚房 Lv10＋時段已解鎖；只在晚間、深夜、凌晨供應
  const lateOn = () => built('kitchen') && F().kitchen.lv >= C().lateNight.unlockKitchenLv && (!C().lateNight.needTimeSlots || Game.timeSlotsUnlocked());
  const lateServing = age => lateOn() && C().lateNight.slots.includes(Game.slotAt(age).name);

  // ================= 倍率與價格 =================
  // 設施倍率 = (1 + 0.15 × (等級 − 1)) × 1.5^(達到的里程碑數)
  function facMult(lv) {
    const L = C().level;
    const ms = L.milestones.filter(m => lv >= m).length;
    return (1 + L.step * (lv - 1)) * Math.pow(L.milestoneMult, ms);
  }
  const nextMilestone = lv => C().level.milestones.find(m => m > lv) || null;
  function topTier() {
    const id = st().tables.reduce((m, t) => Math.max(m, t.tierId), 1);
    return CONFIG.tiers[id - 1];
  }
  // 升級費 = 店內最高盲注那一級的升級基準價 × 設施係數 × 1.15^(目前等級 − 1)
  const pcost = () => (typeof Policy !== 'undefined' ? Policy.mult('upgradeCost') : 1);   // P10a 省錢日
  const upCost = (k, lv) => topTier().levelBase * C()[k].costFactor * Math.pow(C().level.costGrowth, (lv == null ? F()[k].lv : lv) - 1) * pcost();
  const buildCost = k => C()[k].buildCost * pcost();
  // 吧台：等開桌的客人耐心 +20%，每升 1 級再 +1%（最多 +60%）
  function barPatience(lv) {
    const B = C().bar;
    return Math.min(B.waitPatienceMax, B.waitPatienceBase + B.waitPatiencePerLv * (lv - 1));
  }
  // P13a 休息沙發區：再 +10%，和吧台合計最多 +70%（企劃 82）
  const leftOn = () => typeof Left !== 'undefined' && Left.on();
  function patienceMult() {
    if (!st()) return 1;
    const bar = built('bar') ? barPatience(F().bar.lv) : 0, sofa = leftOn() ? Left.sofaPatience() : 0;
    if (!sofa) return 1 + bar;
    return 1 + Math.min(CONFIG_LEFT.sofa.patienceCapWithBar, bar + sofa);
  }
  const guestWeight = id => (st() && lateServing()) ? (C().lateNight.guestWeightMult[id] || 1) : 1;

  // 已經開賣的品項
  function menuOf(cat) {
    const f = F();
    if (cat === 'bar') return built('bar') ? C().bar.menu.filter(m => f.bar.lv >= m.atLv) : [];
    if (cat === 'kitchen') return built('kitchen') ? C().kitchen.menu.filter(m => f.kitchen.lv >= m.atLv) : [];
    if (cat === 'late') return lateOn() ? C().lateNight.menu.filter(m => f.kitchen.lv >= m.atKitchenLv) : [];
    if (cat === 'coffee') return leftOn() ? Left.coffeeMenu() : [];   // P13a 咖啡甜點櫃（撲克客人偶爾點）
    return [];
  }
  const catLv = cat => cat === 'bar' ? F().bar.lv : F().kitchen.lv;   // 宵夜屬於廚房
  const catRate = (cat, age) => cat === 'bar' ? C().bar.ordersPerMin : cat === 'kitchen' ? C().kitchen.ordersPerMin : cat === 'coffee' ? (leftOn() ? Left.pokerRate(age) : 0) : C().lateNight.ordersPerMin;
  // 售價（大盲的幾倍，已乘設施倍率；咖啡用咖啡櫃的等級）
  const priceBBOf = (cat, item) => cat === 'coffee' ? Left.coffeePriceBB(item) : item.priceBB * facMult(catLv(cat));
  const avgPriceBB = cat => { const m = menuOf(cat); return m.length ? m.reduce((a, x) => a + priceBBOf(cat, x), 0) / m.length : 0; };
  const iconOf = cat => cat === 'bar' ? 'tea' : cat === 'coffee' ? 'coffee' : 'rice';   // P13a 咖啡：白杯   // 桌邊小物：飲料＝紅茶杯、正餐／宵夜＝滷肉飯碗（美術規範 11-4）

  // 每位打牌中的客人每分鐘餐飲收入（大盲的幾倍；age 給離線用）
  function perGuestBB(playing, age) {
    let v = 0;
    if (built('bar')) v += catRate('bar') * avgPriceBB('bar');
    if (playing) {
      if (built('kitchen')) v += catRate('kitchen') * avgPriceBB('kitchen');
      if (lateServing(age)) v += catRate('late') * avgPriceBB('late');
      v += catRate('coffee', age) * avgPriceBB('coffee');   // P13a 咖啡甜點櫃（沒蓋＝0）
    }
    return v;
  }

  // 這張桌每位打牌中的客人每分鐘的抽水（大盲的幾倍）：0.625 × 牌桌等級倍率（企劃 22-4）
  const rakePerGuestBB = t => CONFIG.table.potPerPlayerBB * CONFIG.table.rakeRate * (60 / CONFIG.time.baseHandSec) * Game.levelMult(t.tableLevel);
  // 上限係數：設施等級遠高於牌桌等級時，售價打折，讓餐飲不超過抽水的 foodCapOfRake 倍（1＝沒碰到上限）
  function capScale(t, age) {
    const f = perGuestBB(true, age);
    if (!(f > 0)) return 1;
    return Math.min(1, CONFIG_P5.proto.foodCapOfRake * rakePerGuestBB(t) / f);
  }

  // ================= 點餐（每一步模擬）=================
  const rakeLog = [], foodLog = [];   // 收入比例用：[俱樂部秒數, 金額]（不存檔）
  Bus.on('hand', e => { if (on() && Game.S && built('bar')) rakeLog.push([Game.S.clubAgeSec, e.rake]); });   // 蓋了吧台才記（記錄在 tick 裡清掉舊的）
  Bus.on('xpHand', e => { if (on() && Game.S && built('bar')) rakeLog.push([Game.S.clubAgeSec, e.rake]); });   // P13c 奧馬哈、短牌的抽水也算（同撲克桌）
  function tick(dt) {
    const s = st();
    if (!on() || !s || !built('bar')) return;
    const cats = ['bar', 'kitchen', 'late', 'coffee'];   // P13a：咖啡只有打牌中的客人點
    const fm = typeof Suits !== 'undefined' ? Suits.foodMult() : 1;   // P13e 紅心先生在店：餐飲點單 ×1.5
    s.tables.forEach((t, ti) => {
      if (t.pausedUntil > s.clubAgeSec) return;
      const tier = Game.tierOf(t);
      const seated = t.guests.filter(g => g.phase === 'seated');
      const playing = t.state === 'playing' && seated.length >= tier.minPlayers;
      seated.forEach(g => {
        // 打牌中的客人：飲料＋正餐＋宵夜；坐著等開桌的客人只點飲料（企劃 22-2）
        const dm = typeof Chars !== 'undefined' ? Chars.drinkMultAt(t) : 1;   // P9：Vivi 那桌點飲料 ×2
        const rates = cats.map(c => (c === 'bar' || playing) && menuOf(c).length && (c !== 'late' || lateServing()) ? catRate(c) * (c === 'bar' ? dm : 1) : 0);
        const sum = rates.reduce((a, b) => a + b, 0);
        if (!sum || Math.random() >= sum * fm * dt / 60) return;
        let r = Math.random() * sum, cat = 'bar';
        for (let i = 0; i < cats.length; i++) { r -= rates[i]; if (r < 0) { cat = cats[i]; break; } }
        const list = menuOf(cat);
        const item = list[Math.floor(Math.random() * list.length)];
        sell(t, ti, g, cat, item);
      });
    });
    const cut = s.clubAgeSec - P().ratioWindowMin * 60;
    while (rakeLog.length && rakeLog[0][0] < cut) rakeLog.shift();
    while (foodLog.length && foodLog[0][0] < cut) foodLog.shift();
  }
  // P9 王總請客：全店撲克桌在座的每位客人各點一杯飲料（照飲料單價＋吧台加成，算吧台收入）；回傳總金額
  function treatAll() {
    const s = st();
    if (!built('bar')) return 0;
    const list = menuOf('bar');
    if (!list.length) return 0;
    let sum = 0;
    s.tables.forEach((t, ti) => t.guests.filter(g => g.phase === 'seated').forEach(g => { sum += sell(t, ti, g, 'bar', list[Math.floor(Math.random() * list.length)]); }));
    return sum;
  }
  function sell(t, ti, g, cat, item) {
    const s = st(), f = F();
    const amt = Game.tierOf(t).bb * priceBBOf(cat, item) * capScale(t);
    Game.earn(amt);
    if (typeof Sim !== 'undefined' && Sim.logEV) Sim.logEV(amt);   // 算進「每秒收入」與 P4 的 M
    foodLog.push([s.clubAgeSec, amt]);
    f.sold++; f.earned += amt;
    if (cat === 'coffee' && leftOn()) Left.noteSale(amt);
    g._order = { icon: iconOf(cat), at: s.clubAgeSec };   // 頭上冒點餐泡泡、桌邊放杯子或碗（不存檔）
    Bus.emit('foodSold', { table: t, ti, guest: g, item, cat, amt });
    return amt;
  }

  // 收入比例：最近 10 分鐘的實際抽水與餐飲；還沒有資料時用公式估（每位打牌中的客人：抽水每分鐘約 0.625 個大盲 × 牌桌等級倍率）
  function ratio() {
    const r = rakeLog.reduce((a, x) => a + x[1], 0), f = foodLog.reduce((a, x) => a + x[1], 0);
    if (r + f > 0 && rakeLog.length >= 5) return f / (r + f);
    return estRatio();
  }
  function estRatio() {
    const s = st();
    let r = 0, f = 0;
    s.tables.forEach(t => {
      const bb = Game.tierOf(t).bb;
      r += bb * rakePerGuestBB(t);
      f += bb * perGuestBB(true) * capScale(t);
    });
    return r + f > 0 ? f / (r + f) : 0;
  }

  // ================= 建造、升級 =================
  function build(k) {
    const f = F();
    if (!KINDS.includes(k) || f[k].built || !unlockedOf(k)) return false;
    if (!Game.spendUp(buildCost(k))) return false;
    f[k].built = true; f[k].lv = 1;
    Bus.emit('foodBuild', { kind: k });
    return true;
  }
  function upgrade(k) {
    const f = F();
    if (!built(k) || f[k].lv >= C().level.max) return false;
    if (!Game.spendUp(upCost(k))) return false;
    f[k].lv++;
    Bus.emit('foodUpgrade', { kind: k, lv: f[k].lv });
    return true;
  }

  // ================= 離線（js/sim.js 每張桌每分鐘呼叫）：對照表人數 × 點餐頻率 × 平均售價 =================
  let offIncome = 0;
  function offlineStart() { offIncome = 0; }
  function offlineMinute(t, n, w, age, dry) {   // dry：只算數字，不記帳（方針試算用）
    if (!on() || !C().countOffline || !built('bar') || !(n > 0)) return 0;
    const inc = n * Game.tierOf(t).bb * perGuestBB(true, age) * capScale(t, age) * w;
    if (!dry) offIncome += inc;
    return inc;
  }
  const offlineTotal = () => offIncome;
  function afterOffline() {
    // 收入比例紀錄重來（離線那段不算）
    rakeLog.length = 0; foodLog.length = 0;
    st().tables.forEach(t => t.guests.forEach(g => { g._order = null; }));
  }

  // ================= 存檔清洗 =================
  function sanitize(d, s) {
    const n = newState();
    const src = d && d.food && typeof d.food === 'object' ? d.food : null;
    const lv = v => (Number.isInteger(v) && v >= 1) ? Math.min(C().level.max, v) : 1;
    if (src) {
      KINDS.forEach(k => {
        const x = src[k];
        if (x && typeof x === 'object') { n[k].built = x.built === true; n[k].lv = lv(x.lv); }
      });
      if (!n.bar.built) n.kitchen.built = false;   // 先有吧台才有廚房
      n.annexShown = src.annexShown === true && n.bar.built;
      n.sold = Number.isFinite(src.sold) && src.sold >= 0 ? Math.floor(src.sold) : 0;
      n.earned = Number.isFinite(src.earned) && src.earned >= 0 ? src.earned : 0;
    }
    if (n.bar.built) n.annexShown = true;           // 讀檔時已經蓋好：直接顯示擴建區，不重播動畫
    s.food = n;
  }

  return {
    KINDS, newState, barUnlocked, kitchenUnlocked, unlockedOf, built, lateOn, lateServing, facMult, nextMilestone, upCost, buildCost,
    barPatience, patienceMult, guestWeight, rakePerGuestBB, capScale, menuOf, priceBBOf, avgPriceBB, perGuestBB, iconOf, tick, sell, ratio, estRatio,
    build, upgrade, offlineStart, offlineMinute, offlineTotal, afterOffline, sanitize, on, treatAll,
    get S() { return F(); },
  };
})();
