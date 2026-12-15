// P11b 好友來店打牌的規則（企劃 docs/企劃/6_互動玩法.md 第 48、50 節；數字在 CONFIG_SOCIAL.friendVisit／visitProto）
// 畫面在 js/friendvisitui.js。這是「你的店自己演出來的」：完全本機產生，不寫任何雲端資料（只讀好友清單＋公開資料）。
// 存檔：
//   S.friendVisit = { day（Social.dayKey）, count 今天來了幾次, lastAt 上次來店（毫秒）, visitedToday[] 今天來過的好友 uid,
//                     firstDone 第一次來店已經發生過, acc 畫面開著累計了幾秒（滿 10 分鐘擲一次骰）}
//   S.friendCache = { at（毫秒）, by（這份快取是哪個帳號讀的）, list:[{ uid, id8, ownerName, clubName, av, tierLv }] }｜null
//     list 只放「互加」的好友；最多 30 分鐘重讀一次；讀取失敗就繼續用舊的；從沒讀成功過＝null＝好友不會來
// 好友化身是一種特殊客人：{ friend:true, uid, id8, ownerName, av }，走一般客人的坐下／打牌／離開流程，
//   不存檔（Game.toSave 會濾掉，讀檔也會丟掉）；不算圖鑑、不冒小心願、事件卡不挑他、不會被事件卡請走（見 DECISIONS P11b）
// 會發出的 Bus 事件：friendVisit { ti, names:[...], n }
const FriendVisit = (() => {
  const C = () => CONFIG_SOCIAL.friendVisit;
  const P = () => CONFIG_SOCIAL.visitProto;
  const st = () => Game.S;
  const on = () => typeof CONFIG_SOCIAL !== 'undefined' && !!CONFIG_SOCIAL.enabled && !!CONFIG_SOCIAL.friendVisit;
  const unlocked = () => on() && !!st() && st().tables.length >= C().unlockTables;
  const bound = () => typeof Social !== 'undefined' && Social.bound();
  const myUid = () => (bound() ? Cloud.user.uid : null);
  let ver = 0;
  const bump = () => { ver++; };
  const rand = (a, b) => a + Math.random() * (b - a);

  // ================= 存檔 =================
  function fresh() { return { day: null, count: 0, lastAt: 0, visitedToday: [], firstDone: false, acc: 0 }; }
  const V = () => { const s = st(); if (!s.friendVisit || typeof s.friendVisit !== 'object') s.friendVisit = fresh(); return s.friendVisit; };
  function ensureDay() {
    const v = V(), d = Social.dayKey();
    if (v.day === d) return false;
    v.day = d; v.count = 0; v.visitedToday = [];
    bump();
    return true;
  }

  // ---- 讀檔清洗 ----
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const uidOk = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  // 別人輸入的字：去掉控制字元、限制長度（顯示一律用 textContent）
  const txt = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, '').trim().slice(0, n) : '';
  function cleanEntry(e) {
    if (!e || typeof e !== 'object' || !uidOk(e.uid)) return null;
    const avOk = typeof e.av === 'string' && typeof Avatar !== 'undefined' && !!Avatar.parse(e.av);
    return {
      uid: e.uid,
      id8: typeof e.id8 === 'string' && /^[0-9]{8}$/.test(e.id8) ? e.id8 : '',
      ownerName: txt(e.ownerName, 24),
      clubName: txt(e.clubName, 40),
      av: avOk ? e.av : null,
      tierLv: Number.isInteger(e.tierLv) ? Math.max(1, Math.min(10, e.tierLv)) : 1,
    };
  }
  function sanitize(d, s) {
    const x = d && d.friendVisit && typeof d.friendVisit === 'object' ? d.friendVisit : {};
    const uniq = a => [...new Set((Array.isArray(a) ? a : []).filter(uidOk))].slice(0, P().maxCacheList);
    s.friendVisit = {
      day: typeof x.day === 'string' && DAY_RE.test(x.day) ? x.day : null,
      count: Math.round(num(x.count, 0, 0, 999)),
      lastAt: num(x.lastAt, 0, 0),
      visitedToday: uniq(x.visitedToday),
      firstDone: x.firstDone === true,
      acc: num(x.acc, 0, 0, C().rollEverySec),
    };
    const c = d && d.friendCache;
    if (c && typeof c === 'object' && Array.isArray(c.list) && uidOk(c.by) && typeof c.at === 'number' && Number.isFinite(c.at) && c.at > 0) {
      const seen = new Set();
      const list = c.list.map(cleanEntry).filter(e => e && !seen.has(e.uid) && seen.add(e.uid)).slice(0, P().maxCacheList);
      // 時間在未來（存檔被改過／裝置時間亂跳）→ 當作很舊，下次會重讀
      s.friendCache = { at: c.at > Date.now() + 60000 ? 1 : c.at, by: c.by, list };
    } else s.friendCache = null;
  }

  // ================= 好友快取（讀好友清單；只留互加的）=================
  // 只用這個帳號自己讀到的快取（換帳號後舊帳號的好友不會來）
  function friends() {
    const c = st() && st().friendCache, uid = myUid();
    if (!c || !uid || c.by !== uid) return [];
    return c.list;
  }
  let absorbedAt = 0, lastTry = 0;
  // Social 讀到新的好友清單 → 存成快取（好友頁打開時讀到的也算）
  function absorb() {
    const F = Social.friends, uid = myUid();
    if (!uid || !F.list || F.loading || !F.at || F.at === absorbedAt) return false;
    absorbedAt = F.at;
    const list = F.list.filter(f => f.mutual).slice(0, P().maxCacheList)
      .map(f => cleanEntry({ uid: f.uid, id8: f.id, ownerName: f.missing ? '' : f.ownerName, clubName: f.missing ? '' : f.name, av: f.av, tierLv: f.tierLv })).filter(Boolean);
    st().friendCache = { at: F.at, by: uid, list };
    bump();
    return true;
  }
  // 快取超過 30 分鐘（或沒有、或是別的帳號的）→ 重讀；失敗就繼續用舊的，30 分鐘內不再試
  function refresh() {
    if (!on() || !bound() || typeof Sync === 'undefined' || !Sync.reconciled) return;
    absorb();
    const c = st().friendCache, uid = myUid(), ms = C().cacheMin * 60000;
    const stale = !c || c.by !== uid || Date.now() - c.at >= ms;
    if (!stale || Social.friends.loading) return;
    if (lastTry && Date.now() - lastTry < ms) return;
    lastTry = Date.now();
    Social.loadFriends(true).then(absorb, () => {});   // 我們自己已經 30 分鐘才讀一次，所以這裡強制讀（不吃 Social 的 10 分鐘快取）
  }

  // ================= 挑人、挑桌 =================
  // 最近 7 天互助過我的好友（收件匣處理過的文件 ID：{day}_{from}_{type}_{n}，見 js/help.js）
  const dnum = k => Math.round(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 86400000);
  function recentHelpers() {
    const out = new Set(), h = st().social;
    if (!h || !Array.isArray(h.done) || typeof Help === 'undefined') return out;
    const today = dnum(Help.dayOf());
    h.done.forEach(id => {
      const m = /^(\d{4}-\d{2}-\d{2})_(.+)_(intro|lend|like)_\d+$/.exec(id);
      if (!m) return;
      const ago = today - dnum(m[1]);
      if (ago >= 0 && ago < C().recentHelperDays) out.add(m[2]);
    });
    return out;
  }
  function weightOf(f, helpers) {
    let w = 1;
    if (V().visitedToday.includes(f.uid)) w *= C().weightVisitedToday;
    if (helpers.has(f.uid)) w *= C().weightRecentHelper;
    return w;
  }
  // 人數：1 位 70%、2 位 25%、3 位 5%（不超過互加好友數）
  function partySize(max) {
    let r = Math.random(), n = 1;
    for (const [k, p] of C().partySize) { n = k; if (r < p) break; r -= p; }
    return Math.max(1, Math.min(n, max));
  }
  // 依權重抽 n 位（不重複）
  function pickParty(list, n) {
    const pool = list.slice(), helpers = recentHelpers(), out = [];
    while (out.length < n && pool.length) {
      const ws = pool.map(f => weightOf(f, helpers));
      let r = Math.random() * ws.reduce((a, b) => a + b, 0), i = pool.length - 1;
      for (let k = 0; k < pool.length; k++) { r -= ws[k]; if (r < 0) { i = k; break; } }
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }
  // 選桌：空位 ≥ 人數的撲克桌，優先在座（含走過來的）最多的；沒有 → -1（這次取消，不排隊、不搶位）
  function pickTable(n) {
    const T = st().tables;
    const ok = T.map((t, i) => (Sim.freeSeats(t).length >= n ? i : -1)).filter(i => i >= 0);
    if (!ok.length) return -1;
    const best = Math.max(...ok.map(i => T[i].guests.length));
    const top = ok.filter(i => T[i].guests.length === best);
    return top[Math.floor(Math.random() * top.length)];
  }
  const nameOf = f => (f && f.ownerName) || C().noFriendNameFmt.replace('{last4}', f && f.id8 ? f.id8.slice(-4) : '????');

  // ================= 來店 =================
  // 一般散客：買入 ×1、沒有底池加成、沒有特殊效果；停留固定 90～150 遊戲分鐘；進門熱度 +1（每一位）
  function arrive(party, ti) {
    const t = st().tables[ti];
    party.forEach((f, k) => {
      const g = Sim.seatAt(t, undefined, { friend: f, name: nameOf(f) });
      g.stayLeft = rand(C().stayGameMin[0], C().stayGameMin[1]) / CONFIG.time.gameMinutesPerRealSec * 60;
      g.st0 = g.stayLeft;
      g.fw = k * P().walkGapSec;   // 一位一位進門（Sim.step 的 walkIn 先等這麼久）
      if (C().heatOnArrive && Game.heatVisible()) Game.addHeat(C().heatOnArrive, 'friend');
    });
  }
  // list：可以來的好友；回傳 'ok'｜'noseat'
  function visit(list) {
    const v = V();
    const n = partySize(list.length);
    const ti = pickTable(n);
    if (ti < 0) return 'noseat';
    const party = pickParty(list, n);
    arrive(party, ti);
    v.count++; v.lastAt = Date.now(); v.firstDone = true;
    party.forEach(f => { if (uidOk(f.uid) && !v.visitedToday.includes(f.uid)) v.visitedToday.push(f.uid); });
    if (v.visitedToday.length > P().maxCacheList) v.visitedToday = v.visitedToday.slice(-P().maxCacheList);
    if (typeof Help !== 'undefined') Help.S().stats.visits++;   // P11a 解鎖「好友來店 5 次」讀這個
    bump();
    Bus.emit('friendVisit', { ti, names: party.map(nameOf), n: party.length });
    Game.save();
    return 'ok';
  }
  // 擲一次骰：回傳 'ok'｜'off'｜'locked'｜'nobind'｜'nofriend'｜'cap'｜'miss'｜'noseat'
  function roll() {
    if (!on()) return 'off';
    if (!unlocked()) return 'locked';
    if (!bound()) return 'nobind';
    ensureDay();
    const list = friends();
    if (!list.length) return 'nofriend';
    if (V().count >= C().maxPerDay) return 'cap';
    const guaranteed = C().firstGuaranteed && !V().firstDone;   // 第一次有互加好友後，下一次擲骰保證成功
    if (!guaranteed && Math.random() >= C().chance) return 'miss';
    return visit(list);
  }

  // ================= 每幀（js/friendvisitui.js 呼叫；只有畫面開著時主迴圈才跑）=================
  let chk = 1e9;
  function tick(dtMs) {
    if (!on() || !st()) return;
    chk += dtMs;
    if (chk >= 1000) { chk = 0; refresh(); if (ensureDay()) Game.save(); }
    const v = V();
    v.acc = Math.min(C().rollEverySec, v.acc + dtMs / 1000);
    if (v.acc < C().rollEverySec) return;
    // 正在參觀別人的店：先不擲（回來再擲）
    if (typeof SocialUI !== 'undefined' && SocialUI.visiting) return;
    v.acc = 0;
    roll();
  }

  // 好友頁「今天來過你店裡：小明、阿嘉」
  function visitedNames() {
    if (!on() || !st()) return [];
    ensureDay();
    const L = friends();
    return V().visitedToday.map(uid => L.find(f => f.uid === uid)).filter(Boolean).map(nameOf);
  }

  // ================= 除錯（?debug=1 面板、測試用）=================
  const debug = {
    // 好友來店（立刻）：不擲骰、不看每日上限；沒有互加好友時用示範好友
    now() {
      if (!on()) return 'off';
      ensureDay();
      let list = friends();
      if (!list.length) list = P().demoFriends.map(cleanEntry).filter(Boolean);
      return visit(list);
    },
    roll, absorb, refresh, recentHelpers, pickTable, partySize, pickParty, weightOf,
    resetTry() { lastTry = 0; absorbedAt = 0; },
  };

  return {
    on, unlocked, fresh, sanitize, ensureDay, V, friends, refresh, absorb, roll, visit, tick, nameOf, visitedNames, cleanEntry, debug,
    get ver() { return ver; },
  };
})();
