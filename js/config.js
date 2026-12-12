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
    newTableCost: [0, 1500, 25000, 900000, 15000000, 300000000, 6000000000, 120000000000],
    potPerPlayerBB: 2.5,      // 底池 = 大盲 × 2.5 × 在座人數
    rakeRate: 0.05,           // 抽水 5%
    rakeCapBB: 3,             // 抽水上限 3 個大盲（套用在牌桌等級倍率之前）
  },

  // ===== 盲注等級 =====
  // bb 大盲、sb 小盲、minPlayers 開桌最少人數、arrivalPerMin 每桌基礎來客（人/分）
  // upgradeCost 從上一級升到這級的費用、unlockLifetime 累計總收入達到多少解鎖
  // levelBase 這級桌子的升級基準價
  tiers: [
    { id: 1, name: '入門桌',     sb: 10,     bb: 20,     minPlayers: 4, arrivalPerMin: 1.3,  upgradeCost: 0,           unlockLifetime: 0,           levelBase: 50 },
    { id: 2, name: '休閒桌',     sb: 50,     bb: 100,    minPlayers: 4, arrivalPerMin: 1.2,  upgradeCost: 30000,       unlockLifetime: 20000,       levelBase: 600 },
    { id: 3, name: '進階桌',     sb: 250,    bb: 500,    minPlayers: 4, arrivalPerMin: 1.1,  upgradeCost: 800000,      unlockLifetime: 500000,      levelBase: 7000 },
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
    dealer: {                 // 荷官熟練度：發牌變快
      max: 10,
      handTimeMult: 0.92,     // 每級發牌秒數 ×0.92
      costMult: 5,            // 費用 = levelBase × 5 × 2.2^(目前等級)
      costGrowth: 2.2,
    },
    service: {                // 桌邊服務：客人坐更久、更有耐心
      max: 10,
      stayBonus: 0.08,        // 每級停留時間 +8%
      patienceBonus: 0.08,    // 每級等位耐心 +8%
      costMult: 4,            // 費用 = levelBase × 4 × 2^(目前等級)
      costGrowth: 2.0,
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

  // ===== 解鎖與新手引導 =====
  unlocks: {
    dealerAtTableLevel: 5,    // 牌桌等級到 5 出現荷官升級
    serviceAtTables: 2,       // 擁有第 2 張桌出現桌邊服務
    heatBarAtTables: 3,       // 擁有第 3 張桌出現人氣條
    eventsTeaserAtTables: 3,  // 擁有第 3 張桌出現「活動（即將開放）」
    newTableHintCoins: 1500,  // 金幣到這個數（或第一次客滿）提示開新桌
  },
  hints: {
    start:      '客人湊滿 4 位就會開桌，每一手牌你都會抽一點水。',
    firstRake:  '點桌子升級「牌桌等級」，每手抽得更多。',
    dealer:     '荷官越熟練，發牌越快，一樣時間打更多手。',
    milestone:  'Lv{lv} 達成：底池翻倍！下一個在 Lv{next}。',
    newTable:   '客人坐不下就走了。開第二張桌，接住更多客人。',
    service:    '桌邊服務讓客人坐得更久，等人時也更有耐心。',
    heat:       '開幕熱潮過了，人氣會慢慢下降。之後可以辦活動把客人找回來！',
    tierUp:     '新盲注開放！把桌子升成{name} {sb}/{bb}，每手抽水大幅提高。',
    fivePlayer: '高額桌要 5 位才開打，客人也比較少，記得升級桌邊服務。',
    timeSlots:  '俱樂部有營業時段了：深夜人最多，傍晚最冷清。',
    eventsLocked: '活動系統即將開放',
  },

  // ===== 存檔 =====
  save: {
    key: 'pokerclub_save_v1',
    intervalSec: 10,          // 每 10 秒存一次（另外在切到背景、關閉頁面時存）
  },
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
  guestInfoSec: 2.5,          // 點小人顯示買入金額的秒數
  dealerNames: ['阿明', '小美', '阿傑', '小芳', '阿凱', '小玲', '阿豪', '小雯'],
  debugSpeeds: [1, 10, 60],   // 除錯面板的時間加速倍率
  debugCoins: [10000, 1000000, 100000000], // 除錯面板「加金幣」按鈕
};

// ===== 帳號與雲端存檔（任務 A1，Stark 自訂，可以調）=====
CONFIG.account = {
  bindPromptTables: 2,        // 開到第幾張桌時，提示一次「綁定 Google」
  bindPromptPlayMin: 20,      // 或是實際遊玩幾分鐘後提示
  bindPromptMinPlayMin: 3,    // 開到第 2 張桌時，至少要已經玩了幾分鐘才提示（剛開局不打擾）
  cloudSaveSec: 60,           // 每幾秒上傳一次雲端存檔（另外切背景、關頁時也會上傳）
  retrySec: 15,               // 沒網路／登入失敗時，每幾秒重試一次
  timeoutSec: 10,             // 一次雲端動作最多等幾秒，超過當作沒網路
  progressMinLifetime: 1000,  // 本機累計收入到這個數字（或有 2 張以上桌子）才算「有進度」，換裝置時才會問要留哪份
  saveVersion: 1,             // 雲端存檔格式版本
  recheckHiddenSec: 10,       // 切到背景超過幾秒，回來時先重新讀雲端比對（別台裝置可能已經玩過）
  lineageMax: 20,             // 存檔記住最近幾個「上傳過的版本代號」／「從哪幾份接過來」（判斷雲端那份是不是自己的延續）
  smallForkSec: 180,          // 雲端是從這台「最後同步那一刻」接著玩下去的另一支，而這台之後只多玩了幾秒（例如關分頁時沒送出去的那一點）→ 直接用雲端、不問
  recentLoginSec: 240,        // Google 帳號登入超過幾秒，刪除帳號前要先重新驗證（Firebase 規定 5 分鐘，留一點餘裕）
  sdkVersion: '10.14.1',      // Firebase 官方 SDK 版本（compat 版，一般 <script> 載入）
  sdkBase: 'https://www.gstatic.com/firebasejs/',
  // 模擬後端（沒有 Firebase 設定時用；資料放在這台電腦的另一個 localStorage 位置，假裝是雲端）
  mockLatencyMs: [50, 150],   // 每次雲端動作的假延遲（毫秒，隨機）
  mockCloudKey: 'pokerclub_mock_cloud',     // 假雲端資料
  mockSessionKey: 'pokerclub_mock_session', // 假的「這台裝置目前登入誰」
};
