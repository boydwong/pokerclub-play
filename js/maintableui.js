// 今晚主桌的畫面（企劃 21、美術規範第 29 節；設計稿 design/mockup-maintable.html 的版型 A）：選人、牌局、關鍵時刻、結算、小抄
// 規則和分數都在 js/maintable.js，文字和秒數都在 js/config.js 的 CONFIG_MAINTABLE；這裡只負責畫和點

// ===== 像素圖 =====
const MtPx = (() => {
  const O = Px.OUT, mk = () => document.createElement('canvas');
  const P = { o: O, w: '#FFF1D6', y: '#FFC23D', l: '#FFE08A', d: '#D98A1E', r: '#E04A3A', R: '#FF7A2B', g: '#4CAF50', G: '#2E7A3A', b: '#8FB4FF', B: '#4A74C8', s: '#C8D0DC', t: '#7EE07A', n: '#7A4A28', c: '#E8CFA6', f: '#1E7A4C', F: '#35A86E', k: '#A86A36', x: '#FF8A78', a: '#FFC08A' };
  // ---- 7 個個性（10×10，畫面上放大 2 倍）----
  const TR = {
    talk: { n: '話多', r: ['.oooooooo.', 'owwwwwwwwo', 'ownnnnnnwo', 'owwwwwwwwo', 'ownnnnnnwo', 'owwwwwwwwo', 'ownnnnwwwo', '.oowwoooo.', '..owoo....', '..oo......'] },
    quiet: { n: '安靜', r: ['...oooo...', '..obbo....', '.obbo.....', 'obbo......', 'obbo......', 'obbbo...o.', 'obbbbooobo', '.oBbbbbbo.', '..oBBBbo..', '...oooo...'] },
    bold: { n: '敢拚', r: ['....oo....', '...oRo....', '..oRRo.o..', '..oRRRoRo.', '.oRRyRRRo.', '.oRyyyRRo.', 'oRRylyyRRo', 'oRyylllyRo', '.oRylllyo.', '..oooooo..'] },
    calm: { n: '沉穩', r: ['..s...s...', '...s...s..', '..s...s...', 'oooooooo..', 'oGGGGGGooo', 'owwwwwwo.o', 'ocwwwwwooo', 'ocwwwwwo..', '.occccco..', '..ooooo...'] },
    pro: { n: '高手', r: ['.oooooooo.', 'ooyllyydoo', 'o.oylyyo.o', '.ooylydoo.', '...oyyo...', '...oydo...', '....oo....', '..oyyyyo..', '..onnnno..', '..oooooo..'] },
    newb: { n: '新手', r: ['.ooo..ooo.', 'otttoottto', 'ottgttgtto', '.oggttggo.', '..ooggoo..', '...oggo...', '.oooggooo.', 'onnnnnnnno', '.onnnnnno.', '..oooooo..'] },
    rich: { n: '大方', r: ['...oooo...', '..oyllyo..', '..oydddo..', '..oooooo..', '.orwrrwro.', '.oooooooo.', 'oBwBoyywyo', 'oooooooooo', 'oywyorrwro', 'oooooooooo'] },
  };
  // ---- 合／不合／筆記／建議／普通扣分（9×9，放大 2 倍）：形狀不同，不靠顏色分 ----
  const YES = ['.......oo', '......oto', '.....otto', 'oo..otto.', 'ottootto.', '.ottttto.', '..ottto..', '...oto...', '....o....'];
  const NO = ['.oo...oo.', 'oxxo.oxxo', '.oxxoxxo.', '..oxxxo..', '..oxxxo..', '.oxxoxxo.', 'oxxo.oxxo', '.oo...oo.', '.........'];
  const LOW = ['.........', '.........', '.ooooooo.', 'oaaaaaaao', 'oaaaaaaao', '.ooooooo.', '.........', '.........', '.........'];
  const NOTE = ['ooooooooo', 'owwwwwwwo', 'owrrrrrwo', 'owwwwwwwo', 'owrrrrrwo', 'owwwwwwwo', 'owrrrwwwo', 'owwwwwwwo', 'ooooooooo'];
  const BULB = ['..ooooo..', '.oyllyyo.', 'oyllyyyyo', 'oylyyyyyo', 'oyyyyyyyo', '.oyyyyyo.', '..oyyyo..', '..ossso..', '...ooo...'];
  const CROWN = ['oo...oo...oo', 'oyo.oyyo.oyo', 'oyyooyyooyyo', 'oylyyllyylyo', 'oyyyyyyyyyyo', 'oyryyrryyryo', 'oddddddddddo', 'oooooooooooo'];
  const STAR = ['.......o.......', '......oyo......', '......olo......', '.....olyyo.....', '.....ollyo.....', 'oooooollyyooooo', 'oyyyllllyyyyydo', '.oyyllllyyyydo.', '..oylllyyyydo..', '...oyyyyyydo...', '..oyyyyyyyydo..', '..oyyyyoyyydo..', '.oyyyoo.ooyydo.', '.oooo.....oooo.'];
  const OFF = { y: '#3A2414', l: '#3A2414', d: '#3A2414', o: '#B08A44' };   // 沒亮的星：銅色外框，不用灰
  const POT = ['...oooo...', '..oyylyo..', '..oooooo..', '..orrwro..', '.oooooooo.', 'oBwBoyywyo', 'oooooooooo', 'oBBwoyywyo', 'oooooooooo'];
  function im(R, pal) { const cv = mk(); cv.width = R[0].length; cv.height = R.length; const c = cv.getContext('2d'); R.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch === '.') continue; c.fillStyle = (pal && pal[ch]) || P[ch] || O; c.fillRect(i, j, 1, 1); } }); return cv; }

  // 地圖入口：聚光燈下的一張桌（16×16，放大 2 倍）
  const ENTRY = ['.......oo.......', '.....oooooo.....', '....oyyllyyo....', '...oyyddddyyo...', '...oooooooooo...', '....l..ll..l....', '...l...ll...l...', '..oooooooooooo..', '.okkkkkkkkkkkko.', 'okffFFFFFFFFffko', 'okfwwwfwwwfwwwko', 'okfwrwfwOwfwrwko', 'okfwwwfwwwfwwwko', 'okffFFFFFFFFffko', '.okkkkkkkkkkkko.', '..oooooooooooo..'];

  // ---- 撲克牌 19×26（含外框）：左上大點數 7×9、右下大花色 9×9；2 倍＝38×52、3 倍＝57×78 ----
  const RK = {
    A: ['..xxx..', '.xx.xx.', 'xx...xx', 'xx...xx', 'xxxxxxx', 'xx...xx', 'xx...xx', 'xx...xx', 'xx...xx'], K: ['xx...xx', 'xx..xx.', 'xx.xx..', 'xxxx...', 'xxx....', 'xxxx...', 'xx.xx..', 'xx..xx.', 'xx...xx'],
    Q: ['.xxxxx.', 'xx...xx', 'xx...xx', 'xx...xx', 'xx...xx', 'xx.x.xx', 'xx.xxxx', 'xx..xx.', '.xxx.xx'], J: ['..xxxxx', '....xx.', '....xx.', '....xx.', '....xx.', '....xx.', 'xx..xx.', 'xx..xx.', '.xxxx..'],
    T: ['.xx..xxxx.', 'xxx.xx..xx', '.xx.xx..xx', '.xx.xx..xx', '.xx.xx..xx', '.xx.xx..xx', '.xx.xx..xx', '.xx.xx..xx', '.xx..xxxx.'], 9: ['.xxxxx.', 'xx...xx', 'xx...xx', 'xx...xx', '.xxxxxx', '.....xx', '.....xx', 'xx...xx', '.xxxxx.'],
    8: ['.xxxxx.', 'xx...xx', 'xx...xx', 'xx...xx', '.xxxxx.', 'xx...xx', 'xx...xx', 'xx...xx', '.xxxxx.'], 7: ['xxxxxxx', 'xx...xx', '.....xx', '....xx.', '...xx..', '...xx..', '..xx...', '..xx...', '..xx...'],
    6: ['.xxxxx.', 'xx...xx', 'xx.....', 'xx.....', 'xxxxxx.', 'xx...xx', 'xx...xx', 'xx...xx', '.xxxxx.'], 5: ['xxxxxxx', 'xx.....', 'xx.....', 'xxxxxx.', '.....xx', '.....xx', '.....xx', 'xx...xx', '.xxxxx.'],
    4: ['....xx.', '...xxx.', '..xxxx.', '.xx.xx.', 'xx..xx.', 'xxxxxxx', '....xx.', '....xx.', '....xx.'], 3: ['.xxxxx.', 'xx...xx', '.....xx', '.....xx', '..xxxx.', '.....xx', '.....xx', 'xx...xx', '.xxxxx.'], 2: ['.xxxxx.', 'xx...xx', '.....xx', '.....xx', '....xx.', '...xx..', '..xx...', '.xx....', 'xxxxxxx'],
  };
  const SU = {
    s: ['....x....', '...xxx...', '..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xxxxxxxxx', 'xxx.x.xxx', '....x....', '...xxx...'], h: ['.........', '.xxx.xxx.', 'xxxxxxxxx', 'xxxxxxxxx', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'],
    d: ['....x....', '...xxx...', '..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', '.xxxxxxx.', '..xxxxx..', '...xxx...', '....x....'], c: ['...xxx...', '..xxxxx..', '..xxxxx..', '...xxx...', '.xx.x.xx.', 'xxxxxxxxx', 'xxxxxxxxx', '.xx.x.xx.', '...xxx...'],
  };
  // cd：'Ah' 這種文字，null＝牌背；o：{ big 3 倍, hi 組成牌型（金框＋抬高）, dim 沒用到, in 剛翻開 }
  function card(cd, o) {
    o = o || {};
    const cv = mk(); cv.width = 19; cv.height = 26;
    const c = cv.getContext('2d'), f = (x, y, w, h, k) => { c.fillStyle = k; c.fillRect(x, y, w, h); }, edge = o.hi ? '#FFC23D' : O;
    f(0, 1, 19, 24, edge); f(1, 0, 17, 26, edge);
    if (!cd) { f(1, 1, 17, 24, '#FFF1D6'); f(2, 2, 15, 22, '#B8382C'); for (let j = 4; j < 23; j += 3) for (let i = 4 + (j % 2) * 2; i < 16; i += 4) f(i, j, 1, 1, '#F08A7A'); }
    else {
      f(1, 1, 17, 24, '#FFF8E8'); f(1, 24, 17, 1, '#D8C09A');
      const put = (G, x, y) => { c.fillStyle = 'hd'.includes(cd[1]) ? '#C8261C' : '#17120F'; G.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'x') c.fillRect(x + i, y + j, 1, 1); }); };
      put(RK[cd[0]], 2, 2); put(SU[cd[1]], 8, 14);
    }
    cv.className = 'mt-c' + ['big', 'hi', 'dim', 'in'].filter(k => o[k]).map(k => ' ' + k).join('');
    return cv;
  }
  // ---- 客人：用遊戲現有造型（Px.GUEST_LOOKS），16×19，放大 2 倍 ----
  const look = id => Object.assign({}, Px.GUEST_LOOKS[id], { phase: 3, habit: 'none', bling: false });
  function face(id, sil) { const cv = mk(); cv.width = 16; cv.height = 19; const c = cv.getContext('2d'); Px.drawGuest(c, look(id), 2, 2, 'front', null, 16); if (sil) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#6E4E34'; c.fillRect(0, 0, 16, 19); } cv.className = 'f'; return cv; }
  function chair() { const cv = mk(); cv.width = 16; cv.height = 19; const c = cv.getContext('2d'); Px.box(c, 3, 5, 10, 13, Px.PAL.chairWood, '#9C6534'); c.fillStyle = '#3A2212'; c.fillRect(5, 7, 6, 8); c.fillStyle = '#5A3420'; c.fillRect(5, 7, 6, 1); cv.className = 'f'; return cv; }
  // ---- 直式大桌（圓角長桌，比橢圓多放得下牌；w×h 邏輯像素，放大 2 倍）----
  function feltTall(w, h) {
    const cv = mk(); cv.width = w; cv.height = h; cv.style.width = w * 2 + 'px'; cv.style.height = h * 2 + 'px'; cv.className = 'tb';
    const c = cv.getContext('2d'), cx = w >> 1, cy = (h >> 1) - 2, rx = cx - 2, ry = cy - 1, r3 = v => Math.pow(v, 1 / 3);
    const half = (k, y) => Math.round((rx - k) * r3(Math.max(0, 1 - Math.pow(Math.abs(y) / (ry - k), 3))));
    const E = (dy, k, col) => { c.fillStyle = col; for (let y = -(ry - k); y <= ry - k; y++) { const x = half(k, y); if (x > 0) c.fillRect(cx - x, cy + dy + y, x * 2, 1); } };
    [[3, 0, O], [2, 1, '#1E1008'], [0, 0, O], [0, 1, '#5C3A20'], [1, 1, '#2A170C'], [0, 4, '#D08A48'], [1, 4, '#A86A36'], [0, 7, O], [0, 8, '#1E7A4C'], [0, 13, '#35A86E'], [0, 14, '#1E7A4C'], [-1, 17, '#22834F']].forEach(a => E(...a));
    return cv;
  }
  // ---- 老闆決定：聚光燈下的客人（196×H 邏輯像素，放大 2 倍；窄手機左右自動裁掉）。id 主角、others 圍觀的 5 位 ----
  function spot(id, others, H) {
    const W = 196, cv = mk(); cv.width = W; cv.height = H; cv.style.width = W * 2 + 'px'; cv.style.height = H * 2 + 'px';
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.fillStyle = '#0F0806'; c.fillRect(0, 0, W, H); c.translate(8, 0);
    for (let y = 6; y < H - 20; y++) { const w = Math.round(12 + (y - 6) / (H - 26) * 42); c.fillStyle = '#26170C'; c.fillRect(90 - w - 7, y, w * 2 + 14, 1); c.fillStyle = '#4E3118'; c.fillRect(90 - w, y, w * 2, 1); }
    Px.box(c, 78, 0, 24, 5, '#D9A441', '#FFE08A'); c.fillStyle = '#FFF6C8'; c.fillRect(82, 5, 16, 2);
    const man = (g, x, y, k, dark) => { const t = mk(); t.width = 16; t.height = 28; const q = t.getContext('2d'); Px.drawGuest(q, g, 2, 8, 'front', null, 16); if (dark) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(15,8,6,.6)'; q.fillRect(0, 0, 16, 28); } c.drawImage(t, x, y, 16 * k, 28 * k); };
    others.forEach((o, i) => man(look(o), [2, 20, 40, 112, 144][i], H - 76 + [4, 0, 6, 0, 4][i], 2, true));
    man(Object.assign(look(id), { cheer: true }), 66, H - 92, 3);
    [[H - 22, 22, O], [H - 21, 3, '#5C3A20'], [H - 18, 3, '#A86A36'], [H - 15, 1, O], [H - 14, 14, '#1E7A4C']].forEach(([y, h, k]) => { c.fillStyle = k; c.fillRect(-8, y, W, h); });
    c.fillStyle = '#2A9460'; c.fillRect(38, H - 12, 104, 9);
    [[56, '#E04A3A', 4], [64, '#FFC23D', 7], [72, '#3D7BE0', 5], [80, '#E04A3A', 8], [88, '#4CAF50', 6], [96, '#FFC23D', 9], [104, '#3D7BE0', 5], [112, '#E04A3A', 6], [120, '#FFC23D', 3], [68, '#4CAF50', 3], [84, '#FFC23D', 4], [100, '#E04A3A', 3]].forEach(([x, k, n], i) => Px.chipPile(c, x, H - (i > 8 ? 4 : 8), n, k));
    return cv;
  }
  return { TR, look, card, face, chair, feltTall, spot, mk,
    trait: k => im(TR[k].r), yes: () => im(YES), no: () => im(NO), low: () => im(LOW), note: () => im(NOTE), bulb: () => im(BULB), crown: () => im(CROWN), pot: () => im(POT), entry: () => im(ENTRY),
    star: on => { const c = im(STAR, on === '1' ? null : OFF); if (on === '1') c.className = 'on'; return c; } };
})();
// ===== 三個畫面 =====
// 用法：MainTableUI.open(host)。這裡只管畫面，不碰存檔、不發錢；一場的資料都向 host（主人）拿，要記住的事也交給 host 記
// 正式的 host 在 js/mtgame.js（存檔 S.mt）；js/debug.js 另有一個只放記憶體的，給除錯面板看畫面用。host 要有：
//   ses        這一場 { sd, g, n, w, p, ds, m }（和 S.mt.cur 一樣）。p 空的＝選人；有 p、ds＝從第 1 手開始播；再有 m＝直接看結算
//   known      已經發現的筆記 ['a+b', …]；last 上一場的關鍵時刻；fameLv 名氣段位；seg 這段加成排第幾段（1＝馬上開始）
//   start(p)   按「開打」：先記住 p、產生 ds 再回 true；沒記成功回 false（畫面留在選人，跳小提示）
//   choose(g)  選了關鍵時刻：先記住 m 再回 true；沒記成功回 false（還可以再選）
//   finish(r)  按「收下」：r＝MainTable.settle 的結果。發小費、排加成、寫筆記都在這裡；沒成功回 false（畫面留著）
//   blocked()  可以不給。現在不能開打時回按鈕要寫的字（例如 text.pick.wait），可以就回空字串
//   blockedEnd()  可以不給。同上，管結算畫面的「收下」
//   first      可以不給。true＝這是第一場：出 3 句教學泡泡、第 1 手的小字換成教學（企劃 21 第 190-2 節）
//   draft      畫面自己放的：選到一半的人（按 × 再打開還在）
// 停住：每幀由 UI.frame 推進，所以切背景、掛機停住、別的分頁在用時自己會停；有視窗蓋在上面（歡迎回來、選存檔）也停，收下後接著播
const MainTableUI = (() => {
  const MT = MainTable, C = () => CONFIG_MAINTABLE, T = () => C().text;
  const nameOf = id => MT.person(id).short;
  const rm = () => !!(typeof Scene !== 'undefined' && Scene.reducedMotion);
  let S = null;   // 開著時：{ host, root 畫面, cheat 小抄, off 暫時按不到的東西, scr 哪個畫面, guard 還要幾秒才理點擊, tick 每幀要做的事, … }

  // ---- 文字 ----
  // 把 { } 換成內容；換進去的字頭尾是英文或數字、旁邊緊接中文時補一個半形空格（接標點不補）
  function fill(tpl, m) {
    return tpl.replace(/\{([^}]+)\}/g, (all, k) => (m && m[k] != null ? '\u0001' + m[k] + '\u0002' : all))
      .replace(/([\u3400-\u9fff]\u0002?)\u0001(?=[A-Za-z0-9])/g, '$1 ')
      .replace(/([A-Za-z0-9])\u0002(?=\u0001?[\u3400-\u9fff])/g, '$1 ')
      .replace(/[\u0001\u0002]/g, '');
  }
  // 放進畫面時，客人的名字不從中間斷行
  const keep = (text, ids) => ids.filter(Boolean).map(nameOf).reduce((s, n) => s.split(n).join(`<span class="mt-nb">${n}</span>`), text);
  // 底池是「幾個大盲」→ 換成玩家最高級那張撲克桌的籌碼數
  const bigBlind = () => Math.max(CONFIG.tiers[0].bb, ...(typeof Game !== 'undefined' && Game.S ? Game.S.tables : []).map(t => (CONFIG.tiers[t.tierId - 1] || CONFIG.tiers[0]).bb));
  const chips = x => Fmt.num(Math.round(x * S.bb));
  const handText = (kind, score) => { const h = MT.handInfo(score); return fill(T().hand[kind][kind === 'kind' ? h.kind : h.id], { A: h.A, B: h.B }); };

  // ---- 畫圖：<i data-c="種類|參數" class="…"> 換成像素圖 ----
  const px = (k, a, cls) => `<i data-c="${k}|${a == null ? '' : a}"${cls ? ` class="${cls}"` : ''}></i>`;
  function paint(el) {
    el.querySelectorAll('[data-c]').forEach(s => {
      const [k, a] = s.dataset.c.split('|');
      const cv = k === 'sil' ? MtPx.face('clerk', true) : k === 'table' ? MtPx.feltTall(152, 180) : k === 'coin' ? coin() : MtPx[k](a);
      if (s.className) cv.classList.add(...s.className.split(' '));
      s.replaceWith(cv);
    });
  }
  function coin() { const cv = MtPx.mk(); cv.width = cv.height = 9; Px.paintIcon(cv, 'coin'); return cv; }
  const trait = k => `<span class="mt-tr">${px('trait', k)}${C().traits[k]}</span>`;
  const $q = s => S.root.querySelector(s);

  // ================= 開、關、換畫面 =================
  function open(host) {
    if (S || !host || !host.ses || UI.modalOpen()) return false;
    UI.closeSheet(); UI.hideHint();
    const app = document.getElementById('app'), root = document.createElement('div');
    S = { host, root, cheat: null, off: [], scr: '', guard: 0, tick: null, bb: bigBlind() };
    // 後面的東西用鍵盤也選不到；視窗、小提示照常
    [...app.children].forEach(x => { if (!x.inert && !/^(modal|modalScrim|toast)$/.test(x.id)) { x.inert = true; S.off.push(x); } });
    app.classList.add('mt-on');
    app.appendChild(root);
    root.addEventListener('click', onClick);
    try {
      const e = host.ses;
      S.game = e.p ? MT.play(e, e.p) : null;
      if (e.p && !S.game) throw new Error('這一場的資料不完整');
      if (!S.game) showPick();
      else { S.mo = MT.moment(e, e.p, host.last, S.game); if (e.m) showResult(); else afterHand(-1); }
      return true;
    } catch (err) {   // 資料壞掉：把畫面收乾淨，後面的遊戲照常能點
      note('今晚主桌打不開', err);
      close();
      return false;
    }
  }
  const note = (what, err) => { console.warn(what, err); try { ErrLog.add(what, err); } catch (e) { /* 紀錄檔沒載到 */ } };
  // 請主人記住一件事：回 false 或丟錯都算沒存成功
  const kept = f => { try { return f() !== false; } catch (err) { note('今晚主桌沒存成功', err); return false; } };
  function close() {
    if (!S) return;
    const s = S; S = null;
    s.off.forEach(x => { x.inert = false; });
    document.getElementById('app').classList.remove('mt-on');
    s.root.remove(); if (s.cheat) s.cheat.remove();
  }
  function screen(name, cls, html) {
    S.scr = name; S.tick = null; S.guard = C().pace.guard; S.tip = null;
    S.root.className = 'mt-pg' + cls;
    S.root.innerHTML = html;
    paint(S.root);
  }
  // 每幀（UI.frame 呼叫）。卡頓一下最多算 0.25 秒，畫面不會一次跳過好幾步
  function frame(dtMs) {
    if (!S || !document.getElementById('modal').classList.contains('hidden')) return;
    const dt = Math.min(dtMs, 250) / 1000;
    S.guard -= dt;
    if (S.tick) S.tick(dt);
    if (S && S.scr === 'pick' && stopText() !== S.stop) drawGo();   // 連上了（或又斷了）：按鈕自己變
    if (S && S.scr === 'result') { if (endStop() !== S.stop) drawOk(); if (S.stop && (S.wait += dt) > 3) leave(); }   // 等超過 3 秒還不能收下：給一個離開的叉叉
    if (S && S.tip) { S.tip.t += dt; placeTip(); }
  }
  function onClick(ev) {
    if (!S) return;
    const b = ev.target.closest('[data-mt]'), act = b ? b.dataset.mt : '', v = b ? b.dataset.v : '';
    if (S.tip && S.tip.t >= C().guide.teachMin) dropTip();
    if (act === 'leave') { close(); return; }
    if (S.scr === 'pick') {
      if (act === 'seat') toggle(v);
      else if (act === 'all') { S.all = !S.all; drawRel(); if (S.all) $q('.mt-bd').scrollTop = 1e5; }
      else if (act === 'cheat') openCheat();
      else if (act === 'close') close();
      else if (act === 'go') start();
      return;
    }
    if (S.guard > 0) return;   // 剛換畫面：連點「加快」的手指不會誤按
    if (S.scr === 'hand') { if (S.st < 3) setStep(S.st + 1); else afterHand(S.hi); }
    else if (S.scr === 'moment') { if (S.host.ses.m) afterMoment(); else if (act === 'opt') choose(v); }
    else if (S.scr === 'result' && act === 'ok' && !endStop()) { if (kept(() => S.host.finish(S.res))) close(); else { UI.toast(T().saveFail); leave(); } }
  }
  // 存不進去、連不上時的出口：右上角多一個叉叉。這一場早就存好了，回店裡入口會寫「繼續」，隨時回來再按，不會弄丟
  function leave() {
    if ($q('.mt-lv')) return;
    const b = document.createElement('button');
    b.className = 'x px mt-lv'; b.dataset.mt = 'leave'; b.setAttribute('aria-label', '先回店裡'); b.textContent = '×';
    S.root.appendChild(b);
  }

  // ================= 第一場的教學泡泡（190-2）：一次一句，指著東西，手指點得穿過去，不擋操作 =================
  const TIPS = ['.mt-goal', '.mt-rel', '.go'];
  // 0 剛打開 → 1 坐下第 2 位 → 2 坐滿。只往前走，請客人離開也不會倒回去
  function teach() {
    if (!S.host.first) return;
    const n = S.picks.length, k = n >= C().seats ? 2 : n >= 2 ? 1 : 0;
    if (k <= S.tk) return;
    S.tk = k; dropTip();
    const el = document.createElement('div');
    el.className = 'hint mt-tip'; el.setAttribute('role', 'status');
    el.innerHTML = '<div></div><i class="hint-arrow"></i>'; el.firstChild.textContent = T().teach[k];
    S.root.appendChild(el);
    S.tip = { el, k, t: 0 };
    placeTip();
  }
  function dropTip() { if (S.tip) { S.tip.el.remove(); S.tip = null; } }
  // 第 1 句放在目標下面，另外兩句放在上面；要指的東西捲到看不見時，停在看得見的範圍邊邊
  function placeTip() {
    const { el, k } = S.tip, a = S.root.getBoundingClientRect(), t = $q(TIPS[k]).getBoundingClientRect(), bd = $q('.mt-bd').getBoundingClientRect(), below = k === 0;
    const w = el.offsetWidth, h = el.offsetHeight, mid = t.left + t.width / 2, x = Math.max(8, Math.min(a.width - w - 8, mid - a.left - w / 2));
    const edge = k === 2 ? t.top : below ? Math.max(bd.top, t.bottom) : Math.min(bd.bottom, t.top);
    el.classList.toggle('below', below);
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(below ? edge - a.top + 11 : edge - a.top - h - 11) + 'px';
    el.lastChild.style.left = Math.round(Math.max(10, Math.min(w - 22, mid - a.left - x - 6))) + 'px';
  }

  // ================= 選人 =================
  function showPick() {
    const e = S.host.ses, P = T().pick, G = MT.goalOf(e.g);
    S.picks = (S.host.draft || []).filter(id => e.n.includes(id)); S.all = false; S.tk = -1;
    screen('pick', '', `<div class="mt-hd"><h2>${P.title}</h2><small>${P.sub}</small><button class="x px" data-mt="close" aria-label="關閉">×</button></div>
      <div class="mt-bd"><div class="mt-goal px"><b><em>${P.goal}</em>${G.text}</b><div class="mt-lk"><i>${P.love}</i>${G.love.map(trait).join('')}<i class="no">${P.bad}</i>${G.bad.map(trait).join('')}</div></div>
      <div class="mt-w"></div>
      <div class="mt-gs">${e.n.map(id => `<button class="mt-g px" data-mt="seat" data-v="${id}"><span class="r">${px('face', id)}<span><span class="nm">${nameOf(id).replace('科技', '科技<wbr>')}</span><span class="st">${P.seated}</span></span></span><span class="t">${MT.person(id).t.map(trait).join('')}</span></button>`).join('')}</div>
      <div class="mt-bench"></div><div class="mt-rel"></div></div>
      <div class="mt-ft num"><button class="btn btn-ghost px" data-mt="cheat">${P.cheat}</button><button class="btn px go" data-mt="go"></button></div>`);
    drawPick();
  }
  const setHtml = (sel, html) => { const el = $q(sel); el.innerHTML = html; paint(el); };
  // 只換有變的地方：客人卡不重畫，捲到哪裡、鍵盤停在哪裡都不變
  function drawPick() {
    const e = S.host.ses, P = T().pick, p = S.picks, full = p.length >= C().seats;
    S.root.querySelectorAll('.mt-g').forEach(b => {
      const on = p.includes(b.dataset.v);
      b.classList.toggle('on', on); b.classList.toggle('full', full && !on);
      b.setAttribute('aria-pressed', on); b.querySelector('.st').hidden = !on;
    });
    const wish = (a, b, want) => {
      const on = p.includes(a) && p.includes(b);
      return `<p class="${on ? (want ? 'ok' : 'no') : ''}"><b>${nameOf(a)}</b>「${fill(want ? T().wishWant : T().wishNope, { 乙: nameOf(b), 話: (want ? T().want : T().nope)[a] })}」${on ? `<s>${px(want ? 'yes' : 'no')}${P.together}</s>` : ''}</p>`;
    };
    setHtml('.mt-w', e.w.length ? wish(e.w[0], e.w[1], true) + wish(e.w[2], e.w[3], false) : '');
    setHtml('.mt-bench', Array.from({ length: C().seats }, (_, i) => (p[i] ? `<button class="mt-seat" data-mt="seat" data-v="${p[i]}">${px('face', p[i])}<span class="n">${nameOf(p[i])}</span></button>` : `<span class="mt-seat no">${px('chair')}<span class="n">${P.empty}</span></span>`)).join(''));
    drawRel();
    drawGo();
    teach();
  }
  const stopText = () => (S.host.blocked && S.host.blocked()) || '';
  function drawGo() {
    const P = T().pick, p = S.picks, full = p.length >= C().seats;
    S.stop = stopText();
    const stop = full ? S.stop : '', go = $q('.go'), ready = full && !stop;
    go.className = 'btn px go ' + (ready ? 'btn-gold' : 'btn-off');
    go.textContent = stop || (full ? P.go : fill(P.lack, { n: C().seats - p.length }));
    go.setAttribute('aria-disabled', !ready);
  }
  // 誰和誰合不合：已發現的筆記 → 合不來最多 2 行（少拿最多的先）→ 其他合得來。沒發現的筆記不寫、也不算進總數
  function drawRel() {
    const P = T().pick, p = S.picks, d = MT.detail(S.host.ses, p);
    const note = d.duo.filter(k => S.host.known.includes(k)).map(k => { const x = k.split('+').sort((a, b) => p.indexOf(a) - p.indexOf(b)); return { a: x[0], b: x[1], v: 1, note: true }; });
    const bad = d.rel.filter(r => r.v < 0).sort((a, b) => a.v - b.v), good = d.rel.filter(r => r.v > 0).sort((a, b) => b.v - a.v);
    const n = note.length + bad.length + good.length, top = note.concat(bad.slice(0, 2), good).slice(0, 3), list = S.all ? note.concat(bad, good) : top;
    if (!n) { setHtml('.mt-rel', `<div class="emp">${p.length < 2 ? P.hint : P.none}</div>`); return; }
    setHtml('.mt-rel', `<h4 class="num"><span class="ok">${px('yes')}${fill(P.sum[0], { n: note.length + good.length })}</span><span class="no">${px('no')}${fill(P.sum[1], { n: bad.length })}</span>${n > top.length ? `<button data-mt="all">${S.all ? P.less : P.all}</button>` : ''}</h4>`
      + list.map(r => `<div class="mt-rl">${px(r.note ? 'note' : r.v > 0 ? 'yes' : 'no')}<b>${nameOf(r.a)}＋${nameOf(r.b)}</b><span class="${r.v > 0 ? 'ok' : 'no'}">${r.note ? P.note : r.text}</span></div>`).join(''));
  }
  function toggle(id) {
    const p = S.picks;
    if (p.includes(id)) S.picks = p.filter(x => x !== id);
    else if (p.length >= C().seats) { UI.toast(T().pick.sixFull); return; }
    else S.picks = p.concat(id);
    S.host.draft = S.picks;
    drawPick();
  }
  function start() {
    const p = S.picks, h = S.host;
    if (p.length !== C().seats || S.guard > 0 || (h.blocked && h.blocked())) return;
    if (!kept(() => h.start(p.slice()))) { UI.toast(T().pick.saveFail); return; }   // 先記住再播：玩家不能看完牌再反悔
    h.draft = null;
    S.game = MT.play(h.ses, h.ses.p); S.mo = MT.moment(h.ses, h.ses.p, h.last, S.game);
    afterHand(-1);
  }

  // ---- 小抄、主桌筆記 ----
  function openCheat() {
    const el = document.createElement('div');
    el.className = 'mt-pg mt-ck';
    S.cheat = el; S.root.inert = true;
    S.root.after(el);
    const draw = t => { el.innerHTML = cheatHtml(t); paint(el); };
    el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-mt]');
      if (!b || !S) return;
      if (b.dataset.mt === 'tab') draw(Number(b.dataset.v));
      else { el.remove(); S.cheat = null; S.root.inert = false; }
    });
    draw(0);
  }
  function cheatHtml(t) {
    const K = T().cheat, G = MT.goalOf(S.host.ses.g), known = S.host.known, all = C().duos.length;
    const rules = plus => C().rules.filter(r => (r.v > 0) === plus).map(r => `<div class="mt-ru ${plus ? 'ok' : 'no'}">${trait(r.a)}<span class="mt-pl">＋</span>${trait(r.b)}<b>${r.text}</b></div>`).join('');
    const who = (n, l, c) => `<div class="mt-tk"><b${c ? ` class="${c}"` : ''}>${n}</b>${l.map(trait).join('')}</div>`;
    const duo = k => { const [a, b] = k.split('+'); return `<div class="mt-duo ok">${px('face', a)}${px('face', b)}<b>${nameOf(a)}＋${nameOf(b)}</b><s>${px('yes')}${K.duo}</s></div>`; };
    const page = t ? known.map(duo).join('') + (known.length < all ? `<div class="mt-lks">${`<div><span>${px('sil')}${px('sil')}</span>${K.lock}</div>`.repeat(all - known.length)}</div>` : '')
        + `<div class="mt-fair">${known.length < all ? K.noteHint + ((S.host.fameLv || 1) < Math.max(...C().people.map(p => p.lv)) ? '<br>' + K.noteFame : '') : K.noteAll}</div>`
      : `<h3>${K.who}</h3>${who(K.love, G.love)}${who(K.like, G.like)}${who(K.bad, G.bad, 'no')}<h3 style="color:var(--ok)">${px('yes')}${K.plus}</h3>${rules(true)}<h3 style="color:var(--mt-bad)">${px('no')}${K.less}</h3>${rules(false)}
        ${K.blocks.map(([a, b]) => `<h3>${a}</h3><div class="mt-fair">${b}</div>`).join('')}<h3>${K.star}</h3><div class="mt-sr num">${C().stars.map((s, i) => (i ? `<div>${px('star', 1)}<b>${fill(K.starRow[0], { n: i + 1 })}</b>${fill(K.starRow[1], { n: s.min })}</div>` : '')).join('')}</div>`;
    return `<div class="mt-hd"><h2>${K.title}</h2><button class="x px" data-mt="close" aria-label="關閉">×</button></div>
      <div class="mt-tabs num">${K.tabs.map((x, i) => `<button class="px${i === t ? ' on' : ''}" data-mt="tab" data-v="${i}" aria-pressed="${i === t}">${fill(x, { n: known.length })}</button>`).join('')}</div><div class="mt-bd">${page}</div>`;
  }

  // ================= 牌局 =================
  // 座位、手牌、牌型小牌的位置（344×416 的固定座標；設計稿 P、K、T）。小牌 l 靠左、r 靠右、c 置中
  const SEAT = [[84, 12], [260, 12], [30, 152], [314, 152], [118, 338], [226, 338]];
  const CARD = [[84, 94], [260, 94], [41, 236], [303, 236], [118, 272], [226, 272]];
  const TAG = [['l', 114, 40], ['r', 114, 40], ['c', 41, 294], ['c', 303, 294], ['r', 254, 360], ['l', 254, 360]];
  const cardTx = c => HandEval.toText(c);

  // 第 i 手看完了 → 關鍵時刻、下一手或結算（i＝-1：剛開打）
  function afterHand(i) {
    const n = S.game.show.length;
    if (!S.host.ses.m && (i + 1 === Math.min(C().momentAfter, n))) showMoment();   // 一手都沒打成：直接關鍵時刻
    else if (i + 1 < n) showHand(i + 1);
    else showResult();
  }
  function showHand(i) {
    const P = T().play, h = S.game.show[i], k = S.game.show.length, p = S.host.ses.p, n = S.game.hands;
    S.hi = i; S.h = h;
    const intro = i === 0 ? fill(n < C().show ? P.introTiny : n < C().hands ? P.intro1Few : P.intro1, { n, k }) : i === k - 1 ? P.intro3 : P.intro2;
    const seats = p.map((id, s) => {
      const live = h.view.seats.includes(s), [kind, x, y] = TAG[s], at = !live && kind === 'c' ? `left:${SEAT[s][0]}px;top:${SEAT[s][1] + 78}px` : `${kind === 'r' ? 'right' : 'left'}:${x}px;top:${y}px`;
      return `<div class="mt-p ${live ? '' : 'fold'}" data-s="${s}" style="left:${SEAT[s][0]}px;top:${SEAT[s][1]}px">${px('crown', '', 'cr')}${px('face', id)}<span class="mt-pl">${nameOf(id)}</span></div>`
        + (live ? `<div class="mt-cs" data-h="${s}" style="left:${CARD[s][0]}px;top:${CARD[s][1]}px"></div>` : '')
        + `<span class="mt-ht ${kind}${live ? '' : ' off'}" data-t="${s}" style="${at}">${live ? '' : P.fold}</span>`;
    }).join('');
    screen('hand', ' mt-hand', `<div class="mt-hd num"><h2>${fill(P.head, { n: i + 1 })}</h2><small>${fill(P.of, { n: k })}</small><span class="mt-hn">${S.game.show.map((_, j) => `<u class="${j <= i ? 'on' : ''}"></u>`).join('')}</span></div>
      <div class="mt-intro num">${intro}</div><div class="mt-stw"><div class="mt-st">${px('table', '', 'tb')}${seats}
      <div class="mt-mid" style="top:149px"><span class="mt-pot num">${px('pot')}${P.pot} <b></b></span></div><div class="mt-cs bd" style="left:172px;top:173px"></div><div class="mt-mid rv" style="top:228px"></div></div></div>
      <div class="mt-say num" aria-live="polite"><span class="tx"></span><small>${i === 0 && S.host.first ? T().teachHand : P.small}</small></div><div class="mt-ft"><button class="btn px go"></button></div>`);
    h.view.seats.forEach(s => putCards(`[data-h="${s}"]`, h.hands[s].map(c => MtPx.card(h.open.includes(s) ? cardTx(c) : null))));
    putCards('.bd', h.board.map(() => MtPx.card(null, { dim: true })));
    S.pot = { from: 0, to: 0, t: 0 };
    setStep(0);
    S.tick = dt => {
      const A = C().pace; S.t += dt;
      tickPot(dt);
      if (S.st < 3 && S.t >= A.step[S.st] + (S.st === 2 && h.flip ? A.flip : 0)) setStep(S.st + 1);
    };
  }
  const putCards = (sel, list) => $q(sel).replaceChildren(...list);
  // 底池數字往上跳：只改這一個數字
  function tickPot(dt) {
    const p = S.pot; if (p.t < 0) return;
    p.t += dt;
    const k = rm() ? 1 : Math.min(1, p.t / C().pace.potUp);
    $q('.mt-pot b').textContent = chips(p.from + (p.to - p.from) * k);
    if (k >= 1) p.t = -1;
  }
  // 0 翻開前 3 張、1 第 4 張、2 最後一張、3 這手的結果
  function setStep(st) {
    const P = T().play, h = S.h, end = st === 3, k = Math.min(st, 2), hot = end ? MT.hotCards(h) : [], view = h.view.steps[k];
    S.st = st; S.t = 0;
    // 公牌：只換剛翻開的那幾張；結果出來才整排換成金框／變暗
    const row = $q('.bd'), shown = 3 + k;
    h.board.forEach((c, i) => {
      const fresh = !end && i < shown && (st === 0 || i === shown - 1);
      if (fresh) row.children[i].replaceWith(MtPx.card(cardTx(c), { in: true }));
      else if (end) row.children[i].replaceWith(MtPx.card(cardTx(c), hot.includes(c) ? { hi: true } : { dim: true }));
    });
    const lead = end ? h.win : MT.crownOf(h, k);
    h.view.seats.forEach((s, j) => {
      const open = h.open.includes(s), win = open && lead.includes(s), tag = $q(`[data-t="${s}"]`);
      $q(`[data-s="${s}"]`).classList.toggle('win', win);
      tag.classList.toggle('win', win);
      tag.textContent = open ? handText('tag', view.sc[j]) : !end ? P.called : h.win.includes(s) ? P.split : P.muck;
      if (end && open) putCards(`[data-h="${s}"]`, h.hands[s].map(c => MtPx.card(cardTx(c), hot.includes(c) ? { hi: true } : { dim: true })));
    });
    if (st === 1 && h.open.length < h.show.length) $q('.mt-intro').textContent = fill(P.hidden, { n: h.show.length - h.open.length });
    if (st === 2 && h.flip) $q('.rv').innerHTML = `<span class="mt-rev">${P.flip}</span>`;
    S.pot = { from: S.pot.to, to: st ? h.st[st - 1].pot : h.pot0, t: 0 };
    if (st === 0) { S.pot.from = S.pot.to; }
    tickPot(0);
    $q('.tx').innerHTML = keep(end ? endText(h) : stepText(h, k), S.host.ses.p);
    const go = $q('.go');
    go.className = 'btn px go ' + (end ? 'btn-gold' : 'btn-ghost');
    go.textContent = !end ? P.fast : S.hi === S.game.show.length - 1 && S.host.ses.m ? P.done : P.next;
    if (end) S.guard = C().pace.guard;
  }
  function stepText(h, k) {
    const s = MT.stepOf(h, k), nm = s.who.map(i => nameOf(S.host.ses.p[i]));
    return fill([T().flop, T().turn, T().river][k][s.k], { 甲: nm[0], 乙: nm[1], n: s.n });
  }
  function endText(h) {
    const E = MT.endOf(h), nm = i => (i == null ? null : nameOf(S.host.ses.p[i])), top = h.scores[0], low = E.lose == null ? null : h.scores[h.show.indexOf(E.lose)];
    const m = { 贏: nm(h.win[0]), 贏2: nm(h.win[1]), 輸: nm(E.lose), n: h.win.length, 牌: handText('full', top), 輸牌: low == null ? null : handText('full', low), 類: handText('kind', top), 錢: chips(h.pot), 份: chips(h.share) };
    return fill(MT.oneOf(T().end[E.k], S.host.ses.ds, S.hi + 1), m) + (E.close ? fill(T().endClose, m) : '');
  }

  // ================= 關鍵時刻 =================
  const moOf = () => C().moments.find(m => m.id === S.mo.id);
  const moText = t => '<span>' + keep(fill(t, { 甲: nameOf(S.mo.a), 乙: nameOf(S.mo.b) }), [S.mo.a, S.mo.b]) + '</span>';   // 外框是 flex：整句包成一塊，名字才不會被分到旁邊
  function showMoment() {
    const M = T().moment, m = moOf(), e = S.host.ses;
    screen('moment', ' mt-mo', `<div class="top"><span class="rb px">${M.title}</span><small>${M.sub}</small></div><div class="pic"></div><div class="q" aria-live="polite">${moText(m.text)}</div>
      <div class="ops">${S.mo.opts.map(g => `<button class="mt-op px" data-mt="opt" data-v="${g}">${m.opts[g]}</button>`).join('')}</div><div class="gl num">${M.goal}<b>${MT.goalOf(e.g).text}</b></div>`);
    S.picH = 0;
    fitPic(); S.tick = fitPic;
  }
  // 聚光燈的圖照剩下的高度畫（轉方向、網址列收起來時才重畫）
  function fitPic() {
    const el = $q('.pic'), h = el.clientHeight;
    if (h === S.picH) return;
    S.picH = h;
    el.replaceChildren(MtPx.spot(S.mo.a, S.host.ses.p.filter(id => id !== S.mo.a), Math.max(60, Math.ceil(h / 2))));
  }
  function choose(g) {
    if (!kept(() => S.host.choose(g))) { UI.toast(T().saveFail); leave(); return; }   // 先記住再演反應：看到反應不能重來
    S.root.querySelectorAll('.mt-op').forEach(b => { const on = b.dataset.v === g; b.classList.add(on ? 'on' : 'dim'); b.setAttribute('aria-pressed', on); });
    $q('.q').innerHTML = moText(moOf().say[g]);
    $q('.gl').textContent = S.game.show.length > C().momentAfter ? T().moment.next : T().play.done;
    S.guard = C().pace.guard;
  }
  const afterMoment = () => { const i = Math.min(C().momentAfter, S.game.show.length); if (i < S.game.show.length) showHand(i); else showResult(); };

  // ================= 結算 =================
  function whyText(x) {
    const W = T().why, nm = { 甲: x.a && nameOf(x.a), 乙: x.b && nameOf(x.b), n: x.n };
    if (x.k === 'rel') return fill(T().whyRule[x.rule], nm) + (x.n > 1 ? fill(T().whyMore, { n: x.n }) : '');
    if (x.k === 'miss') return fill(T().whyMiss[S.host.ses.g], { 選項: moOf().opts[S.host.ses.g] });
    return fill(W[x.k], nm);
  }
  function tipText(t) {
    const nm = l => (l || []).map(nameOf), i = nm(t.in), o = nm(t.out);
    return fill(T().tip[t.k], { 出: o[0], 出2: o[1], 進: i[0], 進2: i[1], n: t.n });
  }
  const endStop = () => (S.host.blockedEnd && S.host.blockedEnd()) || '';
  // 還在跟雲端比對、結算離開那段時：收下先變灰，好了自己變回來
  function drawOk() {
    const go = $q('.go');
    S.stop = endStop();
    go.className = 'btn px go ' + (S.stop ? 'btn-off' : 'btn-gold');
    go.textContent = S.stop || T().result.ok;
    go.setAttribute('aria-disabled', !!S.stop);
  }
  function showResult() {
    const e = S.host.ses, R = T().result, known = S.host.known, r = S.res = MT.settle(e, e.p, e.m, known, S.host.last, S.game);
    const next = C().stars[r.star], full = r.tip.k === 'full', seg = S.host.seg || 1;
    const tip = `<span class="tip">${px('coin')}${fill(R.tip, { 錢: Fmt.num(Price.of(r.tipU)) })}</span>`;
    const row = (i, v, max) => `<div>${R.rows[i]}<i><u style="width:${v / max * 100}%"></u></i><em>${v}／${max}</em></div>`;
    const duo = k => {
      const [a, b] = k.split('+'), odd = e.w.length && MT.duoKey(e.w[2], e.w[3]) === MT.duoKey(a, b);   // 剛好是今晚「不想同桌」的兩位
      return `<div${odd ? ' class="wide"' : ''}>${px('face', a)}${px('face', b)}<span>${nameOf(a)}<br>${nameOf(b)}</span><s>${odd ? R.duoNope : R.duo}</s></div>`;
    };
    screen('result', ' mt-rs', `<div class="mt-bd num"><div><div class="mt-stars" role="img" aria-label="${fill(T().cheat.starRow[0], { n: r.star })}">${C().stars.map((_, i) => px('star', i < r.star ? 1 : 0)).join('')}</div><h2>${MT.oneOf(T().star[r.star], e.ds, 0)}</h2></div>
      ${r.rate ? `<div class="mt-win px"><b>${fill(R.rate, { n: Math.round(r.rate * 100) })}</b><span>${seg > 1 ? fill(R.lenQueue, { n: seg }) : R.len}</span>${tip}</div>` : `<div class="mt-win one">${tip}</div>`}
      <div class="mt-sc">${row(0, r.pick, C().points.pick)}${row(1, r.cards, C().points.cards)}${row(2, r.moment, C().points.momentHit)}<small>${next ? fill(R.total, { t: r.total, k: next.min - r.total, s: r.star + 1 }) : fill(R.total5, { t: r.total })}</small></div>
      <div class="mt-why">${r.why.map(x => `<p class="${x.ok ? 'ok' : 'no'}">${px(x.ok ? 'yes' : 'low')}<b>${x.ok ? R.plus : R.less}</b><span>${keep(whyText(x), e.p)}</span></p>`).join('')}<p class="tip">${px('bulb')}<b>${full ? R.fullTag : R.tryTag}</b><span>${keep(tipText(r.tip), e.n)}</span></p></div>
      ${r.newDuo.length ? `<div class="mt-new px"><small>${fill(r.newDuo.length > 1 ? R.foundN : R.found, { k: r.newDuo.length, n: known.length + r.newDuo.length })}</small>${r.newDuo.map(duo).join('')}</div>` : ''}</div>
      <div class="mt-ft"><button class="btn px go" data-mt="ok"></button></div>`);
    S.wait = 0; drawOk();
    const A = C().pace;
    S.root.querySelectorAll('.mt-stars canvas').forEach((c, i) => { c.style.animationDelay = A.starFrom + i * A.starGap + 's'; });
  }

  return {
    open, close, frame, fill,
    get isOpen() { return !!S; },
    // 測試、除錯用：現在在哪個畫面、第幾手、第幾步
    get state() { return S ? { tip: S.tip ? S.tip.k : null, scr: S.scr, hand: S.hi, step: S.st, cheat: !!S.cheat, picks: S.picks, game: S.game, mo: S.mo, res: S.res, bb: S.bb, ses: S.host.ses } : null; },
  };
})();
