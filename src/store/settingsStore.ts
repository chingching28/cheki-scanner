import { create } from 'zustand';

export type MascotMode = 'normal' | 'less' | 'calm';

const KEY = 'chekiscan-settings-v1';

interface PersistedSettings {
  autoCapture: boolean;
  mascotMode: MascotMode;
  onboarded: boolean;
}

function load(): PersistedSettings {
  const defaults: PersistedSettings = { autoCapture: true, mascotMode: 'normal', onboarded: false };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<PersistedSettings>) };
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

interface SettingsState extends PersistedSettings {
  setAutoCapture: (v: boolean) => void;
  setMascotMode: (m: MascotMode) => void;
  setOnboarded: (v: boolean) => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  const persist = () => {
    const { autoCapture, mascotMode, onboarded } = get();
    save({ autoCapture, mascotMode, onboarded });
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
    setOnboarded: (onboarded) => {
      set({ onboarded });
      persist();
    },
  };
});
