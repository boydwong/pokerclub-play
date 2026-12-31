// 遊戲狀態、規則計算（費用、倍率）、購買動作、存檔讀檔
// 規則數字全部來自 CONFIG（docs/企劃.md 第 11 節）

// ---- 簡單的事件廣播：之後的隨機事件卡、圖鑑、名氣等級（P4）可以掛在這裡 ----
// 目前會發出的事件：hand（每手結束）、guestArrive、guestLeave、full（客滿流失）、
//                   buyTable、upgrade、tierUp、milestone、heat（人氣變化）
const Bus = {
  handlers: {},
  on(name, fn) { (this.handlers[name] = this.handlers[name] || []).push(fn); },
  emit(name, data) { (this.handlers[name] || []).forEach(fn => { try { fn(data); } catch (e) { console.warn(e); } }); },
};

// ---- 「看過了」的小記號（更新公告、老闆公告、停權說明、橘點…；只存這台裝置，不進存檔）----
// 瀏覽器不准存、或空間滿了 → 改記在記憶體，這次開著就算看過（不然視窗按「知道了」會馬上再跳，永遠關不掉）
const Seen = (() => {
  const mem = {};
  const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  return {
    get: k => (k in mem ? mem[k] : raw(k)),
    set(k, v) {
      try { localStorage.setItem(k, v); } catch (e) { /* 存不進去：下面改記在記憶體 */ }
      if (raw(k) === String(v)) delete mem[k]; else mem[k] = String(v);
    },
  };
})();

// ---- 擋門（T0，docs/測試後台與存檔帶上架.md B5）----
// 1. isDev()：是不是在自己電腦上開發（除錯面板、?mock=1、裝置時間偏移只有這時候有效；線上網域加什麼參數都打不開）
// 2. 舊網頁讀到「比自己新的存檔」（本機的 fmt 或雲端的 v 大於 CONFIG.account.saveVersion）→ stop()：
//    不清洗、不存檔、不上傳、遊戲停住，蓋上「有新版本」畫面請玩家重新整理
const Gate = (() => {
  const TRIED_KEY = 'pokerclub_gate_tried';   // sessionStorage：上次按「重新整理」的時間
  const TRIED_MS = 15 * 60 * 1000;            // 這段時間內又被擋 → 拿到的還是舊網頁，改顯示「等一下再試」
  const VER_MAX = 100;                        // 和 firestore.rules 的上限一樣；超過當作壞資料
  let halted = false;

  // 網址的主機名稱（獨立一個函式，測試可以換掉）
  const api = { host: () => location.hostname, protocol: () => location.protocol };
  const isDev = () => api.protocol() === 'file:' || ['localhost', '127.0.0.1', '[::1]', '::1'].includes(api.host());

  const mine = () => (CONFIG.account && CONFIG.account.saveVersion) || 1;
  // 這份存檔是用哪個版本存的（沒有 fmt＝擋門版之前存的，算第 1 版）
  const verOf = d => (d && Number.isInteger(d.fmt) && d.fmt >= 1 && d.fmt <= VER_MAX ? d.fmt : 1);
  // 存檔字串比這個網頁新嗎（每次存檔都會問：先用文字找，真的有比較大的數字才整份解析確認）
  function rawNewer(raw) {
    if (typeof raw !== 'string') return false;
    if (!(raw.match(/"fmt":\s*\d+/g) || []).some(x => Number(x.replace(/\D/g, '')) > mine())) return false;
    try { return verOf(JSON.parse(raw)) > mine(); } catch (e) { return false; }
  }
  // 這台裝置上的存檔比較新（可能是另一個分頁已經換成新版）
  function localNewer() { try { return rawNewer(localStorage.getItem(CONFIG.save.key)); } catch (e) { return false; } }

  // why：沒給＝有新版本；'noroom'（P13j）＝要換成雲端那份，但這台裝置寫不進去。
  //   這時候不能重新整理（下次開機又要換、又寫不進，會一直重整），也不能用本機舊的繼續玩（之後可能蓋掉雲端）→ 停住，讓玩家自己按
  function stop(why) {
    if (halted) return;
    halted = true;
    Game.disableSave();
    if (typeof Cloud !== 'undefined' && Cloud.halt) Cloud.halt();
    show(why);
    try { if (typeof MusicUI !== 'undefined') MusicUI.halt(); } catch (e) { /* 音樂檔壞掉不影響 */ }   // 背景音樂也停，之後點畫面不會再開始
  }

  function triedBefore() {
    try { return Date.now() - (Number(sessionStorage.getItem(TRIED_KEY)) || 0) < TRIED_MS; } catch (e) { return /[?&]r=/.test(location.search); }
  }
  // 存不進去的說明。訪客清掉網站資料、換瀏覽器就登不回同一個帳號，雲端那份會找不到，所以要講清楚
  function noRoomHtml() {
    const u = typeof Cloud !== 'undefined' && Cloud.user, guest = !u || u.isAnonymous;
    return `瀏覽器的空間滿了，或不准遊戲存資料。<br><b>雲端那份進度還在</b>。<br>${guest
      ? '請清出這台裝置的空間，再按「重新整理」。'
      : '請清出空間再按「重新整理」，或換一個瀏覽器，登入同一個 Google 帳號。'}
      <br><small>${guest ? '你還沒綁定 Google，請<b>不要清除這個網站的資料、也不要換瀏覽器</b>，不然會找不到雲端那份。<br>' : ''}遊戲先停在這裡，不會動到雲端的進度。</small>`;
  }
  function show(why) {
    const noRoom = why === 'noroom', again = !noRoom && triedBefore();
    const app = document.getElementById('app');
    if (app) app.inert = true;                // 底下的遊戲不能再點
    const el = document.createElement('div');
    el.id = 'gate';
    el.className = 'gate';
    el.innerHTML = `<div class="modal px" role="alertdialog" aria-labelledby="gateT">
      <div class="ribbon px" id="gateT">${noRoom ? '這台裝置存不了進度' : '有新版本了'}</div>
      <div class="away">${noRoom ? noRoomHtml() : (again
        ? '還是拿到舊的網頁。新版可能剛送出，請<b>等 5～10 分鐘</b>再按一次，或把這個分頁關掉重新打開。'
        : '你的進度是用<b>比較新的版本</b>存的，<br>現在開的是舊網頁。<br>請重新整理，換成新版再繼續玩。') + '<br><small>為了不弄丟東西，遊戲先停在這裡，你的進度都還在。</small>'}</div>
      <div class="note warn hidden" id="gateErr">連不上網路，請連線後再按一次。</div>
      <button class="btn btn-gold px" id="gateBtn">重新整理</button></div>`;
    document.body.appendChild(el);
    const btn = document.getElementById('gateBtn');
    btn.addEventListener('click', () => refresh(btn, noRoom));
    btn.focus();
  }
  // 重新整理：先叫瀏覽器重新下載首頁（蓋掉留著的舊檔），再用沒用過的網址打開，才不會又拿到舊網頁
  async function refresh(btn, noRoom) {
    const err = document.getElementById('gateErr');
    btn.disabled = true; btn.textContent = '重新整理中…'; err.classList.add('hidden');
    if (api.protocol() !== 'file:') {
      try { await Promise.race([fetch(location.pathname, { cache: 'reload' }), new Promise(r => setTimeout(r, 5000))]); }
      catch (e) {                             // 沒網路：不要離開，不然會變成瀏覽器的錯誤頁
        btn.disabled = false; btn.textContent = '重新整理'; err.classList.remove('hidden');
        return;
      }
    }
    if (!noRoom) { try { sessionStorage.setItem(TRIED_KEY, String(Date.now())); } catch (e) { /* 忽略 */ } }
    const u = new URL(location.href);
    u.searchParams.set('r', Date.now().toString(36));
    location.replace(u.href);
  }
  // 正常開起來後，把網址上的 r 拿掉（免得玩家存成書籤）
  function cleanUrl() {
    if (!/[?&]r=/.test(location.search)) return;
    try { const u = new URL(location.href); u.searchParams.delete('r'); history.replaceState(null, '', u.href); } catch (e) { /* file:// 可能不准：不影響 */ }
  }

  Object.assign(api, { isDev, mine, verOf, rawNewer, localNewer, stop, cleanUrl });
  Object.defineProperty(api, 'halted', { get: () => halted });
  return api;
})();

