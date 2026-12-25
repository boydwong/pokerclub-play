// ===== 聖誕氣氛（純裝飾：飄雪、HUD 彩燈、金幣聖誕帽、地圖角落小聖誕樹）=====
// 只在 CONFIG_XMAS 設定的日期出現（玩家本機時間）。不碰數值、存檔、遊戲流程；全部 pointer-events:none 不擋點擊。
// 測試用：網址加 ?xmas=1 強制打開、?xmas=0 強制關閉。
(function () {
  const C = (typeof CONFIG_XMAS !== 'undefined') ? CONFIG_XMAS : { on: true, from: [12, 20], to: [12, 31], flakes: 26 };
  const q = (location.search.match(/[?&]xmas=(\d)/) || [])[1];
  function inRange() {
    const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate();
    const a = C.from[0] * 100 + C.from[1], b = C.to[0] * 100 + C.to[1];
    return a <= b ? (md >= a && md <= b) : (md >= a || md <= b); // 支援跨年（例如 12/20～1/1）
  }
  if (q === '0') return;
  if (q !== '1' && !(C.on && inRange())) return;

  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- 樣式（注入一小段，不改 style.css）----
  const css = `
.xm-snow{position:absolute;inset:0;z-index:4;pointer-events:none;image-rendering:pixelated}
.xm-lights{position:absolute;left:0;right:0;top:-3px;height:15px;pointer-events:none;z-index:5;overflow:hidden}
.xm-lights svg{display:block}
.xm-lights .b{animation:xmBlink 1.6s steps(1) infinite}
.xm-lights .b2{animation-delay:-.8s}
@keyframes xmBlink{0%{opacity:1}50%{opacity:.55}}
.xm-hat{position:absolute;left:-2px;top:-11px;width:30px;height:22px;pointer-events:none;image-rendering:pixelated;z-index:2;transform:rotate(-14deg)}
.xm-tree{position:absolute;left:6px;bottom:calc(var(--nav-h) + var(--safe-b) + 6px);width:44px;height:56px;z-index:4;pointer-events:none;image-rendering:pixelated}
.xm-tree .st{animation:xmBlink 1.2s steps(1) infinite}
.xm-mlights{position:absolute;left:8px;right:8px;top:7px;height:24px;overflow:hidden;pointer-events:none}
.xm-mlights .b{animation:xmBlink 1.6s steps(1) infinite}
.xm-mlights .b2{animation-delay:-.8s}
.modal.xm-news .ribbon{margin-top:32px;background:#D9483A;box-shadow:inset 0 3px 0 #F07A6A,inset 0 -4px 0 #6E1818;color:#FFF1D6;gap:10px}
.xm-flake{width:15px;height:15px;flex:none}
.xm-mtree{position:absolute;top:30px;width:28px;height:41px;pointer-events:none}
.xm-mtree.l{left:12px}.xm-mtree.r{right:12px}
.xm-mtree .st{animation:xmBlink 1.2s steps(1) infinite}
@media (prefers-reduced-motion: reduce){.xm-lights .b,.xm-tree .st,.xm-mlights .b,.xm-mtree .st{animation:none}}
`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // 小工具：把字元點陣畫成 SVG 方塊（每格 1 單位，像素風）
  function pxSvg(rows, pal, w, h, cls) {
    let r = '';
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = row[x]; if (pal[c]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"${c === '*' ? ' class="st"' : ''}/>`; } });
    return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${r}</svg>`;
  }

  // 一串彩燈（色票：籌碼紅黃綠藍）；每顆燈 28px 寬，像素放大 2 倍不變形
  function lightsSvg(widthPx, k) {
    k = k || 2;
    const cols = ['#E04A3A', '#FFC23D', '#4CAF50', '#3D7BE0'];
    const U = 14, n = Math.ceil(widthPx / (U * k)) + 1;
    let s = '<path d="M0 1 ';
    for (let i = 1; i <= n; i++) s += `Q${i * U - U / 2} 6 ${i * U} 1 `;
    s += '" fill="none" stroke="#160D08" stroke-width="1"/>';
    for (let i = 0; i < n; i++) {
      const x = i * U + U / 2, c = cols[i % 4];
      s += `<g class="b${i % 2 ? ' b2' : ''}"><rect x="${x - 1}" y="3" width="2" height="2" fill="#55331C"/><rect x="${x - 3}" y="5" width="6" height="7" fill="#160D08"/><rect x="${x - 2}" y="5" width="4" height="6" fill="${c}"/><rect x="${x - 1}" y="6" width="1" height="2" fill="#FFF1D6"/></g>`;
    }
    return `<svg width="${n * U * k}" height="${12 * k}" viewBox="0 0 ${n * U} 12" shape-rendering="crispEdges">${s}</svg>`;
  }
  const TREE = [
    '.....*.....',
    '....o*o....',
    '....oGo....',
    '...oGGgo...',
    '...oGRGo...',
    '..oGGGGgo..',
    '..ogGGYGo..',
    '...oGGGo...',
    '..oGBGGgo..',
    '.oGGGGGRGo.',
    '.ogGYGGGGo.',
    'oGGGGGGBGgo',
    'ooooGGGoooo',
    '....oTo....',
    '...oTTTo...',
    '...ooooo...',
  ];
  const TREE_PAL = { o: '#160D08', G: '#2E9A62', g: '#0E3D26', '*': '#FFD77A', R: '#E04A3A', Y: '#FFC23D', B: '#3D7BE0', T: '#7A4A28' };
  const FLAKE = ['..w..', 'w.w.w', '.www.', 'w.w.w', '..w..'];

  // 更新公告彈窗：開出來時（#modal 裡有「知道了」newsOk 鈕）加上彩燈、兩棵小樹、雪花標題
  function decorateNews(modal) {
    if (!modal.querySelector('[data-act="newsOk"]')) { modal.classList.remove('xm-news'); return; }
    if (modal.querySelector('.xm-mlights')) return;
    modal.classList.add('xm-news');
    const L = document.createElement('div'); L.className = 'xm-mlights'; L.innerHTML = lightsSvg(360);
    modal.insertBefore(L, modal.firstChild);
    ['l', 'r'].forEach(side => {
      const d = document.createElement('div');
      d.innerHTML = pxSvg(TREE, TREE_PAL, 11, 16, 'xm-mtree ' + side);
      modal.insertBefore(d.firstChild, modal.firstChild);
    });
    const rb = modal.querySelector('.ribbon');
    if (rb) {
      const f = pxSvg(FLAKE, { w: '#FFF1D6' }, 5, 5, 'xm-flake');
      rb.insertAdjacentHTML('afterbegin', f); rb.insertAdjacentHTML('beforeend', f);
    }
  }

  function mount() {
    const app = document.getElementById('app'); if (!app) return;

    // ---- 1) 地圖最上緣一串小彩燈（縮小成約 15px 高、貼在地圖頂邊，避開下方招牌店名；色票：籌碼紅藍金綠）----
    const hud = app.querySelector('.hud');
    if (hud) {
      const cols = ['#E04A3A', '#FFC23D', '#4CAF50', '#3D7BE0'];
      const L = document.createElement('div'); L.className = 'xm-lights';
      const build = () => { L.innerHTML = lightsSvg(hud.clientWidth || 400, 1.2); };
      build(); (document.getElementById("map") || hud).appendChild(L); window.addEventListener('resize', build);
    }

    // ---- 2) 金幣圖示戴聖誕帽 ----
    const pill = app.querySelector('.coin-pill');
    if (pill) {
      // .px 有 clip-path 會切掉凸出去的帽子，所以帽子放在 HUD 上、對齊金幣位置
      const hat = document.createElement('div');
      hat.innerHTML = pxSvg([
        '.........ww',
        '.......oRww',
        '.....oRRRo.',
        '....oRRRRo.',
        '...oRRRRRo.',
        '..oRRrRRRo.',
        '.wwwwwwwww.',
        '.wwwwwwwww.',
      ], { o: '#160D08', R: '#D9483A', r: '#B5452E', w: '#FFF1D6' }, 11, 8, 'xm-hat');
      const svg = hat.firstChild;
      const place = () => {
        const a = pill.getBoundingClientRect(), h = hud.getBoundingClientRect();
        svg.style.left = (a.left - h.left - 4) + 'px'; svg.style.top = (a.top - h.top - 12) + 'px';
      };
      hud.appendChild(svg); place(); window.addEventListener('resize', place);
    }

    // ---- 3) 地圖左下角小聖誕樹（底部選單上方，小小一棵不擋桌子）----
    const tree = document.createElement('div');
    tree.innerHTML = pxSvg(TREE, TREE_PAL, 11, 16, 'xm-tree');
    app.appendChild(tree.firstChild);

    // ---- 3b) 更新公告彈窗加聖誕裝飾（只看 #modal 內容有沒有換成公告，不改 changelog/ui 程式）----
    const modal = document.getElementById('modal');
    if (modal && window.MutationObserver) {
      new MutationObserver(() => decorateNews(modal)).observe(modal, { childList: true });
      decorateNews(modal);
    }

    // ---- 4) 飄雪（一張 canvas、少量方塊雪片、約 30fps、切到背景就停）----
    const map = document.getElementById('map');
    if (!map) return;
    const cv = document.createElement('canvas'); cv.className = 'xm-snow';
    map.appendChild(cv);
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, flakes = [];
    const N = reduce ? Math.min(10, C.flakes) : C.flakes;
    function size() {
      W = cv.width = Math.max(1, Math.round(map.clientWidth / 2)); // 半解析度，雪片更像像素
      H = cv.height = Math.max(1, Math.round(map.clientHeight / 2));
      cv.style.width = map.clientWidth + 'px'; cv.style.height = map.clientHeight + 'px';
    }
    function mk(top) { return { x: Math.random() * W, y: top ? -4 : Math.random() * H, s: Math.random() < .3 ? 2 : 1, v: .25 + Math.random() * .35, p: Math.random() * 6.28 }; }
    size(); for (let i = 0; i < N; i++) flakes.push(mk(false));
    window.addEventListener('resize', size);
    let last = 0;
    function draw(t) {
      requestAnimationFrame(draw);
      if (document.hidden || t - last < 33) return; last = t;
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        if (!reduce) { f.y += f.v * f.s; f.p += .03; }
        const x = Math.round(f.x + Math.sin(f.p) * 3), y = Math.round(f.y);
        ctx.fillStyle = 'rgba(22,13,8,.35)'; ctx.fillRect(x + 1, y + 1, f.s, f.s);
        ctx.fillStyle = 'rgba(255,241,214,.85)'; ctx.fillRect(x, y, f.s, f.s);
        if (f.y > H + 2) Object.assign(f, mk(true));
      }
    }
    requestAnimationFrame(draw);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
