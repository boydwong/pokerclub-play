// P8 壞牌彩池（Bad Beat Jackpot）的規則：提撥、累積、真的發牌判定、分配、紀錄、離線、存檔清洗
// 規格：docs/企劃/3_彩池餐飲荷官.md 第 21 節；數字全部在 CONFIG_P5.bbj（js/config.js）
// 判定：畫面開著時每一手都真的發牌（js/handeval.js），照企劃 21-2 的做法比到攤牌，機率就是真實組合的機率；
//       離線時沒有逐手發牌，照企劃 21-5 用「每分鐘手數 ÷ 對照表的手數」擲骰（對照表就是同樣做法模擬出來的）
// 會發出的 Bus 事件：bbjHit {rec, table, ti, offline}、bbjDrop {ti, amount}、bbjUnlock {}
const Jackpot = (() => {
  const C = () => CONFIG_P5.bbj;
  const on = () => typeof CONFIG_P5 !== 'undefined' && !!CONFIG_P5.enabled;
  const st = () => Game.S;
  const P = () => CONFIG_P5.proto;

  function newState() {
    return {
      unlocked: false,          // 解鎖過了（擁有第 4 張桌）
      pool: 0,                  // 目前彩池金額（客人的錢，不是店的收入）
      dropBB: C().defaultDropBB,// 每手提撥幾個大盲（0＝不辦）
      rule: C().defaultRule,    // 觸發門檻：AAATT／QUADS／QUAD8
      hits: 0,                  // 開出次數
      best: 0,                  // 最高一次金額
      hist: [],                 // 紀錄（新的在前，最多 histMax 筆）
      legends: [],              // 得過「壞牌傳奇」徽章的常客（客人種類 id；圖鑑卡上的裝飾）
      npcLegends: [],           // 得過「壞牌傳奇」徽章的街坊格（格 id，例 'office'；同一格的人共用）
      dealt: 0,                 // 累計真的發過幾手（統計用）
    };
  }
  const B = () => { const s = st(); if (!s.bbj) s.bbj = newState(); return s.bbj; };

  // ================= 解鎖、開關 =================
  function unlocked() {
    if (!on() || !st()) return false;
    const b = B();
    if (!b.unlocked && st().tables.length >= C().unlockAtTables) { b.unlocked = true; Bus.emit('bbjUnlock', {}); }
    return b.unlocked;
  }
  const running = () => unlocked() && B().dropBB > 0;   // 「不辦」＝不提撥、不判定、看板不吸客
  const ruleOf = () => C().rules[B().rule] || C().rules[C().defaultRule];
  const ruleChangeOk = () => Game.p4On() && st().fameTierLv >= C().ruleChangeFameLv;
  function topBB() {
    const id = st().tables.reduce((m, t) => Math.max(m, t.tierId), 1);
    return CONFIG.tiers[id - 1].bb;
  }

  // ================= 效果 =================
  // 看板吸客：全店來客 × (1 + 0.3 × min(1, 彩池 ÷ (店內最高大盲 × 參考倍數)))
  function attractMult() {
    if (!st() || !running()) return 1;
    return 1 + C().attractMax * Math.min(1, B().pool / (topBB() * ruleOf().attractRefBB));
  }
  // 提撥越多，客人籌碼輸得越快 → 坐得比較短
  function stayMult() {
    if (!st() || !running()) return 1;
    return Math.max(0.1, 1 - C().stayPenaltyPerBB * B().dropBB);
  }
  // 面板上的「平均」吸客（企劃 21-4 表：0.25 → 約 +4%、0.5 → 約 +8%、1 → 約 +16%）
  const avgAttractOf = drop => Math.round(drop * 16);

  // ================= 一手結束（js/sim.js 呼叫）=================
  let forced = null;   // 除錯／測試：下一手指定開出哪一組範例牌局（showcases 的索引）
  function onHand(t, ti, seated) {
    if (!running() || !seated.length) return null;
    const b = B();
    const drop = Game.tierOf(t).bb * b.dropBB;
    b.pool += drop;
    b.dealt++;
    Bus.emit('bbjDrop', { ti, amount: drop });
    const n = Math.min(9, seated.length);
    let hit = null;
    if (forced != null && n >= 2) {
      const sc = C().showcases[forced]; forced = null;
      // P9（P8 小修）：輸家、贏家挑不同種類的客人（兩位都是「上班族小陳」時分不出誰是誰）
      let wi = seated.findIndex((g, i) => i > 0 && (g.typeId || null) !== (seated[0].typeId || null));
      if (wi < 0) wi = 1;
      hit = { li: 0, wi, loser: sc.loser, winner: sc.winner, board: sc.board, loserHand: sc.loserHand, winnerHand: sc.winnerHand };
    } else {
      const d = HandEval.deal(n);
      const r = HandEval.badBeat(d.hands, d.board, b.rule);
      if (r) {
        const tx = a => a.map(HandEval.toText);
        hit = { li: r.loser, wi: r.winner, loser: tx(d.hands[r.loser]), winner: tx(d.hands[r.winner]), board: tx(d.board),
          loserHand: HandEval.handName(r.loserScore), winnerHand: HandEval.handName(r.winnerScore) };
      }
    }
    if (!hit) return null;
    pairFix(seated, hit, n);
    const L = seated[hit.li], W = seated[hit.wi];
    return doHit({ t, ti, n: seated.length, lType: L.typeId, wType: hit.wNoName ? null : W.typeId, lWhale: L.kind === 'whale', wWhale: !hit.wNoName && W.kind === 'whale',
      lGuest: L, wGuest: W, cards: hit, at: st().clubAgeSec, offline: false });
  }

  // ================= P13c 奧馬哈桌（企劃 88-2）：門檻跟著張數換；在座至少 4 人才會開；短牌桌不參加 =================
  const OM = () => CONFIG_LEFT.bbjOmaha;
  const omRuleKey = v => (CONFIG_LEFT.omaha.variants[v] || CONFIG_LEFT.omaha.variants[4]).bbjRule;
  const omRule = v => OM()[omRuleKey(v)];
  const omKind = v => 'plo' + v;
  let forcedO = false;   // 除錯／測試：奧馬哈下一手開出範例牌局
  function omHit(t, seated, v, hit) {
    pairFix(seated, hit, Math.min(HandEval.maxPlayers(v), seated.length));
    const L = seated[hit.li], W = seated[hit.wi];
    return doHit({ t: null, ti: t.id, xk: omKind(v), xr: omRuleKey(v), n: seated.length,
      lType: L.typeId, wType: hit.wNoName ? null : W.typeId, lWhale: L.kind === 'whale', wWhale: !hit.wNoName && W.kind === 'whale', lGuest: L, wGuest: W, cards: hit, at: st().clubAgeSec, offline: false, xt: t });
  }
  function onHandOmaha(t, seated, v) {
    if (!running() || !seated.length) return null;
    const b = B();
    const drop = Game.tierOf(t).bb * b.dropBB;
    b.pool += drop;
    b.dealt++;
    Bus.emit('bbjDrop', { ti: t.id, amount: drop });
    const n = Math.min(HandEval.maxPlayers(v), seated.length);
    if (n < OM().minSeated) { forcedO = false; return null; }   // 3 人不會開（企劃 88-2）
    let hit = null;
    if (forcedO) {
      forcedO = false;
      const sc = CONFIG_LEFT.omahaShowcases[v];
      let wi = seated.findIndex((g, i) => i > 0 && (g.typeId || null) !== (seated[0].typeId || null));
      if (wi < 0) wi = 1;
      hit = { li: 0, wi, loser: sc.loser, winner: sc.winner, board: sc.board, loserHand: sc.loserHand, winnerHand: sc.winnerHand };
    } else {
      const d = HandEval.deal(n, null, v);
      const r = HandEval.badBeatOmaha(d.hands, d.board, omRule(v).minQuadRank, { minSeated: OM().minSeated });
      if (r) {
        const tx = a => a.map(HandEval.toText);
        hit = { li: r.loser, wi: r.winner, loser: tx(d.hands[r.loser]), winner: tx(d.hands[r.winner]), board: tx(d.board),
          loserHand: HandEval.handName(r.loserScore), winnerHand: HandEval.handName(r.winnerScore) };
      }
    }
    return hit ? omHit(t, seated, v, hit) : null;
  }
  // 離線：照「每分鐘手數 ÷ 對照表手數」擲骰；開出時用範例牌局（CONFIG_LEFT.omahaShowcases）
  function offlineMinuteOmaha(t, n, hands, age, v) {
    if (!running() || !(hands > 0)) return;
    const b = B();
    b.pool += Game.tierOf(t).bb * b.dropBB * hands;
    if (n < OM().minSeated) return;
    const tbl = omRule(v).handsPerHit, ks = Object.keys(tbl).map(Number);
    const k = Math.max(Math.min(...ks), Math.min(Math.max(...ks), Math.round(n)));
    if (Math.random() >= hands / tbl[k]) return;
    const sc = CONFIG_LEFT.omahaShowcases[v];
    const pick = () => (Game.p4On() && typeof P4 !== 'undefined') ? (P4.pickType(t, { noWalker: true }) || {}).id || null : null;   // 離線紀錄不抽路人（企劃 98-2）
    const lType = pick();
    let wType = pick();
    for (let i = 0; i < 8 && wType && wType === lType; i++) wType = pick();   // 輸家贏家不要同一位（老闆 12/18）
    if (wType && wType === lType) wType = null;
    const date = offEndAge != null ? DeviceClock.now() - Math.max(0, offEndAge - age) * 1000 : DeviceClock.now();
    offHits.push(doHit({ t: null, ti: t.id, xk: omKind(v), xr: omRuleKey(v), n: k, lType, wType, cards: sc, at: age, offline: true, date, xt: t }));
  }

  const nameOf = (typeId, whale) => (typeId && Game.p4On() && typeof P4 !== 'undefined') ? P4.typeName(typeId) : (whale ? '大戶' : '散客');
  // 輸家、贏家顯示名字一樣時（舊存檔可能有兩位同一個圖鑑角色同桌；或兩位同身分路人）→ 贏家換成同桌名字不同的另一位（牌照舊，只換人）
  // 真的換不到：圖鑑角色的贏家改顯示「散客」（不能出現兩個「家管美玲」）；路人同身分（例：兩位上班族）可以接受
  function pairFix(seated, hit, n) {
    const nm = g => nameOf(g.typeId, g.kind === 'whale');
    const L = seated[hit.li], W = seated[hit.wi];
    if (!L || !W || nm(L) !== nm(W)) return;
    for (let j = 0; j < Math.min(n, seated.length); j++) if (j !== hit.li && nm(seated[j]) !== nm(L)) { hit.wi = j; return; }
    const isNamed = W.typeId && !(typeof Npc !== 'undefined' && Npc.noName(W.typeId));   // 路人同身分、兩位無名「大戶」可以接受
    if (isNamed) hit.wNoName = true;
  }

  // 分配金額：輸家／贏家／同桌／底金；同桌沒有其他人（只有 2 人）時，同桌那份留回彩池：
  //   table＝0、back＝留回去的那份、seed＝底金＋back（四份加起來仍是 100%）
  function splitOf(amount, others) {
    const sp = C().split, tbl = amount * sp.table;
    return others > 0
      ? { loser: amount * sp.loser, winner: amount * sp.winner, table: tbl, seed: amount * sp.seed, back: 0 }
      : { loser: amount * sp.loser, winner: amount * sp.winner, table: 0, seed: amount * sp.seed + tbl, back: tbl };
  }

  // ================= 「壞牌傳奇」徽章（只給輸家）=================
  // 常客記在 legends（客人種類 id）；路人記在 npcLegends（所屬的街坊格，情侶兩人都是 'couple'）
  // 無名大戶（anon:）、沒有種類的散客沒有圖鑑卡 → 回傳 null＝不給徽章（中獎視窗也不寫）
  function badgeSlot(typeId) {
    if (!typeId) return null;
    if (typeof Npc !== 'undefined' && Npc.isAnon(typeId)) return null;
    if (typeof Npc !== 'undefined' && Npc.isId(typeId)) { const cid = Npc.cellOf(typeId); return cid ? { list: 'npcLegends', id: cid } : null; }
    return typeof CONFIG_P4 !== 'undefined' && CONFIG_P4.guests.types.some(x => x.id === typeId) ? { list: 'legends', id: typeId } : null;
  }
  function giveBadge(b, typeId) {
    const g = badgeSlot(typeId);
    if (g && !b[g.list].includes(g.id)) b[g.list].push(g.id);
  }
  const hasNpcBadge = cid => { const b = st() && st().bbj; return !!(b && Array.isArray(b.npcLegends) && b.npcLegends.includes(cid)); };

  // 開出：分配、店的好處、圖鑑、紀錄
  function doHit(o) {
    const b = B(), H = C().onHit;
    const amount = b.pool;
    const others = Math.max(0, o.n - 2);
    const shares = splitOf(amount, others);
    b.pool = shares.seed;                           // 留 10% 當下一輪底金（同桌只有 2 人時再加上同桌那 15%）
    // 店的好處：熱度 +30、全城話題（來客 ×1.5，30 分鐘）；彩池是客人的錢，店的金幣不會增加
    if (Game.p4On() && typeof P4 !== 'undefined') P4.addHeat(H.heat, 'bbj'); else Game.addHeat(H.heat, 'bbj');
    Game.activeMods().push({ id: 'bbj' + Math.floor(o.at), kind: 'arrival', arrivalMult: H.arrivalMult, until: o.at + H.buzzMin * 60, table: null, src: 'bbj' });
    // 圖鑑：輸家、贏家各 +5 次見過；輸家得到「壞牌傳奇」徽章
    if (Game.p4On() && typeof P4 !== 'undefined') {
      if (o.lType) P4.seeType(o.lType, H.sightBonus, o.ti, o.lGuest || null);
      if (o.wType) P4.seeType(o.wType, H.sightBonus, o.ti, o.wGuest || null);
    }
    giveBadge(b, o.lType);   // 壞牌傳奇徽章只給輸家：常客記自己、路人記街坊格
    const c = o.cards;
    const rec = {
      at: o.at, date: o.date || DeviceClock.now(), table: o.t ? o.t.id : (o.tableId || 1), amount, others,
      each: others ? shares.table / others : 0, shares,
      loser: c.loser.slice(0, o.xk ? 6 : 2), winner: c.winner.slice(0, o.xk ? 6 : 2), board: c.board.slice(0, 5),
      loserHand: c.loserHand, winnerHand: c.winnerHand,
      lType: o.lType || null, wType: o.wType || null, lName: nameOf(o.lType, o.lWhale), wName: nameOf(o.wType, o.wWhale),
      offline: !!o.offline, rule: o.xr || b.rule,
    };
    if (o.xk) { rec.x = o.xk; rec.table = 0; if (o.xt && o.xt.id !== 'plo') rec.xt = o.xt.id; }   // P13c 奧馬哈桌：x＝'plo4'／'plo5'／'plo6'（table 0＝不是撲克桌編號）；P13h xt＝哪張奧馬哈桌（沒寫＝1 號）
    b.hist.unshift(rec);
    if (b.hist.length > P().histMax) b.hist.length = P().histMax;
    b.hits++;
    b.best = Math.max(b.best, amount);
    Bus.emit('bbjHit', { rec, table: o.t || o.xt || null, ti: o.ti, offline: !!o.offline });
    return rec;
  }

  // ================= 離線（js/sim.js 的離線計算，每張桌每分鐘呼叫）=================
  let offHits = [];
  // endAge：離線結算完時的俱樂部秒數（P9／P8 小修：紀錄日期用實際開出的時間，不是回來的時間）
  let offEndAge = null;
  function offlineStart(endAge) { offHits = []; offEndAge = endAge == null ? null : endAge; }
  // n：平均在打牌人數；hands：這一格（w 分鐘）這桌發了幾手；age：這一格的俱樂部秒數
  function offlineMinute(t, ti, n, hands, age) {
    if (!running() || !(hands > 0)) return;
    const b = B();
    b.pool += Game.tierOf(t).bb * b.dropBB * hands;
    if (n < Game.tierOf(t).minPlayers) return;
    const k = Math.max(4, Math.min(9, Math.round(n)));
    const p = hands / ruleOf().handsPerHit[k];
    if (Math.random() >= p) return;
    // 沒有真的牌：從範例牌局挑一組（門檻是四條類時只用四條的範例，企劃 21-6）
    const list = C().showcases.filter(sc => b.rule === 'AAATT' || sc.quads);
    const sc = list[Math.floor(Math.random() * list.length)];
    const pick = () => (Game.p4On() && typeof P4 !== 'undefined') ? (P4.pickType(t, { noWalker: true }) || {}).id || null : null;   // 離線紀錄不抽路人（企劃 98-2）
    const lType = pick();
    let wType = pick();
    for (let i = 0; i < 8 && wType && wType === lType; i++) wType = pick();   // 輸家贏家不要同一位（老闆 12/18）
    if (wType && wType === lType) wType = null;
    const date = offEndAge != null ? DeviceClock.now() - Math.max(0, offEndAge - age) * 1000 : DeviceClock.now();
    const rec = doHit({ t, ti, n: k, lType, wType, cards: sc, at: age, offline: true, date });
    offHits.push(rec);
  }
  // 離線結算完：這段時間開出幾次、金額最大的那次（只重播最大那次）
  function offlineSummary() {
    if (!offHits.length) return null;
    const best = offHits.reduce((a, r) => r.amount > a.amount ? r : a, offHits[0]);
    return { count: offHits.length, best };
  }

  // ================= 玩家設定 =================
  function setDrop(v) {
    v = Number(v);
    if (!C().dropOptionsBB.includes(v)) return false;
    B().dropBB = v;                                  // 改提撥不會清掉現有彩池
    return true;
  }
  function setRule(r) {
    if (!C().rules[r] || !ruleChangeOk()) return false;
    B().rule = r;
    return true;
  }

  // ================= 存檔清洗：舊存檔沒有 → 預設值；壞資料 → 合法值 =================
  const num = (v, def, lo, hi) => (typeof v === 'number' && Number.isFinite(v)) ? Math.min(hi == null ? Infinity : hi, Math.max(lo == null ? -Infinity : lo, v)) : def;
  const CARD = /^[2-9TJQKA][shdc]$/;
  const cards = (a, n) => Array.isArray(a) && a.length === n && a.every(x => typeof x === 'string' && CARD.test(x)) ? a.slice() : null;
  const XK = ['plo4', 'plo5', 'plo6'];   // P13c 奧馬哈紀錄的種類
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  function sanitizeRec(r) {
    if (!r || typeof r !== 'object') return null;
    const xk = XK.includes(r.x) ? r.x : null, h = xk ? Number(xk.slice(3)) : 2;
    const L = cards(r.loser, h), W = cards(r.winner, h), Bd = cards(r.board, 5);
    if (!L || !W || !Bd) return null;
    const amount = num(r.amount, 0, 0);
    const sp = C().split;
    const ids = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : [];
    const others = Math.round(num(r.others, 0, 0, 7));
    const tOk = id => ids.includes(id) || (typeof Npc !== 'undefined' && Npc.okId(id));   // 路人也收
    return {
      at: num(r.at, 0, 0), date: num(r.date, 0, 0), table: Math.round(num(r.table, 1, 1, CONFIG.table.maxTables)), amount, others,
      each: others ? amount * sp.table / others : 0,
      shares: splitOf(amount, others),
      loser: L, winner: W, board: Bd, loserHand: str(r.loserHand, 20), winnerHand: str(r.winnerHand, 20),
      lType: tOk(r.lType) ? r.lType : null, wType: tOk(r.wType) ? r.wType : null,
      lName: str(r.lName, 20) || '散客', wName: str(r.wName, 20) || '散客', offline: r.offline === true,
      rule: xk ? omRuleKey(h) : C().rules[r.rule] ? r.rule : C().defaultRule,
      ...(xk ? { x: xk, table: 0 } : {}), ...(xk && r.xt === 'plo2' ? { xt: r.xt } : {}),
    };
  }
  function sanitize(d, s) {
    const n = newState();
    const src = d && d.bbj && typeof d.bbj === 'object' ? d.bbj : null;
    if (src) {
      n.unlocked = src.unlocked === true;
      n.pool = num(src.pool, 0, 0, 1e18);
      n.dropBB = C().dropOptionsBB.includes(src.dropBB) ? src.dropBB : C().defaultDropBB;
      n.rule = C().rules[src.rule] ? src.rule : C().defaultRule;
      n.hits = Math.round(num(src.hits, 0, 0, 1e9));
      n.best = num(src.best, 0, 0, 1e18);
      n.hist = (Array.isArray(src.hist) ? src.hist : []).slice(0, P().histMax).map(sanitizeRec).filter(Boolean);
      const ids = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : [];
      n.legends = (Array.isArray(src.legends) ? src.legends : []).filter(x => ids.includes(x)).filter((x, i, a) => a.indexOf(x) === i);
      // 街坊格的徽章：只收 CONFIG_NPC 裡有的格 id
      if (typeof Npc !== 'undefined') {
        n.npcLegends = (Array.isArray(src.npcLegends) ? src.npcLegends : []).filter(x => typeof x === 'string' && !!Npc.cellCfg(x)).filter((x, i, a) => a.indexOf(x) === i);
        // 補發：舊版路人輸家沒拿到徽章 → 用還留著的中獎紀錄補（重複讀檔不會多給）
        n.hist.forEach(r => { if (Npc.isId(r.lType)) giveBadge(n, r.lType); });
      }
      n.dealt = Math.round(num(src.dealt, 0, 0, 1e15));
    }
    if (s.tables.length >= C().unlockAtTables) n.unlocked = true;   // 舊存檔已經有 4 張桌：直接解鎖
    s.bbj = n;
  }

  const debug = {
    forceOmaha() { forcedO = true; },
    forceNext(i) { forced = Math.max(0, Math.min(C().showcases.length - 1, i || 0)); },
    get forced() { return forced; },
  };

  return {
    newState, unlocked, running, ruleOf, ruleChangeOk, topBB, attractMult, stayMult, avgAttractOf,
    onHand, onHandOmaha, offlineMinuteOmaha, omRule, omRuleKey, doHit, pairFix, offlineStart, offlineMinute, offlineSummary, setDrop, setRule, sanitize, sanitizeRec, nameOf, badgeSlot, hasNpcBadge, debug,
    get S() { return B(); }, on,
  };
})();
