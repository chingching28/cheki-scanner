export type Locale = 'zh-HK' | 'ja' | 'en';

export const LOCALE_LABELS: Record<Locale, string> = {
  'zh-HK': '繁體中文',
  ja: '日本語',
  en: 'English',
};

export const LOCALE_ORDER: Locale[] = ['zh-HK', 'ja', 'en'];

export interface TranslationDict {
  // 5-Tab Bottom Navigation
  navCollection: string;
  navEvents: string;
  navScan: string;
  navMemories: string;
  navMe: string;

  // Onboarding
  obWelcomeBubble: string;
  obTitle1: string;
  obDesc1: string;
  obTitle2: string;
  obDesc2: string;
  obNext: string;
  obStartScan: string;
  obSkip: string;
  obPrivacyFooter: string;

  // Scan Entry
  scanEntryTitle: string;
  scanEntrySub: string;
  scanEntryBubble: string;
  scanOptCameraTitle: string;
  scanOptCameraDesc: string;
  scanOptAlbumTitle: string;
  scanOptAlbumDesc: string;
  scanRulesTitle: string;
  scanRule1: string;
  scanRule2: string;
  scanRule3: string;
  scanPrivacyNote: string;

  // Camera (4 states, user-friendly language)
  camBack: string;
  camStateLoading: string;
  camStateSearching: string;
  camStateLocked: string;
  camStateError: string;
  camLoadingTitle: string;
  camLoadingDesc: string;
  camBubbleSearching: string;
  camBubbleLocked: string;
  camBubbleError: string;
  camHintDistance: string;
  camHintAlign: string;
  camHintSteady: string;
  camHintLocked: string;
  camStabilizing: (pct: number) => string;
  camAutoTitle: string;
  camAutoDesc: string;
  camErrTitle: string;
  camErrDeniedTitle: string;
  camErrDeniedDesc: string;
  camErrStep1: string;
  camErrStep2: string;
  camErrStep3: string;
  camErrRetry: string;
  camErrAlbum: string;
  camBtnAlbum: string;
  camBtnAlbumSub: string;
  camBtnScanned: string;
  camBtnScannedEmpty: string;
  camBtnScannedCount: (n: number) => string;
  camShutterReady: string;
  camShutterWait: string;
  offlineBadge: string;
  batchScanning: (curr: number, total: number, found: number) => string;

  // Corners
  btnRetake: string;
  titleAdjustCorners: string;
  btnRedetect: string;
  btnRedetecting: string;
  cornerBubble: string;
  cornerLabels: [string, string, string, string];
  cornerSuffix: string;
  labelFilmFormat: string;
  btnReset: string;
  btnUndo: string;
  btnUseOriginal: string;
  btnDeskewAndEnhance: string;
  btnAddFrame: string;
  btnRemoveFrame: string;
  frameLabel: (n: number) => string;
  btnSplitAndContinue: (n: number) => string;

  // Enhance
  btnAdjustCorners: string;
  titleEnhance: string;
  enhanceSub: string;
  cropFullCard: string;
  cropPhotoOnly: string;
  autoWbTitle: string;
  autoWbDesc: string;
  presetLabel: string;
  presetNatural: string;
  presetClear: string;
  presetWarm: string;
  labelRatio: string;
  sliderLabel: string;
  sliderExposure: string;
  sliderContrast: string;
  sliderWarmth: string;
  sliderSaturation: string;
  sliderShadow: string;
  sliderSharpen: string;
  btnSaveNow: string;
  btnDoneAddToQueue: string;
  toastShared: string;
  toastDownloaded: string;

  // Scanned Queue ("已掃清單")
  btnScanMore: string;
  batchImportMore: string;
  titleQueue: (n: number) => string;
  queueSub: string;
  btnClear: string;
  badgePendingDeskew: string;
  cropFullShort: string;
  cropPhotoShort: string;
  btnSaveToAlbum: string;
  btnSaveAll: (n: number) => string;
  btnRendering: string;
  iosSaveHint: string;
  queueEmptyTitle: string;
  queueEmptyDesc: string;

  // Batch Classify / Save Modal
  saveModalTitle: (n: number) => string;
  saveModalBubble: string;
  fieldMember: string;
  fieldMemberPlaceholder: string;
  fieldGroup: string;
  fieldGroupPlaceholder: string;
  fieldEvent: string;
  fieldEventPlaceholder: string;
  fieldDate: string;
  fieldLocation: string;
  fieldLocationPlaceholder: string;
  fieldStorageLoc: string;
  fieldStorageLocPlaceholder: string;
  fieldPrice: string;
  fieldPricePlaceholder: string;
  fieldPriceSyncExpense: string;
  fieldPriceTotalHint: (count: number, total: string) => string;
  fieldStatus: string;
  statusHave: string;
  statusWant: string;
  statusDup: string;
  fieldTags: string;
  fieldTagsPlaceholder: string;
  fieldMemo: string;
  fieldMemoPlaceholder: string;
  btnConfirmSaveAlbum: (n: number) => string;
  btnCancel: string;

  // Collection / Gallery
  albumTitle: string;
  albumSub: (total: number) => string;
  albumBubble: string;
  albumEmptyTitle: string;
  albumEmptyDesc: string;
  albumSearchEmptyTitle: string;
  albumSearchEmptyDesc: string;
  viewGrid: string;
  viewCalendar: string;
  filterAll: string;
  filterFavorites: string;
  searchPlaceholder: string;
  noChekisOnDate: string;
  hasBackBadge: string;

  // Detail
  detailBackBtn: string;
  detailFront: string;
  detailBack: string;
  detailStorageTitle: string;
  detailStorageEmpty: string;
  detailMoreFields: string;
  btnAddBack: string;
  btnReplaceBack: string;
  btnExportPhoto: string;
  btnEditInfo: string;
  btnSaveChanges: string;
  btnDeleteCheki: string;
  confirmDelete: string;

  // Events & Ticket Wallet
  eventsTitle: string;
  eventsSub: string;
  eventsTabList: string;
  eventsTabWallet: string;
  eventsAddBtn: string;
  eventsUpcoming: string;
  eventsPast: string;
  eventsEmptyTitle: string;
  eventsEmptyDesc: string;
  eventsToday: string;
  eventsNoEventsOnDate: string;
  eventsAddOnDate: (date: string) => string;
  eventsLegendEvent: string;
  eventsLegendCheki: string;
  eventsChekiCountOnDate: (n: number) => string;
  eventsCategoryLabel: string;
  eventCategories: Record<'live' | 'cheki' | 'preorder' | 'lottery' | 'other', string>;

  // Oshi Profiles
  oshiSectionTitle: string;
  oshiAddBtn: string;
  oshiEmptyHint: string;
  oshiNamePlaceholder: string;
  oshiBirthdayLabel: string;
  oshiSinceLabel: string;
  oshiColorLabel: string;
  oshiDaysLabel: (days: number) => string;
  oshiQuickPickLabel: string;
  oshiUngrouped: string;
  oshiEditBtn: string;
  oshiAddMemberShort: string;
  oshiExistingGroups: string;

  // Private Expense & Budget Tracker (Oshi Pocket style)
  eventsTabExpense: string;
  expenseTitle: string;
  expenseAddBtn: string;
  expenseMonthSpent: string;
  expenseBudgetLabel: string;
  expenseBudgetUnset: string;
  expenseBudgetRemaining: (amt: string) => string;
  expenseBudgetOver: (amt: string) => string;
  expenseHideToggle: string;
  expenseShowToggle: string;
  expenseCategories: Record<
    'ticket' | 'cheki' | 'goods' | 'transport' | 'hotel' | 'food' | 'other',
    string
  >;
  expenseUnitPrice: string;
  expenseQuantity: string;
  expenseLinkEvent: string;
  expenseNoEvent: string;
  expenseEmptyTitle: string;
  expenseEmptyDesc: string;
  expenseChekiCalcTitle: string;
  expenseChekiUnitLabel: string;
  expenseChekiCanTake: (n: number) => string;
  expenseAutoChekiSection: (count: number) => string;
  expenseAutoBadge: string;

