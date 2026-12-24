// P12a 踢館畫面：俱樂部分頁「防守」那一列、防守面板（總防守條、保全卡、王牌荷官卡、保險箱、紀錄分頁）、王牌荷官選擇清單
// 規格：docs/企劃/7_踢館.md 第 57、58、64、65 節；畫面：docs/美術規範.md 第 16-7 節、design/mockup-raid.html（RAID-6、RAID-7）
// 別人的名字之後（P12b 紀錄）一律 textContent；這裡只有自己的荷官名字，照 P9 用 esc()
const RaidUI = (() => {
  const st = () => Game.S;
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => typeof RaidGame !== 'undefined' && RaidGame.on() && !!st() && !!st().raid;
  const C = () => CONFIG_RAID;
  const KINDS = ['defense', 'defAce'];
  const GN = () => (typeof CONFIG_GRADE !== 'undefined' ? CONFIG_GRADE.names : {});
  const rarCls = g => (g && g !== 'common' ? ' rar-' + g : '');
  const rarChip = g => (g && g !== 'common' ? `<span class="rar-chip">${esc(GN()[g] || '')}</span>` : '');
  const stars = n => '★'.repeat(n);
  const shieldIc = (w, h) => `<canvas data-ricon="shield" width="8" height="9" style="width:${w}px;height:${h}px"></canvas>`;
  const portrait = d => `<canvas class="dl-pic" data-dl="${esc(d.id)}@${d.at == null ? '' : esc(d.at)}" width="16" height="14"></canvas>`;
  // h:mm（保護中、外借倒數）
  const hm = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  let seg = 'in';   // 紀錄分頁：in＝被踢館紀錄、out＝我的踢館

  // ================= 俱樂部分頁的一列 =================
  function clubRow() {
    if (!on()) return '';
    if (!RaidGame.unlocked()) {
      return `<div class="up px locked-row" data-row="raid"><div class="ic px"><canvas data-icon="lock" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div class="up-mid"><div class="nm">防守</div><div class="ef">請保全、挑王牌荷官，別人來踢館時比較難贏</div></div><span class="lock-cond">名氣段位 ${C().unlockFameLv} 開放</span></div>`;
    }
    const df = RaidGame.defense(), sh = RaidGame.shieldLeftMs(), d = RaidGame.aceDealer();
    const right = sh > 0 ? `<span class="lock-cond def-cond num">保護中 ${hm(sh)}</span>` : `<span class="lock-cond def-cond num">−${df.total}%</span>`;
    const dot = RaidGame.unseen() > 0 ? '<i class="dotnew"></i>' : '';   // P12b 紅點：底部分頁 → 這一格 → 分頁數字 → 每列「新」
    return `<button class="up px p4row" data-act="raidOpen" data-row="raid">${dot}<div class="ic px">${shieldIc(26, 29)}</div>
      <div class="up-mid"><div class="nm">防守</div><div class="ef">保全 ${esc(RaidGame.guardName())} Lv${RaidGame.guardLv()}・王牌荷官 ${d ? esc(Dealers.nameOf(d)) : '還沒挑'}</div></div>${right}</button>`;
  }

  // ================= 防守面板 =================
  function totalHtml(df) {
    const cap = C().defense, free = cap.freeCap, tot = cap.totalCap;
    let cells = '';
    for (let i = 0; i < tot; i++) {
      const cls = i < df.guard ? 'dg' : i < df.guard + df.ace ? 'da' : i >= free ? 'dx' : '';   // 不用 .x（關閉鈕的 class）
      cells += `<i${cls ? ` class="${cls}"` : ''}></i>`;
    }
    return `<div class="dp-total px" data-k="rTotal">
      <div class="h"><span>對方勝率</span><b class="num">−${df.total}%</b><small>（免費最多 −${free}%）</small></div>
      <div class="dbar" style="grid-template-columns:repeat(${tot},1fr)">${cells}<span class="cap14" style="left:calc(${free / tot * 100}% - 1px)"></span></div>
      <div class="dlbl"><span class="a">0</span><span class="b" style="left:${free / tot * 100}%">${free}<br>免費上限</span><span class="c">${tot}<br>史詩以上才有</span></div>
      <div class="dleg"><span><i style="background:var(--def)"></i>保全 −${df.guard}%</span><span><i style="background:#8BD8F0"></i>王牌荷官 −${df.ace}%</span></div>
    </div>`;
  }
  function guardHtml() {
    const lv = RaidGame.guardLv(), g = RaidGame.guardGrade(), pct = RaidGame.guardPct(), max = RaidGame.guardGradeMax();
    const next = lv < max ? `下一級：對方勝率 −${pct}% → <span class="g">−${RaidGame.guardPct(lv + 1)}%</span>` : '已經是最高等級';
    const nm = lv > 0 ? `${esc(RaidGame.guardName())} Lv${lv} <span class="v num">−${pct}%</span>` : `${esc(RaidGame.guardName())} <span class="v0">還沒請</span>`;
    return `<div class="dcard px${rarCls(g)}" data-k="rGuard">
      <div class="pic"><canvas data-rguard="${Math.max(1, lv)}" width="12" height="16"${lv > 0 ? '' : ' style="opacity:.35"'}></canvas></div>
      <div class="t"><div class="k">保全</div><div class="nm">${nm}${rarChip(g)}</div><div class="s">${next}</div></div>
      <button class="btn px" data-act="raidGuardUp" data-k="rGuardBtn"></button>
    </div>`;
  }
  function aceHtml() {
    const d = RaidGame.aceDealer();
    if (!d) return `<div class="dcard px" data-k="rAce">
      <div class="pic dl"></div>
      <div class="t"><div class="k">王牌荷官</div><div class="nm">還沒挑</div><div class="s mute">挑一位荷官坐鎮，對方勝率會降低</div></div>
      <button class="btn btn-felt px" data-act="raidAcePick">挑一位</button></div>`;
    const g = Dealers.gradeOf(d), lent = RaidGame.isLent(d);
    const sub = lent ? `<span class="w">外借中，暫時 0%</span>・還有 ${typeof Help !== 'undefined' ? Help.fmtLeft(Help.lendLeftMs()) : ''} 回來`
      : `Lv${d.lv}・照樣上桌發牌`;
    return `<div class="dcard px${rarCls(g)}" data-k="rAce">
      <div class="pic dl">${portrait(d)}</div>
      <div class="t"><div class="k">王牌荷官</div><div class="nm one"><span class="nmt">${esc(Dealers.nameOf(d))}</span><span class="stars-s">${stars(Dealers.starOf(d))}</span>${rarChip(g)} <span class="v num${lent ? ' off' : ''}">−${RaidGame.dealerPct(d, true)}%</span></div><div class="s one">${sub}</div></div>
      <button class="btn btn-ghost px" data-act="raidAcePick">換人</button></div>`;
  }
  function defenseHtml() {
    const df = RaidGame.defense(), sh = RaidGame.shieldLeftMs();
    const shield = sh > 0
      ? `<div class="dshield px">${shieldIc(16, 18)}保護中，還剩 <span class="num">${hm(sh)}</span><small>這段時間只有來復仇的能踢你</small></div>`
      : `<div class="dshield off px">${shieldIc(16, 18)}沒有保護<small>被踢館成功後保護 ${C().limits.shieldHours} 小時</small></div>`;
    const un = RaidGame.unseen();
    return `<div class="page-head"><div class="ph-row"><button class="back px" data-act="raidBack" data-v="club" aria-label="返回">‹</button>
        <div><h2>防守</h2><div class="ph-sub">別人來踢館時，降低對方的勝率</div></div></div></div>
      <div class="dp" data-raid="defense">
        ${shield}
        ${totalHtml(df)}
        ${guardHtml()}
        ${aceHtml()}
        <div class="dsafe px" data-k="rSafe"><canvas data-ricon="safe" width="10" height="10"></canvas><div>保險箱 <b class="num">${Fmt.num(RaidGame.vault())}</b>（7 天營運費），這些錢不會被贏走。</div></div>
        <div class="lseg"><button class="${seg === 'in' ? 'on' : ''}" data-act="raidSeg" data-v="in">被踢館紀錄${un > 0 ? `<span class="seg-n num">${un}</span>` : ''}</button><button class="${seg === 'out' ? 'on' : ''}" data-act="raidSeg" data-v="out">我的踢館</button></div>
        <div class="lg-list" data-k="rLog"></div>
      </div>`;
  }
  function updateDefense(sh) {
    const b = sh.querySelector('[data-k="rGuardBtn"]');
    if (!b) return;
    const s = RaidGame.guardState(), lv = RaidGame.guardLv();
    if (s.why === 'max') UI.btnState(b, { disabledText: '已滿級' });
    else if (s.why === 'tier') UI.btnState(b, { disabledText: '名氣段位 ' + s.needTier, sub: '可以再升級' });
    else UI.btnState(b, { cost: s.cost, label: lv > 0 ? '升級' : '請保全', col: true });
  }

  // ================= 王牌荷官選擇清單（畫面 7）=================
  function aceListHtml() {
    const cur = RaidGame.aceId();
    const rows = RaidGame.aceCandidates().map(d => {
      const g = Dealers.gradeOf(d), lent = RaidGame.isLent(d), pct = RaidGame.dealerPct(d, true), sel = d.id === cur;
      const where = d.at == null ? '休息中' : Dealers.placeName(d.at);
      const sub = lent ? `<span class="w">外借中，暫時 0%</span>・還有 ${typeof Help !== 'undefined' ? Help.fmtLeft(Help.lendLeftMs()) : ''} 回來` : `Lv${d.lv}・${where}`;
      return `<button class="ace px${sel ? ' on' : ''}${lent ? ' lent' : ''}${rarCls(g)}" data-act="raidSetAce" data-id="${esc(d.id)}">
        <div class="ic">${portrait(d)}</div>
        <div class="t"><div class="nm">${esc(Dealers.nameOf(d))}<span class="stars-s">${stars(Dealers.starOf(d))}</span>${rarChip(g)}${lent ? '<span class="lenttag">外借中</span>' : ''}</div><div class="sub">${sub}</div></div>
        <span class="val num">−${pct}%</span><span class="chk">${sel ? '✓' : ''}</span></button>`;
    }).join('');
    return `<div class="page-head"><div class="ph-row"><button class="back px" data-act="raidBack" data-v="defense" aria-label="返回">‹</button>
        <div><h2>挑王牌荷官</h2><div class="ph-sub">挑一位荷官坐鎮，對方勝率會降低</div></div></div></div>
      <div class="dp" data-raid="defAce">
        <div class="dsafe def px">坐鎮的荷官照樣上桌發牌。不收錢，隨時可以換。</div>
        <div class="ace-list">${rows || '<div class="r-empty px">還沒有荷官</div>'}</div>
        ${cur ? '<button class="btn btn-ghost px r-noace" data-act="raidSetAce" data-id="">不要王牌荷官</button>' : ''}
        <div class="r-note">防守 ＝ 星等（1／2／3）＋ 等級 × 0.4（無條件捨去）＋ 稀有 +1，每項最多 −${C().defense.itemCapByGrade.rare}%。<br>代班荷官、借來的客座荷官不會出現在這裡。</div>
      </div>`;
  }

  // =====================================================================
  // P12b 踢館入口、派遣視窗、過場、結果卡、被踢館小卡、紀錄（美術規範 16-2～16-6、16-9）
  // 別人的店名一律 textContent（el() 的 text 參數）
  // =====================================================================
  const T = () => C().text;
  const $ = s => document.querySelector(s);
  const app = () => $('#app');
  const P = () => C().proto;
  const el = (tag, cls, text, attrs) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (attrs) Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k]));
    return e;
  };
  const ricon = (name, w, h, cw, ch) => { const c = el('canvas', 'pxicon', null, { width: cw, height: ch }); c.dataset.ricon = name; c.style.cssText = `width:${w}px;height:${h}px`; return c; };
  const gmbCv = (kind, bust, w, h) => { const c = el('canvas', 'pxicon', null, { width: bust ? 16 : 12, height: 16 }); c.dataset.gmb = kind; if (bust) c.dataset.bust = '1'; c.style.cssText = `width:${w}px;height:${h}px`; return c; };
  const gName = k => (C().gamblers[k] || {}).name || '';
  const gameName = s => T().games[s] || T().games.bac;
  // P13b 玩法小圖示（14×14，設計稿 f4）：紀錄、結果卡、被踢館通知用
  const gameIc = (s, w) => { const c = el('canvas', 'pxicon gic', null, { width: 14, height: 14 }); c.style.cssText = `width:${w || 14}px;height:${w || 14}px`; try { Px.paintIcon(c, T().games[s] ? s : 'bac'); } catch (e) { /* 沒有這個圖示就留空 */ } return c; };
  const gameTag = s => { const t = el('span', 'gtag'); t.appendChild(gameIc(s, 14)); t.appendChild(document.createTextNode(gameName(s))); return t; };
  const reduced = () => typeof Scene !== 'undefined' && !!Scene.reducedMotion;
  // 文案裡的 {club} 等換成元素（店名用 textContent）；map 的值：字串＝一般字，{ t, c }＝包在 <b class=c>
  function rich(tpl, map) {
    const f = document.createDocumentFragment();
    String(tpl).split(/(\{\w+\})/).forEach(part => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m || map[m[1]] == null) { if (part) f.appendChild(document.createTextNode(part)); return; }
      const v = map[m[1]];
      if (typeof v === 'object') f.appendChild(el('b', v.c || null, v.t)); else f.appendChild(document.createTextNode(String(v)));
    });
    return f;
  }
  const fillT = (tpl, map) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : m));

  // ---- 不能踢的原因（企劃 54-3）：固定條件灰、暫時不行橘、保護中青 ----
  const FIXED = ['tier', 'bind', 'old', 'newbie', 'noCasino'];
  const whyCls = w => (w === 'shield' ? 'sh' : FIXED.includes(w) ? 'lock' : '');
  const whyText = b => (b.why === 'shield' ? fillT(T().why.shield, { left: hm(b.left) }) : T().why[b.why] || '');

  // ---- 入口鈕（排行榜每列、好友小卡、參觀列）----
  const pubs = new Map();   // uid → 對方公開資料（點鈕時用）
  // ctx：'rank'（列裡面：span role=button data-act）｜'card'（data-h）｜'visit'（data-v）；回傳 { k, w, why } 或 null（自己、沒開）
  function kickEl(p, ctx) {
    if (!on() || !p || !p.uid) return null;
    const b = RaidGame.block(p);
    if (!b) return null;
    if (ctx === 'rank' && b.why === 'tier') return null;   // 段位 < 3：排行榜不放鈕（小卡、參觀列才顯示原因）
    pubs.set(p.uid, p);
    const k = el(ctx === 'rank' ? 'span' : 'button', 'kick px' + (ctx === 'rank' ? '' : ' lg') + (b.why === 'shield' ? ' sh' : b.why ? ' off' : ''));
    if (ctx === 'rank') { k.setAttribute('role', 'button'); k.dataset.act = 'raidKick'; }
    else if (ctx === 'visit') k.dataset.v = 'kick';
    else k.dataset.h = 'kick';
    k.dataset.uid = p.uid;
    k.dataset.why = b.why || '';
    if (b.why === 'shield') { k.appendChild(ricon('shield', 14, 16, 8, 9)); k.appendChild(el('span', 'num', hm(b.left))); }
    else if (b.why === 'busy') k.textContent = '…';
    else { if (ctx !== 'rank') { const f = ricon('fist', 16, 16, 8, 8); f.classList.add('fist'); k.appendChild(f); } k.appendChild(document.createTextNode('踢館')); }
    const w = b.why ? el('div', 'why ' + whyCls(b.why), whyText(b)) : null;
    return { k, w, why: b.why };
  }
  // 排行榜上方「踢館：今天還能踢 N 次　05:00 重置」（自己段位 < 3 不顯示）
  function kickInfoEl() {
    if (!on() || st().fameTierLv < C().unlockFameLv) return null;
    const d = el('div', 'kickinfo px');
    d.append(ricon('fist', 16, 16, 8, 8), document.createTextNode('踢館：今天還能踢 '), el('b', 'num', String(RaidGame.leftToday())), document.createTextNode(' 次'), el('span', 'r', '05:00 重置'));
    return d;
  }
  // 排行榜、好友頁、參觀列重畫用的 key（保護倒數每分鐘變一次；錢的數量級變了也重畫）
  const kickKey = () => (on() ? [RaidGame.ver, RaidGame.sending, Math.floor(Date.now() / 60000), st().fameTierLv >= C().unlockFameLv, Math.floor(Math.log10(Math.max(1, st().coins)) * 20)].join(',') : '');
  // 點了踢館鈕：不能踢 → 跳原因；可以 → 開派遣視窗（回傳 true＝開了）
  function kickClick(uid, p) {
    if (!on()) return false;
    p = p || pubs.get(uid);
    if (!p) return false;
    pubs.set(uid, p);
    const b = RaidGame.block(p);
    if (!b) return false;
    if (b.why) { UI.toast(whyText(b), b.why === 'shield' ? 'mute' : 'warn'); return false; }
    openDispatch(uid, null, p);
    return true;
  }

  // ---- P12c 稱號標記（美術規範 16-8）：皇冠＝本週踢館王、盾牌＝本週最強防守 ----
  // 只放圖示（16px）：排行榜列、參觀列標題、紀錄店名後面；兩個都有＝皇冠在前、盾牌在後。回傳 DocumentFragment（沒有稱號＝空的）
  function titleIcons(uid) {
    const f = document.createDocumentFragment();
    const t = on() ? RaidGame.titleOf(uid) : null;
    if (!t) return f;
    if (t.king) { const c = ricon('crown', 16, 16, 8, 8); c.classList.add('ttl'); c.title = C().titles.king.name; f.appendChild(c); }
    if (t.guard) { const c = ricon('shield', 16, 18, 8, 9); c.classList.add('ttl'); c.title = C().titles.guard.name; f.appendChild(c); }
    return f;
  }
  // 小牌（圖示 14px＋字 11px）：好友小卡店名後面、派遣視窗標題上一行。沒有稱號＝null
  function titleChips(uid) {
    const t = on() ? RaidGame.titleOf(uid) : null;
    if (!t) return null;
    const w = el('span', 'ttl-chips');
    if (t.king) { const s = el('span', 'ttl-chip king'); s.appendChild(ricon('crown', 14, 14, 8, 8)); s.appendChild(document.createTextNode(C().titles.king.name)); w.appendChild(s); }
    if (t.guard) { const s = el('span', 'ttl-chip guard'); s.appendChild(ricon('shield', 14, 16, 8, 9)); s.appendChild(document.createTextNode(C().titles.guard.name)); w.appendChild(s); }
    return w;
  }
  // 名字（會截斷）＋稱號圖示（不截斷）：<span class="ttl-nm"><span class="t">名字</span>圖示</span>
  function nameWithTitle(cls, name, uid) {
    const w = el('span', 'ttl-nm' + (cls ? ' ' + cls : ''));
    w.appendChild(el('span', 't', name));
    w.appendChild(titleIcons(uid));
    return w;
  }
  const titleKey = () => { const t = on() ? RaidGame.titlesNow() : null; return t ? t.w + ':' + t.king + ':' + t.guard : ''; };

  // ---- 共用：一層蓋在畫面上的容器（z-index 10，比好友小卡、參觀畫面高；比提示條、toast 低）----
  function layer(cls) {
    const w = el('div', 'raid-layer ' + (cls || ''));
    app().appendChild(w);
    return w;
  }

  // ================= 派遣視窗（美術規範 16-3）=================
  let D = null;   // { uid, rv（被踢紀錄那筆或 null）, p, kind, style, root, state:'loading'|'ok'|'send', key }
  function openDispatch(uid, rvEntry, hint) {
    closeDispatch();
    const root = layer('dsp-wrap');
    D = { uid, rv: rvEntry || null, p: null, kind: null, style: st().raid.style, root, state: 'loading', key: '', name: (hint && hint.name) || (rvEntry && rvEntry.fromName) || '' };
    root.addEventListener('click', onDspClick);
    drawDispatch();
    const my = D;
    // P12 補充 2：復仇鈕按下去時已經重讀過保護（hint.shieldFresh）→ 這裡不再讀一次
    Promise.all([Social.fetchVisit(uid), hint && hint.shieldFresh ? null : RaidGame.loadShield(uid)]).then(([p]) => {
      if (D !== my) return;
      if (!p) { UI.toast('讀不到這間俱樂部，請稍後再試', 'warn'); closeDispatch(); return; }
      pubs.set(uid, p);
      const b = RaidGame.block(p, !!my.rv);
      if (!b || b.why) { if (b) UI.toast(whyText(b), b.why === 'shield' ? 'mute' : 'warn'); closeDispatch(); return; }
      if (my.rv) { const s = RaidGame.rvState(my.rv); if (!s || s.k !== 'ok') { UI.toast(rvWhy(s), 'mute'); closeDispatch(); return; } }
      my.p = p; my.name = p.name; my.state = 'ok';
      my.style = RaidGame.pickStyle(p, my.style);   // P12 修正：預設選對方有開的那種娛樂桌
      my.kind = pickKind(RaidGame.offers(p, !!my.rv));
      drawDispatch();
    }, () => { if (D === my) { UI.toast(T().failNet, 'warn'); closeDispatch(); } });
  }
  // 預設選上次的賭客；付不起就往下（便宜的）找付得起的
  function pickKind(offs) {
    const order = C().order, want = RaidGame.lastKind || 'pro';
    for (let i = order.indexOf(want); i >= 0; i--) if (offs[i] && offs[i].ok) return order[i];
    const any = offs.find(o => o.ok);
    return any ? any.kind : order[0];
  }
  function closeDispatch() { if (D) { D.root.remove(); D = null; } }
  function drawDispatch() {
    if (!D) return;
    const rv = !!D.rv, r = D.root;
    const offs = D.p ? RaidGame.offers(D.p, rv) : [];
    const rs = rv ? RaidGame.rvState(D.rv) : null;
    const key = [D.state, D.kind, D.style, offs.map(o => o.ok + ':' + o.fee).join(','), RaidGame.leftToday(), rs ? Math.floor((rs.left || 0) / 60000) : '', titleKey()].join('|');
    if (key === D.key) return;
    D.key = key;
    r.textContent = '';
    r.appendChild(el('div', 'raid-dim', null, { 'data-d': 'close' }));
    const box = el('div', 'dsp px' + (rv ? ' rv' : ''));
    box.appendChild(el('div', 'grab'));
    const h = el('div', 'dsp-h');
    const t = el('div', 't');
    const chips = titleChips(D.uid);
    if (chips) { chips.classList.add('dsp-ttl'); t.appendChild(chips); }
    const h3 = el('h3');
    h3.appendChild(el('span', 'k', rv ? T().rvTitle : T().title));
    h3.appendChild(el('span', 'cn', D.name || ''));
    if (rv) h3.appendChild(el('span', 'rvtag', '復仇'));
    t.appendChild(h3);
    h.appendChild(t);
    h.appendChild(el('button', 'xx', '×', { 'data-d': 'close', 'aria-label': '關閉' }));
    box.appendChild(h);
    if (D.state === 'loading') {
      box.appendChild(el('div', 'r-empty px dsp-load', '讀取對方的店…'));
      r.appendChild(box);
      return;
    }
    const p = D.p, df = Raid.clampDef(p.df);
    const stats = el('div', 'dsp-stats');
    stats.innerHTML = `<div class="cash"><small>對方現金</small><b class="num">${Fmt.num(p.cash)}</b></div><div class="safe"><small>保險箱</small><b class="num">${Fmt.num(RaidGame.vaultOf(p))}</b></div><div class="df"><small>防守</small><b class="num">−${df}%</b></div>`;
    box.appendChild(stats);
    if (rv) {
      const n = el('div', 'dsp-note rvn');
      n.appendChild(ricon('clock', 14, 14, 7, 7));
      n.appendChild(document.createTextNode(fillT(T().rvLeft, { t: hm(rs && rs.left || 0) }) + '・不算進每天 ' + C().limits.perDay + ' 次'));
      box.appendChild(n);
    }
    const seg = el('div', 'style-seg');
    // P12 修正（老闆）：對方沒開的那種娛樂桌 → 按鈕變灰、點不到，下面小字寫原因
    const okSt = RaidGame.stylesOf(p);
    C().styles.forEach(sy => {
      const open = okSt.includes(sy);
      const b = el('button', 'px' + (open ? (D.style === sy ? ' on' : '') : ' lock'), null, { 'data-d': 'style', 'data-s': sy });
      if (!open) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
      const nm = el('span', 'nm'); nm.appendChild(el('i', 'sw-' + sy)); nm.appendChild(document.createTextNode(gameName(sy)));
      b.appendChild(nm);
      if (!open) b.appendChild(el('small', null, (T().styleLocked && T().styleLocked[sy]) || ''));
      seg.appendChild(b);
    });
    box.appendChild(seg);
    const list = el('div', 'gmb-list');
    offs.forEach(o => {
      const b = el('button', 'gmb px k-' + o.kind + (o.kind === D.kind ? ' on' : '') + (o.ok ? '' : ' off'), null, { 'data-d': 'kind', 'data-k': o.kind });
      const pic = el('div', 'pic'); pic.appendChild(gmbCv(o.kind, true, 64, 64));
      const mid = el('div', 'mid');
      const gn = el('div', 'gn', gName(o.kind));
      gn.appendChild(el('small', null, '拿現金 ' + Math.round(C().gamblers[o.kind].take * 1000) / 10 + '%'));
      mid.appendChild(gn);
      const pz = el('div', 'prize num'); pz.appendChild(el('small', null, '獎金')); pz.appendChild(document.createTextNode(Fmt.num(o.prize)));
      mid.appendChild(pz);
      const fe = el('div', 'fee num', '出場費 ');
      if (rv) { fe.appendChild(el('s', null, Fmt.num(o.full))); fe.appendChild(document.createTextNode(' ' + Fmt.num(o.fee))); fe.appendChild(el('span', 'half', '半價')); }
      else fe.appendChild(document.createTextNode(Fmt.num(o.fee)));
      mid.appendChild(fe);
      const rt = el('div', 'rate');
      rt.appendChild(el('b', 'num', o.rate + '%'));
      rt.appendChild(el('small', null, '勝率'));
      const bar = el('div', 'bar'); const bi = el('i'); bi.style.width = o.rate + '%'; bar.appendChild(bi); rt.appendChild(bar);
      rt.appendChild(el('small', null, o.df ? '基本 ' + o.base + '% −' + o.df : '對方沒防守'));
      b.append(pic, mid, rt);
      if (!o.ok) b.appendChild(el('span', 'poor', '錢不夠・還差 ' + Fmt.num(o.short)));
      list.appendChild(b);
    });
    box.appendChild(list);
    box.appendChild(el('div', 'dsp-foot', T().foot));
    const go = el('div', 'dsp-go');
    const left = el('div', 'left');
    if (rv) { left.appendChild(el('b', null, '復仇')); left.appendChild(document.createTextNode('不算次數')); }
    else { left.appendChild(document.createTextNode('今天還能踢')); left.appendChild(el('b', 'num', RaidGame.leftToday() + ' 次')); }
    const cur = offs.find(o => o.kind === D.kind);
    const send = D.state === 'send';
    const btn = el('button', 'btn px ' + (cur && cur.ok && !send ? 'btn-gold' : 'btn-off'), send ? T().why.busy : '出發！', { 'data-d': 'go' });
    if (!send && cur) btn.appendChild(el('small', null, '出場費 ' + Fmt.num(cur.fee)));
    go.append(left, btn);
    box.appendChild(go);
    r.appendChild(box);
    RaidPx.paint(r);
  }
  function onDspClick(e) {
    const b = e.target.closest('[data-d]');
    if (!b || !D) return;
    const a = b.dataset.d;
    if (a === 'close') { if (D.state !== 'send') closeDispatch(); return; }
    if (D.state !== 'ok') return;
    if (a === 'style') { if (b.disabled || !RaidGame.stylesOf(D.p).includes(b.dataset.s)) return; D.style = b.dataset.s; drawDispatch(); return; }
    if (a === 'kind') {
      const o = RaidGame.offers(D.p, !!D.rv).find(x => x.kind === b.dataset.k);
      if (o && !o.ok) { UI.toast('錢不夠・還差 ' + Fmt.num(o.short), 'warn'); return; }
      D.kind = b.dataset.k; drawDispatch(); return;
    }
    if (a === 'go') go();
  }
  async function go() {
    const my = D;
    const o = RaidGame.offers(my.p, !!my.rv).find(x => x.kind === my.kind);
    if (!o || !o.ok) { UI.toast(T().why.coins, 'warn'); return; }
    my.state = 'send'; drawDispatch();
    const res = await RaidGame.dispatch(my.p, my.kind, my.style, my.rv);
    if (D === my) closeDispatch();
    if (!res.ok) {
      const msg = res.err === 'banned' ? LiveUI.BLOCK_TXT : res.err === 'shield' ? T().failShield : res.err === 'full' ? T().failFull : res.err === 'used' ? T().failUsed : res.err === 'hit' ? T().failHit : res.err === 'net' || res.err === 'user' ? T().failNet
        : res.err === 'denied' ? T().failDenied : res.err === 'other' ? fillT(T().failOther, { code: res.code || '?' }) : res.err === 'style' ? T().failStyle
        : res.err === 'rvOver' ? T().rvOver
        : (res.err === 'rvGone' || res.err === 'rvSent' || res.err === 'pubCash' || res.err === 'pubTier' || res.err === 'pubGone') ? T()[res.err]   // P12 補充 2b
        : (T().why[res.err] || T().failNet);
      UI.toast(msg, 'warn');
      return;
    }
    res.name = my.name;
    if (reduced()) showResult(res); else playCut(res);
  }

  // ================= 過場（美術規範 16-5；約 3 秒、點一下跳過；寫入成功後才播）=================
  let cut = null;
  function playCut(res) {
    const root = layer('cut-wrap');
    const c = el('div', 'cut');
    const top = el('div', 'cut-top');
    top.appendChild(el('div', 'k', (res.rv ? '復仇' : '踢館') + '・' + gName(res.kind) + '・' + gameName(res.style)));
    top.appendChild(el('div', 'c', res.name || ''));
    c.appendChild(top);
    const stg = el('div', 'cut-st');
    const cv = el('canvas', 'stage', null, { width: 180, height: 150 });
    stg.appendChild(cv);
    const h = res.hands;
    const score = el('div', 'cut-score hidden');
    // 三公、妞妞寫牌型（「三公」「雙公 8」「牛七」「無牛」）；百家樂、21 點照舊寫點數
    if (h.la != null) score.append(el('span', null, '你 ' + h.la), el('span', null, '對方 ' + h.lb));
    else score.append(el('span', null, '你 ' + h.sa + ' 點'), el('span', null, '對方 ' + h.sb + ' 點'));
    stg.appendChild(score);
    const stamp = el('div', 'cut-stamp hidden' + (res.win ? '' : ' lose'), res.win ? '贏了！' : '輸了…');
    stg.appendChild(stamp);
    c.appendChild(stg);
    const bar = el('div', 'cut-bar'); const bi = el('i'); bar.appendChild(bi); c.appendChild(bar);
    c.appendChild(el('button', 'cut-skip px', '跳過 ›'));
    root.appendChild(c);
    const g = cv.getContext('2d');
    const o = { kind: res.kind, style: res.style, win: res.win, ad: res.ad || null, guardLv: res.gl || 0, hands: h };
    const sec = C().anim.sec, t0 = performance.now();
    cut = { root, res };
    const end = () => { if (!cut || cut.root !== root) return; root.remove(); cut = null; showResult(res); };
    root.addEventListener('click', end);
    (function loop() {
      if (!cut || cut.root !== root) return;
      const t = Math.min(sec, (performance.now() - t0) / 1000);
      try { RaidPx.drawRaidCut(g, t, o); } catch (e) { end(); return; }
      score.classList.toggle('hidden', t < 2.0);
      stamp.classList.toggle('hidden', t < 2.4);
      bi.style.width = Math.min(100, t / sec * 100) + '%';
      if (t >= sec) { setTimeout(end, 350); return; }
      requestAnimationFrame(loop);
    })();
  }

  // ================= 結果卡（美術規範 16-6）=================
  let resEl = null;
  function showResult(res) {
    closeResult();
    const root = layer('res-wrap');
    root.appendChild(el('div', 'raid-dim'));
    const c = el('div', 'res px' + (res.win ? '' : ' lose'));
    c.appendChild(el('div', 'ban', res.rv ? (res.win ? '復仇成功！' : '復仇失敗') : (res.win ? '踢館成功！' : '踢館失敗')));
    const pic = el('div', 'pic'); pic.appendChild(gmbCv(res.kind, true, 96, 96)); c.appendChild(pic);
    c.appendChild(gameTag(res.style));   // P13b：玩什麼（小圖示＋名稱）
    const tpl = res.rv ? (res.win ? T().rvWin : T().rvLose) : (res.win ? T().win : T().lose);
    const msg = el('div', 'msg');
    msg.appendChild(rich(tpl, { club: { t: res.name || '', c: 'cn' }, who: gName(res.kind), game: gameName(res.style), prize: Fmt.num(res.prize), fee: Fmt.num(res.fee) }));
    c.appendChild(msg);
    const amt = el('div', 'amt num', res.win ? '+' + Fmt.num(res.prize) : '−' + Fmt.num(res.fee));
    c.appendChild(amt);
    const lines = el('div', 'lines');
    const line = (a, b, cls) => { const d = el('div', cls); d.append(el('span', null, a), el('span', 'num', b)); lines.appendChild(d); };
    const net = res.prize - res.fee;
    if (res.win) { line('獎金', '+' + Fmt.num(res.prize), 'g'); line('出場費', '−' + Fmt.num(res.fee), 'r'); line('淨賺', (net >= 0 ? '+' : '−') + Fmt.num(Math.abs(net)), net >= 0 ? 'g' : 'r'); }
    else { line('出場費', '−' + Fmt.num(res.fee), 'r'); line('一半給了對方', Fmt.num(Raid.counterGain(res.fee)), 'm'); }
    c.appendChild(lines);
    c.appendChild(el('button', 'btn px ' + (res.win ? 'btn-gold' : 'btn-ghost'), res.win ? '太好了！' : '知道了', { 'data-r': 'ok' }));
    root.appendChild(c);
    root.addEventListener('click', e => { if (e.target.closest('[data-r=ok]')) closeResult(); });
    RaidPx.paint(root);
    resEl = root;
    if (!reduced()) { if (res.win) flyCoins(amt); else crackCoin(amt); }
  }
  function closeResult() { if (resEl) { resEl.remove(); resEl = null; } }
  // 成功：3～5 枚金幣從金額飛進左上金幣框（z 12）
  function flyCoins(from) {
    const tg = $('.coin-pill canvas') || $('.coin-pill');
    if (!tg || !from.animate) return;
    const a = app().getBoundingClientRect(), f = from.getBoundingClientRect(), t = tg.getBoundingClientRect();
    const n = Math.max(3, Math.min(5, P().resultCoins || 4));
    for (let i = 0; i < n; i++) {
      const d = el('div', 'fly');
      d.appendChild(ricon('coin', 18, 18, 9, 9));
      const x0 = f.left - a.left + f.width / 2 - 9 + (i - (n - 1) / 2) * 14, y0 = f.top - a.top + f.height / 2 - 9;
      const x1 = t.left - a.left + t.width / 2 - 9, y1 = t.top - a.top + t.height / 2 - 9;
      d.style.left = x0 + 'px'; d.style.top = y0 + 'px';
      app().appendChild(d);
      RaidPx.paint(d);
      const an = d.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${x1 - x0}px,${y1 - y0}px)` }], { duration: 650, delay: 120 + i * 90, easing: 'steps(8)', fill: 'forwards' });
      an.onfinish = () => d.remove();
    }
  }
  // 失敗：金幣裂成兩半往下掉
  function crackCoin(from) {
    if (!from.animate) return;
    const a = app().getBoundingClientRect(), f = from.getBoundingClientRect();
    const x = f.left - a.left + f.width / 2, y = f.top - a.top - 6;
    [-1, 1].forEach(s => {
      const d = el('div', 'fly crack');
      const cv = ricon('coinhalf', 10, 18, 5, 9);
      if (s > 0) cv.style.transform = 'scaleX(-1)';
      d.appendChild(cv);
      d.style.left = (x + (s < 0 ? -10 : 0)) + 'px'; d.style.top = y + 'px';
      app().appendChild(d);
      RaidPx.paint(d);
      const an = d.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${s * 4}px,0) rotate(${s * 8}deg)`, opacity: 1, offset: 0.3 }, { transform: `translate(${s * 22}px,40px) rotate(${s * 40}deg)`, opacity: 0 }], { duration: 900, easing: 'steps(9)', fill: 'forwards' });
      an.onfinish = () => d.remove();
    });
  }

  // ================= 被踢館小卡、總結卡（美術規範 16-9）=================
  let hitEl = null;
  const busyScreen = () => !!(D || cut || resEl || hitEl || cgEl) || UI.modalOpen() || UI.sheetOpen || !!$('#helpCard') || !!$('#helpInbox') ||
    (typeof P4UI !== 'undefined' && (P4UI.busy || P4UI.celePending || P4UI.cardOpen)) || (typeof SocialUI !== 'undefined' && !!SocialUI.visiting) ||
    (typeof P8UI !== 'undefined' && P8UI.busy) || (typeof P10UI !== 'undefined' && P10UI.cardOpen) || (!!$('#hint') && !$('#hint').classList.contains('hidden'));
  function hitText(e) {
    const club = { t: e.fromName, c: 'cn' }, who = gName(e.kind), game = gameName(e.style), gain = { t: Fmt.num(e.gain), c: 'pos' };
    if (e.win) return rich(e.rv ? T().rvHit : T().hit, { club, who, game, took: { t: Fmt.num(e.took), c: 'neg' } });
    if (e.rv) return rich(T().rvBlock, { club, gain });
    if (e.bk === 'a') return rich(T().blockAce, { club, who, ace: { t: e.bn }, gain });
    if (e.bk === 'g') return rich(T().blockGuard, { club, who, guard: { t: e.bn }, gain });
    return rich(T().blockLuck, { club, who, gain });
  }
  function showHit(e) {
    const root = layer('hit-wrap');
    root.appendChild(el('div', 'raid-dim'));
    const c = el('div', 'hit px' + (e.win ? '' : ' blk'));
    const hh = el('div', 'hh');
    hh.appendChild(e.win ? ricon('fist', 20, 20, 8, 8) : ricon('shield', 18, 20, 8, 9));
    hh.appendChild(el('b', null, e.win ? (e.rv ? '被復仇了' : '被踢館了！') : (e.rv ? '擋下復仇！' : '擋下踢館！')));
    hh.appendChild(el('small', null, tmText(e.at)));
    c.appendChild(hh);
    c.appendChild(gameTag(e.style));   // P13b：在哪種娛樂桌被踢
    const sc = el('div', 'scene');
    sc.appendChild(gmbCv(e.kind, false, 48, 64));
    sc.appendChild(el('span', 'vs', 'VS'));
    const ace = RaidGame.aceDealer();
    if (e.bk === 'g') { const g = el('canvas', 'pxicon', null, { width: 12, height: 16 }); g.dataset.rguard = String(Math.max(1, RaidGame.guardLv())); g.style.cssText = 'width:48px;height:64px'; sc.appendChild(g); }
    else if (e.bk === 'a' && ace) { const p = el('canvas', 'dl-pic', null, { width: 16, height: 14 }); p.dataset.dl = ace.id + '@'; p.style.cssText = 'width:64px;height:56px;margin-bottom:8px'; sc.appendChild(p); }
    else sc.appendChild(ricon(e.win ? 'safe' : 'shield', 44, 44, e.win ? 10 : 8, e.win ? 10 : 9));
    c.appendChild(sc);
    const p = el('p'); p.appendChild(hitText(e)); c.appendChild(p);
    if (e.win && e.took < e.prize) c.appendChild(el('div', 'note', fillT(T().hitVault, { prize: Fmt.num(e.prize), took: Fmt.num(e.took) })));
    if (e.win) { const s = el('div', 'shl'); s.appendChild(ricon('shield', 14, 16, 8, 9)); s.appendChild(document.createTextNode(fillT(T().hitShield, { h: C().limits.shieldHours }))); c.appendChild(s); }
    const row = el('div', 'row2');
    const rs = RaidGame.rvState(e);
    if (rs && rs.k === 'ok') { const b = el('button', 'btn btn-raid px', '復仇（半價）', { 'data-x': 'rv' }); b.appendChild(el('small', null, '還剩 ' + hm(rs.left))); row.appendChild(b); }
    else row.classList.add('one');
    row.appendChild(el('button', 'btn btn-ghost px', '知道了', { 'data-x': 'ok' }));
    c.appendChild(row);
    root.appendChild(c);
    root.addEventListener('click', ev => {
      const b = ev.target.closest('[data-x]');
      if (!b) return;
      closeHit();
      if (b.dataset.x === 'rv') openRevenge(e.id);
    });
    paintAll(root);
    hitEl = root;
  }
  function showSum(list) {
    const root = layer('hit-wrap');
    root.appendChild(el('div', 'raid-dim'));
    const c = el('div', 'hit px sum');
    const hh = el('div', 'hh'); hh.appendChild(ricon('fist', 20, 20, 8, 8)); hh.appendChild(el('b', null, '有人來踢館'));
    c.appendChild(hh);
    const a = list.filter(e => !e.win), b = list.filter(e => e.win);
    const gain = a.reduce((s, e) => s + e.gain, 0), took = b.reduce((s, e) => s + e.took, 0);
    c.appendChild(el('p', null, fillT(T().sum, { n: list.length, a: a.length, gain: Fmt.num(gain), b: b.length, took: Fmt.num(took) })));
    const rows = el('div', 'sum-rows');
    list.slice(0, 5).forEach(e => {
      const d = el('div');
      d.appendChild(gmbCv(e.kind, true, 20, 20));
      d.appendChild(el('span', 'cn', e.fromName));
      d.appendChild(el('span', 'r ' + (e.win ? 'neg' : 'pos'), e.win ? '−' + Fmt.num(e.took) : '擋下 +' + Fmt.num(e.gain)));
      rows.appendChild(d);
    });
    if (list.length > 5) rows.appendChild(el('div', 'more', '…還有 ' + (list.length - 5) + ' 筆'));
    c.appendChild(rows);
    if (b.length) { const s = el('div', 'shl'); s.appendChild(ricon('shield', 14, 16, 8, 9)); s.appendChild(document.createTextNode(fillT(T().hitShield, { h: C().limits.shieldHours }))); c.appendChild(s); }
    const row = el('div', 'row2');
    row.appendChild(el('button', 'btn btn-felt px', '看紀錄', { 'data-x': 'log' }));
    row.appendChild(el('button', 'btn btn-ghost px', '知道了', { 'data-x': 'ok' }));
    c.appendChild(row);
    root.appendChild(c);
    root.addEventListener('click', ev => {
      const x = ev.target.closest('[data-x]');
      if (!x) return;
      closeHit();
      if (x.dataset.x === 'log') { seg = 'in'; UI.openSheetKind('defense'); }
    });
    paintAll(root);
    hitEl = root;
  }
  function closeHit() { if (hitEl) { hitEl.remove(); hitEl = null; } }
  function paintAll(root) { RaidPx.paint(root); if (typeof P9UI !== 'undefined' && P9UI.paintPortraits) P9UI.paintPortraits(root); }
  // 不能復仇的原因（紀錄列、按下去的提示共用）
  // P12 補充 2：復仇不管對方保護，沒有 'shield' 狀態了
  const rvWhy = s => (!s ? T().rvOver : s.k === 'done' ? T().rvDone : s.k === 'full' ? T().rvFull : s.k === 'vault' ? T().rvVault : s.k === 'noCasino' ? T().why.noCasino : T().rvOver);
  const rvToast = s => UI.toast(rvWhy(s), s && (s.k === 'full' || s.k === 'vault' || s.k === 'noCasino') ? 'warn' : 'mute');
  // 復仇：從紀錄那一筆開派遣視窗
  // P12 補充 2：修「先亮鈕、按了才說不行」——按下去先重讀對方的保護（不用 2 分鐘快取），讀完再判斷；
  //   變成被踢滿 4 次就直接提示原因、不開視窗；讀不到就照舊往下（送出時規則會擋）
  // P12 補充 2b：同時確認雲端原文件還在、沒超過 24 小時、這筆復仇沒有其實已經送出過（RaidGame.rvCheck）；不行就直接提示、不開視窗
  let rvBusy = false;
  function openRevenge(id) {
    const e = st().raid.log.find(x => x.id === id);
    if (!e) return false;
    const s = RaidGame.rvState(e);
    if (!s || s.k !== 'ok') { rvToast(s); return false; }
    if (!RaidGame.bound()) { UI.toast(T().why.bind, 'warn'); return false; }
    if (rvBusy) return false;
    rvBusy = true;
    Promise.resolve(RaidGame.loadShield(e.from)).catch(() => undefined)
      .then(sh => Promise.resolve(RaidGame.rvCheck(e, sh)).catch(() => ({ k: 'unk' })))
      .then(c => {
      rvBusy = false;
      if (c && (c.k === 'gone' || c.k === 'sent')) { UI.toast(T()[c.k === 'gone' ? 'rvGone' : 'rvSent'], 'mute'); return; }
      // over（原文件超過 24 小時）不用在這裡講：rvCheck 已經把 rvUntil 設成 0，下面 rvState 會變 'over'，提示「復仇時間已過」
      const s2 = RaidGame.rvState(e);
      if (!s2 || s2.k !== 'ok') { rvToast(s2); return; }
      openDispatch(e.from, e, { name: e.fromName, shieldFresh: true });
    });
    return true;
  }

  // ================= 紀錄（防守面板下面的兩個分頁）=================
  const pad2 = n => (n < 10 ? '0' : '') + n;
  function tmText(ms) {
    if (!ms) return '';
    const d = new Date(ms), n = new Date();
    return d.toDateString() === n.toDateString() ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : (d.getMonth() + 1) + '/' + d.getDate();
  }
  let newIds = new Set();   // 這次打開面板時還沒看過的（顯示「新」）
  function logKey() {
    const r = st().raid;
    return [seg, r.log.length, r.log[0] ? r.log[0].id : '', r.out.length, r.out[0] ? r.out[0].at : '', r.rvUsed.length, RaidGame.ver, Math.floor(Date.now() / 60000), newIds.size, titleKey()].join('|');
  }
  function fillLog(box) {
    if (!box) return;
    box.textContent = '';
    const r = st().raid;
    if (seg === 'in') {
      if (!r.log.length) { box.appendChild(el('div', 'r-empty px', T().emptyIn)); return; }
      const rvAble = r.log.filter(e => e.win && !e.rv && e.rvUntil > RaidGame.srvNow()).map(e => e.from);
      RaidGame.wantShields(rvAble);
      RaidGame.wantPubs(rvAble);   // P12c：保險箱原因要看對方現金
      r.log.forEach(e => {
        const isNew = newIds.has(e.id);
        const row = el('div', 'lg px' + (e.win ? '' : ' b') + (isNew ? ' new' : ''), null, { 'data-id': e.id });
        row.appendChild(el('div', 'tm', tmText(e.at)));
        row.appendChild(gmbCv(e.kind, false, 24, 32)).classList.add('gmini');
        const t = el('div', 't');
        const l1 = el('div', 'l1');
        if (isNew) l1.appendChild(el('span', 'newtag', '新'));
        l1.appendChild(el('span', 'c', e.fromName));
        l1.appendChild(titleIcons(e.from));
        t.appendChild(l1);
        const l2 = el('div', 'l2');
        l2.appendChild(gameIc(e.style, 14));   // P13b 玩法小圖示
        l2.appendChild(document.createTextNode(gName(e.kind) + '・' + (e.rv ? '復仇・' : '')));
        l2.appendChild(el('span', e.win ? 'neg' : 'pos', e.win ? '成功 −' + Fmt.num(e.took) : '擋下 +' + Fmt.num(e.gain)));
        t.appendChild(l2);
        row.appendChild(t);
        const s = RaidGame.rvState(e);
        if (s) {
          const rv = el('div', 'rv');
          if (s.k === 'ok') { const b = el('button', 'btn btn-raid px', '復仇', { 'data-act': 'raidRv', 'data-id': e.id }); b.appendChild(el('small', null, '半價')); rv.appendChild(b); rv.appendChild(el('div', 's w', fillT(T().rvLeft, { t: hm(s.left) }))); }
          else if (s.k === 'done') rv.appendChild(el('div', 's ok', T().rvDone));
          else if (s.k === 'full' || s.k === 'vault' || s.k === 'noCasino') { rv.appendChild(el('button', 'btn btn-off px', '復仇', { 'data-act': 'raidRv', 'data-id': e.id })); rv.appendChild(el('div', 's w wrap', rvWhy(s))); }
          else rv.appendChild(el('div', 's', T().rvOver));
          row.appendChild(rv);
        }
        box.appendChild(row);
      });
    } else {
      if (!r.out.length) { box.appendChild(el('div', 'r-empty px', T().emptyOut)); return; }
      r.out.forEach(o => {
        const row = el('div', 'lg px' + (o.win ? '' : ' b'));
        row.appendChild(el('div', 'tm', tmText(o.at)));
        row.appendChild(gmbCv(o.kind, false, 24, 32)).classList.add('gmini');
        const t = el('div', 't');
        const l1 = el('div', 'l1');
        if (o.rv) l1.appendChild(el('span', 'rvtag', '復仇'));
        l1.appendChild(el('span', 'c', o.toName));
        l1.appendChild(titleIcons(o.to));
        t.appendChild(l1);
        const l2 = t.appendChild(el('div', 'l2'));
        l2.appendChild(gameIc(o.style, 14));   // P13b 玩法小圖示
        l2.appendChild(document.createTextNode(gName(o.kind) + '・'));
        l2.appendChild(el('span', o.win ? 'pos' : 'neg', o.win ? '成功 +' + Fmt.num(o.prize) + '（出場費 ' + Fmt.num(o.fee) + '）' : '失敗 −' + Fmt.num(o.fee)));
        row.appendChild(t);
        box.appendChild(row);
      });
    }
    RaidPx.paint(box);
  }

  // ================= 每幀（js/ui.js 呼叫）：紅點、派遣視窗跟著錢更新、被踢館小卡 =================
  let acc = 0;
  function frame(dt) {
    if (!on()) return;
    acc += dt || 16;
    if (acc < 250) return;
    acc = 0;
    // 底部俱樂部分頁紅點（被踢館紀錄有沒看過的）
    const tab = $('.tab[data-tab="club"]');
    if (tab) {
      let d = tab.querySelector('.dotnew.raid-dot');
      if (!d) { d = el('i', 'dotnew raid-dot hidden'); tab.appendChild(d); }
      const want = RaidGame.unseen() > 0;
      if (d.classList.contains('hidden') === want) d.classList.toggle('hidden', !want);
    }
    if (D && D.state === 'ok') drawDispatch();
    // 被踢館小卡：3 筆以上合成一張總結卡
    const ps = RaidGame.pops();
    if (ps.length && !busyScreen()) {
      if (ps.length > C().inbox.mergeOver) { RaidGame.clearPops(ps.map(e => e.id)); showSum(ps); }
      else { const e = ps[ps.length - 1]; RaidGame.clearPops([e.id]); showHit(e); }   // 舊的先跳（log 新的在前）
    }
    // P12c 祝賀小卡：自己這週拿到稱號，第一次看到時跳一次（兩個都有 → 先踢館王、再最強防守）
    if (!cgEl && !busyScreen()) { const tp = RaidGame.titlePops(); if (tp.length) { RaidGame.seeTitles(); showTitleCard(tp); } }
  }

  // ================= 祝賀小卡（美術規範 16-8；畫面 12）=================
  let cgEl = null;
  function showTitleCard(list) {
    const kind = list[0], rest = list.slice(1), king = kind === 'king';
    const t = RaidGame.titlesNow() || {};
    const root = layer('cg-wrap');
    root.appendChild(el('div', 'raid-dim'));
    const c = el('div', 'cg-card px' + (king ? '' : ' g'));
    const big = el('div', 'big');
    const ic = king ? ricon('crown', 120, 120, 8, 8) : ricon('shield', 107, 120, 8, 9);
    ic.classList.add('ic');
    big.appendChild(ic);
    [['left:-6px;top:20px', 0], ['right:-4px;top:6px', 0.4], ['right:6px;bottom:10px', 0.8]].forEach(([pos, dl]) => { const s = el('i', 'spark'); s.style.cssText = pos + ';animation-delay:' + dl + 's' + (reduced() ? ';animation:none' : ''); big.appendChild(s); });
    c.appendChild(big);
    c.appendChild(el('h3', null, king ? C().titles.king.name : C().titles.guard.name));
    const p = el('p');
    p.appendChild(rich(king ? T().titleKing : T().titleGuard, king ? { rw: { t: Fmt.num(t.kv || 0), c: 'num' } } : { rb: { t: String(t.gv || 0), c: 'num' } }));
    c.appendChild(p);
    const demo = el('div', 'demo px');
    demo.appendChild(el('span', 't', Social.clubName()));
    demo.appendChild(king ? ricon('crown', 16, 16, 8, 8) : ricon('shield', 16, 18, 8, 9));
    c.appendChild(demo);
    c.appendChild(el('div', 'cg-note', T().titleDemo));
    c.appendChild(el('button', 'btn btn-gold px', T().titleOk, { 'data-c': 'ok' }));
    root.appendChild(c);
    root.addEventListener('click', e => {
      if (!e.target.closest('[data-c=ok]')) return;
      closeTitleCard();
      if (rest.length) showTitleCard(rest);
    });
    RaidPx.paint(root);
    cgEl = root;
  }
  function closeTitleCard() { if (cgEl) { cgEl.remove(); cgEl = null; } }

  // ================= 面板分派（js/ui.js 呼叫）=================
  let lastKey = '', lastLog = '';
  function render(sh, kind, force) {
    const fresh = !sh.querySelector('.dp[data-raid="' + kind + '"]');   // 剛從別的面板切過來 → 捲到最上面
    if (kind === 'defense') {
      if (fresh) newIds = new Set();
      // 看到被踢館紀錄 → 記下哪幾筆是新的（這次面板開著時顯示「新」），再標成看過（紅點清掉）
      if (seg === 'in' && RaidGame.unseen() > 0) { st().raid.log.forEach(e => { if (!e.seen) newIds.add(e.id); }); RaidGame.markSeen(); }
    }
    const html = kind === 'defAce' ? aceListHtml() : defenseHtml();
    let built = false;
    if (force || fresh || html !== lastKey) {
      const top = sh.scrollTop;
      lastKey = html;
      sh.innerHTML = html;
      paint(sh);
      sh.scrollTop = fresh ? 0 : top;
      built = true;
    }
    if (kind === 'defense') {
      updateDefense(sh);
      const lk = logKey();
      if (built || lk !== lastLog) { lastLog = lk; const top = sh.scrollTop; fillLog(sh.querySelector('[data-k="rLog"]')); sh.scrollTop = top; }
    }
  }
  function paint(root) {
    if (typeof RaidPx !== 'undefined') RaidPx.paint(root);
    if (typeof P9UI !== 'undefined' && P9UI.paintPortraits) P9UI.paintPortraits(root);
    root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  }
  // 點擊（回傳 'render'＝要重畫；true＝處理掉了）
  function onAct(act, b) {
    if (!on()) return false;
    if (act === 'raidOpen') { seg = 'in'; UI.openSheetKind('defense'); return true; }
    if (act === 'raidBack') { UI.openSheetKind(b.dataset.v === 'defense' ? 'defense' : 'club'); return true; }
    if (act === 'raidAcePick') { UI.openSheetKind('defAce'); return true; }
    if (act === 'raidSeg') { seg = b.dataset.v === 'out' ? 'out' : 'in'; return 'render'; }
    if (act === 'raidKick') { kickClick(b.dataset.uid); return true; }   // P12b 排行榜每列的踢館鈕
    if (act === 'raidRv') { openRevenge(b.dataset.id); return true; }   // P12b 紀錄的復仇鈕
    if (act === 'raidGuardUp') {
      const s = RaidGame.guardState();
      if (RaidGame.upgradeGuard()) UI.toast(`保全${RaidGame.guardName()} 升到 Lv${RaidGame.guardLv()}（對方勝率 −${RaidGame.guardPct()}%）`, 'ok');
      else if (s.why === 'coins') UI.toast('金幣不夠');
      else if (s.why === 'tier') UI.toast(`名氣段位 ${s.needTier} 可以再升級`);
      return 'render';
    }
    if (act === 'raidSetAce') {
      const id = b.dataset.id || null;
      if (RaidGame.setAce(id)) {
        const d = RaidGame.aceDealer();
        UI.toast(d ? `${Dealers.nameOf(d)} 坐鎮了（對方勝率 −${RaidGame.dealerPct(d)}%）` : '不設王牌荷官', d ? 'ok' : 'mute');
        UI.openSheetKind('defense');
      }
      return true;
    }
    return false;
  }
  // 借出荷官時提醒（企劃 58-1）：「{name} 是你的王牌荷官，借出期間防守會少 {n}%」（可以照借）
  function lendWarn(id) {
    if (!on() || !id || RaidGame.aceId() !== id) return '';
    const d = Dealers.byId(id);
    return d ? `${Dealers.nameOf(d)} 是你的王牌荷官，借出期間防守會少 ${RaidGame.dealerPct(d, true)}%` : '';
  }

  return {
    KINDS, clubRow, render, onAct, lendWarn, paint, get seg() { return seg; },
    // P12b
    kickEl, kickInfoEl, kickKey, kickClick, openDispatch, closeDispatch, openRevenge, showResult, frame,
    // P12c
    titleIcons, titleChips, nameWithTitle, titleKey, showTitleCard, get titleCardOpen() { return !!cgEl; },
    get dispatching() { return !!D; }, get cutting() { return !!cut; }, get resultOpen() { return !!resEl; }, get hitOpen() { return !!hitEl; },
  };
})();
