// P9 新客人的特殊行為：揪團（阿桃姨）、帶閨蜜（Vivi）、搭檔（小琪＋小陳）、請客（王總）、鯊魚與宿敵對決（Ace＋老 K）、
// 傳說客人「黑桃夫人」、事件卡 #20 #21 的新效果（moveGuest、clearSeats）
// 規格：docs/企劃/5_角色擴充與改名.md 第 37 節；數字在 CONFIG_CHARS（js/config.js）
// 會發出的 Bus 事件：bossTreat {ti}、rivalMeet {ti}、partnerMeet {ti, a, b}、legendArrive {ti}、legendLeave {ti, coins}
const Chars = (() => {
  const st = () => Game.S;
  const on = () => typeof CONFIG_CHARS !== 'undefined' && !!CONFIG_CHARS.enabled && Game.p4On() && typeof P4 !== 'undefined';
  const typeOf = id => P4.typeOf(id);
  const hasType = (t, id) => t.guests.some(g => g.typeId === id);
  const LEG = () => CONFIG_CHARS.legend;

  // ================= 揪團、帶閨蜜 =================
  // 朋友：從「已開放的普通客人」依權重抽（不會抽到大戶、少見、稀有、傳說）
  // 全店唯一（老闆 12/18）：已經在店裡的、這一組已經抽到的（skip）都不抽；抽不到回 null（少帶一位朋友）
  function pickCommon(skip) {
    const s = st();
    const inside = typeof Npc !== 'undefined' ? Npc.inClub() : new Set();
    const list = CONFIG_P4.guests.types.filter(ty => ty.rarity === 'common' && ty.fameLv <= s.fameTierLv && !ty.group && ty.weight > 0
      && !inside.has(ty.id) && !(skip && skip.includes(ty.id)));
    const sum = list.reduce((a, ty) => a + ty.weight, 0);
    let r = Math.random() * sum;
    for (const ty of list) { r -= ty.weight; if (r < 0) return ty.id; }
    return list.length ? list[list.length - 1].id : null;
  }
  function friendsOf(ty) {
    const G = ty.group; if (!G) return 0;
    const r = Math.random();
    return r < G.chance2 ? 2 : r < G.chance2 + G.chance1 ? 1 : 0;
  }
  // 一組人走進門（t：原本想去的桌）。回傳帶頭的那位（坐不下回傳 null）
  function arriveGroup(t, ty) {
    const s = st(), n = friendsOf(ty);
    if (!n) return Sim.routeGuest(t, ty.id);
    // 路人（企劃 98-2）：阿桃姨揪的朋友改成 100% 路人（阿嬤、跳舞阿姨、買菜媽媽、退休阿伯）；Vivi 的閨蜜照舊抽圖鑑普通客
    const walkers = typeof Npc !== 'undefined' && Npc.on() && ty.id === CONFIG_NPC.auntieLeader;
    const friends = []; for (let i = 0; i < n; i++) { const id = walkers ? Npc.pickSingleId(CONFIG_NPC.auntieFriends) : pickCommon(friends); if (id) friends.push(id); }
    const size = 1 + friends.length;
    const minTier = ty.minTier || 1;
    // 先找空位 ≥ 全組人數的桌，優先選差最少人就能開桌的
    const cands = s.tables.filter(x => x.tierId >= minTier && Sim.freeSeats(x).length >= size);
    cands.sort((a, b) => Math.max(0, Game.tierOf(a).minPlayers - a.guests.length - size) - Math.max(0, Game.tierOf(b).minPlayers - b.guests.length - size));
    if (cands.length) {
      const lead = Sim.seatAt(cands[0], ty.id);
      friends.forEach(id => Sim.seatAt(cands[0], id));
      return lead;
    }
    if (ty.group.sharePatience) {
      // Vivi：兩人一起進門口等位，朋友的耐心和她一樣（一起等、一起走）
      const wait = CONFIG.guest.patienceSec * ((ty.mods && ty.mods.patience) || 1);
      [ty.id].concat(friends).forEach(id => s.waitlist.push({ typeId: id, table: null, notBefore: s.clubAgeSec, until: s.clubAgeSec + wait }));
      return null;
    }
    // 阿桃姨：找不到一起坐的桌，就各自照一般規則坐
    const lead = Sim.routeGuest(t, ty.id);
    friends.forEach(id => Sim.routeGuest(t, id));
    return lead;
  }

  // ================= 坐下時：搭檔、鯊魚、宿敵 =================
  function onArrive(e) {
    if (!on() || !e.guest || !e.table) return;
    const t = e.table, g = e.guest, s = st(), ti = s.tables.indexOf(t);
    if (ti < 0) return;
    const ty = typeOf(g.typeId);
    // 搭檔（小琪＋小陳）：同桌時兩人剩餘停留各 ×1.3（每人每次來最多一次）
    CONFIG_P4.guests.types.filter(x => x.partner).forEach(P => {
      const a = g.typeId === P.id ? g : g.typeId === P.partner.with ? g : null;
      if (!a || a.pt) return;
      const otherId = a.typeId === P.id ? P.partner.with : P.id;
      const b = t.guests.find(x => x !== a && x.typeId === otherId && !x.pt);
      if (!b) return;
      a.stayLeft *= P.partner.stayMult; b.stayLeft *= P.partner.stayMult;
      a.pt = true; b.pt = true;
      a._chatAt = s.clubAgeSec;
      Bus.emit('partnerMeet', { ti, a, b });
    });
    // 鯊魚：Ace 坐下時同桌其他非大戶 ×0.8；之後才坐下的人也 ×0.8；和老 K 同桌（宿敵）就不再扣
    const sharkTy = CONFIG_P4.guests.types.find(x => x.shark);
    if (sharkTy) {
      const SH = sharkTy.shark;
      const shark = t.guests.find(x => x.typeId === sharkTy.id);
      const rival = shark && hasType(t, SH.rival);
      if (shark && rival) {
        // 宿敵對決：大家都留下來看 → 之前被 Ace 扣的「×0.8」補回來（照 moveGuest 的做法）
        t.guests.forEach(x => { if (x.sk) { x.stayLeft /= SH.othersStayMult; x.sk = false; } });
        if (!s.flags.rivalShown) { s.flags.rivalShown = true; Bus.emit('rivalMeet', { ti }); }
      } else if (shark) {
        const victims = g === shark ? t.guests.filter(x => x !== shark) : [g];
        victims.forEach(x => { if (x.kind !== 'whale' && x.typeId !== LEG().id && !x.sk) { x.stayLeft *= SH.othersStayMult; x.sk = true; } });
      }
    }
    // 親切荷官：還沒收錄的客人來這桌，圖鑑多算幾次（P4 先算了 1 次）
    if (g.typeId && !e.quiet && !g.pf && typeof Dealers !== 'undefined') {
      const ex = Dealers.extraSightAt(ti);
      if (ex && !P4.got(g.typeId) && ty && ty.rarity !== 'legend') P4.seeType(g.typeId, ex, ti, g);
    }
  }
  Bus.on('guestArrive', e => onArrive(e));

  // ================= 抽水、大底池 =================
  // 鯊魚在的桌：每手抽水 ×1.15（底池變大）
  function rakeMultAt(t) {
    if (!on()) return 1;
    const ty = CONFIG_P4.guests.types.find(x => x.shark);
    return ty && t.guests.some(g => g.typeId === ty.id && g.phase === 'seated') ? ty.shark.tableRakeMult : 1;
  }
  // 宿敵對決：大底池機率 ×2（乘在最後）
  function bigPotMultAt(seatedList) {
    if (!on()) return 1;
    const ty = CONFIG_P4.guests.types.find(x => x.shark);
    if (!ty) return 1;
    return seatedList.some(g => g.typeId === ty.id) && seatedList.some(g => g.typeId === ty.shark.rival) ? ty.shark.rivalBigPotMult : 1;
  }
  // 請客（王總）：他坐的撲克桌開出大底池或皇家同花順 → 熱度 +3、吧台蓋好時全店在座客人各點一杯飲料（現實 10 分鐘最多一次）
  Bus.on('hand', e => {
    if (!on() || !e.bigPot) return;
    const boss = CONFIG_P4.guests.types.find(x => x.treat);
    if (!boss || !e.table.guests.some(g => g.typeId === boss.id && g.phase === 'seated')) return;
    const s = st();
    if (s.clubAgeSec - (s.treatAt == null ? -1e9 : s.treatAt) < boss.treat.cooldownSec) return;
    s.treatAt = s.clubAgeSec;
    P4.addHeat(boss.treat.heat, 'treat');
    let amt = 0;
    if (boss.treat.buyDrinksForAll && typeof Food !== 'undefined' && Food.built('bar')) amt = Food.treatAll();
    Bus.emit('bossTreat', { ti: e.index, amt });
  });
  // Vivi 那桌點飲料 ×2（Food.tick 用）
  function drinkMultAt(t) {
    if (!on()) return 1;
    let m = 1;
    CONFIG_P4.guests.types.filter(x => x.drinkChanceMult).forEach(ty => { if (t.guests.some(g => g.typeId === ty.id && g.phase === 'seated')) m *= ty.drinkChanceMult; });
    return m;
  }

  // ================= 傳說客人「黑桃夫人」=================
  const realDay = () => { const d = new Date(DeviceClock.now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const L = () => { const s = st(); if (!s.legend || typeof s.legend !== 'object') s.legend = { lastDay: null, rollDay: null }; return s.legend; };
  // P13e（企劃 95-2）：段位 5、收錄 15 位、深夜擲骰的門檻拿掉，改成「花色人物已解鎖（任一張高額桌開張）」＋今天還沒來過
  function legendReady() {
    return on() && typeof Suits !== 'undefined' && Suits.unlocked() && L().lastDay !== realDay();
  }
  const legendHere = () => st().tables.some(t => t.guests.some(g => g.typeId === LEG().id));
  // 盲注最高的撲克桌（同盲注比牌桌等級）
  function topTable() {
    const T = st().tables; let best = 0;
    T.forEach((t, i) => { const b = T[best]; if (t.tierId > b.tierId || (t.tierId === b.tierId && t.tableLevel > b.tableLevel)) best = i; });
    return best;
  }
  function spawnLegend() {
    const s = st(), ti = topTable(), t = s.tables[ti];
    if (!Sim.freeSeats(t).length) {
      // 那桌滿了：請一位散客讓座（不扣熱度，散客回到等位）
      const g = t.guests.filter(x => x.kind !== 'whale' && x.typeId !== LEG().id && !x.friend && !x.suit).sort(() => Math.random() - 0.5)[0];
      if (!g) return false;
      t.guests.splice(t.guests.indexOf(g), 1);
      if (g.typeId) s.waitlist.push({ typeId: g.typeId, table: null, notBefore: s.clubAgeSec + 2, until: s.clubAgeSec + CONFIG.guest.patienceSec });
    }
    L().lastDay = realDay();
    const g = Sim.seatAt(t, LEG().id);
    g.stayLeft = LEG().stayGameHours * 60 / CONFIG.time.gameMinutesPerRealSec;
    g.patienceLeft = 1e6;
    g.legend = true;
    Bus.emit('legendArrive', { ti });
    return true;
  }
  // 每一步（Sim.step 呼叫）：遊戲時間到 23:00 擲一次（畫面開著才算；離線、切背景補時間都不出現）
  // P13e：上面這條「遊戲 23:00 擲 15%、坐撲克桌」的深夜路線關掉；黑桃夫人改由 js/suits.js 和其他花色人物一起抽、坐高額桌
  //（spawnLegend 只留給舊存檔與除錯；她坐撲克桌時已沒有底池效果，離開照樣 +30U）
  function tick() {
    if (typeof CONFIG_LEFT !== 'undefined' && CONFIG_LEFT.suits) return;
    if (!on() || Sim.backgroundFF) return;
    const s = st(), gm = Game.gameMinutes(), hour = Math.floor(gm / 60) % 24, day = Math.floor(gm / 1440);
    if (hour !== LEG().rollAtGameHour || L().rollDay === day) return;
    L().rollDay = day;
    if (!legendReady() || legendHere()) return;
    if (Math.random() < LEG().chance) spawnLegend();
  }
  // 她離開時留下一張黑桃 A：coins +30U（穩定價格）
  Bus.on('guestLeave', e => {
    if (!on() || !e.guest || e.guest.typeId !== LEG().id) return;
    const coins = Price.of(LEG().leaveCoinsM);
    Game.earn(coins);
    Bus.emit('legendLeave', { ti: st().tables.indexOf(e.table), coins });
  });

  // ================= 事件卡 #20、#21 =================
  // #20 條件：Ace 坐在某撲克桌、該桌在座 ≥ 5；#21：王總已收錄、段位 ≥ 3、有休閒桌以上
  function condTable(c) {
    const T = st().tables;
    if (c.guestSeated) {
      // #20：Ace 已經在盲注最高的那桌就不抽（選項 A「換到最高的桌」沒有意義）
      const top = topTable();
      const idx = T.map((t, i) => (i !== top && t.guests.some(g => g.typeId === c.guestSeated && g.phase === 'seated') && Sim.seatedOf(t).length >= (c.tableSeatedMin || 0)) ? i : -1).filter(i => i >= 0);
      if (!idx.length) return false;
      return idx[Math.floor(Math.random() * idx.length)];
    }
    return null;
  }
  // moveGuest：把那位客人移到盲注最高的桌（滿了就進那桌等位）
  function moveGuest(id, fromTi, patienceSec) {
    const s = st(), T = s.tables;
    const from = T[fromTi]; if (!from) return false;
    const g = from.guests.find(x => x.typeId === id); if (!g) return false;
    const to = topTable();
    if (to === fromTi) return false;
    from.guests.splice(from.guests.indexOf(g), 1);
    // 原桌停留恢復正常：之前被 Ace 扣的 ×0.8 補回來
    const sh = CONFIG_P4.guests.types.find(x => x.shark);
    const mult = sh ? sh.shark.othersStayMult : 0.8;
    from.guests.forEach(x => { if (x.sk) { x.stayLeft /= mult; x.sk = false; } });
    if (Sim.freeSeats(T[to]).length) Sim.seatAt(T[to], id);
    else s.waitlist.push({ typeId: id, table: to, notBefore: s.clubAgeSec, until: s.clubAgeSec + (patienceSec || 600) });
    return true;
  }
  // clearSeats：指定桌在座的非大戶客人全部起身離開（回到街上，不進等位）
  function clearSeats(ti) {
    const t = st().tables[ti]; if (!t) return 0;
    const list = t.guests.filter(g => g.kind !== 'whale' && g.typeId !== LEG().id && !g.friend && !g.suit);   // P13e 花色人物也不會被請走   // P11b 好友不會被請走
    list.forEach(g => Sim.leave(t, g, 'event'));
    return list.length;
  }

  const debug = {
    legend() { L().lastDay = null; return spawnLegend(); },
    group(id) { const ty = typeOf(id); return ty ? arriveGroup(st().tables[0], ty) : null; },
  };

  return { on, arriveGroup, pickCommon, rakeMultAt, bigPotMultAt, drinkMultAt, tick, legendReady, topTable, spawnLegend, condTable, moveGuest, clearSeats, realDay, debug };
})();
