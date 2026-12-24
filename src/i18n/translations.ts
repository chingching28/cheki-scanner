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
