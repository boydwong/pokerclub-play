// 遊戲開始：讀檔（或開新局）、主迴圈、定時存檔；帳號、雲端與離線收益交給 sync.js
(() => {
  let last = performance.now();
  let simAcc = 0;
  let booted = false;      // 開機成功前不存檔，避免把壞資料存回去
  let resetting = false;
  let leaving = false;     // 正在關頁／重新整理：之後的存檔都跳過，讓「本機最後一份」＝「雲端盡力送出的那份」

  // P13j：程式檔沒載齊（或有一支執行到一半出錯）→ 不讀檔、不存檔、不登入、不上傳。
  //   少一個模組時，讀檔清洗會跳過它那塊資料，再存回去就永久消失。檢查和失敗畫面在 index.html 最前面（BootGuard）
  const BG = typeof BootGuard !== 'undefined' ? BootGuard : null;   // 測試用的小頁面沒有
  if (BG) BG.mainReady = true;

  function boot() {
    if (BG && !BG.check()) return;
    try {
      start();
      if (BG) BG.done();
    } catch (e) { fail(e); }
  }

  // P13j：開機失敗 → 遊戲停住、存檔一個字都不動，請玩家重新整理。
  //   以前是「任何錯誤都當成存檔壞掉」把存檔搬走重開，更新出包一次，沒綁定的玩家就全部歸零。
  //   只有存檔內容真的讀不懂（state.js load 丟 saveBroken），才讓玩家「自己按」備份後重新開始。
  function fail(e) {
    booted = false;
    Game.disableSave();
    try { Cloud.halt(); } catch (e2) { /* 忽略 */ }   // 已經登入的話，雲端也不再讀寫
    console.error('開機失敗', e);
    let detail = '';                                  // 紀錄檔可能沒載到、或執行到一半出錯（那時連 typeof 都會丟錯）：不能因此畫不出失敗畫面
    try { ErrLog.add('開機失敗', e); detail = ErrLog.clean(ErrLog.textOf(e)); } catch (e2) { /* 沒有小字也沒關係 */ }
    if (!BG) return;
    if (e && e.saveBroken) BG.show('broken', { restart: () => {
      const raw = localStorage.getItem(CONFIG.save.key);
      return raw !== e.raw || Game.backupBroken(raw);   // 這段時間別的分頁存了好的 → 不搬，直接重新整理
    } });
    else BG.show('crash', { detail });
  }

  function wipe(signOut) {  // signOut：登出這台裝置（真後端的登入狀態存在瀏覽器裡，要登出才像新手機）
    resetting = true;
    Game.disableSave();
    Game.clearSave();
    const p = signOut ? Promise.race([Cloud.signOut().catch(() => {}), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve();
    p.then(() => {
      if (Cloud.mode === 'mock') { try { localStorage.removeItem(CONFIG.account.mockSessionKey); } catch (e) { /* 忽略 */ } }
      location.reload();
    });
  }

  function start() {
    // T0：本機存檔比這個網頁新 → 不讀、不洗、不存，請玩家重新整理
    if (Gate.localNewer()) { Gate.stop(); return; }
    Gate.cleanUrl();
    Tab.claim();                      // T11：最後打開的分頁負責存檔
    // 離線收益不在這裡算：要等 sync.js 拿到伺服器時間才結算（不用裝置時間給錢）
    const s = Game.load();
    const loadedRev = s ? s.rev : null;
    if (s) {
      Game.S = s;
    } else {
      Game.S = Game.newState();
      Sim.setupNewGame();
      UI.markNewsSeen();   // 新玩家第一次開：更新公告直接記成已看過（不和新手教學搶畫面）
    }

    // 遊戲事件 → 畫面效果
    Bus.on('hand', e => { if (!e.bigPot) Scene.rakeFloat(e.index, e.rake); });   // 大底池另外有大字動畫（js/p4ui.js）
    Bus.on('full', () => Scene.fullFloat());
    Bus.on('milestone', e => { const i = Game.S.tables.indexOf(e.table); if (i >= 0) Scene.bigText(i, '底池翻倍！'); else if (e.table && e.table.kind && Scene.xpFloat) Scene.xpFloat(e.table.id, '底池翻倍！', 'big'); });   // P13c 奧馬哈、短牌在左欄
    Bus.on('buyTable', () => { Scene.render(); });

    Scene.init({
      onTableTap: i => UI.openTable(i),
      onEmptyTap: () => {
        if (Game.buyNewTable()) {
          Game.save();
          const n = Game.S.tables.length;
          UI.toast(n + ' 號桌開幕！');
          Scene.render();
          UI.checkHints();
        } else {
          UI.toast('金幣不夠');
        }
      },
      onGuestTap: h => UI.showGuestInfo(h),
      // P8：點牆上的 BBJ 看板 → 彩池面板；點餐飲擴建區 → 餐飲面板
      onBoardTap: () => { if (!P8UI.busy) UI.openSheetKind('bbj'); },
      onAnnexTap: () => UI.openSheetKind('food'),
      // P6 娛樂桌：點開著的桌子 → 娛樂桌面板；點「開 21 點桌／開百家樂桌」→ 付開桌費
      onCasinoTap: k => {
        if (typeof Hall !== 'undefined' && Hall.busy) return;   // P13g 剪綵進行中不能點
        // P13g：段位 6 之前點高額桌那排（VIP 高額廳預告牌）→ 打開名氣面板（設計稿第 7 節第 5 點）
        if (typeof HiCasino !== 'undefined' && HiCasino.isKey(k) && !HiCasino.isOpen(k) && Game.p4On() && Game.S.fameTierLv < HiCasino.needFame()) { UI.openSheetKind('fame'); return; }
        if (typeof HiCasino !== 'undefined' && HiCasino.isKey(k) ? HiCasino.isOpen(k) : Casino.isOpen(k)) UI.openCasino(k);
      },   // P13d 高額桌也開同一種面板
      // P13a 左側擴建：點左欄的咖啡櫃／沙發；左欄的按鈕（開工、蓋咖啡櫃／沙發）
      onLeftTap: k => { if (typeof LeftUI !== 'undefined') LeftUI.onLeftTap(k); },
      onMapAct: (act, b) => { if (typeof LeftUI !== 'undefined') LeftUI.onMapAct(act, b); },
      onCasinoOpen: k => {
        if (typeof HiCasino !== 'undefined' && HiCasino.isKey(k)) {   // P13d 開高額桌
          if (HiCasino.openTable(k)) { Game.save(); UI.toast(HiCasino.cfgOf(k).name + '開張！'); Scene.render(); UI.checkHints(); }
          else UI.toast('金幣不夠');
          return;
        }
        if (Casino.openTable(k)) {
          Game.save();
          UI.toast(Casino.cfg(k).name + '開張！');
          Scene.render();
          UI.checkHints();
        } else UI.toast('金幣不夠');
      },
    });
    Bus.on('casinoRound', e => Scene.casinoFloat(e.kind, e));
    Bus.on('hiAllin', e => Scene.hiFx(e.k, { type: 'allin' }));   // P13d 高額桌：梭哈、大贏、大輸
    Bus.on('hiRound', e => Scene.hiFx(e.k, e));
    UI.init();
    if (typeof P9UI !== 'undefined') P9UI.init();
    if (typeof SuitUI !== 'undefined') SuitUI.init();   // P13e 四花色人物的畫面
    Debug.init({
      simulateOffline: sec => Sync.catchUp(sec),
      restore: raw => {
        // 還原的備份當作「這台裝置的最新進度」，重開後不會被雲端那份蓋掉
        try {
          const d = JSON.parse(raw);
          if (d && typeof d === 'object') {
            d.ownerUid = Cloud.user ? Cloud.user.uid : Game.S.ownerUid;
            d.syncedRev = Game.S.syncedRev;
            d.rev = Math.max(Game.S.rev, Number(d.rev) || 0) + 1;
            raw = JSON.stringify(d);
          }
        } catch (e) { /* 不是 JSON：照原樣放回去，讀檔時會清洗 */ }
        // P13j：真的寫進去才重新整理；放不下就說清楚，原本的進度不動、繼續玩
        if (!Game.putRaw(raw)) { UI.toast('這台裝置放不下，備份沒有還原，進度沒有動'); return; }
        resetting = true;
        if (typeof MtGame !== 'undefined') MtGame.beforeSwap(false);
        Game.disableSave();
        location.reload();
      },
      // 重置：同時登出變成新的訪客（不然重開後又會從雲端把舊進度拿回來）
      reset: () => wipe(true),
      // 模擬換裝置：清掉本機存檔與登入狀態，雲端保留
      newDevice: () => wipe(true),
    });

    // 先實際跑一步、畫一格：存檔資料有問題的話會在這裡就發現（進到 catch），不會存回去
    Sim.step(0);
    Scene.render();
    UI.frame(0);
    booted = true;
    Game.save();
    Sync.start(loadedRev);           // 登入（訪客）→ 伺服器時間 → 比對雲端 → 結算離線收益；失敗會自己重試，不擋畫面
    if (typeof Social !== 'undefined') Social.start();   // P7：綁定 Google 的玩家拿遊戲 ID、定時上傳公開資料（排行榜、參觀用）
    last = performance.now();
    setInterval(frame, 33); // 約每秒 30 次；用計時器而不是 requestAnimationFrame，背景／無頭瀏覽器測試也會照常跑
    arm();
  }

  // ================= 太久沒碰＝當作離開（企劃 20 第 176 節；數字在 CONFIG.idle）=================
  // 用「上次碰遊戲的時間」相減，不用累加：瀏覽器放慢計時器、電腦睡眠都算得對。兩種時鐘取大的那個，裝置時間往回調也不會算少
  let touchAt = Date.now(), touchPerf = performance.now(), warnEl = null;
  const quietSec = () => Math.max(Date.now() - touchAt, performance.now() - touchPerf) / 1000;
  function touched() { touchAt = Date.now(); touchPerf = performance.now(); hideWarn(); }
  // 提醒小條淡出後才拿掉：點在小條上的那一下不會穿到底下的按鈕
  function hideWarn() {
    if (!warnEl) return;
    const w = warnEl; warnEl = null;
    w.classList.add('off');
    setTimeout(() => w.remove(), 400);
  }
  function showWarn(left) {
    if (!warnEl) {
      warnEl = document.createElement('div');
      warnEl.id = 'idleWarn'; warnEl.className = 'idlw px'; warnEl.setAttribute('role', 'status');
      warnEl.innerHTML = '<span>還在看嗎？點一下就好</span><b class="num"></b>';
      document.body.appendChild(warnEl);
    }
    const t = left + ' 秒', b = warnEl.lastChild;
    if (b.textContent !== t) b.textContent = t;
  }
  // 每幀問一次：該停住了嗎（回傳 true＝剛停住，這一幀不要再跑）
  function checkQuiet() {
    const I = CONFIG.idle;
    if (!I || !I.enabled) { hideWarn(); return false; }
    const q = quietSec();
    if (q < I.afterSec - I.warnSec) { hideWarn(); return false; }
    if (q < I.afterSec) { showWarn(Math.ceil(I.afterSec - q)); return false; }
    // 停住：先存檔、送一次雲端（和切到背景一樣），再蓋上畫面。之後模擬、存檔、上傳、輪詢、音樂都停
    hideWarn();
    saveNow();
    if (Gate.halted || Tab.idle) return true;
    Sync.onHidden();
    Tab.setRest(true);
    Bus.emit('rest', { on: true });
    return true;
  }
  // 玩家回來（點蓋板，或切回這個分頁）：和切回分頁走同一條路
  function restBack() {
    if (!Tab.resting || Gate.halted) return;
    if (Tab.resume()) return;             // 別的分頁玩過 → 重新整理接著玩
    Tab.setRest(false);
    touched();
    last = performance.now();
    Bus.emit('rest', { on: false });
    Sync.onVisible();                     // 重新對時、比對雲端，結算離開的時間
  }
  Bus.on('restBack', restBack);

  function frame() {
    if (Gate.halted) return;          // T0：擋門畫面出現後遊戲停住（之後的進度存不了，不讓玩家白玩）
    if (Tab.idle) { last = performance.now(); return; }   // T11：輪到別的分頁 → 這個分頁停住，切回來或點一下才繼續
    const now = performance.now();
    const dtMs = Math.min(now - last, 1000);
    last = now;
    if (!document.hidden) {
      if (checkQuiet()) return;
      // 模擬：固定步長；時間加速時一幀多跑幾步
      simAcc += Math.min(dtMs / 1000, 0.25) * Debug.speed;
      const step = CONFIG.proto.simStepSec;
      let guard = 0;
      while (simAcc >= step && guard++ < 2000) { Sim.step(step); simAcc -= step; }
      Sync.tick(Math.min(dtMs, 250));   // 伺服器時間跟著「畫面前真實經過的時間」走
      Scene.frame(dtMs);
      UI.frame(dtMs);
    }
  }

  // 本機存檔（快取）。背景時模擬暫停、S.simServerTime 不前進，所以背景期間存的也是暫停那一刻
  function saveNow() {
    if (!booted || resetting || leaving || !Game.S) return;
    Game.save();
  }
  function onLeave() {
    if (!booted || resetting || leaving || !Game.S) return;
    leaving = true;
    if (!document.hidden && !Tab.resting) Game.save();   // 已經在背景（或太久沒碰停住了）：切背景時存過了、模擬也暫停，不要再多存一次（rev 會變，雲端比對會以為有新進度）
    Sync.onPageHide();      // 關頁：雲端盡力送出
  }

  // 存檔計時器、切背景／關頁存檔：開機成功才裝上（沒開成功的話，一支都不會跑）
  function arm() {
    // 本機每 10 秒存一次；雲端每 60 秒（sync.js）；切到背景、關閉頁面時兩邊都存
    // 背景時不存：模擬暫停、內容沒變，多存只會讓 rev 一直加，雲端比對會誤以為這台有新進度
    // P13k：太久沒碰停住時也一樣，停住那一刻存過了
    setInterval(() => { if (!document.hidden && !Tab.resting) saveNow(); }, CONFIG.save.intervalSec * 1000);
    ['pointerdown', 'touchmove', 'wheel', 'keydown'].forEach(n => window.addEventListener(n, e => { if (e.isTrusted && !e.repeat && !Tab.idle) touched(); }, { capture: true, passive: true }));
    touched();
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('pageshow', e => { if (e.persisted) { leaving = false; if (booted && !resetting) Tab.resume(); } });  // 從上一頁快取回來：繼續存檔
    // T11：兩個視窗並排時，停住的那個蓋著「遊戲在另一個分頁進行中」，點一下才接手（js/state.js Tab）
    // T0：同一台裝置的另一個分頁換成新版、存了新格式 → 這個分頁馬上停住
    window.addEventListener('storage', e => { if (booted && !resetting && e.key === CONFIG.save.key && Gate.rawNewer(e.newValue)) Gate.stop(); });
    document.addEventListener('visibilitychange', () => {
      if (!booted || resetting || leaving || Gate.halted) return;
      if (Tab.resting) { if (!document.hidden) restBack(); return; }   // 停住時就存過、送過了；切回來＝玩家回來了
      if (document.hidden) {
        hideWarn();
        saveNow();
        Sync.onHidden();
      } else {
        last = performance.now(); touched();
        if (Tab.resume()) return;   // T11：別的分頁玩過 → 重新整理接著玩
        Sync.onVisible();     // 重新對時，結算在背景的時間
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