// ---- 同一台裝置開了好幾個分頁（T11，docs/測試後台與存檔帶上架.md A6-0 丁）----
// 所有分頁共用同一份本機存檔。最後打開（或最後點）的分頁才可以存檔、上傳；其他分頁停住，
// 等玩家切回來、點它的時候，如果存檔已經被別的分頁更新過就重新整理，接著最新的玩。
// 「輪到哪個分頁」記在另一個 localStorage 位置（不是存檔欄位）。讀寫不到時一律當作只有自己。
const Tab = (() => {
  const me = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let mine = null;       // 這個分頁最後一次讀到或寫下的存檔字串
  let idle = false;      // 已經輪到別的分頁
  let rest = false;      // P13k：太久沒碰，當作離開（計時和回來的動作在 js/main.js）。和上面那種共用同一個蓋板，兩種都成立時只顯示「另一個分頁」
  let el = null;         // 停住時蓋在整個畫面上的說明
  const KEY = () => CONFIG.save.key + '_tab';
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  // 音樂是裝飾，那支檔執行到一半出錯時連 typeof 都會丟錯 → 一律包起來，分頁停住、繼續要照常
  const music = v => { try { if (typeof MusicUI !== 'undefined') MusicUI.pause(v); } catch (e) { /* 音樂檔壞掉不影響 */ } };
  // 停住 ↔ 繼續：蓋上／拿掉說明畫面。擋門畫面（#gate，層級更高）出現後不再動底下的遊戲
  function setIdle(v) { idle = v; cover(); return v; }
  function setRest(v) { rest = v; cover(); }
  const WORDS = {
    tab: () => ['遊戲在另一個分頁進行中', '點一下在這裡繼續'],
    rest: () => ['你先去忙，店員幫你顧店', '這段時間照離線收益算，最多 ' + CONFIG.offline.maxHours + ' 小時。點一下回來'],
  };
  function cover() {
    const kind = idle ? 'tab' : rest ? 'rest' : '';
    if (kind && document.body && !Gate.halted) {
      const fresh = !el;
      if (fresh) {
        el = document.createElement('button');
        el.id = 'tabIdle'; el.className = 'tab-idle'; el.type = 'button';
        el.addEventListener('click', e => {
          e.stopPropagation();
          if (Gate.halted) return;
          if (idle) { if (resume()) return; setIdle(check()); if (idle) return; }
          if (rest && e.isTrusted) Bus.emit('restBack', {});   // 玩家回來了：js/main.js 接手（重新比對、結算）
        });
      }
      if (el.dataset.kind !== kind) {
        const w = WORDS[kind]();
        el.dataset.kind = kind;
        el.innerHTML = '<span class="ti-box px"><b>' + w[0] + '</b><span>' + w[1] + '</span></span>';
      }
      if (fresh) {
        document.body.appendChild(el);
        music(true);           // 停住的分頁不放音樂（不然兩頁一起響）
        const app = document.getElementById('app'); if (app) app.inert = true;   // 底下（含選擇視窗）先不能點，也不能用鍵盤選到
        if (kind === 'rest') el.focus({ preventScroll: true });   // 用鍵盤玩的人按 Enter 就能回來
      }
    } else if (!kind && el) {
      el.remove(); el = null;
      music(false);
      const app = document.getElementById('app'); if (app && !Gate.halted) app.inert = false;
    }
  }
  let solo = false;      // 記不下「輪到我」（儲存空間壞掉、滿了）：當作只有自己，不然會一直停住、沒辦法玩
  let soloSaw = null;    // 記不下時，那個位置原本寫的是哪個分頁（舊的、可能已經關掉）
  const claim = () => {
    setIdle(false);
    try { localStorage.setItem(KEY(), me); } catch (e) { try { localStorage.removeItem(KEY()); } catch (e2) { /* 忽略 */ } }
    solo = get(KEY()) !== null && get(KEY()) !== me;
    soloSaw = solo ? get(KEY()) : null;
  };
  // 12/22：solo 時每次存檔前重試。位置被別的分頁改寫過 → 那是後來真的記得下的分頁，輪到它（不再 solo，照常判斷）；
  //   還是原本那個舊值 → 再試著記成自己，記得下就恢復正常
  function retrySolo() {
    const o = get(KEY());
    if (o !== soloSaw) { solo = false; return; }
    try { localStorage.setItem(KEY(), me); } catch (e) { return; }
    if (get(KEY()) === me) solo = false;
  }
  // 現在輪到別的分頁嗎（每次存檔、上傳前都會問）
  function check() { if (solo) retrySolo(); const o = get(KEY()); return setIdle(!solo && !!o && o !== me); }
  // 玩家回到這個分頁：存檔被別的分頁更新過 → 重新整理（回傳 true，呼叫的地方不要再做事）；沒有就接手
  //   這裡先不記「輪到我」：等重新整理完開機時才記，別的分頁切到背景時的最後一次存檔才寫得進去
  function resume() {
    if (!check()) return false;
    const raw = get(CONFIG.save.key);
    if (raw === mine) { claim(); return false; }
    Game.disableSave();
    location.reload();
    return true;
  }
  window.addEventListener('storage', e => { if (e.key === KEY()) check(); });
  // idle＝這個分頁現在停住了（不管哪一種）；resting＝因為太久沒碰。check() 只回答「輪到別的分頁了嗎」：剛停住時要送完的那次上傳還送得出去
  return { claim, check, resume, setRest, note: raw => { mine = raw; }, get idle() { return idle || rest; }, get resting() { return rest; } };
})();

// ---- 裝置時間：只用來顯示（最後遊玩時間）與存檔紀錄，不拿來算離線收益（離線收益用伺服器時間，見 sync.js）----
// 除錯面板可以設定「裝置時間偏移」，模擬玩家把手機時間往後調
const DeviceClock = {
  offsetKey: 'pokerclub_debug_device_offset',
  offset() { if (!Gate.isDev()) return 0; try { return Number(localStorage.getItem(this.offsetKey)) || 0; } catch (e) { return 0; } },
  now() { return Date.now() + this.offset(); },
};

