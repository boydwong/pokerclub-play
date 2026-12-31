// 同步：登入、取得伺服器時間、本機與雲端進度比對（衝突時讓玩家選）、離線收益結算、定時上傳
// 時間規則：
//   S.simServerTime ＝ 模擬已經跑到的伺服器時間。畫面在前景時，每一幀照「真實經過時間」往前加；
//   在背景或關掉時不加。拿到伺服器現在時間後：離開多久 ＝ 伺服器現在 − S.simServerTime。
//   拿不到伺服器時間（沒網路）就先照常玩，離線收益等拿到再結算；絕不用裝置時間給錢。
// 進度線（判斷「雲端那份是不是從這台接下去的」）：
//   每次送上雲端都給這份進度一個隨機代號 saveId（存在存檔 data 裡），hist＝這條線最近送出的代號，
//   roots＝這條線從雲端接過來的代號。比對時：
//   - 雲端的 saveId 在本機的 hist／roots 裡 → 雲端是本機的前身 → 用本機
//   - 本機送出後沒有新進度（rev＝sentRev），而且本機的 saveId 在雲端的 hist／roots 裡 → 別台從本機接著玩過 → 用雲端
//   - 其他 → 兩邊都有新進度，讓玩家選
//   上傳時也只在「雲端那份還是本機的前身」時才寫入（有條件上傳），不然就重新比對，不會無聲蓋掉別台的進度。
//   關頁、切背景也一樣（T11）：來不及送完沒關係，進度和代號都已經存在本機，下次開這台會接上或詢問。
// 桌子不會默默變少（T11）：不管哪條規則說「直接用某一份」，只要會少掉桌子或擴建，一定先問玩家（lostIn）
const Sync = (() => {
  const A = CONFIG.account;
  const st = () => Game.S;
  let reconciled = false;      // 已經跟雲端比對過（之後才可以上傳，免得蓋掉雲端的另一份進度）
  let busy = false;            // 比對／登入／綁定進行中（同時只跑一個，免得衝突視窗重疊）
  let deleting = false;        // 正在刪除帳號或訪客登出：停止一切上傳與同步
  let resync = false;          // 下一輪要重新跟伺服器對時（切回前景時）
  let lastCloudSave = 0;       // 上次成功上傳（裝置時間，只拿來顯示）
  let lastCloudTry = 0;
  let cloudError = '';
  let retryTimer = null;
  let started = false;
  let settledOnce = false;     // 這次開遊戲已經用伺服器時間結算過離線收益（更新公告要等這個，才不會被「歡迎回來」蓋掉又跳回來）
  let backAt = 0;              // 剛回來（切回前景、點回來）、離開那段還沒結算完；0＝沒有在等
  let hiddenAt = 0, hiddenPerf = 0;   // 切到背景的時間（判斷要不要重新比對雲端）

  // ---- 離開一段時間後結算：超過門檻用離線算法（會跳彈窗），太短就直接照常模擬補上 ----
  function catchUp(awaySec) {
    if (!(awaySec > 0)) return;
    if (awaySec >= CONFIG.offline.minSecToShow) {
      const r = Sim.offlineCalc(awaySec);
      Game.save();
      Scene.render();
      if (r.income > 0) UI.showOffline(r);
      if (typeof MgrUI !== 'undefined') MgrUI.afterOffline(r);   // 企劃 15：經理處理紀錄（收下之後跳）或小提示
    } else {
      Sim.fastForward(awaySec, true);
    }
  }
  // 用伺服器時間結算離開的時間
  function settle() {
    const now = Cloud.serverEstimate();
    if (now == null) return;               // 還沒拿到伺服器時間：先不結算
    const s = st();
    backAt = 0;
    settledOnce = true;                    // 下面同步跑完（要跳的離線收益彈窗會在這裡就跳出來）
    if (s.simServerTime == null) { s.simServerTime = now; return; }  // 新遊戲或舊存檔：從現在開始算
    const away = (now - s.simServerTime) / 1000;
    s.simServerTime = now;
    if (away > 0) catchUp(away);
  }

  // 離開那段的收入還沒結算（剛開遊戲、剛回來）。和 backing 不同：不管等多久都算，今晚主桌要等到真的結算完才能開打、收下
  const settling = () => !settledOnce || backAt > 0;

  // 每幀（只在前景時呼叫）：模擬跑多少真實時間，伺服器時間就往前多少
  function tick(dtMs) {
    const s = st();
    if (s.simServerTime != null) s.simServerTime += dtMs;
    s.playSec = (s.playSec || 0) + dtMs / 1000;
  }

  const restoreNOf = d => (d && Number.isInteger(d.restoreN) && d.restoreN > 0 ? d.restoreN : 0);
  const hasProgress = d => d && ((d.lifetimeEarned || 0) >= A.progressMinLifetime || (d.tables && d.tables.length > 1));
  function summary(d, when) {
    return {
      coins: d.coins || 0, tables: d.tables ? d.tables.length : 0,
      fame: Game.fameLevel(d.totalHands || 0), fameMult: Game.fameMult(d.totalHands || 0), life: d.lifetimeEarned || 0, when: when || 0,
      // P4：顯示名氣段位名稱（美術規範 11-1：一律顯示段位名）
      names: namesOf(d),
      tier: Game.p4On() ? CONFIG_P4.fameTiers[Math.max(1, Math.min(CONFIG_P4.fameTiers.length, Number.isInteger(d.fameTierLv) ? d.fameTierLv : Game.qualifiedTier(d.tables ? d.tables.length : 0, d.totalHands || 0))) - 1].name : null,
    };
  }

  // ---- 這份進度有哪些桌子、擴建（存檔原始資料，本機雲端都能看；店裡不能賣桌，正常只會變多）----
  // 回傳 { poker 張數, left 擴建進度（0.5＝一期施工中、1＝一期、1.5、2）, casino／special／hi／fac：[代號], svip 天字號桌開了沒 }
  function owned(d) {
    const x = d || {}, o = v => (v && typeof v === 'object' ? v : {});
    const c = o(x.casino), xt = o(x.xt), hs = o(x.hs), l = o(x.left), f = o(x.food);
    return {
      poker: Array.isArray(x.tables) ? x.tables.length : 0,
      casino: typeof Casino !== 'undefined' ? Casino.KINDS.filter(k => o(c[k]).open === true) : [],
      special: typeof XPoker !== 'undefined' ? XPoker.KEYS.filter(k => xt[k] && typeof xt[k] === 'object') : [],
      hi: typeof HiCasino !== 'undefined' ? HiCasino.KEYS.filter(k => hs[k] && typeof hs[k] === 'object') : [],
      left: (Number(l.phase) || 0) + (l.build && typeof l.build === 'object' ? 0.5 : 0),
      fac: ['sofa', 'coffee'].filter(k => o(l[k]).built === true).concat(['bar', 'kitchen'].filter(k => o(f[k]).built === true)),
      svip: o(x.svip).open === true,
    };
  }
  const SVIP_NAME = '天字號桌';
  const nameOf = (g, k) => g === 'casino' ? Casino.cfg(k).name : g === 'special' ? XPoker.nameOf(k) : g === 'hi' ? HiCasino.cfgOf(k).name
    : k === 'sofa' ? CONFIG_LEFT.sofa.name : k === 'coffee' ? CONFIG_LEFT.coffee.name : CONFIG_P5.food[k].name;
  const leftName = v => v ? '左側擴建' + (v >= 1.5 ? '二期' : '一期') + (v % 1 ? '（施工中）' : '') : '';
  // 改用 to 的話，from 有的東西會少哪些（白話名稱；空的＝不會少）。施工中算已經買了，一邊蓋好一邊還在蓋不算少
  function lostIn(from, to) {
    const a = owned(from), b = owned(to), out = [];
    if (a.poker > b.poker) out.push((a.poker - b.poker) + ' 張撲克桌');
    ['casino', 'special', 'hi'].forEach(g => a[g].forEach(k => { if (!b[g].includes(k)) out.push(nameOf(g, k)); }));
    if (Math.ceil(a.left) > Math.ceil(b.left)) out.push(leftName(a.left));
    a.fac.forEach(k => { if (!b.fac.includes(k)) out.push(nameOf('fac', k)); });
    if (a.svip && !b.svip) out.push(SVIP_NAME);
    return out;
  }

  // 比較小的東西：荷官少了幾位、荷官等級、撲克桌盲注變低。只在「兩邊各自玩過」（分岔）時比：
  // 一路接著玩的話，荷官變少是玩家自己開除的，不能問。開除過的（firedIds）也不算少
  function lostSoft(from, to) {
    const out = [], list = d => (d && Array.isArray(d.dealers) ? d.dealers.filter(x => x && typeof x.id === 'string') : []);
    const short = a => a.slice(0, 3).join('、') + (a.length > 3 ? '等 ' + a.length + ' 位' : '');
    const nm = x => { const r = typeof Dealers !== 'undefined' && Dealers.roster().find(y => y.id === x.id); return r ? r.name : '荷官'; };
    const fired = arr(to && to.firedIds), T = list(to), gone = [], low = [];
    list(from).forEach(x => {
      const y = T.find(z => z.id === x.id);
      if (!y) { if (!fired.includes(x.id)) gone.push(nm(x)); }
      else if ((Number(x.lv) || 0) > (Number(y.lv) || 0)) low.push(nm(x) + ' Lv' + x.lv + ' 變 Lv' + (Number(y.lv) || 0));
    });
    if (gone.length) out.push('荷官' + short(gone));
    if (low.length) out.push('荷官等級（' + short(low) + '）');
    const tb = d => (d && Array.isArray(d.tables) ? d.tables : []), b = tb(to);
    const n = tb(from).filter((t, i) => b[i] && (Number(t.tierId) || 1) > (Number(b[i].tierId) || 1)).length;
    if (n) out.push(n + ' 張撲克桌的盲注等級');
    const cat = d => !!(d && d.cats && d.cats.orange);       // 店貓收編後不會跑掉，只會從沒有變成有
    if (cat(from) && !cat(to)) out.push('店貓');
    return out.concat(lostUp(from, to));     // 12/22：升級差異也列出來（選擇視窗「會少什麼」、3 分鐘規則）
  }

  // 升級差異（Stark 12/22，Hulk／Thor 回報）：特殊桌等級與手牌張數、下注上限、邊注、吧台／廚房、沙發／咖啡、保全、撲克桌的牌桌等級與座椅、
  //   今天選的經營方針、好友互助。只比兩邊都有的桌（一邊沒有的桌 lostIn 已經寫了）。這些只會變高，不會被玩家自己降
  function lostUp(from, to) {
    const o = v => (v && typeof v === 'object' ? v : {}), n = v => Number(v) || 0, out = [];
    const f = o(from), t = o(to);
    const xa = o(f.xt), xb = o(t.xt);
    if (typeof XPoker !== 'undefined') XPoker.KEYS.forEach(k => {
      const a = xa[k], b = xb[k];
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return;
      if (n(a.tierId) > n(b.tierId) || n(a.tableLevel) > n(b.tableLevel) || n(a.serviceLv) > n(b.serviceLv)) out.push(nameOf('special', k) + '的等級');
      const ob = Array.isArray(b.owned) ? b.owned : [];
      if (Array.isArray(a.owned) && a.owned.some(v => !ob.includes(v))) out.push(nameOf('special', k) + '買過的手牌張數');
    });
    const up = (g, A, B, k) => {
      const a = o(A[k]), b = o(B[k]);
      if (n(a.betLv) > n(b.betLv)) out.push(nameOf(g, k) + '的下注上限');
      if (a.side === true && b.side !== true) out.push(nameOf(g, k) + '的邊注');
    };
    if (typeof Casino !== 'undefined') Casino.KINDS.forEach(k => { if (o(o(f.casino)[k]).open === true && o(o(t.casino)[k]).open === true) up('casino', o(f.casino), o(t.casino), k); });
    if (typeof HiCasino !== 'undefined') HiCasino.KEYS.forEach(k => { if (o(f.hs)[k] && o(t.hs)[k]) up('hi', o(f.hs), o(t.hs), k); });
    [['bar', o(f.food), o(t.food)], ['kitchen', o(f.food), o(t.food)], ['sofa', o(f.left), o(t.left)], ['coffee', o(f.left), o(t.left)]].forEach(([k, A, B]) => {
      if (o(A[k]).built === true && o(B[k]).built === true && n(A[k].lv) > n(B[k].lv)) out.push(nameOf('fac', k) + '的等級');
    });
    if (o(f.svip).open === true && o(t.svip).open === true && n(f.svip.lv) > n(t.svip.lv)) out.push(SVIP_NAME + '的包廂檔次');
    if (n(o(f.raid).guardLv) > n(o(t.raid).guardLv)) out.push('保全等級');
    const ta = Array.isArray(f.tables) ? f.tables : [], tb = Array.isArray(t.tables) ? t.tables : [];
    const nt = ta.filter((x, i) => tb[i] && (n(o(x).tableLevel) > n(o(tb[i]).tableLevel) || n(o(x).serviceLv) > n(o(tb[i]).serviceLv))).length;
    if (nt) out.push(nt + ' 張撲克桌的牌桌等級或座椅');
    const pa = o(f.policy), pb = o(t.policy);
    // 方針：日期是 YYYY-MM-DD 字串，可以直接比大小；另一份已經是更新的一天就不算少
    if (pa.pick && typeof pa.day === 'string' && (typeof pb.day !== 'string' || pb.day < pa.day || (pb.day === pa.day && pb.pick !== pa.pick))) out.push('今天選的經營方針');
    if (n(o(o(f.social).stats).helps) > n(o(o(t.social).stats).helps)) out.push('好友互助');
    if (mtDuo(f).some(k => !mtDuo(t).includes(k))) out.push('主桌筆記');   // 今晚主桌：發現的筆記只會變多（場次、加成本來就會變少，不比）
    return out;
  }

  // ---- 這份進度開了哪些桌（備份、玩家摘要用的短字串，最多 200 字）----
  // 例：p4;c:bj,bac;x:plo;h:hbj;l1.5;f:sofa,bar（p 撲克桌張數、c 娛樂桌、x 特殊桌、h 高額桌、l 左側擴建、f 設施）
  function openStr(d) {
    const x = owned(d);
    return ['p' + x.poker, 'c:' + x.casino.join(','), 'x:' + x.special.join(','), 'h:' + x.hi.join(','), 'l' + x.left, 'f:' + x.fac.join(',')].join(';').slice(0, 200);
  }

  // ---- 上傳前的保險（P13j）----
  // owned／lostIn 靠模組的桌子清單，模組沒載到時兩份都算成空的、看不出少了東西。這裡只看存檔原始欄位，不問任何模組：
  //   from 有、to 沒有的東西列出來（白話名稱；空的＝沒少）。開除過的荷官（firedIds）不算少
  const RAW_NAME = { casino: '娛樂桌', special: '特殊桌', hi: '高額桌', sofa: '沙發區', coffee: '咖啡櫃', bar: '吧台', kitchen: '廚房' };
  const RAW_BLOCK = { bbj: '壞牌彩池', suits: '四花色人物', avatar: '老闆造型', raid: '踢館和保全', social: '好友互助紀錄', friendVisit: '好友來店紀錄', policy: '經營方針' };   // 整塊不見才算
  // 注意：以後要關掉整個功能（例如 CONFIG_RAID.enabled 改成 false）之前，先來改這裡（RAW_BLOCK 和下面逐項比的地方）。
  //   功能關掉後，讀檔可能不再留那塊資料，所有人都會被判成「比雲端少」→ 不能上傳、一直跳視窗問
  //   今晚主桌：關掉總開關時 S.mt 原樣留著（js/mtgame.js sanitize），所以不會被擋；收攤模式也不可以把 S.mt 整塊、場數 n、筆記 duo 拿掉
  // 今晚主桌（S.mt）：打過幾場、認得的筆記。照讀檔清洗的規則整理過再比，壞掉的資料不會被當成「變少」
  const mtOf = d => (d && d.mt && typeof d.mt === 'object' && !Array.isArray(d.mt) ? d.mt : null);
  const mtDuo = d => { const m = mtOf(d); return m && Array.isArray(m.duo) ? m.duo.filter(k => CONFIG_MAINTABLE.duos.some(x => x.join('+') === k)) : []; };
  const mtGames = d => { const m = mtOf(d), v = m ? m.n : 0; return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1e6, Math.floor(v))) : 0; };
  function rawLost(from, to) {
    const o = v => (v && typeof v === 'object' ? v : {}), f = o(from), t = o(to), out = [];
    const nm = (g, k) => { try { return nameOf(g, k) || RAW_NAME[g]; } catch (e) { return RAW_NAME[k] || RAW_NAME[g] || k; } };
    const n = d => (Array.isArray(d.tables) ? Math.min(d.tables.length, CONFIG.table.maxTables) : 0);
    if (n(f) > n(t)) out.push((n(f) - n(t)) + ' 張撲克桌');
    const each = (a, b, has, g) => Object.keys(o(a)).forEach(k => { if (has(o(a)[k]) && !has(o(b)[k])) out.push(nm(g, k)); });
    const isObj = v => !!v && typeof v === 'object', open = v => isObj(v) && v.open === true, built = v => isObj(v) && v.built === true;
    each(f.casino, t.casino, open, 'casino');
    each(f.xt, t.xt, isObj, 'special');
    each(f.hs, t.hs, isObj, 'hi');
    const ph = d => (Number(o(d.left).phase) || 0) + (isObj(o(d.left).build) ? 0.5 : 0);
    if (Math.ceil(ph(f)) > Math.ceil(ph(t))) out.push(leftName(ph(f)));
    each(f.left, t.left, built, 'fac');
    each(f.food, t.food, built, 'fac');
    if (open(f.svip) && !open(t.svip)) out.push(SVIP_NAME);
    if (o(f.cats).orange && !o(t.cats).orange) out.push('店貓');
    Object.keys(RAW_BLOCK).forEach(k => { if (isObj(f[k]) && !isObj(t[k])) out.push(RAW_BLOCK[k]); });
    const ids = d => (Array.isArray(d.dealers) ? d.dealers.filter(isObj).map(x => x.id) : []), left = ids(t).concat(arr(t.firedIds));
    const gone = ids(f).filter(x => !left.includes(x)).length;
    if (gone) out.push(gone + ' 位荷官');
    if (mtOf(f) && !mtOf(t)) out.push('今晚主桌');
    else if (mtGames(f) > mtGames(t)) out.push('今晚主桌打過的場次');
    if (mtDuo(f).some(k => !mtDuo(t).includes(k))) out.push('主桌筆記');
    return [...new Set(out)];
  }
  // 「明明接著雲端玩、東西卻變少」時，自動換成雲端那份只試一次（10 分鐘內）：換了還是少，再換也沒用，會一直重新整理 → 改成問玩家
  function firstRescue() {
    const k = 'pokerclub_rescue';
    try {
      const t = Number(sessionStorage.getItem(k)) || 0, now = Date.now();
      if (t && now >= t && now - t < 600e3) return false;
      sessionStorage.setItem(k, String(now));
      return true;
    } catch (e) { return false; }
  }
  // 已知雲端那份的內容（比對時讀到的、或上次上傳成功的）。玩家自己選了比較舊的那份、老闆的還原單 → 清成 null（這次不比）
  let cloudHas = null;      // { uid, data }

  // 選擇視窗用的桌名：娛樂桌（含高額桌）、特殊桌、擴建
  function namesOf(d) {
    const o = owned(d);
    return {
      casino: o.casino.map(k => nameOf('casino', k)).concat(o.hi.map(k => nameOf('hi', k))),
      special: o.special.map(k => nameOf('special', k)).concat(o.svip ? [SVIP_NAME] : []),
      build: (o.left ? [leftName(o.left)] : []).concat(o.fac.map(k => nameOf('fac', k))),
    };
  }

  // ---- 進度線 ----
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : [];
  const cap = a => a.slice(0, A.lineageMax);
  // 加上「最後確定同步成功」的代號：斷線很久、代號多到擠掉舊的（lineageMax），還是認得雲端那份是自己的前身
  const lineage = d => arr(d.hist).concat(arr(d.roots), arr([d.syncedId]));
  const isClean = s => !!s.saveId && s.rev === s.sentRev;     // 上次送出後沒有新進度
  // 準備送出：有新進度就換一個新代號；rev 會 +1（存本機），sentRev 記成同一個數字
  function markSent(s) {
    let undo = null;
    if (!isClean(s)) {
      const id = newId(), old = s.saveId, oldRev = s.sentRev;
      s.saveId = id; s.hist = cap([id].concat(arr(s.hist)));
      // 確定沒送到雲端時把代號收回：斷線時每分鐘失敗一次，才不會把真正送到過的代號擠掉
      undo = () => { if (s.saveId === id) { s.saveId = old; s.sentRev = oldRev; } s.hist = arr(s.hist).filter(x => x !== id); };
    }
    s.sentRev = (s.rev || 0) + 1;
    Game.save();
    s.sentRev = s.rev;
    return undo;
  }

  // ---- 小工具：讀寫 localStorage（一律 try/catch，壞了、滿了都不影響遊戲）----
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* 忽略 */ } };
  const lsJson = k => { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } };
  const KEY = s => CONFIG.save.key + s;
  const logErr = (kind, msg) => { try { ErrLog.add(kind, msg); } catch (e) { /* 紀錄檔沒載到、或執行到一半出錯：不影響 */ } };

  // ---- 被放棄的那份留在本機（T12：最近 2 份，_prev 最新、_prev2 前一份；不花雲端額度，沒網路也有）----
  // 刪帳號、登出、重置時一起清（Game.clearSave）。空間不夠存正式存檔時，state.js 會先丟掉這兩份
  // why：'pick' 玩家在視窗選的、'auto' 沒問就換的。自動換的不蓋掉 7 天內玩家選掉的那份（那份比較可能要救），改放第二格
  // 每份另外記 v（存檔格式）、sst（模擬到的伺服器時間）、up（雲端備份 savebak 的 e 格送到了沒，flushBak 會補送）
  function keepPrev(data, from, why, v, sst) {
    const key = Game.prevKey(), key2 = key + '2';
    const item = JSON.stringify({ at: Date.now(), uid: (data && data.ownerUid) || null, from, why, v: v || null, sst: sst || 0, up: false, data });
    const old = lsGet(key);
    let keepOld = false;
    try {
      const o = JSON.parse(old || 'null');
      keepOld = why === 'auto' && !!o && o.why === 'pick' && Date.now() - o.at < 7 * 86400000;
    } catch (e) { /* 舊的壞了：直接換掉 */ }
    bakPending = true;
    if (keepOld) { lsSet(key2, item); return; }
    if (old) { if (!lsSet(key2, old)) lsDel(key2); }   // 舊的往後挪一格（放不下就丟掉第二格，最新的比較重要）
    if (!lsSet(key, item)) { lsDel(key2); lsSet(key, item); }
  }

  // ---- T12 雲端自動備份 savebak/{uid}/b/{格}（docs/測試後台與存檔帶上架.md A6-2）----
  // 每日 d0～d6：當天（遊戲的一天，早上 5 點換日）第一次跟雲端比對時，把雲端原本那份存到「星期幾」那格。開遊戲本來就要讀它，不多花讀取
  // 出事前 e0～e4（輪流蓋）：自動換成雲端、玩家在視窗選了一份、存檔版本升級時，把即將被丟掉的那份存起來
  // 備份拿掉好友快取（別人的資料）；超過規則上限（20 萬字）就不備份。失敗都安靜略過，不影響遊戲
  const BAK_MAX = 200000;
  const numOr0 = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  // fixId（T15）：套用補償單／還原單前的那份記下單號，後台「復原這次」找得到是哪一份
  function bakDoc(data, v, why, sst, fixId) {
    if (!data || typeof data !== 'object') return null;
    const d = Object.assign({}, data);
    delete d.friendCache;
    let str;
    try { str = JSON.stringify(d); } catch (e) { return null; }
    if (!str || str.length > BAK_MAX) { if (str) console.warn('備份太大（' + str.length + ' 字，上限 ' + BAK_MAX + '），這次不備份：' + why); return null; }
    const ver = Number.isInteger(v) && v >= 1 && v <= 100 ? v : Gate.verOf(d);
    const b = { data: str, v: ver, why, life: numOr0(d.lifetimeEarned), coins: numOr0(d.coins), open: openStr(d), sst: numOr0(sst) };
    if (typeof fixId === 'string' && fixId) b.fix = fixId.slice(0, 40);
    return b;
  }
  // e 格輪到哪一格（記在這台；第一次用隨機一格開始，兩台裝置比較不會一直蓋同一格）
  function nextE() {
    let n = Number(lsGet(KEY('_bakn')));
    if (!Number.isInteger(n) || n < 0 || n > 4) n = Math.floor(Math.random() * 5);
    lsSet(KEY('_bakn'), String((n + 1) % 5));
    return n;
  }
  function bakEvent(data, why, v, sst) {
    const b = bakDoc(data, v, why, sst);
    if (!b || !Cloud.user || deleting) return Promise.resolve(false);
    return Cloud.track.putBak('e' + nextE(), b).then(() => true, e => (e && e.code === 'permission-denied' ? 'denied' : false));
  }
  // 遊戲的一天（台灣時間早上 5 點換日）是星期幾 → d0～d6
  const weekdayOf = day => new Date(day + 'T00:00:00Z').getUTCDay();
  let bakDayTried = '';
  function bakDaily(doc) {
    const now = Cloud.serverEstimate();
    if (now == null || !Cloud.user || deleting) return;
    const day = Cloud.twDay(now), mark = Cloud.user.uid + '|' + day;
    if (bakDayTried === mark || lsGet(KEY('_bakday')) === mark) return;
    bakDayTried = mark;
    const b = bakDoc(doc.data, doc.v || 1, 'day', doc.simServerTime || doc.data.simServerTime);
    if (!b) return;
    // 被規則拒絕（別台今天已經備份過＝20 小時內不能再蓋、或規則還沒發布）也記下來，今天不再試
    Cloud.track.putBak('d' + weekdayOf(day), b).then(() => lsSet(KEY('_bakday'), mark), e => { if (e && e.code === 'permission-denied') lsSet(KEY('_bakday'), mark); });
  }
  // 存檔版本升級：雲端那份是舊版本存的、這次會被新版本蓋掉 → 先備份一份（同一個帳號同一版只做一次）
  const bakUpDone = new Set();
  function bakUpgrade(doc) {
    const v = doc.v || 1, mark = Cloud.user.uid + '|' + v + '>' + A.saveVersion;
    if (v >= A.saveVersion || bakUpDone.has(mark)) return;
    bakUpDone.add(mark);
    bakEvent(doc.data, 'upgrade', v, doc.simServerTime);
  }
  // 本機留的被放棄那份，還沒送上雲端的補送（自動換成雲端時會重新整理，來不及送；換完、比對完再送）
  // 只送這個帳號自己的（換帳號時被放棄的是另一個帳號的進度，寫不進那個帳號的備份）
  let flushing = false, bakPending = true;   // bakPending：可能有還沒送的（開機時先當作有，看過一次沒有就不再每 15 秒讀）
  let bakNextTry = 0;                        // 送失敗後等一下再試（沒網路、規則還沒發布時不要每 15 秒送一次）
  async function flushBak(now) {
    if (flushing || !bakPending || !reconciled || deleting || !Cloud.user) return;
    if (!now && Date.now() < bakNextTry) return;
    flushing = true;
    bakPending = false;
    try {
      for (const k of [Game.prevKey(), Game.prevKey() + '2']) {
        const x = lsJson(k);
        if (!x || x.up !== false || !x.data || (x.uid && x.uid !== Cloud.user.uid)) continue;
        const ok = await bakEvent(x.data, x.why === 'pick' ? 'pick' : 'adopt', x.v, x.sst);
        // 沒網路：5 分鐘後再送；被規則拒絕（規則還沒發布）：1 小時後再送，免得每位玩家一直白寫
        if (ok !== true) { bakPending = true; bakNextTry = Date.now() + (ok === 'denied' ? 3600000 : 5 * 60000); break; }
        const y = lsJson(k);                 // 送的期間可能被換掉：同一份才標成送到了
        if (y && y.at === x.at) { y.up = true; lsSet(k, JSON.stringify(y)); }
      }
    } finally { flushing = false; }
  }

  // ---- 桌子變少了（A6-1，T4）：放棄的那份桌子比較多 → 記下來，下次寫玩家摘要 players 時帶上 open／lostAt／lost ----
  function recordLost(uid, lost, dropped) {
    if (!uid || !lost.length) return;
    const now = Cloud.serverEstimate();
    lsSet(KEY('_lost'), JSON.stringify({ uid, at: now != null ? now : Date.now(), lost: lost.join('、').slice(0, 200), open: openStr(dropped) }));
  }

  // ---- T4 玩家摘要 players/{uid}（docs/測試後台與存檔帶上架.md A1）：開遊戲（比對完）寫一次，開著時每 30 分鐘一次 ----
  // 規則限 10 分鐘才能再寫：開遊戲時先讀一次自己那份（拿 first、days、上次寫的時間），太近就等到時間到再寫
  // 寫失敗（沒網路、規則還沒發布、太快）一律安靜，晚一點再試，不影響遊戲
  const PL_EVERY = 30 * 60000, PL_GAP = 10 * 60000 + 30000;
  let plPrev, plUid = null, plNext = 0, plBusy = false;   // plPrev：undefined＝還沒讀過、null＝雲端沒有
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  // 台灣日期（UTC+8，半夜 12 點換日；跟遊戲的「一天」不同，留存統計用日曆日）
  const twDate = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
  function platOf() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    let p = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ? 'ios'
      : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'win' : /Macintosh/.test(ua) ? 'mac' : /Linux|CrOS/.test(ua) ? 'linux' : 'other';
    if (/ Line\//.test(ua)) p += '-line';
    else if (/FBAN|FBAV|Instagram/.test(ua)) p += '-fb';
    else { try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) p += '-app'; } catch (e) { /* 忽略 */ } }
    return p.slice(0, 20);
  }
  function playerDoc(prev, u, now) {
    const s = st(), n = v => numOr0(v), int = v => (Number.isInteger(v) ? v : Math.round(n(v)));
    const days = (prev && Array.isArray(prev.days) ? prev.days.filter(x => typeof x === 'string' && DATE_RE.test(x)) : []).concat([twDate(now)]);
    const doc = {
      // 時間一律取整數毫秒：Firestore 存到微秒，帶小數的讀回來會對不上，規則「first 不能改」就永遠擋住之後的寫入（Thor 12/22）
      first: Math.floor(prev && n(prev.first) > 0 ? prev.first : Math.min(n(u.created) > 0 ? u.created : now, now - 1000)),
      days: [...new Set(days)].sort().slice(-60),
      ver: (typeof CHANGELOG !== 'undefined' && CHANGELOG[0] && String(CHANGELOG[0].id).slice(0, 20)) || '?',
      fmt: A.saveVersion, plat: platOf(), g: !u.isAnonymous,
      life: n(s.lifetimeEarned), coins: n(s.coins), hands: n(s.totalHands), tier: int(s.fameTierLv || 1),
      tables: Array.isArray(s.tables) ? s.tables.length : 0, play: Math.round(n(s.playSec)), rate: Math.round(n(s.lastM)),
    };
    if (typeof s.gameId === 'string' && Cloud.ID_RE.test(s.gameId) && s.gameIdUid === u.uid) doc.gid = s.gameId;
    if (typeof Names !== 'undefined') {
      // 店名：規則的 validName 不收 < > " \ 和換行，最多 80 bytes
      let nm = String(Names.clubName(s) || '').replace(/[<>"\\\n\r]/g, '').trim();
      while (nm && new TextEncoder().encode(nm).length > 80) nm = nm.slice(0, -1);
      if (nm) doc.name = nm;
    }
    if (Gate.isDev()) doc.dbg = true;
    // 桌子變少了：這次有新的一筆就用新的，沒有就沿用雲端那份原本記的（整份覆蓋寫入，不帶會被洗掉）
    const L = lsJson(KEY('_lost'));
    const rec = L && L.uid === u.uid && typeof L.lost === 'string' ? L : prev && typeof prev.lost === 'string' ? prev : null;
    if (rec) {
      doc.lost = rec.lost.slice(0, 200);
      if (n(rec.lostAt || rec.at) > 0) doc.lostAt = Math.floor(Math.min(n(rec.lostAt || rec.at), now - 1000));   // 不能比伺服器現在晚
      if (typeof rec.open === 'string') doc.open = rec.open.slice(0, 200);
    }
    return doc;
  }
  async function playerTick(force) {          // force：測試用，不等下一次的時間
    const u = Cloud.user;
    if (plBusy || !reconciled || deleting || Gate.halted || !u || Tab.idle || (!force && Date.now() < plNext)) return;
    const now = Cloud.serverEstimate();
    if (now == null) return;
    plBusy = true;
    try {
      if (plPrev === undefined || plUid !== u.uid) { plPrev = await Cloud.track.getPlayer(); plUid = u.uid; }
      if (Cloud.user !== u || deleting) return;
      const since = plPrev && n0(plPrev.last) ? Cloud.serverEstimate() - plPrev.last : Infinity;
      if (since < PL_GAP) { plNext = Date.now() + (PL_GAP - since); return; }   // 上次寫的時間太近（例如剛重新整理）：等到 10 分鐘再寫
      const doc = playerDoc(plPrev, u, Cloud.serverEstimate());
      await Cloud.track.putPlayer(doc);
      plPrev = Object.assign({}, doc, { last: Cloud.serverEstimate() });
      const L = lsJson(KEY('_lost'));
      if (L && L.uid === u.uid && doc.lost === L.lost) lsDel(KEY('_lost'));   // 已經寫上去了（之後沿用雲端那份）
      plNext = Date.now() + PL_EVERY;
    } catch (e) {
      plPrev = undefined;                    // 下次重讀（可能是被拒：時間、first 對不上）
      plNext = Date.now() + (e && e.code === 'permission-denied' ? 3600000 : 2 * 60000);   // 被拒（規則還沒發布、時間對不上）：1 小時後再試，免得白讀白寫
    } finally { plBusy = false; }
  }
  const n0 = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

  // ---- T14 補償單 fix/{uid}/items（docs/測試後台與存檔帶上架.md A6-5 第 5 步）----
  // 跟雲端比對完才查「待領」的單：開遊戲 1 次、之後每 30 分鐘 1 次；被規則拒絕（規則還沒發布）1 小時後再試。過期的不套用
  // 存檔裡已經有這個單號（S.fixDone）→ 只補標記（跟存檔同一筆交易），不再給一次；其他的交給 FixUI 開視窗，玩家按「收下」才套用（fixApply）
  const FIX_EVERY = 30 * 60000;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let fixNext = 0, fixBusy = false, fixing = false;
  async function fixTick(force) {             // force：測試用，不等下一次的時間
    const u = Cloud.user;
    if (fixBusy || fixing || !reconciled || deleting || Gate.halted || !u || Tab.idle || typeof Fix === 'undefined' || (!force && Date.now() < fixNext)) return;
    if (Cloud.serverEstimate() == null) return;
    fixBusy = true;
    try {
      const list = await Cloud.fix.list();
      if (Cloud.user !== u || deleting) return;
      fixNext = Date.now() + FIX_EVERY;
      const now = Cloud.serverEstimate();
      const live = (list || []).filter(f => f && f.st === 'wait' && Fix.ok(f) && f.exp > now);
      const done = arr(st().fixDone);
      for (const f of live.filter(x => done.includes(x.id))) {
        FixUI.drop(f.id);
        if (sending) await sending;
        if (busy || fixing || !reconciled || Cloud.user !== u) { fixNext = Date.now() + 2 * 60000; break; }
        if (!(await track(upload(f.id)))) fixNext = Date.now() + 2 * 60000;   // 沒送到：等一下再補
      }
      const todo = live.filter(x => !done.includes(x.id));
      // T15 還原單：先讀要還原的那份備份（gmbak，每張 1 次讀取）才給玩家看差異；讀不到、壞掉的這次先不給，下次再試
      for (const f of todo.filter(x => x.kind === 'restore')) {
        try { f._bak = Fix.readBak(await Cloud.fix.bak(f.bak)); } catch (e) { f._bak = null; }
        if (!f._bak) console.warn('還原單 ' + f.id + ' 的備份讀不到或壞掉了，先不給玩家看');
        if (Cloud.user !== u || deleting) return;
      }
      FixUI.offer(todo.filter(x => x.kind !== 'restore' || x._bak));
    } catch (e) {
      fixNext = Date.now() + (e && e.code === 'permission-denied' ? 3600000 : 2 * 60000);
    } finally { fixBusy = false; }
  }
  // 玩家按「收下」：先備份（e 格 why 'fix'）→ 在這份進度的複本上套用 → 「存檔＋單子標已領」同一筆交易上傳 → 成功才換成套用後的那份
  //   回傳 'ok' 金幣版已經加好、'reload' 桌子版存好了要重新整理、'gone' 單子已經不是待領（別台領了、老闆取消了）、
  //   'bad' 單子套不上、'noroom' 這台裝置存不進去（單子還是待領）、'fail' 沒網路或正在忙（單子還是待領，玩家可以再按）
  //   確定被拒（沒送出、規則拒絕、額度用完、真的被別台搶先）→ 本機不動；收到 fix-gone/conflict 先讀雲端，saveId 是自己這份就當成功
  //   結果不明（逾時、送出後斷線、讀不到雲端）→ 本機照樣套用並記單號、同步點不動：雲端有收到就一致，沒收到 fixTick 只補標記，不多給也不漏給
  // 判斷補償單過期用的時間：和 fixTick 一樣用伺服器時間的估計（還沒拿到就用這台的時鐘）
  const fixNow = () => { const t = Cloud.serverEstimate(); return t != null ? t : Date.now(); };
  async function fixApply(f) {
    const u = Cloud.user;
    if (!reconciled || deleting || Gate.halted || !u || Tab.check()) return 'fail';
    for (let i = 0; (busy || fixing) && i < 50; i++) await sleep(200);
    if (busy || fixing || !reconciled || Cloud.user !== u) return 'fail';
    busy = true; fixing = true;
    try {
      if (sending) await sending;
      if (!reconciled || Cloud.user !== u || Game.saveDisabled()) return 'fail';
      const s = st();
      if (arr(s.fixDone).includes(f.id)) return (await upload(f.id)) ? 'ok' : 'fail';   // 已經套用過：只補標記
      if (f.exp && f.exp <= fixNow()) return 'exp';
      const saved = Game.save();
      const base = Game.snapshot();
      const r = Fix.apply(base, f);
      if (!r) return 'bad';
      // P13j：桌子版、還原版要換掉整份本機存檔 → 先確認這台放得下，才去雲端把單子標成已領。放不下就什麼都不做，單子還是待領
      const whole = f.kind === 'item' || f.kind === 'restore';
      if (Gate.halted || Tab.idle) return 'fail';
      if (whole && !(saved && Game.roomFor(JSON.stringify(r.data).length + 1000))) return 'noroom';
      if (f.kind !== 'restore' && cloudHas && cloudHas.uid === u.uid && rawLost(cloudHas.data, r.data).length) return 'fail';   // P13j：還原單才可以變少
      const b = bakDoc(base, Gate.mine(), f.kind === 'restore' ? 'restore' : 'fix', s.simServerTime, f.id);
      if (b) { try { await Cloud.track.putBak('e' + nextE(), b); } catch (e) { return 'fail'; } }
      if (!reconciled || Cloud.user !== u) return 'fail';
      const d = r.data, id = newId(), t0 = performance.now();
      d.fixDone = [f.id].concat(arr(d.fixDone).filter(x => x !== f.id)).slice(0, 50);   // 還原單：d.fixDone 已經是「現在＋備份」合併的
      d.ownerUid = u.uid; d.saveId = id; d.hist = cap([id].concat(arr(s.hist)));
      d.rev = (s.rev || 0) + 1; d.sentRev = d.rev; d.syncedRev = d.rev; d.syncedId = id; d.syncedPlaySec = d.playSec || 0;
      let unsure = false, wrote = false;
      try { await Cloud.save(d, s.simServerTime, lineage(s), f.id); }
      catch (e) {
        cloudError = (e && e.code) || '上傳失敗';
        const code = e && e.code;
        if (code === 'newer' && Cloud.user === u) { reconciled = false; Gate.stop(); return 'fail'; }
        // fix-gone／conflict 不一定是「沒寫進去」：Firestore 的交易遇到網路錯誤會自己重跑整筆，
        // 第一次其實已經寫進雲端、只是回應丟了 → 重跑時讀到單子已領（或雲端已經是自己這份）就丟這兩個錯。
        // 所以先讀一次雲端：是剛剛自己要寫的那份（saveId 一樣）＝其實成功；讀不到＝結果不明；別的那份才是真的被拒
        let cloudIs = 'other';
        if (code === 'fix-gone' || code === 'conflict') {
          try { const c = await Cloud.load(); cloudIs = c && !c.newer && c.data && c.data.saveId === id ? 'mine' : 'other'; }
          catch (e2) { cloudIs = 'unknown'; }
          if (Cloud.user !== u) return 'fail';
        }
        if (cloudIs === 'mine') wrote = true;
        // 確定沒寫進雲端（還沒送出、或伺服器明確拒絕）：本機不動
        const rejected = !wrote && cloudIs !== 'unknown' && (!!(e && e.notSent === true) || ['fix-gone', 'permission-denied', 'conflict', 'resource-exhausted'].includes(code));
        if (wrote) { /* 其實成功：照下面成功的路走 */ }
        else if (rejected) {
          // 單子已經不是待領、或雲端被別台改過：重新比對（別台可能剛領了，接過來才看得到）
          if ((code === 'fix-gone' || code === 'conflict') && Cloud.user === u && !deleting) { reconciled = false; setTimeout(step, 0); }
          if (code === 'fix-gone') return 'gone';
          if (code === 'permission-denied' && f.exp && f.exp <= fixNow() + 60000) return 'exp';   // 視窗開著時過期了
          return 'fail';
        } else {
        // 結果不明（例如逾時、送出後才斷線）：雲端可能已經收到（存檔＋單子已領）。
        // 本機照樣換成套用後那份、記住單號，但「確定傳到雲端」的同步點不動：
        //   雲端有收到 → 兩邊同一份（saveId 一樣），下次上傳直接蓋過去；
        //   雲端沒收到 → 單子還是待領、本機已有單號 → fixTick 只補標記，不會再給、也不會在「找到兩份進度」時弄丟（A6-5 第 5 步）
          if (Cloud.user !== u) return 'fail';
          unsure = true;
          d.syncedId = s.syncedId || null; d.syncedRev = s.syncedRev || 0; d.syncedPlaySec = s.syncedPlaySec || 0;
        }
      }
      if (Cloud.user !== u) return 'fail';
      if (!unsure) { lastCloudSave = Date.now(); cloudError = ''; }
      if (whole) {                           // 桌子版、還原版：換成套用後那份，重新整理（新開的桌、擴建要重畫）
        if (typeof MtGame !== 'undefined') MtGame.beforeSwap(false);   // 今晚主桌開著就先關掉
        Game.disableSave();
        // 剛剛試過放得下，還是寫不進（很少見）：雲端那份和單子是同一筆，不會多給 → 停在說明畫面，不要一直重新整理
        //   下次開機：這台沒有還沒上傳的花費 → 自動用雲端；有的話本來會跳「找到兩份進度」，玩家選這台裝置，補償的桌子就沒了
        //   → 用 markFix 記下來，下次自動用雲端（reconcile）。例外：記號也寫不進、之後又花了錢或玩超過 3 分鐘 → 還是會問（視窗會寫選這台會少哪張桌、建議雲端）
        if (!Game.putRaw(JSON.stringify(d))) {
          if (lastSpend < t0) markFix({ uid: u.uid, id, ps: d.playSec || 0 });
          reconciled = false; Gate.stop('noroom'); return 'reload';
        }
        if (!unsure) actReset(id, Infinity);
        location.reload();
        return 'reload';
      }
      // 金幣版：直接改現在這份（等待上傳的這幾秒照常有收入）。只動現金，累計收入不變
      s.coins = f.kind === 'coins' ? (s.coins || 0) + f.coins : Math.max(0, (s.coins || 0) - f.coins);
      s.fixDone = d.fixDone; s.saveId = id; s.hist = d.hist;
      s.rev = Math.max(s.rev || 0, d.rev); s.sentRev = d.rev;
      if (!unsure) { s.syncedId = id; s.syncedRev = d.rev; s.syncedPlaySec = d.playSec || 0; actReset(id, t0); }
      Game.save();
      if (typeof Scene !== 'undefined') Scene.render();
      return unsure ? 'unsure' : 'ok';
    } finally { busy = false; fixing = false; }
  }
  // 玩家按「不要」（已經再確認過）：單子標成 no。
  // 被規則拒絕不一定是「已經處理過」（規則還沒發布、過期也會被拒）：重新讀一次單子再決定
  //   回傳 'ok'、'gone'（別台已經領／不要／被取消）、'exp'（過期）、'fail'（連不上、或不知道為什麼，單子還是待領）
  async function fixRefuse(f) {
    if (f.kind === 'takeback') return 'fail';    // 更正單不能不要（規則也擋）
    try { await Cloud.fix.mark(f.id, 'no'); return 'ok'; }
    catch (e) {
      if (!e || e.code !== 'permission-denied') return 'fail';
      try {
        const x = await Cloud.fix.get(f.id);
        if (!x || x.st !== 'wait') return 'gone';
        if (x.exp && x.exp <= fixNow() + 60000) return 'exp';
      } catch (e2) { /* 讀不到：當作不知道 */ }
      return 'fail';
    }
  }

  // ---- 同步後本機有沒有花過錢（12/22 修 3 分鐘規則）----
  // 記在另一個 localStorage 位置（不是存檔欄位，不用升存檔版本）：{ id: 當時的同步點 syncedId, n: 1＝之後花過錢／做過選擇 }
  // 判斷（C＝雲端那份）：
  //   n＝1 → 花過（還沒上雲端）
  //   n＝0 而且同步點是本機這份的、或雲端那份已經包含它（本機存檔被退回比較舊的也一樣）→ 沒花過
  //   n＝0 但同步點對不上兩邊 → 不知道 → 當作花過，交給玩家選
  //   沒有紀錄（這版之前就留下的進度、存不下）→ 照以前的規則（升級差異 lostUp 已經看得到大部分花錢買的東西）
  let actMark = null, lastSpend = -1;
  // 補償已經進了雲端、這台卻寫不進去（fixApply 最後一步）的記號：{ uid, id 雲端那份的代號, ps 那時玩了幾秒 }
  //   雲端那份＝「當時這台的整份進度＋補償」，這台沒上傳的花費也在裡面。所以之後沒再花錢、只多玩一下子 → 直接用雲端，不會少東西
  //   本機可能就是滿的，所以 sessionStorage 也記一份。之後花過錢就拿掉（交給玩家選）
  //   sessionStorage 每個分頁各一份，別的分頁花了錢拿不掉這個分頁的 → 記下「本機那份有沒有寫成」（ls）：寫成了、現在卻不見＝別的分頁花過錢 → 不算數
  const FIXK = () => KEY('_fixm');
  function markFix(o) {
    if (!o) { lsDel(FIXK()); try { sessionStorage.removeItem(FIXK()); } catch (e) { /* 忽略 */ } return; }
    const ls = lsSet(FIXK(), JSON.stringify(o));
    try { sessionStorage.setItem(FIXK(), JSON.stringify(Object.assign({ ls }, o))); } catch (e) { /* 忽略 */ }
  }
  function fixInCloud(s, C) {
    let m = lsJson(FIXK());
    if (!m) { try { m = JSON.parse(sessionStorage.getItem(FIXK()) || 'null'); } catch (e) { /* 忽略 */ } if (m && m.ls) return false; }
    if (!m || typeof m.id !== 'string' || !Cloud.user || m.uid !== Cloud.user.uid) return false;
    // 雲端那份本來就包含這台當時的全部 → 這台現在有、雲端沒有的，都是之後才買的（桌子、升級 localMore／localSoft 已經看過，這裡補荷官、保全、店貓這些原始欄位和場務經理）
    if (rawLost(s, C).length || (s.manager === true && C.manager !== true)) return false;
    const more = (s.playSec || 0) - m.ps;
    return lineage(C).includes(m.id) && !lineage(s).includes(m.id) && more >= 0 && more <= A.smallForkSec;
  }
  function spent() {
    lastSpend = performance.now();
    markFix(null);
    const s = st();
    if (!s) return;
    const id = s.syncedId || '';
    if (actMark === id) return;              // 這個同步點已經記過
    if (lsSet(KEY('_act'), JSON.stringify({ id, n: 1 }))) actMark = id;
  }
  function actReset(id, since) {
    const n = lastSpend >= since ? 1 : 0;    // 送出這份之後又花了錢：那筆還沒上雲端
    if (lsSet(KEY('_act'), JSON.stringify({ id: id || '', n }))) actMark = n ? (id || '') : null;
  }
  function spentSinceSync(s, C) {
    const x = lsJson(KEY('_act'));
    if (!x || typeof x.id !== 'string') return false;
    if (x.n !== 0) return true;
    return !(x.id === (s.syncedId || '') || (!!x.id && !!C && lineage(C).includes(x.id)));
  }

  // ---- 把雲端那份放進本機，重新整理載入 ----
  // why：本機這份有還沒上傳的進度、要被放棄（'pick'／'auto'）→ 先留一份
  function adoptCloud(doc, why) {
    if (Gate.localNewer()) { Gate.stop(); return; }   // T0：另一個分頁已經用新版存過本機 → 不能蓋掉
    if (Tab.check() && Tab.resume()) return;          // T11：輪到別的分頁了 → 不能蓋掉它的進度
    reconciled = false;                      // 重新整理前不要再上傳
    const d = Object.assign({}, doc.data);
    delete d.baseFmt;                        // T0：這份就是雲端的，不用再跟雲端比版本
    d.fmt = Math.max(Gate.verOf(d), doc.v || 1);
    d.ownerUid = Cloud.user.uid;
    d.rev = d.rev || 0;
    d.syncedRev = d.rev;
    d.sentRev = d.rev;                       // 接過來之後還沒有新進度
    d.syncedId = d.saveId || null;
    d.syncedPlaySec = d.playSec || 0;
    d.saveId = d.saveId || newId();
    d.hist = cap(arr(d.hist).length ? arr(d.hist) : [d.saveId]);
    d.roots = cap([d.saveId].concat(arr(d.roots).filter(x => x !== d.saveId)));  // 記下「從這份接過來」
    d.simServerTime = doc.simServerTime || d.simServerTime || null;
    if (typeof MtGame !== 'undefined') MtGame.beforeSwap(true);   // 今晚主桌開著就先關掉，重新整理後說一聲
    Game.disableSave();
    const mine = why && hasProgress(st()) ? Game.snapshot() : null;
    if (!Game.putRaw(JSON.stringify(d))) {   // P13j：沒寫進去還重新整理的話，下次開機又會走到這裡，一直重整 → 停在說明畫面；本機、雲端都不動
      logErr('換成雲端那份失敗', '本機存不進去');
      Gate.stop('noroom');
      return;
    }
    actReset(d.syncedId, Infinity);          // 接過來的這份就是同步點，之後還沒花錢
    markFix(null);
    if (mine) {
      keepPrev(mine, 'local', why, Gate.verOf(mine), mine.simServerTime);   // 正式存檔先寫好，再用剩下的空間留備份（重新整理、比對完再補送雲端 e 格）
      if (why !== 'restore' && (!mine.ownerUid || mine.ownerUid === Cloud.user.uid)) recordLost(Cloud.user.uid, lostIn(mine, doc.data), mine);   // 換帳號時被放棄的是別的帳號的，不記在這個帳號；還原贏過舊進度不算「桌子變少了」
    }
    location.reload();
  }

  // ---- 本機與雲端比對（一定要在 busy 鎖裡呼叫）----
  async function reconcile() {
    const uid = Cloud.user.uid;
    const s = st();
    const doc = await Cloud.load();
    if (doc && doc.newer) { Gate.stop(); return; }   // T0：雲端是比較新的版本存的 → 停住，不接收也不上傳
    if (!doc || !doc.data) {                 // 雲端沒有 → 本機這份就是這個帳號的
      s.ownerUid = uid;
      s.baseFmt = null;
      cloudHas = null;
      reconciled = true;
      return uploadNow();
    }
    bakDaily(doc);                           // T12：今天第一次比對 → 雲端原本那份存到每日備份（還沒上傳，內容是蓋掉前的）
    bakUpgrade(doc);                         // T12：雲端是舊版本存的、等一下會被新版本蓋掉 → 先備份
    const C = doc.data;
    let fork = false;                        // 雲端從本機的同步點長出來（雲端比較新）
    const cid = typeof C.saveId === 'string' ? C.saveId : null;
    // T0：本機被比雲端舊的網頁存過（B5-5）→ 本機雖然是接著雲端玩的，但可能少了新東西，不能直接蓋掉雲端
    const washed = s.baseFmt != null && (doc.v || 1) > s.baseFmt;
    const localMore = lostIn(s, C), cloudMore = lostIn(C, s);   // 用雲端會少的、用本機會少的（T11：有就一定問）
    // P13j：本機是接著雲端玩的，照理不會比雲端少 → 再用原始欄位看一次（上面那行看不到模組沒載到、保全…）
    const next = s.ownerUid === uid && !washed && (!cid || lineage(s).includes(cid));
    if (next) rawLost(C, s).forEach(x => { if (!cloudMore.includes(x)) cloudMore.push(x); });
    const auto = !(next && cloudMore.length) || firstRescue();   // 可不可以不問就換成雲端
    const localSoft = lostSoft(s, C), cloudSoft = lostSoft(C, s);   // 荷官、荷官等級、盲注：只在分岔時才因此問
    // T15 還原次數：同一個帳號，次數大的那份一定贏（老闆幫他還原過、他自己按了確定），不問玩家。
    //   雲端比較大 → 這台是還原前的舊進度 → 換成雲端（這台的留一份在本機＋雲端 e 格）；本機比較大 → 本機蓋過雲端（雲端那份備份起來）
    const rnL = restoreNOf(s), rnC = restoreNOf(C);
    if (s.ownerUid === uid && rnL !== rnC) {
      if (rnC > rnL) return adoptCloud(doc, 'restore');
      return keepLocal(uid, doc, [cid], 'restore');   // 雲端可能是還原前那份（桌子比較多）：不問，照樣蓋過去
    }
    if (s.ownerUid === uid) {
      if (!washed && !cloudMore.length && next) { s.baseFmt = null; cloudHas = { uid, data: C }; reconciled = true; return uploadNow(); }   // 雲端是本機的前身（或舊格式）→ 用本機
      if (auto && !localMore.length && isClean(s) && lineage(C).includes(s.saveId)) return adoptCloud(doc);           // 別台從本機這份接著玩過、本機沒新進度 → 用雲端
      // 雲端是從本機「最後確定同步」那份接著玩下去的另一支（常見：電腦直接關分頁，最後一點進度沒送出去，手機接著玩）
      if (washed || (s.syncedId && lineage(C).includes(s.syncedId))) {
        fork = true;
        // 本機之後只多玩幾秒、沒買什麼 → 直接用雲端（12/22：加「同步後本機沒有花過錢」——升級、方針、互助這類 lostIn 看不到的，有做就問）
        if (auto && !localMore.length && !localSoft.length && !spentSinceSync(s, C) && (s.playSec || 0) - (s.syncedPlaySec || 0) <= A.smallForkSec) return adoptCloud(doc, 'auto');
      }
      // 補償已經在雲端、只是上次這台寫不進去 → 用雲端（少問這一次，玩家才不會選到沒有補償的那份）
      if (auto && !washed && !localMore.length && !localSoft.length && fixInCloud(s, C)) return adoptCloud(doc, 'auto');
    } else if (!hasProgress(s)) {
      return adoptCloud(doc);               // 本機沒什麼進度（例如新裝置剛開）→ 直接用雲端
    }
    // 兩邊都有進度而且不同 → 讓玩家選
    // 最後遊玩時間：用「模擬跑到的伺服器時間」（兩邊同一個時鐘，先後才比得準）；沒有才用裝置存檔時間
    const L = summary(s, s.simServerTime || s.lastSaveTime), R = summary(C, doc.simServerTime || C.simServerTime || doc.updatedAt);
    Game.save();
    // 建議（空的＝兩份都不標）：
    //   只有一邊會少桌子 → 桌子比較多的那份；但它的累計收入不到另一份的一半（很舊）→ 不建議，讓玩家自己看
    //   桌子一樣（或各有多的）→ 用舊網頁玩過的建議雲端（雲端沒有多的桌子、累計收入又不到本機一半 → 建議本機）；其他建議累計收入多的那份（一樣多：雲端是接著玩的就用雲端）；
    //   累計收入差不到 1%、只有一邊會少荷官或盲注 → 建議荷官、盲注比較好的那份
    const close = Math.abs(L.life - R.life) <= Math.max(L.life, R.life) * 0.01;
    const richer = close && localSoft.length && !cloudSoft.length ? 'local' : close && cloudSoft.length && !localSoft.length ? 'cloud' : L.life > R.life ? 'local' : R.life > L.life ? 'cloud' : fork ? 'cloud' : 'local';
    const more = localMore.length && !cloudMore.length ? 'local' : cloudMore.length && !localMore.length ? 'cloud' : '';
    const mlife = more === 'local' ? L.life : R.life, olife = more === 'local' ? R.life : L.life;
    const rec = more ? (mlife < olife * 0.5 ? '' : more) : washed && s.ownerUid === uid ? (!cloudMore.length && R.life < L.life * 0.5 ? 'local' : 'cloud') : richer;
    // 會少什麼：兩邊都寫；累計收入差不到 1% 不寫（兩張卡上都有數字）
    const lessLife = (a, b) => (a.life - b.life > a.life * 0.01 ? ['累計收入 ' + Fmt.num(a.life - b.life)] : []);
    const loseL = localMore.concat(localSoft, lessLife(L, R)), loseR = cloudMore.concat(cloudSoft, lessLife(R, L));
    const note = [washed && s.ownerUid === uid ? '這台裝置的進度用舊網頁玩過，可能少了新開的桌子。' : '',
      loseR.length ? '選「這台裝置」會少：' + loseR.join('、') + '。' : '', loseL.length ? '選「雲端」會少：' + loseL.join('、') + '。' : '',
      rec ? '' : '兩份各有對方沒有的，請看清楚再選。'].filter(Boolean).join('<br>');
    const pick = await UI.showConflict(L, R, rec, note);
    // 玩家看視窗的時候，另一台可能還在玩、又上傳了：重讀一次。只是同一份接著玩（桌子沒變）→ 照玩家選的，不要再問一次
    let cur = doc, ids = [cid];
    try {
      const d2 = await Cloud.load();
      if (d2 && d2.newer) { Gate.stop(); return; }
      const c2 = d2 && d2.data, id2 = c2 && c2.saveId;
      if (id2 && id2 !== cid && lineage(c2).includes(cid) && !lostIn(c2, C).length && !lostIn(C, c2).length) { cur = d2; ids = [id2, cid]; }
    } catch (e) { /* 讀不到：照剛才那份，上傳時會再檢查 */ }
    if (!Cloud.user || Cloud.user.uid !== uid) return;   // 視窗開著時換了帳號：這次比對作廢（還沒比對完，之後重新比對）
    if (pick === 'cloud') return adoptCloud(cur, 'pick');
    return keepLocal(uid, cur, ids, 'pick');
  }
  // 用本機這份：被蓋掉的雲端那份留一份；雲端那份算被本機取代（之後可以蓋掉）
  // uid：比對的是哪個帳號的雲端（12/22：當參數傳進來，不在這裡才讀 Cloud.user，免得中途換帳號記錯人）
  function keepLocal(uid, doc, ids, why) {
    const s = st();
    keepPrev(doc.data, 'cloud', why, doc.v, doc.simServerTime || doc.data.simServerTime);
    if (why !== 'restore') recordLost(uid, lostIn(doc.data, s), doc.data);
    s.ownerUid = uid;
    s.baseFmt = null;
    ids = ids.filter(Boolean);
    s.roots = cap(ids.concat(arr(s.roots).filter(x => !ids.includes(x))));
    cloudHas = null;                         // 玩家選的、或還原單：桌子本來就可能變少，放行
    markFix(null);
    reconciled = true;
    const r = uploadNow();
    flushBak(true);                          // T12：被蓋掉的雲端那份送到 e 格（內容在記憶體裡，跟上傳誰先誰後都沒關係）
    return r;
  }

  // ---- 上傳（有條件：雲端那份要是本機的前身才寫入）----
  // 一次只送一份：上一份還在送就排隊，送完再送最新的（好幾次會合併成一次）
  let sending = null, queued = null;
  function uploadNow() {
    if (!sending) return track(upload());
    if (!queued) queued = sending.then(() => { queued = null; return track(upload()); });
    return queued;
  }
  function track(p) { sending = p; p.then(() => { if (sending === p) sending = null; }); return p; }   // upload() 自己接住錯誤，不會丟出來
  // fixId（T14）：同一筆交易把這張補償單標成已領（存檔裡已經有這個單號、單子還是待領時「只補標記」用）
  async function upload(fixId) {
    if (!reconciled || deleting || !Cloud.user || Game.saveDisabled() || Tab.check()) return false;   // 本機存檔關掉了（要重新整理／重置）：不送，免得雲端跟本機的進度線對不上
    if (fixing && !fixId) return false;      // T14：正在套用補償單（那一筆自己會上傳），這段時間不送，免得兩筆互相撞
    if (fixId && !arr(st().fixDone).includes(fixId)) return false;
    const u = Cloud.user;
    lastCloudTry = Date.now();
    const t0 = performance.now();
    const s = st();
    // P13j 保險：雲端有的桌子、擴建、荷官，這份沒有 → 不送，重新比對（會問玩家要留哪一份）
    const miss = cloudHas && cloudHas.uid === u.uid ? rawLost(cloudHas.data, s) : [];
    if (miss.length) {
      cloudError = '進度比雲端少（' + miss.join('、').slice(0, 60) + '），先不上傳';
      console.warn(cloudError);
      logErr('擋下上傳', cloudError);
      reconciled = false;
      setTimeout(step, 0);
      return false;
    }
    s.ownerUid = u.uid;
    const allow = lineage(s);                // 可以蓋掉的雲端版本：本機這條線上的
    const undo = markSent(s);
    if (Gate.halted) return false;           // T0：存本機時發現別的分頁已經換成新版
    const snap = Game.snapshot();
    try {
      await Cloud.save(snap, s.simServerTime, allow, fixId);
      if (Cloud.user !== u) return false;    // 等待中換了帳號：不記錄
      s.syncedRev = snap.rev;
      s.syncedId = snap.saveId;
      s.syncedPlaySec = snap.playSec || 0;
      cloudHas = { uid: u.uid, data: snap };
      actReset(snap.saveId, t0);             // 新的同步點；送出後才花的錢還沒上雲端，照樣記著
      lastCloudSave = Date.now(); cloudError = '';
      return true;
    } catch (e) {
      cloudError = e.code || e.message || '上傳失敗';
      if (e.notSent && undo) undo();
      if (e.code === 'fix-gone') return false;   // 單子已經不是待領：存檔這次沒送，之後照常上傳
      if (e.code === 'newer' && Cloud.user === u) { reconciled = false; Gate.stop(); return false; }   // T0：別台裝置已經用新版存過雲端
      if (e.code === 'conflict' && Cloud.user === u && reconciled && !deleting) {
        reconciled = false;                  // 雲端被別台改過：不蓋掉，重新比對（會讓玩家選）
        setTimeout(step, 0);
      }
      return false;
    }
  }
  // 關頁：照樣用有條件上傳（T11：以前不檢查就送，會蓋掉別台裝置的新進度）。
  // 瀏覽器關掉時常常來不及送完：沒關係，本機已經存好，下次開這台會接上；先開了別台，回來時會比對、會少桌子就問
  function uploadBeacon() {
    const s = st();
    if (!s || (isClean(s) && (s.syncedId === s.saveId || sending))) return;   // 雲端已經是最新這份，或切背景時那次正在送
    uploadNow();
  }
  // 大筆花費（開桌、擴建、升盲、請荷官…）：本機馬上存，雲端約 2 秒後上傳；連續買合併、兩次至少隔 buySaveGapSec
  let buyTimer = null, lastBuyUp = -1e9, boughtAt = 0;
  function bigBuy() {
    boughtAt = Date.now();
    queueMicrotask(() => Game.save());       // 等這次購買整個做完再存
    if (buyTimer) return;
    const wait = Math.max(A.buySaveSec * 1000, lastBuyUp + A.buySaveGapSec * 1000 - performance.now());
    buyTimer = setTimeout(() => {
      buyTimer = null;
      if (!reconciled || document.hidden || Tab.resting) return;                   // 切背景（或太久沒碰停住）時已經送過；還沒比對完的話，比對完會送
      if (lastCloudTry > boughtAt && lastCloudSave >= lastCloudTry) return;        // 買完之後剛好輪到每分鐘那次、已經送到了
      lastBuyUp = performance.now();
      uploadNow();
    }, wait);
  }

  // ---- 一輪連線流程：登入 → 伺服器時間 → 比對 → 結算；失敗就等下次重試 ----
  async function step() {
    if (busy || deleting || Gate.halted || Tab.check() || Tab.resting) return;   // P13k：太久沒碰停住時不連線、不結算，回來時 onVisible 會重跑
    busy = true;
    try {
      await Cloud.ensureUser();
      if (!Cloud.synced || resync) { await Cloud.serverNow(); resync = false; }
      if (!reconciled) await reconcile();
      if (reconciled && !Tab.resting) settle();   // 先比對完才結算（比對可能改用別台的進度）；跑到一半停住了 → 留到回來時一次算
      cloudError = '';
      if (reconciled) { flushBak(); playerTick(); fixTick(); }   // T12 補送備份、T4 玩家摘要、T14 補償單（自己會控制次數，失敗不影響遊戲）
    } catch (e) {
      cloudError = e.code || e.message || '連線失敗';
    } finally {
      busy = false;
    }
  }

  function start(loadedRev) {
    if (started) return;
    started = true;
    // 開機時頁面就已經在背景（例如背景分頁重新整理）：從現在開始算「背景多久」，切回前景才會正確判斷要不要重新比對雲端
    if (document.hidden) { hiddenAt = Date.now(); hiddenPerf = performance.now(); }
    // 開機時 main.js 已經存過一次（rev +1）。這一次不算新進度：上次送出後沒動過，就還是「沒新進度」
    const s = st();
    if (loadedRev != null && s.saveId && s.sentRev === loadedRev) s.sentRev = s.rev;
    step();
    ['policyPick', 'helpSent', 'helpInbox', 'raidSent', 'mtSave'].forEach(n => Bus.on(n, spent));   // 12/22：不花錢但會改進度的選擇，也算「同步後做過事」
    ['buyTable', 'tierUp', 'casinoOpen', 'hiOpen', 'xpOpen', 'xpBuy', 'leftBuildStart', 'leftBuilt', 'leftFac', 'foodBuild', 'dealerHire', 'dealerUp', 'managerHire', 'mtSave'].forEach(n => Bus.on(n, bigBuy));   // mtSave：今晚主桌開打、臨場、收下
    retryTimer = setInterval(() => {
      if (document.hidden || deleting || Tab.idle) return;
      if (!reconciled || !Cloud.synced || settling()) step();   // settling：比對完卻沒結算成（那一刻拿不到伺服器時間）→ 補做，不會一直等
      else {
        if (Date.now() - lastCloudTry >= A.cloudSaveSec * 1000) uploadNow();
        flushBak(); playerTick(); fixTick();
      }
    }, A.retrySec * 1000);
    window.addEventListener('online', () => { if (!document.hidden) step(); });   // 在背景就等切回來：一段離開的時間只結算一次
  }

  // 切回前景：背景夠久就先重新讀雲端比對（別台可能玩過），比對完再用伺服器時間結算
  //   「背景多久」兩種都看：裝置計時（hiddenAt）和伺服器時間（伺服器現在 − 模擬跑到的時間，電腦睡眠也算得準）
  async function onVisible() {
    if (deleting) return;
    resync = true;
    backAt = performance.now();
    if (!reconciled || busy) { reconciled = false; step(); return; }   // 還沒比對過、或正在忙：交給 step（比對完才結算）
    busy = true;                             // 判斷期間不讓別的同步插進來
    const limit = A.recheckHiddenSec * 1000;
    let away = hiddenAt ? Math.max(Date.now() - hiddenAt, performance.now() - hiddenPerf) : 0;
    let gotTime = false;
    try { await Cloud.serverNow(); resync = false; gotTime = true; } catch (e) { /* 拿不到就用推算的 */ }
    const s = st();
    if (gotTime && s.simServerTime != null) away = Math.max(away, Cloud.serverEstimate() - s.simServerTime);
    busy = false;
    if (deleting) return;
    if (away >= limit) { reconciled = false; step(); return; }        // 背景夠久：別台可能玩過 → 先讀雲端比對，再結算
    settle();
  }
  function onHidden() {
    hiddenAt = Date.now(); hiddenPerf = performance.now();
    if (reconciled) uploadNow();
  }
  function onPageHide() { uploadBeacon(); }

  // ---- 錯誤訊息（白話）----
  function errText(e) {
    const c = (e && e.code) || '';
    if (c === 'auth/popup-blocked') return '瀏覽器擋住了 Google 登入視窗。請允許這個網站開彈出視窗，再按一次。';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'Google 登入視窗被關掉了，請再按一次並完成登入。';
    if (c === 'auth/user-mismatch') return '請選擇原本綁定的那個 Google 帳號。';
    if (c === 'unavailable' || c === 'timeout' || c === 'auth/network-request-failed' || Cloud.offline) return '連不上網路，請連線後再試。';
    return '發生錯誤（' + (c || (e && e.message) || '未知') + '），請稍後再試。';
  }
  // 帳號動作跟同步共用 busy 鎖
  function tryLock() {
    if (busy || deleting) { UI.toast('正在同步雲端，請稍候再試'); return false; }
    busy = true;
    return true;
  }

  // ---- 帳號動作（給設定分頁）----
  // LINE、FB、IG 裡面 Google 不給登入：不開登入視窗，改成說明原因和做法（js/ui.js showInApp）
  async function bindGoogle() {
    if (UI.blockInApp()) return;
    if (!Cloud.user) { UI.toast('還沒連上伺服器，請稍後再試'); return; }
    if (!tryLock()) return;
    try {
      const r = await Cloud.linkGoogle();    // 第一個動作就開 Google 視窗（點擊當下）
      if (r.cancelled) return;
      if (r.switched) {                      // 這個 Google 帳號原本就有進度 → 已改登入它，比對兩份進度
        UI.toast('這個 Google 帳號已經有進度，切換中…');
        reconciled = false;
        await reconcile();
        if (reconciled) settle();
      } else {
        UI.toast('綁定完成！換手機也能接著玩');
        await uploadNow();
        if (typeof Social !== 'undefined') Social.kick();   // P7：馬上拿遊戲 ID
      }
    } catch (e) { UI.toast('綁定失敗：' + errText(e)); }
    finally { busy = false; UI.refreshSheet(); }
  }
  function switchAccount() {
    if (UI.blockInApp()) return;
    if (!Cloud.user) { UI.toast('還沒連上伺服器，請稍後再試'); return; }
    if (busy || deleting) { UI.toast('正在同步雲端，請稍候再試'); return; }
    if (Cloud.user.isAnonymous && hasProgress(st())) {
      // 用像素風彈窗問；按「繼續」的當下直接開 Google 視窗
      UI.showAsk({
        title: '登入其他帳號',
        text: '你現在是訪客。登入其他帳號後，如果選擇用那個帳號的進度，這份訪客進度會消失。',
        okText: '繼續登入', cancelText: '取消',
        onOk: doSwitch,
      });
      return;
    }
    doSwitch();
  }
  // 一定要在點擊當下同步呼叫：先開 Google 視窗，再處理舊帳號的上傳（不等結果）
  function doSwitch() {
    if (!tryLock()) return;
    let pr;
    try { pr = Cloud.signInGoogle(); } catch (e) { pr = Promise.reject(e); }
    if (Cloud.user && !Cloud.user.isAnonymous) upload();   // 舊帳號最後一次上傳：不等（上傳時帳號已記下，不會傳錯人）；用 upload 不排隊，免得等到換帳號之後才送
    (async () => {
      try {
        const r = await pr;
        if (r.cancelled) return;
        reconciled = false;
        await reconcile();
        if (reconciled) settle();
        UI.toast('已登入 ' + maskEmail(Cloud.user.email));
      } catch (e) { UI.toast('登入失敗：' + errText(e)); }
      finally { busy = false; UI.refreshSheet(); }
    })();
  }
  function wipeLocalAndReload() {
    Game.disableSave();
    Game.clearSave();
    lsDel(KEY('_lost')); lsDel(KEY('_act')); markFix(null);   // T4、12/22 的小紀錄也清掉（下一個帳號重新算）
    location.reload();
  }
  // okUid（界面整理 12/26）：js/ui.js 的遊戲視窗已經問過這個帳號 → 不再用瀏覽器視窗問一次；沒給、或帳號已經換了 → 照舊問
  async function signOut(okUid) {
    const u = Cloud.user;
    if (!u) { UI.toast('還沒連上伺服器'); return; }
    if (deleting) return;
    if (u.isAnonymous) {
      if (okUid !== u.uid && !confirm('你現在是訪客，進度還沒綁定 Google。登出後這份進度會消失，無法找回。確定要登出嗎？')) return;
      deleting = true;                       // 停止上傳，免得刪到一半又傳回去
      try { await Cloud.deleteData(); } catch (e) { /* 沒網路：留在雲端的訪客存檔沒人能讀，不影響 */ }
      // 訪客沒辦法重新驗證：刪不掉（例如 requires-recent-login）就直接登出，只留下沒有資料的空帳號
      try { await Cloud.deleteUser(); } catch (e) { try { await Cloud.signOut(); } catch (e2) { /* 忽略 */ } }
    } else {
      if (okUid !== u.uid && !confirm('登出後，這台裝置會變成新的訪客。你的進度存在 Google 帳號裡，之後登入就能接著玩。確定要登出嗎？')) return;
      const ok = await uploadNow();
      if (Gate.halted) return;               // T0：雲端比這個網頁新：先重新整理，不登出（免得清掉本機）
      if (!ok && !confirm('目前連不上伺服器，最近的進度可能還沒上傳。仍然要登出嗎？')) return;
      deleting = true;
      try { await Cloud.signOut(); } catch (e) { /* 忽略 */ }
    }
    wipeLocalAndReload();
  }

  // ---- 刪除帳號：先確認刪得掉（需要的話先重新驗證），才開始刪資料 ----
  // okUid：同 signOut；遊戲視窗已經問過兩次（第一次要等 5 秒）
  async function deleteAccount(okUid) {
    if (!Cloud.user) { UI.toast('還沒連上伺服器'); return; }
    if (busy || deleting) { UI.toast('正在同步雲端，請稍候再試'); return; }
    const asked = okUid === Cloud.user.uid;
    if (!asked && !confirm('刪除帳號會把雲端存檔和這台裝置上的進度全部刪掉，無法復原。確定要刪除嗎？')) return;
    if (!asked && !confirm('最後確認：真的要永久刪除帳號和所有進度嗎？')) return;
    if (busy || deleting) { UI.toast('正在同步雲端，請稍候再試'); return; }
    deleting = true;                         // 從這裡開始不再上傳
    let need;
    try { need = await Cloud.needsReauth(); }
    catch (e) { deleting = false; UI.toast('刪除失敗：' + errText(e)); UI.refreshSheet(); return; }
    if (need) { askReauth(false); return; }
    await finishDelete();
  }
  // 重新驗證彈窗：按鈕按下的當下直接開 Google 視窗（不先做別的等待）
  // dataGone：雲端存檔已經刪了（很少見：檢查時還在 5 分鐘內，真的刪時剛好超過）
  function askReauth(dataGone, err) {
    UI.showAsk({
      title: '確認是你本人',
      text: dataGone
        ? '雲端存檔已刪除。為了安全，刪除帳號前要再登入一次 Google。'
        : '為了安全，刪除帳號前要再登入一次 Google。驗證完成才會開始刪除，在那之前什麼都不會動。',
      err, okText: '重新驗證', cancelText: '取消刪除', must: true,   // 沒回答的話 deleting 會一直鎖著
      onOk: () => {
        let p;
        try { p = Cloud.reauth(); } catch (e) { p = Promise.reject(e); }
        p.then(() => finishDelete(), e => askReauth(dataGone, errText(e)));
      },
      onCancel: async () => {
        if (!dataGone) { deleting = false; UI.toast('已取消，帳號和進度都沒有動'); UI.refreshSheet(); return; }
        // 雲端存檔已經沒了：照玩家原本的意思清掉這台裝置、登出（Google 帳號只剩空殼，之後登入會是新進度）
        try { await Cloud.signOut(); } catch (e) { /* 忽略 */ }
        wipeLocalAndReload();
      },
    });
  }
  async function finishDelete() {
    const u = Cloud.user;
    try { await Cloud.deleteData(); }      // 存檔 → 伺服器時間
    catch (e) { deleting = false; UI.toast('刪除失敗：' + errText(e)); UI.refreshSheet(); return; }
    try { await Cloud.deleteUser(); }      // 最後刪帳號
    catch (e) {
      if (e.code === 'auth/requires-recent-login' && !u.isAnonymous) { askReauth(true); return; }
      // 訪客不能重新驗證、或其他錯誤：雲端存檔已刪，只剩空帳號 → 直接登出
      try { await Cloud.signOut(); } catch (e2) { /* 忽略 */ }
    }
    wipeLocalAndReload();
  }

  function maskEmail(e) {
    if (!e) return '';
    const [name, dom] = e.split('@');
    return (name.length <= 2 ? name[0] + '*' : name.slice(0, 2) + '***') + '@' + (dom || '');
  }

  // 給畫面顯示的狀態
  function status() {
    const u = Cloud.user;
    return {
      mode: Cloud.mode, fallback: Cloud.fallback, uid: u ? u.uid : null, anon: u ? u.isAnonymous : true,
      email: u ? maskEmail(u.email) : '', offline: Cloud.offline, synced: Cloud.synced, reconciled, deleting,
      lastCloudSave, error: cloudError, settled: settledOnce,
      serverDiff: Cloud.synced ? Cloud.serverEstimate() - DeviceClock.now() : null,
    };
  }

  // 除錯：放一份「另一台裝置的進度」到雲端，再重新比對（測衝突）
  async function debugCloudCopy() {
    if (!Cloud.user) { UI.toast('還沒登入'); return; }
    if (!tryLock()) return;
    try {
      Game.save();
      const d = Game.snapshot();
      d.coins = d.coins * 3 + 50000;
      d.lifetimeEarned = d.lifetimeEarned * 3 + 50000;
      d.saveId = 'dbg' + newId(); d.hist = [d.saveId]; d.roots = []; d.syncedId = null;   // 跟本機無關的另一條進度線（syncedId 也算進度線，要清掉，不然會被當成「從本機同步點長出來」而自動採用）
      d.lastSaveTime = DeviceClock.now() - 3600 * 1000;
      await Cloud.debugPut(d, st().simServerTime);
      reconciled = false;
      await reconcile();
      if (reconciled) settle();
    } catch (e) { UI.toast('失敗：' + errText(e)); }
    finally { busy = false; }
  }

  return {
    start, tick, onVisible, onHidden, onPageHide, catchUp, settle, uploadNow, step,
    bindGoogle, switchAccount, signOut, deleteAccount, status, maskEmail, debugCloudCopy, spent, fixApply, fixRefuse, lostIn, rawLost,
    _t: { lostUp, openStr, bakDoc, playerDoc, spentSinceSync, flushBak, playerTick, keepPrev, fixTick },   // 測試用
    get reconciled() { return reconciled; },
    get settling() { return settling(); },
    get backing() { return backAt > 0 && performance.now() - backAt < 8000; },   // 剛回來、離開那段的收入還沒算（最多等 8 秒；沒網路就不等了）
  };
})();
