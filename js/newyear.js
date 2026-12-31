// ===== 2027 新年煙花公告（老闆 2027-01-01）=====
// 畫法和文字照設計稿原樣移植（claude 頁面「撲克俱樂部新年公告」）：像素夜空放煙花、屋頂上的店員客人店貓、金色「2027 年快樂」大字、木色金框祝福卡。
// 點夜空放一發煙花、按「新年快樂！」放一波；右上角「關閉」收掉。系統設定「減少動態效果」時只畫一張不動的畫面；切到背景、太久沒碰停住時停畫。
// 什麼時候跳：CONFIG_NEWYEAR（js/config.js）開著、還沒過 until（台灣時間）、這台裝置還沒關過，
//   而且畫面閒著（UI.calm：沒有開場載入、更新公告、歡迎回來、提示、面板、事件卡、彩池、主桌、參觀…），新玩家教學那段也先等。
// 看過沒有只記在 localStorage（Seen），不碰存檔。開著時 UI.modalOpen() 算 true，其他會自己跳的視窗都排在它後面。
const NewYear = (() => {
  const KEY = 'pokerclub_newyear_seen';
  const cfg = () => (typeof CONFIG_NEWYEAR !== 'undefined' && CONFIG_NEWYEAR) ? CONFIG_NEWYEAR : { enabled: false };
  // 台灣今天的日期（YYYY-MM-DD）；有伺服器時間就用伺服器時間
  function twToday() {
    let t = null;
    try { if (typeof Cloud !== 'undefined' && Cloud.serverEstimate) t = Cloud.serverEstimate(); } catch (e) { t = null; }
    if (typeof t !== 'number' || !isFinite(t)) t = Date.now();
    return new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }
  // 現在還在公告期間（開關開著、沒過期）
  const active = () => { const C = cfg(); return !!C.enabled && !!C.until && twToday() <= C.until; };
  const seen = () => { const C = cfg(); return typeof Seen !== 'undefined' && Seen.get(KEY) === String(C.id || 'ny'); };
  // 新手教學那段：提示開著，或剛開始玩（前 newbieMin 分鐘、桌子還很少）
  function newbie() {
    if (typeof UI !== 'undefined' && UI.hintId) return true;
    const s = typeof Game !== 'undefined' ? Game.S : null;
    if (!s) return true;
    return (s.playSec || 0) < (cfg().newbieMin || 0) * 60 && (s.tables || []).length < 3;
  }

  let cur = null;   // 開著的那一份：{ el, stop, pause, resume }

  // ---- 樣式：全部掛在 .nyo 底下，不影響遊戲其他畫面（顏色照遊戲 css/style.css 的 :root）----
  const CSS = `
.nyo{position:fixed;left:0;top:0;right:0;bottom:0;z-index:60;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;
--panel:#2E1B10;--panel-2:#3C2414;--panel-3:#55331C;--outline:#160D08;--brass:#D9A441;--brass-light:#FFD77A;
--gold:#FFC23D;--gold-dark:#D98A1E;--gold-shadow:#8A4E12;--cream:#FFF1D6;--cream-2:#E8CFA6;--muted:#B39270;
background:#2A1712;color:var(--cream);font:16px/1.6 "PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",system-ui,sans-serif;user-select:none;-webkit-user-select:none}
.nyo,.nyo *{box-sizing:border-box;min-width:0}
.nyo .ny-main{position:relative;min-height:100%;display:flex;flex-direction:column;align-items:center;overflow:hidden;overflow:clip}
.nyo canvas{position:absolute;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges;image-rendering:pixelated}
.nyo .ny-sky{cursor:pointer;touch-action:manipulation}
.nyo .ny-gap{flex:1 0 auto;min-height:350px;width:100%;pointer-events:none}
.nyo h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:0}
.nyo .ny-card{position:relative;width:min(358px,100% - 24px);margin:0 0 calc(20px + var(--safe-b,0px));padding:30px 24px 18px;background:var(--panel);text-align:center;
box-shadow:inset 0 0 0 3px var(--brass),inset 0 0 0 6px var(--outline),inset 0 0 0 8px var(--panel-3);
clip-path:polygon(0 8px,4px 8px,4px 4px,8px 4px,8px 0,calc(100% - 8px) 0,calc(100% - 8px) 4px,calc(100% - 4px) 4px,calc(100% - 4px) 8px,100% 8px,100% calc(100% - 8px),calc(100% - 4px) calc(100% - 8px),calc(100% - 4px) calc(100% - 4px),calc(100% - 8px) calc(100% - 4px),calc(100% - 8px) 100%,8px 100%,8px calc(100% - 4px),4px calc(100% - 4px),4px calc(100% - 8px),0 calc(100% - 8px))}
.nyo .ny-rb{position:relative;z-index:1;width:220px;height:40px;margin:0 0 -20px;background:#B5452E;box-shadow:inset 0 3px 0 #E0705A,inset 0 -4px 0 #5E1C1C,0 0 0 3px var(--outline);
display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:900;letter-spacing:1px}
.nyo p{margin:0;padding:0;text-wrap:pretty}
.nyo p+p{margin-top:10px}
.nyo i{font-style:normal;display:inline-block}
.nyo .wish{color:var(--brass-light);font-size:19px;line-height:1.55;font-weight:900}
.nyo .wish span{display:block}
.nyo .sign{color:var(--cream-2);font-size:14px}
.nyo .ny-go{width:100%;min-height:52px;margin-top:12px;border:0;border-bottom:4px solid var(--gold-shadow);background:var(--gold);color:var(--outline);
box-shadow:inset 0 3px 0 #FFE08A,inset 0 -3px 0 var(--gold-dark);font-family:inherit;font-size:18px;font-weight:900;line-height:1;cursor:pointer;touch-action:manipulation}
.nyo .ny-go:active{transform:translateY(2px)}
.nyo .ny-go:focus-visible{outline:3px solid var(--cream);outline-offset:-8px}
.nyo .ny-x{position:fixed;z-index:2;top:calc(10px + var(--safe-t,0px));right:calc(10px + env(safe-area-inset-right,0px));min-width:76px;min-height:44px;padding:0 14px;border:0;
background:var(--panel);color:var(--cream);box-shadow:inset 0 0 0 3px var(--brass),inset 0 0 0 5px var(--outline);font-family:inherit;font-size:16px;font-weight:900;line-height:1;cursor:pointer;touch-action:manipulation;
clip-path:polygon(0 4px,4px 4px,4px 0,calc(100% - 4px) 0,calc(100% - 4px) 4px,100% 4px,100% calc(100% - 4px),calc(100% - 4px) calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,4px calc(100% - 4px),0 calc(100% - 4px))}
.nyo .ny-x:active{transform:translateY(2px)}
.nyo .ny-x:focus-visible{outline:3px solid var(--cream);outline-offset:-8px}
`;
  let styled = false;
  function addStyle() {
    if (styled) return;
    const st = document.createElement('style'); st.id = 'nyStyle'; st.textContent = CSS; document.head.appendChild(st);
    styled = true;
  }

  // 卡片文字（設計稿原文）
  const HTML = `
<main class="ny-main">
  <canvas class="ny-wall" aria-hidden="true"></canvas>
  <canvas class="ny-sky" aria-hidden="true"></canvas>
  <h1>2027 年快樂</h1>
  <div class="ny-gap"></div>
  <div class="ny-rb">新年公告</div>
  <section class="ny-card">
    <p><i>謝謝每位老闆，</i><i>把俱樂部經營得這麼熱鬧。</i><i>每一個亮著燈的深夜，</i><i>都有你的功勞。</i></p>
    <p>新的一年，祝你</p>
    <p class="wish" style="margin-top:2px"><span>手氣順，心情更順</span><span>桌桌客滿，夜夜好牌</span><span>家人平安，朋友常在</span></p>
    <p>煙花會放完，店裡的燈一直亮著。<br>2027，我們牌桌上見！</p>
    <p class="sign">撲克俱樂部全體夥伴 敬上</p>
    <button class="ny-go" type="button">新年快樂！</button>
  </section>
</main>
<button class="ny-x" type="button" aria-label="關閉新年公告">關閉 ✕</button>`;

  // ================= 煙花畫面（設計稿的程式，只改成「找這個覆蓋層裡的元素」、關掉時全部拆乾淨）=================
  function run(root) {
// ===== 大字（一列一組 [起點,長度,…]，單位是一個像素格）=====
const HERO = {"a":{"w":131,"h":44,"r":[[46,5],[8,12,43,12,76,12,102,28],[5,17,41,15,73,17,102,29],[4,19,40,18,72,19,102,29],[3,21,39,20,71,21,102,29],[1,24,38,21,69,24,102,29],[0,26,38,22,68,26,102,29],[1,25,37,24,69,25,102,28],[2,9,14,13,36,11,51,10,70,9,82,13,102,27],[3,6,16,11,36,10,52,10,71,6,84,11,102,27],[4,3,17,10,36,9,52,10,72,3,85,10,119,9],[5,1,18,9,35,10,53,9,73,1,86,9,118,9],[18,9,35,9,53,9,86,9,118,9],[18,9,35,9,53,10,86,9,117,9],[18,9,35,9,54,9,86,9,117,8],[18,9,34,10,54,9,86,9,116,9],[18,9,34,10,54,9,86,9,115,9],[17,10,34,10,54,9,85,10,115,9],[17,10,34,10,54,9,85,10,114,9],[16,10,34,10,54,9,84,10,114,9],[16,10,34,10,54,9,84,10,113,9],[15,10,34,10,54,9,83,10,113,9],[15,10,34,10,54,9,83,10,113,9],[14,10,34,10,54,9,82,10,112,9],[13,11,34,10,54,9,81,11,112,9],[12,11,34,10,54,9,80,11,112,9],[11,11,34,10,54,9,79,11,111,10],[10,12,34,10,54,9,78,12,111,9],[10,11,34,10,54,9,78,11,111,9],[9,11,35,9,54,9,77,11,111,9],[8,11,35,9,53,10,76,11,110,10],[7,11,35,9,53,9,75,11,110,10],[6,11,35,10,53,9,74,11,110,10],[4,13,36,9,52,10,72,13,110,10],[3,13,22,7,36,10,52,9,71,13,90,7,110,10],[2,28,37,10,51,10,70,28,110,9],[1,29,37,23,69,29,110,9],[1,29,38,22,69,29,109,10],[0,30,38,21,68,30,109,10],[0,30,39,19,68,30,109,10],[0,30,40,17,68,30,109,10],[0,30,41,15,68,30,109,10],[0,30,43,11,68,30,109,10],[46,5]]},"b":{"w":119,"h":36,"r":[[],[8,3,46,4,61,5,99,4,111,1],[7,5,46,4,61,5,88,4,99,4,110,4],[7,5,46,4,61,5,88,4,99,3,110,4],[6,5,46,4,61,5,88,3,96,10,110,3],[6,26,46,4,61,5,87,4,96,10,109,4],[5,27,46,4,55,18,87,3,92,2,96,10,109,3,114,2],[5,27,46,7,55,19,86,3,91,4,96,4,102,4,108,4,114,4],[4,28,43,2,46,7,55,19,85,4,91,4,96,3,102,4,107,4,113,4],[3,6,17,5,43,11,55,19,84,10,96,4,102,15],[3,5,17,4,43,11,61,5,69,5,85,8,96,10,107,9],[2,5,17,4,43,12,61,5,69,5,85,8,96,10,107,8],[1,6,17,4,42,8,51,4,61,5,69,5,88,4,96,10,111,4],[1,5,17,5,42,8,52,3,61,5,69,5,87,4,92,2,96,3,102,4,110,7],[2,3,6,25,42,3,46,4,52,2,61,5,69,5,87,3,92,3,96,3,102,4,109,4,114,3],[3,1,6,25,42,3,46,4,61,5,69,5,86,4,92,3,96,10,108,4,114,3],[6,25,42,3,46,4,61,5,69,5,84,11,96,10,107,10],[6,25,41,4,46,4,53,23,85,21,107,11],[6,4,17,4,43,1,46,4,53,23,85,5,92,4,107,11],[6,4,17,4,46,4,53,23,93,1,99,4,108,1,115,3],[6,4,17,4,46,4,53,23,99,4],[6,4,17,4,46,4,60,5,68,1,84,34],[6,4,17,4,46,4,60,5,67,2,84,34],[0,34,46,4,60,4,66,4,84,34],[0,34,46,4,60,4,66,5,84,34],[0,34,46,4,59,5,66,5,99,4],[0,34,46,4,58,5,67,5,93,2,99,4,107,3],[1,33,46,4,58,5,68,5,92,5,99,4,106,5],[17,4,46,4,57,5,68,5,90,6,99,4,106,7],[17,4,46,4,56,6,69,5,88,7,99,4,107,8],[17,4,46,4,54,7,70,5,85,9,99,4,109,7],[17,4,46,4,53,7,70,5,84,9,99,4,110,7],[17,4,46,4,52,7,71,5,85,6,99,4,112,5],[17,4,46,4,53,5,71,4,85,4,99,4,113,3],[17,4,46,4,54,2,72,2,99,4],[]]}};

// ===== 角色：12×16，跟遊戲同一種畫法，外框自動補 =====
const O = '#160D08';
const HEAD = ['..hhhhhhhh..','.hhhhhhhhhh.','.hhhhhhhhhh.','.hhsssssshh.','.hssssssssh.','.hsessssesh.','.hsessssesh.','.ssbssssbss.','..ssssssss..'];
const BODY = ['..cccccccc..','.cccccccccc.','.cccccccccc.','.cccccccccc.','..cccccccc..','..pppppppp..','..pp....pp..'];
const VEST = ['..vwwrrwwv..','.vvvwwwwvvv.','.vvvvwwvvvv.','.vvvvvvvvvv.','..vvvvvvvv..','..vvvvvvvv..','..vv....vv..'];
const CAT = ['..............','..oo......oo..','.oaao....oaao.','.oapaooooapao.','.oaaadaadaaao.','oaaaadaadaaaao','oaaaaaaaaaaaao','oaaoaaaaaaoaao','oaaoaaaaaaoaao','oaaaawppwaaaao','odaawwwwwwaado','.oaaawwwwaaao.','..oawwwwwwao..','..oawwwwwwao..','..oaawwwwaao..','..oaaaaaaaao..'];
const CATP = {o:O,a:'#F0A050',d:'#C87430',w:'#FFF1D6',p:'#E88A8A'};
const CREW = [
  {h:'#6B3A1E',s:'#FFD3A8',c:'#3D7BE0',up:1},
  {h:'#A0A0A8',s:'#F0B080',c:'#4CAF50',hat:'#E04A3A'},
  {h:'#4A2A18',s:'#FFD3A8',staff:1,glasses:1,tail:1,up:1},
  {h:'#141018',s:'#D48C5A',c:'#9B59D0',hat:'#2FB5A8',up:1},
  {cat:1},
  {h:'#F5EBD8',s:'#F0B080',c:'#F5EBD8',chef:1},
  {h:'#A8402A',s:'#FFD3A8',c:'#E86AA0',tail:1,up:1},
  {h:'#2A1A12',s:'#9C5E38',c:'#F2C14E',hat:'#FFC23D'},
  {h:'#E0B050',s:'#FFD3A8',c:'#2FB5A8',up:1},
];
const COL = { // 每種煙花：亮、主色、暗
  gold:['#FFF6C8','#FFC23D','#8A4E12'], red:['#FFE0D0','#FF6A50','#7A2626'], green:['#ECFFD8','#7EE07A','#1E7A4C'],
  blue:['#E4FBFF','#5CC8F0','#24508C'], violet:['#F8E8FF','#C98BF5','#55307C'], pink:['#FFEAF4','#FF94C0','#7C2C58'] };
const BULB = ['#E04A3A','#FFC23D','#4CAF50','#3D7BE0'];

const $ = n => root.querySelector('.ny-' + n), sky = $('sky'), wall = $('wall'), g = sky.getContext('2d'), ny = $('main');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let S = 2, W = 0, H = 0, roof = 0, back, front, shots = [], cheer = 0;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rect = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const rnd = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// ----- 角色 -----
function sprite(m, arms) {
  const c = mk(18, 28), k = c.getContext('2d'), ox = 3, oy = 9, px = new Map();
  const set = (x, y, f) => px.set(x + ',' + y, f);
  if (m.cat) {
    CAT.forEach((r, y) => [...r].forEach((v, x) => v !== '.' && rect(k, x + 2, y + 9, 1, 1, CATP[v])));
    return c;
  }
  const P = {h:m.h, s:m.s, e:'#1E1210', b:'#F08A7A', c:m.c, p:'#2E3448', v:'#1E1A22', w:'#F5EBD8', r:'#D9483A'};
  if (m.tail) for (let y = 4; y < 9; y++) { set(11, y, m.h); if (y > 5) set(12, y, m.h); }
  [...HEAD, ...(m.staff ? VEST : BODY)].forEach((r, y) => [...r].forEach((v, x) => v !== '.' && set(x, y, P[v])));
  if (m.glasses) [2,4,7,9].forEach(x => set(x, 5, '#1E1210')), set(5, 5, '#1E1210'), set(6, 5, '#1E1210');
  if (m.tail) set(11, 3, '#FFC23D');
  if (m.chef) for (let y = -4; y < 2; y++) for (let x = (y < -1 ? 1 : 2); x < (y < -1 ? 11 : 10); x++) set(x, y, y === 1 ? '#D8C8AC' : '#FFF6E8');
  if (m.hat) for (let y = 0; y < 7; y++) for (let x = 6 - Math.ceil(y / 2) ; x < 6 + Math.ceil((y + 1) / 2); x++) set(x, y - 6, y === 0 ? '#FFF6C8' : (y % 3 === 2 ? '#FFF1D6' : m.hat));
  const sl = m.staff ? '#F5EBD8' : m.c;
  if (arms) for (const x of [-1, 12]) { set(x, 3, m.s); set(x, 4, m.s); for (let y = 5; y < 10; y++) set(x, y, sl); }
  else for (const x of [0, 11]) { set(x, 11, sl); set(x, 12, m.s); }
  for (const q of px.keys()) { const [x, y] = q.split(',').map(Number);
    for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) if (!px.has((x+a)+','+(y+b))) rect(k, x+a+ox, y+b+oy, 1, 1, O); }
  for (const [q, f] of px) { const [x, y] = q.split(',').map(Number); rect(k, x + ox, y + oy, 1, 1, f); }
  return c;
}
const crew = CREW.map(m => [sprite(m, 0), sprite(m, m.up)]);

// ----- 大字：厚度＋外框＋三段金色 -----
function word(m, tone) {
  const pad = 4, c = mk(m.w + pad * 2, m.h + pad * 2 + 4), k = c.getContext('2d');
  const run = (dx, dy, f) => { k.fillStyle = f; m.r.forEach((r, y) => { for (let i = 0; i < r.length; i += 2) k.fillRect(r[i] + pad + dx, y + pad + dy, r[i+1], 1); }); };
  for (let d = 0; d <= 4; d++) for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (Math.abs(x) + Math.abs(y) < 4) run(x, y + d, O);
  for (let d = 4; d > 0; d--) run(0, d, tone[3]);
  run(0, 0, tone[1]);
  const on = (x, y) => { const r = m.r[y]; if (!r) return false; for (let i = 0; i < r.length; i += 2) if (x >= r[i] && x < r[i] + r[i+1]) return true; return false; };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (on(x, y)) {
    const cut = m.h * .62 | 0;
    if (!on(x, y - 1)) rect(k, x + pad, y + pad, 1, 1, tone[0]);
    else if (y > cut || (y === cut && x % 2)) rect(k, x + pad, y + pad, 1, 1, tone[2]);
  }
  return c;
}
const w1 = word(HERO.a, ['#FFF6C8','#FFC23D','#F0A02C','#8A4E12']), w2 = word(HERO.b, ['#FFFFFF','#FFF1D6','#FBDDAE','#B5452E']);

// ----- 不動的背景：夜空、星星、遠方城市、屋頂 -----
function build() {
  back = mk(W, H); front = mk(W, H);
  let c = back.getContext('2d');
  const band = ['#0B0918','#110D22','#18112C','#221535','#30193A','#43203A','#5A2A36','#743A30'];
  const n = band.length, bh = roof / n;
  for (let i = 0; i < n; i++) {
    rect(c, 0, Math.round(i * bh), W, Math.ceil(bh) + 1, band[i]);
    if (i) for (let j = 0; j < 3; j++) for (let x = 0; x < W; x++) if ((x + j) % (2 + j) === 0) rect(c, x, Math.round(i * bh) - 1 - j * 2, 1, 1, band[i]);
  }
  for (let i = 0; i < W * roof / 260; i++) rect(c, rnd(i) * W | 0, rnd(i + 500) * roof * .7 | 0, 1, 1, i % 4 ? '#5B4E78' : '#D8CBE8');
  for (const [seed, col, lit, max, min] of [[3,'#24142A','#8A5A34',46,24],[40,'#170E1C','#E0A848',30,12]]) {
    for (let x = -4, i = seed; x < W; i++) {
      const w = 12 + rnd(i) * 16 | 0, h = min + rnd(i + 90) * (max - min) | 0, y = roof - h;
      rect(c, x, y, w, h, col); if (rnd(i + 7) > .6) rect(c, x + (w >> 1), y - 6, 1, 6, col);
      for (let a = x + 2; a < x + w - 2; a += 3) for (let b = y + 3; b < roof - 2; b += 4) if (rnd(a * 7 + b * 13 + i) > .72) rect(c, a, b, 1, 2, lit);
      x += w + (rnd(i + 20) > .7 ? 2 : 0);
    }
  }
  c = front.getContext('2d'); // 女兒牆（人站在後面）
  rect(c, 0, roof, W, H - roof, '#4A2C22'); rect(c, 0, roof, W, 1, O); rect(c, 0, roof + 1, W, 2, '#D08A48'); rect(c, 0, roof + 3, W, 4, '#9C6534'); rect(c, 0, roof + 7, W, 1, O);
  bricks(c, 0, roof + 8, W, H - roof - 8, 0);
}
function bricks(c, x0, y0, w, h, off) {
  rect(c, x0, y0, w, h, '#1E100E');
  for (let y = 0, r = off; y < h; y += 6, r++) for (let x = -(r % 2) * 7; x < w; x += 14) {
    const v = rnd(x * 3 + r * 17); rect(c, x0 + x, y0 + y, 13, Math.min(5, h - y), v > .85 ? '#54302A' : v > .3 ? '#43251F' : '#3A201B'); rect(c, x0 + x, y0 + y, 13, 1, '#5E382E');
  }
}
function paintWall(hh) { // 公告板後面的磚牆，寬螢幕兩側有亮著的窗
  wall.width = W; wall.height = hh; wall.style.width = W * S + 'px'; wall.style.height = hh * S + 'px';
  const c = wall.getContext('2d'); bricks(c, 0, H, W, hh - H, 0);
  const mid = W / 2, half = 358 / S / 2;
  for (let d = half + 26; mid + d + 34 < W; d += 62) for (const x of [Math.round(mid + d), Math.round(mid - d - 34)]) for (let y = H + 16; y + 34 < hh; y += 62) {
    c.globalAlpha = .12; rect(c, x - 8, y - 8, 50, 44, '#FFC060'); c.globalAlpha = 1;
    rect(c, x - 2, y - 2, 38, 30, O); rect(c, x, y, 34, 26, '#E0953C'); rect(c, x, y, 34, 10, '#FFC860'); rect(c, x + 16, y, 2, 26, O); rect(c, x, y + 12, 34, 1, O); rect(c, x - 4, y + 28, 42, 3, '#6A4030');
  }
}

// ----- 煙花：位置用算的，所以停在任何一刻都能畫 -----
const DIRS = {
  peony() { const a = []; for (let r = 0; r < 3; r++) for (let i = 0, n = [26,18,10][r]; i < n; i++) { const t = (i + r * .4) / n * 6.283; a.push([Math.cos(t) * [1,.68,.36][r], Math.sin(t) * [1,.68,.36][r], r === 2 ? 1 : 0]); } return a; },
  chip() { const a = []; for (let i = 0; i < 40; i++) { const t = i / 40 * 6.283; a.push([Math.cos(t), Math.sin(t), (i / 5 | 0) % 2]); } for (let i = 0; i < 18; i++) { const t = i / 18 * 6.283; a.push([Math.cos(t) * .56, Math.sin(t) * .56, 1]); } return a; },
  willow() { const a = []; for (let i = 0; i < 40; i++) { const t = i / 40 * 6.283, r = .45 + rnd(i) * .55; a.push([Math.cos(t) * r, Math.sin(t) * r * .8 - .15, 0]); } return a; },
  suit(k) { const a = [], line = (p, n) => { for (let i = 0; i < n; i++) { const f = i / n * (p.length - 1), j = f | 0, u = f - j; a.push([p[j][0] + (p[j+1][0] - p[j][0]) * u, p[j][1] + (p[j+1][1] - p[j][1]) * u, 0]); } };
    const heart = s => { for (let i = 0; i < 44; i++) { const t = i / 44 * 6.283; a.push([Math.pow(Math.sin(t), 3) * .92, -s * (13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) / 17, 0]); } };
    if (k === 'heart') heart(1);
    if (k === 'spade') { heart(-1); a.forEach(p => { p[0] *= .95; p[1] = p[1] * .86 - .16; }); line([[0,.3],[-.1,.7],[-.32,.98],[.32,.98],[.1,.7],[0,.3]], 20); }
    if (k === 'diamond') line([[0,-1.05],[.72,0],[0,1.05],[-.72,0],[0,-1.05]], 44);
    if (k === 'club') { for (const [x, y] of [[0,-.52],[-.5,.18],[.5,.18]]) for (let i = 0; i < 16; i++) { const t = i / 16 * 6.283; a.push([x + Math.cos(t) * .42, y + Math.sin(t) * .42, 0]); } line([[0,.3],[-.1,.7],[-.32,1.02],[.32,1.02],[.1,.7],[0,.3]], 20); }
    return a; } };
const PLAN = [['peony','gold'],['heart','red'],['chip','blue'],['willow','gold'],['spade','violet'],['peony','pink'],['diamond','red'],['chip','gold'],['club','green'],['peony','blue']];
let seq = 0; // 落點 [左右, 上下]：避開大字正中央，才看得到煙花
const SPOT = [[.12,.2],[.87,.3],[.5,.09],[.1,.56],[.9,.62],[.28,.1],[.74,.1],[.08,.38],[.92,.45],[.5,.12]];
function shot(t0, x, y, i = seq++, R) {
  const [kind, col] = PLAN[i % PLAN.length], suit = 'heart spade diamond club'.includes(kind);
  const base = Math.min(34, W / 6.2) * (H > 230 ? 1.2 : 1);
  if (R == null) R = base * (kind === 'willow' ? 1.15 : suit ? .8 : .8 + rnd(i) * .3);
  if (x == null) x = (SPOT[i % 10][0] + (rnd(i + 3) - .5) * .1) * W; if (y == null) y = roof * (SPOT[i % 10][1] + (rnd(i + 31) - .4) * .1);
  if (suit) { x = Math.max(R + 1, Math.min(W - R - 1, x)); y = Math.max(R + 2, y); } // 花色要整個看得到
  return { t0, kind, col, x: Math.round(x), y: Math.round(y), R, life: kind === 'willow' ? 2.7 : 2.1, p: suit ? DIRS.suit(kind) : DIRS[kind]() };
}
const RISE = .75;
function drawShot(s, now) {
  let t = now - s.t0; if (t < 0) return;
  const C = COL[s.col], alt = COL[s.col === 'gold' ? 'red' : 'gold'];
  if (t < RISE) { const u = t / RISE, y = roof + (s.y - roof) * (1 - (1-u)*(1-u)); for (let i = 0; i < 7; i++) rect(g, s.x + (i > 3 && i % 2 ? 1 : 0), y + i * 2, 1, i < 2 ? 2 : 1, C[i < 2 ? 0 : i < 5 ? 1 : 2]); return; }
  t -= RISE; const u = t / s.life; if (u >= 1) return;
  if (u < .6) { const r = s.R * (.5 + u); g.globalAlpha = .13 * (1 - u / .6); g.fillStyle = C[1]; for (let y = -r | 0; y < r; y += 2) { const w = Math.sqrt(r*r - y*y) | 0; g.fillRect(s.x - w, s.y + y, w * 2, 2); } g.globalAlpha = 1; }
  if (t < .09) rect(g, s.x - 3, s.y - 3, 7, 7, '#FFF6C8');
  const w = s.kind === 'willow', at = q => { const e = 1 - Math.exp(-(w ? 2.6 : 4.2) * q); return [e, (w ? 11 : 4.5) * q * q]; };
  const steps = w ? 7 : 4;
  for (let j = steps - 1; j >= 0; j--) { const q = t - j * (w ? .085 : .05); if (q < 0) continue; const [e, d] = at(q);
    s.p.forEach((p, i) => { const K = p[2] ? alt : C;
      if (u > .62 && (rnd(i * 3.7 + (now * 9 | 0)) < (u - .5) * 1.7)) return;
      const f = j > steps / 2 ? K[2] : j ? (u > .7 ? K[2] : K[1]) : u < .16 || (u < .6 && (i + (now * 8 | 0)) % 5 === 0) ? K[0] : u < .82 ? K[1] : K[2];
      const z = j === 0 && u < .66 ? 2 : 1; rect(g, Math.round(s.x + p[0] * s.R * e), Math.round(s.y + p[1] * s.R * e + d), z, z, f); }); }
}

// ----- 一格畫面 -----
const heroY = () => { const h = w1.height + w2.height - 7, room = roof - 24; return Math.max(8, Math.round((room - h) * .85)); };
function draw(now) {
  g.drawImage(back, 0, 0);
  for (const s of shots) drawShot(s, now);
  const n = Math.max(9, Math.floor(W / 21)), gap = W / n, beat = now * 2.4 | 0; // 屋頂上的人
  // 燈串
  const span = 48; for (let x = -((span - (W % span) / 2) | 0), i = 0; x < W + span; x++) { const f = (((x % span) + span) % span) / span, y = roof - 27 + Math.round(4 * 4 * f * (1 - f)); rect(g, x, y, 1, 1, '#0E0810'); if (((x % 8) + 8) % 8 === 3) { i++; const lit = calm.matches || (i + beat) % 3; rect(g, x, y + 1, 2, 3, lit ? BULB[i % 4] : '#4A2C22'); if (lit) rect(g, x, y + 1, 1, 1, '#FFF6C8'); } }
  for (let i = 0; i < n; i++) { const k = (i + Math.floor((9 - n % 9) / 2) * (n > 9)) % 9, hop = !calm.matches && now < cheer ? (beat * 2 + i) % 2 : (beat + i * 5) % 7 === 0 ? 1 : 0;
    const up = CREW[k].up && (now < cheer || (beat + i * 3) % 6 < 4); g.drawImage(crew[k][up ? 1 : 0], Math.round(gap * (i + .5) - 9), roof - 20 - (CREW[k].cat ? 3 : hop) ); }
  g.drawImage(front, 0, 0);
  const y = heroY(), x1 = Math.round((W - w1.width) / 2), x2 = Math.round((W - w2.width) / 2);
  g.drawImage(w1, x1, y); g.drawImage(w2, x2, y + w1.height - 7);
}
let T = 0, last = 0, next = 0, raf = 0, dead = false, held = false;
function still() { T = 1.55; shots = [[.13,.17,1],[.86,.2,2],[.5,.1,0],[.1,.62,4],[.91,.64,9],[.3,.36,3]].map(([x, y, i], n) => shot(T - RISE - [.62,.7,.5,.75,.66,1][n], x * W, y * roof, i)); draw(T); }
function tick(ms) {
  if (dead) return;
  raf = requestAnimationFrame(tick);
  if (ms - last < 32) return;
  T += Math.min(.06, (ms - last) / 1000); last = ms;
  shots = shots.filter(s => T - s.t0 < RISE + s.life);
  if (T > next) { if (shots.length < 8) shots.push(shot(T)); next = T + .24 + rnd(seq) * .34; }
  draw(T);
}
function start() {
  cancelAnimationFrame(raf); raf = 0; if (dead || !W) return; still();
  if (calm.matches || document.hidden || held) return;   // held：遊戲太久沒碰、蓋上「停住」畫面時也不畫
  seq = 5; next = T + .3; last = performance.now(); raf = requestAnimationFrame(tick);
}
function finale() { if (calm.matches) return; cheer = T + 4; for (let i = 0; i < 9; i++) shots.push(shot(T + i * .16, undefined, undefined, i)); next = T + 2.4; }

function size() {
  if (dead) return;
  S = innerWidth >= 700 && innerHeight >= 1040 ? 3 : 2;
  const hh = ny.offsetHeight, top = $('rb').offsetTop, w = Math.ceil(ny.clientWidth / S);
  if (!w || !hh) return;
  const h2 = Math.max(120, Math.round((top + 14) / S)), all = Math.ceil(hh / S);
  if (w === W && h2 === H && all === wall.height) return;
  W = w; H = h2; roof = H - 20;
  sky.width = W; sky.height = H; sky.style.width = W * S + 'px'; sky.style.height = H * S + 'px'; g.imageSmoothingEnabled = false;
  build(); paintWall(all); start();
}
const onSky = e => { if (calm.matches) return; const b = sky.getBoundingClientRect(); shots.push(shot(T - RISE * .5, (e.clientX - b.left) / S, Math.min(roof - 30, (e.clientY - b.top) / S))); };
const onVis = () => document.hidden ? cancelAnimationFrame(raf) : start();
sky.addEventListener('pointerdown', onSky);
$('go').addEventListener('click', finale);
document.addEventListener('visibilitychange', onVis);
if (calm.addEventListener) calm.addEventListener('change', start);
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
if (ro) ro.observe(ny); else window.addEventListener('resize', size);
size();

    return {
      // 關掉：停動畫、拆掉監聽（DOM 由外面移除）
      stop() {
        dead = true;
        cancelAnimationFrame(raf); raf = 0;
        if (ro) ro.disconnect(); else window.removeEventListener('resize', size);
        document.removeEventListener('visibilitychange', onVis);
        if (calm.removeEventListener) calm.removeEventListener('change', start);
        sky.removeEventListener('pointerdown', onSky);
        $('go').removeEventListener('click', finale);
        shots = []; back = front = null;
      },
      hold(on) { held = !!on; if (held) { cancelAnimationFrame(raf); raf = 0; } else start(); },
      get raf() { return raf; },
    };
  }

  // ================= 開、關 =================
  function onKey(e) { if (cur && (e.key === 'Escape' || e.key === 'Esc')) close(); }
  // 共用視窗 #modal 開著嗎（存檔衝突、刪帳號重新驗證、歡迎回來…都畫在這裡）
  const modalShown = () => { const m = document.getElementById('modal'); return !!m && !m.classList.contains('hidden'); };
  function open(manual) {
    if (cur) return false;
    if (!manual && !active()) return false;
    if (modalShown()) return false;
    const app = document.getElementById('app') || document.body;
    addStyle();
    if (typeof UI !== 'undefined' && UI.hideHint) UI.hideHint();
    const el = document.createElement('div');
    el.className = 'nyo'; el.id = 'newYear';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '2027 新年公告');
    el.innerHTML = HTML;
    app.appendChild(el);
    let fx;
    try { fx = run(el); } catch (e) { el.remove(); console.warn('新年公告畫不出來', e); markSeen(); return false; }   // 畫不出來就當看過，不擋遊戲
    cur = { el, fx, at: performance.now(), mo: null };
    // 公告開著時 #modal 跳出來（存檔衝突這種要玩家回答、會把後面設成按不到的視窗，或歡迎回來）：馬上讓位，
    //   公告收掉但不算看過，等畫面閒下來再跳。不然公告蓋在上面、視窗又讓公告按不動，玩家會整個卡住
    const m = document.getElementById('modal');
    if (m && window.MutationObserver) { cur.mo = new MutationObserver(() => { if (cur && modalShown()) close(false); }); cur.mo.observe(m, { attributes: true, attributeFilter: ['class'] }); }
    el.querySelector('.ny-x').addEventListener('click', () => close());
    document.addEventListener('keydown', onKey);
    if (typeof Tab !== 'undefined' && Tab.resting) fx.hold(true);
    return true;
  }
  function markSeen() { if (typeof Seen !== 'undefined') Seen.set(KEY, String(cfg().id || 'ny')); }
  // mark：false＝被必答視窗擠掉，不算看過（之後還會再跳）
  function close(mark) {
    if (!cur) return;
    const c = cur; cur = null;
    if (mark !== false) markSeen();   // 按「關閉」才算看過（重新整理時還開著的話，下次還會再跳）
    if (c.mo) c.mo.disconnect();
    document.removeEventListener('keydown', onKey);
    try { c.fx.stop(); } catch (e) { /* 拆不乾淨也要把畫面拿掉 */ }
    c.el.remove();
  }
  // 每 0.2 秒問一次（UI.frame）：該跳了嗎
  function check() {
    if (cur) { if (modalShown()) close(false); return; }   // 保險：#modal 出來了就讓位（平常上面的監看已經先收掉）
    if (!active() || seen()) return;
    if (window.__nyOff) return;   // 自動測試用（tests/cdp.js）：別的測試不讓它自己跳
    if (typeof UI === 'undefined' || !UI.calm || !UI.calm()) return;
    if (newbie()) return;
    open(false);
  }
  // 遊戲太久沒碰、蓋上「停住」畫面：煙花也停
  if (typeof Bus !== 'undefined') Bus.on('rest', e => { if (cur) cur.fx.hold(!!(e && e.on)); });

  // 設定頁「再看一次」那一列（公告期間才有）
  function rowHtml() {
    if (!active()) return '';
    return `<button class="up px p4row" data-act="newYear"><div class="ic px"><canvas data-icon="env" width="14" height="11" style="width:28px;height:22px"></canvas></div>
        <div class="up-mid"><div class="nm">新年公告</div><div class="ef">再看一次 2027 新年煙花</div></div><span class="go">›</span></button>`;
  }

  return {
    check, open: () => open(true), close: () => close(), rowHtml,
    get isOpen() { return !!cur; },
    get active() { return active(); },
    get raf() { return cur ? cur.fx.raf : 0; },
    twToday,
  };
})();
