// P11a 玩家化身：部件資料、av 字串、預設化身、解鎖、老闆暱稱、畫法（規則部分；畫面在 js/avatarui.js）
// 規格：docs/企劃/6_互動玩法.md 第 46、50、51 節；畫法：design/mockup-avatar.html（Wanda 定稿）、docs/美術規範.md 第 14 節
// 存檔：S.avatar = { av, nick, unlocked:[...部件代號 '部位:索引'], seenNew:[...看過 NEW 的部件] }
//   av：'v1-身形-膚色-臉-髮型-髮色-上衣-上衣色-配件'（每段是索引）；null＝沒捏過 → 畫面用「從遊戲 ID 算出來的預設化身」
//   nick：老闆暱稱；null＝預設「老闆 3721」
// 所有畫面（編輯器大預覽、頭像、店裡巡桌、參觀櫃台）都用同一份部件資料＋js/pixel.js 的 styleRows 畫，只是縮放不同。
const Avatar = (() => {
  const C = () => CONFIG_SOCIAL.avatar;
  const on = () => typeof CONFIG_SOCIAL !== 'undefined' && !!CONFIG_SOCIAL.enabled && !!CONFIG_SOCIAL.avatar;
  const st = () => Game.S;

  // ================= 部件（企劃 46-2；設計稿 AV_PARTS，順序＝av 字串的索引，不能改順序）=================
  const PARTS = {
    body: [{ id: 'A', n: '身形 A' }, { id: 'B', n: '身形 B' }],
    skin: [{ id: 's1', n: '白皙', v: '#FFE0C4' }, { id: 's2', n: '淺', v: '#FFD3A8' }, { id: 's3', n: '中', v: '#F0B080' }, { id: 's4', n: '深', v: '#D48C5A' }, { id: 's5', n: '黝黑', v: '#9C5E38' }],
    face: [{ id: 'smile', n: '微笑' }, { id: 'cool', n: '酷臉' }, { id: 'squint', n: '瞇眼笑' }, { id: 'laugh', n: '張嘴笑' },
      { id: 'wink', n: '眨眼' }, { id: 'serious', n: '嚴肅' }, { id: 'smug', n: '自信挑眉' }, { id: 'poker', n: '撲克臉' }],
    hair: [{ id: 'short', n: '短髮' }, { id: 'buzz', n: '平頭' }, { id: 'slick', n: '油頭' }, { id: 'curly', n: '捲髮' }, { id: 'ponytail', n: '馬尾' }, { id: 'long', n: '長直髮' }, { id: 'bob', n: '鮑伯頭' }, { id: 'bun', n: '包頭' },
      { id: 'twintails', n: '雙馬尾' }, { id: 'spiky', n: '刺蝟頭' }, { id: 'bald', n: '光頭' }, { id: 'wavy', n: '波浪長髮' }, { id: 'braid', n: '辮子' }, { id: 'sidepart', n: '帥氣側分' }],
    hairColor: [{ id: 'black', n: '黑', v: '#2A1A12' }, { id: 'dkbrown', n: '深棕', v: '#4A2A18' }, { id: 'brown', n: '棕', v: '#8A5530' }, { id: 'gray', n: '灰白', v: '#C8C8D0' }, { id: 'blond', n: '金', v: '#E8C060' },
      { id: 'red', n: '紅', v: '#C0402A' }, { id: 'blue', n: '藍', v: '#3D6AD0' }, { id: 'purple', n: '紫', v: '#7A48B8' }],
    top: [{ id: 'tee', n: 'T 恤' }, { id: 'shirt', n: '襯衫' }, { id: 'polo', n: 'POLO' }, { id: 'hoodie', n: '連帽外套' }, { id: 'sweater', n: '毛衣' },
      { id: 'jacket', n: '夾克' }, { id: 'vest', n: '背心' }, { id: 'suit', n: '西裝' }, { id: 'qipao', n: '旗袍領上衣' }, { id: 'dealer', n: '荷官背心' }, { id: 'gown', n: '禮服' }, { id: 'goldsuit', n: '金色西裝' }],
    topColor: [{ id: 'blue', n: '藍', v: '#3D7BE0' }, { id: 'red', n: '紅', v: '#E04A3A' }, { id: 'green', n: '綠', v: '#4CAF50' }, { id: 'yellow', n: '黃', v: '#F2C14E' }, { id: 'purple', n: '紫', v: '#9B59D0' }, { id: 'gray', n: '灰', v: '#5A6A7A' },
      { id: 'wine', n: '酒紅', v: '#8A2232' }, { id: 'forest', n: '墨綠', v: '#1E5A3A' }, { id: 'white', n: '純白', v: '#F0ECE4' }, { id: 'blackgold', n: '黑金', v: '#1E1A22', trim: '#FFC23D' }],
    acc: [{ id: 'none', n: '無' }, { id: 'glasses', n: '眼鏡' }, { id: 'cap', n: '鴨舌帽' }, { id: 'earrings', n: '耳環' },
      { id: 'sunglasses', n: '墨鏡' }, { id: 'fedora', n: '紳士帽' }, { id: 'bowtie', n: '領結' }, { id: 'headphones', n: '耳機' }, { id: 'goldchain', n: '金項鍊' }, { id: 'crown', n: '皇冠' }],
  };
  const ORDER = ['body', 'skin', 'face', 'hair', 'hairColor', 'top', 'topColor', 'acc'];
  const NAME = { body: '身形', skin: '膚色', face: '臉', hair: '髮型', hairColor: '髮色', top: '上衣', topColor: '上衣顏色', acc: '配件' };
  const FIXED = { pants: '#2E3448', cap: '#C0392B', fedora: '#3A2A22', fedoraBand: '#D9A441', headphones: '#E04A3A' };
  const AV_RE = /^v1(-[0-9]{1,2}){8}$/;

  // ---- 鎖住的部件：CONFIG_SOCIAL.avatar.unlocks 裡出現過的就是鎖住的（其他一開始就有）----
  let lockMap = null;
  function locks() {
    if (lockMap) return lockMap;
    lockMap = {};
    if (on()) C().unlocks.forEach(u => u.give.forEach(k => { lockMap[k] = u; }));
    return lockMap;
  }
  const lockOf = (k, i) => locks()[k + ':' + i] || null;
  const validKey = key => { const m = /^([a-zA-Z]+):(\d{1,2})$/.exec(String(key)); return !!m && !!PARTS[m[1]] && Number(m[2]) < PARTS[m[1]].length; };
  const partOf = key => { const [k, i] = String(key).split(':'); return PARTS[k] && PARTS[k][Number(i)] || null; };
  const partName = key => { const p = partOf(key); return p ? p.n : ''; };

  // ================= av 字串 =================
  // 解析失敗、版本不認得、索引超出範圍 → null（畫面一律退回預設化身，不會壞掉）
  function parse(av) {
    if (typeof av !== 'string' || !AV_RE.test(av)) return null;
    const a = av.split('-').slice(1).map(Number);
    if (a.length !== 8 || a.some((v, j) => !Number.isInteger(v) || v < 0 || v >= PARTS[ORDER[j]].length)) return null;
    return a;
  }
  const encode = a => 'v1-' + a.join('-');
  // 從遊戲 ID 算預設化身：只用一開始就有的部件；同一個 ID 永遠一樣（設計稿 defaultAv）
  function defaultAv(seed) {
    let h = 2166136261;
    for (const ch of String(seed == null ? '' : seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return ORDER.map(k => {
      const free = PARTS[k].map((p, i) => lockOf(k, i) ? -1 : i).filter(i => i >= 0);
      const v = free[h % free.length];
      h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
      return v;
    });
  }

  // ================= 造型 g（給 js/pixel.js 的 styleRows 用；設計稿 avatarG）=================
  function gOf(a, extra) {
    const P = k => PARTS[k][a[ORDER.indexOf(k)]] || PARTS[k][0];
    const tc = P('topColor'), top = P('top').id, acc = P('acc').id;
    const g = { v2: true, avatar: true, body: P('body').id, s: P('skin').v, face: P('face').id, hair: P('hair').id, h: P('hairColor').v, top, c: tc.v,
      d: tc.trim || Px.shade(tc.v, tc.id === 'white' ? -0.25 : -0.32), p: FIXED.pants,
      acc: [acc], a: acc === 'fedora' ? FIXED.fedora : FIXED.cap, y: acc === 'fedora' ? FIXED.fedoraBand : '#FFC23D', f: FIXED.headphones, phase: 7 };
    if (top === 'goldsuit') { g.c = '#E0A82E'; g.d = '#8A5A12'; g.y = '#FFF2B0'; g.n = '#1E1A22'; }
    if (top === 'suit') g.n = tc.id === 'blackgold' ? '#FFC23D' : '#1E1A22';
    if (top === 'gown') g.v = '#1E1A22';
    return Object.assign(g, extra || {});
  }

  // ================= 畫法（設計稿 personRows、headCanvas）=================
  const LEGS_WALK_B = ['...pppppp...', '...p....p...', '...k....k...'];
  // view 'front'|'back'；walk 0／1／2（走路哪一格）；pose 'chin' 托下巴｜'behind' 雙手背後｜'wave' 揮手
  function rows(g, view, walk, pose) {
    const back = view === 'back';
    let R = Px.styleRows(Px.clone(back ? Px.BASE_BACK : Px.BASE_FRONT), g, back);
    const set = (r, c, ch) => { if (r >= 0 && r < R.length && c >= 0 && c < 12) Px.setCh(R, r, c, ch); };
    if (walk) { const L = g.body === 'B' ? LEGS_WALK_B : Px.LEGS_WALK; if (walk === 1) { R[14] = L[1]; R[15] = L[2]; } }
    if (pose === 'chin') { set(11, 1, '.'); set(8, 2, 's'); set(9, 2, 's'); }
    if (pose === 'behind') { set(11, 1, '.'); set(11, 10, '.'); set(12, 5, 's'); set(12, 6, 's'); if (g.body === 'B') { set(11, 2, '.'); set(11, 9, '.'); } }
    if (pose === 'wave') { set(11, 10, '.'); set(7, 11, 's'); set(8, 11, 's'); set(9, 10, 'c'); set(10, 10, 'c'); }
    return R;
  }
  // 全身（含待機眨眼）：t＝動畫格數（null＝不動）
  function drawFull(ctx, g, x, y, t, opt) {
    opt = opt || {};
    let R = rows(g, opt.view || 'front', opt.walk || 0, opt.pose || null);
    if (opt.view !== 'back' && t != null) R = Px.poseRows(R, g, t, '');
    Px.drawRows(ctx, R, x, y, g, opt.maxRow == null ? null : opt.maxRow);
  }
  // 頭像：只畫第 0～11 列（頭＋肩）。畫布 14×13
  function paintHead(cv, g) {
    if (cv.width !== 14) cv.width = 14;
    if (cv.height !== 13) cv.height = 13;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 14, 13);
    Px.drawRows(c, Px.styleRows(Px.clone(Px.BASE_FRONT), g, false), 1, 1, g, 12);
  }

  // ================= 存檔 =================
  function fresh() { return { av: null, nick: null, unlocked: [], seenNew: [] }; }
  const S = () => { const s = st(); if (!s.avatar) s.avatar = fresh(); return s.avatar; };
  const ownerDefault = s => CONFIG_CHARS.rename.ownerDefaultPrefix + s.ownerTag;
  // 讀檔清洗（state.js 在 Names.sanitizeState 之後呼叫）：壞資料一律退回預設，不會壞檔
  function sanitize(d, s) {
    const x = d && d.avatar && typeof d.avatar === 'object' ? d.avatar : {};
    const keys = arr => [...new Set((Array.isArray(arr) ? arr : []).filter(k => typeof k === 'string' && validKey(k) && !!lockOf(...k.split(':').map((v, j) => j ? Number(v) : v))))].slice(0, 80);
    const unlocked = keys(x.unlocked);
    const seen = keys(x.seenNew).filter(k => unlocked.includes(k));
    let a = parse(x.av);
    // 存檔裡穿著還沒解鎖的部件（存檔被改過）→ 那一格換回一開始就有的第一個
    if (a) a = a.map((v, j) => (lockOf(ORDER[j], v) && !unlocked.includes(ORDER[j] + ':' + v)) ? 0 : v);
    let nick = null;
    if (typeof x.nick === 'string' && typeof Names !== 'undefined') {
      const r = Names.check(x.nick, on() ? C().nickMaxUnits : 12, true);
      if (!r.err && r.name !== ownerDefault(s)) nick = r.name;
    }
    s.avatar = { av: a ? encode(a) : null, nick, unlocked, seenNew: seen };
  }

  // ================= 自己、別人的化身 =================
  // 自己的預設化身：有遊戲 ID 用遊戲 ID（和別人看到的一樣）；還沒有（訪客）先用老闆編號
  const selfSeed = () => { const s = st(); return (typeof Social !== 'undefined' && Social.myId()) || s.gameId || ('t' + s.ownerTag); };
  const myAv = () => parse(S().av) || defaultAv(selfSeed());
  const myG = extra => gOf(myAv(), extra);
  // 別人（公開資料；cleanPub 過的）：沒有 av 或 av 壞掉 → 用遊戲 ID 算
  const avOf = pub => (pub && parse(pub.av)) || defaultAv(pub ? (pub.id || pub.uid || '') : '');
  const gOfPub = (pub, extra) => gOf(avOf(pub), extra);
  const publicAv = () => { const a = parse(S().av); return a ? encode(a) : null; };

  // ================= 老闆暱稱（企劃 46-1：規則同荷官名字 12 格＋店名保留字）=================
  const nick = () => S().nick || ownerDefault(st());
  function checkNick(raw) { return Names.check(raw, C().nickMaxUnits, true); }
  function setNick(raw) {
    const r = checkNick(raw);
    if (r.err) return { ok: false, err: r.err, name: r.name };
    const s = st(), before = nick();
    S().nick = r.name === ownerDefault(s) ? null : r.name;
    if (nick() !== before) afterChange();
    return { ok: true, name: nick(), same: nick() === before };
  }
  function restoreNick() { const before = nick(); S().nick = null; if (nick() !== before) afterChange(); }
  function afterChange() {
    Game.save();
    if (typeof Social !== 'undefined' && Social.publishSoon) Social.publishSoon();   // 公開資料：幾秒後上傳（店名沒改過的話也會跟著新暱稱）
    if (typeof Bus !== 'undefined') Bus.emit('avatarChanged', {});
  }
  // 按「完成」：存起來（一定是解鎖過的部件）
  function setAv(a) {
    if (!Array.isArray(a) || a.length !== 8) return false;
    const ok = a.every((v, j) => Number.isInteger(v) && v >= 0 && v < PARTS[ORDER[j]].length && !isLocked(ORDER[j], v));
    if (!ok) return false;
    S().av = encode(a);
    afterChange();
    return true;
  }

  // ================= 解鎖（企劃 46-3）=================
  const isLocked = (k, i) => !!lockOf(k, i) && !S().unlocked.includes(k + ':' + i);
  function stat(key) {
    const s = st();
    switch (key) {
      case 'fameLv': return s.fameTierLv | 0;
      case 'codex': return Game.codexGotCount();
      case 'bigPot': return s.bigPotCount | 0;
      case 'royal': return s.royalCount | 0;
      case 'wishesDone': return s.wishes ? s.wishes.done | 0 : 0;
      case 'policyDays': return s.policy ? s.policy.days | 0 : 0;
      case 'dealers': return Array.isArray(s.dealers) && typeof Dealers !== 'undefined' && Dealers.on() ? s.dealers.length + (Array.isArray(s.firedIds) ? s.firedIds.length : 0) : 0;   // 「招募荷官 N 位」：開除過的也算招募過
      case 'bound': return typeof Social !== 'undefined' && Social.bound() ? 1 : 0;
      case 'mutualFriends': { const F = typeof Social !== 'undefined' && Social.bound() ? Social.friends.list : null; return F ? F.filter(f => f.mutual).length : 0; }
      case 'helpsSent': return s.social && s.social.stats ? s.social.stats.helps | 0 : 0;
      case 'friendVisits': return s.social && s.social.stats ? s.social.stats.visits | 0 : 0;   // P11b 好友來店：每來一次（一群算一次）+1（js/friendvisit.js）
    }
    return 0;
  }
  function condText(when) {
    const k = Object.keys(when)[0], v = when[k];
    const all = typeof CONFIG_P4 !== 'undefined' ? CONFIG_P4.guests.types.length : 20;
    return {
      fameLv: '名氣段位 ' + v, codex: '圖鑑收錄 ' + v + ' 位' + (v >= all ? '（全滿）' : ''), bigPot: '第一次大底池', royal: '第一次皇家同花順',
      wishesDone: '小心願完成 ' + v + ' 次', policyDays: '選每日方針累計 ' + v + ' 天', dealers: '招募荷官 ' + v + ' 位', bound: '綁定 Google',
      mutualFriends: '加第 ' + v + ' 位互加好友', helpsSent: '好友互助送出 ' + v + ' 次', friendVisits: '好友來店 ' + v + ' 次',
    }[k] || '';
  }
  // 解鎖進度：{ text, cur, need }
  function progress(k, i) {
    const u = lockOf(k, i);
    if (!u) return null;
    const key = Object.keys(u.when)[0], need = u.when[key] === true ? 1 : Number(u.when[key]);
    return { text: condText(u.when), cur: Math.min(need, stat(key)), need };
  }
  const met = when => Object.keys(when).every(k => when[k] === true ? stat(k) >= 1 : stat(k) >= when[k]);
  // 檢查一次：回傳這次新解鎖的部件。舊存檔第一次讀進來時，已達成的條件會在這裡一次補發
  function check() {
    if (!on() || !st()) return [];
    const A = S(), got = new Set(A.unlocked), add = [];
    C().unlocks.forEach(u => { if (met(u.when)) u.give.forEach(k => { if (!got.has(k)) { got.add(k); A.unlocked.push(k); add.push(k); } }); });
    if (add.length) { Game.save(); if (typeof Bus !== 'undefined') Bus.emit('avatarUnlock', { keys: add }); }
    return add;
  }
  const newKeys = () => { const A = S(); return A.unlocked.filter(k => !A.seenNew.includes(k)); };
  const isNew = (k, i) => newKeys().includes(k + ':' + i);
  function markSeen(keys) {
    const A = S();
    (keys || A.unlocked).forEach(k => { if (A.unlocked.includes(k) && !A.seenNew.includes(k)) A.seenNew.push(k); });
  }

  return {
    on, PARTS, ORDER, NAME, parse, encode, defaultAv, gOf, rows, drawFull, paintHead,
    fresh, sanitize, myAv, myG, avOf, gOfPub, publicAv, selfSeed,
    nick, ownerDefault, checkNick, setNick, restoreNick, setAv,
    lockOf, isLocked, stat, condText, progress, check, newKeys, isNew, markSeen, partName, validKey,
    get S() { return S(); },
  };
})();
