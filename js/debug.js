// 除錯面板：網址加 ?debug=1 才會出現（給 Hulk 測試用）
// 功能：時間加速、加金幣、模擬離線 N 小時、重置存檔、立即存檔；雲端：斷線、衝突、換裝置、改裝置時間
const Debug = (() => {
  const on = /[?&]debug=1\b/.test(location.search);
  let speed = 1;

  function init(hooks) {
    // 主控台也能用：window.PC.Game.S 看存檔狀態
    window.PC = { Game, Sim, Scene, UI, CONFIG, Fmt, Debug, Cloud, Sync, DeviceClock };
    if (!on) return;
    const btn = document.createElement('button');
    btn.id = 'dbgBtn';
    btn.textContent = 'DBG';
    const panel = document.createElement('div');
    panel.id = 'dbgPanel';
    panel.className = 'hidden';
    const speeds = CONFIG.proto.debugSpeeds.map(s => `<button data-speed="${s}">×${s}</button>`).join('');
    const coins = CONFIG.proto.debugCoins.map(c => `<button data-coins="${c}">+${Fmt.num(c)}</button>`).join('');
    panel.innerHTML = `
      <div class="dbg-row"><b>時間</b>${speeds}</div>
      <div class="dbg-row"><b>金幣</b>${coins}</div>
      <div class="dbg-row"><b>離線</b><input id="dbgHours" type="number" value="1" min="0" step="0.5" style="width:56px"> 小時 <button data-act="offline">模擬</button></div>
      <div class="dbg-row"><b>人氣</b><button data-heat="-20">−20</button><button data-heat="20">+20</button></div>
      <div class="dbg-row"><button data-act="save">立即存檔</button><button data-act="reset">重置存檔</button><button data-act="restore">還原備份</button></div>
      <div class="dbg-row"><b>雲端</b><button data-act="net">模擬斷線</button><button data-act="sync">立即同步</button><button data-act="conflict">雲端放另一份</button></div>
      <div class="dbg-row"><button data-act="device">清掉本機（換裝置）</button><button data-act="clock">裝置時間 +3 小時</button><button data-act="clock0">裝置時間歸零</button></div>
      <div class="dbg-info" id="dbgInfo"></div>
      <div class="dbg-info" id="dbgCloud"></div>`;
    document.getElementById('app').appendChild(btn);
    document.getElementById('app').appendChild(panel);
    btn.addEventListener('click', () => panel.classList.toggle('hidden'));
    panel.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.speed) { speed = Number(b.dataset.speed); }
      if (b.dataset.coins) { Game.earn(Number(b.dataset.coins)); } // 也算進累計收入，方便測解鎖
      if (b.dataset.heat) { Game.addHeat(Number(b.dataset.heat), 'debug'); }
      if (b.dataset.act === 'offline') {
        const h = Number(document.getElementById('dbgHours').value) || 0;
        hooks.simulateOffline(h * 3600);
      }
      if (b.dataset.act === 'save') { UI.toast(Game.save() ? '已存檔' : '存檔失敗'); }
      if (b.dataset.act === 'restore') {
        // 讀檔失敗時，原始存檔會備份在 pokerclub_save_v1_broken；這裡把它放回主存檔再重整
        let bak = null;
        try { bak = localStorage.getItem(CONFIG.save.key + '_broken'); } catch (err) { /* 忽略 */ }
        if (!bak) UI.toast('沒有備份');
        else if (confirm('用備份蓋掉目前存檔並重新整理？')) hooks.restore(bak);
      }
      if (b.dataset.act === 'net') {
        Cloud.setOffline(!Cloud.offline);
        UI.toast(Cloud.offline ? '已模擬斷線' : '已恢復連線');
        if (!Cloud.offline) Sync.step().then(() => Sync.uploadNow());
      }
      if (b.dataset.act === 'sync') { Sync.step().then(() => Sync.uploadNow()).then(ok => UI.toast(ok ? '已同步雲端' : '同步失敗')); }
      if (b.dataset.act === 'conflict') Sync.debugCloudCopy();
      if (b.dataset.act === 'device') {
        if (confirm('清掉這台裝置的存檔與登入狀態（雲端保留），模擬換一台新手機？')) hooks.newDevice();
      }
      if (b.dataset.act === 'clock' || b.dataset.act === 'clock0') {
        // 只影響「裝置時間」（畫面時鐘、最後遊玩時間）；離線收益用伺服器時間，不會因此多給錢
        const off = b.dataset.act === 'clock' ? DeviceClock.offset() + 3 * 3600 * 1000 : 0;
        try { localStorage.setItem(DeviceClock.offsetKey, String(off)); } catch (err) { /* 忽略 */ }
        UI.toast('裝置時間偏移 ' + (off / 3600000) + ' 小時（重新整理看看有沒有離線收益）');
      }
      if (b.dataset.act === 'reset') {
        if (confirm('確定要清掉存檔、重新開始？')) hooks.reset();
      }
      refresh();
    });
    setInterval(refresh, 500);
  }

  function refresh() {
    const info = document.getElementById('dbgInfo');
    if (!info || !Game.S) return;
    const s = Game.S;
    info.textContent = `速度 ×${speed}｜人氣 ${s.heat.toFixed(1)}｜名氣 Lv${Game.fameLevel()}｜時段 ×${Game.slotMult()}｜開幕 ×${Game.openingMult()}｜手數 ${Math.floor(s.totalHands)}｜累計 ${Fmt.num(s.lifetimeEarned)}｜開業 ${Fmt.duration(s.clubAgeSec)}`;
    const a = Sync.status();
    const c = document.getElementById('dbgCloud');
    if (c) c.textContent = `後端 ${a.mode === 'real' ? '真 Firebase' : '模擬'}${Cloud.why ? '（' + Cloud.why + '）' : ''}｜uid ${a.uid || '—'}｜${a.anon ? '訪客' : a.email}｜${a.offline ? '斷線中' : '連線'}｜伺服器時間差 ${a.serverDiff == null ? '未取得' : (a.serverDiff / 1000).toFixed(1) + ' 秒'}｜已比對 ${a.reconciled ? '是' : '否'}｜rev ${s.rev}/${s.syncedRev}${a.error ? '｜錯誤 ' + a.error : ''}`;
    const nb = document.querySelector('#dbgPanel [data-act=net]');
    if (nb) nb.textContent = Cloud.offline ? '恢復連線' : '模擬斷線';
    document.querySelectorAll('#dbgPanel [data-speed]').forEach(b => b.classList.toggle('on', Number(b.dataset.speed) === speed));
  }

  return { init, get on() { return on; }, get speed() { return speed; } };
})();
