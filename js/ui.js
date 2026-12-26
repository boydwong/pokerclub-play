// 介面：頂部資訊列、底部分頁、升級面板、活動／俱樂部面板、離線收益彈窗、新手提示
const UI = (() => {
  const $ = sel => document.querySelector(sel);
  const st = () => Game.S;
  const coinIcon = (cls) => `<canvas class="c pxicon ${cls || ''}" data-icon="coin" width="9" height="9"></canvas>`;
  const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; paintIcons(el); } };

  // ================= 頂部資訊列 =================
  let shownCoins = 0, coinFrom = 0, coinTo = 0, coinT0 = 0;
  function updateHud() {
    const s = st();
    // 金幣數字 400ms 滾動到新值
    const now = performance.now();
    if (Math.abs(s.coins - coinTo) > 0.5) { coinFrom = shownCoins; coinTo = s.coins; coinT0 = now; }
    const k = Math.min(1, (now - coinT0) / 400);
    shownCoins = coinFrom + (coinTo - coinFrom) * k;
    if (s.coins < shownCoins) shownCoins = s.coins; // 花錢時直接跳到新值
    setText($('#coinAmt'), Fmt.num(shownCoins));
    setText($('#coinRate'), '+' + Fmt.rate(Sim.incomePerSec()) + ' / 秒');

    // 右上：時段時鐘（第 5 桌解鎖）；之前顯示桌數
    const clockOn = Game.timeSlotsUnlocked();
    $('#clockBox').classList.toggle('hidden', !clockOn);
    $('#tablesBox').classList.toggle('hidden', clockOn);
    if (clockOn) {
      const slot = Game.slotAt();
      setText($('#clockTime'), Fmt.clock(Game.gameMinutes()));
      const hot = slot.mult >= 1.5, cold = slot.mult <= 0.5;
      setText($('#slotTag'), slot.name + (hot ? '・熱門' : cold ? '・冷門' : ''));
      $('#slotTag').className = 'tag2 ' + (hot ? 'hot' : cold ? 'cold' : 'mid');
      const h = Math.floor(Game.gameMinutes() / 60) % 24;
      const icon = (h >= 19 || h < 6) ? 'moon' : 'sun';
      const cv = $('#clockIcon');
      if (cv._icon !== icon) { Px.paintIcon(cv, icon); cv._icon = icon; }
    } else {
      setText($('#tablesCount'), s.tables.length + ' / ' + CONFIG.table.maxTables);
    }

    // 第二列：P4 開啟時改成「段位徽章＋進度條＋熱度」（js/p4ui.js）；關閉時照舊：人氣條（第 3 桌解鎖）＋店內人數
    const p4Hud = typeof P4UI !== 'undefined' && P4UI.updateHud();
    if (!p4Hud) {
      const heatOn = Game.heatVisible();
      $('#guestsCount').classList.remove('hidden');
      $('#heatWrap').classList.toggle('hidden', !heatOn);
      $('#fameWrap').classList.toggle('hidden', heatOn);
      if (heatOn) {
        const bar = $('#heatBar');
        const w = (s.heat / CONFIG.heat.max * 100).toFixed(1) + '%';
        if (bar.style.width !== w) bar.style.width = w;
        bar.classList.toggle('hot', clockOn && Game.slotAt().mult >= 1.5);
        setText($('#heatVal'), String(Math.floor(s.heat)));
      } else {
        setText($('#fameVal'), '口碑 ×' + Game.fameMult().toFixed(2));
      }
      const inStore = s.tables.reduce((a, t) => a + t.guests.length, 0);
      setText($('#guestsCount'), '店內 ' + inStore + ' 人');
    }

    // 活動分頁：第 3 桌前顯示「第 3 桌開放」，之後「即將開放」
    // P4：改成名氣段位 3「城市俱樂部」後才預告（企劃第 18 節）
    setText($('#evSoon'), Game.eventsTeaser() ? '即將開放' : Game.p4On() ? CONFIG_P4.fameTiers[2].name + '開放' : '第 ' + CONFIG.unlocks.eventsTeaserAtTables + ' 桌開放');
  }

  // ================= 面板（底部滑出）=================
  let sheetKind = null, sheetTable = -1, sheetKey = '';
  let lastSheet = null;  // T6 回報問題「目前畫面」：最近一次打開的、不是俱樂部分頁的面板 { kind, at }
  let sheetOpenedAt = 0; // 面板打開的時間：觸控時瀏覽器會在手指放開後補發一個 click，可能打到剛出現的遮罩
  let buyMode = 1; // 牌桌等級購買：1、10、或 'max'
  function openSheet(kind, ti) {
    closeHint(false);
    if (kind === 'market') seeHint('market');   // P9 修正：打開人力市場＝已經學會了，market 提示收掉、不再出現
    sheetKind = kind; sheetTable = ti == null ? -1 : ti; sheetKey = '';
    if (kind !== 'club') lastSheet = { kind, at: Date.now() };
    sheetOpenedAt = performance.now();
    if (kind === 'rank' && typeof SocialUI !== 'undefined') SocialUI.openRank();   // P7 排行榜：打開時讀資料（10 分鐘內讀過就用舊的）
    $('#scrim').classList.remove('hidden');
    const sh = $('#sheet');
    sh.classList.remove('hidden', 'closing');
    sh.classList.add('open');
    renderSheet(true);
    if (kind === 'table') Scene.focusTable(ti, sh.getBoundingClientRect().height);
    if (kind === 'casino') { sh.scrollTop = 0; Scene.focusCasino(ti, sh.getBoundingClientRect().height); }
    setTab(tabOf(kind));
    sh.classList.toggle('codex', kind === 'codex' || kind === 'market' || kind === 'cat' || kind === 'defense' || kind === 'defAce');   // P12 防守面板也用整頁版型
    sh.classList.toggle('rankpage', kind === 'rank');
    if (kind === 'rank' || kind === 'market' || kind === 'cat') sh.scrollTop = 0;
  }
  // 面板 → 底部哪一格亮起來
  const tabOf = kind => kind === 'events' ? 'events' : (kind === 'club' || kind === 'codex' || kind === 'market' || kind === 'cat' || kind === 'defense' || kind === 'defAce') ? 'club' : kind === 'rank' ? 'rank' : 'tables';
  function closeSheet() {
    if (!sheetKind) return;
    if (sheetKind === 'table' || sheetKind === 'casino' || sheetKind === 'xp' || sheetKind === 'svip' || sheetKind === 'svipBuy') Scene.unfocus();   // P13c 奧馬哈、短牌面板；P13i 天字號
    sheetKind = null; sheetTable = -1;
    $('#scrim').classList.add('hidden');
    const sh = $('#sheet');
    sh.classList.add('closing');
    setTimeout(() => { if (!sheetKind) sh.classList.add('hidden'); sh.classList.remove('closing'); }, 180);
    setTab('tables');
  }
  function setTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name));
  }

  // 按鈕狀態：能買（金色）／錢不夠（灰色＋還差多少）／不能買（灰色＋原因）
  function btnState(btn, o) {
    let cls, html;
    if (o.cap) {
      // P13g 已到這級上限（設計稿第 5 節）：灰、可點（點了捲到升盲那格／跳說明）
      cls = 'btn btn-cap btn-col num px';
      html = `<span>已到這級上限</span><small>${o.cap}</small>`;
    } else if (o.disabledText) {
      cls = 'btn btn-off btn-col num px';
      html = `<span>${o.disabledText}</span>${o.sub ? `<small>${o.sub}</small>` : ''}`;
    } else if (st().coins + 1e-6 >= o.cost) {
      cls = 'btn btn-gold num px' + (o.col ? ' btn-col' : '');
      html = o.label ? `<span>${o.label}</span><small class="cost">${coinIcon()}${Fmt.num(o.cost)}</small>` : `${coinIcon()}${Fmt.num(o.cost)}`;
    } else {
      cls = 'btn btn-off btn-col num px';
      html = `<span>${o.label ? o.label + ' ' : ''}${Fmt.num(o.cost)}</span><small>還差 ${Fmt.num(Math.ceil(o.cost - st().coins))}</small>`;
    }
    if (btn.className !== cls) btn.className = cls;
    setHTML(btn, html);
  }

  function tableSheetKey(t) {
    return ['table', sheetTable, t.tierId, Game.dealerVisible(), Game.serviceVisible(), Game.tierUpVisible()].join('|');
  }

  function renderSheet(force) {
    const sh = $('#sheet');
    if (!sheetKind) return;
    if (sheetKind === 'table') {
      const t = st().tables[sheetTable];
      const key = tableSheetKey(t);
      if (force || key !== sheetKey) { sheetKey = key; sh.innerHTML = buildTableSheet(t); paintIcons(sh); }
      updateTableSheet(t);
    } else if (sheetKind === 'casino') {
      // P6 娛樂桌面板（內容在 js/casinoui.js）
      if (force || sheetKey !== 'casino' + sheetTable) { sheetKey = 'casino' + sheetTable; sh.innerHTML = CasinoUI.build(sheetTable); paintIcons(sh); }
      CasinoUI.update(sh, sheetTable);
    } else if (sheetKind === 'club') {
      if (force || sheetKey !== 'club') { sheetKey = 'club'; sh.innerHTML = buildClubSheet(); paintIcons(sh); }
      const q = k => sh.querySelector(`[data-k="${k}"]`);
      setText(q('age'), '開業 ' + Fmt.duration(st().clubAgeSec));
      setHTML(q('stats'), clubStatsHtml());
      setHTML(q('acct'), acctHtml());
      if (typeof FbUI !== 'undefined') FbUI.updateClub(q('fbRows'));   // T6 回報問題、GM 來信兩列（未讀數字）
      if (typeof MusicUI !== 'undefined') MusicUI.updateClub(sh);   // M3 背景音樂：播放中標示
      if (typeof SocialUI !== 'undefined') SocialUI.updateClubHead(sh);   // P7 店名（textContent）、第一次取名提示
      if (typeof AvatarUI !== 'undefined') { AvatarUI.updateClub(sh); AvatarUI.updateAcct(q('acct')); }   // P11a 頭像、紅點、第 3 張桌提示；帳號區暱稱（textContent）
      // P4：名氣段位、客人圖鑑入口；錦標賽區寫哪一段開放（P13i「開分店」那一列搬到大門旁的分店籌備牌，這裡拿掉）
      const p4 = Game.p4On(), lv = st().fameTierLv;
      const p4html = p4ClubRows();
      if (q('p4rows')._html !== p4html) { setHTML(q('p4rows'), p4html); q('p4rows').querySelectorAll('canvas[data-badge]').forEach(cv => Px.paintBadge(cv, Number(cv.dataset.badge))); if (typeof CatUI !== 'undefined') CatUI.paint(q('p4rows')); }
      // 老闆要求：鎖住的項目寫出開放條件與進度；已開放的寫「已開放」
      setHTML(q('casRows'), casinoClubRows());
      if (p9On()) { const h9 = P9UI.clubRows(); if (q('p9rows')._html !== h9) { setHTML(q('p9rows'), h9); } P9UI.updateClub(sh); }   // P9 人力市場、場務經理
      if (typeof RaidUI !== 'undefined') { const hr = RaidUI.clubRow(); if (q('raidRow')._html !== hr) { setHTML(q('raidRow'), hr); RaidUI.paint(q('raidRow')); } }   // P12 防守
      if (typeof P8UI !== 'undefined' && q('p8rows')._html !== P8UI.clubRows()) { setHTML(q('p8rows'), P8UI.clubRows()); P8UI.paintClubRows(q('p8rows')); }   // P8 餐飲區、壞牌彩池
      setText(q('lockT'), '之後的版本推出');
    } else if (typeof P8UI !== 'undefined' && P8UI.KINDS.includes(sheetKind)) {
      // P8 壞牌彩池、餐飲區面板（內容在 js/p8ui.js；結構變了才重建，數字每次更新）
      const key = P8UI.sheetKey(sheetKind);
      if (force || key !== sheetKey) { const top = sh.scrollTop; sheetKey = key; sh.innerHTML = P8UI.build(sheetKind); paintIcons(sh); P8UI.afterRender(sheetKind, sh); sh.scrollTop = top; }
      P8UI.update(sheetKind, sh);
    } else if (typeof LeftUI !== 'undefined' && LeftUI.KINDS.includes(sheetKind)) {
      // P13a 咖啡甜點櫃、休息沙發區、空位購買面板（內容在 js/leftui.js）
      const key = LeftUI.sheetKey(sheetKind);
      if (force || key !== sheetKey) { const top = sh.scrollTop; sheetKey = key; sh.innerHTML = LeftUI.build(sheetKind); paintIcons(sh); LeftUI.afterRender(sheetKind, sh); sh.scrollTop = top; }
      LeftUI.update(sheetKind, sh);
    } else if (sheetKind === 'cat') {
      if (typeof CatUI !== 'undefined') CatUI.render(sh, force);   // 店貓頁（js/catui.js）
    } else if (typeof RaidUI !== 'undefined' && RaidUI.KINDS.includes(sheetKind)) {
      RaidUI.render(sh, sheetKind, force);   // P12 防守面板、王牌荷官清單（js/raidui.js）
    } else if (sheetKind === 'market') {
      if (typeof P9UI !== 'undefined') P9UI.render(sh, force);   // P9 人力市場（js/p9ui.js）
    } else if (sheetKind === 'rank') {
      // P7 排行榜（內容在 js/socialui.js，資料變了才重畫）
      if (typeof SocialUI !== 'undefined') SocialUI.render(sh, force);
    } else if (sheetKind === 'fame' || sheetKind === 'codex') {
      // P4：名氣段位面板、客人圖鑑（內容在 js/p4ui.js）
      const html = P4UI.sheetHtml(sheetKind);
      if (force || html !== sheetKey) { const top = sh.scrollTop; sheetKey = html; sh.innerHTML = html; paintIcons(sh); P4UI.afterRender(sheetKind, sh); sh.scrollTop = top; }
    } else {
      const html = buildEventsSheet();
      if (force || html !== sheetKey) { sheetKey = html; sh.innerHTML = html; paintIcons(sh); }
    }
  }

  const p9On = () => typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on();
  function buildTableSheet(t) {
    const rows = [];
    rows.push(`
      <div class="up px" data-row="level">
        <div class="ic px"><canvas data-icon="table" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div class="up-mid"><div class="nm">牌桌等級<em data-k="lvLv"></em><span class="capnote" data-k="lvCap"></span></div><div class="ef" data-k="lvEf"></div>
          <div class="modes" data-k="modes">
            <button class="mode" data-act="mode" data-v="1">×1</button><button class="mode" data-act="mode" data-v="10">×10</button><button class="mode" data-act="mode" data-v="max">最多</button>
          </div></div>
        <button class="btn" data-act="level" data-k="lvBtn"></button>
      </div>`);
    const P9 = p9On();
    // P9：「荷官熟練度」→ 這桌荷官本人的升級（名字、星等、專長）；代班荷官不能升級（企劃 23-1、23-4）
    if (Game.dealerVisible()) rows.push(P9 ? `
      <div class="up px" data-row="dealer">
        <div class="ic px"><canvas data-icon="dealer" width="16" height="16"></canvas></div>
        <div class="up-mid"><div class="nm"><span data-k="dlName"></span><em data-k="dlLv"></em></div><div class="ef" data-k="dlEf"></div><div class="ef ef2" data-k="dlEf2"></div></div>
        <button class="btn" data-act="dealer" data-k="dlBtn"></button>
      </div>` : `
      <div class="up px" data-row="dealer">
        <div class="ic px"><canvas data-icon="dealer" width="16" height="16"></canvas></div>
        <div class="up-mid"><div class="nm">荷官熟練度<em data-k="dlLv"></em></div><div class="ef" data-k="dlEf"></div></div>
        <button class="btn" data-act="dealer" data-k="dlBtn"></button>
      </div>`);
    if (Game.serviceVisible()) rows.push(`
      <div class="up px" data-row="service">
        <div class="ic px"><canvas data-icon="tea" width="16" height="16"></canvas></div>
        <div class="up-mid"><div class="nm">${P9 ? CONFIG_P5.rename.service : '桌邊服務'}<em data-k="svLv"></em><span class="capnote" data-k="svCap"></span></div><div class="ef" data-k="svEf"></div></div>
        <button class="btn" data-act="service" data-k="svBtn"></button>
      </div>`);
    const blind = Game.tierUpVisible() ? `
      <div class="blind px" data-row="blind">
        <canvas class="pxicon" data-icon="chips" width="16" height="16" style="width:32px;height:32px"></canvas>
        <div><div class="lv" data-k="bdLv"></div><div class="bv num" data-k="bdV"></div><div class="bn" data-k="bdN"></div><div class="bn2" data-k="bdN2"></div></div>
        <button class="btn" data-act="tier" data-k="bdBtn" style="min-width:112px"></button>
        <div class="need-row hidden" data-k="bdNeed"></div>
      </div>` : '';
    return `
      <div class="grab"></div>
      <div class="sheet-head">
        <div class="hic"><canvas class="pxicon" data-icon="table" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div><h2>${t.id} 號桌 <span class="hsub" data-k="tierName"></span></h2><div class="sub" data-k="status"></div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <div class="stats">
        <div class="stat px"><div class="k">座位</div><div class="v num"><span data-k="seats"></span><small> / 9</small></div></div>
        <div class="stat px"><div class="k">${p9On() ? CONFIG_P5.rename.tableStats[1] : '抽水 / 小時'}</div><div class="v num gold" data-k="rph"></div></div>
        <div class="stat px"><div class="k">${p9On() ? '每手秒數' : '手數 / 小時'}</div><div class="v num" data-k="hph"></div></div>
      </div>
      ${p9On() ? P9UI.tableCardHtml() : ''}
      ${blind}
      <div class="ups">${rows.join('')}</div>
      <div class="note-line" data-k="note"></div>
      ${gateHelpHtml(t)}`;
  }

  // ================= P13g 升盲門檻（企劃 97-7；設計稿第 4、5 節）：主店撲克桌、左欄奧馬哈／短牌共用 =================
  const seatName = () => (p9On() ? CONFIG_P5.rename.service : '桌邊服務');
  const capNote = (cap, max) => (cap < max ? `（這級最多 Lv${cap}）` : '');
  // 白話門檻表（面板最下面，點開才看；說明頁沒有「升級」那頁，放這裡）
  function gateHelpHtml(t) {
    const G = CONFIG.upgrades.tierGate;
    if (!Game.gateOn()) return '';
    const rows = CONFIG.tiers.map((tr, i) => `<tr${tr.id === t.tierId ? ' class="cur"' : ''}><td>${tr.name}</td><td>Lv${G.lvCap[i]}</td><td>${G.seatCap[i] ? 'Lv' + G.seatCap[i] : '—'}</td></tr>`).join('');
    return `<details class="gate-help"><summary>每一級盲注的升級上限 ▸</summary>
      <p>每一級盲注：先把牌桌等級和${seatName()}升滿，才能升盲注；升了盲注，上限才會提高。以前升過的都不受影響。${seatName()}還沒出現時只看牌桌等級。</p>
      <table><tr><th>盲注</th><th>牌桌等級</th><th>${seatName()}</th></tr>${rows}</table></details>`;
  }
  // 牌桌等級那列：回傳 { n, cost }（已到上限／滿級時 n=0）；act＝能買時按鈕的 data-act
  function levelRow(sh, q, t, mode, act, extra) {
    const L = CONFIG.upgrades.tableLevel, cap = Game.levelCap(t), lvBtn = q('lvBtn');
    const row = lvBtn && lvBtn.closest('.up');
    setText(q('lvLv'), 'Lv.' + t.tableLevel);
    setText(q('lvCap'), capNote(cap, L.max));
    const capped = t.tableLevel < L.max && t.tableLevel >= cap;
    if (row) { row.classList.toggle('capped', capped); row.querySelectorAll('.mode').forEach(b => { if (b.dataset.v !== '1') b.classList.toggle('dim', capped); }); }
    if (t.tableLevel >= L.max) {
      setHTML(q('lvEf'), `底池 ×${Game.levelMult(t.tableLevel).toFixed(1)}` + (extra || ''));
      btnState(lvBtn, { disabledText: '已滿級' }); lvBtn.dataset.act = act; return;
    }
    if (capped) {
      setHTML(q('lvEf'), `底池 ×${Game.levelMult(t.tableLevel).toFixed(1)}` + (extra || ''));
      btnState(lvBtn, { cap: `Lv${cap}・先升盲注 ▲` }); lvBtn.dataset.act = 'capGo'; return;
    }
    let n, cost;
    if (mode === 'max') { const m = Game.tableLevelMaxAffordable(t, st().coins); n = Math.max(1, m.n); cost = m.n ? m.cost : Game.tableLevelCostN(t, 1); }
    else { n = Math.max(1, Math.min(mode, cap - t.tableLevel)); cost = Game.tableLevelCostN(t, n); }
    const nm = Game.nextMilestone(t.tableLevel);
    setHTML(q('lvEf'), `底池 ×${Game.levelMult(t.tableLevel).toFixed(1)} → <b>×${Game.levelMult(t.tableLevel + n).toFixed(1)}</b>` +
      (nm && nm <= cap ? `<br><span class="ms">下一個里程碑：Lv${nm}（底池翻倍）</span>` : '') + (extra || ''));
    btnState(lvBtn, { cost, label: n > 1 ? '+' + n + ' 級' : '', col: n > 1 });
    lvBtn.dataset.n = n; lvBtn.dataset.act = act;
  }
  // 座椅舒適那列（pct＝等級 → 停留加幾 %；what＝效果前面那幾個字）
  function seatRow(q, t, act, what, pct) {
    const V = CONFIG.upgrades.service, b = q('svBtn');
    if (!b) return;
    const cap = Game.seatCap(t), row = b.closest('.up');
    setText(q('svLv'), 'Lv.' + t.serviceLv);
    setText(q('svCap'), cap === 0 ? '（這級還不能升）' : capNote(cap, V.max));
    const capped = t.serviceLv < V.max && t.serviceLv >= cap;
    if (row) row.classList.toggle('capped', capped);
    if (t.serviceLv >= V.max) { setHTML(q('svEf'), `${what} +${pct(t.serviceLv)}%`); btnState(b, { disabledText: '已滿級' }); b.dataset.act = act; }
    else if (capped) { setHTML(q('svEf'), `${what} +${pct(t.serviceLv)}%`); btnState(b, { cap: cap ? `Lv${cap}・先升盲注 ▲` : '先升盲注 ▲' }); b.dataset.act = 'capGo'; }
    else { setHTML(q('svEf'), `${what} +${pct(t.serviceLv)}% → <b>+${pct(t.serviceLv + 1)}%</b>`); btnState(b, { cost: Game.serviceCost(t) }); b.dataset.act = act; }
  }
  // 升盲注那格：被門檻擋住 → 灰鈕＋「還差」標籤；門檻到了 → 下一行「升了以後…」
  // rows＝{ level, service }（點「還差」要捲到的 data-row）；bdN＝下一級的說明（各面板自己寫）
  function blindRow(q, t, rows, bdN) {
    const btn = q('bdBtn');
    if (!btn) return;
    const tier = Game.tierOf(t), box = btn.closest('.blind'), needEl = q('bdNeed');
    setText(q('bdLv'), `盲注等級 Lv.${t.tierId}・${tier.name}`);
    const ts = Game.tierUpState(t);
    const gated = ts.reason === 'need';
    if (box) box.classList.toggle('gated', gated);
    if (needEl) needEl.classList.toggle('hidden', !gated);
    if (ts.reason === 'max') {
      setHTML(q('bdV'), `${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)}`);
      setText(q('bdN'), ''); setText(q('bdN2'), '');
      btnState(btn, { disabledText: '最高盲注' });
      return;
    }
    const nx = ts.next;
    setHTML(q('bdV'), `${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)} <span class="arrow">→</span> ${Fmt.num(nx.sb)}/${Fmt.num(nx.bb)}`);
    setText(q('bdN'), bdN(nx, tier));
    if (gated) {
      btnState(btn, { disabledText: '升盲注', sub: '先補門檻' });
      setText(q('bdN2'), '');
      // 內容沒變就不換 HTML（每 0.2 秒刷新，換了會打斷閃爍、點擊）
      const lbl = { level: ['table', '牌桌等級', rows.level], seat: ['tea', seatName(), rows.service] };
      const html = '<span class="nk">還差：</span>' + ts.need.map(x => { const [ic, nm, row] = lbl[x.k];
        return x.ok ? `<span class="need ok"><canvas data-icon="${ic}" width="${ic === 'table' ? 14 : 16}" height="${ic === 'table' ? 14 : 16}"></canvas>✓ ${nm} Lv${x.want}</span>`
          : `<button class="need" data-act="needGo" data-row="${row}"><canvas data-icon="${ic}" width="${ic === 'table' ? 14 : 16}" height="${ic === 'table' ? 14 : 16}"></canvas>${nm} Lv${x.want} <i>（現在 ${x.now}）</i><span class="go">›</span></button>`; }).join('');
      setHTML(needEl, html);
      return;
    }
    // 門檻到了：下一行寫升了以後的上限（設計稿第 4 節 B）
    const G = CONFIG.upgrades.tierGate, i = nx.id - 1;
    const after = Game.gateOn() ? `升了以後：牌桌等級上限 Lv${G.lvCap[i]}` + (Game.serviceVisible() && G.seatCap[i] ? `、${seatName()}上限 Lv${G.seatCap[i]}` : '') : '';
    setText(q('bdN2'), after);
    if (ts.reason === 'locked') btnState(btn, { disabledText: '尚未解鎖', sub: '累計收入 ' + Fmt.num(nx.unlockLifetime) });
    else btnState(btn, { cost: ts.cost, label: '升盲注', col: true });
  }
  // 點「還差」標籤／「已到這級上限」：捲到那一列（置中），0.3 秒後閃 3 下
  function flashRow(sh, sel) {
    const row = sh.querySelector(sel);
    if (!row) return false;
    try { row.scrollIntoView({ block: 'center', behavior: Scene.reducedMotion ? 'auto' : 'smooth' }); } catch (e) { row.scrollIntoView(); }
    setTimeout(() => { row.classList.remove('need-flash'); void row.offsetWidth; row.classList.add('need-flash'); }, 300);
    row.addEventListener('animationend', () => row.classList.remove('need-flash'), { once: true });
    return true;
  }

  function updateTableSheet(t) {
    const sh = $('#sheet');
    const q = k => sh.querySelector(`[data-k="${k}"]`);
    const tier = Game.tierOf(t);
    const seated = Sim.seatedOf(t);
    const hs = Game.handSec(t);
    const playing = t.state === 'playing';
    setText(q('tierName'), '德州撲克・' + tier.name);
    // P9：「營業中・荷官 小雨」／「等開桌（3/4）・荷官 小雨」／「營業中・代班荷官」（美術規範 11-2）
    const dl = p9On() ? Dealers.atTable(sheetTable) : null;
    const who = dl ? '荷官 ' + Dealers.nameOf(dl) : CONFIG_P5.rename.tempDealer;
    setText(q('status'), (playing ? '營業中' : `等開桌（${seated.length}/${tier.minPlayers}）`) + '・' + who);
    if (p9On()) P9UI.updateTableCard($('#sheet'), sheetTable);
    setText(q('seats'), String(t.guests.length));
    // 「小時」是遊戲內一小時＝現實 1 分鐘
    const whales = seated.filter(g => g.kind === 'whale').length;
    setText(q('rph'), playing ? Fmt.num(Game.rakeFor(t, seated.length, whales) * 60 / hs) : '0');
    setText(q('hph'), p9On() ? (Math.round(hs * 10) / 10).toFixed(1) : playing ? String(Math.round(60 / hs)) : '0');

    // 牌桌等級（P13g：不超過這級盲注的上限）
    sh.querySelectorAll('.mode').forEach(b => b.classList.toggle('on', String(buyMode) === b.dataset.v));
    levelRow(sh, q, t, buyMode, 'level');

    // 荷官
    const D = CONFIG.upgrades.dealer;
    if (p9On()) P9UI.dealerRowState(t, sheetTable, q, btnState);
    else if (q('dlBtn')) {
      setText(q('dlLv'), 'Lv.' + t.dealerLv);
      if (t.dealerLv >= D.max) { setHTML(q('dlEf'), `每手 ${hs.toFixed(1)} 秒（最快）`); btnState(q('dlBtn'), { disabledText: '已滿級' }); }
      else {
        setHTML(q('dlEf'), `每手 ${hs.toFixed(1)} 秒 → <b>${(hs * D.handTimeMult).toFixed(1)} 秒</b>`);
        btnState(q('dlBtn'), { cost: Game.dealerCost(t) });
      }
    }
    // 桌邊服務
    const V = CONFIG.upgrades.service;
    const pct = lv => Math.round((p9On() ? CONFIG_P5.seat.stayBonusPerLv : V.stayBonus) * lv * 100);
    seatRow(q, t, 'service', p9On() ? '客人多坐一會：停留' : '停留、耐心', pct);   // P9 座椅舒適：只加停留（企劃 23-5）
    // 盲注（P13g 門檻）
    blindRow(q, t, { level: 'level', service: 'service' }, (nx, tier) => nx.name + (nx.minPlayers > tier.minPlayers ? `・要 ${nx.minPlayers} 人才開桌` : ''));
    setText(q('note'), playing ? '' : `湊滿 ${tier.minPlayers} 位客人才會開桌。客人等太久會離開。`);
  }

  function onSheetClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') { closeSheet(); return; }
    // P13g：點「還差」標籤 → 捲到那一列並閃；點「已到這級上限」→ 捲到升盲那格並閃（娛樂桌、高額桌沒有升盲 → 跳說明）
    if (act === 'needGo') { flashRow($("#sheet"), `[data-row="${b.dataset.row}"]:not(.need)`); return; }
    if (act === 'capGo') { if (!flashRow($('#sheet'), '.blind')) UI.toast(b.dataset.msg || '先升盲注，上限才會提高'); return; }
    if (act === 'callCat') { const m = P4.callCat(); if (m) toast(m); renderSheet(); return; }   // 企劃 18 第 172-3 節：去找牠
    if (typeof CatUI !== 'undefined' && CatUI.onAct(act, b)) return;   // 店貓頁：打開、改名、換班
    if (act === 'avatar' && typeof AvatarUI !== 'undefined') { AvatarUI.open('club'); return; }   // P11a 化身編輯器
    if (typeof FbUI !== 'undefined' && FbUI.onAct(act, b)) return;   // T6 回報問題、GM 來信
    if (typeof MusicUI !== 'undefined' && MusicUI.onAct(act, b)) return;   // M3 背景音樂（選曲、開關）
    if (typeof P4UI !== 'undefined' && P4UI.onSheetAct(act, b)) return;
    if (typeof SocialUI !== 'undefined' && SocialUI.onAct(act, b)) return;   // P7 改名、排行榜、加好友、參觀
    if (typeof RaidUI !== 'undefined') { const r = RaidUI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P12 防守
    if (act === 'casino') { openSheetKind('casino', b.dataset.casino); return; }
    if (p9On()) { const r = P9UI.onAct(act, b, sheetKind === 'casino' ? sheetTable : null); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P9 人力市場、改名、經理
    if (typeof P8UI !== 'undefined') { const r = P8UI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P8 彩池、餐飲
    if (typeof LeftUI !== 'undefined') { const r = LeftUI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P13a 咖啡櫃、沙發
    if (sheetKind === 'casino') { const r = CasinoUI.onAct(act, b, sheetTable); if (r === 'render') { renderSheet(); checkHints(); } if (r) return; }
    if (act === 'news') { showNews(true); return; }
    if (act === 'mode') { buyMode = b.dataset.v === 'max' ? 'max' : Number(b.dataset.v); renderSheet(); return; }
    // 帳號區按鈕
    if (act === 'bind') { Sync.bindGoogle(); return; }
    if (act === 'switch') { Sync.switchAccount(); return; }
    if (act === 'signout') { Sync.signOut(); return; }
    if (act === 'delete') { Sync.deleteAccount(); return; }
    const t = st().tables[sheetTable];
    if (!t) return;
    let ok = false;
    if (act === 'level') ok = Game.buyTableLevels(t, Number(b.dataset.n || 1));
    if (act === 'dealer') ok = Game.buyDealer(t);
    if (act === 'service') ok = Game.buyService(t);
    if (act === 'tier') { if (Game.tierUpState(t).reason === 'need') { st().flags.gateTapped = true; Game.save(); } ok = Game.buyTierUp(t); }
    if (ok) { Game.save(); renderSheet(); checkHints(); }
  }

  // ---- 活動分頁（鎖住，顯示解鎖條件）----
  function buildEventsSheet() {
    const open = Game.eventsTeaser();
    const p4 = Game.p4On();
    const cond = open ? '即將開放（下一個版本）' : p4 ? `名氣「${CONFIG_P4.fameTiers[2].name}」後預告` : `擁有第 ${CONFIG.unlocks.eventsTeaserAtTables} 張桌後預告`;
    const items = [
      ['早到獎勵', '冷門時段來的客人有小禮物，補傍晚的冷清。'],
      ['大獎抽獎', '客人買入越多抽獎券越多，衝高人潮。'],
      ['九宮格集點', '常來的客人集點，留住老面孔。'],
    ];
    return `
      <div class="grab"></div>
      <div class="sheet-head">
        <div class="hic"><canvas class="pxicon" data-icon="lock" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div><h2>活動</h2><div class="sub">${CONFIG.hints.eventsLocked}</div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <p class="sheet-p">${open ? '開幕熱潮過了，' + heatWord() + '會慢慢下降。之後可以辦活動把客人找回來！' : '俱樂部再大一點，就能辦活動吸引客人。'}</p>
      <div class="ups">${items.map(([n, d]) => `
        <div class="up px locked-row">
          <div class="ic px"><canvas data-icon="lock" width="14" height="14" style="width:28px;height:28px"></canvas></div>
          <div class="up-mid"><div class="nm">${n}</div><div class="ef">${d}</div></div>
          <span class="lock-cond">${cond}</span>
        </div>`).join('')}</div>`;
  }

  // ---- 俱樂部分頁：統計＋帳號＋鎖住的區域 ----
  // 結構固定（按鈕不會一直被重建，點擊才不會掉），只更新裡面會變的區塊
  function buildClubSheet() {
    return `
      <div class="grab"></div>
      <div class="sheet-head">
        ${typeof AvatarUI !== 'undefined' && Avatar.on() ? AvatarUI.headHtml() : '<div class="hic"><canvas class="pxicon" data-icon="club" width="14" height="14" style="width:28px;height:28px"></canvas></div>'}
        <div class="cn-wrap">${typeof SocialUI !== 'undefined' ? SocialUI.clubHeadHtml() : '<h2>俱樂部</h2>'}<div class="sub" data-k="age"></div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <div class="cn-hint" data-k="cnHint"></div>
      <div class="cn-hint av-hint" data-k="avHint"></div>
      <div class="brk num px" data-k="stats"></div>
      <div class="ups" data-k="p4rows"></div>
      ${newsList().length ? `<div class="ups news-row"><button class="up px p4row" data-act="news"><div class="ic px"><canvas data-icon="env" width="14" height="11" style="width:28px;height:22px"></canvas></div>
        <div class="up-mid"><div class="nm">更新公告</div><div class="ef">最新：${esc(newsList()[0].title)}</div></div><span class="go">›</span></button></div>` : ''}
      <div class="ups fb-rows" data-k="fbRows"></div>
      ${typeof MusicUI !== 'undefined' ? MusicUI.clubHtml() : ''}
      <div class="ups">
        <div data-k="p9rows" style="display:contents"></div>
        <div data-k="raidRow" style="display:contents"></div>
        <div data-k="p8rows" style="display:contents"></div>
        <div data-k="casRows" style="display:contents"></div>
        <div class="up px locked-row"><div class="ic px"><canvas data-icon="lock" width="14" height="14" style="width:28px;height:28px"></canvas></div>
          <div class="up-mid"><div class="nm">錦標賽區</div><div class="ef">更多撲克玩法</div></div><span class="lock-cond" data-k="lockT">即將開放</span></div>
      </div>
      <!-- 帳號區放最下面：面板一打開時它在下緣（蓋在分頁列上的位置），避免想點分頁卻按到帳號按鈕 -->
      <div class="acct px" data-k="acct"></div>`;
  }
  function p4ClubRows() {
    if (!Game.p4On()) return '';
    const s = st(), lv = s.fameTierLv, n = Game.codexGotCount();
    const row = (act, icon, nm, ef) => `<button class="up px p4row" data-act="${act}"><div class="ic px">${icon}</div>
      <div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div><span class="go">›</span></button>`;
    let html = row('fame', `<canvas data-badge="${lv - 1}" width="12" height="12" style="width:28px;height:28px;image-rendering:pixelated"></canvas>`,
      '名氣段位・Lv.' + lv + ' ' + P4.tierInfo(lv).name, '看每一段解鎖什麼、大底池紀錄');
    // 圖鑑按鈕：第一位客人被收錄後才出現（企劃 16-1）
    if (s.flags.firstCollect || n > 0) html += row('codex', '<canvas data-icon="club" width="14" height="14" style="width:28px;height:28px"></canvas>',
      '客人圖鑑・收錄 ' + n + ' / ' + CONFIG_P4.guests.types.length, '抽水永久 +' + (Game.codexRakeBonus() * 100).toFixed(1) + '%');
    // 店貓（企劃 18 第 157-2 節）：收編後＝名字、上班中／休息中，點了打開店貓頁（js/catui.js）
    if (typeof CatUI !== 'undefined') html += CatUI.clubRow();
    // 企劃 18 第 172-3 節：店貓「去找牠」（事件解鎖後、還沒收編才顯示）
    const cr = P4.catRow ? P4.catRow() : null;
    if (cr) {
      const ic = '<div class="ic px"><canvas data-icon="env" width="14" height="11" style="width:28px;height:22px"></canvas></div>';
      const mid = `<div class="up-mid"><div class="nm">店貓</div><div class="ef">${esc(cr.text)}</div></div>`;
      html += cr.btn ? `<button class="up px p4row" data-act="callCat">${ic}${mid}<span class="lock-cond ok-cond">去找牠</span></button>`
        : `<div class="up px">${ic}${mid}</div>`;
    }
    return html;
  }
  // ---- P6 俱樂部分頁：娛樂桌區、百家樂的開放條件與進度（美術規範 12-2）----
  function casinoClubRows() {
    const s = st();
    const icon = n => `<canvas data-icon="${n}" width="14" height="14" style="width:28px;height:28px"></canvas>`;
    const pips = (have, need) => { let h = '<span class="pips">'; for (let i = 0; i < need; i++) h += `<u class="${i < have ? 'on' : ''}"></u>`; return h + '</span>'; };
    const lockRow = (nm, ef, cond, sub) => `<div class="up px locked-row"><div class="ic px">${icon('lock')}</div>
      <div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div><div class="cond-col"><span class="lock-cond">${cond}</span>${sub || ''}</div></div>`;
    const openRow = (k, nm, ef, state) => `<button class="up px p4row" data-act="casino" data-casino="${k}"><div class="ic px">${icon(k)}</div>
      <div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div><span class="lock-cond ok-cond">${state}</span></button>`;
    const on = typeof Casino !== 'undefined' && Casino.on();
    const need = on ? Casino.areaNeed() : CONFIG.unlocks.casinoAtTables;
    const have = Math.min(s.tables.length, need);
    if (!on || !Casino.areaOpen()) {
      return lockRow('娛樂桌區', '21 點、百家樂（客人玩，你當店家）', `擁有 ${need} 張撲克桌開放`, `<div class="cond-sub num">現在 ${have}/${need} ${pips(have, need)}</div>`);
    }
    const bjOpen = Casino.isOpen('bj');
    let html = openRow('bj', '娛樂桌區・21 點桌', bjOpen ? '客人和荷官對賭，店當莊家' : '已開放，在地圖上方開 21 點桌', bjOpen ? '營業中' : '已開放・可開桌');
    if (Casino.isOpen('bac')) html += openRow('bac', '百家樂桌', '全桌看同一手牌，起伏比 21 點大', '營業中');
    else if (Casino.bacUnlocked()) html += openRow('bac', '百家樂桌', '已開放，在地圖上方開百家樂桌', '已開放・可開桌');
    else if (Casino.bacByFame()) {
      const lv = CONFIG_CASINO.unlock.baccaratFameLv, cur = Math.min(s.fameTierLv, lv);
      html += lockRow('百家樂桌', '全桌看同一手牌，大戶最愛', `名氣段位 ${lv} 開放`, `<div class="cond-sub num">現在 Lv.${cur}/${lv} ${pips(cur, lv)}</div>`);
    } else {
      const n = CONFIG_CASINO.unlock.baccaratFallbackTables, cur = Math.min(s.tables.length, n);
      html += lockRow('百家樂桌', '全桌看同一手牌，大戶最愛', `擁有 ${n} 張撲克桌開放`, `<div class="cond-sub num">現在 ${cur}/${n}</div>`);
    }
    // P13b 三公、妞妞（左欄娛樂段）：開了才列；可以開的寫「已開放・可開桌」
    [['sg', '三公桌', '一莊三閒，三張都是公最大'], ['nn', '妞妞桌', '五張牌湊牛，大戶最愛翻倍']].forEach(([k, nm, ef]) => {
      if (Casino.isOpen(k)) html += openRow(k, nm, ef, '營業中');
      else if (Casino.canOpen(k)) html += openRow(k, nm, '已開放，往左滑到左欄娛樂段開桌', '已開放・可開桌');
    });
    // P13g（企劃 96-5 第 5 步）：VIP 高額廳兩張高額桌（一期蓋好後才列）；段位 6 前寫開放條件
    if (typeof HiCasino !== 'undefined' && HiCasino.on() && typeof Left !== 'undefined' && Left.phase() >= 1) {
      const nf = HiCasino.needFame();
      if (Game.p4On() && s.fameTierLv < nf && !HiCasino.list().length) {
        const cur = Math.min(s.fameTierLv, nf);
        html += lockRow('VIP 高額廳', '高額 21 點・高額百家樂（只有大戶）', `名氣段位 ${nf} 開張`, `<div class="cond-sub num">現在 Lv.${cur}/${nf} ${pips(cur, nf)}</div>`);
      } else ['hbj', 'hbac'].forEach(k => {
        const nm = HiCasino.cfgOf(k).name;
        if (HiCasino.isOpen(k)) html += openRow(k, nm, '只有大戶，下注大、輸贏也大', '營業中');
        else if (HiCasino.canOpen(k)) html += openRow(k, nm, '已開放，在主店娛樂區下排開桌', '已開放・可開桌');
        else html += lockRow(nm, '只有大戶，下注大、輸贏也大', `一般${k === 'hbj' ? ' 21 點' : '百家樂'}桌下注上限 Lv${HiCasino.needLv(k)}`, `<div class="cond-sub num">現在 ${HiCasino.normalLv(k) ? 'Lv' + HiCasino.normalLv(k) : '還沒開'}</div>`);
      });
    }
    return html;
  }
  // 美術規範 11-1：P4 起「人氣」改叫「熱度」
  const heatWord = () => Game.p4On() ? '熱度' : '人氣';
  function clubStatsHtml() {
    const s = st();
    const fl = Game.fameLevel();
    const nextHands = fl < CONFIG.fame.maxLevel ? Math.pow(fl + 1, 2) * CONFIG.fame.handsPerLevelSq : null;
    const slotsOn = Game.timeSlotsUnlocked();
    const line = (k, v) => `<div><span>${k}</span><span class="num">${v}</span></div>`;
    return line('桌子', s.tables.length + ' / ' + CONFIG.table.maxTables) +
      line('累計收入', Fmt.num(s.lifetimeEarned)) +
      line('總手數', Fmt.num(s.totalHands)) +
      (Game.p4On() ? line('名氣段位', 'Lv.' + s.fameTierLv + ' ' + P4.tierInfo(s.fameTierLv).name) : '') +
      line('口碑', '來客 ×' + Game.fameMult().toFixed(2)) +
      (nextHands ? line('口碑下次提升', '累計 ' + Fmt.num(nextHands) + ' 手（來客 +5%）') : '') +
      (Game.heatVisible() ? line(heatWord(), Math.floor(s.heat) + '（保底 ' + CONFIG.heat.floor + '）') : line(heatWord(), '開幕熱潮中')) +
      line('今日因客滿流失', s.lostToFull + ' 人') +
      // P6（企劃 32-3）：娛樂桌開張後，用期望值算佔收入多少（不會是負的）
      (typeof Casino !== 'undefined' && Casino.anyOpen() ? line('收入來源（開張後）', '抽水 ' + Math.round((1 - Casino.share()) * 100) + '%｜娛樂桌 ' + Math.round(Casino.share() * 100) + '%') : '') +
      // P8（企劃 22-4）：蓋了吧台後顯示「抽水 X%｜餐飲 Y%」（最近 10 分鐘）
      (typeof Food !== 'undefined' && Food.built('bar') ? line('收入比例', '抽水 ' + (100 - Math.round(Food.ratio() * 100)) + '%｜餐飲 ' + Math.round(Food.ratio() * 100) + '%') : '') +
      line('營業時段', slotsOn ? Game.slotAt().name + '（來客 ×' + Game.slotAt().mult + '）' : '擁有第 ' + CONFIG.timeSlots.unlockAtTables + ' 張桌開放');
  }
  // 帳號區：狀態＋綁定／登入其他帳號／登出／刪除帳號
  function acctHtml() {
    const a = Sync.status();
    let state, sync;
    if (!a.uid) state = a.offline ? '尚未連線（沒有網路），進度先存在這台裝置' : '連線中…';
    else if (a.anon) state = '訪客（進度只綁在這台裝置）';
    else state = '已綁定 Google：' + a.email;
    if (!a.uid || a.offline || a.error) sync = a.offline ? '離線中，恢復連線後會自動同步' : (a.error ? '同步失敗，稍後自動重試' : '');
    else if (a.lastCloudSave) sync = '已同步雲端（' + Fmt.clock(new Date(a.lastCloudSave).getHours() * 60 + new Date(a.lastCloudSave).getMinutes()) + '）';
    else sync = a.reconciled ? '' : '正在比對雲端進度…';
    const btns = [];
    if (a.uid && a.anon) btns.push('<button class="btn btn-felt px acct-main" data-act="bind">綁定 Google</button>');   // 不花錢：綠色（金色只給花錢的按鈕）
    btns.push(`<button class="btn btn-ghost px" data-act="switch"${a.uid ? '' : ' disabled'}>登入其他帳號</button>`);
    btns.push(`<button class="btn btn-ghost px" data-act="signout"${a.uid ? '' : ' disabled'}>登出</button>`);
    btns.push(`<button class="btn btn-ghost px danger" data-act="delete"${a.uid ? '' : ' disabled'}>刪除帳號</button>`);
    return `<div class="acct-h">帳號${a.mode === 'mock' ? '<span class="mock">模擬後端</span>' : ''}</div>
      <div class="acct-s">${state}</div>${sync ? `<div class="acct-sync">${sync}</div>` : ''}
      ${typeof AvatarUI !== 'undefined' && Avatar.on() ? AvatarUI.acctHtml(typeof SocialUI !== 'undefined' ? SocialUI.acctIdLine() : '') : typeof SocialUI !== 'undefined' ? SocialUI.acctIdLine() : ''}
      ${a.anon && a.uid ? '<div class="acct-tip">綁定 Google 帳號，換手機也能接著玩。</div>' : ''}
      ${a.anon && a.uid && typeof FriendVisit !== 'undefined' && FriendVisit.on() ? `<div class="acct-tip fv-tip">${CONFIG_SOCIAL.hints.noBind}</div>` : ''}
      <div class="acct-btns">${btns.join('')}</div>
      <div class="acct-tip privacy" data-k="privacy">隱私說明：雲端只存你的遊戲進度，不存 Email。為了幫你找回進度，我們會保留最近的存檔備份，管理員處理問題時可以看。</div>`;
  }

  // ================= 點小人：顯示買入 =================
  let guestTip = null;
  function showGuestInfo(h) {
    if (guestTip) guestTip.remove();
    const tip = document.createElement('div');
    // 路人（企劃 13 第 98-5 節，美術規範 20-4 B 方案）：灰色小牌寫身分＋買入，第二行一句台詞（每次打開重抽）
    // 圖鑑客人：金色名字＋買入，不加台詞；大戶：金底「大戶」小牌＋名字
    const ty = h.g.typeId && Game.p4On() && typeof P4 !== 'undefined' ? P4.typeOf(h.g.typeId) : null;
    const buy = `買入 <span class="num">${Fmt.num(h.g.buyIn)}</span>`;
    let two = false;
    if (ty && ty.anon && typeof Npc !== 'undefined') {   // 無名大戶：金底「大戶」＋買入＋一句台詞，沒有名字
      tip.className = 'tag guest-tip npctip'; two = true;
      tip.innerHTML = `<div class="l1"><span class="who big">大戶</span>${buy}</div><div class="nsay">${esc(Npc.line(h.g))}</div>`;
    } else if (ty && ty.walker && typeof Npc !== 'undefined') {
      tip.className = 'tag guest-tip npctip'; two = true;
      tip.innerHTML = `<div class="l1"><span class="who">${esc(ty.name)}</span>${buy}</div><div class="nsay">${esc(Npc.line(h.g))}</div>`;
    } else if (h.g.kind === 'whale') {
      tip.className = 'tag guest-tip npctip';
      tip.innerHTML = `<div class="l1"><span class="who big">大戶</span>${ty ? `<span class="nmx">${esc(ty.name)}</span>` : ''}${buy}</div>`;
    } else if (ty) {
      tip.className = 'tag guest-tip named';
      tip.innerHTML = `<span class="nmx">${esc(ty.name)}</span>・${buy}`;
    } else {
      tip.className = 'tag guest-tip';
      tip.innerHTML = `散客・${buy}`;
    }
    tip.style.left = ((h.x + 6) * Scene.scale) + 'px';
    tip.style.top = ((h.y - 14) * Scene.scale - (two ? 17 : 0)) + 'px';
    $('#mapLayer').appendChild(tip);
    guestTip = tip;
    setTimeout(() => { if (guestTip === tip) { tip.remove(); guestTip = null; } }, CONFIG.proto.guestInfoSec * 1000);
  }

  // ================= 離線收益彈窗 =================
  function showOffline(r) {
    const s = st();
    s.seenHints.includes('offline') || s.seenHints.push('offline');
    const lines = [];
    lines.push(`<div><span>共發了</span><span>${Fmt.num(r.hands)} 手牌</span></div>`);
    if (Game.heatVisible()) lines.push(`<div><span>${heatWord()}</span><span>${Math.floor(r.heatFrom)} → ${Math.floor(r.heatTo)}</span></div>`);
    r.perTable.forEach(p => lines.push(`<div><span>${p.name}${p.avgN < p.min ? '<span class="w">常常湊不齊人</span>' : ''}</span><span class="gold">+${Fmt.num(p.income)}</span></div>`));
    if (r.casino > 0) lines.push(`<div><span>娛樂桌<span class="w2">（離線照平均計算）</span></span><span class="gold">+${Fmt.num(r.casino)}</span></div>`);
    if (typeof P8UI !== 'undefined') { lines.push(...P8UI.offlineLines(r)); P8UI.setOffline(r); }   // P8 餐飲、離線開出的彩池
    $('#modal').classList.remove('mgl');   // 共用的 #modal：經理處理紀錄的版面不要留著
    $('#modal').innerHTML = `
      <div class="ribbon px">歡迎回來，老闆！</div>
      <canvas class="modal-pic" id="cashPic" width="60" height="28"></canvas>
      <div class="away">你離開了 <b class="num">${Fmt.duration(r.awaySec)}</b></div>
      ${r.capped ? `<div class="note">離線收益最多計算 ${CONFIG.offline.maxHours} 小時</div>` : ''}
      <div class="big num">${coinIcon()}+${Fmt.num(r.income)}<span class="unit">金幣</span></div>
      ${r.heatTo < 80 && Game.heatVisible() ? '<div class="note warn">客人變少了……活動系統即將開放</div>' : ''}
      <div class="brk num px">${lines.join('')}</div>
      <button class="btn btn-gold px" data-act="collect">收下</button>`;
    paintIcons($('#modal'));
    drawCashPic($('#cashPic'));
    $('#modalScrim').classList.remove('hidden');
    $('#modal').classList.remove('hidden');
    closeHint(false);
  }
  function hideOffline() {
    $('#modalScrim').classList.add('hidden');
    $('#modal').classList.add('hidden');
    Game.save();
    if (typeof MgrUI !== 'undefined') MgrUI.afterWelcome();   // 企劃 15 第 118-2 節：歡迎回來 → 經理處理紀錄 → 每日方針 → 更新公告
  }
  const modalOpen = () => !$('#modal').classList.contains('hidden') || (typeof P10UI !== 'undefined' && P10UI.policyOpen) || (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen);   // P10a 每日方針視窗、P11a 化身編輯器也算

  // ================= 更新公告（資料在 js/changelog.js）=================
  // 最新一則沒看過 → 開遊戲時跳一次（排在離線收益、雲端存檔選擇之後，不同時疊）；新玩家第一次開直接記成已看過
  // 「看過哪一則」只存在這台裝置的 localStorage（不進雲端存檔）
  const NEWS_KEY = 'pokerclub_news_seen';
  const newsList = () => (typeof CHANGELOG !== 'undefined' && Array.isArray(CHANGELOG)) ? CHANGELOG : [];
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function newsSeen() { try { return localStorage.getItem(NEWS_KEY); } catch (e) { return null; } }
  function markNewsSeen() {
    const n = newsList()[0];
    if (!n) return;
    try { localStorage.setItem(NEWS_KEY, n.id); } catch (e) { /* 忽略 */ }
  }
  const newsOpen = () => modalOpen() && !!$('#modal').querySelector('[data-act="newsOk"]');
  // all：俱樂部分頁點進來，看歷次公告（最新在上）；否則只顯示最新一則
  function showNews(all) {
    const list = all ? newsList() : newsList().slice(0, 1);
    if (!list.length) return;
    const items = list.map(n => `<div class="nw"><div class="nw-t"><span>${esc(n.title)}</span><small class="num">${esc(n.date || '')}</small></div>
      <ul>${(n.items || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('');
    $('#modal').classList.remove('mgl');
    $('#modal').innerHTML = `
      <div class="ribbon px">${all ? '更新公告' : '遊戲更新了！'}</div>
      <div class="brk news px">${items}</div>
      <button class="btn btn-gold px" data-act="newsOk">知道了</button>`;
    $('#modalScrim').classList.remove('hidden');
    $('#modal').classList.remove('hidden');
    $('#modal').querySelector('.news').scrollTop = 0;
    closeHint(false);
  }
  function hideNews() {
    markNewsSeen();          // 按「知道了」才算看過（被別的彈窗蓋掉的話，之後還會再出）
    $('#modalScrim').classList.add('hidden');
    $('#modal').classList.add('hidden');
  }
  const bootAt = performance.now();
  function checkNews() {
    const n = newsList()[0];
    if (!n || newsSeen() === n.id) return;
    if (modalOpen() || !$('#bindCard').classList.contains('hidden')) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;    // 升段慶祝、事件卡開著時先等
    // 等雲端比對、上傳完，用伺服器時間結算過離線收益（該跳的彈窗那時都已經跳了）；沒網路就等 5 秒、最多等 30 秒後直接出
    const a = Sync.status(), wait = performance.now() - bootAt;
    if (!a.settled && !(a.offline && wait > 5000) && wait < 30000) return;
    showNews(false);
  }

  // ================= 進度衝突：本機與雲端各有一份，讓玩家選 =================
  // L、R：{coins, tables, fame, when}；rec：建議的那份（'local'／'cloud'）。回傳 Promise<'local'|'cloud'>
  function showConflict(L, R, rec, note) {
    return new Promise(resolve => {
      const when = t => {
        if (!t) return '—';
        const d = new Date(t);
        return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + Fmt.clock(d.getHours() * 60 + d.getMinutes());
      };
      // 桌子清單：這份有、另一份沒有的用金色標出來
      const esc1 = v => String(v).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
      const tags = (a, b) => a.length ? a.map(n => `<i${b.includes(n) ? '' : ' class="only"'}>${esc1(n)}</i>`).join('、') : '沒有';
      const list = (label, x, y, k) => x[k].length || y[k].length || k === 'casino' ? `<div class="pick-l ls"><span>${label}</span><b>${tags(x[k], y[k])}</b></div>` : '';
      const card = (key, title, x, y) => `
        <button class="pick px ${rec === key ? 'rec' : ''}" data-pick="${key}">
          <div class="pick-t">${title}${rec === key ? '<span class="rec-tag">建議</span>' : ''}</div>
          <div class="pick-l"><span>金幣</span><b class="num">${Fmt.num(x.coins)}</b></div>
          <div class="pick-l"><span>累計收入</span><b class="num">${Fmt.num(x.life)}</b></div>
          <div class="pick-l"><span>撲克桌</span><b class="num${x.tables > y.tables ? ' only' : ''}">${x.tables} 張</b></div>
          ${list('娛樂桌', x.names, y.names, 'casino')}${list('特殊桌', x.names, y.names, 'special')}${list('擴建', x.names, y.names, 'build')}
          <div class="pick-l"><span>${x.tier ? '名氣' : '口碑'}</span><b class="num">${x.tier || '×' + (x.fameMult || 1).toFixed(2)}</b></div>
          <div class="pick-l"><span>最後遊玩</span><b class="num">${when(x.when)}</b></div>
        </button>`;
      $('#modal').innerHTML = `
        <div class="ribbon px">找到兩份進度</div>
        <div class="away">這台裝置和雲端上的進度不一樣，要留哪一份？<br><small>沒選的那份會被蓋掉。</small></div>
        ${note ? `<div class="note warn">${note}</div>` : ''}
        <div class="picks">${card('local', '這台裝置', L, R)}${card('cloud', '雲端（帳號）', R, L)}</div>`;
      $('#modalScrim').classList.remove('hidden');
      $('#modal').classList.remove('hidden');
      closeHint(false);
      const onClick = e => {
        const b = e.target.closest('[data-pick]');
        if (!b) return;
        $('#modal').removeEventListener('click', onClick);
        $('#modalScrim').classList.add('hidden');
        $('#modal').classList.add('hidden');
        resolve(b.dataset.pick);
      };
      $('#modal').addEventListener('click', onClick);
    });
  }

  // ================= 詢問彈窗（像素風，取代瀏覽器的 confirm）=================
  // o：{title, text, err, okText, cancelText, onOk, onCancel}
  // onOk 會在玩家點按鈕的「當下」同步呼叫：要開 Google 登入彈窗的動作一定要放在這裡直接做，瀏覽器才不會擋
  function showAsk(o) {
    $('#modal').innerHTML = `
      <div class="ribbon px">${o.title}</div>
      <div class="away">${o.text}</div>
      ${o.err ? `<div class="note warn">${o.err}</div>` : ''}
      <div class="ask-btns">
        <button class="btn btn-gold px" data-ask="ok">${o.okText || '確定'}</button>
        <button class="btn btn-ghost px" data-ask="cancel">${o.cancelText || '取消'}</button>
      </div>`;
    $('#modalScrim').classList.remove('hidden');
    $('#modal').classList.remove('hidden');
    closeHint(false);
    const onClick = e => {
      const b = e.target.closest('[data-ask]');
      if (!b) return;
      $('#modal').removeEventListener('click', onClick);
      $('#modalScrim').classList.add('hidden');
      $('#modal').classList.add('hidden');
      if (b.dataset.ask === 'ok') { if (o.onOk) o.onOk(); } else if (o.onCancel) o.onCancel();
    };
    $('#modal').addEventListener('click', onClick);
  }

  // ================= 綁定提示（有進度後出現一次，可關閉）=================
  function checkBindPrompt() {
    const s = st();
    const card = $('#bindCard');
    if (!card.classList.contains('hidden')) return;
    if (s.seenHints.includes('bindPrompt') || hintNow || modalOpen() || sheetKind) return;
    const a = Sync.status();
    if (!a.uid || !a.anon || !a.reconciled) return;
    const A = CONFIG.account;
    const play = s.playSec || 0;
    if (!((s.tables.length >= A.bindPromptTables && play >= A.bindPromptMinPlayMin * 60) || play >= A.bindPromptPlayMin * 60)) return;
    card.classList.remove('hidden');
  }
  function closeBindCard(bind) {
    $('#bindCard').classList.add('hidden');
    if (!st().seenHints.includes('bindPrompt')) st().seenHints.push('bindPrompt');
    Game.save();
    if (bind) Sync.bindGoogle();
  }
  function drawCashPic(cv) {
    const c = cv.getContext('2d'), OUT = Px.OUT;
    const stack = (x, n, col, hi) => { for (let i = 0; i < n; i++) { const y = 24 - i * 3; c.fillStyle = OUT; c.fillRect(x - 1, y - 1, 14, 5); c.fillStyle = col; c.fillRect(x, y, 12, 3); c.fillStyle = hi; c.fillRect(x, y, 12, 1); c.fillStyle = '#FFF1D6'; c.fillRect(x + 2, y + 1, 2, 1); c.fillRect(x + 8, y + 1, 2, 1); } };
    stack(4, 5, '#D9483A', '#F08A7A'); stack(18, 7, '#3D7BE0', '#7FB0FF'); stack(32, 4, '#4CAF50', '#8FE08A');
    const coin = (x, y) => { c.fillStyle = OUT; c.fillRect(x + 1, y, 7, 9); c.fillRect(x, y + 1, 9, 7); c.fillStyle = '#FFC23D'; c.fillRect(x + 1, y + 1, 7, 7); c.fillStyle = '#FFE08A'; c.fillRect(x + 2, y + 2, 2, 3); c.fillStyle = '#D98A1E'; c.fillRect(x + 5, y + 3, 1, 4); };
    coin(47, 18); coin(50, 10); coin(44, 8);
  }

  // ================= 新手提示（一次只教一件事）=================
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
  const firstTableWhere = f => Math.max(0, st().tables.findIndex(f));
  const HINTS = [
    { id: 'start', when: () => true, text: () => CONFIG.hints.start, target: () => ({ map: Scene.tablePoint(0) }) },
    { id: 'firstRake', when: () => st().flags.firstRake, text: () => CONFIG.hints.firstRake, target: () => ({ map: Scene.tablePoint(0) }) },
    { id: 'dealer', when: () => Game.dealerVisible(), text: () => p9On() ? dealerHintText() : CONFIG.hints.dealer, target: () => ({ el: '[data-row="dealer"]', map: Scene.tablePoint(firstTableWhere(t => t.tableLevel >= CONFIG.unlocks.dealerAtTableLevel)) }) },
    { id: 'milestone', when: () => st().tables.some(t => t.tableLevel >= 10), text: () => fill(CONFIG.hints.milestone, { lv: 10, next: 25 }), target: () => ({ map: Scene.tablePoint(firstTableWhere(t => t.tableLevel >= 10)) }) },
    { id: 'newTable', when: () => st().tables.length === 1 && (st().coins >= CONFIG.unlocks.newTableHintCoins || st().flags.firstFull), text: () => CONFIG.hints.newTable, target: () => ({ map: Scene.emptyPoint(), scrollEmpty: true }) },
    { id: 'service', when: () => Game.serviceVisible() && (p9On() || st().tables.some(t => t.serviceLv < Game.seatCap(t))),   // 非 P9：這級還不能升（座椅上限 0）時不跳，免得指向灰按鈕
       text: () => p9On() ? CONFIG_P5.hints.seat : CONFIG.hints.service, target: () => ({ el: '[data-row="service"]', map: Scene.tablePoint(0) }) },
    // P4：熱度提示只說前半句，後半句（活動即將開放）移到段位 3（企劃第 18 節）
    { id: 'heat', when: () => Game.heatVisible(), text: () => Game.p4On() ? CONFIG_P4.hints.heatOnly : CONFIG.hints.heat, target: () => ({ el: Game.p4On() ? '#p4Heat' : '#heatWrap' }) },
    // P13g 升盲門檻：第一次被擋（指著「還差」那排）、第一次升盲成功（指著升盲那格）
    { id: 'gateBlocked', html: true, when: () => Game.gateOn() && !!sheetKind && !!$('#sheet .blind.gated .need-row:not(.hidden)') && st().seenHints.includes('tierUp') && gateBlockedReady(), text: () => fill(CONFIG.hints.gateBlocked, { andSeat: Game.serviceVisible() ? `和<span class="need-ic">${seatName()}</span>` : '' }), target: () => ({ el: '#sheet .need-row:not(.hidden)' }) },
    { id: 'gateTierUp', when: () => Game.gateOn() && !!st().flags.gateTierUp && !!sheetKind && !!$('#sheet .blind'), text: () => fill(CONFIG.hints.gateTierUp, { andSeat: Game.serviceVisible() ? '和' + seatName() : '' }), target: () => ({ el: '#sheet .blind' }) },
    { id: 'tierUp', when: () => Game.tierUpVisible(), text: () => { const t = CONFIG.tiers[1]; return fill(CONFIG.hints.tierUp, { name: t.name, sb: t.sb, bb: t.bb }); }, target: () => ({ el: '[data-row="blind"]', map: Scene.tablePoint(0) }) },
    { id: 'fivePlayer', when: () => st().tables.some(t => Game.tierOf(t).minPlayers >= 5), text: () => CONFIG.hints.fivePlayer, target: () => ({ map: Scene.tablePoint(firstTableWhere(t => Game.tierOf(t).minPlayers >= 5)) }) },
    { id: 'timeSlots', when: () => Game.timeSlotsUnlocked(), text: () => CONFIG.hints.timeSlots, target: () => ({ el: '#clockBox' }) },
    // ---- P4 新提示（企劃第 18 節）----
    { id: 'bigPot', p4: true, when: () => st().flags.firstBigPot, text: () => CONFIG_P4.hints.bigPot, target: () => ({ bottom: true }) },
    { id: 'eventsUnlock', p4: true, when: () => !!st().events.pending && !$('#p4Env').classList.contains('hidden'), text: () => CONFIG_P4.hints.eventsUnlock, target: () => ({ el: '#p4Env' }) },
    { id: 'codexUnlock', p4: true, when: () => Game.codexGotCount() > 0, text: () => { const ty = CONFIG_P4.guests.types.find(t => P4.got(t.id)); return fill(CONFIG_P4.hints.codexUnlock, { guest: ty.name, n: P4.needOf(ty) }); }, target: () => ({ el: '.tab[data-tab="club"]' }) },
    { id: 'eventsTeaser', p4: true, when: () => st().fameTierLv >= 3, text: () => CONFIG_P4.hints.eventsTeaser, target: () => ({ el: '.tab[data-tab="events"]' }) },
    { id: 'tournamentTeaser', p4: true, when: () => st().fameTierLv >= 4, text: () => CONFIG_P4.hints.tournamentTeaser, target: () => ({ el: '#mapLayer .tag.locked.vert' }) },
    // P6：段位 5 的提示改成「百家樂桌開放」（企劃 28-3），指著地圖上的百家樂開桌按鈕
    { id: 'lateTeaser', p4: true, when: () => st().fameTierLv >= 5 && casinoReady(), text: () => casinoOn() ? CONFIG_CASINO.hints.tier5 : CONFIG_P4.hints.lateTeaser,
      target: () => (casinoOn() && Scene.OY() ? { map: Scene.casinoPoint('bac') } : { el: '#mapLayer .tag.locked:not(.vert)' }) },
    // ---- P6 娛樂桌（企劃 32-4）----
    { id: 'casinoOpen', when: () => casinoOn() && Casino.areaOpen() && casinoReady(), text: () => CONFIG_CASINO.hints.open, target: () => ({ bottom: true }) },
    { id: 'casinoBac', when: () => casinoOn() && Casino.isOpen('bac'), text: () => CONFIG_CASINO.hints.baccarat, target: () => ({ map: Scene.casinoPoint('bac') }) },
    { id: 'casinoSide', when: () => casinoOn() && ['bj', 'bac'].some(k => Casino.isOpen(k) && Casino.sideAvailable(k) && !Casino.T(k).side),   // 對子邊注提示只講 21 點、百家樂（三公、妞妞面板自己寫）
      text: () => CONFIG_CASINO.hints.sideBet, target: () => ({ el: '[data-row="cside"]', map: Scene.casinoPoint(['bj', 'bac'].find(k => Casino.isOpen(k) && Casino.sideAvailable(k)) || 'bj') }) },
    { id: 'casinoBigWin', when: () => casinoOn() && !!st().flags.casinoBigWin, text: () => CONFIG_CASINO.hints.bigWin, target: () => ({ el: '#sheet .pl', bottom: true }) },
    // 第一次 10 分鐘結算是負的：面板開著時放在資訊列下方（不蓋住選中的桌子）
    { id: 'casinoFirstLoss', when: () => casinoOn() && !!(st().casino && st().casino.lossDue), text: () => CONFIG_CASINO.hints.firstLoss, target: () => (sheetKind ? { el: '#sheet .pl', top: true } : { bottom: true }) },
    // ---- P8 壞牌彩池、餐飲（文字在 CONFIG_P5.hints）----
    // ---- P9 人力市場、場務經理（企劃 3 第 24 節）----
    { id: 'market', when: () => p9On() && Dealers.marketUnlocked() && st().tables.some((t, i) => !Dealers.atTable(i)) && !Dealers.list().some(d => d.at == null),
      text: () => CONFIG_P5.hints.market, target: () => ({ el: sheetKind === 'table' ? '#sheet [data-act="market"]' : sheetKind === 'club' ? '#sheet [data-act="market"]' : '.tab[data-tab="club"]' }) },
    { id: 'manager', p4: true, when: () => p9On() && Dealers.managerUnlocked() && !st().manager, text: () => CONFIG_P5.hints.manager,
      target: () => ({ el: sheetKind === 'club' ? '#sheet [data-row="manager"]' : '.tab[data-tab="club"]' }) },
    { id: 'bbj', when: () => p8jp() && Jackpot.unlocked() && Jackpot.running(), text: () => CONFIG_P5.hints.bbj, target: () => ({ el: '#bbjChip' }) },
    { id: 'bbjHit', when: () => p8jp() && st().bbj.hits > 0 && !st().bbj.hist.every(r => r.offline), text: () => CONFIG_P5.hints.bbjHit, target: () => ({ el: '#bbjChip' }) },
    { id: 'bbjOffline', when: () => p8jp() && st().bbj.hist.some(r => r.offline) && !modalOpen(), text: () => CONFIG_P5.hints.bbjOffline, target: () => ({ el: '#bbjChip' }) },
    { id: 'bar', when: () => p8food() && Food.barUnlocked() && !Food.built('bar'), text: () => CONFIG_P5.hints.bar, target: () => ({ el: sheetKind === 'club' ? '#sheet [data-act="food"]' : '.tab[data-tab="club"]' }) },
    { id: 'kitchen', when: () => p8food() && Food.kitchenUnlocked() && !Food.built('kitchen') && Scene.annexAnimDone(), text: () => CONFIG_P5.hints.kitchen, target: () => ({ map: Scene.annexPoint() }) },
    { id: 'lateNight', when: () => p8food() && Food.lateOn() && Scene.annexAnimDone(), text: () => CONFIG_P5.hints.lateNight, target: () => ({ map: Scene.annexPoint() }) },
    // ---- P12b 踢館：段位 3 第一次（企劃第 64 節）----
    { id: 'raidUnlock', when: () => typeof RaidGame !== 'undefined' && RaidGame.on() && st().fameTierLv >= CONFIG_RAID.unlockFameLv, text: () => CONFIG_RAID.text.unlock,
      target: () => ({ el: sheetKind === 'club' ? '#sheet [data-row="raid"]' : '.tab[data-tab="club"]' }) },
    // ---- P13a 左側擴建：開工、完工提示（js/left.js 排隊放出，舊存檔一則一則來，間隔 60 秒）----
    // P13b：一期完成後再依序跳三公、妞妞開放（leftSg、leftNn）
    // ---- P13d 高額桌：開放（各一次）、第一次大輸（企劃 93-9）----
    // P13g：原本兩則「高額 21 點／高額百家樂開放」合併成 VIP 高額廳開張那一則（剪綵演完後；企劃 96-5 第 4 步），指著能開的那張
    { id: 'hallOpen', html: true, when: () => hiOn() && !!st().hs && !!st().hs.hallHint && !(typeof Hall !== 'undefined' && Hall.busy) && Scene.hiRow() && !sheetKind,
      text: () => '<span class="vipb">VIP</span>' + esc(CONFIG_LEFT.highStakes.text.hallHint),
      target: () => ({ map: Scene.casinoPoint(HiCasino.canOpen('hbj') || !HiCasino.canOpen('hbac') ? 'hbj' : 'hbac') }) },
    { id: 'hiLoss', when: () => hiOn() && !!st().flags.hiBigLoss, text: () => CONFIG_LEFT.highStakes.text.firstLoss, target: () => (sheetKind ? { el: '#sheet .pl', top: true } : { bottom: true }) },
    // ---- P13e 花色貴客：第一次出現（企劃 95-7）、方塊先生今天額度用完 ----
    { id: 'suitIntro', suit: true, when: () => typeof Suits !== 'undefined' && Suits.on() && !!Suits.state && Suits.state.introHint, text: () => CONFIG_LEFT.suits.text.intro, target: () => ({ bottom: true }) },
    { id: 'diaCap', when: () => typeof Suits !== 'undefined' && Suits.on() && !!Suits.state && Suits.state.capHintDue, text: () => '♦ ' + CONFIG_LEFT.suits.text.diamondCap, target: () => ({ bottom: true }) },
    ...['leftP1', 'leftP1Done', 'leftSg', 'leftNn', 'leftP2', 'leftP2Done', 'leftPlo', 'leftSd', 'leftPlo2', 'leftSd2', 'leftSvip', 'leftPlo5', 'leftPlo6'].map(id => ({ id, when: () => typeof LeftUI !== 'undefined' && LeftUI.hintWhen(id), text: () => LeftUI.hintText(id), target: () => ({ bottom: true }) })),
  ];
  const casinoOn = () => typeof Casino !== 'undefined' && Casino.on();
  const hiOn = () => typeof HiCasino !== 'undefined' && HiCasino.on() && !!st();
  // P9：「荷官{name}越熟練…點{pron}升級」用 1 號桌（或第一張有正式荷官的桌）的荷官
  function dealerHintText() {
    const d = Dealers.list().find(x => typeof x.at === 'number') || Dealers.list()[0];
    return fill(CONFIG_P5.hints.dealerLv, { name: d ? Dealers.nameOf(d) : '', pron: d ? Dealers.pron(d) : '他' });
  }
  const p8jp = () => typeof Jackpot !== 'undefined' && Jackpot.on();
  const p8food = () => typeof Food !== 'undefined' && Food.on();
  const casinoReady = () => !casinoOn() || !Casino.areaOpen() || Scene.casinoAnimDone();   // 開張動畫播完才出提示
  // P13g：「第一次被擋」提示晚一點跳：點過灰色升盲鈕，或門檻差一點補齊（累計夠、錢有下一級升盲費一半）
  function gateBlockedReady() {
    if (st().flags.gateTapped) return true;
    return st().tables.some(t => { const ts = Game.tierUpState(t); return ts.reason === 'need' && st().lifetimeEarned >= ts.next.unlockLifetime && st().coins >= ts.next.upgradeCost * 0.5; });
  }
  const eligible = x => !st().seenHints.includes(x.id) && (!x.p4 || Game.p4On()) && x.when();
  let hintNow = null, hintWaitUntil = 0;
  function checkHints() {
    if (hintNow || modalOpen() || performance.now() < hintWaitUntil || !$('#bindCard').classList.contains('hidden')) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;   // 升段慶祝、事件卡、圖鑑詳細卡開著時不出提示
    if (typeof P8UI !== 'undefined' && P8UI.busy) return;   // P8 彩池開出、分配畫面開著時不出提示
    if (typeof Hall !== 'undefined' && Hall.busy) return;   // P13g 剪綵進行中不出提示
    if (typeof SocialUI !== 'undefined' && SocialUI.visiting) return;   // 參觀別人的店時不出自己的提示（會蓋在參觀畫面上）
    const s = st();
    const h = HINTS.find(eligible);
    if (!h) return;
    // 面板打開時，只出「指向面板裡按鈕」的提示；指向地圖的等面板關掉再出
    if (sheetKind) {
      const sel = h.target().el;
      if (!sel || !$('#sheet').querySelector(sel)) return;
    }
    // P13a：鏡頭停在左欄時，指向主店地圖的提示先不出，等玩家回到主店再出。
    // （以前會自動把鏡頭滑回主店，玩家正要點左欄的按鈕時畫面被拉走、點到地圖上別的東西 → 拿掉，鏡頭只由玩家自己動）
    if (!/^left/.test(h.id) && Scene.atLeft && Scene.atLeft()) { const t0 = h.target(); if (t0.map || t0.scrollEmpty) return; }
    hintNow = h;
    const el = $('#hint');
    if (h.html) el.querySelector('.hint-text').innerHTML = h.text();   // P13g：VIP 小牌、「還差」小框（文字都來自設定檔）
    else el.querySelector('.hint-text').textContent = h.text();
    // P13e 花色貴客的提示：多一排四個花色小牌（美術規範 18）
    el.classList.toggle('suit-hint', !!h.suit);
    let sg = el.querySelector('.sgs');
    if (h.suit && !sg) { sg = document.createElement('div'); sg.className = 'sgs'; sg.innerHTML = '<i class="spade">♠</i><i class="heart">♥</i><i class="diamond">♦</i><i class="club">♣</i>'; el.insertBefore(sg, el.firstChild); }
    if (!h.suit && sg) sg.remove();
    el.classList.remove('hidden');
    const tg = h.target();
    if (tg.scrollEmpty) Scene.scrollToEmptySlot();
    // （P13a：提示不再自動滑鏡頭）
    placeHint();
  }
  function placeHint() {
    if (!hintNow) return;
    const el = $('#hint');
    const app = $('#app').getBoundingClientRect();
    const tg = hintNow.target();
    const bw = Math.min(300, app.width - 24);
    el.style.width = bw + 'px';
    const h = el.offsetHeight;
    let px, py, below;
    const target = tg.el && document.querySelector(tg.el);
    if (tg.top) {
      // 資訊列下方（P6：面板開著時，不蓋住選中的娛樂桌與面板）
      px = app.left + app.width / 2; py = $('#map').getBoundingClientRect().top - 4; below = true;
    } else if (tg.bottom) {
      // 底部提示列（美術規範 9-6：大底池第一次的提示）
      const nav = $('.nav').getBoundingClientRect();
      px = app.left + app.width / 2; py = nav.top - 2; below = false;
    } else if (target && target.offsetParent !== null && !target.closest('.hidden')) {
      const r = target.getBoundingClientRect();
      px = r.left + r.width / 2;
      below = r.top + r.height / 2 < app.top + app.height / 2;
      py = below ? r.bottom : r.top;
    } else if (tg.map) {
      // 優先把泡泡放在目標「上方」（桌子上面是牆，蓋住也不擋東西）；
      // 上方放不下才放下方、指著桌子下緣。這樣不會蓋到下面的「開新桌」按鈕和下一桌標籤。
      const mapTop = $('#map').getBoundingClientRect().top;
      const top = Scene.toScreen(tg.map.x, tg.map.y);
      if (top.y - h - 12 >= mapTop - 8 || tg.map.y2 == null) {
        below = false; px = top.x; py = top.y;
      } else {
        const p = Scene.toScreen(tg.map.x, tg.map.y2);
        below = true; px = p.x; py = p.y;
      }
      py = Math.max(app.top + 20, Math.min(app.top + app.height - 20, py));
    } else {
      px = app.left + app.width / 2; py = app.top + app.height / 2; below = false;
    }
    px -= app.left; py -= app.top;
    let w = bw, hh = h;
    let left = Math.max(12, Math.min(app.width - w - 12, px - w / 2));
    let topPx = below ? py + 12 : py - hh - 12;
    // 蓋到畫面左上的「來客效果」標籤時：泡泡改成從標籤右邊開始、變窄一點（往上長高），兩者就不重疊
    const bf = document.querySelector('#mapLayer .tag.buff.left');
    if (bf) {
      const r = bf.getBoundingClientRect();
      if (!(left + app.left >= r.right || left + app.left + w <= r.left || topPx + app.top >= r.bottom || topPx + app.top + hh <= r.top)) {
        left = Math.round(r.right - app.left + 6);
        let rightLim = app.width - 12;
        const env = document.querySelector('#p4Env:not(.hidden)');
        if (env) { const tr = env.getBoundingClientRect(); if (tr.left - app.left - 6 - left >= 160) rightLim = Math.min(rightLim, tr.left - app.left - 6); }   // 右上角有事件信封時，不要蓋到它
        w = Math.max(160, rightLim - left);
        el.style.width = w + 'px';
        hh = el.offsetHeight;
        topPx = below ? py + 12 : py - hh - 12;
      }
    }
    // 提示泡泡蓋到牆上「娛樂桌區・即將開放」這類鎖住區域標籤時：那個標籤先隱藏，提示關掉再出現（不會疊在一起看不清楚）
    const box = { l: left + app.left, t: topPx + app.top, r: left + app.left + w, b: topPx + app.top + hh };
    document.querySelectorAll('#mapLayer .tag.locked, #mapLayer .tag.buff.left').forEach(e => {
      e.classList.remove('hint-covered');
      const r = e.getBoundingClientRect();
      e.classList.toggle('hint-covered', !(r.right <= box.l || box.r <= r.left || r.bottom <= box.t || box.b <= r.top));
    });
    el.style.left = left + 'px';
    el.style.top = topPx + 'px';
    el.classList.toggle('below', below);
    const arrow = el.querySelector('.hint-arrow');
    arrow.style.left = Math.max(12, Math.min(w - 24, px - left - 6)) + 'px';
  }
  function closeHint(markSeen) {
    if (!hintNow) return;
    if (markSeen !== false) {
      st().seenHints.push(hintNow.id);
      Game.save();
    }
    hintNow = null;
    $('#hint').classList.add('hidden');
    document.querySelectorAll('#mapLayer .tag.hint-covered').forEach(e => e.classList.remove('hint-covered'));
    // P4（企劃第 18 節）：玩家點掉提示時，如果下一個提示已經在排隊（兩個撞在一起），隔 5 秒再出
    const queued = markSeen !== false && Game.p4On() && HINTS.some(eligible);
    hintWaitUntil = performance.now() + (queued ? CONFIG_P4.hints.hintQueueGapSec : CONFIG.proto.hintGapSec) * 1000;
  }
  function hideHint() { closeHint(false); }
  // 把某則提示標成看過（正在顯示就收掉）
  function seeHint(id) {
    if (!st()) return;
    if (hintNow && hintNow.id === id) { closeHint(true); return; }
    if (!st().seenHints.includes(id)) { st().seenHints.push(id); Game.save(); }
  }

  // ================= 小提示訊息 =================
  let toastTimer = 0;
  // kind（P11c）：'ok' 綠框（成為好友）、'mute' 灰框（刪好友）；沒給＝一般黃銅框
  function toast(msg, kind) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.toggle('ok', kind === 'ok');
    el.classList.toggle('mute', kind === 'mute');
    el.classList.toggle('warn', kind === 'warn');   // P12 橘框提示（借出王牌荷官）
    el.classList.toggle('low', !$('#sheet').classList.contains('hidden'));   // 面板開著：提示條改到畫面底部，不擋頁籤
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  // ================= 初始化 =================
  function init() {
    paintIcons(document);
    $('#sheet').addEventListener('click', onSheetClick);
    // 面板剛打開 400ms 內不理遮罩的點擊（擋掉觸控補發的 click，不然面板一開就被關掉）
    $('#scrim').addEventListener('click', () => { if (performance.now() - sheetOpenedAt > 400) closeSheet(); });
    $('#modal').addEventListener('click', e => {
      if (e.target.closest('[data-act="collect"]')) hideOffline();
      else if (e.target.closest('[data-act="bbjReplayOff"]')) { hideOffline(); if (typeof P8UI !== 'undefined') P8UI.replayOffline(); }
      else if (e.target.closest('[data-act="newsOk"]')) hideNews();
    });
    $('#hint').addEventListener('click', () => closeHint(true));
    $('#bindCard').addEventListener('click', e => { const b = e.target.closest('[data-bind]'); if (b) closeBindCard(b.dataset.bind === 'yes'); });
    document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => {
      const n = tab.dataset.tab;
      if (n === 'tables') closeSheet();
      else if (sheetKind === n) closeSheet();
      else if (sheetKind === 'codex' && n === 'club') openSheetKind('club');
      else { if (sheetKind) closeSheet(); openSheet(n); }
    }));
    if (typeof P4UI !== 'undefined') P4UI.init();
    if (typeof MgrUI !== 'undefined') MgrUI.init();   // 企劃 15 場務經理處理信封
    if (typeof Hall !== 'undefined') Hall.init();   // P13g
    if (typeof P8UI !== 'undefined') P8UI.init();
    if (typeof LeftUI !== 'undefined') LeftUI.init();   // P13a
    if (typeof SvipUI !== 'undefined') SvipUI.init();   // P13i 天字號桌、分店籌備牌
    if (typeof P10UI !== 'undefined') P10UI.init();
    if (typeof HelpUI !== 'undefined') HelpUI.init();   // P10b 好友互助
    if (typeof AvatarUI !== 'undefined') AvatarUI.init(); // P11a 玩家化身
    if (typeof Cat !== 'undefined') Cat.init();           // P13i 店貓（要在巡桌老闆之後：愛心畫在老闆上面）
    if (typeof FriendVisitUI !== 'undefined') FriendVisitUI.init(); // P11b 好友來店（點擊要排在心願泡泡、巡桌老闆之後）
  }
  // 換面板內容（例如俱樂部 → 圖鑑），面板開著就直接換，不重播滑入動畫
  function openSheetKind(kind, ti) {
    if (!sheetKind) { openSheet(kind, ti); return; }
    if (kind === 'market') seeHint('market');
    if (sheetKind === 'table' || sheetKind === 'casino' || sheetKind === 'xp' || sheetKind === 'svip' || sheetKind === 'svipBuy') Scene.unfocus();   // P13c 奧馬哈、短牌面板；P13i 天字號
    sheetKind = kind; sheetTable = ti == null ? -1 : ti; sheetKey = '';
    if (kind === 'rank' && typeof SocialUI !== 'undefined') SocialUI.openRank();
    const sh = $('#sheet');
    sh.classList.toggle('codex', kind === 'codex' || kind === 'market' || kind === 'cat');
    sh.classList.toggle('rankpage', kind === 'rank');
    renderSheet(true);
    sh.scrollTop = 0;
    if (kind === 'casino') Scene.focusCasino(ti, sh.getBoundingClientRect().height);
    setTab(tabOf(kind));
  }

  // 每幀更新
  let slowAcc = 0;
  function frame(dtMs) {
    updateHud();
    if (typeof P4UI !== 'undefined') P4UI.frame(dtMs);
    if (typeof MgrUI !== 'undefined') MgrUI.frame(dtMs);   // 經理處理紀錄：等可以跳的時候跳
    if (typeof Hall !== 'undefined') Hall.frame();   // P13g VIP 高額廳剪綵（慶祝都收完才開始）
    if (typeof P8UI !== 'undefined') P8UI.frame(dtMs);
    if (typeof LeftUI !== 'undefined') LeftUI.frame(dtMs);   // P13a 下午茶時段：左邊緣小標
    if (typeof SvipUI !== 'undefined') SvipUI.frame(dtMs);   // P13i 天字號：這手底池長大、演出計時
    if (typeof P10UI !== 'undefined') P10UI.frame(dtMs);   // P10a 小心願、每日方針
    if (typeof HelpUI !== 'undefined') HelpUI.frame(dtMs); // P10b 好友互助：收件匣小卡、好友小卡
    if (typeof AvatarUI !== 'undefined') AvatarUI.frame(dtMs); // P11a 解鎖檢查、編輯器預覽動畫
    if (typeof FriendVisitUI !== 'undefined') FriendVisitUI.frame(dtMs); // P11b 好友來店：畫面開著每 10 分鐘擲一次
    if (typeof SocialUI !== 'undefined' && SocialUI.frame) SocialUI.frame(dtMs); // P11c 好友申請紅點、「已成為好友」通知條
    if (typeof RaidUI !== 'undefined' && RaidUI.frame) RaidUI.frame(dtMs); // P12b 踢館：紅點、被踢館小卡
    if (hintNow) placeHint();
    slowAcc += dtMs;
    if (slowAcc >= 200) {
      slowAcc = 0;
      if (sheetKind) renderSheet();
      checkNews();
      checkHints();
      checkBindPrompt();
    }
  }

  return {
    init, frame, openTable: i => openSheet('table', i), openCasino: k => openSheetKind('casino', k), btnState, levelRow, seatRow, blindRow, gateHelpHtml, closeSheet, showOffline, showGuestInfo, toast, checkHints, showConflict, showAsk,
    refreshSheet: () => { if (sheetKind) renderSheet(true); },
    openSheetKind, modalOpen, hideHint, seeHint, showNews, markNewsSeen,
    get hintId() { return hintNow ? hintNow.id : null; },
    get newsOpen() { return newsOpen(); },
    get sheetOpen() { return !!sheetKind; },
    get sheetKind() { return sheetKind; },
    get lastSheet() { return lastSheet; },
  };
})();
