// 模擬：客人來、走、等、坐、打牌、離開；每手抽水；人氣；離線收益
// P4：客人種類（圖鑑）、事件的暫時效果、暫停發牌、不抽水、大底池；P4 的規則本身在 js/p4.js
const Sim = (() => {
  const leavers = [];      // 正在走向門口的客人（不存檔）
  const incomeLog = [];    // 最近的收入紀錄 [俱樂部秒數, 金額]，算「每秒收入」用
  const rakeLog = [];      // 最近 5 分鐘的抽水紀錄 [俱樂部秒數, 金額]，算 P4 的 M（每分鐘收入）用
  let rakeLogStart = 0;    // 抽水紀錄從俱樂部第幾秒開始記（開機、離線回來時重來）

  const S = () => Game.S;
  const rand = (a, b) => a + Math.random() * (b - a);
  const p4 = () => Game.p4On() && typeof P4 !== 'undefined';

  // ---- 產生一位客人（typeId：指定種類，P4 事件叫來的客人用）----
  // plain：P11b 好友來店（一般散客：不抽圖鑑種類、不會是大戶）
  function makeGuest(t, seat, typeId, plain) {
    const st = S();
    const polBuy = typeof Policy !== 'undefined' ? Policy.mult('buyIn') : 1;   // P10a 每日方針（畫面上的買入；收入在 rakeFor 算）
    const g = CONFIG.guest;
    const tier = Game.tierOf(t);
    let type = null;
    if (p4() && !plain) type = typeId ? P4.typeOf(typeId) : P4.pickType(t);
    if (type && type.pair && typeof Npc !== 'undefined') type = Npc.single(type);   // 路人情侶整組抽中、但這條路徑只坐一位 → 隨機其中一位
    // P4：大戶由種類決定（科技新貴、陳董）；P4 關閉時照舊 5% 機率
    const whale = plain ? false : type ? !!type.whale : Math.random() < g.whale.chance;
    const mods = type ? type.mods : {};
    const buyBB = whale ? g.whale.buyInBB : g.buyInBB;
    const stayType = type ? (mods.stay || 1) : (whale ? g.whale.stayMult : 1);
    const o = {
      id: st.nextGuestId++,
      kind: whale ? 'whale' : 'normal',  // 散客／大戶
      typeId: type ? type.id : null,     // 圖鑑種類 id（P4）
      seed: Math.floor(Math.random() * 1e9), // 長相（同一位客人每次長一樣）
      seat,
      buyIn: Math.round(tier.bb * rand(buyBB[0], buyBB[1]) * (mods.buyIn || 1) * polBuy),
      stayLeft: rand(g.stayMinSec, g.stayMaxSec) * Game.stayBonus(t) * stayType,
      patienceLeft: g.patienceSec * Game.patienceBonus(t) * (mods.patience || 1),
      phase: 'walkIn',                   // walkIn 走過來 ／ seated 坐著 ／ giveup 冒「…」準備走
      isRegular: false,                  // 熟客（階段二）
      visits: 1,
    };
    o.st0 = o.stayLeft;                  // P10a 小心願「想喝茶」：剩餘停留 > 30% 才冒
    return o;
  }

  const seatedOf = t => t.guests.filter(g => g.phase === 'seated');
  const freeSeats = t => {
    const used = new Set(t.guests.map(g => g.seat));
    const out = [];
    for (let i = 0; i < CONFIG.table.seats; i++) if (!used.has(i)) out.push(i);
    return out;
  };

  // 讓客人坐到 target 桌的空位（呼叫前要確定有空位）
  // extra：P10b 好友介紹來的客人 { by: 好友店名 }（頭上冒藍色泡泡，圖鑑已在門口加過）
  function seatAt(target, typeId, extra) {
    const seats = freeSeats(target);
    const seat = seats[Math.floor(Math.random() * seats.length)];
    const fr = extra && extra.friend;
    const su = extra && extra.suit;   // P13e 花色人物（紅心先生）：不抽圖鑑種類、不會是大戶，停留由 js/suits.js 管
    const ret = !!(extra && extra.ret);   // P13a 沙發回流客：同一位客人休息完回來打另一張桌（不算新客、不算圖鑑）
    const g = makeGuest(target, seat, fr || su ? undefined : typeId, !!fr || !!su || (ret && !typeId));
    if (su) { g.suit = su; g.stayLeft = 1e9; g.patienceLeft = 1e9; }
    if (ret) { g.ret = true; if (Number.isFinite(extra.seed)) g.seed = extra.seed; }   // 同一個人：長相照舊
    if (extra && extra.by) { g.by = Names.others(String(extra.by)); g.byAt = S().clubAgeSec; }
    if (extra && typeof extra.pc === 'string') g.pc = extra.pc;   // 路人情侶：兩人上衣同色
    if (extra && extra.pf) g.pf = true;                            // 路人情侶的第二位：圖鑑只算一對 1 次（js/p4.js 進門時跳過）
    // P11b 好友來店：特殊客人（不存檔；圖鑑、小心願、事件卡都跳過他，見 js/friendvisit.js）
    if (fr) Object.assign(g, { friend: true, uid: fr.uid, id8: fr.id8 || '', ownerName: extra.name || fr.ownerName || '', av: fr.av || null, clubName: fr.clubName || '' });
    target.guests.push(g);
    Bus.emit('guestArrive', { table: target, guest: g, quiet: ret || undefined });
    return g;
  }

  // 客人想去 t 桌：滿了就找同盲注、有空位、最接近開桌人數的另一桌
  function routeGuest(t, typeId) {
    const st = S();
    let target = freeSeats(t).length ? t : null;
    if (!target) {
      const cands = st.tables.filter(x => x !== t && x.tierId === t.tierId && freeSeats(x).length);
      cands.sort((a, b) => {
        const need = x => Math.abs(Game.tierOf(x).minPlayers - x.guests.length);
        return need(a) - need(b);
      });
      target = cands[0] || null;
    }
    if (!target) {
      // 同級都滿 → 門口冒「客滿」後離開
      const day = Math.floor(Game.gameMinutes() / 1440);
      if (st.lostDay !== day) { st.lostDay = day; st.lostToFull = 0; }
      st.lostToFull++;
      st.flags.firstFull = true;
      Bus.emit('full', { table: t });
      return null;
    }
    return seatAt(target, typeId);
  }

  // 客人離桌，變成走向門口的人
  function leave(t, g, why) {
    const i = t.guests.indexOf(g);
    if (i >= 0) t.guests.splice(i, 1);
    const ti = S().tables.indexOf(t);
    const path = Scene.pathToDoor(ti, g.seat);
    leavers.push({ g, path, d: 0 });
    Bus.emit('guestLeave', { table: t, guest: g, why });
  }

  // 這桌在座客人的底池加成（P4：依客人種類；P4 關閉：每位大戶 +30%）
  function potAddOf(seated) {
    if (!p4()) return CONFIG.guest.whale.potBonus * seated.filter(g => g.kind === 'whale').length;
    return seated.reduce((a, g) => { const ty = P4.typeOf(g.typeId); return a + (ty && ty.mods.potBonus ? ty.mods.potBonus : 0); }, 0);
  }

  // 今晚主桌的加成倍率（js/mtgame.js；沒有加成＝1）
  const mtMult = () => (typeof MtGame !== 'undefined' ? MtGame.mult : 1);

  // ---- 一手牌結束 ----
  function finishHand(t, ti) {
    const seated = seatedOf(t);
    const whales = seated.filter(g => g.kind === 'whale').length;
    const st = S();
    let rake = Game.rakeFor(t, seated.length, whales, potAddOf(seated));
    st.totalHands++;
    t.hands++;
    let bigPot = null;
    if (t.noRake > 0) { t.noRake--; rake = 0; }          // P4 事件「這手作廢重發」：不抽水
    else if (p4()) {
      bigPot = P4.rollBigPot(t, seated);                  // 'big' 大底池 ／ 'royal' 皇家同花順 ／ null
      if (bigPot) rake *= bigPot === 'royal' ? CONFIG_P4.bigPot.royalRakeMult : CONFIG_P4.bigPot.rakeMult;
    }
    rake *= mtMult();
    Game.earn(rake);
    if (typeof Policy !== 'undefined') Policy.earned(rake / (typeof Repute !== 'undefined' ? Repute.mult() : 1));   // 今日方針「約多賺」的紀錄（只記數字，不影響收入；不含好口碑那一份）
    incomeLog.push([st.clubAgeSec, rake]);
    rakeLog.push([st.clubAgeSec, rake]);
    if (rake > (st.bestHandRake || 0)) st.bestHandRake = rake;
    if (!st.flags.firstRake) st.flags.firstRake = true;
    // P8 壞牌彩池：每手提撥、真的發牌判定（開出時另外發 bbjHit 事件）
    const bbj = typeof Jackpot !== 'undefined' ? Jackpot.onHand(t, ti, seated) : null;
    Bus.emit('hand', { table: t, index: ti, rake, players: seated.length, bigPot, bbj });
    // 停留時間用完的人，打完這手就走
    seated.filter(g => g.stayLeft <= 0).forEach(g => leave(t, g, 'stay'));
  }

  // ---- 模擬一步（dt 秒）----
  function step(dt) {
    const st = S();
    st.clubAgeSec += dt;
    if (typeof MtGame !== 'undefined') MtGame.begin(dt);   // 今晚主桌：先扣這一步的加成時間，這一步的抽水、娛樂桌都用同一個倍率
    Game.decayHeat(dt);

    // 開局教學：第 4 位客人
    if (st.tutorialSpawnAt != null && st.clubAgeSec >= st.tutorialSpawnAt) {
      st.tutorialSpawnAt = null;
      const g = routeGuest(st.tables[0]);
      if (g) {
        // 讓他從走道上、離座位很近的地方走過來，第一手牌才不用等太久
        g._path = Scene.pathToSeat(0, g.seat);
        g.d = Math.max(0, g._path.length - 1 - CONFIG.proto.walkPxPerSec * CONFIG.proto.firstGuestWalkSec);
      }
    }

    const walk = CONFIG.proto.walkPxPerSec * dt;
    st.tables.forEach((t, ti) => {
      // 來客
      if (Math.random() < Game.arrivalPerMin(t) / 60 * dt) {
        // P9：先決定是哪種客人；阿桃姨、Vivi 會帶朋友一起來（js/chars.js）
        const ty = p4() ? P4.pickType(t) : null;
        // P10a 每日方針「貴賓之夜」：一般來客 ×0.85（大戶不受影響）
        const nw = typeof Policy !== 'undefined' ? Policy.mult('nonWhale') : 1;
        if (nw < 1 && !(ty && ty.whale) && Math.random() > nw) { /* 這位沒來 */ }
        else if (ty && ty.group && typeof Chars !== 'undefined' && Chars.on()) Chars.arriveGroup(t, ty);
        else if (ty && ty.pair && typeof Npc !== 'undefined') Npc.arrivePair(t, ty);   // 路人情侶：兩人一起進門（企劃 98-4）
        else routeGuest(t, ty ? ty.id : undefined);
      }

      // 走過來的客人
      t.guests.forEach(g => {
        if (g.phase === 'walkIn') {
          if (g.fw > 0) { g.fw -= dt; return; }   // P11b 同一群好友一位一位進門（等的時候在畫面下緣外面）
          if (!g._path) g._path = Scene.pathToSeat(ti, g.seat);
          g.d = (g.d || 0) + (Scene.reducedMotion ? 1e9 : walk);
          if (g.d >= g._path.length - 1) { g.phase = 'seated'; g._path = null; g.d = 0; }
        }
      });

      const tier = Game.tierOf(t);
      const seated = seatedOf(t);
      // P4 事件「客人想辦小比賽」：暫停發牌，客人不會因此流失（停留、耐心都不倒數）
      const paused = t.pausedUntil > st.clubAgeSec;

      if (paused) {
        // 什麼都不倒數
      } else if (t.state === 'playing') {
        if (seated.length < tier.minPlayers) {
          t.state = 'waiting'; t.handTimer = 0;
        } else {
          // 停留時間倒數：P4 事件的停留效果、老 K 在桌上時同桌其他人倒數變慢
          const stayRate = 1 / Game.modMult('stayMult', t);
          const pro = p4() ? P4.tableStayTick(seated) : null;
          seated.forEach(g => { g.stayLeft -= dt * stayRate * (pro && pro.who !== g ? pro.mult : 1); });
          t.handTimer += dt;
          if (t.handTimer >= Game.handSec(t)) {
            t.handTimer = 0;
            finishHand(t, ti);
            if (seatedOf(t).length < tier.minPlayers) t.state = 'waiting';
          }
        }
      } else {
        if (seated.length >= tier.minPlayers) {
          t.state = 'playing'; t.handTimer = 0;
        } else {
          // 等人：坐著的人耐心倒數（累計不重置）
          const patRate = 1 / Game.modMult('patienceMult', t);
          seated.forEach(g => {
            g.patienceLeft -= dt * patRate;
            if (g.patienceLeft <= 0) { g.phase = 'giveup'; g._giveup = CONFIG.proto.giveUpBubbleSec; }
          });
        }
      }
      // 耐心用完：冒「…」一下再走
      t.guests.filter(g => g.phase === 'giveup').forEach(g => {
        g._giveup = (g._giveup == null ? 0 : g._giveup) - dt;
        if (g._giveup <= 0) leave(t, g, 'patience');
      });
    });

    // 離開的人往門口走
    for (let i = leavers.length - 1; i >= 0; i--) {
      const L = leavers[i];
      L.d += Scene.reducedMotion ? 1e9 : walk;
      if (L.d >= L.path.length - 1) leavers.splice(i, 1);
    }

    // 收入紀錄只留最近一段
    const cut = st.clubAgeSec - CONFIG.proto.rateWindowSec;
    while (incomeLog.length && incomeLog[0][0] < cut) incomeLog.shift();
    const cutM = st.clubAgeSec - (typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.M.windowMin * 60 : 300);
    while (rakeLog.length && rakeLog[0][0] < cutM) rakeLog.shift();

    if (p4()) P4.tick(dt);
    if (typeof Dealers !== 'undefined') Dealers.tick();   // P9 人力市場：換一批、補空位
    if (typeof Help !== 'undefined') Help.tick();         // P10b 好友互助：荷官借出／借來到期、介紹的客人進門
    if (typeof Chars !== 'undefined') Chars.tick();       // P9 黑桃夫人：遊戲 23:00 擲骰
    if (typeof Casino !== 'undefined') Casino.tick(dt);   // P6 娛樂桌
    if (typeof Food !== 'undefined') Food.tick(dt);       // P8 餐飲：客人點餐
    if (typeof Left !== 'undefined') Left.tick(dt);       // P13a 左側擴建：施工、咖啡（娛樂桌客人）、沙發
    if (typeof XPoker !== 'undefined') XPoker.tick(dt);   // P13c 奧馬哈、短牌桌
    if (typeof HiCasino !== 'undefined') HiCasino.tick(dt);   // P13d 高額桌（背景快轉＝離線時打烊）
    if (typeof Suits !== 'undefined') Suits.tick(dt);         // P13e 四花色人物（只算在線時間；背景快轉時當場離開）
    if (typeof Svip !== 'undefined') Svip.tick(dt);           // P13i 天字號桌（只在老闆在線時組局；背景快轉、離線一律不動）
  }
  // P6 娛樂桌：每局的「期望值」算進每秒收入與 M（實際輸贏有正有負，不算進去；企劃 29-1）
  function logEV(amount) {
    const st = S();
    incomeLog.push([st.clubAgeSec, amount]);
    rakeLog.push([st.clubAgeSec, amount]);
  }

  // 每秒收入（最近 60 秒平均）
  function incomePerSec() {
    const st = S();
    const span = Math.min(CONFIG.proto.rateWindowSec, Math.max(1, st.clubAgeSec));
    return incomeLog.reduce((a, x) => a + x[1], 0) / span;
  }
  // P4 的 M：最近 5 分鐘抽水總額 ÷ 5。回傳 { sum, coverSec }，由 P4.M() 決定要不要用保底
  function rakeWindow() {
    const st = S();
    return { sum: rakeLog.reduce((a, x) => a + x[1], 0), coverSec: Math.max(0, st.clubAgeSec - rakeLogStart) };
  }
  function resetRakeLog() { rakeLog.length = 0; rakeLogStart = S() ? S().clubAgeSec : 0; }

  // ---- 對照表：需求 D → 平均在打牌的人數 ----
  function fillLookup(D, minPlayers) {
    const tbl = CONFIG.offline.fillTable[minPlayers] || CONFIG.offline.fillTable[4];
    if (D <= 0) return 0;
    const last = tbl.length - 1;
    if (D >= last) return tbl[last];
    const i = Math.floor(D), f = D - i;
    return tbl[i] + (tbl[i + 1] - tbl[i]) * f;
  }
  // 需求 D（離線用；不含開幕期與大戶）
  function demandD(t, heat, slotM, fameM) {
    return Game.tierOf(t).arrivalPerMin * (heat / 100) * fameM * slotM * (CONFIG.offline.avgStaySec / 60) * Game.stayBonus(t)
      * (typeof Jackpot !== 'undefined' ? Jackpot.attractMult() : 1)   // P8：彩池看板吸客
      * (typeof Left !== 'undefined' && Left.on() ? Left.offlineStayMult() : 1);   // P13a 沙發回流：平均停留 ×(1 ＋ 0.5 × 回流率)
  }

  // 一張撲克桌「離線一分鐘」的平均值：n 平均在打牌的人數、hs 發牌秒數、rakeHand 每手抽水（離線結算和方針的「約多賺」共用同一條公式）
  function tableMinute(t, heat, slotM, fameM, codexM) {
    const pol = typeof Policy !== 'undefined';
    const tier = Game.tierOf(t);
    const n = fillLookup(demandD(t, heat, slotM, fameM), tier.minPlayers);
    const hs = Game.baseHandSec(t);   // P9：看這桌的荷官（代班 12 秒）；不套用事件的發牌效果
    const rakeHand = Math.min(tier.bb * CONFIG.table.potPerPlayerBB * n * CONFIG.table.rakeRate * (pol ? Policy.potMult(1) : 1), tier.bb * CONFIG.table.rakeCapBB) * Game.levelMult(t.tableLevel) * codexM * (pol ? Policy.mult('rake') : 1);
    return { n, hs, rakeHand };
  }
  // 現在這間店，俱樂部秒數 age、又多打了 moreHands 手時，那一分鐘的離線收入和手數（全店合計）。只算、不改任何資料（企劃 20 第 174-5 節，Policy.estimate 用）
  function offlineRate(age, moreHands) {
    const st = S(), eff = CONFIG.offline.efficiency, codexM = 1 + Game.codexRakeBonus();
    const slotM = Game.slotMult(age), fameM = Game.fameMult(st.totalHands + (moreHands || 0));
    const pol = typeof Policy !== 'undefined';
    const polD = pol ? Policy.offDemand(age, true) : 1, casD = pol ? Policy.offDemand(age, false) : 1;
    let sum = 0, hands = 0;
    st.tables.forEach(t => {
      const r = tableMinute(t, st.heat, slotM * polD, fameM, codexM);
      sum += r.rakeHand * (60 / r.hs) * eff;
      hands += (60 / r.hs) * Math.min(1, r.n / Game.tierOf(t).minPlayers);
      if (r.n > 0 && typeof Food !== 'undefined') sum += Food.offlineMinute(t, r.n, 1, age, true) * eff;
    });
    if (typeof XPoker !== 'undefined' && XPoker.openCount() > 0) { const x = XPoker.offlineMinute(1, st.heat, slotM * polD, fameM, age, eff, true); sum += x.income; hands += x.hands; }
    if (typeof Casino !== 'undefined') {
      const ci = Casino.offlineMinute(eff, st.heat, slotM * casD, fameM);
      Object.keys(ci).forEach(k => { sum += ci[k] || 0; });
      if (typeof Left !== 'undefined' && Left.on()) sum += Left.offlineMinute(eff, st.heat, slotM * casD, fameM, age);
    }
    return { income: sum, hands };
  }

  // ---- 離線收益（docs/企劃.md 第 6 節：每分鐘一格的平均值）----
  // P4：事件的暫時效果、大底池、大戶都不算；圖鑑的永久抽水加成照算。例外：好口碑（js/repute.js）離線也算
  function offlineCalc(awaySec) {
    const st = S();
    const cfg = CONFIG.offline;
    const capSec = Math.min(awaySec, cfg.maxHours * 3600);
    const heatFrom = st.heat;
    const codexM = 1 + Game.codexRakeBonus();
    const per = st.tables.map(t => ({ name: t.id + ' 號桌', income: 0, nSum: 0, min: Game.tierOf(t).minPlayers, mins: 0 }));
    let income = 0, hands = 0;
    const casino = { bj: 0, bac: 0, sg: 0, nn: 0 };   // P6 娛樂桌（只算平均，不會是負的）；P13b 加三公、妞妞
    const hasCasino = typeof Casino !== 'undefined';
    // P8：彩池離線照樣累積、照樣判定；餐飲照對照表人數算平均
    const hasJp = typeof Jackpot !== 'undefined', hasFood = typeof Food !== 'undefined';
    if (hasJp) Jackpot.offlineStart(st.clubAgeSec + awaySec);   // 回來那一刻的俱樂部秒數（算開出的實際時間用）
    if (hasFood) Food.offlineStart();
    let food = 0;
    const hasLeft = typeof Left !== 'undefined' && Left.on();
    let coffee = 0;
    // P13c 奧馬哈、短牌（照離線前最後選的張數；不算桌數，另外列在每桌明細後面）
    const hasXp = typeof XPoker !== 'undefined' && XPoker.openCount() > 0;
    const xper = hasXp ? XPoker.list().map(t => ({ k: t.id, name: XPoker.nameOf(t), income: 0, nSum: 0, min: XPoker.minPlayers(t), mins: 0 })) : [];
    let remain = capSec;
    let age = st.clubAgeSec;
    const pol = typeof Policy !== 'undefined';
    const leftAt = DeviceClock.now() - awaySec * 1000;   // 離開的那一刻（裝置時間；方針換日用）
    const help = typeof Help !== 'undefined' && Help.on();
    const hLeft = help ? Help.now() - awaySec * 1000 : 0;   // P10b 借來／借出的荷官用伺服器時間算到期
    if (help) Help.noteAway(hLeft, hLeft + capSec * 1000);
    // 企劃 15：有場務經理 → 離開期間的信封由經理處理（null＝沒請經理，和以前完全一樣）
    const mg = typeof Mgr !== 'undefined' ? Mgr.offBegin(awaySec, capSec) : null;
    let heat0 = st.heat;   // 「沒有信封時的熱度」：起點一樣、下降規則一樣，只是不加信封的熱度（算「約多賺」用，企劃 115-4）
    const coins0 = st.coins;
    let repGain = 0;   // 好口碑真的多賺的（「歡迎回來」用）
    const mt = typeof MtGame !== 'undefined' ? MtGame.offBegin() : null;   // 今晚主桌的加成：只扣有算收入的時間（最多 8 小時）
    try {
    while (remain > 1e-6) {
      if (pol) Policy.setClock(leftAt + (capSec - remain) * 1000);   // P10a：這一分鐘有效的方針（離開時選的，算到換日為止）
      if (help) Help.setClock(hLeft + (capSec - remain) * 1000);     // P10b：客座荷官只算到他回去為止
      const w = Math.min(60, remain) / 60;     // 這一格佔幾分鐘（最後一格可能不滿）
      const dtSec = w * 60;
      if (mg) {
        Mgr.offStep(mg, capSec - remain, dtSec, coins0 + income);   // 這一分鐘發生的信封（熱度加在當下）
        const hNow = st.heat; st.heat = heat0; Game.decayHeat(dtSec); heat0 = st.heat; st.heat = hNow;
      }
      Game.decayHeat(dtSec);                    // 更新人氣
      const slotM = Game.slotMult(age);
      const fameM = Game.fameMult(st.totalHands + hands);
      const polD = pol ? Policy.offDemand(age, true) : 1;
      const rp = typeof Repute !== 'undefined' ? Repute.multAt(age, dtSec) : 1;   // 好口碑：這一分鐘的倍率（撲克桌、娛樂桌各乘一次；沒有＝1）
      const mm = mt ? MtGame.offMinute(mt, dtSec, age) : 1;   // 今晚主桌：這一分鐘的倍率（沒有＝1）。已經除掉好口碑，所以 rp × mm 就是兩個相加的結果
      let polIn = 0;   // 這一分鐘的撲克桌抽水＋娛樂桌收入（方針「約多賺」的紀錄用）
      st.tables.forEach((t, i) => {
        const tier = Game.tierOf(t);
        const { n, hs, rakeHand } = tableMinute(t, st.heat, slotM * polD, fameM, codexM);
        const inc = rakeHand * (60 / hs) * w * cfg.efficiency * rp * mm;
        income += inc; polIn += inc;
        per[i].income += inc;
        per[i].nSum += n * w; per[i].mins += w;
        if (mg && n > 0 && heat0 !== st.heat) {   // 約多賺＝這桌抽水 ×（1 − 沒信封時的人數 ÷ 現在人數）；已經在離線收益裡，只顯示
          const n0 = fillLookup(demandD(t, heat0, slotM * polD, fameM), tier.minPlayers);
          mg.boost += inc * (1 - n0 / n);
        }
        if (n > 0) {
          const h = (60 / hs) * Math.min(1, n / tier.minPlayers) * w;
          hands += h;
          t.hands += h;
          if (hasJp) Jackpot.offlineMinute(t, i, n, h, age);
          if (hasFood) {
            const fi = Food.offlineMinute(t, n, w, age) * cfg.efficiency;
            food += fi; income += fi;
          }
        }
      });
      if (hasXp) {
        const xo = XPoker.offlineMinute(w, st.heat, slotM * polD, fameM, age, cfg.efficiency * rp * mm);
        income += xo.income; hands += xo.hands; polIn += xo.income;
        xo.per.forEach(p => { const r = xper.find(x => x.k === p.k); if (r) { r.income += p.income; r.nSum += p.n; r.mins += p.w; } });
      }
      if (hasCasino) {
        const ci = Casino.offlineMinute(w * cfg.efficiency, st.heat, slotM * (pol ? Policy.offDemand(age, false) : 1), fameM);
        Object.keys(casino).forEach(k => { const v = (ci[k] || 0) * rp * mm; casino[k] += v; polIn += v; });
        // P13a 咖啡甜點櫃：娛樂桌客人點的部分（撲克客人點的在 Food.offlineMinute 裡）
        if (hasLeft) { const ce = Left.offlineMinute(w * cfg.efficiency, st.heat, slotM * (pol ? Policy.offDemand(age, false) : 1), fameM, age); coffee += ce; food += ce; income += ce; }
      }
      if (mt) mt.gain += polIn * (1 - 1 / mm);  // 主桌真的多給的錢（「歡迎回來」那一行）
      if (pol) Policy.earned(polIn / rp);       // 時鐘還停在這一分鐘 → 05:00 前的算給前一天那張；不含好口碑那一份
      repGain += polIn / mm - polIn / mm / rp;  // 好口碑多給的錢：先拿掉主桌那份再算，兩行加起來剛好等於真的多賺的
      age += dtSec;
      remain -= dtSec;
    }
    // 超過上限的時間：不算收入，但人氣照樣下降
    if (pol) Policy.setClock(leftAt + capSec * 1000);
    if (awaySec > capSec) Game.decayHeat(awaySec - capSec);
    } finally { if (pol) Policy.setClock(null); if (help) Help.setClock(null); }
    const casinoIncome = Object.keys(casino).reduce((a, k) => a + casino[k], 0);
    income += casinoIncome;
    st.clubAgeSec += awaySec;
    st.totalHands += hands;
    st.tables.forEach(t => { t.hands = Math.round(t.hands); t.noRake = 0; if (t.pausedUntil < st.clubAgeSec) t.pausedUntil = 0; });
    Game.earn(income);
    const mgr = mg ? Mgr.offEnd(mg, coins0 + income) : null;   // 信封的花費、收入另外入帳（不混進「歡迎回來」的大數字）
    Game.activeMods();   // 離開期間過期的暫時效果直接移除
    repopulate();
    if (hasXp) XPoker.repopulate();
    leavers.length = 0;
    incomeLog.length = 0;
    resetRakeLog();
    if (p4()) P4.onOffline(awaySec);
    if (hasCasino) Casino.afterOffline(casino);
    if (typeof HiCasino !== 'undefined') HiCasino.afterOffline();   // P13d 高額桌離線打烊：收入 0、回來時桌上沒有客人
    if (typeof Suits !== 'undefined') Suits.afterOffline();   // P13e 花色人物：下線時當場離開（黑桃夫人 +30U 照給）
    if (hasFood) Food.afterOffline();
    if (hasLeft) Left.afterOffline(coffee);
    return {
      awaySec, capped: awaySec > capSec, income, hands: Math.round(hands), casino: casinoIncome, casinoBy: casino,
      food, bbj: hasJp ? Jackpot.offlineSummary() : null,   // P8：餐飲收入、離線時開出的壞牌彩池（最大那次）
      heatFrom, heatTo: st.heat, mgr, repute: repGain, ...(mt ? MtGame.offEnd(mt) : {}),
      perTable: per.concat(xper).map(p => ({ name: p.name, income: p.income, avgN: p.mins ? p.nSum / p.mins : 0, min: p.min })),
    };
  }

  // 離線回來：每張桌直接擺上對照表人數的客人（P4：這些客人算「來過店裡」，圖鑑見過次數會加）
  function repopulate() {
    const st = S();
    st.tables.forEach(t => {
      const tier = Game.tierOf(t);
      const n = Math.min(CONFIG.table.seats, Math.round(fillLookup(demandD(t, st.heat, Game.slotMult(), Game.fameMult()), tier.minPlayers)));
      t.guests = [];
      const seats = [...Array(CONFIG.table.seats).keys()].sort(() => Math.random() - 0.5).slice(0, n);
      seats.forEach(seat => {
        const g = makeGuest(t, seat);
        g.phase = 'seated';
        g.stayLeft *= Math.random();   // 已經坐了一段時間
        t.guests.push(g);
        Bus.emit('guestArrive', { table: t, guest: g, quiet: true });
      });
      t.state = n >= tier.minPlayers ? 'playing' : 'waiting';
      t.handTimer = Math.random() * Game.handSec(t);
    });
  }

  // 新遊戲：入門桌先坐 3 位
  function setupNewGame() {
    const st = S();
    const t = st.tables[0];
    const seats = [1, 6, 4].slice(0, CONFIG.guest.startSeated);
    seats.forEach(seat => {
      const g = makeGuest(t, seat);
      g.phase = 'seated';
      t.guests.push(g);
      Bus.emit('guestArrive', { table: t, guest: g, quiet: true });
    });
  }

  // 短時間離開（少於離線門檻）：直接照常模擬補上
  // background：玩家其實不在畫面前（切背景回來補時間），P4 事件卡「畫面開著」的計時不算這段
  let bgFF = false;
  function fastForward(sec, background) {
    const stepSec = CONFIG.proto.simStepSec;
    let left = sec;
    bgFF = !!background;
    try { while (left > 0) { const d = Math.min(stepSec, left); step(d); left -= d; } } finally { bgFF = false; }
  }

  return {
    step, makeGuest, leavers, seatedOf, freeSeats, incomePerSec, offlineCalc, setupNewGame, fastForward, fillLookup, demandD, routeGuest,
    seatAt, leave, potAddOf, rakeWindow, resetRakeLog, logEV, offlineRate,
    get backgroundFF() { return bgFF; },
  };
})();
