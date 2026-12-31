// 好口碑（企劃 20 第 177 節）：事件卡選對店裡最需要的，之後幾小時牌桌收入 ×1.10，離開也算
// 規則、數字、文字都在 CONFIG_P4.events.repute；每個選項的類別是 options[i].kind（pop 拉人氣、care 顧客人、biz 顧生意）
// 存檔：不加新欄位，放在暫時效果 S.mods 裡，最多一筆 { id, kind:'repute', rakeMult, until 俱樂部秒數, table:null }
//   倍率一律用 config 的，不看存檔裡寫多少；時間最多到「現在＋12 小時」
// 範圍：撲克桌抽水（Game.rakeFor、XPoker.rakeFor）、娛樂桌收入（Casino.settle）、離線這兩種（Sim.offlineCalc）
//   不經過 Game.modMult，所以不會和事件卡、方針的上下限夾在一起；方針的「約多賺」也不含這一份
const Repute = (() => {
  const C = () => CONFIG_P4.events.repute;
  const st = () => Game.S;
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const is = m => !!m && m.kind === 'repute';
  const maxSec = () => C().maxHours * 3600;
  const row = until => ({ id: 'repute', kind: 'repute', rakeMult: C().mult, until, table: null });

  // ---- 時間和倍率 ----
  // 到俱樂部第幾秒結束（沒有＝現在）；存檔裡寫得再久也只算 12 小時
  function end() {
    const s = st(), now = s.clubAgeSec;
    return Math.min(now + maxSec(), (s.mods || []).reduce((a, m) => (is(m) && isNum(m.until) ? Math.max(a, m.until) : a), now));
  }
  const left = () => end() - st().clubAgeSec;
  // 現在的倍率（線上每一手、每一局結算時看）
  const mult = () => (left() > 0 ? C().mult : 1);
  // 離線的一格（從俱樂部第 age 秒開始、長 sec 秒）的平均倍率：這一格只有前面一段有好口碑時，只算那一段
  function multAt(age, sec) {
    const f = (end() - age) / sec;
    return f >= 1 ? C().mult : f > 0 ? 1 + (C().mult - 1) * f : 1;
  }
  // 延長 h 小時：只留一筆、只加時間。回傳實際加了幾秒（加滿就變少）
  function add(h) {
    const s = st(), from = end(), until = Math.min(from + h * 3600, s.clubAgeSec + maxSec());
    s.mods = Game.activeMods().filter(m => !is(m)).concat(row(until));
    return until - from;
  }
  // 讀檔（state.js sanitize）：好幾筆併成一筆（留最久的）、壞的丟掉、太久的只留 12 小時
  function sanitize(d, s) {
    const now = s.clubAgeSec, all = (Array.isArray(d.mods) ? d.mods : []).filter(m => is(m) && isNum(m.until) && m.until > now).map(m => m.until);
    s.mods = s.mods.filter(m => !is(m));
    if (all.length) s.mods.push(row(Math.min(now + maxSec(), Math.max(...all))));
  }

  // ---- 店裡最需要什麼：信封出現的那一刻就決定，之後不管等多久都一樣 ----
  // 出現的時刻＝S.events.seen[卡號][0]（發信封時就記下、會存檔）；沒有記到才用「現在 − 已經等了幾秒」推回去
  function bornAt(P) {
    const s = st(), v = (s.events.seen || {})[P.id];
    return v && isNum(v[0]) && v[0] >= 0 ? v[0] : Math.max(0, s.clubAgeSec - (P.shown || 0));
  }
  const slotOf = P => Game.slotAt(bornAt(P)).name;
  const needOf = P => C().need[slotOf(P)];
  const hasKind = card => card.options.some(o => o.kind);
  // 這張卡的正確答案是哪一類：沒有最需要的那類就照 fallback 的順序往後找；整張都沒類別 → null
  const bestKind = (card, need) => C().fallback[need].find(k => card.options.some(o => o.kind === k)) || null;
  // 選了第 idx 個：'best' 最需要的／'ok' 有類別但不是最需要的／null 沒類別
  function grade(card, idx, P) {
    const k = card.options[idx].kind;
    return !k ? null : k === bestKind(card, needOf(P)) ? 'best' : 'ok';
  }
  // 玩家親自選完 → 給好口碑，回傳結果頁那一行字（沒有＝null）
  function reward(card, idx, P) {
    const g = grade(card, idx, P);
    if (!g) return null;
    const h = g === 'best' ? C().bestHours : C().okHours, got = add(h), T = C().text;
    return { grade: g, text: T[g + (got < h * 3600 - 0.5 ? 'Full' : '')].replace('{h}', got < h * 3600 - 0.5 ? C().maxHours : h).replace('{p}', pct()) };
  }

  // ---- 文字 ----
  const pct = () => Math.round((C().mult - 1) * 100);
  // 卡上那一行；選的時候時段已經變了，就寫「信封來時是…」。整張沒類別 → 不顯示
  function needText(card, P) {
    if (!hasKind(card)) return '';
    const T = C().text, name = slotOf(P);
    return (Game.slotAt().name === name ? T.now : T.then).replace('{slot}', name) + T.why[name] + T.most.replace('{need}', T.kinds[needOf(P)]);
  }
  // ---- 教學：類別小字、第一次的說明 ----
  // 不加存檔欄位，記在 seenHints：打開過的信封 'repTag:卡號@出現時刻'（同一封再打開、重新整理都是同一個記號，不會多算）、說明看過 'repIntro'
  const TAG = 'repTag:', INTRO = 'repIntro';
  // 玩家親自打開信封時呼叫（經理代選不會經過這裡）。回傳 { tag 要不要標類別小字, intro 要不要多一行說明 }
  function opened(card, P) {
    if (!hasKind(card)) return { tag: false, intro: false };   // 整張沒類別（#9）：不算次數
    const s = st(), h = s.seenHints, key = TAG + P.id + '@' + Math.round(((s.events.seen || {})[P.id] || [0])[0]);
    let tag = (s.fameTierLv || 1) <= C().tagUntilFameLv || h.includes(key), save = false;
    if (!tag && h.filter(x => x.startsWith(TAG)).length < C().tagFirstN) { h.push(key); tag = save = true; }
    const intro = !h.includes(INTRO);
    if (intro) { h.push(INTRO); if (!h.includes('eventsUnlock')) h.push('eventsUnlock'); save = true; }   // 都打開信封了，「點右上角的信封」那則也不用再出
    if (save) Game.save();
    return { tag, intro };
  }
  const tagOf = opt => (opt.kind ? C().text.kinds[opt.kind] : '');
  // 狀態列：好口碑 +10%・剩 5 小時 20 分
  function label() {
    const m = Math.ceil(left() / 60 - 1e-6), h = Math.floor(m / 60), r = m % 60;
    return m > 0 ? C().text.status.replace('{p}', pct()).replace('{left}', h ? h + ' 小時' + (r ? ' ' + r + ' 分' : '') : r + ' 分') : '';
  }

  // 除錯面板：把店裡時間往前推到下一個某時段（剛開始的那一刻）
  const debug = {
    toSlot(name) {
      const s = st(), x = CONFIG.timeSlots.slots.find(v => v.name === name), day = 1440;
      if (!x) return false;
      const wait = ((x.from * 60 - Game.gameMinutes()) % day + day) % day;
      if (Game.slotAt().name !== name) s.clubAgeSec += Math.ceil(wait / CONFIG.time.gameMinutesPerRealSec);
      return true;
    },
  };

  return { is, left, mult, multAt, add, sanitize, needOf, bestKind, grade, reward, needText, opened, tagOf, label, debug };
})();
