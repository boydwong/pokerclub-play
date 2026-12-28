// P10b 畫面：好友小卡（三個互助鈕）、收件匣小卡「好友來幫忙了！」、介紹客人的藍色泡泡、借來荷官的藍字名牌
// 照 design/mockup-avatar.html 的 d5、e1、e4、e5 與 docs/美術規範.md 14-5、14-6、14-8。規則在 js/help.js
// 好友的店名、暱稱、荷官名字都是別人輸入的：一律用 textContent（不經過 innerHTML）
const HelpUI = (() => {
  const $ = s => document.querySelector(s);
  const st = () => Game.S;
  const H = () => CONFIG_SOCIAL.hints;
  const fill = (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k] != null ? o[k] : m);
  const el = (tag, cls, text, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
    return e;
  };
  const tierName = lv => CONFIG_P4.fameTiers[Math.max(1, Math.min(CONFIG_P4.fameTiers.length, lv)) - 1].name;
  const NO_HELP_HINT = '綁定 Google、和朋友互加好友後，可以互相介紹客人';

  // ================= 好友小卡（d5）=================
  let card = null;   // { f, mode: 'main'|'intro'|'lend', root, key }
  function friendOf(uid) { return (Social.friends.list || []).find(x => x.uid === uid) || null; }
  function openCard(uid) {
    const f = friendOf(uid);
    if (!f) return false;
    closeCard();
    const root = el('div', 'hc-wrap');
    root.id = 'helpCard';
    $('#app').appendChild(root);
    card = { uid, mode: 'main', root, key: '' };
    root.addEventListener('click', onCardClick);
    drawCard(true);
    if (typeof RaidGame !== 'undefined' && RaidGame.on() && RaidGame.unlocked()) RaidGame.wantShields([uid]);   // P13j-1：打開小卡才讀這一間的保護狀態（讀到會自己重畫踢館鈕）
    return true;
  }
  function closeCard() {
    if (!card) return;
    card.root.remove();
    card = null;
  }
  // 按鈕的樣子：{ label, sub, off }
  function btnView(type, f) {
    const c = Help.canSend(type, f), L = { intro: '介紹客人', lend: '借荷官', like: '♥ 讚' }[type];
    const sub0 = { intro: '他拿到新客', lend: '借 ' + CONFIG_SOCIAL.help.lend.hours + ' 小時', like: '他熱度 +' + CONFIG_SOCIAL.help.like.heat }[type];
    if (Help.isBusy(type, f.uid)) return { label: '送出中…', sub: L, off: true };
    if (c.ok) return { label: L, sub: sub0, off: false };
    const why = {
      today: { intro: '今天介紹過了', lend: '今天借過荷官了', like: '今天讚過了' }[type],
      dayMax: '今天介紹 ' + CONFIG_SOCIAL.help.intro.sendPerDay + ' 次了',
    };
    if (c.why === 'today' || c.why === 'dayMax') return { label: H().helpTomorrow, sub: why[c.why], off: true };
    if (c.why === 'none') return { label: L, sub: '他都收錄了', off: true };
    if (c.why === 'noBench') return { label: L, sub: '沒有替補荷官', off: true };
    if (c.why === 'noP5') return { label: L, sub: '還沒有荷官', off: true };
    if (c.why === 'out') return { label: L, sub: '外借中 ' + Help.fmtLeft(Help.lendLeftMs()), off: true };
    if (c.why === 'locked') return { label: L, sub: '段位 ' + CONFIG_SOCIAL.help.unlockFameLv + ' 開放', off: true };
    return { label: L, sub: '成為好友後才能', off: true };
  }
  function cardKey(f) {
    return [card.mode, Help.ver, Social.ver, Help.fmtLeft(Help.lendLeftMs()), f ? f.mutual : '', Math.floor(st().coins > 0 ? 1 : 0), typeof RaidUI !== 'undefined' ? RaidUI.kickKey() : ''].join('|');
  }
  function drawCard(force) {
    if (!card) return;
    const f = friendOf(card.uid);
    if (!f) { closeCard(); return; }
    const k = cardKey(f);
    if (!force && k === card.key) return;
    card.key = k;
    const r = card.root;
    r.textContent = '';
    r.appendChild(el('div', 'hc-dim', null, { 'data-h': 'close' }));
    const c = el('div', 'fcard px');
    c.appendChild(el('button', 'xx', '×', { 'data-h': 'close', 'aria-label': '關閉' }));
    const top = el('div', 'top');
    const big = el('div', 'big');
    if (typeof AvatarUI !== 'undefined' && Avatar.on()) big.appendChild(AvatarUI.pubHead(f, 'fc-av'));   // P11a 好友的化身頭像（沒 av → 用遊戲 ID 算預設化身）
    else { const cv = el('canvas', 'pxicon', null, { width: 16, height: 16 }); cv.dataset.draw = 'friend'; cv.style.cssText = 'width:56px;height:56px'; big.appendChild(cv); }
    const info = el('div', 'inf');
    const nm = el('div', 'nm');
    nm.appendChild(el('span', 'nmt', f.ownerName));
    nm.appendChild(el('span', 'bdg fr', '好友'));   // P11c 好友都是互相的
    info.appendChild(nm);
    const club = el('div', 'club');
    club.appendChild(el('span', 'cn', f.name));
    const chips = typeof RaidUI !== 'undefined' ? RaidUI.titleChips(f.uid) : null;   // P12c 稱號小牌（圖示＋字）
    if (chips) club.appendChild(chips);
    info.appendChild(club);
    info.appendChild(el('div', 'tier', '★ Lv' + f.tierLv + ' ' + tierName(f.tierLv)));
    top.append(big, info);
    c.appendChild(top);
    const inc = el('div', 'inc', '累計收入　');
    inc.appendChild(el('b', 'num', Fmt.num(f.life)));
    c.appendChild(inc);
    if (card.mode === 'intro') c.appendChild(introList(f));
    else if (card.mode === 'lend') c.appendChild(lendList(f));
    else {
      const note = !Social.bound() ? NO_HELP_HINT : !f.mutual ? '對方也加你之後，就能互相介紹客人、借荷官、按讚' : !Help.unlocked() ? '名氣段位 ' + CONFIG_SOCIAL.help.unlockFameLv + ' 開放好友互助' : '';
      if (note) { c.appendChild(el('div', 'hc-note', note)); const kr = el('div', 'help hc-kick'); const kw = addKick(kr, f); if (kr.children.length) c.appendChild(kr); if (kw) c.appendChild(kw); }
      else {
        const row = el('div', 'help');
        ['intro', 'lend', 'like'].forEach(type => {
          const v = btnView(type, f);
          const b = el('button', 'btn btn-col px ' + (v.off ? 'btn-off' : 'btn-ghost'), v.label, { 'data-h': type });
          b.appendChild(el('small', null, v.sub));
          if (v.off) b.setAttribute('aria-disabled', 'true');
          row.appendChild(b);
        });
        const kw = addKick(row, f);
        c.appendChild(row);
        if (kw) c.appendChild(kw);
        const h = Help.S();
        c.appendChild(el('div', 'hc-cnt', '今天介紹 ' + h.sentIntro.length + '/' + CONFIG_SOCIAL.help.intro.sendPerDay + ' 次・介紹報酬 ' + Fmt.num(Help.feeOf('intro')) + '、借荷官報酬 ' + Fmt.num(Help.feeOf('lend'))));
      }
    }
    c.appendChild(el('button', 'btn btn-blue px go', '去參觀他的店 ›', { 'data-h': 'visit' }));
    // P11c 最下面一行：「好友第 N 天」＋不顯眼的「刪除好友」（美術規範 15-5）
    if (Social.isFriend(f.uid) && typeof SocialUI !== 'undefined') {
      const foot = el('div', 'fc-foot');
      const days0 = f.since > 0 ? Math.max(1, Math.floor((Help.now() - f.since) / 86400000) + 1) : 0;
      const days = days0 > 3650 ? 0 : days0;   // 時間怪（很舊的測試資料）就不顯示
      foot.appendChild(el('span', 'since', days ? '好友第 ' + days + ' 天' : ''));
      const del = el('button', 'fc-del', null, { 'data-h': 'del' });
      const cv = el('canvas', 'pxicon', null, { width: 7, height: 7 }); cv.dataset.draw = 'trash';
      del.append(cv, document.createTextNode('刪除好友'));
      foot.appendChild(del);
      c.appendChild(foot);
    }
    r.appendChild(c);
    SocialPx.paint(r);
    if (typeof RaidPx !== 'undefined') RaidPx.paint(r);   // P12b 踢館鈕的拳頭、盾牌
  }
  // P12b 好友小卡第 4 顆：踢館（不加 .btn，互助鈕維持 3 顆）；不能踢的原因放在這排下面
  function addKick(row, f) {
    const kv = typeof RaidUI !== 'undefined' ? RaidUI.kickEl(f, 'card') : null;
    if (!kv) return null;
    row.appendChild(kv.k);
    if (kv.w) kv.w.classList.add('hc-why');
    return kv.w;
  }
  // 選要介紹的客人
  function introList(f) {
    const w = el('div', 'hc-pick');
    w.appendChild(el('div', 'hc-pt', '介紹誰給他？（你收錄了、他還沒收錄）'));
    const list = el('div', 'hc-list');
    Help.introCands(f).forEach(ty => {
      const b = el('button', 'btn btn-ghost px hc-opt', ty.name, { 'data-h': 'sendIntro', 'data-id': ty.id });
      b.appendChild(el('small', null, { common: '普通', uncommon: '少見', rare: '稀有' }[ty.rarity] || ''));
      list.appendChild(b);
    });
    if (!list.children.length) list.appendChild(el('div', 'hc-note', '他都收錄了'));
    w.appendChild(list);
    w.appendChild(el('button', 'btn btn-ghost px hc-back', '‹ 返回', { 'data-h': 'back' }));
    return w;
  }
  // 選要借出的替補荷官
  function lendList(f) {
    const w = el('div', 'hc-pick');
    w.appendChild(el('div', 'hc-pt', '借誰給他？（只能借替補，' + CONFIG_SOCIAL.help.lend.hours + ' 小時後回來，帶桌經驗讓下次升級便宜）'));
    const list = el('div', 'hc-list');
    Help.benchCands().forEach(d => {
      const b = el('button', 'btn btn-ghost px hc-opt', Dealers.nameOf(d), { 'data-h': 'sendLend', 'data-id': d.id });
      b.appendChild(el('small', null, 'Lv.' + d.lv + ' ' + '★'.repeat(Dealers.starOf(d)) + ' ' + Dealers.specName(Dealers.spOf(d))));
      list.appendChild(b);
    });
    if (!list.children.length) list.appendChild(el('div', 'hc-note', '沒有替補荷官'));
    w.appendChild(list);
    w.appendChild(el('button', 'btn btn-ghost px hc-back', '‹ 返回', { 'data-h': 'back' }));
    return w;
  }
  async function doSend(type, f, arg) {
    const r = Help.send(type, f, arg);
    drawCard(true);
    const res = await r;
    if (res.ok) {
      const fee = res.fee > 0 ? '（+' + Fmt.num(res.fee) + '）' : '';
      if (type === 'intro') UI.toast('介紹了 ' + P4.typeName(arg) + ' 給「' + f.name + '」' + fee);
      else if (type === 'lend') {
        const warn = typeof RaidUI !== 'undefined' ? RaidUI.lendWarn(arg) : '';   // P12：借出的是王牌荷官 → 橘框提醒（照借），和借出那句合併成一則
        const msg = '借出 ' + Dealers.nameOf(Dealers.byId(arg)) + ' 給「' + f.name + '」' + fee;
        if (warn) { UI.toast(msg + '。' + warn, 'warn'); if (typeof Social !== 'undefined') Social.publishSoon(); }
        else UI.toast(msg);
      }
      else UI.toast('幫「' + f.name + '」按了讚');
      if (card) card.mode = 'main';
    } else if (res.err === 'banned') UI.toast(LiveUI.BLOCK_TXT, 'warn');   // T9
    else if (res.err === 'permission-denied') UI.toast('送不出去：對方可能已經不是互加好友，或今天送過了，請稍後再試');
    else if (res.err !== 'busy') UI.toast('連不上網路，請稍後再試');
    drawCard(true);
    if (typeof P9UI !== 'undefined') UI.refreshSheet && UI.refreshSheet();
  }
  function onCardClick(e) {
    const b = e.target.closest('[data-h]');
    if (!b || !card) return;
    const a = b.dataset.h, f = friendOf(card.uid);
    if (a === 'close') { closeCard(); return; }
    if (!f) { closeCard(); return; }
    if (a === 'visit') { const uid = f.uid, nm = f.name; closeCard(); SocialUI.visit(uid, nm); return; }
    if (a === 'back') { card.mode = 'main'; drawCard(true); return; }
    if (a === 'del') { SocialUI.askUnfriend(f.uid); return; }   // P11c 刪除好友（確認視窗）
    if (a === 'kick') { if (typeof RaidUI !== 'undefined' && RaidUI.kickClick(f.uid, f)) closeCard(); return; }   // P12b 踢館
    if (a === 'intro' || a === 'lend' || a === 'like') {
      const c = Help.canSend(a, f);
      if (!c.ok) { if (c.why === 'today' || c.why === 'dayMax') UI.toast(H().helpTomorrow); return; }
      if (a === 'like') { doSend('like', f); return; }
      card.mode = a; drawCard(true); return;
    }
    if (a === 'sendIntro') { doSend('intro', f, b.dataset.id); return; }
    if (a === 'sendLend') { doSend('lend', f, b.dataset.id); return; }
  }

  // ================= 收件匣小卡（e4）：打開遊戲讀到東西就跳一次 =================
  let inbox = null;
  const busyScreen = () => UI.modalOpen() || UI.sheetOpen || !!card || (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending || P4UI.cardOpen)) ||
    (typeof SocialUI !== 'undefined' && !!SocialUI.visiting) || (typeof P8UI !== 'undefined' && P8UI.busy) || (typeof P10UI !== 'undefined' && P10UI.cardOpen) ||
    !$('#hint').classList.contains('hidden');
  function lineOf(x) {
    // 回傳 [好友名字, 中間的字, 第二行（綠字）]
    if (x.k === 'intro') return [x.name, ' 介紹了 ' + x.what, '→ 他等一下就會到'];
    if (x.k === 'lend') return [x.name, ' 借你荷官 ' + x.what, '還剩 ' + Help.fmtLeftLong((x.until || 0) - Help.now()) + (x.coins > 0 ? '・你不在時多賺 ' + Fmt.num(x.coins) : '')];
    if (x.k === 'lendDone') return [x.name, ' 借你 ' + x.what + ' ' + (x.n || 4) + ' 小時', '你不在時幫你帶了桌' + (x.coins > 0 ? '・+' + Fmt.num(x.coins) : '')];
    if (x.k === 'like') return [x.name, x.n > 1 ? ' 等 ' + x.n + ' 人幫你按讚' : ' 幫你按讚', '熱度 +' + Math.round(x.heat)];
    return [x.name, '', ''];
  }
  function showInbox() {
    const h = Help.S();
    if (!h.card.length || inbox) return;
    const w = el('div', 'inbox px');
    w.id = 'helpInbox';
    const t = el('h3');
    t.appendChild(P10UI.iconCanvas('twohead', 3));
    t.appendChild(document.createTextNode(H().helpInbox));
    w.appendChild(t);
    h.card.forEach(x => {
      const [nm, mid, sub] = lineOf(x);
      const it = el('div', 'it');
      const ic = el('div', 'ic');
      const cv = el('canvas', 'pxicon', null, { width: 16, height: 16 }); cv.dataset.draw = 'friend'; cv.style.cssText = 'width:32px;height:32px';
      ic.appendChild(cv);
      const tx = el('div', 'tx');
      tx.appendChild(el('b', null, nm));
      tx.appendChild(document.createTextNode(mid));
      tx.appendChild(el('br'));
      tx.appendChild(el('em', null, sub));
      it.append(ic, tx);
      w.appendChild(it);
    });
    w.appendChild(el('button', 'btn btn-gold px ok', '好的，謝謝！', { 'data-h': 'ok' }));
    w.addEventListener('click', e => { if (e.target.closest('[data-h=ok]')) closeInbox(); });
    $('#app').appendChild(w);
    SocialPx.paint(w);
    inbox = w;
  }
  function closeInbox() {
    if (!inbox) return;
    inbox.remove(); inbox = null;
    Help.scheduleArrivals();   // 介紹的客人：5～20 秒內一位一位進門
  }

  // ================= 場景：借來荷官的名牌、介紹客人的藍色泡泡 =================
  function overlayTags(setTag) {
    if (!Help.on()) return;
    const s = st();
    const g = s.social && s.social.guest;
    if (g && Help.guestActive() && g.ti < s.tables.length) {
      const cy = Scene.slotCy(g.ti);
      // 放在荷官身體下方、牌桌上緣（頭頂上方是桌名標籤，會疊到）
      const e = setTag('hgd', Scene.TABLE_CX, cy - Px.T.ry + 16, 'plate borrow', '');
      const txt = fill(H().lendTag, { name: g.nick || Dealers.R(g.id).name, club: g.fromName });
      if (e.textContent !== txt) e.textContent = txt;
    }
    const now = s.clubAgeSec, say = CONFIG_SOCIAL.helpProto.introSaySec;
    s.tables.forEach((t, ti) => t.guests.forEach(q => {
      if (!q.by || q.phase === 'walkIn') return;
      if (q._sayEnd == null) q._sayEnd = now + say;
      if (now >= q._sayEnd) return;
      const [x, y] = Scene.seatPos(ti, q.seat);
      const e = setTag('hsay' + q.id, x + 6, y - 4, 'say blue', '');
      const txt = fill(H().introArrive, { friend: q.by });
      if (e.textContent !== txt) e.textContent = txt;
      // 夾在場景範圍內（客人坐右側座位時泡泡不被切）
      const W = e.parentNode ? e.parentNode.clientWidth : 0;
      if (W) { const half = e.offsetWidth / 2, l = parseFloat(e.style.left); e.style.left = Math.max(half + 4, Math.min(W - half - 4, l)) + 'px'; }
    }));
  }

  // ================= 每幀 =================
  let slow = 0;
  function frame(dtMs) {
    if (typeof Help === 'undefined' || !st() || !Help.on()) return;
    slow += dtMs;
    if (slow < 250) return;
    slow = 0;
    if (card) drawCard(false);
    if (!inbox && Help.S().card.length && !busyScreen()) showInbox();
  }
  function init() {
    if (typeof Help === 'undefined') return;
    Scene.addOverlay({ tags: overlayTags });
    Bus.on('helpLendBack', e => { const d = e.d; UI.toast(Dealers.nameOf(d) + ' 回來了！帶桌經驗：下次升級便宜 ' + Math.round(Help.xpDiscount(d) * 100) + '%'); Game.save(); UI.refreshSheet && UI.refreshSheet(); if (typeof Social !== 'undefined') Social.publishSoon(); });   // P12：王牌荷官回來 → 公開資料的防守、ad 跟著更新
    Bus.on('helpGuestBack', e => { const g = e.g; if (g) UI.toast('客座荷官 ' + (g.nick || Dealers.R(g.id).name) + ' 回「' + g.fromName + '」了'); Game.save(); });
    Help.start();
    if (typeof RaidGame !== 'undefined') RaidGame.start();   // P12b 踢館收件匣（綁定、比對完後幾秒讀第一次，之後每 5 分鐘）
  }

  return {
    init, frame, openCard, closeCard, showInbox, closeInbox, NO_HELP_HINT,
    get cardOpen() { return !!card; },
    get inboxOpen() { return !!inbox; },
    get card() { return card; },
  };
})();
