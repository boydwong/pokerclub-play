// 撲克俱樂部｜階段一原型數值（企劃 Strange，2026-12-12，對應 docs/企劃.md v1）
// 時間單位：沒特別寫就是「現實秒」。金幣只是遊戲幣，不能換現金。
const CONFIG = {
  // ===== 時間 =====
  time: {
    baseHandSec: 12,          // 一手牌基礎秒數
    gameMinutesPerRealSec: 1, // 現實 1 秒 = 遊戲 1 分鐘（現實 1 分鐘 = 遊戲 1 小時，1 天 = 24 分鐘）
    startGameHour: 19,        // 開局時鐘 19:00
  },

  // ===== 時段（擁有第 5 張桌解鎖）=====
  timeSlots: {
    enabled: true,            // 總開關；false 時永遠 ×1.0
    unlockAtTables: 5,        // 擁有幾張桌才解鎖
    slots: [                  // from/to 是遊戲內幾點；to 小於 from 代表跨午夜
      { name: '早上', from: 7,  to: 12, mult: 0.4 },
      { name: '午後', from: 12, to: 17, mult: 0.8 },
      { name: '傍晚', from: 17, to: 20, mult: 0.5 },  // 冷門（階段二：早到獎勵）
      { name: '晚間', from: 20, to: 23, mult: 1.6 },
      { name: '深夜', from: 23, to: 3,  mult: 2.4 },  // 最熱門
      { name: '凌晨', from: 3,  to: 7,  mult: 1.2 },
    ],
  },

  // ===== 桌子 =====
  table: {
    seats: 9,                 // 每桌座位
    maxTables: 8,             // 俱樂部最多幾張桌（原型）
    // 第 1～8 張桌的開桌費用（第 1 張免費）
    newTableCost: [0, 1500, 15000, 900000, 15000000, 300000000, 6000000000, 120000000000],
    potPerPlayerBB: 2.5,      // 底池 = 大盲 × 2.5 × 在座人數
    rakeRate: 0.05,           // 抽水 5%
    rakeCapBB: 3,             // 抽水上限 3 個大盲（套用在牌桌等級倍率之前）
    // A4 牌桌升級看得到（只改長相；顏色在 js/pixel.js 的 TIER_FELT、TRIM）
    trimAt: [10, 25, 50],     // 牌桌到這些等級，桌邊換成銅、銀、金（要和下面 upgrades.tableLevel.milestones 一樣）
    fxFrameMs: 125,           // 升盲注、換桌邊、開新桌的小動畫：一格幾毫秒
    fxMaxAtOnce: 3,           // 同時最多幾張桌子播小動畫；超過的直接換成新樣子，不會整間店一起閃
  },

  // ===== 盲注等級 =====
  // bb 大盲、sb 小盲、minPlayers 開桌最少人數、arrivalPerMin 每桌基礎來客（人/分）
  // upgradeCost 從上一級升到這級的費用、unlockLifetime 累計總收入達到多少解鎖
  // levelBase 這級桌子的升級基準價
  tiers: [
    { id: 1, name: '入門桌',     sb: 10,     bb: 20,     minPlayers: 4, arrivalPerMin: 1.3,  upgradeCost: 0,           unlockLifetime: 0,           levelBase: 50 },
    { id: 2, name: '休閒桌',     sb: 50,     bb: 100,    minPlayers: 4, arrivalPerMin: 1.2,  upgradeCost: 20000,       unlockLifetime: 12000,       levelBase: 600 },
    { id: 3, name: '進階桌',     sb: 250,    bb: 500,    minPlayers: 4, arrivalPerMin: 1.1,  upgradeCost: 400000,      unlockLifetime: 250000,      levelBase: 7000 },
    { id: 4, name: '高額桌',     sb: 1000,   bb: 2000,   minPlayers: 5, arrivalPerMin: 1.0,  upgradeCost: 12000000,    unlockLifetime: 8000000,     levelBase: 80000 },
    { id: 5, name: '大額桌',     sb: 5000,   bb: 10000,  minPlayers: 5, arrivalPerMin: 0.95, upgradeCost: 200000000,   unlockLifetime: 120000000,   levelBase: 900000 },
    { id: 6, name: 'VIP 桌',     sb: 25000,  bb: 50000,  minPlayers: 5, arrivalPerMin: 0.9,  upgradeCost: 3000000000,  unlockLifetime: 2000000000,  levelBase: 10000000 },
    { id: 7, name: '頂級 VIP 桌', sb: 100000, bb: 200000, minPlayers: 5, arrivalPerMin: 0.85, upgradeCost: 50000000000, unlockLifetime: 30000000000, levelBase: 120000000 },
  ],

  // ===== 桌子升級 =====
  upgrades: {
    tableLevel: {             // 牌桌等級：加大底池
      max: 50,
      potStep: 0.10,          // 每級 +10%
      milestones: [10, 25, 50], // 達到這些等級各再 ×2
      costMult: 1,            // 費用 = levelBase × costMult × costGrowth^(目前等級-1)
      costGrowth: 1.15,
    },
    // 荷官熟練度：發牌變快。現在的升級價在 CONFIG_P5.dealers.upCostByStar；這裡的 costMult、costGrowth 只剩舊存檔退費在用，不能刪
    dealer: {
      max: 10,
      handTimeMult: 0.92,     // 每級發牌秒數 ×0.92
      costMult: 5,            // 舊價（P9 以前）= levelBase × 5 × 2.2^(目前等級)
      costGrowth: 2.2,
    },
    service: {                // 桌邊服務：客人坐更久、更有耐心
      max: 10,
      stayBonus: 0.08,        // 每級停留時間 +8%
      patienceBonus: 0.08,    // 每級等位耐心 +8%
      costMult: 4,            // 費用 = levelBase × 4 × 2^(目前等級)
      costGrowth: 2.0,
    },
    // P13g 桌子升級合理化（企劃 97-3、97-8，老闆選 B）：每一級盲注，牌桌等級、座椅舒適各有「這級上限」，
    // 兩樣都升到上限（升滿）才能升下一級盲注。索引＝目前盲注等級 − 1（入門 → 頂級 VIP）。
    // mode 'full'＝上限就是升盲門檻；設成 null（或拿掉這段）＝回到沒有上限、沒有門檻的舊規則
    // 座椅還沒出現（Game.serviceVisible() 為 false）時升盲不看座椅（97-5b 防卡死）
    // 舊存檔已經超過上限的：保留，算已升滿（97-6）；價錢公式不改
    tierGate: {
      lvCap:   [10, 15, 20, 25, 30, 40, 50],
      seatCap: [0, 1, 2, 3, 4, 6, 10],
      mode: 'full',
    },
  },

  // ===== 客人 =====
  guest: {
    stayMinSec: 180,          // 停留 3～9 分鐘（只在有打牌時倒數）
    stayMaxSec: 540,
    patienceSec: 180,         // 等位耐心 3 分鐘（只在桌子沒開時倒數，累計不重置）
    buyInBB: [40, 200],       // 散客買入 = 大盲 × 40～200
    whale: {                  // 大戶
      chance: 0.05,           // 5% 是大戶
      buyInBB: [300, 800],
      stayMult: 1.5,          // 坐比較久
      potBonus: 0.30,         // 在座時底池 +30%（每位）
    },
    openingBoostMult: 1.5,    // 開幕期來客倍率
    openingBoostSec: 600,     // 開幕期：新遊戲前 10 分鐘
    startSeated: 3,           // 開局入門桌已坐幾人（第 4 人 2 秒後走進門）
  },

  // ===== 人氣 =====
  heat: {
    start: 100,
    min: 0,
    max: 150,
    floor: 60,                // 保底：自然下降最低到這裡
    halfLifeMin: 60,          // 高出保底的部分，每 60 分鐘（現實）減半
    startDecayAtTables: 3,    // 擁有第 3 張桌前人氣不下降（開幕熱潮）
    newTableBonus: 20,        // 開新桌 +20（第 3 張桌起）
    tierUpBonus: 10,          // 升盲注 +10（第 3 張桌起）
  },

  // ===== 名氣（長期，只升不降）=====
  fame: {
    handsPerLevelSq: 200,     // 名氣等級 = floor(√(累計手數 ÷ 200))
    stepMult: 0.05,           // 每級來客 +5%
    maxLevel: 20,             // 最多 ×2.0
  },

  // ===== 離線收益 =====
  offline: {
    maxHours: 8,              // 最多算 8 小時
    efficiency: 1.0,          // 不打折
    minSecToShow: 60,         // 離開超過 60 秒才跳彈窗
    avgStaySec: 360,          // 對照表用的平均停留（6 分鐘）
    // 需求 D（0～16）→ 平均每手在打牌人數；用 9 席、停留 3～9 分、耐心 3 分模擬得出
    fillTable: {
      4: [0, 0.10, 0.72, 1.87, 3.16, 4.59, 5.40, 6.28, 6.64, 7.15, 7.47, 7.68, 7.84, 8.03, 8.10, 8.20, 8.27],
      5: [0, 0,    0.40, 1.05, 2.54, 4.02, 4.95, 5.86, 6.38, 7.11, 7.45, 7.66, 7.81, 8.03, 8.10, 8.20, 8.27],
    },
  },

  // ===== 太久沒碰＝當作離開（企劃 20 第 176 節，老闆 2026-12-28 定案）=====
  idle: {
    enabled: true,            // 總開關；false＝不管多久沒碰都照常營業
    afterSec: 600,            // 連續幾秒沒碰遊戲就當作離開（之後照離線收益算，最多 offline.maxHours 小時）
    warnSec: 60,              // 最後幾秒先問一聲（畫面下方小條倒數）
  },

  // ===== 解鎖與新手引導 =====
  unlocks: {
    dealerAtTableLevel: 5,    // 牌桌等級到 5 出現荷官升級
    serviceAtTables: 2,       // 擁有第 2 張桌出現桌邊服務
    heatBarAtTables: 3,       // 擁有第 3 張桌出現人氣條
    casinoAtTables: 6,        // 俱樂部分頁「娛樂桌區」寫的開放條件：擁有 6 張撲克桌（老闆要求顯示條件與進度）
    newTableHintCoins: 1500,  // 金幣到這個數（而且真的買得起）提示開新桌
  },
  hints: {
    start:      '客人湊滿 4 位就會開桌，每一手牌你都會抽一點水。',
    firstRake:  '點桌子升級「牌桌等級」，每手抽得更多。',
    dealer:     '荷官越熟練，發牌越快，一樣時間打更多手。',
    // 第一次升到 Lv10：升盲注還沒開放／已經開放，各一種說法（{need}＝tiers[1].unlockLifetime）
    milestone:     'Lv{lv} 達成：底池翻倍！賺到 {need}就能升盲注，再往上升。',
    milestoneOpen: 'Lv{lv} 達成：底池翻倍！現在可以升盲注了。',
    // 升盲注還沒開放時：牌桌面板那一列、到上限的灰按鈕
    tierLock:    '累計賺到 {need}開放（現在 {now}）',
    capLocked:   '賺到 {need}後可升盲注',
    newTable:   '客人坐不下就走了。開第二張桌，接住更多客人。',
    service:    '桌邊服務讓客人坐得更久，等人時也更有耐心。',
    heat:       '開幕熱潮過了，人氣會慢慢下降。開新桌、升盲注可以拉回來。',
    tierUp:     '新盲注開放！把桌子升成{name} {sb}/{bb}，每手抽水大幅提高。',
    // P13g 升盲門檻（企劃 97-7、設計稿第 6 節）：第一次被擋、第一次升盲成功（{andSeat}＝「和座椅舒適」，座椅還沒出現時是空的）
    gateBlocked:  '升盲注前，先把這張桌的<span class="need-ic">牌桌等級</span>{andSeat}升到門檻。每一級盲注也有自己的升級上限，升了盲注才能再往上升。',
    gateTierUp:   '盲注升級了！這張桌的牌桌等級{andSeat}上限也提高了。',
    fivePlayer: '高額桌要 5 位才開打，客人也比較少，記得升級桌邊服務。',
    timeSlots:  '俱樂部有營業時段了：深夜人最多，傍晚最冷清。',
  },

  // ===== 存檔 =====
  save: {
    key: 'pokerclub_save_v1',
    intervalSec: 10,          // 每 10 秒存一次（另外在切到背景、關閉頁面時存）
  },
};

// ===== P13k 地圖省電（體檢 2026-12-27 第 10 項；js/scene.js）：只影響「畫不畫」，不影響收入、客人、店貓 =====
CONFIG.mapSaver = {
  cover: true,                // 地圖被面板、參觀頁整個蓋住時停畫（關掉＝照以前一直畫）
  cornerPx: 8,                // 面板上緣切角的高度（css .px-top），切角會露出地圖 → 只畫這一條
  cull: true,                 // 只畫鏡頭看得到的桌子和東西；停在主店時不畫左欄（關掉＝整間都畫）
  marginY: 24,                // 鏡頭上下各多畫幾個地圖小格（一格＝2 個螢幕像素）
  drag: true,                 // 拖曳、鏡頭滑動時只重貼畫好的店（關掉＝每動一下整間重畫）
  dragAheadY: 130,            // 鏡頭在動時，往前進的方向多畫幾個地圖小格（甩太快超出時當場補畫，不會看到空白）
};

// ===== 以下是程式實作需要、但企劃沒有規定的數字（Stark 自訂，可以調）=====
CONFIG.proto = {
  firstGuestDelaySec: 0.3,    // 開局第 4 位客人幾秒後出現
  firstGuestWalkSec: 1.5,     // 第 4 位客人離座位只剩幾秒路（從走道上走過來，讓第一手在 15 秒內開打）
  walkPxPerSec: 32,           // 客人走路速度（地圖小格／秒；畫面上一格是 2 個螢幕像素）
  giveUpBubbleSec: 1.5,       // 等位耐心用完時，頭上冒「…」多久才起身離開
  simStepSec: 0.1,            // 模擬一步幾秒（越小越準，越耗電）
  renderFrameMs: 125,         // 地圖多久畫一格（美術規範：125 毫秒）
  rateWindowSec: 60,          // 頂部「每秒收入」用最近幾秒平均
  hintGapSec: 1.2,            // 關掉一個提示後，隔幾秒才出下一個
  // 剛開始玩的時候提示不要塞在一起（企劃 20 第 175-3 節）：遊玩前 playMin 分鐘，兩則不同的提示至少隔 gapSec 秒（只算畫面開著的時間）
  earlyHint: { playMin: 15, gapSec: 20 },
  guestInfoSec: 2.5,          // 點小人顯示買入金額的秒數
  dealerNames: ['阿明', '小美', '阿傑', '小芳', '阿凱', '小玲', '阿豪', '小雯'],
  debugSpeeds: [1, 10, 60],   // 除錯面板的時間加速倍率
  debugCoins: [10000, 1000000, 100000000], // 除錯面板「加金幣」按鈕
};

// ===== 帳號與雲端存檔（任務 A1，Stark 自訂，可以調）=====
CONFIG.account = {
  bindPromptTables: 3,        // 開到第幾張桌時，提示一次「綁定 Google」
  bindPromptPlayMin: 20,      // 或是實際遊玩幾分鐘後提示
  bindPromptMinPlayMin: 3,    // 桌數到了，也至少要已經玩了幾分鐘才提示（剛開局不打擾）
  bindPromptTables2: 4,       // 開到第幾張桌時，再提示一次（P13j）；另外隔天以後回來也會再提示一次
  bindPromptGapMin: 5,        // 兩張綁定提示卡至少隔幾分鐘（另外，同一天最多一張；早上 5 點換日）
  bindCardKey: 'pokerclub_bind_card',   // 上一張綁定提示卡是什麼時候關的（只存這台裝置，不進存檔）
  inAppWaitSec: 10,           // 從 LINE、FB、IG 裡面打開時，新手提示最多等「換瀏覽器」提醒幾秒（等登入、比對雲端）
  bindDotKey: 'pokerclub_bind_dot',   // 「設定」橘點：哪個訪客帳號已經打開過設定（只存這台裝置，不進存檔）
  deleteWaitSec: 5,           // 刪除帳號第一步的「繼續刪除」要等幾秒才能按
  tapGuardMs: 450,            // 防連點：剛展開「帳號管理」、剛從小頁回到俱樂部，這段時間內再點面板不算
  dialogGuardMs: 600,         // 防連點：登出、刪除的視窗剛跳出來，這段時間內點按鈕不算
  cloudSaveSec: 60,           // 每幾秒上傳一次雲端存檔（另外切背景、關頁時也會上傳）
  retrySec: 15,               // 沒網路／登入失敗時，每幾秒重試一次
  timeoutSec: 10,             // 一次雲端動作最多等幾秒，超過當作沒網路
  progressMinLifetime: 1000,  // 本機累計收入到這個數字（或有 2 張以上桌子）才算「有進度」，換裝置時才會問要留哪份
  // 存檔格式版本（雲端文件的 v、存檔裡的 fmt）。存檔多了「舊版不認得的欄位」就加 1：
  //   舊網頁讀到比自己新的存檔會停住、請玩家重新整理（js/state.js 的 Gate），firestore.rules 也不讓 v 變小。只能變大，退版也不能改回小的
  // 2＝P13h 多了 S.xt.plo2、S.xt.sd2（奧馬哈 2 號、短牌 2 號）
  // 3＝P13i T14 多了 S.fixDone（已領的補償單號）、S.restoreN（還原次數，T15 用；T15 不再加版本）
  // 4＝P13k 多了 S.mt（今晚主桌）：不用改這裡，總開關 CONFIG_MAINTABLE.enabled 打開時會自動變成 4（在那一塊的最後一行）
  saveVersion: 3,
  recheckHiddenSec: 10,       // 切到背景超過幾秒，回來時先重新讀雲端比對（別台裝置可能已經玩過）
  lineageMax: 20,             // 存檔記住最近幾個「上傳過的版本代號」／「從哪幾份接過來」（判斷雲端那份是不是自己的延續）
  smallForkSec: 180,          // 雲端是從這台「最後同步那一刻」接著玩下去的另一支，而這台之後只多玩了幾秒（例如關分頁時沒送出去的那一點）→ 直接用雲端、不問
                              // （T11：這台有、雲端沒有的桌子或擴建時，不管幾秒都一定問）
  buySaveSec: 2,              // T11：開桌、擴建、升盲、請荷官、升荷官後，幾秒內上傳一次（連續買會合併成一次）
  buySaveGapSec: 15,          // T11：這種上傳兩次之間至少隔幾秒（省雲端額度）
  recentLoginSec: 240,        // Google 帳號登入超過幾秒，刪除帳號前要先重新驗證（Firebase 規定 5 分鐘，留一點餘裕）
  sdkVersion: '10.14.1',      // Firebase 官方 SDK 版本（compat 版，一般 <script> 載入）
  sdkBase: 'https://www.gstatic.com/firebasejs/',
  // 模擬後端（沒有 Firebase 設定時用；資料放在這台電腦的另一個 localStorage 位置，假裝是雲端）
  mockLatencyMs: [50, 150],   // 每次雲端動作的假延遲（毫秒，隨機）
  mockCloudKey: 'pokerclub_mock_cloud',     // 假雲端資料
  mockSessionKey: 'pokerclub_mock_session', // 假的「這台裝置目前登入誰」
};

// 撲克俱樂部｜P4 留存四項數值（企劃 Strange，2026-12-12，對應 docs/企劃.md 第 13～20 節）
// M ＝ 目前每分鐘收入（最近 5 分鐘平均）：穩定價格（企劃 8）之後只給除錯面板看；所有價格、獎勵改用 CONFIG_PRICE 的 U（欄位名 m／tipM／feeM… 都是「U 的倍數」）
const CONFIG_P4 = {
  enabled: true,                 // 總開關；false 時回到第 1～12 節的原始規格

  // ===== 共用 =====
  M: {
    windowMin: 5,                // 用最近 5 分鐘平均
    baseM: 100,                  // 最低 100 金幣/分（已由 CONFIG_PRICE.minU 取代，只給除錯面板的 M 用）
  },

  // ===== 名氣段位 =====
  fameTiers: [
    { lv: 1, name: '巷口小牌室',       needTables: 0, needHands: 0,      unlocks: [] },
    { lv: 2, name: '社區牌館',         needTables: 2, needHands: 60,     unlocks: ['events'] },
    { lv: 3, name: '城市俱樂部',       needTables: 3, needHands: 700,    unlocks: ['raid'] },               // 踢館和防守（js/raidgame.js 看 CONFIG_RAID.unlockFameLv；底部「活動」12/26 先拿掉）
    { lv: 4, name: '業界名店',         needTables: 5, needHands: 25000,  unlocks: ['tournamentTeaser'] },   // 錦標賽區（即將開放）
    { lv: 5, name: '全國聯賽指定場地', needTables: 7, needHands: 200000, unlocks: ['casinoTeaser', 'branchTeaser', 'goldSign', 'vipHallTeaser'] }, // 百家樂桌、大門旁的分店籌備牌（P13i）、VIP 高額廳（即將開放）
    // P13g（企劃 96-3）：段位 6 主打「VIP 高額廳開張」（高額 21 點、高額百家樂可以開；花色貴客跟著登場）
    // 之後要開段位 7、8、9：在這裡往下加一列即可（徽章、慶祝、名氣面板都照號碼查表；雲端規則允許到 10）
    { lv: 6, name: '國際 VIP 俱樂部',  needTables: 7, needHands: 250000, unlocks: ['vipHall'] },
  ],
  fameTierUp: {
    heatBonus: 10,               // 升段人氣 +10
    bannerSec: 2,                // 橫幅顯示秒數
  },

  // ===== 隨機事件卡 =====
  events: {
    unlockFameLv: 2,
    firstCardId: 18,             // 解鎖後第一張固定是「感謝卡」
    firstCardDelaySec: 120,      // 升到段位 2 後幾秒來第一封（和每日方針視窗錯開）
    intervalMinSec: 480,         // 下一張隨機等 8～15 分鐘（畫面開著才計時）
    intervalMaxSec: 900,
    maxPending: 1,               // 同時最多 1 張
    autoResolveSec: 300,         // 畫面開著累計 5 分鐘沒點開 → 套用預設選項
    noRepeatLast: 5,             // 最近 5 張不重複
    callCatCooldownH: 24,        // 店貓：美玲帶回家（#46）或主人領回（#47）後，要隔多久才能再按「去找牠」（小時）
    offline: {
      minAwaySec: 1800,          // 離開超過 30 分鐘
      maxCards: 1,               // 回來最多給 1 張
      onlySafe: true,            // 只抽離線安全卡
    },
    // 人氣條出現前，人氣增減改成暫時來客 buff
    preHeatBarBuffMin: 20,
    belowFloorRecover: true,     // 人氣被扣到保底以下時，以同樣半衰期回升到保底
    resultFlipSec: 1.5,
    // effects 用法：{ t:'coins', m:-2 }、{ t:'heat', v:5 }、{ t:'buff', kind:'stay', mult:1.2, min:30, scope:'all'|'table' }
    // { t:'noRake', hands:2 }、{ t:'leave', n:1 }、{ t:'spawn', guest:'techie', n:1, to:'table'|'queue'|'bestOpen'|'highest', patienceSec:300 }
    // { t:'sight', guest:'target', n:3 }、{ t:'pauseTable', min:10 }、{ t:'guestWeight', guest:'student', mult:3, min:60 }（某類客人出現權重暫時加倍）
    // chance：這個效果發生的機率（沒寫＝一定發生）；else：沒發生時的效果
    // isDefault：沒處理時自動套用的選項
    cards: [
      { id: 1, title: '大戶上門', weight: 10, cooldownH: 6, safe: false, cond: { anyTableFull: true },
        text: '一位手戴名錶的客人想坐 {table}，可是那桌滿了。',
        options: [
          { label: '請一位散客換位讓座', effects: [ { t:'leave', n:1 }, { t:'spawn', guest:'techie', n:1, to:'table' }, { t:'heat', v:-3, chance:0.3 } ] },
          { label: '請他稍等', isDefault: true, effects: [ { t:'spawn', guest:'techie', n:1, to:'queue', patienceSec:300, chance:0.6 } ] },
          { label: '請他到吧台喝一杯等位', effects: [ { t:'coins', m:-2 }, { t:'spawn', guest:'techie', n:1, to:'queue', patienceSec:600 }, { t:'heat', v:2 } ] },
        ] },
      { id: 2, title: '新手爆冷', weight: 10, cooldownH: 4, safe: true, cond: { anyTablePlaying: true },
        text: '{guest} 用最爛的起手牌贏了大底池，全桌都在起鬨！',
        options: [
          { label: '送他一杯飲料', effects: [ { t:'coins', m:-1 }, { t:'sight', guest:'target', n:3 }, { t:'heat', v:3 } ] },
          { label: '拍手恭喜', isDefault: true, effects: [ { t:'heat', v:1 } ] },
        ] },
      { id: 3, title: '荷官發錯牌', weight: 10, cooldownH: 6, safe: false, cond: { anyTablePlaying: true },
        text: '{table} 的荷官多發了一張牌，客人在抗議。',
        options: [
          { label: '這手作廢重發', effects: [ { t:'noRake', hands:2 }, { t:'heat', v:2 } ] },
          { label: '照規則處理', isDefault: true, effects: [ { t:'leave', n:2 }, { t:'heat', v:-4 } ] },
        ] },
      { id: 4, title: '冷氣壞了', weight: 8, cooldownH: 24, safe: false, cond: { minTables: 2 },
        text: '冷氣突然不冷了，客人開始流汗。',
        options: [
          { label: '馬上叫師傅', effects: [ { t:'coins', m:-8 } ] },
          { label: '打開窗戶通風', effects: [ { t:'buff', kind:'arrival', mult:0.9, min:30, scope:'all' } ] },
          { label: '撐一下', isDefault: true, effects: [ { t:'buff', kind:'stay', mult:0.7, min:30, scope:'all' } ] },
        ] },
      { id: 5, title: '商圈有活動', weight: 10, cooldownH: 8, safe: true, cond: { minFameLv: 2 },
        text: '附近商圈今天辦市集，路上人很多。',
        options: [
          { label: '派人去發傳單', effects: [ { t:'coins', m:-5 }, { t:'heat', v:12 } ] },
          { label: '不用了', isDefault: true, effects: [] },
        ] },
      { id: 6, title: '常客生日', weight: 8, cooldownH: 24, safe: true, cond: { collectedAny: ['teacher', 'driver'] },
        text: '今天是 {guest} 的生日，他一早就來了。',
        options: [
          { label: '送小蛋糕', effects: [ { t:'coins', m:-2 }, { t:'sight', guest:'target', n:5 }, { t:'heat', v:5 } ] },
          { label: '口頭祝賀', isDefault: true, effects: [ { t:'heat', v:1 } ] },
        ] },
      { id: 7, title: '直播主想拍店', weight: 8, cooldownH: 12, safe: false, cond: { minFameLv: 3 },
        text: '直播主小葵想在店裡拍一段介紹影片。',
        options: [
          { label: '答應，只拍環境不拍客人臉', effects: [ { t:'heat', v:15 }, { t:'buff', kind:'stay', mult:0.8, min:20, scope:'all', chance:0.2 } ] },
          { label: '婉拒', isDefault: true, effects: [] },
        ] },
      { id: 8, title: '點心時間', weight: 10, cooldownH: 6, safe: true, cond: { anyTablePlaying: true },
        text: '客人說肚子餓了。',
        options: [
          { label: '請全場吃點心', effects: [ { t:'coins', m:-3 }, { t:'buff', kind:'stay', mult:1.2, min:30, scope:'all' } ] },
          { label: '不用', isDefault: true, effects: [] },
        ] },
      { id: 9, title: '新荷官來應徵', weight: 6, cooldownH: 24, safe: true, cond: { minFameLv: 2 },
        text: '一位手很快的年輕荷官想來試做。',
        options: [
          { label: '讓他試做一小時', effects: [ { t:'coins', m:-6 }, { t:'buff', kind:'handTime', mult:0.85, min:60, scope:'table', pick:'highestTier' } ] },
          { label: '目前不缺人', isDefault: true, effects: [] },
        ] },
      { id: 10, title: '椅子不舒服', weight: 8, cooldownH: 12, safe: false, cond: { tablePlayingServiceBelow: 3 },
        text: '{table} 的客人抱怨椅子坐久了腰痛。',
        options: [
          { label: '先換新椅墊', effects: [ { t:'coins', m:-4 }, { t:'buff', kind:'stay', mult:1.15, min:120, scope:'table' } ] },
          { label: '先不換', isDefault: true, effects: [ { t:'buff', kind:'stay', mult:0.9, min:60, scope:'table' } ] },
        ] },
      { id: 11, title: '牌友群組', weight: 12, cooldownH: 6, safe: true, cond: { heatBarShown: true, heatBelow: 75 },
        text: '店裡好像冷清了點，要不要在牌友群組問問大家？',
        options: [
          { label: '發訊息邀大家來', effects: [ { t:'heat', v:8 } ] },
          { label: '不用', isDefault: true, effects: [] },
        ] },
      { id: 12, title: '老 K 的教學夜', weight: 6, cooldownH: 24, safe: true, cond: { collected: 'pro' },
        text: '老 K 想借場地，晚上教新手打牌。',
        options: [
          { label: '借他', effects: [ { t:'coins', m:-4 }, { t:'buff', kind:'arrival', mult:1.3, min:60, scope:'all' }, { t:'guestWeight', guest:'student', mult:3, min:60 } ] },
          { label: '這次不行', isDefault: true, effects: [] },
        ] },
      { id: 13, title: '兩位客人吵起來', weight: 8, cooldownH: 8, safe: false, cond: { tableSeatedAtLeast: 6 },
        text: '{table} 有兩位客人為了一手牌吵起來。',
        options: [
          { label: '請場務勸開，各送一杯飲料', effects: [ { t:'coins', m:-2 } ] },
          { label: '請先拍桌的那位先離開', effects: [ { t:'leave', n:1 }, { t:'heat', v:-2 } ] },
          { label: '不管它', isDefault: true, effects: [ { t:'leave', n:2, chance:0.5, alsoHeat:-5 } ] },
        ] },
      { id: 14, title: '觀光團路過', weight: 8, cooldownH: 8, safe: true, cond: { minFameLv: 3 },
        text: '一群外地觀光客在門口張望，想體驗一下。',
        options: [
          { label: '熱情招待', effects: [ { t:'coins', m:-3 }, { t:'spawn', guest:'tourist', n:3, to:'bestOpen' } ] },
          { label: '婉拒', isDefault: true, effects: [] },
        ] },
      { id: 15, title: '陳董派人訂位', weight: 6, cooldownH: 24, safe: true, cond: { minFameLv: 4, minTierOwned: 3 },
        text: '陳董的助理打電話來，問今晚能不能留個位子。',
        options: [
          { label: '保留一個位子', effects: [ { t:'spawn', guest:'tycoon', n:1, to:'highest', delaySecMax:600, patienceSec:1800 } ] },
          { label: '抱歉，今晚客滿', isDefault: true, effects: [] },
        ] },
      { id: 16, title: '下雨天', weight: 8, cooldownH: 12, safe: false, cond: {},
        text: '外面下起大雨。',
        options: [
          { label: '門口放傘架、送熱茶', effects: [ { t:'coins', m:-2 } ] },
          { label: '不處理', isDefault: true, effects: [ { t:'buff', kind:'arrival', mult:0.8, min:40, scope:'all' } ] },
        ] },
      { id: 17, title: '客人想辦小比賽', weight: 8, cooldownH: 12, safe: true, cond: { minFameLv: 3 },
        text: '幾位常客想今晚辦個小比賽，報名費交給店裡。',
        options: [
          { label: '好啊', effects: [ { t:'pauseTable', min:10, pick:'lowestTier' }, { t:'coins', m:6 }, { t:'heat', v:5 } ] },
          { label: '今天不方便', isDefault: true, effects: [] },
        ] },
      { id: 18, title: '感謝卡', weight: 6, cooldownH: 12, safe: true, cond: {},
        text: '有位客人在櫃台留了一張卡片：「謝謝你們，這裡很舒服。」',
        options: [
          { label: '貼在牆上', isDefault: true, effects: [ { t:'heat', v:4 } ] },
          { label: '收進抽屜', effects: [ { t:'coins', m:3 } ] },
        ] },
    ],
  },

  // ===== 客人圖鑑 =====
  guests: {
    collectNeed: { common: 5, uncommon: 3, rare: 2 }, // 見過幾次算收錄
    reward: {
      perCollectM: 10,           // 每收錄一位，一次性 +10U（U＝穩定價格單位，CONFIG_PRICE）
      perCollectRake: 0.002,     // 每收錄一位，永久抽水 +0.2%
      set6Rake: 0.01,            // 收錄 6 位，再 +1%（頭銜「熟面孔」）
      set12Rake: 0.02,           // 全收錄，再 +2%（頭銜「閱人無數」）
    },
    // P4 開啟後，大戶由類型決定（whale:true），不再用 CONFIG.guest.whale.chance
    // 時段偏好 slotMult 用時段名稱；時段機制沒解鎖前不套用
    types: [
      { id:'clerk',    name:'上班族小陳',     rarity:'common',   fameLv:1, weight:20, slotMult:{ '晚間':2 },
        mods:{} },
      { id:'student',  name:'大學生阿哲',     rarity:'common',   fameLv:1, weight:18, slotMult:{ '深夜':1.5 },
        mods:{ buyIn:0.6, bigPotChance:1.5 } },
      { id:'teacher',  name:'退休老師林伯',   rarity:'common',   fameLv:1, weight:15, slotMult:{ '午後':2, '早上':2 },
        mods:{ patience:1.5 } },
      { id:'driver',   name:'計程車司機阿明', rarity:'common',   fameLv:1, weight:15, slotMult:{ '凌晨':2 },
        mods:{ stay:1.2 } },
      { id:'owl',      name:'夜貓設計師 Momo', rarity:'common',  fameLv:2, weight:8,  slotMult:{ '深夜':3, '_other':0.3 },
        mods:{ stay:1.3 } },
      { id:'mom',      name:'家管美玲',       rarity:'common',   fameLv:2, weight:10, slotMult:{ '午後':2 },
        mods:{ stay:0.7, patience:1.3 } },
      { id:'prof',     name:'數學教授',       rarity:'uncommon', fameLv:2, weight:5,  slotMult:{},
        mods:{ stay:1.5, potBonus:-0.05 } },
      { id:'streamer', name:'直播主小葵',     rarity:'uncommon', fameLv:3, weight:3,  slotMult:{ '晚間':2 },
        mods:{ heatOnArrive:2 } },
      { id:'pro',      name:'退役牌手老 K',   rarity:'uncommon', fameLv:3, weight:3,  slotMult:{ '深夜':1.5 },
        mods:{ tableStayTick:0.9 } },   // 他在桌上時，同桌其他人停留倒數 ×0.9 速度
      { id:'tourist',  name:'外地觀光客',     rarity:'uncommon', fameLv:3, weight:4,  slotMult:{ '午後':1.5 },
        mods:{ buyIn:2, stay:0.6, potBonus:0.10 } },
      { id:'techie',   name:'科技新貴',       rarity:'rare',     fameLv:1, weight:4,  slotMult:{ '深夜':1.5 },
        whale:true, mods:{ potBonus:0.30, stay:1.5 } },
      { id:'tycoon',   name:'神秘大亨陳董',   rarity:'rare',     fameLv:4, weight:1,  slotMult:{ '深夜':2 },
        whale:true, minTier:3, mods:{ potBonus:0.60, stay:2, bigPotChance:2 } },
    ],
  },

  // ===== 大底池高潮 =====
  bigPot: {
    chance: 0.01,                // 每手 1%
    perWhaleAdd: 0.01,           // 同桌每位大戶 +1%
    rakeMult: 6,                 // 這手抽水 ×6（封頂一起 ×6）
    animSec: 2.5,
    royalChance: 0.0005,         // 皇家同花順 0.05%（先判斷）
    royalRakeMult: 30,
    royalAnimSec: 4,
    guaranteedAtHand: 40,        // 全遊戲第 40 手保證一次大底池
    countOffline: false,         // 離線不算
  },

  // ===== 提示文字（新增／取代）=====
  hints: {
    bigPot:        '大底池！這手抽水 ×6。大戶在桌上時更容易出現。',
    fameUp:        '名氣提升！現在是「{name}」。',
    eventsUnlock:  '店裡開始有些狀況要你決定了，點右上角的信封看看。選對店裡最需要的，牌桌收入會多一成！',
    codexUnlock:   '{guest} 已經來第 {n} 次了，他成了你的常客！打開圖鑑看看。',
    heatOnly:      '開幕熱潮過了，熱度會慢慢下降。',                                   // 取代 CONFIG.hints.heat
    tournamentTeaser: '業界都知道你的店了，錦標賽區即將開放！',
    lateTeaser:    '你的俱樂部成了全國聯賽指定場地！娛樂桌區即將開放，大門旁多了一塊分店籌備牌。',
    autoResolved:  '你沒空處理，店員照平常方式處理了。',
    hintQueueGapSec: 5,          // 兩個提示撞在一起時，間隔 5 秒再出下一個
  },
};

