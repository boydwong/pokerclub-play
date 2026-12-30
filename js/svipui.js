// P13i 天字號桌、分店籌備牌的介面：左欄格子的畫面資料、地圖標籤、大底池演出、面板（開桌／鎖住條件／打牌中）、主店大門旁的分店籌備牌
// 畫面照 design/mockup-left2.html（美術規範第 24 節）；規則在 js/svip.js；數字、文字在 CONFIG_LEFT.svip、CONFIG_LEFT.text（js/config.js）
// 面板種類：'svip' 天字號桌（打牌中）、'svipBuy' 開桌／鎖住條件、'branch' 開分店（籌備中）；由 js/leftui.js 轉過來
const SvipUI = (() => {
  const st = () => Game.S;
  const on = () => typeof Svip !== 'undefined' && Svip.on() && !!st();
  const C = () => CONFIG_LEFT.svip;
  const T = () => CONFIG_LEFT.text;
  const KINDS = ['svip', 'svipBuy', 'branch'];
  const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; paintCrn(el); } };
  const coinIcon = () => '<canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>';
  const LOCK = '<canvas class="pxicon lk" data-icon="lock" width="14" height="14"></canvas>';
  const CRN = '<canvas class="crn" width="18" height="10"></canvas>';
  const CRN2 = '<canvas class="crn" width="18" height="10" style="width:36px;height:20px"></canvas>';
  const fill = (s, o) => Object.keys(o).reduce((a, k) => a.split('{' + k + '}').join(o[k]), s);
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const money = v => Fmt.num(Math.round(v));
  const reduced = () => typeof Scene !== 'undefined' && Scene.reducedMotion;
  const now = () => performance.now();
  // 標籤、面板裡的小皇冠（canvas.crn）
  function paintCrn(root) { if (!root || typeof SvipPx === 'undefined') return; root.querySelectorAll('canvas.crn').forEach(cv => { if (cv._p) return; cv._p = 1; SvipPx.crown(cv.getContext('2d'), 0, 0, 2); }); }

  // ================= 在座的人長什麼樣 =================
  // 無名大戶＝VipPx 6 款；Ace、老 K、科技新貴＝正式版；花色貴客＝SuitPx；其他有名字的＝圖鑑固定造型
  function lookOf(p) {
    if (!p.id) return VipPx.look(p.look || VipPx.ANON[p.i % VipPx.ANON.length]);
    if (VipPx.LOOKS[p.id]) return VipPx.look(p.id);
    if (Svip.SUIT_IDS.includes(p.id) && typeof SuitPx !== 'undefined') return Scene.suitLook(p.id);
    return Px.hasLook(p.id) ? Px.typedLook(p.id, 7) : Px.makeGuest(7);
  }
  const nameOf = p => (p.id ? Svip.whoName(p) : (VipPx.LOOKS[p.look] ? VipPx.LOOKS[p.look].name : '無名大戶'));

  // ================= 演出（只在畫面上；規則那邊用 game.hold 暫停手數）=================
  let fx = null;        // 大底池演出 { kind, pot, tip, win, winName, t0, until }
  let names = null;     // 開打時名字跳 3 秒 { until }
  let shownPot = 0;     // 這手正在長大的底池（只是畫面，真正的大小在這手打完才決定）
  const fxOn = () => !!fx && now() < fx.until && !reduced();

  // ================= 左欄格子的畫面資料（Scene.wingGeom 呼叫；給 SvipPx.drawSvip）=================
  function view(cy) {
    if (!on()) return null;
    const s = Svip.state();
    if (s === 'lock' || s === 'empty') return { state: s };
    const x = Svip.S, g = Svip.game, d = Svip.dealer();
    const v = { state: s === 'end' ? 'gather' : s, seated: [], guests: {}, dealer: d ? Px.dealerLook(d.id) : Px.tempDealerLook(1), lv: x.lv, pot: 0, fx: null, win: null, k: 0, cam: !!(g && g.streamer) };
    Svip.seatedNow().forEach(p => { v.seated.push(p.i); v.guests[p.i] = lookOf(p); });
    if (g && g.st === 'run') {
      const bbs = shownPot / Math.max(1, g.bb);
      v.pot = bbs < 20 ? 0 : bbs < 40 ? 1 : 2;
    }
    if (fxOn()) { v.fx = fx.kind; v.win = fx.win; v.k = Math.floor((now() - fx.t0) / 125); }
    return v;
  }

  // ================= 地圖標籤（LeftUI.tags 呼叫；座標＝左欄 x − LW）=================
  function tag(setTag, X, cy) {
    if (!on()) return;
    const s = Svip.state(), nm = C().name, top = cy - 47, g = Svip.game, LCX = 84;
    const put = (k, x, y, cls, html, el) => { const e = setTag(k, x, y, cls, html, el); paintCrn(e); return e; };
    if (s === 'lock') { put('lfXLsvip', X(LCX), cy - 9, 'tag locked stack svlock', `<span class="l1">${LOCK}${esc(nm)}</span><small>${esc(Svip.lockText() || T().comingSoon || '')}</small>`); return; }
    if (s === 'empty') {
      const cost = Svip.openCost(), ok = st().coins >= cost, lb = '開' + nm;
      const html = ok ? `${esc(lb)} ${coinIcon()}${Fmt.num(cost)}` : `<span>${esc(lb)} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
      const el = put('lfXBsvip', X(LCX), cy - 9, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', html, 'button');
      el.dataset.act = 'leftBuy'; el.dataset.v = 'svip';
      return;
    }
    const n = Svip.seatedNow().length;
    if (s === 'idle') { const t = Svip.nextIn(); put('lfXsvip', X(LCX), top, 'tag sv off', `${CRN}${esc(nm)}・${t > 0 ? '下一局 ' + mmss(t) : '大戶快到了'}<span class="seat num">今晚 ${Svip.todayCount()}/${C().dailyMax}</span>`); }
    else if (s === 'ended') put('lfXsvip', X(LCX), top, 'tag sv off', `${CRN}今晚散了・明天再來（05:00）`);
    else if (s === 'gather') put('lfXsvip', X(LCX), top, 'tag sv', `${CRN}${esc(nm)}・組局中<span class="seat num">${n}/${C().seats}</span>`);
    else if (s === 'end') put('lfXsvip', X(LCX), top, 'tag sv off', `${CRN}${esc(nm)}・散場`);
    else if (!fxOn()) {
      put('lfXsvip', X(LCX), top, 'tag sv', `${CRN}${esc(nm)}・第 ${Math.min(g.hands, g.hand + 1)}/${g.hands} 手<span class="seat num">${n}/${C().seats}</span>`);
      put('lfXPsvip', X(LCX), cy + 17, 'svpot num', `底池 ${money(shownPot)}<small>${esc(T().svChips)}</small>`);
    }
    // 開打時名字跳 3 秒（之後點桌子看面板）
    if (names && now() < names.until && g) Svip.seatedNow().forEach(p => {
      // 地圖上的名字用短稱（陳董、Vivi…），最左、最右兩位往內對齊，才不會超出左欄（全名看面板）
      const dx = SvipPx.SVS[p.i].dx, edge = p.i === 0 ? ' l' : p.i === 5 ? ' r' : '';
      const nm = p.id ? ((C().nameShort || {})[p.id] || nameOf(p)) : '無名大戶';
      setTag('lfXNsvip' + p.i, X(LCX + dx + (p.i === 0 ? -16 : p.i === 5 ? 16 : 0)), cy - 6 + (p.i % 2 ? 8 : 0), 'svname' + (p.id ? '' : ' anon') + edge, esc(nm));
    });
    // 大底池演出：大字＋金額＋打賞（減少動態時改放牌子，見 onHand）
    if (fxOn()) {
      const big = fx.kind === 'mega' ? T().svMega : T().svBig;
      setTag('lfXFsvip', X(LCX), cy - 92, 'svfx' + (fx.kind === 'mega' ? ' mega' : ''),
        `<b>${esc(big)}</b><span class="amt num">${money(fx.pot)}<small>${esc(T().svChips)}</small></span>${fx.tip > 0 ? `<span class="tip num">${esc(fill(T().svTip, { y: money(fx.tip) }))}</span>` : ''}`);
    }
  }

  // ================= 橫幅（畫面上方一條；點了就收）=================
  function banner(html, sec, cls) {
    const map = document.getElementById('map');
    if (!map) return;
    map.querySelectorAll('.svban').forEach(e => e.remove());
    const el = document.createElement('div');
    el.className = 'svban' + (cls ? ' ' + cls : '');
    el.innerHTML = html;
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('pointerup', e => { e.stopPropagation(); el.remove(); });
    map.appendChild(el);
    setTimeout(() => el.remove(), sec * 1000);
  }
  const atLeft = () => typeof Scene !== 'undefined' && Scene.atLeft && Scene.atLeft();
  const svY = () => { const cy = Scene.svipCy ? Scene.svipCy() : null; return cy == null ? 200 : cy; };
  const ping = (text, sub) => Scene.leftPing(text, svY() - 20, sub, 'sv');

  // ================= 事件 =================
  function onHand(e) {
    const g = Svip.game;
    shownPot = 0;
    const big = e.kind === 'big' || e.kind === 'mega';
    if (e.rake + e.tip > 0 && Scene.xpFloat) Scene.xpFloat('svip', '+' + Fmt.round(e.rake + e.tip));
    if (!big) return;
    const sec = e.kind === 'mega' ? C().megaShowSec : C().bigShowSec;
    const title = e.kind === 'mega' ? T().svMega : T().svBig;
    if (reduced()) {
      // 減少動態：不噴金幣，只放一張牌子 2 秒
      if (g) g.hold = Math.min(g.hold, 2);
      banner(`${esc(title)}${money(e.pot)}<small>${esc(e.winName)} 贏了・${esc(fill(T().svTip, { y: money(e.tip) }))}</small>`, 2);
    } else fx = { kind: e.kind, pot: e.pot, tip: e.tip, win: e.win, winName: e.winName, t0: now(), until: now() + sec * 1000 };
    if (!atLeft()) ping(C().short + ' ' + title.replace(/！$/, ''), money(e.pot));
  }
  function onEnd(e) {
    if (e.why === 'away') return;
    last = { fee: 0, rake: 0, tip: 0, sum: e.sum };
    const g = Svip.game;
    if (g) last = { fee: g.fee, rake: g.rake, tip: g.tip, sum: g.fee + g.rake + g.tip };
    const who = e.who || '無名大戶';
    const txt = fill(T().svEnd, { who, x: money(e.best), y: money(e.sum) });
    if (atLeft()) banner(`<span>${esc(who)} 今晚手氣最旺！<small>最大底池 ${money(e.best)}（${esc(T().svChips)}）</small></span><span class="r">店收<br>＋${money(e.sum)}</span>`, 5, 'svend');
    else UI.toast(txt);
  }
  let last = null;   // 上一場的收入（散場後面板還看得到）
  const BANNERS = {
    treat: () => `搶著買單！<small>${esc(T().svTreat)}打賞 ×${C().combos.treat.tip}</small>`,
    rival: () => `宿敵對決！<small>${esc(T().svRival.replace(/，?宿敵對決！$/, ''))}，大底池 ×${C().combos.rival.big}</small>`,
    duel: () => `黑方對賭！<small>${esc(T().svDuel)}</small>`,
  };
  function init() {
    if (typeof Bus === 'undefined') return;
    Bus.on('svOpen', () => { UI.toast(C().name + '開張！' + T().svOffline); });
    Bus.on('svGather', e => {
      shownPot = 0;
      if (e.first) UI.toast(T().svFirst);
      if (!atLeft()) ping(C().short + ' 組局了');
    });
    Bus.on('svStart', () => { names = { until: now() + 3000 }; shownPot = 0; });
    Bus.on('svHand', onHand);
    Bus.on('svEnd', onEnd);
    Bus.on('svAway', () => UI.toast(T().svAway));
    Bus.on('svClub', () => UI.toast(T().svClub));
    Bus.on('svBanner', e => { const f = BANNERS[e.id]; if (!f) return; if (atLeft()) banner(f(), 4); else UI.toast(f().replace(/<[^>]+>/g, ' ')); });
    if (typeof Scene !== 'undefined' && Scene.addOverlay) Scene.addOverlay({ tags: branchTags, tap: branchTap });
  }
  let acc = 0;
  function frame(dtMs) {
    if (!on()) return;
    const g = Svip.game;
    if (g && g.st === 'run' && !(g.hold > 0) && !(g.pause > 0)) shownPot += g.bb * (24 / C().handSec) * dtMs / 1000 * (0.6 + Math.random() * 0.8);
    if (fx && now() > fx.until) fx = null;
    acc += dtMs; if (acc < 1000) return; acc = 0;
  }

  // ================= 點左欄的天字號 =================
  function onTap() {
    if (!on()) return;
    if (fxOn() || (Svip.game && Svip.game.hold > 0)) { fx = null; Svip.skipFx(); return; }   // 演出中點一下＝跳過
    const s = Svip.state();
    if (s === 'lock' || s === 'empty') open('svipBuy'); else open('svip');
  }
  function open(kind) {
    UI.openSheetKind(kind);
    if (kind === 'svip' || kind === 'svipBuy') { const sh = document.querySelector('#sheet'); Scene.focusXp('svip', sh ? sh.getBoundingClientRect().height : 300); }
  }

  // ================= 面板 =================
  const slotNo = () => CONFIG_LEFT.column.order.indexOf('svip') + 1;
  const head = (name, subKey, sub, icon) => `<div class="grab"></div>
      <div class="sheet-head${icon ? '' : ' sv-head'}"><div class="hic">${icon ? `<canvas class="pxicon" data-icon="${icon}" width="14" height="14" style="width:28px;height:28px"></canvas>` : CRN2}</div>
      <div><h2>${esc(name)}</h2><div class="sub num" data-k="${subKey}">${sub || ''}</div></div><button class="x px" data-act="close" aria-label="關閉">×</button></div>`;
  function sheetKey(kind) {
    if (kind === 'branch') return 'branch|' + branchVer();
    if (!on()) return kind + '|off';
    if (kind === 'svipBuy') return ['svipBuy', Svip.state(), Svip.condsOf().map(c => c.ok + c.v).join()].join('|');
    const g = Svip.game, d = Svip.dealer();
    return ['svip', Svip.state(), Svip.S.lv, g ? g.seats.map(p => p.i + (p.id || p.look) + p.out).join() : '', d ? d.id + d.lv : '', typeof Dealers !== 'undefined' && Dealers.on()].join('|');
  }
  function buyBuild() {
    const can = Svip.canOpen(), nm = C().name;
    if (Svip.isOpen()) return `${head(nm, 'bSub', '營業中')}<p class="sheet-p">已經開了。</p>`;
    if (!can) {
      const rows = Svip.condsOf().map(c => `<div class="${c.ok ? 'ok' : ''}"><span class="ck">${c.ok ? '✓' : ''}</span>${esc(c.n)}${c.id !== 'open' && c.v ? `<span class="nv">${c.ok ? esc(c.v) : '現在 ' + esc(c.v)}</span>` : ''}</div>`).join('');
      return `${head(nm, 'bSub', '還沒開放・左欄第 ' + slotNo() + ' 格')}<div class="buy-desc">${esc(T().svOpenLock)}</div><div class="svchk num">${rows}</div>`;
    }
    const bb = Svip.bbNow(1);
    return `${head(nm, 'bSub', '空位・左欄第 ' + slotNo() + ' 格')}<div class="buy-desc">${T().svDesc}</div>
      <div class="facts num">${T().svFacts.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}<div><span>盲注</span><b>${Fmt.num(bb / 2)}/${Fmt.num(bb)}</b></div></div>
      <button class="btn buy-go" data-act="svOpen" data-k="bGo"></button>`;
  }
  function buyUpdate(sh) {
    const b = sh.querySelector('[data-k="bGo"]');
    if (!b) return;
    UI.btnState(b, { cost: Svip.openCost(), label: '開' + C().name, col: true });
    b.classList.add('buy-go');
  }
  function lvRow() {
    const L = C().level, lv = Svip.S.lv;
    return `<div class="sv-lvrow num">${L.decor.map((n, i) => `<div class="${i + 1 === lv ? 'on' : ''}">Lv${i + 1}<b>${esc(n)}</b></div>`).join('')}</div>`;
  }
  function tableBuild() {
    const nm = C().name, P9 = typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on();
    return `${head(nm, 'svSub', '')}
      <div class="sv-now"><div class="l1"><span data-k="svSt"></span><span class="num" data-k="svCnt"></span></div><div class="bar"><i data-k="svBar" style="width:0"></i></div><div class="l2" data-k="svL2"></div></div>
      <div class="sec">這場店收到的錢（誰贏誰輸，店都不會虧）</div>
      <div class="svinc num"><div>場地費<b data-k="svFee"></b></div><div>抽水<b data-k="svRake"></b></div><div>大底池打賞<b data-k="svTip"></b></div></div>
      <div class="sv-sum"><span data-k="svSumK">這場合計</span><b class="num" data-k="svSum"></b></div>
      <div class="sec">今晚的大戶</div><div class="ply" data-k="svPly"></div>
      <div class="sec">本店最大底池</div><div class="rec">${CRN2}<div data-k="svRec"></div></div>
      <div class="sec">升級</div>
      <div class="ups"><div class="up px" data-row="svlv"><div class="ic px">${CRN2}</div><div class="up-mid"><div class="nm">包廂檔次<em data-k="svLv"></em></div><div class="ef" data-k="svLvEf"></div></div>
        <button class="btn" data-act="svUp" data-k="svUpBtn"></button></div>${lvRow()}</div>
      ${P9 ? P9UI.tableCardHtml() + '<div class="sv-dl" data-k="svDl"></div>' : ''}
      <div class="note-k">${esc(T().svOffline)}</div>`;
  }
  // 在座名單（大頭照＋名字＋身分章＋效果）
  const BADGE = { rich: ['', '富豪大戶'], pro: ['pro', '受邀牌手'], suit: ['suit', '花色貴客'], anon: ['anon', '無名大戶'] };
  function plyHtml() {
    const g = Svip.game;
    const list = g ? (g.st === 'gather' ? Svip.seatedNow() : g.seats.filter(p => !p.out)) : [];
    if (!list.length) return `<div><span>${esc(g ? '大戶陸續入座中…' : '還沒開局。')}</span></div>`;
    return list.map(p => {
      const [cls, idt] = BADGE[Svip.kindOfGuest(p.id)];
      return `<div><canvas class="face" data-svf="${p.i}" width="16" height="18"></canvas><span><b>${esc(nameOf(p))}</b><span class="idt ${cls}">${idt}</span><br><span class="${p.id ? 'g' : ''}">${esc(Svip.effText(p.id))}</span></span></div>`;
    }).join('');
  }
  function paintFaces(sh) {
    const g = Svip.game;
    if (!g) return;
    sh.querySelectorAll('canvas[data-svf]').forEach(cv => {
      const p = g.seats.find(q => !q.out && q.i === Number(cv.dataset.svf));
      if (!p || cv._p) return;
      cv._p = 1;
      const suit = Svip.SUIT_IDS.includes(p.id), top = suit ? 11 : 1, tmp = document.createElement('canvas');
      tmp.width = 16; tmp.height = 18 + top - 1;
      VipPx.draw(tmp.getContext('2d'), lookOf(p), 2, top, 'front', null, 16);
      const c = cv.getContext('2d'); c.clearRect(0, 0, 16, 18); c.drawImage(tmp, 0, tmp.height - 18, 16, 18, 0, 0, 16, 18);
    });
  }
  const pctOf = (a, b) => Math.max(0, Math.min(100, Math.round(a / Math.max(1e-9, b) * 100)));
  function tableUpdate(sh) {
    if (!on()) return;
    const q = k => sh.querySelector(`[data-k="${k}"]`), g = Svip.game, x = Svip.S, s = Svip.state(), bb = Svip.bb();
    setText(q('svSub'), `超級 VIP 德州・盲注 ${Fmt.num(bb / 2)}/${Fmt.num(bb)}`);
    setText(q('svCnt'), `今晚 ${Svip.todayCount()}／${C().dailyMax} 場`);
    const n = Svip.seatedNow().length;
    let t1 = '', l2 = '', bar = 0;
    if (s === 'idle') { const t = Svip.nextIn(); t1 = '沒開局'; l2 = esc(t > 0 ? fill(T().svIdle, { t: mmss(t), n: Svip.todayCount() }) : fill(T().svIdleSoon, { n: Svip.todayCount() })); }
    else if (s === 'ended') { t1 = '今晚打完了'; l2 = esc(T().svEnded); bar = 100; }
    else if (s === 'gather') { t1 = fill(T().svGather, { n }); l2 = `每人買入 ${money(Svip.buyIn())}・大戶陸續入座`; bar = pctOf(g.gsec - g.left, g.gsec); }
    else if (s === 'run') { t1 = '打牌中・' + fill(T().svRun, { h: Math.min(g.hands, g.hand + 1), H: g.hands }); l2 = `每人買入 ${money(Svip.buyIn())}・這手底池 <b class="num" style="color:#FFD66B">${money(shownPot)}</b>（${esc(T().svChips)}）`; bar = pctOf(g.hand, g.hands); }
    else if (s === 'end') { t1 = '散場'; l2 = esc(fill(T().svEnd, { who: g.bestWho || '無名大戶', x: money(g.best), y: money(g.fee + g.rake + g.tip) })); bar = 100; }
    if (g && g.pause > 0) l2 = '老闆回來了，大戶 ' + Math.ceil(g.pause) + ' 秒後繼續';
    setText(q('svSt'), t1); setHTML(q('svL2'), l2);
    const b = q('svBar'); if (b && b.style.width !== bar + '%') b.style.width = bar + '%';
    const inc = g ? { fee: g.fee, rake: g.rake, tip: g.tip } : last || { fee: 0, rake: 0, tip: 0 };
    setText(q('svFee'), '＋' + money(inc.fee)); setText(q('svRake'), '＋' + money(inc.rake)); setText(q('svTip'), '＋' + money(inc.tip));
    setText(q('svSumK'), g || !last ? '這場合計' : '上一場合計');
    setText(q('svSum'), '＋' + money(inc.fee + inc.rake + inc.tip));
    const ply = q('svPly'), ph = plyHtml(); if (ply && ply._html !== ph) { ply.innerHTML = ph; ply._html = ph; paintFaces(sh); }
    const B = x.best;
    setHTML(q('svRec'), B ? `<b class="num">${money(B.pot)}</b>${(() => { const d = new Date(B.at); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; })()}・${esc(B.who || '無名大戶')} 贏走` : '還沒開出大底池');
    // 包廂檔次
    const lv = x.lv, max = Svip.maxLv(), btn = q('svUpBtn');
    setHTML(q('svLv'), lv >= max ? `Lv.${lv}（最高）` : `Lv.${lv} → ${lv + 1}`);
    const L = C().level;
    const more = l => (l === 3 ? `組局只要 ${L.gatherSecFromLv3} 秒` : l === 4 ? `最少 ${L.minArriveLv4} 位大戶到場` : l === 5 ? '每場一定坐滿 6 人' : '更氣派');
    setHTML(q('svLvEf'), lv >= max ? `盲注 ×${Svip.lvMult(lv).toFixed(2)}・${esc(L.decor[lv - 1])}` : `盲注 ×${Svip.lvMult(lv).toFixed(2)} → <b>×${Svip.lvMult(lv + 1).toFixed(2)}</b><br>${esc(more(lv + 1))}，多一座${esc(L.decor[lv])}`);
    if (btn) {
      if (lv >= max) UI.btnState(btn, { disabledText: '已滿級' });
      else if (Svip.topTables() < Svip.upNeed(lv + 1)) UI.btnState(btn, { disabledText: `要 ${Svip.upNeed(lv + 1)} 張頂級 VIP 桌`, sub: '現在 ' + Svip.topTables() });
      else UI.btnState(btn, { cost: Svip.upCost(), label: '升級', col: true });
    }
    // 荷官
    if (typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on()) {
      P9UI.updateTableCard(sh, 'svip');
      const d = Svip.dealer();
      setText(q('svDl'), d ? `Lv${d.lv}：每場多打 ${Svip.dealerHands(d)} 手` + (Dealers.spOf(d) === 'lucky' ? '・招財：有機會多來一位有名字的客人' : Dealers.spOf(d) === 'fortune' ? '・好運：大底池更常出現' : Dealers.spOf(d) === 'kind' ? '・親切：還沒收錄的客人圖鑑多算' : Dealers.spOf(d) === 'steady' && Dealers.starOf(d) >= C().dealer.steadyFromStar ? '・穩重：梅花夫人帶不走大戶' : '') : `代班荷官：每場照 ${C().hands} 手打。派荷官上桌，每 2 級多打 1 手。`);
    }
  }
  // 開分店（籌備中）
  function branchBuild() {
    return `${head(T().branchTitle, 'brSub', T().branchSub, 'club')}<div class="buy-desc">${esc(T().branchBody)}${branchVer() >= 6 ? `<br><b>${esc(T().branchLv6)}</b>` : ''}</div>
      <button class="btn btn-felt buy-go" data-act="close">知道了</button>`;
  }
  const build = kind => (kind === 'branch' ? branchBuild() : kind === 'svipBuy' ? buyBuild() : tableBuild());
  function afterRender(kind, sh) { paintCrn(sh); if (kind === 'svip') paintFaces(sh); }
  function update(kind, sh) { if (!on()) return; if (kind === 'svipBuy') buyUpdate(sh); else if (kind === 'svip') tableUpdate(sh); }
  function onAct(act) {
    if (!on()) return false;
    if (act === 'svOpen') {
      if (Svip.openTable()) { Game.save(); open('svip'); return true; }
      UI.toast(Svip.canOpen() ? '金幣不夠' : '還不能開');
      return 'render';
    }
    if (act === 'svUp') {
      if (Svip.upgrade()) { Game.save(); UI.toast('包廂升到 Lv.' + Svip.S.lv + '：多一座' + C().level.decor[Svip.S.lv - 1]); }
      else UI.toast(Svip.S.lv >= Svip.maxLv() ? '已經是最高檔次' : Svip.canUp() ? '金幣不夠' : `要 ${Svip.upNeed(Svip.S.lv + 1)} 張頂級 VIP 桌`);
      return 'render';
    }
    return false;
  }

  // ================= 分店籌備牌（主店大門左邊；企劃 129）=================
  // 段位 1～4 沒有、5 蓋布、6 城市地圖（P17 開放後換金框「前往分店」）
  const branchVer = () => (st() && Game.p4On() ? (st().fameTierLv >= 6 ? 6 : st().fameTierLv >= 5 ? 5 : 0) : 0);
  let popUntil = 0;
  function drawBranch(c, H, t) { const v = branchVer(); if (v && typeof SvipPx !== 'undefined') SvipPx.drawBranch(c, H, v, t); }
  function branchTags(setTag) {
    const v = branchVer();
    if (!v) return;
    const H = Scene.sceneH();
    if (v === 5) setTag('brL', 48, H - 11, 'br-lbl', '分店');
    else { const el = setTag('brL', 47.5, H - 11, 'br-lbl', '分店<br>籌備'); if (el.style.fontSize !== '11px') el.style.fontSize = '11px'; }
    // 第一次出現：冒一次小泡泡，6 秒或點過就收掉（記在 seenHints，不另外跳視窗）
    const s = st();
    if (Array.isArray(s.seenHints) && !s.seenHints.includes('branchPop')) { s.seenHints.push('branchPop'); popUntil = now() + 6000; }
    if (now() < popUntil) setTag('brPop', 40, H - 24, 'br-pop', esc(T().branchPop));
  }
  function branchTap(lx, ly) {
    if (!branchVer()) return false;
    const H = Scene.sceneH();
    if (lx < 2 || lx > 70 || ly < H - 20 || ly > H) return false;   // 上緣 H−20：不吃到紅龍柱排隊客人的腳（企劃 131-4 第 13 點）
    popUntil = 0;
    UI.openSheetKind('branch');
    return true;
  }

  const debug = { get fx() { return fx; }, get names() { return names; }, popUntil: () => popUntil, branchVer };
  return { KINDS, view, tag, onTap, open, sheetKey, build, afterRender, update, onAct, init, frame, drawBranch, branchVer, lookOf, debug };
})();
