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
  let hiddenAt = 0, hiddenPerf = 0;   // 切到背景的時間（判斷要不要重新比對雲端）

  // ---- 離開一段時間後結算：超過門檻用離線算法（會跳彈窗），太短就直接照常模擬補上 ----
  function catchUp(awaySec) {
    if (!(awaySec > 0)) return;
    if (awaySec >= CONFIG.offline.minSecToShow) {
      const r = Sim.offlineCalc(awaySec);
      Game.save();
      Scene.render();
      if (r.income > 0) UI.showOffline(r);
    } else {
      Sim.fastForward(awaySec, true);
    }
  }
  // 用伺服器時間結算離開的時間
  function settle() {
    const now = Cloud.serverEstimate();
    if (now == null) return;               // 還沒拿到伺服器時間：先不結算
    const s = st();
    settledOnce = true;                    // 下面同步跑完（要跳的離線收益彈窗會在這裡就跳出來）
    if (s.simServerTime == null) { s.simServerTime = now; return; }  // 新遊戲或舊存檔：從現在開始算
    const away = (now - s.simServerTime) / 1000;
    s.simServerTime = now;
    if (away > 0) catchUp(away);
  }

  // 每幀（只在前景時呼叫）：模擬跑多少真實時間，伺服器時間就往前多少
  function tick(dtMs) {
    const s = st();
    if (s.simServerTime != null) s.simServerTime += dtMs;
    s.playSec = (s.playSec || 0) + dtMs / 1000;
  }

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
  // 回傳 { poker 張數, left 擴建進度（0.5＝一期施工中、1＝一期、1.5、2）, casino／special／hi／fac：[代號] }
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
    };
  }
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
    return out;
  }

  // 選擇視窗用的桌名：娛樂桌（含高額桌）、特殊桌、擴建
  function namesOf(d) {
    const o = owned(d);
    return {
      casino: o.casino.map(k => nameOf('casino', k)).concat(o.hi.map(k => nameOf('hi', k))),
      special: o.special.map(k => nameOf('special', k)),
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

  // ---- 被放棄的那份留一份在本機（只有一份，之後後台救回用；不會上傳，刪帳號、登出、重置時一起清）----
  // why：'pick' 玩家在視窗選的、'auto' 沒問就換的。自動換的不蓋掉 7 天內玩家選掉的那份（那份比較可能要救）
  function keepPrev(data, from, why) {
    const key = Game.prevKey();
    try {
      if (why === 'auto') {
        const old = JSON.parse(localStorage.getItem(key) || 'null');
        if (old && old.why === 'pick' && Date.now() - old.at < 7 * 86400000) return;
      }
    } catch (e) { /* 舊的壞了：直接換掉 */ }
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), uid: (data && data.ownerUid) || null, from, why, data })); } catch (e) { /* 存不下就算了 */ }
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
    Game.disableSave();
    const mine = why && hasProgress(st()) ? Game.snapshot() : null;
    try { localStorage.setItem(CONFIG.save.key, JSON.stringify(d)); } catch (e) { /* 忽略 */ }
    if (mine) keepPrev(mine, 'local', why);   // 正式存檔先寫好，再用剩下的空間留備份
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
      reconciled = true;
      return uploadNow();
    }
    const C = doc.data;
    let fork = false;                        // 雲端從本機的同步點長出來（雲端比較新）
    const cid = typeof C.saveId === 'string' ? C.saveId : null;
    // T0：本機被比雲端舊的網頁存過（B5-5）→ 本機雖然是接著雲端玩的，但可能少了新東西，不能直接蓋掉雲端
    const washed = s.baseFmt != null && (doc.v || 1) > s.baseFmt;
    const localMore = lostIn(s, C), cloudMore = lostIn(C, s);   // 用雲端會少的、用本機會少的（T11：有就一定問）
    const localSoft = lostSoft(s, C), cloudSoft = lostSoft(C, s);   // 荷官、荷官等級、盲注：只在分岔時才因此問
    if (s.ownerUid === uid) {
      if (!washed && !cloudMore.length && (!cid || lineage(s).includes(cid))) { s.baseFmt = null; reconciled = true; return uploadNow(); }   // 雲端是本機的前身（或舊格式）→ 用本機
      if (!localMore.length && isClean(s) && lineage(C).includes(s.saveId)) return adoptCloud(doc);           // 別台從本機這份接著玩過、本機沒新進度 → 用雲端
      // 雲端是從本機「最後確定同步」那份接著玩下去的另一支（常見：電腦直接關分頁，最後一點進度沒送出去，手機接著玩）
      if (washed || (s.syncedId && lineage(C).includes(s.syncedId))) {
        fork = true;
        if (!localMore.length && !localSoft.length && (s.playSec || 0) - (s.syncedPlaySec || 0) <= A.smallForkSec) return adoptCloud(doc, 'auto');   // 本機之後只多玩幾秒、沒買什麼 → 直接用雲端
      }
    } else if (!hasProgress(s)) {
      return adoptCloud(doc);                // 本機沒什麼進度（例如新裝置剛開）→ 直接用雲端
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
    if (pick === 'cloud') return adoptCloud(cur, 'pick');
    return keepLocal(cur, ids, 'pick');
  }
  // 用本機這份：被蓋掉的雲端那份留一份；雲端那份算被本機取代（之後可以蓋掉）
  function keepLocal(doc, ids, why) {
    const s = st();
    keepPrev(doc.data, 'cloud', why);
    s.ownerUid = Cloud.user.uid;
    s.baseFmt = null;
    ids = ids.filter(Boolean);
    s.roots = cap(ids.concat(arr(s.roots).filter(x => !ids.includes(x))));
    reconciled = true;
    return uploadNow();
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
  async function upload() {
    if (!reconciled || deleting || !Cloud.user || Game.saveDisabled() || Tab.check()) return false;   // 本機存檔關掉了（要重新整理／重置）：不送，免得雲端跟本機的進度線對不上
    const u = Cloud.user;
    lastCloudTry = Date.now();
    const s = st();
    s.ownerUid = u.uid;
    const allow = lineage(s);                // 可以蓋掉的雲端版本：本機這條線上的
    const undo = markSent(s);
    if (Gate.halted) return false;           // T0：存本機時發現別的分頁已經換成新版
    const snap = Game.snapshot();
    try {
      await Cloud.save(snap, s.simServerTime, allow);
      if (Cloud.user !== u) return false;    // 等待中換了帳號：不記錄
      s.syncedRev = snap.rev;
      s.syncedId = snap.saveId;
      s.syncedPlaySec = snap.playSec || 0;
      lastCloudSave = Date.now(); cloudError = '';
      return true;
    } catch (e) {
      cloudError = e.code || e.message || '上傳失敗';
      if (e.notSent && undo) undo();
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
      if (!reconciled || document.hidden) return;                                  // 切背景時已經送過；還沒比對完的話，比對完會送
      if (lastCloudTry > boughtAt && lastCloudSave >= lastCloudTry) return;        // 買完之後剛好輪到每分鐘那次、已經送到了
      lastBuyUp = performance.now();
      uploadNow();
    }, wait);
  }

  // ---- 一輪連線流程：登入 → 伺服器時間 → 比對 → 結算；失敗就等下次重試 ----
  async function step() {
    if (busy || deleting || Gate.halted || Tab.check()) return;
    busy = true;
    try {
      await Cloud.ensureUser();
      if (!Cloud.synced || resync) { await Cloud.serverNow(); resync = false; }
      if (!reconciled) await reconcile();
      if (reconciled) settle();              // 先比對完才結算（比對可能改用別台的進度）
      cloudError = '';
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
    ['buyTable', 'tierUp', 'casinoOpen', 'hiOpen', 'xpOpen', 'xpBuy', 'leftBuildStart', 'leftBuilt', 'leftFac', 'foodBuild', 'dealerHire', 'dealerUp', 'managerHire'].forEach(n => Bus.on(n, bigBuy));
    retryTimer = setInterval(() => {
      if (document.hidden || deleting || Tab.idle) return;
      if (!reconciled || !Cloud.synced) step();
      else if (Date.now() - lastCloudTry >= A.cloudSaveSec * 1000) uploadNow();
    }, A.retrySec * 1000);
    window.addEventListener('online', () => step());
  }

  // 切回前景：背景夠久就先重新讀雲端比對（別台可能玩過），比對完再用伺服器時間結算
  //   「背景多久」兩種都看：裝置計時（hiddenAt）和伺服器時間（伺服器現在 − 模擬跑到的時間，電腦睡眠也算得準）
  async function onVisible() {
    if (deleting) return;
    resync = true;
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

  // ---- 帳號動作（給俱樂部分頁）----
  async function bindGoogle() {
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
    location.reload();
  }
  async function signOut() {
    const u = Cloud.user;
    if (!u) { UI.toast('還沒連上伺服器'); return; }
    if (deleting) return;
    if (u.isAnonymous) {
      if (!confirm('你現在是訪客，進度還沒綁定 Google。登出後這份進度會消失，無法找回。確定要登出嗎？')) return;
      deleting = true;                       // 停止上傳，免得刪到一半又傳回去
      try { await Cloud.deleteData(); } catch (e) { /* 沒網路：留在雲端的訪客存檔沒人能讀，不影響 */ }
      // 訪客沒辦法重新驗證：刪不掉（例如 requires-recent-login）就直接登出，只留下沒有資料的空帳號
      try { await Cloud.deleteUser(); } catch (e) { try { await Cloud.signOut(); } catch (e2) { /* 忽略 */ } }
    } else {
      if (!confirm('登出後，這台裝置會變成新的訪客。你的進度存在 Google 帳號裡，之後登入就能接著玩。確定要登出嗎？')) return;
      const ok = await uploadNow();
      if (Gate.halted) return;               // T0：雲端比這個網頁新：先重新整理，不登出（免得清掉本機）
      if (!ok && !confirm('目前連不上伺服器，最近的進度可能還沒上傳。仍然要登出嗎？')) return;
      deleting = true;
      try { await Cloud.signOut(); } catch (e) { /* 忽略 */ }
    }
    wipeLocalAndReload();
  }

  // ---- 刪除帳號：先確認刪得掉（需要的話先重新驗證），才開始刪資料 ----
  async function deleteAccount() {
    if (!Cloud.user) { UI.toast('還沒連上伺服器'); return; }
    if (busy || deleting) { UI.toast('正在同步雲端，請稍候再試'); return; }
    if (!confirm('刪除帳號會把雲端存檔和這台裝置上的進度全部刪掉，無法復原。確定要刪除嗎？')) return;
    if (!confirm('最後確認：真的要永久刪除帳號和所有進度嗎？')) return;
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
      err, okText: '重新驗證', cancelText: '取消刪除',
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
      d.saveId = 'dbg' + newId(); d.hist = [d.saveId]; d.roots = [];   // 跟本機無關的另一條進度線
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
    bindGoogle, switchAccount, signOut, deleteAccount, status, maskEmail, debugCloudCopy,
    get reconciled() { return reconciled; },
  };
})();
