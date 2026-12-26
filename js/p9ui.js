// 撲克俱樂部｜P9 畫面：本桌荷官卡、人力市場、我的荷官、場務經理、荷官／店員改名、娛樂桌荷官卡
// 規格：docs/企劃/3 第 23～26 節、docs/企劃/5 第 38～39 節；畫面：docs/美術規範.md 第 11 節、design/mockup-p5.html
// 文字一律 textContent 或 esc()，玩家取的名字不會被當成 HTML
const P9UI = (() => {
  const st = () => Game.S;
  const $ = s => document.querySelector(s);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => o[k] != null ? o[k] : m);
  const on = () => typeof Dealers !== 'undefined' && Dealers.on();
  const D = () => CONFIG_P5.dealers;
  const stars = n => '★'.repeat(n);
  const secTxt = v => (Math.round(v * 10) / 10).toFixed(1);
  const hms = sec => { sec = Math.max(0, Math.ceil(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  // P11c 稀有度：普通＝不加任何東西；稀有／史詩／傳說＝框（.rar-xxx）＋小牌（美術規範 15-6）
  const GN = () => (typeof CONFIG_GRADE !== 'undefined' ? CONFIG_GRADE.names : {});
  const gOf = d => (d && Dealers.gradeOf ? Dealers.gradeOf(d) : 'common');
  const rarCls = d => { const g = gOf(d); return g !== 'common' ? ' rar-' + g : ''; };
  const rarChip = d => { const g = gOf(d); return g !== 'common' ? `<span class="rar-chip">${esc(GN()[g] || '')}</span>` : ''; };
  const rarTag = d => { const g = gOf(d); return g !== 'common' ? `<span class="rar-tag">${esc(GN()[g] || '')}</span>` : ''; };
  const pen = (attr) => `<button class="pen9 px" ${attr} aria-label="改名"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas></button>`;

  // ---- 荷官頭像（canvas 16×18：上半身＋木地板）----
  function lookOf(d, at) {
    if (d) return Px.dealerLook(d.id);
    return Px.tempDealerLook(typeof at === 'number' ? at + 1 : at === 'bac' || at === 'nn' ? 2 : 1);   // 代班：21 點、三公男；百家樂、妞妞女
  }
  function paintPortraits(root) {
    root.querySelectorAll('canvas[data-dl]').forEach(cv => {
      const key = cv.dataset.dl;
      if (cv._k === key) return;
      cv._k = key;
      const [id, at] = key.split('@');
      const d = id && id !== '-' ? Dealers.byId(id) || { id } : null;
      const c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      if (cv.dataset.floor) { c.fillStyle = '#5A3A1E'; c.fillRect(0, 13, cv.width, cv.height - 13); c.fillStyle = '#4A2E14'; for (let x = 0; x < cv.width; x += 4) c.fillRect(x, 13, 1, cv.height - 13); }
      const look = lookOf(d, at === '' || at == null ? null : (/^\d+$/.test(at) ? Number(at) : at));
      Px.drawRows(c, Px.styleRows(Px.DEALER_ROWS(false), look, false), (cv.width - 12) >> 1, 1, look, cv.dataset.full ? 16 : 13);
    });
    root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  }
  const portrait = (d, at, big) => `<canvas class="dl-pic${big ? ' big' : ''}" data-dl="${d ? d.id : '-'}@${at == null ? '' : at}"${big ? ' data-floor="1" data-full="1"' : ''} width="16" height="${big ? 18 : 14}"></canvas>`;

  // ================= 升級面板：本桌荷官卡（美術規範 11-2）=================
  // P13c 特殊撲克桌（'plo'／'sd'）：每手秒數要乘這種桌的倍率
  const xpT = at => (typeof at === 'string' && typeof XPoker !== 'undefined') ? XPoker.T(at) : null;
  const tempSec = at => xpT(at) ? secTxt(D().tempDealerHandSec * XPoker.V(xpT(at)).handSecMult) : D().tempDealerHandSec;
  function tableCardHtml() { return on() ? '<div class="dealer-card px" data-k="dcard"></div>' : ''; }
  function updateTableCard(sh, ti) {
    const el = sh.querySelector('[data-k="dcard"]');
    if (!el) return;
    const d = Dealers.atTable(ti);
    const html = d
      ? `<div class="ic">${portrait(d, ti)}</div><div class="dc-mid"><div class="dc-k">本桌荷官</div>
          <div class="dc-nm">${esc(Dealers.nameOf(d))}<span class="stars-s">${stars(Dealers.starOf(d))}</span>${rarChip(d)}<span class="spec">${esc(Dealers.specName(Dealers.spOf(d)))}</span>${pen(`data-act="rnDealer" data-id="${d.id}"`)}</div></div>
         <button class="btn btn-ghost px dc-swap" data-act="market" data-v="mine">換人 ›</button>`
      : `<div class="ic">${portrait(null, ti)}</div><div class="dc-mid"><div class="dc-k">本桌荷官</div>
          <div class="dc-nm">${esc(CONFIG_P5.rename.tempDealer)}</div><div class="dc-sub">不能升級，每手固定 ${tempSec(ti)} 秒</div></div>
         <button class="btn btn-gold px dc-swap" data-act="market" data-v="${Dealers.list().some(x => x.at == null && !Dealers.isLent(x)) ? 'mine' : 'hire'}">派人 ›</button>`;
    // P10b 好友借來的客座荷官在這桌代班：底下一行藍字「客座荷官 雨神（阿嘉的店）代班中・還剩 2:31」
    const g = typeof Help !== 'undefined' ? Help.guestDealerAt(ti) : null;
    const gTxt = g ? '客座荷官 ' + fill(CONFIG_SOCIAL.hints.lendTag, { name: g.nick || Dealers.R(g.id).name, club: g.fromName }) + ' 代班中・還剩 ' + Help.fmtLeft(g.until - Help.now()) : '';
    const html2 = html + (g ? '<div class="dc-guest" data-k="dcGuest"></div>' : '');
    const cls = 'dealer-card px' + rarCls(d);   // P11c 稀有度框
    if (el.className !== cls) el.className = cls;
    if (el._html !== html2) { el.innerHTML = html2; el._html = html2; paintPortraits(el); }
    const ge = el.querySelector('[data-k="dcGuest"]');
    if (ge && ge.textContent !== gTxt) ge.textContent = gTxt;
  }
  // 荷官升級列（ui.js 的 data-row="dealer"）
  function dealerRowState(t, ti, q, btnState) {
    const d = Dealers.atTable(ti);
    const nm = q('dlName'), lv = q('dlLv'), ef = q('dlEf'), ef2 = q('dlEf2'), btn = q('dlBtn');
    if (!btn) return;
    const hs = xpT(ti) ? XPoker.baseHandSec(xpT(ti)) : Game.baseHandSec(t);
    if (!d) {
      setT(nm, '荷官 ' + CONFIG_P5.rename.tempDealer); setT(lv, '');
      setH(ef, `每手固定 ${secTxt(hs)} 秒`); setT(ef2, '');
      btnState(btn, { disabledText: '不能升級' });
      return;
    }
    const xp = typeof Help !== 'undefined' ? Help.xpDiscount(d) : 0;   // P10b 帶桌經驗：下次升級便宜
    setT(nm, '荷官 ' + Dealers.nameOf(d)); setT(lv, `Lv.${d.lv} ${stars(Dealers.starOf(d))} ${Dealers.specName(Dealers.spOf(d))}${xp > 0 ? '・經驗 −' + Math.round(xp * 100) + '%' : ''}`);
    setT(ef2, Dealers.specText(d, 'poker'));
    if (d.lv >= Dealers.maxLv(d)) { setH(ef, `發牌更快：每手 ${secTxt(hs)} 秒（最快）`); btnState(btn, { disabledText: '已滿級' }); }
    else { setH(ef, `發牌更快：每手 ${secTxt(hs)} 秒 → <b>${secTxt(hs * CONFIG.upgrades.dealer.handTimeMult)} 秒</b>`); btnState(btn, { cost: Dealers.costOf(d) }); }
  }
  const setT = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setH = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; } };

  // ================= 人力市場（整頁，kind 'market'）=================
  let tab = 'hire', pick = null;   // pick：{ id } 換這位荷官的位置／{ at } 幫這個位置派人
  // 我的荷官排序（玩家回饋 2026-12-18）：'place' 桌位（預設）／'starDesc' 星級高→低／'starAsc' 星級低→高；記在這台裝置的 localStorage
  const SORTS = [['place', '桌位'], ['starDesc', '星級↓'], ['starAsc', '星級↑']];
  const SORT_KEY = () => ((typeof CONFIG !== 'undefined' && CONFIG.save && CONFIG.save.key) || 'pokerclub') + '_rosterSort';
  let sortBy = (() => { try { const v = localStorage.getItem(SORT_KEY()); return SORTS.some(x => x[0] === v) ? v : 'place'; } catch (e) { return 'place'; } })();
  function setSort(v) {
    if (!SORTS.some(x => x[0] === v)) return;
    sortBy = v;
    try { localStorage.setItem(SORT_KEY(), v); } catch (e) { /* 忽略 */ }
  }
  // 位置順序：1～N 號桌 → 奧馬哈、短牌（含 2 號，照左欄由上往下）→ 娛樂桌（照 Casino.KINDS：21 點、百家樂、三公、妞妞）→ 高額桌 → 替補 → 外借中
  const HI_ORDER = ['hbj', 'hbac'];   // 高額桌目前還不能派荷官，先留順序
  function placeRank(at, lent) {
    if (lent) return 60000;
    if (at == null) return 50000;
    if (typeof at === 'number') return at;
    const xi = typeof XPoker !== 'undefined' ? XPoker.KEYS.indexOf(at) : -1;
    if (xi >= 0) return 10000 + xi;
    if (at === 'svip') return 10100;   // P13i 天字號桌：左欄撲克段最後一格
    const ci = typeof Casino !== 'undefined' ? Casino.KINDS.indexOf(at) : -1;
    if (ci >= 0) return 20000 + ci;
    const hi = HI_ORDER.indexOf(at);
    if (hi >= 0) return 30000 + hi;
    return 40000;   // 其他不認得的位置：放在桌子後面、替補前面
  }
  // 在名單裡升級後先不重排（同星級照等級排，馬上換位置的話連點會升到別人）；換排序、換分頁、換桌後才照新等級排
  let hold = null;
  const rowKey = r => (r.sub != null ? 'sub:' + r.sub : r.d.id);
  // 名單列（正式荷官＋代班荷官的位置）排好順序
  // 代班荷官沒有星級：桌位排序時插在自己的桌位；星級排序時排在正式荷官後面（照桌位）
  function rosterRows() {
    const rows = Dealers.list().map((d, i) => ({ d, i, lent: Dealers.isLent(d), star: Dealers.starOf(d), lv: d.lv || 0 }));
    rows.forEach(r => { r.rank = placeRank(r.d.at, r.lent); });
    places().forEach((at, i) => {
      const has = typeof at === 'number' || xpT(at) ? Dealers.atTable(at) : Dealers.atCasino(at);
      if (!has) rows.push({ sub: at, i: 1000 + i, rank: placeRank(at, false) });
    });
    const isSub = r => r.sub != null;
    const byPlace = (a, b) => a.rank - b.rank || a.i - b.i;
    rows.sort((a, b) => {
      if (sortBy === 'place') {
        if (a.rank !== b.rank) return a.rank - b.rank;
        if (isSub(a) !== isSub(b)) return isSub(a) ? 1 : -1;
        return (b.star || 0) - (a.star || 0) || (b.lv || 0) - (a.lv || 0) || a.i - b.i;   // 同位置（替補好幾位）：星級高、等級高的在前
      }
      if (isSub(a) !== isSub(b)) return isSub(a) ? 1 : -1;
      if (isSub(a)) return byPlace(a, b);
      const dir = sortBy === 'starAsc' ? -1 : 1;   // 星級↑：星級低→高，但同星級內等級仍是高的在前（老闆 12/19）
      return dir * (b.star - a.star) || (b.lv - a.lv) || byPlace(a, b);
    });
    if (hold) { const at = r => { const i = hold.indexOf(rowKey(r)); return i < 0 ? 1e9 : i; }; rows.sort((a, b) => at(a) - at(b)); }
    return rows;
  }
  function sortBarHtml() {
    return `<div class="seg ros-sort" role="group" aria-label="排序">${SORTS.map(([v, t]) => `<button class="sg ${sortBy === v ? 'on' : ''}" data-act="mkSort" data-v="${v}" aria-pressed="${sortBy === v}">${t}</button>`).join('')}</div>`;
  }
  function open(v) { tab = v === 'mine' ? 'mine' : 'hire'; pick = null; hold = null; UI.openSheetKind('market'); }
  function places() {
    const out = st().tables.map((t, i) => i);
    if (typeof Casino !== 'undefined' && Casino.on() && st().casino) Casino.KINDS.forEach(k => { if (Casino.isOpen(k)) out.push(k); });
    if (typeof XPoker !== 'undefined') XPoker.list().forEach(t => out.push(t.id));   // P13c 奧馬哈、短牌
    if (typeof Svip !== 'undefined' && Svip.isOpen()) out.push('svip');               // P13i 天字號桌
    return out;
  }
  function key() {
    const s = st(), m = s.market || {};
    return ['mk', tab, sortBy, JSON.stringify(pick), JSON.stringify(s.dealers), typeof Help !== 'undefined' ? Help.lentDealerId() : '', JSON.stringify(m.slots), m.bonus ? m.bonus.id : '', places().join(), Dealers.isFull(), s.manager, JSON.stringify(s.staffNick), Food && Food.built ? Food.built('bar') + '' + Food.built('kitchen') : ''].join('|');
  }
  function build() {
    const s = st();
    return `<div class="page-head">
        <div class="ph-row"><button class="back px" data-act="mkBack" aria-label="返回">‹</button><h2>人力市場</h2><span class="ph-count num">荷官 ${Dealers.list().length} / ${Dealers.cap()}</span></div>
        <div class="ph-bar"><span data-k="mkTimer"></span><span style="margin-left:auto">上限＝桌數 + ${D().market.rosterExtra}</span></div>
        <div class="seg mk-seg"><button class="sg ${tab === 'hire' ? 'on' : ''}" data-act="mkTab" data-v="hire">招募</button><button class="sg ${tab === 'mine' ? 'on' : ''}" data-act="mkTab" data-v="mine">我的荷官</button></div>
      </div>
      <div class="mk-body">${tab === 'hire' ? hireHtml(s) : mineHtml(s)}</div>`;
  }
  function candHtml(id, slot, bonus) {
    const r = Dealers.R(id), d = { id, lv: 0 };
    return `<div class="cand px s${r.star}${bonus ? ' bonus' : ''}${rarCls(d)}">${rarTag(d)}
      ${bonus ? '<div class="cand-tag">應徵者</div>' : ''}
      ${portrait(d, null, true)}
      <div class="cn">${esc(r.name)}</div><div class="cs">${stars(r.star)}<span class="spec">${esc(Dealers.specName(r.sp))}</span></div>
      <div class="ce">${esc(Dealers.specText(d, 'poker'))}</div>
      <div class="cp">${esc(r.per || '')}</div>
      <button class="btn px" data-act="mkHire" data-slot="${slot}" data-k="hire${slot}"></button></div>`;
  }
  function hireHtml(s) {
    if (!Dealers.marketUnlocked()) return `<p class="sheet-p">擁有 ${D().market.unlockAtTables} 張牌桌後開放人力市場。</p>`;
    const m = s.market;
    let h = '';
    if (Dealers.isFull()) h += `<p class="mk-note">荷官人數已滿（${Dealers.list().length}/${Dealers.cap()}）。多開一張桌就能再請一位。</p>`;
    h += '<div class="cands">';
    m.slots.forEach((x, i) => {
      h += x && x.id ? candHtml(x.id, i) : `<div class="cand px empty"><div class="cn">${esc(CONFIG_CHARS.hints.noCandidate)}</div><div class="cp" data-k="refill${i}"></div></div>`;
    });
    if (m.bonus) h += candHtml(m.bonus.id, 'bonus', true);
    h += '</div><p class="mk-note">招募後先補到「代班荷官」的撲克桌，沒有就當替補。換桌免費、隨時可換。</p>';
    return h;
  }
  function placeLine(d) {
    if (Dealers.isLent(d)) return fill(CONFIG_SOCIAL.hints.lendAway, { time: Help.fmtLeft(Help.lendLeftMs()) });   // P10b 外借中
    if (d.at == null) return '替補（隨時免費換桌）';
    if (d.at === 'svip') return `${Dealers.placeName(d.at)}・每 2 級多打 1 手（現在 +${Svip.dealerHands(d)} 手）`;   // P13i
    if (xpT(d.at)) return `${Dealers.placeName(d.at)}・發牌每手 ${secTxt(XPoker.baseHandSec(xpT(d.at)))} 秒`;   // P13c 奧馬哈、短牌
    if (typeof d.at === 'string') return `${Dealers.placeName(d.at)}・每局 ${secTxt(Casino.roundSec(d.at))} 秒`;   // 娛樂桌（P13b 含三公、妞妞）
    const t = st().tables[d.at];
    return `${Dealers.placeName(d.at)}・發牌每手 ${secTxt(Game.baseHandSec(t))} 秒`;
  }
  function pickerHtml(cur) {
    // 換到哪裡：每張撲克桌、開著的娛樂桌、替補
    const opts = places().map(at => {
      const o = typeof at === 'number' || xpT(at) ? Dealers.atTable(at) : Dealers.atCasino(at);
      const who = o ? (o.id === cur ? '（現在）' : '（和 ' + Dealers.nameOf(o) + ' 對調）') : '（代班荷官）';
      return `<button class="btn px pk-opt" data-act="mkPlace" data-id="${cur}" data-at="${at}" ${o && o.id === cur ? 'disabled' : ''}>${esc(Dealers.placeName(at) + who)}</button>`;
    });
    const d = Dealers.byId(cur);
    opts.push(`<button class="btn px pk-opt" data-act="mkPlace" data-id="${cur}" data-at="bench" ${d && d.at == null ? 'disabled' : ''}>替補</button>`);
    return `<div class="picker">${opts.join('')}</div>`;
  }
  // 升級列（朋友回饋 2026-12-21）：上桌、娛樂桌、替補都能在這裡升級；價格照 Dealers.costOf（只看星級和等級，在哪張桌都一樣）
  // 秒數用荷官本人的速度算（客座荷官代班中也不會寫成客座的秒數）；按鈕狀態在 update 更新，不重建
  function upText(d) {
    const x = xpT(d.at), cas = typeof d.at === 'string' && !x && d.at !== 'svip';   // P13i 天字號照撲克桌寫
    const base = cas ? Casino.cfg(d.at).roundSec : CONFIG.time.baseHandSec * (x ? XPoker.V(x).handSecMult : 1);
    const sec = base * Dealers.speedMult(d), what = (d.at == null ? '撲克桌' : '') + (cas ? '每局 ' : '每手 ');
    if (d.lv >= Dealers.maxLv(d)) return `${what}${secTxt(sec)} 秒（最快）`;
    return `${what}${secTxt(sec)} → <b>${secTxt(sec * CONFIG.upgrades.dealer.handTimeMult)} 秒</b>`;
  }
  function upRowHtml(d) {
    const full = d.lv >= Dealers.maxLv(d), xp = !full && typeof Help !== 'undefined' ? Help.xpDiscount(d) : 0;
    const note = Dealers.isLent(d) ? '外借中，回來後才能升級' : '';
    return `<div class="ros-up"><div class="ru-t"><div class="ru-lv num">荷官升級 Lv.${d.lv} / ${Dealers.maxLv(d)}${xp > 0 ? `<span>經驗 −${Math.round(xp * 100)}%</span>` : ''}</div>
        <div class="ru-ef num">${upText(d)}</div>${note ? `<div class="ru-nt">${note}</div>` : ''}</div>
      <button class="btn px" data-act="mkUp" data-id="${d.id}"></button></div>`;
  }
  // 開除鈕（老闆 2026-12-16）：淡紅文字鈕（同「刪除好友」.fc-del 的低調樣式，不用金色）；不能開除＝灰字＋原因
  const FIRE_WHY = { lent: '借出中，回來後才能開除', last: '店裡至少要留一位荷官' };
  function fireBtn(d) {
    const c = Dealers.canFire(d.id);
    if (c.ok) return `<button class="fire-btn" data-act="fireAsk" data-id="${d.id}">開除</button>`;
    if (!FIRE_WHY[c.why]) return '';
    return `<div class="fire-off"><button class="fire-btn" disabled>開除</button><span class="fire-why">${FIRE_WHY[c.why]}</span></div>`;
  }
  // 代班荷官的位置（橘色）＋點「派人」後展開的人選
  const isSubRow = row => row.sub != null;
  function subRowHtml(at) {
    let h = `<div class="ros px sub"><div class="ic">${portrait(null, at)}</div>
        <div class="rn"><div class="rn-nm">${esc(Dealers.placeName(at))}：${esc(CONFIG_P5.rename.tempDealer)}</div>
          <div class="rn-at">不能升級，每${typeof at === 'number' || xpT(at) ? '手固定 ' + tempSec(at) : '局固定 ' + Casino.cfg(at).roundSec} 秒</div></div>
        <button class="btn btn-gold px" data-act="mkFor" data-at="${at}">派人</button></div>`;
    if (pick && pick.at === String(at)) {
      const cands = Dealers.list().filter(d => !Dealers.isLent(d));   // P10b 外借中的不能派
      h += `<div class="picker">${cands.length ? cands.map(d => `<button class="btn px pk-opt" data-act="mkPlace" data-id="${d.id}" data-at="${at}">${esc(Dealers.nameOf(d) + '（' + (d.at == null ? '替補' : Dealers.placeName(d.at)) + '）')}</button>`).join('') : '<span class="mk-note">還沒有正式荷官，先去「招募」吧。</span>'}</div>`;
    }
    return h;
  }
  function mineHtml(s) {
    let h = sortBarHtml() + '<p class="mk-note">升級價格只看星級和等級，在哪張桌都一樣。</p><div class="roster">';
    rosterRows().forEach(row => {
      if (isSubRow(row)) { h += subRowHtml(row.sub); return; }
      const d = row.d;
      const lent = Dealers.isLent(d);   // P10b 借給好友中：藍框＋「外借中」，不能派桌（可以改名）
      if (lent) {
        h += `<div class="ros px lent${rarCls(d)}"><span class="lent-rb">外借中</span><div class="ic">${portrait(d, d.at)}</div>
        <div class="rn"><div class="rn-nm">${esc(Dealers.nameOf(d))}${rarChip(d)} <em>Lv.${d.lv} ${stars(Dealers.starOf(d))} ${esc(Dealers.specName(Dealers.spOf(d)))}</em>${pen(`data-act="rnDealer" data-id="${d.id}"`)}</div>
          <div class="rn-at lent-at"><span data-k="lentT">${esc(placeLine(d))}</span>・借給 <span data-k="lentTo"></span></div>${fireBtn(d)}</div>
        <button class="btn btn-off px" disabled>外借中</button>${upRowHtml(d)}</div>`;
        return;
      }
      h += `<div class="ros px${rarCls(d)}"><div class="ic">${portrait(d, d.at)}</div>
        <div class="rn"><div class="rn-nm">${esc(Dealers.nameOf(d))}${rarChip(d)} <em>Lv.${d.lv} ${stars(Dealers.starOf(d))} ${esc(Dealers.specName(Dealers.spOf(d)))}</em>${pen(`data-act="rnDealer" data-id="${d.id}"`)}</div>
          <div class="rn-at">${esc(placeLine(d))}</div>${fireBtn(d)}</div>
        <button class="btn ${d.at == null ? 'btn-gold' : 'btn-ghost'} px" data-act="mkPick" data-id="${d.id}">${d.at == null ? '上桌' : '換桌'}</button>${upRowHtml(d)}</div>`;
      if (pick && pick.id === d.id) h += pickerHtml(d.id);
    });
    h += '</div>';
    // 其他店員（可以改名）
    const staff = Dealers.STAFF.filter(k => Dealers.staffAvailable(k));
    if (staff.length) {
      h += '<div class="mk-sec">店員</div><div class="roster">';
      const job = { bartender: '飲料吧台', chef: '簡餐廚房', manager: '場務經理' };
      staff.forEach(k => { h += `<div class="ros px"><div class="rn"><div class="rn-nm">${esc(Dealers.staffName(k))} <em>${job[k]}</em>${pen(`data-act="rnStaff" data-k2="${k}"`)}</div>${k === 'manager' ? '<button class="fire-btn" data-act="fireMgrAsk">開除</button>' : ''}</div></div>`; });   // 吧台師傅、廚師跟著設施，不能開除
      h += '</div>';
    }
    return h;
  }
  let sheetKey = '';
  function render(sh, force) {
    const k = key();
    if (force || k !== sheetKey) {
      const top = sh.scrollTop; sheetKey = k; sh.innerHTML = build(); paintPortraits(sh); sh.scrollTop = top;
      // P10b 借給誰（好友店名是別人輸入的：用 textContent）
      const lt = sh.querySelector('[data-k="lentTo"]'), L = typeof Help !== 'undefined' && Help.S().lend;
      if (lt && L) lt.textContent = L.toName || '好友';
    }
    update(sh);
  }
  function update(sh) {
    const m = st().market;
    const tm = sh.querySelector('[data-k="mkTimer"]');
    if (tm) setT(tm, Dealers.marketUnlocked() && m.nextRefreshAt != null ? '免費換一批：還有 ' + hms(m.nextRefreshAt - st().clubAgeSec) : '');
    // 我的荷官：升級鈕（金幣變動就更新）、外借剩餘時間
    sh.querySelectorAll('[data-act="mkUp"]').forEach(b => {
      const d = Dealers.byId(b.dataset.id);
      if (d) UI.btnState(b, d.lv >= Dealers.maxLv(d) ? { disabledText: '已滿級' } : Dealers.isLent(d) ? { disabledText: '不能升級', sub: '外借中' } : { cost: Dealers.costOf(d), label: '升級', col: true });
    });
    const lt = sh.querySelector('[data-k="lentT"]'), ld = lt && typeof Help !== 'undefined' ? Dealers.byId(Help.lentDealerId()) : null;
    if (ld) setT(lt, placeLine(ld));
    if (!m) return;
    m.slots.forEach((x, i) => {
      const b = sh.querySelector(`[data-k="hire${i}"]`);
      if (b) UI.btnState(b, Dealers.isFull() ? { disabledText: '人數已滿' } : { cost: Dealers.hireCost(x.id), label: '招募', col: true });
      const r = sh.querySelector(`[data-k="refill${i}"]`);
      if (r) setT(r, x && x.refillAt != null ? '下一位：還有 ' + hms(x.refillAt - st().clubAgeSec) : '');
    });
    const bb = sh.querySelector('[data-k="hirebonus"]');
    if (bb && m.bonus) UI.btnState(bb, Dealers.isFull() ? { disabledText: '人數已滿' } : { cost: Dealers.hireCost(m.bonus.id), label: '招募', col: true });
  }

  // ================= 俱樂部「店務」小分頁：人力市場、場務經理 =================
  // 給 js/ui.js 的 opsItems()：html＝已開放的那一列；沒開放的給條件和進度（nm、ef、cond、now、pips）
  function clubItems() {
    if (!on()) return [];
    const icon = n => `<canvas data-icon="${n}" width="14" height="14" style="width:28px;height:28px"></canvas>`;
    const out = [], need = D().market.unlockAtTables, have = Math.min(st().tables.length, need);
    if (Dealers.marketUnlocked()) out.push({ k: 'market', html: `<button class="up px p4row" data-act="market" data-v="hire"><div class="ic px">${icon('dealer')}</div>
      <div class="up-mid"><div class="nm">人力市場</div><div class="ef">招募荷官、換桌・荷官 ${Dealers.list().length} / ${Dealers.cap()}</div></div><span class="go">›</span></button>` });
    else out.push({ k: 'market', nm: '人力市場', ef: '招募正式荷官', cond: `擁有 ${need} 張桌開放`, now: `現在 ${have}/${need}`, pips: [have, need] });
    if (Game.p4On()) {
      // 場務經理：收成一列，點進去（面板 mgr）才是原本那張經理卡
      const M = CONFIG_P5.staff.manager, mu = typeof MgrUI !== 'undefined', pic = mu ? MgrUI.pic : icon('club');
      const row = (nm, ef, right) => `<button class="up px p4row mgr-row" data-act="mgrPage" data-row="manager"><div class="ic px">${pic}</div>
      <div class="up-mid"><div class="nm">${nm}</div><div class="ef">${ef}</div></div>${right}</button>`;
      if (st().manager) out.push({ k: 'manager', news: mu && Mgr.unseen().length > 0, html: (mu && Mgr.unseen().length ? row('場務經理・' + esc(Dealers.staffName('manager')), '有還沒看過的處理紀錄', '<span class="go">›</span>').replace('<div class="ic', '<i class="dotnew"></i><div class="ic')
        : row('場務經理・' + esc(Dealers.staffName('manager')), mu ? '信封來了：' + esc(M.text.modes[Mgr.mode()]) : '你不在時幫你處理事件', '<span class="go">›</span>')) });
      else if (Dealers.managerUnlocked()) out.push({ k: 'manager', can: true, html: row('場務經理', '信封來了幫你處理，你不在也會', '<span class="lock-cond ok-cond">可以請了</span>') });
      else { const lv = Math.min(st().fameTierLv, M.unlockFameLv); out.push({ k: 'manager', nm: '場務經理', ef: mu ? esc(M.text.lockedDesc) : '你不在時幫你處理事件', cond: `名氣段位 ${M.unlockFameLv} 開放`, now: `現在 Lv.${lv}/${M.unlockFameLv}`, pips: [lv, M.unlockFameLv] }); }
    }
    return out;
  }
  // 場務經理小頁的內容（面板 mgr）：原本俱樂部裡的那張經理卡，功能不變
  function managerHtml() {
    const M = CONFIG_P5.staff.manager, icon = '<canvas data-icon="club" width="14" height="14" style="width:28px;height:28px"></canvas>';
    const mc = typeof MgrUI !== 'undefined' ? MgrUI.cardHtml() : null;   // 企劃 15：經理卡（開關、處理紀錄）；美術規範 23-3
    if (mc) return mc;
    if (st().manager) return `<div class="up px" data-row="manager"><div class="ic px">${icon}</div><div class="up-mid"><div class="nm">場務經理・${esc(Dealers.staffName('manager'))}</div><div class="ef">你不在時，事件卡照經理的建議處理</div><button class="fire-btn" data-act="fireMgrAsk">開除</button></div></div>`;
    if (Dealers.managerUnlocked()) return `<div class="up px" data-row="manager"><div class="ic px">${icon}</div><div class="up-mid"><div class="nm">請場務經理・${esc(M.name)}</div><div class="ef">你不在時，事件卡照經理的建議處理（選最不吃虧的）</div></div><button class="btn px" data-act="hireMgr" data-k="mgrBtn"></button></div>`;
    return `<div class="up px locked-row"><div class="up-mid"><div class="nm">場務經理</div></div><span class="lock-cond">名氣段位 ${M.unlockFameLv} 開放</span></div>`;
  }
  function updateClub(sh) {
    const b = sh.querySelector('[data-k="mgrBtn"]');
    if (b) UI.btnState(b, { cost: Dealers.managerCost() });
    if (typeof MgrUI !== 'undefined') MgrUI.paint(sh);   // 經理半身像
  }

  // ================= 娛樂桌荷官卡（企劃 4 第 31-3 節）=================
  function casinoCardHtml(k) {
    const d = Dealers.atCasino(k);
    const sec = Math.round(Casino.roundSec(k) * 10) / 10;
    if (!d) return `<div class="dealer-card px"><div class="ic">${portrait(null, k)}</div><div class="dc-mid"><div class="dc-k">本桌荷官</div>
        <div class="dc-nm">${esc(CONFIG_P5.rename.tempDealer)}</div><div class="dc-sub">每局固定 ${sec} 秒・娛樂桌很適合放替補荷官。</div></div>
        <button class="btn btn-gold px dc-swap" data-act="market" data-v="mine">派人 ›</button></div>`;
    const max = d.lv >= Dealers.maxLv(d);
    return `<div class="dealer-card px${rarCls(d)}"><div class="ic">${portrait(d, k)}</div><div class="dc-mid"><div class="dc-k">本桌荷官</div>
        <div class="dc-nm">${esc(Dealers.nameOf(d))}<span class="stars-s">${stars(Dealers.starOf(d))}</span>${rarChip(d)}<span class="spec">${esc(Dealers.specName(Dealers.spOf(d)))}</span>${pen(`data-act="rnDealer" data-id="${d.id}"`)}</div>
        <div class="dc-sub">Lv.${d.lv}・每局 ${sec} 秒${max ? '（最快）' : ''}・${esc(Dealers.specText(d, 'casino'))}</div></div>
        <button class="btn btn-ghost px dc-swap" data-act="market" data-v="mine">換人 ›</button></div>
      ${max ? '' : `<div class="up px" data-row="cdealer"><div class="up-mid"><div class="nm">荷官升級</div><div class="ef">每局 ${sec} 秒 → <b>${Math.round(sec * CONFIG.upgrades.dealer.handTimeMult * 10) / 10} 秒</b></div></div><button class="btn px" data-act="cDealerUp" data-k="cdBtn"></button></div>`}`;
  }
  function updateCasino(sh, k) {
    const el = sh.querySelector('[data-k="cDealer"]');
    if (!el) return;
    // 事件 #19 生效中：「下注上限 ×2（剩 N 分）」小標
    const bb = Casino.betBuff ? Casino.betBuff(k) : 1;
    const bm = bb > 1 ? Game.activeMods().filter(m => m.casino === k && m.betMult).reduce((a, m) => Math.max(a, m.until), 0) : 0;
    const tag = bb > 1 ? `<div class="bet-tag px">下注上限 ×${Math.round(bb * 10) / 10}（剩 ${Math.max(1, Math.ceil((bm - st().clubAgeSec) / 60))} 分）</div>` : '';
    const html = tag + casinoCardHtml(k);
    if (el._html !== html) { el.innerHTML = html; el._html = html; paintPortraits(el); }
    const b = el.querySelector('[data-k="cdBtn"]'), d = Dealers.atCasino(k);
    if (b && d) UI.btnState(b, { cost: Dealers.costOf(d) });
  }

  // ================= 荷官／店員改名（企劃 39-1、39-2、39-5）=================
  let rnOpen = false;
  function openRename(self) {
    // self：{dealer: id}、{staff: k}，或 {cat: 品種}（店貓頁 js/catui.js；同一個視窗，規則在 js/cat.js）
    const cat = self.cat, H = cat ? Object.assign({}, CONFIG_CHARS.hints, { dupName: CONFIG_CATS.text.dupName }) : CONFIG_CHARS.hints;
    const max = cat ? CONFIG_CATS.nickMaxUnits : CONFIG_CHARS.rename.staffMaxUnits;
    const cur = cat ? Cat.nickOf(cat) : self.dealer ? Dealers.nameOf(Dealers.byId(self.dealer)) : Dealers.staffName(self.staff);
    const def = cat ? Cat.defaultName(cat) : Dealers.defaultName(self);
    const checkName = raw => (cat ? Cat.checkName(raw, cat) : Dealers.checkName(raw, self));
    const doRename = raw => (cat ? Cat.rename(cat, raw) : Dealers.rename(self, raw));
    const m = $('#modal');
    m.innerHTML = `
      <div class="ribbon px rn-rib"><canvas class="pxicon" data-icon="pen" width="12" height="12"></canvas><span class="rn-title"></span></div>
      <div class="rn-sub">${cat ? CONFIG_CATS.text.renameSub : '名字會顯示在桌邊、面板和提示裡'}</div>
      <div class="rn-box px"><input class="rn-in" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-label="名字"><button class="rn-clr" data-rn="clear" aria-label="清空">×</button></div>
      <div class="rn-line"><span class="rn-msg"></span><span class="rn-cnt num"></span></div>
      <button class="rn-restore" data-rn="restore"></button>
      <div class="rn-btns"><button class="btn btn-ghost px" data-rn="cancel">取消</button><button class="btn btn-felt px" data-rn="ok">確定</button></div>`;
    m.classList.add('rn');
    m.querySelector('.rn-title').textContent = '幫 ' + cur + ' 改名';
    paintPortraits(m);
    const inp = m.querySelector('.rn-in'), msg = m.querySelector('.rn-msg'), cnt = m.querySelector('.rn-cnt'), ok = m.querySelector('[data-rn=ok]'), box = m.querySelector('.rn-box');
    const restoreBtn = m.querySelector('[data-rn=restore]');
    restoreBtn.textContent = '還原預設名字「' + def + '」';
    restoreBtn.disabled = cur === def;
    inp.value = cur;
    let badShown = false, composing = false;
    function refresh() {
      if (!composing) { const v = inp.value.replace(/[\r\n]/g, ''); const f = Names.fit(v, max); if (f !== inp.value) inp.value = f; }
      const name = Names.clean(inp.value), u = Names.units(name);
      cnt.textContent = Math.ceil(u / 2) + '／' + (max / 2);
      cnt.classList.toggle('full', u >= max - 1);
      const r = checkName(inp.value);
      let err = '', cls = '';
      if (r.err === 'empty' || !name) { err = H.emptyName; cls = 'empty'; }
      else if (r.err === 'char') { err = H.badChar; cls = 'bad'; }
      else if (r.err === 'bad' || badShown) { err = badShown || r.err === 'bad' ? H.badName : ''; cls = 'bad'; }
      else if (r.err === 'dup') { err = H.dupName; cls = 'bad'; }
      // 不雅字：按「確定」才說（和店名一樣），之前只檢查符號、空白、撞名
      if (r.err === 'bad' && !badShown) { err = ''; cls = ''; }
      msg.textContent = err || '最多 ' + (max / 2) + ' 個中文字（英文、數字算半個）';
      msg.className = 'rn-msg ' + (err ? 'err ' + cls : '');
      box.className = 'rn-box px ' + (cls === 'bad' ? 'bad' : cls === 'empty' ? 'empty' : '');
      const off = !!err;
      ok.className = 'btn px ' + (off ? 'btn-off' : 'btn-felt');
      ok.disabled = off;
    }
    inp.addEventListener('compositionstart', () => { composing = true; });
    inp.addEventListener('compositionend', () => { composing = false; refresh(); });
    inp.addEventListener('input', () => { badShown = false; refresh(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
    function submit() {
      if (ok.disabled) return;
      const before = cur;
      const r = doRename(inp.value);
      if (r.err) { if (r.err === 'bad') badShown = true; refresh(); return; }
      close();
      Game.save();
      if (r.name !== before) UI.toast(fill(H.renamed, { name: r.name }));
      UI.refreshSheet();
    }
    function onClick(e) {
      const b = e.target.closest('[data-rn]');
      if (!b) return;
      const a = b.dataset.rn;
      if (a === 'clear') { inp.value = ''; badShown = false; refresh(); inp.focus(); }
      else if (a === 'cancel') close();
      else if (a === 'ok') submit();
      else if (a === 'restore' && !b.disabled) {
        const r = doRename(null);
        if (r.err) { msg.textContent = r.err === 'dup' ? H.dupName : H.badName; msg.className = 'rn-msg err bad'; return; }
        close(); Game.save(); UI.toast(fill(H.renamed, { name: r.name })); UI.refreshSheet();
      }
    }
    function close() {
      m.removeEventListener('click', onClick);
      m.classList.add('hidden'); m.classList.remove('rn');
      $('#modalScrim').classList.add('hidden');
      rnOpen = false;
    }
    m.addEventListener('click', onClick);
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
    UI.hideHint();
    rnOpen = true;
    refresh();
    try { inp.focus(); inp.select(); } catch (e) { /* 忽略 */ }
  }

  // ================= 開除確認視窗（老闆 2026-12-16；樣式同「刪除好友」.modal.del＋.btn-red）=================
  // self：{ dealer: id } 或 { staff: 'manager' }。名字一律 textContent
  let fireOpen = false;
  function openFire(self) {
    let name, pr = '他';
    const extra = [];
    if (self.dealer) {
      const c = Dealers.canFire(self.dealer);
      if (!c.ok) { if (c.why === 'lent') UI.toast('借出中，回來後才能開除'); else if (c.why === 'last') UI.toast('店裡至少要留一位荷官'); return false; }
      const f = Dealers.fireInfo(self.dealer);
      name = f.name; pr = f.pron;
      if (f.rare) extra.push(pr + '是' + (GN()[f.grade] || '稀有') + '荷官，開除後人力市場不一定再遇得到。');
      if (f.ace) extra.push(pr + '是你的王牌荷官，開除後防守會少 ' + f.aceLoss + '%。');
      if (f.at != null) extra.push(Dealers.placeName(f.at) + '會改由' + CONFIG_P5.rename.tempDealer + '發牌。');
    } else {
      if (!st().manager) return false;
      name = Dealers.staffName('manager');
      extra.push('之後你不在時，事件卡就照預設處理。想再請要重新付錢。');
    }
    const m = $('#modal');
    m.innerHTML = `<h3 class="fire-t"></h3><p class="fire-main"></p><div class="fire-extra"></div>
      <div class="row2"><button class="btn btn-ghost px" data-fire="no">取消</button><button class="btn btn-red px" data-fire="yes">開除</button></div>`;
    m.querySelector('.fire-t').textContent = '確定開除 ' + name + '？';
    m.querySelector('.fire-main').textContent = '開除後不會退錢，' + pr + '會離開你的店。';
    const ex = m.querySelector('.fire-extra');
    extra.forEach(t => { const p = document.createElement('p'); p.className = 'fire-warn'; p.textContent = t; ex.appendChild(p); });
    m.classList.add('del');
    const close = () => { m.removeEventListener('click', onClick); m.classList.add('hidden'); m.classList.remove('del'); $('#modalScrim').classList.add('hidden'); $('#modalScrim').classList.remove('del'); fireOpen = false; };
    function onClick(e) {
      const b = e.target.closest('[data-fire]');
      if (!b) return;
      close();
      if (b.dataset.fire !== 'yes') return;
      const ok = self.dealer ? Dealers.fire(self.dealer) : Dealers.fireManager();
      if (!ok) { UI.toast('現在不能開除'); return; }
      pick = null;
      Game.save();
      UI.toast(name + ' 離開了你的店', 'mute');
      if (typeof Scene !== 'undefined' && Scene.render) Scene.render();
      UI.refreshSheet();
    }
    m.addEventListener('click', onClick);
    $('#modalScrim').classList.add('del');
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
    UI.hideHint();
    fireOpen = true;
    return true;
  }

  // ================= 舊存檔轉換說明（Thor 退回 4）=================
  // 讀到舊存檔、荷官熟練度轉成荷官角色時跳一次：小雨幾級、退多少、哪幾桌由誰接手。按「知道了」才清掉。
  function noticeText(N) {
    const lines = [];
    lines.push('荷官改成「角色制」了：每張桌由一位有名字的荷官負責。');
    if (N.oldRain > N.rain) lines.push(`1 號桌由小雨接手（最高 Lv${N.rain}），原本多出來的等級退還 ${Fmt.num(N.refund)} 金幣。`);
    else lines.push(`1 號桌由小雨接手（Lv${N.rain}）。`);
    N.handed.forEach(h => { const r = Dealers.R(h.id); lines.push(`${h.t} 號桌由${r ? r.name : ''}接手（Lv${h.lv}），發牌速度和原本一樣。`); });
    if (N.refund > 0 && !(N.oldRain > N.rain)) lines.push(`超過荷官等級上限的部分，退還 ${Fmt.num(N.refund)} 金幣。`);
    lines.push('沒練過荷官的桌，先由代班荷官顧著；可以到人力市場招募。');
    return lines;
  }
  function checkNotice() {
    const s = st();
    if (!on() || !s || !s.p9Notice || UI.modalOpen() || UI.newsOpen) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;
    const m = $('#modal');
    m.innerHTML = '<div class="ribbon px">荷官改版說明</div><div class="away p9-notice"></div><div class="ask-btns"><button class="btn btn-gold px" data-p9n="ok">知道了</button></div>';
    const box = m.querySelector('.p9-notice');
    noticeText(s.p9Notice).forEach(t => { const p = document.createElement('p'); p.textContent = t; box.appendChild(p); });
    $('#modalScrim').classList.remove('hidden');
    m.classList.remove('hidden');
    UI.hideHint();
    const onClick = e => {
      if (!e.target.closest('[data-p9n]')) return;
      m.removeEventListener('click', onClick);
      m.classList.add('hidden'); $('#modalScrim').classList.add('hidden');
      delete st().p9Notice; delete st().flags.p9Refund; Game.save();
    };
    m.addEventListener('click', onClick);
  }

  // ================= 按鈕 =================
  // 回傳 'render'（要重畫面板）、true（處理了）、false（不是 P9 的按鈕）
  function onAct(act, b, ctx) {
    if (!on()) return false;
    switch (act) {
      case 'market': open(b.dataset.v); return true;
      case 'mkBack': UI.closeSheet(); return true;
      case 'mkTab': tab = b.dataset.v === 'mine' ? 'mine' : 'hire'; pick = null; hold = null; return 'render';
      case 'mkHire': {
        const slot = b.dataset.slot === 'bonus' ? 'bonus' : Number(b.dataset.slot);
        const d = Dealers.hire(slot);
        if (d) { Game.save(); UI.toast(Dealers.nameOf(d) + ' 加入了！' + (d.at == null ? '（替補）' : '（' + Dealers.placeName(d.at) + '）')); }
        return 'render';
      }
      case 'mkSort': setSort(b.dataset.v); pick = null; hold = null; return 'render';
      case 'mkPick': pick = pick && pick.id === b.dataset.id ? null : { id: b.dataset.id }; return 'render';
      case 'mkFor': pick = pick && pick.at === b.dataset.at ? null : { at: b.dataset.at }; return 'render';
      case 'mkPlace': {
        const v = b.dataset.at;
        const at = v === 'bench' ? null : /^\d+$/.test(v) ? Number(v) : v;
        if (Dealers.assign(b.dataset.id, at)) { Game.save(); pick = null; hold = null; if (typeof Scene !== 'undefined' && Scene.render) Scene.render(); }
        return 'render';
      }
      case 'mkUp': {
        const d = Dealers.byId(b.dataset.id), order = rosterRows().map(rowKey);
        if (d && Dealers.buyLevel(d)) { hold = order; Game.save(); }
        else if (d) UI.toast(d.lv >= Dealers.maxLv(d) ? '已滿級' : Dealers.isLent(d) ? '外借中，回來後才能升級' : '金幣不夠');
        return 'render';
      }
      case 'rnDealer': openRename({ dealer: b.dataset.id }); return true;
      case 'rnStaff': openRename({ staff: b.dataset.k2 }); return true;
      case 'fireAsk': openFire({ dealer: b.dataset.id }); return true;
      case 'fireMgrAsk': openFire({ staff: 'manager' }); return true;
      case 'mgrMode': case 'mgrLog': return typeof MgrUI !== 'undefined' ? MgrUI.onAct(act, b) : false;   // 企劃 15 經理卡
      case 'hireMgr': if (Dealers.hireManager()) { Game.save(); UI.toast(Dealers.staffName('manager') + ' 加入了！'); } return 'render';
      case 'cDealerUp': { const d = ctx != null ? Dealers.atCasino(ctx) : null; if (d && Dealers.buyLevel(d)) Game.save(); return 'render'; }
    }
    return false;
  }

  // ================= 橫幅大提示（P9 修正 2）=================
  // 沿用大底池的大字樣式（.bigpot／.bp-t／.bp-x／.bp-v）：固定在地圖上方、不擋點擊（pointer-events:none）、
  // 幾秒後自動消失；同時好幾則就排隊，一則播完才出下一則（不重疊）
  const bnQ = [];
  let bnEl = null, bnTimer = 0;
  function banner(b) {
    bnQ.push(b);
    if (!bnEl && !bnTimer) nextBanner();
  }
  function nextBanner() {
    bnTimer = 0;
    const b = bnQ.shift();
    const map = $('#map');
    if (!b || !map) return;
    const B = CONFIG_CHARS.banner;
    const el = document.createElement('div');
    const reduced = typeof Scene !== 'undefined' && Scene.reducedMotion;
    if (b.suit && typeof SuitPx !== 'undefined') {
      // P13e 花色貴客：大字＝花色＋名字（換花色色）；兩位同時／方塊＋梅花多一條米白小條（美術規範 18-3）
      const S = SuitPx.SUITS[b.suit];
      el.className = 'bigpot banner suit ' + b.suit;
      el.innerHTML = `<div class="bp-t${reduced ? '' : ' pop'}"><i class="sgl ${b.suit}">${S.ch}</i>${esc(b.title || S.name)}</div><div class="bp-x">${esc(b.sub)}</div>`
        + (b.v ? `<div class="bp-v num">${esc(b.v)}</div>` : '') + (b.x2 || []).map(t => `<br><div class="bp-x2">${esc(t)}</div>`).join('');
    } else {
      el.className = 'bigpot banner ' + (b.kind === 'legend' ? 'royal legend' : 'rival');
      el.innerHTML = `<div class="bp-t${reduced ? '' : ' pop'}">${esc(b.title)}</div><div class="bp-x">${esc(b.sub)}</div>` + (b.v ? `<div class="bp-v num">${esc(b.v)}</div>` : '');
    }
    map.appendChild(el);
    bnEl = el;
    setTimeout(() => {
      el.remove();
      if (bnEl === el) bnEl = null;
      bnTimer = setTimeout(nextBanner, B.gapSec * 1000);
    }, B.showSec * 1000);
  }

  // ================= 事件通知（Bus）=================
  function init() {
    if (!on()) return;
    const H = CONFIG_CHARS.hints;
    Bus.on('bossTreat', e => { if (typeof Scene !== 'undefined') Scene.bigText(e.ti, H.bossTreat); });
    Bus.on('rivalMeet', () => banner({ title: H.rivalTitle, sub: H.rivalFirst, kind: 'rival' }));
    Bus.on('legendArrive', () => banner({ title: H.legendInTitle, sub: H.legendArrive, kind: 'legend' }));
    Bus.on('legendLeave', e => banner({ title: H.legendOutTitle, sub: H.legendLeave, kind: 'legend', v: e && e.coins > 0 ? '+' + Fmt.round(e.coins) : '' }));
    // 舊存檔轉換說明：讀檔後（沒有其他視窗時）跳一次
    setInterval(checkNotice, 1000);
  }

  return {
    init, banner, get bannerShown() { return bnEl ? bnEl.querySelector('.bp-t').textContent : null; }, get bannerQueue() { return bnQ.length; },
    checkNotice, noticeText, tableCardHtml, updateTableCard, dealerRowState, open, render, clubItems, managerHtml, updateClub, updateCasino, onAct, openRename, openFire, paintPortraits,
    get tab() { return tab; }, get rnOpen() { return rnOpen; }, get fireOpen() { return fireOpen; },
  };
})();
