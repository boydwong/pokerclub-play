// 介面：頂部資訊列、底部分頁、升級面板、俱樂部／設定面板、離線收益彈窗、新手提示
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
    if (!coinT0) { shownCoins = coinFrom = coinTo = s.coins; coinT0 = now; }   // 剛開機：直接寫真的數字，不從 0 滾上來（載入畫面一打開就會看到）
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
  }

  // ================= 面板（底部滑出）=================
  let sheetKind = null, sheetTable = -1, sheetKey = '';
  let lastSheet = null;  // T6 回報問題「目前畫面」：最近一次打開的、不是設定頁的面板 { kind, at }（回報問題的入口在設定頁）
  let sheetOpenedAt = 0; // 面板打開的時間：觸控時瀏覽器會在手指放開後補發一個 click，可能打到剛出現的遮罩
  let buyMode = 1; // 牌桌等級購買：1、10、或 'max'
  // 俱樂部、設定和它們的小頁：停在資訊列和分頁列中間（.pg），金幣和底部四格一直看得到、按得到（美術規範 28-2）
  const PG = ['club', 'settings', 'clubStats', 'mgr'];
  const SUB = ['clubStats', 'mgr'];                                   // 俱樂部的小頁：× 回俱樂部
  const PAGE = ['codex', 'market', 'cat', 'defense', 'defAce'];       // 整頁版型（分頁列以上）
  const AC = () => CONFIG.account;
  let clubTab = 'ops';       // 俱樂部停在哪個小分頁：ops 店務、cas 娛樂桌、fame 名氣收藏（只記在這次開遊戲，不進存檔）
  const folds = new Set();   // 展開中的收合列（priv 隱私、adm 帳號管理、mus 選歌、ops／fame 沒開放的）；重新打開分頁就收起來
  let guardUntil = 0;        // 防連點：這個時間之前，面板裡的 × 和帳號按鈕不算
  const guard = ms => { guardUntil = performance.now() + ms; };
  // 打開（或換成）某個面板時：記「最近看的面板」、設定橘點記成看過、套上那種面板的樣子
  function dressSheet(kind) {
    if (kind === 'settings') markBindDot(); else lastSheet = { kind, at: Date.now() };
    const sh = $('#sheet'), sc = $('#scrim'), page = PAGE.includes(kind);
    sh.classList.toggle('pg', PG.includes(kind));
    sh.classList.toggle('codex', page);   // P12 防守面板也用整頁版型
    sh.classList.toggle('rankpage', kind === 'rank');
    sc.classList.toggle('pg', PG.includes(kind));
    sc.classList.toggle('nf', page || kind === 'rank');               // 整頁版型：遮罩不蓋分頁列，底部四格可以直接換
  }
  function openSheet(kind, ti) {
    closeHint(false);
    folds.clear();
    if (kind === 'market') seeHint('market');   // P9 修正：打開人力市場＝已經學會了，market 提示收掉、不再出現
    sheetKind = kind; sheetTable = ti == null ? -1 : ti; sheetKey = '';
    sheetOpenedAt = performance.now();
    if (kind === 'rank' && typeof SocialUI !== 'undefined') SocialUI.openRank();   // P7 排行榜：打開時讀資料（10 分鐘內讀過就用舊的）
    $('#scrim').classList.remove('hidden');
    const sh = $('#sheet');
    sh.classList.remove('hidden', 'closing');
    sh.classList.add('open');
    dressSheet(kind);
    renderSheet(true);
    if (kind === 'table') Scene.focusTable(ti, sh.getBoundingClientRect().height);
    if (kind === 'casino') { sh.scrollTop = 0; Scene.focusCasino(ti, sh.getBoundingClientRect().height); }
    setTab(tabOf(kind));
    if (PG.includes(kind) || kind === 'rank' || kind === 'market' || kind === 'cat') sh.scrollTop = 0;
  }
  // 面板 → 底部哪一格亮起來
  const tabOf = kind => kind === 'settings' ? 'settings' : (kind === 'club' || SUB.includes(kind) || PAGE.includes(kind)) ? 'club' : kind === 'rank' ? 'rank' : 'tables';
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
      // 骨架只在打開時建一次，之後每一塊「內容變了」才換（按鈕不會一直被換掉、捲動位置和展開的列不會跑掉）
      if (sheetKey !== 'club') { sheetKey = 'club'; sh.innerHTML = buildClubSheet(); paintIcons(sh); }
      renderClub(sh);
    } else if (sheetKind === 'settings') {
      if (sheetKey !== 'settings') { sheetKey = 'settings'; sh.innerHTML = buildSettings(); paintIcons(sh); }
      renderSettings(sh);
    } else if (sheetKind === 'clubStats') {
      if (sheetKey !== 'clubStats') { sheetKey = 'clubStats'; sh.innerHTML = subHead('bars', '營業數據') + '<div class="cl-body" data-k="stats"></div>'; paintIcons(sh); }
      setHTML(sh.querySelector('[data-k="stats"]'), clubStatsHtml());
    } else if (sheetKind === 'mgr') {
      if (sheetKey !== 'mgr') { sheetKey = 'mgr'; sh.innerHTML = subHead('club', '場務經理') + '<div class="cl-body" data-k="mgrBody"></div>'; paintIcons(sh); }
      if (p9On()) { setHTML(sh.querySelector('[data-k="mgrBody"]'), P9UI.managerHtml()); P9UI.updateClub(sh); }   // 就是原本那張經理卡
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
    } else if (typeof MtEntry !== 'undefined' && MtEntry.KINDS.includes(sheetKind)) {
      // 今晚主桌的加成面板（內容在 js/mtentry.js；字變了才換）
      const html = MtEntry.sheetHtml();
      if (html !== sheetKey) { sheetKey = html; sh.innerHTML = html; }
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
      </div>` : `
      <div class="a2-lock px" data-row="tierLock">
        <canvas class="pxicon" data-icon="lock" width="14" height="14" style="width:28px;height:28px"></canvas>
        <div class="a2-lock-mid"><div class="num"><b>升盲注</b><span data-k="tlTxt"></span></div><div class="meter"><i data-k="tlBar"></i></div></div>
      </div>`;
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
  // 升盲注還沒開放（企劃 20 第 175-4 節）：累計要賺到多少，一律讀設定
  const tierNeed = () => CONFIG.tiers[1].unlockLifetime;
  // 到上限的按鈕：升盲注開放了 → 可以點，捲到升盲那格；還沒開放 → 灰色不能按，寫要賺到多少
  function capBtn(b, txt) {
    if (Game.tierUpVisible()) { btnState(b, { cap: txt }); b.dataset.act = 'capGo'; }
    else { btnState(b, { disabledText: '已到這級上限', sub: fill(CONFIG.hints.capLocked, { need: Fmt.num(tierNeed()) }) }); b.dataset.act = 'capWait'; }
  }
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
      capBtn(lvBtn, `Lv${cap}・先升盲注 ▲`); return;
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
    else if (capped) { setHTML(q('svEf'), `${what} +${pct(t.serviceLv)}%`); capBtn(b, cap ? `Lv${cap}・先升盲注 ▲` : '先升盲注 ▲'); }
    else { setHTML(q('svEf'), `${what} +${pct(t.serviceLv)}% → <b>+${pct(t.serviceLv + 1)}%</b>`); btnState(b, { cost: Game.serviceCost(t) }); b.dataset.act = act; }
  }
  // 升盲注那格：被門檻擋住 → 灰鈕＋「還差」標籤；門檻到了 → 下一行「升了以後…」
  // rows＝{ level, service }（點「還差」要捲到的 data-row）；bdN＝下一級的說明（各面板自己寫）
  // A4 小色塊：盲注等級的桌布顏色（左欄的奧馬哈、短牌桌布不隨盲注換色，不放）
  const tierSw = id => { const F = Px.feltOf(id); return `<i class="tlk-sw" style="--tlk-f:${F.sw};--tlk-l:${F.line}"></i>`; };
  function blindRow(q, t, rows, bdN) {
    const btn = q('bdBtn');
    if (!btn) {   // 升盲注還沒開放：鎖住的那一列，寫要賺到多少、現在多少
      const has = Math.min(st().lifetimeEarned, tierNeed()), bar = q('tlBar');
      if (!bar) return;
      setText(q('tlTxt'), fill(CONFIG.hints.tierLock, { need: Fmt.num(tierNeed()), now: Fmt.num(has) }));
      const w = (has / tierNeed() * 100).toFixed(1) + '%';
      if (bar.style.width !== w) bar.style.width = w;
      return;
    }
    const tier = Game.tierOf(t), box = btn.closest('.blind'), needEl = q('bdNeed');
    setText(q('bdLv'), `盲注等級 Lv.${t.tierId}・${tier.name}`);
    const ts = Game.tierUpState(t);
    const gated = ts.reason === 'need';
    if (box) box.classList.toggle('gated', gated);
    if (needEl) needEl.classList.toggle('hidden', !gated);
    if (ts.reason === 'max') {
      setHTML(q('bdV'), `${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)}`);
      setHTML(q('bdN'), ''); setText(q('bdN2'), '');
      btnState(btn, { disabledText: '最高盲注' });
      return;
    }
    const nx = ts.next;
    setHTML(q('bdV'), `${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)} <span class="arrow">→</span> ${Fmt.num(nx.sb)}/${Fmt.num(nx.bb)}`);
    setHTML(q('bdN'), (t.kind ? '' : tierSw(t.tierId) + '→' + tierSw(nx.id)) + bdN(nx, tier));   // 有 kind＝左欄特殊桌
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
    // 色塊和級名包在同一個不拆行的小組裡（不然窄螢幕最後一個字會單獨掉到第二行）；窄螢幕放不下時 css 會把前面的「德州撲克・」藏起來
    setHTML(q('tierName'), '<span class="tlk-pre">德州撲克・</span><span class="tlk-nm">' + tierSw(t.tierId) + tier.name + '</span>');
    // P9：「營業中・荷官 小雨」／「等開桌（3/4）・荷官 小雨」／「營業中・代班荷官」（美術規範 11-2）
    const dl = p9On() ? Dealers.atTable(sheetTable) : null;
    const who = dl ? '荷官 ' + Dealers.nameOf(dl) : CONFIG_P5.rename.tempDealer;
    setText(q('status'), (playing ? '營業中' : `等開桌（${seated.length}/${tier.minPlayers}）`) + '・' + who);
    if (p9On()) P9UI.updateTableCard($('#sheet'), sheetTable);
    setText(q('seats'), String(t.guests.length));
    // 「小時」是遊戲內一小時＝現實 1 分鐘
    const whales = seated.filter(g => g.kind === 'whale').length;
    setText(q('rph'), playing ? Fmt.num(Game.rakeFor(t, seated.length, whales) * 60 / hs * (typeof MtGame !== 'undefined' ? MtGame.mult : 1)) : '0');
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
    const guarded = performance.now() < guardUntil;
    if (act === 'close') {
      if (guarded) return;                                              // 剛從小頁回來，× 還在同一個位置：連點不算
      if (SUB.includes(sheetKind)) { openSheetKind('club'); guard(AC().tapGuardMs); return; }   // 小頁的 × 回俱樂部，不是回地圖
      closeSheet(); return;
    }
    if (act === 'clubTab') { clubTab = b.dataset.v; renderSheet(); checkHints(); return; }
    if (act === 'clubStats') { openSheetKind('clubStats'); return; }
    if (act === 'mgrPage') { openSheetKind('mgr'); checkHints(); return; }
    if (act === 'fold') { toggleFold(b.dataset.v); return; }
    // P13g：點「還差」標籤 → 捲到那一列並閃；點「已到這級上限」→ 捲到升盲那格並閃（娛樂桌、高額桌沒有升盲 → 跳說明）
    if (act === 'needGo') { flashRow($("#sheet"), `[data-row="${b.dataset.row}"]:not(.need)`); return; }
    if (act === 'capWait') return;   // 升盲注還沒開放：灰按鈕，不能按
    if (act === 'capGo') { if (!flashRow($('#sheet'), '.blind')) UI.toast(b.dataset.msg || '先升盲注，上限才會提高'); return; }
    if (act === 'callCat') { const m = P4.callCat(); if (m) toast(m); renderSheet(); return; }   // 企劃 18 第 172-3 節：去找牠
    if (typeof MtEntry !== 'undefined' && MtEntry.onAct(act)) return;   // 今晚主桌的加成面板
    if (typeof CatUI !== 'undefined' && CatUI.onAct(act, b)) return;   // 店貓頁：打開、改名、換班
    if (act === 'avatar' && typeof AvatarUI !== 'undefined') { AvatarUI.open('club'); return; }   // P11a 化身編輯器
    if (typeof FbUI !== 'undefined' && FbUI.onAct(act, b)) return;   // T6 回報問題、GM 來信
    if (music(m => m.onAct(act, b))) return;   // M3 背景音樂（選曲、開關）
    if (typeof P4UI !== 'undefined' && P4UI.onSheetAct(act, b)) return;
    if (typeof SocialUI !== 'undefined' && SocialUI.onAct(act, b)) return;   // P7 改名、排行榜、加好友、參觀
    if (typeof RaidUI !== 'undefined') { const r = RaidUI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P12 防守
    if (act === 'casino') { openSheetKind('casino', b.dataset.casino); return; }
    if (p9On()) { const r = P9UI.onAct(act, b, sheetKind === 'casino' ? sheetTable : null); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P9 人力市場、改名、經理
    if (typeof P8UI !== 'undefined') { const r = P8UI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P8 彩池、餐飲
    if (typeof LeftUI !== 'undefined') { const r = LeftUI.onAct(act, b); if (r === 'render') { renderSheet(true); checkHints(); } if (r) return; }   // P13a 咖啡櫃、沙發
    if (sheetKind === 'casino') { const r = CasinoUI.onAct(act, b, sheetTable); if (r === 'render') { renderSheet(); checkHints(); } if (r) return; }
    if (act === 'news') { showNews(true); return; }
    if (act === 'newYear' && typeof NewYear !== 'undefined') { NewYear.open(); return; }
    if (act === 'mode') { buyMode = b.dataset.v === 'max' ? 'max' : Number(b.dataset.v); renderSheet(); return; }
    // 帳號按鈕（設定頁）：剛展開「帳號管理」那一下連點不算
    if (act === 'bind') { Sync.bindGoogle(); return; }
    if (guarded && (act === 'switch' || act === 'signout' || act === 'delete')) return;
    if (act === 'switch') { Sync.switchAccount(); return; }
    if (act === 'signout') { askSignOut(); return; }
    if (act === 'delete') { askDelete(); return; }
    const t = st().tables[sheetTable];
    if (!t) return;
    let ok = false;
    if (act === 'level') ok = Game.buyTableLevels(t, Number(b.dataset.n || 1));
    if (act === 'dealer') ok = Game.buyDealer(t);
    if (act === 'service') ok = Game.buyService(t);
    if (act === 'tier') { if (Game.tierUpState(t).reason === 'need') { st().flags.gateTapped = true; Game.save(); } ok = Game.buyTierUp(t); }
    if (ok) { Game.save(); renderSheet(); checkHints(); }
  }

  // ---- 俱樂部分頁（老闆 12/26 選的「C 上方小分頁」，美術規範 28）：門面 → 3 個數字 → 店務／娛樂桌／名氣收藏 ----
  // 結構固定（按鈕不會一直被重建，點擊才不會掉），只更新裡面會變的區塊；帳號、公告、音樂搬到「設定」分頁
  const CLUB_TABS = [['ops', '店務'], ['cas', '娛樂桌'], ['fame', '名氣收藏']];
  const CAN_OPEN = '已開放・可開桌';
  const lkIcon = (s, n) => `<canvas class="pxicon" data-icon="${n || 'lock'}" width="14" height="14" style="width:${s}px;height:${s}px"></canvas>`;
  const subHead = (icon, title, sub) => `
      <div class="sheet-head">
        <div class="hic">${lkIcon(28, icon)}</div>
        <div class="cn-wrap"><h2>${title}</h2><div class="sub">${sub || '按 × 回到俱樂部'}</div></div>
        <button class="x px" data-act="close" aria-label="${sub ? '關閉' : '回到俱樂部'}">×</button>
      </div>`;
  function buildClubSheet() {
    return `
      <div class="sheet-head">
        ${typeof AvatarUI !== 'undefined' && Avatar.on() ? AvatarUI.headHtml() : `<div class="hic">${lkIcon(28, 'club')}</div>`}
        <div class="cn-wrap">${typeof SocialUI !== 'undefined' ? SocialUI.clubHeadHtml() : '<h2>俱樂部</h2>'}<div class="sub" data-k="age"></div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <div class="cn-hint" data-k="cnHint"></div>
      <div class="cn-hint av-hint" data-k="avHint"></div>
      <button class="cl-st num" data-act="clubStats" aria-label="看全部營業數據">
        <span class="px"><i>累計收入</i><b class="gold" data-k="stEarn"></b></span><span class="px"><i>口碑來客</i><b data-k="stFame"></b></span><span class="px"><i>今日客滿流失</i><b data-k="stLost"></b></span><span class="all px">全部<br>數據 ›</span></button>
      <div class="seg cl-tabs" role="group" aria-label="俱樂部分類">${CLUB_TABS.map(([v, n]) => `<button class="sg px" data-act="clubTab" data-v="${v}"><span class="tn"><u class="lk hidden">${lkIcon(14)}</u>${n}</span><i class="dotnew hidden"></i></button>`).join('')}</div>
      <div class="cl-panes"><div class="ups cl-pane" data-pane="ops"><div data-k="opsRows" style="display:contents"></div></div>
      <div class="ups cl-pane" data-pane="cas"><div data-k="casRows" style="display:contents"></div>
        <div class="up px locked-row" data-row="tour"><div class="ic px">${lkIcon(28)}</div>
          <div class="up-mid"><div class="nm">錦標賽區</div><div class="ef">更多撲克玩法</div></div><span class="lock-cond" data-k="lockT">即將開放</span></div></div>
      <div class="ups cl-pane" data-pane="fame"><div data-k="p4rows" style="display:contents"></div></div></div>`;
  }
  // 每一塊內容變了才換；paint：這一塊自己的小圖
  let panesDirty = false;
  function putRows(el, html, paint) { if (el && el._html !== html) { setHTML(el, html); if (paint) paint(el); applyFolds(el); panesDirty = true; } }
  // 三個小分頁一樣高（照最長的那頁，最多到畫面放得下）：切換時小分頁按鈕不會上下跳，連點也不會點到底下的列
  function evenPanes(sh) {
    const wrap = sh.querySelector('.cl-panes'); let max = 0;
    sh.querySelectorAll('.cl-pane').forEach(p => { const hid = p.classList.contains('hidden'); p.classList.remove('hidden'); max = Math.max(max, p.offsetHeight); p.classList.toggle('hidden', hid); });
    const room = $('#map').clientHeight - wrap.offsetTop - parseFloat(getComputedStyle(sh).paddingBottom);
    wrap.style.minHeight = Math.max(0, Math.min(max, room)) + 'px';
  }
  function renderClub(sh) {
    const s = st(), q = k => sh.querySelector(`[data-k="${k}"]`);
    setText(q('age'), '開業 ' + Fmt.duration(s.clubAgeSec));
    setText(q('stEarn'), Fmt.num(s.lifetimeEarned));
    setText(q('stFame'), '×' + Game.fameMult().toFixed(2));
    setText(q('stLost'), s.lostToFull + ' 人');
    if (typeof SocialUI !== 'undefined') SocialUI.updateClubHead(sh);   // P7 店名（textContent）、第一次取名提示
    if (typeof AvatarUI !== 'undefined') AvatarUI.updateClub(sh);       // P11a 頭像、紅點、第 3 張桌提示
    const ops = opsItems(), cas = casinoClubRows();
    putRows(q('opsRows'), opsHtml(ops), el => {
      if (typeof RaidUI !== 'undefined') RaidUI.paint(el);
      if (typeof P8UI !== 'undefined') P8UI.paintClubRows(el);
      if (typeof MgrUI !== 'undefined') MgrUI.paint(el);
    });
    putRows(q('casRows'), cas);
    putRows(q('p4rows'), p4ClubRows(), el => {
      el.querySelectorAll('canvas[data-badge]').forEach(cv => Px.paintBadge(cv, Number(cv.dataset.badge)));
      if (typeof CatUI !== 'undefined') CatUI.paint(el);
    });
    // 小分頁：目前這個、鎖頭（娛樂桌還沒開放，照樣點得開）、紅點（被踢館沒看過）、綠點（有可以做的事）
    const dot = { ops: ops.some(x => x.news) ? 'new' : ops.some(x => x.can) ? 'can' : '', cas: cas.includes(CAN_OPEN) ? 'can' : '', fame: '' };
    const casLock = !(typeof Casino !== 'undefined' && Casino.on() && Casino.areaOpen());
    sh.querySelectorAll('.cl-tabs .sg').forEach(b => {
      const v = b.dataset.v, on = v === clubTab, d = on ? '' : dot[v], i = b.querySelector('.dotnew');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      b.classList.toggle('dim', v === 'cas' && casLock);
      b.querySelector('.lk').classList.toggle('hidden', !(v === 'cas' && casLock));
      i.classList.toggle('hidden', !d); i.classList.toggle('ok', d === 'can');
    });
    sh.querySelectorAll('.cl-pane').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== clubTab));
    if (panesDirty) { panesDirty = false; evenPanes(sh); }
  }
  // 收合列：<button data-act="fold" data-v=名字>＋<div data-fold=名字>；開合只切 class，不重畫面板
  const foldBtn = (v, t, small) => `<button class="cl-fold px" data-act="fold" data-v="${v}" aria-expanded="false">${t}${small ? `<small>${small}</small>` : ''}<u>展開 ▾</u></button>`;
  function applyFolds(root) {
    root.querySelectorAll('[data-act="fold"]').forEach(b => { const on = folds.has(b.dataset.v); b.setAttribute('aria-expanded', on); setText(b.querySelector('u'), on ? '收起 ▴' : b.dataset.more || '展開 ▾'); });
    root.querySelectorAll('[data-fold]').forEach(d => d.classList.toggle('hidden', !folds.has(d.dataset.fold)));
  }
  function toggleFold(v) {
    const sh = $('#sheet'), on = !folds.has(v);
    if (on) folds.add(v); else folds.delete(v);
    applyFolds(sh);
    if (sheetKind === 'club') evenPanes(sh);
    if (!on) return;
    guard(AC().tapGuardMs);                                             // 剛展開：底下冒出來的帳號按鈕先不收連點
    const d = sh.querySelector(`[data-fold="${v}"]`);
    if (d) { const over = d.getBoundingClientRect().bottom - sh.getBoundingClientRect().bottom + 14; if (over > 0) sh.scrollTop += over; }   // 展開的內容捲進畫面
  }
  // 沒開放的項目：{ k, nm, ef, cond（條件）, now（現在進度）, pips:[有, 要] }；下一個開放的露一列，其他收在一起
  const pipsHtml = (have, need) => { let h = '<span class="pips">'; for (let i = 0; i < need; i++) h += `<u class="${i < have ? 'on' : ''}"></u>`; return h + '</span>'; };
  function lockedHtml(list, fold, title) {
    if (!list.length) return '';
    const x = list[0];
    const h = `<div class="up px locked-row" data-row="${x.k}"><div class="ic px">${lkIcon(28)}</div><div class="up-mid"><div class="nm">${x.nm}</div><div class="ef">${x.ef}</div></div>
      <div class="cond-col"><span class="lock-cond">${x.cond}</span>${x.now ? `<div class="cond-sub num">${x.now}${x.pips ? ' ' + pipsHtml(x.pips[0], x.pips[1]) : ''}</div>` : ''}</div></div>`;
    return h + (list.length > 1 ? foldHtml(list.slice(1), fold, `${title}還有 ${list.length - 1} 項沒開放`) : '');
  }
  const foldHtml = (list, fold, title) => foldBtn(fold, title) + `<div class="cl-lk hidden" data-fold="${fold}">${list.map(y => `<div data-row="${y.k}">${y.nm}<span class="num">${y.cond}${y.now ? '・' + y.now : ''}</span></div>`).join('')}</div>`;
  // 店務：人力市場、場務經理、防守、餐飲區、壞牌彩池（各模組自己給資料：html＝已開放的那一列；沒有 html＝沒開放）
  // 開放的照這個順序；沒開放的照「誰先開放」排。news＝有新消息（紅點）、can＝有可以做的事（綠點）
  const OPS_NEXT = ['market', 'raid', 'food', 'bbj', 'manager'];
  function opsItems() {
    return [...(p9On() ? P9UI.clubItems() : []), ...(typeof RaidUI !== 'undefined' ? RaidUI.clubItems() : []), ...(typeof P8UI !== 'undefined' ? P8UI.clubItems() : [])];
  }
  function opsHtml(list) {
    const lock = list.filter(x => !x.html).sort((a, b) => OPS_NEXT.indexOf(a.k) - OPS_NEXT.indexOf(b.k));
    return list.filter(x => x.html).map(x => x.html).join('') + lockedHtml(lock, 'ops', '店務');
  }
  // 名氣收藏：名氣段位、客人圖鑑、店貓
  function p4ClubRows() {
    if (!Game.p4On()) return '';
    const s = st(), lv = s.fameTierLv, n = Game.codexGotCount(), lock = [];
    const row = (act, icon, nm, ef) => `<button class="up px p4row" data-act="${act}"><div class="ic px">${icon}</div>
      <div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div><span class="go">›</span></button>`;
    let html = row('fame', `<canvas data-badge="${lv - 1}" width="12" height="12" style="width:28px;height:28px;image-rendering:pixelated"></canvas>`,
      '名氣段位・Lv.' + lv + ' ' + P4.tierInfo(lv).name, '看每一段解鎖什麼、大底池紀錄');
    // 圖鑑按鈕：第一位客人被收錄後才出現（企劃 16-1）
    if (s.flags.firstCollect || n > 0) html += row('codex', lkIcon(28, 'book'),
      '客人圖鑑・收錄 ' + n + ' / ' + CONFIG_P4.guests.types.length, '抽水永久 +' + (Game.codexRakeBonus() * 100).toFixed(1) + '%');
    else lock.push({ k: 'codex', nm: '客人圖鑑', cond: '等第一位常客' });
    // 店貓（企劃 18 第 157-2 節）：收編後＝名字、上班中／休息中，點了打開店貓頁（js/catui.js）
    const cat = typeof CatUI !== 'undefined' ? CatUI.clubRow() : '';
    html += cat;
    // 企劃 18 第 172-3 節：店貓「去找牠」（事件解鎖後、還沒收編才顯示）
    const cr = P4.catRow ? P4.catRow() : null;
    if (cr) {
      const ic = `<div class="ic px">${lkIcon(28, 'cat')}</div>`;
      const mid = `<div class="up-mid"><div class="nm">店貓</div><div class="ef">${esc(cr.text)}</div></div>`;
      html += cr.btn ? `<button class="up px p4row" data-act="callCat">${ic}${mid}<span class="lock-cond ok-cond">去找牠</span></button>`
        : `<div class="up px">${ic}${mid}</div>`;
    } else if (!cat && typeof Cat !== 'undefined' && Cat.on()) lock.push({ k: 'cat', nm: '店貓', cond: '還沒遇見' });
    if (lock.length) html += foldHtml(lock, 'fame', `名氣收藏還有 ${lock.length} 項沒開放`);
    return html;
  }
  // ---- P6 俱樂部分頁：娛樂桌區、百家樂的開放條件與進度（美術規範 12-2）----
  function casinoClubRows() {
    const s = st();
    const icon = n => `<canvas data-icon="${n}" width="14" height="14" style="width:28px;height:28px"></canvas>`;
    const pips = pipsHtml;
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
    let html = openRow('bj', '娛樂桌區・21 點桌', bjOpen ? '客人和荷官對賭，店當莊家' : '已開放，在地圖上方開 21 點桌', bjOpen ? '營業中' : CAN_OPEN);
    if (Casino.isOpen('bac')) html += openRow('bac', '百家樂桌', '全桌看同一手牌，起伏比 21 點大', '營業中');
    else if (Casino.bacUnlocked()) html += openRow('bac', '百家樂桌', '已開放，在地圖上方開百家樂桌', CAN_OPEN);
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
      else if (Casino.canOpen(k)) html += openRow(k, nm, '已開放，往左滑到左欄娛樂段開桌', CAN_OPEN);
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
        else if (HiCasino.canOpen(k)) html += openRow(k, nm, '已開放，在主店娛樂區下排開桌', CAN_OPEN);
        else html += lockRow(nm, '只有大戶，下注大、輸贏也大', `一般${k === 'hbj' ? ' 21 點' : '百家樂'}桌下注上限 Lv${HiCasino.needLv(k)}`, `<div class="cond-sub num">現在 ${HiCasino.normalLv(k) ? 'Lv' + HiCasino.normalLv(k) : '還沒開'}</div>`);
      });
    }
    return html;
  }
  // 美術規範 11-1：P4 起「人氣」改叫「熱度」
  const heatWord = () => Game.p4On() ? '熱度' : '人氣';
  // 「全部數據」小頁：原本俱樂部的統計一行都不少，分成收入／客人／店面
  function clubStatsHtml() {
    const s = st();
    const fl = Game.fameLevel();
    const nextHands = fl < CONFIG.fame.maxLevel ? Math.pow(fl + 1, 2) * CONFIG.fame.handsPerLevelSq : null;
    const slotsOn = Game.timeSlotsUnlocked();
    const line = (k, v) => `<div><span>${k}</span><span class="num">${v}</span></div>`;
    const box = (t, h) => `<div class="cl-g">${t}</div><div class="brk num px">${h}</div>`;
    return box('收入', line('累計收入', Fmt.num(s.lifetimeEarned)) +
      line('總手數', Fmt.num(s.totalHands)) +
      // P6（企劃 32-3）：娛樂桌開張後，用期望值算佔收入多少（不會是負的）
      (typeof Casino !== 'undefined' && Casino.anyOpen() ? line('收入來源（開張後）', '抽水 ' + Math.round((1 - Casino.share()) * 100) + '%｜娛樂桌 ' + Math.round(Casino.share() * 100) + '%') : '') +
      // P8（企劃 22-4）：蓋了吧台後顯示「抽水 X%｜餐飲 Y%」（最近 10 分鐘）
      (typeof Food !== 'undefined' && Food.built('bar') ? line('收入比例', '抽水 ' + (100 - Math.round(Food.ratio() * 100)) + '%｜餐飲 ' + Math.round(Food.ratio() * 100) + '%') : '')) +
      box('客人', line('口碑', '來客 ×' + Game.fameMult().toFixed(2)) +
      (nextHands ? line('口碑下次提升', '累計 ' + Fmt.num(nextHands) + ' 手（來客 +5%）') : '') +
      (Game.heatVisible() ? line(heatWord(), Math.floor(s.heat) + '（保底 ' + CONFIG.heat.floor + '）') : line(heatWord(), '開幕熱潮中')) +
      line('今日因客滿流失', s.lostToFull + ' 人') +
      line('營業時段', slotsOn ? Game.slotAt().name + '（來客 ×' + Game.slotAt().mult + '）' : '擁有第 ' + CONFIG.timeSlots.unlockAtTables + ' 張桌開放')) +
      box('店面', line('桌子', s.tables.length + ' / ' + CONFIG.table.maxTables) +
      (Game.p4On() ? line('名氣段位', 'Lv.' + s.fameTierLv + ' ' + P4.tierInfo(s.fameTierLv).name) : ''));
  }

  // ================= 設定分頁（美術規範 28-4）：停權 → 帳號 → 消息 → 音樂 → 其他 =================
  // 隱私說明：照程式實際存的東西寫（存檔與備份、js/sync.js playerDoc、js/feedback.js docOf、js/social.js publicDoc、Google 登入）；那幾處多存、少存了什麼，這裡要一起改
  const PRIVACY_HTML = `
          <b class="pv-h">雲端會存</b>
          <ul class="pv-l">
            <li>你的遊戲進度。為了幫你找回進度，我們會保留最近的存檔備份，管理員處理問題時可以看。</li>
            <li>上線日期、遊玩時間、遊戲版本、裝置種類（例如 iPhone）和打開方式（例如從 LINE 打開）。</li>
            <li>你自己送出的問題回報和截圖，會附上遊戲 ID、版本、裝置、瀏覽器和當時的畫面名稱。</li>
            <li>好友名單、好友申請、好友互助和踢館的紀錄，以及管理員寄給你的信。</li>
          </ul>
          <b class="pv-h">綁定 Google 後</b>
          <ul class="pv-l">
            <li>登入系統會有你 Google 帳號的 Email、名字和頭像，只用來登入，不會給其他玩家看。</li>
          </ul>
          <b class="pv-h">其他玩家看得到（綁定 Google 後才公開）</b>
          <ul class="pv-l">
            <li>遊戲 ID、店名、老闆暱稱和造型、累計收入、現金、名氣段位、開業天數。</li>
            <li>店裡的樣子、荷官和店貓的名字、圖鑑收錄、好友和好友申請的數量、防守和踢館成績，還有公開資料最後更新的時間。</li>
            <li>你送好友申請、好友互助或踢館時，對方會看到你的店名或遊戲 ID（申請看到遊戲 ID、互助看到店名、踢館看到店名和遊戲 ID）。</li>
          </ul>
          <p class="pv-e">完整的上線日期紀錄、問題回報和存檔備份，只有你和管理員看得到。</p>`;
  // 音樂是裝飾：沒載到、或執行到一半出錯（那時連 typeof 都會丟錯）→ 當作沒有音樂那一段，設定分頁照開
  const music = f => { try { return typeof MusicUI !== 'undefined' ? f(MusicUI) : null; } catch (e) { return null; } };
  function buildSettings() {
    return subHead('gear', '設定', '帳號・消息・音樂') + `
      <div class="ups" data-k="banRow"></div>
      <div class="acct st-acct px" data-k="acct"></div>
      <div class="cl-g">消息</div>
      <div class="ups fb-rows" data-k="fbRows"></div>
      <div class="ups news-row" data-k="newsRow"></div>
      <div class="ups news-row" data-k="nyRow"></div>
      ${music(m => '<div class="cl-g">音樂</div>' + m.clubHtml()) || ''}
      <div class="cl-g">其他</div>
      <div class="ups">
        ${foldBtn('priv', '隱私說明')}
        <div class="cl-lk st-priv hidden" data-fold="priv" data-k="privacy">${PRIVACY_HTML}</div>
        ${foldBtn('adm', '帳號管理', '換帳號、登出、刪除')}
        <div class="st-adm px hidden" data-fold="adm" data-k="adm"></div>
      </div>`;
  }
  function renderSettings(sh) {
    const q = k => sh.querySelector(`[data-k="${k}"]`), n = newsList()[0];
    if (typeof FbUI !== 'undefined') FbUI.updateSettings(q('banRow'), q('fbRows'));   // 停權通知；老闆的公告、GM 來信（未讀數）、回報問題
    setHTML(q('acct'), acctHtml());
    if (typeof AvatarUI !== 'undefined') AvatarUI.updateAcct(q('acct'));   // 暱稱（textContent）、頭像
    setHTML(q('newsRow'), n ? `<button class="up px p4row" data-act="news"><div class="ic px"><canvas data-icon="env" width="14" height="11" style="width:28px;height:22px"></canvas></div>
        <div class="up-mid"><div class="nm">更新公告${newsUnseen() ? '<em class="fb-new">新</em>' : ''}</div><div class="ef">最新：${esc(n.title)}</div></div><span class="go">›</span></button>` : '');
    setHTML(q('nyRow'), typeof NewYear !== 'undefined' ? NewYear.rowHtml() : '');   // 新年公告「再看一次」（公告期間才有）
    music(m => m.updateClub(sh));   // M3 背景音樂：播放中標示
    setHTML(q('adm'), admHtml());
    applyFolds(sh);
  }
  // 帳號卡：頭像、暱稱、遊戲 ID、綁定與同步狀態；還沒綁定才有整行綠色「綁定 Google」
  function acctHtml() {
    const a = Sync.status();
    let state, sync, cls = '';
    if (!a.uid) state = a.offline ? '尚未連線（沒有網路），進度先存在這台裝置' : '連線中…';
    else if (a.anon) { state = '訪客（進度只綁在這台裝置）'; cls = ' st-warn'; }
    else { state = '已綁定 Google：' + esc(a.email); cls = ' st-ok'; }
    if (!a.uid || a.offline || a.error) sync = a.offline ? '離線中，恢復連線後會自動同步' : (a.error ? '同步失敗，稍後自動重試' : '');
    else if (a.lastCloudSave) sync = '已同步雲端（' + Fmt.clock(new Date(a.lastCloudSave).getHours() * 60 + new Date(a.lastCloudSave).getMinutes()) + '）';
    else sync = a.reconciled ? '' : '正在比對雲端進度…';
    const lines = (typeof SocialUI !== 'undefined' ? SocialUI.acctIdLine() : '') + `<div class="acct-s${cls}">${state}</div>${sync ? `<div class="acct-sync">${sync}</div>` : ''}`;
    const guest = a.uid && a.anon;
    return `${a.mode === 'mock' ? '<div class="acct-h"><span class="mock">模擬後端</span></div>' : ''}
      ${typeof AvatarUI !== 'undefined' && Avatar.on() ? AvatarUI.acctHtml(lines) : lines}
      ${guest ? '<button class="btn btn-felt px acct-main" data-act="bind">綁定 Google</button><div class="acct-tip">' + (inApp() ? inApp() + ' 裡面不能綁定，按上面的鈕看怎麼做。' : '綁定 Google 帳號，換手機也能接著玩。') + '</div>' : ''}
      ${guest && typeof FriendVisit !== 'undefined' && FriendVisit.on() ? `<div class="acct-tip fv-tip">${CONFIG_SOCIAL.hints.noBind}</div>` : ''}`;
  }
  // 帳號管理（收合）：會影響進度的都在這裡；刪除帳號和另外兩顆隔開
  function admHtml() {
    const off = Sync.status().uid ? '' : ' disabled';
    return `<div class="two"><button class="btn btn-ghost px" data-act="switch"${off}>登入其他帳號</button><button class="btn btn-ghost px" data-act="signout"${off}>登出</button></div>
      <div class="st-del"><span>進度會全部清掉，<br>救不回來。</span><button class="px" data-act="delete"${off}>刪除帳號</button></div>`;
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

  // ================= 共用視窗 #modal：同一時間只有一個主人 =================
  // #modal 全遊戲只有一個。誰要開都先呼叫 takeModal：先把上一個視窗收乾淨（按鈕、專用樣式、「正在開」的旗標），再把把手交給新的。
  //   o.cls、o.scrim：這個視窗專用的樣式，關掉或被蓋掉時自動拿掉
  //   o.onClick：按鈕的處理。只有這個視窗還開著、點到的是它自己的內容才會收到 → 被蓋掉的舊按鈕（開除、刪好友…）不會再有作用
  //   o.onLost(shown)：被別的視窗蓋掉時通知（清旗標、排回去再開）；shown＝那時還看得到
  //   o.top：一定要玩家回答的（用 takeTop 開）。蓋在遊戲裡所有東西上面，開著時後面的東西都按不到
  // 把手：show() 顯示、alive() 還開著嗎、close() 關掉（已經不是自己開的就什麼都不做，不會關到別人的）
  let mOwner = null;
  const modalUp = () => !$('#modal').classList.contains('hidden');
  function takeModal(o) {
    o = o || {};
    const m = $('#modal'), sc = $('#modalScrim'), old = mOwner, off = [];
    if (old) { old.drop(); if (old.lost) old.lost(modalUp()); }
    const h = {
      lost: o.onLost, top: !!o.top,
      alive: () => mOwner === h && modalUp(),
      show() { if (mOwner !== h) return; sc.classList.remove('hidden'); m.classList.remove('hidden'); },
      drop() {
        mOwner = null;
        m.removeEventListener('click', click);
        if (o.cls) m.classList.remove(o.cls);
        if (o.scrim) sc.classList.remove(o.scrim);
        off.forEach(x => { x.inert = false; });
      },
      close() { if (mOwner !== h) return false; h.drop(); m.classList.add('hidden'); sc.classList.add('hidden'); return true; },
    };
    function click(e) { if (h.alive() && m.contains(e.target) && o.onClick) o.onClick(e); }
    mOwner = h;
    if (o.cls) m.classList.add(o.cls);
    if (o.scrim) sc.classList.add(o.scrim);
    m.addEventListener('click', click);
    if (o.top) [...$('#app').children].forEach(x => { if (x !== m && x !== sc && !x.inert && !/^dbg/.test(x.id)) { x.inert = true; off.push(x); } });   // 用鍵盤也選不到後面的；除錯面板（?debug=1）照舊能用
    return h;
  }
  // 有人在等答案的視窗（選存檔、刪帳號的重新驗證）：沒答就一直鎖著同步 → 一定要蓋在最上面；萬一被別的視窗換掉，下一幀就拿回來（不替玩家選）
  // again：重開同一張的函式
  const topWait = [];
  const takeTop = (onClick, again) => takeModal({ top: true, cls: 'ans-modal', scrim: 'ans-modal', onClick, onLost: () => topWait.push(again) });
  function nextTop() { if (topWait.length && !(mOwner && mOwner.top)) topWait.shift()(); }
  const closeModal = () => { if (mOwner) mOwner.close(); };

  // ================= 離線收益彈窗 =================
  // 錢在結算當下就入帳了（Sim.offlineCalc），這裡只負責「告訴玩家」。別的視窗開著 → 先排隊，等它關掉再跳（frame 每幀看一次）
  // 還沒收下又離開一次 → 合成一張：數字是加起來的，不會只剩最後一段，也不會連跳好幾張
  // 好友小卡開著也先等：小卡在共用視窗上面，會蓋住「收下」
  let offShown = null, offWait = null;   // 現在顯示的那份、排隊中的那份
  const cardUp = () => typeof HelpUI !== 'undefined' && HelpUI.cardOpen;
  function addOffline(a, b) {
    if (!a || !b) return a || b;
    const w = r => Math.min(r.awaySec, CONFIG.offline.maxHours * 3600), wa = w(a), wb = w(b);
    const per = a.perTable.map(p => Object.assign({}, p));
    b.perTable.forEach(p => {
      const x = per.find(y => y.name === p.name);
      if (!x) { per.push(Object.assign({}, p)); return; }
      x.avgN = wa + wb > 0 ? (x.avgN * wa + p.avgN * wb) / (wa + wb) : p.avgN;
      x.min = p.min; x.income += p.income;
    });
    const bbj = a.bbj && b.bbj ? { count: a.bbj.count + b.bbj.count, best: a.bbj.best.amount >= b.bbj.best.amount ? a.bbj.best : b.bbj.best } : a.bbj || b.bbj;
    return Object.assign({}, b, { times: (a.times || 1) + (b.times || 1), awaySec: a.awaySec + b.awaySec, capped: a.capped || b.capped, income: a.income + b.income, hands: a.hands + b.hands,
      ...(a.mt || b.mt ? { mt: { gain: (a.mt ? a.mt.gain : 0) + (b.mt ? b.mt.gain : 0), stars: [...new Set((a.mt ? a.mt.stars : []).concat(b.mt ? b.mt.stars : []))] } } : {}),
      casino: (a.casino || 0) + (b.casino || 0), food: (a.food || 0) + (b.food || 0), repute: (a.repute || 0) + (b.repute || 0), bbj, heatFrom: a.heatFrom, perTable: per });
  }
  function showOffline(r) {
    if (!modalUp()) offShown = null;
    if (!offShown && (modalUp() || cardUp())) { offWait = addOffline(offWait, r); return; }
    r = addOffline(addOffline(offShown, offWait), r);
    offShown = offWait = null;
    drawOffline(r);
  }
  function nextOffline() {
    if (!offWait || modalUp() || cardUp()) return;
    const r = offWait; offWait = null; offShown = null;
    drawOffline(r);
  }
  function drawOffline(r) {
    const s = st(), many = r.times > 1;
    tuckBind();
    s.seenHints.includes('offline') || s.seenHints.push('offline');
    const lines = [];
    if (typeof MtEntry !== 'undefined' && r.mt) lines.push(MtEntry.offlineLine(r));   // 今晚主桌多賺了多少（已經算在上面的大數字裡）。放第一行：桌子多時後面要捲才看得到
    lines.push(`<div><span>共發了</span><span>${Fmt.num(r.hands)} 手牌</span></div>`);
    if (Game.heatVisible()) lines.push(`<div><span>${heatWord()}</span><span>${Math.floor(r.heatFrom)} → ${Math.floor(r.heatTo)}</span></div>`);
    if (r.repute >= 1) lines.push(`<div data-k="repute"><span>${CONFIG_P4.events.repute.text.offline}</span><span class="gold">+${Fmt.num(r.repute)}</span></div>`);   // 已經算在下面各桌的收入裡
    r.perTable.forEach(p => lines.push(`<div><span>${p.name}${p.avgN < p.min ? '<span class="w">常常湊不齊人</span>' : ''}</span><span class="gold">+${Fmt.num(p.income)}</span></div>`));
    if (r.casino > 0) lines.push(`<div><span>娛樂桌<span class="w2">（離線照平均計算）</span></span><span class="gold">+${Fmt.num(r.casino)}</span></div>`);
    if (typeof P8UI !== 'undefined') { lines.push(...P8UI.offlineLines(r)); P8UI.setOffline(r); }   // P8 餐飲、離線開出的彩池
    const h = takeModal({ onLost: up => { if (up) offWait = offShown; offShown = null; } });   // 還沒收下就被蓋掉（例如選存檔）：排回去再跳
    offShown = r;
    $('#modal').innerHTML = `
      <div class="ribbon px">歡迎回來，老闆！</div>
      <canvas class="modal-pic" id="cashPic" width="60" height="28"></canvas>
      <div class="away">你${many ? `離開了 ${r.times} 次，一共` : '離開了'} <b class="num">${Fmt.duration(r.awaySec)}</b></div>
      ${r.capped ? `<div class="note">離線收益${many ? '每次' : ''}最多計算 ${CONFIG.offline.maxHours} 小時</div>` : ''}
      <div class="big num">${coinIcon()}+${Fmt.num(r.income)}<span class="unit">金幣</span></div>
      ${r.heatTo < 80 && Game.heatVisible() ? '<div class="note warn">客人變少了……升盲注可以把熱度拉回來</div>' : ''}
      <div class="brk num px">${lines.join('')}</div>
      <button class="btn btn-gold px" data-act="collect">收下</button>`;
    paintIcons($('#modal'));
    drawCashPic($('#cashPic'));
    h.show();
    closeHint(false);
  }
  function hideOffline() {
    offShown = null;
    closeModal();
    Game.save();
    if (typeof MgrUI !== 'undefined') MgrUI.afterWelcome();   // 企劃 15 第 118-2 節：歡迎回來 → 經理處理紀錄 → 每日方針 → 更新公告
  }
  const modalOpen = () => modalUp() || !!offWait || topWait.length > 0 || (typeof P10UI !== 'undefined' && P10UI.policyOpen) || (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen) || (typeof MainTableUI !== 'undefined' && MainTableUI.isOpen) || (typeof P8UI !== 'undefined' && P8UI.held) || (typeof NewYear !== 'undefined' && NewYear.isOpen);   // 新年煙花公告開著也算；今晚主桌開著時（和那時開出的彩池還沒演完），自己會跳的東西都先等；P10a 每日方針視窗、P11a 化身編輯器也算；「歡迎回來」在排隊也算（自己會跳的視窗都排它後面）

  // ================= 更新公告（資料在 js/changelog.js）=================
  // 最新一則沒看過 → 開遊戲時跳一次（排在離線收益、雲端存檔選擇之後，不同時疊）；新玩家第一次開直接記成已看過
  // 「看過哪一則」只存在這台裝置的 localStorage（不進雲端存檔）
  const NEWS_KEY = 'pokerclub_news_seen';
  const newsList = () => (typeof CHANGELOG !== 'undefined' && Array.isArray(CHANGELOG)) ? CHANGELOG : [];
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const newsSeen = () => Seen.get(NEWS_KEY);               // Seen（js/state.js）：瀏覽器不准存時記在記憶體，才關得掉
  function markNewsSeen() { const n = newsList()[0]; if (n) Seen.set(NEWS_KEY, n.id); }
  const newsOpen = () => modalOpen() && !!$('#modal').querySelector('[data-act="newsOk"]');
  const newsUnseen = () => { const n = newsList()[0]; return !!n && newsSeen() !== n.id; };   // 設定紅點、設定頁「新」標
  // all：設定頁點進來，看歷次公告（最新在上）；否則只顯示最新一則
  function showNews(all) {
    const list = all ? newsList() : newsList().slice(0, 1);
    if (!list.length) return;
    const items = list.map(n => `<div class="nw"><div class="nw-t"><span>${esc(n.title)}</span><small class="num">${esc(n.date || '')}</small></div>
      <ul>${(n.items || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('');
    const h = takeModal();
    $('#modal').innerHTML = `
      <div class="ribbon px">${all ? '更新公告' : '遊戲更新了！'}</div>
      <div class="brk news px">${items}</div>
      <button class="btn btn-felt px" data-act="newsOk">知道了</button>`;
    h.show();
    $('#modal').querySelector('.news').scrollTop = 0;
    closeHint(false);
  }
  function hideNews() {
    markNewsSeen();          // 按「知道了」才算看過（被別的彈窗蓋掉的話，之後還會再出）
    closeModal();
  }
  const bootAt = performance.now();
  function checkNews() {
    if (!newsUnseen()) return;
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
        <button class="pick px ${rec === key ? 'pick-rec' : ''}" data-pick="${key}">
          <div class="pick-t">${title}${rec === key ? '<span class="rec-tag">建議</span>' : ''}</div>
          <div class="pick-l"><span>金幣</span><b class="num">${Fmt.num(x.coins)}</b></div>
          <div class="pick-l"><span>累計收入</span><b class="num">${Fmt.num(x.life)}</b></div>
          <div class="pick-l"><span>撲克桌</span><b class="num${x.tables > y.tables ? ' only' : ''}">${x.tables} 張</b></div>
          ${list('娛樂桌', x.names, y.names, 'casino')}${list('特殊桌', x.names, y.names, 'special')}${list('擴建', x.names, y.names, 'build')}
          <div class="pick-l"><span>${x.tier ? '名氣' : '口碑'}</span><b class="num">${x.tier || '×' + (x.fameMult || 1).toFixed(2)}</b></div>
          <div class="pick-l"><span>最後遊玩</span><b class="num">${when(x.when)}</b></div>
        </button>`;
      const html = `
        <div class="ribbon px">找到兩份進度</div>
        <div class="away">這台裝置和雲端上的進度不一樣，要留哪一份？<br><small>沒選的那份會被蓋掉。</small></div>
        ${note ? `<div class="note warn">${note}</div>` : ''}
        <div class="picks">${card('local', '這台裝置', L, R)}${card('cloud', '雲端（帳號）', R, L)}</div>`;
      const open = () => {
        tuckBind();
        const at = performance.now();            // 每次（重新）跳出來都重算防連點時間
        const h = takeTop(e => {                 // 底下開到一半的視窗會收掉（選完可能換成另一份進度）
          const b = e.target.closest('[data-pick]');
          if (!b || performance.now() - at < AC().dialogGuardMs) return;   // 視窗剛跳出來：連點不算（滑鼠、觸控、鍵盤都一樣）
          h.close();
          resolve(b.dataset.pick);
        }, open);
        $('#modal').innerHTML = html;
        h.show();
        closeHint(false);
      };
      open();
    });
  }

  // ================= 詢問彈窗（像素風，取代瀏覽器的 confirm）=================
  // o：{title, text, err, okText, cancelText, onOk, onCancel, must}；must＝沒回答就會卡住的（被換掉會再開）
  // onOk 會在玩家點按鈕的「當下」同步呼叫：要開 Google 登入彈窗的動作一定要放在這裡直接做，瀏覽器才不會擋
  function showAsk(o) {
    const onClick = e => {
      const b = e.target.closest('[data-ask]');
      if (!b) return;
      h.close();
      if (b.dataset.ask === 'ok') { if (o.onOk) o.onOk(); } else if (o.onCancel) o.onCancel();
    };
    const h = o.must ? takeTop(onClick, () => showAsk(o)) : takeModal({ onClick });
    $('#modal').innerHTML = `
      <div class="ribbon px">${o.title}</div>
      <div class="away">${o.text}</div>
      ${o.err ? `<div class="note warn">${o.err}</div>` : ''}
      <div class="ask-btns">
        <button class="btn btn-felt px" data-ask="ok">${o.okText || '確定'}</button>
        <button class="btn btn-ghost px" data-ask="cancel">${o.cancelText || '取消'}</button>
      </div>`;
    h.show();
    closeHint(false);
  }

  // ================= 現在可以跳提醒嗎（綁定提示卡、換瀏覽器提醒共用）=================
  // 雲端比對結算完，而且更新公告、歡迎回來、新手提示、補償、慶祝、事件卡、面板都沒有開著或在排隊，也沒有在參觀別人的店
  function calm() {
    if (hintNow || modalOpen() || sheetKind || newsUnseen() || Gate.halted || Tab.idle || !$('#bindCard').classList.contains('hidden')) return false;
    const a = Sync.status();
    if (!a.reconciled || !a.settled) return false;
    if (typeof FixUI !== 'undefined' && (FixUI.showing || FixUI.queue.length)) return false;
    if (typeof LiveUI !== 'undefined' && LiveUI.showing) return false;
    if (typeof FbUI !== 'undefined' && FbUI.isOpen) return false;
    if (typeof MgrUI !== 'undefined' && MgrUI.wantReport) return false;
    if (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending)) return false;
    if (typeof P8UI !== 'undefined' && P8UI.busy) return false;
    if (typeof P10UI !== 'undefined' && P10UI.cardOpen) return false;
    if (typeof HelpUI !== 'undefined' && (HelpUI.cardOpen || HelpUI.inboxOpen)) return false;
    if (typeof RaidUI !== 'undefined' && (RaidUI.dispatching || RaidUI.cutting || RaidUI.resultOpen || RaidUI.hitOpen || RaidUI.titleCardOpen)) return false;
    if (typeof Hall !== 'undefined' && Hall.busy) return false;
    return !(typeof SocialUI !== 'undefined' && SocialUI.visiting);
  }
  // 請瀏覽器盡量不要自動清掉這個網站的資料：成不成功都不影響遊戲，也不能當成保證（iPhone 不一定有用），所以畫面上不提
  function askKeep() { try { const p = navigator.storage.persist(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 不支援：忽略 */ } }
  const dayNow = () => { const t = Cloud.serverEstimate(); return t == null ? '' : Cloud.twDay(t); };
  const laterDay = () => { const d = dayNow(), t = st().gameStartTime; return !!d && t > 0 && d > Cloud.twDay(t); };   // 開局那天以後的日子（跟遊戲的一天一樣，早上 5 點換日）

  // ================= 綁定提示卡（訪客才有，可關閉；三個時機各一次）=================
  // 有進度了 bindPrompt → 開到第 4 張桌 bindTable4 → 隔天以後回來 bindDay2。看過就記進 seenHints（不加存檔欄位）
  const BIND_TXT = {
    bindPrompt: ['綁定 Google 帳號，換手機也能接著玩', '現在是訪客，進度只存在這台裝置。之後也可以在「設定」分頁綁定。'],
    bindTable4: ['已經有 4 張桌了，先綁定 Google 吧', '現在是訪客。太久沒開，手機可能自動清掉進度，綁定後就找得回來。'],
    bindDay2: ['歡迎回來！綁定 Google 保住進度', '現在是訪客。太久沒開，手機可能自動清掉進度，綁定後就找得回來。'],
  };
  let cardStage = '';                                       // 現在開著哪一張
  // 上一張什麼時候關的（伺服器時間）：存在這台裝置，重新整理也記得；不進存檔。同一天最多一張，兩張至少隔 bindPromptGapMin 分鐘
  function cardRest() {
    const now = Cloud.serverEstimate();
    if (now == null) return false;
    try {
      const x = JSON.parse(Seen.get(AC().bindCardKey) || 'null');
      if (!x || x.uid !== Sync.status().uid || !(x.at > 0)) return false;   // 換了一個訪客：重新算
      return Cloud.twDay(x.at) === Cloud.twDay(now) || Math.abs(now - x.at) < AC().bindPromptGapMin * 60000;
    } catch (e) { return false; }
  }
  function bindStage() {
    const a = Sync.status(), s = st(), c = AC(), seen = id => s.seenHints.includes(id);
    if (!a.uid || !a.anon || !a.reconciled) return '';
    if (!seen('bindPrompt') && bindDue()) return 'bindPrompt';
    if ((s.playSec || 0) < c.bindPromptMinPlayMin * 60) return '';
    if (!seen('bindTable4') && s.tables.length >= c.bindPromptTables2) return 'bindTable4';
    if (!seen('bindDay2') && laterDay()) return 'bindDay2';
    return '';
  }
  function checkBindPrompt() {
    const card = $('#bindCard');
    if (!card.classList.contains('hidden')) {               // 開著時打開面板（會蓋住面板下面的按鈕）、去參觀、跳出別的視窗、已經綁好了：先收起來，不算看過
      if (sheetKind || modalOpen() || (typeof SocialUI !== 'undefined' && SocialUI.visiting) || Sync.status().anon === false) tuckBind();
      return;
    }
    if (inApp()) return;                                    // LINE、FB、IG 裡面綁不了：改用 showInApp 說明
    const k = bindStage();
    if (!k || !calm() || cardRest()) return;
    cardStage = k;
    card.querySelector('.bind-t').textContent = BIND_TXT[k][0];
    card.querySelector('.bind-s').textContent = BIND_TXT[k][1];
    card.classList.remove('hidden');
  }
  function tuckBind() { $('#bindCard').classList.add('hidden'); }

  // ================= 從 LINE、FB、IG 裡面打開（P13j）=================
  // Google 不給這種內建瀏覽器登入 → 綁不了；換瀏覽器又是全新的店，進度帶不過去。所以新玩家一開始就提醒，已經玩出進度的要講實話
  // 看過記進 seenHints：inappNew（還沒有進度時）、inappOld（有進度了）
  function inApp() {
    const ua = navigator.userAgent || '';
    return / Line\//.test(ua) ? 'LINE' : /Instagram/.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? (/messenger/i.test(ua) ? 'Messenger' : 'Facebook') : '';
  }
  const hasProg = () => { const s = st(), c = AC(); return s.tables.length > 1 || s.lifetimeEarned >= c.progressMinLifetime || (s.playSec || 0) >= c.bindPromptMinPlayMin * 60; };
  // 給別人或別的瀏覽器開的網址：加 openExternalBrowser=1，LINE 會自動改用外面的瀏覽器開；網址上其他東西不帶
  const shareUrl = () => location.href.split(/[?#]/)[0] + '?openExternalBrowser=1';
  function checkInApp() {
    if (!inApp()) return;
    const a = Sync.status(), s = st(), seen = id => s.seenHints.includes(id);
    if (!a.uid || !a.anon || seen('inappOld') || !calm()) return;
    // 一開始提醒過、選了「先在這裡玩」：玩久了或隔天回來，再講一次實話
    if (seen('inappNew') && !(hasProg() && ((s.playSec || 0) >= AC().bindPromptPlayMin * 60 || laterDay()))) return;
    showInApp(hasProg() ? 'old' : 'new');
  }
  // 新玩家剛打開：「換瀏覽器」提醒要排在新手提示前面，等登入、比對雲端最多 inAppWaitSec 秒
  function inAppHold() {
    if (!inApp() || performance.now() - bootAt > AC().inAppWaitSec * 1000) return false;
    const s = st(), a = Sync.status();
    return !s.seenHints.includes('inappNew') && !s.seenHints.includes('inappOld') && !(a.uid && !a.anon);
  }
  // 按了「綁定 Google」「登入其他帳號」（js/sync.js）：在內建瀏覽器裡 → 說明原因和做法，回傳 true
  function blockInApp() {
    if (!inApp()) return false;
    showInApp(Sync.status().anon === false ? 'login' : 'bind');
    return true;
  }
  // kind：'new' 還沒有進度、'old' 已經有進度、'bind' 訪客按了綁定、'login' 已綁定的人按了登入其他帳號（進度在帳號裡，不說帶不過去）
  function showInApp(kind) {
    const app = inApp(), url = shareUrl(), m = $('#modal'), at = performance.now();
    const lose = '<div class="iab-lose px">換瀏覽器會是<b>一間新的店</b>，<br>這裡的進度<b>帶不過去</b>。</div>';
    const T = {
      new: ['換個瀏覽器再玩', `<p>你是從 ${app} 裡面打開的。這裡<b>不能綁定 Google</b>，太久沒開，進度可能會不見。</p><p>最好現在就改用 <b>Safari 或 Chrome</b>，從那邊開始玩。</p>`, '先在這裡玩'],
      old: ['這裡不能綁定', `<p>你現在是在 ${app} 裡面玩。這裡<b>不能綁定 Google</b>，太久沒開，手機可能自動清掉進度。</p>${lose}<p>想玩久一點，可以早點改用 <b>Safari 或 Chrome</b>，開新的店再綁定 Google。</p>`, '先在這裡玩'],
      bind: ['這裡不能綁定', `<p>Google 不給人在 ${app} 裡面登入，所以這裡綁不了。要綁定，請改用 <b>Safari 或 Chrome</b> 開遊戲。</p>${lose}<p class="iab-sml">以前綁定過的話，在那邊登入同一個帳號，就能接著玩那一份。</p>`, '知道了'],
      login: ['這裡不能登入', `<p>這裡不能登入 Google，請改用 <b>Safari 或 Chrome</b>，登入同一個帳號就能接著玩。</p>`, '知道了'],
    }[kind];
    tuckBind();
    const h = takeModal({ onClick: e => {
      const b = e.target.closest('[data-iab]');
      if (!b || performance.now() - at < AC().dialogGuardMs) return;      // 視窗剛跳出來：連點不算
      seen();
      if (b.dataset.iab === 'copy') { copy(); return; }
      askKeep();
      h.close();
    } });
    m.innerHTML = `<div class="dlg iab"><div class="ribbon px">${T[0]}</div>${T[1]}
      <div class="iab-msg hidden" role="status"></div><div class="iab-url px hidden">${esc(url)}</div>
      <button class="btn btn-felt px" data-iab="copy">複製網址</button><button class="btn btn-ghost px" data-iab="stay">${T[2]}</button></div>`;
    h.show();
    closeHint(false);
    const box = m.firstElementChild, msg = box.querySelector('.iab-msg'), field = box.querySelector('.iab-url');
    const seen = () => { if (kind === 'login') return; const s = st(), id = hasProg() ? 'inappOld' : 'inappNew'; if (!s.seenHints.includes(id)) { s.seenHints.push(id); Game.save(); } };
    const say = t => { msg.textContent = t; msg.classList.remove('hidden'); };
    const done = () => { field.classList.add('hidden'); say('網址複製好了。打開 Safari 或 Chrome，貼到網址列就能開。'); };
    const manual = () => { field.classList.remove('hidden'); say('這裡不能自動複製。請長按下面的網址，選「複製」，再貼到 Safari 或 Chrome。'); };
    // 剪貼簿不准用（或一直沒回應）→ 試舊的複製方式 → 還是不行就把網址顯示出來，讓玩家自己長按
    const old = () => {
      let ok = false;
      try { const t = document.createElement('textarea'); t.value = url; t.readOnly = true; t.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px'; box.appendChild(t); t.focus(); t.setSelectionRange(0, url.length); ok = document.execCommand('copy') === true; t.remove(); } catch (e) { ok = false; }
      (ok ? done : manual)();
    };
    const copy = () => {
      let end = false;
      const once = f => () => { if (!end) { end = true; f(); } };
      const fall = once(old);
      try { navigator.clipboard.writeText(url).then(once(done), fall); setTimeout(fall, 1500); } catch (e) { fall(); }
    };
    field.addEventListener('click', () => { try { getSelection().selectAllChildren(field); } catch (e) { /* 長按一樣可以選 */ } });
  }

  // 「有進度了但還沒綁定 Google」：綁定提示卡、設定橘點共用同一個條件
  function bindDue() {
    const a = Sync.status(), s = st(), c = AC();
    if (!s || !a.uid || !a.anon || !a.reconciled) return false;
    const play = s.playSec || 0;
    return (s.tables.length >= c.bindPromptTables && play >= c.bindPromptMinPlayMin * 60) || play >= c.bindPromptPlayMin * 60;
  }
  // 設定橘點：打開過設定就消失（記在這台裝置的另一個位置，不進存檔；換一個訪客帳號會再提醒一次）
  function bindDot() { return bindDue() && Seen.get(AC().bindDotKey) !== Sync.status().uid; }
  function markBindDot() { if (bindDue()) Seen.set(AC().bindDotKey, Sync.status().uid); }

  // ================= 登出、刪除帳號的確認視窗（美術規範 28-4；防誤按）=================
  // 綠色大鈕一律是「不要做」。這裡只管問；真的登出、刪除照舊在 js/sync.js（該重新登入 Google 的還是要）
  // o：{ title, red, body, btns:[{ k, t, cls, wait }], on:{ k: 函式 } }；wait＝幾秒後才能按
  function openDlg(o) {
    const m = $('#modal'), at = performance.now();
    const h = takeModal({ onClick: e => {
      const b = e.target.closest('[data-dlg]');
      if (!b || b.disabled || performance.now() - at < AC().dialogGuardMs) return;   // 視窗剛跳出來：連點不算
      h.close();
      const f = (o.on || {})[b.dataset.dlg];
      if (f) f();                                                         // 同步呼叫：開 Google 視窗才不會被瀏覽器擋
    } });
    m.innerHTML = `<div class="dlg"><div class="ribbon${o.red ? ' red' : ''} px">${o.title}</div>${o.body}
      ${o.btns.map(x => `<button class="btn ${x.wait ? 'btn-off num' : x.cls} px" data-dlg="${x.k}"${x.wait ? ' disabled' : ''}>${x.wait ? `${x.t}（${x.wait} 秒後可按）` : x.t}</button>`).join('')}</div>`;
    h.show();
    closeHint(false);
    const box = m.firstElementChild;
    o.btns.filter(x => x.wait).forEach(x => {
      const b = box.querySelector(`[data-dlg="${x.k}"]`);
      const tm = setInterval(() => {
        if (!h.alive()) { clearInterval(tm); return; }                      // 視窗關了、被別的彈窗換掉
        const left = Math.ceil(x.wait - (performance.now() - at) / 1000);
        if (left > 0) { setText(b, `${x.t}（${left} 秒後可按）`); return; }
        clearInterval(tm); b.disabled = false; b.className = 'btn ' + x.cls + ' px'; setText(b, x.t);
      }, 200);
    });
  }
  function askSignOut() {
    const a = Sync.status();
    if (!a.uid || a.deleting) { Sync.signOut(); return; }                 // 沒連上、正在刪除：照舊由 sync.js 處理
    if (a.anon) openDlg({
      title: '你還沒綁定', red: true, body: '<p>現在是訪客，登出後<br><b class="bad">這份進度會消失，找不回來。</b></p>',
      btns: [{ k: 'bind', t: '先綁定 Google', cls: 'btn-felt' }, { k: 'no', t: '取消', cls: 'btn-ghost' }, { k: 'go', t: '不要進度了，登出', cls: 'btn-ghost bad sml' }],
      on: { bind: () => Sync.bindGoogle(), go: () => Sync.signOut(a.uid) },
    });
    else openDlg({
      title: '要登出嗎？', body: '<p>進度存在你的 Google 帳號裡，<br>之後登入就能接著玩。</p>',
      btns: [{ k: 'no', t: '先不要', cls: 'btn-felt' }, { k: 'go', t: '登出', cls: 'btn-ghost' }],
      on: { go: () => Sync.signOut(a.uid) },
    });
  }
  function askDelete() {
    const a = Sync.status(), s = st();
    if (!a.uid || a.deleting) { Sync.deleteAccount(); return; }
    const lose = [`金幣 ${Fmt.num(s.coins)}、${s.tables.length} 張撲克桌`,
      [typeof Casino !== 'undefined' && Casino.anyOpen() ? '娛樂桌' : '', p9On() && Dealers.list().length ? '荷官' : '', typeof Cat !== 'undefined' && Cat.on() && Cat.roster().length ? '店貓' : ''].filter(Boolean).join('、'),
      a.anon ? '' : '好友、排行榜名次'].filter(Boolean);
    const last = () => openDlg({
      title: '最後確認', red: true, body: `<p>真的要把「${esc(typeof Social !== 'undefined' ? Social.clubName() : '你的俱樂部')}」<br>永久刪除嗎？</p>`,
      btns: [{ k: 'no', t: '不刪，回去玩', cls: 'btn-felt' }, { k: 'go', t: '永久刪除', cls: 'btn-ghost bad' }],
      on: { go: () => Sync.deleteAccount(a.uid) },
    });
    openDlg({
      title: '刪除帳號', red: true, body: `<p>刪掉就<b class="bad">救不回來</b>，這些都會消失：</p><div class="lose num px">${lose.join('<br>')}</div>`,
      btns: [{ k: 'no', t: '先不要', cls: 'btn-felt' }, { k: 'next', t: '繼續刪除', cls: 'btn-ghost bad', wait: AC().deleteWaitSec }],
      on: { next: last },
    });
  }
  function closeBindCard(bind) {
    const s = st(), ids = [cardStage || 'bindPrompt'];
    if (bindDue()) ids.push('bindPrompt');                                  // 條件已經到了的，這一張一起算看過，不要接著又跳
    if (s.tables.length >= AC().bindPromptTables2) ids.push('bindTable4');
    ids.forEach(id => { if (!s.seenHints.includes(id)) s.seenHints.push(id); });
    cardStage = '';
    const at = Cloud.serverEstimate();
    if (at != null) Seen.set(AC().bindCardKey, JSON.stringify({ uid: Sync.status().uid, at }));
    tuckBind();
    Game.save();
    if (bind) Sync.bindGoogle(); else askKeep();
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
  // 俱樂部裡的東西：沒開俱樂部 → 指底部「俱樂部」；開著但停在別的小分頁 → 指那顆小分頁；都對了 → 指那一列
  const inClub = (tab, sel) => sheetKind !== 'club' ? '.tab[data-tab="club"]' : '#sheet ' + (clubTab === tab ? sel : `[data-act="clubTab"][data-v="${tab}"]`);
  const firstTableWhere = f => Math.max(0, st().tables.findIndex(f));
  // 指著面板按鈕的提示：桌子面板開著 → 只看那張桌；沒開 → 第一張符合的桌。沒有＝−1（企劃 20 第 175-4 節：買得起、按得到才出現）
  function hintTi(f) {
    if (sheetKind === 'table') { const t = st().tables[sheetTable]; return t && f(t) ? sheetTable : -1; }
    return st().tables.findIndex(f);
  }
  const rich = c => st().coins + 1e-6 >= c;
  const canLevel = t => t.tableLevel < Game.levelCap(t) && rich(Game.tableLevelCost(t, t.tableLevel));
  const canDealer = t => rich(Game.dealerCost(t));                                   // 代班荷官、滿級＝Infinity
  const canSeat = t => t.serviceLv < Game.seatCap(t) && rich(Game.serviceCost(t));
  const canTier = t => { const x = Game.tierUpState(t); return x.ok && rich(x.cost); };
  const lvMs = () => CONFIG.upgrades.tableLevel.milestones[0];
  const HINTS = [
    { id: 'start', when: () => true, text: () => CONFIG.hints.start, target: () => ({ map: Scene.tablePoint(0) }) },
    { id: 'firstRake', when: () => st().flags.firstRake && st().tables[0].tableLevel === 1 && canLevel(st().tables[0]), text: () => CONFIG.hints.firstRake, target: () => ({ map: Scene.tablePoint(0) }) },   // 已經自己升過就不用教
    { id: 'dealer', when: () => Game.dealerVisible() && hintTi(canDealer) >= 0, text: () => p9On() ? dealerHintText() : CONFIG.hints.dealer, target: () => ({ el: '[data-row="dealer"]', map: Scene.tablePoint(Math.max(0, hintTi(canDealer))) }) },
    { id: 'milestone', when: () => st().tables.some(t => t.tableLevel >= lvMs() && t.tierId === 1), text: () => fill(Game.tierUpVisible() ? CONFIG.hints.milestoneOpen : CONFIG.hints.milestone, { lv: lvMs(), need: Fmt.num(tierNeed()) }), target: () => ({ map: Scene.tablePoint(firstTableWhere(t => t.tableLevel >= lvMs() && t.tierId === 1)) }) },
    { id: 'newTable', when: () => st().tables.length === 1 && st().coins >= CONFIG.unlocks.newTableHintCoins && rich(Game.newTableCost()), text: () => CONFIG.hints.newTable, target: () => ({ map: Scene.emptyPoint(), scrollEmpty: true }) },
    { id: 'service', when: () => Game.serviceVisible() && hintTi(canSeat) >= 0,   // 這級還不能升（座椅上限 0）、買不起時不跳，免得指向灰按鈕
       text: () => p9On() ? CONFIG_P5.hints.seat : CONFIG.hints.service, target: () => ({ el: '[data-row="service"]', map: Scene.tablePoint(Math.max(0, hintTi(canSeat))) }) },
    { id: 'heat', when: () => Game.heatVisible(), text: () => Game.p4On() ? CONFIG_P4.hints.heatOnly : CONFIG.hints.heat, target: () => ({ el: Game.p4On() ? '#p4Heat' : '#heatWrap' }) },
    // P13g 升盲門檻：第一次被擋（指著「還差」那排）、第一次升盲成功（指著升盲那格）
    { id: 'gateBlocked', html: true, when: () => Game.gateOn() && !!sheetKind && !!$('#sheet .blind.gated .need-row:not(.hidden)') && gateBlockedReady(), text: () => fill(CONFIG.hints.gateBlocked, { andSeat: Game.serviceVisible() ? `和<span class="need-ic">${seatName()}</span>` : '' }), target: () => ({ el: '#sheet .need-row:not(.hidden)' }) },
    { id: 'gateTierUp', when: () => Game.gateOn() && !!st().flags.gateTierUp && !!sheetKind && !!$('#sheet .blind'), text: () => fill(CONFIG.hints.gateTierUp, { andSeat: Game.serviceVisible() ? '和' + seatName() : '' }), target: () => ({ el: '#sheet .blind' }) },
    { id: 'tierUp', when: () => !st().tables.some(t => t.tierId > 1) && hintTi(canTier) >= 0, text: () => { const t = CONFIG.tiers[1]; return fill(CONFIG.hints.tierUp, { name: t.name, sb: t.sb, bb: t.bb }); }, target: () => ({ el: '[data-row="blind"]', map: Scene.tablePoint(Math.max(0, hintTi(canTier))) }) },
    { id: 'fivePlayer', when: () => st().tables.some(t => Game.tierOf(t).minPlayers >= 5), text: () => CONFIG.hints.fivePlayer, target: () => ({ map: Scene.tablePoint(firstTableWhere(t => Game.tierOf(t).minPlayers >= 5)) }) },
    { id: 'timeSlots', when: () => Game.timeSlotsUnlocked(), text: () => CONFIG.hints.timeSlots, target: () => ({ el: '#clockBox' }) },
    // ---- P4 新提示（企劃第 18 節）----
    { id: 'bigPot', p4: true, when: () => st().flags.firstBigPot, text: () => CONFIG_P4.hints.bigPot, target: () => ({ bottom: true }) },
    { id: 'eventsUnlock', also: 'repIntro', p4: true, when: () => !!st().events.pending && !$('#p4Env').classList.contains('hidden'), text: () => CONFIG_P4.hints.eventsUnlock, target: () => ({ el: '#p4Env' }) },
    { id: 'codexUnlock', p4: true, when: () => Game.codexGotCount() > 0, text: () => { const ty = CONFIG_P4.guests.types.find(t => P4.got(t.id)); return fill(CONFIG_P4.hints.codexUnlock, { guest: ty.name, n: P4.needOf(ty) }); }, target: () => ({ el: inClub('fame', '[data-act="codex"]') }) },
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
      text: () => CONFIG_P5.hints.market, target: () => ({ el: sheetKind === 'table' ? '#sheet [data-act="market"]' : inClub('ops', '[data-act="market"]') }) },
    { id: 'manager', p4: true, when: () => p9On() && Dealers.managerUnlocked() && !st().manager, text: () => CONFIG_P5.hints.manager,
      target: () => ({ el: sheetKind === 'mgr' ? '#sheet [data-act="hireMgr"]' : inClub('ops', '[data-row="manager"]') }) },
    // ---- 今晚主桌：剛開放指著入口、第一場收下後指著左上角小條（企劃 21 第 190 節）。公告、方針、小提示都過了才出 ----
    { id: 'mtOpen', w: 230, html: true, when: () => mtGuide('open'), text: () => `<span class="mt-h">${CONFIG_MAINTABLE.text.open.hint}</span>`, target: () => ({ el: '.mt-ent-b' }) },
    { id: 'mtBuf', w: 230, html: true, over: true, when: () => mtGuide('buf'), text: () => `<span class="mt-h">${CONFIG_MAINTABLE.text.teachMap}</span>`, target: () => ({ el: '.mt-buf' }) },
    { id: 'bbj', when: () => p8jp() && Jackpot.unlocked() && Jackpot.running(), text: () => CONFIG_P5.hints.bbj, target: () => ({ el: '#bbjChip' }) },
    { id: 'bbjHit', when: () => p8jp() && st().bbj.hits > 0 && !st().bbj.hist.every(r => r.offline), text: () => CONFIG_P5.hints.bbjHit, target: () => ({ el: '#bbjChip' }) },
    { id: 'bbjOffline', when: () => p8jp() && st().bbj.hist.some(r => r.offline) && !modalOpen(), text: () => CONFIG_P5.hints.bbjOffline, target: () => ({ el: '#bbjChip' }) },
    { id: 'bar', when: () => p8food() && Food.barUnlocked() && !Food.built('bar'), text: () => CONFIG_P5.hints.bar, target: () => ({ el: inClub('ops', '[data-act="food"]') }) },
    { id: 'kitchen', when: () => p8food() && Food.kitchenUnlocked() && !Food.built('kitchen') && Scene.annexAnimDone(), text: () => CONFIG_P5.hints.kitchen, target: () => ({ map: Scene.annexPoint() }) },
    { id: 'lateNight', when: () => p8food() && Food.lateOn() && Scene.annexAnimDone(), text: () => CONFIG_P5.hints.lateNight, target: () => ({ map: Scene.annexPoint() }) },
    // ---- P12b 踢館：段位 3 第一次（企劃第 64 節）----
    { id: 'raidUnlock', when: () => typeof RaidGame !== 'undefined' && RaidGame.on() && st().fameTierLv >= CONFIG_RAID.unlockFameLv, text: () => CONFIG_RAID.text.unlock,
      target: () => ({ el: inClub('ops', '[data-row="raid"]') }) },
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
  const mtGuide = k => typeof MtEntry !== 'undefined' && MtEntry.guide() === k && !newsUnseen() && !(Scene.atLeft && Scene.atLeft()) && !(typeof P10UI !== 'undefined' && (P10UI.policyWaiting || P10UI.cardOpen)) && $('#toast').classList.contains('hidden');
  const casinoOn = () => typeof Casino !== 'undefined' && Casino.on();
  const hiOn = () => typeof HiCasino !== 'undefined' && HiCasino.on() && !!st();
  // P9：「荷官{name}越熟練…點{pron}升級」用 1 號桌（或第一張有正式荷官的桌）的荷官
  function dealerHintText() {
    const t = st().tables[hintTi(canDealer)];
    const d = (t && Dealers.dealerOf(t)) || Dealers.list().find(x => typeof x.at === 'number') || Dealers.list()[0];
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
  let lastHint = '', hintIdle = 0;   // 上一則提示、它關掉後畫面開著過了幾秒（frame 累加；切到背景、太久沒碰停住時不跑）
  // 剛開始玩：兩則不同的提示至少隔 20 秒（同一則被視窗打斷後再出現不算）
  function tooSoon(h) {
    const E = CONFIG.proto.earlyHint;
    return !!lastHint && lastHint !== h.id && hintIdle < E.gapSec && (st().playSec || 0) < E.playMin * 60;
  }
  function checkHints() {
    if (hintNow || inAppHold() || modalOpen() || performance.now() < hintWaitUntil || !$('#bindCard').classList.contains('hidden')) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;   // 升段慶祝、事件卡、圖鑑詳細卡開著時不出提示
    if (typeof P8UI !== 'undefined' && P8UI.busy) return;   // P8 彩池開出、分配畫面開著時不出提示
    if (typeof Hall !== 'undefined' && Hall.busy) return;   // P13g 剪綵進行中不出提示
    if (typeof SocialUI !== 'undefined' && SocialUI.visiting) return;   // 參觀別人的店時不出自己的提示（會蓋在參觀畫面上）
    const s = st();
    const h = HINTS.find(eligible);
    if (!h || tooSoon(h)) return;
    // 面板打開時，只出「指向面板裡按鈕」的提示；指向地圖的等面板關掉再出
    if (sheetKind) {
      const sel = h.target().el;
      if (!sel || !$('#sheet').querySelector(sel)) return;
    }
    // P13a：鏡頭停在左欄時，指向主店地圖的提示先不出，等玩家回到主店再出。
    // （以前會自動把鏡頭滑回主店，玩家正要點左欄的按鈕時畫面被拉走、點到地圖上別的東西 → 拿掉，鏡頭只由玩家自己動）
    if (!/^left/.test(h.id) && Scene.atLeft && Scene.atLeft()) { const t0 = h.target(); if (t0.map || t0.scrollEmpty) return; }
    hintNow = h; lastHint = h.id; hintIdle = 0;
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
    showInSheet(tg.el);
    placeHint();
  }
  // 俱樂部面板比較矮：提示要指的那一列在看不到的地方時，先捲進來
  function showInSheet(sel) {
    const sh = $('#sheet'), t = sel && PG.includes(sheetKind) ? sh.querySelector(sel) : null;
    if (!t) return;
    const a = sh.getBoundingClientRect(), b = t.getBoundingClientRect();
    if (b.bottom > a.bottom - 8) sh.scrollTop += b.bottom - a.bottom + 16;
    else if (b.top < a.top + 8) sh.scrollTop -= a.top - b.top + 16;
  }
  function placeHint() {
    if (!hintNow) return;
    const el = $('#hint');
    const app = $('#app').getBoundingClientRect();
    const tg = hintNow.target();
    const bw = Math.min(hintNow.w || 300, app.width - 24);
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
    // （over：指著左上角今晚主桌小條的那一則不讓開，標籤先隱藏，箭頭才對得準）
    const bf = hintNow.over ? null : document.querySelector('#mapLayer .tag.buff.left');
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
      if (hintNow.also && !st().seenHints.includes(hintNow.also)) st().seenHints.push(hintNow.also);   // 同一件事在別處的說明也算看過（信封提示 → 事件卡上的好口碑說明）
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

  // ================= 第一次買得起的按鈕輕閃 3 下（企劃 20 第 175-4 節第 5 點）=================
  // 每種按鈕一輩子一次，記在 seenHints：glow_level 牌桌等級、glow_table 開新桌、glow_tier 升盲注。glow_on＝這份進度已經整理過（下面那段）
  const GLOW = { glow_level: '#sheet [data-act="level"]', glow_tier: '#sheet [data-act="tier"]', glow_table: '#mapLayer .slot-btn[data-act="newTable"]' };
  // 更新前就在玩的人：買過的、早就買得起的、玩超過 15 分鐘的都算看過，不補閃
  function initGlow() {
    const s = st(), h = s.seenHints, seen = id => { if (!h.includes(id)) h.push(id); };
    if (h.includes('glow_on')) return;
    if (!s.isNew) {
      const t = s.tables[0], old = s.tables.length > 1 || (s.playSec || 0) >= CONFIG.proto.earlyHint.playMin * 60;
      if (old || t.tableLevel > 1 || canLevel(t)) seen('glow_level');
      if (old || rich(Game.newTableCost())) seen('glow_table');
      if (old || t.tierId > 1 || canTier(t)) seen('glow_tier');
    }
    seen('glow_on');
  }
  function checkGlow() {
    initGlow();   // 中途換了一份進度（還原、雲端）也先整理，平常只是看一眼有沒有 glow_on
    const h = st().seenHints, ids = Object.keys(GLOW).filter(id => !h.includes(id));
    if (!ids.length || modalOpen() || (typeof SocialUI !== 'undefined' && SocialUI.visiting)) return;   // 參觀別人的店、視窗開著：先不閃
    if ((typeof P4UI !== 'undefined' && P4UI.busy) || (typeof P8UI !== 'undefined' && P8UI.busy) || (typeof Hall !== 'undefined' && Hall.busy)) return;
    ids.forEach(id => {
      if (id === 'glow_table' ? !!sheetKind : sheetKind !== 'table') return;
      const b = $(GLOW[id]);
      if (!b || !b.classList.contains('btn-gold')) return;                 // 金色＝買得起
      const r = b.getBoundingClientRect(), box = (id === 'glow_table' ? $('#map') : $('#sheet')).getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) return;                // 還沒捲到看得見的地方：看得到再閃
      h.push(id);
      b.dataset.a2glow = '1';                                              // 用屬性：class 會被每次刷新蓋掉
      setTimeout(() => { delete b.dataset.a2glow; }, 1800);
      Game.save();
    });
  }

  // ================= 小提示訊息 =================
  let toastTimer = 0;
  // kind（P11c）：'ok' 綠框（成為好友）、'mute' 灰框（刪好友）；沒給＝一般黃銅框
  // ms：停多久，沒給＝1.8 秒。有給＝長一點的句子，放不下時會換行
  function toast(msg, kind, ms) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.toggle('ok', kind === 'ok');
    el.classList.toggle('mute', kind === 'mute');
    el.classList.toggle('mt-wrap', kind === 'wrap');   // 今晚主桌的長句子：排兩行、多留一下
    el.classList.toggle('warn', kind === 'warn');   // P12 橘框提示（借出王牌荷官）
    el.classList.toggle('low', !$('#sheet').classList.contains('hidden'));   // 面板開著：提示條改到畫面底部，不擋頁籤
    el.classList.toggle('abv', PG.includes(sheetKind) || PAGE.includes(sheetKind) || sheetKind === 'rank');   // 底部四格按得到的面板：提示條放在分頁列上面
    el.classList.toggle('a2-long', !!ms);
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms || (kind === 'wrap' ? 3200 : 1800));
  }

  // 打開遊戲時有名字不能用、換回原名（js/social.js noteDropped）→ 等其他視窗都收好，提示一次。連不上雲端時最多等 30 秒
  let nameWait = 0;
  function checkNameNote() {
    if (typeof Names === 'undefined' || !Names.dropped) return;
    nameWait++;
    const free = !modalOpen() && !newsUnseen() && !(typeof SocialUI !== 'undefined' && SocialUI.visiting) && !(typeof P4UI !== 'undefined' && P4UI.busy);
    if (!calm() && !(free && nameWait > 150)) return;
    Names.seeDropped();
    toast(CONFIG_CHARS.hints.namesDropped, null, 5000);
    Game.save();
  }

  // ================= 初始化 =================
  function init() {
    initGlow();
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
    let lastTab = '', lastTabAt = -1e9;
    document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => {
      const n = tab.dataset.tab, now = performance.now();
      if (n === lastTab && now - lastTabAt < AC().tapGuardMs) return;     // 同一格連點兩下：不要剛打開又關掉
      lastTab = n; lastTabAt = now;
      if (n === 'tables') closeSheet();
      else if (sheetKind === n) closeSheet();
      else if (n === 'club' && sheetKind && tabOf(sheetKind) === 'club') openSheetKind('club');   // 在俱樂部的小頁、圖鑑、人力市場…：回俱樂部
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
    if (kind === 'club') folds.clear();
    dressSheet(kind);
    renderSheet(true);
    sh.scrollTop = 0;
    if (kind === 'casino') Scene.focusCasino(ti, sh.getBoundingClientRect().height);
    setTab(tabOf(kind));
  }

  // 每幀更新
  let slowAcc = 0;
  function frame(dtMs) {
    updateHud();
    nextTop();       // 等答案的視窗被換掉了：馬上拿回來
    nextOffline();   // 排隊中的「歡迎回來」：前面的視窗一關就先出，排在經理紀錄、公告、方針之前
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
    if (typeof MainTableUI !== 'undefined') MainTableUI.frame(dtMs);   // 今晚主桌：牌局播放
    if (typeof MtEntry !== 'undefined') MtEntry.frame(dtMs);   // 今晚主桌：地圖入口、加成小條
    if (hintNow) placeHint(); else hintIdle += dtMs / 1000;
    slowAcc += dtMs;
    if (slowAcc >= 200) {
      slowAcc = 0;
      if (sheetKind) renderSheet();
      checkNews();
      try { if (typeof NewYear !== 'undefined') NewYear.check(); } catch (e) { console.warn('新年公告', e); }   // 2027 新年煙花公告（畫面閒著才跳一次）；出錯也不擋後面的檢查
      checkInApp();
      checkNameNote();
      checkHints();
      checkBindPrompt();
      checkGlow();
    }
  }

  return {
    init, frame, openTable: i => openSheet('table', i), openCasino: k => openSheetKind('casino', k), btnState, levelRow, seatRow, blindRow, gateHelpHtml, closeSheet, showOffline, showGuestInfo, toast, checkHints, showConflict, showAsk,
    refreshSheet: () => { if (sheetKind) renderSheet(true); },
    takeModal, get welcomeWaiting() { return !!offWait; },
    openSheetKind, modalOpen, calm, hideHint, seeHint, showNews, markNewsSeen, newsUnseen, inApp, blockInApp, bindDot, askSignOut, askDelete,
    get clubTab() { return clubTab; },
    get hintId() { return hintNow ? hintNow.id : null; },
    get newsOpen() { return newsOpen(); },
    get sheetOpen() { return !!sheetKind; },
    get sheetKind() { return sheetKind; },
    get lastSheet() { return lastSheet; },
  };
})();
