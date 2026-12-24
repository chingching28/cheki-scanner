export type Locale = 'zh-HK' | 'ja' | 'en';

export const LOCALE_LABELS: Record<Locale, string> = {
  'zh-HK': '繁中',
  ja: '日本語',
  en: 'EN',
};

export const LOCALE_ORDER: Locale[] = ['zh-HK', 'ja', 'en'];

export interface TranslationDict {
  // Camera
  engineOnnx: string;
  engineFallback: string;
  offlineReady: string;
  autoCaptureOn: string;
  autoCaptureOff: string;
  albumModeTitle: string;
  cameraUnsupported: string;
  cameraDenied: string;
  pickFromAlbum: string;
  hintStabilizing: (pct: number) => string;
  hintDetected: string;
  hintAlignCenter: string;
  btnAlbumImport: string;
  btnScannedCount: (n: number) => string;
  ariaCapture: string;
  batchScanning: (curr: number, total: number, found: number) => string;
  batchImportMore: string;

  // Color presets
  presetNatural: string;
  presetClear: string;
  presetWarm: string;

  // Permanent Album / Gallery
  navScan: string;
  navAlbum: string;
  btnSaveToAlbum: string;
  saveModalTitle: (n: number) => string;
  fieldMember: string;
  fieldMemberPlaceholder: string;
  fieldGroup: string;
  fieldGroupPlaceholder: string;
  fieldEvent: string;
  fieldEventPlaceholder: string;
  fieldDate: string;
  fieldLocation: string;
  fieldLocationPlaceholder: string;
  fieldTags: string;
  fieldTagsPlaceholder: string;
  fieldMemo: string;
  fieldMemoPlaceholder: string;
  btnConfirmSaveAlbum: (n: number) => string;
  btnCancel: string;
  albumTitle: (n: number) => string;
  albumEmptyTitle: string;
  albumEmptyDesc: string;
  viewGrid: string;
  viewCalendar: string;
  filterAll: string;
  filterFavorites: string;
  searchPlaceholder: string;
  btnBackup: string;
  backupTitle: string;
  storageUsed: (mb: string) => string;
  storagePersisted: string;
  storageNotPersisted: string;
  iosPwaHint: string;
  btnExportZip: string;
  btnImportZip: string;
  backupImported: (n: number) => string;
  detailFront: string;
  detailBack: string;
  btnAddBack: string;
  btnReplaceBack: string;
  btnExportPhoto: string;
  btnEditInfo: string;
  btnSaveChanges: string;
  btnDeleteCheki: string;
  confirmDelete: string;
  noChekisOnDate: string;

  // Milestone 3A: Stats, Timeline & Share
  navStats: string;
  statsTitle: string;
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

  // Corners
  btnRetake: string;
  titleAdjustCorners: string;
  btnRedetect: string;
  btnRedetecting: string;
  cornerLabels: [string, string, string, string];
  cornerSuffix: string;
  labelFilmFormat: string;
  btnReset: string;
  btnDeskewAndEnhance: string;

  // Enhance
  btnAdjustCorners: string;
  titleEnhance: string;
  cropFullCard: string;
  cropPhotoOnly: string;
  autoWbOn: string;
  autoWbOff: string;
  labelRatio: string;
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

  // Queue
  btnScanMore: string;
  titleQueue: (n: number) => string;
  btnClear: string;
  badgePendingDeskew: string;
  cropFullShort: string;
  cropPhotoShort: string;
  btnSaveAll: (n: number) => string;
  btnRendering: string;
  iosSaveHint: string;
}

