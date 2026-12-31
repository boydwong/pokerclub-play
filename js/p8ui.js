// P8 介面：資訊列 BBJ 小看板、彩池開出畫面（j2）、分配畫面（j3）、彩池面板（j4）、餐飲面板（k2）、俱樂部分頁的兩列、離線彈窗的兩列
// 畫面照 design/mockup-p5.html；規則在 js/jackpot.js、js/food.js；數字在 CONFIG_P5（js/config.js）
const P8UI = (() => {
  const $ = sel => document.querySelector(sel);
  const st = () => Game.S;
  const jpOn = () => typeof Jackpot !== 'undefined' && Jackpot.on();
  const foodOn = () => typeof Food !== 'undefined' && Food.on();
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = v => Math.round(v * 100);
  const coinIcon = () => '<canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>';
  const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; paintIcons(el); } };
  const dpr = () => window.devicePixelRatio || 1;
  // 小畫布放大 K 倍（像素風）
  function pxCanvas(w, h, K, draw, bg) {
    const off = document.createElement('canvas'); off.width = w; off.height = h;
    const c = off.getContext('2d'); if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); } draw(c);
    const cv = document.createElement('canvas'); cv.width = w * K * dpr(); cv.height = h * K * dpr(); cv.style.width = w * K + 'px'; cv.style.height = h * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }
  function paintBoard(cv, K, amount, t, flash) {
    const W = P5Px.BBJ.w + 2, H = P5Px.BBJ.h + 2;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    P5Px.drawBoard(off.getContext('2d'), 1, 1, amount, t, flash);
    if (cv.width !== W * K * dpr()) { cv.width = W * K * dpr(); cv.height = H * K * dpr(); cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px'; }
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, cv.width, cv.height); x.drawImage(off, 0, 0, cv.width, cv.height);
  }

  // ================= 資訊列 BBJ 小看板 =================
  let chipShown = -1, chipFrom = 0, chipTo = 0, chipT0 = 0;
  function updateHud() {
    const chip = $('#bbjChip');
    if (!chip) return;
    const show = jpOn() && Jackpot.unlocked();
    chip.classList.toggle('hidden', !show);
    $('.hud-row').classList.toggle('p5', show);
    if (!show) return;
    const pool = st().bbj.pool;
    chip.classList.toggle('hit', !!overlay);
    // 數字跳動：1 秒內滾到新值；開出時先停在開出金額
    const now = performance.now();
    const target = overlay ? hitAmount : pool;
    if (Math.abs(target - chipTo) > 0.5) { chipFrom = chipShown < 0 ? target : chipShown; chipTo = target; chipT0 = now; }
    const k = Math.min(1, (now - chipT0) / 1000);
    chipShown = (target < chipFrom || Scene.reducedMotion) ? target : chipFrom + (chipTo - chipFrom) * k;
    setText($('#bbjPot'), overlay ? '爆了！' : Fmt.num(chipShown));
  }

  // ================= 彩池開出（j2）→ 分配（j3）=================
  let overlay = null, rain = null, splitEl = null, scrimEl = null, hitAmount = null, timer = 0, tick = 0, autoT = 0;
  const queue = [];
  const busy = () => !!(overlay || splitEl);
  // 今晚主桌開著時開出的：先排隊，關掉後才演（held＝還有這種的沒演完，這段時間別的視窗先等）
  let held = false;
  const mtOpen = () => (typeof MainTableUI !== 'undefined' && MainTableUI.isOpen) || (typeof NewYear !== 'undefined' && NewYear.isOpen);   // 新年煙花公告開著時也先排隊
  function pumpHeld() {
    if (!held || busy() || mtOpen() || !$('#modal').classList.contains('hidden')) return;
    if ((typeof P4UI !== 'undefined' && P4UI.busy) || (typeof P10UI !== 'undefined' && P10UI.policyOpen) || (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen)) return;
    if (!queue.length) { held = false; return; }
    const [r, o] = queue.shift(); showHit(r, o);
  }
  // 牌上哪幾張加金框：輸家、贏家各自組成牌型的牌（輸家的兩張手牌一定在裡面）
  function hiOf(hole, board) {
    const all = hole.concat(board).map(HandEval.parse);
    const idx = HandEval.bestFive(all);
    return all.map((_, i) => idx.includes(i));
  }
  // P13c 奧馬哈：一定是 2 張手牌＋3 張公牌（回傳格式同 hiOf：手牌在前、公牌在後）
  function hiOfOmaha(hole, board) {
    const bo = HandEval.bestOmaha(hole.map(HandEval.parse), board.map(HandEval.parse));
    return hole.map((_, i) => bo.hole.includes(i)).concat(board.map((_, i) => bo.board.includes(i)));
  }
  // 哪張桌開出的（撲克桌「3 號桌」；奧馬哈「奧馬哈桌（6 張）」「奧馬哈 2 號（6 張）」）
  const tableText = r => r.x ? XPoker.nameOf(r.xt || 'plo') + '（' + r.x.slice(3) + ' 張）' : r.table + ' 號桌';
  function showHit(rec, opt) {
    opt = opt || {};
    if (busy() || mtOpen()) { queue.push([rec, opt]); held = held || mtOpen(); return; }
    if (typeof UI !== 'undefined') { UI.hideHint(); }
    hitAmount = rec.amount;
    const om = !!rec.x, hf = om ? hiOfOmaha : hiOf, nh = rec.loser.length;
    const lh = hf(rec.loser, rec.board), wh = hf(rec.winner, rec.board);
    const boardHi = rec.board.map((_, i) => lh[nh + i] || wh[nh + i]);
    overlay = document.createElement('div');
    overlay.className = 'bbj-over';
    overlay.innerHTML = `
      <canvas class="bbj-rays"></canvas>
      <div class="bbj-flash"></div>
      <div class="bbj-kick">BAD BEAT JACKPOT</div>
      <div class="bbj-title pop">壞牌彩池開出！</div>
      <canvas class="bbj-big"></canvas>
      ${rec.offline || opt.replay ? `<div class="bbj-off">${rec.offline ? '你不在的時候開出的（' + tableText(rec) + '）' : '重播・' + tableText(rec)}</div>` : ''}
      <div class="hands px">
        <div class="hrow"><span class="lb">公牌</span><canvas data-c="board"></canvas></div>
        <div class="hrow two${om ? ' om' : ''}">
          <div class="hand"><canvas data-c="lose"></canvas><div><span class="who lose">輸家</span><div class="hn">${esc(rec.loserHand)}</div></div></div>
          <div class="vs">輸給</div>
          <div class="hand"><canvas data-c="win"></canvas><div><span class="who win">贏家</span><div class="hn">${esc(rec.winnerHand)}</div></div></div>
        </div>
      </div>
      <button class="btn btn-gold px bbj-go" data-act="bbjGo">看彩池怎麼分 ›</button>`;
    $('#app').appendChild(overlay);
    P5Px.cardsCanvas(overlay.querySelector('[data-c="board"]'), rec.board.map((c, i) => [c, boardHi[i]]), 2);
    P5Px.cardsCanvas(overlay.querySelector('[data-c="lose"]'), rec.loser.map((c, i) => [c, lh[i]]), 2);
    P5Px.cardsCanvas(overlay.querySelector('[data-c="win"]'), rec.winner.map((c, i) => [c, wh[i]]), 2);
    overlay.querySelector('[data-act="bbjGo"]').addEventListener('click', () => toSplit(rec));
    rain = document.createElement('canvas');
    rain.className = 'rain';
    $('#app').appendChild(rain);
    tick = 0;
    drawOverlay(rec);
    clearInterval(timer);
    timer = setInterval(() => { if (!Scene.reducedMotion) tick++; drawOverlay(rec); }, CONFIG.proto.renderFrameMs);
    clearTimeout(autoT);
    autoT = setTimeout(() => { if (overlay) toSplit(rec); }, CONFIG_P5.proto.splitAutoSec * 1000);
  }
  function drawOverlay(rec) {
    if (!overlay) return;
    paintBoard(overlay.querySelector('.bbj-big'), 4, rec.amount, tick, true);
    // 光芒（慢慢轉）
    const rays = overlay.querySelector('.bbj-rays');
    if (rays.width !== 195) { rays.width = 195; rays.height = 220; }
    const c = rays.getContext('2d'), img = c.createImageData(195, 220), cx = 97, cy = 60, rot = tick * 0.05;
    for (let y = 0; y < 220; y++) for (let x = 0; x < 195; x++) {
      const a = Math.atan2(y - cy, x - cx) + rot, band = Math.floor((a + Math.PI * 2) / (Math.PI / 10)) % 2, d = Math.hypot(x - cx, y - cy);
      if (band === 0 && d > 20) { const p = (y * 195 + x) * 4; img.data[p] = 255; img.data[p + 1] = 170; img.data[p + 2] = 60; img.data[p + 3] = Math.max(0, 110 - d * .8); }
    }
    c.putImageData(img, 0, 0);
    drawRain();
  }
  // 金幣雨＋彩紙，蓋滿整個畫面（老闆定案）
  let DROPS = null;
  function drawRain() {
    if (!rain) return;
    const W = Math.round(rain.clientWidth / 2) || 195, H = Math.round(rain.clientHeight / 2) || 370;
    if (rain.width !== W || rain.height !== H) { rain.width = W; rain.height = H; DROPS = null; }
    if (!DROPS) DROPS = Array.from({ length: Math.round(46 * W / 195) }, (_, i) => { const r = Px.rng(900 + i); return { x: Math.floor(r() * (W - 5)), y0: Math.floor(r() * H), v: 2 + Math.floor(r() * 3), big: r() < .45, conf: r() < .3, col: Px.pick(r, ['#FFC23D', '#E04A3A', '#3D7BE0', '#4CAF50', '#FFF1D6', '#9B59D0']), ph: Math.floor(r() * 8) }; });
    const c = rain.getContext('2d'), t = tick;
    c.clearRect(0, 0, W, H);
    if (Scene.reducedMotion) return;
    DROPS.forEach((d, i) => {
      const y = (d.y0 + t * d.v) % (H + 30) - 20, x = d.x + Math.round(Math.sin((t + d.ph) * .3) * 2);
      if (d.conf) { c.fillStyle = Px.OUT; c.fillRect(x - 1, y - 1, 4, 3); c.fillStyle = d.col; c.fillRect(x, y, 2, 1 + ((t + i) % 2)); }
      else if (d.big) P5Px.drawCoin7(c, x, y, (t + d.ph) % 4 === 2);
      else Px.drawCoinPx(c, x, y, (t + d.ph) % 4 === 0);
    });
    for (let k = 0; k < 6; k++) { const r = Px.rng(t * 13 + k); Px.drawSpark(c, Math.floor(r() * W), Math.floor(r() * Math.min(H, 200)), r() < .5); }
  }
  function closeOverlay() {
    clearInterval(timer); clearTimeout(autoT);
    if (overlay) overlay.remove();
    if (rain) rain.remove();
    overlay = null; rain = null;
  }
  function guestCanvas(typeId, seed, K, cheer) {
    const g = Object.assign({}, typeId ? Px.typedLook(typeId, seed) : Px.makeGuest(seed), { cheer: !!cheer, phase: 0 });
    return pxCanvas(16, 18, K, c => Px.drawGuest(c, g, 2, 6, 'front', 0), '#3C2414');
  }
  // 比例條：rec 是同桌只有 2 人的那次（others＝0）時，同桌那段併進底金（同桌 0%、底金 25%），不畫同桌段
  function splitBar(rec) {
    const sp = CONFIG_P5.bbj.split, alone = !!rec && !rec.others;
    const tbl = alone ? 0 : sp.table, seed = alone ? sp.seed + sp.table : sp.seed;
    return `<div class="sp-bar"><i style="width:${pct(sp.loser)}%;background:var(--gold)"></i><i style="width:${pct(sp.winner)}%;background:var(--ok)"></i>${alone ? '' : `<i style="width:${pct(tbl)}%;background:var(--cold)"></i>`}<i style="width:${pct(seed)}%;background:#B5452E"></i></div>
      <div class="sp-legend num"><span style="color:var(--gold)">輸家 ${pct(sp.loser)}%</span><span style="color:var(--ok)">贏家 ${pct(sp.winner)}%</span><span style="color:var(--cold)">同桌 ${pct(tbl)}%</span><span style="color:#E07A6A">底金 ${pct(seed)}%</span></div>`;
  }
  function toSplit(rec) {
    closeOverlay();
    const H = CONFIG_P5.bbj.onHit;
    scrimEl = document.createElement('div'); scrimEl.className = 'scrim p4scrim';
    splitEl = document.createElement('div'); splitEl.className = 'split px';
    splitEl.innerHTML = `
      <div class="sp-head">彩池分配</div>
      <div class="sp-total num">$${Fmt.num(rec.amount)}</div>
      ${splitBar(rec)}
      <div class="sp-row" data-r="lose"><div class="sp-mid"><div class="sp-nm"><span class="who lose">輸家</span>${esc(rec.lName)}</div><div class="sp-why">${esc(rec.loserHand)} 還輸了${Jackpot.badgeSlot(rec.lType) ? '・得到「壞牌傳奇」徽章' : ''}</div></div><div class="sp-amt num" style="color:var(--gold)">+${Fmt.num(rec.shares.loser)}</div></div>
      <div class="sp-row" data-r="win"><div class="sp-mid"><div class="sp-nm"><span class="who win">贏家</span>${esc(rec.wName)}</div><div class="sp-why">${esc(rec.winnerHand)} 贏了這手</div></div><div class="sp-amt num" style="color:var(--ok)">+${Fmt.num(rec.shares.winner)}</div></div>
      ${rec.others
        ? `<div class="sp-row" data-r="tbl"><div class="sp-mid"><div class="sp-nm"><span class="who tbl">同桌</span>其他 ${rec.others} 人平分</div><div class="sp-why">坐在同一桌就有份</div></div><div class="sp-amt num" style="color:var(--cold)">各 +${Fmt.num(rec.each)}</div></div>`
        : `<div class="sp-row" data-r="tbl"><div class="sp-mid"><div class="sp-nm"><span class="who tbl">同桌</span>沒有其他人</div><div class="sp-why">這桌只有兩人，這份留回彩池</div></div><div class="sp-amt num" style="color:#E07A6A">留回 ${Fmt.num(rec.shares.back != null ? rec.shares.back : rec.shares.seed - rec.amount * CONFIG_P5.bbj.split.seed)}</div></div>`}
      <div class="sp-seed num"><span>${rec.others ? '留作下一輪底金' : '留作下一輪底金（含同桌那份）'}</span><b>${Fmt.num(rec.shares.seed)}</b></div>
      <div class="gain"><h4>店裡的收穫</h4><div class="fxs">
        <span class="fx fxu">熱度 +${H.heat}</span><span class="fx fxu">全城話題：來客 ×${H.arrivalMult}（${H.buzzMin} 分鐘）</span>${Game.p4On() ? `<span class="fx fxu">兩位客人圖鑑 見過 +${H.sightBonus}</span>` : ''}</div></div>
      <div class="sp-note">彩池是客人的錢，開出時你的金幣不會增加。</div>
      <button class="btn btn-gold px" data-act="bbjOk">太好了！</button>`;
    const seed = Math.floor(rec.at) || 1;
    splitEl.querySelector('[data-r="lose"]').prepend(guestCanvas(rec.lType, seed, 3, true));
    splitEl.querySelector('[data-r="win"]').prepend(guestCanvas(rec.wType, seed + 1, 3, true));
    // 同桌小人：畫的人數＝其他 N 人（多於 4 人時擠一點）；沒有其他人時畫一疊金幣（留回彩池）
    const on = rec.others || 0, gap = on > 4 ? 5 : 7, tw = Math.max(36, gap * (on - 1) + 9);
    const tc = pxCanvas(tw, 18, 2, c => {
      if (!on) { [[11, 9], [17, 9], [14, 5], [20, 5]].forEach(([x, y]) => Px.drawCoinPx(c, x, y, false)); return; }
      for (let i = 0; i < on; i++) Px.drawGuest(c, Px.makeGuest(seed + 41 + i), 1 + i * gap, 2 + (i % 2), 'front', 0);
    }, '#3C2414');
    tc.dataset.people = on;
    splitEl.querySelector('[data-r="tbl"]').prepend(tc);
    splitEl.querySelector('[data-act="bbjOk"]').addEventListener('click', closeSplit);
    $('#app').appendChild(scrimEl); $('#app').appendChild(splitEl);
  }
  function closeSplit() {
    if (splitEl) splitEl.remove();
    if (scrimEl) scrimEl.remove();
    splitEl = null; scrimEl = null; hitAmount = null;
    Game.save();
    if (queue.length) { const [r, o] = queue.shift(); showHit(r, o); } else held = false;
  }

  // ================= 彩池面板（j4）=================
  const ruleText = {
    AAATT: ['拿到 <b>A 葫蘆帶 T（AAATT）以上</b>，被更大的牌打敗', '以上＝A 葫蘆帶 J／Q／K、四條、同花順'],
    QUADS: ['拿到 <b>四條以上</b>，被更大的牌打敗', '以上＝更大的四條、同花順'],
    QUAD8: ['拿到 <b>四條 8 以上</b>，被更大的牌打敗', '以上＝四條 9～A、同花順'],
  };
  // P13c：開了奧馬哈桌才多一行（短牌桌不參加）
  // 開了奧馬哈 2 號：同一個彩池，門檻各看各的張數，兩張都列
  const omNow = () => { const l = typeof XPoker !== 'undefined' ? XPoker.omTables() : []; return l.map(t => (l.length > 1 ? XPoker.nameOf(t) + '＝' : '') + XPoker.bbjName(t.id)).join('、'); };
  const omLine = () => omNow() ? `<div class="om-rule"><i></i><span>${esc(CONFIG_LEFT.text.bbjOmahaLine)}<b class="om-now">現在：${esc(omNow())}</b></span></div>` : '';
  const mmdd = ms => { const d = new Date(ms || 0); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'); };
  function bbjKey() { const b = st().bbj; return ['bbj', b.dropBB, b.rule, b.hist.length, b.hist[0] ? b.hist[0].at : 0, Jackpot.ruleChangeOk(), omNow()].join('|'); }
  function bbjBuild() {
    const b = st().bbj, C = CONFIG_P5.bbj;
    const seg = C.dropOptionsBB.map(v => `<button class="sg px${b.dropBB === v ? ' on' : ''}" data-act="bbjDrop" data-v="${v}">${v === 0 ? '不辦' : v}<small>${v === 0 ? '&nbsp;' : v === C.defaultDropBB ? '預設' : '個大盲'}</small></button>`).join('');
    const stay = pct(C.stayPenaltyPerBB * b.dropBB);
    const fx = b.dropBB > 0
      ? `<span class="fx fxu">看板吸客：來客約 +${Jackpot.avgAttractOf(b.dropBB)}%</span><span class="fx fxd">客人停留 −${stay}%</span><span class="fx">店的抽水不受影響</span>`
      : '<span class="fx">不辦：不提撥、不會開出、看板不吸客（彩池留著）</span>';
    const rt = ruleText[b.rule] || ruleText.AAATT;
    const ruleSeg = Jackpot.ruleChangeOk() ? `<div class="seg" style="margin-top:6px">${Object.keys(C.rules).map(k => `<button class="sg px${b.rule === k ? ' on' : ''}" data-act="bbjRule" data-v="${k}" style="font-size:13px">${esc(C.rules[k].name)}</button>`).join('')}</div>` : '';
    const hist = b.hist.length ? b.hist.map((r, i) => `<button class="hr" data-act="bbjReplay" data-i="${i}"><span class="hd">${mmdd(r.date)}</span><span class="hh">${tableText(r)}・${esc(r.loserHand)} 輸給${esc(r.winnerHand)}</span><b>${Fmt.num(r.amount)}</b><span class="rp">▶</span></button>`).join('')
      : '<div class="empty">還沒開出過。每一手都有機會！</div>';
    return `<div class="grab"></div>
      <div class="sheet-head"><div><h2>壞牌彩池</h2><div class="sub">金額越大越吸客；開出時分給客人</div></div><button class="x px" data-act="close" aria-label="關閉">×</button></div>
      <div class="pot"><canvas data-k="potBoard"></canvas>
        <div class="pot-st num"><div><span>看板吸客</span><b style="color:var(--ok)" data-k="att"></b></div><div><span>開出次數</span><b data-k="hits"></b></div><div><span>最高一次</span><b data-k="best"></b></div></div></div>
      <div class="sec">每手提撥</div>
      <div class="seg seg4">${seg}</div>
      <div class="fxs" style="margin-top:7px">${fx}</div>
      <div class="sec">怎樣算開出</div>
      <div class="rules"><div><i></i><span>${rt[0]}</span></div><div><i></i>輸家的兩張手牌都要用到</div><div><i></i><span style="color:var(--muted)">${rt[1]}</span></div>${omLine()}</div>
      ${ruleSeg}
      ${splitBar().replace('sp-legend num"', 'sp-legend num" style="margin-bottom:0"')}
      <div class="sec">紀錄（點一筆看重播）</div>
      <div class="hist num">${hist}</div>`;
  }
  let boardTick = 0;
  function bbjUpdate(sh) {
    const b = st().bbj, q = k => sh.querySelector(`[data-k="${k}"]`);
    boardTick++;
    paintBoard(q('potBoard'), 3, b.pool, Scene.reducedMotion ? 0 : boardTick >> 1, false);
    setText(q('att'), '來客 +' + pct(Jackpot.attractMult() - 1) + '%');
    setText(q('hits'), b.hits + ' 次');
    setText(q('best'), Fmt.num(b.best));
  }

  // ================= 餐飲面板（k2）=================
  function foodKey() { const f = st().food; return ['food', st().staffNick ? JSON.stringify(st().staffNick) : '', f.bar.built, f.bar.lv, f.kitchen.built, f.kitchen.lv, Food.barUnlocked(), Food.kitchenUnlocked(), Food.lateOn()].join('|'); }
  const x2 = v => '×' + v.toFixed(2);
  function facRow(k) {
    const C = CONFIG_P5.food[k], f = st().food[k], G = k === 'bar' ? P5Px.MAI : P5Px.PANG;
    // P9：師傅改名後用新名字（textContent 以外的地方一律跳脫）
    const who = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.staffName(k === 'bar' ? 'bartender' : 'chef') : C.staff;
    const nm = `${C.name}（${String(who).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')}）`;
    const ic = `<div class="ic" data-staff="${k}"></div>`;
    if (!f.built) {
      if (!Food.unlockedOf(k)) {
        const cond = k === 'bar'
          ? `累計賺 ${Fmt.num(C.unlockLifetime)}${Game.p4On() ? `・名氣段位 ${C.unlockFameLv}` : ''}`
          : `先蓋吧台・累計賺 ${Fmt.num(C.unlockLifetime)}`;
        return `<div class="up px fac locked">${ic}<div class="up-mid"><div class="nm">${nm}</div><div class="ef">${k === 'bar' ? '賣飲料，等開桌的客人更有耐心' : '賣正餐，客人坐久了會餓'}</div></div><span class="lock-cond">${cond}</span></div>`;
      }
      return `<div class="up px fac">${ic}<div class="up-mid"><div class="nm">${nm}</div><div class="ef">${k === 'bar' ? '蓋好後開始賣飲料；等開桌的客人多等 ' + pct(Food.barPatience(1)) + '%' : '蓋好後開始賣正餐'}</div></div><button class="btn" data-act="foodBuild" data-v="${k}" data-k="fb_${k}"></button></div>`;
    }
    const max = f.lv >= CONFIG_P5.food.level.max;
    const ef1 = `${k === 'bar' ? '飲料賣得更好：每杯' : '餐點賣得更好：每份'} ${x2(Food.facMult(f.lv))}${max ? '' : ` → <b>${x2(Food.facMult(f.lv + 1))}</b>`}`;
    const ef2 = k === 'bar' ? `<div class="ef num">等開桌的客人多等 ${pct(Food.barPatience(f.lv))}%${max ? '' : ' → ' + pct(Food.barPatience(f.lv + 1)) + '%'}</div>` : '';
    const ms = Food.nextMilestone(f.lv);
    const msLine = ms ? `<div class="ef num" style="color:var(--muted)">Lv.${ms} 再 ×${CONFIG_P5.food.level.milestoneMult}</div>` : '';
    return `<div class="up px fac" data-row="${k}">${ic}<div class="up-mid"><div class="nm">${nm}<em>Lv.${f.lv}</em></div><div class="ef num">${ef1}</div>${ef2}${msLine}</div><button class="btn" data-act="foodUp" data-v="${k}" data-k="fu_${k}"></button></div>`;
  }
  function menuGrid(cats) {
    const f = st().food;
    const list = [].concat(...cats.map(cat => (cat === 'late' ? CONFIG_P5.food.lateNight.menu : CONFIG_P5.food[cat].menu).map(m => Object.assign({ cat }, m))));
    return '<div class="menu num">' + list.map(m => {
      const cat = m.cat;
      const need = cat === 'late' ? m.atKitchenLv : m.atLv;
      const built = cat === 'bar' ? f.bar.built : f.kitchen.built;
      const lv = cat === 'bar' ? f.bar.lv : f.kitchen.lv;
      const open = built && lv >= need && (cat !== 'late' || Food.lateOn());
      const where = cat === 'bar' ? '吧台' : '廚房';
      const right = open ? '大盲 ×' + m.priceBB : (built || need > 1 || cat === 'late' ? where + ' Lv' + need : '蓋' + where);
      return `<div class="${open ? '' : 'off'}"><canvas data-food="${m.id}" width="12" height="12"></canvas><span class="mn">${esc(m.name)}</span><span class="mp">${right}</span></div>`;
    }).join('') + '</div>';
  }
  function foodBuild() {
    const lateLbl = CONFIG_P5.food.lateNight.slots.join('、');
    return `<div class="grab"></div>
      <div class="sheet-head"><div><h2>餐飲區</h2><div class="sub num" data-k="ratio"></div></div><button class="x px" data-act="close" aria-label="關閉">×</button></div>
      <div class="ups" style="margin-top:10px">${facRow('bar')}${facRow('kitchen')}</div>
      <div class="sec">菜單（售價＝那桌大盲 × 倍數 × 設施倍率）</div>
      ${menuGrid(['bar', 'kitchen'])}
      <div class="sec">宵夜菜單 <span class="sec-s">（${lateLbl}才賣${Food.lateOn() ? '' : `・廚房 Lv${CONFIG_P5.food.lateNight.unlockKitchenLv}${CONFIG_P5.food.lateNight.needTimeSlots ? '＋營業時段開放' : ''}`}）</span></div>
      ${menuGrid(['late'])}`;
  }
  function foodAfter(sh) {
    sh.querySelectorAll('canvas[data-food]').forEach(cv => P5Px.paintFood(cv, cv.dataset.food));
    sh.querySelectorAll('[data-staff]').forEach(el => { el.innerHTML = ''; el.appendChild(P5Px.staffCanvas(el.dataset.staff === 'bar' ? P5Px.MAI : P5Px.PANG, 2)); });
  }
  function foodUpdate(sh) {
    const f = st().food, q = k => sh.querySelector(`[data-k="${k}"]`);
    if (f.bar.built) {
      const r = Food.ratio();
      setText(q('ratio'), `收入比例　抽水 ${100 - pct(r)}%｜餐飲 ${pct(r)}%`);
    } else setText(q('ratio'), '第二份收入：飲料、正餐、宵夜');
    Food.KINDS.forEach(k => {
      const bb = q('fb_' + k); if (bb) UI.btnState(bb, { cost: Food.buildCost(k), label: '蓋', col: true });
      const ub = q('fu_' + k);
      if (ub) {
        if (f[k].lv >= CONFIG_P5.food.level.max) UI.btnState(ub, { disabledText: '已滿級' });
        else UI.btnState(ub, { cost: Food.upCost(k), label: '升級', col: true });
      }
    });
  }

  // ================= 面板分派（js/ui.js 呼叫）=================
  const KINDS = ['bbj', 'food'];
  const sheetKey = kind => kind === 'bbj' ? bbjKey() : foodKey();
  const build = kind => kind === 'bbj' ? bbjBuild() : foodBuild();
  function afterRender(kind, sh) { if (kind === 'food') foodAfter(sh); }
  function update(kind, sh) { if (kind === 'bbj') bbjUpdate(sh); else foodUpdate(sh); }
  // 面板裡的點擊（回傳 'render'＝要重畫；true＝處理掉了）
  function onAct(act, b) {
    if (act === 'bbj') { UI.openSheetKind('bbj'); return true; }
    if (act === 'food') { UI.openSheetKind('food'); return true; }
    if (act === 'bbjDrop') { if (Jackpot.setDrop(b.dataset.v)) { Game.save(); UI.toast(Number(b.dataset.v) ? '每手提撥 ' + b.dataset.v + ' 個大盲' : '暫停辦彩池（彩池保留）'); } return 'render'; }
    if (act === 'bbjRule') { if (Jackpot.setRule(b.dataset.v)) { Game.save(); UI.toast('開出門檻：' + CONFIG_P5.bbj.rules[b.dataset.v].name); } return 'render'; }
    if (act === 'bbjReplay') { const r = st().bbj.hist[Number(b.dataset.i)]; if (r) { UI.closeSheet(); showHit(r, { replay: true }); } return true; }
    if (act === 'foodBuild') {
      const k = b.dataset.v;
      if (Food.build(k)) { Game.save(); UI.toast(CONFIG_P5.food[k].name + '開張！'); if (k === 'bar') UI.closeSheet(); }
      else UI.toast('金幣不夠');
      return 'render';
    }
    if (act === 'foodUp') {
      const k = b.dataset.v;
      if (Food.upgrade(k)) { Game.save(); } else UI.toast('金幣不夠');
      return 'render';
    }
    return false;
  }

  // ================= 俱樂部「店務」小分頁的兩列（給 js/ui.js 的 opsItems()；沒開放＝條件和進度）=================
  function clubItems() {
    const out = [];
    const icon = n => `<canvas data-icon="${n}" width="14" height="14" style="width:28px;height:28px"></canvas>`;
    const tea = '<canvas data-food="tea" width="12" height="12" style="width:28px;height:28px;image-rendering:pixelated"></canvas>';
    const go = (act, ic, nm, ef, right) => `<button class="up px p4row" data-act="${act}"><div class="ic px">${ic}</div><div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div>${right || '<span class="go">›</span>'}</button>`;
    if (foodOn()) {
      const f = st().food, C = CONFIG_P5.food, p4 = Game.p4On();
      if (f.bar.built) out.push({ k: 'food', html: go('food', tea, '餐飲區', `吧台 Lv.${f.bar.lv}${f.kitchen.built ? '・廚房 Lv.' + f.kitchen.lv : '・下一步：簡餐廚房'}`) });
      else if (Food.barUnlocked()) out.push({ k: 'food', can: true, html: go('food', tea, '餐飲區', '可以蓋飲料吧台了', '<span class="lock-cond ok-cond">已開放・可以蓋</span>') });
      else out.push({ k: 'food', nm: '餐飲區', ef: '飲料吧台、簡餐廚房（第二份收入）', cond: `累計賺 ${Fmt.num(C.bar.unlockLifetime)}${p4 ? '・名氣段位 ' + C.bar.unlockFameLv : ''}`,
        now: `現在 ${Fmt.num(Math.min(st().lifetimeEarned, C.bar.unlockLifetime))}${p4 ? '・Lv.' + Math.min(st().fameTierLv, C.bar.unlockFameLv) : ''}` });
    }
    if (jpOn()) {
      const need = CONFIG_P5.bbj.unlockAtTables, have = Math.min(st().tables.length, need);
      if (Jackpot.unlocked()) out.push({ k: 'bbj', html: go('bbj', '<canvas data-icon="coin" width="9" height="9" style="width:27px;height:27px"></canvas>', '壞牌彩池', `每手提撥 ${st().bbj.dropBB ? st().bbj.dropBB + ' 個大盲' : '（不辦）'}・開出 ${st().bbj.hits} 次`) });
      else out.push({ k: 'bbj', nm: '壞牌彩池', ef: '拿到大牌還輸掉，彩池分給客人', cond: `擁有 ${need} 張撲克桌開放`, now: `現在 ${have}/${need}`, pips: [have, need] });
    }
    return out;
  }
  function paintClubRows(el) { el.querySelectorAll('canvas[data-food]').forEach(cv => P5Px.paintFood(cv, cv.dataset.food)); }

  // ================= 離線彈窗的兩列 =================
  function offlineLines(r) {
    const out = [];
    if (r.food > 0) out.push(`<div><span>餐飲<span class="w2">（離線照平均計算）</span></span><span class="gold">+${Fmt.num(r.food)}</span></div>`);
    if (r.bbj && r.bbj.count) out.push(`<div><span style="display:flex;align-items:center;gap:6px;white-space:nowrap">壞牌彩池開出 ${r.bbj.count} 次<button class="btn btn-ghost px" data-act="bbjReplayOff" style="min-height:30px;font-size:12px;padding:0 8px;width:auto">▶ 看重播</button></span><span style="color:var(--bbj-gold)">${Fmt.num(r.bbj.best.amount)}</span></div>`);
    return out;
  }
  let lastOffline = null;
  function setOffline(r) { lastOffline = r && r.bbj ? r.bbj.best : null; }
  function replayOffline() { if (lastOffline) showHit(lastOffline, {}); lastOffline = null; }

  // ================= 初始化 =================
  function init() {
    const chip = $('#bbjChip');
    if (chip) chip.addEventListener('click', () => { if (!busy()) UI.openSheetKind('bbj'); });
    Bus.on('bbjDrop', e => Scene.coinFly(e.ti));
    Bus.on('bbjHit', e => {
      if (e.offline) return;   // 離線開出：回來時在離線彈窗裡顯示，可以看重播
      Scene.bbjHit(e.ti, e.rec.amount);
      showHit(e.rec, {});
    });
    Bus.on('foodSold', e => Scene.foodFloat(e.ti, e.guest.seat, e.amt));
    Bus.on('foodBuild', () => Scene.render());
  }
  function frame() { updateHud(); pumpHeld(); }

  return {
    init, frame, updateHud, KINDS, sheetKey, build, afterRender, update, onAct, clubItems, paintClubRows, offlineLines, setOffline, replayOffline,
    showHit, closeOverlay, toSplit, closeSplit,
    get busy() { return busy(); },
    get held() { return held; },
    get overlayOpen() { return !!overlay; },
    get splitOpen() { return !!splitEl; },
  };
})();
