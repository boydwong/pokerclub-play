// P13e 四花色人物的畫面：上方小卡、進門／離開橫幅與跳字、門口光暈、梅花夫人（門口搖扇、帶走客人、點她送走）、高額桌邊特效與小牌
// 照設計稿 docs/設計稿/P13e_花色人物/index.html（第 11 區）與 docs/美術規範.md 第 18 節；規則在 js/suits.js，像素圖在 js/suitpx.js
// 場景的部分掛在 Scene.addOverlay（draw 畫在主店座標、glow 疊在放大後的畫面、tags 是 HTML 小牌、tap 點梅花夫人）
const SuitUI = (() => {
  const $ = s => document.querySelector(s);
  const T = () => CONFIG_LEFT.suits.text;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = v => (v < 0 ? '−' : '+') + Fmt.num(Math.abs(Math.round(v)));
  const mmss = sec => Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
  const on = () => typeof Suits !== 'undefined' && Suits.on();
  const SU = id => SuitPx.SUITS[id];
  const reduced = () => typeof Scene !== 'undefined' && Scene.reducedMotion;
  const hiId = id => id === 'spade' || id === 'diamond';
  const atHi = e => hiId(e.id) && e.where && e.where !== 'svip';   // P13i 坐天字號的不在高額桌

  // ================= 場景跳字（.sfloat，1.6 秒往上淡出）=================
  function sfloat(lx, ly, text, cls) {
    const layer = Scene.layerEl;
    if (!layer) return;
    const f = document.createElement('div');
    f.className = 'sfloat' + (cls ? ' ' + cls : '');
    f.textContent = text;
    f.style.left = (lx * Scene.scale) + 'px'; f.style.top = (ly * Scene.scale) + 'px';
    layer.appendChild(f);
    setTimeout(() => f.remove(), 1700);
  }

  // ================= 上方小卡 =================
  let topEl = null;
  const cards = new Map();   // id → { el, e }
  function effectHtml(e) {
    const C = CONFIG_LEFT.suits;
    if (e.where === 'svip') return `<span class="r">坐${CONFIG_LEFT.svip.short}・底池 ×${CONFIG_LEFT.svip.suits[e.id].pot}</span>`;   // P13i
    if (e.id === 'spade') return `<span class="r">她那桌下注 ×${C.spade.tableBetMult}</span>・店 <span class="${e.pl < 0 ? 'b' : 'g'}">${money(e.pl)}</span>`;
    if (e.id === 'heart') return `<span class="g">來客 ×${C.heart.arrivalMult}、餐飲 ×${C.heart.foodOrderMult}</span>`;
    if (e.id === 'diamond') return `<span class="r">下注 ×${C.diamond.tableBetMult}</span>・這趟 <span class="${e.pl < 0 ? 'b' : 'g'}">${money(e.pl)}</span>`;
    const F = Suits.clubCfg(e);
    if (e.half) return `<span class="half">減半</span> <span class="b">來客×${F.arrivalMult}・帶走${e.stolen}/${F.stealMax}</span>`;
    return `<span class="b">來客 ×${F.arrivalMult}・帶走 ${e.stolen} 位・熱度 ${e.heat ? '−' + Math.abs(e.heat) : '0'}</span>`;
  }
  // 點小卡：鏡頭移到他在的位置
  function focusOf(e) {
    if (e.where === 'svip') return Scene.svipCy ? Scene.svipCy() : Scene.sceneH() / 2;
    if (hiId(e.id)) return Scene.hiTableGeom(e.where).gy - 10;
    if (e.id === 'heart') return Scene.slotCy(Math.max(0, e.where)) - 20;
    return Scene.sceneH() - 40;
  }
  function cardOf(e) {
    let c = cards.get(e.id);
    if (c && c.e === e) return c;
    if (c) c.el.remove();
    const el = document.createElement('div');
    el.className = 'scard ' + e.id + (reduced() ? '' : ' in');
    el.dataset.suit = e.id;
    el.innerHTML = `<div class="hd"><canvas width="14" height="13"></canvas></div><div class="tx"><div class="nm"><i class="sgl ${e.id}">${SU(e.id).ch}</i>${SU(e.id).name}<span class="tm num"></span></div><div class="ef"></div></div>`;
    SuitPx.paintHead(el.querySelector('canvas'), e.id);
    el.addEventListener('click', () => { const x = Suits.here(e.id); if (x) Scene.panTo(focusOf(x)); });
    topEl.appendChild(el);
    c = { el, e, tm: el.querySelector('.tm'), ef: el.querySelector('.ef') };
    cards.set(e.id, c);
    return c;
  }
  function fadeCard(id, text) {
    const c = cards.get(id);
    if (!c) return;
    cards.delete(id);
    if (text) c.ef.innerHTML = `<span class="g">${esc(text)}</span>`;
    c.el.classList.remove('in'); c.el.classList.add('out');
    setTimeout(() => c.el.remove(), reduced() ? 0 : 600);
  }
  function updateCards() {
    const P = on() ? Suits.present() : [];
    P.forEach(e => {
      const c = cardOf(e);
      const left = Suits.leftSec(e);
      const tm = mmss(left);
      if (c.tm.textContent !== tm) c.tm.textContent = tm;
      c.el.classList.toggle('warn', left <= 30);
      const h = effectHtml(e);
      if (c._h !== h) { c.ef.innerHTML = h; c._h = h; }
    });
    [...cards.keys()].forEach(id => { if (!P.some(e => e.id === id)) fadeCard(id); });
  }

  // ================= 梅花夫人：點她 → 送她走 =================
  let askEl = null;
  function openAsk() {
    if (!on() || !Suits.here('club')) return;
    closeAsk();
    askEl = document.createElement('div');
    askEl.className = 'suit-ask';
    askEl.style.bottom = 'calc(var(--nav-h) + var(--safe-b) + 16px)';
    askEl.innerHTML = `<div class="ask-who"><div class="hd"><canvas width="14" height="13"></canvas></div><div><b><i class="sgl club">♣</i> 梅花夫人</b><small data-k="sub"></small></div></div>
      <div class="q" data-k="q"></div><div class="ask-fx" data-k="fx"></div>
      <div class="bb"><button class="btn btn-gold px" data-k="pay"></button><button class="btn btn-ghost px" data-k="no">不理她</button></div>`;
    SuitPx.paintHead(askEl.querySelector('canvas'), 'club');
    askEl.querySelector('[data-k=pay]').addEventListener('click', () => {
      if (Suits.buyOff()) { Game.save(); UI.toast(T().clubPaid, 'ok'); closeAsk(); }
      else if (!Suits.here('club')) closeAsk();
    });
    askEl.querySelector('[data-k=no]').addEventListener('click', closeAsk);
    $('#app').appendChild(askEl);
    updateAsk();
  }
  function closeAsk() { if (askEl) { askEl.remove(); askEl = null; } }
  function updateAsk() {
    if (!askEl) return;
    const e = on() ? Suits.here('club') : null;
    if (!e) { closeAsk(); return; }
    const F = Suits.clubCfg(e), cost = Suits.buyOffCost(e), have = Game.S.coins, ok = have + 1e-6 >= cost;
    const q = k => askEl.querySelector(`[data-k=${k}]`);
    const set = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };
    set(q('sub'), `還會待 ${mmss(Suits.leftSec(e))}・${e.half ? '效果減半中' : '已帶走 ' + e.stolen + ' 位'}`);
    set(q('q'), `${esc(T().clubAsk)}<br>付 <b>${Fmt.num(cost)}</b> 請她離開？`);
    set(q('fx'), e.half
      ? `方塊先生在店裡，她效果減半：來客 <b>×${F.arrivalMult}</b>、最多帶走 ${F.stealMax} 位、熱度最多 <b>−${Math.abs(F.heatMax)}</b>。不會扣現金。`
      : `她在的時候：來客 <b>×${F.arrivalMult}</b>、每分鐘帶走 1 位客人、熱度每分鐘 <b>−${Math.abs(F.heatStep)}</b>（最多帶走 ${F.stealMax} 位、−${Math.abs(F.heatMax)}）。不會扣現金。`);
    const pay = q('pay');
    pay.className = 'btn px ' + (ok ? 'btn-gold' : 'btn-off');
    pay.disabled = !ok;
    set(pay, ok ? `付 ${Fmt.num(cost)} 送她走<small>約 ${F.buyOffU} 分鐘收入</small>` : `還差 ${Fmt.num(Math.ceil(cost - have))}<small>付 ${Fmt.num(cost)} 送她走</small>`);
  }

  // ================= 場景：門口光暈、梅花夫人、跟著她走的客人、高額桌邊 =================
  const auras = [];          // { id, until }（performance.now 毫秒）
  let clubAt = 0;            // 梅花夫人這一趟進門的時間
  let followers = [];        // 被帶走、站在她右後方的客人 { g, t0 }
  const exits = [];          // 往門外走的（梅花夫人離開、被帶走的客人滿一分鐘）{ g, suit, x, y0, t0 }
  const now = () => performance.now();
  function draw(c, t) {
    if (!on()) return;
    const H = Scene.sceneH(), DX = Scene.DOOR_X, n = now();
    for (let i = auras.length - 1; i >= 0; i--) { if (n > auras[i].until) auras.splice(i, 1); else SuitPx.drawAura(c, auras[i].id, DX + 6, H - 14, t, 1); }
    // 高額桌邊：黑桃紫黑小黑桃往上飄、方塊冰藍閃光沿桌邊跑
    if (Scene.hiRow()) Suits.present().forEach(e => { if (atHi(e)) SuitPx.drawTableFx(c, e.id, Scene.hiTableGeom(e.where), t); });
    // 往門外走的人
    for (let i = exits.length - 1; i >= 0; i--) {
      const x = exits[i], y = x.y0 + (n - x.t0) / 1000 * 26;
      if (y > H + 2) { exits.splice(i, 1); continue; }
      if (x.suit) SuitPx.drawFig(c, x.suit, x.x, Math.round(y), 'front', t, null, { walk: true });
      else Px.drawWalker(c, { g: x.g, st: { x: x.x, y: Math.round(y), m: 1, dir: 'down' } }, t);
    }
    const e = Suits.here('club');
    if (!e) return;
    // 被帶走的客人：站在她右後方，滿一分鐘那位走出門
    followers = followers.filter(f => {
      if (n - f.t0 < 60000) return true;
      exits.push({ g: f.g, x: f.x, y0: f.y, t0: n });
      return false;
    });
    followers.forEach(f => Px.drawWalker(c, { g: f.g, st: { x: f.x, y: f.y, m: 0, dir: 'down' } }, t));
    // 她從門口走上來，站在門口右邊（DOOR_X+12, H−40），正面搖扇子
    const p = Math.min(1, (n - clubAt) / 1500), y = Math.round(H - 40 + 40 * (1 - p));
    SuitPx.drawAura(c, 'club', DX + 18, H - 26, t, 0);
    SuitPx.drawFig(c, 'club', DX + 12, y, p < 1 ? 'back' : 'front', t, null, p < 1 ? { walk: true } : {});
  }
  function glow(ctx, SS, cam, t) {
    if (!on() || !Scene.hiRow()) return;
    Suits.present().forEach(e => { if (atHi(e)) { const g = Scene.hiTableGeom(e.where); SuitPx.drawTableGlow(ctx, SS, g.gx, g.gy - cam, 48, e.id, t); } });
  }
  function tags(setTag) {
    if (!on() || !Scene.hiRow()) return;
    const C = CONFIG_LEFT.suits;
    Suits.present().forEach(e => {
      if (!atHi(e)) return;
      const g = Scene.hiTableGeom(e.where);
      setTag('sbet' + e.where, g.tx, g.ty, 'sbet ' + e.id, e.id === 'spade' ? `♠ 下注 ×${C.spade.tableBetMult}` : `♦ 下注 ×${C.diamond.tableBetMult}`);
    });
  }
  // 點梅花夫人（點擊範圍至少 44×44 螢幕像素，以她為中心）
  function tap(lx, ly) {
    if (!on() || !Suits.here('club')) return false;
    const H = Scene.sceneH(), cx = Scene.DOOR_X + 18, cy = H - 32, r = Math.max(11, 22 / Scene.scale);
    if (Math.abs(lx - cx) > r || Math.abs(ly - cy) > r) return false;
    openAsk();
    return true;
  }

  // ================= 事件 =================
  function onArrive(ev) {
    const { id, e } = ev;
    auras.push({ id, until: now() + 1000 });
    if (id === 'club') { clubAt = now(); followers = []; }
    const x2 = [];
    if (ev.pair) x2.push(T().pair);
    if (ev.half) x2.push(T().pairHalf);
    const sub = id === 'club' && e.half ? T().clubInHalf : T()[id + 'In'];
    P9UI.banner({ suit: id, sub, x2 });
    updateCards();
  }
  function onLeave(ev) {
    const { id, why, e } = ev;
    if (id === 'spade') P9UI.banner({ suit: 'spade', sub: T().spadeOut, v: ev.coins > 0 ? '+' + Fmt.round(ev.coins) : '' });
    if (id === 'heart' && ev.ti != null && ev.ti >= 0) { const [x, y] = Scene.seatPos(ev.ti, ev.seat); sfloat(x + 6, y - 14, T().heartOut, 'good'); }
    if (id === 'diamond') {
      if (why === 'win') P9UI.banner({ suit: 'diamond', sub: T().diamondWin });
      else if (why === 'lose') P9UI.banner({ suit: 'diamond', sub: T().diamondLose });
      else if (e.where === 'svip') { /* P13i 坐天字號：店不跟他賭，沒有輸贏可說 */ }
      else if (e.where && Scene.hiRow()) { const g = Scene.hiTableGeom(e.where); sfloat(g.gx, g.gy - 34, T().diamondOut.replace('{pl}', money(e.pl)), e.pl < 0 ? 'bad' : 'good'); }
      else UI.toast(T().diamondOut.replace('{pl}', money(e.pl)));
    }
    if (id === 'club') {
      const H = Scene.sceneH(), DX = Scene.DOOR_X, n = now();
      exits.push({ suit: 'club', x: DX + 12, y0: H - 40, t0: n });
      followers.forEach((f, i) => exits.push({ g: f.g, x: f.x - 6 + i * 3, y0: f.y - 6, t0: n }));
      followers = [];
      closeAsk();
      if (why !== 'paid') sfloat(DX + 6, H - 56, T().clubOut.replace('{n}', e.stolen), '');
    }
    fadeCard(id, id === 'heart' ? '下次再帶朋友來！' : '');
  }
  function onSteal(ev) {
    const H = Scene.sceneH(), DX = Scene.DOOR_X;
    if (ev.from === 'queue') {
      const i = followers.length;
      const f = { g: Px.typedLook(ev.typeId, 900 + Math.floor(Math.random() * 1000)), x: DX + 24 + (i % 3) * 7, y: H - 46 - (i % 2) * 3, t0: now() };
      followers.push(f);
      sfloat(f.x + 6, f.y - 8, T().clubSteal, 'bad');
    } else if (ev.ti != null) {
      const [x, y] = Scene.seatPos(ev.ti, ev.seat);
      sfloat(x + 6, y - 12, T().clubSteal, 'bad');
    }
  }

  function update() {
    if (document.hidden || Tab.idle || !Game.S) return;
    if (!on()) { if (cards.size) [...cards.keys()].forEach(id => fadeCard(id)); return; }
    updateCards();
    updateAsk();
    const a = Suits.takeAway();
    if (a) UI.toast(T().away + (a.coins > 0 ? `（${T().spadeOut} +${Fmt.round(a.coins)}）` : ''));
  }

  function init() {
    if (typeof Suits === 'undefined' || typeof SuitPx === 'undefined') return;
    topEl = document.createElement('div');
    topEl.className = 'suit-top';
    $('#app').appendChild(topEl);
    Scene.addOverlay({ draw, glow, tags, tap });
    Bus.on('suitArrive', onArrive);
    Bus.on('suitLeave', onLeave);
    Bus.on('suitSteal', onSteal);
    Bus.on('suitHeat', ev => { if (Suits.here('club')) sfloat(Scene.DOOR_X + 18, Scene.sceneH() - 60, '熱度 ' + (ev.v < 0 ? '−' : '+') + Math.abs(ev.v), 'bad'); });
    Bus.on('suitTitle', () => UI.toast('稱號「' + T().titleName + '」到手！四位花色貴客都見過了', 'ok'));
    setInterval(update, 250);
  }

  return { init, openAsk, closeAsk, update, get askOpen() { return !!askEl; }, get cardIds() { return [...cards.keys()]; } };
})();