// ===== P4 實作需要、但企劃沒有規定的數字與文字（Stark 自訂，可以調）=====
CONFIG_P4.proto = {
  mMinCoverSec: 60,           // 收入紀錄少於 60 秒（剛開機、剛從離線回來）時，M 先用上次記下的 M
  celebrateAutoCloseSec: 12,  // 升段慶祝畫面沒按「太好了！」也會在 12 秒後自己關掉（不會一直擋住畫面）
  noticeSec: 3,               // 畫面下方小字（收錄、店員代為處理）顯示幾秒
  queueShowMax: 3,            // 門口紅繩最多畫幾位等位客人
  bestOpenPatienceSec: 300,   // 事件叫來的客人沒有空位時，在門口等位的耐心（秒）
  buffIconsMax: 3,            // 地圖左上最多顯示幾個「全店」暫時效果
  debugHands: [60, 1000, 25000], // 除錯面板「加手數」按鈕（第一顆＝名氣段位 2 的手數門檻 60）
  // 升段慶祝的那句白話（第 1 段不會用到）
  tierLines: ['', '附近的牌友開始聽說你的店了', '名氣傳開了，附近的人都在聊你的店', '業界都知道你的店了，大場面要來了', '全國的牌友都想來你的店朝聖',
    '國外的大戶都聽說了你的店，專門為他們準備的 VIP 高額廳今天開張！'],   // P13g 段位 6（企劃 96-5）
};

// 事件卡的類別小標（卡片左上）
CONFIG_P4.cardKinds = {
  1: '客人狀況', 2: '客人狀況', 3: '店裡狀況', 4: '店裡狀況', 5: '好消息', 6: '客人狀況', 7: '好消息', 8: '客人狀況', 9: '好消息',
  10: '客人狀況', 11: '好消息', 12: '好消息', 13: '客人狀況', 14: '好消息', 15: '好消息', 16: '店裡狀況', 17: '好消息', 18: '好消息',
};
// 選完後卡片翻面顯示的結果（企劃 15-4）。鍵＝「卡號-選項（從 0 算）」；有機率的選項：-ok 發生、-no 沒發生
CONFIG_P4.resultText = {
  '1-0': '散客讓了座，大戶馬上坐下。', '1-1-ok': '他願意等，先在門口排隊。', '1-1-no': '他看了看手錶，先走了。', '1-2': '他在吧台喝一杯，願意多等一下。',
  '2-0': '{guest}很開心，說下次還要來。', '2-1': '全桌一起鼓掌。',
  '3-0': '這手重發，客人都很滿意。', '3-1': '兩位客人氣呼呼地走了。',
  '4-0': '師傅修好了，冷氣又涼了。', '4-1': '涼快一點了，但路過的人變少了。', '4-2': '客人熱得坐不住，比較早走。',
  '5-0': '傳單發出去了，路上的人都往店裡看。', '5-1': '今天就照平常營業。',
  '6-0': '{guest}吹熄蠟燭，笑得很開心。', '6-1': '{guest}說了聲謝謝。',
  '7-0': '影片拍好了，很多人看到你的店！', '7-1': '小葵說下次再來。',
  '8-0': '點心送上桌，客人吃飽繼續打。', '8-1': '客人自己去買了點東西。',
  '9-0': '新荷官手很快，這桌發牌變快了。', '9-1': '他留下電話就走了。',
  '10-0': '換了新椅墊，客人坐得更久。', '10-1': '客人揉著腰，打一陣子就想走。',
  '11-0': '群組裡好幾個人說今晚會來！', '11-1': '今天就照平常營業。',
  '12-0': '教學夜開始了，來了好多新面孔。', '12-1': '老 K 說沒關係，下次再約。',
  '13-0': '兩位客人喝了飲料，握手和好。', '13-1': '拍桌的那位先離開了。', '13-2-ok': '兩位客人越吵越兇，一起走了。', '13-2-no': '吵了幾句，兩人自己和好了。',
  '14-0': '觀光客開心地走進來找位子。', '14-1': '觀光客往下一站走了。',
  '15-0': '位子留好了，陳董晚點會到。', '15-1': '助理說下次再約。',
  '16-0': '客人進門有熱茶，大家都很高興。', '16-1': '下雨天，來的人變少了。',
  '17-0': '小比賽開打，報名費交進櫃台。', '17-1': '常客們說改天再辦。',
  '18-0': '卡片貼在牆上，大家都看得到。', '18-1': '卡片收好了，櫃台多了一筆小收入。',
};

// 撲克俱樂部｜娛樂桌區（21 點、百家樂）（企劃 Strange，2026-12-13，對應 docs/企劃/4_娛樂桌.md 第 27～35 節）
// 玩家不下場，只當店家；收入＝莊家優勢；遊戲幣不能換現金。
// 註：P5（荷官名冊）還沒做，所以照企劃 31-3「P5 還沒做」那一欄：固定荷官、每局秒數固定、不能升級。事件卡 #19（選做）這次不做。
const CONFIG_CASINO = {
  enabled: true,                 // 總開關

  // ===== 解鎖 =====
  unlock: {
    areaAtPokerTables: 6,        // 擁有第 6 張「撲克桌」開放娛樂桌區＋21 點桌（娛樂桌不算桌數）
    baccaratFameLv: 5,           // 名氣段位 5 開放百家樂（取代 CONFIG_P4 段位 5 的 casinoTeaser）
    baccaratFallbackTables: 7,   // P4 關掉時：擁有第 7 張撲克桌開放百家樂
    sideBetAtBetLv: 15,          // 下注上限到 15 級才能買對子邊注
  },
  lockedLabel: '娛樂桌區・第 6 桌開放',

  // ===== 共用 =====
  maxCoinsFloor: 0,              // 店輸錢時，金幣最多扣到 0
  storeBB: { factor: 0.01, includeSpecial: true },  // 店規模大盲 = Σ(撲克桌大盲 × 牌桌等級倍率) × 0.01（企劃 93-13；含奧馬哈／短牌特殊桌）＝娛樂桌每注的基準
  lifetimeUsesEV: true,          // 累計總收入、M 只加期望值（不加實際輸贏）
  countFameHands: false,         // 娛樂桌局數不算名氣手數
  bigWin: {                      // 「客人大贏」：一局店輸 ≥ 6 倍平均每注
    lossVsAvgBet: 6,
    heat: 1,                     // 熱度 +1（好運荷官 +2）
    cooldownSec: 180,            // 每張桌 3 分鐘最多一次
  },
  betLevel: {                    // 下注上限（每張娛樂桌各自升）
    max: 30,
    step: 0.10,                  // 每級 +10%
    milestones: [10, 25],        // 各再 ×1.5
    milestoneMult: 1.5,
    costGrowth: 1.18,            // 費用 = 最高盲注 levelBase × costFactor × 1.18^(等級-1)
    capPerTier: 5,               // P13g（企劃 97-4）：下注上限最多到「店內最高盲注等級 × 5」（最多 30）；大額桌 → Lv25、VIP 桌 → Lv30。舊存檔超過的保留
  },

  // ===== 21 點 =====
  blackjack: {
    name: '21 點桌',
    seats: 7,
    roundSec: 15,                // 每局 15 秒（P5 前固定）
    arrivalPerMin: 0.9,          // 基礎來客（× 熱度 × 口碑 × 時段）
    stayMinSec: 240, stayMaxSec: 480,   // 停留 4～8 分鐘
    betBB: 11,                   // 標準每注 = 店規模大盲 × 11（× 下注上限倍率 × 下注習慣 × 隨機 0.5～1.5；企劃 93-13，原 最高大盲 × 5.5）
    openCostLevelBase: 30,       // 開桌費 = 最高盲注 levelBase × 30
    costFactor: 0.15,            // 下注上限升級係數
    swing: 0.8,                  // 波動倍率：店實際拿到 = E + 0.8 × (R − E)（企劃 93-13「偶爾會輸爛」，原 0.15）
    // 每位客人每局的結果（v = 店的輸贏，以這位客人的下注為 1）；莊家優勢 0.75%
    outcomes: [
      { p: 0.045, v: -1.5, label: '黑傑克！', key: 'bj' },
      { p: 0.055, v: -2,   label: '加倍贏',   key: 'dbl' },
      { p: 0.335, v: -1,   label: '',         key: 'win' },
      { p: 0.085, v: 0,    label: '平手',     key: 'push' },
      { p: 0.440, v: 1,    label: '',         key: 'lose' },
      { p: 0.040, v: 2,    label: '',         key: 'dbl-l' },
    ],
    edge: 0.0075,
    sideBet: {                   // 對子邊注：30% 的客人加押主注 0.2 倍；7.4% 中、賠 12 倍；優勢 3.8%
      name: '對子邊注', costLevelBase: 8,
      chance: 0.30, size: 0.2, hitP: 0.074, pays: 12, label: '對子！',
    },
    profEdgeMult: 0.5,           // 數學教授自己那份下注，莊家優勢 ×0.5
    avgBetHabit: 1.08,           // 離線用：平均下注習慣
  },

  // ===== 百家樂 =====
  baccarat: {
    name: '百家樂桌',
    seats: 9,
    roundSec: 20,                // 每局 20 秒（有瞇牌的戲）
    arrivalPerMin: 0.8,
    stayMinSec: 300, stayMaxSec: 660,   // 停留 5～11 分鐘
    betBB: 3.9,                  // 標準每注 = 店規模大盲 × 3.9（陳董 ×8、科技新貴 ×3 會拉高平均；企劃 93-13，原 最高大盲 × 2.2）
    openCostLevelBase: 40,
    costFactor: 0.2,
    swing: 0.8,                  // 波動倍率（企劃 93-13，原 0.25）
    result: { banker: 0.4586, player: 0.4462, tie: 0.0952 },  // 全桌共用一個結果
    pickBanker: 0.55,            // 客人坐下時選莊的機率（整場固定），其餘選閒
    bankerWinPays: 0.95,         // 押莊贏抽 5% 佣金
    tieBet: { chance: 0.10, size: 0.2, pays: 8, label: '和局！' },   // 加押和局
    sideBet: {                   // 莊對：7.47% 中、賠 11 倍；優勢 10.36%
      name: '對子邊注', costLevelBase: 10,
      chance: 0.30, size: 0.2, hitP: 0.0747, pays: 11, label: '莊對！',
    },
    edge: 0.0143,                // 平均（主注＋和局加押）
    avgBetHabit: 1.86,
  },
  edgeWithSide: { blackjack: 0.0098, baccarat: 0.0205 },   // 離線用：有邊注時的平均優勢

  // ===== 客群（第 16 節的客人 id）=====
  // w21 / wBac：來這兩種桌的權重（0＝不來）；betMult：下注習慣
  guests: {
    clerk:    { w21: 15, wBac: 8,  betMult: 1 },
    student:  { w21: 18, wBac: 0,  betMult: 0.6 },
    teacher:  { w21: 0,  wBac: 0,  betMult: 1 },
    driver:   { w21: 8,  wBac: 6,  betMult: 1 },
    owl:      { w21: 0,  wBac: 6,  betMult: 1 },
    mom:      { w21: 10, wBac: 6,  betMult: 0.7 },
    prof:     { w21: 4,  wBac: 0,  betMult: 1 },
    streamer: { w21: 3,  wBac: 0,  betMult: 1 },
    pro:      { w21: 0,  wBac: 0,  betMult: 1 },
    tourist:  { w21: 12, wBac: 10, betMult: 1.5 },
    techie:   { w21: 5,  wBac: 8,  betMult: 3 },
    tycoon:   { w21: 0,  wBac: 3,  betMult: 8 },
  },

  // ===== 離線：D（0～14）→ 平均在座人數（Erlang 損失公式）=====
  casinoFill: {
    7: [0, 1.00, 1.99, 2.93, 3.75, 4.40, 4.89, 5.26, 5.53, 5.75, 5.91, 6.04, 6.14, 6.23, 6.30],
    9: [0, 1.00, 2.00, 2.99, 3.95, 4.81, 5.55, 6.15, 6.61, 6.98, 7.27, 7.49, 7.67, 7.82, 7.94],
  },

  // ===== 提示文字 =====
  hints: {
    open:       '娛樂桌區開放了！客人在 21 點桌和荷官對賭，店當莊家。一局會有輸有贏，但長期一定是店賺。',
    bigWin:     '客人大贏了！這局店賠錢，但贏錢的客人會幫你宣傳，熱度 +1。',
    firstLoss:  '這 10 分鐘娛樂桌小輸了。別擔心，莊家優勢是長期的，局數越多越穩。',
    sideBet:    '客人想押對子！開放對子邊注，店每局多賺一點，偶爾會賠一大筆。',
    tier5:      '你的俱樂部成了全國聯賽指定場地！百家樂桌開放，大門旁多了一塊分店籌備牌。',
    baccarat:   '百家樂全桌看同一手牌，大家一起押莊時起伏特別大。陳董最愛這一桌。',
    longRun21:  '長期來說，客人每下注 100，店平均賺 <b>0.75</b>。',
    longRunBac: '長期來說，客人每下注 100，店平均賺約 <b>1.4</b>（買邊注後約 2）。',
    swingNote:  '有時候一局會賠，局數越多越穩。',
  },
};

// ===== 娛樂桌實作需要、但企劃沒有規定的數字（Stark 自訂，可以調）=====
CONFIG_CASINO.proto = {
  bandH: 96,                  // 娛樂區高度（邏輯像素，美術規範 12-1）
  topWallH: 34,               // 沒做 P5 時，娛樂區上面那面牆的高度
  resultAt: 14 / 32,          // 一局進行到這個比例時翻牌、結算金額（動畫 0～13 下注發牌、14 起結算）
  openCurtainMs: 500,         // 布簾拉開 4 格 × 125ms
  openFlashMs: 600,           // 黃銅光閃一次
  openScrollMs: 220,          // 開張後鏡頭往上捲到娛樂區
  ringMin: 60,                // 輸贏紀錄保留最近 60 分鐘（每分鐘一格）
  barsMin: 10,                // 面板上的長條：最近 10 分鐘
  debugBetLv: [10, 15, 30],   // 除錯用
};
// 企劃 28-3：娛樂桌開啟時，名氣段位 5 的「娛樂桌區（即將開放）」改成「開放百家樂桌」
if (CONFIG_CASINO.enabled) {
  const u = CONFIG_P4.fameTiers[4].unlocks, i = u.indexOf('casinoTeaser');
  if (i >= 0) u[i] = 'baccarat';
}

