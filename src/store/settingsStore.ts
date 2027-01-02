import { create } from 'zustand';

export type MascotMode = 'normal' | 'less' | 'calm';
export type ThemeId = 'pink' | 'sky' | 'mint' | 'lavender' | 'peach' | 'butter' | 'dark';
export type ImageQualityMode = 'standard' | 'hd' | 'ultra';

export interface ImageQualitySpec {
  mimeType: 'image/jpeg' | 'image/png';
  jpegQuality: number;
  scaleFactor: number;
  cameraWidth: number;
  cameraHeight: number;
}

export function getImageQualitySpec(mode: ImageQualityMode): ImageQualitySpec {
  if (mode === 'ultra') {
    return {
      mimeType: 'image/png',
      jpegQuality: 1,
      scaleFactor: 2.0,
      cameraWidth: 3840,
      cameraHeight: 2160,
    };
  }
  if (mode === 'hd') {
    return {
      mimeType: 'image/jpeg',
      jpegQuality: 0.96,
      scaleFactor: 1.5,
      cameraWidth: 3840,
      cameraHeight: 2160,
    };
  }
  return {
    mimeType: 'image/jpeg',
    jpegQuality: 0.9,
    scaleFactor: 1.0,
    cameraWidth: 1920,
    cameraHeight: 1080,
  };
}

export const THEME_OPTIONS: Array<{ id: ThemeId; swatch: string; metaColor: string }> = [
  { id: 'pink', swatch: '#ff7aa8', metaColor: '#ffffff' },
  { id: 'sky', swatch: '#56b4f5', metaColor: '#ffffff' },
  { id: 'mint', swatch: '#3bc4a2', metaColor: '#ffffff' },
  { id: 'lavender', swatch: '#a78bfa', metaColor: '#ffffff' },
  { id: 'peach', swatch: '#fb923c', metaColor: '#ffffff' },
  { id: 'butter', swatch: '#eab308', metaColor: '#ffffff' },
  { id: 'dark', swatch: '#151c32', metaColor: '#0b1020' },
];

export const OSHI_COLOR_PRESETS = [
  '#ff7aa8',
  '#f43f5e',
  '#fb923c',
  '#eab308',
  '#3bc4a2',
  '#56b4f5',
  '#6366f1',
  '#a78bfa',
  '#ec4899',
  '#64748b',
];

const KEY = 'chekiscan-settings-v1';

interface PersistedSettings {
  autoCapture: boolean;
  mascotMode: MascotMode;
  theme: ThemeId;
  onboarded: boolean;
  /** Empty string = PIN lock disabled; 4 digits = enabled */
  pinCode: string;
  /** Private expense tracker defaults */
  hideAmounts: boolean;
  monthlyBudget: number;
  currencySymbol: string;
  /** Timestamp of user's first app launch (used so brand-new users don't see 30-day backup warning on Day 1) */
  firstUsedAt: number;
  /** Timestamp of last ZIP backup (0 = never) */
  lastBackupAt: number;
  /** Timestamp when user dismissed the 30-day backup reminder */
  backupReminderDismissedAt: number;
  /** Persisted Calendar & Expense shared month (P1-5) */
  calendarYear: number;
  /** 0-11 JS month index */
  calendarMonth: number;
  /** Scan & save image quality ('standard' | 'hd' | 'ultra') */
  imageQuality: ImageQualityMode;
  /** Remembered camera zoom level (e.g. 1, 1.5, 2, 3) */
  cameraZoom: number;
  /** Remembered camera flashlight/torch state */
  cameraTorch: boolean;
}

function load(): PersistedSettings {
  const now = new Date();
  const defaults: PersistedSettings = {
    autoCapture: true,
    mascotMode: 'normal',
    theme: 'pink',
    onboarded: false,
    pinCode: '',
    hideAmounts: true,
    monthlyBudget: 0,
    currencySymbol: 'HK$',
    firstUsedAt: Date.now(),
    lastBackupAt: 0,
    backupReminderDismissedAt: 0,
    calendarYear: now.getFullYear(),
    calendarMonth: now.getMonth(),
    imageQuality: 'hd',
    cameraZoom: 1,
    cameraTorch: false,
  };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      save(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    const merged = { ...defaults, ...parsed };
    if (!parsed.firstUsedAt) {
      save(merged);
    }
    return merged;
  } catch {
    return defaults;
  }
}