const Game = (() => {
  let S = null; // 目前的存檔狀態

  // P4 留存四項（名氣段位、事件卡、圖鑑、大底池）總開關：CONFIG_P4.enabled
  const p4On = () => typeof CONFIG_P4 !== 'undefined' && !!CONFIG_P4.enabled;

  // ---- 暫時效果（P4 事件卡的 buff）----
  // 每個效果：{ id, until(俱樂部秒數，含離線時間＝現實時間), table(第幾張桌，從 0 算；null＝全店),
  //            arrivalMult 來客、rakeMult 抽水、stayMult 停留、patienceMult 耐心、handTimeMult 發牌時間、guestWeight{客人id:倍率} }
  // 沒寫的倍率視為 1。離線計算不套用（企劃 P4 實作備註）。例外：kind 'repute'（好口碑）由 js/repute.js 自己算，這裡跳過，離線也算
  const MOD_KEYS = ['arrivalMult', 'rakeMult', 'stayMult', 'patienceMult', 'handTimeMult', 'betMult'];   // betMult：P9 事件 #19 娛樂桌下注上限（只作用在 m.casino 那張娛樂桌）
  function activeMods() {
    if (!S.mods) S.mods = [];
    if (S.mods.some(m => m.until != null && m.until <= S.clubAgeSec)) S.mods = S.mods.filter(m => m.until == null || m.until > S.clubAgeSec);
    return S.mods;
  }
  // t：只算全店的效果＋這張桌的效果；不給 t：只算全店的
  function modMult(key, t) {
    const ti = t ? S.tables.indexOf(t) : -2;
    // 企劃 17 第 143-5 節：事件卡來源（src 'event'）的同一種「全店」加成相乘後夾在 ×0.6～×1.5；其他效果照舊相乘
    let ev = 1;
    let m = activeMods().reduce((m, x) => {
      if (x.kind === 'repute' || !(x.table == null || x.table === ti)) return m;
      const v = x[key] == null ? 1 : x[key];
      if (x.src === 'event' && x.table == null && key !== 'betMult') { ev *= v; return m; }
      return m * v;
    }, 1);
    const EC = p4On() && CONFIG_P4.events.eventBuffClamp;
    m *= EC ? Math.max(EC[0], Math.min(EC[1], ev)) : ev;
    // P13e 花色人物的來客倍率（已夾在 ×0.7～×1.25）：只算撲克桌（有給 t），娛樂桌、高額桌不受影響
    if (key === 'arrivalMult' && t && typeof Suits !== 'undefined') m *= Suits.arrivalMult();
    // P10a 每日方針：和事件卡效果相乘，同一種效果夾在 ×0.5～×2（沒選方針時照舊，不夾）
    const pm = typeof Policy !== 'undefined' ? Policy.modFor(key, t) : 1;
    if (pm === 1) return m;
    const [lo, hi] = CONFIG_SOCIAL.policy.buffClamp;
    return Math.max(lo, Math.min(hi, m * pm));
  }
  // P10a 每日方針的單一倍率（沒有方針＝1）
  const polMult = (kind, ctx) => typeof Policy !== 'undefined' ? Policy.mult(kind, ctx) : 1;
  const costMult = () => polMult('upgradeCost');   // 省錢日：所有升級、買桌

  // ---- 新存檔 ----
  function newTable(idx) {
    return {
      id: idx + 1,            // 第幾號桌
      tierId: 1,              // 盲注等級
      tableLevel: 1,          // 牌桌等級
      serviceLv: 0,           // 座椅舒適（P9 前叫「桌邊服務」）；荷官改成角色，存在 S.dealers（js/dealers.js）
      guests: [],             // 這桌的客人（含正在走過來的）
      state: 'waiting',       // 'waiting' 等人中 ／ 'playing' 發牌中
      handTimer: 0,           // 這一手已經打了幾秒
      hands: 0,               // 這桌累計手數
      noRake: 0,              // P4 事件：接下來幾手不抽水
      pausedUntil: 0,         // P4 事件：暫停發牌到俱樂部第幾秒（客人不會因此流失）
    };
  }

  function newEvents() {
    // pending：目前的事件卡（同時最多 1 張）；nextAt：畫面開著累計到第幾秒出下一張（null＝還沒排）
    // recent：最近抽過的卡號（新的在前）；cooldown：{卡號: 俱樂部秒數，在這之前不再出現}
    // mgr：場務經理處理信封的設定與紀錄（企劃 15 第 118 節；js/mgr.js）
    // seen：{卡號: [上次出現的俱樂部秒數, 上次用第幾種內文]}（-1＝很久以前，舊存檔推不出時間）；cats：最近 2 張的分類
    // later：等待中的連續事件後續（最多 1 筆）{ id, at（到期的俱樂部秒數）, table, dealer, from }（企劃 17 第 142-4 節）
    return { pending: null, nextAt: null, recent: [], cooldown: {}, firstDone: false, mgr: newMgr(), seen: {}, cats: [], later: null };
  }
  // 經理處理信封：mode 'wait'／'now'；log 每筆 { at 伺服器毫秒, id 卡號, o 選項, r 機率選項有沒有發生, tb 桌, g 客人, p 花費, e 收入, h 熱度, off 離線 }
  // boost：上次報告以來「熱度變高約多賺」累計；seenAt：看過的最後一筆時間；offAt：近 24 小時離線信封的時刻（算 24 小時上限）
  function newMgr() {
    const M = typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.staff && CONFIG_P5.staff.manager;
    return { mode: (M && M.defaultMode) || 'wait', log: [], boost: 0, seenAt: 0, offAt: [] };
  }
  // 讀檔清洗（舊存檔沒有 mgr → 空的、模式預設）。壞的那筆丟掉：卡號／選項不存在、金額不是 0 以上的數字、時間在未來 1 天以後
  function sanitizeMgr(m, cards, nowMs) {
    const o = newMgr();
    if (!m || typeof m !== 'object') return o;
    const M = typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.staff && CONFIG_P5.staff.manager;
    const modes = M && M.waitSec ? Object.keys(M.waitSec) : ['wait', 'now'];
    if (modes.includes(m.mode)) o.mode = m.mode;
    const lim = nowMs + 86400e3;
    const okN = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e300;
    const okT = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= lim;
    const keep = (M && M.log && M.log.max) || 30, days = (M && M.log && M.log.days) || 7;
    if (Array.isArray(m.log)) m.log.forEach(x => {
      if (!x || typeof x !== 'object' || !okT(x.at)) return;
      const card = cards.find(c => c.id === x.id);
      if (!card || !Number.isInteger(x.o) || !card.options[x.o]) return;
      if (!okN(x.p || 0) || !okN(x.e || 0)) return;
      const h = typeof x.h === 'number' && Number.isFinite(x.h) && Math.abs(x.h) <= 1000 ? x.h : 0;
      const r = { at: x.at, id: x.id, o: x.o, p: x.p || 0, e: x.e || 0, h, off: x.off === true };
      if (typeof x.r === 'boolean') r.r = x.r;
      if (Number.isInteger(x.tb) && x.tb >= 0 && x.tb < 100) r.tb = x.tb;
      if (typeof x.g === 'string' && x.g.length <= 40 && typeIdOk(x.g)) r.g = x.g;
      o.log.push(r);
    });
    o.log.sort((a, b) => a.at - b.at);
    if (o.log.length) { const newest = o.log[o.log.length - 1].at; o.log = o.log.filter(x => x.at >= newest - days * 86400e3); }
    o.log = o.log.slice(-keep);
    o.boost = num(m.boost, 0, 0, 1e300);
    o.seenAt = okT(m.seenAt) ? m.seenAt : 0;
    const cap = (M && M.offline && M.offline.maxPer24h) || 12;
    o.offAt = (Array.isArray(m.offAt) ? m.offAt : []).filter(okT).sort((a, b) => a - b).slice(-cap);
    return o;
  }
  function newState() {
    const now = DeviceClock.now();
    return {
      version: 1,
      coins: 0,
      lifetimeEarned: 0,      // 累計總收入（解鎖用）
      totalHands: 0,          // 累計手數（名氣用）
      heat: CONFIG.heat.start,
      regulars: 0,            // 熟客數（階段二用）
      tables: [newTable(0)],
      seenHints: [],
      flags: {},              // 各種「第一次」：firstRake、firstFull、dealerUnlocked…
      lastSaveTime: now,
      gameStartTime: now,
      clubAgeSec: 0,          // 俱樂部開了幾秒（含離線時間；時鐘、開幕期用）
      lostToFull: 0,          // 今日因客滿流失
      lostDay: 0,             // 上面這個數字是第幾天的
      nextGuestId: 1,
      mods: [],               // 暫時效果（P4 事件卡用）
      // 名氣不另外存：一律用 Game.fameLevel() 由累計手數算出（P4 要擴充時從這個函式改）
      tutorialSpawnAt: CONFIG.proto.firstGuestDelaySec, // 開局第 4 位客人進門的時間
      isNew: true,
      // ---- 雲端存檔用（A1）----
      rev: 0,                 // 存檔版本號：每存一次 +1
      syncedRev: 0,           // 最後一次成功上傳雲端時的版本號
      ownerUid: null,         // 這份進度屬於哪個帳號（還沒上傳過＝null）
      saveId: null,           // 最近一次送上雲端（或從雲端接來）的版本代號（隨機字串）
      syncedId: null,         // 確定已經傳到雲端的版本代號
      syncedPlaySec: 0,       // 那時候的 playSec（之後多玩了多久＝playSec − 這個）
      sentRev: 0,             // 送出 saveId 那一刻的 rev；rev 還等於它＝之後沒有新進度
      hist: [],               // 這條進度線最近送出過的版本代號（新的在前）
      roots: [],              // 這條進度線從雲端接過來的版本代號（換裝置接續時記下）
      simServerTime: null,    // 模擬已經跑到的「伺服器時間」（毫秒）；離線收益＝伺服器現在 − 這個
      playSec: 0,             // 實際在畫面前玩了幾秒（綁定提示用）
      // ---- P13i T14 補償單（存檔版本 3）----
      fixDone: [],            // 已經套用（或領過）的補償單號，新的在前，最多 50 張：重開、重複按、斷線重試都不會再給一次
      restoreN: 0,            // 還原整份的次數（T15 才用）：次數大的那份優先，另一台舊裝置不能蓋回去
      // ---- P4 留存四項 ----
      fameTierLv: 1,          // 名氣段位 1～5（巷口小牌室 → 全國聯賽指定場地）
      events: newEvents(),    // 隨機事件卡
      codex: {},              // 客人圖鑑：{ 客人id: { seen 見過次數, got 已收錄, isNew 還沒在圖鑑裡看過, tc[] 每張桌坐過幾次 } }
      codexNpc: {},           // 街坊圖鑑（路人，企劃 13 第 98 節）：{ 格id: { seen, got, isNew } }；不能放進 codex（codexGotCount 只數常客）
      bigPotCount: 0,         // 大底池次數
      royalCount: 0,          // 皇家同花順次數
      bestHandRake: 0,        // 單手最高抽水
      waitlist: [],           // 事件叫來、在門口等位的客人：{ typeId, table, notBefore, until }（俱樂部秒數）
      onSec: 0,               // 畫面開著的累計秒數（事件卡計時只在畫面開著時跑）
      lastM: 0,               // 上次算出的 M（每分鐘收入），剛開機時先用它
      // ---- P6 娛樂桌（21 點、百家樂；內容見 js/casino.js 的 newCasino）----
      casino: typeof Casino !== 'undefined' ? Casino.newCasino() : null,
      // ---- P8 壞牌彩池、餐飲（內容見 js/jackpot.js、js/food.js）----
      bbj: typeof Jackpot !== 'undefined' ? Jackpot.newState() : null,
      food: typeof Food !== 'undefined' ? Food.newState() : null,
      // ---- P13a 左側擴建（js/left.js）----
      left: typeof Left !== 'undefined' ? Left.newState() : null,
      // ---- P13c 特殊撲克桌：奧馬哈、短牌（js/xpoker.js；不在 tables 裡：不算桌數、不算大盲加總）----
      xt: typeof XPoker !== 'undefined' ? XPoker.newState() : null,
      // ---- P13d 高額百家樂、高額 21 點（js/hicasino.js；不在 casino 的四張普通桌裡）----
      hs: typeof HiCasino !== 'undefined' ? HiCasino.newState() : null,
      suits: typeof Suits !== 'undefined' ? Suits.newState() : null,   // P13e 四花色人物（js/suits.js）
      cats: typeof Cat !== 'undefined' ? Cat.fresh() : null,           // P13i 店貓（js/cat.js）：{ orange: 收編時間或 null, nick, shown }；沒有＝沒有貓
      svip: typeof Svip !== 'undefined' ? Svip.newState() : null,      // P13i 天字號桌（js/svip.js；不在 tables、不在 xt：不算桌數、不算大盲加總）
      // ---- P7 俱樂部名稱、遊戲 ID（js/social.js）----
      ownerTag: String(Math.floor(Math.random() * 10000)).padStart(4, '0'),   // 老闆暱稱「老闆 3721」的 4 位數字（開新局時抽一次，之後固定）
      clubName: null,         // 自己取的店名；null＝用預設「老闆 3721 的俱樂部」
      clubNameChangedAt: null,// 上次改名的時間（毫秒；冷卻用）
      gameId: null,           // 8 位數字遊戲 ID（綁定 Google 後才有）
      gameIdUid: null,        // 這個 ID 屬於哪個帳號（換帳號時不會拿錯）
      // ---- P9 荷官、人力市場、店員（js/dealers.js）、新客人（js/chars.js）----
      ...(typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.fresh() : {}),
      treatAt: null,          // 王總上次請客（俱樂部秒數）
      legend: { lastDay: null, rollDay: null },   // 黑桃夫人：上次出現的現實日期、上次擲骰的遊戲日
      // ---- P10a 客人小心願（只存統計）、每日經營方針（js/wishes.js、js/policy.js）----
      wishes: { done: 0, firstShown: false },
      policy: typeof Policy !== 'undefined' ? Policy.fresh() : null,
      // ---- P10b 好友互助（js/help.js）----
      social: typeof Help !== 'undefined' ? Help.fresh() : null,
      // ---- P11a 玩家化身、老闆暱稱（js/avatar.js）----
      avatar: typeof Avatar !== 'undefined' ? Avatar.fresh() : null,
      // ---- P11b 好友來店（js/friendvisit.js）：來店次數、今天來過誰；好友公開資料快取（null＝從沒讀成功過）----
      friendVisit: typeof FriendVisit !== 'undefined' ? FriendVisit.fresh() : null,
      friendCache: null,
      // ---- P11c 好友申請（js/social.js）：舊關係轉換做過了沒（帳號 uid）、「已成為好友」通知與申請紅點看到哪個時間 ----
      frq: { mig: null, okSeen: 0, rqSeen: 0 },
      // ---- P12 踢館（js/raidgame.js）：保全、王牌荷官、紀錄 ----
      raid: typeof RaidGame !== 'undefined' && RaidGame.on() ? RaidGame.fresh() : null,
    };
  }

  // ---- 規則計算 ----
  const tierOf = t => CONFIG.tiers[t.tierId - 1];
  const nextTierOf = t => CONFIG.tiers[t.tierId] || null;

  // 發牌秒數 = 12 × 0.92^荷官等級（× P4 事件的發牌時間效果）
  // P9：荷官是角色，速度看這桌的荷官（代班荷官固定 12 秒；js/dealers.js）
  const baseHandSec = t => typeof Dealers !== 'undefined' ? Dealers.baseHandSec(t) : CONFIG.time.baseHandSec;
  const handSec = t => baseHandSec(t) * modMult('handTimeMult', t);

  // 牌桌等級倍率 = (1 + 0.1 ×(等級−1)) × 2^(已達里程碑數)
  function levelMult(lv) {
    const u = CONFIG.upgrades.tableLevel;
    const ms = u.milestones.filter(m => lv >= m).length;
    return (1 + u.potStep * (lv - 1)) * Math.pow(2, ms);
  }
  function nextMilestone(lv) {
    return CONFIG.upgrades.tableLevel.milestones.find(m => m > lv) || null;
  }

  // 桌邊服務加成
  // P8：彩池提撥讓客人坐得比較短（Jackpot.stayMult）；飲料吧台讓等開桌的客人更有耐心（Food.patienceMult）
  // P9：「桌邊服務」改成「座椅舒適」：每級停留 +10%，不再加耐心
  const p9 = () => typeof Dealers !== 'undefined' && Dealers.on();
  const stayBonus = t => (p9() ? Dealers.seatStayMult(t) : 1 + CONFIG.upgrades.service.stayBonus * t.serviceLv) * (typeof Jackpot !== 'undefined' ? Jackpot.stayMult() : 1);
  const patienceBonus = t => (p9() ? 1 : 1 + CONFIG.upgrades.service.patienceBonus * t.serviceLv) * (typeof Food !== 'undefined' ? Food.patienceMult() : 1);

  // 每手抽水（n 在座人數，whales 在座大戶數；potAdd：P4 依客人種類加總的底池加成，有給就用它取代 whales × 30%）
  function rakeFor(t, n, whales, potAdd) {
    const tier = tierOf(t), c = CONFIG.table;
    const add = potAdd != null ? potAdd : CONFIG.guest.whale.potBonus * (whales || 0);
    // P10a：買入（每日方針、小心願「玩大一點」）讓底池變大一點
    const gs = t.guests ? t.guests.filter(g => g.phase === 'seated') : [];
    const gm = gs.length ? gs.reduce((a, g) => a + (g.bim || 1), 0) / gs.length : 1;
    const pot = tier.bb * c.potPerPlayerBB * n * Math.max(0, 1 + add) * (typeof Policy !== 'undefined' ? Policy.potMult(gm) : 1);
    const base = Math.min(pot * c.rakeRate, tier.bb * c.rakeCapBB);
    return base * levelMult(t.tableLevel) * modMult('rakeMult', t) * codexRakeMult() * (typeof Chars !== 'undefined' ? Chars.rakeMultAt(t) : 1)   // P9：鯊魚 Ace 在桌 ×1.15
      * (typeof Repute !== 'undefined' ? Repute.mult() : 1);   // 好口碑 ×1.10（企劃 20 第 177 節）：不在 modMult 裡，才不會被上下限夾掉
  }
  // ---- P4 客人圖鑑 ----
  const codexGotCount = () => p4On() ? Object.keys(S.codex || {}).filter(k => S.codex[k] && S.codex[k].got).length : 0;
  // 圖鑑的永久抽水加成：每收錄 1 位 +0.2%；收錄 6 位再 +1%；12 位再 +2%；P9：16 位再 +1%、20 位（全滿）再 +1%（企劃 37-4）
  function codexRakeBonus(n) {
    if (!p4On()) return 0;
    const R = CONFIG_P4.guests.reward, X = typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.enabled ? CONFIG_CHARS.codexReward : null;
    if (n == null) n = codexGotCount();
    const at12 = X ? 12 : CONFIG_P4.guests.types.length;
    return n * R.perCollectRake + (n >= 6 ? R.set6Rake : 0) + (n >= at12 ? R.set12Rake : 0) + (X && n >= 16 ? X.set16Rake : 0) + (X && n >= 20 ? X.set20Rake : 0)
      + (typeof Npc !== 'undefined' ? Npc.rakeBonus() : 0);   // 街坊（路人）收錄 6／12／18 格：+0.3／+0.6／+1.0%
  }
  const codexRakeMult = () => 1 + codexRakeBonus();

  // 名氣等級 = floor(√(累計手數 ÷ 200))，最高 20
  function fameLevel(hands) {
    const f = CONFIG.fame;
    return Math.min(f.maxLevel, Math.floor(Math.sqrt((hands == null ? S.totalHands : hands) / f.handsPerLevelSq)));
  }
  const fameMult = hands => 1 + CONFIG.fame.stepMult * fameLevel(hands);

  // 遊戲內時間（分鐘，從第 0 天 00:00 算）
  const gameMinutes = (age) => CONFIG.time.startGameHour * 60 + (age == null ? S.clubAgeSec : age) * CONFIG.time.gameMinutesPerRealSec;

  // 時段：解鎖了嗎、現在是哪個時段
  const timeSlotsUnlocked = () => CONFIG.timeSlots.enabled && S.tables.length >= CONFIG.timeSlots.unlockAtTables;
  function slotAt(age) {
    const h = Math.floor(gameMinutes(age) / 60) % 24;
    return CONFIG.timeSlots.slots.find(s => s.from < s.to ? (h >= s.from && h < s.to) : (h >= s.from || h < s.to));
  }
  const slotMult = age => timeSlotsUnlocked() ? slotAt(age).mult : 1.0;

  const heatMult = () => S.heat / 100;
  const openingMult = () => S.clubAgeSec < CONFIG.guest.openingBoostSec ? CONFIG.guest.openingBoostMult : 1;
  const heatDecays = () => S.tables.length >= CONFIG.heat.startDecayAtTables;

  // 每桌來客率（人/分）
  function arrivalPerMin(t) {
    // P8：牆上的彩池看板吸客（Jackpot.attractMult）
    return tierOf(t).arrivalPerMin * heatMult() * fameMult() * slotMult() * openingMult() * modMult('arrivalMult', t) * (typeof Jackpot !== 'undefined' ? Jackpot.attractMult() : 1);
  }

  // 人氣自然下降（dtSec 秒）
  // P4：被事件扣到保底以下時，用同樣的半衰期慢慢回升到保底（企劃 15-6）
  function decayHeat(dtSec) {
    const h = CONFIG.heat;
    if (!heatDecays() || S.heat === h.floor) return;
    if (S.heat < h.floor && !(p4On() && CONFIG_P4.events.belowFloorRecover)) return;
    S.heat = h.floor + (S.heat - h.floor) * Math.pow(0.5, dtSec / 60 / h.halfLifeMin * polMult('heatDecay'));   // P10a 省錢日：熱度下降速度 ×1.3
  }
  // 預留給活動系統：增加人氣
  function addHeat(amount, source) {
    const h = CONFIG.heat;
    const before = S.heat;
    S.heat = Math.max(h.min, Math.min(h.max, S.heat + amount));
    Bus.emit('heat', { from: before, to: S.heat, source });
  }

  // ---- 費用 ----
  function tableLevelCost(t, fromLv) {
    const u = CONFIG.upgrades.tableLevel;
    return tierOf(t).levelBase * u.costMult * Math.pow(u.costGrowth, fromLv - 1) * costMult();
  }
  // 一次升 n 級的總價
  function tableLevelCostN(t, n) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += tableLevelCost(t, t.tableLevel + i);
    return sum;
  }
  // 現在的錢最多能升幾級（P13g：不超過這級盲注的上限）
  function tableLevelMaxAffordable(t, coins) {
    const max = levelCap(t);
    let n = 0, sum = 0;
    while (t.tableLevel + n < max) {
      const c = tableLevelCost(t, t.tableLevel + n);
      if (sum + c > coins) break;
      sum += c; n++;
    }
    return { n, cost: sum };
  }
  // P9：升的是這桌荷官本人（代班荷官不能升級 → Infinity）
  function dealerCost(t) {
    const d = typeof Dealers !== 'undefined' ? Dealers.dealerOf(t) : null;
    return d ? Dealers.costOf(d) : Infinity;
  }
  function serviceCost(t) {
    const u = CONFIG.upgrades.service;
    return tierOf(t).levelBase * u.costMult * Math.pow(u.costGrowth, t.serviceLv) * costMult();
  }
  const newTableCost = () => CONFIG.table.newTableCost[S.tables.length] * costMult();
  const canAddTable = () => S.tables.length < CONFIG.table.maxTables;

  // ---- P13g 每級盲注的升級上限＝升盲門檻（企劃 97-3、97-8；數字在 CONFIG.upgrades.tierGate）----
  const gateOn = () => { const g = CONFIG.upgrades.tierGate; return !!(g && g.mode === 'full'); };
  const capAt = (arr, t, max) => { const v = arr && arr[(t.tierId || 1) - 1]; return Math.min(max, Number.isFinite(v) ? v : max); };
  // 牌桌等級、座椅舒適在這級盲注最多升到幾級（沒開門檻＝原本的最高級）
  const levelCap = t => gateOn() ? capAt(CONFIG.upgrades.tierGate.lvCap, t, CONFIG.upgrades.tableLevel.max) : CONFIG.upgrades.tableLevel.max;
  const seatCap = t => gateOn() ? capAt(CONFIG.upgrades.tierGate.seatCap, t, CONFIG.upgrades.service.max) : CONFIG.upgrades.service.max;
  // 升盲還差什麼：[{k:'level'|'seat', want, now, ok}]；座椅還沒出現（97-5b）或這級座椅上限是 0 → 不列座椅
  // 舊存檔超過上限（now > want）也算 ok（97-6）
  function gateNeed(t) {
    if (!gateOn()) return [];
    const out = [{ k: 'level', want: levelCap(t), now: t.tableLevel }];
    const sc = seatCap(t);
    if (sc > 0 && serviceVisible()) out.push({ k: 'seat', want: sc, now: t.serviceLv });
    out.forEach(x => { x.ok = x.now >= x.want; });
    return out;
  }

  // ---- 解鎖狀態 ----
  const dealerVisible = () => !!S.flags.dealerUnlocked;
  const serviceVisible = () => p9() ? Dealers.seatVisible() : S.tables.length >= CONFIG.unlocks.serviceAtTables;
  const tierUpVisible = () => S.lifetimeEarned >= CONFIG.tiers[1].unlockLifetime || S.tables.some(t => t.tierId > 1);
  const heatVisible = () => S.tables.length >= CONFIG.unlocks.heatBarAtTables;

  // ---- 收錢 ----
  function earn(amount) {
    S.coins += amount;
    S.lifetimeEarned += amount;
  }
  function spend(amount) {
    if (S.coins + 1e-6 < amount) return false;
    S.coins = Math.max(0, S.coins - amount);
    if (typeof Sync !== 'undefined' && Sync.spent) Sync.spent();   // 12/22：記下「同步後花過錢」（js/sync.js 3 分鐘規則）
    return true;
  }

  // 會被省錢日打折的購買用這個：付錢＋記下省了多少（js/policy.js）
  function spendUp(amount) {
    if (!spend(amount)) return false;
    if (typeof Policy !== 'undefined') Policy.paid(amount);
    return true;
  }

  // ---- 購買動作（成功回傳 true）----
  function buyTableLevels(t, n) {
    const max = levelCap(t);   // P13g：這級盲注的上限（已經超過的 → n ≤ 0，不能買）
    n = Math.min(n, max - t.tableLevel);
    if (n <= 0) return false;
    const cost = tableLevelCostN(t, n);
    if (!spendUp(cost)) return false;
    const before = t.tableLevel;
    t.tableLevel += n;
    if (t.tableLevel >= CONFIG.unlocks.dealerAtTableLevel) S.flags.dealerUnlocked = true;
    CONFIG.upgrades.tableLevel.milestones.forEach(m => {
      if (before < m && t.tableLevel >= m) Bus.emit('milestone', { table: t, level: m });
    });
    Bus.emit('upgrade', { table: t, kind: 'tableLevel', n });
    return true;
  }
  function buyDealer(t) {
    const d = typeof Dealers !== 'undefined' ? Dealers.dealerOf(t) : null;
    return d ? Dealers.buyLevel(d) : false;
  }
  function buyService(t) {
    if (t.serviceLv >= seatCap(t)) return false;   // P13g：這級盲注的座椅上限
    if (!spendUp(serviceCost(t))) return false;
    t.serviceLv++;
    Bus.emit('upgrade', { table: t, kind: 'service' });
    return true;
  }
  function tierUpState(t) {
    const nx = nextTierOf(t);
    if (!nx) return { ok: false, reason: 'max', need: [] };
    // P13g：牌桌等級、座椅舒適要先升滿這級（升滿 → 才能升盲；企劃 97-3）。門檻沒到優先顯示「還差」
    const need = gateNeed(t);
    if (need.some(x => !x.ok)) return { ok: false, reason: 'need', next: nx, need };
    if (S.lifetimeEarned < nx.unlockLifetime) return { ok: false, reason: 'locked', next: nx, need };
    return { ok: true, next: nx, cost: nx.upgradeCost * costMult(), need };
  }
  function buyTierUp(t) {
    const st = tierUpState(t);
    if (!st.ok) return false;
    if (!spendUp(st.cost)) return false;
    t.tierId++;
    if (gateOn()) S.flags.gateTierUp = true;   // P13g 第一次升盲成功的提示
    if (S.tables.length >= CONFIG.heat.startDecayAtTables) addHeat(CONFIG.heat.tierUpBonus, 'tierUp');
    Bus.emit('tierUp', { table: t });
    return true;
  }
  function buyNewTable() {
    if (!canAddTable()) return false;
    if (!spendUp(newTableCost())) return false;
    const t = newTable(S.tables.length);
    S.tables.push(t);
    if (S.tables.length >= CONFIG.heat.startDecayAtTables) addHeat(CONFIG.heat.newTableBonus, 'newTable');
    Bus.emit('buyTable', { table: t });
    return true;
  }

  // ---- 存檔 ----
  function toSave() {
    const copy = JSON.parse(JSON.stringify(S, (k, v) => (k.startsWith('_') ? undefined : v)));
    // 正在走路或離開中的客人，存檔時當作已經坐好（下次打開直接在位子上）
    const xts = copy.xt ? Object.values(copy.xt).filter(Boolean) : [];   // P13c 特殊撲克桌的客人同樣處理
    copy.tables.concat(xts).forEach(t => {
      t.guests = t.guests.filter(g => g.phase !== 'giveup' && !g.friend).map(g => {   // P11b 好友來店的化身不存檔
        const o = Object.assign({}, g);
        o.phase = 'seated'; delete o.d;
        return o;
      });
    });
    delete copy.isNew;
    copy.fmt = Gate.mine();                       // T0：用哪個版本存的（舊網頁靠這個知道存檔比自己新）
    if (copy.baseFmt == null) delete copy.baseFmt;
    return copy;
  }
  let saveOff = false; // 重置存檔時關掉，避免關頁前又把舊進度存回去
  // 存到本機（localStorage 當快取）。離線收益不看 lastSaveTime（裝置時間），看 simServerTime（伺服器時間）。
  // 換成雲端那份時，被放棄的那份放這裡（js/sync.js keepPrev；只留一份、不上傳）
  // T12：留最近 2 份（_prev 最新、_prev2 前一份）
  const prevKey = () => CONFIG.save.key + '_prev';
  const localStorageHas = k => { try { return localStorage.getItem(k) != null; } catch (e) { return false; } };
  const dropPrev = () => { try { localStorage.removeItem(prevKey()); localStorage.removeItem(prevKey() + '2'); } catch (e) { /* 忽略 */ } };
  // P13j：把整份存檔寫進本機，讀回來確認真的寫進去了（換成雲端那份、還原單、匯入備份：確認過才可以重新整理）
  //   放不下 → 先拿掉「被放棄的那份」備份再試；還是不行就把備份放回去、回傳 false，原本的存檔不變
  function putRaw(raw) {
    const put = (k, v) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch (e) { return false; } };
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    if (put(CONFIG.save.key, raw)) return true;
    const old = [prevKey(), prevKey() + '2'].map(k => [k, get(k)]).filter(x => x[1] != null);
    if (!old.length) return false;
    dropPrev();
    if (put(CONFIG.save.key, raw)) return true;
    old.forEach(x => put(x[0], x[1]));
    return false;
  }
  // 本機放得下 len 個字的存檔嗎：把現在這份後面補空白試寫一次（JSON 後面有空白照樣讀得懂），再原樣放回去
  function roomFor(len) {
    let raw = null;
    try { raw = localStorage.getItem(CONFIG.save.key); } catch (e) { /* 讀不到：當作放不下 */ }
    if (raw == null) return false;
    const ok = putRaw(raw + ' '.repeat(Math.max(1, len - raw.length)));
    return putRaw(raw) && ok;
  }
  let prevRoom = true;    // 丟過備份再存還是失敗 → 不要一直重試
  // P13j：連續 3 次存不進去（空間滿、瀏覽器不准存）→ 畫面上方一直掛著提醒，存得進去就自動消失
  const SAVE_WARN_AT = 3;
  let saveFails = 0;
  // 新手提示泡泡蓋到這條提醒 → 先收起來（不算看過，之後還會再出現）；沒有疊到就不動
  function uncover() {
    const w = document.getElementById('saveWarn'), h = document.getElementById('hint');
    if (!w || !h || h.classList.contains('hidden')) return;
    const a = w.getBoundingClientRect(), b = h.getBoundingClientRect();
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) UI.hideHint();
  }
  const hintEye = new MutationObserver(() => { try { uncover(); } catch (e) { /* 忽略 */ } });
  function noteSave(ok) {
    saveFails = ok ? 0 : saveFails + 1;
    try {
      let el = document.getElementById('saveWarn');
      if (saveFails < SAVE_WARN_AT) { if (el) { el.remove(); document.body.classList.remove('sv-on'); hintEye.disconnect(); } return; }
      let bound = false, app = '';
      try { bound = Sync.status().anon === false; app = UI.inApp(); } catch (e) { /* 忽略 */ }
      if (!el) {
        el = document.createElement('div');
        el.id = 'saveWarn'; el.className = 'svw px'; el.setAttribute('role', 'alert');
        document.getElementById('app').appendChild(el);
        document.body.classList.add('sv-on');       // 短訊（.toast）往下移，不蓋住這條（css）
        hintEye.observe(document.getElementById('hint'), { attributes: true, attributeFilter: ['class', 'style'] });
      }
      const t = bound ? '這台裝置存不了進度，現在只靠雲端保存。請保持連線，或換瀏覽器登入同一個帳號。' : '這台裝置存不了進度，關掉遊戲可能會不見。' + (app ? '請清出手機的空間。' : '請先到「設定」綁定 Google，綁好再換瀏覽器。');   // 訪客沒綁就換瀏覽器，會找不到進度（跟上面 noRoomHtml 說的一樣）；LINE、FB、IG 裡面綁不了
      if (el.textContent !== t) el.textContent = t;
      document.body.style.setProperty('--svw-h', el.offsetHeight + 'px');
      uncover();
    } catch (e) { /* 提醒畫不出來不影響遊戲 */ }
  }
  function save() {
    if (saveOff) return false;
    if (Gate.localNewer()) { Gate.stop(); return false; }   // T0：另一個分頁已經用新版存過 → 不能蓋掉
    if (Tab.check()) return false;                          // T11：輪到別的分頁了 → 不能拿舊的蓋掉它
    try {
      S.lastSaveTime = DeviceClock.now();
      S.rev = (S.rev || 0) + 1;
      const raw = JSON.stringify(toSave());
      localStorage.setItem(CONFIG.save.key, raw);
      Tab.note(raw);
      prevRoom = true;
      noteSave(true);
      if (typeof Dealers !== 'undefined') Dealers.writeBackup(S);   // P9 版本保護：另外留一份荷官資料（見 DECISIONS P9 修正）
      return true;
    } catch (e) {
      // 空間不夠：先把「被放棄的那份」備份丟掉再存一次（正常存檔最重要）
      if (prevRoom && (localStorageHas(prevKey()) || localStorageHas(prevKey() + '2'))) { prevRoom = false; dropPrev(); return save(); }
      console.warn('存檔失敗（不影響遊戲）', e);
      try { ErrLog.add('存檔失敗', e); } catch (e2) { /* 紀錄檔沒載到、或執行到一半出錯（那時連 typeof 都會丟錯）*/ }
      noteSave(false);
      return false;
    }
  }

  // ---- 讀檔清洗：壞掉或被改過的存檔，逐欄位修成合法值 ----
  const num = (v, def, lo, hi) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return def;
    if (lo != null && v < lo) v = lo;
    if (hi != null && v > hi) v = hi;
    return v;
  };
  const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
  const FIX_DONE_MAX = 50;
  function sanitizeGuest(g, used) {
    const o = sanitizeGuest0(g, used);
    if (o && o.typeId && typeof CONFIG_P4 !== 'undefined') {   // 大戶由種類決定（P4）
      const ty = typeof Npc !== 'undefined' && Npc.isAnon(o.typeId) ? Npc.anonOf(o.typeId) : CONFIG_P4.guests.types.find(x => x.id === o.typeId);   // 無名大戶照原大戶
      o.kind = ty && ty.whale ? 'whale' : 'normal';
    }
    return o;
  }
  function sanitizeGuest0(g, used) {
    if (!g || typeof g !== 'object') return null;
    if (g.friend) return null;                      // P11b 好友化身不存檔（存檔裡有 → 丟掉，空出座位；不影響金額）
    if (g.suit) return null;                        // P13e 花色人物（紅心先生）不存檔：讀檔就算已離開
    const seat = int(g.seat, -1, -1, CONFIG.table.seats - 1);
    if (seat < 0 || used.has(seat)) return null;  // 座位不合法或重複就丟掉
    used.add(seat);
    const c = CONFIG.guest;
    return {
      id: int(g.id, 0, 0),
      kind: g.kind === 'whale' ? 'whale' : 'normal',
      typeId: typeIdOk(g.typeId) ? g.typeId : null,   // 圖鑑種類（P4）或路人（'npc:底子'）；不認得的種類當一般散客
      ...(typeof g.pc === 'string' && /^#[0-9A-Fa-f]{6}$/.test(g.pc) ? { pc: g.pc } : {}),   // 路人情侶的上衣色
      seed: int(g.seed, Math.floor(Math.random() * 1e9), 0),
      seat,
      buyIn: num(g.buyIn, 0, 0),
      stayLeft: num(g.stayLeft, c.stayMinSec, -1, c.stayMaxSec * 10),
      patienceLeft: num(g.patienceLeft, c.patienceSec, -1, c.patienceSec * 10),
      phase: 'seated',
      isRegular: g.isRegular === true,
      visits: int(g.visits, 1, 1),
      pt: g.pt === true, sk: g.sk === true, legend: g.legend === true,   // P9：搭檔加過、被鯊魚扣過、傳說客人
      // P10a 小心願：這次來店冒過泡泡、自己的買入倍率、坐下時的停留秒數（沒有的舊存檔不加）
      ...(g.wd === true ? { wd: true } : {}),
      ...(typeof g.bim === 'number' && Number.isFinite(g.bim) && g.bim > 1 ? { bim: Math.min(3, g.bim) } : {}),
      ...(typeof g.st0 === 'number' && Number.isFinite(g.st0) && g.st0 > 0 ? { st0: Math.min(g.st0, c.stayMaxSec * 10) } : {}),
    };
  }
  function sanitizeTable(t, i) {
    const base = newTable(i);
    if (!t || typeof t !== 'object') return base;
    const U = CONFIG.upgrades;
    // 盲注等級不是 1～7 的整數 → 當作壞資料，回到入門桌（不夾到 7，免得壞存檔反而變最高級）
    base.tierId = (Number.isInteger(t.tierId) && t.tierId >= 1 && t.tierId <= CONFIG.tiers.length) ? t.tierId : 1;
    base.tableLevel = int(t.tableLevel, 1, 1, U.tableLevel.max);
    base.serviceLv = int(t.serviceLv, 0, 0, U.service.max);
    base.hands = num(t.hands, 0, 0);
    base.state = t.state === 'playing' ? 'playing' : 'waiting';
    base.handTimer = num(t.handTimer, 0, 0, CONFIG.time.baseHandSec);
    base.noRake = int(t.noRake, 0, 0, 100);
    base.pausedUntil = num(t.pausedUntil, 0, 0);
    const used = new Set();
    base.guests = (Array.isArray(t.guests) ? t.guests : []).map(g => sanitizeGuest(g, used)).filter(Boolean);
    base.id = i + 1;                                // 桌號一律依順序重編（數字）
    return base;
  }
  function sanitize(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.tables) || !d.tables.length) return null;
    const s = newState();
    const now = DeviceClock.now();
    s.rev = int(d.rev, 0, 0);
    s.syncedRev = int(d.syncedRev, 0, 0);
    // T0：這份進度最舊被哪一版存過（比現在舊才記；跟雲端比對完就清掉）。雲端比它新 → 可能被舊網頁洗掉過東西，比對時不能直接用本機
    const base = Math.min(Gate.verOf(d), d.baseFmt == null ? Infinity : Gate.verOf({ fmt: d.baseFmt }));
    s.baseFmt = base < Gate.mine() ? base : null;
    s.ownerUid = typeof d.ownerUid === 'string' && d.ownerUid ? d.ownerUid.slice(0, 128) : null;
    const sid = v => typeof v === 'string' && v ? v.slice(0, 40) : null;
    const ids = v => (Array.isArray(v) ? v : []).map(sid).filter(Boolean).slice(0, CONFIG.account ? CONFIG.account.lineageMax : 20);
    s.saveId = sid(d.saveId);
    s.syncedId = sid(d.syncedId);
    s.sentRev = int(d.sentRev, 0, 0);
    s.syncedPlaySec = num(d.syncedPlaySec, 0, 0);
    s.hist = ids(d.hist);
    s.roots = ids(d.roots);
    s.simServerTime = (typeof d.simServerTime === 'number' && Number.isFinite(d.simServerTime) && d.simServerTime > 0) ? d.simServerTime : null;
    s.playSec = num(d.playSec, 0, 0);
    // T14：已領的補償單號（只收單號格式的字串，不重複，最多 50 張）；T15 的還原次數
    s.fixDone = (Array.isArray(d.fixDone) ? d.fixDone : []).filter((x, i, a) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(x) && a.indexOf(x) === i).slice(0, FIX_DONE_MAX);
    s.restoreN = int(d.restoreN, 0, 0, 1e6);
    s.coins = num(d.coins, s.coins, 0);
    s.lifetimeEarned = num(d.lifetimeEarned, s.lifetimeEarned, 0);
    s.totalHands = num(d.totalHands, s.totalHands, 0);
    s.heat = num(d.heat, s.heat, CONFIG.heat.min, CONFIG.heat.max);
    s.regulars = int(d.regulars, 0, 0);
    s.clubAgeSec = num(d.clubAgeSec, 0, 0);
    s.lastSaveTime = num(d.lastSaveTime, now, 0);
    s.gameStartTime = num(d.gameStartTime, now, 0);
    s.lostToFull = int(d.lostToFull, 0, 0);
    s.lostDay = int(d.lostDay, 0, 0);
    s.seenHints = Array.isArray(d.seenHints) ? d.seenHints.filter(x => typeof x === 'string') : [];
    s.flags = {};
    if (d.flags && typeof d.flags === 'object') Object.keys(d.flags).forEach(k => { s.flags[k] = !!d.flags[k]; });
    s.tables = d.tables.slice(0, CONFIG.table.maxTables).map(sanitizeTable);
    // 暫時效果（P4 事件卡）：倍率只收 0.01～100 的數字，結束時間要是數字，桌號要是存在的桌；壞掉的整筆丟掉
    s.mods = (Array.isArray(d.mods) ? d.mods : []).filter(m => m && typeof m === 'object').slice(0, 50).map(m => {
      const o = { id: typeof m.id === 'string' ? m.id.slice(0, 40) : 'mod', until: m.until == null ? null : num(m.until, 0, 0) };
      if (o.until == null && o.id !== 'mod') o.until = 0;                 // 事件的效果一定有結束時間；沒有就當已結束
      MOD_KEYS.forEach(k => { if (m[k] != null) o[k] = num(m[k], 1, 0.01, 100); });
      o.table = Number.isInteger(m.table) && m.table >= 0 && m.table < s.tables.length ? m.table : null;
      if (m.guestWeight && typeof m.guestWeight === 'object') {
        o.guestWeight = {};
        Object.keys(m.guestWeight).forEach(k => { if (guestTypeIds().includes(k)) o.guestWeight[k] = num(m.guestWeight[k], 1, 0.01, 100); });
      }
      if (typeof m.kind === 'string') o.kind = m.kind.slice(0, 20);
      if ((typeof Casino !== 'undefined' ? Casino.isKind(m.casino) : ['bj','bac','sg','nn'].includes(m.casino))) o.casino = m.casino;   // P9 事件 #19：作用在哪張娛樂桌
      return o;
    });
    if (typeof Repute !== 'undefined') Repute.sanitize(d, s);   // 好口碑：併成一筆、壞的丟掉、最多 12 小時
    sanitizeP4(d, s);
    if (typeof Casino !== 'undefined') Casino.sanitize(d, s);   // P6 娛樂桌：舊存檔沒有 → 預設值、壞資料清洗
    if (typeof Names !== 'undefined') Names.sanitizeState(d, s); // P7 店名、遊戲 ID：舊存檔沒有 → 預設值
    if (typeof Social !== 'undefined') Social.sanitizeFrq(d, s); // P11c 好友申請的本機紀錄：舊存檔沒有 → 預設值
    if (typeof Avatar !== 'undefined') Avatar.sanitize(d, s);   // P11a 化身、暱稱：舊存檔沒有 → 預設值；av 壞掉 → null（用預設化身）
    if (typeof Jackpot !== 'undefined') Jackpot.sanitize(d, s); // P8 壞牌彩池：舊存檔沒有 → 預設值
    if (typeof Food !== 'undefined') Food.sanitize(d, s);       // P8 餐飲：舊存檔沒有 → 預設值
    if (typeof Left !== 'undefined') Left.sanitize(d, s);       // P13a 左側擴建：舊存檔沒有 → 還沒蓋（不白送）；要在娛樂桌之後（估 21 點開張時間）
    if (typeof HiCasino !== 'undefined') HiCasino.sanitize(d, s);   // P13d 高額桌：舊存檔沒有 → 都還沒開；一期沒蓋的存檔不會有（只看 d、s，不碰 Game.S）
    if (typeof Suits !== 'undefined') Suits.sanitize(d, s);   // P13e 四花色人物：舊存檔沒有 → 預設值；present 一律清空（黑桃夫人在 → +30U 照給）
    if (typeof XPoker !== 'undefined') XPoker.sanitize(d, s);   // P13c 奧馬哈、短牌：舊存檔沒有 → 都還沒開；要在左側擴建之後（看二期）、荷官之前（荷官可以派到特殊桌）
    if (typeof Cat !== 'undefined') Cat.sanitize(d, s);         // P13i 店貓：舊存檔沒有 → 沒有貓；不認得的品種、超過 3 隻、名字不合格都清掉
    if (typeof Svip !== 'undefined') Svip.sanitize(d, s);       // P13i 天字號桌：舊存檔沒有 → 還沒開；壞的這一場整個丟掉（檔次、最大底池保留）；要在荷官之前（荷官可以派到天字號）
    if (typeof Wishes !== 'undefined') Wishes.sanitize(d, s);   // P10a 小心願：舊存檔沒有 → 預設值
    if (typeof Policy !== 'undefined') Policy.sanitize(d, s);   // P10a 每日方針：舊存檔沒有 → 預設值、壞資料清掉
    if (typeof MtGame !== 'undefined') MtGame.sanitize(d, s);   // 今晚主桌：舊存檔沒有 → 不加；總開關關著時也照樣檢查、整理
    if (typeof Dealers !== 'undefined') Dealers.sanitize(d, s); // P9 荷官：舊存檔的「荷官熟練度」轉成荷官角色（見 DECISIONS P9）
    if (typeof FriendVisit !== 'undefined') FriendVisit.sanitize(d, s);   // P11b 好友來店：舊存檔沒有 → 預設值；壞快取 → null（好友不會來，等重讀）
    if (typeof RaidGame !== 'undefined') RaidGame.sanitize(d, s);   // P12 踢館：舊存檔沒有 → 預設值、壞值清掉（要在荷官之後：王牌荷官要真的存在）
    if (typeof Help !== 'undefined') Help.sanitize(d, s);       // P10b 好友互助：舊存檔沒有 → 預設值、壞資料清掉（要在荷官之後：借出的荷官要真的存在）
    s.treatAt = d.treatAt == null ? null : num(d.treatAt, null, 0);
    const lg = d.legend && typeof d.legend === 'object' ? d.legend : {};
    s.legend = { lastDay: typeof lg.lastDay === 'string' ? lg.lastDay.slice(0, 12) : null, rollDay: Number.isInteger(lg.rollDay) ? lg.rollDay : null };
    // 客人 id 不能跟已有的重複
    const maxId = s.tables.concat(s.xt ? Object.values(s.xt).filter(Boolean) : []).reduce((m, t) => t.guests.reduce((a, g) => Math.max(a, g.id), m), 0);
    s.nextGuestId = Math.max(int(d.nextGuestId, 1, 1), maxId + 1);
    s.isNew = false;
    s.tutorialSpawnAt = null;
    return s;
  }

  // ---- P4 欄位清洗：舊存檔沒有這些欄位 → 補預設值 ----
  function guestTypeIds() { return typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.map(x => x.id) : []; }
  // 存檔裡的客人種類合不合法：圖鑑客人，或 CONFIG_NPC.bases 裡有的路人底子（企劃 98-3）
  const typeIdOk = id => guestTypeIds().includes(id) || (typeof Npc !== 'undefined' && Npc.okId(id));
  // 依桌數、手數算出「應該到哪一段」
  function qualifiedTier(tables, hands) {
    if (typeof CONFIG_P4 === 'undefined') return 1;
    let lv = 1;
    CONFIG_P4.fameTiers.forEach(f => { if (tables >= f.needTables && hands >= f.needHands) lv = Math.max(lv, f.lv); });
    return lv;
  }
  // 荷官 id：名冊裡有的才收（被開除的照樣收，畫面找不到人就寫「荷官」）
  const dealerIdOk = id => typeof id === 'string' && typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.dealers.roster.some(r => r.id === id);
  // 企劃 17 第 142-4、143 節：seen（上次看到）、cats（最近分類）、later（連續事件的後續）
  function sanitizeEvents17(e, s, cardIds) {
    const E = s.events, cards = CONFIG_P4.events.cards, X = CONFIG_P4.events;
    const fin = v => typeof v === 'number' && Number.isFinite(v);
    if (e.seen && typeof e.seen === 'object' && !Array.isArray(e.seen)) {
      Object.keys(e.seen).forEach(k => {
        const id = Number(k), v = e.seen[k];
        if (!cardIds.includes(id) || !Array.isArray(v) || !fin(v[0])) return;
        E.seen[id] = [Math.max(-1, Math.min(v[0], s.clubAgeSec + 60)), int(v[1], 0, 0, 9)];
      });
    } else {
      // 舊存檔（沒有 seen）：舊卡 #1～#21 當作「很久以前看過」（不給沒看過 ×2）；還在冷卻中的推回上次看到的時間（143-1）
      cards.forEach(c => {
        if (c.id > X.legacyMaxId) return;
        const cd = s.events.cooldown[c.id];
        E.seen[c.id] = [cd > 0 && c.cooldownH > 0 ? Math.max(-1, cd - c.cooldownH * 3600) : -1, 0];
      });
    }
    const catOk = c => typeof c === 'string' && /^[a-z]{2,12}$/.test(c);
    E.cats = (Array.isArray(e.cats) ? e.cats : []).filter(catOk).slice(0, X.catLast);
    const L = e.later;
    if (L && typeof L === 'object' && cardIds.includes(L.id) && fin(L.at)) {
      const card = cards.find(c => c.id === L.id);
      if (card && card.chain) E.later = {
        id: L.id, at: Math.max(0, L.at),
        table: Number.isInteger(L.table) && L.table >= 0 && L.table < s.tables.length ? L.table : null,
        dealer: dealerIdOk(L.dealer) ? L.dealer : null,
        from: cardIds.includes(L.from) ? L.from : null,
      };
    }
  }
  function sanitizeP4(d, s) {
    const maxTier = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.fameTiers.length : 5;
    // 舊存檔（P4 之前）沒有段位：直接算到該有的段位，不補放慶祝與獎勵
    s.fameTierLv = Number.isInteger(d.fameTierLv) ? int(d.fameTierLv, 1, 1, maxTier) : qualifiedTier(s.tables.length, s.totalHands);
    const ids = guestTypeIds();
    const cardIds = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.events.cards.map(c => c.id) : [];
    const e = d.events && typeof d.events === 'object' ? d.events : {};
    s.events = newEvents();
    s.events.nextAt = e.nextAt == null ? null : num(e.nextAt, null, 0);
    s.events.firstDone = e.firstDone === true;
    s.events.mgr = sanitizeMgr(e.mgr, typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.events.cards : [], Math.max(DeviceClock.now(), s.simServerTime || 0));   // 企劃 15 第 118-1 節
    s.events.recent = (Array.isArray(e.recent) ? e.recent : []).filter(x => cardIds.includes(x)).slice(0, 10);
    if (e.cooldown && typeof e.cooldown === 'object') Object.keys(e.cooldown).forEach(k => { if (cardIds.includes(Number(k))) s.events.cooldown[k] = num(e.cooldown[k], 0, 0); });
    const p = e.pending;
    if (p && typeof p === 'object' && cardIds.includes(p.id)) {
      s.events.pending = {
        id: p.id,
        table: Number.isInteger(p.table) && p.table >= 0 && p.table < s.tables.length ? p.table : null,
        guest: typeIdOk(p.guest) ? p.guest : null,
        u: typeof p.u === 'number' && Number.isFinite(p.u) && p.u > 0 && p.u <= Price.unitOf(s.tables) * CONFIG_PRICE.badCostMult ? p.u : Price.unitOf(s.tables),   // 穩定價格：舊存檔只有 m（舊的 M）→ 丟掉，用讀檔當下的 U
        shown: num(p.shown, 0, 0),
        offline: p.offline === true,
      };
      if ((typeof Casino !== 'undefined' ? Casino.isKind(p.casino) : ['bj','bac','sg','nn'].includes(p.casino))) s.events.pending.casino = p.casino;   // P9 #19
      // 企劃 17：那位荷官（不在名單 → null，畫面寫「荷官」）、第幾種內文
      s.events.pending.dealer = dealerIdOk(p.dealer) ? p.dealer : null;
      const card = CONFIG_P4.events.cards.find(c => c.id === p.id);
      s.events.pending.tx = int(p.tx, 0, 0, card && card.texts ? card.texts.length : 0);
    }
    sanitizeEvents17(e, s, cardIds);
    s.codex = {};
    if (d.codex && typeof d.codex === 'object') ids.forEach(id => {
      const c = d.codex[id];
      if (!c || typeof c !== 'object') return;
      s.codex[id] = { seen: int(c.seen, 0, 0, 1e9), got: c.got === true, isNew: c.isNew === true,
        tc: (Array.isArray(c.tc) ? c.tc : []).slice(0, CONFIG.table.maxTables).map(v => int(v, 0, 0, 1e9)) };
    });
    if (typeof Npc !== 'undefined') Npc.sanitize(d, s);   // 街坊圖鑑（舊存檔沒有 → 空的）＋圖鑑門檻調低後的補收錄（企劃 98-9）
    s.bigPotCount = int(d.bigPotCount, 0, 0);
    s.royalCount = int(d.royalCount, 0, 0);
    s.bestHandRake = num(d.bestHandRake, 0, 0);
    s.waitlist = (Array.isArray(d.waitlist) ? d.waitlist : []).filter(w => w && typeIdOk(w.typeId)).slice(0, 12).map(w => ({
      typeId: w.typeId,
      table: Number.isInteger(w.table) && w.table >= 0 && w.table < s.tables.length ? w.table : null,
      notBefore: num(w.notBefore, 0, 0), until: num(w.until, 0, 0),
      ...(typeof w.by === 'string' && w.by ? { by: w.by.slice(0, 40) } : {}),   // P10b 好友介紹來的（好友店名）
      ...(typeof w.pc === 'string' && /^#[0-9A-Fa-f]{6}$/.test(w.pc) ? { pc: w.pc } : {}), ...(w.pf === true ? { pf: true } : {}),   // 路人情侶一起等位
    }));
    s.onSec = num(d.onSec, 0, 0);
    s.lastM = num(d.lastM, 0, 0);
  }

  const BACKUP_KEY = () => CONFIG.save.key + '_broken';
  // 沒有存檔（或瀏覽器不准讀）→ null。P13j：
  //   內容真的讀不懂（JSON 壞掉、沒有桌子）→ 丟出 saveBroken，存檔留在原地，由玩家決定（main.js fail）
  //   清洗途中程式自己出錯 → 照原樣往外丟：那是程式的問題，不是存檔壞掉
  function load() {
    let raw = null, d = null;
    try { raw = localStorage.getItem(CONFIG.save.key); Tab.note(raw); }
    catch (e) { console.warn('讀不到本機存檔，開新遊戲', e); return null; }
    if (!raw) return null;
    const bad = () => Object.assign(new Error('存檔讀不懂（長度 ' + raw.length + '）'), { saveBroken: true, raw });
    try { d = JSON.parse(raw); } catch (e) { throw bad(); }
    const s = sanitize(d);
    if (!s) throw bad();
    if (typeof Names !== 'undefined') Names.noteDropped(d, s);   // 有名字不能用、換回原名了 → 之後提示一次
    return s;
  }
  // 玩家按了「備份後重新開始」：壞存檔搬到另一個位置（之後要救資料還找得到），確定備份好了才清掉。回傳有沒有成功
  // 第一次的備份（_broken）不會被蓋掉；之後又壞的放 _broken2
  function backupBroken(raw) {
    if (Gate.localNewer()) return false;          // T0：不是壞掉，是比這個網頁新 → 留著不動（重新整理後會被擋門畫面接住）
    const main = CONFIG.save.key;
    try {
      const first = localStorage.getItem(BACKUP_KEY());
      if (raw && raw !== first) {
        const k = first == null ? BACKUP_KEY() : BACKUP_KEY() + '2';
        const put = () => { try { localStorage.setItem(k, raw); return localStorage.getItem(k) === raw; } catch (e) { return false; } };
        if (!put()) {                             // 空間不夠放兩份：先拿掉主存檔再放備份；還是不行就原樣放回去
          localStorage.removeItem(main);
          if (!put()) { localStorage.setItem(main, raw); return false; }
        }
      }
      localStorage.removeItem(main);
      return true;
    } catch (e) { return false; }
  }
  function clearSave() {
    try { localStorage.removeItem(CONFIG.save.key); } catch (e) { /* 忽略 */ }
    dropPrev();             // 被放棄的那份也一起清（刪帳號、登出、重置）
    if (typeof Dealers !== 'undefined') Dealers.clearBackup();
  }

  return {
    get S() { return S; }, set S(v) { S = v; },
    newState, newTable, sanitizeGuest, tierOf, nextTierOf, handSec, baseHandSec, levelMult, nextMilestone, stayBonus, patienceBonus,
    rakeFor, fameLevel, fameMult, gameMinutes, timeSlotsUnlocked, slotAt, slotMult, heatMult, openingMult,
    heatDecays, arrivalPerMin, decayHeat, addHeat, modMult, activeMods, p4On, codexGotCount, codexRakeBonus, qualifiedTier, newEvents,
    tableLevelCost, tableLevelCostN, tableLevelMaxAffordable, levelCap, seatCap, gateNeed, gateOn, dealerCost, serviceCost, newTableCost, canAddTable,
    dealerVisible, serviceVisible, tierUpVisible, heatVisible,
    earn, spend, spendUp, buyTableLevels, buyDealer, buyService, tierUpState, buyTierUp, buyNewTable,
    save, load, putRaw, roomFor, clearSave, prevKey, sanitize, snapshot: () => toSave(), backupBroken, disableSave: () => { saveOff = true; }, saveDisabled: () => saveOff,
  };
})();