// ===== P7 俱樂部改名（企劃 Strange，docs/企劃/5_角色擴充與改名.md 第 39 節）=====
// 企劃第 41 節的 CONFIG_CHARS 這次只放「改名」用得到的部分；P9（荷官、新客人）再把其他欄位補進來
const CONFIG_CHARS = {
  rename: {
    staffMaxUnits: 12,                  // 荷官／店員：12 格（中文 2 格、英數 1 格）＝6 個中文字（P9 用）
    clubMaxUnits: 20,                   // 俱樂部名稱：20 格＝10 個中文字
    allowedSymbols: '・-_.\'&!',        // 另外允許：中文、日文假名、英文、數字、空白
    collapseSpaces: true,               // 頭尾空白刪掉、連續空白合併
    clubCooldownMin: 60,                // 俱樂部改名間隔 60 分鐘（第一次、還原預設不算）
    clubDefault: '{owner} 的俱樂部',     // 預設店名，例如「老闆 3721 的俱樂部」
    ownerDefaultPrefix: '老闆 ',        // 老闆暱稱預設＝「老闆 」＋4 位數字（固定不變）
    // 不能冒充官方的字：店名、老闆暱稱、荷官、場務經理、店貓都用這一份（規則見企劃 176-5）。zh、en 都寫小寫
    reserved: {
      zh: ['官方', '客服', '管理員', '管理员', '系統', '系统', '工作人員', '工作人员'],
      en: ['gm', 'admin', 'administrator', 'official', 'support', 'moderator', 'system'],
    },
    othersNeutral: '玩家',              // 別人的名字不合格時改顯示「玩家 1234」（遊戲 ID 後 4 碼；沒有 ID 就只有「玩家」）
    clubHintAtTables: 2,                // 第 2 張桌開了以後，鉛筆閃 3 次＋提示
    leetMap: { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' },
  },
  hints: {
    renameClub:   '幫你的俱樂部取個名字吧！',
    renamed:      '已改名為「{name}」',
    badName:      '這個名字不能用，換一個吧。',
    namesDropped: '有些名字不能用，已經換回原本的名字。可以再取一個新的。',   // 讀存檔時清掉不能用的名字，那次打開提示一次
    badChar:      '不能用表情符號或特殊符號',
    emptyName:    '名字不能空白',
    clubCooldown: '還要 {min} 分鐘才能再改',
  },
};

// ===== P7 排行榜、遊戲 ID、好友、參觀（Stark 自訂，可以調；畫面照 docs/美術規範.md 第 13 節）=====
CONFIG.social = {
  pollSec: 5,                 // 每幾秒檢查一次：要不要拿遊戲 ID、要不要上傳公開資料（只檢查，不一定連線）
  publicUploadSec: 300,       // 公開資料（店名、累計收入、外觀）最多每 5 分鐘上傳一次；改名、剛拿到 ID 時立刻傳
  publicNameDelaySec: 3,      // 改名後幾秒上傳（連續改幾次只傳最後一次）
  idRetrySec: 60,             // 拿遊戲 ID 失敗後，幾秒後再試
  idClaimTries: 8,            // 抽到別人用過的號碼時，最多重抽幾次
  rankTop: 50,                // 排行榜顯示前幾名
  rankCacheMin: 10,           // 排行榜最多每 10 分鐘重新讀一次（按「再試一次」除外）
  friendMax: 50,              // 好友上限（P11c：超過不能再送申請、接受申請；舊關係轉換時超過不刪）
  reqMax: 20,                 // P11c 還沒處理的好友申請最多 20 筆（我送出的、別人送給我的各算）
  reqPollSec: 120,            // P11c 每 2 分鐘看一次有沒有新的好友申請（紅點）、我的申請有沒有被接受
  friendCacheMin: 10,         // 好友清單最多每 10 分鐘重新讀一次（加／移除好友後立刻重讀）
  visitFrameMs: 250,          // 參觀畫面多久換一格（待機動作）
};

// 撲克俱樂部｜P8 壞牌彩池、餐飲（企劃 Strange，2026-12-12，對應 docs/企劃/3_彩池餐飲荷官.md 第 21、22、24、26 節）
// 註：企劃第 26 節 CONFIG_P5 的「荷官角色、其他店員、座椅舒適、改名、事件卡調整」屬於 P9，這次先不放（P9 再補進這個物件）
const CONFIG_P5 = {
  enabled: true,                 // 總開關

  // ===== 壞牌彩池 =====
  bbj: {
    unlockAtTables: 4,           // 擁有第 4 張桌解鎖
    // 觸發門檻：在座 4～9 人時，平均幾手開一次（2,000 萬手模擬，輸家兩張手牌都要用到，只有能玩的牌比到攤牌）
    // 註：遊戲裡「畫面開著」時是真的發牌、比牌型（js/handeval.js），這張表只給離線計算與面板說明用
    rules: {
      AAATT: { name: 'A 葫蘆帶 T 以上', handsPerHit: { 4: 33600, 5: 20000, 6: 13400, 7: 9900, 8: 7800, 9: 6100 }, attractRefBB: 20000 },
      QUADS: { name: '任何四條以上',    handsPerHit: { 4: 400000, 5: 294000, 6: 211000, 7: 141000, 8: 104000, 9: 83000 }, attractRefBB: 150000 },
      QUAD8: { name: '四條 8 以上',     handsPerHit: { 4: 769000, 5: 541000, 6: 435000, 7: 312000, 8: 238000, 9: 194000 }, attractRefBB: 300000 },
    },
    defaultRule: 'AAATT',        // 老闆店裡的規則
    ruleChangeFameLv: 4,         // 名氣段位 4 起可改門檻
    dropOptionsBB: [0, 0.25, 0.5, 1],   // 每手提撥幾個大盲（0＝不辦）
    defaultDropBB: 0.5,
    stayPenaltyPerBB: 0.12,      // 每提撥 1 個大盲，客人停留 −12%（0.5 → −6%）
    attractMax: 0.30,            // 看板吸客最多 +30%
    // 吸客 = 1 + attractMax × min(1, 彩池 ÷ (店內最高大盲 × attractRefBB))
    split: { loser: 0.50, winner: 0.25, table: 0.15, seed: 0.10 },  // 分配比例（可調）
    onHit: {
      heat: 30,                  // 熱度 +30
      arrivalMult: 1.5,          // 全城話題：來客 ×1.5
      buzzMin: 30,               // 持續 30 分鐘
      sightBonus: 5,             // 輸家、贏家圖鑑見過次數 +5
      animSec: 6,
    },
    // 動畫範例牌局（離線開出時沒有真的牌，從這裡挑；牌：點數+花色，s 黑桃 h 紅心 d 方塊 c 梅花，T＝10）
    showcases: [
      { loser: ['Ah','Th'], board: ['Ac','Ad','Ts','6c','6d'], loserHand: 'A 葫蘆帶 T', winner: ['6h','6s'], winnerHand: '四條 6', quads: false },
      { loser: ['As','Ad'], board: ['Ac','Ks','Kd','7c','2h'], loserHand: 'A 葫蘆帶 K', winner: ['Kc','Kh'], winnerHand: '四條 K', quads: false },
      { loser: ['Ac','As'], board: ['Ad','Jh','Js','4c','9d'], loserHand: 'A 葫蘆帶 J', winner: ['Jc','Jd'], winnerHand: '四條 J', quads: false },
      { loser: ['Qs','Qc'], board: ['Qd','Qh','8s','9s','Ts'], loserHand: '四條 Q', winner: ['Js','7s'], winnerHand: '同花順', quads: true },
      { loser: ['8d','8c'], board: ['8s','8h','5d','6d','7d'], loserHand: '四條 8', winner: ['3d','4d'], winnerHand: '同花順', quads: true },
      { loser: ['9s','9h'], board: ['9d','9c','Kh','Qh','Jh'], loserHand: '四條 9', winner: ['Ah','Th'], winnerHand: '皇家同花順', quads: true },
    ],
  },

  // ===== 餐飲 =====
  food: {
    bar: {
      name: '飲料吧台', staff: '小麥',
      unlockLifetime: 150000, unlockFameLv: 3,
      buildCost: 50000,
      costFactor: 1.0,           // 升級費 = 最高盲注的 levelBase × costFactor × 1.15^(等級-1)
      waitPatienceBase: 0.20,    // 等開桌耐心 +20%
      waitPatiencePerLv: 0.01,   // 每級再 +1%
      waitPatienceMax: 0.60,
      menu: [
        { id: 'tea',    name: '招牌紅茶',   priceBB: 0.4, atLv: 1 },
        { id: 'lemon',  name: '檸檬氣泡飲', priceBB: 0.5, atLv: 10 },
        { id: 'cocoa',  name: '熱可可',     priceBB: 0.6, atLv: 25 },
      ],
      ordersPerMin: 0.15,        // 每位客人（打牌中或等開桌）每分鐘點飲料的次數
    },
    kitchen: {
      name: '簡餐廚房', staff: '胖叔',
      unlockLifetime: 50000000,
      buildCost: 20000000,
      costFactor: 1.5,
      menu: [
        { id: 'braised',  name: '滷肉飯',     priceBB: 1.0, atLv: 1 },
        { id: 'sandwich', name: '總匯三明治', priceBB: 1.2, atLv: 10 },
        { id: 'noodle',   name: '牛肉麵',     priceBB: 1.5, atLv: 25 },
      ],
      ordersPerMin: 0.06,        // 只有打牌中的客人點
    },
    lateNight: {
      name: '宵夜菜單',
      unlockKitchenLv: 10, needTimeSlots: true,
      slots: ['晚間', '深夜', '凌晨'],
      menu: [
        { id: 'chicken', name: '鹽酥雞拼盤', priceBB: 1.5, atKitchenLv: 10 },
        { id: 'pot',     name: '鍋燒意麵',   priceBB: 1.8, atKitchenLv: 25 },
      ],
      ordersPerMin: 0.04,
      guestWeightMult: { owl: 1.5, driver: 1.5 },  // 夜貓設計師、計程車司機阿明更常來
    },
    level: {
      max: 40,
      step: 0.15,                // 每級 +15%
      milestones: [10, 25, 40],  // 各再 ×1.5
      milestoneMult: 1.5,
      costGrowth: 1.15,
    },
    servedPerTables: 3,          // 每 3 張桌自動 1 位服務生（只是畫面）
    countOffline: true,          // 離線也算餐飲收入
    giveawayCostRate: 0.4,       // 階段二「早到獎勵」送飲料的成本 = 售價 40%（活動系統才用）
  },

  // ===== 提示文字（P8 用得到的部分）=====
  hints: {
    bar:        '客人口渴了！蓋一座飲料吧台，多一份收入，等開桌的客人也比較有耐心。',
    bbj:        '店裡開始辦壞牌彩池了！每手提撥一點進彩池，有人拿 A 葫蘆帶 T 以上還輸掉，彩池就分給客人。金額越大越吸客。',
    bbjHit:     '壞牌彩池開出！全城都在討論你的店！',
    bbjOffline: '你不在的時候，壞牌彩池開出了！',
    kitchen:    '客人坐久了會餓。蓋一間簡餐廚房，讓胖叔掌廚！',
    lateNight:  '深夜的客人想吃宵夜，宵夜菜單上線！',
  },
};

// ===== P8 實作需要、但企劃沒有規定的數字（Stark 自訂，可以調）=====
CONFIG_P5.proto = {
  annexH: 116,                // 餐飲擴建區高度（邏輯像素，美術規範 11-4：場景 332 → 448）
  annexScrollMs: 400,         // 擴建完成後鏡頭往上捲到餐飲區
  board: { x: 4, y: 2 },      // 牆上 BBJ 看板位置（美術規範 10-2）
  boardEaseSec: 1.0,          // 看板金額「跳動數字」每秒往目標值靠近（越小越快）
  coinFlyFrames: 12,          // 每手一枚小金幣從桌上飛到看板（幾格，一格 125ms）
  histMax: 10,                // 彩池紀錄最多留幾筆
  splitAutoSec: 6,            // 開出畫面 6 秒後自動進分配畫面
  ratioWindowMin: 10,         // 「收入比例 抽水 X%｜餐飲 Y%」看最近幾分鐘
  orderBubbleSec: 2.5,        // 客人頭上「點餐泡泡」顯示幾秒
  itemKeepSec: 90,            // 桌上的杯子、碗留多久（客人點完後）
  debugPool: [100000, 10000000],   // 除錯面板「彩池 +」按鈕
  // 餐飲收入上限（企劃 22-4「不能蓋過抽水」的保險）：每張桌的餐飲收入最多是這張桌抽水的幾倍。
  // 0.33 → 餐飲最多約佔總收入 25%。只有設施等級遠高於牌桌等級時才會碰到
  foodCapOfRake: 0.33,
};

// =====================================================================
// P9 荷官角色、人力市場、座椅舒適、場務經理、8 位新客人、改名（企劃 3 第 23～26 節、企劃 5 第 36～41 節、企劃 4 第 31-3／31-4 節）
// 企劃第 26 節 CONFIG_P5 的荷官部分、第 41 節 CONFIG_CHARS 的角色部分，原樣補進原本的物件
// =====================================================================
Object.assign(CONFIG_P5, {
  // ===== 座椅舒適（取代「桌邊服務」）=====
  seat: {
    name: '座椅舒適',
    stayBonusPerLv: 0.10,        // 每級停留 +10%（不再加耐心）
    unlockAtTableLevel: 15,      // 任一桌牌桌等級 15 時出現
    // 等級上限、費用照 CONFIG.upgrades.service
  },

  // ===== 荷官角色（取代「荷官熟練度」）=====
  dealers: {
    starter: 'd_rain',           // 1 號桌起始荷官：小雨
    maxLvByStar: { 1: 6, 2: 8, 3: 10 },
    // 荷官升級價（企劃 19）：只看星級和目前等級，和在哪張桌無關。第 n 個數字＝Lv(n−1) → Lv n
    // 每個星級的數字個數要等於 maxLvByStar；以後加 4★、5★ 就加一列
    upCostByStar: {
      1: [500, 3000, 20000, 160000, 1600000, 16000000],
      2: [60000, 240000, 1000000, 4000000, 16000000, 80000000, 400000000, 2400000000],
      3: [400000, 1600000, 6000000, 24000000, 100000000, 500000000, 2400000000, 12000000000, 60000000000, 240000000000],
    },
    // 每級發牌時間 ×0.92 照 CONFIG.upgrades.dealer；升級價看 upCostByStar
    tempDealerHandSec: 12,       // 代班荷官：每手固定 12 秒、不能升級
    market: {
      unlockAtTables: 2,
      slots: 3,
      refreshHours: 4,           // 每 4 小時免費換一批
      refillAfterHireHours: 1,   // 招募後 1 小時補一位
      starChance: { 1: 0.70, 2: 0.25, 3: 0.05 },
      starFameLv: { 1: 1, 2: 2, 3: 3 },   // 幾段開放該星等
      hireCostM: { 1: 20, 2: 60, 3: 200 },   // 招募價格＝U 的倍數（應徵者產生時存好，換一批才重算）
      rosterExtra: 2,            // 荷官人數上限 = 桌數 + 2
    },
    specialties: {
      fast:   { name: '快手', desc: '發牌再快一點',         handTimeMult: { 1: 0.95, 2: 0.90, 3: 0.85 } },
      lucky:  { name: '招財', desc: '這桌比較容易來大戶',   whaleMult: { 1: 1.3, 2: 1.6, 3: 2.0 } },
      fortune:{ name: '好運', desc: '這桌比較容易出大底池', bigPotMult: { 1: 1.2, 2: 1.4, 3: 1.6 } },
      kind:   { name: '親切', desc: '客人比較快變熟面孔',   extraSight: { 1: 1, 2: 1, 3: 2 } },
      steady: { name: '穩重', desc: '不出包',               noMisdeal: true, negHalfFromStar: 2 },
    },
    roster: [
      { id: 'd_rain',  name: '小雨',   star: 1, sp: 'steady',  look: '綁低馬尾、戴圓框眼鏡的年輕女生', per: '認真到有點緊張的新人，每手都數兩次' },
      { id: 'd_kai',   name: '阿凱',   star: 1, sp: 'fast',    look: '短刺蝟頭男生，袖子捲到手肘', per: '急性子，發牌像在趕公車' },
      { id: 'd_jia',   name: '佳佳',   star: 1, sp: 'fortune', look: '齊瀏海短髮女生，手腕綁紅繩', per: '相信幸運物，手腕綁紅繩' },
      { id: 'd_bear',  name: '大熊',   star: 1, sp: 'steady',  look: '高壯光頭大叔，笑容和善', per: '高大溫和，吵架的客人看到他就安靜' },
      { id: 'd_fang',  name: '芳芳',   star: 1, sp: 'kind',    look: '短捲髮、笑起來有酒窩的女生', per: '記得每位客人喜歡喝什麼' },
      { id: 'd_cheng', name: '阿誠',   star: 2, sp: 'fast',    look: '油頭、細框眼鏡、手指修長的男生', per: '前職業比賽荷官，手法俐落' },
      { id: 'd_wen',   name: '雯姐',   star: 2, sp: 'kind',    look: '盤髮、珍珠耳環的成熟女性', per: '資深大姐，客人都叫她雯姐' },
      { id: 'd_hei',   name: '小黑',   star: 2, sp: 'lucky',   look: '皮膚黝黑、金色袖扣的年輕男生', per: '帥氣健談，大戶都指名他' },
      { id: 'd_hao',   name: '阿豪',   star: 2, sp: 'fortune', look: '平頭、一邊耳釘的男生', per: '嘴上常說「這手會很精彩」' },
      { id: 'd_chou',  name: '周師傅', star: 3, sp: 'fast',    look: '白髮梳得整齊、背心燙得筆挺的老先生', per: '發了三十年牌的老師傅，從不出錯' },
      { id: 'd_lily',  name: '莉莉',   star: 3, sp: 'lucky',   look: '長捲髮、紅領結換成紅緞帶的女生', per: '明星荷官，很多人為了她來' },
      { id: 'd_rui',   name: '芮芮',   star: 3, sp: 'fortune', look: '雙丸子頭、戴星星髮夾的女生', per: '她發牌的桌好像特別常出大牌' },
    ],
  },

  // ===== 其他店員 =====
  staff: {
    manager: {
      name: '蘇經理', unlockFameLv: 4, hireCostM: 300,   /* U 的倍數 */
      look: '短髮、深藍套裝、胸前別名牌、拿平板的女性',
      // 事件卡（信封）經理代選的選項（卡片 id → 選項序號，從 0 起算）。企劃 15 第 116-1 節改了 #1、#5、#7、#8、#9；#19～#21 在下面合併
      autoPick: { 1: 2, 2: 0, 3: 0, 4: 1, 5: 0, 6: 0, 7: 0, 8: 0, 9: 1, 10: 0, 11: 0, 12: 0, 13: 0, 14: 0, 15: 0, 16: 0, 17: 0, 18: 0 },
      // 上面那個選項要花的錢超過「當時現金的一成」（或錢不夠）→ 改選這個免費選項（沒列的卡，建議選項本來就免費）
      autoPickFree: { 1: 1, 2: 1, 4: 1, 5: 1, 6: 1, 8: 1, 10: 1, 12: 1, 13: 1, 14: 1, 16: 1 },
      maxCostOfCash: 0.10,              // 經理一次最多花當時現金的 10%
      waitSec: { wait: 60, now: 3 },    // 兩種模式：信封出現幾秒後經理處理（「先等我 1 分鐘」／「馬上處理」）
      defaultMode: 'wait',
      // ---- 離線信封（企劃 15 第 114-2、115 節）----
      offline: {
        minAwaySec: 1800,                           // 離開 30 分鐘以上才有
        firstMinSec: 600, firstMaxSec: 1800,        // 第 1 封：離開後 10～30 分鐘之間隨機
        intervalMinSec: 3600, intervalMaxSec: 6000, // 之後每 60～100 分鐘一封
        maxPerAway: 6,                              // 一次離開最多 6 封
        maxPer24h: 12,                              // 往前推 24 小時最多 12 封（只算離線信封）
        // 離線可以抽的卡：pay／gain＝花費／收入（U 的倍數），heat＝熱度，sight＝那位客人的圖鑑次數。選項一律用 autoPick
        settle: {
          1: { pay: 2, gain: 3, heat: 2 }, 2: { pay: 1, heat: 3, sight: 3 }, 3: { heat: 2 }, 5: { pay: 5, heat: 12 }, 6: { pay: 2, heat: 5, sight: 5 },
          7: { heat: 15 }, 8: { pay: 3, gain: 6 }, 11: { heat: 8 }, 12: { pay: 4, gain: 16 }, 13: { pay: 2 }, 15: { gain: 4 }, 16: { pay: 2 },
          17: { gain: 4, heat: 5 }, 18: { heat: 4 },
        },
      },
      // 處理紀錄：最多 30 筆、最久 7 天；離開 30 分鐘以上回來才跳視窗；清單超過 5 筆就捲動
      log: { max: 30, days: 7, popupMinAwaySec: 1800, rowsBeforeScroll: 5 },
      text: {
        hiredDesc: '信封來了幫你處理，你離開遊戲時也會。花錢不超過現金的一成。自己選才有好口碑（牌桌收入 +10%；高額桌、天字號、彩池、餐飲不算）。',
        hireDesc: '幫你處理右上角的信封，你離開遊戲時也會處理（一次最多 6 封），回來給你看紀錄。自己選才有好口碑（牌桌收入 +10%；高額桌、天字號、彩池、餐飲不算）。',
        lockedDesc: '幫你處理右上角的信封，離開遊戲時也會',
        modeTitle: '信封來的時候',
        modes: { wait: '先等我 1 分鐘', now: '馬上處理' },
        modeToast: { wait: '好，信封來了我先等您 1 分鐘。', now: '好，信封來了我馬上處理。' },
        logBtn: '處理紀錄',
        title: '{name}的處理紀錄',
        note: '{name}處理了「{title}」：{opt}',
        empty: '最近沒有信封，店裡很平靜。',
        ok: '辛苦了！', okEmpty: '知道了',
        sayAll: '最近 7 天我處理的信封都在這裡，您慢慢看。',
        sayEmpty: '信封來了我會先幫您看著。',
        // 經理說的一句話（照順序，第一個符合的）
        say: { 7: '老闆，小葵來拍過影片，今天好多人說是看影片來的！', 12: '老 K 的教學夜很熱鬧，店裡多了不少新面孔。',
          many: '老闆您回來了！今天事情不少，我都處理好了。', few: '您不在的時候來了幾封信，我先幫您決定了。', one: '只有一件小事，已經處理好了。' },
        boost: '客人變多，約多賺', boostSub: '已算在離線收益裡',
        noEffect: '沒有影響', someGuest: '一位客人', someTable: '一張桌',
      },
    },
    bartender: { name: '小麥', look: '戴毛帽、圍黑圍裙、搖雪克杯的年輕男生' },
    chef:      { name: '胖叔', look: '圓滾滾、白色廚師帽、拿大湯勺的大叔' },
  },

  // ===== 改名（P5 開啟時取代舊文字）=====
  rename: {
    service: '座椅舒適',
    tempDealer: '代班荷官',
    tableStats: ['座位', '抽水 / 分鐘', '每手秒數'],
  },

  // ===== 事件卡調整 =====
  eventOverrides: {
    9:  { optionA: { label: '請他來面試', effects: [ { t:'marketCandidate', star:2, hours:24 } ] } }, // 新荷官來應徵 → 人力市場多一位 2★
    3:  { excludeSteadyDealer: true },   // 荷官發錯牌：穩重荷官的桌不會抽到
  },
});
Object.assign(CONFIG_P5.hints, {
  dealerLv:   '荷官{name}越熟練，發牌越快。點{pron}升級。',
  market:     '2 號桌先請代班荷官頂著。去人力市場招募一位正式荷官吧！',
  seat:       '換上舒服的座椅，客人打牌時會多坐一會。',
  manager:    '蘇經理想加入！右上角的信封她會幫你處理，你不在店裡時也一樣。',
});

// ---- 企劃第 41 節 CONFIG_CHARS 的角色部分 ----
Object.assign(CONFIG_CHARS, {
  enabled: true,
  newGuests: [
    { id:'auntie', name:'市場阿桃姨',     rarity:'common',   fameLv:2, weight:8,   female:true,
      slotMult:{ '早上':2, '午後':2 }, mods:{ buyIn:0.8 },
      group:{ chance1:0.60, chance2:0.20 } },              // 60% 帶 1 位、20% 帶 2 位朋友（普通客人）
    { id:'ol',     name:'上班族小琪',     rarity:'common',   fameLv:2, weight:10,  female:true,
      slotMult:{ '晚間':2 }, mods:{},
      partner:{ with:'clerk', stayMult:1.3 } },            // 和小陳同桌：兩人剩餘停留各 ×1.3（每次來一次）
    { id:'nurse',  name:'夜班護理師小婷', rarity:'common',   fameLv:2, weight:6,   female:true,
      slotMult:{ '凌晨':3, '早上':2, '_other':0.5 }, mods:{ patience:1.5, stay:1.2 } },
    { id:'boss',   name:'建設公司王總',   rarity:'rare',     fameLv:3, weight:2,
      slotMult:{ '晚間':2 }, whale:true, minTier:2, mods:{ potBonus:0.40, stay:1.5 },
      treat:{ heat:3, buyDrinksForAll:true, cooldownSec:600 } },   // 他桌出大底池／皇家同花順時請客
    { id:'heir',   name:'富二代 Kevin',   rarity:'uncommon', fameLv:3, weight:3,
      slotMult:{ '深夜':1.5 }, mods:{ buyIn:3, stay:0.5, potBonus:0.20, bigPotChance:1.5, heatOnArrive:1 } },
    { id:'shark',  name:'職業牌手 Ace',   rarity:'uncommon', fameLv:3, weight:3,
      slotMult:{ '深夜':1.5 }, mods:{},
      shark:{ tableRakeMult:1.15, othersStayMult:0.8,      // 同桌非大戶停留 ×0.8
              rival:'pro', rivalBigPotMult:2 } },          // 和老 K 同桌：大底池 ×2，且取消 othersStayMult
    { id:'madam',  name:'珠寶店老闆娘 Vivi', rarity:'rare',  fameLv:4, weight:1.5, female:true,
      slotMult:{ '晚間':2, '深夜':1.5 }, whale:true, minTier:3, mods:{ potBonus:0.25, stay:1.2 },
      group:{ chance1:1.0, chance2:0, sharePatience:true },   // 一定帶 1 位閨蜜，一起等、一起走
      drinkChanceMult:2, noFoodTableStay:1.1 },               // P5 後她那桌點飲料 ×2；P5 前改成那桌停留 ×1.1
    { id:'spade',  name:'黑桃夫人',       rarity:'legend',   fameLv:5, weight:0,   female:true,
      slotMult:{}, mods:{} },   // P13e：底池 +100%、大底池 ×3 取消（改坐高額桌、那桌下注 ×2，見 CONFIG_LEFT.suits.spade）
  ],
  collectNeedLegend: 1,
  legend: {
    id: 'spade', needFameLv: 5, needCollected: 15, needTimeSlots: true,
    rollAtGameHour: 23, chance: 0.15, maxPerDay: 1, stayGameHours: 4,
    toTopTable: true, leaveCoinsM: 30 /* U 的倍數 */, offline: false,
  },
  codexReward: {
    set16Rake: 0.01,                    // 「老主顧滿堂」
    set20Rake: 0.01,                    // 「傳說見證人」＋金框名人牆＋招牌黑桃 A
    titles: { 6:'熟面孔', 12:'閱人無數', 16:'老主顧滿堂', 20:'傳說見證人' },
  },
  casinoGuests: {
    auntie: { w21: 0, wBac: 4, betMult: 0.8 },
    ol:     { w21: 8, wBac: 4, betMult: 1 },
    nurse:  { w21: 4, wBac: 0, betMult: 1 },
    boss:   { w21: 0, wBac: 4, betMult: 5 },
    heir:   { w21: 6, wBac: 4, betMult: 2.5 },
    shark:  { w21: 0, wBac: 0, betMult: 1 },
    madam:  { w21: 2, wBac: 3, betMult: 4 },
    spade:  { w21: 0, wBac: 0, betMult: 1 },
  },
  events: [
    { id: 20, title: '鯊魚上桌', weight: 10, cooldownH: 6, safe: false,
      cond: { guestSeated: 'shark', tableSeatedMin: 5 },
      text: '{table} 的客人小聲抱怨：「Ace 太會打了，我們快輸光了。」',
      options: [
        { label: '請 Ace 換到最高的桌', effects: [ { t:'moveGuest', guest:'shark', to:'highest', patienceSec:600 } ] },
        { label: '送全桌一杯飲料', effects: [ { t:'coins', m:-2 }, { t:'buff', kind:'stay', mult:1.25, min:30, scope:'table' } ] },
        { label: '讓他繼續', isDefault: true, effects: [] },
      ] },
    { id: 21, title: '王總包桌', weight: 8, cooldownH: 24, safe: false,
      cond: { collected: 'boss', fameLvMin: 3, hasTierMin: 2 },
      text: '王總打電話來：「今晚想包一桌請生意上的朋友，最好的那桌留給我！」',
      options: [
        { label: '答應', effects: [ { t:'clearSeats', to:'highest' }, { t:'heat', v:-3 },
            { t:'spawn', guest:'boss', n:1, to:'highest' }, { t:'spawn', guest:'_common', n:5, to:'highest' },
            { t:'buff', kind:'rake', mult:1.5, min:60, scope:'table', pick:'highestTier' } ] },
        { label: '請他改天再來', isDefault: true, effects: [] },
      ] },
  ],
  managerAutoPick: { 20: 0, 21: 1 },
  dealerGender: {
    d_rain:'f', d_kai:'m', d_jia:'f', d_bear:'m', d_fang:'f', d_cheng:'m', d_wen:'f', d_hei:'m',
    d_hao:'m', d_chou:'m', d_lily:'f', d_rui:'f',
  },
  newDealers: [
    { id:'d_nini', name:'妮妮', g:'f', star:1, sp:'lucky',  look:'高馬尾、大耳環、元氣笑臉的年輕女生', per:'嘴甜愛笑，常客都喜歡找她聊天' },
    { id:'d_leo',  name:'Leo',  g:'m', star:1, sp:'kind',   look:'微捲棕髮、高個子、笑出虎牙', per:'混血大男孩，中英文切換自如' },
    { id:'d_an',   name:'安安', g:'f', star:2, sp:'steady', look:'俐落短髮（耳下）、細框眼鏡、站得筆直', per:'冷靜沉著，從來沒看過她慌張' },
    { id:'d_tsai', name:'蔡哥', g:'m', star:3, sp:'kind',   look:'灰白平頭、粗眉毛、笑起來眼角很多細紋', per:'老店出身的資深荷官，認得每一位熟客' },
    // ---- 第二批荷官 15 位（企劃 13 第 99 節；造型照美術規範 20-5，畫法在 js/pixel.js 的 DEALER_LOOKS）----
    { id:'d_wei',  name:'阿偉', g:'m', star:1, sp:'fast',    look:'側分短髮、臉頰貼 OK 繃的大男孩', per:'前籃球校隊，發牌跟快攻一樣快' },
    { id:'d_jin',  name:'金金', g:'f', star:1, sp:'lucky',   look:'棕色長直髮、戴金色髮箍', per:'名字有兩個「金」，客人說坐她那桌會發財' },
    { id:'d_feng', name:'阿峰', g:'m', star:1, sp:'fortune', look:'染金棕短髮、滿臉雀斑', per:'樂天派，每手都說「下一手會更好」' },
    { id:'d_tang', name:'糖糖', g:'f', star:1, sp:'kind',    look:'深棕雙馬尾綁紅髮圈、甜甜笑臉', per:'笑起來很甜，第一次來的客人看到她就不緊張' },
    { id:'d_tu',   name:'阿土', g:'m', star:1, sp:'steady',  look:'香菇頭、濃眉、憨厚的鄉下青年', per:'老實寡言，一張牌都不會發錯' },
    { id:'d_rou',  name:'小柔', g:'f', star:1, sp:'kind',    look:'側邊辮子、耳邊別一朵粉色小花', per:'說話輕聲細語，輸錢的客人也被她安慰得心情很好' },
    { id:'d_bin',  name:'阿彬', g:'m', star:2, sp:'fast',    look:'深棕油頭、八字鬍的帥大叔', per:'手指像彈鋼琴，洗牌聲特別好聽' },
    { id:'d_mia',  name:'Mia',  g:'f', star:2, sp:'lucky',   look:'酒紅大波浪、金色小耳環', per:'前空服員，大戶都說聽她講話很舒服' },
    { id:'d_quan', name:'阿全', g:'m', star:2, sp:'fortune', look:'黑色短捲髮、領口露出金項鍊', per:'戴著阿嬤給的幸運金項鍊，說它帶過好幾次大牌' },
    { id:'d_xuan', name:'小萱', g:'f', star:2, sp:'kind',    look:'黑色包頭、瞇瞇眼笑', per:'記性很好，熟客喝什麼、生日哪天她都記得' },
    { id:'d_wu',   name:'老吳', g:'m', star:2, sp:'steady',  look:'地中海禿頭、灰色兩鬢、眼鏡', per:'當過二十年銀行出納，數籌碼從沒數錯' },
    { id:'d_bai',  name:'白姐', g:'f', star:3, sp:'steady',  look:'銀白長髮、冷豔半瞇眼、紅唇', per:'大場子退下來的資深荷官，眼神一掃全桌就安靜' },
    { id:'d_long', name:'阿龍', g:'m', star:3, sp:'fast',    look:'綁小馬尾、劍眉、表情認真', per:'洗牌像變魔術，常有人看他洗牌看到忘記下注' },
    { id:'d_coco', name:'Coco', g:'f', star:3, sp:'lucky',   look:'金色鮑伯頭、紅唇、美人痣', per:'夜上海風格的明星荷官，指名她要排隊' },
    { id:'d_ma',   name:'馬叔', g:'m', star:3, sp:'fortune', look:'灰白短髮、整圈落腮鬍', per:'人稱「大牌磁鐵」，他坐鎮的桌三不五時就有人拿到同花順' },
  ],
  marketFallbackLowerStar: true,
  marketFallbackUpperStar: true,   // 往低一星也沒人時，再往高一星找（只找已開放的星等；企劃 99-3）
  tempDealerGenderByTable: true,
  waiterAlternateGender: true,
  pronoun: { f: '她', m: '他' },
});
CONFIG_CHARS.rename.uniqueAmongStaff = true;
Object.assign(CONFIG_CHARS.hints, {
  dupName:      '店裡已經有人叫這個名字了',
  noCandidate:  '目前沒有應徵者',
  bossTreat:    '王總請客！',
  rivalFirst:   '老 K 和 Ace 同桌了！大家都圍過來看這場宿敵對決。',
  legendArrive: '一位神秘女士走進店裡……',
  legendLeave:  '黑桃夫人留下一張黑桃 A',
  dealerLv:     '荷官{name}越熟練，發牌越快。點{pron}升級。',
  // P9 修正 2：宿敵對決、黑桃夫人改成橫幅大提示（沿用大底池的大字樣式）；大字＝標題、下面小條＝上面那句說明
  rivalTitle:   '宿敵對決！',
  legendInTitle:  '黑桃夫人駕到',
  legendOutTitle: '黑桃夫人離席',
});
// 橫幅大提示：顯示幾秒、兩則之間空幾秒（同時好幾則就排隊，一則一則出）
CONFIG_CHARS.banner = { showSec: 3.2, gapSec: 0.4 };

// ---- 企劃 4 第 31-3、31-4 節：娛樂桌荷官、事件卡 #19 ----
Object.assign(CONFIG_CASINO, {
  dealer: {
    countInRoster: true,         // 「荷官上限 = 桌數 + 2」的桌數包含娛樂桌
  },
  eventCard: {
    id: 19, title: '客人想加注', weight: 10, cooldownH: 8, safe: false,
    cond: { bigBettorAtCasino: true },   // 科技新貴或陳董（P9 起也含王總、Vivi）坐在娛樂桌
    text: '{guest} 說今晚手氣很好，想請 {table} 把下注上限提高一倍。',
    options: [
      { label: '今晚破例', effects: [ { t:'buff', kind:'bet', mult:2, min:30, scope:'table' } ] },
      { label: '照店裡規定', isDefault: true, effects: [] },
    ],
    managerPick: 1,
  },
});

// ===== P9 實作需要、但企劃沒有規定的數字與文字（Stark 自訂，可以調）=====
CONFIG_P5.proto9 = {
  bigBettors: ['techie', 'tycoon', 'boss', 'madam'],   // 事件 #19、娛樂桌招財荷官看的「大戶」
  sharkHintSec: 4,            // 搭檔小對話泡泡顯示幾秒
  partnerLine: '今天主管又……',
  legendAuraSec: 1,           // 黑桃夫人進門時門口黑色光暈
  tempLookM: { hair: 'short', h: '#8A8A92', s: '#D8C4B0' },   // 代班荷官（單數桌男）
  tempLookF: { hair: 'bun', h: '#8A8A92', s: '#D8C4B0' },     // 代班荷官（雙數桌女）
};

// ---- 把 P9 的新內容接到原本的設定上（不用改動上面 P4／P6 的表）----
(function mergeP9() {
  if (!CONFIG_CHARS.enabled) return;
  const G = CONFIG_P4.guests;
  CONFIG_CHARS.newGuests.forEach(ty => { if (!G.types.some(x => x.id === ty.id)) G.types.push(ty); });
  G.collectNeed.legend = CONFIG_CHARS.collectNeedLegend;
  Object.assign(CONFIG_CASINO.guests, CONFIG_CHARS.casinoGuests);
  // 名冊：12 位加性別，再接 4 位新荷官（男女各 8）
  const R = CONFIG_P5.dealers.roster;
  R.forEach(d => { d.g = CONFIG_CHARS.dealerGender[d.id] || 'm'; });
  CONFIG_CHARS.newDealers.forEach(d => { if (!R.some(x => x.id === d.id)) R.push(d); });
  // 事件卡 #19～#21
  const cards = CONFIG_P4.events.cards;
  [CONFIG_CASINO.eventCard].concat(CONFIG_CHARS.events).forEach(c => { if (!cards.some(x => x.id === c.id)) cards.push(c); });
  Object.assign(CONFIG_P4.cardKinds, { 19: '客人狀況', 20: '客人狀況', 21: '客人狀況' });
  Object.assign(CONFIG_P4.resultText, {
    '9-0': '面試約好了，人力市場多了一位 2★ 候選人（24 小時內有效）。',
    '19-0': '今晚破例！{table}的下注上限提高一倍。', '19-1': '{guest}笑著說：「規定就是規定。」',
    '20-0': 'Ace 換到最高的那桌，原本那桌鬆了一口氣。', '20-1': '飲料送上桌，客人願意多坐一會。', '20-2': 'Ace 繼續贏，其他客人苦笑。',
    '21-0': '王總帶著朋友包下最好的那桌！', '21-1': '王總說：「好，下次再約！」',
  });
  // 新荷官來應徵（#9）：改成人力市場多一位 2★ 候選人
  const c9 = cards.find(c => c.id === 9), o9 = CONFIG_P5.eventOverrides[9];
  if (c9 && o9) { c9.options[0] = Object.assign({}, c9.options[0], o9.optionA); c9.text = '一位手腳俐落的荷官想來應徵。'; }
  // 場務經理的建議選項：#19 選 B、#20 選 A、#21 選 B
  Object.assign(CONFIG_P5.staff.manager.autoPick, { 19: CONFIG_CASINO.eventCard.managerPick }, CONFIG_CHARS.managerAutoPick);
})();

// ===== 企劃 17（第 133～145 節）事件卡擴充：32 張新卡（#22～#53，含 3 組連續事件）＋抽卡新規則 =====
// 規則照第 135 節；卡片內容照第 142 節原文。合併在 mergeP9 之後（P4.cardOf、讀檔檢查、除錯選單都讀 CONFIG_P4.events.cards）
Object.assign(CONFIG_P4.events, {
  enabledBatch: 2,                 // 只放 batch ≤ 這個數的新卡（第 1 批 19 張、第 2 批 13 張；這次兩批一起上）
  minCooldownH: 44,                // 同一張至少隔幾小時（卡片 cooldownH 更長就用長的）
  relaxCooldownH: 20,              // 沒卡可抽時放寬到：max(20, 卡片 cooldownH)；再沒有才忽略冷卻（最近 5 張不重複仍然有效）
  neverSeenMult: 2,                // 沒看過的卡權重 ×2
  seenDecay: [ { h:24, m:0.15 }, { h:48, m:0.4 }, { h:72, m:0.7 } ],   // 上次看到在 h 小時內 → ×m（取第一個符合的）
  catLast: 2, catMult: 0.3,        // 最近 2 張的分類 ×0.3
  chain: { maxWaiting: 1 },        // 同時最多一組連續事件在等
  legacyMaxId: 21,                 // 舊存檔沒有 seen 時，#1～#21 當作「很久以前看過」（不給 ×2）
  eventBuffClamp: [0.6, 1.5],      // 事件卡來源的同一種「全店」加成相乘後夾在 ×0.6～×1.5（不影響方針、花色人物）（企劃 143-5）
  moreExtraSec: 1.5,               // 結果頁有「這件事還有後續……」時多停幾秒再關
  text: { prev: '前情', more: '這件事還有後續……', rollWin: '有機會', rollLose: '也可能', rollNone: '沒事', dealer: '荷官' },
  // 好口碑（企劃 20 第 177 節；js/repute.js）：信封出現的時段決定店裡最需要什麼，玩家親自選對 → 一段時間收入 ×1.10
  repute: {
    mult: 1.10,                    // 撲克桌抽水、娛樂桌收入的倍率（永遠只有這個數，不會疊）
    bestHours: 6, okHours: 3,      // 選到最需要的那類、選到別類 → 好口碑加幾小時（沒類別的選項、沒理、經理代選＝0）
    maxHours: 12,                  // 最多存幾小時
    need: { 早上: 'pop', 午後: 'biz', 傍晚: 'pop', 晚間: 'care', 深夜: 'care', 凌晨: 'biz' },          // pop 拉人氣、care 顧客人、biz 顧生意
    fallback: { pop: ['pop', 'care', 'biz'], care: ['care', 'pop', 'biz'], biz: ['biz', 'care', 'pop'] },   // 卡上沒有最需要的那類時，依序往後找
    tagUntilFameLv: 2,             // 名氣段位到這級為止，選項旁直接標類別（教學）
    tagFirstN: 5,                  // 段位更高的人：親自打開的前幾封也標（記在 seenHints），之後自己判斷
    showExtraSec: 1,               // 結果頁有好口碑那行時多停幾秒
    text: {
      kinds: { pop: '拉人氣', care: '顧客人', biz: '顧生意' },
      now: '現在是{slot}，', then: '信封來時是{slot}，', most: '，最需要{need}',
      why: { 早上: '店裡冷清', 傍晚: '店裡冷清', 晚間: '店裡最忙', 深夜: '店裡最忙', 午後: '客人穩定', 凌晨: '客人穩定' },
      intro: '選對了，牌桌收入多一成，離開也算！',   // 第一次打開時多這一行（只出現一次）
      best: '選得好！好口碑 +{h} 小時（牌桌收入 +{p}%，離開也算）', bestFull: '選得好！好口碑加滿 {h} 小時（牌桌收入 +{p}%，離開也算）',
      ok: '也不錯。好口碑 +{h} 小時', okFull: '也不錯。好口碑加滿 {h} 小時',
      status: '好口碑 +{p}%・剩 {left}', offline: '好口碑多賺',
      foot: '（沒有好口碑）',      // 接在「店員會照 ★ 預設處理」後面
    },
  },
});
// 舊卡分類（第 135 節第 6 條：最近 2 張的分類權重 ×0.3）
CONFIG_P4.cardCats = { 1:'regular', 2:'walker', 3:'staff', 4:'equip', 5:'street', 6:'regular', 7:'regular', 8:'food', 9:'staff', 10:'equip', 11:'street',
  12:'regular', 13:'regular', 14:'walker', 15:'regular', 16:'weather', 17:'regular', 18:'street', 19:'casino', 20:'regular', 21:'regular' };
// 舊卡 B 選項（第 138-2 節）：原本「不用了」改成小好處；仍是免費、仍是 ★ 預設，經理仍選 A
CONFIG_P4.eventOptionB = {
  5:  { label:'把門口租給攤販一天', effects:[ { t:'coins', m:4 } ], result:'攤販擺起來了，租金先收到手。' },
  7:  { label:'請她只拍招牌和門口', effects:[ { t:'heat', v:6 } ], result:'小葵拍了招牌，觀眾問這是哪裡。' },
  8:  { label:'請大家自己點餐',     effects:[ { t:'coins', m:2 } ], result:'點餐的人變多了，廚房忙起來。' },
  11: { label:'趁人少讓荷官練練手', effects:[ { t:'buff', kind:'handTime', mult:0.95, min:45, scope:'all' } ], result:'荷官們越發越順，客人都說今天打得快。' },
  12: { label:'請老 K 坐鎮最好的桌', effects:[ { t:'buff', kind:'rake', mult:1.15, min:60, scope:'table', pick:'highestTier' } ], result:'老 K 坐鎮，那桌越打越精彩。' },
};
// 舊卡新說法（第 142-2 節）：原本的內文保留，每張多 2 種
CONFIG_P4.eventTexts = {
  2:['全桌都以為 {guest} 要輸了，翻牌一看，大家同時站了起來。', '{guest} 抱著一大堆籌碼，小聲問：『我剛剛是怎麼贏的？』'],
  3:['{table} 的荷官發牌發太快，有一張牌飛到地上翻開了。', '『等一下，我怎麼有三張牌？』{table} 的客人舉起手。'],
  5:['今天外面特別熱鬧，路口擺了好幾排攤位，還有人在表演。', '隔壁街封起來辦市集，走過去的人比平常多三倍。'],
  7:['小葵舉著手機在門口：『老闆，拍一段三分鐘的就好！』', '小葵說她的觀眾一直敲碗，想看你的店長什麼樣子。'],
  8:['一陣很響的肚子叫聲，全桌都停下來找是誰。', '有客人盯著隔壁桌的餅乾，忘了輪到自己下注。'],
  11:['手機裡的牌友群組安靜一整天了，要不要說句話？', '今晚座位有點空，荷官們開始互相練洗牌。'],
  12:['老 K 帶了一疊自己手寫的講義來，說想教教新手。', '幾個大學生圍著老 K 問問題，老 K 看了看你：『開一堂課？』'],
  13:['『你剛剛明明說要蓋牌！』{table} 的兩位客人站了起來。', '{table} 為了誰先下注吵起來，籌碼都拍倒了。'],
  14:['一位導遊舉著小旗子探頭：『我們有一點時間，可以進來看看嗎？』', '門口擠了一排人在拍你的招牌，導遊問能不能進來玩一局。'],
  16:['雨下得好大，門口的地墊已經可以養魚了。', '客人進門時全身都濕了，一邊甩水一邊找座位。'],
  17:['牌友們把名單都寫好了，就差你點頭。', '『贏的人請全桌喝飲料！』幾位常客想辦一場小比賽。'],
  18:['打烊時在桌上發現一張紙條：『今天是我這個月最開心的一晚。』', '有位客人留下一張手畫的卡片，畫的是你的店門口。'],
};
// 32 張新卡（第 142-3 節原文）。effects 新增兩種：
//   { t:'roll', p, win:[…], lose:[…] }＝擲一次，中了做 win、沒中做 lose（結果文字 -ok＝中、-no＝沒中）；花費另外寫成 coins 負數
//   { t:'later', cards:[[卡號, 機率]], hours:[3,6] }＝排一張連續事件的後續（3～6 小時後，下次上線時的下一封）
// 條件新增：dealerSeated、collectedAll、built、npcSeated、casinoSeated、xpOpen、suitSeen、raidedWithinH、noPendingChain（js/p4.js condCtx）
CONFIG_P4.eventsMore = [
  { id:22, batch:1, title:'荷官的生日', kind:'店員的事', cat:'staff', art:'A1', weight:6, cooldownH:96, safe:true, cond:{ minFameLv:3, dealerSeated:true },
    text:'{table} 的 {dealer} 今天生日，同事偷偷訂了蛋糕，只有壽星本人還不知道。',
    texts:['休息室的冰箱多了一盒蛋糕，上面寫著 {dealer} 的名字。大家都在等你點頭。'],
    options:[
      { label:'全店一起唱生日歌', effects:[{ t:'noRake', hands:10 }, { t:'heat', v:6 }] },
      { label:'送一份禮物', effects:[{ t:'coins', m:-2 }, { t:'buff', kind:'handTime', mult:0.85, min:120, scope:'table' }] },
      { label:'打烊後再切蛋糕', isDefault:true, effects:[{ t:'heat', v:1 }] },
    ] },
  { id:23, batch:1, title:'手腕痠了', kind:'店員的事', cat:'staff', art:'A1', weight:8, cooldownH:48, safe:false, cond:{ minFameLv:3, dealerSeated:true },
    text:'{dealer} 一邊甩手一邊笑：『今晚的牌好像特別重。』',
    texts:['{dealer} 洗牌洗到一半，偷偷揉了揉手腕。'],
    options:[
      { label:'休息 10 分鐘再上', effects:[{ t:'pauseTable', min:10 }, { t:'buff', kind:'handTime', mult:0.8, min:90, scope:'table' }] },
      { label:'買一副護腕，繼續發', effects:[{ t:'coins', m:-1 }, { t:'buff', kind:'handTime', mult:0.95, min:60, scope:'table' }] },
      { label:'問一句「還撐得住嗎」', isDefault:true, effects:[{ t:'roll', p:0.6, win:[], lose:[{ t:'buff', kind:'handTime', mult:1.25, min:60, scope:'table' }] }] },
    ] },
  { id:24, batch:1, title:'藍色的特調', kind:'餐飲區', cat:'food', art:'A2', weight:8, cooldownH:48, safe:true, cond:{ built:'bar' },
    text:'小麥調了一杯會發亮的藍色飲料：『可以放上菜單嗎？』',
    texts:['小麥把一杯冒泡的藍色飲料推到你面前，眼睛比杯子還亮。'],
    options:[
      { label:'免費請大家試喝', effects:[{ t:'coins', m:-3 }, { t:'buff', kind:'stay', mult:1.2, min:45, scope:'all' }] },
      { label:'當限定款賣', effects:[{ t:'coins', m:4 }, { t:'roll', p:0.3, win:[{ t:'heat', v:-2 }], lose:[] }] },
      { label:'先給老客人喝喝看', isDefault:true, effects:[{ t:'heat', v:2 }] },
    ] },
  { id:25, batch:1, title:'滷肉訂太多', kind:'餐飲區', cat:'food', art:'A2', weight:8, cooldownH:48, safe:true, cond:{ built:'kitchen' },
    text:'胖叔看著滿滿的冰箱：『我多寫了一個零……滷肉飯要吃到明年了。』',
    texts:['廚房傳來一聲慘叫。胖叔把進貨單看反了，滷肉多了一倍。'],
    options:[
      { label:'今晚特價促銷', effects:[{ t:'coins', m:7 }, { t:'buff', kind:'handTime', mult:1.05, min:30, scope:'all' }] },
      { label:'分送給街坊鄰居', effects:[{ t:'coins', m:-2 }, { t:'heat', v:6 }] },
      { label:'冷凍起來慢慢用', isDefault:true, effects:[] },
    ] },
  { id:26, batch:2, title:'最後六份甜點', kind:'餐飲區', cat:'food', art:'A2', weight:8, cooldownH:48, safe:true, cond:{ built:'coffee' },
    text:'阿杏的提拉米蘇只剩六份，撲克桌和娛樂桌的客人都說是自己先點的。',
    texts:['甜點櫃前排了兩排人，阿杏小聲問你：『剩六份，先給誰？』'],
    options:[
      { label:'先給撲克桌', effects:[{ t:'buff', kind:'stay', mult:1.4, min:60, scope:'table', pick:'highestTier' }] },
      { label:'先給娛樂桌', isDefault:true, effects:[{ t:'coins', m:4 }] },
      { label:'全店猜拳決定', effects:[{ t:'heat', v:5 }, { t:'buff', kind:'handTime', mult:1.1, min:20, scope:'all' }] },
    ] },
  { id:27, batch:1, title:'十個便當', kind:'路人', cat:'walker', art:'A3', weight:8, cooldownH:48, safe:true, cond:{  }, guestPool:['npc:m_rider', 'npc:f_rider'],
    text:'{guest} 提著十個便當站在門口：『地址好像錯了，訂的人電話不通……』',
    texts:['{guest} 滿頭大汗跑進來，手上十個便當，沒有一個是你們訂的。'],
    options:[
      { label:'全部買下，請客人吃', effects:[{ t:'coins', m:-4 }, { t:'buff', kind:'stay', mult:1.2, min:50, scope:'all' }, { t:'sight', guest:'target', n:3 }] },
      { label:'幫忙打電話找人', effects:[{ t:'heat', v:3 }, { t:'sight', guest:'target', n:5 }] },
      { label:'請對方再打一次看看', isDefault:true, effects:[] },
    ] },
  { id:28, batch:1, title:'第一次上桌', kind:'路人', cat:'walker', art:'A3', weight:12, cooldownH:24, safe:true, cond:{ anyTablePlaying:true }, guestPool:'npcAny',
    text:'{guest} 第一次坐上 {table}，籌碼拿反了，有點不好意思地看著你。',
    texts:['{guest} 小聲問：『請問……葫蘆是什麼？』{table} 突然安靜了三秒。', '{guest} 把底牌翻開給全桌看：『這樣是大還是小？』'],
    options:[
      { label:'請荷官慢慢教', effects:[{ t:'buff', kind:'handTime', mult:1.2, min:20, scope:'table' }, { t:'heat', v:3 }, { t:'sight', guest:'target', n:5 }] },
      { label:'請旁邊的老客人帶新手', effects:[{ t:'roll', p:0.7, win:[{ t:'heat', v:6 }], lose:[{ t:'leave', n:2 }] }] },
      { label:'笑著點點頭', isDefault:true, effects:[{ t:'heat', v:1 }] },
    ] },
  { id:29, batch:1, title:'放閃變吵架', kind:'路人', cat:'walker', art:'A3', weight:7, cooldownH:48, safe:false, cond:{ npcSeated:['m_couple', 'f_couple'] },
    text:'{table} 的情侶檔，男友不小心把女友的好牌講出來了。全桌都聽到了。',
    texts:['『你剛剛是不是跟大家說我有一對 A？』{table} 的空氣突然變冷。'],
    options:[
      { label:'送兩杯飲料賠不是', effects:[{ t:'coins', m:-1 }, { t:'heat', v:3 }] },
      { label:'建議他們分開坐', effects:[{ t:'buff', kind:'stay', mult:1.3, min:60, scope:'table' }, { t:'sight', guest:'target', n:3 }] },
      { label:'假裝沒聽到', isDefault:true, effects:[{ t:'roll', p:0.5, win:[], lose:[{ t:'leave', n:2 }, { t:'heat', v:-2 }] }] },
    ] },
  { id:30, batch:1, title:'叫號小程式', kind:'路人', cat:'walker', art:'A3', weight:7, cooldownH:72, safe:true, cond:{  }, guestPool:['npc:m_gamer'],
    text:'{guest} 說：『你們排隊叫號太慢了，我昨晚寫了一個小程式，要不要試試？』',
    texts:['{guest} 把筆電轉過來：『排隊叫號，我幫你做好了。大概……沒有錯。』'],
    options:[
      { label:'馬上裝起來用', effects:[{ t:'roll', p:0.65, win:[{ t:'buff', kind:'arrival', mult:1.15, min:90, scope:'all' }], lose:[{ t:'buff', kind:'arrival', mult:0.85, min:30, scope:'all' }] }] },
      { label:'先測試好再裝', effects:[{ t:'coins', m:-3 }, { t:'buff', kind:'arrival', mult:1.15, min:60, scope:'all' }] },
      { label:'還是用手寫號碼牌', isDefault:true, effects:[{ t:'sight', guest:'target', n:3 }] },
    ] },
  { id:31, batch:1, title:'阿嬤的滷蛋', kind:'路人', cat:'walker', art:'A3', weight:8, cooldownH:72, safe:true, cond:{  }, guestPool:['npc:f_granny'],
    text:'{guest} 提了一大鍋滷蛋進來：『你們年輕人打牌都不吃飯，來，一人一顆。』',
    texts:['還沒看到人，先聞到滷蛋香。{guest} 已經開始發碗了。'],
    options:[
      { label:'擺出來大家一起吃', effects:[{ t:'coins', m:-2 }, { t:'heat', v:6 }] },
      { label:'請她教店裡做這一味', effects:[{ t:'coins', m:-3 }, { t:'sight', guest:'target', n:5 }, { t:'buff', kind:'stay', mult:1.2, min:45, scope:'all' }] },
      { label:'謝謝她，請她帶回家', isDefault:true, effects:[{ t:'sight', guest:'target', n:2 }] },
    ] },
  { id:32, batch:1, title:'老 K 對 Ace', kind:'常客之間', cat:'regular', art:'A4', weight:6, cooldownH:96, safe:true, cond:{ collectedAll:['pro', 'shark'] },
    text:'老 K 和 Ace 約好今晚一決勝負，消息已經傳開了。',
    texts:['老 K 把椅子拉到 Ace 對面坐下。整間店的人都轉頭看了一眼。'],
    options:[
      { label:'空出一桌，開放圍觀', effects:[{ t:'pauseTable', min:15, pick:'lowestTier' }, { t:'heat', v:9 }, { t:'buff', kind:'stay', mult:0.95, min:30, scope:'all' }] },
      { label:'分到兩桌，讓大家都有高手陪打', effects:[{ t:'buff', kind:'rake', mult:1.2, min:60, scope:'table', pick:'highestTier' }] },
      { label:'讓他們自己約時間', isDefault:true, effects:[{ t:'sight', guest:'pro', n:2 }, { t:'sight', guest:'shark', n:2 }] },
    ] },
  { id:33, batch:1, title:'小陳的煩惱', kind:'常客之間', cat:'regular', art:'A4', weight:6, cooldownH:96, safe:true, cond:{ collectedAll:['clerk', 'ol'] },
    text:'上班族小陳想請小琪喝一杯，在吧台前走來走去，已經走了十分鐘。',
    texts:['小陳問你：『老闆，小琪平常都喝什麼？』他手上的零錢都捏熱了。'],
    options:[
      { label:'幫他們安排坐同一桌', effects:[{ t:'roll', p:0.7, win:[{ t:'heat', v:7 }], lose:[{ t:'heat', v:-2 }] }] },
      { label:'鼓勵他自己開口', effects:[{ t:'heat', v:3 }, { t:'sight', guest:'clerk', n:3 }] },
      { label:'不插手', isDefault:true, effects:[{ t:'sight', guest:'ol', n:1 }] },
    ] },
  { id:34, batch:2, title:'方塊先生的賭約', kind:'花色貴客', cat:'suit', art:'A5', weight:6, cooldownH:96, safe:false, cond:{ suitSeen:'diamond' },
    text:'方塊先生派人傳話：『我賭下一位進門的客人先踏右腳。老闆敢不敢？』',
    texts:['一張方塊牌放在櫃台上，背面寫著：『單手還是雙手推門？跟我賭一把。』'],
    options:[
      { label:'小賭一把', effects:[{ t:'coins', m:-5 }, { t:'roll', p:0.5, win:[{ t:'coins', m:11 }], lose:[] }] },
      { label:'加碼三倍', effects:[{ t:'coins', m:-15 }, { t:'roll', p:0.5, win:[{ t:'coins', m:32 }], lose:[] }] },
      { label:'笑笑不接', isDefault:true, effects:[{ t:'heat', v:1 }] },
    ] },
  { id:35, batch:2, title:'梅花圖案的信', kind:'花色貴客', cat:'suit', art:'A5', weight:6, cooldownH:96, safe:false, cond:{ suitSeen:'club', dealerSeated:true },
    text:'{dealer} 拿著一封印著梅花的信來找你：『梅花夫人問我，要不要去她那裡上班。』',
    texts:['{dealer} 的口袋露出一角梅花圖案的信封，整晚都心不在焉。'],
    options:[
      { label:'當面道謝，給一份獎金', effects:[{ t:'coins', m:-3 }, { t:'buff', kind:'handTime', mult:0.8, min:120, scope:'table' }] },
      { label:'大方說：「你自己決定」', effects:[{ t:'roll', p:0.6, win:[{ t:'heat', v:8 }], lose:[{ t:'buff', kind:'handTime', mult:1.25, min:60, scope:'table' }] }] },
      { label:'裝作沒看到', isDefault:true, effects:[{ t:'roll', p:0.5, win:[], lose:[{ t:'buff', kind:'handTime', mult:1.25, min:60, scope:'table' }] }] },
    ] },
  { id:36, batch:1, title:'寒流來了', kind:'天氣', cat:'weather', art:'A6', weight:8, cooldownH:72, safe:true, cond:{  },
    text:'一夜之間冷了十度，客人進門第一件事就是搓手。',
    texts:['門一開，冷風跟著客人一起進來。大家都不想離開暖氣旁邊。'],
    options:[
      { label:'熱薑茶一人一杯', effects:[{ t:'coins', m:-3 }, { t:'buff', kind:'stay', mult:1.2, min:45, scope:'all' }] },
      { label:'門口擺暖爐，讓人進來躲風', effects:[{ t:'coins', m:-2 }, { t:'buff', kind:'arrival', mult:1.1, min:60, scope:'all' }] },
      { label:'暖氣開強一點', isDefault:true, effects:[{ t:'buff', kind:'handTime', mult:1.05, min:40, scope:'all' }] },
    ] },
  { id:37, batch:1, title:'整條街停電', kind:'天氣', cat:'weather', art:'A6', weight:5, cooldownH:96, safe:false, cond:{  },
    text:'啪的一聲，整條街都暗了。黑暗中有人說：『先不要動，我還沒看牌。』',
    texts:['燈突然全滅。三秒後，有人用手機照著牌：『我跟注。』'],
    options:[
      { label:'點蠟燭說牌桌故事', effects:[{ t:'buff', kind:'handTime', mult:1.3, min:10, scope:'all' }, { t:'heat', v:5 }] },
      { label:'馬上開發電機', effects:[{ t:'coins', m:-4 }, { t:'buff', kind:'arrival', mult:1.15, min:30, scope:'all' }] },
      { label:'等電來', isDefault:true, effects:[{ t:'buff', kind:'stay', mult:0.8, min:20, scope:'all' }] },
    ] },
  { id:38, batch:1, title:'街區燈飾夜', kind:'節日氣氛', cat:'weather', art:'A6', weight:7, cooldownH:72, safe:true, cond:{  },
    text:'這條街今晚一起點燈，家家戶戶都在掛燈串，你的門口還是黑的。',
    texts:['隔壁雜貨店掛了一整排星星燈，老闆娘探頭問：『你們不掛嗎？』'],
    options:[
      { label:'把招牌掛滿燈', effects:[{ t:'coins', m:-6 }, { t:'buff', kind:'arrival', mult:1.2, min:75, scope:'all' }] },
      { label:'和隔壁合辦猜謎', effects:[{ t:'coins', m:-2 }, { t:'heat', v:6 }] },
      { label:'掛一串小燈就好', isDefault:true, effects:[{ t:'heat', v:2 }] },
    ] },
  { id:39, batch:2, title:'連贏的客人', kind:'娛樂桌', cat:'casino', art:'A7', weight:8, cooldownH:48, safe:false, cond:{ casinoSeated:true },
    text:'{guest} 在 {table} 已經連贏七局，旁邊圍了一圈人，大家都想沾好運。',
    texts:['{table} 又傳來歡呼聲。{guest} 把籌碼疊得比杯子還高。'],
    options:[
      { label:'提高下注上限，陪玩到底', effects:[{ t:'buff', kind:'bet', mult:1.5, min:30, scope:'table' }] },
      { label:'放大家圍觀', effects:[{ t:'heat', v:6 }, { t:'buff', kind:'handTime', mult:1.05, min:40, scope:'all' }] },
      { label:'請贏家喝一杯，休息一下', isDefault:true, effects:[{ t:'heat', v:2 }] },
    ] },
  { id:40, batch:2, title:'四張牌看花眼', kind:'特殊牌桌', cat:'special', art:'A7', weight:8, cooldownH:48, safe:true, cond:{ xpOpen:'omaha' }, guestPool:'npcAny',
    text:'{guest} 坐上奧馬哈桌，拿到四張牌：『荷官，你多發了兩張給我耶。』',
    texts:['奧馬哈桌的 {guest} 大喊：『我有四條！』荷官默默指了指規則牌。'],
    options:[
      { label:'辦十分鐘的奧馬哈小教室', effects:[{ t:'coins', m:-2 }, { t:'heat', v:5 }] },
      { label:'請數學教授來講解', effects:[{ t:'buff', kind:'handTime', mult:1.08, min:30, scope:'all' }, { t:'sight', guest:'prof', n:4 }, { t:'buff', kind:'stay', mult:1.15, min:60, scope:'all' }] },
      { label:'換到德州桌', isDefault:true, effects:[{ t:'sight', guest:'target', n:3 }] },
    ] },
  { id:41, batch:2, title:'少了十六張', kind:'特殊牌桌', cat:'special', art:'A7', weight:7, cooldownH:72, safe:false, cond:{ xpOpen:'shortdeck', anyTablePlaying:true },
    text:'短牌桌的牌被拿去 {table} 用了。打了半小時，才有人發現從來沒看過 2 到 5。',
    texts:['{table} 的客人越打越奇怪：『今天怎麼大家牌都這麼大？』原來拿到短牌桌的牌了。'],
    options:[
      { label:'說清楚，請全桌喝一杯', effects:[{ t:'coins', m:-2 }, { t:'noRake', hands:5 }, { t:'heat', v:4 }] },
      { label:'全店一起換新牌', effects:[{ t:'coins', m:-4 }, { t:'buff', kind:'handTime', mult:0.95, min:60, scope:'all' }] },
      { label:'悄悄把牌換掉', isDefault:true, effects:[{ t:'roll', p:0.5, win:[], lose:[{ t:'leave', n:2 }, { t:'heat', v:-4 }] }] },
    ] },
  { id:42, batch:1, title:'洗牌機試用', kind:'店裡設備', cat:'equip', art:'A8', weight:7, cooldownH:96, safe:false, cond:{ minFameLv:3 },
    text:'一位業務推來一台自動洗牌機：『試用不滿意，我馬上搬走。』',
    texts:['一台會嗡嗡叫的機器停在門口，業務說它洗牌比人快三倍。'],
    options:[
      { label:'裝在盲注最高的桌', effects:[{ t:'coins', m:-2 }, { t:'roll', p:0.8, win:[{ t:'buff', kind:'handTime', mult:0.8, min:60, scope:'table', pick:'highestTier' }], lose:[{ t:'pauseTable', min:10, pick:'highestTier' }] }] },
      { label:'讓荷官和機器比賽', effects:[{ t:'pauseTable', min:10, pick:'lowestTier' }, { t:'heat', v:6 }] },
      { label:'還是喜歡手洗的聲音', isDefault:true, effects:[{ t:'heat', v:1 }] },
    ] },
  { id:43, batch:1, title:'樓上的鄰居', kind:'街坊', cat:'street', art:'A8', weight:8, cooldownH:48, safe:true, cond:{  },
    text:'樓上的鄰居下來敲門：『昨晚那聲同花順，我在夢裡都聽到了。』',
    texts:['樓上的鄰居穿著睡衣站在門口，手上拿著耳塞：『還有沒有更大聲的？』'],
    options:[
      { label:'加裝隔音條', effects:[{ t:'coins', m:-4 }, { t:'buff', kind:'stay', mult:1.15, min:60, scope:'all' }] },
      { label:'提一籃水果上樓道歉', effects:[{ t:'coins', m:-1 }, { t:'heat', v:3 }] },
      { label:'請客人小聲一點', isDefault:true, effects:[{ t:'buff', kind:'stay', mult:0.9, min:30, scope:'all' }] },
    ] },
  { id:44, batch:2, title:'踢館的話題', kind:'餘波', cat:'street', art:'A8', weight:9, cooldownH:48, safe:true, cond:{ raidedWithinH:48 },
    text:'前幾天有人來踢館，客人到現在還在討論那一手牌。',
    texts:['『那天那手牌，如果是我就蓋了。』吧台邊又有人在講踢館那晚。'],
    options:[
      { label:'辦一場茶會，聊聊那晚', effects:[{ t:'coins', m:-3 }, { t:'buff', kind:'stay', mult:1.2, min:50, scope:'all' }] },
      { label:'把那手牌貼在牆上', effects:[{ t:'heat', v:4 }] },
      { label:'不提了，專心營業', isDefault:true, effects:[{ t:'buff', kind:'handTime', mult:0.97, min:30, scope:'all' }] },
    ] },
  { id:45, batch:1, title:'貓坐上牌桌', kind:'連續事件', cat:'chain', art:'A9', weight:8, cooldownH:120, safe:false, cond:{ anyTablePlaying:true, noPendingChain:true, noCat:true },
    text:'一隻橘貓從門縫溜進來，坐在 {table} 的正中央，把公牌都蓋住了。',
    texts:['{table} 暫停發牌，因為有一隻橘貓睡在底池上面，沒有人敢叫牠。'],
    options:[
      { label:'讓牠留下來過夜', effects:[{ t:'buff', kind:'handTime', mult:1.15, min:30, scope:'table' }, { t:'heat', v:2 }, { t:'later', cards:[[46, 1]], hours:[3, 6] }] },
      { label:'貼公告幫牠找主人', effects:[{ t:'heat', v:1 }, { t:'later', cards:[[47, 1]], hours:[3, 6] }] },
      { label:'輕輕抱出門', isDefault:true, effects:[] },
    ] },
  { id:46, batch:1, title:'貓的第二天', kind:'連續事件', cat:'chain', art:'A9', weight:0, cooldownH:0, safe:false, chain:true, cond:{  },
    text:'那隻橘貓還在。牠趴在籌碼盒上，客人排隊跟牠拍照。',
    texts:['橘貓已經學會在有人加注的時候叫一聲。客人說牠看得懂牌。'],
    prev:'你讓牠留下來過夜了。',
    options:[
      { label:'正式收編當店貓', effects:[{ t:'coins', m:-5 }, { t:'heat', v:8 }] },
      { label:'請家管美玲帶回家照顧', isDefault:true, effects:[{ t:'sight', guest:'mom', n:5 }, { t:'heat', v:4 }] },
    ] },
  { id:47, batch:1, title:'貓主人來了', kind:'連續事件', cat:'chain', art:'A9', weight:0, cooldownH:0, safe:false, chain:true, cond:{  }, guest:'npc:f_mom',
    text:'一位{guest}看到公告跑來：『我找牠三天了！』她堅持要送你謝禮。',
    texts:['橘貓一聽到{guest}的聲音就跳下桌。原來牠叫『同花』。'],
    prev:'你貼了公告幫牠找主人。',
    options:[
      { label:'不收謝禮，請她常來坐', effects:[{ t:'heat', v:5 }, { t:'sight', guest:'target', n:5 }] },
      { label:'收下謝禮', isDefault:true, effects:[{ t:'coins', m:7 }] },
    ] },
  { id:48, batch:2, title:'荷官大賽的邀請', kind:'連續事件', cat:'chain', art:'A10', weight:7, cooldownH:120, safe:false, cond:{ minFameLv:3, dealerSeated:true, noPendingChain:true },
    text:'全市荷官大賽開始報名，{dealer} 拿著報名表站在你面前，沒說話，但是眼睛很亮。',
    texts:['{dealer} 把荷官大賽的報名表放在櫃台，又拿起來，又放下。'],
    options:[
      { label:'停桌特訓再出發', effects:[{ t:'coins', m:-1 }, { t:'pauseTable', min:5 }, { t:'later', cards:[[49, 0.85], [50, 0.15]], hours:[3, 6] }] },
      { label:'直接去比，當作見見世面', effects:[{ t:'later', cards:[[49, 0.3], [50, 0.7]], hours:[3, 6] }] },
      { label:'店裡很忙，明年再說', isDefault:true, effects:[{ t:'buff', kind:'handTime', mult:0.97, min:30, scope:'all' }] },
    ] },
  { id:49, batch:2, title:'獎盃回來了', kind:'連續事件', cat:'chain', art:'A10', weight:0, cooldownH:0, safe:false, chain:true, cond:{  },
    text:'{dealer} 抱著獎盃走進門，全店站起來鼓掌！',
    texts:['門一開，先進來的是獎盃，後面才是 {dealer}。'],
    prev:'{dealer} 去參加了荷官大賽。',
    options:[
      { label:'辦一場慶功宴', effects:[{ t:'coins', m:-4 }, { t:'heat', v:9 }] },
      { label:'讓冠軍坐鎮最好的桌', isDefault:true, effects:[{ t:'buff', kind:'rake', mult:1.25, min:60, scope:'table', pick:'highestTier' }] },
    ] },
  { id:50, batch:2, title:'差了半秒', kind:'連續事件', cat:'chain', art:'A10', weight:0, cooldownH:0, safe:false, chain:true, cond:{  },
    text:'{dealer} 回來了，手上沒有獎盃：『差半秒。就差半秒。』',
    texts:['{dealer} 把參賽證掛在休息室牆上，說明年還要再去。'],
    prev:'{dealer} 去參加了荷官大賽。',
    options:[
      { label:'請大家一起鼓掌', isDefault:true, effects:[{ t:'noRake', hands:5 }, { t:'heat', v:3 }] },
      { label:'一起再練一晚', effects:[{ t:'coins', m:-2 }, { t:'buff', kind:'handTime', mult:0.85, min:90, scope:'table' }] },
    ] },
  { id:51, batch:2, title:'對面開了新店', kind:'連續事件', cat:'chain', art:'A11', weight:7, cooldownH:120, safe:false, cond:{ minFameLv:3, noPendingChain:true },
    text:'對面掛出新招牌，也是一間撲克俱樂部，開幕當天送飲料。',
    texts:['對面的鐵門拉開了，新店的老闆隔著馬路對你揮揮手。'],
    options:[
      { label:'送花籃過去祝賀', effects:[{ t:'coins', m:-2 }, { t:'later', cards:[[52, 1]], hours:[3, 6] }] },
      { label:'今晚也辦活動，比人氣', effects:[{ t:'coins', m:-6 }, { t:'heat', v:6 }, { t:'later', cards:[[53, 1]], hours:[3, 6] }] },
      { label:'做好自己的店就好', isDefault:true, effects:[{ t:'buff', kind:'arrival', mult:0.95, min:60, scope:'all' }] },
    ] },
  { id:52, batch:2, title:'對面老闆來作客', kind:'連續事件', cat:'chain', art:'A11', weight:0, cooldownH:0, safe:false, chain:true, cond:{  },
    text:'對面的老闆提著伴手禮來了：『謝謝你的花籃。有沒有興趣一起做點什麼？』',
    texts:['對面的老闆坐在你家吧台，喝了一口紅茶：『難怪客人都說你這裡好。』'],
    prev:'你送了花籃去對面祝賀。',
    options:[
      { label:'兩店一起辦友誼賽', effects:[{ t:'coins', m:-3 }, { t:'heat', v:8 }] },
      { label:'跟他單挑一局', effects:[{ t:'roll', p:0.5, win:[{ t:'heat', v:9 }], lose:[{ t:'heat', v:1 }] }] },
      { label:'喝杯茶，聊聊生意經', isDefault:true, effects:[{ t:'coins', m:4 }] },
    ] },
  { id:53, batch:2, title:'對面也加碼了', kind:'連續事件', cat:'chain', art:'A11', weight:0, cooldownH:0, safe:false, chain:true, cond:{  },
    text:'對面掛出更大的紅布條：『今晚點心全部免費！』你的客人都在看窗外。',
    texts:['對面老闆拿著大聲公站在馬路邊，笑著看你一眼。'],
    prev:'你和對面比了一晚人氣。',
    options:[
      { label:'奉陪到底', effects:[{ t:'coins', m:-7 }, { t:'roll', p:0.55, win:[{ t:'heat', v:12 }], lose:[{ t:'heat', v:3 }] }] },
      { label:'過去握手，一起請街坊喝茶', effects:[{ t:'coins', m:-2 }, { t:'heat', v:5 }] },
      { label:'不理他', isDefault:true, effects:[{ t:'buff', kind:'arrival', mult:0.92, min:60, scope:'all' }] },
    ] },
];
Object.assign(CONFIG_P4.resultText, {
  '22-0':'全店大合唱，{dealer} 的耳朵都紅了。',
  '22-1':'{dealer} 心情很好，手上的牌飛得特別快。',
  '22-2':'打烊後大家圍著蛋糕，{dealer} 笑得很開心。',
  '23-0':'休息夠了，{dealer} 回來發得又快又穩。',
  '23-1':'護腕戴上，{dealer} 說舒服多了。',
  '23-2-ok':'{dealer} 說沒問題，真的撐完了。',
  '23-2-no':'{dealer} 說沒問題，可是越發越慢。',
  '24-0':'大家喝了都說再來一杯，坐著不想走。',
  '24-1-ok':'有人說太貴了，不過還是賣完了。',
  '24-1-no':'限定款一下就賣完了！',
  '24-2':'老客人喝完比了個讚，說味道很特別。',
  '25-0':'大家一手拿牌一手拿湯匙，發牌慢了一點，滷肉賣光了。',
  '25-1':'整條巷子都是滷肉香，鄰居說改天來坐坐。',
  '25-2':'胖叔把冰箱塞得滿滿的，總算關上門了。',
  '26-0':'那桌吃得很開心，又多打了好幾輪。',
  '26-1':'娛樂桌的客人大方加點，阿杏笑得合不攏嘴。',
  '26-2':'全店都在猜拳，牌先放一邊，笑聲連門口都聽得到。',
  '27-0':'便當一下就分完了，{guest} 說謝謝老闆。',
  '27-1':'找到了，在隔壁街。{guest} 鬆了一口氣，還幫你宣傳。',
  '27-2':'電話終於通了，{guest} 趕著出門。',
  '28-0':'荷官一步一步教，{guest} 贏了人生第一手牌。',
  '28-1-ok':'老客人教得很起勁，{guest} 很快就上手了。',
  '28-1-no':'老客人越教越急，兩個人先回家了。',
  '28-2':'{guest} 跟著笑了，慢慢看懂了。',
  '29-0':'兩人喝著同一杯飲料，又開始放閃了。',
  '29-1':'分開坐以後，兩人比賽誰贏得多，坐得更久了。',
  '29-2-ok':'男友道歉三次，總算沒事了。',
  '29-2-no':'女友先走，男友追了出去。',
  '30-0-ok':'叫號又快又順，排隊的人少了一半。',
  '30-0-no':'程式把 3 號叫成 300 號，門口亂了一陣子。',
  '30-1':'測試了兩輪才上線，{guest} 很有成就感。',
  '30-2':'{guest} 說沒關係，坐下來打了一局。',
  '31-0':'一人一顆，連荷官都有。今天餐點少賣了一點。',
  '31-1':'{guest} 進廚房露了一手，客人聞香留下來。',
  '31-2':'{guest} 說下次換滷豆干。',
  '32-0':'圍了三圈人，最後兩人握手說下次再來。',
  '32-1':'兩桌都熱鬧，底池越打越大。',
  '32-2':'兩人點點頭，各自坐下。',
  '33-0-ok':'兩人聊得比打牌還認真，全桌都在偷笑。',
  '33-0-no':'小陳緊張到把籌碼撞倒，臉紅了一整晚。',
  '33-1':'小琪說：「那我要熱可可。」小陳差點跳起來。',
  '33-2':'小陳又走了兩圈，最後自己喝了那杯。',
  '34-0-ok':'你猜對了！方塊先生派人把籌碼送來。',
  '34-0-no':'你猜錯了。方塊先生說承讓。',
  '34-1-ok':'猜對了！全店歡呼，籌碼一次搬不完。',
  '34-1-no':'猜錯了。這一把有點痛。',
  '34-2':'方塊先生說：「老闆很穩，我欣賞。」',
  '35-0':'{dealer} 把信收進抽屜，發牌更有勁了。',
  '35-1-ok':'{dealer} 說：「我還是喜歡這裡。」大家都鼓掌。',
  '35-1-no':'{dealer} 說會留下，可是整晚都在想事情。',
  '35-2-ok':'{dealer} 自己把信回掉了。',
  '35-2-no':'{dealer} 有點失望，發牌慢了下來。',
  '36-0':'喝了薑茶手暖了，大家都不想出去。',
  '36-1':'路過的人進來取暖，順便坐下來打一局。',
  '36-2':'太暖了，有人打到一半開始打瞌睡。',
  '37-0':'燭光下聽老客人講牌局，燈亮時大家還捨不得散。',
  '37-1':'整條街只有你家亮著，路人都往這裡走。',
  '37-2':'等了二十分鐘才來電，有人先回家了。',
  '38-0':'整條街最亮的就是你這間，拍照的人排到路口。',
  '38-1':'猜謎猜到老闆自己都不知道答案，大家笑成一團。',
  '38-2':'小小一串，也挺溫馨的。',
  '39-0':'{table} 的下注上限提高了，圍觀的人更多了。',
  '39-1':'連荷官都忍不住偷看，撲克桌慢了一點。',
  '39-2':'{guest} 舉杯敬大家，說見好就收。',
  '40-0':'原來一定要用兩張！大家恍然大悟，還多留了幾位。',
  '40-1':'教授講得太仔細，大家忘了回家。',
  '40-2':'{guest} 看到兩張牌，安心了。',
  '41-0':'大家笑翻了，說這是最好打的半小時。',
  '41-1':'新牌又滑又順，每一桌都快了一點。',
  '41-2-ok':'沒有人發現。你鬆了一口氣。',
  '41-2-no':'有人發現了，兩位客人搖搖頭走了。',
  '42-0-ok':'嗡的一聲就洗好了，那桌打得飛快。',
  '42-0-no':'才洗兩副就卡牌，停了十分鐘才清乾淨。',
  '42-1':'荷官贏了半秒！全店歡呼，機器被推回去了。',
  '42-2':'業務留下名片。洗牌聲沙沙響，老客人點點頭。',
  '43-0':'店裡安靜多了，客人打牌更專心。',
  '43-1':'鄰居收下水果，說下次想下來看看。',
  '43-2':'大家只能用氣音喊加注，玩得有點悶。',
  '44-0':'越聊越熱鬧，有人還畫圖重現那手牌。',
  '44-1':'客人圍在牆前研究，路過的人也進來看。',
  '44-2':'大家收心打牌，節奏快了一點。',
  '45-0':'牠打了個呵欠，換個姿勢繼續睡。',
  '45-1':'公告貼好了，照片裡牠看起來很不高興。',
  '45-2':'牠回頭看了你一眼，慢慢走遠了。',
  '46-0':'牠有了自己的小墊子和名牌，職稱是「公關」。',
  '46-1':'美玲說會常帶牠回來看大家。',
  '47-0':'她到處跟人說這間店的好話。',
  '47-1':'她送來一大箱水果，胖叔說夠用一星期。',
  '48-0':'{dealer} 練到最後一秒，信心滿滿地出發。',
  '48-1':'{dealer} 把領結拉正，自己去了。',
  '48-2':'{dealer} 點點頭，回到桌邊繼續發牌。',
  '49-0':'獎盃放在櫃台最顯眼的地方，大家輪流拍照。',
  '49-1':'大家搶著坐冠軍那桌，底池越來越大。',
  '50-0':'掌聲停不下來，{dealer} 終於笑了。',
  '50-1':'練到深夜，那半秒追回來了。',
  '51-0':'對面老闆愣了一下，連忙出來道謝。',
  '51-1':'兩邊的音樂一個比一個熱鬧，整條街都醒了。',
  '51-2':'有些客人過去嘗鮮，不過老客人都還在。',
  '52-0':'兩邊的客人混在一起打，分不出誰是誰的。',
  '52-1-ok':'你贏了！對面老闆說要回去多練。',
  '52-1-no':'你輸了。對面老闆說承讓，下次換你贏。',
  '52-2':'他介紹了便宜的進貨商，省下一筆。',
  '53-0-ok':'你家的隊伍排到對面門口，漂亮！',
  '53-0-no':'兩邊都累壞了，算是平手。',
  '53-1':'兩個老闆一起端茶，街坊說這條街真熱鬧。',
  '53-2':'今晚少了一些人，不過明天還長。',
});
// 場務經理（企劃 15 第 120 節的同名表；離線結算格式同 115-2）
Object.assign(CONFIG_P5.staff.manager.autoPick, { 22:0, 23:0, 24:0, 25:1, 26:1, 27:0, 28:0, 29:1, 30:1, 31:0, 32:1, 33:1, 34:2, 35:0, 36:0, 37:0, 38:1, 39:1, 40:0, 41:0, 42:1, 43:1, 44:1, 45:1, 46:0, 47:0, 48:0, 49:1, 50:0, 51:0, 52:0, 53:1 });
Object.assign(CONFIG_P5.staff.manager.autoPickFree, { 24:1, 25:0, 27:1, 30:0, 31:2, 35:1, 36:2, 38:2, 40:1, 41:2, 43:2, 46:1, 48:1, 51:2, 52:2, 53:2 });
Object.assign(CONFIG_P5.staff.manager.offline.settle, { 22:{ heat:6 }, 24:{ pay:3, gain:8 }, 25:{ pay:2, heat:6 }, 26:{ gain:4 }, 27:{ pay:4, gain:9, sight:3 }, 28:{ heat:3, sight:5 }, 30:{ pay:3, gain:8 }, 31:{ pay:2, heat:6 }, 32:{ gain:6 }, 33:{ heat:3 }, 36:{ pay:3, gain:7 }, 38:{ pay:2, heat:6 }, 40:{ pay:2, heat:5 }, 43:{ pay:1, heat:3 }, 44:{ heat:4 } });
// 合併進卡片清單（只放有開的批次；舊卡補分類、新說法、新的 B 選項）
(function mergeP17() {
  const X = CONFIG_P4.events, cards = X.cards;
  cards.forEach(c => {
    c.cat = c.cat || CONFIG_P4.cardCats[c.id] || 'street';
    if (CONFIG_P4.eventTexts[c.id] && !c.texts) c.texts = CONFIG_P4.eventTexts[c.id].slice();
    const B = CONFIG_P4.eventOptionB[c.id];
    if (B && c.options[1]) {
      c.options[1] = Object.assign({}, c.options[1], { label: B.label, effects: B.effects.map(f => Object.assign({}, f)) });
      CONFIG_P4.resultText[c.id + '-1'] = B.result;
    }
  });
  CONFIG_P4.eventsMore.forEach(c => {
    if ((c.batch || 1) > X.enabledBatch || cards.some(x => x.id === c.id)) return;
    cards.push(c);
    CONFIG_P4.cardKinds[c.id] = c.kind;
  });
  // 有開的卡才留著經理設定（關掉的批次不會被離線抽到）
  const on = new Set(cards.map(c => c.id)), st = CONFIG_P5.staff.manager.offline.settle;
  Object.keys(st).forEach(k => { if (!on.has(Number(k))) delete st[k]; });
  // 每個選項的類別（企劃 20 第 177-3 節）：依 A、B、C 順序，p 拉人氣、c 顧客人、b 顧生意、- 沒有 → options[i].kind
  const NAME = { p: 'pop', c: 'care', b: 'biz' };
  const KIND = {
    1: 'b-c', 2: 'cp', 3: 'cb', 4: 'c--', 5: 'pb', 6: 'c-', 7: 'pc', 8: 'cb', 9: '--', 10: 'c-',
    11: 'pc', 12: 'pb', 13: 'c--', 14: 'p-', 15: 'b-', 16: 'c-', 17: 'p-', 18: 'pb', 19: 'b-', 20: 'bc-',
    21: 'b-', 22: 'pc-', 23: 'cb-', 24: 'cb-', 25: 'bp-', 26: 'cbp', 27: 'cp-', 28: 'cp-', 29: 'pc-', 30: 'pc-',
    31: 'pc-', 32: 'pb-', 33: 'pc-', 34: 'bb-', 35: 'cp-', 36: 'cp-', 37: 'pb-', 38: 'pc-', 39: 'bpc', 40: 'pc-',
    41: 'cb-', 42: 'bp-', 43: 'cp-', 44: 'cp-', 45: 'cp-', 46: 'pc', 47: 'pb', 48: 'cpb', 49: 'pb', 50: 'pc',
    51: 'cpb', 52: 'ppb', 53: 'pc-',
  };
  cards.forEach(c => c.options.forEach((o, i) => { const k = NAME[(KIND[c.id] || '')[i]]; if (k) o.kind = k; }));
})();

// 撲克俱樂部｜互動玩法：小心願、每日方針、化身、好友互助、好友來店（企劃 Strange，2026-12-14，對應 docs/企劃/6_互動玩法.md 第 43～52 節）
const CONFIG_SOCIAL = {
  enabled: true,
  dayResetHour: 5,                      // 每天 05:00（裝置時間）換日

  // ===== 44 客人小心願 =====
  wishes: {
    unlockTables: 1,                    // 擁有幾張桌後出現
    firstDelaySec: 150,                 // 第一個小心願：開放後幾秒（先讓玩家學會升級）
    intervalMinSec: 75, intervalMaxSec: 150,
    early: { playMin: 30, intervalSec: [45, 90] },   // 遊玩前 30 分鐘來得比較密；之後用上面那行
    maxOnScreen: 2,
    expireSec: 30,                      // 沒點就消失，無懲罰
    retrySec: 15,                       // 沒人符合條件時多久再試
    excludeWhale: true, excludeLegend: true, excludeFriend: true,
    oncePerGuestVisit: true,
    types: [   // cost.m、tipM、tipOpenM、tipBetterM＝U 的倍數（穩定價格，企劃 8）
      { id:'drink',  weight:30, cost:{ m:0.3 }, stayMult:1.3, tipM:0.5,
        p5Bar:{ cost:null, barSale:true, tipM:0.3 } },               // 吧台蓋好後：免費、算一杯吧台收入
      { id:'wait',   weight:20, cost:{ m:0.2 }, refillPatience:true, tipM:0.3, minWaitRatio:0.5 },
      { id:'lively', weight:20, maxSeated:3, tipOpenM:0.6, heatOnOpen:1, tipBetterM:0.3 },
      { id:'raise',  weight:15, buyInMult:1.5, tipM:0.3 },
      { id:'buddy',  weight:15, stayMult:1.2, tipM:0.3 },
      { id:'snack',  weight:0, p5KitchenWeight:20, stayMult:1.2, tipM:0.2, kitchenSale:true },
    ],
    sightOnDone: 1,                     // 完成時圖鑑見過次數 +1
  },

  // ===== 45 每日經營方針 =====
  policy: {
    unlockFameLv: 2,
    introDelaySec: 20,                  // 第一次：升段慶祝關掉後幾秒才跳選方針的視窗（只算畫面開著的時間）；之後每天照常
    offerCount: 3,
    matchBoost: 1.5,                    // 對上今日狀況：好處 ×1.5（例 +20% → +30%）
    noRepeatYesterday: true,
    buffClamp: [0.5, 2],                // 同種效果相乘後夾在這範圍
    conditions: [
      { id:'rain',    text:'外面下大雨，進來的人都不想走',     tags:['stay'] },
      { id:'payday',  text:'今天發薪日，大家口袋很滿',         tags:['buyin','whale'] },
      { id:'match',   text:'晚上有球賽轉播，人潮很多',         tags:['crowd'] },
      { id:'holiday', text:'連假第一天，白天人特別多',         tags:['day'] },
      { id:'night',   text:'附近夜市開張，宵夜人潮到很晚',     tags:['night'] },
      { id:'sale',    text:'月底廠商出清，裝潢材料打折',       tags:['build'] },
      { id:'meetup',  text:'牌友群組在揪團，想看精彩牌局',     tags:['bigpot','codex'] },
      { id:'quiet',   text:'今天風平浪靜，適合打廣告',         tags:['heat'] },
    ],
    // good / bad：kind 對應 buff 種類；slots 指定時段
    // off（企劃 20 第 174 節）：離線結算時不套用 good／bad，改成撲克桌抽水、娛樂桌收入直接 ×off（對上今日狀況一樣把超出 1 的部分 ×1.5）；沒寫 off＝離線照 good／bad 算
    // req.codexNotFull：常客和街坊圖鑑都收錄滿了就不再抽到
    cards: [
      { id:'crowd',    name:'熱鬧之夜',   tag:'crowd',  good:{ kind:'arrival', mult:1.15 },        bad:{ kind:'whale', mult:0.85 } },
      { id:'vip',      name:'貴賓之夜',   tag:'whale',  good:{ kind:'whale', mult:1.5 },           bad:{ kind:'arrival', mult:0.95, nonWhale:true }, off:1.06, req:{ fameLv:3 } },
      { id:'build',    name:'省錢日',     tag:'build',  good:{ kind:'upgradeCost', mult:0.93 },    bad:{ kind:'heatDecay', mult:1.1 } },
      { id:'lesson',   name:'牌技講座',   tag:'stay',   good:{ kind:'stay', mult:1.18 },           bad:{ kind:'buyIn', mult:0.94 } },
      { id:'highroll', name:'高額夜',     tag:'buyin',  good:{ kind:'buyIn', mult:1.15 },          bad:{ kind:'patience', mult:0.9 } },
      { id:'patience', name:'舒適等候區', tag:'stay',   good:{ kind:'patience', mult:1.5 },        bad:{ kind:'stay', mult:0.97 }, off:1.06 },
      { id:'bigpot',   name:'精彩牌局日', tag:'bigpot', good:{ kind:'bigPot', mult:1.6 },          bad:{ kind:'rake', mult:0.98 }, off:1.06, req:{ fameLv:2 } },
      { id:'regulars', name:'老主顧日',   tag:'codex',  good:{ kind:'sightMult', mult:2 },         bad:{ kind:'arrival', mult:0.97 }, off:1.03, req:{ codex:3, codexNotFull:true } },
      { id:'owl',      name:'夜貓營業',   tag:'night',  good:{ kind:'slotArrival', mult:1.35, slots:['晚間','深夜','凌晨'] },
                                                        bad:{ kind:'slotArrival', mult:0.95, slots:['早上','午後'] }, off:1.06, req:{ timeSlots:true } },
      { id:'early',    name:'早鳥優惠',   tag:'day',    good:{ kind:'slotArrival', mult:1.30, slots:['早上','午後'] },
                                                        bad:{ kind:'slotArrival', mult:0.90, slots:['晚間','深夜'] }, req:{ timeSlots:true } },
      { id:'promo',    name:'宣傳日',     tag:'heat',   good:{ t:'heat', v:15, once:true },        bad:{ kind:'rake', mult:0.98 }, off:1.05, req:{ heatBar:true } },
      { id:'casino',   name:'娛樂桌之夜', tag:'crowd',  good:{ kind:'casinoIncome', mult:1.4 },    bad:{ kind:'arrival', mult:0.98, pokerOnly:true }, off:1.05, req:{ casino:true } },
    ],
  },

  // ===== 46 玩家化身 =====
  avatar: {
    version: 1,
    hintAtTables: 3,                    // 第 3 張桌：頭像閃 3 次＋提示
    parts: {                            // 數量；free＝一開始就有的前幾個（索引 0～free-1）
      body:      { n:2,  free:2 },
      skin:      { n:5,  free:5 },
      face:      { n:8,  free:4 },
      hair:      { n:14, free:8 },
      hairColor: { n:8,  free:5 },
      top:       { n:12, free:5 },
      topColor:  { n:10, free:6 },
      acc:       { n:10, free:4 },      // acc 0 ＝ 無
    },
    // 解鎖：when 條件 → 解鎖部件（'部位:索引'），索引對應 Wanda 部件表順序
    unlocks: [
      { when:{ fameLv:2 },        give:['hair:13','face:6'] },
      { when:{ fameLv:3 },        give:['top:7','acc:4'] },
      { when:{ fameLv:4 },        give:['top:8','acc:5','topColor:6'] },
      { when:{ fameLv:5 },        give:['top:11','topColor:9'] },
      { when:{ codex:6 },         give:['hair:8','hairColor:5'] },
      { when:{ codex:12 },        give:['face:7','acc:8'] },
      { when:{ codex:20 },        give:['acc:9'] },
      { when:{ bigPot:1 },        give:['acc:6'] },
      { when:{ royal:1 },         give:['top:10'] },
      { when:{ wishesDone:30 },   give:['hair:9','face:4'] },
      { when:{ policyDays:7 },    give:['hair:11','topColor:7'] },
      { when:{ dealers:4 },       give:['top:9','top:6'] },
      { when:{ bound:true },      give:['hairColor:6','acc:7'] },
      { when:{ mutualFriends:1 }, give:['top:5','topColor:8'] },
      { when:{ helpsSent:10 },    give:['hair:12','hairColor:7'] },
      { when:{ friendVisits:5 },  give:['hair:10','face:5'] },
    ],
    avPattern: '^v1(-[0-9]{1,2}){8}$',  // 公開快照 av 字串格式
    nickMaxUnits: 12,                   // 老闆暱稱：同荷官名字規則（6 個中文字）
  },

  // ===== 47 好友互助 =====
  help: {
    unlockFameLv: 2,
    mutualOnly: true,                   // 互加才能互助
    // feeM＝報酬是 U 的倍數（穩定價格，企劃 8）
    intro: { sendPerDay:3, perFriendPerDay:1, recvPerDay:5, feeM:2, sightGain:2, queuePatienceMult:2, expireDays:3,
             noLegend:true, recvTierMustAllow:true },
    lend:  { needP5:true, benchOnly:true, maxOut:1, perDay:1, recvMax:1, hours:4, feeM:3, expHours:4 },
    like:  { perFriendPerDay:1, heat:2, recvHeatCapPerDay:10 },
    arriveDelaySec:[5, 20],             // 介紹的客人在收件卡關掉後幾秒內陸續進門
  },

  // ===== 48 好友來店打牌 =====
  friendVisit: {
    unlockTables: 2,
    mutualOnly: true,
    rollEverySec: 600,                  // 畫面開著每 10 分鐘擲一次
    chance: 0.25,
    firstGuaranteed: true,
    partySize: [ [1,0.70], [2,0.25], [3,0.05] ],
    weightVisitedToday: 0.3,
    weightRecentHelper: 2,              // 最近 7 天有互助過我
    recentHelperDays: 7,
    maxPerDay: 6,
    stayGameMin: [90, 150],             // 遊戲分鐘（＝現實 1.5～2.5 分）
    heatOnArrive: 1,
    asCommonGuest: true,                // 買入 ×1、無底池加成
    noSeatThenSkip: true,               // 沒有足夠空位就取消，不排隊
    cacheMin: 30,                       // 好友公開資料最多 30 分鐘重讀一次
  },

  hints: {
    wishThanks:    '♥ 謝謝老闆！',
    wishOpen:      '開桌了！',
    wishNoSeat:    '沒有位子了',
    policyTitle:   '今日經營方針',
    policyFirst:   '從今天起，每天可以定一個經營方針',
    policyLater:   '等等再選',
    policyTag:     '今日推薦',
    policyUntil:   '到明早 5:00',
    avatarHint:    '幫老闆捏個樣子吧！',
    avatarUnlock:  '解鎖新造型：{part}',
    helpInbox:     '好友來幫忙了！',
    introArrive:   '聽說是 {friend} 介紹我來的',
    lendTag:       '{name}（{club}）',
    lendAway:      '外借中（還剩 {time}）',
    helpTomorrow:  '明天再來',
    friendArrive:  '{name} 來捧場了！',
    friendArriveN: '{name} 和 {n} 位朋友來捧場了！',
    friendLeave:   '下次換你來我店裡！',
    noBind:        '綁定後加好友，好友偶爾會來你店裡打牌',
    noFriend:      '輸入朋友的遊戲 ID 加好友，成為好友後他會來你店裡捧場',
  },
};

// ---- P10a 實作用的補充數字（Stark 自訂，可以調；見 docs/DECISIONS.md「P10a」）----
CONFIG_SOCIAL.proto = {
  buyInPotShare: 0.5,       // 「買入」倍率有多少反映到底池（抽水）：買入 ×1.25 → 底池 ×1.125（底池上限照舊）
  wishBubbleHitPad: 6,      // 心願泡泡點擊範圍：圖示四周再多幾個邏輯像素（放大 2 倍後約 58×54px）
  wishFadeSec: 1.5,         // 泡泡最後幾秒淡出
  wishThanksSec: 1.6,       // 「♥ 謝謝老闆！」飄多久
  policyCheckSec: 2,        // 多久檢查一次換日（05:00）
  policyMaxMoveWaitSec: 30, // 換桌的客人最多等這手打完幾秒（超過就直接走過去）
};

// ---- P10b 好友互助：實作用的補充數字（Stark 自訂，可以調；見 docs/DECISIONS.md「P10b」）----
CONFIG_SOCIAL.helpProto = {
  inboxPollSec: 300,        // 收件匣：打開遊戲讀一次，之後每 5 分鐘讀一次
  inboxFirstSec: 3,         // 登入、雲端比對完後幾秒讀第一次
  inboxMax: 60,             // 一次最多讀幾封
  twOffsetHours: 8,         // 換日用「台灣時間」（UTC+8）再減 dayResetHour，和 firestore.rules 一致（不看裝置時區）
  lendSlackMin: 10,         // 借荷官的結束時間最多可以比「現在＋4 小時」晚幾分鐘（裝置和伺服器時間差）
  xpDiscountPerHour: 0.05,  // 帶桌經驗：每 1 小時＝下次升級便宜 5%（借出 4 小時＝便宜 20%）
  xpDiscountMax: 0.5,       // 最多便宜一半；升級一次就用掉
  introSaySec: 6,           // 介紹來的客人坐下後，藍色泡泡顯示幾秒
  doneKeep: 80,             // 記住最近處理過的收件匣文件（刪除失敗時不會重複領）
};

// ---- P11a 玩家化身：實作用的補充數字（Stark 自訂，可以調；見 docs/DECISIONS.md「P11a」）----
CONFIG_SOCIAL.avatarProto = {
  checkSec: 1,              // 多久檢查一次解鎖條件
  hintFlashTimes: 3,        // 第 3 張桌：頭像閃幾次
  previewScale: 10,         // 編輯器大預覽放大倍數（人物 12×16 → 120×160px）
  // 巡桌（美術規範 14-7）：場景每格 125ms
  walkEveryTicks: 1,        // 每幾格走一步
  stepPx: 1,                // 一步走幾個邏輯像素（每 125ms 1px，比客人慢一點，像在巡視；美術規範 14-7）
  laneReach: 1,             // 下一個要看的桌子：離現在的橫走道最多幾條（不會一下從最上面走到最下面）
  stopTicks: 24,            // 每到一桌停多久（24 格＝3 秒）
  restTicks: [8, 24],       // 看完一桌後原地站一下再走（格數，隨機）
  rightStopShare: 0.7,      // 停在桌子右邊（靠走道）的機率；其他停在左邊
  yieldDist: [11, 14],      // 有客人／服務生在前方這個距離內（x、y）就先停下等
  yieldMaxTicks: 32,        // 最多等 4 秒，還擋住就照走（避免卡死；只是畫面，不影響數字）
  tapPad: 10,               // 點老闆的範圍：人物四周再多 10 個邏輯像素（手機上約 64×72px ≥ 44px）
  tipMaxStops: 3,           // 「點老闆 → 換造型」小提示：新手最多顯示幾次停下
  waveEverySec: 8,          // 參觀好友：櫃台上的好友化身每 8 秒揮一次手
};

// ---- P11b 好友來店：畫面用的補充數字（Stark 自訂，可以調；見 docs/DECISIONS.md「P11b」）----
CONFIG_SOCIAL.visitProto = {
  walkGapSec: 1.2,          // 同一群好友：一位一位進門，間隔幾秒（不然幾個人疊在一起走看起來像一個人）
  bannerSec: 4,             // 進門橫幅「{name} 來捧場了！」顯示幾秒
  leaveSaySec: 3,           // 離開時頭上泡泡「下次換你來我店裡！」顯示幾秒（現實秒）
  maxCacheList: 50,         // 快取最多幾位互加好友（和好友上限一樣）
  demoFriends: [            // 除錯「好友來店（立刻）」：還沒有互加好友時用的示範好友（不存檔、點了打不開小卡）
    { uid: 'demo_a', id8: '27182818', ownerName: '阿嘉', clubName: '阿嘉的深夜牌局', av: null, tierLv: 3 },
    { uid: 'demo_b', id8: '31415926', ownerName: '小明', clubName: '小明的俱樂部', av: 'v1-1-2-3-4-1-2-3-1', tierLv: 2 },
    { uid: 'demo_c', id8: '16180339', ownerName: '', clubName: '巷口小桌', av: null, tierLv: 1 },
  ],
};

// ===== P11c 稀有度預留（踢館提案 10-1、10-5；之後抽卡 P17 才用）=====
// grade：common 普通／rare 稀有／epic 史詩／legendary 傳說（畫面邊框：普通不加框、稀有藍、史詩紫、傳說金，見美術規範 15-6）
// skill：特殊技能代號（現在一律 null，之後才有）
// 注意：客人原本的 rarity（common／uncommon／rare／legend＝圖鑑的常客／稀客／傳說分類）是另一回事，不要動
const CONFIG_GRADE = {
  list: ['common', 'rare', 'epic', 'legendary'],
  names: { common: '普通', rare: '稀有', epic: '史詩', legendary: '傳說' },
  // P12 保全（企劃 57-1）：每位 { id, name, grade, skill }；P12 只有普通的「石頭」
  guards: [
    { id: 'g_stone', name: '石頭', grade: 'common', skill: null },
  ],
  // P12 Captain 決定（企劃 58-5 選 A）：人力市場的 3★ 荷官標成稀有（藍框），1★、2★ 普通；數值不改
  dealerGradeByStar: { 1: 'common', 2: 'common', 3: 'rare' },
};
(function applyGrades() {
  const fix = x => { if (!CONFIG_GRADE.list.includes(x.grade)) x.grade = 'common'; if (x.skill === undefined) x.skill = null; };
  if (typeof CONFIG_P5 !== 'undefined' && CONFIG_P5.dealers) CONFIG_P5.dealers.roster.forEach(d => {   // 荷官：照星等（P12 起 3★ 稀有、其他普通）
    if (!CONFIG_GRADE.list.includes(d.grade)) d.grade = CONFIG_GRADE.dealerGradeByStar[d.star] || 'common';
    fix(d);
  });
  if (typeof CONFIG_P4 !== 'undefined') CONFIG_P4.guests.types.forEach(fix);                         // 客人（現有全部普通）
  CONFIG_GRADE.guards.forEach(fix);                                                                  // 保全（P12）
})();

// P12 踢館（企劃 docs/企劃/7_踢館.md 第 53～68 節）
const CONFIG_RAID = {
  enabled: true,
  unlockFameLv: 3,              // 自己和對方都要名氣段位 ≥ 3（提案「店面等級 3」）

  // ===== 三種賭客（老闆定案）=====
  gamblers: {
    street: { name: '街頭賭客', take: 0.05,  feeRate: 0.15, winRate: 0.30 },
    pro:    { name: '職業牌手', take: 0.075, feeRate: 0.30, winRate: 0.45 },
    god:    { name: '賭神',     take: 0.10,  feeRate: 0.45, winRate: 0.60 },
  },
  order: ['street', 'pro', 'god'],
  styles: ['bac', 'bj', 'sg', 'nn'],   // 百家樂／21 點／三公／妞妞（P13b 加後兩種，企劃 89-1）：只影響畫面；派遣視窗 2×2 照這個順序
  minWinRate: 0.10,             // 實際勝率最低

  // ===== 防守上限（老闆 10-3b）=====
  defense: {
    totalCap: 20,               // 保全＋荷官合計上限（永遠不能突破，付費也一樣）
    freeCap: 14,                // 免費玩家（普通、稀有）合計最多
    itemCapByGrade: { common: 7, rare: 7, epic: 9, legendary: 10 },   // 單項（保全或荷官）最多
  },

  // ===== 保全 =====
  guard: {
    id: 'g_stone',
    maxLvByGrade: { common: 7, rare: 7, epic: 9, legendary: 10 },
    gradeBonus: { common: 0, rare: 1, epic: 0, legendary: 0 },        // 防守% = min(上限, 等級 + 加成)
    pctPerLv: 1,                // 每級 −1%
    costSumBB: 300,             // 第 n 級價格 = Σbb × 300 × 1.8^(n−1)
    costGrowth: 1.8,
    lvByFameTier: { 3: 3, 4: 5, 5: 7 },   // 名氣段位 → 保全最多升到幾級
    shieldBonusMaxH: 2,         // 未來保全技能「保護時間 +N 小時」最多 +2（P15）
  },

  // ===== 王牌荷官 =====
  ace: {
    starBase: { 1: 1, 2: 2, 3: 3 },
    perLv: 0.4,                 // 防守% = min(上限, 星等基礎 + floor(等級 × 0.4) + grade 加成)
    gradeBonus: { common: 0, rare: 1, epic: 2, legendary: 3 },
    lentCountsZero: true,       // 外借給好友時算 0%
    canDealWhileAce: true,      // 坐鎮的荷官照樣上桌
  },

  // ===== 保險箱（保底線）=====
  vault: {
    opsPerTableBB: 200,         // 每日營運費 = Σ撲克桌大盲 × 200
    days: 7,                    // 保險箱 = 每日營運費 × 7 = Σbb × 1400
  },

  // ===== 次數與保護 =====
  limits: {
    perDay: 5,                  // 踢館的人每天最多派幾次（復仇不算）
    perTargetPerDay: 1,         // 同一間店一天幾次（復仇不算）
    shieldHours: 3,             // 被踢成功後保護
    maxLossesPerDay: 4,         // 一天最多被踢成功幾次
    // 換日：CONFIG_SOCIAL.dayResetHour（05:00）＋ helpProto.twOffsetHours（台灣時間），和 firestore.rules twDay() 一致
  },

  // ===== 反殺與復仇 =====
  counter: { feeShare: 0.5 },   // 踢失敗：出場費一半給防守方
  revenge: {
    windowHours: 24,            // 被踢成功後幾小時內可以復仇
    feeMult: 0.5,               // 出場費半價
    obeyShield: false,          // P12 補充 2（老闆）：復仇不管對方的保護時間；但照樣遵守一天最多被踢成功 4 次、保險箱
    revengeOnRevenge: false,    // 復仇成功不再給對方復仇機會
  },

  // ===== 收件匣 =====
  inbox: {
    keepHours: 48,              // 處理完的文件 48 小時後才刪（復仇要驗證）
    doneMax: 80,
    logMax: 30,                 // 被踢館紀錄／我的踢館紀錄各留幾筆
    mergeOver: 2,               // 超過 2 筆合成一張總結卡
  },

  // ===== 稱號 =====
  titles: {
    weekStartTwHour: 0,         // 週一 00:00（台灣時間）換週
    epochOffsetDays: 4,         // 週編號 W = floor((ms + 8h − 4 天) / 7 天)
    topN: 5,                    // 每週查前 5 名，手機自己排平手（at 早的贏，再比 uid）
    minScore: 1,                // 沒成績不給稱號
    king:  { name: '本週踢館王' },
    guard: { name: '本週最強防守' },
  },

  // ===== 畫面 =====
  anim: { sec: 3, skippable: true },
};
// ---- P12a 實作用的補充數字（Stark 自訂，可以調；見 docs/DECISIONS.md「P12a」）----
CONFIG_RAID.proto = {
  guardBreathSec: 3,            // 店門口保全：每 3 秒呼吸下沉 1px（美術規範 16-7）
  guardTurnSec: 6,              // 每 6 秒轉頭一次（頭往旁邊偏 1 格，0.5 秒）
  guardDoorDx: 42,              // 站在門口地墊（x72，寬 40）右邊 +2 格
  // ---- P12b 派遣＋收件匣（Stark 自訂）----
  inboxFirstSec: 4,             // 綁定、雲端比對完後幾秒讀第一次踢館收件匣（和好友互助錯開 1 秒）
  inboxPollSec: 300,            // 之後每 5 分鐘讀一次
  inboxMax: 60,                 // 一次最多讀幾封
  shieldCacheSec: 120,          // 別人的保護狀態（raidshield）讀過後幾秒內不重讀（點進店、打開好友小卡時讀那一間）
  rvKeepDays: 3,                // 已經復仇過的紀錄 rvUsed 保留幾天
  cutFrameMs: 33,               // 過場每幀毫秒
  resultCoins: 4,               // 成功時飛進金幣框的金幣數（3～5）
  // ---- P12c 稱號＋P12b 收尾（Stark 自訂）----
  dropMax: 40,                  // 從「處理過」清單擠出去、雲端還沒刪成功的文件 ID 最多記幾筆
  titleRetrySec: 60,            // 查上週第 1 名失敗，幾秒後再試（查到就整週不再查）
};
// P12b 文案（企劃第 64 節；{club} 店名、{who} 賭客名、{game} 百家樂／21 點）
CONFIG_RAID.text = {
  games: { bac: '百家樂', bj: '21 點', sg: '三公', nn: '妞妞' },
  why: {
    tier: '名氣段位 3 開放踢館', bind: '綁定 Google 才能踢館', old: '對方還沒更新遊戲', newbie: '對方還是新店，段位 3 才能踢',
    noCasino: '對方還沒開放娛樂桌，不能踢館',   // P12 修正（老闆）：對方百家樂、21 點（P13b 起再加三公、妞妞）桌都沒開
    shield: '對方保護中（還剩 {left}）', full: '對方今天被踢太多次了，明天再來', hit: '今天踢過這間店了', used: '今天 5 次用完了（05:00 重置）',
    vault: '對方的錢都在保險箱裡，踢了也贏不到', coins: '錢不夠付出場費', busy: '出發中…',
  },
  title: '踢館：', rvTitle: '復仇：',
  sub: '對方現金 {cash}・保險箱 {floor}・防守 −{df}%',
  foot: '出場費不管輸贏都不退。贏了拿獎金；輸了出場費一半給對方。',
  left: '今天還能踢 {n} 次',
  win: '踢館成功！{who}在 {club} 打{game}贏走 {prize}！',
  lose: '踢館失敗…{club} 守住了。出場費 {fee} 沒了（一半給了對方）。',
  rvWin: '復仇成功！{who}從 {club} 贏回 {prize}！',
  rvLose: '復仇失敗…{club} 又守住了。出場費 {fee} 沒了。',
  failShield: '對方剛好進入保護時間，這次沒有出發，出場費沒有扣。',
  failFull: '對方今天已經被踢成功 4 次（一天最多 4 次），這次沒有出發，出場費沒有扣。',   // P12 補充 2
  failNet: '網路不穩，這次沒有出發，出場費沒有扣。',
  failDenied: '踢館沒送出（伺服器拒絕），沒有扣錢，請稍後再試，若一直發生請告訴店長（遊戲作者）。',   // P12 修正：Firestore permission-denied
  failOther: '踢館沒送出（錯誤代碼 {code}），沒有扣錢，請稍後再試。',
  failStyle: '對方沒開這種娛樂桌，換一種玩法再出發。',
  // P12 補充 2b：復仇被伺服器拒絕時，查得出的白話原因（都沒有扣錢）
  rvGone: '原本那筆被踢紀錄在雲端已經清掉了，這筆不能再復仇。',
  rvSent: '這筆復仇之前其實已經送出過了（可能那次網路逾時），不能再復仇一次。',
  pubCash: '對方的現金剛剛變少了，獎金要重算。請重新打開復仇視窗再試，這次沒有扣錢。',
  pubTier: '對方的名氣段位現在不到 3，暫時不能踢這間店，這次沒有扣錢。',
  pubGone: '讀不到對方的店（可能已經關店），這次沒有扣錢。',
  styleLocked: { bac: '對方沒開', bj: '對方沒開', sg: '對方沒開', nn: '對方沒開' },   // 派遣視窗玩法按鈕下的小字（P13b 設計稿 f1：2×2 四顆鈕，沒開的寫「對方沒開」）
  failUsed: '今天 5 次用完了，這次沒有出發，出場費沒有扣。',
  failHit: '今天已經踢過這間店了，這次沒有出發，出場費沒有扣。',   // P12c：本機紀錄被清掉、從今天的派遣票認出來
  hit: '{club} 派了{who}來踢館，打{game}贏走了 {took}。',
  hitShield: '接下來 {h} 小時你的店受到保護。',
  hitVault: '大部分錢在保險箱裡，原本要被拿走 {prize}，實際只被拿走 {took}。',
  blockAce: '{club} 派了{who}來踢館，被你的王牌荷官{ace}擊退！反殺拿到 {gain}。',
  blockGuard: '{club} 派了{who}來踢館，被保全{guard}擋在門外！反殺拿到 {gain}。',
  blockLuck: '{club} 派了{who}來踢館，結果手氣不好鎩羽而歸！反殺拿到 {gain}。',
  rvHit: '{club} 回來復仇了！{who}贏走了 {took}。',
  rvBlock: '{club} 回來復仇，又被你擋下了！反殺拿到 {gain}。',
  sum: '你不在的時候有 {n} 間店來踢館：擋下 {a} 次（反殺 +{gain}），被踢成功 {b} 次（−{took}）。',
  rvLeft: '還剩 {t} 可以復仇', rvShield: '對方保護中，還剩 {t}', rvDone: '已復仇', rvOver: '復仇時間已過',
  rvFull: '對方今天被踢太多次了，明天再來', rvVault: '對方的錢都在保險箱裡',   // P12c：紀錄列直接顯示
  // P12c 稱號（企劃 64）
  titleKing: '恭喜！你是本週踢館王，上週贏了 {rw}！稱號會掛一整週。',
  titleGuard: '恭喜！你是本週最強防守，上週擋下 {rb} 次！',
  titleDemo: '別人在排行榜會看到你這樣',
  titleOk: '太好了！',
  emptyIn: '還沒有人來踢館。', emptyOut: '還沒有踢過別人的店。',
  unlock: '你的店有名氣了！現在可以派賭客去別人店裡踢館，也要小心別人來踢你。到『防守』請保全、挑王牌荷官吧！',
};

// 撲克俱樂部｜穩定價格單位 U（企劃 Strange，2026-12-16，docs/企劃/8_穩定價格.md 第 69～77 節）
// U ＝ 這個店面規模「平均每分鐘收入」：只在買新桌、升盲注時變，刷新、時段、大底池都不會變
// 所有事件卡、小心願、圖鑑、好友互助、荷官招募、場務經理的金額＝ 倍數 × U（倍數照舊寫在各自的 config）
const CONFIG_PRICE = {
  perSumBB: 30,                 // U ＝ Σbb（所有撲克桌大盲加總）× 30；和保險箱同一個 Σbb
  earlyMult: { 1: 0.3, 2: 0.7 },// 只有 1 張／2 張桌時打折（牌桌等級還低，實際收入較少）；3 張以上 ×1
  minU: 100,                    // U 最少 100（取代 CONFIG_P4.M.baseM）
  roundDigits: 2,               // 取整：100 以上保留前 2 位數（8,437 → 8,400）；100 以下四捨五入成整數
  lockMarketPrice: true,        // 應徵者產生時把價格存起來，換一批才重算
  badCostMult: 10,              // 讀檔時存的價格 > 應有價格 × 10（或不是正數）→ 當壞資料重算
};

// 撲克俱樂部｜左側擴建：三公、妞妞、奧馬哈（4／5／6 張）、短牌、咖啡甜點櫃、休息沙發區（企劃 Strange，2026-12-16，docs/企劃/9_左側擴建.md 第 78～94 節）
// 一次性費用 xxxU ＝ U 的倍數（CONFIG_PRICE：所有德州撲克桌大盲加總 × 30，前兩桌打折、最低 100；奧馬哈、短牌不算進去）
// 升級沿用各自同類的公式（levelBase）
// P13a 做的部分：兩期擴建工程、左右滑、咖啡甜點櫃、休息沙發區；P13b：三公、妞妞（規則 js/sgnn.js、桌在 js/casino.js）；奧馬哈、短牌（P13c）先顯示「即將開放」
const CONFIG_LEFT = {
  enabled: true,

  // ===== 擴建工程 =====
  // 整間店往左多一欄，穿過餐飲區、娛樂區、撲克區；分兩期
  wing: {
    phase1: {                      // 餐飲段＋娛樂段
      costU: 30,
      needCasinoOpenSec: 72000,    // 21 點桌開張滿 20 小時（現實秒，含離線）
      needBjBetLv: 20,             // 且 21 點下注上限 Lv20
    },
    phase2: {                      // 撲克段
      costU: 40,
      needPokerTables: 7,          // 且一期完成
    },
    buildSec: 10,                  // 施工秒數（拆圍板動畫）
    unlockToastGapSec: 60,         // 舊存檔同時解鎖好幾樣時，提示間隔
    casinoBandH: 152,              // 娛樂區加高（原 96；Wanda 定稿 152，美術規範 17-1）；一期蓋好後整條一起加高
    view: 'swipe',                 // 左右滑兩個停靠點（主店／左欄），不縮小
    width: 168,                    // 左欄寬（邏輯像素，美術規範 17-1）
    showWhen: 'bjOpen',            // 什麼時候左邊開始出現施工圍板：21 點桌開張後（一期條件要算 21 點開張時間）
  },

  // ===== 左右滑（美術規範 17-2）=====
  swipe: {
    snapMs: 220,                   // 放手後滑到停點的時間
    switchPx: 48,                  // 放手時橫向拖超過幾個螢幕像素就換停點（以手機實際像素為準，不管畫面縮放）
    flingPxPerMs: 0.5,             // 或甩得夠快（每毫秒 0.5 螢幕像素以上，方向一致）也換停點
    flingMaxIdleMs: 100,           // 放手前手指停住超過這麼多毫秒沒動，就不算「甩」（甩動速度當 0，只看拖了多遠）
    peekBackSec: 2.5,             // 擴建完成：鏡頭往左滑一次、停幾秒再滑回主店
    pingFlashSec: 3,               // 左欄有事：左邊緣小標閃 3 秒
    pingHoldSec: 10,               // 閃完再停 10 秒才消失
    pingMax: 2,                    // 同時最多疊 2 個
  },

  // ===== 解鎖 =====
  unlock: {
    sofa:     { phase: 1 },
    coffee:   { phase: 1 },
    sangong:  { phase: 1 },
    niuniu:   { phase: 1, anyTableTier: 7 },  // 任一撲克桌升到頂級 VIP
    omaha:    { phase: 2 },
    shortdeck:{ phase: 2, pokerTables: 8 },
  },

  // ===== 休息沙發區 =====
  sofa: {
    name: '休息沙發區', costU: 3, seats: 4,
    casinoWaitSec: 120,            // 娛樂桌客滿時在沙發等位的耐心
    returnBase: 0.10, returnPerLv: 0.01, returnMax: 0.30,   // 撲克客人回流機率（Lv1 10%，每升 1 級 +1%，最多 30%）
    returnRestSec: [60, 120],      // 回流客在沙發坐多久
    returnSeatWaitSec: 60,         // 休息完找不到別張桌的空位：再等多久就離開
    waitPatience: 0.10,            // 撲克等開桌耐心 +10%
    patienceCapWithBar: 0.70,      // 吧台＋沙發合計上限
    maxLv: 20, costFactor: 0.8, costGrowth: 1.15,
    offlineStayMult: 0.5,          // 離線：撲克平均停留 ×(1 + 0.5 × 回流率)
    offlineCasinoFillMult: 1.05,   // 離線：娛樂桌在座人數 ×1.05（不超過座位數）
  },

  // ===== 咖啡甜點櫃 =====
  coffee: {
    name: '咖啡甜點櫃', staff: '阿杏', costU: 8,
    costFactor: 1.2,               // 升級照 CONFIG_P5.food.level，費用 = levelBase × 1.2 × 1.15^(Lv-1)
    menu: [
      { id: 'americano', name: '美式咖啡',   priceBB: 0.8, atLv: 1 },
      { id: 'tiramisu',  name: '提拉米蘇',   priceBB: 1.0, atLv: 10 },
      { id: 'mangoice',  name: '芒果冰',     priceBB: 1.3, atLv: 25 },
    ],
    casinoOrdersPerMin: 0.10,      // 娛樂桌客人（四張都算）
    pokerOrdersPerMin: 0.03,       // 撲克客人（打牌中才點；算進餐飲上限 foodCapOfRake）
    teaSlots: ['午後', '傍晚'], teaMult: 2,
    capOfCasinoEV: 0.25,           // 娛樂桌客人點的部分：每張娛樂桌最多 = 該桌期望收入 × 0.25
    needBar: true,                 // 咖啡櫃、沙發在餐飲段：要先有餐飲擴建區（蓋好飲料吧台）才能蓋
  },

  // ===== 三公（一莊三閒）=====
  sangong: {
    name: '三公桌', seats: 6, roundSec: 18, costU: 15,
    arrivalPerMin: 0.7, stayMinSec: 240, stayMaxSec: 480,
    betBB: 4.4, costFactor: 0.15, swing: 0.8,   // 每注 = 店規模大盲 × 4.4、波動 0.8（企劃 93-13，原 最高大盲 × 1.2、0.20）
    hands: 4,                      // 莊＋閒 1～3，每手 3 張
    winPays: 0.95,                 // 閒贏抽 5%
    // 單門閒對莊（bun 200 萬局）：閒贏 0.4809、莊贏 0.4814、和 0.0378；優勢 0.0246
    result: { win: 0.4809, lose: 0.4814, push: 0.0378 },
    faceP: 0.0099,                 // 閒家拿到三公
    edge: 0.0246,
    sideBet: { name: '三公邊注', costLevelBase: 8, chance: 0.30, size: 0.2, hitP: 0.0099, pays: 90, label: '三公！' },
    edgeWithSide: 0.0304,
    avgBetHabit: 1.18,
  },

  // ===== 妞妞（一莊三閒，平倍／翻倍）=====
  niuniu: {
    name: '妞妞桌', seats: 6, roundSec: 22, costU: 25,
    arrivalPerMin: 0.6, stayMinSec: 300, stayMaxSec: 600,
    betBB: 2.4, costFactor: 0.2, swing: 0.8, swingDouble: 1.0,   // 每注 = 店規模大盲 × 2.4、波動 0.8／翻倍 1.0（企劃 93-13，原 最高大盲 × 0.75、0.20／0.25）
    hands: 4,                      // 莊＋閒 1～3，每手 5 張
    winPays: 0.95,
    // 翻倍倍數（照贏的那一手）：無牛～牛6 ×1、牛7～牛8 ×2、牛9～牛牛 ×3、五花／五小 ×5
    doubleMult: { none: 1, n1: 1, n2: 1, n3: 1, n4: 1, n5: 1, n6: 1, n7: 2, n8: 2, n9: 3, nn: 3, fiveFace: 5, fiveSmall: 5 },
    suitOrder: ['s', 'h', 'd', 'c'],   // 同牌型比最大單張，再比花色：黑桃＞紅心＞方塊＞梅花
    edgeFlat: 0.0260, edgeDouble: 0.0443,
    doubleUnlock: { name: '開放翻倍', costLevelBase: 12, atBetLv: 15, pickDouble: 0.35 },
    edgeWithDouble: 0.0324,
    avgBetHabit: 2.40,
  },

  // 娛樂桌客群（加在 CONFIG_CASINO.guests / CONFIG_CHARS.casinoGuests 的同一個 id 上）
  casinoGuests: {
    clerk:{ wSg:12, wNn:6 }, student:{ wSg:10, wNn:0 }, driver:{ wSg:14, wNn:6 }, owl:{ wSg:4, wNn:8 },
    mom:{ wSg:10, wNn:0 }, streamer:{ wSg:4, wNn:3 }, tourist:{ wSg:10, wNn:10 }, techie:{ wSg:3, wNn:10 },
    tycoon:{ wSg:0, wNn:4 }, auntie:{ wSg:10, wNn:0 }, ol:{ wSg:6, wNn:3 }, nurse:{ wSg:6, wNn:4 },
    boss:{ wSg:2, wNn:6 }, heir:{ wSg:3, wNn:8 }, madam:{ wSg:1, wNn:4 },
    teacher:{ wSg:0, wNn:0 }, prof:{ wSg:0, wNn:0 }, pro:{ wSg:0, wNn:0 }, shark:{ wSg:0, wNn:0 }, spade:{ wSg:0, wNn:0 },
  },
  casinoFill6: [0, 1.00, 1.98, 2.84, 3.53, 4.04, 4.41, 4.68, 4.88, 5.04, 5.15, 5.25, 5.33, 5.39, 5.44],   // 6 席 Erlang（離線）
  casinoShareAlert: 0.25,          // 上線時全部娛樂桌（含高額）佔收入超過 25% → 高額 perSeatBB 400 → 320（企劃 93-13-7；只是給試玩、測試看的數字）
  casinoShareAlertNormal: 0.12,    // 上線時四張普通娛樂桌合計超過 12% → 四張 betBB 都 ×0.85

  // ===== 高額百家樂、高額 21 點（企劃第 93 節；93-13 改每注、準備金）=====
  highStakes: {
    swing: 1.0,                    // 照真實輸贏，不縮小
    offline: 'closed',             // 離線打烊（不賺不賠）
    maxBetOfCash: 0.05,            // 每局全桌總下注 ≤ 現金 × 5%（93-13：原 2%）
    minBetFrac: 0.5,               // Stark 自訂：現金 × 5% 連「一位客人標準每注 × 0.5」都不到 → 準備金不足，大戶不上桌
    seats: 5, arrivalPerMin: 0.4, stayMinSec: 360, stayMaxSec: 720,
    perSeatBB: 400,                // 每位每注 = 店規模大盲 × 400 × 下注上限倍率 × 豪賭倍率（93-13：原「最高大盲 × 60」）
    raise: [ { p: 0.85, m: 1 }, { p: 0.13, m: 3 }, { p: 0.02, m: 10, label: '梭哈！' } ],   // 每局全桌一起抽一次
    bigSwingVsAvgRound: 3,         // 單局輸贏 ≥ 平均一局總下注 × 3 → 大輸／大贏
    bigLossHeat: 2, bigLossCooldownSec: 180,
    betLevel: { max: 10, step: 0.10, costFactor: 3, costGrowth: 1.3 },   // 費用 = 最高盲注 levelBase × 3 × 1.3^(等級−1)
    betCapByTopTier: { 6: 6, 7: 10 },   // P13g（企劃 97-4）：店內最高盲注 VIP 桌（6 以下也算 6）→ 下注上限最多 Lv6；有頂級 VIP 桌 → Lv10
    needFameLv: 6,                 // P13g（企劃 96-4）：名氣段位 6「國際 VIP 俱樂部」VIP 高額廳開張後才能開（另外仍要一期＋一般桌 Lv30）
    guests: { tycoon: 3, boss: 3, heir: 3, techie: 3, madam: 2 },   // 只有大戶
    hiBj:  { name: '高額 21 點桌', short: '高額 21 點', costU: 20, roundSec: 18, needBjBetLv: 30, edge: 0.0075 },   // 結果表同 CONFIG_CASINO.blackjack.outcomes
    hiBac: { name: '高額百家樂桌', short: '高額百家樂', costU: 30, roundSec: 25, needBacBetLv: 30, pickBanker: 0.55, tableFollows: true,
             bankerWinPays: 0.95, tieBet: false, sideBet: false },
    raidBitSameAsNormal: true,     // 踢館旗標照一般桌，不新增
    text: {
      bjOpen: '大戶想玩更大的！高額 21 點桌開放：下注大、客人勝率接近一半，店長期小賺，但一局輸贏很大。',
      bacOpen: '高額百家樂桌開放！全桌跟著大戶押同一門，一起贏一起輸，起伏最大。',
      firstLoss: '大戶贏走一大筆！高額桌就是這樣，有大輸也有大贏，長期還是店小賺。贏錢的大戶會幫你宣傳，熱度 +2。',
      offline: '大戶只在老闆在店裡時上桌，離線時高額桌打烊。',
      noReserve: '準備金不足，大戶不上桌。',
      longRun: '客人勝率約一半，長期店小賺；<b>輸贏會很大</b>。',
      upNote: '收入和起伏一起變大（最高 Lv10＝×1.9）',
      // P13g VIP 高額廳開張（企劃 96-5、96-6；設計稿 P13g 第 2、3、6 節）
      hallHint: '大戶終於有地方玩大的了！高額桌下注大、輸贏也大，長期店小賺。開一張看看——開張後常會有「花色貴客」上門。',
      hallBanner: 'VIP 高額廳 開張！', hallBannerSub: '高額 21 點・高額百家樂 可以開了',
      hallSoon: 'VIP 高額廳', capTop: '有頂級 VIP 後到 Lv{n}', capTopToast: '把任一張撲克桌升到頂級 VIP 桌，高額桌下注上限就能升到 Lv{n}',
    },
  },

  // ===== 四花色人物（第 95 節，P13e；2026-12-17 Bobo 審核通過）=====
  // 規則在 js/suits.js；畫面 js/suitpx.js、js/suitui.js（美術規範第 18 節）
  suits: {
    unlock: 'anyHighTable',          // 任一張高額桌開張
    introGuest: 'heart', introDelaySec: 180,   // 開張後 3 分鐘固定來紅心先生
    onlineOnly: true,                // 離線、背景快轉不出現、倒數暫停；下線時當場離開
    gapFrom: 'arrive',               // 從上一位「進門」開始算（Captain 12/17）
    gapMinSec: 600, gapMaxSec: 900,  // 10～15 分鐘來下一位（在線時間）
    weights: { spade: 15, heart: 40, diamond: 27, club: 18 },
    spadeNightMult: 3,               // 遊戲時間深夜（23:00～03:00）抽到黑桃 ×3
    nightFromHour: 23, nightToHour: 3,
    pair: { needBothHighTables: true, chance: 0.25, never: [] },   // 任何兩位都能一起來
    stack: 'max',                    // 同種效果取最大，不相乘
    cap: { arrivalMin: 0.7, arrivalMax: 1.25 },
    retrySec: 60,                    // Stark 自訂：該來人時一位都抽不到（例如撲克桌全滿、高額桌都不行），1 分鐘後再試
    spade: {                          // 一天最多 1 次、離開 +30U 沿用 CONFIG_CHARS.legend；取消 23:00 深夜擲骰與段位／收錄門檻
      staySec: 360, seat: 'highTable', prefer: 'hbac',
      tableBetMult: 2,               // 她那桌每位每注 ×2（真實輸贏）
      // 準備金上限照 highStakes.maxBetOfCash（5%），不另外提高；原本撲克桌底池 +100%、大底池 ×3 取消
    },
    heart: {
      staySec: 360, seat: 'pokerNeedsPlayers',
      friends: 3,                    // 進門帶 3 位普通客人（揪團坐法）
      arrivalMult: 1.25, foodOrderMult: 1.5,
    },
    diamond: {
      staySec: 360, seat: 'highTable',
      whaleArrivalMult: 2,           // 撲克桌大戶來客 ×2（guestWeight 對 whale 類型；不受梅花 ×0.7 影響）
      whaleIds: ['tycoon', 'boss', 'heir', 'techie', 'madam'],   // 陳董、王總、Kevin、科技新貴、Vivi
      tableBetMult: 3, allinChance: 0.06, maxBetOfCash: 0.08,
      stopLossOfCash: 0.25, stopWinOfCash: 0.25,   // 以這一趟進門時現金計（Bobo 選 25%）
      dayLossCapOfCash: 0.40,        // 今天輸給他合計 ≥ 今天第一次進門時現金 40% → 今天不再抽他；單趟停損縮成剩餘額度
    },
    club: {
      staySec: 360, seat: 'door',
      arrivalMult: 0.7,
      stealEverySec: 60, stealMax: 6,              // 每分鐘帶走 1 位（先等位、再散客；不帶大戶、傳說、花色人物）
      heatEverySec: 60, heatStep: -2, heatMax: -12,
      buyOffU: 4,                    // 付 4 分鐘收入（Price.of(4)）送她走
      withDiamond: { arrivalMult: 0.85, stealMax: 3, heatMax: -6, buyOffU: 2 },   // 和方塊先生同時在時效果減半
    },
    text: {
      intro: 'VIP 高額廳開張後，常常會有「花色貴客」上門！♠♥♦♣ 四位各有脾氣：有的帶來好運，有的會讓你心跳，有的來搶生意。頭上有花色徽章的就是他們。',
      spadeIn: '一位神秘女士走進店裡……黑桃夫人坐上了高額桌！（那桌下注 ×2，輸贏都加倍）',
      spadeOut: '黑桃夫人留下一張黑桃 A',
      heartIn: '紅心先生帶著一群朋友來了！（來客 ×1.25、餐飲 ×1.5）',
      heartOut: '紅心先生揮揮手：下次再帶朋友來！',
      diamondIn: '方塊先生坐上了高額桌！今晚賭很大（下注 ×3）',
      diamondWin: '方塊先生：「贏夠了！」帶著一大把籌碼走了。',
      diamondLose: '方塊先生：「今天手氣背，改天再來！」',
      diamondOut: '方塊先生離開了。這一趟：店 {pl}',
      diamondCap: '方塊先生今天贏夠了，明天才會再來。',
      clubIn: '梅花夫人在門口搖著扇子……她是來挖角你的客人的！（來客 ×0.7、熱度慢慢下降）',
      clubInHalf: '梅花夫人在門口搖著扇子……她是來挖角你的客人的！',
      clubSteal: '被梅花夫人帶走了',
      clubAsk: '「這裡的客人，我看上幾位了。」',
      clubPaid: '梅花夫人收下車馬費：「那今天就不打擾了。」',
      clubOut: '梅花夫人帶著 {n} 位客人走了。',
      pair: '今晚兩位花色貴客同時上門！',
      pairHalf: '梅花夫人忙著看方塊先生下注，挖角沒那麼用心了。（效果減半）',
      away: '你不在的時候，花色貴客都先走了。',
      dexSil: '聽說 VIP 高額廳開張後，會有一位神秘女士出現在最大的那桌……',
      dexTitle: '花色貴客', titleName: '四花色',
    },
  },

  // ===== 特殊撲克桌 =====
  omaha: {
    name: '奧馬哈桌', costU: 300,
    startTier: 'storeTop',                      // 開桌時＝店內最高盲注那一級
    countAsTable: false, countInSumBB: false, countFameHands: true,
    startVariant: 4,                            // 開桌時是 4 張
    switchCooldownSec: 180,                     // 買過的張數可免費切換，冷卻 3 分鐘；這手打完、人數 ≤ 新座位才生效
    // 每人 h 張手牌；一副 52 張：h × 座位 + 5 ≤ 52 → PLO4 最多 11、PLO5 最多 9、PLO6 最多 7 人
    variants: {
      4: { name: '4 張', seats: 9, minPlayers: null /* 照盲注等級 */, potPerPlayerBB: 3.6, handSecMult: 1.25,
           arrivalMult: 0.8, stayMult: 1.3, guestWeightMult: { pro: 2, shark: 2, prof: 2 },
           bbjRule: 'OMAHA_Q4', buyU: 0 },
      5: { name: '5 張', seats: 8, minPlayers: 4, potPerPlayerBB: 4.2, handSecMult: 1.33,   // 16 秒
           arrivalMult: 0.7, stayMult: 1.4, guestWeightMult: { pro: 1.5, shark: 1.5, heir: 1.5, techie: 1.5 },
           bbjRule: 'OMAHA_Q8', buyU: 100, atTableLv: 15 },
      6: { name: '6 張', seats: 6, minPlayers: 3, potPerPlayerBB: 5.5, handSecMult: 1.42,   // 17 秒
           arrivalMult: 0.6, stayMult: 1.5, guestWeightMult: { heir: 2, techie: 2, tycoon: 2, boss: 2, teacher: 0.3 },
           bbjRule: 'OMAHA_QJ', buyU: 200, atTableLv: 25 },
    },
  },
  shortdeck: {
    name: '短牌桌', costU: 500, seats: 6, minPlayers: 3,
    deckMinRank: 4,                             // 只用 6～A（rank 4～12），36 張
    anteBB: 1, buttonAnteBB: 1,                 // 只有前注；按鈕位多放 1 個大盲
    potPerPlayerBB: 3.5, handSecMult: 0.83,     // 12 → 10 秒
    arrivalMult: 0.7, stayMult: 1.0,
    startTier: 'storeTop',
    countAsTable: false, countInSumBB: false, countFameHands: true,
    guestWeightMult: { techie: 3, tycoon: 3, boss: 3, heir: 3, madam: 3, student: 0.3, mom: 0.3 },
    rank: { flushBeatsFull: true, straightBeatsTrips: true, lowStraight: 'A6789' },
    bbj: { join: false },
  },
  // 奧馬哈壞牌門檻跟著張數換（照真實線上撲克室：4 張四條 4、5 張四條 8、6 張四條 J 以上）
  // 四條必須是口袋對子做成的；在座至少 4 人；同花順以上一律算
  // handsPerHit＝離線時幾手開一次（12/17 改成實測值，跟線上真的發牌一致；Hulk 2,000 萬手＋Stark 400 萬手，tools/bbj_omaha_freq.js 可重跑）
  bbjOmaha: {
    minSeated: 4, quadsNeedPocketPair: true,
    OMAHA_Q4: { name: '四條 4 以上（奧馬哈 4 張）', minQuadRank: 2 /* 4 */,  handsPerHit: { 4: 37951, 5: 19512, 6: 14545, 7: 9877, 8: 7678, 9: 5997 } },
    OMAHA_Q8: { name: '四條 8 以上（奧馬哈 5 張）', minQuadRank: 6 /* 8 */,  handsPerHit: { 4: 15625, 5: 10444, 6: 7297, 7: 5089, 8: 3839 } },
    OMAHA_QJ: { name: '四條 J 以上（奧馬哈 6 張）', minQuadRank: 9 /* J */,  handsPerHit: { 4: 11730, 5: 7605, 6: 4949 } },
  },
  omahaPlayableShare: { 4: 0.52, 5: 0.76, 6: 0.93 },   // 比到攤牌的比例（第 88-1 節 playable）
  // 離線用的範例牌局（離線沒有逐手發牌，開出時從這裡挑一組；tests/p13c_test.js 驗證每組都真的符合門檻）
  omahaShowcases: {
    4: { board: ['5d', '5c', 'Ts', 'Js', 'Qs'], loser: ['5s', '5h', 'Ac', '2d'], winner: ['As', 'Ks', '3h', '4c'], loserHand: '四條 5', winnerHand: '皇家同花順' },
    5: { board: ['8d', '8c', 'Jh', 'Qh', '9h'], loser: ['8s', '8h', 'Kd', '4c', '5s'], winner: ['Kh', 'Th', '2d', '6c', '7s'], loserHand: '四條 8', winnerHand: '同花順' },
    6: { board: ['Jd', 'Jc', 'Qc', 'Kc', '2h'], loser: ['Js', 'Jh', '5d', '6s', '8h', '3d'], winner: ['Ac', 'Tc', '4s', '7d', '9h', '3s'], loserHand: '四條 J', winnerHand: '皇家同花順' },
  },

  // ===== P13c 特殊撲克桌共用（js/xpoker.js）=====
  xp: {
    // 座位（Px.SEATS 的編號：遠側 0～3、兩端 4、5、近側 6～8）：9 人全開；8 人拿掉近側中間；6 人＝遠側兩邊＋兩端＋近側兩邊（美術規範 17-4）
    seatSets: { 9: [0, 1, 2, 3, 4, 5, 6, 7, 8], 8: [0, 1, 2, 3, 4, 5, 6, 8], 6: [0, 3, 4, 5, 6, 8] },
    walkInSec: 1.5,               // 客人走進左欄坐好要幾秒（左欄沒有走道動畫，先淡入）
    // 離線填座表（需求 D 0～16 → 平均在打牌人數；照第 4-5 節的做法：停留 3～9 分、耐心 3 分，bun 模擬 2 萬分鐘）
    // 9 席照用 CONFIG.offline.fillTable（PLO4 開桌人數照盲注等級）
    fill: {
      '8_4': [0, 0.06, 0.51, 1.62, 2.99, 4.26, 5.00, 5.63, 6.03, 6.35, 6.59, 6.78, 6.92, 7.03, 7.10, 7.21, 7.27],
      '6_3': [0, 0.21, 1.18, 2.36, 3.27, 3.95, 4.34, 4.62, 4.84, 5.00, 5.14, 5.24, 5.32, 5.39, 5.44, 5.49, 5.52],
    },
    plaque: { plo: '#8FC8FF', sd: '#D8C0FF' },   // 桌旁黃銅立牌的字色（美術規範 17-7）
    feltSd: { name: '短牌', felt: '#5A3A8A', hi: '#6E4AA4', line: '#9A7AD0', dim: '#3A2A5A', dimLine: '#4A3A6A', hole: 0, tag: '#B89AE8' },
  },

  // ===== 左欄撲克段格子（企劃 16 第 124 節）=====
  // 由上往下照 order 排；只顯示「已開的桌＋下一張」，最後一格下面直接是牆（Left.column()）
  // order 裡程式還沒做的桌自動跳過、不顯示；之後加新桌＝桌子做好（XPoker.KEYS）＋地毯顏色（LeftPx 的 RUGS，照種類）＋在 order 補代號
  column: {
    slotMax: 8,                                // 最多 8 格
    order: ['plo', 'sd', 'plo2', 'sd2', 'svip'],
    // 2 號桌、天字號桌的開放條件（企劃 124-3）。鎖牌一次只寫最前面還沒達成的那個，順序：名氣段位 → 累計手數 → 頂級 VIP 桌數 → 前一張
    unlock: {
      // fameLv＝名氣段位（主要門檻；P4 關閉時不看）；totalHands＝全店累計手數；needOpen＝前一張要先開；topTierTables＝主店要有幾張頂級 VIP 桌
      plo2: { fameLv: 6, totalHands: 350000, needOpen: 'sd' },
      sd2:  { fameLv: 6, totalHands: 420000, needOpen: 'plo2' },
      svip: { fameLv: 6, totalHands: 500000, needOpen: 'sd2', topTierTables: 2 },
    },
  },
  // ===== 天字號桌（超級 VIP 德州；企劃 16 第 126、127 節；規則 js/svip.js、畫面 js/svippx.js、js/svipui.js）=====
  // 大戶自己對打，店只收場地費、抽水、大底池打賞，不承擔輸贏；只在老闆上線時組局，離線不營業
  svip: {
    name: '天字號桌', short: '天字號', costU: 1200, seats: 6, minPlayers: 4,   // 桌名只改這裡（場景圖案是皇冠，不寫字）；「帝王局」「星河廳」老闆保留，不要用
    onlineOnly: true, dailyMax: 5,                     // 一天最多 5 場（每天 05:00 換日，用伺服器時間；打第 1 手時才算一場）
    firstDelaySec: 30, loginDelaySec: 60, gapSec: 480, // 剛開桌第一場 30 秒後；上線滿 60 秒；上一場結束滿 8 分鐘（真實時間，離線也算）
    gatherSec: 60, hands: 24, handsMax: 34, handSec: 15, endSec: 10,   // 組局 60 秒、24 手、每手 15 秒、散場 10 秒
    resumeWithinSec: 1800, resumeDelaySec: 5,          // 切背景／關掉 30 分鐘以內回來：5 秒後同一手繼續；超過＝這場散了（算 1 場）
    storeFactor: 80, buyInBB: 200,                     // 大盲 = 店規模大盲（Casino.storeBB）× 80 × 檔次倍率 → 取前 2 位數；每人買入 200 大盲
    players: { 4: 0.15, 5: 0.35, 6: 0.50 },            // 到場人數機率
    named: { 2: 0.30, 3: 0.45, 4: 0.25 },              // 其中有名字的客人幾位（其餘無名大戶補滿）
    fee: { seatBB: 6, rakeRate: 0.05, rakeCapBB: 3, tipRate: 0.03, tipCapBB: 30, sessionCapBB: 350 },   // 場地費每位 6 大盲、抽水 5% 上限 3、大底池打賞 3% 上限 30、單場總收入上限 350
    pots: [ { id: 'normal', p: 0.88, bb: [8, 52], dist: 'tri' }, { id: 'busy', p: 0.09, bb: [60, 200] },
            { id: 'big', p: 0.025, bb: [200, 600], animSec: 4 }, { id: 'mega', p: 0.005, bb: [600, 1200], animSec: 6 } ],
    lastHandGuarantee: 'big',                          // 打到最後一手還沒出過大底池 → 最後一手一定是大底池
    bustChance: 0.60,                                  // 大底池輸家輸光離桌的機率
    level: { mult: [1, 1.15, 1.30, 1.45, 1.60], costU: [0, 200, 400, 800, 1200], topTables: [2, 3, 4, 6, 8],
             gatherSecFromLv3: 40, minArriveLv4: 5, fullLv5: true,   // 包廂檔次：Lv3 起組局 40 秒、Lv4 最少 5 人到、Lv5 一定 6 人
             decor: ['紅繩', '吊燈', '酒櫃', '名畫', '屏風'] },
    dealer: { handsPer2Lv: 1, fast: { 1: 1, 2: 2, 3: 3 }, luckyNamed: { 1: .25, 2: .50, 3: .75 }, steadyFromStar: 2 },  // 荷官每 2 級 +1 手；快手 +1～3 手；招財多來一位有名字的；好運照原本 bigPotMult；穩重 2★ 起梅花帶不走
    // 有名字的客人（只有高級人物；老闆 12/21：數學教授不上、路人不行）。w＝權重
    guests: {
      tycoon: { w: 3, pot: 1.2, big: 1.3 }, boss: { w: 3, seatFee: 2, treat: true }, heir: { w: 3, big: 1.5, bust: 1 },
      techie: { w: 3, rebuy: 1 }, madam: { w: 2, bring: 1 }, shark: { w: 2, pot: 1.1, othersBust: 0.75 },
      pro: { w: 2, hands: 3 },
    },
    nameShort: { tycoon: '陳董', boss: '王總', heir: 'Kevin', techie: '科技新貴', madam: 'Vivi', shark: 'Ace', pro: '老 K' },   // 開打時地圖上跳的短名字（全名看面板）
    treatHeat: 3, treatGapSec: 600,                    // 王總開大底池時請客：熱度 +3（10 分鐘一次，同主店）
    watcher: { streamer: { heat: 3 } },                // 直播主小葵在店裡：這場熱度 +3（她不上桌）
    suits: { joinChance: 0.5, minHandsLeft: 8, spade: { pot: 1.5, big: 2 }, diamond: { pot: 1.3, big: 3 },
             heart: { gather: 0.5, bring: 1, tip: 1.5 }, club: { pot: 0.85, afterSec: 60, takeMax: 1 } },
    combos: { rival: { ids: ['pro', 'shark'], big: 2 }, treat: { ids: ['tycoon', 'boss'], tip: 1.5 },
              duel: { ids: ['spade', 'diamond'], lastHand: 'mega' } },
    cap: { pot: 2, big: 4, tip: 1.5, heat: 6, hands: 34 },   // 疊加上限：底池倍率 ×2、大底池機率 ×4、打賞 ×1.5、單場熱度 +6、手數 34
    countLifetime: false, countIncomePerSec: false, countStoreBB: false, countFameHands: true, joinBbj: false,
    bigShowSec: 4, megaShowSec: 6,                     // 演出秒數（點一下可以跳過；演出時手數計時暫停）
  },
  // ===== 奧馬哈 2 號、短牌 2 號（企劃 16 第 125 節；其他數字照 omaha／shortdeck）=====
  second: {
    plo2: { name: '奧馬哈 2 號', firstName: '奧馬哈 1 號', kind: 'plo', costU: 400 },   // firstName＝開了 2 號之後，原本那張改叫什麼
    sd2:  { name: '短牌 2 號',   firstName: '短牌 1 號',   kind: 'sd',  costU: 600 },
    startTierOffset: -1,                       // 開桌盲注＝店內最高盲注的前一級，最低第 1 級
    arrivalMult: 0.85,                         // 來客倍率：只乘在 2 號，線上、離線都算；1 號不變
    shareVariants: true,                       // 5、6 張買一次，兩張奧馬哈桌共用
  },
  // 三公、妞妞桌色（老闆選 A：古銅、梅紫；美術規範 17-4）
  felt: { sg: { felt: '#6E4A1A', hi: '#8A5E24', line: '#FFC23D', tag: '#D9A441' }, nn: { felt: '#5E2450', hi: '#7A3068', line: '#FFC23D', tag: '#D07AC0' } },
  comingSoon: '即將開放',                    // 奧馬哈、短牌的位置先寫這個（P13c 才開；三公、妞妞 P13b 已開）

  // ===== 畫面文字（企劃第 90 節）=====
  text: {
    p1Ready: '隔壁的空店面要出租！整間店往左擴建一欄，餐飲區、娛樂區、撲克區都多一排位置。',
    p1Sub: '隔壁的空店面。蓋好後餐飲區、娛樂區、撲克區都多一排位置。',
    p1Done: '左側擴建一期完成！餐飲區可以蓋休息沙發區、咖啡甜點櫃，娛樂區可以開三公桌。往右滑就看得到。',   // P13b：改回企劃第 90 節原文
    p2Ready: '撲克區那一段也可以擴建了！蓋好就能開奧馬哈桌。',   // P13c：改回企劃第 90 節原文
    p2Done: '左側擴建二期完成！撲克區多了一排位置，可以開奧馬哈桌了。',
    // ---- P13c 奧馬哈、短牌（企劃第 90 節）----
    ploOpen: '奧馬哈桌：每人四張手牌，一定要用剛好兩張。底池大、手數慢，老 K 最愛。',
    plo56: '客人想玩更刺激的！奧馬哈桌可以改成 {n} 張手牌：人少也開得起來，大牌更常見。',   // {n}＝5 或 6（企劃原文「5 張（6 張）」）
    ploNote: '<b>4 張</b>：客人多時坐滿 9 人最賺｜<b>5 張</b>：8 人桌，中間｜<b>6 張</b>：3 人就能開，壞牌彩池最常開',
    sdOpen: '短牌桌：拿掉 2 到 5，同花比葫蘆大。六人桌、只下前注，節奏最快。',
    sdLock: '擁有第 8 張撲克桌開放',
    // ---- P13h 奧馬哈 2 號、短牌 2 號（企劃 16 第 124-3、130-2 節；購買面板小字照設計稿 mockup-left2）----
    fameLock: '名氣段位 {n} 開放（現在 {m}）', handsLock: '累計 {n} 萬手開放（現在 {k} 萬）', openLock: '先開{name}',
    plo2Open: '奧馬哈的客人坐不下了，再開一張吧！兩桌可以各選 4、5、6 張。',
    sd2Open: '短牌桌天天滿座，可以開第二張了。',
    plo2OpenLock: '條件都達成後，可以再開第二張奧馬哈桌。兩桌可以各選 4、5、6 張。',
    sd2OpenLock: '條件都達成後，可以再開第二張短牌桌。',
    ploShared: '{v}買過了，兩張奧馬哈桌都能用。',   // {v}＝「5 張」「6 張」「5 張、6 張」
    plo2Facts: [['張數', '1 號買過的 5、6 張，這桌直接能用'], ['客人', '不會搶走 1 號桌的客人']],
    sd2Facts: [['座位', '6 人'], ['客人', '不會搶走 1 號桌的客人']],
    fameNext: '之後累計 {list}手，左欄再開新桌',      // 名氣面板段位 6 的小字；{list}＝「35 萬、42 萬、50 萬」（照 column.unlock）
    // ---- P13i 天字號桌（企劃 16 第 130-2 節）----
    topLock: '{n} 張頂級 VIP 桌（現在 {m}）',
    svOpen: '最裡面那間包廂整理好了。國外大戶指名要在你店裡打一場超大的！',
    svOpenLock: '最裡面那間包廂還在整理。條件都做到，國外大戶就會來。',
    svDesc: '大戶自己對打，<b>誰贏誰輸都和店無關</b>。店收場地費、抽水，贏大底池的人還會打賞。',
    svFacts: [['誰能上桌', '只有大戶、受邀牌手、花色貴客'], ['什麼時候', '老闆在店裡才組局'], ['一場', '約 6 分鐘・一天最多 5 場']],
    svFirst: '老闆在店裡，大戶才肯來。天字號組局了，去看看！',
    svIdle: '下一局約 {t} 後・今晚 {n}／5 場', svIdleSoon: '大戶快到了・今晚 {n}／5 場', svGather: '組局中 {n}／6', svRun: '第 {h}／{H} 手', svEnded: '今晚散了，大戶明天再來（05:00）',
    svBig: '大底池！', svMega: '天價底池！', svTip: '打賞店裡 +{y}', svChips: '客人的籌碼',
    svEnd: '{who} 今晚手氣最旺！最大底池 {x}，店收 {y}',
    svAway: '你離開太久，天字號的大戶先散了。',
    svOffline: '大戶只在老闆在店裡時組局，離線不營業。',
    svTreat: '陳董和王總又在搶著買單了！', svDuel: '黑桃夫人對上方塊先生，最後一手全推了！', svRival: '老 K 對上 Ace，宿敵對決！',
    svClub: '梅花夫人把天字號的一位大戶請走了。',
    // ---- P13i 分店籌備牌（企劃 16 第 129 節；分店本身是 P17，這裡不寫價格、日期、好處）----
    branchTitle: '開分店', branchSub: '籌備中',
    branchBody: '在別的城市開第二間俱樂部。分店還在籌備，開放時會在這裡通知你。',
    branchLv6: '你的店已經是國際 VIP 俱樂部，下一站，新的城市！',
    branchPop: '分店籌備中',
    bbjOmahaLine: '奧馬哈桌：4 張四條 4 以上、5 張四條 8 以上、6 張四條 J 以上被打敗就開（四條要用手上的對子，至少 4 人）。',
    ploFacts: [['座位', '9 人（之後可改 5 張 8 人、6 張 6 人）'], ['每手', '15 秒・底池比德州大'], ['不算桌數', '開新桌價格、保險箱都不變']],
    sdFacts: [['座位', '6 人・3 人就開'], ['每手', '10 秒・只下前注'], ['不參加', '壞牌彩池（不提撥）']],
    coffeeBuilt: '阿杏的咖啡上桌了！娛樂桌的客人也會點，下午茶時段點得特別多。',
    sofaBuilt: '娛樂桌坐滿時客人會在沙發等位；撲克客人打累了也會休息一下再回來。',
    needBar: '先蓋飲料吧台（餐飲擴建區）',
    // ---- P13b 三公、妞妞（企劃第 90 節；面板小字照設計稿 e5～e7）----
    sgOpen: '三公桌：每人三張牌，J、Q、K 叫公，三張都是公最大。店當莊家，客人贏了抽 5% 佣金。',
    nnOpen: '妞妞桌：五張牌湊牛，牛牛最大一般牌。大戶最愛翻倍，起伏也最大。',
    sgFirst: '三公！三張公牌，這門閒家大贏。',
    nnFirst: '牛牛！',
    longRunSg: '長期來說，客人每下注 100，店平均賺約 <b>2.5</b>（全部來自贏家的 5% 佣金）。',
    longRunNn: '長期來說，客人每下注 100，店平均賺約 <b>2.6</b>（開放翻倍後約 3.2）。',
    sgSide: '客人可以加押「自己那門開出三公」，中了賠 90 倍，店每局多賺約 2 成。',
    nnSide: '35% 客人改押翻倍：牛七以上賠 2～5 倍，店每局多賺約 2.5 成，起伏也最大。',
    nnLock: '任一張撲克桌升到「頂級 VIP 桌」盲注開放',
    sgFacts: [['座位', '6 人（三門閒，每門 2 人）'], ['每局', '18 秒'], ['長期', '客人每下注 100，店賺約 2.5']],
    nnFacts: [['座位', '6 人'], ['每局', '22 秒'], ['客人', '陳董、王總、Kevin 愛來']],
  },
};

// P13b：三公、妞妞的客群權重併進娛樂桌客群（同一個客人 id；下注習慣 betMult 沿用 CONFIG_CASINO.guests）、6 席離線填座表
(function () {
  const G = CONFIG_CASINO.guests;
  Object.keys(CONFIG_LEFT.casinoGuests).forEach(id => { G[id] = Object.assign({ w21: 0, wBac: 0, betMult: 1 }, G[id] || {}, CONFIG_LEFT.casinoGuests[id]); });
  CONFIG_CASINO.casinoFill[6] = CONFIG_LEFT.casinoFill6;
})();

// ===== 路人客人（沒有名字的客人）與街坊圖鑑（企劃 docs/企劃/13_路人與第二批荷官.md 第 98 節；老闆 2026-12-18 決定）=====
// 路人的長相（24 種底子的髮型、上衣、配件）在 js/pixel.js 的 NPC_LOOKS；規則在 js/npc.js
const CONFIG_NPC = {
  enabled: true,
  // 全店唯一（老闆 12/18）：有名字的圖鑑角色整間店同時最多一位；抽到已在店裡的 → 一般客人改路人、
  // 大戶改抽別種不在店裡的大戶，大戶全都在店裡 → 來一位「無名大戶」（數值照原大戶、沒有名字、路人長相）
  uniqueNamed: true,
  eventExtra: ['m_pack', 'f_pack'],   // 事件一次叫好幾位同一個圖鑑角色（例：3 位觀光客）、他已在店裡時，多出來的改成這幾種路人
  share: 0.69,                 // 抽到非大戶、非傳說的圖鑑客人時，改成路人的機率（實際進門約 65% 是路人）
  idPrefix: 'npc:',            // 路人的客人種類 id＝'npc:底子id'（例：'npc:m_office'）
  bases: [   // id、小卡身分名、圖鑑格、權重（只在路人之間比）、時段偏好（時段機制解鎖後才套用，寫法同圖鑑客人）
    { id:'m_office',  name:'上班族',       cell:'office',  w:7, slotMult:{ '晚間':2, '傍晚':1.5 } },
    { id:'f_office',  name:'上班族',       cell:'office',  w:6, slotMult:{ '晚間':2, '傍晚':1.5 } },
    { id:'m_student', name:'大學生',       cell:'student', w:6, slotMult:{ '深夜':1.5 } },
    { id:'f_student', name:'大學生',       cell:'student', w:6, slotMult:{ '深夜':1.5 } },
    { id:'m_worker',  name:'工地師傅',     cell:'worker',  w:4, slotMult:{ '傍晚':2, '晚間':1.5 } },
    { id:'m_rider',   name:'外送小哥',     cell:'rider',   w:4, slotMult:{ '午後':1.5, '深夜':1.5 } },
    { id:'f_rider',   name:'外送小姐',     cell:'rider',   w:3, slotMult:{ '午後':1.5, '深夜':1.5 } },
    { id:'m_uncle',   name:'退休阿伯',     cell:'uncle',   w:6, slotMult:{ '早上':2, '午後':2, '深夜':0.3 } },
    { id:'m_jog',     name:'晨跑大叔',     cell:'jog',     w:3, slotMult:{ '早上':3, '_other':0.5 } },
    { id:'m_club',    name:'夜店潮男',     cell:'club',    w:3, slotMult:{ '深夜':3, '_other':0.3 } },
    { id:'f_club',    name:'夜店潮妹',     cell:'club',    w:3, slotMult:{ '深夜':3, '_other':0.3 } },
    { id:'m_pack',    name:'外國背包客',   cell:'pack',    w:3, slotMult:{ '午後':1.5 } },
    { id:'f_pack',    name:'外國背包客',   cell:'pack',    w:3, slotMult:{ '午後':1.5 } },
    { id:'m_mask',    name:'口罩大叔',     cell:'mask',    w:5, slotMult:{} },
    { id:'couple',    name:'情侶',         cell:'couple',  w:5, slotMult:{ '晚間':2 },
      pair:['m_couple','f_couple'], pairNames:['放閃男友','放閃女友'], sharePatience:true },   // 一次抽中＝兩人一起進門、上衣同色；圖鑑只算 1 次
    { id:'m_gamer',   name:'電玩宅',       cell:'gamer',   w:4, slotMult:{ '深夜':2, '凌晨':1.5 } },
    { id:'m_fisher',  name:'釣魚阿伯',     cell:'fisher',  w:3, slotMult:{ '凌晨':2, '早上':1.5 } },
    { id:'f_mom',     name:'買菜媽媽',     cell:'mom',     w:5, slotMult:{ '早上':1.5, '午後':2, '深夜':0.3 } },
    { id:'f_granny',  name:'阿嬤',         cell:'granny',  w:5, slotMult:{ '早上':2, '午後':1.5, '深夜':0.3 } },
    { id:'f_sport',   name:'運動女孩',     cell:'sport',   w:3, slotMult:{ '早上':2 } },
    { id:'f_auntie',  name:'跳舞阿姨',     cell:'auntie',  w:5, slotMult:{ '傍晚':2, '晚間':1.5 } },
    { id:'f_vendor',  name:'小吃攤老闆娘', cell:'vendor',  w:3, slotMult:{ '凌晨':2, '深夜':1.5 } },
    { id:'f_arty',    name:'文青',         cell:'arty',    w:5, slotMult:{ '午後':1.5, '晚間':1.2 } },
  ],
  // 阿桃姨揪團的朋友：100% 路人，只從這幾種抽（照上面權重）
  auntieLeader: 'auntie',
  auntieFriends: ['f_granny', 'f_auntie', 'f_mom', 'm_uncle'],
  casino: { w21:1, wBac:1, wSg:1, wNn:1, betMult:1 },   // 路人在娛樂桌的權重與下注習慣（同一般客人）
  codex: {
    tabNames: { regular:'常客', npc:'街坊' },
    need: 10,                       // 見過 10 次收錄
    perCollectU: 3,                 // 每收錄 1 格，一次性 +3U（不加抽水）
    sets: [                          // 收錄幾格給頭銜＋永久抽水（街坊全部加總最多 +1.0%）
      { n:6,  rake:0.003, title:'左鄰右舍' },
      { n:12, rake:0.003, title:'街頭巷尾' },
      { n:18, rake:0.004, title:'人氣里長', coinsU:30 },
    ],
    cells: [   // 順序＝圖鑑格順序；hint＝剪影提示；story＝收錄後一句介紹；pic＝代表頭像用哪個底子（seed 固定）
      { id:'office',  name:'上班族',       pic:['m_office'],  hint:'下班時間最常看到', story:'打完這手就回去回信……再一手。' },
      { id:'student', name:'大學生',       pic:['f_student'], hint:'深夜特別多',       story:'明天早八？那是明天的我要煩惱的事。' },
      { id:'worker',  name:'工地師傅',     pic:['m_worker'],  hint:'傍晚收工後會來',   story:'曬了一整天，坐下來吹冷氣最舒服。' },
      { id:'rider',   name:'外送員',       pic:['m_rider'],   hint:'午後和深夜比較常見', story:'送完最後一單，換我來點一手好牌。' },
      { id:'uncle',   name:'退休阿伯',     pic:['m_uncle'],   hint:'白天比較常來',     story:'退休以後，這裡就是我的辦公室。' },
      { id:'jog',     name:'晨跑大叔',     pic:['m_jog'],     hint:'只在一大早出現',   story:'跑完五公里，腦袋最清楚。' },
      { id:'club',    name:'夜店咖',       pic:['f_club'],    hint:'只在深夜出沒',     story:'續攤不一定要喝酒，來這裡也很嗨。' },
      { id:'pack',    name:'背包客',       pic:['m_pack'],    hint:'午後比較常見',     story:'旅遊書上沒寫，但這間店超好玩！' },
      { id:'mask',    name:'口罩大叔',     pic:['m_mask'],    hint:'隨時都可能出現',   story:'沒感冒啦，只是不想讓人看到我的撲克臉。' },
      { id:'couple',  name:'情侶檔',       pic:['m_couple','f_couple'], hint:'晚上常常成雙成對', story:'輸的人請宵夜，說好了喔！' },
      { id:'gamer',   name:'電玩宅',       pic:['m_gamer'],   hint:'越晚越多',         story:'機率我都算過了，問題是牌不聽話。' },
      { id:'fisher',  name:'釣魚阿伯',     pic:['m_fisher'],  hint:'凌晨和清晨出沒',   story:'今天魚不咬，換牌來咬。' },
      { id:'mom',     name:'買菜媽媽',     pic:['f_mom'],     hint:'午後最常見',       story:'菜買好了，玩到孩子補習下課就走。' },
      { id:'granny',  name:'阿嬤',         pic:['f_granny'],  hint:'白天比較常來',     story:'阿嬤年輕時也是牌桌高手喔。' },
      { id:'sport',   name:'運動女孩',     pic:['f_sport'],   hint:'早上比較常見',     story:'運動完來動動腦，剛剛好。' },
      { id:'auntie',  name:'跳舞阿姨',     pic:['f_auntie'],  hint:'傍晚跳完舞會來',   story:'姊妹們跳完舞，都說要來這裡坐坐。' },
      { id:'vendor',  name:'小吃攤老闆娘', pic:['f_vendor'],  hint:'收攤後的半夜',     story:'今天生意好，收攤來犒賞自己。' },
      { id:'arty',    name:'文青',         pic:['f_arty'],    hint:'午後和晚上',       story:'這裡的燈光好有感覺，我要拍起來。' },
    ],
    picSeed: 4242,                  // 街坊代表頭像的 seed：每格用「picSeed＋格子序號」，換數字就換一批臉
  },
  lines: {   // 點路人小卡的台詞（企劃 98-7；每句 ≤ 9 個字）
    cellLineChance: 0.4,            // 坐著／剛進門時改抽身分專屬台詞的機率
    lateChance: 0.5,                // 深夜、凌晨時段改抽「深夜」組的機率
    lateSlots: ['深夜', '凌晨'],
    leavingStayRatio: 0.1,          // 停留剩不到 10% 算「要離開」
    walkIn:  ['下班來放鬆一下', '第一次來，有點緊張', '今天只帶一點點', '哇，店好漂亮', '朋友推薦來的', '今天來試試手氣'],
    queue:   ['等好久喔…', '朋友說這裡很熱鬧', '還有位子嗎？', '先看看就好', '前面還有幾位？', '聽說這間很紅'],
    seated:  ['今天手氣應該不錯', '剛剛那手好可惜', '再一手就走…', '這桌好熱鬧', '荷官發牌好快', '這杯茶不錯', '這手我先棄牌', '底池越來越大了'],
    late:    ['再一手就去睡…', '明天還要上班耶', '越晚越有精神', '宵夜要吃什麼？', '天都快亮了'],
    leaving: ['今天玩得很開心', '明天再來！', '肚子餓了，先走囉', '下次帶朋友來'],
    giveup:  ['等太久了，先走', '位子都滿了啦', '下次再來排'],
    byCell: {
      office:['主管別再打來', '今天終於準時下班'], student:['明天早八…', '報告還沒寫完'], worker:['今天曬一整天', '收工囉！'],
      rider:['等等還有一單', '這單送完就休息'], uncle:['退休就是爽', '老伴叫我早點回'], jog:['跑完來暖暖腦', '流完汗來一場'],
      club:['續攤來這裡', '那邊音樂太吵了'], pack:['台灣好好玩！', '這個遊戲我會'], mask:['最近有點感冒', '咳…沒事沒事'],
      couple:['寶貝幫我看牌', '輸了請吃宵夜'], gamer:['比打電動刺激', '機率我算過了'], fisher:['今天沒釣到魚', '魚不咬，牌來咬'],
      mom:['菜買好了，玩一下', '孩子還在補習'], granny:['孫子叫我來看看', '阿嬤也會打牌喔'], sport:['運動完來放鬆', '今天練腿好痠'],
      auntie:['跳完舞來坐坐', '姊妹們等等就來'], vendor:['收攤了來玩一下', '今天生意不錯'], arty:['這裡燈光好好看', '拍張照當素材'],
    },
  },
  hints: {
    lowerNeed: '收錄門檻調低了，{n} 位客人直接成為常客！',
    npcCollect: '街坊收錄：{name}',
    npcTitle: '街坊頭銜「{title}」：抽水永久 +{rake}%',
    guestLabel: '客人',             // 沒開圖鑑（P4 關掉）時小卡寫的身分
  },
};
// 圖鑑門檻調整（企劃 98-8：有名字的客人出現次數變成約 31%，門檻調低補償）
CONFIG_P4.guests.collectNeed.common = 3;     // 原本 5
CONFIG_P4.guests.collectNeed.uncommon = 2;   // 原本 3
// ===== M3 背景音樂（老闆 2026-12-19：遊戲放 4 首、玩家自己選、預設開）=====
// 音樂設定（開關、選哪首、音量）只存在這台裝置（localStorage「<存檔 key>_music」），不放進遊戲存檔、不上雲端
const CONFIG_MUSIC = {
  defaultOn: true,          // 新玩家預設開：第一次點畫面任何地方就開始放（瀏覽器規定要先點一下才有聲音）
  defaultTrack: 'jazz',     // 預設曲目：爵士酒廊（'cycle' 是「輪流播放」）
  defaultVolume: 0.6,       // 預設音量（0～1）；設定區的滑桿是 0～100
  // 曲目在設定區顯示的順序、中文名稱、一句風格說明（id 要對到 js/music.js 的曲子）
  tracks: [
    { id: 'jazz', name: '爵士酒廊', desc: '慵懶鋼琴爵士，刷子鼓輕輕掃' },
    { id: 'bossa', name: '波沙諾瓦', desc: '尼龍吉他輕刷和弦，輕鬆不搶戲' },
    { id: 'swing', name: '大樂團搖擺', desc: '熱鬧的大樂團，薩克斯風齊奏' },
    { id: 'lofi', name: 'Lo-fi 放鬆', desc: '溫暖電鋼琴＋鬆鬆的鼓，適合掛機' },
  ],
  cycle: { name: '輪流播放', desc: '4 首每首放完一輪就換下一首' },
  cycleCheckSec: 2,         // 輪流播放時，每 2 秒看一次這首放完了沒
  // 聖誕歌（老闆 2026-12-25）：日期共用下面的 CONFIG_XMAS（on、from、to）。期間內選單才看得到這首；
  // 玩家沒自己選過曲目時預設放它，選過別首就照玩家的；過了期間自動隱藏、回到原本預設
  xmasTrack: { id: 'xmas', name: '聖誕鈴聲', desc: '叮叮噹的鐘聲＋鋼琴，雪橇鈴輕輕搖（聖誕限定）' },
};

// ===== P13i 店貓（企劃 18 第 146～159 節；美術規範第 26 節）=====
// 測試期間只有事件 #46「正式收編」送的橘貓（免費、純外觀：不加收入、名氣、熱度、防守，也不影響踢館）
// 貓的走動、擼貓都只在畫面上，不寫進存檔；存檔只記「有沒有收編、誰在上班」（js/cat.js）
const CONFIG_CATS = {
  enabled: true,
  maxShown: 3,               // 店裡同時最多幾隻（之後有別的品種才用得到）
  // 走動（企劃 152-2）：走 8～15 秒 → 坐 10～20 秒 → 一半機會睡 60～120 秒；每 3～6 分鐘換一區
  walkSec: [8, 15], sitSec: [10, 20], sleepChance: 0.5, sleepSec: [60, 120], zoneSec: [180, 360],
  walkPxPerSec: 4,           // 走路速度（地圖小格／秒）：店裡閒晃的人一半（設計稿 mockup-cats 也是這個速度）
  trotPxPerSec: 8,           // 換地方時小跑步的速度（走出畫面、走進畫面、趕去客人旁邊）
  edgeX: { left: -22, right: 198 },   // 換區走到這裡就完全看不到了（D 區走左邊的畫面邊緣、B 區走右邊的畫面邊緣）
  // 玩家看著時，B 區（地上）和 C 區（圍板）之間用跳的：中間踩一下接待櫃檯 desk（x、離場景底部多少）；一跳幾格、櫃檯上停幾格、跳多高
  jump: { desk: [165, -35], ticks: 4, rest: 4, up: 4 },
  nearPx: [14, 18],          // 走路的人離貓這麼近（x、y）就停下坐好；人永遠先走
  // 點貓（企劃 152-3、159）
  hitPx: 44,                 // 點擊範圍（螢幕 px，正方形）；按鈕、分店牌、心願泡泡、客人、牌桌都比貓優先
  tapPetMs: 1000,            // 點一下：坐好瞇眼＋「喵」泡泡多久
  plateMs: 2500,             // 名牌顯示多久（泡泡收起來後再留 1.5 秒）
  tapHeartGapSec: 0.6,       // 連點：愛心最快每 0.6 秒一顆
  // 擼貓（企劃 159；畫面照美術規範 26-7）：純裝飾，不加錢、不加人氣，不影響客人停留和牌局速度
  petCat: {
    bossChance: 0.33,        // 老闆每巡完一圈，約三分之一機會去摸貓
    bossLapStops: 3,         // 巡「一圈」＝停下看牌幾次（桌子比這個多就用桌數）
    bossCatGapSec: 90,       // 同一隻貓，老闆至少隔 90 秒才再摸
    bossSec: 2.5,            // 老闆蹲下摸多久
    bossHeartsSec: [0.4, 1.1, 1.9],
    bossTripPxPerTick: 3,    // 老闆特地走過去的速度（每 125ms 幾格；巡桌是 1）
    bossMaxTripPx: 700,      // 離貓太遠（走道總長超過這個）這一圈就不去，免得一趟走太久（700 格約 30 秒）
    // 客人摸貓（老闆 2026-12-27：每 2～5 分鐘至少一次；老闆人物摸的、玩家點的不算），同時最多 1 組
    guestGapSec: [130, 235], // 上次摸完後，下一次排在第幾秒（隨機）。要留時間給「門口在忙、走到一半讓路」，所以最多不要排到 300
    guestGapMaxSec: 300,     // 最長不超過幾秒（拿來算「還有沒有時間繞去沙發、讓老闆先摸」，真正的保證靠上面留的時間）
    bossSpareSec: 40,        // 老闆先摸的話，至少還要留這麼多秒給客人
    prepSec: 40,             // 客人出發前幾秒，貓先去摸得到的地方（大門左右、沙發客人旁邊）
    prepShareA: 0.4,         // 那時去大門左邊（A）的機會；其他去大門右邊（B，有小墊子可以睡）
    sofaDetourSec: 110,      // 玩家看著沙發區時，剩下的時間比這個多才繞去沙發給客人摸
    leaveAfterPet: 0.5,      // 摸完後，貓在 5～20 秒內換個地方的機會（才不會一直待在門口）
    guestSec: 2,
    guestHeartsSec: [0.4, 1.1],
    guestTripPxPerTick: 4,   // 逛店客人走過去的速度（和進門客人一樣 32 格／秒）
    giveUpSec: 3,            // 路上被進出的客人擋住超過 3 秒就放棄走回去
    passSec: 1,              // 前面是慢慢走的服務生：等 1 秒就直接走過去（會疊到約 1 秒）
    doorWaitSec: 10,         // 門口有客人進出：最多晚 10 秒出發，之後照樣走（路上還是會讓客人）
    retrySec: 1,             // 時機不對（客人在進出、老闆正在摸）→ 過幾秒再看一次
    maxAtOnce: 1,
  },
  // 貓在哪裡（美術規範 26-3；主店座標，x＝含外框的左緣、y＝腳底，H＝場景高）
  // A 大門左邊、B 大門右邊（接待櫃檯下面，有小墊子）、C 右邊施工圍板上緣（只走和坐，不睡）
  // D 休息沙發區（蓋好才有）：left＝用左欄自己的座標；走地毯 x 8～110、腳底 y 112；睡沙發空位 seats（第 1～4 位的 x）、腳底 seatFoot
  zones: {
    A: { x0: 59, x1: 73, dy: -19 },
    B: { x0: 164, x1: 178, dy: -1, cushion: [171, -6] },
    C: { x0: 165, x1: 178, dy: -57, noSleep: true },
    D: { x0: 8, x1: 110, left: true, y: 112, seats: [14, 36, 74, 96], seatFoot: 92 },
  },
  // 蓋了休息沙發區以後，換區時各區被選到的機會（數字越大越常去；現在待的那區不算）。B、C、D 優先，A 少一點但要留著：逛店、排隊的客人只摸得到 A 區的貓
  zoneWeightSofa: { A: 2, B: 3, C: 3, D: 3 },
  wideCut: { mainecoon: 4, ragdoll: 2, british: 1, sphynx: 1 },   // 比較寬的貓：右界往內縮幾格
  // 14 種（企劃 155、148；長相照美術規範 26-2）。code＝公開資料 lf 的 ;c 段用的一個字（不能改）
  breeds: [
    { id: 'orange', name: '橘貓', nick: '同花', grade: 'story', code: '0', meow: '喵' },
    { id: 'black', name: '黑貓', nick: '煤炭', grade: 'rare', code: '1', meow: '…喵' },
    { id: 'white', name: '白貓', nick: '湯圓', grade: 'rare', code: '2', meow: '喵～' },
    { id: 'tabby', name: '虎斑貓', nick: '烏龍', grade: 'rare', code: '3', meow: '喵喵' },
    { id: 'tuxedo', name: '燕尾服貓', nick: '領結', grade: 'rare', code: '4', meow: '喵。' },
    { id: 'cow', name: '乳牛貓', nick: '鮮奶', grade: 'rare', code: '5', meow: '喵！' },
    { id: 'calico', name: '三花貓', nick: '麻糬', grade: 'rare', code: '6', meow: '哼喵' },
    { id: 'tortie', name: '玳瑁貓', nick: '芝麻', grade: 'rare', code: '7', meow: '咕嚕' },
    { id: 'siamese', name: '暹羅貓', nick: '拿鐵', grade: 'epic', code: '8', meow: '喵嗷—' },
    { id: 'british', name: '英國短毛貓', nick: '麻吉', grade: 'epic', code: '9', meow: '唔喵' },
    { id: 'bengal', name: '孟加拉豹貓', nick: '閃電', grade: 'epic', code: 'a', meow: '嘎喵' },
    { id: 'ragdoll', name: '布偶貓', nick: '棉花', grade: 'epic', code: 'b', meow: '嗚喵' },
    { id: 'mainecoon', name: '緬因貓', nick: '大王', grade: 'legendary', code: 'c', meow: '啾？' },
    { id: 'sphynx', name: '無毛貓', nick: '毛衣', grade: 'legendary', code: 'd', meow: '冷喵' },
  ],
  nickMaxUnits: 12,          // 名字 1～12 格（6 個中文字）。公開資料 lf 的 ;n 段最多放 12 格（js/cat.js encName），要加長得一起改
  // 店貓頁、俱樂部分頁那一列的字（js/catui.js）
  text: {
    working: '上班中', resting: '休息中', toWork: '來上班', toRest: '去休息', rename: '改名',
    workNote: '牠會在店裡走動，點一下會喵。蓋了休息沙發區，牠也會去沙發上睡覺。',
    restNote: '休息的時候不會出現在店裡，朋友來參觀也看不到。隨時可以叫牠回來。',
    wentWork: '{name}來上班了', wentRest: '{name}去休息了',
    renameSub: '點牠時會看到名字，來參觀的朋友也看得到',
    dupName: '已經有貓叫這個名字了',
    empty: '店裡現在沒有貓。',
  },
};

// ================= T6 回報問題、GM 來信（docs/測試後台與存檔帶上架.md A1、A2；畫面 docs/美術規範.md 22-7）=================
// 每天 5 則、10～1000 字、截圖大小由 firestore.rules 擋（這裡改了規則也要一起改，否則送出會被拒）
const CONFIG_FB = {
  perDay: 5,                 // 一天最多幾則（規則的文件 ID 只開 _0～_4；跟踢館派遣票一樣早上 5:00 換日）
  textMin: 10,               // 最少幾個字（少於這個送出鈕變灰）
  textMax: 1000,             // 最多幾個字
  imgLong: 1000,             // 截圖長邊縮到幾像素（手機直式截圖約 460×1000）
  imgMaxChars: 270000,       // 截圖（JPG 轉成文字）最長幾個字：規則上限 280,000，留一點空間；約等於 200KB
  mailPollMin: 30,           // 幾分鐘查一次有沒有新信（只查「未讀」那幾封；沒有新信只算 1 次讀取）。開「GM 來信」時一定重查
  mineCacheMin: 10,          // 「我的回報」讀過後幾分鐘內不重讀（送出後直接加進清單，不用重讀）
  mailN: 30,                 // GM 來信最多列幾封（新的在上）
  mineDays: 10,              // 「我的回報」只列最近幾天（遊戲日）：一天最多 5 則，所以最多 50 則、50 次讀取；也用來算今天用掉幾格
  // 類別：key 要和規則的 kind 一樣。付費問題（pay）上架後才開，規則也要一起加
  kinds: [
    { k: 'bug', name: '錯誤 bug', short: '錯誤', color: '#E04A3A' },
    { k: 'idea', name: '建議', short: '建議', color: '#4CAF50' },
    { k: 'report', name: '檢舉玩家', short: '檢舉', color: '#F08A2E' },
    { k: 'other', name: '其他', short: '其他', color: '#9B59D0' },
  ],
  // T9 停權中只能送這一種（規則：停權中只放行 kind 'appeal'）；沒停權時不出現在類別裡
  appeal: { k: 'appeal', name: '停權申訴', short: '申訴', color: '#D9A441' },
};

// ===== T8 線上公告、T9 停權說明（js/live.js；docs/測試後台與存檔帶上架.md A1、A2）=====
const CONFIG_LIVE = {
  pollMin: 30,                       // 幾分鐘重讀一次公告和自己的停權（併在 GM 來信的輪詢；開遊戲時各讀 1 次）
  titleMax: 40,                      // 公告標題最多幾個字（後台也是這個數字）
  bodyMax: 500,                      // 公告內容最多幾個字
  seenKey: 'pokerclub_live_seen',    // 看過哪一則公告（標題＋內容的指紋；內容改了才再顯示）
  banSeenKey: 'pokerclub_ban_seen',  // 停權說明看過哪一次（停權時間＋到期；被重新停權會再跳）
};

// ===== P13k 今晚主桌（規則 js/maintable.js；企劃 docs/企劃/21_今晚主桌.md 第 184～187、193-2 節）=====
// 畫面 js/maintableui.js、存檔和加成 js/mtgame.js、地圖入口 js/mtentry.js。總開關關著時玩家什麼都看不到，收入、存檔也不受影響
const CONFIG_MAINTABLE = {
  // 總開關，三種寫法：
  //   false＝還沒開過：玩家什麼都看不到，收入、存檔和以前一樣
  //   true＝打開
  //   'close'＝開過之後要收起來（企劃 194-4 收攤模式）：加成照樣用完，剩下的場次換成小費，筆記和紀錄留著
  // ★ 開過（true）以後要關，一定寫 'close'，不可以改回 false：存檔版本會跟著變小，玩家的存檔會被當成「比網頁新」，全部被擋在門外
  // 存檔版本自動跟著這裡變（見這一塊的最後一行），不用另外改。自己電腦測試：網址加 ?debug=1&mt=1 打開、mt=0 關掉
  enabled: true,         // 老闆 2026-12-31 決定和事件卡一起上線打開；之後要關只能寫 'close'
  unlockFameLv: 2,           // 名氣段位幾開放
  guests: 9,                 // 每場來幾位客人
  seats: 6,                  // 挑幾位坐上主桌
  returnMax: 3,              // 上一場坐過的 6 位，這場最多幾位會再來（0～3 隨機）
  chargeHours: 8,            // 幾小時補 1 場
  chargeMax: 3,              // 場次最多存幾場（第一次開放直接給滿）
  segMax: 3,                 // 加成最多排隊幾段
  segHours: 8,               // 每段加成幾小時（只算營業時間）
  points: { pick: 70, cards: 20, momentHit: 10, momentMiss: 4 },   // 選人滿分、牌局滿分、臨場選對／選別的
  // 1～5 星：總分幾分以上、牌桌收入（撲克桌抽水＋娛樂桌）多多少（0.14＝14%）、小費幾個 U（js/price.js 的穩定價格單位）
  stars: [
    { min: 0,  rate: 0,    tipU: 2 },
    { min: 35, rate: 0.02, tipU: 4 },
    { min: 52, rate: 0.07, tipU: 6 },
    { min: 70, rate: 0.14, tipU: 8 },
    { min: 90, rate: 0.20, tipU: 10 },
  ],
  addCapWithRepute: 0.30,    // 主桌＋好口碑相加最多多賺多少
  totalCap: 1.5,             // 方針 ×（1＋好口碑＋主桌）最多幾倍
  wish: 5,                   // 心願：想同桌兩位都坐下 +5、不想同桌兩位都坐下 −5
  duo: 2,                    // 主桌筆記：每對特別合的 +2
  hands: 12,                 // 一場打幾手
  show: 3,                   // 挑最精彩的幾手給玩家看
  maxDeal: 60,               // 最多發幾次牌（進場或攤牌不到 2 人的不算，要重發）
  momentAfter: 1,            // 第幾手播完後出現關鍵時刻
  closeTipU: 6,              // 收攤時每場沒用完的場次換多少小費（U）
  // 剛開放時的先後（190-1，算畫面開著的秒數，從開放那一刻起）：幾秒後指著入口；第一次的方針視窗等「第一場收下後 60 秒」或「開放後 5 分鐘」；第一封信封 6 分鐘後
  // teachMin＝教學泡泡至少留幾秒，之後點任何地方就收掉
  guide: { hintSec: 20, policyAfterSec: 60, policyMaxSec: 300, envSec: 360, teachMin: 2.5 },

  // 客人個性（184-2；代號和 design/mockup-maintable.html 的小圖一樣）
  traits: { calm: '沉穩', newb: '新手', bold: '敢拚', quiet: '安靜', talk: '話多', rich: '大方', pro: '高手' },
  // 會來主桌的 19 位：short 短名、t 兩個個性、lv 名氣段位幾以上才會來（id 和圖鑑一樣）
  people: [
    { id: 'clerk',    short: '小陳',     t: ['calm', 'newb'],  lv: 1 },
    { id: 'student',  short: '阿哲',     t: ['bold', 'newb'],  lv: 1 },
    { id: 'teacher',  short: '林伯',     t: ['quiet', 'calm'], lv: 1 },
    { id: 'driver',   short: '阿明',     t: ['talk', 'calm'],  lv: 1 },
    { id: 'techie',   short: '科技新貴', t: ['rich', 'quiet'], lv: 1 },
    { id: 'owl',      short: 'Momo',     t: ['quiet', 'bold'], lv: 1 },
    { id: 'mom',      short: '美玲',     t: ['talk', 'newb'],  lv: 1 },
    { id: 'prof',     short: '教授',     t: ['quiet', 'pro'],  lv: 1 },
    { id: 'auntie',   short: '阿桃姨',   t: ['talk', 'bold'],  lv: 1 },
    { id: 'ol',       short: '小琪',     t: ['talk', 'pro'],   lv: 1 },
    { id: 'nurse',    short: '小婷',     t: ['calm', 'newb'],  lv: 1 },
    { id: 'streamer', short: '小葵',     t: ['talk', 'bold'],  lv: 1 },
    { id: 'pro',      short: '老 K',     t: ['pro', 'calm'],   lv: 1 },
    { id: 'tourist',  short: '觀光客',   t: ['rich', 'newb'],  lv: 1 },
    { id: 'boss',     short: '王總',     t: ['talk', 'rich'],  lv: 1 },
    { id: 'heir',     short: 'Kevin',    t: ['bold', 'rich'],  lv: 1 },
    { id: 'shark',    short: 'Ace',      t: ['pro', 'bold'],   lv: 1 },
    { id: 'tycoon',   short: '陳董',     t: ['rich', 'calm'],  lv: 4 },
    { id: 'madam',    short: 'Vivi',     t: ['quiet', 'rich'], lv: 4 },
  ],
  // 看得出來的關係（184-3，小抄全部寫明）：同桌每兩個人比一次，符合幾條算幾條
  rules: [
    { a: 'talk',  b: 'talk',  v: 1.5,  text: '聊開了' },
    { a: 'pro',   b: 'pro',   v: 2.5,  text: '棋逢對手' },
    { a: 'bold',  b: 'rich',  v: 2,    text: '越打越大' },
    { a: 'calm',  b: 'newb',  v: 2,    text: '有人慢慢教' },
    { a: 'quiet', b: 'quiet', v: 1,    text: '各自專心' },
    { a: 'talk',  b: 'quiet', v: -2.5, text: '嫌吵' },
    { a: 'pro',   b: 'newb',  v: -2.5, text: '新手被電慘了' },
    { a: 'calm',  b: 'bold',  v: -1.5, text: '步調不合' },
  ],
  // 主桌筆記：藏起來的 15 對，全部是「特別合」（184-4）。存檔存的是 'a+b'，順序就照這裡，不要改
  duos: [
    ['clerk', 'ol'],       ['pro', 'shark'],     ['tycoon', 'streamer'],
    ['teacher', 'student'], ['mom', 'auntie'],   ['nurse', 'driver'],
    ['prof', 'techie'],    ['owl', 'streamer'],  ['boss', 'madam'],
    ['techie', 'tourist'], ['driver', 'mom'],    ['owl', 'nurse'],
    ['teacher', 'auntie'], ['heir', 'shark'],    ['boss', 'clerk'],
  ],
  // 今晚目標（184-5）：每位客人的每個個性各算一次。love 最愛、like 也不錯、bad 不搭
  goalPoints: { love: 2, like: 1, bad: -1 },
  goals: [
    { id: 'pot', text: '客人想看大底池', love: ['bold', 'rich'], like: ['newb'],         bad: ['calm'] },
    { id: 'fun', text: '今晚要熱熱鬧鬧', love: ['talk'],         like: ['newb', 'bold'], bad: ['quiet', 'pro'] },
    { id: 'pro', text: '想看高手對決',   love: ['pro', 'calm'],  like: ['quiet'],        bad: ['newb', 'talk'] },
  ],
  // 關鍵時刻：每場 1 次，不和上一場重複。opts、say 的代號＝goals 的 id（pot 大底池／fun 熱鬧／pro 高手對決）
  // who：甲乙怎麼挑（第 186 節）。say＝選完的那一句反應
  moments: [
    { id: 'leave', who: 'cold', text: '{甲}連著幾手沒牌，有點悶。',
      opts: { pot: '換一位荷官，轉轉運', fun: '送杯飲料，陪著聊兩句', pro: '請先休息一手，靜一靜' },
      say:  { pot: '新荷官一坐下，{甲}精神都來了！', fun: '聊著聊著，{甲}也跟著笑了。', pro: '{甲}喝口水，靜下心來等下一手。' } },
    { id: 'allin', who: 'any', text: '{甲}推出一大疊籌碼！大家都站起來看。',
      opts: { pot: '請大家圍過來看', fun: '帶頭拍手起鬨', pro: '請大家退後，安靜一點' },
      say:  { pot: '大家全圍過來，盯著那堆籌碼！', fun: '掌聲一波接一波，{甲}笑得好大聲！', pro: '全場安靜下來，只聽得到籌碼聲。' } },
    { id: 'argue', who: 'pair', text: '{甲}和{乙}還在聊剛剛那手，越講越大聲。',
      opts: { pot: '說「下一手分高下」', fun: '開個玩笑，請兩位喝茶', pro: '請荷官把規則再說一次' },
      say:  { pot: '兩位都坐直了，旁邊的人也跟著緊張！', fun: '兩位都笑了，氣氛一下子鬆開。', pro: '荷官講得清清楚楚，兩位都點頭。' } },
    { id: 'crowd', who: 'any', text: '隔壁桌的客人跑來看{甲}打牌，走道都滿了。',
      opts: { pot: '搬椅子來，大家一起看', fun: '大家一起拍張合照', pro: '留條走道，請大家小聲' },
      say:  { pot: '椅子一擺好，{甲}坐得更挺了！', fun: '喀嚓一聲，每個人都笑開了！', pro: '走道空出來，牌桌又靜了下來。' } },
    { id: 'think', who: 'any', text: '{甲}想了好久，還沒決定要不要跟。',
      opts: { pot: '請荷官把底池攤開來看', fun: '帶大家小聲喊加油', pro: '請大家別催，慢慢想' },
      say:  { pot: '籌碼一攤開，旁邊的人都「哇」了一聲！', fun: '一聲聲加油，{甲}自己先笑出來。', pro: '沒有人說話，{甲}點點頭，想清楚了。' } },
    { id: 'cheer', who: 'winner', text: '剛剛那手收到籌碼，{甲}開心得哼起歌來。',
      opts: { pot: '請大家再看一次那手牌', fun: '跟著一起哼', pro: '輕輕說：下一手要開始了' },
      say:  { pot: '大家湊過來看，連連說精彩！', fun: '整桌跟著哼，連荷官都在笑！', pro: '{甲}收起歌聲，專心看下一手。' } },
  ],
  // 牌局（185-2）。底池單位都是「大盲」；牌型比大小、牌型名稱用 js/handeval.js
  play: {
    lowRank: 0.7, pair: 9, suited: 2, nearGap: 2, near: 1.5,   // 手牌分＝大的點數＋小的 ×0.7（2＝0…A＝12）；對子、同花、相差 ≤2 再加
    enter: 13.5,                                               // 進場門檻
    enterMods: [                                               // 個性改門檻：有其中任何一種就加一次（老 K 又高手又沉穩也只 +2）
      { any: ['calm', 'pro'], v: 2 }, { any: ['bold'], v: -3 }, { any: ['newb'], v: -2 },
    ],
    potBase: 1.5, potPer: 3,                                   // 起始底池＝1.5＋進場人數 ×3
    stayShare: 0.2,                                            // 牌型分數要有最大那位的幾成才留下（而且至少一對）
    boldCall: 0.35,                                            // 敢拚的人硬跟的機率
    bet: [0.16, 0.22, 0.30],                                   // 翻牌、轉牌、河牌的注碼（底池的幾倍，乘上人數）
    betMaxPeople: 3,                                           // 注碼最多算幾個人
    betBig: 1.3, betHigh: 0.4, betBold: 1.25, betRich: 1.3,    // 最大牌兩對以上、只有高牌、留下的人有敢拚、有大方
    funMax: 9,                                                 // 3 手精彩度滿分（每手 0～3），換算成牌局分用
  },
  // 第一場固定這一組（190-2，牌照樣隨機）。w：[想, 同桌的對象, 不想, 同桌的對象]
  first: { g: 'pot', n: ['heir', 'boss', 'tourist', 'student', 'shark', 'teacher', 'driver', 'mom', 'pro'], w: ['teacher', 'student', 'mom', 'boss'] },

  // 結算的「為什麼」怎麼挑（183-3）：最多 max 行、其中「少拿」最多 lessMax 行；最愛的客人幾位以上才算；牌局幾分以上／以下要提
  why: { max: 3, lessMax: 2, loveMin: 3, cardsGood: 16, cardsLow: 9 },
  // 亮牌（183-2）：照規則最多先放幾位贏家、不到幾位就照牌的大小補
  openMax: 3,
  // 畫面節奏（秒）。step＝翻 3 張、第 4 張、最後一張各停多久才自動到下一步；flip＝逆轉多停多久；potUp＝底池數字往上跳多久
  // guard＝換畫面後多久內不理點擊（連點「加快」不會把結果、關鍵時刻的反應點掉）
  pace: { step: [3.4, 3.2, 3.2], flip: 0.8, potUp: 0.5, guard: 0.4, starFrom: 0.3, starGap: 0.35 },

  // 全部文字（企劃 21 第 197-2 節，照抄）。{ } 由 js/maintableui.js 換掉；英文、數字和中文之間的半形空格也是那邊補
  text: {
    // ---- 地圖入口、加成小條 ----
    entry: { name: '今晚主桌', charge: '{n} 場', hour: '{n} 小時後', min: '{n} 分後', full: '已排滿', resume: '繼續', offline: '等連線' },
    entryTap: {   // 變灰時點下去的小提示
      wait: '下一場還要 {時間}，客人正在路上。', full: '加成已排滿，還剩 {時間}。場次幫你留著。', offline: '還沒連上網路，連上就能開打。場次幫你留著。' },
    buff: { rate: '主桌 +{n}%', left: '剩 {時:分}', leftLong: '剩 {n} 小時' },
    panel: { title: '今晚主桌的加成', now: '牌桌收入 +{n}%', left: '還有 {時間}', scope: '高額桌、天字號、彩池、餐飲不算', nextTag: '接著', next: '{星} 星・牌桌收入 +{n}%', nextLen: '8 小時',
      free: '還可以再排 {n} 段', full: '3 段都排滿了', note: '店裡有在賺錢時才會倒數。離開太久、收入停了，加成也會停著等你。',
      go: '再開一桌（還有 {n} 場）', goResume: '繼續今晚主桌', goWait: '下一場 {時間}後', goFull: '用完一段才能再開', goOffline: '等連線…' },

    offline: { name: '今晚主桌', star: '{n} 星', gain: '多賺 {錢}' },   // 「歡迎回來」多的那一行（187-5）

    // ---- 選人 ----
    pick: { title: '今晚主桌', sub: '9 位客人，挑 6 位上桌', goal: '今晚目標：', love: '最愛', bad: '不搭', together: '同桌了',
      seated: '已入座', empty: '空位', sum: ['合得來 {n}', '合不來 {n}'], all: '看全部', less: '收起來', note: '主桌筆記：很合',
      hint: '點一下請客人入座，再點一次請客人離開。坐下 2 位以後，這裡會寫誰和誰合不合。',
      none: '目前沒有特別合，也沒有不合。', sixFull: '6 位坐滿了，先請一位離開', cheat: '小抄', lack: '還差 {n} 位', go: '開打', wait: '等連線…', saveFail: '存檔沒成功，請再按一次開打' },
    // 心願：想同桌 want[id]、不想同桌 nope[id]，id＝people 的 id（說話的人）；{乙}＝對象
    wishWant: '想跟{乙}坐，{話}。', wishNope: '別讓我跟{乙}坐，{話}。',
    want: { clerk: '一起放鬆一下', student: '學幾招', teacher: '教幾招', driver: '聊聊路況', techie: '安靜打幾手', owl: '找找靈感', mom: '沾點好運', prof: '算算機率', auntie: '比較熱鬧',
      ol: '下班聊一聊', nurse: '剛下班放鬆', streamer: '一定很好玩', pro: '過個兩招', tourist: '交個朋友', boss: '熱鬧一下', heir: '看誰敢拚', shark: '比個高下', tycoon: '喝杯好茶', madam: '交換心得' },
    nope: { clerk: '我會緊張', student: '我會分心', teacher: '想靜一靜', driver: '怕聊過頭', techie: '想太多', owl: '靈感會跑', mom: '我會笑場', prof: '我會算錯', auntie: '會顧著聊',
      ol: '今天累了', nurse: '我想放空', streamer: '我會害羞', pro: '會手癢', tourist: '我會怕生', boss: '會搶著講', heir: '我會衝動', shark: '會太認真', tycoon: '想低調點', madam: '想清靜點' },

    // ---- 剛開放（190-1）：段位 2 慶祝畫面多的那一行、指著入口的提示 ----
    open: { cele: '今晚主桌開放！', hint: '今晚有 9 位客人想上主桌，去挑 6 位吧！' },
    closed: '今晚主桌先休息了，剩下的場次換成小費 {錢}。',   // 收攤後第一次打開（194-4）
    // ---- 第一場教學 ----
    teach: ['先看今晚客人想要什麼。排得越合，店裡接下來賺越多。', '有些人合得來，有些人不行，看這裡。', '覺得可以就開打。牌是隨機的，選錯也不扣錢。'],
    teachHand: '皇冠＝目前牌最大的人',                    // 只有第一場的第 1 手，取代底下小字
    teachMap: '加成開始了！還剩多久，看這裡。',            // 只有第一場收下後，指著左上角小條

    // ---- 牌局 ----
    play: { head: '第 {n} 手', of: '共 {n} 手', small: '底池是客人之間的輸贏，店裡賺的是加成', pot: '底池', fold: '沒跟', called: '跟到底', muck: '蓋牌', split: '平分', flip: '逆轉！',
      fast: '點一下加快 ››', next: '下一手', done: '看今晚成績',
      intro1: '這桌打了 {n} 手，挑最精彩的 {k} 手給你看', intro1Few: '這桌打得很小心，打了 {n} 手，挑 {k} 手給你看', introTiny: '大家都在等好牌，只打了 {n} 手，全部給你看',
      introNone: '今晚大家都在等好牌，沒有打到最後的一手', intro2: '接著看下一手', intro3: '最後一手，今晚最精彩的', hidden: '還有 {n} 位也跟到底，牌先蓋著' },
    // 每翻一次的那一行：one 一位領先、same 領先的人沒變、move 換人領先、two 兩位一樣大、many 三位以上一樣大
    flop: { one: '翻開前 3 張，{甲}領先', two: '翻開前 3 張，{甲}和{乙}一樣大', many: '翻開前 3 張，{n} 位一樣大' },
    turn: { same: '第 4 張，{甲}還是最大', move: '第 4 張，換{甲}領先！', two: '第 4 張，{甲}和{乙}一樣大', many: '第 4 張，{n} 位一樣大' },
    river: { same: '最後一張，{甲}守住了！', move: '最後一張，{甲}追上來了！', two: '最後一張，{甲}和{乙}打平！', many: '最後一張，{n} 位打平！' },
    // 牌型：tag 貼在座位旁（最多 4 個字），full 用在結尾那一句。代號＝HandEval.CAT 的 id；royal＝A 最大的同花順
    hand: {
      tag:  { high: '高牌', pair: '一對 {A}', two: '兩對', trips: '三條 {A}', straight: '順子', flush: '同花', full: '葫蘆', quads: '四條 {A}', sflush: '同花順', royal: '皇家' },
      full: { high: '{A} 高牌', pair: '一對 {A}', two: '兩對 {A}、{B}', trips: '三條 {A}', straight: '順子到 {A}', flush: '同花 {A} 大', full: '葫蘆 {A} 帶 {B}', quads: '四條 {A}', sflush: '同花順到 {A}', royal: '皇家同花順' },
      kind: { high: '高牌', pair: '一對', two: '兩對', trips: '三條', straight: '順子', flush: '同花', full: '葫蘆', quads: '四條', sflush: '同花順' } },
    // 一手的結尾：由上往下，符合第一個就用它（183-2）。{贏}{輸} 名字、{牌}{輸牌} full 的寫法、{類} kind、{錢} 底池、{份} 每人分到
    end: {
      board: ['公牌就是最大的牌！{n} 位平分，每人 {份}！'],
      tie3:  ['{n} 位一樣大！大家平分，每人 {份}！', '平手！{n} 位平分 {錢}！'],
      tie2:  ['平手！{贏}和{贏2}一人一半，各拿 {份}！', '{贏}和{贏2}都是{牌}，一人一半，各拿 {份}！'],
      kick:  ['都是{牌}！{贏}剩下的牌大一點，贏走 {錢}！', '就差一點點！都是{牌}，{贏}剩下的牌比較大！', '{輸}也是{牌}，可惜{贏}剩下的牌更大！'],
      flip:  ['最後一張救了{贏}！用{牌}收下 {錢}！', '{贏}靠最後一張追過{輸}，收下 {錢}！', '{輸}領先到最後一張，被{贏}的{牌}追過！'],
      same:  ['{類}碰{類}！{贏}的比較大，贏走 {錢}！', '{輸}也是{類}，可惜{贏}的{牌}更大！', '都是{類}，{贏}大一點，收下 {錢}！'],
      big:   ['{贏}亮出{牌}，收下 {錢}！', '是{牌}！{贏}一口氣贏走 {錢}！', '全桌都叫了！{贏}用{牌}收下 {錢}！'],
      norm:  ['{贏}用{牌}贏走 {錢}！', '{贏}收下 {錢}，靠的是{牌}！', '{牌}最大，{贏}贏走 {錢}！'] },
    endClose: '{輸}的{輸牌}差一點。',                      // 只接在 big、norm 後面，而且第二名有兩對以上

    // ---- 關鍵時刻（狀況和選項在 moments）----
    moment: { title: '換你了，老闆', sub: '整場只有這一次，慢慢想，不用急', goal: '今晚目標：', next: '點一下，看第 2 手牌' },

    // ---- 結算 ----
    star: { 1: ['今晚有點冷場，下次換幾個人試試', '大家有點放不開，下次再試', '今晚比較安靜，換幾位會更好'], 2: ['今晚平平順順，有小賺', '順順地過了一晚', '大家打得還行'],
      3: ['今晚玩得很開心', '客人都還滿意', '不錯的一晚'], 4: ['今晚這桌很精彩！', '客人說下次還要來！', '大家都玩得好過癮！'], 5: ['今晚客人超滿意！', '大家捨不得散場！', '這桌會被聊上好幾天！'] },
    result: { rate: '牌桌收入 +{n}%', len: '接下來 8 小時營業時間（離開也算）', lenQueue: '排在第 {n} 段，前面用完就接上，共 8 小時', tip: '小費 +{錢}',
      rows: ['選人', '牌局', '臨場'], total: '總分 {t}，再 {k} 分就 {s} 星・牌局看手氣', total5: '總分 {t}，拿到最高的 5 星！',
      plus: '加分', less: '少拿', tryTag: '下次試試', fullTag: '選人滿分', found: '新發現！寫進主桌筆記 {n}／15', foundN: '新發現 {k} 對！寫進主桌筆記 {n}／15', duo: '很合！', duoNope: '嘴上說不要，其實很合！', ok: '收下' },
    // 為什麼：關係的代號＝rules 的 'a+b'。{甲}＝有 a 個性的那位，{乙}＝有 b 個性的那位
    whyRule: { 'talk+talk': '{甲}和{乙}聊開了', 'pro+pro': '{甲}和{乙}棋逢對手', 'bold+rich': '{甲}和{乙}越打越大', 'calm+newb': '{甲}耐心陪{乙}打', 'quiet+quiet': '{甲}和{乙}各自專心',
      'talk+quiet': '{乙}覺得{甲}有點吵', 'pro+newb': '{甲}把{乙}電慘了', 'calm+bold': '{甲}和{乙}步調不合' },
    whyMore: '（共 {n} 對）',
    why: { wishOk: '{甲}和{乙}如願同桌了', wishNo: '{甲}今晚不想和{乙}同桌', love: '桌上有 {n} 位今晚最想看到的客人', bad: '{甲}不太合今晚的口味',
      cardsGood: '好牌連連，客人看得過癮', cardsLow: '今晚牌比較平淡，這是手氣', momentOk: '臨場選得好，正合今晚客人', played: '這桌打了 {n} 手，打得有來有往' },
    // 臨場沒對上：{選項}＝這個狀況裡對味的那個選項（moments 的 opts[目標]），6 種狀況 × 3 種目標都會自動有一句
    whyMiss: { pot: '看大底池的晚上，更適合：{選項}', fun: '熱鬧的晚上，更適合：{選項}', pro: '高手對決的晚上，更適合：{選項}' },
    tip: { full: '今晚這 9 位，你排到最好了！', one: '把{出}換成{進}，選人多 {n} 分', two: '得一次換兩位：{進}、{進2}上桌，{出}、{出2}休息', many: '只換一位不會更好，得一次換 {n} 位' },

    // ---- 回到店裡 ----
    back: { on: '主桌加成 +{n}% 開始！', queue: '主桌加成排進第 {n} 段', none: '小費收下了，下次再試', more: '還有 {n} 場' },
    saveFail: '沒存成功，再按一次。',                   // 選臨場、收下時沒存成功（開打用 pick.saveFail）
    swapped: '已換成另一台裝置的進度',
    voidBack: '客人有事先走了，場次還給你。', voidTip: '客人有事先走了，留下小費 {錢}。',   // 191-1：這場作廢

    // ---- 小抄、主桌筆記 ----
    cheat: { title: '小抄', tabs: ['規則', '主桌筆記 {n}／15'], who: '今晚客人喜歡誰', love: '最愛', like: '也不錯', bad: '不搭', plus: '同桌會加分', less: '同桌會少拿',
      blocks: [
        ['心願', '想同桌的兩位都坐下，多拿；不想同桌的兩位都坐下，少拿。'],
        ['臨場', '你的決定和今晚目標對味，就多拿。看大底池：讓大家一起看。要熱鬧：一起玩、一起笑。高手對決：安靜、照規矩來。'],
        ['牌局', '大牌碰大牌、最後一張逆轉，分數比較高。牌是隨機洗的，選人不會改變牌，只會改變大家怎麼打。打開的手牌只有你看得到，客人互相看不到。'] ],
      star: '星星', starRow: ['{n} 星', '{n} 分'],
      lock: '還沒發現', duo: '很合', noteHint: '有些人特別合，同桌一次才會發現。發現後，選人時會直接告訴你。', noteFame: '有幾位客人，名氣更高才會來。', noteAll: '15 對全部找到了！你最懂客人。' },
  },
};
// 存檔版本跟著總開關：開過（true 或 'close'）＝4，因為舊網頁不認得 S.mt，存一次就會洗掉場次、加成、筆記
if (CONFIG_MAINTABLE.enabled !== false && CONFIG.account.saveVersion === 3) CONFIG.account.saveVersion = 4;

// ===== 聖誕氣氛（js/xmas.js：飄雪、頂部彩燈、金幣聖誕帽、小聖誕樹；純裝飾）=====
const CONFIG_XMAS = {
  on: true,          // 總開關：false 就整個不出現
  from: [12, 20],    // 從幾月幾日開始（玩家手機的時間）
  to: [12, 31],      // 到幾月幾日結束（含這天）；想延到元旦可改成 [1, 1]（會自動跨年）
  flakes: 26,        // 雪片數量（越多越耗電，手機建議 20～40）
};

// ===== 2027 新年煙花公告（js/newyear.js：全螢幕煙花＋祝福卡，玩家打開遊戲時跳一次）=====
// 要撤下：enabled 改 false，或 until 改成已經過去的日期。不碰存檔，看過沒有只記在這台裝置（localStorage）
const CONFIG_NEWYEAR = {
  enabled: true,         // 總開關：false＝不跳，設定頁「再看一次」也不出現
  id: 'ny2027',          // 這次公告的代號（明年換新的代號，看過今年的人也會再跳一次）
  until: '2027-01-08',   // 跳到哪一天為止（台灣時間，含這天）；過了就不跳
  newbieMin: 15,         // 新玩家前幾分鐘不跳（新手教學還在帶，等教學走完再跳）
};
