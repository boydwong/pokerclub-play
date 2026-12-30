// P12a 踢館：自己這間店的防守（保全「石頭」、王牌荷官）、存檔 S.raid 與清洗、公開資料欄位
// 規格：docs/企劃/7_踢館.md 第 56～58、63 節；計算一律呼叫 js/raid.js（純函式），這裡只負責「讀存檔、改存檔」
// 派遣、收件匣、紀錄、稱號是 P12b／P12c（存檔欄位先清洗好）
// 存檔 S.raid（企劃 63）：
//   { guardLv, guardNick, ace, style, day, used, hit[], rvUsed[], shieldUntil, done[], drop[], log[], out[], week{w,rw,rb}, titles{w,king,guard,kv,gv,seen} }
const RaidGame = (() => {
  const C = () => CONFIG_RAID;
  const st = () => Game.S;
  const on = () => typeof CONFIG_RAID !== 'undefined' && !!CONFIG_RAID.enabled && typeof Raid !== 'undefined';
  const R = () => st().raid;
  const P = () => C().proto;
  const now = () => Date.now();
  let ver = 0;   // 畫面用：防守相關資料變了 +1
  const bump = () => { ver++; };

  // ================= 新遊戲 =================
  function fresh() {
    return {
      guardLv: 0,            // 保全等級 0～7（P12；0＝還沒請）
      guardNick: null,       // 保全改名（P12a 還沒有改名畫面，先留欄位）
      ace: null,             // 王牌荷官名冊 id（要在 S.dealers 裡）
      style: 'bac',          // 上次選的遊戲畫面（P12b）
      day: null, used: 0, hit: [],   // 今天日期、今天派了幾次、今天踢過的 uid（P12b）
      rvUsed: [],            // 已經復仇過的原文件 ID（P12b）
      shieldUntil: 0,        // 自己被保護到幾點（毫秒；只顯示用，P12b 寫）
      done: [],              // 處理過的收件匣文件 ID（P12b）
      drop: [],              // P12c：從 done 擠出去、雲端還沒刪成功的文件 ID（刪成功才拿掉；這些也當作處理過）
      log: [],               // 被踢館紀錄（P12b）
      out: [],               // 我的踢館紀錄（P12b）
      week: { w: null, rw: 0, rb: 0 },                       // 本週成績（P12c）
      titles: { w: null, king: null, guard: null, kv: 0, gv: 0, seen: false },   // 這週的稱號＝上週第 1 名（P12c；kv／gv＝他上週的成績，祝賀卡用）
    };
  }

  // ================= 讀檔清洗（舊存檔沒有 → 預設值；壞值清掉）=================
  // 要在 Dealers.sanitize 之後呼叫（王牌荷官要真的在 s.dealers 裡）
  const num = (v, def, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v)) return def; if (lo != null && v < lo) v = lo; if (hi != null && v > hi) v = hi; return v; };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  const uidOk = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  const docIdOk = v => typeof v === 'string' && v.length <= 200 && /^[A-Za-z0-9_-]+$/.test(v);
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const KINDS = () => C().order;
  const str = (v, n) => (typeof v === 'string' ? v.replace(/[<>"\\\n\r]/g, '').slice(0, n) : '');
  const id8 = v => (typeof v === 'string' && /^[0-9]{8}$/.test(v) ? v : '');
  function guardGradeDef() { const g = guardDef(); return g && Raid.GRADES.includes(g.grade) ? g.grade : 'common'; }
  function sanitize(d, s) {
    if (!on()) return;
    const x = d && d.raid && typeof d.raid === 'object' ? d.raid : {};
    const r = fresh();
    const maxG = C().guard.maxLvByGrade[guardGradeDef()] || 7;
    r.guardLv = int(x.guardLv, 0, 0, maxG);
    if (typeof x.guardNick === 'string' && typeof Names !== 'undefined' && typeof CONFIG_CHARS !== 'undefined') {
      const n = Names.check(x.guardNick, CONFIG_CHARS.rename.staffMaxUnits);
      r.guardNick = n && !n.err ? n.name : null;
    }
    // 王牌荷官：要是我自己的荷官（代班、客座荷官不在 s.dealers 裡，自然選不到）
    r.ace = typeof x.ace === 'string' && Array.isArray(s.dealers) && s.dealers.some(q => q.id === x.ace) ? x.ace : null;
    r.style = C().styles.includes(x.style) ? x.style : 'bac';
    r.day = typeof x.day === 'string' && DAY_RE.test(x.day) ? x.day : null;
    r.used = int(x.used, 0, 0, C().limits.perDay);
    r.hit = (Array.isArray(x.hit) ? x.hit : []).filter(uidOk).slice(0, 20);
    r.rvUsed = (Array.isArray(x.rvUsed) ? x.rvUsed : []).filter(v => v && typeof v === 'object' && docIdOk(v.id))
      .slice(0, 60).map(v => ({ id: v.id, at: num(v.at, 0, 0) }));
    r.shieldUntil = num(x.shieldUntil, 0, 0, now() + (C().limits.shieldHours + C().guard.shieldBonusMaxH) * 3600000);
    r.done = (Array.isArray(x.done) ? x.done : []).filter(docIdOk).slice(-C().inbox.doneMax);
    r.drop = (Array.isArray(x.drop) ? x.drop : []).filter(docIdOk).slice(-C().proto.dropMax);
    const M = C().inbox.logMax;
    r.log = (Array.isArray(x.log) ? x.log : []).filter(v => v && typeof v === 'object' && docIdOk(v.id) && KINDS().includes(v.kind)).slice(0, M).map(v => ({
      id: v.id, from: uidOk(v.from) ? v.from : '', fromName: Names.others(v.fromName, id8(v.fromId)), fromId: id8(v.fromId), kind: v.kind,
      style: C().styles.includes(v.style) ? v.style : 'bac', win: v.win === true, rv: v.rv === true,
      prize: int(v.prize, 0, 0), took: int(v.took, 0, 0), gain: int(v.gain, 0, 0), at: num(v.at, 0, 0), rvUntil: num(v.rvUntil, 0, 0), seen: v.seen === true,
      pop: v.pop === true, bk: v.bk === 'a' || v.bk === 'g' ? v.bk : '', bn: Names.isBad(str(v.bn, 24), true) ? (v.bk === 'g' ? guardDef().name : CONFIG_P4.events.text.dealer) : str(v.bn, 24), fee: int(v.fee, 0, 0),
    }));
    r.out = (Array.isArray(x.out) ? x.out : []).filter(v => v && typeof v === 'object' && KINDS().includes(v.kind)).slice(0, M).map(v => ({
      to: uidOk(v.to) ? v.to : '', toName: Names.others(v.toName), kind: v.kind, win: v.win === true,
      prize: int(v.prize, 0, 0), fee: int(v.fee, 0, 0), rv: v.rv === true, at: num(v.at, 0, 0),
      style: C().styles.includes(v.style) ? v.style : 'bac',   // P13b：紀錄顯示遊戲小圖示（舊紀錄沒有＝百家樂）
    }));
    // P13h：保護時間 6 → 3 小時。存檔裡的 shieldUntil 可能是用舊的小時數算的 → 照紀錄裡最後一次被踢成功的時間重新封頂，
    //   不然會顯示比實際久的「保護中」（紀錄裡找不到就最多從現在算 3 小時）。P15 保全技能加時數時，這裡要一起加
    const lastLoss = r.log.reduce((m, v) => (v.win ? Math.max(m, v.at) : m), 0);
    r.shieldUntil = Math.min(r.shieldUntil, (lastLoss || now()) + C().limits.shieldHours * 3600000);
    const w = x.week && typeof x.week === 'object' ? x.week : {};
    r.week = { w: Number.isInteger(w.w) && w.w >= 0 ? w.w : null, rw: int(w.rw, 0, 0), rb: int(w.rb, 0, 0, 1e6) };
    const t = x.titles && typeof x.titles === 'object' ? x.titles : {};
    r.titles = { w: Number.isInteger(t.w) && t.w >= 0 ? t.w : null, king: uidOk(t.king) ? t.king : null, guard: uidOk(t.guard) ? t.guard : null,
      kv: int(t.kv, 0, 0), gv: int(t.gv, 0, 0, 1e6), seen: t.seen === true };
    s.raid = r;
  }

  // ================= 解鎖 =================
  const unlocked = () => on() && !!st() && (st().fameTierLv || 1) >= C().unlockFameLv;

  // ================= 保險箱 =================
  const sumBB = () => Raid.sumBB(st().tables, CONFIG.tiers);
  const vault = () => Raid.vault(sumBB());
  const dailyOps = () => Raid.dailyOps(sumBB());

  // ================= 保全（企劃 57）=================
  const guardDef = () => (typeof CONFIG_GRADE !== 'undefined' && CONFIG_GRADE.guards.find(g => g.id === C().guard.id)) || { id: C().guard.id, name: '石頭', grade: 'common', skill: null };
  const guardGrade = () => guardGradeDef();
  const guardName = () => (R() && R().guardNick) || guardDef().name;
  const guardLv = () => (R() ? R().guardLv : 0);
  const guardPct = lv => Raid.guardPct(lv == null ? guardLv() : lv, guardGrade());
  const guardGradeMax = () => C().guard.maxLvByGrade[guardGrade()];
  const guardTierMax = () => Raid.guardMaxLv(guardGrade(), st().fameTierLv);
  const guardNextCost = () => Raid.guardCost(sumBB(), guardLv() + 1);
  // 升級狀態：{ ok, why:'max'|'tier'|'coins'|null, cost, needTier }
  function guardState() {
    const lv = guardLv(), cost = guardNextCost();
    if (lv >= guardGradeMax()) return { ok: false, why: 'max', cost: 0, needTier: null };
    if (lv >= guardTierMax()) return { ok: false, why: 'tier', cost, needTier: Raid.guardNeedTier(lv + 1, guardGrade()) };
    if (st().coins + 1e-6 < cost) return { ok: false, why: 'coins', cost, needTier: null };
    return { ok: true, why: null, cost, needTier: null };
  }
  function upgradeGuard() {
    if (!on()) return false;
    const s = guardState();
    if (!s.ok) return false;
    if (!Game.spend(s.cost)) return false;
    R().guardLv++;
    bump();
    Game.save();
    if (typeof Social !== 'undefined' && Social.publishSoon) Social.publishSoon();   // 公開資料的 df、gl 變了
    if (typeof Bus !== 'undefined') Bus.emit('guardUp', { lv: R().guardLv });
    return true;
  }

  // ================= 王牌荷官（企劃 58）=================
  const aceId = () => (R() ? R().ace : null);
  const aceDealer = () => { const id = aceId(); return id && typeof Dealers !== 'undefined' ? Dealers.byId(id) : null; };
  // 外借中：借出的就是他、而且還沒到期（到期那一刻起就算回來了，不等 Help.tick 收回）
  const isLent = d => !!d && typeof Help !== 'undefined' && Help.lentDealerId && Help.lentDealerId() === d.id && Help.lendLeftMs() > 0;
  // 這位荷官坐鎮的話是幾 %（lent＝true 時照外借算 0）
  const dealerPct = (d, ignoreLent) => d ? Raid.acePct(Dealers.starOf(d), d.lv, Dealers.gradeOf(d), ignoreLent ? false : isLent(d)) : 0;
  // 可以選的人：我自己的荷官（代班、客座不在名單裡），照防守 % 由大到小（外借中的照「沒借出時」的 % 排）
  function aceCandidates() {
    if (typeof Dealers === 'undefined') return [];
    return Dealers.list().slice().sort((a, b) => dealerPct(b, true) - dealerPct(a, true) || b.lv - a.lv);
  }
  function setAce(id) {
    if (!on()) return false;
    if (id != null && !(typeof Dealers !== 'undefined' && Dealers.byId(id))) return false;
    if (R().ace === (id || null)) return true;
    R().ace = id || null;
    bump();
    Game.save();
    if (typeof Social !== 'undefined' && Social.publishSoon) Social.publishSoon();   // 公開資料的 df、ad 變了
    return true;
  }

  // ================= 合計防守 =================
  function defense() {
    if (!on() || !st() || !R()) return { guard: 0, ace: 0, total: 0 };
    const d = aceDealer();
    return Raid.defense({
      guardLv: guardLv(), guardGrade: guardGrade(),
      ace: d ? { star: Dealers.starOf(d), lv: d.lv, grade: Dealers.gradeOf(d), lent: isLent(d) } : null,
    });
  }
  // 保護中還剩幾毫秒（P12b 才會有值）
  const shieldLeftMs = () => (R() ? Math.max(0, R().shieldUntil - now()) : 0);

  // ================= 公開資料（企劃 56-1）=================
  // cash＝現金（整數）、df＝防守 %、gl＝保全等級、ad＝王牌荷官名冊 id（外借中＝null：人不在店裡）
  function publicFields() {
    if (!on() || !st() || !R()) return null;
    const d = aceDealer();
    return {
      cash: Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(st().coins) || 0)),
      df: defense().total,
      gl: guardLv(),
      ad: d && !isLent(d) ? d.id : null,
    };
  }

  // =====================================================================
  // P12b 派遣＋收件匣（企劃 54、56-3、56-4、59、60、62-4、62-5）
  // =====================================================================
  const HOUR = 3600000;
  const L = () => C().limits;
  // 伺服器時間（拿不到就用裝置時間；和好友互助同一個時鐘）
  const srvNow = () => (typeof Help !== 'undefined' && Help.now ? Help.now() : Date.now());
  const today = (ms) => (typeof Help !== 'undefined' && Help.dayOf ? Help.dayOf(ms == null ? srvNow() : ms) : Raid.dayOf(ms == null ? srvNow() : ms));
  const bound = () => typeof Social !== 'undefined' && Social.bound() && !!Social.myId();
  const myUid = () => (typeof Cloud !== 'undefined' && Cloud.user ? Cloud.user.uid : '');
  // 換日：今天派了幾次、今天踢過誰歸零；已復仇的紀錄留 3 天
  function ensureDay() {
    const r = R(), d = today();
    let ch = false;
    if (r.day !== d) { r.day = d; r.used = 0; r.hit = []; ch = true; }
    const keep = srvNow() - P().rvKeepDays * 24 * HOUR;
    if (r.rvUsed.some(x => x.at < keep)) { r.rvUsed = r.rvUsed.filter(x => x.at >= keep); ch = true; }
    if (ch) bump();
    return ch;
  }
  const usedToday = () => { ensureDay(); return R().used; };
  const leftToday = () => Math.max(0, L().perDay - usedToday());

  // ---- 別人的保護狀態（raidshield）：點進某間店、打開好友小卡才讀那一間，讀過 2 分鐘內不重讀 ----
  // P13j-1：排行榜、好友清單不整批讀（省讀取次數）；真的要踢時派遣視窗會重讀（loadShield）
  const shields = new Map();   // uid → { v: { last, day, wins } | null, at }
  let shieldBusy = false;
  const shieldOf = uid => { const x = shields.get(uid); return x ? x.v : undefined; };
  function setShield(uid, v) { shields.set(uid, { v, at: Date.now() }); bump(); }
  async function wantShields(uids) {
    if (!on() || !bound() || shieldBusy || typeof Cloud === 'undefined' || !Cloud.raid) return;
    const t = Date.now(), ttl = P().shieldCacheSec * 1000;
    const need = [...new Set((uids || []).filter(u => u && u !== myUid()))].filter(u => { const x = shields.get(u); return !x || t - x.at > ttl; }).slice(0, 60);
    if (!need.length) return;
    shieldBusy = true;
    try {
      const got = await Cloud.raid.shields(need);
      need.forEach((u, i) => { if (got[i] !== undefined) shields.set(u, { v: got[i] ? { last: Number(got[i].last) || 0, day: got[i].day, wins: got[i].wins | 0 } : null, at: Date.now() }); });
      bump();
    } catch (e) { /* 讀不到：先當作沒有保護，送出時規則會再擋 */ } finally { shieldBusy = false; }
  }

  // ---- 對方的資料（別人的公開資料 cleanPub 過的）→ 保險箱、獎金 ----
  const vaultOf = p => Raid.vault(Raid.sumBBOfLook(p && p.tables, CONFIG.tiers));
  // 這間店能不能踢（企劃 54-3）。回傳 null＝自己（不顯示按鈕）；{ why, left }＝why null 可以踢
  let sending = false;
  function block(p, rv) {
    if (!p || !p.uid || p.uid === myUid()) return null;
    if (sending) return { why: 'busy' };
    ensureDay();
    return Raid.kickBlock({
      myTier: st().fameTierLv, bound: bound(), rv: !!rv, cash: p.cash, tierLv: p.tierLv, vaultAmt: vaultOf(p), casino: p.casino,
      shield: shieldOf(p.uid) || null, now: srvNow(), day: today(), hit: R().hit.includes(p.uid), used: R().used, coins: st().coins,
    });
  }
  // 對方開了哪幾種娛樂桌（派遣視窗只能選這幾種；P12 修正）
  const stylesOf = p => Raid.openStyles(p && p.casino);
  // 預設玩法：上次用的（對方有開）→ 對方開了的第一種 → 都沒開時百家樂（只是畫面；這時本來就踢不了）
  function pickStyle(p, want) {
    const ok = stylesOf(p);
    if (ok.includes(want)) return want;
    return ok[0] || 'bac';
  }
  // 派遣視窗的三種賭客：{ kind, prize, fee, full（原價出場費）, rate, ok（付得起）, short（還差多少）}
  function offers(p, rv) {
    const v = vaultOf(p), df = p.df || 0;
    return C().order.map(kind => {
      const prize = Raid.prize(p.cash, v, kind), fee = Raid.fee(prize, kind, rv), full = Raid.fee(prize, kind, false);
      return { kind, prize, fee, full, rate: Raid.winPct(kind, df), base: Math.round(C().gamblers[kind].winRate * 100), df: Raid.clampDef(df),
        ok: prize > 0 && st().coins >= fee, short: Math.max(0, Math.ceil(fee - st().coins)) };
    });
  }

  // ---- 送出（企劃 62-4）：手機算勝負 → 一批寫入 → 寫入成功才扣出場費、發獎金 ----
  // rvEntry：復仇時是被踢紀錄那一筆（S.raid.log 的 { id, from, ... }）
  // 回傳 { ok, err:'busy'|why|'shield'|'used'|'net'|'user', ...結果 }
  async function dispatch(p, kind, style, rvEntry, rnd) {
    const rv = !!rvEntry;
    if (typeof Live !== 'undefined' && Live.banned()) return { ok: false, err: 'banned' };   // T9 停權中不能踢館
    if (sending) return { ok: false, err: 'busy' };
    if (!C().gamblers[kind]) return { ok: false, err: 'kind' };
    const b = block(p, rv);
    if (!b) return { ok: false, err: 'self' };
    if (b.why) return { ok: false, err: b.why, left: b.left };
    if (!C().styles.includes(style) || !stylesOf(p).includes(style)) return { ok: false, err: 'style' };   // 對方沒開這種桌（規則也會擋）
    if (rv && (!rvEntry.win || rvEntry.rv || R().rvUsed.some(x => x.id === rvEntry.id) || rvEntry.rvUntil <= srvNow() || rvEntry.from !== p.uid)) return { ok: false, err: 'rvOver' };
    const v = vaultOf(p), prize = Raid.prize(p.cash, v, kind), fee = Raid.fee(prize, kind, rv);
    if (prize <= 0) return { ok: false, err: 'vault' };
    if (st().coins < fee) return { ok: false, err: 'coins' };
    const rate = Raid.winPct(kind, p.df), win = Raid.roll(rate, typeof rnd === 'number' ? rnd : Math.random());
    const uid = myUid(), day = today();
    const doc = { t: rv ? 'rv' : 'raid', from: uid, fromName: cut48(Social.clubName()), fromId: Social.myId(), day,
      kind, style, win, prize, fee, rate, def: Raid.clampDef(p.df), n: rv ? null : 0, src: rv ? rvEntry.id : null };
    const docId = rv ? rvDocId(rvEntry.id, uid) : day + '_' + uid + '_r';
    sending = true; bump();
    let sent = null;
    try {
      sent = await Cloud.raid.send(p.uid, docId, doc);
    } catch (e) {
      sending = false; bump();
      const c = e && e.code;
      // P12 補充 2：被踢滿（一天 4 次）和保護中分開講（復仇不管保護，只會遇到 full）
      if (c === 'shield' || c === 'full') { shields.delete(p.uid); wantShields([p.uid]); return { ok: false, err: c }; }
      // P12 補充 2：規則擋下（permission-denied）→ 重讀對方保護，看得出原因就講白話原因（例如今天被踢滿 4 次）
      if (c === 'permission-denied') {
        await loadShield(p.uid);
        const b2 = block(p, rv);
        if (b2 && (b2.why === 'full' || b2.why === 'shield')) return { ok: false, err: b2.why, left: b2.left };
        // P12 補充 2b：復仇被拒 → 查原文件、是否已送出過、對方公開資料，看得出原因就講白話原因
        if (rv) {
          const why = await rvDeniedWhy(p, kind, style, rvEntry, prize, doc);
          if (why) return { ok: false, err: why };
        }
      }
      if (c === 'used') { ensureDay(); R().used = L().perDay; Game.save(); return { ok: false, err: 'used' }; }
      // P12c（Hulk）：本機紀錄被清掉時重複踢同一間 → 送出前從今天的派遣票認出來，補回本機紀錄
      if (c === 'hit') { ensureDay(); if (!R().hit.includes(p.uid)) R().hit.push(p.uid); Game.save(); bump(); return { ok: false, err: 'hit' }; }
      // P12 修正：把 Firestore 的錯誤代碼記下來（主控台看得到）；伺服器拒絕和連線問題分開講
      try { console.warn('踢館送出失敗', c || '(沒有代碼)', e && e.message); } catch (x) { /* 忽略 */ }
      return { ok: false, err: failKind(c), code: c || '' };
    }
    sending = false;
    if (!Cloud.user || Cloud.user.uid !== uid) { bump(); return { ok: false, err: 'user' }; }   // 等待中換了帳號
    const r = R(), now = srvNow();
    ensureDay();
    st().coins = Math.max(0, st().coins - fee);   // 寫入成功才扣（錢在等待中變少也不會扣成負數）
    if (win) addCoins(prize);   // P12c：不算進累計收入（排行榜比累計收入，避免踢館刷排名）
    // 今天用了幾張票：本機紀錄被清掉時，照雲端派到第幾張補回來
    if (!rv) { r.used = Math.min(L().perDay, Math.max(r.used + 1, sent && Number.isInteger(sent.n) ? sent.n + 1 : 0)); if (!r.hit.includes(p.uid)) r.hit.push(p.uid); }
    else r.rvUsed.push({ id: rvEntry.id, at: now });
    r.out.unshift({ to: p.uid, toName: String(p.name || '').slice(0, 40), kind, win, prize, fee, rv, at: now, style });
    if (r.out.length > C().inbox.logMax) r.out.length = C().inbox.logMax;
    const wk = Raid.weekOf(now);
    if (r.week.w !== wk) r.week = { w: wk, rw: 0, rb: 0 };
    if (win) { r.week.rw += prize; const old = shieldOf(p.uid); setShield(p.uid, { last: now, day, wins: old && old.day === day ? old.wins + 1 : 1 }); }
    if (r.style !== style) r.style = style;
    lastKind = kind;
    Game.save();
    if (typeof Social !== 'undefined') Social.publishSoon();   // 現金變了
    bump();
    if (typeof Bus !== 'undefined') Bus.emit('raidSent', { to: p.uid, win, prize, fee, rv });
    return { ok: true, win, prize, fee, rate, kind, style, rv, name: p.name, ad: p.ad, gl: p.gl, hands: Raid.hands(style, win, Math.random()) };
  }
  // P12 補充 2b：復仇被伺服器拒絕後找原因。回傳 err 代碼（'rvGone'|'rvOver'|'rvSent'|'pubCash'|'pubTier'|'pubGone'|'style'）或 ''＝看不出來
  //   看不出來時把檢查結果印在 console.warn（下次回報時可以看主控台）
  async function rvDeniedWhy(p, kind, style, rvEntry, prize, doc) {
    const out = { rv: null, pub: null, now: srvNow(), dev: Date.now(), day: today(), rvUntil: rvEntry.rvUntil, kind, style, prize, fee: doc.fee };
    try {
      const c = await rvCheck(rvEntry);
      out.rv = c;
      if (c.k === 'gone') return 'rvGone';
      if (c.k === 'over') return 'rvOver';
      if (c.k === 'sent') return 'rvSent';
      let q = null;
      try { q = await Social.fetchVisit(p.uid); } catch (x) { out.pubErr = (x && x.code) || String(x); }
      if (q) {
        setPub(p.uid, q);
        const prize2 = Raid.prize(q.cash, vaultOf(q), kind);
        out.pub = { cash: q.cash, cash0: p.cash, tierLv: q.tierLv, styles: stylesOf(q), prize2 };
        if (!(q.tierLv >= C().unlockFameLv)) return 'pubTier';
        if (!stylesOf(q).includes(style)) return 'style';
        // 對方現金一直在變（掛機收入），只有「這次的獎金超過對方現在現金的比例」才算原因（和規則 prizeOk 一樣）
        if (typeof q.cash !== 'number' || !Raid.prizeOk(prize, q.cash, kind)) return 'pubCash';
      } else if (!out.pubErr) return 'pubGone';
    } catch (x) { out.err = String(x); }
    try { console.warn('復仇被伺服器拒絕，看不出原因，檢查結果：', JSON.stringify(out)); } catch (x) { /* 忽略 */ }
    return '';
  }
  // 送出失敗的分類：'denied'＝伺服器規則拒絕；'net'＝連線問題（沒網路、逾時、交易衝突重試不成）；'other'＝其他錯誤
  const NET_CODES = ['unavailable', 'timeout', 'deadline-exceeded', 'aborted', 'cancelled', 'resource-exhausted'];
  function failKind(code) {
    if (code === 'permission-denied') return 'denied';
    if (!code || NET_CODES.includes(code)) return 'net';
    return 'other';
  }
  // 踢館獎金、反殺拿到的錢：只加現金，不算進累計收入 lifetimeEarned（P12c Captain 決定；見 DECISIONS）
  function addCoins(n) { if (n > 0) st().coins += n; }
  // 店名最多 48 bytes（規則 validName(…, 48)），去掉規則不收的字
  function cut48(n) {
    let s = String(n || '').replace(/[<>"\\\n\r]/g, '').trim() || '撲克俱樂部';
    const enc = new TextEncoder();
    while (enc.encode(s).length > 48) s = s.slice(0, -1);
    return s;
  }
  let lastKind = null;   // 上次選的賭客（只記在這次開遊戲）

  // ---- 被踢的人（企劃 56-4、62-5）：離線收益結算之後才讀；一筆一筆照時間處理 ----
  const ID_OK = v => typeof v === 'string' && v.length <= 200 && /^[A-Za-z0-9_-]+$/.test(v);
  function cleanBox(it) {
    if (!it || typeof it !== 'object' || !ID_OK(it.id)) return null;
    if ((it.t !== 'raid' && it.t !== 'rv') || !uidOk(it.from) || !KINDS().includes(it.kind) || typeof it.win !== 'boolean') return null;
    const n = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
    if (n(it.prize) == null || n(it.fee) == null) return null;
    return { id: it.id, t: it.t, from: it.from, fromName: Names.others(it.fromName, id8(it.fromId)), fromId: id8(it.fromId), kind: it.kind,
      style: C().styles.includes(it.style) ? it.style : 'bac', win: it.win, prize: n(it.prize), fee: n(it.fee), createdAt: n(it.createdAt) || 0 };
  }
  // 處理讀到的文件，回傳要刪掉的文件 ID（處理完先留著，48 小時後才刪：復仇要驗證）
  function processBox(raw) {
    if (!on() || !R()) return [];
    raw = (Array.isArray(raw) ? raw : []).slice(0, P().inboxMax);
    const r = R(), now = srvNow(), keep = now - C().inbox.keepHours * HOUR;
    const del = [];
    let n = 0;
    raw.forEach(x => { if (!cleanBox(x) && x && ID_OK(x.id)) del.push(x.id); });   // 壞掉的直接刪
    raw.map(cleanBox).filter(Boolean).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1)).forEach(it => {
      if (r.drop.includes(it.id)) { del.push(it.id); return; }   // 已經從 done 擠出去、等著刪：不要再處理一次
      if (r.done.includes(it.id)) { if (it.createdAt < keep) del.push(it.id); return; }
      const e = { id: it.id, from: it.from, fromName: it.fromName, fromId: it.fromId, kind: it.kind, style: it.style, win: it.win, rv: it.t === 'rv',
        prize: it.prize, took: 0, gain: 0, fee: it.fee, at: it.createdAt, rvUntil: 0, seen: false, pop: true, bk: '', bn: '' };
      if (it.win) {
        e.took = Raid.took(it.prize, st().coins, vault());   // 不扣成負數、不扣進保險箱
        st().coins = Math.max(0, st().coins - e.took);
        r.shieldUntil = Math.max(r.shieldUntil, Math.min(it.createdAt, now) + L().shieldHours * HOUR);
        if (it.t === 'raid') e.rvUntil = it.createdAt + C().revenge.windowHours * HOUR;   // 被復仇成功不能再復仇
      } else {
        e.gain = Raid.counterGain(it.fee);
        addCoins(e.gain);   // 反殺：不算進累計收入
        const d = aceDealer();
        if (d && !isLent(d)) { e.bk = 'a'; e.bn = String(Dealers.nameOf(d)).slice(0, 24); }
        else if (guardLv() > 0) { e.bk = 'g'; e.bn = String(guardName()).slice(0, 24); }
        const wk = Raid.weekOf(now);
        if (r.week.w !== wk) r.week = { w: wk, rw: 0, rb: 0 };
        if (Raid.weekOf(it.createdAt) === wk) r.week.rb++;
      }
      r.log.unshift(e);
      r.done.push(it.id);
      if (it.createdAt < keep) del.push(it.id);
      n++;
    });
    if (r.log.length > C().inbox.logMax) r.log.length = C().inbox.logMax;
    // P12c（Thor）：done 只留 80 筆，但文件留 48 小時 → 擠出去的那幾筆順便刪雲端文件（刪成功前記在 drop，不會被當成新的再扣一次）
    if (r.done.length > C().inbox.doneMax) {
      const out = r.done.slice(0, r.done.length - C().inbox.doneMax);
      r.done = r.done.slice(-C().inbox.doneMax);
      out.forEach(id => { if (!r.drop.includes(id)) r.drop.push(id); if (!del.includes(id)) del.push(id); });
      if (r.drop.length > C().proto.dropMax) r.drop = r.drop.slice(-C().proto.dropMax);
      n = n || -1;   // 要存檔
    }
    r.drop.forEach(id => { if (!del.includes(id)) del.push(id); });   // 上次沒刪成功的再刪一次
    if (n > 0) {
      Game.save();
      if (typeof Social !== 'undefined') Social.publishSoon();   // 現金變了
      if (typeof Bus !== 'undefined') Bus.emit('raidInbox', { n });
    } else if (n < 0) Game.save();
    bump();
    return del;
  }
  // 雲端刪成功 → 從 drop 拿掉
  function dropDone(ids) {
    const r = R();
    if (!r || !ids.length || !r.drop.length) return;
    const before = r.drop.length;
    r.drop = r.drop.filter(id => !ids.includes(id));
    if (r.drop.length !== before) Game.save();
  }
  let boxBusy = false, lastRead = 0, readOnce = false;
  async function readBox() {
    if (!on() || !bound() || boxBusy || !Cloud.raid) return false;
    if (typeof Sync !== 'undefined' && (!Sync.reconciled || Sync.status().deleting || Game.saveDisabled() || Tab.check())) return false;   // T11：停住的分頁不收
    boxBusy = true;
    const uid = myUid();
    try {
      const raw = await Cloud.raid.list();
      if (myUid() !== uid || Tab.check() || Game.saveDisabled()) return false;   // 等待中輪到別的分頁：留給它收
      lastRead = Date.now(); readOnce = true;
      const del = processBox(raw);
      const okIds = [];
      await Promise.all(del.map(id => Cloud.raid.del(id).then(() => okIds.push(id), () => {})));
      if (myUid() === uid) dropDone(okIds);
      return true;
    } catch (e) {
      lastRead = Date.now() - (P().inboxPollSec - 60) * 1000;   // 失敗：1 分鐘後再試
      return false;
    } finally { boxBusy = false; }
  }
  // =====================================================================
  // P12c 稱號（企劃 61）：這週的踢館王＝上週 rw 第 1 名、最強防守＝上週 rb 第 1 名
  // 每週查一次（結果存在 S.raid.titles，換週才重查）；查不到 1 分鐘後再試
  // =====================================================================
  let titleBusy = false, titleTry = 0;
  const weekNow = () => Raid.weekOf(srvNow());
  const titlesNow = () => { const t = on() && R() ? R().titles : null; return t && t.w === weekNow() ? t : null; };
  async function loadTitles(force) {
    if (!on() || !R() || titleBusy || typeof Cloud === 'undefined' || !Cloud.user || !Cloud.raid || !Cloud.raid.weekTop) return false;
    if (typeof Sync !== 'undefined' && (!Sync.reconciled || Sync.status().deleting || Game.saveDisabled() || Tab.check())) return false;
    const wk = weekNow();
    if (!force && R().titles.w === wk) return false;
    if (!force && Date.now() - titleTry < P().titleRetrySec * 1000) return false;   // 上次查失敗：1 分鐘後再試
    titleBusy = true;
    const uid = myUid();
    try {
      const n = C().titles.topN;
      const [a, b] = await Promise.all([Cloud.raid.weekTop(wk - 1, 'rw', n), Cloud.raid.weekTop(wk - 1, 'rb', 20)]);
      if (myUid() !== uid || !R() || Tab.check()) return false;
      const k = Raid.pickTop(a, 'rw'), g = Raid.pickTop(b, 'rb');
      const old = R().titles;
      const same = old.w === wk && old.king === (k && k.uid) && old.guard === (g && g.uid);
      R().titles = { w: wk, king: k ? k.uid : null, guard: g ? g.uid : null, kv: k ? Math.floor(k.v) : 0, gv: g ? Math.floor(g.v) : 0, seen: same ? old.seen : false };
      titleTry = 0;
      Game.save(); bump();
      return true;
    } catch (e) { titleTry = Date.now(); return false; } finally { titleBusy = false; }
  }
  // 這個人這週有哪些稱號：{ king, guard }（都沒有＝null）
  function titleOf(uid) {
    const t = titlesNow();
    if (!t || !uid) return null;
    const k = t.king === uid, g = t.guard === uid;
    return k || g ? { king: k, guard: g } : null;
  }
  // 我自己這週拿到、還沒看過祝賀卡的稱號：['king', 'guard']（先踢館王、再最強防守）
  function titlePops() {
    const t = titlesNow(), me = myUid();
    if (!t || t.seen || !me) return [];
    return [t.king === me ? 'king' : null, t.guard === me ? 'guard' : null].filter(Boolean);
  }
  function seeTitles() { const t = titlesNow(); if (t && !t.seen) { t.seen = true; Game.save(); bump(); } }

  function poll() {
    if (document.hidden || Tab.idle) return;
    loadTitles();
    if (!bound()) return;
    if (!readOnce || Date.now() - lastRead >= P().inboxPollSec * 1000) readBox();
  }
  let started = false;
  function start() {
    if (started || !on()) return;
    started = true;
    setTimeout(poll, P().inboxFirstSec * 1000);
    setInterval(poll, 5000);
  }

  // ---- 被踢館紀錄：復仇按鈕的狀態（美術規範 16-9 四種）----
  // 回傳 null（不放按鈕：擋下、被復仇）｜{ k:'ok'|'full'|'vault'|'noCasino'|'done'|'over', left }
  // P12 補充 2（老闆）：復仇不管對方的保護時間（沒有 'shield' 狀態了）；一天 4 次、保險箱照樣擋
  function rvState(e) {
    if (!e || !e.win || e.rv) return null;
    if (R().rvUsed.some(x => x.id === e.id)) return { k: 'done' };
    const now = srvNow(), left = e.rvUntil - now;
    if (!(left > 0)) return { k: 'over' };
    const sh = shieldOf(e.from);
    // P12c（Thor）：對方今天被踢滿、錢都在保險箱 → 紀錄列直接顯示原因（不用等按下去才知道）
    if (sh && sh.day === today() && (sh.wins || 0) >= L().maxLossesPerDay) return { k: 'full', left };
    const p = pubOf(e.from);
    if (p && typeof p.cash === 'number' && Raid.prize(p.cash, vaultOf(p), C().order[0]) <= 0) return { k: 'vault', left };
    if (p && !stylesOf(p).length) return { k: 'noCasino', left };   // P12 修正（老闆）：對方兩種娛樂桌都沒開 → 不能復仇
    return { k: 'ok', left };
  }
  // ---- 別人的公開資料（復仇列判斷保險箱用）：讀過 2 分鐘內不重讀 ----
  const pubCache = new Map();   // uid → { v: cleanPub 過的公開資料 | null, at }
  let pubBusy = false;
  const pubOf = uid => { const x = pubCache.get(uid); return x ? x.v : undefined; };
  function setPub(uid, v) { pubCache.set(uid, { v: v || null, at: Date.now() }); }
  async function wantPubs(uids) {
    if (!on() || pubBusy || typeof Social === 'undefined' || !Social.fetchVisit || typeof Cloud === 'undefined' || !Cloud.user) return;
    const t = Date.now(), ttl = P().shieldCacheSec * 1000;
    const need = [...new Set((uids || []).filter(u => u && u !== myUid()))].filter(u => { const x = pubCache.get(u); return !x || t - x.at > ttl; }).slice(0, 10);
    if (!need.length) return;
    pubBusy = true;
    try {
      const got = await Promise.all(need.map(u => Social.fetchVisit(u).catch(() => undefined)));
      need.forEach((u, i) => { if (got[i] !== undefined) setPub(u, got[i]); });
      bump();
    } finally { pubBusy = false; }
  }
  const unseen = () => (on() && R() ? R().log.filter(e => !e.seen).length : 0);
  function markSeen() { const r = R(); if (!r || !r.log.some(e => !e.seen)) return false; r.log.forEach(e => { e.seen = true; }); Game.save(); bump(); return true; }
  const pops = () => (on() && R() ? R().log.filter(e => e.pop) : []);
  function clearPops(ids) { const r = R(); if (!r) return; let ch = false; r.log.forEach(e => { if (e.pop && (!ids || ids.includes(e.id))) { e.pop = false; ch = true; } }); if (ch) { Game.save(); bump(); } }
  // 開派遣視窗時：重讀這一間的保護（不看快取）
  async function loadShield(uid) {
    if (!bound() || !Cloud.raid) return;
    try { const got = await Cloud.raid.shields([uid]); if (got[0] !== undefined) setShield(uid, got[0] ? { last: Number(got[0].last) || 0, day: got[0].day, wins: got[0].wins | 0 } : null); return got[0]; } catch (e) { /* 讀不到：送出時規則會擋 */ }
  }
  // ---- P12 補充 2b：復仇前／被伺服器拒絕後，查這一筆在雲端還能不能復仇 ----
  // 復仇文件 ID＝rv_{原文件 ID}_{復仇的人}（規則 validRaid 一樣）：原文件 ID {day}_{踢的人}_r 不含被踢的人，
  //   只用 rv_{原文件} 的話，A 同一天踢了 B、C，B、C 復仇會撞到同一份文件（第二個被拒）
  const rvDocId = (src, me) => 'rv_' + src + '_' + me;
  // 規則（firestore.rules validRaid 復仇分支）要：我的收件匣還有原文件、是對方踢我成功、24 小時內；rv_{原文件}_{我} 還不存在（一筆只能復仇一次）
  // 回傳 { k: 'ok'|'gone'|'over'|'sent'|'unk', info }：
  //   gone＝原文件在雲端已經不在（或內容對不上）；over＝原文件超過 24 小時；sent＝這筆復仇其實已經送出過（對方保護／本週成績的 ref 指到 rv_ 文件）
  //   unk＝讀不到（網路），照舊往下
  // gone／over → 這筆標成不能復仇（rvUntil＝0，紀錄列變「復仇時間已過」）；sent → 記進 rvUsed（紀錄列變「已復仇」）
  async function rvCheck(e, sh) {
    const info = { id: e && e.id };
    if (!e || !bound() || typeof Cloud === 'undefined' || !Cloud.raid || !Cloud.raid.get) return { k: 'unk', info };
    const uid = myUid(), docId = rvDocId(e.id, uid), now = srvNow();
    let src;
    try { src = await Cloud.raid.get(e.id); } catch (x) { info.srcErr = (x && x.code) || String(x); return { k: 'unk', info }; }
    if (myUid() !== uid) return { k: 'unk', info };
    info.src = src ? { t: src.t, from: src.from === e.from, win: src.win, createdAt: src.createdAt } : null;
    const r = R();
    const mark = k => {
      const x = r.log.find(y => y.id === e.id);
      if (k === 'sent') { if (!r.rvUsed.some(y => y.id === e.id)) r.rvUsed.push({ id: e.id, at: now }); }
      else { e.rvUntil = 0; if (x) x.rvUntil = 0; }
      Game.save(); bump();
      return { k, info };
    };
    if (!src || src.t !== 'raid' || src.from !== e.from || src.win !== true) return mark('gone');
    if (!(src.createdAt > now - C().revenge.windowHours * HOUR)) return mark('over');
    // 已經送出過？（例如上次送出其實成功、但手機逾時或存檔被還原，本機沒記到）：對方保護／雙方本週成績的 ref 會指到 rv_ 文件
    try {
      const weeks = [...new Set([Raid.weekOf(now), Raid.weekOf(src.createdAt)])];
      const [shs, ...wks] = await Promise.all([sh !== undefined ? [sh] : Cloud.raid.shields([e.from]).catch(() => [undefined])]
        .concat(weeks.flatMap(w => [Cloud.raid.weekGet(w, uid).catch(() => null), Cloud.raid.weekGet(w, e.from).catch(() => null)])));
      const refs = [shs && shs[0] && shs[0].ref].concat(wks.map(w => w && w.ref));
      info.refs = refs.map(x => (x === docId ? 'rv!' : x ? 'other' : '-'));
      if (refs.includes(docId)) return mark('sent');
    } catch (x) { info.refErr = (x && x.code) || String(x); }
    return { k: 'ok', info };
  }

  // ================= 除錯（?debug=1）=================
  const debug = {
    // 模擬被踢（不經過雲端，直接當作讀到收件匣）：o＝{ win, kind, prize, fee, rv, createdAt, name }
    recv(o) {
      o = o || {};
      const kind = o.kind || 'pro', prize = o.prize != null ? o.prize : Math.max(1, Math.floor(st().coins * 0.075));
      const it = { id: 'dbg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), t: o.rv ? 'rv' : 'raid', from: o.from || 'dbg_raider', fromName: o.name || '轉角撲克屋', fromId: '27182818',
        kind, style: o.style || 'bac', win: o.win !== false, prize, fee: o.fee != null ? o.fee : Raid.fee(prize, kind, !!o.rv), createdAt: o.createdAt || srvNow() };
      return processBox([it]).length >= 0;
    },
    resetDay() { const r = R(); r.day = null; ensureDay(); Game.save(); bump(); return true; },
    readNow() { lastRead = 0; readOnce = false; return readBox(); },
    clearShields() { shields.clear(); bump(); },
    loadTitles() { titleTry = 0; return loadTitles(true); },
    setTitles(o) { R().titles = Object.assign({ w: weekNow(), king: null, guard: null, kv: 0, gv: 0, seen: false }, o || {}); bump(); Game.save(); return R().titles; },
    setPub,
    setShield,
    setGuardLv(lv) { R().guardLv = Math.max(0, Math.min(guardGradeMax(), Math.round(Number(lv) || 0))); bump(); Game.save(); if (typeof Social !== 'undefined') Social.publishSoon(); return R().guardLv; },
  };

  return {
    on, fresh, sanitize, unlocked, sumBB, vault, dailyOps,
    guardDef, guardGrade, guardName, guardLv, guardPct, guardGradeMax, guardTierMax, guardNextCost, guardState, upgradeGuard,
    aceId, aceDealer, isLent, dealerPct, aceCandidates, setAce, defense, shieldLeftMs, publicFields, debug,
    // P12b
    today, srvNow, bound, ensureDay, usedToday, leftToday, wantShields, shieldOf, block, offers, dispatch, stylesOf, pickStyle, failKind, start, readBox, processBox,
    rvState, unseen, markSeen, pops, clearPops, vaultOf, loadShield, rvCheck,
    // P12c
    wantPubs, pubOf, loadTitles, titleOf, titlesNow, titlePops, seeTitles, weekNow,
    get sending() { return sending; }, get lastKind() { return lastKind; },
    get ver() { return ver; },
  };
})();
