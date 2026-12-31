// P10a 畫面：客人小心願（泡泡、小卡、選桌、謝謝老闆）＋每日經營方針（資訊列小標籤、選方針視窗、說明）
// 照 design/mockup-avatar.html 的 e1、e2、e3 與 docs/美術規範.md 14-8。規則在 js/wishes.js、js/policy.js
// 名字一律用 textContent（不用 innerHTML 塞名字）
const P10UI = (() => {
  const $ = s => document.querySelector(s);
  const st = () => Game.S;
  const H = () => CONFIG_SOCIAL.hints;
  const OUT = '#160D08';

  // ================= 小圖（12 種，像素列；設計稿 ICONS）=================
  const COL = { o: OUT, w: '#FFF1D6', t: '#C77B30', f: '#9C6534', y: '#FFC23D', g: '#CFE6F0', s: '#F0B080', h: '#2A1A12', e: '#1E1210', l: '#8A3A2A', c: '#3D7BE0', d: '#E04A3A', r: '#D9483A', a: '#7EE07A', b: '#F5E0B0', q: '#D98A1E', p: '#A8B8C8', k: '#A8A0A0', v: '#8FB4FF', m: '#6A4A8A' };
  const ICONS = {
    tea: ['..t.t...', '...t.t..', '........', 'wwwwww..', 'wttttwww', 'wwwwww.w', 'wwwwwwww', '.wwww...'],
    hourglass: ['fffffff', '.gyyyg.', '.ggyyg.', '..gyg..', '...y...', '..gyg..', '.ggygg.', '.gyyyg.', 'fffffff'],
    crowd: ['...yyyyyy...', '..yyeyyeyy..', 'ss.yyyyyy.ss', 'ssyylyylyyss', 'cc.yyllyy.dd', 'cc..yyyy..dd', 'cc........dd'],
    chipsup: ['....a....', '...aaa...', '..aaaaa..', '....a....', '.rrrrrrr.', '.wwwwwww.', '.rrrrrrr.', '.wwwwwww.', '.rrrrrrr.'],
    twohead: ['.hhh...hhh.', 'hhhhh.hhhhh', 'seses.seses', 'sssss.sssss', '.sss...sss.', 'ccccc.ddddd', 'ccccc.ddddd'],
    snack: ['...bbbb...', '..bbqbbb..', '.bbbqbbbb.', '.bbbbbbbb.', 'pppppppppp', '.pppppppp.'],
    heart: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
    env: ['wwwwwwwwww', 'wqwwwwwwqw', 'wwqwwwwqww', 'wwwqrrqwww', 'wwwwrrwwww', 'wwwwwwwwww'],
    coin: ['..qqqqq..', '.qyyyyyq.', 'qyyqqqyyq', 'qyqyyyqyq', 'qyqyyyqyq', 'qyqyyyqyq', 'qyyqqqyyq', '.qyyyyyq.', '..qqqqq..'],
    house: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', 'rrrrrrrrr', '.wwwwwww.', '.wwffwww.', '.wwffwww.'],
    star: ['...y...', '..yyy..', 'yyyyyyy', '.yyyyy.', '.yy.yy.'],
    rain: ['..ggggg..', '.ggggggg.', 'ggggggggg', '.........', '.v..v..v.', 'v..v..v..'],
    book: ['ffffffff', 'fwwwwwwf', 'fwllllwf', 'fwwwwwwf', 'fwllllwf', 'fwwwwwwf', 'ffffffff'],
    people: ['.hh..hh.', '.ss..ss.', 'vvvvvvvv', 'vvvvvvvv'],
    sofa: ['.dddddd.', 'dddddddd', 'dwwwwwwd', 'dddddddd', 'f......f'],
    moon: ['..yyy..', '.yy....', 'yy.....', 'yy.....', 'yy.....', '.yy....', '..yyy..'],
    sun: ['...y...', '.y.y.y.', '..yyy..', 'yyyyyyy', '..yyy..', '.y.y.y.', '...y...'],
    flame: ['...d...', '..ddd..', '.ddydd.', '.dyyyd.', 'ddywydd', '.dyyyd.'],
  };
  const COND_ICON = { rain: 'rain', payday: 'coin', match: 'people', holiday: 'sun', night: 'moon', sale: 'house', meetup: 'people', quiet: 'star' };
  const WISH_ICON = { drink: 'tea', wait: 'hourglass', lively: 'crowd', raise: 'chipsup', buddy: 'twohead', snack: 'snack' };
  const CARD_ICON = { crowd: 'people', vip: 'star', build: 'house', lesson: 'book', highroll: 'chipsup', patience: 'sofa', bigpot: 'coin',
    regulars: 'heart', owl: 'moon', early: 'sun', promo: 'flame', casino: 'chipsup' };
  function drawIconAt(c, name, x, y) {
    ICONS[name].forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch !== '.') { c.fillStyle = COL[ch]; c.fillRect(x + i, y + j, 1, 1); } } });
  }
  // 帶 1px 黑外框的小圖 canvas（k＝放大倍數）
  function iconCanvas(name, k) {
    const P = ICONS[name], h = P.length, w = P[0].length;
    const cv = document.createElement('canvas');
    cv.width = w + 2; cv.height = h + 2;
    cv.style.width = (w + 2) * k + 'px'; cv.style.height = (h + 2) * k + 'px';
    cv.className = 'pxic';
    const c = cv.getContext('2d');
    const fl = (i, j) => j >= 0 && j < h && i >= 0 && i < w && P[j][i] !== '.';
    c.fillStyle = OUT;
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!fl(i, j) && (fl(i - 1, j) || fl(i + 1, j) || fl(i, j - 1) || fl(i, j + 1))) c.fillRect(i + 1, j + 1, 1, 1);
    drawIconAt(c, name, 1, 1);
    return cv;
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const mTxt = m => Fmt.num(Price.of(m));   // 倍數 → 實際金額（企劃 8：畫面不再出現「M」）

  // ================= 小心願：場景上的泡泡 =================
  let card = null;        // { w, el, choose }
  function bubblePos(w) {
    const L = Wishes.locate(w.gid);
    if (!L) return null;
    const [x, y] = Scene.seatPos(L.ti, L.g.seat);
    return { x: x - 2, y: y - 16, L };
  }
  function drawBubble(c, x, y, icon, alpha) {
    c.globalAlpha = alpha;
    c.fillStyle = OUT; c.fillRect(x - 1, y - 1, 17, 14);
    c.fillStyle = '#FFF1D6'; c.fillRect(x, y, 15, 12);
    c.fillStyle = OUT; c.fillRect(x + 6, y + 13, 3, 1);
    c.fillStyle = '#FFF1D6'; c.fillRect(x + 6, y + 12, 3, 1); c.fillRect(x + 7, y + 13, 1, 1);
    const P = ICONS[icon];
    drawIconAt(c, icon, x + Math.floor((15 - P[0].length) / 2), y + Math.floor((12 - P.length) / 2));
    c.globalAlpha = 1;
  }
  const chooseOn = () => !!(card && card.choose);
  function overlayDraw(c, tick) {
    if (!Wishes.on()) return;
    const W = CONFIG_SOCIAL.wishes, fade = CONFIG_SOCIAL.proto.wishFadeSec;
    // 選桌：可坐的桌外圈亮框一閃一閃（5 格亮 3 格暗）
    if (chooseOn() && (tick % 8) < 5) {
      Wishes.targets(card.w).forEach(x => { if (x.ok) Px.strokeEllipse(c, Scene.TABLE_CX, Scene.slotCy(x.i) + 2, Px.T.rx + 16, Px.T.ry + 18, '#FFD77A', true); });
    }
    Wishes.list.forEach(w => {
      const p = bubblePos(w);
      if (!p) return;
      const bob = ((tick >> 2) % 2);
      const a = Math.max(0.15, Math.min(1, (W.expireSec - w.age) / fade, (w.age + 0.25) / 0.25));
      drawBubble(c, p.x, p.y + bob, WISH_ICON[w.type], a);
    });
  }
  function overlayTags(setTag) {
    if (!chooseOn()) return;
    Wishes.targets(card.w).forEach(x => {
      const html = x.ok ? '點這桌・可坐 ' + x.free + ' 人' : '這桌滿了';
      setTag('wt' + x.i, Scene.TABLE_CX, Scene.slotCy(x.i) + 30, 'tag wishtip' + (x.ok ? '' : ' off'), html);
    });
  }
  function overlayTap(lx, ly) {
    if (!Wishes.on()) return false;
    if (chooseOn()) {
      const i = Scene.hitTable(lx, ly);
      const tg = Wishes.targets(card.w).find(x => x.i === i);
      if (tg) {
        if (!tg.ok) { UI.toast('這桌滿了'); return true; }
        const r = Wishes.chooseTable(card.w, i);
        closeCard();
        if (!r.ok) UI.toast(r.err === 'full' ? H().wishNoSeat : '他已經走了');
        else Game.save();
        return true;
      }
    }
    const pad = CONFIG_SOCIAL.proto.wishBubbleHitPad;
    for (let k = Wishes.list.length - 1; k >= 0; k--) {
      const w = Wishes.list[k], p = bubblePos(w);
      if (!p) continue;
      if (lx >= p.x - 1 - pad && lx <= p.x + 16 + pad && ly >= p.y - 1 - pad && ly <= p.y + 14 + pad) { openCard(w); return true; }
    }
    if (card) { closeCard(); return true; }   // 卡片開著時點別的地方：收起來（不算失敗）
    return false;
  }

  // ================= 小心願：小卡 =================
  const nameOf = g => g && g.typeId ? P4.typeName(g.typeId) : '一位客人';
  function cardLines(w) {
    const L = Wishes.locate(w.gid), cfg = Wishes.typeCfg(w.type), g = L && L.g;
    const n = nameOf(g);
    const bar = typeof Food !== 'undefined' && Food.built('bar');
    switch (w.type) {
      case 'drink': return bar ? { t: n + '想喝杯熱茶。', btns: [{ k: 'go', label: '送一杯（免費）' }], fx: '停留 ×' + cfg.stayMult + '・算一杯吧台收入・小費 ' + mTxt(cfg.p5Bar.tipM) }
        : { t: n + '想喝杯熱茶。', btns: [{ k: 'go', label: '送（' + mTxt(cfg.cost.m) + '）', m: cfg.cost.m }], fx: '停留 ×' + cfg.stayMult + '・小費 ' + mTxt(cfg.tipM) };
      case 'wait': return { t: n + '等太久了，有點不耐煩。', btns: [{ k: 'tea', label: '送茶安撫（' + mTxt(cfg.cost.m) + '）', m: cfg.cost.m }],
        fx: '耐心補滿・小費 ' + mTxt(cfg.tipM), h: Wishes.needsTable(w) ? '或點一張有空位的桌，直接帶過去' : null };
      case 'lively': return { t: n + '想換到熱鬧一點的桌。', btns: [], h: '↓ 點一張亮起來的桌', fx: '湊滿開桌：熱度 +' + cfg.heatOnOpen + '・小費 ' + mTxt(cfg.tipOpenM) };
      case 'raise': return { t: n + '今天手氣好，想玩大一點。', btns: [], h: '↓ 點一張更高盲注的桌', fx: '買入 ×' + cfg.buyInMult + '・小費 ' + mTxt(cfg.tipM) };
      case 'buddy': { const O = w.other && Wishes.locate(w.other.gid); return { t: n + '看到老朋友' + nameOf(O && O.g) + '，想坐過去聊聊。', btns: [{ k: 'go', label: '帶過去' }], fx: '兩人停留 ×' + cfg.stayMult + '・小費 ' + mTxt(cfg.tipM) }; }
      case 'snack': return { t: n + '肚子餓了。', btns: [{ k: 'go', label: '送一份（免費）' }], fx: '停留 ×' + cfg.stayMult + '・算一份廚房收入・小費 ' + mTxt(cfg.tipM) };
    }
    return { t: '', btns: [] };
  }
  function openCard(w) {
    closeCard();
    const L = Wishes.locate(w.gid);
    if (!L) return;
    UI.hideHint();
    const d = cardLines(w);
    const box = el('div', 'wcard');
    box.id = 'wishCard';
    box.dataset.type = w.type;
    box.appendChild(el('div', 't', d.t));
    if (d.h) box.appendChild(el('div', 'h', d.h));
    if (d.fx) box.appendChild(el('div', 'fxl', d.fx));
    const bb = el('div', 'bb');
    d.btns.forEach(b => {
      const btn = el('button', 'btn btn-gold px', b.label);
      btn.dataset.k = b.k;
      if (b.m) btn.dataset.m = b.m;   // 金額已經寫在按鈕上（「送（250）」）
      bb.appendChild(btn);
    });
    const no = el('button', 'btn btn-ghost px', '算了'); no.dataset.k = 'no';
    bb.appendChild(no);
    box.appendChild(bb);
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.k === 'no') { closeCard(); return; }
      const r = Wishes.act(card.w, b.dataset.k);
      if (!r.ok) { UI.toast(r.err === 'money' ? '金幣不足' : r.err === 'noseat' ? H().wishNoSeat : '他已經走了'); if (r.err !== 'money') closeCard(); return; }
      closeCard();
      Game.save();
    });
    $('#app').appendChild(box);
    card = { w, el: box, choose: ['lively', 'raise'].includes(w.type) || (w.type === 'wait' && Wishes.needsTable(w)) };
    Wishes.setPaused(true);
    placeCard();
    refreshCard();
    Scene.render();
  }
  function placeCard() {
    if (!card) return;
    const p = bubblePos(card.w);
    if (!p) return;
    const app = $('#app').getBoundingClientRect(), map = $('#map').getBoundingClientRect();
    const s = Scene.toScreen(p.x, p.y);
    const cw = card.el.offsetWidth || 220, ch = card.el.offsetHeight || 120;
    let left = s.x - app.left + 36;
    if (left + cw > app.width - 8) left = s.x - app.left - cw - 8;
    left = Math.max(8, Math.min(app.width - cw - 8, left));
    let top = s.y - app.top - 10;
    top = Math.max(map.top - app.top + 8, Math.min(map.bottom - app.top - ch - 8, top));
    card.el.style.left = Math.round(left) + 'px'; card.el.style.top = Math.round(top) + 'px';
  }
  // 錢夠不夠（按鈕變灰）、選桌時位子是不是都滿了
  function refreshCard() {
    if (!card) return;
    if (!Wishes.list.includes(card.w)) { closeCard(); return; }
    card.el.querySelectorAll('button[data-m]').forEach(b => {
      const ok = Wishes.canPay(Number(b.dataset.m));
      b.disabled = !ok;
      b.classList.toggle('btn-off', !ok); b.classList.toggle('btn-gold', ok);
    });
    if (card.choose) {
      const tg = Wishes.targets(card.w);
      if (!tg.some(x => x.ok)) {
        if (card.w.type === 'wait') { card.choose = false; const h = card.el.querySelector('.h'); if (h) h.remove(); }
        else { UI.toast(H().wishNoSeat); Wishes.remove(card.w, 'noseat'); closeCard(); }
      }
    }
    placeCard();
  }
  function closeCard() {
    if (!card) return;
    card.el.remove();
    card = null;
    Wishes.setPaused(false);
    Scene.render();
  }

  // 完成：「♥ 謝謝老闆！」＋小費往上飄；湊滿開桌 → 大字「開桌了！」
  function thanks(e) {
    const g = e.g, ti = e.ti;
    if (!g || ti == null) return;
    const [x, y] = Scene.seatPos(ti, g.seat);
    const f = el('div', 'float thx num', H().wishThanks);
    if (e.tip > 0) f.appendChild(el('i', null, '+' + Fmt.num(e.tip)));
    f.style.left = ((x + 6) * Scene.scale) + 'px';
    f.style.top = ((y - 4) * Scene.scale) + 'px';
    $('#mapLayer').appendChild(f);
    setTimeout(() => f.remove(), CONFIG_SOCIAL.proto.wishThanksSec * 1000);
    if (e.open) Scene.bigText(ti, H().wishOpen);
  }

  // ================= 每日方針：資訊列小標籤 =================
  function buildChip() {
    const row = $('.hud .heat');
    if (!row || $('#polChip')) return;
    const b = el('button', 'envchip px hidden');
    b.id = 'polChip';
    row.appendChild(b);
    b.addEventListener('click', () => {
      if (!Policy.unlocked()) return;
      Policy.ensureDay();
      if (Policy.S.pick) openInfo(); else openPolicy(false);
    });
  }
  let chipKey = '';
  function updateChip() {
    const b = $('#polChip');
    if (!b) return;
    const on = Policy.unlocked() && !!Policy.S.day;
    const pick = on ? Policy.S.pick : null;
    const key = on ? (pick || '-') : 'off';
    if (key === chipKey) return;
    chipKey = key;
    b.classList.toggle('hidden', !on);
    if (!on) return;
    b.textContent = '';
    if (pick) {
      b.className = 'polchip px';
      b.textContent = '✓ ' + Policy.cardOf(pick).name;
      b.setAttribute('aria-label', '今日方針：' + Policy.cardOf(pick).name);
    } else {
      b.className = 'envchip px';
      b.appendChild(iconCanvas('env', 2));
      b.appendChild(el('span', null, '今日方針'));
      b.appendChild(el('i', 'dot'));
      b.setAttribute('aria-label', '今日方針（未選）');
    }
  }

  // ================= 每日方針：選方針視窗 =================
  let pol = null;   // { el, sel, mode:'pick'|'info' }
  function shell(title, iconName) {
    closePolicy();
    const scrim = el('div', 'scrim p4scrim polscrim');
    scrim.id = 'polScrim';
    const box = el('div', 'polm');
    box.id = 'polModal';
    const h = el('h3');
    h.appendChild(iconCanvas(iconName || 'env', 3));
    h.appendChild(el('span', null, title));
    box.appendChild(h);
    $('#app').appendChild(scrim); $('#app').appendChild(box);
    UI.closeSheet(); UI.hideHint();
    return { scrim, box };
  }
  function condRow(p) {
    const cd = Policy.condOf(p.cond);
    const row = el('div', 'cond');
    row.appendChild(iconCanvas(COND_ICON[p.cond] || 'rain', 2));
    const s = el('span', null, '今日狀況：');
    s.appendChild(el('b', null, cd ? cd.text : '平常的一天'));
    row.appendChild(s);
    return row;
  }
  // 最上面一行：昨天那張約多賺（省下）多少；離線那段還沒結算完、昨天沒選 → 不顯示
  function prevRow(box) {
    const t = typeof Sync !== 'undefined' && (!Sync.reconciled || Sync.backing) ? '' : Policy.prevText();
    if (t) box.appendChild(el('div', 'polprev num', t));
  }
  // 效果文字：倍率（最後一段）不要被折成兩行
  function fxEl(cls, text) {
    const d = el('div', cls), i = text.lastIndexOf(' ');
    if (i < 0) { d.textContent = text; return d; }
    d.appendChild(document.createTextNode(text.slice(0, i + 1)));
    d.appendChild(el('span', 'nw', text.slice(i + 1)));
    return d;
  }
  function openPolicy(first) {
    if (!Policy.unlocked()) return;
    Policy.ensureDay();
    const p = Policy.S;
    if (p.pick) { openInfo(); return; }
    const { scrim, box } = shell(first ? H().policyFirst : H().policyTitle);
    if (first) box.classList.add('first');
    prevRow(box);
    box.appendChild(condRow(p));
    const cards = el('div', 'pcards');
    let sel = p.offered.find(id => Policy.isMatch(id)) || null;
    const est = {};   // 「約多賺」只在打開視窗時算這一次，選卡時記下同一個數字
    p.offered.forEach(id => {
      est[id] = Policy.estimate(id);
      const c = Policy.cardOf(id), fx = Policy.effectsOf(id);
      const pc = el('div', 'pc');
      pc.dataset.id = id;
      if (Policy.isMatch(id)) pc.appendChild(el('span', 'stamp', H().policyTag));
      const ic = iconCanvas(CARD_ICON[id] || 'star', 3); ic.classList.add('ic'); pc.appendChild(ic);
      pc.appendChild(el('div', 'nm', c.name));
      const gd = fxEl('gd', Policy.fxText(fx[0]));
      if (fx[0].boosted) gd.appendChild(el('span', 'x15', '（×' + CONFIG_SOCIAL.policy.matchBoost + '）'));
      pc.appendChild(gd);
      pc.appendChild(fxEl('bd', Policy.fxText(fx[1])));
      const es = el('div', 'polest');   // 「約多賺 3%・圖鑑進度 ×2」只在「・」後面換行
      Policy.estText(id, est[id]).split('・').forEach((s, i, a) => es.appendChild(el('span', a.length > 1 ? 'nw' : null, s + (i < a.length - 1 ? '・' : ''))));
      pc.appendChild(es);
      cards.appendChild(pc);
    });
    box.appendChild(cards);
    const go = el('button', 'btn btn-gold px polgo');
    box.appendChild(go);
    const later = el('a', 'later', H().policyLater);
    later.setAttribute('role', 'button');
    box.appendChild(later);
    box.appendChild(el('div', 'pfoot', '以你現在的店估算，實際會有一點出入'));
    box.appendChild(el('div', 'pfoot', '選了今天不能換・明天早上 5:00 換新的'));
    pol = { el: box, scrim, sel, mode: 'pick' };
    const paint = () => {
      cards.querySelectorAll('.pc').forEach(x => x.classList.toggle('sel', x.dataset.id === pol.sel));
      go.textContent = pol.sel ? '選「' + Policy.cardOf(pol.sel).name + '」' : '先點一張卡';
      go.disabled = !pol.sel; go.classList.toggle('btn-off', !pol.sel); go.classList.toggle('btn-gold', !!pol.sel);
    };
    paint();
    cards.addEventListener('click', e => { const pc = e.target.closest('.pc'); if (pc) { pol.sel = pc.dataset.id; paint(); } });
    go.addEventListener('click', () => {
      if (!pol || !pol.sel) return;
      const id = pol.sel;
      if (!Policy.choose(id, est[id])) { closePolicy(); return; }
      Game.save();
      closePolicy();
      UI.toast('今日方針：' + Policy.cardOf(id).name + '（' + Policy.pickText() + '）');
      chipKey = '';
    });
    later.addEventListener('click', () => { Policy.later(); Game.save(); closePolicy(); chipKey = ''; });
    scrim.addEventListener('click', () => { Policy.later(); Game.save(); closePolicy(); chipKey = ''; });
  }
  // 已選：說明＋到明早 5:00
  function openInfo() {
    const p = Policy.S, id = p.pick;
    if (!id) return;
    const { scrim, box } = shell('今日方針', CARD_ICON[id] || 'env');
    box.classList.add('info');
    prevRow(box);
    box.appendChild(el('div', 'pinm', '✓ ' + Policy.cardOf(id).name + (Policy.isMatch(id) ? '（' + H().policyTag + '）' : '')));
    box.appendChild(condRow(p));
    const fx = Policy.effectsOf(id);
    box.appendChild(el('div', 'gd2', '好處：' + Policy.fxChange(fx[0])));
    box.appendChild(el('div', 'bd2', '代價：' + Policy.fxChange(fx[1])));
    box.appendChild(el('div', 'polest2', Policy.pickText()));
    if (Policy.offOf(id, p.cond)) box.appendChild(el('div', 'polnote', '你不在店裡時，直接用「約多賺」的比例計算'));
    const left = Policy.leftMs(), hh = Math.floor(left / 3600000), mm = Math.floor(left / 60000) % 60;
    box.appendChild(el('div', 'until', '效果' + H().policyUntil + '（還剩 ' + (hh ? hh + ' 小時 ' : '') + mm + ' 分）'));
    const ok = el('button', 'btn btn-gold px polgo', '知道了');
    box.appendChild(ok);
    pol = { el: box, scrim, mode: 'info' };
    ok.addEventListener('click', closePolicy);
    scrim.addEventListener('click', closePolicy);
  }
  function closePolicy() {
    if (!pol) return;
    pol.el.remove(); pol.scrim.remove();
    pol = null;
  }

  // 自動跳出：今天還沒選、也還沒跳過；等其他視窗、慶祝、事件卡、面板、提示都收起來
  const bootAt = performance.now();
  let introPending = false;
  let introQuiet = 0;   // 第一次：升段慶祝收掉後，畫面開著過了幾秒（切到背景、太久沒碰停住時不跑，不會累加）
  function canPop() {
    if (pol || card) return false;
    if (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen) return false;   // P11a 化身編輯器開著
    if (typeof MainTableUI !== 'undefined' && MainTableUI.isOpen) return false;   // 今晚主桌開著：關掉後再跳
    if (typeof NewYear !== 'undefined' && NewYear.isOpen) return false;   // 新年煙花公告開著：關掉後再跳
    if (!$('#modal').classList.contains('hidden')) return false;
    if (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending)) return false;
    if (UI.sheetOpen || UI.hintId) return false;
    if (!$('#bindCard').classList.contains('hidden')) return false;
    if (typeof SocialUI !== 'undefined' && SocialUI.visiting) return false;
    if (typeof P8UI !== 'undefined' && P8UI.busy) return false;
    if (typeof Sync !== 'undefined' && !Sync.reconciled && performance.now() - bootAt < 8000) return false;   // 等離線收益先結算
    if (typeof Sync !== 'undefined' && Sync.backing) return false;   // 切回來、點回來也一樣，先讓「歡迎回來」出來
    return true;
  }
  // 今天的方針還沒選、輪到它自己跳了。第一次的方針先讓今晚主桌（企劃 21 第 190-1 節）
  // 第一次還要等升段慶祝關掉後 introDelaySec 秒；之後每天照常
  const introWait = () => !st().flags.policyIntro && introQuiet < CONFIG_SOCIAL.policy.introDelaySec;
  const wants = () => { const p = Policy.S; return !!(api.autoPop && Policy.unlocked() && !p.pick && !p.asked && p.day) && !introWait() && !(typeof MtGame !== 'undefined' && MtGame.holdPolicy()); };
  let checkAcc = 1e9;
  function policyFrame(dtMs) {
    if (!Policy.unlocked()) { introQuiet = 0; if (pol) closePolicy(); return; }
    introQuiet = typeof P4UI !== 'undefined' && (P4UI.celeOpen || P4UI.celePending) ? 0 : introQuiet + dtMs / 1000;
    checkAcc += dtMs;
    if (checkAcc >= CONFIG_SOCIAL.proto.policyCheckSec * 1000) {
      checkAcc = 0;
      if (Policy.ensureDay()) { chipKey = ''; if (pol && pol.mode === 'info') closePolicy(); }
    }
    const p = Policy.S;
    if (wants() && canPop()) openPolicy(introPending || !st().flags.policyIntro);
    if (pol && pol.mode === 'pick' && p.pick) closePolicy();
  }

  // ================= 每幀 =================
  let slow = 0;
  function frame(dtMs) {
    if (typeof Wishes === 'undefined' || !st()) return;
    const quiet = !$('#modal').classList.contains('hidden') || !!pol || UI.sheetOpen ||
      (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending)) || (typeof SocialUI !== 'undefined' && !!SocialUI.visiting) ||
      (typeof P8UI !== 'undefined' && P8UI.busy) || (typeof AvatarUI !== 'undefined' && AvatarUI.isOpen);
    Wishes.frame(Math.min(dtMs, 250) / 1000, { quiet });
    if (card) { slow += dtMs; if (slow >= 250) { slow = 0; refreshCard(); } }
    if (typeof Policy !== 'undefined') { policyFrame(dtMs); updateChip(); }
  }

  function init() {
    if (typeof CONFIG_SOCIAL === 'undefined') return;
    buildChip();
    Scene.addOverlay({ draw: overlayDraw, tags: overlayTags, tap: overlayTap });
    Bus.on('wishDone', e => { thanks(e); Game.save(); });
    Bus.on('wishNoSeat', () => UI.toast(H().wishNoSeat));
    Bus.on('wishGone', e => { if (card && card.w === e.w && e.why !== 'moving') closeCard(); });
    Bus.on('fameUp', e => { if (e.lv === CONFIG_SOCIAL.policy.unlockFameLv) { introPending = true; Policy.ensureDay(); } });
    Bus.on('policyPick', () => { introPending = false; chipKey = ''; });
  }

  const api = {
    autoPop: true,   // 每日方針是否自己跳（舊的自動測試會關掉，避免擋住點擊）
    init, frame, openPolicy, openInfo, closePolicy, openCard, closeCard, iconCanvas,
    get policyOpen() { return !!pol; },
    get policyWaiting() { return typeof Policy !== 'undefined' && !!st() && !pol && wants(); },   // 等著自己跳出來（今晚主桌的提示排在它後面）
    get policyMode() { return pol ? pol.mode : null; },
    get cardOpen() { return !!card; },
    get card() { return card; },
  };
  return api;
})();
