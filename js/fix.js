// P13i T14 補償單：遊戲這一端（docs/測試後台與存檔帶上架.md A6-3～A6-5；畫面 docs/美術規範.md 第 27-5 節）
// GM 後台只「開單」到 fix/{uid}/items/{id}，不能改存檔；遊戲自己在跟雲端比對完之後套用（js/sync.js fixTick／fixApply）。
// 這個檔分兩半：
//   Fix   ＝ 純計算：把一張單套用到「一份存檔資料」（Game.snapshot() 的形狀），回傳新的一份；不碰 Game.S、不存檔、不連網路
//   FixUI ＝ 收到補償的視窗（金幣版、桌子版、更正單、按「不要」再問一次）
// 單子種類（kind）：
//   coins    補金幣：只加現金，不加累計收入（不影響排行榜、解鎖）
//   takeback 更正單：扣回金幣，最多扣到 0
//   item     補桌子／項目：item ＝ [{ k, lv, i?, id?, auto? }]，只升不降；需要的前提（左側擴建）自動補上
//   restore  還原整份（T15）：bak ＝ gmbak/{uid}/b/{bak} 的代號（GM 開單時把要還原的那份備份另存在那裡，不能改、不能刪）。
//            遊戲先讀那份備份（f._bak，js/sync.js fixTick），列出差異給玩家看，玩家按「確定還原」才換。
//            「復原這次」也是 restore（ref ＝ 原本那張單），bak 是套用前留下的那份
const Fix = (() => {
  const KINDS = ['coins', 'takeback', 'item', 'restore'];
  const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
  const CASINO = ['bj', 'bac', 'sg', 'nn'], HI = ['hbj', 'hbac'], XP = ['plo', 'sd', 'plo2', 'sd2'], FAC = ['sofa', 'coffee'];
  const ITEM_KEYS = CASINO.concat(HI, XP, FAC, ['left', 'poker', 'dealer', 'svip']);   // P13i svip＝天字號桌（lv＝包廂檔次 1～5）
  const SV_MAX = () => (typeof CONFIG_LEFT !== 'undefined' && CONFIG_LEFT.svip ? CONFIG_LEFT.svip.level.mult.length : 5);
  const DEFAULT_TEXT = '之前的進度出了問題，很抱歉。';
  const o = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  const isInt = v => Number.isInteger(v);
  const n0 = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const mx = (a, b) => Math.max(Number(a) || 0, b);

  // 這個項目要先有左側擴建幾期（讀檔時沒有前提的會被當成壞資料清掉：三公、妞妞、高額桌、沙發、咖啡要一期；奧馬哈、短牌要二期）
  const needLeft = k => (XP.includes(k) || k === 'svip' ? 2 : ['sg', 'nn'].concat(HI, FAC).includes(k) ? 1 : 0);

  // ---- 名稱（玩家看得懂的字）----
  const tierName = id => (CONFIG.tiers[id - 1] ? CONFIG.tiers[id - 1].name : '第 ' + id + ' 級盲注');
  function nameOf(e) {
    const k = e.k;
    if (CASINO.includes(k)) return typeof Casino !== 'undefined' ? Casino.cfg(k).name : k;
    if (HI.includes(k)) return typeof HiCasino !== 'undefined' ? HiCasino.cfgOf(k).name : k;
    if (XP.includes(k)) return typeof XPoker !== 'undefined' ? XPoker.nameOf(k) : k;
    if (k === 'sofa') return CONFIG_LEFT.sofa.name;
    if (k === 'coffee') return CONFIG_LEFT.coffee.name;
    if (k === 'left') return '左側擴建' + (e.lv >= 2 ? '二期' : '一期');
    if (k === 'svip') return CONFIG_LEFT.svip.name;
    if (k === 'poker') return (e.i + 1) + ' 號撲克桌';
    if (k === 'dealer') { const r = typeof Dealers !== 'undefined' && Dealers.R(e.id); return '荷官 ' + (r ? r.name : e.id); }
    return k;
  }
  // 卡片右邊的等級字：[上面的小字, 大數字, 單位]
  function lvOf(e) {
    if (CASINO.includes(e.k) || HI.includes(e.k)) return ['下注上限', e.lv, '級'];
    if (XP.includes(e.k) || e.k === 'poker') return ['盲注', tierName(e.lv), ''];
    if (e.k === 'left') return ['', e.lv >= 2 ? '二期' : '一期', ''];
    if (e.k === 'svip') return ['包廂檔次', 'Lv' + e.lv, ''];
    return ['等級', 'Lv' + e.lv, ''];
  }

  // ---- 單子內容合不合理（GM 寫的，但還是要檢查：壞掉的單不套用）----
  function cleanItems(list) {
    if (!Array.isArray(list) || !list.length || list.length > 20) return null;
    const out = [];
    for (const x of list) {
      const e = o(x);
      if (!e || !ITEM_KEYS.includes(e.k) || !isInt(e.lv) || e.lv < 0 || e.lv > 1000) return null;
      const y = { k: e.k, lv: e.lv, auto: e.auto === true };
      if (e.k === 'poker') { if (!isInt(e.i) || e.i < 0 || e.i >= CONFIG.table.maxTables || e.lv < 1 || e.lv > CONFIG.tiers.length) return null; y.i = e.i; }
      if (XP.includes(e.k) && (e.lv < 1 || e.lv > CONFIG.tiers.length)) return null;
      if (e.k === 'left' && (e.lv < 1 || e.lv > 2)) return null;
      if (e.k === 'svip' && (e.lv < 1 || e.lv > SV_MAX())) return null;
      if ((CASINO.includes(e.k) || HI.includes(e.k) || FAC.includes(e.k)) && e.lv < 1) return null;
      if (e.k === 'dealer') { if (typeof e.id !== 'string' || typeof Dealers === 'undefined' || !Dealers.R(e.id)) return null; y.id = e.id; }
      out.push(y);
    }
    return out;
  }
  // 遊戲認得、會套用的單
  function ok(f) {
    if (!o(f) || typeof f.id !== 'string' || !KINDS.includes(f.kind)) return false;
    if (f.kind === 'item') return !!cleanItems(f.item);
    if (f.kind === 'restore') return typeof f.bak === 'string' && ID_RE.test(f.bak);
    return isInt(f.coins) && f.coins >= 1 && f.coins <= 1e12;
  }
  const textOf = f => (typeof f.text === 'string' && f.text.trim() ? f.text.trim().slice(0, 200) : DEFAULT_TEXT);

  // ---- 補桌子：在一份存檔資料上只升不降（d 會被改）----
  function applyItem(d, e) {
    const k = e.k;
    if (CASINO.includes(k)) {
      d.casino = o(d.casino) || {};
      const t = d.casino[k] = o(d.casino[k]) || { open: false, betLv: 1, guests: [] };
      t.open = true; t.betLv = mx(t.betLv || 1, e.lv);
    } else if (HI.includes(k)) {
      d.hs = o(d.hs) || {};
      const t = o(d.hs[k]);
      if (t) t.betLv = mx(t.betLv || 1, e.lv); else d.hs[k] = { kind: k, betLv: e.lv, guests: [] };
    } else if (XP.includes(k)) {
      d.xt = o(d.xt) || {};
      const t = o(d.xt[k]);
      if (t) t.tierId = mx(t.tierId || 1, e.lv); else d.xt[k] = { kind: k, id: k, tierId: e.lv, tableLevel: 1, serviceLv: 0, guests: [], state: 'waiting', hands: 0 };
    } else if (k === 'left') {
      d.left = o(d.left) || {};
      d.left.phase = mx(d.left.phase || 0, e.lv);
      const b = o(d.left.build);
      if (b && !(b.phase > d.left.phase)) d.left.build = null;   // 施工中的那期已經補好了 → 不用再蓋
    } else if (FAC.includes(k)) {
      d.left = o(d.left) || {};
      const t = d.left[k] = o(d.left[k]) || { built: false, lv: 1 };
      t.lv = t.built === true ? mx(t.lv || 1, e.lv) : e.lv; t.built = true;
    } else if (k === 'svip') {   // P13i 天字號桌：開好、包廂檔次只升不降（這一場、場數不動）
      const t = d.svip = o(d.svip) || {};
      t.lv = t.open === true ? mx(t.lv || 1, e.lv) : e.lv; t.open = true;
      if (typeof t.openAt !== 'number' || !Number.isFinite(t.openAt)) t.openAt = 0;   // 補給的桌：當作早就開好了，上線滿 1 分鐘就能組局
    } else if (k === 'poker') {
      if (!Array.isArray(d.tables)) d.tables = [];
      while (d.tables.length <= e.i) d.tables.push(Game.newTable(d.tables.length));
      const t = d.tables[e.i] = o(d.tables[e.i]) || Game.newTable(e.i);
      t.tierId = mx(t.tierId || 1, e.lv);
    } else if (k === 'dealer') {
      if (!Array.isArray(d.dealers)) d.dealers = [];
      const x = d.dealers.find(y => o(y) && y.id === e.id);
      if (x) x.lv = mx(x.lv || 0, e.lv); else d.dealers.push({ id: e.id, lv: e.lv, at: null, nick: null });
      if (Array.isArray(d.firedIds)) d.firedIds = d.firedIds.filter(y => y !== e.id);   // 補回來的荷官不算開除過
    }
  }
  // 讀檔後（Game.sanitize）這個項目真的在、而且至少是要的等級（被當壞資料清掉就不算）
  function present(s, e) {
    const k = e.k;
    if (CASINO.includes(k)) return !!(s.casino && s.casino[k] && s.casino[k].open);
    if (HI.includes(k)) return !!(s.hs && s.hs[k]);
    if (XP.includes(k)) return !!(s.xt && s.xt[k]);
    if (k === 'left') return !!(s.left && s.left.phase >= e.lv);
    if (k === 'svip') return !!(s.svip && s.svip.open && s.svip.lv >= e.lv);
    if (FAC.includes(k)) return !!(s.left && s.left[k] && s.left[k].built);
    if (k === 'poker') return !!s.tables[e.i] && s.tables[e.i].tierId >= e.lv;
    if (k === 'dealer') return Array.isArray(s.dealers) && s.dealers.some(x => x.id === e.id);
    return false;
  }

  // ---- T15 還原整份 ----
  // 讀到的 gmbak 文件 { data: 存檔字串, v, saveAt?, sst?, at? } → { data: 物件, v, at: 這份備份是什麼時候的進度 }；壞的回傳 null
  function readBak(x) {
    if (!o(x) || typeof x.data !== 'string' || !x.data) return null;
    let d;
    try { d = JSON.parse(x.data); } catch (e) { return null; }
    if (!o(d) || !Array.isArray(d.tables) || !d.tables.length) return null;
    const t = [x.saveAt, x.sst, x.at].find(v => typeof v === 'number' && Number.isFinite(v) && v > 0);
    return { data: d, v: isInt(x.v) ? x.v : null, at: t || 0 };
  }
  // 還原時保留「現在的」：帳號、遊戲 ID、店名、好友、踢館與互助紀錄、已領過的單號、伺服器時間（A6-4 ①）
  //   保全等級、保全名字、王牌荷官算「進度」，跟著備份；踢館的紀錄、今天的次數、收件匣處理過的跟著現在
  const KEEP = ['ownerUid', 'ownerTag', 'clubName', 'clubNameChangedAt', 'gameId', 'gameIdUid', 'avatar', 'frq', 'friendCache', 'friendVisit', 'social',
    'simServerTime', 'playSec', 'lastSaveTime', 'saveId', 'syncedId', 'syncedRev', 'syncedPlaySec', 'sentRev', 'rev', 'hist', 'roots'];
  const RAID_FROM_BAK = ['guardLv', 'guardNick', 'ace', 'style'];
  function restoreData(cur, bak) {
    const d = JSON.parse(JSON.stringify(bak));
    const c = JSON.parse(JSON.stringify(cur));
    KEEP.forEach(k => { if (k in c) d[k] = c[k]; else delete d[k]; });
    if (o(c.raid)) {
      const r = c.raid, b = o(d.raid) || {};
      RAID_FROM_BAK.forEach(k => { if (k in b) r[k] = b[k]; else delete r[k]; });
      d.raid = r;
    }
    // 已領過的單號：現在的＋備份裡的都留著（現在的在前）。舊備份裡少了之後領過的單，不能因為還原又領一次
    const ids = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && ID_RE.test(x)) : []);
    d.fixDone = ids(c.fixDone).concat(ids(d.fixDone)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 50);
    // 還原次數：比兩份都大（另一台舊裝置的存檔次數比較小，不能蓋回去）
    d.restoreN = Math.max(n0(c.restoreN), n0(d.restoreN)) + 1;
    // 天字號桌場數：maxDay 取比較晚的那天（同一天取 maxCount 大的；任一邊沒有就用另一邊），不能因為還原讓 maxDay 倒退
    { const a = o(c.svip), b = o(d.svip), ok = x => x && typeof x.maxDay === 'string' && x.maxDay;
      if (b && a && ok(a) && (!ok(b) || a.maxDay > b.maxDay || (a.maxDay === b.maxDay && n0(a.maxCount) > n0(b.maxCount)))) { b.maxDay = a.maxDay; b.maxCount = n0(a.maxCount); } }
    // P13i 店貓：現在已經收編了就留著現在的（貓是劇情送的外觀，不能因為還原到收編前的備份就沒了）；現在沒有、備份有 → 跟著備份回來
    if (o(c.cats) && c.cats.orange) d.cats = c.cats;
    d.fmt = typeof Gate !== 'undefined' ? Gate.mine() : d.fmt;
    delete d.baseFmt;
    return d;
  }
  // 玩家看的差異（項目／現在／還原後，只列有變的）。dir：'m' 還原後比較多（綠）、'l' 比較少（紅）
  function rdiff(cur, aft) {
    const rows = [];
    const oo = x => o(x) || {}, wan = v => (typeof Fmt !== 'undefined' ? Fmt.num(Math.floor(v)) : String(Math.floor(v)));
    const add = (label, a, b, ta, tb) => { if (a !== b) rows.push({ label, now: ta, after: tb, dir: b > a ? 'm' : 'l' }); };
    const num = (label, a, b) => add(label, n0(a), n0(b), wan(n0(a)), wan(n0(b)));
    num('金幣', cur.coins, aft.coins);
    num('累計收入', cur.lifetimeEarned, aft.lifetimeEarned);
    const ta = Array.isArray(cur.tables) ? cur.tables : [], tb = Array.isArray(aft.tables) ? aft.tables : [];
    add('撲克桌', ta.length, tb.length, ta.length + ' 張', tb.length + ' 張');
    const top = L => L.reduce((m, t) => Math.max(m, Number(oo(t).tierId) || 1), 1);
    if (ta.length && tb.length) add('最高盲注', top(ta), top(tb), tierName(top(ta)), tierName(top(tb)));
    const lvTxt = (on, lv) => (on ? lv + ' 級' : '沒有');
    CASINO.forEach(k => {
      const a = oo(oo(cur.casino)[k]), b = oo(oo(aft.casino)[k]);
      const va = a.open === true ? Number(a.betLv) || 1 : 0, vb = b.open === true ? Number(b.betLv) || 1 : 0;
      add(nameOf({ k }), va, vb, lvTxt(va, va), lvTxt(vb, vb));
    });
    HI.forEach(k => {
      const a = o(oo(cur.hs)[k]), b = o(oo(aft.hs)[k]);
      const va = a ? Number(a.betLv) || 1 : 0, vb = b ? Number(b.betLv) || 1 : 0;
      add(nameOf({ k }), va, vb, lvTxt(va, va), lvTxt(vb, vb));
    });
    XP.forEach(k => {
      const a = o(oo(cur.xt)[k]), b = o(oo(aft.xt)[k]);
      const va = a ? Number(a.tierId) || 1 : 0, vb = b ? Number(b.tierId) || 1 : 0;
      add(nameOf({ k }), va, vb, va ? tierName(va) : '沒有', vb ? tierName(vb) : '沒有');
    });
    { const sv = x => (oo(x.svip).open === true ? Number(oo(x.svip).lv) || 1 : 0), a = sv(cur), b = sv(aft);   // P13i 天字號桌
      add(CONFIG_LEFT.svip.name, a, b, a ? '包廂 Lv' + a : '沒有', b ? '包廂 Lv' + b : '沒有'); }
    const ph = x => (Number(oo(x.left).phase) || 0) + (o(oo(x.left).build) ? 0.5 : 0);
    const phTxt = v => (v ? (v >= 1.5 ? '二期' : '一期') + (v % 1 ? '施工中' : '') : '沒有');
    add('左側擴建', ph(cur), ph(aft), phTxt(ph(cur)), phTxt(ph(aft)));
    [['sofa', 'left'], ['coffee', 'left'], ['bar', 'food'], ['kitchen', 'food']].forEach(([k, g]) => {
      const a = oo(oo(cur[g])[k]), b = oo(oo(aft[g])[k]);
      const va = a.built === true ? Number(a.lv) || 1 : 0, vb = b.built === true ? Number(b.lv) || 1 : 0;
      const nm = k === 'sofa' || k === 'coffee' ? CONFIG_LEFT[k].name : (typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.food[k] ? CONFIG_P5.food[k].name : k);
      add(nm, va, vb, va ? 'Lv' + va : '沒有', vb ? 'Lv' + vb : '沒有');
    });
    const dn = x => (Array.isArray(x.dealers) ? x.dealers.filter(y => o(y)).length : 0);
    add('荷官', dn(cur), dn(aft), dn(cur) + ' 位', dn(aft) + ' 位');
    const fame = x => Number(x.fameTierLv) || 1;
    const fameTxt = v => (typeof CONFIG_P4 !== 'undefined' && CONFIG_P4.fameTiers[v - 1] ? CONFIG_P4.fameTiers[v - 1].name : '第 ' + v + ' 段');
    add('名氣段位', fame(cur), fame(aft), fameTxt(fame(cur)), fameTxt(fame(aft)));
    const gl = x => Number(oo(x.raid).guardLv) || 0;
    add('保全等級', gl(cur), gl(aft), 'Lv' + gl(cur), 'Lv' + gl(aft));
    return rows;
  }
  // 還原後讀檔（Game.sanitize）會不會把備份裡的桌子、擴建當壞資料清掉：清掉了就不套用
  function restoreOk(d, bak) {
    let s;
    try { s = Game.sanitize(JSON.parse(JSON.stringify(d))); } catch (e) { s = null; }
    if (!s) return false;
    if (typeof Sync !== 'undefined' && Sync.lostIn && Sync.lostIn(bak, s).length) return false;
    return true;
  }

  // 套用一張單到存檔資料 data（不改 data，回傳新的一份）。回傳 { data, cards, autos } 或 null（單子不合理、套用後讀檔會被清掉）
  //   cards：補了什麼（給視窗顯示），autos：自動一起補上的前提
  //   restore：f._bak 要先讀好（readBak 的結果）；回傳 { data, rows（差異）, less（有東西變少）, at（備份的時間）}
  function apply(data, f) {
    if (!ok(f) || !o(data)) return null;
    if (f.kind === 'restore') {
      const b = f._bak;
      if (!o(b) || !o(b.data)) return null;
      // 新版本存的備份（這個網頁看不懂）不能套用
      if (typeof Gate !== 'undefined' && (Gate.verOf(b.data) > Gate.mine() || (b.v != null && b.v > Gate.mine()))) return null;
      const d = restoreData(data, b.data);
      if (!restoreOk(d, b.data)) return null;
      const rows = rdiff(data, d);
      return { data: d, rows, less: rows.some(r => r.dir === 'l'), at: b.at, cards: [], autos: [], coins: 0 };
    }
    const d = JSON.parse(JSON.stringify(data));
    const out = { data: d, cards: [], autos: [], coins: 0 };
    if (f.kind === 'coins') { d.coins = n0(d.coins) + f.coins; out.coins = f.coins; }        // 只加現金：lifetimeEarned 不動
    else if (f.kind === 'takeback') { const was = n0(d.coins); d.coins = Math.max(0, was - f.coins); out.coins = d.coins - was; }
    else {
      const list = cleanItems(f.item);
      // 前提：要的左側擴建期數（GM 後台已經自動加上；這裡再保險一次）
      const want = list.reduce((m, e) => Math.max(m, needLeft(e.k), e.k === 'left' ? e.lv : 0), 0);
      const have = Number((o(d.left) || {}).phase) || 0;
      if (want > have && !list.some(e => e.k === 'left' && e.lv >= want)) list.push({ k: 'left', lv: want, auto: true });
      // 先蓋擴建，再放需要擴建的桌
      list.sort((a, b) => (a.k === 'left' ? 0 : 1) - (b.k === 'left' ? 0 : 1)).forEach(e => applyItem(d, e));
      let s;
      try { s = Game.sanitize(JSON.parse(JSON.stringify(d))); } catch (e) { s = null; }
      if (!s || !list.every(e => present(s, e))) return null;
      list.forEach(e => (e.auto ? out.autos : out.cards).push({ k: e.k, name: nameOf(e), lv: lvOf(e) }));
      if (!out.cards.length) { out.cards = out.autos; out.autos = []; }
    }
    return out;
  }

  return { KINDS, ok, apply, cleanItems, needLeft, nameOf, textOf, DEFAULT_TEXT, readBak, restoreData, rdiff };
})();

