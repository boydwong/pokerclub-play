// 娛樂桌面板（點 21 點桌／百家樂桌打開，底部滑出、可以捲動）
// 照 design/mockup-casino.html c6～c8 與 docs/美術規範.md 12-8。規則在 js/casino.js
// P5（荷官名冊）還沒做：不放「本桌荷官卡」與荷官升級列，改一行小字說明固定荷官（企劃 31-3）
const CasinoUI = (() => {
  const st = () => Game.S;
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; paintIcons(el); } };
  const money = v => (v < 0 ? '−' : '+') + Fmt.num(Math.abs(Math.round(v)));   // 店輸用全形負號（美術規範 12-6）
  let buyMode = 1;

  function build(k) {
    if (typeof HiUI !== 'undefined' && typeof HiCasino !== 'undefined' && HiCasino.isKey(k)) return HiUI.build(k);   // P13d 高額桌面板（js/hiui.js）
    const F = Casino.cfg(k);
    return `
      <div class="grab"></div>
      <div class="sheet-head">
        <div class="hic"><canvas class="pxicon" data-icon="${k}" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div><h2>${F.name}</h2><div class="sub num" data-k="cSub"></div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <div class="stats num">
        <div class="stat px"><div class="k">座位</div><div class="v"><span data-k="cSeat"></span><small> 人</small></div></div>
        <div class="stat px"><div class="k">平均每注</div><div class="v sm" data-k="cBet"></div></div>
        <div class="stat px"><div class="k">每局</div><div class="v"><span data-k="cSec"></span><small> 秒</small></div></div>
      </div>
      <div class="cas-dealer" data-k="cDealer"></div>
      <div class="sec">店的輸贏</div>
      <div class="pl px num">
        <div class="pl-top"><span class="k">最近 10 分鐘</span><b class="v" data-k="cM10"></b></div>
        <div class="bars" data-k="cBars"></div>
        <div class="bars-x"><span>10 分鐘前</span><span>每 1 分鐘一格</span><span>現在</span></div>
        <div class="pl-sub" data-k="cRounds"></div>
        <div class="pl-row"><span>最近 1 小時</span><b data-k="cH1"></b></div>
        <div class="pl-row"><span data-k="cSessT"></span><b data-k="cSess"></b></div>
        <div class="pl-row"><span>客人大贏（幫你宣傳）</span><b class="heat"><canvas data-icon="flame" width="8" height="8"></canvas><span data-k="cBig"></span></b></div>
      </div>
      <div class="longrun"><canvas data-icon="chips" width="16" height="16"></canvas><div>${longRun(k)}<small>${CONFIG_CASINO.hints.swingNote}</small></div></div>
      <div class="sec row">升級<div class="modes">
        <button class="mode" data-act="cmode" data-v="1">×1</button><button class="mode" data-act="cmode" data-v="10">×10</button><button class="mode" data-act="cmode" data-v="max">最多</button></div></div>
      <div class="ups">
        <div class="up px" data-row="cbet">
          <div class="ic px"><canvas data-icon="chips" width="16" height="16"></canvas></div>
          <div class="up-mid"><div class="nm">下注上限<em data-k="cBetLv"></em><span class="capnote" data-k="cCap"></span></div><div class="ef num" data-k="cBetEf"></div><div class="ef mut">輸贏起伏也會跟著變大</div></div>
          <button class="btn" data-act="cbet" data-k="cBetBtn"></button>
        </div>
        <div class="mile num" data-k="cMile"></div>
        <div class="up px" data-row="cside" data-k="cSideRow">
          <div class="ic px"><canvas data-icon="${k === 'sg' || k === 'nn' ? k : 'pair'}" width="14" height="14" style="width:28px;height:28px"></canvas></div>
          <div class="up-mid"><div class="nm">${Casino.sideCfg(k).name}<em>一次買斷</em></div><div class="ef">${sideText(k)}</div></div>
          <span data-k="cSideR"></span>
        </div>
      </div>
      <div class="morefade" data-k="cMore"><span>▼ 往下還有</span></div>`;
  }

  // P13b：三公、妞妞的長期說明、邊注（三公邊注／開放翻倍）說明（企劃第 90 節、設計稿 e5、e6）
  function longRun(k) {
    if (k === 'sg') return CONFIG_LEFT.text.longRunSg;
    if (k === 'nn') return CONFIG_LEFT.text.longRunNn;
    return k === 'bj' ? CONFIG_CASINO.hints.longRun21 : CONFIG_CASINO.hints.longRunBac;
  }
  function sideText(k) {
    if (k === 'sg') return CONFIG_LEFT.text.sgSide;
    if (k === 'nn') return CONFIG_LEFT.text.nnSide;
    return k === 'bj' ? '客人可以加押對子，店每局多賺約 3 成；對子開出時賠 12 倍。' : '客人可以加押莊對，店每局多賺約 4 成；莊對開出時全桌賠 11 倍。';
  }
  function update(sh, k) {
    if (typeof HiUI !== 'undefined' && typeof HiCasino !== 'undefined' && HiCasino.isKey(k)) return HiUI.update(sh, k);
    const q = key => sh.querySelector(`[data-k="${key}"]`);
    const t = Casino.T(k), F = Casino.cfg(k), s = st();
    const n = t.guests.length;
    setText(q('cSub'), n ? `營業中・${n}/${F.seats} 人` : '沒有客人');
    setText(q('cSeat'), n + '/' + F.seats);
    setText(q('cBet'), Fmt.num(Casino.avgBet(k)));
    setText(q('cSec'), String(Math.round(Casino.roundSec(k) * 10) / 10));   // 有荷官時秒數會有長小數，取 1 位
    // P9：接上荷官角色（企劃 4 第 31-3 節）；沒開 P9 時照舊
    if (typeof P9UI !== 'undefined' && typeof Dealers !== 'undefined' && Dealers.on()) P9UI.updateCasino(sh, k);
    else setHTML(q('cDealer'), `荷官：固定荷官（每局 ${Math.round(Casino.roundSec(k) * 10) / 10} 秒）<small>之後的版本可以派荷官、升級發牌速度</small>`);
    // 店的輸贏：負的時候只有大字和長條變珊瑚色
    const S = Casino.stats(k);
    const m10 = q('cM10');
    setText(m10, money(S.m10));
    m10.className = 'v ' + (S.m10 < 0 ? 'dn-c' : 'up-c');
    const mx = Math.max(1, ...S.bars.map(Math.abs));
    setHTML(q('cBars'), S.bars.map(v => `<i><b class="${v >= 0 ? 'u' : 'd'}" style="height:${v === 0 ? 0 : Math.max(2, Math.round(Math.abs(v) / mx * 21))}px"></b></i>`).join(''));
    setText(q('cRounds'), `店贏 ${S.w} 局・輸 ${S.l} 局・${k === 'bj' ? '平手' : '和局'} ${S.p} 局`);
    const h1 = q('cH1'); setText(h1, money(S.h1)); h1.className = S.h1 < 0 ? 'dn-c' : 'up-c';
    setText(q('cSessT'), `這次上線（${Fmt.duration(S.sessSec)}）`);   // 寫出範圍：和「最近 1 小時」是不同的範圍，可以一正一負
    const se = q('cSess'); setText(se, money(S.sess)); se.className = S.sess < 0 ? 'dn-c' : 'up-c';
    setText(q('cBig'), `${S.bigWins} 次・熱度 +${S.bigHeat}`);

    // 下注上限
    const B = CONFIG_CASINO.betLevel;
    sh.querySelectorAll('[data-act="cmode"]').forEach(b => b.classList.toggle('on', String(buyMode) === b.dataset.v));
    setText(q('cBetLv'), 'Lv.' + t.betLv);
    const btn = q('cBetBtn');
    // P13g（企劃 97-4）：下注上限最多到「店內最高盲注等級 × 5」；到了 → 「已到這級上限」（點了跳說明）
    const cap = Casino.betCap(k), top = Casino.topTier(), nxT = CONFIG.tiers[top.id];
    const capped = t.betLv < B.max && t.betLv >= cap;
    setText(q('cCap'), cap < B.max ? `（店裡最高${top.name}：最多 Lv${cap}）` : '');
    const bRow = btn.closest(".up"); if (bRow) bRow.classList.toggle("capped", capped);
    sh.querySelectorAll('[data-act="cmode"]').forEach(b => { if (b.dataset.v !== '1') b.classList.toggle('dim', capped); });
    btn.dataset.act = capped ? 'capGo' : 'cbet';
    if (t.betLv >= B.max) {
      setHTML(q('cBetEf'), `客人每注下得更大：平均每注 ${Fmt.num(Casino.avgBet(k))}（已滿級）`);
      UI.btnState(btn, { disabledText: '已滿級' });
    } else if (capped) {
      const nc = nxT ? Math.min(B.max, B.capPerTier * nxT.id) : B.max;
      setHTML(q('cBetEf'), `客人每注下得更大：平均每注 ${Fmt.num(Casino.avgBet(k))}`);
      UI.btnState(btn, { cap: nxT ? `有 ${nxT.name}後可到 Lv${nc}` : '先升盲注' });
      btn.dataset.msg = nxT ? `把任一張撲克桌升到${nxT.name}，下注上限就能升到 Lv${nc}` : '';
    } else {
      let nn, cost;
      if (buyMode === 'max') { const m = Casino.betMaxAffordable(k, s.coins); nn = Math.max(1, m.n); cost = m.n ? m.cost : Casino.betCostN(k, 1); }
      else { nn = Math.max(1, Math.min(buyMode, cap - t.betLv)); cost = Casino.betCostN(k, nn); }
      setHTML(q('cBetEf'), `客人每注下得更大：平均每注 ${Fmt.num(Casino.avgBet(k))} → <b>${Fmt.num(Casino.avgBet(k, t.betLv + nn))}</b>`);
      UI.btnState(btn, { cost, label: nn > 1 ? '+' + nn + ' 級' : '升級', col: true });
      btn.dataset.n = nn;
    }
    // 里程碑：還沒到 Lv15 → 「再 N 級開放對子邊注」＋15 格小方塊；之後寫下一個里程碑
    const need = Casino.sideAtLv(k), nm = Casino.nextBetMilestone(t.betLv);
    let mile;
    if (t.betLv < need) {
      let pips = '<span class="pips">';
      for (let i = 0; i < need; i++) pips += `<u class="${i < t.betLv ? 'on' : ''}"></u>`;
      mile = `<span>再 ${need - t.betLv} 級開放${Casino.sideCfg(k).name.replace(/^開放/, '')}</span>${pips}</span><span>${t.betLv}/${need}</span>`;
    } else mile = nm ? `<span>Lv.${nm} 每注再 ×${B.milestoneMult}</span>` : `<span>下注上限已升滿</span>`;
    setHTML(q('cMile'), mile);
    // 對子邊注：沒開放時整列變暗、灰框寫條件；可買時金色按鈕；買了綠框「已開放」
    const row = q('cSideRow'), r = q('cSideR');
    const avail = Casino.sideAvailable(k);
    row.classList.toggle('locked', !avail && !t.side);
    if (t.side) setHTML(r, '<span class="lock-cond ok-cond">已開放</span>');
    else if (!avail) setHTML(r, `<span class="lock-cond">下注上限<br>Lv.${need} 開放</span>`);
    else {
      if (!r.querySelector('button')) setHTML(r, '<button class="btn" data-act="cside"></button>');
      UI.btnState(r.querySelector('button'), { cost: Casino.sideCost(k), label: '購買', col: true });
    }
    // 「▼ 往下還有」：捲到底消失
    const more = q('cMore');
    if (more) more.classList.toggle('gone', sh.scrollTop + sh.clientHeight >= sh.scrollHeight - 30);
  }

  // 面板裡的按鈕；回傳 true＝處理掉了
  function onAct(act, b, k) {
    if (typeof HiUI !== 'undefined' && typeof HiCasino !== 'undefined' && HiCasino.isKey(k)) return HiUI.onAct(act, b, k);
    if (act === 'cmode') { buyMode = b.dataset.v === 'max' ? 'max' : Number(b.dataset.v); return 'render'; }
    let ok = false;
    if (act === 'cbet') ok = Casino.buyBet(k, Number(b.dataset.n || 1));
    else if (act === 'cside') ok = Casino.buySide(k);
    else return false;
    if (ok) { Game.save(); return 'render'; }
    UI.toast('金幣不夠');
    return true;
  }

  return { build, update, onAct };
})();
