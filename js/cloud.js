// 雲端後端：帳號（訪客／Google）、雲端存檔、伺服器時間
// 外面只用 Cloud.xxx 這一層介面；底下有兩種實作：
//   - 真後端：Firebase Auth＋Firestore（js/firebase-config.js 有填設定、SDK 載得到時）
//   - 模擬後端：用另一個 localStorage 位置假裝雲端，有假延遲、可模擬斷線（沒設定或 SDK 載不到時）
// 雲端存檔格式（Firestore saves/{uid}）：{ data: 存檔 JSON 字串, updatedAt: 伺服器時間, simServerTime: 數字, v: 版本 }
//   data 裡的 saveId／hist／roots 記「這份進度是從哪幾份接下來的」，上傳前拿來確認不會蓋掉別台裝置的新進度
// 有條件上傳：save(…, allow) 只在「雲端沒有、舊格式、或雲端那份的 saveId 在 allow 名單裡」時才寫入，否則丟出 code='conflict'
const Cloud = (() => {
  const A = CONFIG.account;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cfgOk = () => typeof FIREBASE_CONFIG === 'object' && !!FIREBASE_CONFIG.apiKey && !!FIREBASE_CONFIG.projectId;
  // 為什麼不用真後端（空字串＝可以用）
  function realBlockedReason() {
    if (!cfgOk()) return '沒有 Firebase 設定';
    if (/[?&]mock=1/.test(location.search) && (typeof Gate === 'undefined' || Gate.isDev())) return '網址有 ?mock=1';   // T0：線上不能用
    // file://（雙擊開檔）不能用 Firebase 的 Google 登入（不是授權網域、popup 回不來），匿名登入也會被拒
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return '用 file:// 開啟（要測真後端請用 http://localhost）';
    return '';
  }
  const err = (code, msg) => { const e = new Error(msg || code); e.code = code; return e; };
  function withTimeout(p, sec) {
    return Promise.race([p, sleep((sec || A.timeoutSec) * 1000).then(() => { throw err('timeout', '連線逾時'); })]);
  }

  // ================= 模擬後端 =================
  // stuckOffline：真後端的 SDK 載不到時用。仍是模擬後端，但永遠當作「沒網路」，
  // 不會產生假帳號、不會把進度標成別的帳號的（不然下次連上真後端會一直跳衝突視窗）；之後會再試著載入 SDK。
  function MockBackend(stuckOffline) {
    const OFF_KEY = 'pokerclub_mock_offline';   // 模擬斷線（存在 sessionStorage：重新整理後仍是斷線，才測得到「沒網路開機」）
    // 測試用（sessionStorage）：STALE_KEY='1' → 假裝「太久沒登入」，Google 帳號刪除時要先重新驗證（直接刪會遇到 auth/requires-recent-login）
    //                          REAUTH_KEY='blocked'／'closed' → 重新驗證時假裝彈窗被瀏覽器擋住／被玩家關掉
    const STALE_KEY = 'pokerclub_mock_stale_login', REAUTH_KEY = 'pokerclub_mock_reauth';
    const ss = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
    const readDb = () => {
      try { const d = JSON.parse(localStorage.getItem(A.mockCloudKey)); if (d && d.users) return d; } catch (e) { /* 壞了就重來 */ }
      return { users: {}, emails: {}, saves: {} };
    };
    const writeDb = d => { try { localStorage.setItem(A.mockCloudKey, JSON.stringify(d)); } catch (e) { /* 忽略 */ } };
    const session = {
      get() { try { return localStorage.getItem(A.mockSessionKey); } catch (e) { return null; } },
      set(uid) { try { uid ? localStorage.setItem(A.mockSessionKey, uid) : localStorage.removeItem(A.mockSessionKey); } catch (e) { /* 忽略 */ } },
    };
    const isOff = () => { if (stuckOffline) return true; try { return sessionStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } };
    // 每個雲端動作：先等一段假延遲；斷線時直接失敗
    async function op(fn) {
      const off = () => Object.assign(err('unavailable', '沒有網路'), { notSent: true });
      if (isOff()) throw off();
      await sleep(A.mockLatencyMs[0] + Math.random() * (A.mockLatencyMs[1] - A.mockLatencyMs[0]));
      if (isOff()) throw off();
      // 好幾個分頁共用這個「假雲端」：讀、改、寫要排隊做完（navigator.locks），不然兩頁同時動會把對方剛寫的蓋回舊的。
      // 內容沒變（只是讀）就不寫回去。只影響模擬後端（測試、沒網路時），真後端用 Firestore 的交易。
      const run = () => {
        const before = localStorage.getItem(A.mockCloudKey);
        const db = readDb();
        const r = fn(db);
        if (JSON.stringify(db) !== before) writeDb(db);
        return r;
      };
      return navigator.locks ? navigator.locks.request(A.mockCloudKey, run) : run();
    }
    const wrap = (db, uid) => {
      const u = db.users[uid];
      return u ? { uid, isAnonymous: !u.email, email: u.email || null, created: u.at || null } : null;   // T4 created：帳號建立時間（舊的模擬帳號沒有 → null）
    };
    const newUid = () => 'mock_' + Math.random().toString(36).slice(2, 12);
    // P7：模擬 Firestore 規則「只有本人能寫自己的資料」：動作的 uid 一定要是目前登入的人
    const own = uid => { if (!uid || session.get() !== uid) throw err('permission-denied', '不是本人的資料'); };
    const signedIn = () => { if (!session.get()) throw err('permission-denied', '還沒登入'); };
    const soc = db => { db.ids = db.ids || {}; db.myid = db.myid || {}; db.pub = db.pub || {}; db.friends = db.friends || {}; db.freq = db.freq || {}; return db; };
    // P11c 好友申請：模擬後端的 key 用「申請者>對象」（模擬帳號 uid 有底線；真後端文件 ID 是 {申請者}_{對象}）
    const reqKey = (a, b) => a + '>' + b;
    const DAY = 86400000;
    const isG = (db, uid) => !!(db.users[uid] && db.users[uid].email);
    const idOf = (db, id, uid) => ID_RE.test(String(id)) && !!db.ids[id] && db.ids[id].uid === uid;
    // T1／T9 規則 isBanned()：banned/{uid}.until 還沒到（模擬後端時間存毫秒）
    const isBanned = (db, uid) => { const b = (db.banned || {})[uid]; return !!(b && b.until > Date.now()); };
    // 規則 pendingReq(a, b)：a 送給 b 的申請還在等、沒過 7 天
    const pendingReq = (db, a, b, now) => { const r = db.freq[reqKey(a, b)]; return !!r && r.st === 'p' && r.at > now - REQ_EXP_DAYS * DAY; };
    const edge = (db, a, b) => !!(db.friends[a] && db.friends[a][b]);
    const setEdge = (db, a, b, v) => { (db.friends[a] = db.friends[a] || {})[b] = v; };
    const delEdge = (db, a, b) => { if (db.friends[a]) delete db.friends[a][b]; };
    const deny = why => { throw err('permission-denied', why); };
    // T0（和 firestore.rules 的 saves 一樣）：新的 v 不能比原本小；原本那份沒有 v → 當作 0
    const verShrinks = old => !!old && A.saveVersion < (old.v == null ? 0 : old.v);

    // ---- P12b 踢館：raidbox／raidtix／raidshield／raidweek 的規則（和 firestore.rules 同樣的檢查）----
    // 模擬後端的派遣票 key 用「uid|day|n」（模擬帳號 uid 有底線；真後端文件 ID 是 {uid}_{day}_{n}）
    const HOUR = 3600000;
    const NOW_MARK = '__now';   // 等於真後端的 serverTimestamp()：規則要求 createdAt／last／at ＝ 伺服器時間
    const tixKey = (u, day, n) => u + '|' + day + '|' + n;
    const raidDb = db => { soc(db); db.rbox = db.rbox || {}; db.rtix = db.rtix || {}; db.rshield = db.rshield || {}; db.rweek = db.rweek || {}; return db; };
    const BOX_KEYS = ['t', 'from', 'fromName', 'fromId', 'day', 'kind', 'style', 'win', 'prize', 'fee', 'rate', 'def', 'n', 'src', 'createdAt'];
    // 成功：對方保護＋自己本週贏到的錢；失敗：對方本週擋下 +1
    function raidCompanions(db, me, to, docId, d, now) {
      const day = twDay(now), out = [];
      const sb = db.rshield[to];
      if (d.win) out.push({ k: 'shield', uid: to, d: { last: NOW_MARK, day, wins: sb && sb.day === day ? sb.wins + 1 : 1, ref: docId } });
      const w = Raid.weekOf(now), who = d.win ? me : to;
      const old = (db.rweek[w] && db.rweek[w][who]) || { rw: 0, rb: 0 };
      out.push({ k: 'week', w, uid: who, d: d.win ? { rw: old.rw + d.prize, rb: old.rb, at: NOW_MARK, rt: to, ref: docId } : { rw: old.rw, rb: old.rb + 1, at: NOW_MARK, rt: to, ref: docId } });
      return out;
    }
    // 一批寫入照規則檢查：不合格回傳原因
    function raidBad(db, me, ops, now) {
      raidDb(db);
      if (!Array.isArray(ops) || !ops.length) return '沒有寫入';
      if (!isG(db, me)) return '訪客不能踢館';
      const L = CONFIG_RAID.limits, day = twDay(now);
      const boxes = ops.filter(o => o && o.k === 'box');
      const inBatch = (to, id) => boxes.find(b => b.to === to && b.id === id);
      for (const o of ops) {
        const d = o && o.d;
        if (!d || typeof d !== 'object' || Array.isArray(d)) return '資料不對';
        if (o.k === 'box') {
          const to = o.to;
          if (typeof to !== 'string' || !to || to === me) return '不能踢自己';
          if (!has(d, BOX_KEYS)) return '欄位不對';
          if (d.from !== me) return '踢的人要是自己';
          if (d.t !== 'raid' && d.t !== 'rv') return '種類不對';
          if (!okStr(d.fromName, 48)) return '店名不對';
          if (!idOf(db, d.fromId, me)) return '遊戲 ID 要是自己的';
          if (d.day !== day) return '日期要用伺服器時間算';
          if (!CONFIG_RAID.order.includes(d.kind) || !CONFIG_RAID.styles.includes(d.style) || typeof d.win !== 'boolean') return '賭客、遊戲、勝負不對';
          if (!isInt(d.prize) || d.prize < 1 || !isInt(d.fee) || d.fee < 0) return '金額要是整數';
          if (!isInt(d.rate) || d.rate < 10 || d.rate > 60 || !isInt(d.def) || d.def < 0 || d.def > 20) return '勝率、防守不對';
          if (d.createdAt !== NOW_MARK) return '時間要用伺服器時間';
          if (d.t === 'raid') {
            if (!isInt(d.n) || d.n < 0 || d.n >= L.perDay || d.src !== null) return '派遣票號不對';
            if (o.id !== day + '_' + me + '_r') return '文件 ID 不對';
          } else {
            if (d.n !== null || typeof d.src !== 'string' || !d.src || d.src.length > 200) return '復仇要有原文件';
            if (o.id !== 'rv_' + d.src + '_' + me) return '文件 ID 不對';   // P12 補充 2b：rv_{原文件}_{復仇的人}（不同店復仇同一個人不會撞號）
          }
          if (db.rbox[to] && db.rbox[to][o.id]) return '文件已經存在（今天踢過、或已經復仇過）';
          const pm = db.pub[me], pt = db.pub[to];
          if (!pm || !pt || !(pm.tierLv >= CONFIG_RAID.unlockFameLv) || !(pt.tierLv >= CONFIG_RAID.unlockFameLv)) return '兩邊都要名氣段位 3';
          if (typeof pt.cash !== 'number' || !Raid.prizeOk(d.prize, pt.cash, d.kind)) return '獎金超過對方現金的比例';
          // P12 修正（老闆）：只能用對方開了的娛樂桌踢（規則：look 最後的 c 旗標）
          const cf = typeof pt.look === 'string' ? /;c([0-9]|1[0-5])$/.exec(pt.look) : null;   // P13b：c 0～15（4＝三公、8＝妞妞）
          if (!Raid.styleOpen(cf ? Number(cf[1]) : 0, d.style)) return '對方沒開這種娛樂桌';
          if (!Raid.feeOk(d.prize, d.fee, d.kind, d.t === 'rv')) return '出場費不對';
          const sb = db.rshield[to];
          // P12 補充 2（老闆）：保護時間（shieldHours）只擋一般踢館；復仇只看一天 4 次（規則 notShielded／underDailyCap）
          if (d.t === 'raid' && sb && sb.last > now - L.shieldHours * HOUR) return '對方保護中';
          if (sb && sb.day === day && sb.wins >= L.maxLossesPerDay) return '對方今天被踢滿了';
          if (d.t === 'raid') {
            const k = tixKey(me, day, d.n), tx = ops.find(x => x.k === 'tix' && x.id === k);
            const after = tx ? tx.d : db.rtix[k];
            if (!after || after.to !== to) return '要同時用掉一張派遣票';
            if (db.rtix[k]) return '派遣票要是這一批新建的';   // P12c（Thor）：規則 !exists(tixPath(...))，不能拿以前用過的票
          } else {
            const s = db.rbox[me] && db.rbox[me][d.src];
            if (!s || s.from !== to || s.win !== true || s.t !== 'raid' || !(s.createdAt > now - CONFIG_RAID.revenge.windowHours * HOUR)) return '復仇條件不對';
          }
          if (d.win && !ops.some(x => x.k === 'shield' && x.uid === to && x.d && x.d.last === NOW_MARK)) return '成功要同時寫入對方保護';
        } else if (o.k === 'tix') {
          const m = /^(.+)\|(\d{4}-\d{2}-\d{2})\|([0-9]+)$/.exec(String(o.id));
          if (!m || m[1] !== me || m[2] !== day || Number(m[3]) >= L.perDay) return '派遣票 ID 不對';
          if (!has(d, ['to', 'at']) || d.at !== NOW_MARK || typeof d.to !== 'string') return '派遣票欄位不對';
          if (db.rtix[o.id]) return '派遣票已經用過';
          const b = inBatch(d.to, day + '_' + me + '_r');
          if (!b || b.d.from !== me || b.d.t !== 'raid' || b.d.n !== Number(m[3])) return '派遣票要配一筆踢館';
        } else if (o.k === 'shield') {
          if (!has(d, ['last', 'day', 'wins', 'ref']) || d.last !== NOW_MARK || d.day !== day || !isInt(d.wins)) return '保護欄位不對';
          const sb = db.rshield[o.uid];
          const want = sb && sb.day === day ? sb.wins + 1 : 1;
          if (d.wins !== want || d.wins > L.maxLossesPerDay) return '被踢次數不對';
          const b = inBatch(o.uid, d.ref);
          if (!b || b.d.from !== me || b.d.win !== true) return '保護要配一筆踢館成功';
          // P12 補充 2（老闆）：配到的是復仇成功（t＝'rv'）就不檢查「舊的保護要過了 shieldHours 小時」
          if (b.d.t !== 'rv' && sb && sb.last > now - L.shieldHours * HOUR) return '保護還沒過';
        } else if (o.k === 'week') {
          if (o.w !== Raid.weekOf(now)) return '週編號不對';
          if (!has(d, ['rw', 'rb', 'at', 'rt', 'ref']) || d.at !== NOW_MARK || !isInt(d.rw) || !isInt(d.rb) || d.rw < 0 || d.rb < 0) return '本週成績欄位不對';
          const old = (db.rweek[o.w] && db.rweek[o.w][o.uid]) || { rw: 0, rb: 0 };
          const b = inBatch(d.rt, d.ref);
          if (!b || b.d.from !== me) return '本週成績要配一筆踢館';
          if (o.uid === me) { if (b.d.win !== true || d.rw !== old.rw + b.d.prize || d.rb !== old.rb) return '贏到的錢不對'; }
          else if (o.uid !== d.rt || b.d.win !== false || d.rb !== old.rb + 1 || d.rw !== old.rw) return '擋下次數不對';
        } else return '不能寫這個路徑';
      }
      return '';
    }
    function raidApply(db, ops, now) {
      const fix = d => { const x = {}; Object.keys(d).forEach(k => { x[k] = d[k] === NOW_MARK ? now : d[k]; }); return x; };
      ops.forEach(o => {
        if (o.k === 'box') (db.rbox[o.to] = db.rbox[o.to] || {})[o.id] = fix(o.d);
        else if (o.k === 'tix') db.rtix[o.id] = fix(o.d);
        else if (o.k === 'shield') db.rshield[o.uid] = fix(o.d);
        else if (o.k === 'week') (db.rweek[o.w] = db.rweek[o.w] || {})[o.uid] = fix(o.d);
      });
    }
    // 模擬「Google 登入視窗」：讓玩家輸入一個信箱代表 Google 帳號
    function askEmail() {
      const e = window.prompt('（模擬後端）假裝這是 Google 登入視窗，請輸入一個信箱：', 'player@gmail.com');
      if (e == null || !e.trim()) return null;
      return e.trim().toLowerCase();
    }
    return {
      mode: 'mock',
      // 恢復這台裝置上次登入的人（不需要網路，就像 Firebase 會記住登入狀態）
      async restore() { if (stuckOffline) return null; const uid = session.get(); if (!uid) return null; const db = readDb(); return wrap(db, uid) || null; },
      async signInAnon() {
        return op(db => { const uid = newUid(); db.users[uid] = { email: null, at: Date.now() }; session.set(uid); return wrap(db, uid); });
      },
      // 綁定 Google：保留同一個 uid。若這個 Google 帳號已經是別人的 → 改登入那個帳號（switched）
      async linkGoogle(cur) {
        const email = askEmail();
        if (!email) return { cancelled: true };
        return op(db => {
          const owner = db.emails[email];
          if (owner && owner !== cur.uid && db.users[owner]) {
            session.set(owner);
            return { switched: true, user: wrap(db, owner) };
          }
          db.users[cur.uid] = Object.assign({}, db.users[cur.uid], { email });
          db.emails[email] = cur.uid;
          return { ok: true, user: wrap(db, cur.uid) };
        });
      },
      // 登入其他 Google 帳號（沒有的話就建一個新的）
      async signInGoogle() {
        const email = askEmail();
        if (!email) return { cancelled: true };
        return op(db => {
          let uid = db.emails[email];
          if (!uid || !db.users[uid]) { uid = newUid(); db.users[uid] = { email, at: Date.now() }; db.emails[email] = uid; }
          session.set(uid);
          return { ok: true, user: wrap(db, uid) };
        });
      },
      async load(uid) {
        return op(db => {
          const d = db.saves[uid];
          if (!d) return null;
          if (docNewer(d.v)) return { newer: true, v: d.v };
          return { data: JSON.parse(d.data), simServerTime: d.simServerTime, updatedAt: d.updatedAt, v: d.v };
        });
      },
      // fixId（T14）：同一筆交易把這張補償單標成已領（單子不是「待領」→ 整筆不寫，丟出 code='fix-gone'）
      async save(uid, dataStr, simServerTime, allow, fixId) {
        return op(db => {
          if (!db.users[uid]) throw err('permission-denied', '帳號不存在');
          const old = db.saves[uid];
          const now = Date.now();
          const f = fixId ? ((db.fix || {})[uid] || {})[fixId] : null;
          if (fixId && (!f || f.st !== 'wait')) throw Object.assign(err('fix-gone', '這張補償單已經處理過了'), { notSent: true });
          if (fixId && !(now < f.exp)) deny('補償單過期了');
          if (allow && old && docNewer(old.v)) throw newerErr();
          if (verShrinks(old)) deny('存檔版本不能變小');
          if (allow && !canOverwrite(old && old.data, allow, dataStr)) throw err('conflict', '雲端有別台裝置的新進度');
          db.saves[uid] = { data: dataStr, simServerTime, updatedAt: now, v: A.saveVersion };
          if (f) { f.st = 'done'; f.doneAt = now; }
          return now;
        });
      },
      // 伺服器時間：模擬後端用電腦本身的時鐘（不含除錯面板設定的「裝置時間偏移」）
      async serverNow() { return op(() => Date.now()); },
      // 刪帳號拆成幾步：確認要不要重新驗證 →（需要的話）重新驗證 → 刪雲端資料 → 刪帳號
      async needsReauth(cur) { return !cur.isAnonymous && ss(STALE_KEY) === '1'; },
      reauth() {
        const how = ss(REAUTH_KEY);
        if (how === 'blocked') return Promise.reject(err('auth/popup-blocked'));
        if (how === 'closed') return Promise.reject(err('auth/popup-closed-by-user'));
        return op(() => { try { sessionStorage.removeItem(STALE_KEY); } catch (e) { /* 忽略 */ } });
      },
      async deleteData(cur) { return op(db => { delete db.saves[cur.uid]; }); },
      async deleteUser(cur) {
        return op(db => {
          if (ss(STALE_KEY) === '1') throw err('auth/requires-recent-login', '太久沒登入');
          const u = db.users[cur.uid];
          if (u && u.email && db.emails[u.email] === cur.uid) delete db.emails[u.email];
          delete db.users[cur.uid];
          session.set(null);
        });
      },
      async signOut() { session.set(null); },
      setOffline(v) { try { v ? sessionStorage.setItem(OFF_KEY, '1') : sessionStorage.removeItem(OFF_KEY); } catch (e) { /* 忽略 */ } },
      get offline() { return isOff(); },

      // ---- P7 遊戲 ID、公開資料、排行榜、好友（照 firestore.rules 的規則模擬：只能動自己的資料）----
      async getMyId(uid) { return op(db => { own(uid); return soc(db).myid[uid] || null; }); },
      // 抽號碼佔用 ids/{id}：號碼被用過就重抽；一個帳號只能有一個 ID；訪客（沒綁 Google）不能拿
      async claimId(uid, gen, tries) {
        return op(db => {
          own(uid); soc(db);
          if (!db.users[uid] || !db.users[uid].email) throw err('permission-denied', '訪客不能拿遊戲 ID');
          if (db.myid[uid]) return db.myid[uid];
          for (let k = 0; k < tries; k++) {
            const id = gen();
            if (!ID_RE.test(id) || db.ids[id]) continue;
            db.ids[id] = { uid, at: Date.now() };
            db.myid[uid] = id;
            return id;
          }
          throw err('id-busy', '一直抽到別人的號碼');
        });
      },
      async putPublic(uid, doc) {
        return op(db => {
          own(uid); soc(db);
          if (isBanned(db, uid)) deny('停權中不能上榜');
          if (!publicOk(doc) || !db.ids[doc.id] || db.ids[doc.id].uid !== uid) throw err('permission-denied', '公開資料格式不對');
          db.pub[uid] = Object.assign({}, doc, { updatedAt: Date.now() });
        });
      },
      async getPublic(uid) { return op(db => { signedIn(); const d = soc(db).pub[uid]; return d ? Object.assign({ uid }, d) : null; }); },
      async getPublics(uids) { return op(db => { signedIn(); soc(db); return uids.map(u => db.pub[u] ? Object.assign({ uid: u }, db.pub[u]) : null); }); },
      async lookupId(id) { return op(db => { signedIn(); const r = soc(db).ids[id]; return r ? r.uid : null; }); },
      async top(n) {
        return op(db => { signedIn(); soc(db); return Object.keys(db.pub).map(u => Object.assign({ uid: u }, db.pub[u])).sort((a, b) => b.life - a.life).slice(0, n); });
      },
      async rankOf(life) { return op(db => { signedIn(); soc(db); return Object.keys(db.pub).filter(u => db.pub[u].life > life).length + 1; }); },
      async listFriends(uid) { return op(db => { own(uid); const f = soc(db).friends[uid] || {}; return Object.keys(f).map(k => ({ uid: k, id: f[k].id, at: f[k].at, by: f[k].by || null })); }); },
      // 舊版的「直接加好友」：P11c 規則起只有「對方申請過我」或「對方那邊已經有我」才寫得進去（舊版程式按加好友會失敗）
      async addFriend(uid, fid, id) {
        return op(db => {
          own(uid); soc(db);
          if (!fid || fid === uid || !idOf(db, id, fid)) deny('不能加自己、ID 要和對方帳號對得上');
          if (!pendingReq(db, fid, uid, Date.now()) && !edge(db, fid, uid)) deny('要對方申請過或對方已經加了我');
          setEdge(db, uid, fid, { id, at: Date.now() });
        });
      },
      async removeFriend(uid, fid) { return op(db => { own(uid); soc(db); delEdge(db, uid, fid); }); },
      // 對方有沒有也加我（規則：users/{對方}/friends/{我} 這一份我可以讀）
      async friendsBack(uid, fids) { return op(db => { own(uid); soc(db); return fids.map(f => edge(db, f, uid)); }); },
      // ---- P11c 好友申請 freq/{申請者}_{對象} { from, to, fromId, toId, st:'p'等待|'x'被拒, at, conv 舊關係轉來的 }（照 firestore.rules 同樣的檢查）----
      async listReqs(uid) {
        return op(db => {
          own(uid); soc(db);
          const all = Object.keys(db.freq).map(k => Object.assign({}, db.freq[k]));
          return { inc: all.filter(r => r.to === uid), out: all.filter(r => r.from === uid) };
        });
      },
      async sendReq(uid, to, fromId, toId, conv) {
        return op(db => {
          own(uid); soc(db);
          const now = Date.now();
          if (isBanned(db, uid)) deny('停權中不能送好友申請');
          if (!isG(db, uid)) deny('訪客不能送申請');
          if (!to || to === uid || !idOf(db, fromId, uid) || !idOf(db, toId, to)) deny('ID 要和帳號對得上');
          if (edge(db, uid, to)) deny('已經是好友');
          const k = reqKey(uid, to), old = db.freq[k];
          if (old && !((old.st === 'x' && old.at < now - REQ_COOL_DAYS * DAY) || (old.st === 'p' && old.at < now - REQ_EXP_DAYS * DAY))) deny(old.st === 'x' ? '被拒 3 天內不能再申請' : '已經申請過了');
          db.freq[k] = { from: uid, to, fromId, toId, st: 'p', at: now, conv: !!conv };
        });
      },
      // 拒絕：只有被申請的人能把 st 改成 'x'（時間＝現在，3 天冷卻從這裡起算）
      async rejectReq(uid, from) {
        return op(db => {
          own(uid); soc(db);
          const r = db.freq[reqKey(from, uid)];
          if (!r || r.st !== 'p') deny('沒有這筆申請');
          r.st = 'x'; r.at = Date.now();
        });
      },
      // 取消自己送出的申請：等待中隨時可以；被拒的要等 3 天（不能刪掉冷卻紀錄）
      async cancelReq(uid, to) {
        return op(db => {
          own(uid); soc(db);
          const k = reqKey(uid, to), r = db.freq[k];
          if (!r) return;
          if (!(r.st === 'p' || r.at < Date.now() - REQ_COOL_DAYS * DAY)) deny('被拒 3 天內不能刪');
          delete db.freq[k];
        });
      },
      // 被申請的人刪掉這筆（過期、已經是好友的舊申請、過了冷卻的拒絕紀錄）
      async dropReq(uid, from) { return op(db => { own(uid); soc(db); delete db.freq[reqKey(from, uid)]; }); },
      // 接受：同一批寫入兩邊好友＋刪掉申請（規則：一定要有對方還在等的申請）；mineToo＝我也送過他（一起刪）
      async acceptReq(uid, from, myId, fromId, mineToo) {
        return op(db => {
          own(uid); soc(db);
          const now = Date.now();
          if (!pendingReq(db, from, uid, now)) deny('申請不存在或已過期');
          if (!idOf(db, fromId, from) || !idOf(db, myId, uid)) deny('ID 要和帳號對得上');
          setEdge(db, uid, from, { id: fromId, at: now, by: uid });
          setEdge(db, from, uid, { id: myId, at: now, by: uid });
          delete db.freq[reqKey(from, uid)];
          if (mineToo) { const r = db.freq[reqKey(uid, from)]; if (r && r.st === 'p') delete db.freq[reqKey(uid, from)]; }
        });
      },
      // 對方那邊已經有我（舊版接受、或只寫了一半）→ 補上我這邊＋刪掉我送出的申請（規則：對方那份存在才能寫）
      async adoptBack(uid, fid, fidId, dropMine) {
        return op(db => {
          own(uid); soc(db);
          if (!edge(db, fid, uid)) deny('對方沒有加我');
          if (!idOf(db, fidId, fid)) deny('ID 要和帳號對得上');
          setEdge(db, uid, fid, { id: fidId, at: Date.now(), by: uid });
          if (dropMine) { const r = db.freq[reqKey(uid, fid)]; if (r && r.st === 'p') delete db.freq[reqKey(uid, fid)]; }
        });
      },
      // 舊關係轉換（交易）：對方那邊有我 → 'mutual'（不動）；沒有 → 我這邊刪掉、改成我送給他的申請（7 天從現在算）→ 'req'
      async convertOneWay(uid, fid, myId, fidId) {
        return op(db => {
          own(uid); soc(db);
          if (edge(db, fid, uid)) return 'mutual';
          const k = reqKey(uid, fid);
          if (!db.freq[k]) {
            if (!idOf(db, myId, uid) || !idOf(db, fidId, fid)) deny('ID 要和帳號對得上');
            db.freq[k] = { from: uid, to: fid, fromId: myId, toId: fidId, st: 'p', at: Date.now(), conv: true };
          }
          delEdge(db, uid, fid);
          return 'req';
        });
      },
      // 刪好友：兩邊一起刪（規則：好友文件的兩個人都可以刪）
      async unfriend(uid, fid) { return op(db => { own(uid); soc(db); delEdge(db, uid, fid); delEdge(db, fid, uid); }); },
      async deleteSocial(uid) {
        return op(db => {
          own(uid); soc(db);
          const id = db.myid[uid];
          if (id && db.ids[id] && db.ids[id].uid === uid) delete db.ids[id];
          Object.keys(db.friends[uid] || {}).forEach(f => delEdge(db, f, uid));   // P11c 對方清單裡的我也刪掉
          Object.keys(db.freq).forEach(k => { const r = db.freq[k]; if (r.to === uid || (r.from === uid && (r.st === 'p' || r.at < Date.now() - REQ_COOL_DAYS * DAY))) delete db.freq[k]; });
          delete db.myid[uid]; delete db.pub[uid]; delete db.friends[uid];
          if (db.inbox) delete db.inbox[uid];   // P10b 我的收件匣
          if (db.rbox) delete db.rbox[uid];     // P12b 我的踢館收件匣（派遣票規則不能刪，留著）
        });
      },
      // ---- P10b 好友互助收件匣 inbox/{收件人}/items/{文件 ID}（照 firestore.rules 同樣的檢查）----
      async sendHelp(from, to, docId, doc) {
        return op(db => {
          own(from); soc(db); db.inbox = db.inbox || {};
          const now = Date.now();
          if (isBanned(db, from)) throw err('permission-denied', '停權中不能互助');
          if (!db.users[from] || !db.users[from].email) throw err('permission-denied', '訪客不能互助');
          if (!to || to === from) throw err('permission-denied', '不能送給自己');
          // 互加檢查：我加了他、他也加了我
          if (!edge(db, to, from) || !edge(db, from, to)) throw err('permission-denied', '要互加好友');
          const why = inboxBad(docId, doc, from, now);
          if (why) throw err('permission-denied', why);
          const box = db.inbox[to] = db.inbox[to] || {};
          if (box[docId]) throw err('permission-denied', '文件已經存在（今天送過了）');   // 不能覆蓋
          box[docId] = Object.assign({}, doc, { createdAt: now });
        });
      },
      async listInbox(uid) { return op(db => { own(uid); const box = (db.inbox && db.inbox[uid]) || {}; return Object.keys(box).map(id => Object.assign({ id }, box[id])); }); },
      async deleteInbox(uid, id) { return op(db => { own(uid); if (db.inbox && db.inbox[uid]) delete db.inbox[uid][id]; }); },
      // ---- P12b 踢館（照 firestore.rules 同樣的檢查；一次送出＝一批寫入，全部通過才寫）----
      // 送出一次踢館：在「交易」裡讀對方保護、自己的派遣票、本週成績，組成一批寫入（收件匣＋派遣票＋保護＋本週成績）
      async raidSend(me, to, docId, doc) {
        return op(db => {
          own(me); raidDb(db);
          const now = Date.now(), day = twDay(now), L = CONFIG_RAID.limits;
          if (isBanned(db, me)) throw err('permission-denied', '停權中不能踢館');
          const sb = db.rshield[to];
          if (doc.t !== 'rv' && sb && sb.last > now - L.shieldHours * HOUR) throw err('shield', '對方保護中');   // P12 補充 2：復仇不管保護
          if (sb && sb.day === day && sb.wins >= L.maxLossesPerDay) throw err('full', '對方今天被踢滿了');
          const d = Object.assign({}, doc, { createdAt: NOW_MARK });
          const ops = [];
          if (d.t === 'raid') {
            let n = -1;
            for (let i = 0; i < L.perDay; i++) {
              const t = db.rtix[tixKey(me, day, i)];
              if (!t) { n = i; break; }
              if (t.to === to) throw err('hit', '今天已經踢過這間店了');   // P12c：本機紀錄被清掉時，從今天的派遣票認出來
            }
            if (n < 0) throw err('used', '今天 5 次用完了');
            d.n = n;
            ops.push({ k: 'tix', id: tixKey(me, day, n), d: { to, at: NOW_MARK } });
          }
          ops.push({ k: 'box', to, id: docId, d });
          ops.push(...raidCompanions(db, me, to, docId, d, now));
          const why = raidBad(db, me, ops, now);
          if (why) throw err('permission-denied', why);
          raidApply(db, ops, now);
          return { n: d.n, createdAt: now };
        });
      },
      // 測試用：直接送一批寫入（模擬改過的客戶端亂送），一樣照規則檢查
      async raidBatch(me, ops) {
        return op(db => {
          own(me); raidDb(db);
          const now = Date.now();
          const why = raidBad(db, me, ops, now);
          if (why) throw err('permission-denied', why);
          raidApply(db, ops, now);
        });
      },
      async raidList(me) { return op(db => { own(me); raidDb(db); const box = db.rbox[me] || {}; return Object.keys(box).map(id => Object.assign({ id }, box[id])); }); },
      async raidDelete(me, id) { return op(db => { own(me); raidDb(db); if (db.rbox[me]) delete db.rbox[me][id]; }); },
      // P12 補充 2b：讀自己收件匣的某一筆（復仇前確認原文件還在；不在回傳 null）
      async raidGet(me, id) { return op(db => { own(me); raidDb(db); const x = db.rbox[me] && db.rbox[me][id]; return x ? Object.assign({ id }, x) : null; }); },
      async raidShields(uids) { return op(db => { signedIn(); raidDb(db); return uids.map(u => db.rshield[u] ? Object.assign({ uid: u }, db.rshield[u]) : null); }); },
      async raidWeekGet(w, uid) { return op(db => { signedIn(); raidDb(db); return (db.rweek[w] && db.rweek[w][uid]) || null; }); },
      // P12c 稱號：某一週照 rw 或 rb 由大到小的前 n 名（和真後端 orderBy(field,'desc').limit(n) 一樣；同分照文件 ID 由大到小排）
      async raidWeekTop(w, field, n) {
        return op(db => {
          signedIn(); raidDb(db);
          const wk = db.rweek[w] || {};
          return Object.keys(wk).sort().reverse().map(uid => Object.assign({ uid }, wk[uid])).filter(x => typeof x[field] === 'number')
            .sort((a, b) => b[field] - a[field]).slice(0, n);
        });
      },
      // ---- T4 玩家摘要 players/{uid}、T12 自動備份 savebak/{uid}/b/{格}（照 firestore.rules 同樣的檢查）----
      // 時間欄位（first、last、lostAt、at）模擬後端存毫秒數字
      async getPlayer(uid) { return op(db => { own(uid); const p = db.players && db.players[uid]; return p ? Object.assign({}, p) : null; }); },
      async putPlayer(uid, doc) {
        return op(db => {
          own(uid); db.players = db.players || {};
          const now = Date.now(), old = db.players[uid];
          const why = playerBad(doc, now);
          if (why) deny(why);
          if (old && old.first !== doc.first) deny('第一次出現的時間不能改');
          if (old && !(old.last < now - PLAYER_GAP_MS)) deny('最快 10 分鐘寫一次');
          db.players[uid] = Object.assign({}, doc, { last: now });
        });
      },
      async putBak(uid, slot, doc) {
        return op(db => {
          own(uid); db.bak = db.bak || {};
          const now = Date.now(), mine = db.bak[uid] = db.bak[uid] || {}, old = mine[slot];
          const why = bakBad(slot, doc);
          if (why) deny(why);
          if (old && slot[0] === 'd' && !(old.at < now - BAK_DAY_GAP_MS)) deny('每日備份一天只能蓋一次');
          mine[slot] = Object.assign({}, doc, { at: now });
        });
      },
      async deleteTrack(uid) { return op(db => { own(uid); if (db.players) delete db.players[uid]; if (db.bak) delete db.bak[uid]; }); },
      // ---- T14 補償單 fix/{uid}/items/{id}（照 firestore.rules：本人只能讀自己的、只能把「待領」改成已領 done／不要 no，過期不能改）----
      // 時間欄位（at、exp、doneAt）模擬後端存毫秒數字；單子由 GM 後台開（測試直接放進模擬雲端 db.fix[uid][id]）
      async fixList(uid) {
        return op(db => {
          own(uid);
          const m = (db.fix || {})[uid] || {};
          return Object.keys(m).filter(id => m[id] && m[id].st === 'wait').map(id => Object.assign({}, m[id], { id }));
        });
      },
      async fixGet(uid, id) {
        return op(db => { own(uid); const f = ((db.fix || {})[uid] || {})[id]; return f ? Object.assign({}, f, { id }) : null; });
      },
      // T15 還原單要還原的那份（gmbak/{uid}/b/{id}；規則：本人只能讀自己的那一份）
      async fixBak(uid, id) {
        return op(db => { own(uid); const x = ((db.gmbak || {})[uid] || {})[id]; return x ? Object.assign({}, x) : null; });
      },
      async fixMark(uid, id, st) {
        return op(db => {
          own(uid);
          const f = ((db.fix || {})[uid] || {})[id], now = Date.now();
          if (!f || f.st !== 'wait' || !['done', 'no'].includes(st) || !(now < f.exp)) deny('不能改這張補償單');
          if (f.kind === 'takeback' && st !== 'done') deny('更正單不能不要');
          f.st = st; f.doneAt = now;
        });
      },
      // ---- T6 回報 feedback/{uid}_{day}_{0～4}＋截圖 feedbackimg、GM 來信 mail/{uid}/items（照 firestore.rules 同樣的檢查）----
      // 時間欄位（at、replyAt）模擬後端存毫秒數字；GM 的回覆、信件由測試直接放進模擬雲端（db.fb[id].reply、db.mail[uid][id]）
      async fbSend(uid, id, doc, img) {
        return op(db => {
          own(uid); db.fb = db.fb || {}; db.fbimg = db.fbimg || {};
          const now = Date.now(), day = twDay(now);
          if (isBanned(db, uid) && doc && doc.kind !== 'appeal') deny('停權中只能送停權申訴');
          if (![0, 1, 2, 3, 4].map(n => uid + '_' + day + '_' + n).includes(id)) deny('文件 ID 不對（一天最多 5 則）');
          if (db.fb[id]) deny('這一格今天已經用過了');
          const why = fbBad(uid, doc);
          if (why) deny(why);
          if (doc.shot !== (img != null)) deny('有沒有截圖對不上');
          if ('gid' in doc && !idOf(db, doc.gid, uid)) deny('遊戲 ID 不是自己的');
          if (img != null && !(typeof img === 'string' && img.length <= FB_IMG_MAX && /^data:image\/jpeg;base64,/.test(img))) deny('截圖不對');
          db.fb[id] = Object.assign({}, doc, { at: now });
          if (img != null) db.fbimg[id] = { uid, img };
        });
      },
      async fbMine(uid) {
        // 同真後端：只看最近 mineDays 天（文件 ID 從那天開始），照文件 ID 由小到大取前 mineDays×5 則
        const from = fbFrom(uid, CONFIG_FB.mineDays), n = CONFIG_FB.mineDays * CONFIG_FB.perDay;
        return op(db => { own(uid); const m = db.fb || {}; return Object.keys(m).filter(id => m[id].uid === uid && id >= from).sort().slice(0, n).map(id => Object.assign({}, m[id], { id })); });
      },
      async mailList(uid, n) {
        return op(db => {
          own(uid);
          const m = (db.mail || {})[uid] || {};
          return Object.keys(m).map(id => Object.assign({}, m[id], { id })).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, n);
        });
      },
      async mailUnread(uid) {
        return op(db => { own(uid); const m = (db.mail || {})[uid] || {}; return Math.min(100, Object.keys(m).filter(id => m[id].seen === false).length); });
      },
      async mailSeen(uid, id) {
        return op(db => { own(uid); const x = ((db.mail || {})[uid] || {})[id]; if (!x) deny('沒有這封信'); x.seen = true; });
      },
      // ---- T8 線上公告 app/live（登入的人都能讀）、T9 自己的停權 banned/{uid}（只有本人能讀）；時間存毫秒。GM 寫的由測試直接放進模擬雲端 ----
      async liveGet() { return op(db => { signedIn(); const d = (db.app || {}).live; return d ? Object.assign({}, d) : null; }); },
      async banGet(uid) { return op(db => { own(uid); const b = (db.banned || {})[uid]; return b ? Object.assign({}, b) : null; }); },
      // 刪帳號：自己的回報、截圖、信件
      async deleteFb(uid) {
        return op(db => {
          own(uid);
          Object.keys(db.fb || {}).forEach(id => { if (db.fb[id].uid === uid) { delete db.fb[id]; if (db.fbimg) delete db.fbimg[id]; } });
          if (db.mail) delete db.mail[uid];
        });
      },
      // 除錯用：直接把一份存檔放到雲端（測衝突）
      async debugPut(uid, dataStr, simServerTime) { return this.save(uid, dataStr, simServerTime, null); },
    };
  }

  // ---- T4／T12 格式檢查（和 firestore.rules 的 validPlayer、validBak 一樣；模擬後端拿來擋，真後端由規則擋）----
  const PLAYER_GAP_MS = 10 * 60000, BAK_DAY_GAP_MS = 20 * 3600000;
  const PLAYER_KEYS = ['first', 'days', 'ver', 'fmt', 'plat', 'g', 'life', 'coins', 'hands', 'tier', 'tables', 'play', 'rate'];
  const PLAYER_OPT = ['gid', 'name', 'dbg', 'open', 'lostAt', 'lost'];
  const BAK_KEYS = ['data', 'v', 'why', 'life', 'coins', 'open', 'sst'];
  const BAK_WHY = ['day', 'adopt', 'pick', 'upgrade', 'fix', 'restore'];   // T15：restore＝套用還原單前
  const BAK_SLOTS = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'e0', 'e1', 'e2', 'e3', 'e4'];
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  function playerBad(d, now) {
    if (!d || typeof d !== 'object') return '資料不對';
    const ks = Object.keys(d);
    if (!PLAYER_KEYS.every(k => ks.includes(k)) || !ks.every(k => PLAYER_KEYS.includes(k) || PLAYER_OPT.includes(k))) return '欄位不對';
    if (!isNum(d.first) || d.first > now) return 'first 不對';
    if (!Array.isArray(d.days) || d.days.length < 1 || d.days.length > 60) return 'days 不對';
    if (typeof d.ver !== 'string' || d.ver.length > 20 || typeof d.plat !== 'string' || d.plat.length > 20) return '版本、平台不對';
    if (!isInt(d.fmt) || typeof d.g !== 'boolean' || !isInt(d.tier) || !isInt(d.tables)) return '型別不對';
    if (!['life', 'coins', 'hands', 'play', 'rate'].every(k => isNum(d[k]))) return '數字不對';
    if ('gid' in d && !(typeof d.gid === 'string' && ID_RE.test(d.gid))) return '遊戲 ID 不對';
    if ('name' in d && !okStr(d.name, 80)) return '店名不對';
    if ('dbg' in d && typeof d.dbg !== 'boolean') return 'dbg 不對';
    if ('open' in d && !(typeof d.open === 'string' && d.open.length <= 200)) return 'open 不對';
    if ('lostAt' in d && !(isNum(d.lostAt) && d.lostAt <= now)) return 'lostAt 不對';
    if ('lost' in d && !(typeof d.lost === 'string' && d.lost.length <= 200)) return 'lost 不對';
    return '';
  }
  function bakBad(slot, d) {
    if (!/^(d[0-6]|e[0-4])$/.test(String(slot))) return '備份格不對';
    if (!d || typeof d !== 'object') return '欄位不對';
    const { fix, ...rest } = d;                       // T15：fix（套用哪張單之前的備份）可有可無
    if (!has(rest, BAK_KEYS) || ('fix' in d && !(typeof fix === 'string' && fix.length >= 1 && fix.length <= 40))) return '欄位不對';
    if (typeof d.data !== 'string' || d.data.length > 200000) return '備份太大';
    if (!isInt(d.v) || d.v < 1 || d.v > 100 || !BAK_WHY.includes(d.why)) return '版本、原因不對';
    if (!isNum(d.life) || !isNum(d.coins) || !isNum(d.sst) || typeof d.open !== 'string' || d.open.length > 200) return '摘要不對';
    return '';
  }

  // ---- T6 回報格式（和 firestore.rules 的 feedback 一樣）----
  const FB_KEYS = ['uid', 'kind', 'text', 'ver', 'plat', 'shot', 'st'], FB_OPT = ['scr', 'gid'], FB_KINDS = ['bug', 'idea', 'report', 'other', 'appeal'];   // T9 appeal＝停權申訴
  const FB_IMG_MAX = 280000;   // 截圖（data URL 字串）最長幾個字，同規則
  function fbBad(uid, d) {
    if (!d || typeof d !== 'object') return '資料不對';
    const ks = Object.keys(d);
    if (!FB_KEYS.every(k => ks.includes(k)) || !ks.every(k => FB_KEYS.includes(k) || FB_OPT.includes(k))) return '欄位不對';
    if (d.uid !== uid) return 'uid 要是自己';
    if (!FB_KINDS.includes(d.kind)) return '類別不對';
    if (typeof d.text !== 'string' || [...d.text].length < 10 || d.text.length > 1000) return '內容要 10～1000 字';
    if (typeof d.ver !== 'string' || d.ver.length > 20 || typeof d.plat !== 'string' || d.plat.length > 200) return '版本、裝置不對';
    if ('scr' in d && !(typeof d.scr === 'string' && d.scr.length <= 40)) return '畫面不對';
    if ('gid' in d && !(typeof d.gid === 'string' && ID_RE.test(d.gid))) return '遊戲 ID 不對';
    if (typeof d.shot !== 'boolean' || d.st !== 'new') return '狀態不對';
    return '';
  }

  // ---- P7 公開資料格式（和 firestore.rules 的 validPublic 一樣；模擬後端拿來擋，真後端由規則擋）----
  const ID_RE = /^[1-9][0-9]{7}$/;
  // 「我的回報」查詢的起點：{uid}_{最近 days 天的第一天}（遊戲日，早上 5:00 換日）
  const fbFrom = (uid, days) => uid + '_' + twDay((serverEstimate() != null ? serverEstimate() : Date.now()) - (days - 1) * 86400000);   // 和「今天」同一個伺服器時間估計（手機時鐘偏差大也不會錯）
  const LOOK_RE = /^v1;[1-7]\.[0-9](,[1-7]\.[0-9]){0,7};c([0-9]|1[0-5])$/;   // P13b：c 旗標 0～15（1 21 點、2 百家樂、4 三公、8 妞妞）
  const AV_RE = /^v1(-[0-9]{1,2}){8}$/;
  const PUB_KEYS = ['id', 'name', 'ownerName', 'life', 'look', 'av', 'codexMask', 'tierLv', 'tables', 'days', 'v'];
  const PUB_OPT = ['ex', 'dn', 'fn', 'rq', 'cash', 'df', 'gl', 'ad', 'lf'];   // P9 修正 2：可有可無（舊版 v1 沒有）；P11c fn＝好友人數、rq＝等我回覆的申請數；P12 踢館 cash 現金、df 防守 %、gl 保全等級、ad 王牌荷官
  // P11c 好友申請的天數（和 firestore.rules 一樣；要改兩邊一起改）
  const REQ_EXP_DAYS = 7, REQ_COOL_DAYS = 3;
  const EX_RE = /^v2;a[01];f[0-9]{1,2}\.[0-9]{1,2};g[0-9]\.[0-9]$/;
  // P13i 左欄（和 firestore.rules 的 validPublicExtra 一樣；格式說明在 js/social.js lfStr）
  const LF_RE = /^v1;p[0-2];b[0-2];f[01][01];s[n0-9][.][n0-9];x(n|[0-9][0-9][rw])([.](n|[0-9][0-9][rw])){0,7};h[n0-9][.][n0-9](;[a-z][0-9a-z.]{0,30}){0,4}$/;
  const utf8Len = s => new TextEncoder().encode(s).length;
  const okStr = (s, maxBytes) => typeof s === 'string' && s.length >= 1 && utf8Len(s) <= maxBytes && !/[<>"\\\n\r]/.test(s);
  const isInt = v => typeof v === 'number' && Number.isInteger(v);
  function publicOk(d) {
    if (!d || typeof d !== 'object') return false;
    const ks = Object.keys(d);
    if (!PUB_KEYS.every(k => ks.includes(k)) || !ks.every(k => PUB_KEYS.includes(k) || PUB_OPT.includes(k))) return false;
    if ('ex' in d && !(typeof d.ex === 'string' && EX_RE.test(d.ex))) return false;
    if ('dn' in d && !okStr(d.dn, 400)) return false;
    if ('lf' in d && !(typeof d.lf === 'string' && d.lf.length <= 200 && LF_RE.test(d.lf))) return false;
    if (['fn', 'rq'].some(k => k in d && !(isInt(d[k]) && d[k] >= 0 && d[k] <= 999))) return false;
    // P12 踢館（和 firestore.rules 的 validPublicExtra 一樣）
    if ('cash' in d && !(typeof d.cash === 'number' && Number.isFinite(d.cash) && d.cash >= 0 && d.cash < 1e18)) return false;
    if ('df' in d && !(isInt(d.df) && d.df >= 0 && d.df <= 20)) return false;
    if ('gl' in d && !(isInt(d.gl) && d.gl >= 0 && d.gl <= 10)) return false;
    if ('ad' in d && !(d.ad === null || (typeof d.ad === 'string' && /^[a-z0-9_]{1,24}$/.test(d.ad)))) return false;
    return typeof d.id === 'string' && ID_RE.test(d.id) && okStr(d.name, 80) && okStr(d.ownerName, 48)
      && typeof d.life === 'number' && Number.isFinite(d.life) && d.life >= 0
      && typeof d.look === 'string' && LOOK_RE.test(d.look) && (d.av === null || (typeof d.av === 'string' && AV_RE.test(d.av)))
      && isInt(d.codexMask) && d.codexMask >= 0 && d.codexMask <= 1048575 && isInt(d.tierLv) && d.tierLv >= 1 && d.tierLv <= 10
      && isInt(d.tables) && d.tables >= 1 && d.tables <= 8 && isInt(d.days) && d.days >= 0 && d.days <= 100000 && (d.v === 1 || d.v === 2);
  }

  // ---- P10b 收件匣文件格式（和 firestore.rules 的 inbox 規則一樣；模擬後端拿來擋，真後端由規則擋）----
  // day：用伺服器時間算的「台灣時間（UTC+8）減 5 小時」日期；docId＝{day}_{from}_{type}_0（每種每天一份，不能覆蓋＝每日上限）
  function twDay(ms) {
    const d = new Date(ms + (8 - 5) * 3600000);
    const p = n => (n < 10 ? '0' : '') + n;
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }
  const SP_LIST = ['fast', 'lucky', 'fortune', 'kind', 'steady'];
  const has = (o, keys) => { const ks = Object.keys(o); return ks.length === keys.length && keys.every(k => ks.includes(k)); };
  // 不合格回傳原因（字串），合格回傳空字串
  function inboxBad(docId, d, from, now) {
    if (!d || typeof d !== 'object' || !has(d, ['type', 'from', 'fromName', 'day', 'payload'])) return '欄位不對';
    if (d.from !== from) return '寄件人要是自己';
    if (!['intro', 'lend', 'like'].includes(d.type)) return '種類不對';
    if (!okStr(d.fromName, 48)) return '名字不對';
    if (d.day !== twDay(now)) return '日期要用伺服器時間算';
    if (docId !== d.day + '_' + from + '_' + d.type + '_0') return '文件 ID 不對';
    const p = d.payload;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return '內容不對';
    if (d.type === 'like') return Object.keys(p).length === 0 ? '' : '讚不能有內容';
    if (d.type === 'intro') return has(p, ['guest']) && typeof p.guest === 'string' && /^[a-z0-9]{1,16}$/.test(p.guest) ? '' : '客人不對';
    const ok = has(p, ['dealerId', 'nick', 'star', 'sp', 'g', 'lv', 'until']) && typeof p.dealerId === 'string' && /^[a-z0-9_]{1,24}$/.test(p.dealerId)
      && (p.nick === null || okStr(p.nick, 36)) && isInt(p.star) && p.star >= 1 && p.star <= 3 && SP_LIST.includes(p.sp) && (p.g === 'f' || p.g === 'm')
      && isInt(p.lv) && p.lv >= 0 && p.lv <= 10 && isInt(p.until) && p.until > now && p.until <= now + 15000000;
    return ok ? '' : '荷官資料不對';
  }

  // T0：雲端那份是比較新的遊戲版本存的（不能讀來用、也不能蓋掉）
  const docNewer = v => Number.isInteger(v) && v > A.saveVersion;
  const newerErr = () => err('newer', '雲端存檔比這個網頁新');

  // 雲端那份（data 字串）可不可以蓋掉：雲端沒有、舊格式沒有 saveId、或 saveId 在 allow 名單裡
  // newStr（T15）：要寫上去的那份。雲端那份「還原次數」比較大＝老闆幫他還原過、這台是還原前的舊進度 → 不能蓋（重新比對會換成雲端那份）
  function canOverwrite(dataStr, allow, newStr) {
    if (!dataStr) return true;
    let c = null;
    try { c = JSON.parse(dataStr); } catch (e) { return true; }
    const rn = x => (x && Number.isInteger(x.restoreN) && x.restoreN > 0 ? x.restoreN : 0);
    if (newStr) { let n = null; try { n = JSON.parse(newStr); } catch (e) { n = null; } if (rn(c) > rn(n)) return false; }
    const cid = (c && c.saveId) || null;
    return !cid || allow.includes(cid);
  }

  // ================= 真後端（Firebase compat SDK）=================
  const loaded = new Set();
  function loadScript(src) {
    if (loaded.has(src)) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = () => { loaded.add(src); res(); }; s.onerror = () => { s.remove(); rej(err('sdk', '載不到 ' + src)); }; s.onabort = () => rej(err('sdk', '載不到 ' + src));
      document.head.appendChild(s);
    });
  }
  async function loadSdk() {
    const base = A.sdkBase + A.sdkVersion + '/';
    await withTimeout(loadScript(base + 'firebase-app-compat.js'));
    await withTimeout(loadScript(base + 'firebase-auth-compat.js'));
    await withTimeout(loadScript(base + 'firebase-firestore-compat.js'));
    if (!window.firebase || !firebase.auth || !firebase.firestore) throw err('sdk', 'SDK 不完整');
  }
  function RealBackend() {
    const app = firebase.initializeApp(FIREBASE_CONFIG);
    const auth = firebase.auth(app);
    const db = firebase.firestore(app);
    const provider = () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return p; };
    const FV = firebase.firestore.FieldValue;
    const fdoc = (a, b) => db.collection('users').doc(a).collection('friends').doc(b);   // a 的好友清單裡的 b
    const rdoc = (a, b) => db.collection('freq').doc(a + '_' + b);                       // P11c a 送給 b 的好友申請
    let off = false;
    const wrap = u => u ? { uid: u.uid, isAnonymous: u.isAnonymous, email: u.email || (u.providerData[0] && u.providerData[0].email) || null,
      created: (u.metadata && Date.parse(u.metadata.creationTime)) || null } : null;   // T4 created：帳號建立時間
    const popupCancelled = e => e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request');
    return {
      mode: 'real',
      restore() {
        return new Promise(res => { const un = auth.onAuthStateChanged(u => { un(); res(wrap(u)); }); });
      },
      async signInAnon() { const c = await withTimeout(auth.signInAnonymously()); return wrap(c.user); },
      async linkGoogle() {
        try {
          const c = await auth.currentUser.linkWithPopup(provider());   // 用彈出視窗（不用 redirect：Safari 第三方儲存會出問題）
          return { ok: true, user: wrap(c.user) };
        } catch (e) {
          if (popupCancelled(e)) return { cancelled: true };
          if (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use') {
            const cred = e.credential || (firebase.auth.GoogleAuthProvider.credentialFromError && firebase.auth.GoogleAuthProvider.credentialFromError(e));
            if (!cred) throw e;
            const c = await auth.signInWithCredential(cred);              // 這個 Google 帳號已經有進度 → 改登入它
            return { switched: true, user: wrap(c.user) };
          }
          throw e;
        }
      },
      async signInGoogle() {
        try { const c = await auth.signInWithPopup(provider()); return { ok: true, user: wrap(c.user) }; }
        catch (e) { if (popupCancelled(e)) return { cancelled: true }; throw e; }
      },
      async load(uid) {
        const snap = await withTimeout(db.collection('saves').doc(uid).get({ source: 'server' }));
        if (!snap.exists) return null;
        const d = snap.data();
        if (docNewer(d.v)) return { newer: true, v: d.v };
        return { data: JSON.parse(d.data), simServerTime: d.simServerTime, updatedAt: d.updatedAt ? d.updatedAt.toMillis() : 0, v: d.v };
      },
      // 有 allow → 用交易（transaction）：讀雲端那份、確認可以蓋掉才寫入，兩步一起成功或一起失敗。
      // 交易在沒網路時會直接失敗，不會像 set() 一樣排隊、等連線後才把舊進度送出去
      // fixId（T14）：同一筆交易把補償單 fix/{uid}/items/{fixId} 標成已領；單子不是「待領」→ 整筆不寫（code='fix-gone'）
      async save(uid, dataStr, simServerTime, allow, fixId) {
        const ref = db.collection('saves').doc(uid);
        const fref = fixId ? db.collection('fix').doc(uid).collection('items').doc(fixId) : null;
        const doc = () => ({ data: dataStr, updatedAt: FV.serverTimestamp(), simServerTime, v: A.saveVersion });
        if (!allow) { await withTimeout(ref.set(doc())); return Date.now(); }
        let sent = false, dead = false;       // sent：送出過寫入（結果不明時，雲端可能收到了；SDK 自己重試也不能改回 false）；dead：等太久放棄了，之後不准再送
        try {
          await withTimeout(db.runTransaction(async tx => {
            const snap = await tx.get(ref);
            const fsnap = fref ? await tx.get(fref) : null;
            if (dead) throw err('timeout', '連線逾時');
            if (fref && (!fsnap.exists || fsnap.get('st') !== 'wait')) throw err('fix-gone', '這張補償單已經處理過了');
            if (snap.exists && docNewer(snap.get('v'))) throw newerErr();
            if (snap.exists && !canOverwrite(snap.get('data'), allow, dataStr)) throw err('conflict', '雲端有別台裝置的新進度');
            tx.set(ref, doc());
            if (fref) tx.update(fref, { st: 'done', doneAt: FV.serverTimestamp() });
            sent = true;
          }));
        } catch (e) {
          dead = true;
          // 確定沒寫進去：還沒送到寫入那一步、或伺服器明確拒絕（額度用完、規則不准）
          if (e && typeof e === 'object') { try { e.notSent = !sent || e.code === 'resource-exhausted' || e.code === 'permission-denied' || e.code === 'fix-gone'; } catch (e2) { /* 忽略 */ } }
          throw e;
        }
        return Date.now();
      },
      // 伺服器時間：寫一個 serverTimestamp 到 clock/{uid}，再從伺服器讀回來
      async serverNow(uid) {
        const ref = db.collection('clock').doc(uid);
        await withTimeout(ref.set({ t: FV.serverTimestamp() }));
        const snap = await withTimeout(ref.get({ source: 'server' }));
        return snap.get('t').toMillis();
      },
      // Firebase 規定「最近 5 分鐘內登入過」才能刪帳號。登入時間記在 ID token 的 auth_time：
      // 先看這個時間決定要不要重新驗證（這時還沒動到任何資料）。訪客沒辦法重新驗證，回傳 false。
      async needsReauth(cur, nowMs) {
        if (cur.isAnonymous) return false;
        const r = await withTimeout(auth.currentUser.getIdTokenResult());
        const t = Date.parse(r.authTime);
        return !(t > 0) || nowMs - t > A.recentLoginSec * 1000;
      },
      // 一定要在玩家點按鈕的當下直接呼叫（前面不能先 await 別的東西），不然 Safari／Chrome 會擋彈窗
      reauth() { return auth.currentUser.reauthenticateWithPopup(provider()); },
      async deleteData(cur) {
        await withTimeout(db.collection('saves').doc(cur.uid).delete());
        await withTimeout(db.collection('clock').doc(cur.uid).delete());
      },
      async deleteUser() { await withTimeout(auth.currentUser.delete()); },
      async signOut() { await auth.signOut(); },
      // ---- P7 遊戲 ID、公開資料、排行榜、好友 ----
      async getMyId(uid) {
        const s = await withTimeout(db.collection('myid').doc(uid).get({ source: 'server' }));
        return s.exists ? s.get('id') : null;
      },
      // 用交易佔號碼：ids/{id} 已經有人 → 換一個號碼重試；myid/{uid} 已經有 → 直接用（一個帳號一個 ID）
      async claimId(uid, gen, tries) {
        await withTimeout(auth.currentUser.getIdToken(true));   // 剛綁定 Google：換新的登入憑證，規則才看得到 Google 身分
        for (let k = 0; k < tries; k++) {
          const id = gen();
          const got = await withTimeout(db.runTransaction(async tx => {
            const mineRef = db.collection('myid').doc(uid);
            const mine = await tx.get(mineRef);
            if (mine.exists) return mine.get('id');
            const ref = db.collection('ids').doc(id);
            if ((await tx.get(ref)).exists) return null;
            tx.set(ref, { uid, at: FV.serverTimestamp() });
            tx.set(mineRef, { id });
            return id;
          }));
          if (got) return got;
        }
        throw err('id-busy', '一直抽到別人的號碼');
      },
      async putPublic(uid, doc) { await withTimeout(db.collection('public').doc(uid).set(Object.assign({}, doc, { updatedAt: FV.serverTimestamp() }))); },
      async getPublic(uid) {
        const s = await withTimeout(db.collection('public').doc(uid).get());
        return s.exists ? Object.assign({ uid }, s.data()) : null;
      },
      async getPublics(uids) {
        return Promise.all(uids.map(u => withTimeout(db.collection('public').doc(u).get()).then(s => s.exists ? Object.assign({ uid: u }, s.data()) : null).catch(() => null)));
      },
      async lookupId(id) {
        const s = await withTimeout(db.collection('ids').doc(id).get());
        return s.exists ? s.get('uid') : null;
      },
      async top(n) {
        const q = await withTimeout(db.collection('public').orderBy('life', 'desc').limit(n).get());
        return q.docs.map(d => Object.assign({ uid: d.id }, d.data()));
      },
      // 我的名次＝比我多的人數＋1；SDK 不支援計數查詢時回傳 null（畫面顯示「榜外」）
      async rankOf(life) {
        const q = db.collection('public').where('life', '>', life);
        if (typeof q.count !== 'function') return null;
        const s = await withTimeout(q.count().get());
        return s.data().count + 1;
      },
      async listFriends(uid) {
        const q = await withTimeout(db.collection('users').doc(uid).collection('friends').get());
        return q.docs.map(d => ({ uid: d.id, id: d.get('id'), at: d.get('at') ? d.get('at').toMillis() : 0, by: d.get('by') || null }));
      },
      async addFriend(uid, fid, id) { await withTimeout(fdoc(uid, fid).set({ id, at: FV.serverTimestamp() })); },
      async removeFriend(uid, fid) { await withTimeout(fdoc(uid, fid).delete()); },
      // 讀不到（沒網路、被擋）＝null，不是 false：轉換舊關係時不能把「讀不到」當成「對方沒加我」
      async friendsBack(uid, fids) {
        return Promise.all(fids.map(f => withTimeout(fdoc(f, uid).get({ source: 'server' })).then(s => s.exists).catch(() => null)));
      },
      // ---- P11c 好友申請 freq/{申請者}_{對象}（規則見 firestore.rules）----
      async listReqs(uid) {
        const col = db.collection('freq');
        const ms = d => { const x = d.data(); return Object.assign({}, x, { at: x.at && x.at.toMillis ? x.at.toMillis() : 0 }); };
        const [a, b] = await Promise.all([
          withTimeout(col.where('to', '==', uid).limit(100).get({ source: 'server' })),
          withTimeout(col.where('from', '==', uid).limit(100).get({ source: 'server' })),
        ]);
        return { inc: a.docs.map(ms), out: b.docs.map(ms) };
      },
      async sendReq(uid, to, fromId, toId, conv) {
        await withTimeout(rdoc(uid, to).set({ from: uid, to, fromId, toId, st: 'p', at: FV.serverTimestamp(), conv: !!conv }));
      },
      async rejectReq(uid, from) { await withTimeout(rdoc(from, uid).update({ st: 'x', at: FV.serverTimestamp() })); },
      async cancelReq(uid, to) { await withTimeout(rdoc(uid, to).delete()); },
      async dropReq(uid, from) { await withTimeout(rdoc(from, uid).delete()); },
      // 同一批寫入：兩邊好友＋刪申請（規則要「對方還在等的申請」存在；兩邊要一起寫）
      async acceptReq(uid, from, myId, fromId, mineToo) {
        const b = db.batch();
        b.set(fdoc(uid, from), { id: fromId, at: FV.serverTimestamp(), by: uid });
        b.set(fdoc(from, uid), { id: myId, at: FV.serverTimestamp(), by: uid });
        b.delete(rdoc(from, uid));
        if (mineToo) b.delete(rdoc(uid, from));
        await withTimeout(b.commit());
      },
      async adoptBack(uid, fid, fidId, dropMine) {
        const b = db.batch();
        b.set(fdoc(uid, fid), { id: fidId, at: FV.serverTimestamp(), by: uid });
        if (dropMine) b.delete(rdoc(uid, fid));
        await withTimeout(b.commit());
      },
      // 交易：讀對方那份（有＝互相好友，不動），沒有才把我這邊換成申請；交易期間對方剛好加我 → 交易會重跑，不會弄丟
      async convertOneWay(uid, fid, myId, fidId) {
        return withTimeout(db.runTransaction(async tx => {
          const back = await tx.get(fdoc(fid, uid));
          if (back.exists) return 'mutual';
          const r = await tx.get(rdoc(uid, fid));
          if (!r.exists) tx.set(rdoc(uid, fid), { from: uid, to: fid, fromId: myId, toId: fidId, st: 'p', at: FV.serverTimestamp(), conv: true });
          tx.delete(fdoc(uid, fid));
          return 'req';
        }));
      },
      async unfriend(uid, fid) {
        const b = db.batch();
        b.delete(fdoc(uid, fid)); b.delete(fdoc(fid, uid));
        await withTimeout(b.commit());
      },
      async deleteSocial(uid) {
        const mine = await withTimeout(db.collection('myid').doc(uid).get());
        if (mine.exists) {
          await withTimeout(db.collection('ids').doc(mine.get('id')).delete()).catch(() => {});
          await withTimeout(db.collection('myid').doc(uid).delete());
        }
        await withTimeout(db.collection('public').doc(uid).delete());
        const fr = await withTimeout(db.collection('users').doc(uid).collection('friends').get());
        await Promise.all(fr.docs.map(d => withTimeout(fdoc(d.id, uid).delete()).catch(() => {})));   // P11c 對方清單裡的我
        await Promise.all(fr.docs.map(d => withTimeout(d.ref.delete())));
        // P11c 好友申請（被拒 3 天內的冷卻紀錄規則不讓我刪，略過）
        const rq = await withTimeout(this.listReqs(uid)).catch(() => ({ inc: [], out: [] }));
        await Promise.all(rq.inc.map(r => withTimeout(rdoc(r.from, uid).delete()).catch(() => {}))
          .concat(rq.out.map(r => withTimeout(rdoc(uid, r.to).delete()).catch(() => {}))));
        const ib = await withTimeout(db.collection('inbox').doc(uid).collection('items').get());   // P10b 我的收件匣
        await Promise.all(ib.docs.map(d => withTimeout(d.ref.delete())));
        const rb = await withTimeout(db.collection('raidbox').doc(uid).collection('items').get()).catch(() => ({ docs: [] }));   // P12b 踢館收件匣
        await Promise.all(rb.docs.map(d => withTimeout(d.ref.delete()).catch(() => {})));
      },
      // ---- P10b 好友互助收件匣（規則：只有寄件人本人、互加好友、每種每天一份、不能覆蓋；只有收件人能讀和刪）----
      async sendHelp(from, to, docId, doc) {
        await withTimeout(db.collection('inbox').doc(to).collection('items').doc(docId).set(Object.assign({}, doc, { createdAt: FV.serverTimestamp() })));
      },
      async listInbox(uid) {
        const q = await withTimeout(db.collection('inbox').doc(uid).collection('items').limit(60).get({ source: 'server' }));
        return q.docs.map(d => { const x = d.data(); return Object.assign({}, x, { id: d.id, createdAt: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0 }); });
      },
      async deleteInbox(uid, id) { await withTimeout(db.collection('inbox').doc(uid).collection('items').doc(id).delete()); },
      // ---- P12b 踢館（規則見 firestore.rules 的 raidbox／raidtix／raidshield／raidweek）----
      // 交易：讀對方保護、自己今天的派遣票、本週成績 → 同一批寫入（收件匣＋派遣票＋保護＋本週成績）
      async raidSend(me, to, docId, doc) {
        const L = CONFIG_RAID.limits, H = 3600000;
        const nowMs = serverEstimate() != null ? serverEstimate() : Date.now();
        const day = doc.day, w = Raid.weekOf(nowMs);
        const shRef = db.collection('raidshield').doc(to);
        const boxRef = db.collection('raidbox').doc(to).collection('items').doc(docId);
        const tixRef = n => db.collection('raidtix').doc(me + '_' + day + '_' + n);
        return withTimeout(db.runTransaction(async tx => {
          const sh = await tx.get(shRef);
          const sb = sh.exists ? { last: sh.get('last') ? sh.get('last').toMillis() : 0, day: sh.get('day'), wins: sh.get('wins') || 0 } : null;
          if (doc.t !== 'rv' && sb && sb.last > nowMs - L.shieldHours * H) throw err('shield', '對方保護中');   // P12 補充 2：復仇不管保護
          if (sb && sb.day === day && sb.wins >= L.maxLossesPerDay) throw err('full', '對方今天被踢滿了');
          const d = Object.assign({}, doc);
          if (d.t === 'raid') {
            let n = -1;
            for (let i = 0; i < L.perDay; i++) {
              const t = await tx.get(tixRef(i));
              if (!t.exists) { n = i; break; }
              if (t.get('to') === to) throw err('hit', '今天已經踢過這間店了');   // P12c：本機紀錄被清掉時，從今天的派遣票認出來
            }
            if (n < 0) throw err('used', '今天 5 次用完了');
            d.n = n;
          }
          const who = d.win ? me : to;
          const wRef = db.collection('raidweek').doc(String(w)).collection('p').doc(who);
          const ws = await tx.get(wRef);
          const old = ws.exists ? { rw: ws.get('rw') || 0, rb: ws.get('rb') || 0 } : { rw: 0, rb: 0 };
          const TS = FV.serverTimestamp();
          tx.set(boxRef, Object.assign(d, { createdAt: TS }));
          if (d.t === 'raid') tx.set(tixRef(d.n), { to, at: TS });
          if (d.win) tx.set(shRef, { last: TS, day, wins: sb && sb.day === day ? sb.wins + 1 : 1, ref: docId });
          tx.set(wRef, d.win ? { rw: old.rw + d.prize, rb: old.rb, at: TS, rt: to, ref: docId } : { rw: old.rw, rb: old.rb + 1, at: TS, rt: to, ref: docId });
          return { n: d.n, createdAt: nowMs };
        }));
      },
      async raidList(me) {
        const q = await withTimeout(db.collection('raidbox').doc(me).collection('items').limit(CONFIG_RAID.proto.inboxMax).get({ source: 'server' }));
        return q.docs.map(x => { const v = x.data(); return Object.assign({}, v, { id: x.id, createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0 }); });
      },
      async raidDelete(me, id) { await withTimeout(db.collection('raidbox').doc(me).collection('items').doc(id).delete()); },
      // P12 補充 2b：讀自己收件匣的某一筆（一定問伺服器，不用快取；不在回傳 null）
      async raidGet(me, id) {
        const s = await withTimeout(db.collection('raidbox').doc(me).collection('items').doc(id).get({ source: 'server' }));
        if (!s.exists) return null;
        const v = s.data();
        return Object.assign({}, v, { id: s.id, createdAt: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : 0 });
      },
      async raidShields(uids) {
        return Promise.all(uids.map(u => withTimeout(db.collection('raidshield').doc(u).get()).then(s => s.exists
          ? { uid: u, last: s.get('last') ? s.get('last').toMillis() : 0, day: s.get('day'), wins: s.get('wins') || 0, ref: s.get('ref') || '' } : null).catch(() => undefined)));
      },
      async raidWeekGet(w, uid) { const s = await withTimeout(db.collection('raidweek').doc(String(w)).collection('p').doc(uid).get()); return s.exists ? s.data() : null; },
      // P12c 稱號：單一欄位排序，不用建複合索引（企劃 61-3）
      async raidWeekTop(w, field, n) {
        const q = await withTimeout(db.collection('raidweek').doc(String(w)).collection('p').orderBy(field, 'desc').limit(n).get());
        return q.docs.map(x => { const v = x.data(); return { uid: x.id, rw: v.rw, rb: v.rb, at: v.at && v.at.toMillis ? v.at.toMillis() : 0 }; });
      },
      // ---- T4 玩家摘要、T12 自動備份（規則見 firestore.rules 的 players、savebak）----
      // 時間欄位外面一律用毫秒：讀回來轉毫秒，寫入時轉成 Firestore 的時間（last／at 用伺服器時間）
      async getPlayer(uid) {
        const s = await withTimeout(db.collection('players').doc(uid).get({ source: 'server' }));
        if (!s.exists) return null;
        const v = s.data(), ms = x => (x && x.toMillis ? Math.floor(x.toMillis()) : null);   // 取整數毫秒（寫的時候也是整數，前後才對得上）
        return Object.assign({}, v, { first: ms(v.first), last: ms(v.last) }, v.lostAt ? { lostAt: ms(v.lostAt) } : {});
      },
      async putPlayer(uid, doc) {
        const TS = firebase.firestore.Timestamp;
        const d = Object.assign({}, doc, { first: TS.fromMillis(Math.floor(doc.first)), last: FV.serverTimestamp() });
        if (doc.lostAt != null) d.lostAt = TS.fromMillis(Math.floor(doc.lostAt));
        await withTimeout(db.collection('players').doc(uid).set(d));
      },
      async putBak(uid, slot, doc) {
        await withTimeout(db.collection('savebak').doc(uid).collection('b').doc(slot).set(Object.assign({}, doc, { at: FV.serverTimestamp() })));
      },
      // 刪帳號：玩家摘要＋12 格備份（固定格名，不用先讀清單；沒有的格子刪了也不會錯）
      async deleteTrack(uid) {
        const b = db.batch();
        b.delete(db.collection('players').doc(uid));
        BAK_SLOTS.forEach(k => b.delete(db.collection('savebak').doc(uid).collection('b').doc(k)));
        await withTimeout(b.commit());
      },
      // ---- T14 補償單（規則見 firestore.rules 的 fix）：只讀「待領」的；時間轉成毫秒 ----
      async fixList(uid) {
        const q = await withTimeout(db.collection('fix').doc(uid).collection('items').where('st', '==', 'wait').get({ source: 'server' }));
        const ms = x => (x && x.toMillis ? Math.floor(x.toMillis()) : 0);
        return q.docs.map(x => { const v = x.data(); return Object.assign({}, v, { id: x.id, at: ms(v.at), exp: ms(v.exp), doneAt: v.doneAt ? ms(v.doneAt) : null }); });
      },
      async fixGet(uid, id) {
        const x = await withTimeout(db.collection('fix').doc(uid).collection('items').doc(id).get({ source: 'server' }));
        if (!x.exists) return null;
        const v = x.data(), ms = t => (t && t.toMillis ? Math.floor(t.toMillis()) : 0);
        return Object.assign({}, v, { id: x.id, at: ms(v.at), exp: ms(v.exp), doneAt: v.doneAt ? ms(v.doneAt) : null });
      },
      // T15 還原單要還原的那份（gmbak/{uid}/b/{id}）。時間轉毫秒
      async fixBak(uid, id) {
        const x = await withTimeout(db.collection('gmbak').doc(uid).collection('b').doc(id).get({ source: 'server' }));
        if (!x.exists) return null;
        const v = x.data(), ms = t => (t && t.toMillis ? Math.floor(t.toMillis()) : typeof t === 'number' ? t : 0);
        return { data: typeof v.data === 'string' ? v.data : '', v: v.v, sst: typeof v.sst === 'number' ? v.sst : 0, saveAt: ms(v.saveAt), at: ms(v.at) };
      },
      async fixMark(uid, id, st) {
        await withTimeout(db.collection('fix').doc(uid).collection('items').doc(id).update({ st, doneAt: FV.serverTimestamp() }));
      },
      // ---- T6 回報＋截圖（同一批寫入：規則要求截圖跟那則回報同時建立）、GM 來信（規則見 firestore.rules 的 feedback、feedbackimg、mail）----
      async fbSend(uid, id, doc, img) {
        const b = db.batch();
        b.set(db.collection('feedback').doc(id), Object.assign({}, doc, { at: FV.serverTimestamp() }));
        if (img != null) b.set(db.collection('feedbackimg').doc(id), { uid, img });
        await withTimeout(b.commit(), 40);   // 截圖最多約 200KB，慢的網路要久一點
      },
      // 自己的回報：一定要帶 where uid == 我（規則只讓玩家讀自己的）。
      //   只拿最近 mineDays 天：文件 ID ＝ {uid}_{遊戲日}_{n}，用「文件 ID ≥ {uid}_{那天}」篩，一天最多 5 則 → 最多 mineDays×5 則，limit 剛好全拿到（含今天用掉的格子）。
      //   不寫 orderBy：「等於＋文件 ID 範圍（由小到大）」用 Firestore 自動建的單欄索引就夠，不用另外建索引；拿回來自己依時間排
      async fbMine(uid) {
        const from = fbFrom(uid, CONFIG_FB.mineDays), n = CONFIG_FB.mineDays * CONFIG_FB.perDay;
        const q = await withTimeout(db.collection('feedback').where('uid', '==', uid).where(firebase.firestore.FieldPath.documentId(), '>=', from).limit(n).get({ source: 'server' }));
        const ms = x => (x && x.toMillis ? Math.floor(x.toMillis()) : 0);
        return q.docs.map(x => { const v = x.data(); return Object.assign({}, v, { id: x.id, at: ms(v.at), replyAt: v.replyAt ? ms(v.replyAt) : null }); });
      },
      async mailList(uid, n) {
        const q = await withTimeout(db.collection('mail').doc(uid).collection('items').orderBy('at', 'desc').limit(n).get({ source: 'server' }));
        const ms = x => (x && x.toMillis ? Math.floor(x.toMillis()) : 0);
        return q.docs.map(x => { const v = x.data(); return Object.assign({}, v, { id: x.id, at: ms(v.at) }); });
      },
      // 未讀幾封：只查 seen == false（沒有未讀時只算 1 次讀取）
      async mailUnread(uid) {
        const q = await withTimeout(db.collection('mail').doc(uid).collection('items').where('seen', '==', false).limit(100).get({ source: 'server' }));
        return q.size;
      },
      async mailSeen(uid, id) { await withTimeout(db.collection('mail').doc(uid).collection('items').doc(id).update({ seen: true })); },
      // ---- T8 線上公告 app/live、T9 自己的停權 banned/{uid}（各 1 次讀取；時間轉毫秒）----
      async liveGet() {
        const x = await withTimeout(db.collection('app').doc('live').get({ source: 'server' }));
        if (!x.exists) return null;
        const v = x.data(), ms = t => (t && t.toMillis ? Math.floor(t.toMillis()) : null);
        return Object.assign({}, v, { newsFrom: ms(v.newsFrom), newsTo: ms(v.newsTo), newsAt: ms(v.newsAt) });
      },
      async banGet(uid) {
        const x = await withTimeout(db.collection('banned').doc(uid).get({ source: 'server' }));
        if (!x.exists) return null;
        const v = x.data(), ms = t => (t && t.toMillis ? Math.floor(t.toMillis()) : null);
        return Object.assign({}, v, { until: ms(v.until), at: ms(v.at), liftAt: ms(v.liftAt) });
      },
      // 刪帳號：先列出自己的回報（有截圖的才刪截圖：規則要讀得到那份才准刪，不存在的刪不掉）、信件，再一批刪
      async deleteFb(uid) {
        const [fq, mq] = await Promise.all([
          withTimeout(db.collection('feedback').where('uid', '==', uid).get({ source: 'server' })),
          withTimeout(db.collection('mail').doc(uid).collection('items').get({ source: 'server' })),
        ]);
        const refs = [];
        fq.docs.forEach(x => { refs.push(x.ref); if (x.get('shot') === true) refs.push(db.collection('feedbackimg').doc(x.id)); });
        mq.docs.forEach(x => refs.push(x.ref));
        for (let i = 0; i < refs.length; i += 400) { const b = db.batch(); refs.slice(i, i + 400).forEach(r => b.delete(r)); await withTimeout(b.commit()); }
      },
      setOffline(v) { off = v; v ? db.disableNetwork() : db.enableNetwork(); },
      get offline() { return off || navigator.onLine === false; },
      async debugPut(uid, dataStr, simServerTime) { return this.save(uid, dataStr, simServerTime, null); },
    };
  }

  // ================= 對外介面 =================
  let be = null;
  let user = null;
  let srvAt = null, perfAt = 0;   // 最後一次拿到的伺服器時間，以及當時的 performance.now()

  async function init() {
    if (be && !be.sdkFailed) return be;
    const why = realBlockedReason();
    if (!why) {
      try { await loadSdk(); be = RealBackend(); }
      catch (e) {
        console.warn('Firebase SDK 載不到，先離線玩，稍後重試', e);
        be = MockBackend(true); be.sdkFailed = true; be.why = '載不到 Firebase SDK（沒網路？），稍後自動重試';
      }
    } else {
      be = MockBackend(); be.why = why;
    }
    return be;
  }
  // 確保有登入：先恢復上次的人，沒有就匿名登入成訪客
  async function ensureUser() {
    await init();
    if (!user) user = await be.restore();
    if (!user) user = await be.signInAnon();
    return user;
  }
  async function linkGoogle() { const r = await be.linkGoogle(user); if (r.user) user = r.user; return r; }
  async function signInGoogle() { const r = await be.signInGoogle(); if (r.user) user = r.user; return r; }
  // T0 擋門後：任何雲端動作都不再送出（存檔、公開資料、收件匣…），免得舊網頁領了東西卻存不進去
  let halted = false;
  const ok = () => { if (halted) throw newerErr(); };
  const load = async () => { ok(); return be.load(user.uid); };
  // allow：可以蓋掉的雲端 saveId 名單（null＝不檢查，直接蓋）
  // fixId（T14）：同一筆交易把這張補償單標成已領（一定要有 allow）
  const save = async (data, simServerTime, allow, fixId) => { ok(); return be.save(user.uid, JSON.stringify(data), simServerTime == null ? 0 : simServerTime, allow || null, fixId || null); };
  // 向伺服器要現在時間（記下當時的 performance.now()，之後用經過時間推算，不受裝置時間影響）
  async function serverNow() {
    const t = await be.serverNow(user.uid);
    srvAt = t; perfAt = performance.now();
    return t;
  }
  const serverEstimate = () => srvAt == null ? null : srvAt + (performance.now() - perfAt);
  const needsReauth = () => be.needsReauth(user, serverEstimate() != null ? serverEstimate() : Date.now());
  const reauth = () => be.reauth(user);         // 直接回傳（前面沒有 await），彈窗才會在點擊當下開
  // 刪雲端資料：先刪 P7 社交資料（遊戲 ID、公開資料、好友清單），再刪存檔
  async function deleteData() {
    if (be.deleteSocial) await be.deleteSocial(user.uid);
    // T4／T12：玩家摘要、自動備份一起刪。規則還沒發布時會被拒：不擋刪帳號（沒有規則＝本來就寫不進去，也沒東西可刪）
    if (be.deleteTrack) await be.deleteTrack(user.uid).catch(e => { if (e && e.code !== 'permission-denied') throw e; });
    // T6：自己的回報、截圖、GM 來信（同上：規則還沒發布時被拒不擋）
    if (be.deleteFb) await be.deleteFb(user.uid).catch(e => { if (e && e.code !== 'permission-denied') throw e; });
    await be.deleteData(user);
  }
  // ---- P7 ----
  const needUid = () => { ok(); if (!user) throw err('no-user', '還沒登入'); return user.uid; };
  const social = {
    getMyId: () => be.getMyId(needUid()),
    claimId: (gen, tries) => be.claimId(needUid(), gen, tries),
    putPublic: doc => be.putPublic(needUid(), doc),
    getPublic: uid => be.getPublic(uid),
    getPublics: uids => uids.length ? be.getPublics(uids) : Promise.resolve([]),
    lookupId: id => be.lookupId(id),
    top: n => be.top(n),
    rankOf: life => be.rankOf(life),
    listFriends: () => be.listFriends(needUid()),
    addFriend: (fid, id) => be.addFriend(needUid(), fid, id),
    removeFriend: fid => be.removeFriend(needUid(), fid),
    friendsBack: fids => fids.length ? be.friendsBack(needUid(), fids) : Promise.resolve([]),
    // P11c 好友申請
    listReqs: () => be.listReqs(needUid()),
    sendReq: (to, fromId, toId, conv) => be.sendReq(needUid(), to, fromId, toId, conv),
    rejectReq: from => be.rejectReq(needUid(), from),
    cancelReq: to => be.cancelReq(needUid(), to),
    dropReq: from => be.dropReq(needUid(), from),
    acceptReq: (from, myId, fromId, mineToo) => be.acceptReq(needUid(), from, myId, fromId, mineToo),
    adoptBack: (fid, fidId, dropMine) => be.adoptBack(needUid(), fid, fidId, dropMine),
    convertOneWay: (fid, myId, fidId) => be.convertOneWay(needUid(), fid, myId, fidId),
    unfriend: fid => be.unfriend(needUid(), fid),
    // P10b 好友互助
    sendHelp: (to, docId, doc) => be.sendHelp(needUid(), to, docId, doc),
    listInbox: () => be.listInbox(needUid()),
    deleteInbox: id => be.deleteInbox(needUid(), id),
  };
  // ---- P12b 踢館 ----
  const raid = {
    send: (to, docId, doc) => be.raidSend(needUid(), to, docId, doc),
    list: () => be.raidList(needUid()),
    del: id => be.raidDelete(needUid(), id),
    get: id => be.raidGet(needUid(), id),   // P12 補充 2b
    shields: uids => uids.length ? be.raidShields(uids) : Promise.resolve([]),
    weekGet: (w, uid) => be.raidWeekGet(w, uid),
    weekTop: (w, field, n) => be.raidWeekTop(w, field, n),
  };
  // ---- T4 玩家摘要、T12 自動備份（只能寫自己的；失敗由 js/sync.js 安靜重試，不影響遊戲）----
  // async：擋門後 needUid 丟出的錯也變成「失敗的 Promise」，呼叫的地方用 .then/.catch 接得到
  const track = {
    getPlayer: async () => be.getPlayer(needUid()),
    putPlayer: async doc => be.putPlayer(needUid(), doc),
    putBak: async (slot, doc) => be.putBak(needUid(), slot, doc),
  };
  // ---- T14 補償單（玩家只能讀自己的、標成已領或不要；開單只有 GM 後台）----
  const fix = {
    list: async () => be.fixList(needUid()),
    mark: async (id, st) => be.fixMark(needUid(), id, st),
    get: async id => be.fixGet(needUid(), id),
    bak: async id => be.fixBak(needUid(), id),   // T15：還原單的那份備份
  };
  // ---- T6 回報問題、GM 來信（js/feedback.js 用；玩家只能送自己的回報、讀自己的回報和信、把信標成看過）----
  const fb = {
    send: async (id, doc, img) => be.fbSend(needUid(), id, doc, img),
    mine: async () => be.fbMine(needUid()),
    mail: async n => be.mailList(needUid(), n || 30),
    unread: async () => be.mailUnread(needUid()),
    seen: async id => be.mailSeen(needUid(), id),
  };
  // ---- T8 線上公告、T9 自己的停權（js/live.js 用；玩家只能讀）----
  const live = {
    get: async () => { needUid(); return be.liveGet(); },
    ban: async () => be.banGet(needUid()),
  };
  async function deleteUser() { await be.deleteUser(user); user = null; }
  async function signOut() { await be.signOut(); user = null; }

  return {
    init, ensureUser, linkGoogle, signInGoogle, load, save, serverNow, serverEstimate, signOut,
    needsReauth, reauth, deleteData, deleteUser, social, raid, track, fix, fb, live, publicOk, ID_RE, inboxBad, twDay, REQ_EXP_DAYS, REQ_COOL_DAYS,
    halt: () => { halted = true; },
    get backend() { return be; },   // 測試用（模擬多帳號）
    setOffline: v => be && be.setOffline(v),
    debugPut: (data, sst) => be.debugPut(user.uid, JSON.stringify(data), sst),
    get user() { return user; },
    get mode() { return be ? be.mode : null; },
    get fallback() { return !!(be && be.why); },
    get why() { return be ? be.why || '' : ''; },
    get offline() { return be ? be.offline : false; },
    get synced() { return srvAt != null; },
  };
})();
