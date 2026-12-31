// 今晚主桌接進遊戲（企劃 21 第 183-4、187、190～192 節）：存檔 S.mt、場次、加成、開打到收下的每一步
// 規則在 js/maintable.js（只算不存），三個畫面在 js/maintableui.js，地圖入口、小條、面板在 js/mtentry.js
// 三個原則：
//   1. 總開關 CONFIG_MAINTABLE.enabled 關著 → 不抽客人、不建立 S.mt、收入一塊錢不變
//      存檔裡本來就有 mt（開過又關掉）＝收攤模式（194-4）：加成照樣用到完，剩下的場次、打到一半的那場一次結清（closeUp），筆記和紀錄留著
//   2. 每一步都「先存檔成功，才算數」：存不成就整個退回原樣（commit）
//   3. 時間只認伺服器時間（Cloud.serverEstimate）；還沒拿到就什麼都不補、不開打。加成照模擬跑過的秒數扣，不看時鐘
const MtGame = (() => {
  const MT = MainTable, C = () => CONFIG_MAINTABLE, T = () => C().text;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const st = () => (typeof Game !== 'undefined' ? Game.S : null);
  const D = () => { const s = st(); return s && isObj(s.mt) ? s.mt : null; };   // 這份存檔的主桌資料；沒有＝null
  // 只有自己電腦（?debug=1）能用網址換：mt=1 先打開、mt=0 先關掉
  const force = Gate.isDev() && /[?&]debug=1\b/.test(location.search) ? (/[?&]mt=([01])\b/.exec(location.search) || [])[1] : undefined;
  const on = () => (force != null ? force === '1' : C().enabled === true);
  const unlocked = () => !!st() && (st().fameTierLv || 1) >= C().unlockFameLv;
  const rand32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

  // ================= 時間 =================
  const now = () => { const t = typeof Cloud !== 'undefined' ? Cloud.serverEstimate() : null; return isNum(t) ? t : null; };
  // 跟雲端比對完、離開那段也結算好了。還沒好就收下的話，新拿到的加成會被算進「剛才離開的那段時間」，一下子用掉
  const ready = () => typeof Sync !== 'undefined' && Sync.reconciled && !Sync.settling;
  // 再加上拿到伺服器時間，才能抽客人和開打（收下不用時間，只要 ready）
  const online = () => now() != null && ready();

  // ================= 存檔欄位（企劃 191）=================
  // ch 剩幾場、at 上次補場的伺服器時間（收攤結清過＝null）、o 開放那一刻的 S.onSec（教學、方針的先後用）、seg 排隊的加成 [{ s 星數, left 剩幾秒 }]、cur 這一場、last 上一場坐的 6 位、lg／lm 上一場的目標／狀況、
  // k 抽客人的底數、duo 發現的筆記、n 打過幾場、best 最高星、sc 1～5 星各幾場、d0／d1／days 第一次、最近一次、打過幾天
  // cur＝{ g 目標, n 9 位客人, w 心願, sd 抽客人的種子, p 坐下的 6 位（照座位，不可以排序）, ds 發牌的種子, m 臨場選了哪個 }；資料壞掉的這一場＝{ bad: 1 }，等著作廢
  const fresh = t => ({ ch: C().chargeMax, at: t, o: Math.floor(st().onSec || 0), seg: [], cur: null, last: [], lg: null, lm: null, k: rand32(), duo: [], n: 0, best: 0, sc: C().stars.map(() => 0), d0: null, d1: null, days: 0 });
  const duoKeys = () => C().duos.map(d => d.join('+'));
  const cleanDuo = v => { const all = duoKeys(); return (Array.isArray(v) ? v : []).filter((x, i, a) => all.includes(x) && a.indexOf(x) === i); };
  const count = (v, max) => (isNum(v) ? Math.max(0, Math.min(max == null ? 1e6 : max, Math.floor(v))) : 0);
  // 加成：好的留、壞的丟，順序不變。剩餘時間壞掉不補滿
  function cleanSeg(v) {
    const max = C().segHours * 3600;
    return (Array.isArray(v) ? v : []).filter(x => isObj(x) && Number.isInteger(x.s) && MT.starInfo(x.s) && MT.starInfo(x.s).rate > 0 && isNum(x.left) && x.left > 0)
      .map(x => ({ s: x.s, left: Math.min(max, x.left) })).slice(0, C().segMax);
  }
  // 這一場：還沒開打的壞了就丟掉重抽；開打過的壞了＝{ bad: 1 }（退場次要等伺服器時間，見 settleBad）
  function cleanCur(e) {
    if (!isObj(e)) return null;
    if (e.bad === 1) return { bad: 1 };
    const c = C(), same = (v, n) => Array.isArray(v) && v.length === n && MT.cleanIds(v).length === n;
    const played = e.p != null || e.ds != null;
    const good = !!MT.goalOf(e.g) && same(e.n, c.guests) && same(e.w, 4) && e.w.every(id => e.n.includes(id)) && MT.validDs(e.sd);
    if (!played) return good ? { g: e.g, n: e.n.slice(), w: e.w.slice(), sd: e.sd, p: null, ds: null, m: null } : null;
    if (!good || !MT.validPicks(e, e.p) || !MT.validDs(e.ds)) return { bad: 1 };
    return { g: e.g, n: e.n.slice(), w: e.w.slice(), sd: e.sd, p: e.p.slice(), ds: e.ds, m: MT.goalOf(e.m) ? e.m : null };
  }
  function clean(x) {
    const c = C(), day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    return {
      ch: count(x.ch, c.chargeMax), at: isNum(x.at) && x.at > 0 ? x.at : null, o: count(x.o, 1e12), seg: cleanSeg(x.seg), cur: cleanCur(x.cur),
      last: MT.cleanIds(x.last).slice(0, c.seats), lg: MT.goalOf(x.lg) ? x.lg : null, lm: MT.momentOf(x.lm) ? x.lm : null,
      k: MT.validDs(x.k) ? x.k : rand32(), duo: cleanDuo(x.duo),
      n: count(x.n), best: count(x.best, c.stars.length), sc: c.stars.map((_, i) => count(Array.isArray(x.sc) ? x.sc[i] : 0)),
      d0: day(x.d0), d1: day(x.d1), days: count(x.days),
    };
  }
  // 讀檔（state.js sanitize 呼叫）。舊存檔沒有 mt → 不加；第一次開放時才由 tick 建立、給滿場次
  function sanitize(d, s) { if (d && isObj(d.mt)) s.mt = clean(d.mt); }

  // 改存檔的唯一入口：fn 改完馬上存，存不成（空間滿、別的分頁在玩、fn 回 false）就全部退回，回 false
  function commit(fn, quiet) {
    const s = st(), old = JSON.stringify(s.mt === undefined ? null : s.mt), coins = s.coins, life = s.lifetimeEarned;
    let ok = false;
    try { ok = fn(s.mt) !== false && Game.save() === true; }
    finally { if (!ok) { s.mt = JSON.parse(old); if (s.mt === null) delete s.mt; s.coins = coins; s.lifetimeEarned = life; } }
    if (ok && !quiet) Bus.emit('mtSave', {});      // 馬上傳上雲端（js/sync.js）
    return ok;
  }

  // ================= 場次、入口寫什麼 =================
  const charges = () => { const m = D(), t = now(); return !m ? 0 : t == null ? count(m.ch, C().chargeMax) : MT.recharge(m, t).ch; };
  const opened = () => { const m = D(); return !!(m && m.cur && m.cur.p); };
  // { k: resume 繼續／offline 等連線／full 排滿了／ready 可以開／wait 等下一場, n 剩幾場, ms 還要多久 }（先後照 183-4）
  function status() {
    const m = D();
    if (opened()) return { k: 'resume', n: charges() };
    if (!m || !online()) return { k: 'offline', n: charges() };
    if (MT.segFull(m.seg)) return { k: 'full', n: charges() };
    const n = charges();
    return n > 0 ? { k: 'ready', n } : { k: 'wait', n, ms: MT.nextIn(m, now()) };
  }
  // 每幀：第一次開放時建立資料；補場時間壞掉或在未來就從現在開始算（不然永遠補不到）
  function tick() {
    const s = st();
    if (!on() || !s || !unlocked() || !online()) return;
    const t = now();
    if (!isObj(s.mt)) s.mt = fresh(t);
    if (!isNum(s.mt.at) || s.mt.at > t) s.mt.at = t;
  }

  // ================= 剛開放時的先後（190-1）=================
  const G = () => C().guide;
  const age = () => { const m = D(), a = m ? (st().onSec || 0) - m.o : 0; return a >= 0 ? a : Infinity; };   // 開放後畫面開著幾秒
  let firstDone = null;   // 第一場收下時的 S.onSec（只記在這次開著的時候；重新整理後就不用再等）
  // 第一次的方針視窗要不要再等一下（js/p10ui.js）：等第一場收下後 60 秒；最多等到開放後 5 分鐘
  function holdPolicy() {
    const m = on() && unlocked() ? D() : null;
    if (!m || st().flags.policyIntro || age() >= G().policyMaxSec) return false;
    return m.n === 0 || (firstDone != null && (st().onSec || 0) - firstDone < G().policyAfterSec);
  }
  // 現在該出哪一則地圖提示：'open' 去挑人（一場都還沒開打）、'buf' 看左上角小條（剛打完第一場而且拿到加成）、''＝沒有
  function guide() {
    const m = on() && unlocked() ? D() : null;
    if (!m || !online()) return '';
    if (m.n === 0) return !opened() && status().k === 'ready' && age() >= G().hintSec ? 'open' : '';
    return m.n === 1 && m.seg.length ? 'buf' : '';
  }

  // ================= 一場：抽客人 → 開打 → 臨場 → 收下 =================
  // 準備好選人畫面要的這一場：客人一抽好就存，關掉再開還是同一組
  function deal() {
    const m = D();
    if (m && m.cur) return !m.cur.bad;
    if (!m || status().k !== 'ready') return false;
    const e = MT.draw({ sd: MT.seedOf(m.k, m.n), fameLv: st().fameTierLv || 1, last: m.last, lastGoal: m.lg, first: m.n === 0 });
    return !!e && commit(x => { x.cur = { g: e.g, n: e.n, w: e.w, sd: e.sd, p: null, ds: null, m: null }; }, true);
  }
  // 遊戲的一天（早上 5 點換日），用伺服器時間；沒連上就用模擬跑到的伺服器時間
  function today() { const t = now() != null ? now() : st().simServerTime; return isNum(t) ? Cloud.twDay(t) : null; }
  let after = null;   // 剛收下那場的結果（入口拿去寫小提示）
  // 一場打完要記的：小費、加成、筆記、紀錄（收下、收攤時共用）
  function record(d, e, r, day) {
    Game.earn(Price.of(r.tipU));
    d.seg = MT.addSeg(d.seg, r.star);
    d.duo = cleanDuo(d.duo.concat(r.newDuo));
    d.n++; d.best = Math.max(d.best, r.star); d.sc[r.star - 1]++;
    if (day) { if (d.d1 !== day) d.days++; d.d0 = d.d0 || day; d.d1 = day; }
    d.last = e.p.slice(); d.lg = e.g; d.lm = r.mo.id; d.cur = null;
  }
  // 給 js/maintableui.js 的主人（接口說明在那支檔案開頭）
  const host = {
    draft: null,
    get ses() { const m = D(); return m && m.cur && !m.cur.bad ? m.cur : null; },
    get known() { return D().duo; },
    get last() { return D().lm; },
    get fameLv() { return st().fameTierLv || 1; },
    get seg() { return D().seg.length; },
    get first() { return D().n === 0; },
    blocked: () => (online() ? '' : T().pick.wait),      // 現在不能開打的原因（沒事＝空字串）
    blockedEnd: () => (ready() ? '' : T().pick.wait),    // 現在不能收下的原因
    // 開打：這時才產生發牌的種子，和 6 位、扣場次一次存好
    start(p) {
      const m = D(), e = host.ses;
      if (!e || e.p || !online() || MT.segFull(m.seg) || !MT.validPicks(e, p)) return false;
      const x = MT.spend(m, now());
      return !!x && commit(d => { d.ch = x.ch; d.at = x.at; d.cur.p = p.slice(); d.cur.ds = rand32(); });
    },
    choose(g) {
      const e = host.ses;
      if (!e || !e.p || e.m || !MT.goalOf(g)) return false;
      return commit(d => { d.cur.m = g; });
    },
    // 收下：小費、加成、筆記、紀錄一次做完（結果自己重算，不看畫面傳來的）
    finish() {
      const m = D(), e = ready() ? host.ses : null, r = e && e.p && e.m ? MT.settle(e, e.p, e.m, m.duo, m.lm) : null;
      if (!r) return false;
      const day = today(), tip = Price.of(r.tipU), ok = commit(d => record(d, e, r, day));
      if (ok) {
        host.draft = null; after = { star: r.star, rate: r.rate, seg: D().seg.length, n: charges(), tip };
        if (D().n === 1) firstDone = st().onSec || 0;
      }
      return ok;
    },
  };
  // 收攤（194-4）：總開關關掉後第一次打開，手上還沒用完的一次結清，跟清掉的動作一起存，只做一次（at＝null 就是結清過了）
  //   已經開打的那場照原本的星數給（還沒選臨場的，當作選了對味的那個）；剩下的場次、壞掉作廢的那場，每場換 6U；選到一半的算沒打
  //   加成不動，照樣用到完；場數、筆記都留著。回傳 { tip 給了多少 }；不用做、還不能做、沒存成 → null
  function closeUp() {
    const m = D();
    if (on() || !m || (m.at == null && !m.ch && !m.cur) || !online()) return null;
    const e = m.cur, x = m.at == null ? m : MT.recharge(m, now()), r = e && e.p ? MT.settle(e, e.p, e.m || e.g, m.duo, m.lm) : null;
    const tip = Price.of(C().closeTipU) * (x.ch + (e && e.bad ? 1 : 0)), all = tip + (r ? Price.of(r.tipU) : 0), day = today();
    return commit(d => { if (r) record(d, e, r, day); if (tip) Game.earn(tip); d.ch = 0; d.at = null; d.cur = null; }) ? { tip: all } : null;
  }
  // 開打過卻壞掉的那場：退 1 場；場次已經滿了就改給小費。跟 cur＝null 一起存，只做一次。回傳 { tip }（0＝退場次）；還不能做、沒存成 → null
  function settleBad() {
    const m = D();
    if (!on() || !m || !m.cur || !m.cur.bad || !online()) return null;
    const x = MT.recharge(m, now()), tip = x.ch >= C().chargeMax ? Price.of(C().closeTipU) : 0;
    return commit(d => { d.at = x.at; d.ch = tip ? x.ch : x.ch + 1; if (tip) Game.earn(tip); d.cur = null; }) ? { tip } : null;
  }
  const markBad = () => { const m = D(); if (m && m.cur) m.cur = { bad: 1 }; };

  // ================= 加成（187-2、187-4）：撲克桌抽水、娛樂桌收入 =================
  // Sim.step 每一步、離線每一分鐘先呼叫 begin(這次幾秒)：扣掉營業時間，算出這段時間的倍率；沒有加成＝1
  // 好口碑（js/repute.js，還沒有這支＝1）：線上看現在的倍率；離線看那一分鐘的（age＝那一分鐘從俱樂部第幾秒開始）
  const repute = (age, sec) => (typeof Repute === 'undefined' ? 1 : age == null ? Repute.mult() : Repute.multAt(age, sec));
  let nowMult = 1;
  function begin(sec, age) {
    const m = D();   // 收攤模式下，還沒用完的加成照樣生效
    if (!m || !m.seg.length) return (nowMult = 1);
    let rate = MT.rateOf(m.seg);
    if (sec > 0) { const u = MT.useSeg(m.seg, sec); m.seg = u.seg; rate = u.rate; }
    const p = 1 + (typeof Policy !== 'undefined' ? Policy.estNow() : 0);   // 今天的方針（約多幾成）；它自己的效果已經算在收入裡，這裡只用來看總上限
    // 好口碑和主桌是相加（合計最多 +30%），再乘方針最多 ×1.5。方針、好口碑在別的地方各乘過一次了，所以除掉它們，剩下的才是主桌要多乘的
    const rp = repute(age, sec);
    return (nowMult = Math.max(1, MT.totalMult(rate, rp - 1, p) / p / rp));
  }
  // 離線一段：off 收集「真的多算的錢」和用到哪幾種星。沒有加成 → null
  const offBegin = () => (D() && D().seg.length ? { gain: 0, stars: [] } : null);
  function offMinute(off, sec, age) {
    if (!off) return 1;
    D().seg.forEach((x, i, a) => { if ((i === 0 || a.slice(0, i).reduce((t, y) => t + y.left, 0) < sec) && !off.stars.includes(x.s)) off.stars.push(x.s); });
    return begin(sec, age);
  }
  const offEnd = off => { nowMult = 1; return off && off.gain > 0 ? { mt: { gain: off.gain, stars: off.stars } } : {}; };

  // ================= 整份存檔要換掉之前（js/sync.js、js/main.js）=================
  const SWAP = 'pokerclub_mt_swap';
  // other：換成另一台裝置的進度 → 重新整理後要說一聲
  function beforeSwap(other) {
    if (typeof MainTableUI === 'undefined' || !MainTableUI.isOpen) return;
    MainTableUI.close();
    if (other && on()) { try { sessionStorage.setItem(SWAP, '1'); } catch (e) { /* 不能記就不提示 */ } }
  }
  function takeSwap() { try { const v = sessionStorage.getItem(SWAP); if (v) sessionStorage.removeItem(SWAP); return !!v; } catch (e) { return false; } }

  return {
    on, unlocked, online, now, sanitize, clean, cleanDuo, tick, status, charges, opened, deal, host, settleBad, markBad, closeUp, guide, holdPolicy, age,
    begin, offBegin, offMinute, offEnd, beforeSwap, takeSwap,
    get mult() { return nowMult; },
    get S() { return D(); },
    takeAfter: () => { const a = after; after = null; return a; },
    // 除錯面板、測試用
    debug: {
      fill() { const m = D(); if (m) { m.ch = C().chargeMax; m.at = now() || m.at; } return !!m; },
      seg(star) { const m = D(); if (m) m.seg = MT.addSeg(m.seg, star); return !!m; },
    },
  };
})();