  // PIN Lock
  settingPinLock: string;
  pinEnabled: string;
  pinDisabled: string;
  pinEnterPrompt: string;
  pinSetPrompt: string;
  pinWrong: string;
  pinRemoveBtn: string;
  walletBubble: string;
  walletAddBtn: string;
  walletEmptyTitle: string;
  walletEmptyDesc: string;
  walletExpires: string;
  walletNoExpiry: string;
  walletRecentLog: (delta: number) => string;
  walletTypeLabel: string;
  walletTypes: Record<'cheki' | 'point' | 'video' | 'other', string>;
  walletTitlePlaceholder: string;

  // Memories (Stats + Timeline + Share Studio)
  memoriesTitle: string;
  memoriesSub: string;
  memoriesHeroLabel: string;
  memoriesHeroSummary: (count: number, days: number) => string;
  periodAll: string;
  periodYear: string;
  periodMonth: string;
  kpiTotal: string;
  kpiMembers: string;
  kpiEvents: string;
  kpiDays: string;
  sectionMemberRank: string;
  sectionMonthlyTrend: string;
  sectionShareStudio: string;
  privacyAutoMasked: string;
  fieldHashtags: string;
  btnGenShareCard: string;
  btnGenWallpaper: string;
  milestoneFirst: string;
  milestoneNth: (n: number) => string;
  timelineTitle: (name: string) => string;
  firstMetLabel: string;
  latestMetLabel: string;
  shareCardTitle: string;
  generatingImage: string;
  statsEmptyHint: string;