export const TRANSLATIONS: Record<Locale, TranslationDict> = {
  'zh-HK': {
    engineOnnx: 'ONNX AI 偵測',
    engineFallback: '內建邊緣偵測',
    offlineReady: '離線就緒',
    autoCaptureOn: '自動影相：開',
    autoCaptureOff: '自動影相：關',
    albumModeTitle: '相簿高畫質掃瞄模式',
    cameraUnsupported: '此瀏覽器不支援即時鏡頭，請使用下方「相簿匯入」功能。',
    cameraDenied: '無法開啟相機（請檢查權限或改用「相簿匯入」高畫質掃瞄）。',
    pickFromAlbum: '從相簿揀選拍立得相片',
    hintStabilizing: (pct) => `保持穩定，自動掃瞄中 ${pct}%...`,
    hintDetected: '已偵測到拍立得邊框，撳快門或保持穩定',
    hintAlignCenter: '將拍立得置於鏡頭中央',
    btnAlbumImport: '相簿匯入',
    btnScannedCount: (n) => `已掃 (${n})`,
    ariaCapture: '拍攝拍立得',
    batchScanning: (curr, total, found) => `正在分析第 ${curr}/${total} 張相片（已切出 ${found} 張拍立得）...`,
    batchImportMore: '批次匯入',

    presetNatural: '自然還原',
    presetClear: '通透人像',
    presetWarm: '復古暖調',

    navScan: '掃瞄',
    navAlbum: '相簿',
    btnSaveToAlbum: '存入永久相簿',
    saveModalTitle: (n) => `存入本地相簿 (${n} 張)`,
    fieldMember: '成員名稱',
    fieldMemberPlaceholder: '例如：成員名（可留空）',
    fieldGroup: '團體',
    fieldGroupPlaceholder: '例如：團體名稱',
    fieldEvent: '活動名稱',
    fieldEventPlaceholder: '例如：聖誕 Live / 生日祭',
    fieldDate: '活動日期',
    fieldLocation: '地點 / 場館',
    fieldLocationPlaceholder: '例如：九龍灣 / 渋谷',
    fieldTags: '標籤（逗號分隔）',
    fieldTagsPlaceholder: '例如：簽名, 私服, 雙人',
    fieldMemo: '備註 / 對話紀錄',
    fieldMemoPlaceholder: '記低當時講咗咩...',
    btnConfirmSaveAlbum: (n) => `確認存入相簿 (${n} 張)`,
    btnCancel: '取消',
    albumTitle: (n) => `拍立得相簿 (${n})`,
    albumEmptyTitle: '相簿仲未有拍立得',
    albumEmptyDesc: '掃瞄並拉直拍立得之後，撳「存入永久相簿」就可以離線收藏同按月曆重溫！',
    viewGrid: '格仔',
    viewCalendar: '月曆',
    filterAll: '全部',
    filterFavorites: '最愛',
    searchPlaceholder: '搜尋成員、團體、活動、地點...',
    btnBackup: '備份',
    backupTitle: '本地相簿與備份',
    storageUsed: (mb) => `已使用本地空間：${mb} MB`,
    storagePersisted: '已啟用持久化保護',
    storageNotPersisted: '建議加入主畫面 (PWA) 防止瀏覽器清快取',
    iosPwaHint: 'iPhone 用戶請撳 Safari 分享 →「加入主畫面」，確保相簿永久保存且可完全離線開啟。',
    btnExportZip: '一鍵匯出完整備份 (.zip)',
    btnImportZip: '從備份檔還原 (.zip)',
    backupImported: (n) => `已成功還原 ${n} 張拍立得！`,
    detailFront: '正面',
    detailBack: '背面簽名',
    btnAddBack: '補掃 / 加入背面',
    btnReplaceBack: '更換背面相片',
    btnExportPhoto: '存去系統相簿',
    btnEditInfo: '編輯資料',
    btnSaveChanges: '儲存修改',
    btnDeleteCheki: '刪除',
    confirmDelete: '確定要由本地相簿刪除呢張拍立得？',
    noChekisOnDate: '呢一日暫時未有拍立得紀錄',

    navStats: '統計',
    statsTitle: '推活統計與回憶',
    periodAll: '全部',
    periodYear: '今年',
    periodMonth: '本月',
    kpiTotal: '拍立得總數',
    kpiMembers: '成員數',
    kpiEvents: '活動數',
    kpiDays: '見面日數',
    sectionMemberRank: '成員排行榜（點開睇時間線）',
    sectionMonthlyTrend: '每月收藏趨勢',
    sectionShareStudio: '社群分享與桌布工坊',
    privacyAutoMasked: '分享圖會自動隱藏私人備註、金額與精準定位',
    fieldHashtags: '自訂 Hashtag',
    btnGenShareCard: '一鍵生成統計分享圖',
    btnGenWallpaper: '生成拍立得手機桌布',
    milestoneFirst: '首次見面 #1',
    milestoneNth: (n) => `第 ${n} 張里程碑`,
    timelineTitle: (name) => `${name} 嘅推活時間線`,
    firstMetLabel: '首次見面',
    latestMetLabel: '最近一次',
    shareCardTitle: '我的推活拍立得紀錄',
    generatingImage: '正在生成高清圖片...',
    statsEmptyHint: '存入幾張拍立得去永久相簿之後，就會自動生成統計圖表、成員時間線同手機桌布！',

    btnRetake: '重拍',
    titleAdjustCorners: '調整四邊角點',
    btnRedetect: '自動偵測',
    btnRedetecting: '偵測中...',
    cornerLabels: ['左上', '右上', '右下', '左下'],
    cornerSuffix: '角',
    labelFilmFormat: '相紙規格',
    btnReset: '重設',
    btnDeskewAndEnhance: '拉直並調色',

    btnAdjustCorners: '調整角點',
    titleEnhance: '拍立得調色與優化',
    cropFullCard: '保留白邊',
    cropPhotoOnly: '純相片',
    autoWbOn: '白邊白平衡 開',
    autoWbOff: '白邊白平衡 關',
    labelRatio: '比例規格',
    sliderExposure: '曝光',
    sliderContrast: '對比',
    sliderWarmth: '色溫',
    sliderSaturation: '飽和',
    sliderShadow: '暗部',
    sliderSharpen: '銳化',
    btnSaveNow: '直接儲存',
    btnDoneAddToQueue: '完成並加入佇列',
    toastShared: '已開啟系統儲存選單',
    toastDownloaded: '已下載高清拍立得圖片',

    btnScanMore: '繼續掃瞄',
    titleQueue: (n) => `本次掃瞄佇列 (${n})`,
    btnClear: '清空',
    badgePendingDeskew: '待確認拉直',
    cropFullShort: '白邊',
    cropPhotoShort: '純相片',
    btnSaveAll: (n) => `一次過儲存全部 (${n} 張)`,
    btnRendering: '正在生成高清圖片...',
    iosSaveHint: 'iPhone 用戶撳「儲存全部」後，喺系統選單揀「儲存影像」即可全部存入相簿',
  },

  ja: {
    engineOnnx: 'ONNX AI 検出',
    engineFallback: '標準エッジ検出',
    offlineReady: 'オフライン対応',
    autoCaptureOn: '自動撮影：ON',
    autoCaptureOff: '自動撮影：OFF',
    albumModeTitle: 'アルバム高画質スキャン',
    cameraUnsupported: 'このブラウザはカメラ非対応です。下の「アルバム」から読み込んでください。',
    cameraDenied: 'カメラを起動できません（権限を確認するか「アルバム」から読み込んでください）。',
    pickFromAlbum: 'アルバムからチェキ写真を選択',
    hintStabilizing: (pct) => `そのまま固定してください ${pct}%...`,
    hintDetected: 'チェキの枠を検出しました・シャッターまたは静止で撮影',
    hintAlignCenter: 'チェキをカメラ中央に合わせてください',
    btnAlbumImport: 'アルバム',
    btnScannedCount: (n) => `スキャン (${n})`,
    ariaCapture: 'チェキを撮影',
    batchScanning: (curr, total, found) => `${curr}/${total} 枚目を解析中（${found}枚のチェキを検出）...`,
    batchImportMore: '追加読込',

    presetNatural: 'ナチュラル',
    presetClear: '透明感',
    presetWarm: 'レトロ暖色',

    navScan: 'スキャン',
    navAlbum: 'アルバム',
    btnSaveToAlbum: 'アルバムに保存',
    saveModalTitle: (n) => `ローカルアルバムに保存 (${n}枚)`,
    fieldMember: 'メンバー名',
    fieldMemberPlaceholder: '例：メンバー名',
    fieldGroup: 'グループ',
    fieldGroupPlaceholder: '例：グループ名',
    fieldEvent: 'イベント名',
    fieldEventPlaceholder: '例：生誕祭 / 対バンライブ',
    fieldDate: '日付',
    fieldLocation: '会場 / 場所',
    fieldLocationPlaceholder: '例：渋谷 / 新宿',
    fieldTags: 'タグ（カンマ区切り）',
    fieldTagsPlaceholder: '例：サインあり, 私服, 2ショット',
    fieldMemo: 'メモ・会話記録',
    fieldMemoPlaceholder: '話した内容や思い出...',
    btnConfirmSaveAlbum: (n) => `アルバムに保存 (${n}枚)`,
    btnCancel: 'キャンセル',
    albumTitle: (n) => `チェキアルバム (${n})`,
    albumEmptyTitle: 'まだチェキがありません',
    albumEmptyDesc: 'スキャン後に「アルバムに保存」を押すと、オフラインで整理・カレンダー振り返りができます。',
    viewGrid: '一覧',
    viewCalendar: 'カレンダー',
    filterAll: 'すべて',
    filterFavorites: 'お気に入り',
    searchPlaceholder: 'メンバー・グループ・イベントを検索...',
    btnBackup: 'バックアップ',
    backupTitle: 'ストレージとバックアップ',
    storageUsed: (mb) => `使用中の容量：${mb} MB`,
    storagePersisted: '永続ストレージ保護 ON',
    storageNotPersisted: 'ホーム画面に追加するとデータが安全に保たれます',
    iosPwaHint: 'iPhoneはSafariの共有→「ホーム画面に追加」で完全オフライン＆長期保存が可能です。',
    btnExportZip: 'ZIPバックアップを書き出す',
    btnImportZip: 'ZIPバックアップから復元',
    backupImported: (n) => `${n}枚のチェキを復元しました！`,
    detailFront: 'オモテ',
    detailBack: 'ウラ面',
    btnAddBack: 'ウラ面を追加',
    btnReplaceBack: 'ウラ面を変更',
    btnExportPhoto: '写真に保存',
    btnEditInfo: '情報編集',
    btnSaveChanges: '変更を保存',
    btnDeleteCheki: '削除',
    confirmDelete: 'このチェキをアルバムから削除しますか？',
    noChekisOnDate: 'この日のチェキはありません',

    navStats: '統計',
    statsTitle: '推し活統計・思い出',
    periodAll: '全期間',
    periodYear: '今年',
    periodMonth: '今月',
    kpiTotal: '合計チェキ',
    kpiMembers: 'メンバー',
    kpiEvents: 'イベント',
    kpiDays: '参加日数',
    sectionMemberRank: 'メンバー別ランキング（タップで年表）',
    sectionMonthlyTrend: '月別推移',
    sectionShareStudio: 'SNSシェア・壁紙作成',
    privacyAutoMasked: '個人メモ・金額・位置情報は自動で非表示になります',
    fieldHashtags: 'ハッシュタグ',
    btnGenShareCard: '統計シェア画像を作成',
    btnGenWallpaper: 'チェキ壁紙コラージュを作成',
    milestoneFirst: '初チェキ #1',
    milestoneNth: (n) => `${n}枚目マイルストーン`,
    timelineTitle: (name) => `${name} との思い出タイムライン`,
    firstMetLabel: '初めて',
    latestMetLabel: '最新',
    shareCardTitle: '推し活チェキレポート',
    generatingImage: '高画質画像を生成中...',
    statsEmptyHint: 'アルバムにチェキを保存すると、ランキング・タイムライン・壁紙が自動作成されます。',

    btnRetake: '撮り直す',
    titleAdjustCorners: '四隅を調整',
    btnRedetect: '自動検出',
    btnRedetecting: '検出中...',
    cornerLabels: ['左上', '右上', '右下', '左下'],
    cornerSuffix: '',
    labelFilmFormat: 'フィルム規格',
    btnReset: 'リセット',
    btnDeskewAndEnhance: '補正して色調整へ',

    btnAdjustCorners: '四隅調整',
    titleEnhance: 'チェキ画質・色補正',
    cropFullCard: '白枠あり',
    cropPhotoOnly: '写真のみ',
    autoWbOn: '白枠WB ON',
    autoWbOff: '白枠WB OFF',
    labelRatio: 'サイズ比率',
    sliderExposure: '明るさ',
    sliderContrast: 'コントラスト',
    sliderWarmth: '暖かさ',
    sliderSaturation: '彩度',
    sliderShadow: 'シャドウ',
    sliderSharpen: 'シャープ',
    btnSaveNow: 'すぐ保存',
    btnDoneAddToQueue: '完了して一覧へ',
    toastShared: '共有メニューを開きました',
    toastDownloaded: '高画質画像をダウンロードしました',

    btnScanMore: '続けてスキャン',
    titleQueue: (n) => `スキャン一覧 (${n}枚)`,
    btnClear: 'すべて削除',
    badgePendingDeskew: '補正待ち',
    cropFullShort: '白枠あり',
    cropPhotoShort: '写真のみ',
    btnSaveAll: (n) => `まとめて保存 (${n}枚)`,
    btnRendering: '高画質画像を生成中...',
    iosSaveHint: 'iPhoneは「まとめて保存」後、メニューの「画像を保存」で写真アプリに一括保存できます',
  },

  en: {
    engineOnnx: 'ONNX AI',
    engineFallback: 'Edge Detect',
    offlineReady: 'Offline Ready',
    autoCaptureOn: 'Auto: ON',
    autoCaptureOff: 'Auto: OFF',
    albumModeTitle: 'High-Res Album Scan',
    cameraUnsupported: 'Live camera is not supported here. Use Album Import below.',
    cameraDenied: 'Camera unavailable. Check permissions or use Album Import.',
    pickFromAlbum: 'Choose Cheki Photos from Album',
    hintStabilizing: (pct) => `Hold steady, auto-capturing ${pct}%...`,
    hintDetected: 'Cheki detected — tap shutter or hold steady',
    hintAlignCenter: 'Center your Cheki in the frame',
    btnAlbumImport: 'Album',
    btnScannedCount: (n) => `Queue (${n})`,
    ariaCapture: 'Capture Cheki',
    batchScanning: (curr, total, found) => `Scanning photo ${curr}/${total} (${found} Chekis found)...`,
    batchImportMore: 'Add Photos',

    presetNatural: 'Natural',
    presetClear: 'Clear',
    presetWarm: 'Warm Film',

    navScan: 'Scan',
    navAlbum: 'Album',
    btnSaveToAlbum: 'Save to Album',
    saveModalTitle: (n) => `Save to Local Album (${n})`,
    fieldMember: 'Member',
    fieldMemberPlaceholder: 'e.g. Member Name',
    fieldGroup: 'Group',
    fieldGroupPlaceholder: 'e.g. Group Name',
    fieldEvent: 'Event',
    fieldEventPlaceholder: 'e.g. Birthday Live / Tour',
    fieldDate: 'Event Date',
    fieldLocation: 'Venue / Location',
    fieldLocationPlaceholder: 'e.g. Shibuya / Kowloon',
    fieldTags: 'Tags (comma-separated)',
    fieldTagsPlaceholder: 'e.g. signed, casual, 2shot',
    fieldMemo: 'Notes / Conversation',
    fieldMemoPlaceholder: 'What you talked about...',
    btnConfirmSaveAlbum: (n) => `Save to Album (${n})`,
    btnCancel: 'Cancel',
    albumTitle: (n) => `Cheki Album (${n})`,
    albumEmptyTitle: 'Your Album is Empty',
    albumEmptyDesc: 'Scan Chekis and tap "Save to Album" to organize offline by member, event, and calendar.',
    viewGrid: 'Grid',
    viewCalendar: 'Calendar',
    filterAll: 'All',
    filterFavorites: 'Favorites',
    searchPlaceholder: 'Search member, group, event, venue...',
    btnBackup: 'Backup',
    backupTitle: 'Local Storage & Backup',
    storageUsed: (mb) => `Local storage used: ${mb} MB`,
    storagePersisted: 'Persistent storage active',
    storageNotPersisted: 'Add to Home Screen (PWA) to protect local data',
    iosPwaHint: 'On iPhone, tap Safari Share → "Add to Home Screen" for full offline access and permanent storage.',
    btnExportZip: 'Export Full Backup (.zip)',
    btnImportZip: 'Restore from Backup (.zip)',
    backupImported: (n) => `Restored ${n} Chekis!`,
    detailFront: 'Front',
    detailBack: 'Back Side',
    btnAddBack: 'Add Back Side',
    btnReplaceBack: 'Replace Back',
    btnExportPhoto: 'Save to Photos',
    btnEditInfo: 'Edit Info',
    btnSaveChanges: 'Save Changes',
    btnDeleteCheki: 'Delete',
    confirmDelete: 'Delete this Cheki from your local album?',
    noChekisOnDate: 'No Chekis recorded on this date',

    navStats: 'Stats',
    statsTitle: 'Stats & Memories',
    periodAll: 'All Time',
    periodYear: 'This Year',
    periodMonth: 'This Month',
    kpiTotal: 'Total Chekis',
    kpiMembers: 'Members',
    kpiEvents: 'Events',
    kpiDays: 'Days',
    sectionMemberRank: 'Member Leaderboard (tap for timeline)',
    sectionMonthlyTrend: 'Monthly Activity',
    sectionShareStudio: 'Share & Wallpaper Studio',
    privacyAutoMasked: 'Private notes, costs & exact locations are auto-hidden',
    fieldHashtags: 'Hashtags',
    btnGenShareCard: 'Generate Stats Share Card',
    btnGenWallpaper: 'Generate Lock Screen Wallpaper',
    milestoneFirst: 'First Cheki #1',
    milestoneNth: (n) => `Milestone #${n}`,
    timelineTitle: (name) => `${name} Timeline`,
    firstMetLabel: 'First Met',
    latestMetLabel: 'Latest',
    shareCardTitle: 'My Cheki Collection',
    generatingImage: 'Generating high-res image...',
    statsEmptyHint: 'Save Chekis to your local album to unlock stats, member milestones, and wallpapers!',

    btnRetake: 'Retake',
    titleAdjustCorners: 'Adjust 4 Corners',
    btnRedetect: 'Auto Detect',
    btnRedetecting: 'Detecting...',
    cornerLabels: ['TL', 'TR', 'BR', 'BL'],
    cornerSuffix: '',
    labelFilmFormat: 'Film Format',
    btnReset: 'Reset',
    btnDeskewAndEnhance: 'Deskew & Enhance',

    btnAdjustCorners: 'Corners',
    titleEnhance: 'Cheki Enhancement',
    cropFullCard: 'With Border',
    cropPhotoOnly: 'Photo Only',
    autoWbOn: 'Border WB ON',
    autoWbOff: 'Border WB OFF',
    labelRatio: 'Format',
    sliderExposure: 'Exposure',
    sliderContrast: 'Contrast',
    sliderWarmth: 'Warmth',
    sliderSaturation: 'Vivid',
    sliderShadow: 'Shadows',
    sliderSharpen: 'Sharpen',
    btnSaveNow: 'Save Now',
    btnDoneAddToQueue: 'Done & Add to Queue',
    toastShared: 'Share sheet opened',
    toastDownloaded: 'Saved high-res Cheki image',

    btnScanMore: 'Scan More',
    titleQueue: (n) => `Scan Queue (${n})`,
    btnClear: 'Clear',
    badgePendingDeskew: 'Needs Crop',
    cropFullShort: 'Border',
    cropPhotoShort: 'Photo',
    btnSaveAll: (n) => `Save All (${n})`,
    btnRendering: 'Rendering high-res...',
    iosSaveHint: 'On iPhone, tap "Save All" and choose "Save Images" in the share sheet',
  },
};
