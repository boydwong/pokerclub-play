// P13a 左側擴建的介面：左欄地圖標籤（施工牌、開工按鈕、咖啡櫃／沙發的標籤與空位按鈕、「即將開放」）、
// 咖啡甜點櫃面板、休息沙發區面板、空位購買面板、左邊緣小標的觸發
// 畫面照 design/mockup-left.html（c 施工、e 面板）；規則在 js/left.js；數字在 CONFIG_LEFT（js/config.js）
const LeftUI = (() => {
  const st = () => Game.S;
  const on = () => typeof Left !== 'undefined' && Left.on();
  const C = () => CONFIG_LEFT;
  const pct = v => Math.round(v * 100);
  const coinIcon = () => '<canvas class="c pxicon" data-icon="coin" width="9" height="9"></canvas>';
  const LOCK = '<canvas class="pxicon lk" data-icon="lock" width="14" height="14"></canvas>';
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const staffName = () => C().coffee.staff;

  // ================= 地圖標籤（Scene.updateTags 呼叫；座標＝左欄 x − LW）=================
  // 施工牌（設計稿 c）：條件列＋開工按鈕；施工中換成進度條
  function signHtml(ph) {
    const T = C().text, b = Left.building();
    const title = ph === 1 ? '左側擴建一期' : '左側擴建二期（撲克段）';
    const cond = Left.condsOf(ph);
    let sub = '', btn = '';
    if (b && b.phase === ph) {
      const p = pct(Left.buildProgress());
      return `<h4>${LOCK.replace('pxicon lk', 'pxicon')}${title}・施工中</h4><div class="bs-sub num">還要 ${Left.buildLeftSec()} 秒</div><div class="prog"><i style="width:${p}%"></i></div>`;
    }
    const ready = Left.ready(ph);
    if (ph === 1) sub = ready ? T.p1Ready : T.p1Sub;
    else sub = ready ? T.p2Ready : '';
    if (ready) {
      const cost = Left.buildCost(ph), ok = st().coins >= cost;
      btn = ok ? `<button class="btn btn-gold px num" data-act="leftBuild" data-v="${ph}">開工 ${coinIcon()}${Fmt.num(cost)}</button>`
        : `<button class="btn btn-off btn-col px num" data-act="leftBuild" data-v="${ph}"><span>開工 ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small></button>`;
    }
    const rows = cond.map(c => `<div class="cnd ${c.ok ? 'ok' : ''}"><span class="ck">${c.ok ? '✓' : ''}</span><span>${c.n}</span><span class="pb"><i style="width:${Math.round(c.p * 100)}%"></i></span><span class="nv num">${c.v}</span></div>`).join('');
    return `<h4>${LOCK.replace('pxicon lk', 'pxicon')}${title}</h4>${sub ? `<div class="bs-sub">${sub}</div>` : ''}${rows}${btn}`;
  }
  function facBtn(k) {
    const cost = Left.facCost(k), ok = st().coins >= cost, nm = k === 'coffee' ? '蓋咖啡甜點櫃' : '蓋休息沙發區';
    return ok ? `${nm} ${coinIcon()}${Fmt.num(cost)}` : `<span>${nm} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
  }
  const lockStack = (a, b) => `<span class="l1">${LOCK}${a}</span><small>${b}</small>`;
  function tags(setTag, o) {
    const dx = -o.lw, l = Left.S, X = x => x + dx, LCX = 84;
    if (o.phase < 1) {
      // 一期前整條圍板：施工牌跟著鏡頭（隨時往左滑都看得到）
      const y = Math.max(40, Math.min(o.H - 130, o.cam + 24));
      setTag('lfSign1', X(LCX), y, 'bsign', signHtml(1));
      return;
    }
    // ---- 餐飲段：咖啡甜點櫃（上）、休息沙發區（下）----
    if (o.AH) {
      if (l.coffee.built) setTag('lfCof', X(52), 29, 'tag', `<span class="dot" style="background:#C88A50"></span>咖啡甜點櫃・${esc(staffName())}<span class="seat num">Lv.${l.coffee.lv}</span>`);
      else { const ok = st().coins >= Left.facCost('coffee'); const el = setTag('lfCofB', X(54), 42, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', facBtn('coffee'), 'button'); el.dataset.act = 'leftBuy'; el.dataset.v = 'coffee'; }
      if (l.sofa.built) { const n = Left.sofaList.length; setTag('lfSofa', X(66), 64, 'tag', `<span class="dot" style="background:#3E9A9A"></span>休息沙發區<span class="seat num">${n}/${C().sofa.seats}</span>`); }
      else { const ok = st().coins >= Left.facCost('sofa'); const el = setTag('lfSofaB', X(66), 84, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', facBtn('sofa'), 'button'); el.dataset.act = 'leftBuy'; el.dataset.v = 'sofa'; }
    } else {
      setTag('lfNeedBar', X(LCX), 8, 'tag locked stack', lockStack('咖啡甜點櫃・休息沙發區', C().text.needBar));
    }
    // ---- 娛樂段：三公（上）、妞妞（下）（P13b）：營業中標籤／空位開桌鈕／上鎖牌寫條件 ----
    [['sg', o.BT + 30], ['nn', o.BT + 102]].forEach(([k, top]) => casTag(setTag, X, k, top));
    // ---- 撲克段 ----
    if (o.phase >= 2) {
      setTag('lfCash', X(74), o.HY - 3, 'tag cash', '<span class="dot" style="background:#FFC23D"></span>籌碼兌換');
      o.slots.forEach(s => (s.k === 'svip' ? svOk() && SvipUI.tag(setTag, X, s.cy) : xpTag(setTag, X, s.k, s.cy)));   // P13i 天字號桌（js/svipui.js）
    } else {
      const y = Math.max(o.HY + 14, Math.min(o.H - 130, o.cam + 24));
      setTag('lfSign2', X(LCX), y, 'bsign', signHtml(2));
    }
  }

  // P13c 奧馬哈、短牌的地圖標籤（設計稿 c5）：營業中「奧馬哈 PLO5・荷官 周師傅 7/8」／空位開桌鈕／上鎖牌寫條件
  const xpOn = () => typeof XPoker !== 'undefined';
  const xpWho = k => { const d = typeof Dealers !== 'undefined' && Dealers.on() ? Dealers.atTable(k) : null; return d ? '荷官 ' + Dealers.nameOf(d) : CONFIG_P5.rename.tempDealer; };
  const xpShort = k => XPoker.nameOf(k).replace(/桌$/, '');   // 標籤、標題用短的：「奧馬哈」「奧馬哈 2 號」
  const xpLabel = t => xpShort(t.id) + (t.kind === 'plo' ? ` <b class="plo">PLO${t.variant}</b>` : ' <b class="sd6">6+</b>');
  const sdCond = () => `${C().text.sdLock}（現在 ${st().tables.length}／${C().unlock.shortdeck.pokerTables}）`;
  // 鎖牌上的那一行：2 號桌＝最前面還沒達成的條件（段位 → 手數 → 前一張）
  const xpLock = k => XPoker.isSecond(k) ? XPoker.lockText(k) : k === 'sd' ? sdCond() : C().comingSoon;
  function xpTag(setTag, X, k, cy) {
    const LCX = 84;
    if (!xpOn()) return;
    const t = XPoker.T(k);
    if (t) {
      const dot = t.kind === 'plo' ? Px.GAME.omaha.tag : Px.GAME.short.tag, n = t.guests.length;
      const html = t.state === 'playing'
        ? `<span class="dot" style="background:${dot}"></span>${xpLabel(t)}・${esc(xpWho(k))}<span class="seat num">${n}/${XPoker.seatsOf(t)}</span>`
        : `<span class="dot"></span>${xpLabel(t)}・等待開桌<span class="num">${XPoker.seatedOf(t).length}/${XPoker.minPlayers(t)}</span>`;
      setTag('lfX' + k, X(LCX), cy - 47, t.state === 'playing' ? 'tag' : 'tag wait', html);
    } else if (XPoker.canOpen(k)) {
      const cost = XPoker.openCost(k), ok = st().coins >= cost, nm = '開' + XPoker.nameOf(k);
      const html = ok ? `${nm} ${coinIcon()}${Fmt.num(cost)}` : `<span>${nm} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
      const el = setTag('lfXB' + k, X(LCX), cy - 8, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', html, 'button');
      el.dataset.act = 'leftBuy'; el.dataset.v = k;
    } else {
      setTag('lfXL' + k, X(LCX), cy - 8, 'tag locked stack lk11', lockStack(XPoker.nameOf(k), xpLock(k)));
    }
  }

  // P13b 三公、妞妞的地圖標籤（設計稿 c4、d：標籤點 古銅／梅紫）
  const casOn = () => typeof Casino !== 'undefined' && Casino.on();
  function casTag(setTag, X, k, top) {
    const LCX = 84;
    if (!casOn()) return;
    const t = Casino.T(k), F = Casino.cfg(k), dot = C().felt[k].tag;
    if (t.open) {
      const html = t.guests.length ? `<span class="dot" style="background:${dot}"></span>${F.name}・營業中<span class="seat num">${t.guests.length}/${F.seats}</span>` : `<span class="dot idle"></span>${F.name}・沒有客人`;
      setTag('lfT' + k, X(LCX), top - 22, 'tag cas', html).dataset.casino = k;
    } else if (Casino.canOpen(k)) {
      const cost = Casino.openCost(k), ok = st().coins >= cost, nm = k === 'sg' ? '開三公桌' : '開妞妞桌';
      const html = ok ? `${nm} ${coinIcon()}${Fmt.num(cost)}` : `<span>${nm} ${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`;
      const el = setTag('lfB' + k, X(LCX), top + 6, (ok ? 'btn btn-gold num px slot-btn' : 'btn btn-off btn-col num px slot-btn') + ' cas-btn', html, 'button');
      el.dataset.act = 'leftBuy'; el.dataset.v = k;
    } else {
      setTag('lfL' + k, X(LCX), top + 8, 'tag locked stack', lockStack(F.name, k === 'nn' ? '頂級 VIP 桌盲注開放' : C().comingSoon));
    }
  }

  // ================= 面板 =================
  // P13i 天字號桌、分店籌備牌的面板在 js/svipui.js（'svip'、'svipBuy'、'branch'），這裡轉過去
  const svOk = () => typeof SvipUI !== 'undefined';
  const isSvK = kind => svOk() && SvipUI.KINDS.includes(kind);
  const KINDS = ['coffee', 'sofa', 'leftBuy', 'xp', 'svip', 'svipBuy', 'branch'];
  let buyKind = 'coffee', xpKind = 'plo', xpMode = 1;
  const isCasK = k => k === 'sg' || k === 'nn';
  const isXpK = k => xpOn() && XPoker.isKey(k);
  function sheetKey(kind) {
    if (isSvK(kind)) return SvipUI.sheetKey(kind);
    const l = Left.S;
    if (kind === 'xp') return xpKey();
    if (kind === 'leftBuy' && isXpK(buyKind)) return ['leftBuy', buyKind, XPoker.isOpen(buyKind), XPoker.canOpen(buyKind), XPoker.condsOf(buyKind).map(c => c.ok + c.v).join()].join('|');
    if (kind === 'leftBuy') return ['leftBuy', buyKind, isCasK(buyKind) ? Casino.T(buyKind).open + '' + Casino.canOpen(buyKind) : l[buyKind].built].join('|');
    return [kind, l[kind].built, l[kind].lv].join('|');
  }
  const head = (ic, name, subKey, sub) => `<div class="grab"></div>
      <div class="sheet-head"><div class="hic"><canvas class="pxicon" data-icon="${ic}" width="14" height="14" style="width:28px;height:28px"></canvas></div>
      <div><h2>${name}</h2><div class="sub num" data-k="${subKey}">${sub || ''}</div></div><button class="x px" data-act="close" aria-label="關閉">×</button></div>`;
  // P13b 三公、妞妞的購買面板（設計稿 e7：點空位或上鎖牌時從底部滑出）
  function casBuyBuild(k) {
    const F = Casino.cfg(k), T = C().text, can = Casino.canOpen(k);
    const desc = k === 'sg' ? '每人三張牌，<b>J、Q、K 叫公</b>，三張都是公最大。店當莊家，客人贏了抽 5% 佣金。' : '五張牌湊牛，<b>牛牛最大一般牌</b>。大戶最愛翻倍，起伏也最大。';
    const facts = k === 'sg' ? T.sgFacts : T.nnFacts;
    let go;
    if (can) go = `<button class="btn buy-go" data-act="leftCasOpen" data-v="${k}" data-k="bGo"></button>`;
    else {
      const top = Casino.topTier ? Casino.topTier() : null;
      const sub = k === 'nn' ? `現在最高：${top ? esc(top.name) + ' ' + Fmt.num(top.sb) + '/' + Fmt.num(top.bb) : ''}` : '先完成左側擴建一期';
      go = `<div class="lockbig">${LOCK.replace('pxicon lk', 'pxicon')}<div>${k === 'nn' ? esc(T.nnLock) : '左側擴建一期完成後開放'}<small>${sub}</small></div></div>`;
    }
    return `${head(k, F.name, 'bSub', (can ? '空位' : '上鎖') + '・左欄 娛樂段（' + (k === 'sg' ? '上' : '下') + '）')}
      <div class="buy-desc">${desc}</div>
      <div class="facts">${facts.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>${go}`;
  }
  // P13c 奧馬哈、短牌的購買面板（同三公、妞妞的版型）
  function xpBuyBuild(k) {
    const T = C().text, can = XPoker.canOpen(k), sec = XPoker.isSecond(k);
    const desc = esc(sec && !can ? T[k + 'OpenLock'] : T[k + 'Open']), facts = T[k + 'Facts'];
    const top = CONFIG.tiers[XPoker.startTierId(k) - 1];   // 開桌會從哪一級盲注開始
    // 2 號桌鎖著：全部條件列出來，做到的打勾
    const conds = () => `<div class="cndlist num">${XPoker.condsOf(k).map(c => `<div class="${c.ok ? 'ok' : ''}"><span class="ck">${c.ok ? '✓' : ''}</span>${esc(c.n)}${c.v ? `<span class="nv">現在 ${esc(c.v)}</span>` : ''}</div>`).join('')}</div>`;
    const go = can ? `<button class="btn buy-go" data-act="leftXpOpen" data-v="${k}" data-k="bGo"></button>`
      : sec && Left.phase() >= 2 ? conds()
      : `<div class="lockbig">${LOCK.replace('pxicon lk', 'pxicon')}<div>${esc(k === 'sd' && Left.phase() >= 2 ? sdCond() : '左側擴建二期完成後開放')}</div></div>`;
    return `${head('table', XPoker.nameOf(k), 'bSub', (can ? '空位' : '上鎖') + '・左欄 撲克段（第 ' + (CONFIG_LEFT.column.order.indexOf(k) + 1) + ' 格）')}
      <div class="buy-desc">${desc}</div>
      <div class="facts">${facts.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}<div><span>盲注</span><b>${esc(top.name)} ${Fmt.num(top.sb)}/${Fmt.num(top.bb)}${sec ? ' 開始' : '（店裡最高）'}</b></div>${sec && !can ? `<div><span>開桌價</span><b class="num">${Fmt.num(XPoker.openCost(k))}</b></div>` : ''}</div>${go}`;
  }
  function buyBuild() {
    const k = buyKind, S = C().sofa, F = C().coffee;
    if (isCasK(k)) return casBuyBuild(k);
    if (isXpK(k)) return xpBuyBuild(k);
    const facts = k === 'sofa'
      ? [['座位', S.seats + ' 人'], ['等位', '最多等 ' + Math.round(S.casinoWaitSec / 60) + ' 分鐘'], ['回流', `<b class="g">${pct(S.returnBase)}%</b>（升級最多 ${pct(S.returnMax)}%）`]]
      : [['菜單', `${F.menu[0].name}（${F.menu.slice(1).map(m => m.name + ' Lv' + m.atLv).join('、')}）`], ['誰會點', '娛樂桌客人為主'], ['下午茶', `${F.teaSlots.join('、')} <b class="g">×${F.teaMult}</b>`]];
    const desc = esc(k === 'sofa' ? C().text.sofaBuilt : C().text.coffeeBuilt);   // 企劃第 90 節的文字
    return `${head(k === 'sofa' ? 'sofa' : 'cafe', k === 'sofa' ? S.name : F.name, 'bSub', k === 'sofa' ? '空位・左欄 餐飲段（下）' : '空位・左欄 餐飲段（上）')}
      <div class="buy-desc">${desc}</div>
      <div class="facts">${facts.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>
      <button class="btn buy-go" data-act="leftFacBuild" data-v="${k}" data-k="bGo"></button>`;
  }
  function buyUpdate(sh) {
    const k = buyKind, b = sh.querySelector('[data-k="bGo"]');
    if (!b) return;
    if (isCasK(k)) { UI.btnState(b, { cost: Casino.openCost(k), label: k === 'sg' ? '開三公桌' : '開妞妞桌', col: true }); b.classList.add('buy-go'); return; }
    if (isXpK(k)) { UI.btnState(b, { cost: XPoker.openCost(k), label: '開' + XPoker.nameOf(k), col: true }); b.classList.add('buy-go'); return; }
    const cost = Left.facCost(k);
    if (!Left.facUnlocked()) UI.btnState(b, { disabledText: '還不能蓋', sub: C().text.needBar });
    else UI.btnState(b, { cost, label: '蓋好', col: true });
    b.classList.add('buy-go');
  }
  function menuGrid() {
    const lv = Left.S.coffee.lv;
    return '<div class="menu num">' + C().coffee.menu.map(m => {
      const open = lv >= m.atLv;
      return `<div class="${open ? '' : 'off'}"><canvas data-food="${m.id}" width="12" height="12"></canvas><span class="mn">${esc(m.name)}</span><span class="mp">${open ? '大盲 ×' + m.priceBB : 'Lv' + m.atLv}</span></div>`;
    }).join('') + '</div>';
  }
  const x2 = v => '×' + v.toFixed(2);
  function coffeeBuild() {
    const l = Left.S.coffee, F = C().coffee, max = l.lv >= Left.maxLv('coffee');
    const next = F.menu.find(m => m.atLv > l.lv);
    const ms = Food.nextMilestone(l.lv);
    return `${head('cafe', F.name, 'cSub', '營業中・咖啡師 ' + esc(staffName()))}
      <div class="stats num">
        <div class="stat px"><div class="k">累計賣出</div><div class="v sm" data-k="cSold"></div></div>
        <div class="stat px"><div class="k">誰會點</div><div class="v sm" style="font-size:14px">娛樂桌客人</div></div>
        <div class="stat px" data-k="cTeaBox"><div class="k">下午茶</div><div class="v" data-k="cTea"></div></div>
      </div>
      <div class="longrun" style="margin-top:0"><canvas data-icon="cafe" width="14" height="14"></canvas><div>娛樂桌（21 點、百家樂）的客人也會點咖啡甜點了。<small>「${F.teaSlots.join('」「')}」點單加倍；撲克客人偶爾也點。累計收入 <span data-k="cEarn"></span></small></div></div>
      <div class="sec">升級</div>
      <div class="ups"><div class="up px fac" data-row="coffee"><div class="ic" data-ax></div><div class="up-mid">
        <div class="nm">${F.name}（${esc(staffName())}）<em>Lv.${l.lv}${max ? '' : ' → ' + (l.lv + 1)}</em></div>
        <div class="ef num">每份賣得更好：${x2(Food.facMult(l.lv))}${max ? '' : ` → <b>${x2(Food.facMult(l.lv + 1))}</b>`}</div>
        ${next ? `<div class="ef mut">Lv${next.atLv} 開放${esc(next.name)}</div>` : ms ? `<div class="ef mut">Lv.${ms} 再 ×${CONFIG_P5.food.level.milestoneMult}</div>` : ''}
      </div><button class="btn" data-act="leftUp" data-v="coffee" data-k="cUp"></button></div></div>
      <div class="sec">菜單（售價＝最高大盲 × 倍數 × 設施倍率）</div>
      ${menuGrid()}`;
  }
  function coffeeUpdate(sh) {
    const q = k => sh.querySelector(`[data-k="${k}"]`), l = Left.S.coffee;
    setText(q('cSold'), Fmt.num(l.sold) + ' 份');
    setText(q('cEarn'), Fmt.num(l.earned));
    const tea = Left.teaTime();
    setText(q('cTea'), tea ? '×' + C().coffee.teaMult + ' 現在' : (Game.timeSlotsUnlocked() ? '×' + C().coffee.teaMult : '營業時段開放'));
    const box = q('cTeaBox'); if (box) box.style.boxShadow = tea ? 'inset 0 0 0 2px var(--wait)' : '';
    const b = q('cUp');
    if (b) { if (l.lv >= Left.maxLv('coffee')) UI.btnState(b, { disabledText: '已滿級' }); else UI.btnState(b, { cost: Left.upCost('coffee'), label: '升級', col: true }); }
  }
  function sofaBuild() {
    const l = Left.S.sofa, S = C().sofa, max = l.lv >= S.maxLv;
    return `${head('sofa', S.name, 'sSub', '')}
      <div class="stats num">
        <div class="stat px"><div class="k">沙發</div><div class="v" data-k="sNow"></div></div>
        <div class="stat px"><div class="k">累計留住</div><div class="v"><span data-k="sKept"></span><small> 人</small></div></div>
        <div class="stat px"><div class="k">回流率</div><div class="v">${pct(Left.returnRate())}<small>%</small></div></div>
      </div>
      <div class="sec">會發生什麼事</div>
      <div class="eff">
        <div><i>1</i><span>娛樂桌坐滿時，新客人<b>改坐沙發等位</b>（最多 ${S.seats} 人、等 ${Math.round(S.casinoWaitSec / 60)} 分鐘），有空位就入座。以前是直接走掉。</span></div>
        <div><i>2</i><span>撲克客人要離開時，<b class="g">${pct(Left.returnRate())}%</b> 會先來沙發坐一下，<b>再回去打另一張桌</b>。</span></div>
        <div><i>3</i><span>等開桌的客人多等 <b class="g">${pct(S.waitPatience)}%</b>（和吧台一起算，最多 +${pct(S.patienceCapWithBar)}%）。</span></div>
      </div>
      <div class="sec">升級</div>
      <div class="ups"><div class="up px" data-row="sofa"><div class="ic px"><canvas data-icon="sofa" width="14" height="14" style="width:28px;height:28px"></canvas></div><div class="up-mid">
        <div class="nm">回流率<em>Lv.${l.lv}${max ? '' : ' → ' + (l.lv + 1)}</em></div>
        <div class="ef num">休息後回來再打：${pct(Left.returnRate())}%${max ? '' : ` → <b>${pct(Left.returnRate(l.lv + 1))}%</b>`}</div>
        <div class="ef mut">Lv${S.maxLv} 最多 ${pct(Left.returnRate(S.maxLv))}%</div>
      </div><button class="btn" data-act="leftUp" data-v="sofa" data-k="sUp"></button></div>
      <div class="mile num"><span>Lv${S.maxLv} 上限</span><span class="pips">${Array.from({ length: S.maxLv }, (_, i) => `<u class="${i < l.lv ? 'on' : ''}"></u>`).join('')}</span><span>${l.lv}/${S.maxLv}</span></div></div>`;
  }
  function sofaUpdate(sh) {
    const q = k => sh.querySelector(`[data-k="${k}"]`), list = Left.sofaList, l = Left.S.sofa;
    const cas = list.filter(w => w.who === 'cas').length, ret = list.length - cas;
    setText(q('sSub'), `${C().sofa.seats} 個座位・${cas} 位在等娛樂桌、${ret} 位在休息`);
    setText(q('sNow'), list.length + '/' + C().sofa.seats);
    setText(q('sKept'), Fmt.num(l.kept));
    const b = q('sUp');
    if (b) { if (l.lv >= C().sofa.maxLv) UI.btnState(b, { disabledText: '已滿級' }); else UI.btnState(b, { cost: Left.upCost('sofa'), label: '升級', col: true }); }
  }
  // ================= P13c 奧馬哈桌、短牌桌面板（設計稿 e1：荷官卡 → 手牌張數 → 升級）=================
  const mmss = s => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // 一疊扇形手牌小圖（數得出 4／5／6 張）
  function fanCanvas(n) {
    const W = 7 + (n - 1) * 4, H = 11, K = 3, cv = document.createElement('canvas');
    cv.className = 'fan'; cv.width = W; cv.height = H; cv.style.width = W * K + 'px'; cv.style.height = H * K + 'px';
    const c = cv.getContext('2d');
    for (let i = 0; i < n; i++) { const x = i * 4; c.fillStyle = Px.OUT; c.fillRect(x, 0, 7, 11); c.fillStyle = Px.PAL.card; c.fillRect(x + 1, 1, 5, 9); c.fillStyle = i % 2 ? '#D9483A' : '#1E1210'; c.fillRect(x + 2, 2, 1, 2); c.fillRect(x + 3, 5, 1, 1); }
    return cv;
  }
  // 每個張數格子的狀態：on 使用中／pend 等著換／cool 冷卻中／free 免費切換／buy 可以買／lock 牌桌等級不夠
  function hcState(t, v) {
    if (v === t.variant) return 'on';
    if (t.pend === v) return 'pend';
    if (t.owned.includes(v)) return XPoker.coolLeft(t) > 0 ? 'cool' : 'free';
    return XPoker.lvOk(v, t.id) ? 'buy' : 'lock';
  }
  function xpKey() {
    const t = XPoker.T(xpKind);
    if (!t) return 'xp|none|' + xpKind;
    const hc = t.kind === 'plo' ? XPoker.VARIANTS.map(v => hcState(t, v)).join(',') : '';
    return ['xp', xpKind, XPoker.nameOf(t), t.owned.join(''), t.tierId, t.kind === 'plo' ? t.variant : '', hc, Game.dealerVisible(), Game.serviceVisible(), Game.tierUpVisible(), typeof Jackpot !== 'undefined' && Jackpot.running()].join('|');
  }
  function hcBox(t) {
    const btn = v => {
      const s = hcState(t, v), seats = XPoker.vcfg(v).seats;
      let tail = '';
      if (s === 'on') tail = '<em>使用中</em>';
      else if (s === 'free') tail = '<em>免費切換</em>';
      else if (s === 'pend') tail = '<em data-k="hcPend">下一手換</em>';
      else if (s === 'cool') tail = '<em data-k="hcCool"></em>';
      else if (s === 'buy') tail = `<span class="btn btn-gold px" data-k="hcBuy${v}"></span>`;
      else tail = `<em>牌桌等級<br>Lv${XPoker.vcfg(v).atTableLv} 開放</em>`;
      const act = s === 'free' || s === 'on' ? `data-act="xpV" data-v="${v}"` : s === 'pend' ? 'data-act="xpCancel"' : s === 'buy' ? `data-act="xpBuyV" data-v="${v}"` : '';
      return `<button class="hc ${s === 'free' || s === 'buy' ? '' : s}" data-fan="${v}" ${act}><b>${v} 張</b><small>${seats} 人桌</small>${tail}</button>`;
    };
    return `<div class="hc3">${XPoker.VARIANTS.map(btn).join('')}</div>`;
  }
  // 兩張奧馬哈桌都開了、而且買過 5／6 張：「5 張、6 張買過了，兩張奧馬哈桌都能用。」
  const sharedTxt = vs => { const l = vs.filter(v => v > 4); return l.length && XPoker.omTables().length > 1 ? C().text.ploShared.replace('{v}', l.map(v => v + ' 張').join('、')) : ''; };
  function xpBuild() {
    const t = XPoker.T(xpKind);
    if (!t) return `${head('table', XPoker.nameOf(xpKind), 'xSub', '還沒開')}<p class="sheet-p">這張桌還沒開。</p>`;
    const plo = t.kind === 'plo', T = C().text;
    const P9 = typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on();
    const title = plo ? `${XPoker.nameOf(t)} <span style="color:var(--plo)">PLO${t.variant}</span>` : `${XPoker.nameOf(t)} <span style="color:var(--sd)">6+</span>`;
    const jp = typeof Jackpot !== 'undefined' && Jackpot.running();
    const bbj = plo ? `<div class="bbjline">壞牌彩池：${esc(T.bbjOmahaLine.replace(/^奧馬哈桌：/, ''))}現在 ${t.variant} 張＝${esc(XPoker.bbjName(t.id))}。${jp ? '' : '（彩池目前沒辦）'}</div>`
      : '<div class="bbjline off">短牌桌不參加壞牌彩池：不提撥、不會開出，客人也不會因為提撥坐得比較短。</div>';
    const hc = plo ? `<div class="sec row">手牌張數<span style="margin-left:auto;font-size:11px;color:var(--muted)">切換冷卻 ${Math.round(C().omaha.switchCooldownSec / 60)} 分鐘・這手打完才換</span></div>
      ${hcBox(t)}<div data-k="hcBar"></div><div class="xp-note">${T.ploNote}${sharedTxt(t.owned) ? '<br>' + sharedTxt(t.owned) : ''}</div>` : '';
    const blind = Game.tierUpVisible() ? `<div class="blind px" data-row="xblind"><canvas class="pxicon" data-icon="chips" width="16" height="16" style="width:32px;height:32px"></canvas>
        <div><div class="lv" data-k="bdLv"></div><div class="bv num" data-k="bdV"></div><div class="bn" data-k="bdN"></div><div class="bn2" data-k="bdN2"></div></div>
        <button class="btn" data-act="xpTier" data-k="bdBtn" style="min-width:112px"></button><div class="need-row hidden" data-k="bdNeed"></div></div>` : '';
    const rows = [`<div class="up px" data-row="xlevel"><div class="ic px"><canvas data-icon="table" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div class="up-mid"><div class="nm">牌桌等級<em data-k="lvLv"></em><span class="capnote" data-k="lvCap"></span></div><div class="ef" data-k="lvEf"></div>
          <div class="modes"><button class="mode" data-act="xpMode" data-v="1">×1</button><button class="mode" data-act="xpMode" data-v="10">×10</button><button class="mode" data-act="xpMode" data-v="max">最多</button></div></div>
        <button class="btn" data-act="xpLevel" data-k="lvBtn"></button></div>`];
    if (P9 && Game.dealerVisible()) rows.push(`<div class="up px" data-row="xdealer"><div class="ic px"><canvas data-icon="dealer" width="16" height="16"></canvas></div>
        <div class="up-mid"><div class="nm"><span data-k="dlName"></span><em data-k="dlLv"></em></div><div class="ef" data-k="dlEf"></div><div class="ef ef2" data-k="dlEf2"></div></div>
        <button class="btn" data-act="xpDealer" data-k="dlBtn"></button></div>`);
    if (Game.serviceVisible()) rows.push(`<div class="up px" data-row="xservice"><div class="ic px"><canvas data-icon="tea" width="16" height="16"></canvas></div>
        <div class="up-mid"><div class="nm">${P9 ? CONFIG_P5.rename.service : '桌邊服務'}<em data-k="svLv"></em><span class="capnote" data-k="svCap"></span></div><div class="ef" data-k="svEf"></div></div>
        <button class="btn" data-act="xpSvc" data-k="svBtn"></button></div>`);
    return `<div class="grab"></div>
      <div class="sheet-head"><div class="hic"><canvas class="pxicon" data-icon="table" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div><h2>${title}</h2><div class="sub num" data-k="xSub"></div></div><button class="x px" data-act="close" aria-label="關閉">×</button></div>
      <div class="stats num">
        <div class="stat px"><div class="k">座位</div><div class="v"><span data-k="xSeat"></span><small data-k="xSeatMax"></small></div></div>
        <div class="stat px"><div class="k">抽水 / 分鐘</div><div class="v sm gold" data-k="xRpm"></div></div>
        <div class="stat px"><div class="k">每手</div><div class="v"><span data-k="xSec"></span><small> 秒</small></div></div>
      </div>
      ${P9 ? P9UI.tableCardHtml() : ''}
      ${hc}${bbj}
      <div class="sec">升級</div>
      ${blind}
      <div class="ups">${rows.join('')}</div>
      <div class="note-line" data-k="note"></div>
      ${UI.gateHelpHtml(t)}`;
  }
  function xpUpdate(sh) {
    const t = XPoker.T(xpKind);
    if (!t) return;
    const q = k => sh.querySelector(`[data-k="${k}"]`), btn = UI.btnState;
    const seated = XPoker.seatedOf(t), playing = t.state === 'playing', minP = XPoker.minPlayers(t), seats = XPoker.seatsOf(t);
    const tier = Game.tierOf(t);
    setText(q('xSub'), (playing ? '營業中' : `等開桌（${seated.length}/${minP}）`) + `・${tier.name} ${Fmt.num(tier.sb)}/${Fmt.num(tier.bb)}・${xpWho(t.id)}`);
    setText(q('xSeat'), String(t.guests.length)); setText(q('xSeatMax'), ' / ' + seats);
    setText(q('xRpm'), playing ? Fmt.num(XPoker.rakeFor(t, seated.length, Sim.potAddOf(seated)) * 60 / XPoker.handSec(t) * (typeof MtGame !== 'undefined' ? MtGame.mult : 1)) : '0');
    setText(q('xSec'), (Math.round(XPoker.handSec(t) * 10) / 10).toFixed(1));
    if (typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on()) { P9UI.updateTableCard(sh, t.id); P9UI.dealerRowState(t, t.id, q, btn); }
    // 手牌張數：等著換／冷卻中
    if (t.kind === 'plo') {
      const bar = q('hcBar'), cool = XPoker.coolLeft(t), wait = XPoker.waitFor(t);
      let h = '';
      if (t.pend) h = `<div class="hc-bar pend">${wait > 0 ? `等 ${wait} 位客人離開後切換（現在 ${t.guests.length} 人，${t.pend} 張最多 ${XPoker.vcfg(t.pend).seats} 人）。不趕客人。` : `這手打完後換成 ${t.pend} 張（${XPoker.vcfg(t.pend).seats} 人桌）`}<button class="btn btn-ghost px" data-act="xpCancel">取消</button></div>`;
      else if (cool > 0) h = `<div class="hc-bar cool">剛換成 ${t.variant} 張，${mmss(cool)} 後才能再換</div>`;
      if (bar && bar._html !== h) { bar.innerHTML = h; bar._html = h; }
      sh.querySelectorAll('[data-k="hcCool"]').forEach(el => setText(el, '冷卻 ' + mmss(cool)));
      sh.querySelectorAll('[data-k="hcPend"]').forEach(el => setText(el, wait > 0 ? '等 ' + wait + ' 位離開' : '下一手換'));
      [5, 6].forEach(v => { const b = q('hcBuy' + v); if (b) { const cost = XPoker.buyCost(v), ok = st().coins >= cost; const html = ok ? `購買<small class="num">${Fmt.num(cost)}</small>` : `<span>${Fmt.num(cost)}</span><small>還差 ${Fmt.num(Math.ceil(cost - st().coins))}</small>`; const cls = ok ? 'btn btn-gold px' : 'btn btn-off px'; if (b.className !== cls) b.className = cls; if (b._html !== html) { b.innerHTML = html; b._html = html; } } });
    }
    // 牌桌等級（同撲克桌：×1／×10／最多；P13g 不超過這級盲注的上限，共用 UI.levelRow）
    sh.querySelectorAll('[data-act="xpMode"]').forEach(b => b.classList.toggle('on', String(xpMode) === b.dataset.v));
    const nextV = t.kind === 'plo' ? XPoker.VARIANTS.find(v => !t.owned.includes(v) && !XPoker.lvOk(v, t.id)) : null;
    const extra = nextV ? `<br><span class="ms">Lv${XPoker.vcfg(nextV).atTableLv} 開放 ${nextV} 張手牌</span>` : '';
    UI.levelRow(sh, q, t, xpMode, 'xpLevel', extra);
    // 座椅舒適
    { const V = CONFIG.upgrades.service, P9 = typeof Dealers !== 'undefined' && Dealers.on();
      const pctS = lv => Math.round((P9 ? CONFIG_P5.seat.stayBonusPerLv : V.stayBonus) * lv * 100);
      UI.seatRow(q, t, 'xpSvc', '客人多坐一會：停留', pctS); }
    // 盲注（P13g 門檻：「還差」標籤捲到 xlevel／xservice）
    UI.blindRow(q, t, { level: 'xlevel', service: 'xservice' }, (nx, tier) => nx.name + (t.kind === 'plo' && t.variant === 4 && nx.minPlayers > tier.minPlayers ? `・4 張要 ${nx.minPlayers} 人才開桌` : ''));
    setText(q('note'), playing ? '' : `湊滿 ${minP} 位客人才會開桌。客人等太久會離開。`);
  }
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; } };
  // 面板、地圖上的 P13c 按鈕（回傳同 onAct）
  function xpAct(act, b) {
    if (!xpOn()) return false;
    if (act === 'leftXpOpen') {
      const k = b.dataset.v;
      if (XPoker.openTable(k)) { Game.save(); UI.toast(XPoker.nameOf(k) + '開張！'); open('xp', k); return true; }
      UI.toast(XPoker.canOpen(k) ? '金幣不夠' : '還不能開');
      return 'render';
    }
    const t = XPoker.T(xpKind);
    if (!t) return false;
    switch (act) {
      case 'xpMode': xpMode = b.dataset.v === 'max' ? 'max' : Number(b.dataset.v); return 'render';
      case 'xpV': {
        const v = Number(b.dataset.v);
        if (v === t.variant) { if (t.pend) { XPoker.cancelSwitch(xpKind); Game.save(); } return 'render'; }
        if (XPoker.coolLeft(t) > 0) { UI.toast('剛換過，' + mmss(XPoker.coolLeft(t)) + ' 後才能再換'); return 'render'; }
        if (XPoker.requestSwitch(v, xpKind)) { Game.save(); if (t.pend) UI.toast(XPoker.waitFor(t) > 0 ? `等 ${XPoker.waitFor(t)} 位客人離開後換成 ${v} 張` : `這手打完後換成 ${v} 張`); else UI.toast('換成 ' + v + ' 張了'); }
        return 'render';
      }
      case 'xpCancel': if (XPoker.cancelSwitch(xpKind)) { Game.save(); UI.toast('取消切換'); } return 'render';
      case 'xpBuyV': {
        const v = Number(b.dataset.v);
        if (XPoker.buyVariant(v, xpKind)) { Game.save(); UI.toast(sharedTxt([v]) || `買好了！奧馬哈桌可以切換成 ${v} 張`); }
        else UI.toast(XPoker.lvOk(v, xpKind) ? '金幣不夠' : `牌桌等級 Lv${XPoker.vcfg(v).atTableLv} 才能買`);
        return 'render';
      }
      case 'xpLevel': if (Game.buyTableLevels(t, Number(b.dataset.n || 1))) Game.save(); else UI.toast(t.tableLevel >= Game.levelCap(t) ? '這級盲注已經升滿了' : '金幣不夠'); return 'render';
      case 'xpSvc': if (Game.buyService(t)) Game.save(); else UI.toast(t.serviceLv >= Game.seatCap(t) ? '這級盲注已經升滿了' : '金幣不夠'); return 'render';
      case 'xpTier': if (Game.tierUpState(t).reason === 'need') { st().flags.gateTapped = true; Game.save(); } if (Game.buyTierUp(t)) Game.save(); return 'render';
      case 'xpDealer': if (Game.buyDealer(t)) Game.save(); return 'render';
    }
    return false;
  }
  function build(kind) { if (isSvK(kind)) return SvipUI.build(kind); return kind === 'xp' ? xpBuild() : kind === 'coffee' ? coffeeBuild() : kind === 'sofa' ? sofaBuild() : buyBuild(); }
  function afterRender(kind, sh) {
    if (isSvK(kind)) { SvipUI.afterRender(kind, sh); return; }
    sh.querySelectorAll('[data-fan]').forEach(b => { if (!b.querySelector('canvas.fan')) b.prepend(fanCanvas(Number(b.dataset.fan))); });
    sh.querySelectorAll('canvas[data-food]').forEach(cv => P5Px.paintFood(cv, cv.dataset.food));
    sh.querySelectorAll('[data-ax]').forEach(el => { el.innerHTML = ''; el.appendChild(LeftPx.axingCanvas(2)); });
  }
  function update(kind, sh) { if (isSvK(kind)) { SvipUI.update(kind, sh); return; } if (kind === 'xp') xpUpdate(sh); else if (kind === 'coffee') coffeeUpdate(sh); else if (kind === 'sofa') sofaUpdate(sh); else buyUpdate(sh); }
  function open(kind, k) {
    if (kind === 'leftBuy') buyKind = k === 'sofa' || k === 'sg' || k === 'nn' || isXpK(k) ? k : 'coffee';
    if (kind === 'xp') { xpKind = isXpK(k) ? k : 'plo'; xpMode = 1; }
    UI.openSheetKind(kind);
    if (kind === 'xp') { const sh = document.querySelector('#sheet'); Scene.focusXp(xpKind, sh ? sh.getBoundingClientRect().height : 300); }
  }
  // 面板裡的點擊（回傳 'render'＝要重畫；true＝處理掉了；false＝不是這裡的）
  function onAct(act, b) {
    if (svOk()) { const sr = SvipUI.onAct(act, b); if (sr) return sr; }
    const xr = xpAct(act, b);
    if (xr) return xr;
    if (act === 'leftCasOpen') {   // P13b 開三公桌／妞妞桌
      const k = b.dataset.v;
      if (Casino.openTable(k)) { Game.save(); UI.toast(Casino.cfg(k).name + '開張！'); UI.openCasino(k); return true; }
      UI.toast(Casino.canOpen(k) ? '金幣不夠' : '還不能開');
      return 'render';
    }
    if (act === 'leftFacBuild') {
      const k = b.dataset.v;
      if (Left.buildFac(k)) { Game.save(); UI.toast(k === 'coffee' ? C().coffee.name + '開張！' : C().sofa.name + '蓋好了！'); open(k); return true; }
      UI.toast(Left.facUnlocked() ? '金幣不夠' : C().text.needBar);
      return 'render';
    }
    if (act === 'leftUp') {
      if (Left.upgradeFac(b.dataset.v)) Game.save(); else UI.toast('金幣不夠');
      return 'render';
    }
    return false;
  }
  // 地圖上的按鈕（Scene 的 onMapAct）
  function onMapAct(act, b) {
    if (act === 'leftBuild') {
      const ph = Number(b.dataset.v);
      if (!Left.ready(ph)) return;
      if (Left.startBuild(ph)) { Game.save(); UI.toast(ph === 1 ? '左側擴建一期開工！' : '左側擴建二期開工！'); Scene.render(); }
      else UI.toast('金幣不夠');
      return;
    }
    if (act === 'leftBuy') { if (b.dataset.v === 'svip') { if (svOk()) SvipUI.open('svipBuy'); return; } open('leftBuy', b.dataset.v); }
  }
  // 點左欄的咖啡櫃、沙發
  function onLeftTap(k) {
    if (k === 'svip') { if (svOk()) SvipUI.onTap(); return; }   // P13i 天字號桌
    if (isCasK(k)) { if (Casino.isOpen(k)) UI.openCasino(k); else open('leftBuy', k); return; }   // P13b 三公、妞妞
    if (isXpK(k)) { if (!xpOn()) return; if (XPoker.isOpen(k)) open('xp', k); else if (XPoker.canOpen(k) || XPoker.isSecond(k)) open('leftBuy', k); else UI.toast(xpLock(k)); return; }   // P13c 奧馬哈、短牌
    if (Left.S[k] && Left.S[k].built) { open(k); return; }
    if (Left.facUnlocked()) open('leftBuy', k);
    else UI.toast(C().text.needBar);
  }

  // ================= 開放提示（js/ui.js 的 HINTS 用）=================
  // 提示文字：施工條件達成、完工（js/left.js 的佇列放出來後才出，舊存檔一則一則來）
  const NOTICE_TEXT = { leftP1: () => C().text.p1Ready, leftP1Done: () => C().text.p1Done, leftP2: () => C().text.p2Ready, leftP2Done: () => C().text.p2Done,
    leftSg: () => C().text.sgOpen, leftNn: () => C().text.nnOpen,
    leftPlo: () => C().text.ploOpen, leftSd: () => C().text.sdOpen, leftPlo2: () => C().text.plo2Open, leftSd2: () => C().text.sd2Open, leftSvip: () => C().text.svOpen, leftPlo5: () => C().text.plo56.replace('{n}', '5'), leftPlo6: () => C().text.plo56.replace('{n}', '6') };
  const NOTICE_WHEN = {
    leftP1: () => Left.ready(1), leftP1Done: () => Left.phase() >= 1,
    leftSg: () => Left.phase() >= 1 && casOn() && Casino.canOpen('sg'), leftNn: () => Left.phase() >= 1 && casOn() && Casino.canOpen('nn'),
    leftP2: () => Left.ready(2), leftP2Done: () => Left.phase() >= 2,
    leftPlo: () => xpOn() && XPoker.canOpen('plo'), leftSd: () => xpOn() && XPoker.canOpen('sd'), leftPlo2: () => xpOn() && XPoker.canOpen('plo2'), leftSd2: () => xpOn() && XPoker.canOpen('sd2'), leftSvip: () => typeof Svip !== 'undefined' && Svip.canOpen(), leftPlo5: () => xpOn() && XPoker.canBuy(5), leftPlo6: () => xpOn() && XPoker.canBuy(6),
  };
  const hintWhen = id => on() && !!st() && !!NOTICE_WHEN[id] && Left.noticeShown(id) && NOTICE_WHEN[id]();
  const hintText = id => NOTICE_TEXT[id] ? NOTICE_TEXT[id]() : '';

  // ================= 左邊緣小標的觸發 =================
  let lastCas = 0, lastTea = false, lastCasPing = -1e9;
  function init() {
    Bus.on('leftNotice', e => {
      if (e.id === 'leftP1' || e.id === 'leftP2') Scene.leftPing('可以擴建了', e.id === 'leftP1' ? Scene.OY() : Scene.OY() + 20);
      if (e.id === 'leftSg' || e.id === 'leftNn') { const k = e.id === 'leftSg' ? 'sg' : 'nn'; Scene.leftPing((k === 'sg' ? '三公桌' : '妞妞桌') + '開放', Scene.casinoPoint(k).y, '左欄娛樂段'); }
      const xk = { leftPlo: 'plo', leftSd: 'sd', leftPlo2: 'plo2', leftSd2: 'sd2' }[e.id];
      if (xk) { const k = xk; Scene.leftPing(XPoker.nameOf(k) + '開放', Scene.leftPoint(k).y + 30, '左欄撲克段'); }
      if (e.id === 'leftSvip') Scene.leftPing(C().svip.name + '開放', Scene.leftPoint('svip').y + 30, '左欄撲克段', 'sv');   // P13i
      if (e.id === 'leftPlo5' || e.id === 'leftPlo6') Scene.leftPing('奧馬哈 ' + e.id.slice(-1) + ' 張可以買了', Scene.leftPoint('plo').y + 30, '點奧馬哈桌');
    });
    // P13c 奧馬哈、短牌的抽水跳字（左欄）；大底池跳大字
    Bus.on('xpHand', e => { if (!Scene.xpFloat) return; if (e.bigPot) Scene.xpFloat(e.k, (e.bigPot === 'royal' ? '皇家同花順！' : '大底池！') + ' +' + Fmt.round(e.rake), 'big'); else if (e.rake > 0) Scene.xpFloat(e.k, '+' + Fmt.round(e.rake)); });
    Bus.on('xpSwitch', e => { if (Scene.xpFloat) Scene.xpFloat(e.k, '換成 ' + e.to + ' 張', 'big'); });
    // P13b 三公、妞妞開出三公／牛牛、客人大贏：停在主店時左邊緣跳「◀ 三公！」小標（美術規範 17-2、設計稿 b4）；第一次開出時多一則說明
    Bus.on('casinoRound', e => {
      if (!isCasK(e.kind) || !on() || !st()) return;
      const y = Scene.casinoPoint(e.kind).y + 14;
      if (e.label) Scene.leftPing(e.label, y, Casino.cfg(e.kind).name);
      else if (e.bigWin) Scene.leftPing('客人大贏！', y, Casino.cfg(e.kind).name);
      const first = e.kind === 'sg' ? (e.label ? 'sgFirst' : null) : (/牛/.test(e.label || '') ? 'nnFirst' : null);
      if (first && !st().seenHints.includes(first)) { st().seenHints.push(first); UI.toast(C().text[first]); }
    });
    Bus.on('sofaChange', () => {
      const n = Left.sofaList.filter(w => w.who === 'cas').length;
      const now = performance.now();
      if (n > lastCas && now - lastCasPing > 60000) { lastCasPing = now; Scene.leftPing('沙發有客人等位', 80, '娛樂桌坐滿了'); }
      lastCas = n;
    });
  }
  let acc = 0;
  function frame(dtMs) {
    if (!on() || !st()) return;
    acc += dtMs; if (acc < 1000) return; acc = 0;
    const tea = Left.coffeeOn() && Left.teaTime();
    if (tea && !lastTea) Scene.leftPing('下午茶時段', 40, '咖啡點單 ×' + C().coffee.teaMult);
    lastTea = tea;
  }

  return { KINDS, xpOpenKind: () => xpKind, sheetKey, build, afterRender, update, onAct, onMapAct, onLeftTap, open, tags, hintWhen, hintText, init, frame, signHtml };
})();
