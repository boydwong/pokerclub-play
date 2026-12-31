// 今晚主桌在地圖上的東西（企劃 21 第 183-4、187-5 節；美術規範 29-2；設計稿 B-1、B-7）：右邊的入口牌子、左上的加成小條、點開的加成面板、回到店裡的小提示
// 資料和存檔都在 js/mtgame.js；這裡只負責畫和點。總開關關著、還沒開放、參觀別人的店 → 什麼都不畫
// 收攤模式（開過又關掉，194-4）：入口、提示、教學都沒有；加成還沒用完時留著左上小條，剩下的場次換成小費時說一聲
const MtEntry = (() => {
  const T = () => CONFIG_MAINTABLE.text, fill = (t, m) => MainTableUI.fill(t, m);
  const KINDS = ['mtbuf'];                 // 加成面板（從底部滑出，走 js/ui.js 的面板）
  const visiting = () => typeof SocialUI !== 'undefined' && !!SocialUI.visiting;
  const shown = () => MtGame.on() && MtGame.unlocked() && !visiting();
  const segs = () => (MtGame.S ? MtGame.S.seg : []);
  const bufShown = () => segs().length > 0 && !visiting() && (MtGame.on() ? MtGame.unlocked() : true);
  let ent = null, buf = null, acc = 0, badWait = 0;

  // ---- 時間的寫法（無條件進位到分鐘，倒數不會先寫 0）----
  const mins = sec => Math.max(1, Math.ceil(sec / 60 - 1e-6));
  // 5 小時 12 分、40 分、8 小時
  function dur(sec) { const m = mins(sec), h = Math.floor(m / 60), r = m % 60; return h ? h + ' 小時' + (r ? ' ' + r + ' 分' : '') : r + ' 分'; }
  // 10 小時以上只寫小時
  const rough = sec => (mins(sec) >= 600 ? Math.floor(mins(sec) / 60) + ' 小時' : dur(sec));
  const clock = sec => { const m = mins(sec); return m >= 600 ? fill(T().buff.leftLong, { n: Math.floor(m / 60) }) : fill(T().buff.left, { '時:分': Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') }); };
  const pct = star => Math.round(MainTable.starInfo(star).rate * 100);
  const hours = (left, big) => `<span class="mt-hr${big ? ' big' : ''}">${Array.from({ length: CONFIG_MAINTABLE.segHours }, (_, i) => `<u${i < Math.ceil(left / 3600 - 1e-6) ? ' class="on"' : ''}></u>`).join('')}</span>`;

  // ---- 入口牌子 ----
  function badge(s) {
    const E = T().entry;
    if (s.k === 'resume') return E.resume;
    if (s.k === 'offline') return E.offline;
    if (s.k === 'full') return E.full;
    if (s.k === 'ready') return fill(E.charge, { n: s.n });
    const m = mins(s.ms / 1000);
    return m >= 60 ? fill(E.hour, { n: Math.ceil(m / 60) }) : fill(E.min, { n: m });
  }
  function buildEnt() {
    ent = document.createElement('div');
    ent.className = 'mt-ent';
    ent.innerHTML = `<span class="mt-ent-n num"></span><button class="mt-ent-b px"><span>${T().entry.name}</span></button><i class="mt-ring"></i>`;
    ent.querySelector('button').prepend(MtPx.entry());
    ent.querySelector('button').addEventListener('click', tap);
    document.getElementById('app').appendChild(ent);
  }
  function buildBuf() {
    buf = document.createElement('button');
    buf.className = 'mt-buf px num';
    buf.addEventListener('click', () => { if (UI.modalOpen()) return; UI.seeHint('mtBuf'); UI.openSheetKind('mtbuf'); });
    document.getElementById('app').appendChild(buf);
  }
  // 該有的建、不該有的拿掉。回傳：有沒有剛建好的（要馬上畫）
  function sync() {
    const e = shown(), b = bufShown();
    let made = false;
    if (e && !ent) { buildEnt(); made = true; } else if (!e && ent) { ent.remove(); ent = null; }
    if (b && !buf) { buildBuf(); made = true; } else if (!b && buf) { buf.remove(); buf = null; }
    if (!b && KINDS.includes(UI.sheetKind)) UI.closeSheet();
    return made;
  }
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
  function draw() {
    if (ent) {
      const s = MtGame.status(), n = badge(s);
      ent.classList.toggle('off', s.k === 'offline' || s.k === 'full' || s.k === 'wait');
      ent.classList.toggle('dbg', Debug.on);
      if (UI.hintId === 'mtOpen') ent.classList.add('new');   // 第一次：外框亮 5 次（美術規範 29-7）；點開入口就拿掉
      put(ent.firstChild, n);
      ent.querySelector('button').setAttribute('aria-label', T().entry.name + ' ' + n);
    }
    if (buf) {
      const seg = segs();
      buf.classList.toggle('dbg', Debug.on);
      buf.classList.toggle('side', Scene.boardAtCorner());   // 彩池看板佔著左上角：改放右邊、入口下面，不蓋住看板
      if (seg.length) put(buf, `<b>${fill(T().buff.rate, { n: pct(seg[0].s) })}</b><i>${clock(MainTable.segLeft(seg))}</i>${hours(seg[0].left)}`);
    }
  }
  // 點入口（和面板裡的按鈕）：能開就開，不能就說為什麼
  function tap() {
    if (!shown() || UI.modalOpen()) return;
    const s = MtGame.status(), W = T().entryTap;
    UI.seeHint('mtOpen');
    if (ent) ent.classList.remove('new');
    if (s.k === 'offline') UI.toast(W.offline, 'wrap');
    else if (s.k === 'full') UI.toast(fill(W.full, { 時間: rough(MainTable.segLeft(MtGame.S.seg)) }), 'wrap');
    else if (s.k === 'wait') UI.toast(fill(W.wait, { 時間: dur(s.ms / 1000) }), 'wrap');
    else if (s.k === 'ready' && !MtGame.deal()) UI.toast(T().saveFail);
    else if (!MainTableUI.open(MtGame.host) && MtGame.opened() && !UI.modalOpen()) MtGame.markBad();   // 開打過卻打不開：作廢，把場次還給玩家（下面 say）
  }

  // ---- 加成面板 ----
  function sheetHtml() {
    const P = T().panel, seg = segs(), s = MtGame.status(), free = CONFIG_MAINTABLE.segMax - seg.length;
    if (!seg.length) return '';
    const go = { ready: [P.go, { n: s.n }], resume: [P.goResume], wait: [P.goWait, { 時間: s.ms ? dur(s.ms / 1000) : '' }], full: [P.goFull], offline: [P.goOffline] }[s.k], can = s.k === 'ready' || s.k === 'resume';
    return `<div class="grab"></div><div class="mt-bp"><div class="sheet-head"><h2>${P.title}</h2><button class="x px" data-act="close" aria-label="關閉">×</button></div>
      <div class="now px num"><b>${fill(P.now, { n: pct(seg[0].s) })}</b><span>${fill(P.left, { 時間: dur(seg[0].left) })}</span>${hours(seg[0].left, true)}<small class="mt-sp">${P.scope}</small></div>
      ${seg.slice(1).map(x => `<div class="mt-q num"><em>${P.nextTag}</em>${fill(P.next, { 星: x.s, n: pct(x.s) })}<s>${dur(x.left)}</s></div>`).join('')}
      ${MtGame.on() ? `<div class="mt-q no">${free > 0 ? fill(P.free, { n: free }) : P.full}</div>` : ''}
      <p class="ps">${P.note}</p>${MtGame.on() ? `<button class="btn ${can ? 'btn-gold' : 'btn-off'} px num" data-act="mtGo" aria-disabled="${!can}">${fill(go[0], go[1])}</button>` : ''}</div>`;
  }
  const onAct = act => { if (act !== 'mtGo') return false; tap(); return true; };

  // ---- 回到店裡的小提示：別的視窗、別的小提示都過了才說，一次一則 ----
  function say(dtMs) {
    if (UI.modalOpen() || !document.getElementById('toast').classList.contains('hidden') || (typeof P8UI !== 'undefined' && P8UI.busy) || (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending))) return;
    const B = T().back, a = MtGame.takeAfter();
    if (a) {
      const t = !a.rate ? B.none : a.seg > 1 ? fill(B.queue, { n: a.seg }) : fill(B.on, { n: pct(a.star) });
      UI.toast(a.n > 0 ? t + (t.endsWith('！') ? '' : '，') + fill(B.more, { n: a.n }) : t);
      return;
    }
    if (!MtGame.online()) return;                        // 比對完、離開那段結算好了才說
    if (!MtGame.on()) {                                  // 收攤：剩下的場次換成小費（沒東西要結清就什麼都不做）
      badWait -= dtMs;
      if (badWait > 0 || !MtGame.S) return;
      const r = MtGame.closeUp();
      if (r && r.tip) UI.toast(fill(T().closed, { 錢: Fmt.num(r.tip) }), 'wrap');
      if (!r) badWait = 5000;                            // 沒存成、或早就結清了：不用每幀都試
      return;
    }
    if (MtGame.S && MtGame.S.cur && MtGame.S.cur.bad) {
      badWait -= dtMs;
      if (badWait > 0) return;
      const r = MtGame.settleBad();
      if (r) UI.toast(r.tip ? fill(T().voidTip, { 錢: Fmt.num(r.tip) }) : T().voidBack, 'wrap');
      else badWait = 5000;                                // 沒存成：5 秒後再試
      return;
    }
    if (MtGame.takeSwap()) UI.toast(T().swapped);
  }

  function frame(dtMs) {
    if (!MtGame.on() && !MtGame.S) { if (ent || buf) sync(); return; }   // 總開關關著、存檔裡也沒有：什麼都不做
    MtGame.tick();
    acc += dtMs || 0;
    if (sync() || acc >= 200) { acc = 0; draw(); }
    if (shown() || (!MtGame.on() && !visiting())) say(dtMs || 0);
  }
  // 「歡迎回來」那一行：r.mt＝{ gain 真的多算的錢, stars 用到的星數 }
  function offlineLine(r) {
    if (!r.mt || !(r.mt.gain >= 1)) return '';
    return `<div data-k="mt"><span>${T().offline.name} ${r.mt.stars.slice().sort((a, b) => a - b).map(s => fill(T().offline.star, { n: s })).join('、')}</span><span class="gold">${fill(T().offline.gain, { 錢: Fmt.num(r.mt.gain) })}</span></div>`;
  }
  return { get bufOn() { return !!buf; },   // 左上角小條看得到嗎（「來客效果」「簡餐廚房」的牌子要讓開，js/scene.js）
    KINDS, frame, tap, sheetHtml, onAct, offlineLine, draw: () => { sync(); draw(); },
    guide: () => (shown() ? MtGame.guide() : '') };   // 該出哪一則提示（js/ui.js 的提示清單）
})();
