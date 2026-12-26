// 店貓頁、俱樂部分頁「店貓」那一列（企劃 18 第 152-1、157-2 節；美術規範 26-4 最後一條：測試期間只有一隻，沒有頁籤）
// 規則（改名、上班／休息、誰在上班）都在 js/cat.js；改名視窗用 P9UI.openRename（和荷官、店員同一個）
// 文字在 CONFIG_CATS.text。名字一律跳脫後才放進 HTML
const CatUI = (() => {
  const T = () => CONFIG_CATS.text;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? '' : o[k]));
  const has = () => typeof Cat !== 'undefined' && Cat.on() && Cat.roster().length > 0;

  // ---- 小圖：上班中（門牌）、休息中（枕頭＋Z），10×9＋1 格外框（美術規範 26-6）----
  const ICON = {
    work: [['....bb....', '....bb....', 'gggggggggg', 'gwwwwwwwwg', 'gwpwwwwpwg', 'gwwwppwwwg', 'gwwppppwwg', 'gwwppppwwg', 'gggggggggg'], { b: '#B39270', g: '#2E9A62', w: '#FFF1D6', p: '#7A4A28' }],
    rest: [['......zzzz', '........z.', '.......z..', '......zzzz', '..........', '.cccccccc.', 'cdddddddde', 'ceeeeeeeee', '.eeeeeeee.'], { z: '#8FB4FF', c: '#C86A8A', d: '#E89AB0', e: '#8A3A5A' }],
  };
  function paintIcon(cv, name) {
    const [rows, pal] = ICON[name], c = cv.getContext('2d'), f = (a, b) => !!(rows[b] && rows[b][a] && rows[b][a] !== '.');
    c.clearRect(0, 0, cv.width, cv.height);
    for (let b = -1; b <= rows.length; b++) for (let a = -1; a <= rows[0].length; a++) {
      const v = f(a, b);
      if (!v && !(f(a - 1, b) || f(a + 1, b) || f(a, b - 1) || f(a, b + 1))) continue;
      c.fillStyle = v ? pal[rows[b][a]] : '#160D08'; c.fillRect(a + 1, b + 1, 1, 1);
    }
  }
  const iconHtml = name => `<canvas data-ctic="${name}" width="12" height="11" style="width:24px;height:22px"></canvas>`;
  // 頭像：特寫靠上、裁掉下面，只看頭和胸（28×28 格；店貓頁放 2 倍＝56×56，俱樂部分頁放 1 倍）
  const picHtml = (id, px) => `<canvas data-ctpic="${id}" width="28" height="28" style="width:${px}px;height:${px}px;image-rendering:pixelated"></canvas>`;
  function paint(root) {
    if (!root) return;
    root.querySelectorAll('canvas[data-ctic]').forEach(cv => paintIcon(cv, cv.dataset.ctic));
    root.querySelectorAll('canvas[data-ctpic]').forEach(cv => {
      const s = CatPx.sprite(cv.dataset.ctpic, 'big'), c = cv.getContext('2d');
      c.clearRect(0, 0, 28, 28); c.drawImage(s, Math.round((28 - s.width) / 2), 1);
    });
  }

  // ---- 俱樂部分頁那一列（還沒收編＝''，那時由 ui.js 顯示「去找牠」）----
  function clubRow() {
    if (!has()) return '';
    const L = Cat.roster();
    const ef = L.map(x => esc(x.name) + '・' + (x.work ? T().working : T().resting)).join('、');
    return `<button class="up px p4row" data-act="catPage"><div class="ic px">${picHtml(L[0].id, 28)}</div>
      <div class="up-mid"><div class="nm">店貓</div><div class="ef">${ef}</div></div><span class="go">›</span></button>`;
  }

  // ---- 店貓頁 ----
  function rowHtml(x) {
    return `<div class="ct-row px${x.work ? '' : ' off'}" data-cat="${x.id}">
        <div class="ct-r1"><div class="ct-pic">${picHtml(x.id, 56)}</div>
          <div class="ct-n">${esc(x.name)}<small>${iconHtml(x.work ? 'work' : 'rest')}${esc(x.breed)}・${x.work ? T().working : T().resting}</small></div></div>
        <div class="ct-r2"><button class="btn btn-ghost px" data-act="catRename" data-v="${x.id}">${T().rename}</button>
          <button class="btn px ${x.work ? 'btn-ghost' : 'btn-felt'}" data-act="${x.work ? 'catRest' : 'catWork'}" data-v="${x.id}">${x.work ? T().toRest : T().toWork}</button></div>
      </div>`;
  }
  function html() {
    const L = has() ? Cat.roster() : [];
    return `<div class="page-head"><div class="ph-row"><button class="back px" data-act="catBack" aria-label="返回">‹</button><div><h2>店貓</h2></div></div></div>
      <div class="ct-body">${L.map(rowHtml).join('')}<div class="ct-note">${L.length ? (L.some(x => x.work) ? T().workNote : T().restNote) : T().empty}</div></div>`;
  }
  let last = '';
  // 內容變了才重畫（ui.js 每 0.2 秒叫一次，按鈕不能一直被換掉）
  function render(sh, force) {
    const h = html();
    if (!force && h === last && sh.querySelector('.ct-body')) return;
    last = h; sh.innerHTML = h; paint(sh);
  }

  function onAct(act, b) {
    if (act === 'catPage') { UI.openSheetKind('cat'); return true; }
    if (act === 'catBack') { UI.openSheetKind('club'); return true; }
    if (act === 'catRename') { if (has()) P9UI.openRename({ cat: b.dataset.v }); return true; }
    if (act === 'catWork' || act === 'catRest') {
      const id = b.dataset.v, work = act === 'catWork';
      if (Cat.setWork(id, work)) UI.toast(fill(work ? T().wentWork : T().wentRest, { name: Cat.nickOf(id) }));
      UI.refreshSheet();
      return true;
    }
    return false;
  }

  return { clubRow, render, paint, onAct };
})();