function save(s: PersistedSettings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

export function applyMascotModeClass(mode: MascotMode) {
  document.body.classList.remove('mascot-less', 'mascot-calm');
  if (mode === 'less') document.body.classList.add('mascot-less');
  if (mode === 'calm') document.body.classList.add('mascot-calm');
}

export function applyThemeAttr(theme: ThemeId) {
  if (theme === 'pink') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
  const opt = THEME_OPTIONS.find((t) => t.id === theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && opt) {
    meta.setAttribute('content', opt.metaColor);
  }
}

interface SettingsState extends PersistedSettings {
  setAutoCapture: (v: boolean) => void;
  setMascotMode: (m: MascotMode) => void;
  setTheme: (t: ThemeId) => void;
  setOnboarded: (v: boolean) => void;
  setPinCode: (pin: string) => void;
  setHideAmounts: (v: boolean) => void;
  setMonthlyBudget: (v: number) => void;
  setCurrencySymbol: (sym: string) => void;
  markBackupDone: () => void;
  dismissBackupReminder: () => void;
  setCalendarMonth: (year: number, month: number) => void;
  setImageQuality: (q: ImageQualityMode) => void;
  setCameraZoom: (z: number) => void;
  setCameraTorch: (on: boolean) => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  const persist = () => {
    const {
      autoCapture,
      mascotMode,
      theme,
      onboarded,
      pinCode,
      hideAmounts,
      monthlyBudget,
      currencySymbol,
      firstUsedAt,
      lastBackupAt,
      backupReminderDismissedAt,
      calendarYear,
      calendarMonth,
      imageQuality,
      cameraZoom,
      cameraTorch,
    } = get();
    save({
      autoCapture,
      mascotMode,
      theme,
      onboarded,
      pinCode,
      hideAmounts,
      monthlyBudget,
      currencySymbol,
      firstUsedAt,
      lastBackupAt,
      backupReminderDismissedAt,
      calendarYear,
      calendarMonth,
      imageQuality,
      cameraZoom,
      cameraTorch,
    });
  };
  return {
    ...load(),
    setAutoCapture: (autoCapture) => {
      set({ autoCapture });
      persist();
    },
    setMascotMode: (mascotMode) => {
      set({ mascotMode });
      applyMascotModeClass(mascotMode);
      persist();
    },
    setTheme: (theme) => {
      set({ theme });
      applyThemeAttr(theme);
      persist();
    },
    setOnboarded: (onboarded) => {
      set({ onboarded });
      persist();
    },
    setPinCode: (pinCode) => {
      set({ pinCode });
      persist();
    },
    setHideAmounts: (hideAmounts) => {
      set({ hideAmounts });
      persist();
    },
    setMonthlyBudget: (monthlyBudget) => {
      set({ monthlyBudget: Math.max(0, monthlyBudget) });
      persist();
    },
    setCurrencySymbol: (currencySymbol) => {
      set({ currencySymbol: currencySymbol || 'HK$' });
      persist();
    },
    markBackupDone: () => {
      set({ lastBackupAt: Date.now() });
      persist();
    },
    dismissBackupReminder: () => {
      set({ backupReminderDismissedAt: Date.now() });
      persist();
    },
    setCalendarMonth: (calendarYear, calendarMonth) => {
      set({ calendarYear, calendarMonth });
      persist();
    },
    setImageQuality: (imageQuality) => {
      set({ imageQuality });
      persist();
    },
    setCameraZoom: (cameraZoom) => {
      set({ cameraZoom: Math.max(1, cameraZoom) });
      persist();
    },
    setCameraTorch: (cameraTorch) => {
      set({ cameraTorch });
      persist();
    },
  };
});