// ---- 收到補償的視窗（美術規範 27-5；共用 #modal，跟「歡迎回來」同一個外框）----
const FixUI = (() => {
  let queue = [];          // 等著給玩家看的單（Sync.fixTick 放進來）
  let showing = null;      // 現在開著的那張
  const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const $ = s => document.querySelector(s);

  // 點陣小圖（自動補 1px 深色外框；同設計稿 mockup-fix.html）
  const GIFT = ['....yY....Yy....', '...y..Y..Y..y...', '...y...YY...y...', '....yyyYYyyy....', 'RRRRRRRYYRRRRRRR', 'RrrrrrrYYrrrrrrr', 'RrrrrrrYYrrrrrrr',
    '.DDDDDDYYDDDDDD.', '.RrrrrrYYrrrrrr.', '.RrrrrrYYrrrrrr.', '.RrrrrrYYrrrrrr.', '.RrrrrrYYrrrrrr.', '.RrrrrrYYrrrrrr.', '.DDDDDDyyDDDDDD.'];
  const GIFTP = { R: '#E04A3A', r: '#B5452E', D: '#7A2626', Y: '#FFD77A', y: '#D9A441' };
  const COIN = ['..oooo..', '.oGGGGo.', 'oGgYYgGo', 'oGYggYGo', 'oGYggYGo', 'oGgYYgGo', '.oGGGGo.', '..oooo..'];
  const COINP = { o: '#D98A1E', G: '#FFC23D', g: '#FFE08A', Y: '#8A4E12' };
  const TBL = ['....hhhhhhhh....', '..hHHHHHHHHHHh..', '.hHrrrrrrrrrrHh.', 'hHrrrrrrrrrrrrHh', 'hHrrYrrrrrrYrrHh', 'hHrrrYYYYYYrrrHh', 'hHHHHHHHHHHHHHHh', '.kkkkkkkkkkkkkk.', '..k..........k..', '..k..........k..'];
  const BOX = ['..bbbbbbbbbb..', '.bBBBBBBBBBBb.', 'bBwwwwwwwwwwBb', 'bBwkkkkkkkkwBb', 'bBwwwwwwwwwwBb', 'bBwkkkkkkwwwBb', 'bBwwwwwwwwwwBb', 'bBBBBBBBBBBBBb', '.bbbbbbbbbbbb.'];
  const BOXP = { b: '#1A3A66', B: '#3D7BE0', w: '#FFF1D6', k: '#8FB4FF' };   // 點陣存檔盒（還原版，同設計稿）
  const p2 = x => String(x).padStart(2, '0');
  const whenTxt = ms => { if (!(ms > 0)) return '之前'; const d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const dayTxt = ms => { if (!(ms > 0)) return '那份備份'; const d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate(); };
  const FELT = { bj: '#1F6B3A', bac: '#8A2232', sg: '#5A3A8A', nn: '#9A5A1A', hbj: '#1A4A7A', hbac: '#6A1A3A', plo: '#2E6A5A', sd: '#5A5A1E', plo2: '#2E6A5A', sd2: '#5A5A1E', svip: '#9A1A1A', poker: '#1F6B3A' };
  function pix(map, pal, sc) {
    const h = map.length, w = map[0].length, c = document.createElement('canvas');
    c.width = w + 2; c.height = h + 2;
    const g = c.getContext('2d'), at = (x, y) => y >= 0 && y < h && x >= 0 && x < w && map[y][x] !== '.';
    g.fillStyle = '#160D08';
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) g.fillRect(x + 1, y + 1, 1, 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = map[y][x]; if (k !== '.') { g.fillStyle = pal[k]; g.fillRect(x + 1, y + 1, 1, 1); } }
    return `<img class="pxi" alt="" src="${c.toDataURL()}" width="${(w + 2) * sc}" height="${(h + 2) * sc}">`;
  }
  const quote = f => `<div class="fix-msg px"><span class="who">老闆說</span>${esc(Fix.textOf(f))}</div>`;
  const open = html => { if (UI.hideHint) UI.hideHint(); const m = $('#modal'); m.innerHTML = html; m.classList.add('fix-modal'); $('#modalScrim').classList.remove('hidden'); m.classList.remove('hidden'); };
  function close() { const m = $('#modal'); m.classList.add('hidden'); m.classList.remove('fix-modal'); $('#modalScrim').classList.add('hidden'); showing = null; }

  // 放進來等著開（同一張不重複放；已經開著的不放）
  function offer(list) {
    (list || []).forEach(f => { if (!queue.some(x => x.id === f.id) && !(showing && showing.id === f.id)) queue.push(f); });
    queue.sort((a, b) => (a.at || 0) - (b.at || 0));
  }
  // 每秒看一次：彈窗沒被別的佔用、雲端已經比對結算完，才開下一張
  function check() {
    if (showing || !queue.length || typeof UI === 'undefined' || UI.modalOpen() || UI.newsOpen) return;
    if (typeof P4UI !== 'undefined' && P4UI.busy) return;
    if (Gate.halted || Tab.idle || !Sync.reconciled || !Sync.status().settled) return;
    if (!$('#bindCard') || !$('#bindCard').classList.contains('hidden')) return;
    show(queue.shift());
  }

  function show(f) {
    showing = f;
    const r = Fix.apply(Game.snapshot(), f);
    if (!r) { showing = null; if (f.kind === 'restore') console.warn('還原單 ' + f.id + ' 的備份套不上（讀檔會被清掉、或是新版本存的），先不開'); return; }    // 套不上（單子壞了）：不開、不標，留給老闆看
    if (f.kind === 'restore') {
      // 還原版（27-5）：藍緞帶＝要玩家自己決定。差異表最多 6 列，再多就捲；按鈕固定在下面
      const row = x => `<div class="r"><span>${esc(x.label)}</span><span>${esc(x.now)}</span><span class="${x.dir === 'm' ? 'm' : 'l'}">${esc(x.after)}</span></div>`;
      open(`<div class="ribbon blue px">老闆幫你找回進度</div>
        <div class="fix-pic">${pix(BOX, BOXP, 3)}</div>${quote(f)}
        <div class="lead">找到你 <b class="num">${esc(whenTxt(r.at))}</b> 的進度。<br>要換成那一份嗎？</div>
        <div class="rdiff num px" id="fixDiff"><div class="hd"><span>項目</span><span>現在</span><span>還原後</span></div>${r.rows.length ? r.rows.map(row).join('') : '<div class="r"><span>兩份看起來差不多</span><span></span><span></span></div>'}</div>
        ${r.less ? `<div class="lossbox">${esc(dayTxt(r.at))} 之後玩的會不見（紅字那些）。</div>` : ''}
        <div class="keep">會保留：<b>帳號、遊戲 ID、店名、好友、踢館紀錄</b>。</div>
        <div class="note warn hidden" id="fixErr"></div>
        <div class="two"><button class="btn btn-ghost px" data-fix="no">不要</button><button class="btn btn-gold px" data-fix="take">確定還原</button></div>`);
      bind(f);
      return;
    }
    if (f.kind === 'takeback') {
      open(`<div class="ribbon gray px">老闆更正了補償</div>${quote(f)}
        <div class="lead">之前多補了，扣回</div>
        <div class="big num fix-neg">-${Fmt.num(-r.coins)}<span class="unit">金幣</span></div>
        <div class="note">最多扣到 0，不會變負的</div>
        <div class="note warn hidden" id="fixErr"></div>
        <button class="btn btn-gold px" data-fix="take">知道了</button>`);
    } else if (f.kind === 'coins') {
      open(`<div class="ribbon px">老闆送來補償</div>
        <div class="fix-pic">${pix(GIFT, GIFTP, 4)}${pix(COIN, COINP, 4)}</div>${quote(f)}
        <div class="lead">補給你</div>
        <div class="big num">${pix(COIN, COINP, 3)}${Fmt.num(f.coins)}<span class="unit">金幣</span></div>
        <div class="note">已經放進店裡了</div>
        <div class="note warn hidden" id="fixErr"></div>
        <button class="btn btn-gold px" data-fix="take">收下</button>
        <button class="fix-no" data-fix="no">不要這份補償</button>`);
    } else {
      const card = c => `<div class="fix-card px">${pix(TBL, { h: '#2A170C', H: '#5C3A20', r: FELT[c.k] || '#3D5A3D', Y: '#FFD77A', k: '#1E1008' }, 3)}
        <div class="nm"><b>${esc(c.name)}</b><small>已經擺回店裡</small></div>
        <div class="lvl">${esc(c.lv[0])}<br><b class="num">${esc(c.lv[1])}</b> ${esc(c.lv[2])}</div></div>`;
      open(`<div class="ribbon px">老闆送來補償</div>
        <div class="fix-pic">${pix(GIFT, GIFTP, 4)}</div>${quote(f)}
        <div class="lead">已經補回來了：</div>
        <div class="fix-cards">${r.cards.map(card).join('')}</div>
        ${r.autos.length ? `<div class="note">一起補上：${r.autos.map(a => esc(a.name)).join('、')}</div>` : ''}
        <div class="note warn hidden" id="fixErr"></div>
        <button class="btn btn-gold px" data-fix="take">收下</button>
        <button class="fix-no" data-fix="no">不要這份補償</button>`);
    }
    bind(f);
  }
  function bind(f) {
    const m = $('#modal');
    const onClick = async e => {
      const b = e.target.closest('[data-fix]');
      if (!b || b.disabled) return;
      const act = b.dataset.fix;
      if (act === 'take') {
        m.querySelectorAll('[data-fix]').forEach(x => { x.disabled = true; });
        const old = b.textContent; b.textContent = '處理中…';
        const r = await Sync.fixApply(f);
        if (r === 'ok' || r === 'unsure') {
          m.removeEventListener('click', onClick); close();
          const t = f.kind === 'coins' ? '收下補償 +' + Fmt.num(f.coins) + ' 金幣' : f.kind === 'takeback' ? '已扣回 ' + Fmt.num(f.coins) + ' 金幣（最多扣到 0）' : '已收下';
          UI.toast(r === 'unsure' ? t + '（等連線後確認）' : t);
          return;
        }
        if (r === 'reload') return;          // 桌子版：存好後重新整理（新桌子才畫得出來）
        if (r === 'gone') { m.removeEventListener('click', onClick); close(); UI.toast(f.kind === 'restore' ? '這張還原已經處理過了（可能在別台裝置換過了）' : '這份補償已經處理過了（可能在別台裝置領了）'); return; }
        if (r === 'exp') { m.removeEventListener('click', onClick); close(); UI.toast('這份補償已過期（30 天沒領就失效），有需要請再回報給老闆'); return; }
        fail(m, b, old, r === 'bad' ? (f.kind === 'restore' ? '這份備份套不上，請回報給老闆。' : '這份補償套不上，請回報給老闆。') : r === 'noroom' ? '這台裝置的空間滿了，存不進去。你的進度和這張單子都沒有動，請清出空間再按一次' + (Sync.status().anon === false ? '，或換瀏覽器登入同一個帳號。' : '。') : '連不上伺服器，等一下再按一次。');
        if (r === 'bad') { m.removeEventListener('click', onClick); setTimeout(close, 2500); }
      } else if (act === 'no') {
        m.removeEventListener('click', onClick);
        askNo(f);
      } else if (act === 'later') { m.removeEventListener('click', onClick); close(); }
    };
    m.addEventListener('click', onClick);
  }
  function fail(m, b, old, msg) {
    const er = $('#fixErr'); if (er) { er.textContent = msg; er.classList.remove('hidden'); }
    m.querySelectorAll('[data-fix]').forEach(x => { x.disabled = false; });
    b.textContent = old;
    if (!m.querySelector('[data-fix=later]')) (b.closest('.two') || b).insertAdjacentHTML('afterend', '<button class="btn btn-ghost px" data-fix="later">晚點再說</button>');
  }
  // 按「不要」：再問一次（灰緞帶）。作廢後救不回來，所以要確認（27-6 第 5 點）
  function askNo(f) {
    open(`<div class="ribbon gray px">真的不要嗎？</div>
      <div class="lead" style="margin-top:16px">${f.kind === 'restore'
        ? '按「對，不要」之後，這次的進度會保持現在這樣，<b>這張還原就作廢了</b>。<br>之後想換回去，要再回報給老闆。'
        : '按「對，不要」之後，<b>這份補償就作廢了</b>。<br>之後想要，要再回報給老闆。'}</div>
      <div class="note warn hidden" id="fixErr"></div>
      <button class="btn btn-red px" data-no="yes">對，不要</button>
      <button class="btn btn-ghost px" data-no="back">回去再看看</button>`);
    const m = $('#modal');
    const onClick = async e => {
      const b = e.target.closest('[data-no]');
      if (!b || b.disabled) return;
      if (b.dataset.no === 'back') { m.removeEventListener('click', onClick); show(f); return; }
      b.disabled = true; b.textContent = '處理中…';
      const r = await Sync.fixRefuse(f);
      if (r === 'ok' || r === 'gone' || r === 'exp') { m.removeEventListener('click', onClick); close(); UI.toast(r === 'ok' ? (f.kind === 'restore' ? '好的，進度保持現在這樣' : '好的，這份補償作廢了') : r === 'exp' ? '這份補償已過期' : '這份補償已經處理過了'); return; }
      b.disabled = false; b.textContent = '對，不要';
      const er = $('#fixErr'); if (er) { er.textContent = '現在沒辦法處理，晚點再試。'; er.classList.remove('hidden'); }
    };
    m.addEventListener('click', onClick);
  }
  // 在別的地方已經處理掉的單（例如只補標記）：從等待名單拿掉
  const drop = id => { queue = queue.filter(x => x.id !== id); };

  setInterval(() => { try { check(); } catch (e) { console.warn(e); } }, 1000);
  return { offer, check, drop, get queue() { return queue.slice(); }, get showing() { return showing; } };
})();
