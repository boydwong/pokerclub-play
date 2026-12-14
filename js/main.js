// 遊戲開始：讀檔（或開新局）、主迴圈、定時存檔；帳號、雲端與離線收益交給 sync.js
(() => {
  let last = performance.now();
  let simAcc = 0;
  let booted = false;      // 開機成功前不存檔，避免把壞資料存回去
  let resetting = false;
  let leaving = false;     // 正在關頁／重新整理：之後的存檔都跳過，讓「本機最後一份」＝「雲端盡力送出的那份」
  const RETRY_KEY = 'pokerclub_boot_retry';

  function boot() {
    try {
      start();
      try { sessionStorage.removeItem(RETRY_KEY); } catch (e) { /* 忽略 */ }
    } catch (e) {
      console.error('開機失敗', e);
      // 存檔可能壞了：備份到另一個位置、清掉，重新整理一次開新局（只重試一次，避免無限重整）
      let retried = false;
      try { retried = sessionStorage.getItem(RETRY_KEY) === '1'; sessionStorage.setItem(RETRY_KEY, '1'); } catch (e2) { /* 忽略 */ }
      let raw = null;
      try { raw = localStorage.getItem(CONFIG.save.key); } catch (e2) { /* 忽略 */ }
      Game.backupBroken(raw);
      if (!retried) location.reload();
    }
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
    Bus.on('milestone', e => Scene.bigText(Game.S.tables.indexOf(e.table), '底池翻倍！'));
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
      onCasinoTap: k => { if (Casino.isOpen(k)) UI.openCasino(k); },
      onCasinoOpen: k => {
        if (Casino.openTable(k)) {
          Game.save();
          UI.toast(Casino.cfg(k).name + '開張！');
          Scene.render();
          UI.checkHints();
        } else UI.toast('金幣不夠');
      },
    });
    Bus.on('casinoRound', e => Scene.casinoFloat(e.kind, e));
    UI.init();
    if (typeof P9UI !== 'undefined') P9UI.init();
    Debug.init({
      simulateOffline: sec => Sync.catchUp(sec),
      restore: raw => {
        resetting = true;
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
        Game.disableSave();
        try { localStorage.setItem(CONFIG.save.key, raw); } catch (e) { /* 忽略 */ }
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
  }

  function frame() {
    const now = performance.now();
    const dtMs = Math.min(now - last, 1000);
    last = now;
    if (!document.hidden) {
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
    if (!document.hidden) Game.save();   // 已經在背景：切背景時存過了、模擬也暫停，不要再多存一次（rev 會變，雲端比對會以為有新進度）
    Sync.onPageHide();      // 關頁：雲端盡力送出
  }

  // 本機每 10 秒存一次；雲端每 60 秒（sync.js）；切到背景、關閉頁面時兩邊都存
  // 背景時不存：模擬暫停、內容沒變，多存只會讓 rev 一直加，雲端比對會誤以為這台有新進度
  setInterval(() => { if (!document.hidden) saveNow(); }, CONFIG.save.intervalSec * 1000);
  window.addEventListener('pagehide', onLeave);
  window.addEventListener('beforeunload', onLeave);
  window.addEventListener('pageshow', e => { if (e.persisted) leaving = false; });  // 從上一頁快取回來：繼續存檔
  document.addEventListener('visibilitychange', () => {
    if (!booted || resetting || leaving) return;
    if (document.hidden) {
      saveNow();
      Sync.onHidden();
    } else {
      last = performance.now();
      Sync.onVisible();     // 重新對時，結算在背景的時間
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