  // Me (Backup + Settings + Language Menu + Mascot Mode)
  meTitle: string;
  meSub: string;
  meBubble: string;
  backupTitle: string;
  storageUsed: (mb: string) => string;
  storagePersisted: string;
  storageNotPersisted: string;
  iosPwaHint: string;
  btnExportZip: string;
  btnImportZip: string;
  backupImported: (n: number) => string;
  btnClearStorage: string;
  clearStorageTitle: string;
  clearStorageDesc: string;
  btnConfirmClearStorage: string;
  storageCleared: string;
  settingsSection: string;
  settingLanguage: string;
  settingTheme: string;
  themeNames: Record<'pink' | 'sky' | 'mint' | 'lavender' | 'peach' | 'butter' | 'dark', string>;
  settingMascot: string;
  mascotNormal: string;
  mascotLess: string;
  mascotCalm: string;
  settingAutoCapture: string;
  plannedBudgetTitle: string;
  plannedBadge: string;
  plannedBudgetDesc: string;
}

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  'zh-HK': {
    navCollection: '收藏',
    navEvents: '活動',
    navScan: '掃描',
    navMemories: '回憶',
    navMe: '我的',

    obWelcomeBubble: '你好呀！我係藏藏，你嘅寶庫守護員 ♡',
    obTitle1: '你嘅推活收藏，一個私密小寶庫管晒 ♡',
    obDesc1: '拍立得、簽名背面、特典券同活動回憶——免登入、100% 離線、全部相片只留喺你部機。',
    obTitle2: '一張一張影，藏藏幫你拉直校色 ♡',
    obDesc2: '支援 Instax Mini / Square / Wide，仲可以翻轉補掃背面簽名同按月曆重溫。',
    obNext: '下一步 ♡',
    obStartScan: '開始掃描第一張 ♡',
    obSkip: '跳過，直接入收藏牆',
    obPrivacyFooter: '唔使註冊 · 零廣告 · 資料留喺你部機',

    scanEntryTitle: '掃描入庫',
    scanEntrySub: '一張一張慢慢影，張張都影得靚 ♡',
    scanEntryBubble: '影好一張，交俾我收好入寶庫啦 ♡',
    scanOptCameraTitle: '單張即時掃描',
    scanOptCameraDesc: '對準拍立得自動搵邊、拉直、白邊校色，支援 1×–3× 變焦。',
    scanOptAlbumTitle: '相簿批量匯入',
    scanOptAlbumDesc: '用原生相機影完一疊，一次過揀入嚟自動拉直入已掃清單。',
    scanRulesTitle: '㩒入相簿之前，睇一睇 ♡',
    scanRule1: '一次最多建議揀 30 張；每張相只放一張拍立得效果最準',
    scanRule2: '支援 JPG / PNG / HEIC，全部喺本機處理，唔會上載',
    scanRule3: '匯入後會先留喺「已掃清單」，閂咗 App 再開都仲喺度',
    scanPrivacyNote: '♡ 掃描同匯入都喺本機離線處理，唔上載收藏相、唔用嚟訓練 AI。',

    camBack: '掃描方式',
    camStateLoading: '相機啟動中…',
    camStateSearching: '藏藏搵緊張卡…',
    camStateLocked: '搵到卡喇 ✓',
    camStateError: '相機唔可用',
    camLoadingTitle: '相機啟動中…',
    camLoadingDesc: '藏藏準備緊，等畫面出嚟快門先開 ♡',
    camBubbleSearching: '對準一張卡就得，我睇住你 ♡',
    camBubbleLocked: '搵到喇！定一定就自動影 ♡',
    camBubbleError: '唔使驚，仲有相簿匯入幫到手 ♡',
    camHintDistance: '單張居中',
    camHintAlign: '盡量平放',
    camHintSteady: '保持穩定',
    camHintLocked: '邊界已鎖定 ✓',
    camStabilizing: (pct) => `定一定，自動掃描中 ${pct}%…`,
    camAutoTitle: '自動影相',
    camAutoDesc: '邊界鎖定兼夠定先自動影；設定會自動記住。',
    camErrTitle: '相機開唔到呀…',
    camErrDeniedTitle: '相機權限未開，或者此瀏覽器唔支援',
    camErrDeniedDesc: '唔使驚，你嘅收藏同已掃相片完全冇唔見。可以照以下步驟開返，或者直接用相簿匯入：',
    camErrStep1: '開手機「設定 → Safari／瀏覽器 → 相機」',
    camErrStep2: '揀選「允許」',
    camErrStep3: '返嚟㩒「再試相機」，或者直接用「相簿匯入」',
    camErrRetry: '再試相機',
    camErrAlbum: '相簿匯入',
    camBtnAlbum: '相簿',
    camBtnAlbumSub: '多張匯入',
    camBtnScanned: '已掃',
    camBtnScannedEmpty: '未有相',
    camBtnScannedCount: (n) => `${n} 張待存`,
    camShutterReady: '㩒嚟影',
    camShutterWait: '等畫面…',
    offlineBadge: '✦ 離線可用 · 本機處理',
    batchScanning: (curr, total, found) => `藏藏處理緊第 ${curr}/${total} 張（已完成 ${found} 張）…`,

    btnRetake: '返去相機',
    titleAdjustCorners: '四角調整',
    btnRedetect: '重新偵測',
    btnRedetecting: '搵緊邊…',
    cornerBubble: '四個粉紅圓點㩒住拖，左上放大鏡會 2.5× 幫你對準 ♡',
    cornerLabels: ['左上', '右上', '右下', '左下'],
    cornerSuffix: '角',
    labelFilmFormat: '相紙格式',
    btnReset: '重設',
    btnUndo: 'Undo',
    btnUseOriginal: '用原圖',
    btnDeskewAndEnhance: '拉直並調色 ♡',
    btnAddFrame: '加多個框',
    btnRemoveFrame: '刪除此框',
    frameLabel: (n) => `第 ${n} 張`,
    btnSplitAndContinue: (n) => `拆成 ${n} 張入已掃清單 ♡`,

    btnAdjustCorners: '四角調整',
    titleEnhance: '調色',
    enhanceSub: '即時拉直預覽，慢慢較到啱心水',
    cropFullCard: '保留白邊',
    cropPhotoOnly: '只要相片',
    autoWbTitle: '白邊自動白平衡',
    autoWbDesc: '用拍立得白邊做參考，場館黃燈都校得返。',
    presetLabel: '預設風格',
    presetNatural: '自然還原',
    presetClear: '通透人像',
    presetWarm: '復古暖調',
    labelRatio: '相紙格式',
    sliderLabel: '微調（即時生效）',
    sliderExposure: '曝光',
    sliderContrast: '對比',
    sliderWarmth: '色溫',
    sliderSaturation: '飽和',
    sliderShadow: '暗部',
    sliderSharpen: '銳化',
    btnSaveNow: '直接存系統相簿',
    btnDoneAddToQueue: '完成並加入已掃 ♡',
    toastShared: '已開啟系統儲存選單 ♡',
    toastDownloaded: '已下載高清拍立得圖片 ♡',

    btnScanMore: '繼續掃描',
    batchImportMore: '批量追加',
    titleQueue: (n) => `已掃清單 (${n})`,
    queueSub: '影好未入庫嘅相會自動保留，閂 App 唔會唔見',
    btnClear: '清空',
    badgePendingDeskew: '待調整',
    cropFullShort: '白邊',
    cropPhotoShort: '純相片',
    btnSaveToAlbum: '批量分類並存入收藏',
    btnSaveAll: (n) => `一次過存系統相簿 (${n})`,
    btnRendering: '正在生成高清圖片…',
    iosSaveHint: 'iPhone 撳「一次過存系統相簿」後，喺選單揀「儲存影像」即可全部入相簿',
    queueEmptyTitle: '已掃清單空空如也',
    queueEmptyDesc: '影好或者匯入嘅相片會先放喺度，等你慢慢調整同一次過分類入庫 ♡',

    saveModalTitle: (n) => `批量分類入庫 (${n} 張)`,
    saveModalBubble: '填一次就套用到成批，唔想填嘅欄位可以留空之後再補 ♡',
    fieldMember: '成員名稱',
    fieldMemberPlaceholder: '例如：澪（可留空）',
    fieldGroup: '團體',
    fieldGroupPlaceholder: '例如：月光少女',
    fieldEvent: '活動名稱',
    fieldEventPlaceholder: '例如：冬日特典會 / 生日祭',
    fieldDate: '活動日期',
    fieldLocation: '場地 / 地點',
    fieldLocationPlaceholder: '例如：九龍灣 / 渋谷',
    fieldStorageLoc: '實體存放位置',
    fieldStorageLocPlaceholder: '例如：收藏冊 A · 第 12 頁',
    fieldPrice: '每張價錢',
    fieldPricePlaceholder: '例如：100（選填，可填 0）',
    fieldPriceSyncExpense: '填咗價錢會自動計入「活動 → 記帳」♡',
    fieldPriceTotalHint: (count, total) => `${count} 張共 ${total}`,
    fieldStatus: '收藏狀態',
    statusHave: '已有',
    statusWant: '想要',
    statusDup: '重複',
    fieldTags: '標籤（逗號分隔）',
    fieldTagsPlaceholder: '例如：簽名, 私服, 聖誕',
    fieldMemo: '對話備註（私密，分享自動遮蔽）',
    fieldMemoPlaceholder: '記低佢同你講咗咩…',
    btnConfirmSaveAlbum: (n) => `存入本地收藏 (${n} 張) ♡`,
    btnCancel: '取消',

    albumTitle: '收藏',
    albumSub: (total) => `共 ${total} 件寶物 · 全部離線保存`,
    albumBubble: '買之前查一查，我幫你睇住有冇重複、放喺邊 ♡',
    albumEmptyTitle: '你嘅小寶庫仲係空嘅',
    albumEmptyDesc: '㩒底部中間粉紅「掃描」大掣，收入你第一張拍立得啦 ♡',
    albumSearchEmptyTitle: '搵唔到呀…',
    albumSearchEmptyDesc: '可能未有呢張，試下換個關鍵字或者清除篩選。',
    viewGrid: '格狀',
    viewCalendar: '日曆',
    filterAll: '全部',
    filterFavorites: '最愛',
    searchPlaceholder: '搜尋成員、團體、活動、存放位置、備註…',
    noChekisOnDate: '呢一日暫時未有收藏紀錄',
    hasBackBadge: '背面',

    detailBackBtn: '返回收藏',
    detailFront: '正面 ♡',
    detailBack: '背面 · 簽名留言',
    detailStorageTitle: '實體存放位置',
    detailStorageEmpty: '未填存放位置（點編輯即可記低放邊冊）',
    detailMoreFields: '更多資料（標籤・備註）',
    btnAddBack: '補掃背面',
    btnReplaceBack: '更換背面',
    btnExportPhoto: '存去系統相簿',
    btnEditInfo: '編輯資料',
    btnSaveChanges: '儲存修改 ♡',
    btnDeleteCheki: '刪除呢件收藏',
    confirmDelete: '確定要由本地收藏刪除呢張拍立得？',

    eventsTitle: '活動',
    eventsSub: '推活月曆同特典券錢包',
    eventsTabList: '活動月曆',
    eventsTabWallet: '券錢包',
    eventsAddBtn: '新增活動',
    eventsUpcoming: '即將活動 ✦',
    eventsPast: '最近記錄 ♡',
    eventsEmptyTitle: '仲未有活動記錄',
    eventsEmptyDesc: '撳上面月曆任何一日，或者右上角 + 記低嚟緊嘅 Live 同特典會 ♡',
    eventsToday: '今日',
    eventsNoEventsOnDate: '呢日未有活動安排',
    eventsAddOnDate: (date) => `喺 ${date} 新增活動`,
    eventsLegendEvent: '活動',
    eventsLegendCheki: '拍立得',
    eventsChekiCountOnDate: (n) => `呢日已收藏 ${n} 張拍立得 ♡`,
    eventsCategoryLabel: '活動分類',
    eventCategories: {
      live: 'Live / 演出',
      cheki: '特典會',
      preorder: '周邊預購',
      lottery: '抽選截止',
      other: '其他',
    },

    oshiSectionTitle: '我的推（Oshi 檔案）',
    oshiAddBtn: '新增推',
    oshiEmptyHint: '建立你嘅推檔案（名、團體、應援色），掃描入庫同記帳可以一撳即揀 ♡',
    oshiNamePlaceholder: '成員名（例如：小花）',
    oshiBirthdayLabel: '生日',
    oshiSinceLabel: '入坑日',
    oshiColorLabel: '應援色',
    oshiDaysLabel: (d) => `推咗 ${d} 日 ♡`,
    oshiQuickPickLabel: '一撳揀推（按團隊）',
    oshiUngrouped: '個人 / 未分類',
    oshiEditBtn: '編輯人物',
    oshiAddMemberShort: '加成員',
    oshiExistingGroups: '已有團隊（點選快速填入）',

    eventsTabExpense: '記帳',
    expenseTitle: '推活記帳',
    expenseAddBtn: '記一筆',
    expenseMonthSpent: '本月開支',
    expenseBudgetLabel: '每月預算',
    expenseBudgetUnset: '未設預算（點此設定）',
    expenseBudgetRemaining: (amt) => `本月仲餘 ${amt}`,
    expenseBudgetOver: (amt) => `超出預算 ${amt}`,
    expenseHideToggle: '隱藏金額',
    expenseShowToggle: '顯示金額',
    expenseCategories: {
      ticket: '門票',
      cheki: '拍立得',
      goods: '周邊',
      transport: '交通',
      hotel: '住宿',
      food: '餐飲',
      other: '其他',
    },
    expenseUnitPrice: '單價（可填 0）',
    expenseQuantity: '數量',
    expenseLinkEvent: '關聯活動（選填）',
    expenseNoEvent: '唔綁定活動',
    expenseEmptyTitle: '今個月未有記帳',
    expenseEmptyDesc: '記低門票、拍立得、周邊同交通，預設私密遮蔽金額唔怕尷尬 ♡',
    expenseChekiCalcTitle: '現場小算盤：預算仲可以影幾多張？',
    expenseChekiUnitLabel: '單張 Cheki 價錢',
    expenseChekiCanTake: (n) => `仲可以影約 ${n} 張 ♡`,
    expenseAutoChekiSection: (n) => `拍立得收藏自動計入（${n} 張）`,
    expenseAutoBadge: '自動計入',

    settingPinLock: 'App 隱私密碼鎖 (PIN)',
    pinEnabled: '已開啟',
    pinDisabled: '未開啟',
    pinEnterPrompt: '請輸入 4 位數密碼解鎖推藏 ♡',
    pinSetPrompt: '請設定 4 位數密碼',
    pinWrong: '密碼唔啱，請再試一次',
    pinRemoveBtn: '關閉密碼鎖',
    walletBubble: '特典券同點數我幫你數住，現場單手一撳就加減 ♡',
    walletAddBtn: '新增特典券',
    walletEmptyTitle: '券錢包仲係空嘅',
    walletEmptyDesc: '加入影相券、簽名券或點數卡，現場兩秒查到餘額同到期日。',
    walletExpires: '到期',
    walletNoExpiry: '無到期日',
    walletRecentLog: (d) => (d > 0 ? `上次 +${d}` : `上次 ${d}`),
    walletTypeLabel: '特典券類型',
    walletTypes: {
      cheki: 'Cheki 券',
      point: 'Point',
      video: '影片券',
      other: '其他',
    },
    walletTitlePlaceholder: '補充名稱（選填，留空會直接用上面類型）',

    memoriesTitle: '回憶',
    memoriesSub: '推活嘅每一日，都值得留低 ♡',
    memoriesHeroLabel: '推活小回顧',
    memoriesHeroSummary: (count, days) => `一共留低咗 ${count} 件寶物，跨越 ${days} 個見面日子 ♡`,
    periodAll: '全部',
    periodYear: '今年',
    periodMonth: '本月',
    kpiTotal: '總收藏',
    kpiMembers: '成員',
    kpiEvents: '活動',
    kpiDays: '見面日數',
    sectionMemberRank: '成員排名（㩒入睇時間線）',
    sectionMonthlyTrend: '每月新增趨勢',
    sectionShareStudio: '分享工作室',
    privacyAutoMasked: '分享前自動隱藏：私人備註、金額同精確位置 ♡',
    fieldHashtags: '自訂 Hashtag',
    btnGenShareCard: '生成統計分享卡',
    btnGenWallpaper: '生成鎖屏九宮格桌布',
    milestoneFirst: '首次見面 #1',
    milestoneNth: (n) => `第 ${n} 張里程碑`,
    timelineTitle: (name) => `${name} 嘅時間線`,
    firstMetLabel: '首次見面',
    latestMetLabel: '最近一次',
    shareCardTitle: '我的推活回憶紀錄',
    generatingImage: '藏藏整緊高清圖…',
    statsEmptyHint: '存入幾張拍立得之後，呢度就會自動生成回憶統計、成員時間線同手機桌布 ♡',

    meTitle: '我的',
    meSub: '備份、語言同個人設定',
    meBubble: '寶庫守得好好，記得定期做 ZIP 備份呀 ♡',
    backupTitle: '本地資料用量與備份',
    storageUsed: (mb) => `已使用本機空間：${mb} MB`,
    storagePersisted: '持久化權限：已開啟 ✓',
    storageNotPersisted: '建議加入主畫面 (PWA) 防止瀏覽器清快取',
    iosPwaHint: 'iPhone 用戶請撳 Safari 分享 →「加入主畫面」，確保離線秒開兼永久保存。',
    btnExportZip: 'ZIP 匯出完整備份',
    btnImportZip: 'ZIP 還原備份',
    backupImported: (n) => `成功還原 ${n} 張拍立得 ♡`,
    btnClearStorage: '清除本機空間',
    clearStorageTitle: '確定要清除本機空間？',
    clearStorageDesc:
      '將會永久刪除呢部機內所有收藏拍立得、未儲存掃描暫存、活動月曆同特典券記錄，而且無法復原。建議先匯出 ZIP 備份。',
    btnConfirmClearStorage: '確定全部清除',
    storageCleared: '已清除所有本機資料 ✓',
    settingsSection: '偏好設定',
    settingLanguage: '語言',
    settingTheme: '應援主題色',
    themeNames: {
      pink: '櫻花粉',
      sky: '天空藍',
      mint: '薄荷綠',
      lavender: '薰衣草',
      peach: '蜜桃橙',
      butter: '檸檬黃',
      dark: '場館夜色',
    },
    settingMascot: '藏藏出現程度',
    mascotNormal: '經常出現',
    mascotLess: '少啲出現（收起對話泡）',
    mascotCalm: '安靜模式（收起藏藏）',
    settingAutoCapture: '相機自動影相',
    plannedBudgetTitle: '推活私密財務帳本',
    plannedBadge: '規劃中',
    plannedBudgetDesc: '預設金額遮罩、Cheki 單價自動計費、每月預算與生日基金（將作為「我的」可選模組推出）。',
  },

  ja: {
    navCollection: 'コレクション',
    navEvents: 'イベント',
    navScan: 'スキャン',
    navMemories: '思い出',
    navMe: 'マイページ',

    obWelcomeBubble: 'こんにちは！宝庫の守り人「ぞうぞう」だよ ♡',
    obTitle1: '推し活コレクションを、ひとつの秘密の宝庫に ♡',
    obDesc1: 'チェキ・裏面サイン・特典券・イベントの思い出。ログイン不要・完全オフラインで端末内に保存。',
    obTitle2: '1枚ずつきれいに、自動で補正＆色調整 ♡',
    obDesc2: 'Instax Mini / Square / Wide 対応。裏面スキャンやカレンダー振り返りも。',
    obNext: '次へ ♡',
    obStartScan: '最初の1枚をスキャン ♡',
    obSkip: 'スキップしてコレクションへ',
    obPrivacyFooter: '登録不要・広告なし・端末内のみ保存',

    scanEntryTitle: 'スキャン',
    scanEntrySub: '1枚ずつていねいに、きれいに残そう ♡',
    scanEntryBubble: '撮れたら宝庫にしまっておくね ♡',
    scanOptCameraTitle: 'カメラでスキャン',
    scanOptCameraDesc: '枠を自動検出して真っ直ぐ補正＆白枠ホワイトバランス。1×–3×ズーム対応。',
    scanOptAlbumTitle: 'アルバムから一括読込',
    scanOptAlbumDesc: '標準カメラで撮った写真をまとめて自動補正してスキャン済みリストへ。',
    scanRulesTitle: 'アルバムを開く前に ♡',
    scanRule1: '1回30枚まで目安・1枚の写真にチェキ1枚が最も正確です',
    scanRule2: 'JPG / PNG / HEIC 対応・すべて端末内処理でアップロードしません',
    scanRule3: '読み込んだ写真は「スキャン済み」に自動保存され、アプリを閉じても残ります',
    scanPrivacyNote: '♡ すべてオフラインで端末内処理。写真を外部送信したり AI 学習に使うことはありません。',

    camBack: 'スキャン方法',
    camStateLoading: 'カメラ起動中…',
    camStateSearching: 'チェキを探してるよ…',
    camStateLocked: '見つけたよ ✓',
    camStateError: 'カメラが使えません',
    camLoadingTitle: 'カメラ起動中…',
    camLoadingDesc: '映像が出るまでシャッターは少し待ってね ♡',
    camBubbleSearching: 'チェキを枠の中に入れてね ♡',
    camBubbleLocked: 'そのまま固定してね！自動で撮るよ ♡',
    camBubbleError: '大丈夫、アルバム読込も使えるよ ♡',
    camHintDistance: '1枚を中央に',
    camHintAlign: 'まっすぐ',
    camHintSteady: '固定してね',
    camHintLocked: '枠ロック ✓',
    camStabilizing: (pct) => `そのまま固定中 ${pct}%…`,
    camAutoTitle: '自動撮影',
    camAutoDesc: '枠がロックして安定したら自動撮影します（設定を記憶）。',
    camErrTitle: 'カメラを起動できません',
    camErrDeniedTitle: 'カメラ権限がオフか、非対応のブラウザです',
    camErrDeniedDesc: '保存済みの写真は安全です。権限をオンにするか、アルバムから読み込んでください：',
    camErrStep1: '端末の「設定 → ブラウザ → カメラ」を開く',
    camErrStep2: '「許可」を選ぶ',
    camErrStep3: '戻って「再試行」するか「アルバム」から読み込む',
    camErrRetry: '再試行',
    camErrAlbum: 'アルバム読込',
    camBtnAlbum: 'アルバム',
    camBtnAlbumSub: '一括読込',
    camBtnScanned: 'スキャン済',
    camBtnScannedEmpty: 'なし',
    camBtnScannedCount: (n) => `${n}枚待機中`,
    camShutterReady: '撮影',
    camShutterWait: '待機中…',
    offlineBadge: '✦ オフライン対応・端末内処理',
    batchScanning: (curr, total, found) => `${curr}/${total} 枚目を処理中（${found}枚完了）…`,

    btnRetake: 'カメラへ',
    titleAdjustCorners: '四隅を調整',
    btnRedetect: '再検出',
    btnRedetecting: '検出中…',
    cornerBubble: '四隅の丸をドラッグすると2.5倍ルーペで正確に合わせられるよ ♡',
    cornerLabels: ['左上', '右上', '右下', '左下'],
    cornerSuffix: '',
    labelFilmFormat: 'フィルム規格',
    btnReset: 'リセット',
    btnUndo: '戻す',
    btnUseOriginal: '元画像',
    btnDeskewAndEnhance: '補正して色調整へ ♡',
    btnAddFrame: '枠を追加',
    btnRemoveFrame: '枠を削除',
    frameLabel: (n) => `${n}枚目`,
    btnSplitAndContinue: (n) => `${n} 枚に分割してリストへ ♡`,

    btnAdjustCorners: '四隅調整',
    titleEnhance: '色調整',
    enhanceSub: 'リアルタイム補正プレビュー',
    cropFullCard: '白枠あり',
    cropPhotoOnly: '写真のみ',
    autoWbTitle: '白枠オートホワイトバランス',
    autoWbDesc: 'チェキの白枠を基準に会場の照明カブリを補正します。',
    presetLabel: 'プリセット',
    presetNatural: 'ナチュラル',
    presetClear: '透明感',
    presetWarm: 'レトロ暖色',
    labelRatio: 'フィルム規格',
    sliderLabel: '微調整（リアルタイム）',
    sliderExposure: '明るさ',
    sliderContrast: 'コントラスト',
    sliderWarmth: '暖かさ',
    sliderSaturation: '彩度',
    sliderShadow: 'シャドウ',
    sliderSharpen: 'シャープ',
    btnSaveNow: '写真アプリに保存',
    btnDoneAddToQueue: '完了してリストへ ♡',
    toastShared: '共有メニューを開きました ♡',
    toastDownloaded: '高画質画像を保存しました ♡',

    btnScanMore: '続けてスキャン',
    batchImportMore: '一括追加',
    titleQueue: (n) => `スキャン済み (${n}枚)`,
    queueSub: '未登録の写真は自動保持されます',
    btnClear: 'クリア',
    badgePendingDeskew: '調整待ち',
    cropFullShort: '白枠',
    cropPhotoShort: '写真のみ',
    btnSaveToAlbum: 'まとめて分類して保存',
    btnSaveAll: (n) => `まとめて写真に保存 (${n})`,
    btnRendering: '高画質画像を生成中…',
    iosSaveHint: 'iPhoneは共有メニューの「画像を保存」で一括保存できます',
    queueEmptyTitle: 'スキャン済みリストは空です',
    queueEmptyDesc: '撮ったチェキはここに溜まり、あとからまとめて分類できます ♡',

    saveModalTitle: (n) => `まとめて分類して保存 (${n}枚)`,
    saveModalBubble: '1回入力すれば全部に適用！空欄はあとから編集できるよ ♡',
    fieldMember: 'メンバー名',
    fieldMemberPlaceholder: '例：みお（空欄可）',
    fieldGroup: 'グループ',
    fieldGroupPlaceholder: '例：グループ名',
    fieldEvent: 'イベント名',
    fieldEventPlaceholder: '例：生誕祭 / 対バン',
    fieldDate: '日付',
    fieldLocation: '会場 / 場所',
    fieldLocationPlaceholder: '例：渋谷 / 新宿',
    fieldStorageLoc: '保管場所（ファイル等）',
    fieldStorageLocPlaceholder: '例：チェキ帳 A・12ページ',
    fieldPrice: '1枚の価格',
    fieldPricePlaceholder: '例：1000（任意・0円可）',
    fieldPriceSyncExpense: '価格を入力すると「イベント → 家計簿」に自動集計されます ♡',
    fieldPriceTotalHint: (count, total) => `${count}枚 合計 ${total}`,
    fieldStatus: 'ステータス',
    statusHave: '所持',
    statusWant: 'ほしい',
    statusDup: '重複',
    fieldTags: 'タグ（カンマ区切り）',
    fieldTagsPlaceholder: '例：サイン, 私服, クリスマス',
    fieldMemo: 'メモ・会話記録（シェア時自動非表示）',
    fieldMemoPlaceholder: '話したことや思い出…',
    btnConfirmSaveAlbum: (n) => `コレクションに保存 (${n}枚) ♡`,
    btnCancel: 'キャンセル',

    albumTitle: 'コレクション',
    albumSub: (total) => `全 ${total} 点・オフライン保存`,
    albumBubble: '買う前に検索すれば、ダブりや保管場所がすぐわかるよ ♡',
    albumEmptyTitle: 'まだコレクションがありません',
    albumEmptyDesc: '中央のピンクのスキャンボタンから最初のチェキを残そう ♡',
    albumSearchEmptyTitle: '見つかりませんでした…',
    albumSearchEmptyDesc: '条件を変えるかフィルターをリセットしてみてください。',
    viewGrid: 'グリッド',
    viewCalendar: 'カレンダー',
    filterAll: 'すべて',
    filterFavorites: 'お気に入り',
    searchPlaceholder: 'メンバー・イベント・保管場所・メモを検索…',
    noChekisOnDate: 'この日の記録はありません',
    hasBackBadge: '裏面',

    detailBackBtn: 'コレクションへ',
    detailFront: 'オモテ ♡',
    detailBack: 'ウラ・サイン',
    detailStorageTitle: '保管場所',
    detailStorageEmpty: '未設定（編集からチェキ帳の場所をメモできます）',
    detailMoreFields: '詳細（タグ・メモ）',
    btnAddBack: 'ウラ面を追加',
    btnReplaceBack: 'ウラ面を変更',
    btnExportPhoto: '写真に保存',
    btnEditInfo: '編集',
    btnSaveChanges: '変更を保存 ♡',
    btnDeleteCheki: '削除する',
    confirmDelete: 'このチェキをローカルコレクションから削除しますか？',

    eventsTitle: 'イベント',
    eventsSub: '推し活カレンダーと特典券ウォレット',
    eventsTabList: 'イベント暦',
    eventsTabWallet: '券ウォレット',
    eventsAddBtn: 'イベント追加',
    eventsUpcoming: 'これからの予定 ✦',
    eventsPast: '過去の記録 ♡',
    eventsEmptyTitle: 'イベントはまだありません',
    eventsEmptyDesc: 'カレンダーの日付または右上の + からライブや特典会を登録できます ♡',
    eventsToday: '今日',
    eventsNoEventsOnDate: 'この日の予定はまだありません',
    eventsAddOnDate: (date) => `${date} にイベントを追加`,
    eventsLegendEvent: 'イベント',
    eventsLegendCheki: 'チェキ',
    eventsChekiCountOnDate: (n) => `この日は ${n} 枚のチェキを保存済み ♡`,
    eventsCategoryLabel: 'カテゴリ',
    eventCategories: {
      live: 'ライブ',
      cheki: '特典会',
      preorder: 'グッズ予約',
      lottery: '抽選締切',
      other: 'その他',
    },

    oshiSectionTitle: '推しプロフィール',
    oshiAddBtn: '推しを追加',
    oshiEmptyHint: '推しの名前・グループ・推しカラーを登録すると、保存や家計簿でワンタップ選択できます ♡',
    oshiNamePlaceholder: 'メンバー名',
    oshiBirthdayLabel: '誕生日',
    oshiSinceLabel: '推し始めた日',
    oshiColorLabel: '推しカラー',
    oshiDaysLabel: (d) => `推し歴 ${d} 日 ♡`,
    oshiQuickPickLabel: '推しを選択（グループ別）',
    oshiUngrouped: 'ソロ / 未分類',
    oshiEditBtn: 'プロフィール編集',
    oshiAddMemberShort: 'メンバー追加',
    oshiExistingGroups: '登録済みグループ',

    eventsTabExpense: '家計簿',
    expenseTitle: '推し活家計簿',
    expenseAddBtn: '支出を記録',
    expenseMonthSpent: '今月の支出',
    expenseBudgetLabel: '今月の予算',
    expenseBudgetUnset: '予算を設定する',
    expenseBudgetRemaining: (amt) => `残り ${amt}`,
    expenseBudgetOver: (amt) => `予算超過 ${amt}`,
    expenseHideToggle: '金額を隠す',
    expenseShowToggle: '金額を表示',
    expenseCategories: {
      ticket: 'チケット',
      cheki: 'チェキ',
      goods: 'グッズ',
      transport: '交通費',
      hotel: '宿泊',
      food: '飲食',
      other: 'その他',
    },
    expenseUnitPrice: '単価（0円可）',
    expenseQuantity: '数量',
    expenseLinkEvent: 'イベント紐付け（任意）',
    expenseNoEvent: '紐付けなし',
    expenseEmptyTitle: '今月の支出はまだありません',
    expenseEmptyDesc: 'チケット・チェキ・グッズを単価×数量で記録。デフォルト非表示で安心 ♡',
    expenseChekiCalcTitle: 'あと何枚チェキ撮れる？計算',
    expenseChekiUnitLabel: 'チェキ1枚の価格',
    expenseChekiCanTake: (n) => `あと約 ${n} 枚撮れます ♡`,
    expenseAutoChekiSection: (n) => `チェキコレクションから自動集計（${n}枚）`,
    expenseAutoBadge: '自動集計',

    settingPinLock: 'アプリロック (4桁PIN)',
    pinEnabled: 'ON',
    pinDisabled: 'OFF',
    pinEnterPrompt: '4桁のPINを入力してロック解除 ♡',
    pinSetPrompt: '4桁のPINを設定してください',
    pinWrong: 'PINが正しくありません',
    pinRemoveBtn: 'ロックを解除する',
    walletBubble: '特典券やポイントはここで管理！現場で片手で増減できるよ ♡',
    walletAddBtn: '特典券を追加',
    walletEmptyTitle: '券ウォレットは空です',
    walletEmptyDesc: 'チェキ券・サイン券・ポイントカードを登録して残数をすぐ確認。',
    walletExpires: '期限',
    walletNoExpiry: '期限なし',
    walletRecentLog: (d) => (d > 0 ? `前回 +${d}` : `前回 ${d}`),
    walletTypeLabel: '特典券タイプ',
    walletTypes: {
      cheki: 'チェキ券',
      point: 'ポイント',
      video: '動画券',
      other: 'その他',
    },
    walletTitlePlaceholder: '詳細名（任意・空欄ならタイプ名を使用）',

    memoriesTitle: '思い出',
    memoriesSub: '推し活の毎日をきれいに残そう ♡',
    memoriesHeroLabel: '推し活まとめ',
    memoriesHeroSummary: (count, days) => `${count} 枚のチェキと ${days} 日間の思い出 ♡`,
    periodAll: '全期間',
    periodYear: '今年',
    periodMonth: '今月',
    kpiTotal: '合計',
    kpiMembers: 'メンバー',
    kpiEvents: 'イベント',
    kpiDays: '参加日数',
    sectionMemberRank: 'メンバー別（タップで年表）',
    sectionMonthlyTrend: '月別推移',
    sectionShareStudio: 'シェアスタジオ',
    privacyAutoMasked: 'メモ・金額・詳細場所は自動で隠されます ♡',
    fieldHashtags: 'ハッシュタグ',
    btnGenShareCard: '統計シェアカードを作成',
    btnGenWallpaper: 'ロック画面コラージュ壁紙',
    milestoneFirst: '初チェキ #1',
    milestoneNth: (n) => `${n}枚目マイルストーン`,
    timelineTitle: (name) => `${name} のタイムライン`,
    firstMetLabel: '初めて',
    latestMetLabel: '最新',
    shareCardTitle: '推し活チェキレポート',
    generatingImage: '高画質画像を生成中…',
    statsEmptyHint: 'コレクションに保存すると、統計・年表・壁紙が自動作成されます ♡',

    meTitle: 'マイページ',
    meSub: 'バックアップ・言語・設定',
    meBubble: '大切な思い出、ときどき ZIP バックアップしておこうね ♡',
    backupTitle: 'ストレージとバックアップ',
    storageUsed: (mb) => `使用容量：${mb} MB`,
    storagePersisted: '永続ストレージ保護：ON ✓',
    storageNotPersisted: 'ホーム画面に追加するとデータが安全に保たれます',
    iosPwaHint: 'iPhone は Safari 共有 →「ホーム画面に追加」で完全オフライン利用できます。',
    btnExportZip: 'ZIP バックアップ書き出し',
    btnImportZip: 'ZIP から復元',
    backupImported: (n) => `${n} 枚のチェキを復元しました ♡`,
    btnClearStorage: 'ローカル容量を消去',
    clearStorageTitle: 'ローカルデータをすべて消去しますか？',
    clearStorageDesc:
      '保存済みのチェキ、未保存のスキャン一時データ、イベント予定、特典券ウォレットがすべて完全に削除されます。先に ZIP バックアップをおすすめします。',
    btnConfirmClearStorage: 'すべて消去する',
    storageCleared: 'ローカルデータをすべて消去しました ✓',
    settingsSection: '設定',
    settingLanguage: '言語',
    settingTheme: '推しカラー（テーマ）',
    themeNames: {
      pink: 'さくらピンク',
      sky: 'スカイブルー',
      mint: 'ミント',
      lavender: 'ラベンダー',
      peach: 'ピーチ',
      butter: 'レモン',
      dark: 'ライブ夜モード',
    },
    settingMascot: 'マスコット表示',
    mascotNormal: 'いつも一緒',
    mascotLess: '控えめ（吹き出しOFF）',
    mascotCalm: '静かモード（非表示）',
    settingAutoCapture: 'カメラ自動撮影',
    plannedBudgetTitle: '推し活家計簿・予算（予定）',
    plannedBadge: '計画中',
    plannedBudgetDesc: '金額マスク・チェキ単価自動計算・月間予算と生誕祭目標（任意モジュールとして追加予定）。',
  },

  en: {
    navCollection: 'Vault',
    navEvents: 'Events',
    navScan: 'Scan',
    navMemories: 'Memories',
    navMe: 'Me',

    obWelcomeBubble: "Hi! I'm ZangZang, your little Cheki keeper ♡",
    obTitle1: 'Your Cheki collection, cozy & private in one vault ♡',
    obDesc1: 'Chekis, back-side signatures, ticket wallet & memories — no login, 100% offline, stays on your device.',
    obTitle2: 'Scan one by one, deskewed & color-balanced ♡',
    obDesc2: 'Supports Instax Mini, Square & Wide, with back-side pairing and calendar browsing.',
    obNext: 'Next ♡',
    obStartScan: 'Scan My First Cheki ♡',
    obSkip: 'Skip to Vault',
    obPrivacyFooter: 'No account · Zero ads · Local-only storage',

    scanEntryTitle: 'Scan',
    scanEntrySub: 'Crisp scans, one card at a time ♡',
    scanEntryBubble: 'Snap a Cheki and I’ll keep it neat in your vault ♡',
    scanOptCameraTitle: 'Single Card Camera',
    scanOptCameraDesc: 'Auto edge detection, deskew & white-border balance with 1×–3× zoom.',
    scanOptAlbumTitle: 'Batch Import from Album',
    scanOptAlbumDesc: 'Import photos shot with your native camera into your Scanned list.',
    scanRulesTitle: 'Before picking photos ♡',
    scanRule1: 'Up to 30 photos per batch; 1 Cheki per photo gives the cleanest crop',
    scanRule2: 'JPG / PNG / HEIC supported — processed 100% locally, never uploaded',
    scanRule3: 'Unsaved scans stay in your Scanned list even if you close the app',
    scanPrivacyNote: '♡ All scanning runs offline on your device. Photos are never uploaded or used to train AI.',

    camBack: 'Scan Mode',
    camStateLoading: 'Starting camera…',
    camStateSearching: 'Looking for card…',
    camStateLocked: 'Card locked ✓',
    camStateError: 'Camera unavailable',
    camLoadingTitle: 'Starting camera…',
    camLoadingDesc: 'Shutter unlocks as soon as the live view is ready ♡',
    camBubbleSearching: 'Frame one Cheki — I’m watching the edges ♡',
    camBubbleLocked: 'Found it! Hold steady to auto-snap ♡',
    camBubbleError: 'No worries — Album Import works great too ♡',
    camHintDistance: 'Center card',
    camHintAlign: 'Keep flat',
    camHintSteady: 'Hold steady',
    camHintLocked: 'Edges locked ✓',
    camStabilizing: (pct) => `Hold steady… ${pct}%`,
    camAutoTitle: 'Auto Capture',
    camAutoDesc: 'Snaps automatically when edges lock & steady (saved across sessions).',
    camErrTitle: 'Camera couldn’t start',
    camErrDeniedTitle: 'Camera permission denied or unsupported',
    camErrDeniedDesc: 'Your saved Chekis are safe. Enable camera access or use Album Import:',
    camErrStep1: 'Open Phone Settings → Browser → Camera',
    camErrStep2: 'Choose "Allow"',
    camErrStep3: 'Return and tap "Retry Camera" or use "Album Import"',
    camErrRetry: 'Retry Camera',
    camErrAlbum: 'Album Import',
    camBtnAlbum: 'Album',
    camBtnAlbumSub: 'Multi-select',
    camBtnScanned: 'Scanned',
    camBtnScannedEmpty: 'Empty',
    camBtnScannedCount: (n) => `${n} waiting`,
    camShutterReady: 'Snap',
    camShutterWait: 'Waiting…',
    offlineBadge: '✦ Offline Ready · On-Device',
    batchScanning: (curr, total, found) => `Processing ${curr}/${total} (${found} ready)…`,

    btnRetake: 'Camera',
    titleAdjustCorners: 'Adjust Corners',
    btnRedetect: 'Re-detect',
    btnRedetecting: 'Finding…',
    cornerBubble: 'Drag the 4 pink handles — a 2.5× loupe helps you line up each corner ♡',
    cornerLabels: ['TL', 'TR', 'BR', 'BL'],
    cornerSuffix: '',
    labelFilmFormat: 'Film Format',
    btnReset: 'Reset',
    btnUndo: 'Undo',
    btnUseOriginal: 'Full Frame',
    btnDeskewAndEnhance: 'Deskew & Color ♡',
    btnAddFrame: 'Add Frame',
    btnRemoveFrame: 'Remove',
    frameLabel: (n) => `Card #${n}`,
    btnSplitAndContinue: (n) => `Split into ${n} Cards ♡`,

    btnAdjustCorners: 'Corners',
    titleEnhance: 'Color & Enhance',
    enhanceSub: 'Live deskew preview, non-destructive',
    cropFullCard: 'Keep Border',
    cropPhotoOnly: 'Photo Only',
    autoWbTitle: 'White-Border Auto WB',
    autoWbDesc: 'Samples the Instax white chin to neutralize venue lighting.',
    presetLabel: 'Presets',
    presetNatural: 'Natural',
    presetClear: 'Clear',
    presetWarm: 'Warm Film',
    labelRatio: 'Format',
    sliderLabel: 'Fine-tune (live)',
    sliderExposure: 'Exposure',
    sliderContrast: 'Contrast',
    sliderWarmth: 'Warmth',
    sliderSaturation: 'Vivid',
    sliderShadow: 'Shadows',
    sliderSharpen: 'Sharpen',
    btnSaveNow: 'Save to Photos',
    btnDoneAddToQueue: 'Add to Scanned List ♡',
    toastShared: 'Share sheet opened ♡',
    toastDownloaded: 'Saved high-res Cheki ♡',

    btnScanMore: 'Scan More',
    batchImportMore: 'Add Photos',
    titleQueue: (n) => `Scanned List (${n})`,
    queueSub: 'Saved automatically — persists even if you close the app',
    btnClear: 'Clear',
    badgePendingDeskew: 'Review',
    cropFullShort: 'Border',
    cropPhotoShort: 'Photo',
    btnSaveToAlbum: 'Tag & Save to Vault',
    btnSaveAll: (n) => `Save All to Photos (${n})`,
    btnRendering: 'Rendering high-res…',
    iosSaveHint: 'On iPhone, tap "Save Images" in the share sheet to save all to Photos',
    queueEmptyTitle: 'Scanned list is empty',
    queueEmptyDesc: 'Captured or imported Chekis wait here until you save them to your vault ♡',

    saveModalTitle: (n) => `Tag & Save to Vault (${n})`,
    saveModalBubble: 'Fill once to apply to the whole batch — skip anything you want ♡',
    fieldMember: 'Member',
    fieldMemberPlaceholder: 'e.g. Mio (optional)',
    fieldGroup: 'Group',
    fieldGroupPlaceholder: 'e.g. Group Name',
    fieldEvent: 'Event',
    fieldEventPlaceholder: 'e.g. Winter Live / Birthday',
    fieldDate: 'Date',
    fieldLocation: 'Venue / Location',
    fieldLocationPlaceholder: 'e.g. Shibuya / Kowloon',
    fieldStorageLoc: 'Physical Storage Location',
    fieldStorageLocPlaceholder: 'e.g. Binder A · Page 12',
    fieldPrice: 'Price per Cheki',
    fieldPricePlaceholder: 'e.g. 100 (optional, 0 ok)',
    fieldPriceSyncExpense: 'Prices are automatically totaled in Events → Spending ♡',
    fieldPriceTotalHint: (count, total) => `${count} Chekis · Total ${total}`,
    fieldStatus: 'Status',
    statusHave: 'Have',
    statusWant: 'Want',
    statusDup: 'Duplicate',
    fieldTags: 'Tags (comma-separated)',
    fieldTagsPlaceholder: 'e.g. signed, casual, winter',
    fieldMemo: 'Private Note (auto-hidden when sharing)',
    fieldMemoPlaceholder: 'What you talked about…',
    btnConfirmSaveAlbum: (n) => `Save to Local Vault (${n}) ♡`,
    btnCancel: 'Cancel',

    albumTitle: 'Vault',
    albumSub: (total) => `${total} items · Stored offline`,
    albumBubble: 'Check here before buying — spot duplicates & binder locations fast ♡',
    albumEmptyTitle: 'Your vault is empty',
    albumEmptyDesc: 'Tap the center pink Scan button to add your first Cheki ♡',
    albumSearchEmptyTitle: 'No matches found…',
    albumSearchEmptyDesc: 'Try another keyword or clear your filters.',
    viewGrid: 'Grid',
    viewCalendar: 'Calendar',
    filterAll: 'All',
    filterFavorites: 'Favorites',
    searchPlaceholder: 'Search member, event, binder location, note…',
    noChekisOnDate: 'No Chekis recorded on this date',
    hasBackBadge: 'Back',

    detailBackBtn: 'Back to Vault',
    detailFront: 'Front ♡',
    detailBack: 'Back · Signature',
    detailStorageTitle: 'Physical Storage Location',
    detailStorageEmpty: 'Not set (tap Edit to record binder & page)',
    detailMoreFields: 'More Details (Tags & Notes)',
    btnAddBack: 'Add Back Side',
    btnReplaceBack: 'Replace Back',
    btnExportPhoto: 'Save to Photos',
    btnEditInfo: 'Edit',
    btnSaveChanges: 'Save Changes ♡',
    btnDeleteCheki: 'Delete Item',
    confirmDelete: 'Delete this Cheki from your local vault?',

    eventsTitle: 'Events',
    eventsSub: 'Oshikatsu calendar & Ticket Wallet',
    eventsTabList: 'Calendar',
    eventsTabWallet: 'Tickets',
    eventsAddBtn: 'Add Event',
    eventsUpcoming: 'Upcoming ✦',
    eventsPast: 'Past Records ♡',
    eventsEmptyTitle: 'No events yet',
    eventsEmptyDesc: 'Tap any date on the calendar or + above to add a live or cheki event ♡',
    eventsToday: 'Today',
    eventsNoEventsOnDate: 'No events on this day',
    eventsAddOnDate: (date) => `Add event on ${date}`,
    eventsLegendEvent: 'Event',
    eventsLegendCheki: 'Cheki',
    eventsChekiCountOnDate: (n) => `${n} Chekis saved on this day ♡`,
    eventsCategoryLabel: 'Category',
    eventCategories: {
      live: 'Live / Show',
      cheki: 'Cheki Event',
      preorder: 'Pre-order',
      lottery: 'Lottery Due',
      other: 'Other',
    },

    oshiSectionTitle: 'My Oshi Profiles',
    oshiAddBtn: 'Add Oshi',
    oshiEmptyHint: 'Register your Oshi with custom colors & groups for 1-tap tagging when saving or tracking ♡',
    oshiNamePlaceholder: 'Member name',
    oshiBirthdayLabel: 'Birthday',
    oshiSinceLabel: 'Stanning since',
    oshiColorLabel: 'Oshi Color',
    oshiDaysLabel: (d) => `${d} days ♡`,
    oshiQuickPickLabel: 'Quick-pick by Group',
    oshiUngrouped: 'Solo / Ungrouped',
    oshiEditBtn: 'Edit Profile',
    oshiAddMemberShort: 'Add Member',
    oshiExistingGroups: 'Existing Groups',

    eventsTabExpense: 'Spending',
    expenseTitle: 'Oshi Spending',
    expenseAddBtn: 'Add Expense',
    expenseMonthSpent: 'This Month',
    expenseBudgetLabel: 'Monthly Budget',
    expenseBudgetUnset: 'Tap to set budget',
    expenseBudgetRemaining: (amt) => `${amt} left`,
    expenseBudgetOver: (amt) => `Over by ${amt}`,
    expenseHideToggle: 'Hide amounts',
    expenseShowToggle: 'Show amounts',
    expenseCategories: {
      ticket: 'Ticket',
      cheki: 'Cheki',
      goods: 'Goods',
      transport: 'Transport',
      hotel: 'Hotel',
      food: 'Food',
      other: 'Other',
    },
    expenseUnitPrice: 'Unit price (0 ok)',
    expenseQuantity: 'Qty',
    expenseLinkEvent: 'Link to Event (optional)',
    expenseNoEvent: 'No linked event',
    expenseEmptyTitle: 'No expenses this month',
    expenseEmptyDesc: 'Log tickets, chekis, goods & transport with qty × unit price. Masked by default ♡',
    expenseChekiCalcTitle: 'How many more Chekis can I get?',
    expenseChekiUnitLabel: 'Price per Cheki',
    expenseChekiCanTake: (n) => `About ${n} more Chekis ♡`,
    expenseAutoChekiSection: (n) => `Auto-calculated from Cheki Vault (${n})`,
    expenseAutoBadge: 'Auto',

    settingPinLock: 'App Privacy Lock (PIN)',
    pinEnabled: 'ON',
    pinDisabled: 'OFF',
    pinEnterPrompt: 'Enter 4-digit PIN to unlock ♡',
    pinSetPrompt: 'Set a 4-digit PIN',
    pinWrong: 'Incorrect PIN, try again',
    pinRemoveBtn: 'Disable PIN Lock',
    walletBubble: 'Track cheki tickets & points — tap + / − one-handed at the venue ♡',
    walletAddBtn: 'Add Ticket',
    walletEmptyTitle: 'Ticket wallet is empty',
    walletEmptyDesc: 'Add cheki tickets, sign tickets, or point cards to check balances offline.',
    walletExpires: 'Exp',
    walletNoExpiry: 'No expiry',
    walletRecentLog: (d) => (d > 0 ? `Last +${d}` : `Last ${d}`),
    walletTypeLabel: 'Ticket Type',
    walletTypes: {
      cheki: 'Cheki Ticket',
      point: 'Points',
      video: 'Video Ticket',
      other: 'Other',
    },
    walletTitlePlaceholder: 'Custom name (optional, defaults to type)',

    memoriesTitle: 'Memories',
    memoriesSub: 'Every day of oshikatsu, kept forever ♡',
    memoriesHeroLabel: 'Oshikatsu Recap',
    memoriesHeroSummary: (count, days) => `${count} Chekis across ${days} memorable days ♡`,
    periodAll: 'All',
    periodYear: 'Year',
    periodMonth: 'Month',
    kpiTotal: 'Total',
    kpiMembers: 'Members',
    kpiEvents: 'Events',
    kpiDays: 'Days',
    sectionMemberRank: 'Members (tap for timeline)',
    sectionMonthlyTrend: 'Monthly Trend',
    sectionShareStudio: 'Share Studio',
    privacyAutoMasked: 'Private notes, costs & exact venues are auto-hidden ♡',
    fieldHashtags: 'Hashtags',
    btnGenShareCard: 'Generate Stats Share Card',
    btnGenWallpaper: 'Generate Lock Screen Wallpaper',
    milestoneFirst: 'First Met #1',
    milestoneNth: (n) => `Milestone #${n}`,
    timelineTitle: (name) => `${name} Timeline`,
    firstMetLabel: 'First Met',
    latestMetLabel: 'Latest',
    shareCardTitle: 'My Cheki Memories',
    generatingImage: 'Rendering high-res…',
    statsEmptyHint: 'Save Chekis to your vault to unlock stats, member timelines, and wallpapers ♡',

    meTitle: 'Me',
    meSub: 'Backup, language & settings',
    meBubble: 'Your vault is safe! Export a ZIP backup anytime ♡',
    backupTitle: 'Local Storage & Backup',
    storageUsed: (mb) => `Local storage used: ${mb} MB`,
    storagePersisted: 'Persistent storage: ON ✓',
    storageNotPersisted: 'Add to Home Screen (PWA) to protect local data',
    iosPwaHint: 'On iPhone, tap Safari Share → "Add to Home Screen" for full offline access.',
    btnExportZip: 'Export Full ZIP Backup',
    btnImportZip: 'Restore from ZIP',
    backupImported: (n) => `Restored ${n} Chekis ♡`,
    btnClearStorage: 'Clear Local Storage',
    clearStorageTitle: 'Clear all local data?',
    clearStorageDesc:
      'This permanently deletes all saved Chekis, unsaved scan drafts, calendar events, and ticket wallet records on this device. Export a ZIP backup first if needed.',
    btnConfirmClearStorage: 'Delete Everything',
    storageCleared: 'All local data cleared ✓',
    settingsSection: 'Preferences',
    settingLanguage: 'Language',
    settingTheme: 'Oshi Theme Color',
    themeNames: {
      pink: 'Sakura Pink',
      sky: 'Sky Blue',
      mint: 'Mint',
      lavender: 'Lavender',
      peach: 'Peach',
      butter: 'Lemon',
      dark: 'Venue Dark',
    },
    settingMascot: 'Mascot Visibility',
    mascotNormal: 'Always with you',
    mascotLess: 'Subtle (no bubbles)',
    mascotCalm: 'Calm (hidden)',
    settingAutoCapture: 'Camera Auto Capture',
    plannedBudgetTitle: 'Private Spending & Goals',
    plannedBadge: 'Planned',
    plannedBudgetDesc: 'Masked amounts, auto Cheki cost tracking, monthly budget & birthday fund (optional module).',
  },
};
