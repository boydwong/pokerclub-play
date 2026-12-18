// P13d 高額桌面板（點高額百家樂／高額 21 點打開，底部滑出）；由 CasinoUI.build／update／onAct 轉過來
// 照設計稿 docs/設計稿/P13d_高額桌/index.html 第 6 節與 docs/美術規範.md 17-10；規則在 js/hicasino.js
const HiUI = (() => {
  const st = () => Game.S;
  const H = () => CONFIG_LEFT.highStakes;
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(cv => { if (!cv._p) { Px.paintIcon(cv, cv.dataset.icon); cv._p = 1; } });
  const setHTML = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; paintIcons(el); } };
  const money = v => (v < 0 ? '−' : '+') + Fmt.num(Math.abs(Math.round(v)));   // 負號用全形
  const pct = () => Math.round(H().maxBetOfCash * 100);
  const COIN = '<canvas class="pxicon" data-icon="coin" width="9" height="9" style="width:18px;height:18px;flex:none;margin-top:2px"></canvas>';
  const LOCK = '<canvas class="pxicon" data-icon="lock" width="14" height="14" style="width:28px;height:28px;flex:none"></canvas>';

  function build(k) {
    const F = HiCasino.cfgOf(k);
    return `
      <div class="grab"></div>
      <div class="sheet-head hi-head">
        <div class="hic"><canvas class="pxicon" data-icon="${k}" width="14" height="14" style="width:28px;height:28px"></canvas></div>
        <div><h2>${F.short}<b class="vipb">VIP</b></h2><div class="sub num" data-k="hSub"></div></div>
        <button class="x px" data-act="close" aria-label="關閉">×</button>
      </div>
      <div data-k="hWarn"></div>
      <div class="stats num">
        <div class="stat px"><div class="k">座位</div><div class="v"><span data-k="hSeat"></span><small> 人</small></div></div>
        <div class="stat px"><div class="k">每位每注</div><div class="v sm" data-k="hBet"></div></div>
        <div class="stat px"><div class="k">每局</div><div class="v"><span>${F.roundSec}</span><small> 秒</small></div></div>
      </div>
      <div class="sec">店的輸贏</div>
      <div class="pl px num">
        <div data-k="hSuit"></div>
        <div class="pl-top"><span class="k">本次上線 盈虧</span><b class="v hpl-big" data-k="hSess"></b></div>
        <div class="pl-sub" style="margin-top:4px">最近 1 小時<span data-k="hH1"></span></div>
        <div data-k="hLine"></div>
        <div class="bars-x"><span>1 小時前</span><span>每 1 分鐘一點</span><span>現在</span></div>
        <div class="pl-row"><span>今天最大一局 贏</span><b class="up-c" data-k="hDayW"></b></div>
        <div class="pl-row"><span>今天最大一局 輸</span><b class="dn-c hi" data-k="hDayL"></b></div>
        <div class="pl-row"><span>大戶贏走（幫你宣傳）</span><b class="heat"><canvas data-icon="flame" width="8" height="8"></canvas><span data-k="hBig"></span></b></div>
      </div>
      <div class="hi-reserve">${COIN}<div data-k="hRes"></div></div>
      <div class="longrun"><canvas data-icon="chips" width="16" height="16"></canvas><div>${H().text.longRun}<small>${H().text.offline}</small></div></div>
      <div class="sec">升級</div>
      <div class="ups">
        <div class="up px" data-row="hbet">
          <div class="ic px"><canvas data-icon="chips" width="16" height="16"></canvas></div>
          <div class="up-mid"><div class="nm">下注上限<em data-k="hLv"></em><span class="capnote" data-k="hCap"></span></div><div class="ef num" data-k="hEf"></div><div class="ef mut hi-orange">${H().text.upNote}</div></div>
          <button class="btn" data-act="hbet" data-k="hBtn"></button>
        </div>
      </div>
      <div class="morefade" data-k="hMore"><span>▼ 往下還有</span></div>`;
  }

  // 1 小時折線：61 點（每分鐘一點，累計盈虧），0 以上綠、0 以下紅、虛線＝0
  function chart(line, k) {
    const mx = Math.max(1, ...line.map(Math.abs));
    const pts = line.map((v, i) => `${(i / (line.length - 1) * 300).toFixed(1)},${(35 - v / mx * 30).toFixed(1)}`).join(' ');
    const id = 'hl' + k;
    return `<svg class="hline" viewBox="0 0 300 70" preserveAspectRatio="none"><defs><clipPath id="${id}u"><rect x="0" y="0" width="300" height="35"/></clipPath><clipPath id="${id}d"><rect x="0" y="35" width="300" height="35"/></clipPath></defs>
      <line x1="0" y1="35" x2="300" y2="35" stroke="#7A4A28" stroke-dasharray="4 3"/>
      <polyline points="${pts}" fill="none" stroke="#7EE07A" stroke-width="2.5" stroke-linejoin="round" clip-path="url(#${id}u)"/>
      <polyline points="${pts}" fill="none" stroke="#FF6A5A" stroke-width="2.5" stroke-linejoin="round" clip-path="url(#${id}d)"/></svg>`;
  }

  function update(sh, k) {
    const q = key => sh.querySelector(`[data-k="${key}"]`);
    const t = HiCasino.T(k);
    if (!t) return;
    const n = t.guests.length, seats = H().seats, ok = HiCasino.reserveOk(k);
    setText(q('hSub'), (n ? '營業中' : ok ? '沒有客人' : '準備金不足') + `・${n}/${seats} 人・只有大戶`);
    setHTML(q('hWarn'), ok ? '' : `<div class="hi-warn">${LOCK}<div>${H().text.noReserve}<small>現金至少要 ${Fmt.num(Math.ceil(HiCasino.needCash(k)))} 才有大戶上桌（每局下注上限＝現金的 ${Math.round(HiCasino.capRate(k) * 100)}%）</small></div></div>`);
    setText(q('hSeat'), n + '/' + seats);
    { const sm = typeof Suits !== 'undefined' ? Suits.tableMods(k) : null, mul = sm && sm.betMult > 1 ? sm.betMult : 1;   // 黑桃夫人／方塊先生在這桌：每注 ×2／×3
      setHTML(q('hBet'), Fmt.num(HiCasino.baseBet(k) * mul) + (mul > 1 ? ` <small>×${mul}</small>` : '')); }
    setHTML(q('hSuit'), suitLine(k));   // P13e 黑桃夫人／方塊先生「這一趟」
    const S = HiCasino.stats(k);
    const se = q('hSess'); setText(se, money(S.sess)); se.className = 'v hpl-big ' + (S.sess < 0 ? 'neg' : 'pos');
    setText(q('hH1'), '　' + money(S.h1));
    setHTML(q('hLine'), chart(S.line, k));
    setText(q('hDayW'), S.dayWin > 0 ? money(S.dayWin) : '—');
    setText(q('hDayL'), S.dayLoss > 0 ? money(-S.dayLoss) : '—');
    setText(q('hBig'), `${S.bigLoss} 次・熱度 +${S.bigHeat}`);
    setHTML(q('hRes'), `<b>準備金上限</b>：每局全桌最多下注 <b>${Fmt.num(Math.floor(HiCasino.capBet(k)))}</b>（現金的 ${Math.round(HiCasino.capRate(k) * 100)}%）<small>現金越多，大戶下得越大；一局不可能把店輸垮。</small>`);
    // 下注上限
    const max = H().betLevel.max, btn = q('hBtn');
    const m = lv => '×' + (Math.round(HiCasino.betMult(lv) * 10) / 10);
    // P13g（企劃 97-4）：店內最高 VIP 桌 → 最多 Lv6；有頂級 VIP 桌 → Lv10。到了 → 「已到這級上限」（點了跳說明）
    const cap = HiCasino.betCap(), capped = t.betLv < max && t.betLv >= cap;
    setText(q('hCap'), cap < max ? `（最多 Lv${cap}）` : '');
    const row = btn.closest('.up'); if (row) row.classList.toggle('capped', capped);
    btn.dataset.act = capped ? 'capGo' : 'hbet';
    if (t.betLv >= max) {
      setText(q('hLv'), 'Lv.' + t.betLv);
      setHTML(q('hEf'), `每注 ${m(t.betLv)}（已滿級）`);
      UI.btnState(btn, { disabledText: '已滿級' });
    } else if (capped) {
      setText(q('hLv'), 'Lv.' + t.betLv);
      setHTML(q('hEf'), `每注 ${m(t.betLv)}`);
      UI.btnState(btn, { cap: H().text.capTop.replace('{n}', max) });
      btn.dataset.msg = H().text.capTopToast.replace('{n}', max);
    } else {
      setText(q('hLv'), `Lv.${t.betLv} → ${t.betLv + 1}`);
      setHTML(q('hEf'), `每注 ${m(t.betLv)} → <b>${m(t.betLv + 1)}</b>`);
      UI.btnState(btn, { cost: HiCasino.betCost(k, t.betLv), label: '升級', col: true });
    }
    const more = q('hMore');
    if (more) more.classList.toggle('gone', sh.scrollTop + sh.clientHeight >= sh.scrollHeight - 30);
  }

  // P13e 面板多一行「黑桃夫人這一趟／方塊先生這一趟：店 ±X」（設計稿第 8 區、美術規範 18-4）
  const mmss = sec => Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");
  function suitLine(k) {
    const L = typeof Suits !== "undefined" ? Suits.panelLine(k) : null;
    if (!L) return "";
    const sp = L.id === "spade", ch = sp ? "♠" : "♦";
    const small = sp ? `她那桌下注 ×${CONFIG_LEFT.suits.spade.tableBetMult}${L.live ? "・還會待 " + mmss(L.left) : "・已離開"}`
      : `停損 ${Math.round(L.stopWin) === Math.round(L.stopLoss) ? "±" + Fmt.num(Math.round(L.stopLoss)) : "−" + Fmt.num(Math.round(L.stopLoss)) + "／+" + Fmt.num(Math.round(L.stopWin))}（到了他就走）${L.live ? "" : "・已離開"}`;
    return `<div class="pl-row suitln ${L.id}" style="margin-top:0;border-top:none"><span><i class="sgl ${L.id}">${ch}</i> ${sp ? "黑桃夫人" : "方塊先生"}這一趟<small>${small}</small></span><b class="${L.pl < 0 ? "dn-c" : "up-c"}">店 ${money(L.pl)}</b></div>`;
  }

  function onAct(act, b, k) {
    if (act !== 'hbet') return false;
    if (HiCasino.buyBet(k)) { Game.save(); return 'render'; }
    UI.toast(HiCasino.T(k) && HiCasino.T(k).betLv >= H().betLevel.max ? '已滿級' : '金幣不夠');
    return true;
  }

  return { build, update, onAct };
})();
