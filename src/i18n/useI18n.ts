import { create } from 'zustand';
import { LOCALE_ORDER, Locale, TRANSLATIONS, TranslationDict } from './translations';

const STORAGE_KEY = 'cheki-scanner-locale';

function detectInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEY) as Locale | null;
    if (saved && saved in TRANSLATIONS) return saved;
    const lang = (navigator.language || '').toLowerCase();
    if (lang.startsWith('ja')) return 'ja';
    if (lang.startsWith('zh')) return 'zh-HK';
    if (lang.startsWith('en')) return 'en';
  }
  return 'zh-HK';
}

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  cycleLocale: () => void;
}

export const useI18nStore = create<I18nState>((set, get) => ({
  locale: detectInitialLocale(),
  setLocale: (locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // ignore storage errors
    }
    set({ locale });
  },
  cycleLocale: () => {
    const curr = get().locale;
    const idx = LOCALE_ORDER.indexOf(curr);
    const next = LOCALE_ORDER[(idx + 1) % LOCALE_ORDER.length];
    get().setLocale(next);
  },
}));

export type PickFn = (zh: string, ja: string, en: string) => string;

export function useT(): {
  t: TranslationDict;
  locale: Locale;
  cycleLocale: () => void;
  pick: PickFn;
} {
  const locale = useI18nStore((s) => s.locale);
  const cycleLocale = useI18nStore((s) => s.cycleLocale);
  const pick: PickFn = (zh, ja, en) => (locale === 'ja' ? ja : locale === 'en' ? en : zh);
  return { t: TRANSLATIONS[locale], locale, cycleLocale, pick };
}
