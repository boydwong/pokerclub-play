// 場務經理處理信封的畫面（美術規範第 23 節、設計稿 design/mockup-manager.html；企劃 15 第 118、119 節）
// - 「處理紀錄」視窗 .modal.mgl：離開 30 分鐘以上回來（「歡迎回來」收下之後）跳一次；場務經理小頁的「處理紀錄」按鈕隨時能看
// - 經理卡 .mgr-card：俱樂部「店務」點「場務經理」進去的小頁（js/p9ui.js 的 managerHtml 呼叫 cardHtml）
// - 處理完的小提示（沿用 P4UI.notice 的 .p4note，前面放經理半身像）
// 暱稱是玩家輸入的，一律 esc()；金額用 Fmt.num
const MgrUI = (() => {
  const $ = s => document.querySelector(s);
  const st = () => Game.S;
  const M = () => CONFIG_P5.staff.manager;
  const T = () => M().text;
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const name = () => (typeof Dealers !== 'undefined' ? Dealers.staffName('manager') : M().name);
  const heatWord = () => (Game.p4On() ? '熱度' : '人氣');
  const mgrFull = '<canvas class="mgr-pic" data-mgr width="16" height="18"></canvas>';
  const mgrSm = '<canvas class="mgr-pic sm" data-mgr width="16" height="14"></canvas>';
  function paint(root) { if (root && typeof Px !== 'undefined' && Px.paintMgr) root.querySelectorAll('canvas[data-mgr]:not([data-painted])').forEach(Px.paintMgr); }

  // ---- 文字組裝（紀錄只存卡號和數字）----
  const pad = n => (n < 10 ? '0' : '') + n;
  // 今天「今天 06:42」、前一天「昨天 23:51」、更早「12/19 08:05」（裝置當地時間、24 小時制）
  function timeStr(at) {
    const d = new Date(at), now = new Date(Date.now());
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400e3);
    const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return (diff === 0 ? '今天 ' : diff === 1 ? '昨天 ' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + hm;
  }
  const cardOf = x => P4.cardOf(x.id);
  const guestName = g => (g && P4.typeOf(g) ? P4.typeName(g) : T().someGuest);
  const optText = x => { const c = cardOf(x); return c && c.options[x.o] ? c.options[x.o].label : ''; };
  // 其他效果（圖鑑次數、線上的暫時加成）：排在花費／收入／熱度後面
  function otherOf(x) {
    const card = cardOf(x);
    if (!card) return null;
    if (x.off) {
      const set = M().offline.settle[x.id];
      return set && set.sight && x.g && x.o === M().autoPick[x.id] ? '圖鑑次數 +' + set.sight : null;
    }
    try {
      const v = P4.optionView(card, x.o, { table: x.tb != null && x.tb < st().tables.length ? x.tb : null, guest: x.g || null, u: Price.unit() });
      const t = v.tags.find(tg => {
        if (tg.br) { if ((tg.br === 'win') !== (x.r === true)) return false; }   // 企劃 17 roll：只留擲到的那一邊
        else if (tg.cls === 'fxr' && x.r === false) return false;     // 機率效果沒發生
        const s = tg.text.replace(/^有機會 /, '');
        return !/^金幣|^熱度|^來客 [+−]\d+%（/.test(s);
      });
      return t ? t.text.replace(/^有機會 /, '').replace(/\d+ 號桌/, m => (x.tb != null && x.tb < st().tables.length ? m : T().someTable)) : null;
    } catch (e) { return null; }
  }
  // 結果標籤：花費、收入、熱度；前面不到 2 個才放其他效果；最多 3 個；全部沒有就寫「沒有影響」
  function resHtml(x) {
    const a = [];
    if (x.p > 0) a.push(`<span class="mg-pay">金幣 −${Fmt.num(x.p)}</span>`);
    if (x.e > 0) a.push(`<span class="mg-get">金幣 +${Fmt.num(x.e)}</span>`);
    const h = Math.round(x.h || 0);
    if (h) a.push(`<span class="mg-heat">${heatWord()} ${h > 0 ? '+' : '−'}${Math.abs(h)}</span>`);
    if (a.length < 2) { const o = otherOf(x); if (o) a.push(`<span class="mg-etc">${esc(o)}</span>`); }
    return a.slice(0, 3).join('') || `<span class="mg-etc">${esc(T().noEffect)}</span>`;
  }
  // 經理說的一句話（照順序，第一個符合的）
  function sayOf(list, kind) {
    const S = T().say;
    if (kind === 'all') return list.length ? T().sayAll : T().sayEmpty;
    if (list.some(x => x.id === 7)) return S[7];
    if (list.some(x => x.id === 12)) return S[12];
    return list.length >= 5 ? S.many : list.length >= 2 ? S.few : S.one;
  }
  function rowHtml(x) {
    const c = cardOf(x);
    return `<div class="mgl-row"><div class="mgl-l"><div class="mgl-t"><time>${esc(timeStr(x.at))}</time>${esc(c ? c.title : '')}</div><div class="mgl-o">${esc(optText(x))}</div></div><div class="mgl-r">${resHtml(x)}</div></div>`;
  }
  function sumHtml(list) {
    const p = list.reduce((a, x) => a + (x.p || 0), 0), e = list.reduce((a, x) => a + (x.e || 0), 0), h = Math.round(list.reduce((a, x) => a + (x.h || 0), 0));
    return `<div class="mgl-sum num"><div>花費<b class="${p ? 'mg-pay' : 'mg-etc'}">${p ? '−' + Fmt.num(p) : '0'}</b></div><div>收入<b class="${e ? 'mg-get' : 'mg-etc'}">${e ? '+' + Fmt.num(e) : '0'}</b></div><div>${heatWord()}<b class="${h ? 'mg-heat' : 'mg-etc'}">${h > 0 ? '+' : h < 0 ? '−' : ''}${Math.abs(h)}</b></div></div>`;
  }
  // 小提示：「蘇經理處理了「下雨天」：門口放傘架、送熱茶」
  function noteHtml(x) {
    const c = cardOf(x);
    const t = T().note.replace('{name}', name()).replace('{title}', c ? c.title : '').replace('{opt}', optText(x));
    return `${mgrSm}<span>${esc(t)}</span>`;
  }

  // ================= 處理紀錄視窗 =================
  let hold = null;   // UI.takeModal 給的把手
  let isOpen = false, wantReport = false, pendingNote = null;   // pendingNote：等「歡迎回來」關掉才出的小提示
  // kind：'report'（只列沒看過的＋約多賺）／'all'（「處理紀錄」按鈕：7 天內全部，不放約多賺）
  function open(kind) {
    const m = Mgr.data();
    const list = (kind === 'all' ? m.log.slice() : Mgr.unseen()).sort((a, b) => b.at - a.at);
    if (kind !== 'all' && !list.length) return false;
    const boost = kind === 'all' ? 0 : m.boost;
    hold = UI.takeModal({ cls: 'mgl', onLost: () => { isOpen = false; } });
    const el = $('#modal');
    el.innerHTML = `<div class="ribbon px"><span>${esc(T().title.replace('{name}', name()))}</span></div>
      <div class="mgl-who">${mgrFull}<div class="mgl-say">${esc(sayOf(list, kind))}</div></div>
      ${list.length ? `<div class="mgl-cap"><span>共 <b class="num">${list.length}</b> 封</span><span>最新的在最上面</span></div>
      <div class="mgl-list num px">${list.map(rowHtml).join('')}</div>
      ${sumHtml(list)}
      ${boost > 0 ? `<div class="mgl-boost num px"><span>${esc(T().boost)}<small>${esc(T().boostSub)}</small></span><b>+${Fmt.num(boost)}</b></div>` : ''}`
      : `<div class="mgl-empty">${esc(T().empty)}</div>`}
      <button class="btn btn-felt px" data-act="mglOk">${esc(list.length ? T().ok : T().okEmpty)}</button>`;
    paint(el);
    hold.show();
    const ls = el.querySelector('.mgl-list'); if (ls) ls.scrollTop = 0;
    isOpen = true; wantReport = false;
    if (typeof UI !== 'undefined' && UI.hideHint) UI.hideHint();
    // 視窗一打開就算看過：存檔並上傳雲端（不等玩家按鈕），換裝置才不會再跳一次
    Mgr.markSeen();
    Game.save();
    if (typeof Sync !== 'undefined' && Sync.uploadNow) { try { const p = Sync.uploadNow(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 沒登入或還沒比對：之後定時上傳 */ } }
    UI.refreshSheet();
    return true;
  }
  function close() {
    if (hold) hold.close();
    hold = null; isOpen = false;
  }
  // 現在能不能跳（一次只開一個；排在歡迎回來之後、每日方針與更新公告之前）
  function canPop() {
    if (!$('#modal').classList.contains('hidden')) return false;
    if (typeof P10UI !== 'undefined' && P10UI.policyOpen) return false;
    if (typeof P8UI !== 'undefined' && P8UI.busy) return false;
    if (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen) return false;
    if (typeof MainTableUI !== 'undefined' && MainTableUI.isOpen) return false;   // 今晚主桌開著：關掉後再跳
    if (typeof NewYear !== 'undefined' && NewYear.isOpen) return false;   // 新年煙花公告開著：關掉後再跳
    if (typeof SocialUI !== 'undefined' && SocialUI.visiting) return false;
    if ($('#bindCard') && !$('#bindCard').classList.contains('hidden')) return false;
    if (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending)) return false;   // 事件卡、升段慶祝開著
    if (typeof UI !== 'undefined' && (UI.sheetOpen || UI.hintId)) return false;   // 分頁開著、新手提示顯示中不跳（同每日方針）
    return true;
  }
  // 「歡迎回來」開著、或在排隊（別的視窗還開著）
  const welcomeOpen = () => UI.welcomeWaiting || !$('#modal').classList.contains('hidden') && !!$('#modal').querySelector('[data-act="collect"]');
  // Sync.catchUp 結算完呼叫（r＝Sim.offlineCalc 的結果）
  function afterOffline(r) {
    if (!r || !Mgr.hired()) return;
    if (r.awaySec >= M().log.popupMinAwaySec) {
      if (!Mgr.unseen().length) return;
      wantReport = true;
      if (!welcomeOpen() && canPop() && !open('report')) wantReport = false;   // 這次沒有「歡迎回來」（收益 0）→ 直接跳
      return;
    }
    // 離開 1～30 分鐘：經理處理了桌上那封 → 只有小提示（紀錄仍算沒看過）
    if (r.mgr && r.mgr.desk && typeof P4UI !== 'undefined') {
      if (welcomeOpen()) pendingNote = r.mgr.desk;   // 「歡迎回來」還開著：小提示會蓋住「收下」鈕，等收下再出
      else P4UI.notice(noteHtml(r.mgr.desk));
    }
  }
  // 「歡迎回來」按「收下」之後（js/ui.js hideOffline 呼叫）
  function afterWelcome() {
    if (pendingNote && typeof P4UI !== 'undefined') { const x = pendingNote; pendingNote = null; P4UI.notice(noteHtml(x)); }
    if (wantReport && Mgr.hired() && canPop() && !open('report')) wantReport = false;
  }

  // ================= 經理卡（場務經理小頁）=================
  function cardHtml() {
    const M0 = M(), t = T();
    if (st().manager) {
      const md = Mgr.mode(), dot = Mgr.unseen().length > 0;
      return `<div class="mgr-card px" data-row="manager">
        <div class="mgr-top"><div class="ic px">${mgrSm}</div><div class="up-mid"><div class="nm">場務經理・${esc(name())}</div><div class="ef">${esc(t.hiredDesc)}</div></div></div>
        <div class="mgr-set"><div class="k">${esc(t.modeTitle)}</div><div class="seg">${['wait', 'now'].map(k => `<button class="sg px ${md === k ? 'on' : ''}" data-act="mgrMode" data-v="${k}" aria-pressed="${md === k}">${esc(t.modes[k])}</button>`).join('')}</div></div>
        <div class="mgr-foot"><button class="btn btn-ghost px" data-act="mgrLog">${esc(t.logBtn)}${dot ? '<i class="mgr-dot"></i>' : ''}</button><button class="fire-btn" data-act="fireMgrAsk">開除</button></div></div>`;
    }
    if (Dealers.managerUnlocked()) return `<div class="mgr-card px" data-row="manager">
        <div class="mgr-top"><div class="ic px">${mgrSm}</div><div class="up-mid"><div class="nm">請場務經理・${esc(M0.name)}</div><div class="ef">${esc(t.hireDesc)}</div></div></div>
        <button class="btn px" data-act="hireMgr" data-k="mgrBtn"></button></div>`;
    return null;   // 還沒解鎖：沿用 p9ui 的 .up.locked-row
  }
  // 場務經理小頁的按鈕（js/p9ui.js onAct 轉過來）
  function onAct(act, b) {
    if (act === 'mgrMode') {
      if (Mgr.setMode(b.dataset.v)) { Game.save(); UI.toast(T().modeToast[b.dataset.v]); }
      return 'render';
    }
    if (act === 'mgrLog') { open('all'); return true; }
    return false;
  }

  function init() {
    $('#modal').addEventListener('click', e => { if (isOpen && e.target.closest('[data-act="mglOk"]')) close(); });
    // 線上經理代選完：小提示寫卡名和選項（js/p4ui.js 的 autoResolved 會先問 takeNote）
  }
  function frame() {
    const el = $('#modal');
    // 別的彈窗換掉了內容（例如進度衝突）→ 拿掉 mgl，避免跑版
    if (el.classList.contains('mgl') && !el.querySelector('[data-act="mglOk"]')) { el.classList.remove('mgl'); isOpen = false; }
    if (isOpen && el.classList.contains('hidden')) { el.classList.remove('mgl'); isOpen = false; }
    if (wantReport && Mgr.hired() && canPop() && !welcomeOpen() && !open('report')) wantReport = false;   // 開不了（清單空）就不再每幀重試
    paint(document.getElementById('sheet'));
  }

  return {
    pic: mgrSm, init, frame, open, close, afterOffline, afterWelcome, cardHtml, onAct, noteHtml, paint, timeStr,
    get isOpen() { return isOpen; },
    get wantReport() { return wantReport; },
  };
})();
