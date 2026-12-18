// P13g VIP 高額廳開張：升段慶祝之後的剪綵（約 3 秒）→ 橫幅「VIP 高額廳 開張！」→ 一則提示（企劃 96-5、96-9；設計稿 P13g 第 2 節）
// 什麼時候演：名氣段位 ≥ 6（HiCasino.needFame）、S.hs.hallShown 還是 false、主店高額桌那排看得到（一期蓋好），
//   而且升段慶祝都收完（一次跳好幾段時剪綵排最後）、沒有離線收益彈窗／公告／事件卡、畫面開著。
// 一開始演就把 hallShown 記成 true 並存檔：重新整理不會重演；內部測試存檔已經開了高額桌的，讀檔時 HiCasino.sanitize 直接記成演過。
// 很舊、沒有段位欄位的存檔：讀檔直接算到段位 6、不演慶祝，但這裡照樣補演剪綵（hallShown 是 false）。
// 畫面：鏡頭滑到高額桌那排；紅絲帶、剪刀、彩帶畫在主店畫布（Scene.addOverlay）；上鎖牌翻面由 scene.js hiTags 看 Hall.view() 處理；
//   橫幅是 HTML（.hall-banner）；提示是 ui.js 的 hallOpen（S.hs.hallHint）。減少動態效果時：鏡頭直接跳、不灑彩帶、剪刀只出現合起來那一格、橫幅 2 秒。
const Hall = (() => {
  const TL = () => HallPx.TL;
  let run = null;          // { t0 }：正在演
  let bannerEl = null;
  const st = () => Game.S;
  const on = () => typeof HiCasino !== 'undefined' && typeof HallPx !== 'undefined' && HiCasino.on() && Game.p4On();
  const rm = () => !!(typeof Scene !== 'undefined' && Scene.reducedMotion);
  // 該演了嗎（不看畫面忙不忙）
  function due() {
    const s = st();
    return on() && !!s && !!s.hs && !s.hs.hallShown && (s.fameTierLv || 1) >= HiCasino.needFame() && Scene.hiRow();
  }
  // 畫面忙（慶祝、彈窗、事件卡、彩池畫面）→ 先等
  function busyElse() {
    if (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending)) return true;
    if (typeof UI !== 'undefined' && (UI.modalOpen() || UI.newsOpen)) return true;
    if (typeof P8UI !== 'undefined' && P8UI.busy) return true;
    return false;
  }
  function start() {
    const s = st();
    s.hs.hallShown = true;
    s.hs.hallHint = true;
    Game.save();
    UI.closeSheet(); UI.hideHint();
    run = { t0: performance.now() };
    // 鏡頭滑到高額桌那排（在左欄就先滑回主店）；減少動態效果 → 直接跳
    Scene.panTo(Scene.BAND() + 117, true, rm() ? 1 : TL().cam[1]);
    Bus.emit('hallOpen', {});
  }
  function showBanner() {
    const T = CONFIG_LEFT.highStakes.text;
    const map = document.getElementById('map');
    if (!map) return;
    bannerEl = document.createElement('div');
    bannerEl.className = 'hall-banner';
    bannerEl.innerHTML = `<div class="hb-t"><span class="vipb">VIP</span>${T.hallBanner.replace(/^VIP\s*/, '')}</div><div class="hb-s">${T.hallBannerSub}</div>`;
    map.appendChild(bannerEl);
    const el = bannerEl;
    setTimeout(() => { el.remove(); if (bannerEl === el) bannerEl = null; }, rm() ? 2000 : TL().banner[1] - TL().banner[0]);
  }
  // 每幀（UI.frame 之後由 main.js 呼叫）
  function frame() {
    if (!run) {
      // 玩家正在用面板：等面板關掉才剪綵（按「去看看！」時慶祝已經收掉面板，照舊馬上演）
      if (due() && !busyElse() && !(typeof UI !== 'undefined' && UI.sheetOpen)) start();
      return;
    }
    const ms = performance.now() - run.t0;
    if (!run.banner && ms >= TL().banner[0]) { run.banner = true; showBanner(); }
    if (ms >= TL().hint) { run = null; Scene.render(); if (typeof UI !== 'undefined') UI.checkHints(); }
  }
  // 給 scene.js：正在演 → { ms, rm }
  const view = () => (run ? { ms: performance.now() - run.t0, rm: rm() } : null);

  // 主店畫布上的絲帶、剪刀、火花、彩帶（Scene.addOverlay：c 已經是主店座標）
  function draw(c) {
    if (!run || !Scene.hiRow()) return;
    const ms = performance.now() - run.t0, top = Scene.BAND(), R = rm(), T = TL();
    if (ms <= T.banner[1]) HallPx.drawRibbon(c, top, ms);
    if (!R) HallPx.drawScissors(c, top, ms);
    else if (ms >= T.snip && ms <= T.snip + 300) HallPx.drawScissors(c, top, T.snip + 1);
    if (!R) {
      HallPx.drawSwapSparks(c, top, ms);
      const map = document.getElementById('map');
      const vh = map ? map.clientHeight / Scene.scale : 380;
      HallPx.drawConfetti(c, Math.round(Scene.camY), vh, 195, ms);
    }
  }
  function init() {
    if (typeof Scene !== 'undefined' && Scene.addOverlay) Scene.addOverlay({ draw });
  }

  return {
    init, frame, view, due,
    get busy() { return !!run; },
    // 測試用：立刻演（不管條件）
    debug: { start() { if (!st().hs) return false; start(); return true; }, stop() { run = null; } },
  };
})();
