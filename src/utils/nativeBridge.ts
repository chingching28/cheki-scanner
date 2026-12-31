import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { THEME_OPTIONS, ThemeId } from '../store/settingsStore';

/**
 * True when running inside the Capacitor iOS / Android native app wrapper.
 * False on Web / GitHub Pages / PWA.
 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function hapticLight(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // ignore on unsupported devices
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // ignore
  }
}

export async function syncNativeStatusBar(theme: ThemeId): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const opt = THEME_OPTIONS.find((t) => t.id === theme);
    const isDark = theme === 'dark';
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android' && opt?.metaColor) {
      await StatusBar.setBackgroundColor({ color: opt.metaColor });
    }
  } catch {
    // ignore
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // ignore
  }
}
