// P4 的畫面：資訊列第二列（段位徽章＋進度條＋熱度）、事件信封與事件卡、客人圖鑑、名氣段位面板、升段慶祝、大底池
// 照 design/mockup-p4.html 與 docs/美術規範.md 第 9、11 節。規則在 js/p4.js
const P4UI = (() => {
  const $ = sel => document.querySelector(sel);
  const st = () => Game.S;
  const on = () => Game.p4On();
  const C = () => CONFIG_P4;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const SHORT = { clerk: '小陳', student: '阿哲', teacher: '林伯', driver: '阿明', owl: '夜貓設計師', mom: '家管美玲', prof: '數學教授', streamer: '直播主', pro: '老 K', tourist: '觀光客', techie: '科技新貴', tycoon: '陳董',
    auntie: '阿桃姨', ol: '小琪', nurse: '小婷', boss: '王總', heir: 'Kevin', shark: 'Ace', madam: 'Vivi', spade: '黑桃夫人' };   // P9 新客人
  const RARITY = { common: '普通', uncommon: '少見', rare: '稀有', legend: '傳說' };
  const QUOTES = {
    clerk: '主管今天又臨時開會，我需要打兩手牌冷靜一下。', student: '我這手是詐唬，你猜到了嗎？', teacher: '教了三十年數學，現在換我算你們的牌。',
    driver: '凌晨收班，來這裡比回家看電視有趣。', owl: '白天畫圖，晚上看牌，靈感都是從這裡來的。', mom: '六點前一定要走喔，孩子要吃飯！',
    prof: '從期望值來看，我應該棄牌……但我想看看。', streamer: '大家好～今天帶你們來看一間很有氣氛的牌館！', pro: '以前在大比賽打過決賽桌，現在只想輕鬆玩。',
    tourist: '我們那裡沒有這樣的地方，太有趣了！', techie: '剛結束一個專案，今天全部押上也沒關係。', tycoon: '年輕人，這間店經營得不錯。',
    // P9 新客人（企劃 5 第 36 節的個性；台詞 Stark 依個性寫）
    auntie: '來來來，我把隔壁攤的也叫來了，湊一桌！', ol: '小陳你等我一下，我打完這份報告就下來。', nurse: '剛下夜班，坐一下就好……再一手。',
    boss: '今天大家喝的都算我的！', heir: '這點錢？輸了就算了，走啦！', shark: '……換桌。這桌太軟了。',
    madam: '親愛的，陪我玩兩把再去吃宵夜。', spade: '……今晚的牌，很美。',
  };
  const PERSONA = {
    clerk: '下班來放鬆，話不多', student: '愛詐唬，輸了也笑嘻嘻', teacher: '慢條斯理，很有耐心', driver: '收班後來，一坐就很久',
    owl: '只在夜裡出沒，安靜專注', mom: '開朗健談，要趕回家煮飯', prof: '打法很緊，算機率算到一半', streamer: '熱鬧外向，到哪都想拍',
    pro: '傳奇人物，大家都想跟他過招', tourist: '好奇什麼都想試，玩一下就走', techie: '錢多、愛冒險，大戶', tycoon: '低調的老派大老闆，大戶中的大戶',
    auntie: '熱心又大嗓門，到哪都揪人', ol: '小陳的同事，下班一起來', nurse: '下夜班來放鬆，安靜有耐心', boss: '豪爽愛請客，大家都叫他王老闆',
    heir: '出手闊氣，輸了就走', shark: '冷靜的職業玩家，專挑軟桌', madam: '優雅有派頭，總帶著閨蜜', spade: '沒人知道她是誰，只在深夜出現在最好的那桌',
  };
  // P9：剪影提示（企劃 37-1、37-2）
  const SIL_HINT = { ol: '常和某位上班族一起來', spade: '聽說有位神秘女士，只在深夜出現在最好的那桌……（收錄 15 位客人後才有機會遇到）' };
  // P13e：黑桃夫人改坐高額桌，剪影提示換成新文字
  if (typeof CONFIG_LEFT !== 'undefined' && CONFIG_LEFT.suits) SIL_HINT.spade = CONFIG_LEFT.suits.text.dexSil;
  // P9：圖鑑頭銜（6／12／16／20）
  const titleSteps = () => {
    const T = typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.enabled && CONFIG_CHARS.codexReward ? CONFIG_CHARS.codexReward.titles : { 6: '熟面孔' };
    const out = Object.keys(T).map(Number).sort((a, b) => a - b).map(n => ({ n, name: T[n] }));
    if (!(typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.enabled)) out.push({ n: C().guests.types.length, name: '閱人無數' });
    return out;
  };
  // 名氣段位面板：每段解鎖什麼（美術規範 h1）
  const TIER_UNLOCK = ['入門桌、基本客人', '隨機事件卡；新客人：夜貓設計師、家管美玲、數學教授', '踢館和防守；新客人：直播主、老 K、觀光客',
    '錦標賽區（即將開放）；新客人：神秘大亨陳董；新事件', '店門口金色招牌；娛樂桌區；大門旁出現分店籌備牌；名人牆'];
  // P6：娛樂桌開啟時，段位 5 改成「百家樂桌開放」（企劃 28-3）
  if (typeof CONFIG_CASINO !== 'undefined' && CONFIG_CASINO.enabled) TIER_UNLOCK[4] = '店門口金色招牌；百家樂桌開放；大門旁出現分店籌備牌；名人牆';
  // P13g 段位 6（企劃 96-3）：之後加段位 7 以上就在這裡補一列；沒寫的顯示空白
  TIER_UNLOCK[5] = 'VIP 高額廳開張（高額 21 點、高額百家樂）；花色貴客登場';
  // P13h（企劃 124-3）：段位 6 下面一行小字，左欄的 2 號桌在這個段位裡用累計手數錯開；數字照 CONFIG_LEFT.column.unlock
  function fameNext(lv) {
    if (typeof XPoker === 'undefined' || !XPoker.on()) return '';
    const U = Object.values(CONFIG_LEFT.column.unlock).filter(u => u.fameLv === lv);
    return U.length ? `<br>${CONFIG_LEFT.text.fameNext.replace('{list}', U.map(u => u.totalHands / 10000 + ' 萬').join('、'))}` : '';
  }
  const hallOn = () => typeof HiCasino !== 'undefined' && HiCasino.on();

  // ================= 資訊列第二列 =================
  function buildHud() {
    const row = $('.hud .heat');
    if (!row || $('#p4Fame')) return;
    const fame = document.createElement('button');
    fame.className = 'fame px'; fame.id = 'p4Fame'; fame.setAttribute('aria-label', '名氣段位');
    fame.innerHTML = '<canvas width="12" height="12"></canvas><b class="num"></b><span></span>';
    const xp = document.createElement('div');
    xp.className = 'meter xp'; xp.id = 'p4XpWrap'; xp.innerHTML = '<i id="p4Xp"></i>';
    const heat = document.createElement('span');
    heat.className = 'heatchip px hidden'; heat.id = 'p4Heat';
    heat.innerHTML = '<canvas data-icon="flame" width="8" height="8"></canvas><span class="num"></span>';
    row.insertBefore(fame, row.firstChild);
    row.insertBefore(xp, fame.nextSibling);
    row.insertBefore(heat, xp.nextSibling);
    paintIcons(row);
    fame.addEventListener('click', () => { if (on()) UI.openSheetKind('fame'); });
  }
  let lastBadge = -1;
  function updateHud() {
    const p4 = on();
    ['#p4Fame', '#p4XpWrap'].forEach(s => $(s).classList.toggle('hidden', !p4));
    if (!p4) { $('#p4Heat').classList.add('hidden'); return false; }
    const s = st(), lv = s.fameTierLv;
    if (lastBadge !== lv) { Px.paintBadge($('#p4Fame canvas'), lv - 1); lastBadge = lv; }
    setText($('#p4Fame b'), 'Lv.' + lv);
    setText($('#p4Fame span'), P4.tierInfo(lv).name);
    const pr = P4.nextTierProgress();
    const w = (pr ? pr.ratio * 100 : 100).toFixed(1) + '%';
    if ($('#p4Xp').style.width !== w) $('#p4Xp').style.width = w;
    const heatOn = Game.heatVisible();
    $('#p4Heat').classList.toggle('hidden', !heatOn);
    if (heatOn) setText($('#p4Heat .num'), String(Math.floor(s.heat)));
    // 舊的人氣條、名氣 Lv、店內人數改由 P4 這一列取代
    $('#heatWrap').classList.add('hidden'); $('#fameWrap').classList.add('hidden'); $('#guestsCount').classList.add('hidden');
    return true;
  }

  // ================= 事件信封＋事件卡 =================
  let cardOpen = false, flipping = false;
  function buildEventDom() {
    const app = $('#app');
    const env = document.createElement('button');
    env.className = 'env px hidden'; env.id = 'p4Env'; env.setAttribute('aria-label', '有狀況要你決定');
    env.innerHTML = '<canvas data-icon="env" width="14" height="11"></canvas><span class="dot"></span>';
    const tip = document.createElement('div');
    tip.className = 'env-tip px hidden'; tip.id = 'p4EnvTip'; tip.textContent = '有狀況要你決定';
    const scrim = document.createElement('div');
    scrim.className = 'scrim p4scrim hidden'; scrim.id = 'p4Scrim';
    const card = document.createElement('div');
    card.className = 'evcard px hidden'; card.id = 'p4Card';
    [env, tip, scrim, card].forEach(e => app.appendChild(e));
    paintIcons(env);
    env.addEventListener('click', openCard);
    card.addEventListener('click', e => {
      const o = e.target.closest('[data-opt]');
      if (o && !o.classList.contains('off')) pick(Number(o.dataset.opt));
    });
  }
  function updateEnv() {
    const P = on() && P4.eventsUnlocked() && st().events.pending;
    const env = $('#p4Env');
    const show = !!P && !cardOpen;
    env.classList.toggle('hidden', !show);
    env.classList.toggle('shake', show && !Scene.reducedMotion);
    // 除錯按鈕在右上角，有開除錯模式時信封往下移一點，不重疊
    env.classList.toggle('dbg', Debug.on);
    const tipOn = show && !st().flags.envTipSeen;
    $('#p4EnvTip').classList.toggle('hidden', !tipOn);
    $('#p4EnvTip').classList.toggle('dbg', Debug.on);
  }
  // 事件卡插圖：150×56 邏輯像素，放大 2 倍。門口的客人＋相關的桌（有指定桌時）
  function drawCardPic(cv, card, P) {
    const W = 150, H = 56, K = 2;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const c = off.getContext('2d');
    Px.drawFloor(c, W, H, 0);
    Px.box(c, 6, H - 6, 34, 6, '#3C2414'); c.fillStyle = '#7A4A28'; for (let i = 8; i < 38; i += 4) c.fillRect(i, H - 4, 2, 4);
    const t = P.table != null ? st().tables[P.table] : null;
    const tb = { cx: 112, cy: 40, state: t && t.state !== 'playing' ? 'wait' : 'run', game: 'holdem', seated: [], guests: {}, dealer: (() => { const d = t && typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atTable(P.table) : null; return d ? Px.dealerLook(d.id) : Px.tempDealerLook((P.table || 0) + 1); })() };   // P9：那桌的荷官本人
    if (t) { tb.tier = t.tierId; tb.trim = Px.trimOf(t.tableLevel); }   // A4：和地圖上那張桌同樣的桌布、桌邊
    const seated = t ? t.guests.filter(g => g.phase !== 'walkIn') : [];
    tb.patience = {}; tb.leaving = {};   // 等人的桌（state 'wait'）畫圖要讀耐心條，沒給會丟錯（舊版症狀：插圖空白、桌號標籤不見、背景沒變暗、後面的按鈕還點得到）
    const full = t ? CONFIG.guest.patienceSec * Game.patienceBonus(t) : 0;
    (seated.length ? seated : [{ seat: 1, typeId: 'clerk', seed: 11 }, { seat: 4, typeId: 'teacher', seed: 12 }, { seat: 6, typeId: 'driver', seed: 13 }]).forEach(g => {
      tb.seated.push(g.seat);
      const pr = g.patienceLeft != null && full > 0 ? g.patienceLeft / full : 1;
      tb.patience[g.seat] = isFinite(pr) ? Math.max(0, Math.min(1, pr)) : 1;
      if (g.phase === 'giveup') tb.leaving[g.seat] = true;
      tb.guests[g.seat] = g.typeId ? Px.typedLook(g.typeId, g.seed % 100000) : Px.makeGuest(g.seed % 100000);
    });
    Px.drawRug(c, tb.cx, tb.cy); Px.drawTable(c, tb, null);
    // 門口的主角：卡片指定的客人；沒有就看效果裡叫來的客人；再沒有就用一般客人
    let who = P.guest;
    if (!who) card.options.some(o => o.effects.some(f => { if (f.t === 'spawn' && f.guest) { who = f.guest; return true; } return false; }));
    Px.drawGuest(c, Px.typedLook(who || 'clerk', 5), 16, 30, 'front', null);
    Px.drawAlert(c, 18, 14, null);
    Px.drawSpark(c, 12, 34, true); Px.drawSpark(c, 33, 40, false);
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * K * dpr; cv.height = H * K * dpr; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(off, 0, 0, cv.width, cv.height);
    x.fillStyle = 'rgba(20,8,0,.22)'; x.fillRect(0, 0, cv.width, cv.height);
    x.globalCompositeOperation = 'lighter'; Px.drawGlow(x, K * dpr, 22, 36, 30, .3); Px.drawGlow(x, K * dpr, tb.cx, tb.cy - 4, 70, .28); x.globalCompositeOperation = 'source-over';
    return t ? `<div class="tag ev-tag"><span class="dot"${t.guests.length >= CONFIG.table.seats ? ' style="background:var(--bad)"' : ''}></span>${t.id} 號桌<span class="seat num">${t.guests.length}/${CONFIG.table.seats}${t.guests.length >= CONFIG.table.seats ? ' 滿' : ''}</span></div>` : '';
  }
  // 企劃 17 新插圖（js/cardpx.js，美術規範 25）：那位荷官（沒有就那桌的荷官）、那位客人、娛樂桌的桌布
  function picOpts(P) {
    const o = {};
    const d = P.dealer || (P.table != null && typeof Dealers !== 'undefined' && Dealers.on() && Dealers.atTable(P.table) ? Dealers.atTable(P.table).id : null);
    if (d && typeof Dealers !== 'undefined' && Dealers.byId(d)) o.dealer = d;   // 被開除 → 代班荷官
    if (P.guest) o.guest = P.guest;
    const t = P.table != null ? st().tables[P.table] : null;
    if (t) { o.tier = t.tierId; o.trim = Px.trimOf(t.tableLevel); }   // A4：指定了哪一桌，插圖的德州桌就照那桌的桌布、桌邊
    if (P.casino) o.felt = ({ bac: 'baccarat', bj: 'blackjack', sg: 'sg', nn: 'nn' })[P.casino];
    return o;
  }
  // 選項右邊的花費（企劃 8 第 74 節：不再出現「M」，一律實際金額）
  // 有機會的選項：一種結果一列，左「有機會」右邊寫結果；那一邊沒效果寫「沒事」（不寫百分比）
  function rollHtml(r) {
    const T = C().events.text;
    const row = (w, l) => `<div class="roll"><i>${esc(w)}</i><span>${l.length ? l.map(x => `<b class="${x.cls}">${esc(x.text)}</b>`).join('') : `<b>${esc(T.rollNone)}</b>`}</span></div>`;
    return row(T.rollWin, r.win) + row(T.rollLose, r.lose);
  }
  const costHtml = v => (v.afford ? `<div class="cost pay num">花 ${Fmt.num(v.pay)}</div>` : `<div class="cost off">金幣不足<small class="num">要 ${Fmt.num(v.pay)}</small></div>`);
  function cardHtml() {
    const P = st().events.pending, card = P4.cardOf(P.id);
    const letters = 'ABC', rep = typeof Repute !== 'undefined', need = rep ? Repute.needText(card, P) : '';   // 好口碑（企劃 20 第 177 節）
    const teach = rep ? Repute.opened(card, P) : {};   // 要不要標類別小字、第一次的說明
    const opts = card.options.map((o, i) => {
      const v = P4.optionView(card, i, P);
      const off = !v.afford;
      const cost = v.pay ? costHtml(v) : '<div class="cost free">免費</div>';
      // 企劃 17：roll 的兩邊另外畫成「有機會／也可能」兩列（美術規範 25-4），不放在一般小標裡
      const plain = v.tags.filter(x => !x.br);
      const rolls = v.rolls.length ? `<div class="rolls">${v.rolls.map(rollHtml).join('')}</div>` : '';
      const tags = plain.map(x => `<span class="fx ${x.cls}">${esc(x.text)}</span>`).join('') || (rolls ? '' : '<span class="fx">照平常營業</span>');
      return `<div class="opt px${v.isDefault ? ' def' : ''}${off ? ' off' : ''}" data-opt="${i}"><span class="no">${letters[i]}</span>${teach.tag && Repute.tagOf(o) ? `<span class="ev-cat">${esc(Repute.tagOf(o))}</span>` : ''}
        <div><div class="ot">${esc(v.label)}${v.isDefault ? ' <span class="star">★ 預設</span>' : ''}</div><div class="fxs">${tags}</div>${rolls}</div>${cost}</div>`;
    }).join('');
    const text = esc(P4.cardText(card, P)).replace(/(\d+ 號桌)/g, '<b>$1</b>');
    const prev = P4.prevText(card, P);
    return `<div class="ev-front">
      <div class="ev-top"><span class="ev-kind">${C().cardKinds[card.id] || '店裡狀況'}</span><span class="ev-left">點選項就會馬上生效</span></div>
      <div class="ev-picwrap"><canvas class="ev-pic"></canvas><span class="ev-tagslot"></span>${need ? `<div class="ev-need">${esc(need)}${teach.intro ? `<b class="ev-intro">${esc(C().events.repute.text.intro)}</b>` : ''}</div>` : ''}</div>
      ${prev ? `<div class="ev-prev"><i>${esc(C().events.text.prev)}</i><span>${esc(prev)}</span></div>` : ''}
      <div class="ev-title">${esc(card.title)}</div>
      <div class="ev-desc">「${text}」</div>
      ${opts}
      <div class="ev-foot">${P4.isCatCard && P4.isCatCard(card) ? '這封要你親自決定，不會自動處理。' : `${Math.round(C().events.autoResolveSec / 60)} 分鐘沒點開，店員會照 ★ 預設處理${need ? C().events.repute.text.foot : ''}`}</div></div>`;
  }
  function openCard() {
    const P = on() && st().events.pending;
    if (!P || cardOpen) return;
    if (UI.hintId === 'eventsUnlock') UI.seeHint('eventsUnlock'); else UI.hideHint();   // 照提示點開信封了 → 那則提示算看過（要在算卡片內容之前，同一句說明才不會出現兩次）
    const html = cardHtml();   // 先把卡片內容算好：這步丟錯的話，信封還在、cardOpen 不會卡成 true（才不會擋住別的視窗）
    UI.closeSheet();
    cardOpen = true; flipping = false;
    st().flags.envTipSeen = true;
    const card = $('#p4Card');
    card.className = 'evcard px';
    card.innerHTML = html;
    let tag = '';
    try { tag = drawCardPic(card.querySelector('.ev-pic'), P4.cardOf(P.id), P); } catch (e) { tag = ''; /* 插圖畫失敗：卡片和選項照樣打開，只是沒有插圖 */ }
    card.querySelector('.ev-tagslot').outerHTML = typeof tag === 'string' ? tag : '';
    if (typeof CardPx !== 'undefined') { try { CardPx.paint(card.querySelector('.ev-pic'), P.id, picOpts(P), 2); } catch (e) { /* 新插圖畫失敗就留舊插圖 */ } }
    $('#p4Scrim').classList.remove('hidden');
    updateEnv();
  }
  // 錢的狀態會變：卡片開著時，每 0.5 秒更新一次選項能不能點
  let refreshAcc = 0;
  function refreshCard(dt) {
    if (!cardOpen || flipping) return;
    refreshAcc += dt;
    if (refreshAcc < 500) return;
    refreshAcc = 0;
    const P = st().events.pending;
    if (!P) { closeCard(); return; }
    const card = P4.cardOf(P.id);
    const needEl = typeof Repute !== 'undefined' && $('#p4Card').querySelector('.ev-need');   // 時段變了：「現在是…」那行跟著換（不呼叫 opened，不多算次數；說明 b.ev-intro 留著）
    if (needEl) {
      const t = Repute.needText(card, P), first = needEl.firstChild;
      if (t && first && first.nodeType === 3 && first.nodeValue !== t) first.nodeValue = t;
    }
    $('#p4Card').querySelectorAll('[data-opt]').forEach(el => {
      const v = P4.optionView(card, Number(el.dataset.opt), P);
      if (el.classList.contains('off') === v.afford) {
        el.classList.toggle('off', !v.afford);
        const c = el.querySelector('.cost');
        if (v.pay) c.outerHTML = costHtml(v);
      }
    });
  }
  function pick(i) {
    if (flipping) return;
    const r = P4.choose(i, false);
    if (!r) { UI.toast('金幣不足'); return; }
    flipping = true;
    Game.save();
    const card = $('#p4Card');
    card.classList.add('flip');
    card.innerHTML = `<div class="ev-back"><div class="ev-kind">結果</div><div class="ev-res">${esc(r.text)}</div>
      <div class="fxs center">${r.tags.map(x => `<span class="fx ${x.cls}">${esc(x.text)}</span>`).join('')}</div>${r.repute ? `<div class="ev-rep num">${esc(r.repute.text)}</div>` : ''}${r.more ? `<div class="ev-more"><canvas data-icon="env" width="14" height="11"></canvas>${esc(C().events.text.more)}</div>` : ''}</div>`;
    paintIcons(card);
    setTimeout(closeCard, (C().events.resultFlipSec + (r.more ? C().events.moreExtraSec : 0) + (r.repute ? C().events.repute.showExtraSec : 0)) * 1000);
  }
  function closeCard() {
    cardOpen = false; flipping = false;
    $('#p4Card').classList.add('hidden');
    $('#p4Scrim').classList.add('hidden');
    updateEnv();
  }

  // ================= 畫面下方的小字通知（收錄、店員代為處理）=================
  let noteTimer = 0;
  const noteQueue = [];
  // 今晚主桌開著時來的通知先存著，關掉後才一則一則出（must＝前面有幾則是這樣留下的：不刪、被別的視窗蓋到就重出）
  let must = 0, noteWait = false, noteCalm = 0;
  const mtOpen = () => typeof MainTableUI !== 'undefined' && MainTableUI.isOpen;
  const noteClear = () => !mtOpen() && !(must > 0 && (UI.modalOpen() || cardOpen || celeOpen || celeQueue.length > 0 || (typeof P8UI !== 'undefined' && P8UI.busy)));
  function notice(html) {
    if (noteQueue.length - must > 4) noteQueue.splice(Math.max(1, must), noteQueue.length - must - 4);   // 一次來很多則（例如一口氣收錄好幾位）：只留最新幾則，不要排太久
    noteQueue.push(html);
    if (mtOpen()) { must = noteQueue.length; if (noteQueue.length === 1) noteWait = true; return; }
    if (noteQueue.length === 1) showNext();
  }
  // 現在不能出：先收起來，等可以了（frame）從同一則開始出
  function holdNote() { if (mtOpen()) must = Math.max(must, 1); clearTimeout(noteTimer); noteWait = true; noteCalm = 0; $('#p4Note').classList.add('hidden'); }
  // 安靜 0.5 秒才出：別的視窗會先一個一個跳完
  function pumpNote(dtMs) {
    if (must > 0 && !noteWait && !noteClear()) holdNote();
    if (!noteWait) return;
    noteCalm = noteClear() ? noteCalm + (dtMs || 0) : 0;
    if (noteCalm >= 500) { noteWait = false; showNext(); }
  }
  function showNext() {
    const el = $('#p4Note');
    if (!noteQueue.length) { el.classList.add('hidden'); return; }
    if (!noteClear()) { holdNote(); return; }
    el.innerHTML = noteQueue[0];
    el.querySelectorAll('canvas.nh').forEach(cv => Px.drawHeart(cv.getContext('2d'), 0, 0));
    if (Px.paintMgr) el.querySelectorAll('canvas[data-mgr]').forEach(Px.paintMgr);   // 經理半身像（企劃 15）
    el.classList.remove('hidden');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { if (!noteClear()) { holdNote(); return; } noteQueue.shift(); must = Math.max(0, must - 1); showNext(); }, C().proto.noticeSec * 1000);
  }

  // ================= 升段慶祝 =================
  const celeQueue = [];
  let celeOpen = false, celeTimer = 0, raysTimer = 0, celeT = 0;
  function buildCele() {
    const el = document.createElement('div');
    el.className = 'celebrate hidden'; el.id = 'p4Cele';
    el.innerHTML = `<canvas class="rays" width="130" height="173"></canvas>
      <div class="cb-title">名氣提升！</div>
      <canvas class="cb-badge" width="12" height="12"></canvas>
      <div class="cb-lv"></div><div class="cb-sub"></div>
      <div class="unl px hidden"><h4>解鎖了</h4><div class="unl-row"></div></div>
      <button class="btn btn-gold px cb-ok hidden">太好了！</button>`;
    $('#app').appendChild(el);
    el.querySelector('.cb-ok').addEventListener('click', closeCele);
  }
  function unlockCards(lv) {
    const types = C().guests.types.filter(t => t.fameLv === lv);
    const out = [];
    if (types.length) out.push({ kind: 'guests', ids: types.map(t => t.id), uk: '新客人 ×' + types.length, un: types.map(t => SHORT[t.id] || t.name).join('・') });
    if (lv === C().events.unlockFameLv) out.push({ kind: 'icon', icon: 'env', w: 14, h: 11, uk: '新功能', un: '隨機事件卡' });
    if (lv === 3) out.push({ kind: 'raid', uk: '新功能', un: '踢館和防守' });
    if (lv === 4) out.push({ kind: 'lock', uk: '即將開放', un: '錦標賽區' });
    if (lv === 5) {
      // P13g（企劃 96-6）：第 3 格改成「即將開放｜VIP 高額廳」（開分店移到名氣面板）
      if (typeof Casino !== 'undefined' && Casino.on()) { out.push({ kind: 'icon', icon: 'bac', w: 14, h: 14, uk: '新桌子', un: '百家樂桌' }); out.push(hallOn() ? { kind: 'lock', uk: '即將開放', un: 'VIP 高額廳' } : { kind: 'lock', uk: '大門旁', un: '分店籌備牌' }); }   // P13i 開分店入口搬到大門旁
      else out.push({ kind: 'lock', uk: '即將開放', un: '娛樂桌區' }, { kind: 'lock', uk: '大門旁', un: '分店籌備牌' });
    }
    // P13g 段位 6：新區域 VIP 高額廳、新桌子（兩張高額桌圖示並排）（依段位的 unlocks 查，之後段位 7 以上照樣加）
    const ul = (C().fameTiers[lv - 1] || {}).unlocks || [];
    if (ul.includes('vipHall') && hallOn()) {
      out.push({ kind: 'icon', icon: 'hall', w: 14, h: 11, uk: '新區域', un: 'VIP 高額廳' });
      out.push({ kind: 'icons', icons: ['hbj', 'hbac'], uk: '新桌子', un: '高額 21 點・高額百家樂' });
    }
    const heatTxt = Game.heatVisible() ? '熱度 +' + C().fameTierUp.heatBonus : '來客 +' + C().fameTierUp.heatBonus + '%（' + C().events.preHeatBarBuffMin + ' 分）';
    out.push({ kind: 'flame', uk: '獎勵', un: heatTxt });
    return out.slice(0, 3);
  }
  let celeLv = 0;
  function showCele(lv) {
    celeOpen = true; celeLv = lv;
    UI.closeSheet(); UI.hideHint();
    const el = $('#p4Cele');
    Px.paintBadge(el.querySelector('.cb-badge'), lv - 1);
    el.querySelector('.cb-lv').textContent = '現在是「' + P4.tierInfo(lv).name + '」';
    el.querySelector('.cb-sub').textContent = C().proto.tierLines[lv - 1] || '';
    const row = el.querySelector('.unl-row');
    row.innerHTML = unlockCards(lv).map((u, i) => {
      const pic = u.kind === 'guests' ? `<canvas class="ug" data-n="${i}" width="44" height="20" style="width:88px;height:40px;margin:10px auto"></canvas>`
        : u.kind === 'lock' ? '<canvas data-icon="lock" width="14" height="14" style="width:56px;height:56px;margin:4px auto"></canvas>'
          : u.kind === 'raid' ? '<canvas data-ricon="shield" width="8" height="9" style="width:48px;height:54px;margin:5px auto"></canvas>'
          : u.kind === 'icon' ? `<canvas data-icon="${u.icon}" width="${u.w}" height="${u.h}" style="width:56px;height:44px;margin:10px auto"></canvas>`
            : u.kind === 'icons' ? `<div style="display:flex;gap:4px;justify-content:center;margin:12px auto">${u.icons.map(ic => `<canvas data-icon="${ic}" width="14" height="14" style="width:40px;height:40px"></canvas>`).join('')}</div>`
            : '<canvas data-icon="flame" width="8" height="8" style="width:48px;height:48px;margin:8px auto"></canvas>';
      return `<div class="ucard">${pic}<span class="uk"${u.kind === 'lock' ? ' style="background:var(--brass-light)"' : ''}>${u.uk}</span><div class="un num">${esc(u.un)}</div></div>`;
    }).join('');
    paintIcons(row);
    el.querySelectorAll('.mt-cb').forEach(x => x.remove());
    if (typeof MtGame !== 'undefined' && MtGame.on() && lv === CONFIG_MAINTABLE.unlockFameLv) {   // 今晚主桌開放（企劃 21 第 190-1 節）
      const mb = document.createElement('div'); mb.className = 'mt-cb'; mb.textContent = CONFIG_MAINTABLE.text.open.cele; row.after(mb);
    }
    if (typeof RaidPx !== 'undefined') RaidPx.paint(row);   // 踢館和防守：盾牌
    unlockCards(lv).forEach((u, i) => {
      if (u.kind !== 'guests') return;
      const cv = row.querySelector(`canvas.ug[data-n="${i}"]`), c = cv.getContext('2d');
      cv.width = 15 * u.ids.length; cv.style.width = (30 * u.ids.length) + 'px';
      u.ids.forEach((id, k) => { const g = Object.assign({}, Px.GUEST_LOOKS[id], { _mode: 'sil' }); Px.drawRows(c, Px.styleRows(Px.BASE_FRONT, g, false), 1 + k * 15, 1, g, 13); });
    });
    el.querySelector('.unl').classList.add('hidden');
    el.querySelector('.cb-ok').classList.add('hidden');
    // P13g：段位 6 按鈕改「去看看！」，關掉後接著演 VIP 高額廳剪綵（js/hall.js 等慶祝都收完才開始）
    el.querySelector('.cb-ok').textContent = ((C().fameTiers[lv - 1] || {}).unlocks || []).includes('vipHall') && hallOn() ? '去看看！' : '太好了！';
    el.classList.remove('hidden');
    celeT = 0; drawRays();
    clearInterval(raysTimer);
    if (!Scene.reducedMotion) raysTimer = setInterval(() => { celeT++; drawRays(); }, 125);
    clearTimeout(celeTimer);
    celeTimer = setTimeout(() => {
      el.querySelector('.unl').classList.remove('hidden');
      el.querySelector('.cb-ok').classList.remove('hidden');
      celeTimer = setTimeout(closeCele, C().proto.celebrateAutoCloseSec * 1000);
    }, C().fameTierUp.bannerSec * 1000);
  }
  function drawRays() {
    const cv = $('#p4Cele canvas.rays'), c = cv.getContext('2d');
    const img = c.createImageData(130, 173), cx = 65, cy = 58, rot = celeT * 0.03;
    for (let y = 0; y < 173; y++) for (let x = 0; x < 130; x++) {
      const a = Math.atan2(y - cy, x - cx) + rot, band = Math.floor((a + Math.PI * 2) / (Math.PI / 9)) % 2, d = Math.hypot(x - cx, y - cy);
      if (band === 0 && d > 12) { const p = (y * 130 + x) * 4; img.data[p] = 255; img.data[p + 1] = 194; img.data[p + 2] = 61; img.data[p + 3] = Math.max(0, 90 - d * .9); }
    }
    c.putImageData(img, 0, 0);
    const cols = ['#FFC23D', '#E04A3A', '#3D7BE0', '#4CAF50', '#FFF1D6', '#9B59D0'];
    for (let k = 0; k < 40; k++) {
      const x = (k * 37 + Math.round(Math.sin((celeT + k) * 0.4) * 2)) % 130, y = Math.round(k * 53 + celeT * 1.5) % 173;
      c.fillStyle = Px.OUT; c.fillRect(x - 1, y - 1, 4, 4); c.fillStyle = cols[k % 6]; c.fillRect(x, y, 2, 2);
    }
  }
  function closeCele() {
    clearTimeout(celeTimer); clearInterval(raysTimer);
    $('#p4Cele').classList.add('hidden');
    celeOpen = false;
    Game.save();
  }
  function pumpCele() {
    // 慶祝畫面開著時跳出離線收益彈窗：先收起慶祝、排回隊伍最前面，等彈窗收下再播
    if (celeOpen && UI.modalOpen()) { closeCele(); celeQueue.unshift(celeLv); return; }
    if (celeOpen || !celeQueue.length) return;
    if (UI.modalOpen() || cardOpen) return;      // 離線彈窗、事件卡開著時先排隊
    showCele(celeQueue.shift());
  }

  // ================= 名氣段位面板（底部面板）=================
  function fameSheetHtml() {
    const s = st(), lv = s.fameTierLv, pr = P4.nextTierProgress();
    const rows = C().fameTiers.map((f, i) => {
      const n = i + 1, cls = n < lv ? 'done' : n === lv ? 'cur' : n === lv + 1 ? 'next' : 'lock2';
      let right;
      if (n < lv) right = '<span style="color:var(--ok)">已達成</span>';
      else if (n === lv) right = '<span style="color:var(--brass-light)">目前</span>';
      else if (n === lv + 1 && pr) right = `<span style="color:var(--wait)">下一段</span><div class="lv-need"><span>手數 ${Fmt.num(pr.hands[0])} / ${Fmt.num(pr.hands[1])}</span><span>桌子 ${pr.tables[0]} / ${pr.tables[1]}</span></div><div class="meter"><i style="width:${(pr.ratio * 100).toFixed(1)}%"></i></div>`;
      else right = '<span style="color:#8A6E55">未開放</span>';
      return `<div class="lvrow px ${cls}"><canvas class="lvb" data-t="${i}" width="12" height="12"${n > lv + 1 ? ' style="filter:grayscale(1) brightness(.6)"' : ''}></canvas>
        <div><div class="ln"><b class="num">Lv.${n}</b>${f.name}</div><div class="lu">${TIER_UNLOCK[i] || ''}${fameNext(n)}</div></div><div class="st num">${right}</div></div>`;
    }).join('');
    return `<div class="grab"></div>
      <div class="sheet-head"><div><h2>名氣段位</h2><div class="sub num">大底池 ${s.bigPotCount} 次・皇家同花順 ${s.royalCount} 次・單手最高抽水 ${Fmt.num(s.bestHandRake)}</div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button></div>
      <div style="margin-top:12px">${rows}</div>`;
  }

  // ================= 客人圖鑑（從俱樂部分頁進入）=================
  let dexSel = null;
  function dexState(ty) {
    const c = st().codex[ty.id];
    if (c && c.got) return 'got';
    if (c && c.seen > 0) return 'seen';
    return 'sil';
  }
  function slotHint(ty) {
    if (SIL_HINT[ty.id] && !P4.got(ty.id)) return SIL_HINT[ty.id];
    const keys = Object.keys(ty.slotMult || {}).filter(k => k !== '_other');
    if (!keys.length) return '偶爾會出現';
    return keys.join('、') + '比較常出現';
  }
  function dexCanvas(ty, W, H, K, x, y, mode, isNew) {
    const cv = document.createElement('canvas');
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const c = off.getContext('2d');
    Px.drawFloor(c, W, H, 0);
    if (mode !== 'sil') { c.fillStyle = 'rgba(255,200,110,.16)'; c.fillRect(0, 0, W, H); }
    c.fillStyle = 'rgba(22,13,8,.5)'; c.fillRect(x + 1, y + 16, 12, 2); c.fillRect(x + 3, y + 18, 8, 1);
    const g = Object.assign({}, Px.GUEST_LOOKS[ty.id], { _mode: mode === 'sil' ? 'sil' : null, phase: 0, habit: 'tea' });
    Px.drawRows(c, Px.styleRows(Px.BASE_FRONT, g, false), x + 1, y + 1, g);
    if (mode === 'sil') { c.fillStyle = 'rgba(10,5,2,.45)'; c.fillRect(0, 0, W, H); Px.drawBubbleQ(c, x + 13, y); }
    if (mode === 'got' && isNew) Px.drawHeart(c, x + 14, y);
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * K * dpr; cv.height = H * K * dpr; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }
  // ---- 圖鑑分頁「常客」「街坊」（企劃 13 第 98-6 節）：街坊＝路人 18 格，見過次數存在 S.codexNpc ----
  let dexTab = 'regular';
  const npcOn = () => typeof Npc !== 'undefined' && typeof CONFIG_NPC !== 'undefined' && Npc.on();
  function dexTabsHtml() {
    if (!npcOn()) return '';
    const N = CONFIG_NPC.codex.tabNames, cells = CONFIG_NPC.codex.cells.length;
    return `<div class="seg dex-tabs" role="tablist">
      <button class="sg${dexTab === 'regular' ? ' on' : ''}" data-act="dexTab" data-v="regular" aria-pressed="${dexTab === 'regular'}">${esc(N.regular)}<small class="num">${Game.codexGotCount()} / ${C().guests.types.length}</small></button>
      <button class="sg${dexTab === 'npc' ? ' on' : ''}" data-act="dexTab" data-v="npc" aria-pressed="${dexTab === 'npc'}">${esc(N.npc)}<small class="num">${Npc.gotCount()} / ${cells}</small>${Npc.tabNew() ? '<span class="tab-dot">新</span>' : ''}</button></div>`;
  }
  const npcCell = cid => { const c = st().codexNpc && st().codexNpc[cid]; return c || { seen: 0, got: false, isNew: false }; };
  const npcState = cid => { const c = npcCell(cid); return c.got ? 'got' : c.seen > 0 ? 'seen' : 'sil'; };
  const npcBadge = cid => typeof Jackpot !== 'undefined' && Jackpot.hasNpcBadge(cid);   // 壞牌傳奇徽章（同一格的人共用；和常客一樣收錄後才顯示）
  function npcSheetHtml() {
    const X = CONFIG_NPC.codex, n = Npc.gotCount(), total = X.cells.length, nx = Npc.nextSet(), tt = Npc.title();
    const goal = nx ? nx.n : total;
    const cell = cc => {
      const m = npcState(cc.id), c = npcCell(cc.id);
      let sub;
      if (m === 'got') sub = `<div class="story">「${esc(cc.story)}」</div>`;
      else if (m === 'seen') sub = `<div class="cnt num">見過 ${c.seen} / ${X.need} 次</div><div class="mini"><i style="width:${Math.min(100, c.seen / X.need * 100)}%"></i></div>`;
      else sub = `<div class="sub">${esc(cc.hint)}</div>`;
      return `<div class="cell px npcc ${m}" data-act="dexNpc" data-cid="${cc.id}">${m === 'got' && c.isNew ? '<span class="new">新收錄</span>' : ''}${m === 'got' && npcBadge(cc.id) ? '<span class="bbjl" title="壞牌傳奇">壞牌傳奇</span>' : ''}<span class="dexpic" data-npcpic="${cc.id}" data-mode="${m}"></span>
        <div class="nm">${m === 'sil' ? '？？？' : esc(cc.name)}</div>${sub}</div>`;
    };
    return `<div class="page-head">
        <div class="ph-row"><button class="back px" data-act="dexBack" aria-label="返回">‹</button><h2>客人圖鑑</h2>${tt ? `<span class="npc-title">「${esc(tt)}」</span>` : ''}<span class="ph-count num">街坊 ${n} / ${total}</span></div>
        <div class="ph-bar"><div class="meter" style="flex:1"><i style="width:${Math.min(100, n / goal * 100).toFixed(1)}%"></i></div><span>${nx ? `收錄 ${nx.n} 格得頭銜「${esc(nx.title)}」` : `頭銜「${esc(tt || '')}」`}</span></div>
        <div class="ph-bonus num">圖鑑獎勵：抽水永久 +${(Game.codexRakeBonus() * 100).toFixed(1)}%（常客＋街坊）・街坊每收錄 1 格 +${X.perCollectU}U 金幣</div>
        ${dexTabsHtml()}
      </div><div class="grid">${X.cells.map(cell).join('')}</div>`;
  }
  // 街坊代表頭像：每格用固定 seed 畫一位（情侶畫兩人並排、上衣同色）
  function npcDexCanvas(cid, mode, W, H, K, x, y) {
    const cc = CONFIG_NPC.codex.cells.find(c => c.id === cid), ci = CONFIG_NPC.codex.cells.indexOf(cc);
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const c = off.getContext('2d');
    Px.drawFloor(c, W, H, 0);
    if (mode !== 'sil') { c.fillStyle = 'rgba(255,200,110,.16)'; c.fillRect(0, 0, W, H); }
    const ids = (cc && cc.pic) || [];
    const pc = ids.length > 1 ? Px.NPC_PAL.tops[3] : null;
    ids.forEach((id, k) => {
      const fx = ids.length > 1 ? x - 7 + k * 14 : x;
      c.fillStyle = 'rgba(22,13,8,.5)'; c.fillRect(fx + 1, y + 16, 12, 2);
      const g = Object.assign(Px.npcLook(id, CONFIG_NPC.codex.picSeed + ci * 37 + k, pc), { _mode: mode === 'sil' ? 'sil' : null, phase: 0 });   // 每格不同 seed（Thor 建議）
      Px.drawRows(c, Px.styleRows(Px.BASE_FRONT, g, false), fx + 1, y + 1, g);
    });
    if (mode === 'sil') { c.fillStyle = 'rgba(10,5,2,.45)'; c.fillRect(0, 0, W, H); Px.drawBubbleQ(c, x + 13, y); }
    const cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1;
    cv.width = W * K * dpr; cv.height = H * K * dpr; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }
  function openNpcDetail(cid) {
    const X = CONFIG_NPC.codex, cc = X.cells.find(c => c.id === cid);
    if (!cc) return;
    const m = npcState(cid), c = npcCell(cid);
    const names = [...new Set(CONFIG_NPC.bases.filter(b => b.cell === cid).map(b => b.pairNames ? b.pairNames.join('、') : b.name))].join('、');
    let body;
    if (m === 'got') body = `<div class="quote">「${esc(cc.story)}」</div><div class="kv num"><div><span>店裡叫他們</span><span>${esc(names)}</span></div><div><span>常出現</span><span>${esc(cc.hint)}</span></div><div><span>來店紀錄</span><span>見過 ${c.seen} 次</span></div>${npcBadge(cid) ? '<div><span>徽章</span><span style="color:var(--gold)">壞牌傳奇</span></div>' : ''}</div>`;
    else if (m === 'seen') body = `<div class="kv num"><div><span>來店紀錄</span><span>見過 ${c.seen} / ${X.need} 次</span></div><div><span>收錄後</span><span>看得到一句小介紹</span></div></div>`;
    else body = `<div class="kv"><div><span>提示</span><span>${esc(cc.hint)}</span></div></div>`;
    const d = $('#p4Detail');
    d.innerHTML = `<button class="x px" data-act="dexClose" style="position:absolute;right:14px;top:14px;z-index:2" aria-label="關閉">×</button>
      <span class="dtpic"></span><div class="dt-name">${m === 'sil' ? '？？？' : esc(cc.name)}</div>
      <div class="chips"><span class="chip" style="color:var(--brass-light)">${m === 'got' ? '收錄' : m === 'seen' ? '見過' : '未見過'}</span><span class="chip">街坊</span></div>${body}
      <button class="btn btn-ghost px" data-act="dexClose" style="width:100%">關閉</button>`;
    d.querySelector('.dtpic').replaceWith(Object.assign(npcDexCanvas(cid, m, 40, 26, 5, 13, 4), { className: 'dt-pic' }));
    d.classList.remove('hidden');
    $('#p4DetailScrim').classList.remove('hidden');
    if (c.got && c.isNew) { c.isNew = false; Game.save(); }
  }
  function codexSheetHtml() {
    if (npcOn() && dexTab === 'npc') return npcSheetHtml();
    const n = Game.codexGotCount(), total = C().guests.types.length;
    const steps = titleSteps(), nx = steps.find(x => n < x.n), cur = steps.filter(x => n >= x.n).pop();
    const nextTitle = nx ? `收錄 ${nx.n} 位得頭銜「${nx.name}」` : `頭銜「${cur.name}」`;
    const goal = nx ? nx.n : total;
    const cell = (ty, i) => {
      const m = dexState(ty), c = st().codex[ty.id] || { seen: 0 };
      const open = ty.fameLv <= st().fameTierLv;
      let sub;
      if (m === 'got') sub = `<div class="sub">${RARITY[ty.rarity]}・${esc(slotHint(ty).replace('比較常出現', '常客'))}</div>`;
      else if (m === 'seen') sub = `<div class="cnt num">見過 ${c.seen} / ${P4.needOf(ty)} 次</div><div class="mini"><i style="width:${Math.min(100, c.seen / P4.needOf(ty) * 100)}%"></i></div>`;
      else sub = `<div class="sub">${open ? esc(slotHint(ty)) : esc(P4.tierInfo(ty.fameLv).name) + '後出現'}</div>`;
      // P8 小修：開過壞牌彩池的輸家，圖鑑卡畫「壞牌傳奇」徽章
      const bbjLegend = m === 'got' && st().bbj && Array.isArray(st().bbj.legends) && st().bbj.legends.includes(ty.id);
      // P11c 稀有度（grade，和圖鑑分類 rarity 是兩回事）：普通不加；還沒收錄（剪影）不顯示
      const gr = m === 'got' && ty.grade && ty.grade !== 'common' && typeof CONFIG_GRADE !== 'undefined' ? ty.grade : '';
      return `<div class="cell px ${m}${ty.rarity === 'legend' ? ' legend' : ''}${gr ? ' rar-' + gr : ''}${dexSel === ty.id ? ' sel' : ''}" data-act="dex" data-id="${ty.id}" data-i="${i}">
        ${gr ? '<span class="rar-tag">' + esc(CONFIG_GRADE.names[gr] || '') + '</span>' : ''}${m === 'got' && c.isNew ? '<span class="new">新收錄</span>' : ''}${bbjLegend ? '<span class="bbjl" title="壞牌傳奇">壞牌傳奇</span>' : ''}<span class="dexpic"></span>
        <div class="nm">${m === 'sil' ? '？？？' : esc(ty.name)}</div>${sub}</div>`;
    };
    // P9：分成「常客」「稀客」「傳說」三區（企劃 37-4）；沒開 P9 時照舊一整格
    const all = C().guests.types.map((ty, i) => ({ ty, i }));
    const P9 = typeof CONFIG_CHARS !== 'undefined' && CONFIG_CHARS.enabled;
    const grid = list => `<div class="grid">${list.map(x => cell(x.ty, x.i)).join('')}</div>`;
    // P13e：有花色貴客時，黑桃夫人從「傳說」移到新的一排「花色貴客」（不算進上面的收錄數，黑桃夫人照舊算）
    const SUIT = typeof Suits !== 'undefined' && typeof SuitPx !== 'undefined' && Suits.on();
    const cells = P9
      ? [['常客', x => x.ty.rarity === 'common'], ['稀客', x => x.ty.rarity === 'uncommon' || x.ty.rarity === 'rare'], ['傳說', x => x.ty.rarity === 'legend' && !SUIT]]
          .map(([nm, f]) => { const l = all.filter(f); return l.length ? `<div class="dex-sec">${nm}<span class="num">${l.filter(x => P4.got(x.ty.id)).length} / ${l.length}</span></div>` + grid(l) : ''; }).join('')
        + (SUIT ? suitDexHtml() : '')
      : null;
    return `<div class="page-head">
        <div class="ph-row"><button class="back px" data-act="dexBack" aria-label="返回">‹</button><h2>客人圖鑑</h2><span class="ph-count num">收錄 ${n} / ${total}</span></div>
        <div class="ph-bar"><div class="meter" style="flex:1"><i style="width:${Math.min(100, n / goal * 100).toFixed(1)}%"></i></div><span>${nextTitle}</span></div>
        <div class="ph-bonus num">圖鑑獎勵：抽水永久 +${(Game.codexRakeBonus() * 100).toFixed(1)}%${cur ? '・頭銜「' + cur.name + '」' : ''}</div>
        ${dexTabsHtml()}
      </div>${cells != null ? cells : grid(all)}`;
  }
  // P13e 圖鑑「花色貴客」一排（設計稿第 9 區）：見過＝彩色、沒見過＝剪影；四位都見過＝稱號「四花色」
  const SUIT_SUB = { spade: '神秘女士', heart: '帶朋友來', diamond: '豪賭大戶', club: '門口挖角' };
  function suitDexHtml() {
    const TX = CONFIG_LEFT.suits.text, n = Suits.seenCount(), all4 = n >= 4;
    const SGS = '<span class="sgs"><i class="sgl spade">♠</i><i class="sgl heart">♥</i><i class="sgl diamond">♦</i><i class="sgl club">♣</i></span>';
    const cell = id => {
      const seen = Suits.seenOne(id), S = SuitPx.SUITS[id];
      const sub = seen ? SUIT_SUB[id] : id === 'spade' ? TX.dexSil : 'VIP 高額廳開張後才會出現';
      const act = id === 'spade' ? ` data-act="dex" data-sid="spade"` : '';
      return `<div class="cell px suitc ${id} ${seen ? 'got' : 'sil'}"${act}><span class="dexpic" data-suitpic="${id}" data-mode="${seen ? 'got' : 'sil'}"></span><div class="nm">${seen ? esc(S.name) : '？？？'}</div><div class="sub">${esc(sub)}</div></div>`;
    };
    return `<div class="dex-sec suit">${esc(TX.dexTitle)}${SGS}<span class="num" style="margin-left:auto">${n} / 4</span></div>
      <div class="grid suit4">${SuitPx.ORDER.map(cell).join('')}</div>
      <div class="suit-title${all4 ? '' : ' todo'}"><span class="st-sg">${SGS}</span><div><b>稱號「${esc(TX.titleName)}」</b><small>${all4 ? '四位花色貴客都見過了！' : `四位花色貴客都見過就能拿到（${n} / 4）`}</small></div></div>`;
  }
  function suitDexCanvas(id, mode) {
    const W = 34, H = 24, K = 3, dpr = window.devicePixelRatio || 1;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    SuitPx.paintDex(off.getContext('2d'), id, 10, 3, mode);
    const cv = document.createElement('canvas');
    cv.width = W * K * dpr; cv.height = H * K * dpr; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, 0, 0, cv.width, cv.height);
    return cv;
  }
  function paintDex(sh) {
    sh.querySelectorAll('[data-suitpic]').forEach(s => s.replaceWith(suitDexCanvas(s.dataset.suitpic, s.dataset.mode)));
    sh.querySelectorAll('[data-npcpic]').forEach(s => s.replaceWith(npcDexCanvas(s.dataset.npcpic, s.dataset.mode, 34, 24, 3, 10, 3)));   // 街坊
    sh.querySelectorAll('.cell[data-id]').forEach(cell => {
      const ty = P4.typeOf(cell.dataset.id), m = dexState(ty), c = st().codex[ty.id];
      const slot = cell.querySelector('.dexpic');
      if (slot) slot.replaceWith(dexCanvas(ty, 34, 24, 3, 10, 3, m, c && c.isNew));
    });
  }
  // 點格子：收錄的看完整資料；見過的只看頭像、名字、次數；剪影只看提示
  function detailHtml(id) {
    const ty = P4.typeOf(id), m = dexState(ty), c = st().codex[id] || { seen: 0, tc: [] };
    const open = ty.fameLv <= st().fameTierLv;
    const fx = [];
    const M = ty.mods || {};
    if (ty.whale) fx.push('大戶');
    if (M.buyIn) fx.push('買入 ×' + M.buyIn);
    if (M.stay) fx.push('停留時間 ×' + M.stay);
    if (M.patience) fx.push('耐心 ×' + M.patience);
    if (M.potBonus) fx.push('底池加成 ' + (M.potBonus > 0 ? '+' : '−') + Math.round(Math.abs(M.potBonus) * 100) + '%');
    if (M.bigPotChance) fx.push('他坐的桌大底池機率 ×' + M.bigPotChance);
    if (M.heatOnArrive) fx.push('走進門時熱度 +' + M.heatOnArrive);
    if (M.tableStayTick) fx.push('同桌客人待得更久');
    // P9 特殊行為
    if (ty.group) fx.push(ty.group.sharePatience ? '一定帶閨蜜，一起等、一起走' : '常揪朋友一起來');
    if (ty.partner) fx.push('和小陳同桌時兩人都多坐一會');
    if (ty.treat) fx.push('他那桌開出大底池就請全店喝飲料');
    if (ty.shark) fx.push('那桌抽水 ×' + ty.shark.tableRakeMult + '，但同桌散客坐得短');
    if (ty.drinkChanceMult) fx.push('那桌點飲料 ×' + ty.drinkChanceMult);
    if (ty.rarity === 'legend') fx.push('離開時留下一張黑桃 A');
    if (ty.id === 'spade' && typeof CONFIG_LEFT !== 'undefined' && CONFIG_LEFT.suits) fx.push('坐最大的高額桌，那桌下注 ×' + CONFIG_LEFT.suits.spade.tableBetMult);   // P13e
    if (ty.minTier) fx.push('只去' + CONFIG.tiers[ty.minTier - 1].name + '以上');
    let most = -1; (c.tc || []).forEach((v, i) => { if (v > 0 && (most < 0 || v > c.tc[most])) most = i; });
    const chips = `<span class="chip" style="color:var(--brass-light)">${m === 'got' ? '收錄' : m === 'seen' ? '見過' : '未見過'}</span><span class="chip">${RARITY[ty.rarity]}</span>` + (m === 'got' ? `<span class="chip">${esc(slotHint(ty).replace('比較常出現', '常客'))}</span>` : '');
    let body;
    if (m === 'got') {
      body = `<div class="quote">「${esc(QUOTES[id] || '')}」</div>
        <div class="kv num">
          <div><span>個性</span><span>${esc(PERSONA[id] || '')}</span></div>
          <div><span>效果</span><span style="color:var(--ok)">${esc(fx.join('、') || '標準客人')}</span></div>
          <div><span>常出現</span><span>${esc(Object.keys(ty.slotMult || {}).filter(k => k !== '_other').join('、') || '不挑時段')}</span></div>
          <div><span>來店紀錄</span><span>見過 ${c.seen} 次${most >= 0 ? '・最常坐 ' + (most + 1) + ' 號桌' : ''}</span></div>
          ${id === 'clerk' && P4.got('ol') ? '<div><span>好同事</span><span>小琪</span></div>' : ''}
          ${st().bbj && Array.isArray(st().bbj.legends) && st().bbj.legends.includes(id) ? '<div><span>徽章</span><span style="color:var(--gold)">壞牌傳奇</span></div>' : ''}
        </div>`;
    } else if (m === 'seen') {
      body = `<div class="kv num"><div><span>來店紀錄</span><span>見過 ${c.seen} / ${P4.needOf(ty)} 次</span></div><div><span>收錄後</span><span>看得到個性、效果和小故事</span></div></div>`;
    } else {
      body = `<div class="kv"><div><span>提示</span><span>${open ? esc(slotHint(ty)) : esc(P4.tierInfo(ty.fameLv).name) + '後出現'}</span></div></div>`;
    }
    return `<button class="x px" data-act="dexClose" style="position:absolute;right:14px;top:14px;z-index:2" aria-label="關閉">×</button>
      <span class="dtpic"></span>
      <div class="dt-name">${m === 'sil' ? '？？？' : esc(ty.name)}</div>
      <div class="chips">${chips}</div>${body}
      <button class="btn btn-ghost px" data-act="dexClose" style="width:100%">關閉</button>`;
  }
  function openDetail(id) {
    dexSel = id;
    const ty = P4.typeOf(id), c = st().codex[id];
    const d = $('#p4Detail');
    d.innerHTML = detailHtml(id);
    d.querySelector('.dtpic').replaceWith(Object.assign(dexCanvas(ty, 40, 26, 5, 13, 4, dexState(ty), c && c.isNew), { className: 'dt-pic' }));
    d.classList.remove('hidden');
    $('#p4DetailScrim').classList.remove('hidden');
    if (c && c.isNew) { c.isNew = false; Game.save(); }
  }
  function closeDetail() {
    dexSel = null;
    $('#p4Detail').classList.add('hidden');
    $('#p4DetailScrim').classList.add('hidden');
    UI.refreshSheet();
  }
  function buildDetail() {
    const d = document.createElement('div'); d.className = 'detail px hidden'; d.id = 'p4Detail';
    const s = document.createElement('div'); s.className = 'scrim p4scrim hidden'; s.id = 'p4DetailScrim';
    $('#app').appendChild(s); $('#app').appendChild(d);
    d.addEventListener('click', e => { if (e.target.closest('[data-act="dexClose"]')) closeDetail(); });
    s.addEventListener('click', closeDetail);
  }

  // ui.js 的面板呼叫這裡：回傳 html；afterRender 畫圖
  function sheetHtml(kind) { return kind === 'fame' ? fameSheetHtml() : codexSheetHtml(); }
  function afterRender(kind, sh) {
    if (kind === 'fame') sh.querySelectorAll('canvas.lvb').forEach(cv => Px.paintBadge(cv, Number(cv.dataset.t)));
    else paintDex(sh);
  }
  // 面板裡的點擊（回傳 true＝處理掉了）
  function onSheetAct(act, b) {
    if (act === 'dex') { openDetail(b.dataset.id || b.dataset.sid); return true; }
    if (act === 'dexTab') {   // 圖鑑分頁：常客／街坊
      dexTab = b.dataset.v === 'npc' ? 'npc' : 'regular';
      if (dexTab === 'npc' && !st().flags.npcTabSeen) { st().flags.npcTabSeen = true; Game.save(); }
      UI.refreshSheet();
      return true;
    }
    if (act === 'dexNpc') { openNpcDetail(b.dataset.cid); return true; }   // P13e 花色貴客那排的黑桃夫人用 data-sid（不被 paintDex 畫成一般格）
    if (act === 'dexBack') { UI.openSheetKind('club'); return true; }
    if (act === 'codex') { UI.openSheetKind('codex'); return true; }
    if (act === 'fame') { UI.openSheetKind('fame'); return true; }
    return false;
  }

  // ================= 初始化與每幀 =================
  function init() {
    buildHud();
    buildEventDom();
    buildCele();
    buildDetail();
    const note = document.createElement('div');
    note.className = 'p4note px hidden'; note.id = 'p4Note';
    $('#app').appendChild(note);

    Bus.on('hand', e => {
      if (!e.bigPot) return;
      Scene.bigPot(e.index, e.bigPot, e.rake);
    });
    Bus.on('fameUp', e => { celeQueue.push(e.lv); Game.save(); });
    Bus.on('collect', e => {
      notice(`<canvas class="nh" width="7" height="7"></canvas>收錄：${esc(P4.typeName(e.id))}<span class="num">+${Fmt.num(e.coins)} 金幣</span>`);
      Game.save();
      UI.refreshSheet();
    });
    // 街坊收錄（路人）：+3U；收錄 6／12／18 格時再跳一則頭銜
    Bus.on('npcCollect', e => {
      notice(`<canvas class="nh" width="7" height="7"></canvas>${esc(CONFIG_NPC.hints.npcCollect.replace('{name}', e.name))}<span class="num">+${Fmt.num(e.coins)} 金幣</span>`);
      if (e.set) notice(esc(CONFIG_NPC.hints.npcTitle.replace('{title}', e.set.title).replace('{rake}', (e.set.rake * 100).toFixed(1))) + (e.setCoins ? `<span class="num">+${Fmt.num(e.setCoins)} 金幣</span>` : ''));
      Game.save();
      UI.refreshSheet();
    });
    // P9：有場務經理時寫「蘇經理幫你處理了」（改名後用暱稱）
    // 企劃 15：經理代選 → 「蘇經理處理了「下雨天」：門口放傘架、送熱茶」（前面放半身像）
    Bus.on('autoResolved', () => {
      const x = typeof Mgr !== 'undefined' ? Mgr.takeNote() : null;
      if (P4.managerDid && x && typeof MgrUI !== 'undefined') notice(MgrUI.noteHtml(x));
      else notice(esc(P4.managerDid && typeof Dealers !== 'undefined' ? Dealers.staffName('manager') + '幫你處理了。' : C().hints.autoResolved));
      Game.save();
      if (cardOpen) closeCard();
    });
    Bus.on('eventPending', () => updateEnv());
  }
  function frame(dtMs) {
    pumpNote(dtMs);
    if (!on()) {
      ['#p4Env', '#p4EnvTip'].forEach(s => $(s).classList.add('hidden'));
      return;
    }
    updateEnv();
    refreshCard(dtMs);
    pumpCele();
    // 圖鑑門檻調低：讀舊存檔時直接收錄的常客，只跳這一則（企劃 98-9）
    if (typeof Npc !== 'undefined') { const t = Npc.takeLowerNeedNotice(); if (t) { notice(esc(t)); Game.save(); } }
  }

  return {
    init, frame, updateHud, sheetHtml, afterRender, onSheetAct, openCard, closeCard, notice,
    get cardOpen() { return cardOpen; },
    get busy() { return cardOpen || celeOpen || !$('#p4Detail').classList.contains('hidden'); },
    get celeOpen() { return celeOpen; },
    get celePending() { return celeQueue.length > 0; },   // P10a：慶祝還在排隊
    get notes() { return noteQueue.slice(); },
  };
})();
