// 除錯面板：網址加 ?debug=1 才會出現（給 Hulk 測試用）。T0：只有在自己電腦（file://、localhost）有效，線上網域加了也沒用
// 功能：時間加速、加金幣、模擬離線 N 小時、重置存檔、立即存檔；雲端：斷線、衝突、換裝置、改裝置時間
const Debug = (() => {
  const on = Gate.isDev() && /[?&]debug=1\b/.test(location.search);
  let speed = 1;

  // ---- 今晚主桌的假主人：這一場只放在記憶體，重新整理就沒了，只看畫面用（真的那個在 js/mtgame.js）----
  const rnd32 = () => Math.floor(Math.random() * 4294967296);
  const mt = {
    ses: null, known: [], last: null, seg: 1, k: rnd32(), n: 0, sat: [], lastGoal: null, draft: null,
    get fameLv() { return (Game.S && Game.S.fameTierLv) || 1; },
    start(p) { mt.ses.p = p; mt.ses.ds = rnd32(); return true; },
    choose(g) { mt.ses.m = g; return true; },
    finish(r) {
      mt.known = mt.known.concat(r.newDuo); mt.last = r.mo.id; mt.sat = mt.ses.p; mt.lastGoal = mt.ses.g; mt.n++; mt.ses = null;
      UI.toast('試玩結束：這次不發小費，也沒有加成');
      return true;
    },
  };
  // 抽一組新客人（goal 指定目標；first 第一場的固定組合）
  function dealTable(goal, first) {
    mt.k = rnd32(); mt.draft = null;
    mt.ses = Object.assign(MainTable.draw({ sd: MainTable.seedOf(mt.k, mt.n), fameLv: mt.fameLv, last: mt.sat, lastGoal: mt.lastGoal, goal, first }), { p: null, ds: null, m: null });
  }
  // 湊出指定星數，直接看結算：一直換坐法、發牌、選項，直到剛好那幾顆星
  function wantStar(star) {
    let e = mt.ses, all = MainTable.combos(e.n, CONFIG_MAINTABLE.seats);
    for (let i = 0; i < 4000; i++) {
      e.p = star === 5 ? MainTable.range(e).best : all[rnd32() % all.length]; e.ds = rnd32(); e.m = CONFIG_MAINTABLE.goals[rnd32() % 3].id;
      if (MainTable.settle(e, e.p, e.m, mt.known, mt.last).star === star) return;
      if (i % 500 === 499) { dealTable(null); e = mt.ses; all = MainTable.combos(e.n, CONFIG_MAINTABLE.seats); }   // 這組客人湊不出來就換一組
    }
  }

  function init(hooks) {
    if (!Gate.isDev()) return;   // T0：線上不放測試用的 window.PC
    // 主控台也能用：window.PC.Game.S 看存檔狀態
    window.PC = { Game, Sim, Scene, UI, CONFIG, Fmt, Debug, Cloud, Sync, DeviceClock, CONFIG_P4, P4, P4UI };
    if (typeof Repute !== 'undefined') window.PC.Repute = Repute;   // 好口碑（企劃 20 第 177 節）
    if (typeof Mgr !== 'undefined') Object.assign(window.PC, { Mgr, MgrUI: typeof MgrUI !== 'undefined' ? MgrUI : null });   // 企劃 15 場務經理處理信封
    // P6 娛樂桌（測試頁沒載入時略過）
    if (typeof Social !== 'undefined') Object.assign(window.PC, { Social, Names, CONFIG_CHARS, SocialUI: typeof SocialUI !== 'undefined' ? SocialUI : null });   // P7
    if (typeof Casino !== 'undefined') Object.assign(window.PC, { CONFIG_CASINO, Casino, CasinoUI: typeof CasinoUI !== 'undefined' ? CasinoUI : null, CasinoPx: typeof CasinoPx !== 'undefined' ? CasinoPx : null });
    if (typeof Jackpot !== 'undefined') Object.assign(window.PC, { CONFIG_P5, Jackpot, Food, HandEval, P5Px, P8UI: typeof P8UI !== 'undefined' ? P8UI : null });   // P8
    if (typeof Wishes !== 'undefined') Object.assign(window.PC, { Wishes, Policy, P10UI: typeof P10UI !== 'undefined' ? P10UI : null, CONFIG_SOCIAL });   // P10a
    if (typeof Help !== 'undefined') Object.assign(window.PC, { Help, HelpUI: typeof HelpUI !== 'undefined' ? HelpUI : null });   // P10b
    if (typeof Avatar !== 'undefined') Object.assign(window.PC, { Avatar, AvatarUI: typeof AvatarUI !== 'undefined' ? AvatarUI : null });   // P11a
    if (typeof FriendVisit !== 'undefined') Object.assign(window.PC, { FriendVisit, FriendVisitUI: typeof FriendVisitUI !== 'undefined' ? FriendVisitUI : null });   // P11b
    if (typeof Dealers !== 'undefined') Object.assign(window.PC, { Dealers, Chars: typeof Chars !== 'undefined' ? Chars : null, P9UI: typeof P9UI !== 'undefined' ? P9UI : null, Px, Bus });   // P9
    if (typeof Price !== 'undefined') Object.assign(window.PC, { Price, CONFIG_PRICE });   // 穩定價格（企劃 8）
    if (typeof RaidGame !== 'undefined') Object.assign(window.PC, { Raid, RaidGame, RaidUI: typeof RaidUI !== 'undefined' ? RaidUI : null, RaidPx: typeof RaidPx !== 'undefined' ? RaidPx : null, CONFIG_RAID, CONFIG_GRADE });   // P12
    if (typeof Left !== 'undefined') Object.assign(window.PC, { Left, CONFIG_LEFT, LeftUI: typeof LeftUI !== 'undefined' ? LeftUI : null, LeftPx: typeof LeftPx !== 'undefined' ? LeftPx : null });   // P13a 左側擴建
    if (typeof SgNn !== 'undefined') Object.assign(window.PC, { SgNn });   // P13b 三公、妞妞規則
    if (typeof XPoker !== 'undefined') Object.assign(window.PC, { XPoker });   // P13c 奧馬哈、短牌
    if (typeof Npc !== 'undefined') Object.assign(window.PC, { Npc, CONFIG_NPC });   // 路人客人、街坊圖鑑（企劃 13 第 98 節）
    if (typeof HiCasino !== 'undefined') Object.assign(window.PC, { HiCasino, HiUI: typeof HiUI !== 'undefined' ? HiUI : null, HiPx: typeof HiPx !== 'undefined' ? HiPx : null });   // P13d 高額桌
    if (typeof Suits !== 'undefined') Object.assign(window.PC, { Suits, SuitUI: typeof SuitUI !== 'undefined' ? SuitUI : null, SuitPx: typeof SuitPx !== 'undefined' ? SuitPx : null });   // P13e 四花色人物
    if (typeof Hall !== 'undefined') Object.assign(window.PC, { Hall });   // P13g VIP 高額廳剪綵
    if (typeof Cat !== 'undefined') Object.assign(window.PC, { Cat, CatPx: typeof CatPx !== 'undefined' ? CatPx : null, CONFIG_CATS, CatUI: typeof CatUI !== 'undefined' ? CatUI : null });   // P13i 店貓
    if (typeof MainTableUI !== 'undefined') Object.assign(window.PC, { MainTable, MainTableUI, CONFIG_MAINTABLE });   // 今晚主桌（企劃 21）
    if (typeof MtGame !== 'undefined') Object.assign(window.PC, { MtGame, MtEntry: typeof MtEntry !== 'undefined' ? MtEntry : null });
    if (typeof Svip !== 'undefined') Object.assign(window.PC, { Svip, SvipUI: typeof SvipUI !== 'undefined' ? SvipUI : null, SvipPx: typeof SvipPx !== 'undefined' ? SvipPx : null, VipPx: typeof VipPx !== 'undefined' ? VipPx : null, Help: typeof Help !== 'undefined' ? Help : null });   // P13i 天字號桌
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
      <div class="dbg-row"><b>P4</b><button data-p4="event">觸發事件卡</button><select id="dbgCard"><option value="">隨機</option>${CONFIG_P4.events.cards.map(c => `<option value="${c.id}">#${c.id} ${c.title}</option>`).join('')}</select><button data-p4="cool">清冷卻</button></div>
      ${typeof Repute !== 'undefined' ? `<div class="dbg-row"><b>好口碑</b><button data-rep="give">給 6 小時</button><select id="dbgSlot">${CONFIG.timeSlots.slots.map(s => `<option>${s.name}</option>`).join('')}</select><button data-rep="slot">快轉到這個時段出卡</button></div>` : ''}
      <div class="dbg-row"><b>名氣</b><button data-p4="tier">升到下一段</button>${CONFIG_P4.proto.debugHands.map(h => `<button data-hands="${h}">+${Fmt.num(h)} 手</button>`).join('')}</div>
      <div class="dbg-row"><b>升級</b><button data-gate="fill">撲克桌全部升滿這級</button><button data-gate="over">1 號桌牌桌 +10（無視上限）</button></div>
      <div class="dbg-row"><b>圖鑑</b><button data-p4="dex1">收錄 1 位</button><button data-p4="dexAll">全部收錄</button></div>
      <div class="dbg-row"><b>底池</b><button data-p4="big">下一手大底池</button><button data-p4="royal">下一手皇家同花順</button></div>
      ${typeof Jackpot !== 'undefined' ? `<div class="dbg-row"><b>P8</b><button data-p8="hit">下一手彩池開出</button>${CONFIG_P5.proto.debugPool.map(v => `<button data-pool="${v}">彩池 +${Fmt.num(v)}</button>`).join('')}</div>
      <div class="dbg-row"><b>餐飲</b><button data-p8="bar">蓋吧台</button><button data-p8="kitchen">蓋廚房</button><button data-p8="lv10">兩邊 +10 級</button></div>` : ''}
      ${typeof Dealers !== 'undefined' ? `<div class="dbg-row"><b>P9</b><button data-p9="refresh">市場換一批</button><button data-p9="legend">黑桃夫人來店</button><button data-p9="group">阿桃姨揪團</button></div>` : ''}
      ${typeof Suits !== 'undefined' ? `<div class="dbg-row"><b>花色</b><button data-suit="spade">♠ 黑桃</button><button data-suit="heart">♥ 紅心</button><button data-suit="diamond">♦ 方塊</button><button data-suit="club">♣ 梅花</button></div>` : ''}
      ${typeof Wishes !== 'undefined' ? `<div class="dbg-row"><b>心願</b><select id="dbgWish"><option value="">隨機</option>${CONFIG_SOCIAL.wishes.types.map(t => `<option value="${t.id}">${t.id}</option>`).join('')}</select><button data-p10="wish">立刻冒一個</button><button data-p10="wishClear">清掉泡泡</button></div>
      <div class="dbg-row"><b>方針</b><button data-p10="polUnlock">解鎖</button><button data-p10="polReroll">重抽今日方針</button><button data-p10="polDay">模擬換日</button></div>` : ''}
      ${typeof Help !== 'undefined' ? `<div class="dbg-row"><b>互助</b><button data-p10b="intro">收到介紹</button><button data-p10b="lend">收到借荷官</button><button data-p10b="like">收到讚</button></div>
      <div class="dbg-row"><b>互助</b><button data-p10b="lendBack">借出的荷官到期</button><button data-p10b="guestBack">借來的荷官到期</button><button data-p10b="day">重置今日互助次數</button><button data-p10b="read">讀收件匣</button></div>` : ''}
      ${typeof FriendVisit !== 'undefined' && FriendVisit.on() ? `<div class="dbg-row"><b>來店</b><button data-p11b="now">好友來店（立刻）</button><button data-p11b="roll">擲一次骰</button><button data-p11b="day">重置今日來店</button></div>` : ''}
      ${typeof RaidGame !== 'undefined' && RaidGame.on() ? `<div class="dbg-row"><b>踢館</b>保全 <select id="dbgGuard">${[0, 1, 2, 3, 4, 5, 6, 7].map(v => `<option value="${v}">Lv${v}</option>`).join('')}</select><button data-p12="guard">設保全等級</button> 段位 <select id="dbgTier">${CONFIG_P4.fameTiers.map(f => f.lv).map(v => `<option value="${v}">${v}</option>`).join('')}</select><button data-p12="tier">設段位</button></div>
      <div class="dbg-row"><b>踢館</b><button data-p12="hitWin">被踢成功</button><button data-p12="hitLose">被擋下</button><button data-p12="hit3">3 筆（總結卡）</button><button data-p12="day">重置今日踢館</button><button data-p12="read">讀踢館收件匣</button></div>
      <div class="dbg-info" id="dbgRaid"></div>` : ''}
      ${typeof MainTableUI !== 'undefined' ? `<div class="dbg-row"><b>主桌</b><select id="dbgMtGoal"><option value="">隨機目標</option>${CONFIG_MAINTABLE.goals.map(g => `<option value="${g.id}">${g.text}</option>`).join('')}</select><button data-mtb="open">開一場</button><button data-mtb="first">第一場的固定組合</button></div>
      <div class="dbg-row"><b>主桌</b>看 <select id="dbgMtStar">${CONFIG_MAINTABLE.stars.map((s, i) => `<option value="${i + 1}">${i + 1} 星</option>`).join('')}</select><button data-mtb="star">的結算</button><button data-mtb="new">換一組客人</button><button data-mtb="duo">忘掉主桌筆記</button></div>
      <div class="dbg-row"><b>主桌</b><button data-mtb="switch">${MtGame.on() ? '關掉' : '打開'}總開關（重新整理）</button>${MtGame.on() ? '<button data-mtb="fill">場次補滿</button><button data-mtb="seg">加一段選好的星數</button>' : ''}</div>` : ''}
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
      // ---- P4 工具 ----
      // ---- P8 工具 ----
      if (b.dataset.pool) { Jackpot.S.pool += Number(b.dataset.pool); }
      if (b.dataset.p9 === 'refresh') { Dealers.debug.refresh(); UI.refreshSheet(); }
      if (b.dataset.p9 === 'legend' && typeof Suits !== 'undefined' && Suits.unlocked()) Suits.debug.spawn('spade');   // P13e 黑桃夫人改坐高額桌
      else if (b.dataset.p9 === 'legend' && typeof Chars !== 'undefined') Chars.debug.legend();
      if (b.dataset.suit && typeof Suits !== 'undefined') { if (!Suits.debug.spawn(b.dataset.suit)) UI.toast('要先開一張高額桌（或那位現在不能來）'); }
      if (b.dataset.p9 === 'group' && typeof Chars !== 'undefined') Chars.debug.group('auntie');
      if (b.dataset.p8 === 'hit') { Jackpot.debug.forceNext(Math.floor(Math.random() * CONFIG_P5.bbj.showcases.length)); UI.toast('下一手打牌的桌會開出彩池（要先有第 4 張桌）'); }
      if (b.dataset.p8 === 'bar' || b.dataset.p8 === 'kitchen') { const F = Food.S, k = b.dataset.p8; if (k === 'kitchen') F.bar.built = true; F[k].built = true; UI.toast(CONFIG_P5.food[k].name + '蓋好了'); }
      if (b.dataset.p8 === 'lv10') { const F = Food.S; ['bar', 'kitchen'].forEach(k => { if (F[k].built) F[k].lv = Math.min(CONFIG_P5.food.level.max, F[k].lv + 10); }); }
      // ---- P10a 工具 ----
      if (b.dataset.p10 === 'wish') { const r = Wishes.debug.spawn(document.getElementById('dbgWish').value); UI.toast(r ? '冒了一個小心願：' + r.type : (Wishes.unlocked() ? '現在沒有符合條件的客人' : '要先有 ' + CONFIG_SOCIAL.wishes.unlockTables + ' 張桌')); }
      if (b.dataset.p10 === 'wishClear') Wishes.debug.clear();
      if (b.dataset.p10 === 'polUnlock') { Policy.debug.unlock(); UI.toast('每日方針已解鎖'); }
      if (b.dataset.p10 === 'polReroll') { UI.toast(Policy.debug.reroll() ? '今日方針重抽了' : '要先到名氣段位 2'); }
      if (b.dataset.p10 === 'polDay') { UI.toast(Policy.debug.nextDay() ? '換日了（昨天的方針結束）' : '要先到名氣段位 2'); }
      // ---- P10b 好友互助 ----
      if (b.dataset.p10b) {
        const k = b.dataset.p10b, D = Help.debug;
        if (k === 'intro' || k === 'lend' || k === 'like') UI.toast(D.recv(k) ? '收到了（關掉公告、面板後會跳「好友來幫忙了！」）' : (k === 'lend' ? '沒收（已經有客座荷官，或還沒有荷官）' : '沒收（今天收滿了）'));
        if (k === 'lendBack') UI.toast(D.lendExpire() ? '借出的荷官回來了' : '沒有借出中的荷官');
        if (k === 'guestBack') UI.toast(D.guestExpire() ? '借來的荷官回去了' : '沒有借來的荷官');
        if (k === 'day') { D.resetDay(); UI.toast('今日互助次數已重置'); }
        if (k === 'read') D.readNow().then(ok => UI.toast(ok ? '已讀收件匣' : '讀不到（要綁定 Google）'));
      }
      // ---- P11b 好友來店 ----
      if (b.dataset.p11b) {
        const k = b.dataset.p11b, why = { ok: '好友來了！', off: '沒開', locked: '要先有 ' + CONFIG_SOCIAL.friendVisit.unlockTables + ' 張桌', nobind: '要先綁定 Google', nofriend: '還沒有互加好友（或好友資料還沒讀到）', cap: '今天來滿了', miss: '沒擲中（25%）', noseat: '沒有夠多空位的桌，這次取消' };
        if (k === 'now') { const r = FriendVisit.debug.now(); UI.toast(r === 'ok' ? '好友來了！（沒有互加好友時是示範好友）' : (why[r] || r)); }
        if (k === 'roll') UI.toast(why[FriendVisit.roll()] || '');
        if (k === 'day') { const v = FriendVisit.V(); v.day = null; FriendVisit.ensureDay(); Game.save(); UI.toast('今日來店次數已重置'); }
      }
      // ---- P12 踢館 ----
      if (b.dataset.p12 === 'guard') { const lv = RaidGame.debug.setGuardLv(Number(document.getElementById('dbgGuard').value)); UI.toast('保全設成 Lv' + lv); UI.refreshSheet(); }
      if (b.dataset.p12 === 'hitWin') RaidGame.debug.recv({ win: true });
      if (b.dataset.p12 === 'hitLose') RaidGame.debug.recv({ win: false });
      if (b.dataset.p12 === 'hit3') { RaidGame.debug.recv({ win: true, name: '轉角撲克屋' }); RaidGame.debug.recv({ win: false, kind: 'street', name: '夜貓牌室' }); RaidGame.debug.recv({ win: false, kind: 'god', name: '金獅俱樂部' }); }
      if (b.dataset.p12 === 'day') { RaidGame.debug.resetDay(); UI.toast('今天的踢館次數重置了'); }
      if (b.dataset.p12 === 'read') RaidGame.debug.readNow().then(ok => UI.toast(ok ? '讀完踢館收件匣' : '現在讀不了（沒綁定、還沒比對完或沒網路）'));
      if (b.dataset.p12 === 'tier') { const lv = Math.max(1, Math.min(CONFIG_P4.fameTiers.length, Number(document.getElementById('dbgTier').value) || 1)); Game.S.fameTierLv = lv; Game.save(); if (typeof Social !== 'undefined') Social.publishSoon(); UI.toast('名氣段位設成 ' + lv + '（手數、桌數夠的話之後會自動升回來）'); UI.refreshSheet(); }   // P13g：段位上限跟著清單長度
      // ---- P13g 升盲門檻：除錯用「設等級」不受上限限制 ----
      if (b.dataset.gate === 'fill') { const all = Game.S.tables.concat(typeof XPoker !== 'undefined' ? XPoker.list() : []); all.forEach(t => { t.tableLevel = Math.max(t.tableLevel, Game.levelCap(t)); if (Game.serviceVisible()) t.serviceLv = Math.max(t.serviceLv, Game.seatCap(t)); }); if (all.some(t => t.tableLevel >= CONFIG.unlocks.dealerAtTableLevel)) Game.S.flags.dealerUnlocked = true; UI.refreshSheet(); }
      // ---- 今晚主桌（第 2 步：只能從這裡進，不動存檔、不發錢）----
      if (b.dataset.mtb && typeof SocialUI !== 'undefined' && SocialUI.visiting) UI.toast('先回自己的店');
      else if (b.dataset.mtb) {
        const k = b.dataset.mtb, goal = document.getElementById('dbgMtGoal').value || null;
        if (k === 'switch') { Game.save(); const u = new URL(location.href); u.searchParams.set('mt', MtGame.on() ? '0' : '1'); location.href = u.href; return; }
        if (k === 'fill' || k === 'seg') { UI.toast((k === 'fill' ? MtGame.debug.fill() : MtGame.debug.seg(Number(document.getElementById('dbgMtStar').value))) ? '好了' : '還沒開放（名氣段位 2、連上線才有）'); return; }
        if (k === 'duo') { mt.known = []; UI.toast('主桌筆記清空了'); }
        if (k === 'new' || k === 'first' || k === 'star' || (k === 'open' && (!mt.ses || (goal && !mt.ses.p && mt.ses.g !== goal)))) dealTable(goal, k === 'first');
        if (k === 'star') wantStar(Number(document.getElementById('dbgMtStar').value));
        if (k !== 'duo') { panel.classList.add('hidden'); if (!MainTableUI.open(mt)) UI.toast('先把開著的視窗關掉'); }
      }
      if (b.dataset.gate === 'over') { const t = Game.S.tables[0]; t.tableLevel = Math.min(CONFIG.upgrades.tableLevel.max, t.tableLevel + 10); UI.refreshSheet(); }
      if (b.dataset.hands) { Game.S.totalHands += Number(b.dataset.hands); P4.checkFame(); }
      if (b.dataset.p4 === 'event') { const id = Number(document.getElementById('dbgCard').value) || 0; UI.toast(P4.debug.event(id) ? '事件卡來了（點右上角信封）' : '現在沒有條件符合的卡'); }
      if (b.dataset.p4 === 'cool') { P4.debug.clearCooldown(); UI.toast('已清除事件冷卻'); }
      // ---- 好口碑（企劃 20 第 177 節）----
      if (b.dataset.rep === 'give') { Repute.add(CONFIG_P4.events.repute.bestHours); UI.toast(Repute.label()); }
      if (b.dataset.rep === 'slot') { Repute.debug.toSlot(document.getElementById('dbgSlot').value); UI.toast(P4.debug.event(Number(document.getElementById('dbgCard').value) || 0) ? '現在是' + Game.slotAt().name + '，事件卡來了（點右上角信封）' : '現在沒有條件符合的卡'); }
      if (b.dataset.p4 === 'tier') { UI.toast(P4.debug.tierUp() ? '升段！' : '已經是最高段'); }
      if (b.dataset.p4 === 'dex1') { const n = P4.debug.codexOne(); UI.toast(n ? '收錄：' + n : '已經全部收錄'); }
      if (b.dataset.p4 === 'dexAll') { P4.debug.codexAll(); UI.toast('圖鑑全部收錄'); }
      if (b.dataset.p4 === 'big' || b.dataset.p4 === 'royal') { P4.debug.bigPot(b.dataset.p4); UI.toast('下一手開桌的牌局會出現' + (b.dataset.p4 === 'royal' ? '皇家同花順' : '大底池')); }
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
    // 借出／歸還荷官、踢館後馬上更新那一行（不等 0.5 秒）
    if (typeof Bus !== 'undefined') ['helpSent', 'helpLendBack', 'raidSent', 'raidInbox'].forEach(ev => Bus.on(ev, () => refresh()));
  }

  function refresh() {
    const info = document.getElementById('dbgInfo');
    if (!info || !Game.S) return;
    const s = Game.S;
    info.textContent = `速度 ×${speed}｜人氣 ${s.heat.toFixed(1)}｜口碑 Lv${Game.fameLevel()}｜段位 ${s.fameTierLv}｜M ${Game.p4On() ? Fmt.num(P4.M()) : '—'}｜事件 ${s.events && s.events.pending ? '#' + s.events.pending.id : (s.events && s.events.nextAt != null ? Math.max(0, Math.round(s.events.nextAt - s.onSec)) + ' 秒後' : '—')}｜時段 ×${Game.slotMult()}｜開幕 ×${Game.openingMult()}｜手數 ${Math.floor(s.totalHands)}｜累計 ${Fmt.num(s.lifetimeEarned)}｜開業 ${Fmt.duration(s.clubAgeSec)}` + (s.tables[0] && Game.levelCap ? `｜1 號桌 牌桌 Lv${s.tables[0].tableLevel}/上限 ${Game.levelCap(s.tables[0])}・座椅 ${s.tables[0].serviceLv}/${Game.seatCap(s.tables[0])}` : '');
    const ri = document.getElementById('dbgRaid');
    if (ri && typeof RaidGame !== 'undefined' && s.raid) {
      const df = RaidGame.defense(), d = RaidGame.aceDealer(), pf = RaidGame.publicFields();
      ri.textContent = `防守 −${df.total}%（保全 ${df.guard}＋王牌 ${df.ace}）｜保全 Lv${RaidGame.guardLv()}（段位上限 ${RaidGame.guardTierMax()}）｜王牌 ${d ? Dealers.nameOf(d) + (RaidGame.isLent(d) ? '・外借中' : '') : '—'}｜Σbb ${Fmt.num(RaidGame.sumBB())}｜保險箱 ${Fmt.num(RaidGame.vault())}｜公開 cash ${Fmt.num(pf.cash)} df ${pf.df} gl ${pf.gl} ad ${pf.ad || 'null'}｜今天踢 ${s.raid.used}/${CONFIG_RAID.limits.perDay}｜保護 ${RaidGame.shieldLeftMs() > 0 ? Help.fmtLeft(RaidGame.shieldLeftMs()) : '—'}｜紀錄 ${s.raid.log.length}/${s.raid.out.length}`;
    }
    const a = Sync.status();
    const c = document.getElementById('dbgCloud');
    if (c) c.textContent = `後端 ${a.mode === 'real' ? '真 Firebase' : '模擬'}${Cloud.why ? '（' + Cloud.why + '）' : ''}｜uid ${a.uid || '—'}｜${a.anon ? '訪客' : a.email}｜${a.offline ? '斷線中' : '連線'}｜伺服器時間差 ${a.serverDiff == null ? '未取得' : (a.serverDiff / 1000).toFixed(1) + ' 秒'}｜已比對 ${a.reconciled ? '是' : '否'}｜rev ${s.rev}/${s.syncedRev}${a.error ? '｜錯誤 ' + a.error : ''}`;
    const nb = document.querySelector('#dbgPanel [data-act=net]');
    if (nb) nb.textContent = Cloud.offline ? '恢復連線' : '模擬斷線';
    document.querySelectorAll('#dbgPanel [data-speed]').forEach(b => b.classList.toggle('on', Number(b.dataset.speed) === speed));
  }

  return { init, get on() { return on; }, get speed() { return speed; } };
})();
