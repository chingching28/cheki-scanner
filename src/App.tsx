import React, { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { PinLockOverlay } from './components/PinLockOverlay';
import { CameraView } from './features/camera/CameraView';
import { ScanEntryView } from './features/camera/ScanEntryView';
import { CornerOverlay } from './features/editor/CornerOverlay';
import { EnhancePanel } from './features/editor/EnhancePanel';
import { EventsWalletView } from './features/events/EventsWalletView';
import { ChekirokuBridgeModal } from './features/export/ChekirokuBridgeModal';
import { QueueView } from './features/export/QueueView';
import { GalleryView } from './features/gallery/GalleryView';
import { MeView } from './features/me/MeView';
import { OnboardingView } from './features/onboarding/OnboardingView';
import { StatsView } from './features/stats/StatsView';
import { useScanStore } from './store/scanQueueStore';
import { applyMascotModeClass, applyThemeAttr, useSettingsStore } from './store/settingsStore';
import { hideNativeSplash, isNativeApp, syncNativeStatusBar } from './utils/nativeBridge';
import { detectorClient } from './workers/detectorClient';

export const App: React.FC = () => {
  const screen = useScanStore((s) => s.screen);
  const setScreen = useScanStore((s) => s.setScreen);
  const setEngineStatus = useScanStore((s) => s.setEngineStatus);
  const setOfflineReady = useScanStore((s) => s.setOfflineReady);
  const hydrateQueue = useScanStore((s) => s.hydrateQueue);

  const onboarded = useSettingsStore((s) => s.onboarded);
  const mascotMode = useSettingsStore((s) => s.mascotMode);
  const theme = useSettingsStore((s) => s.theme);
  const pinCode = useSettingsStore((s) => s.pinCode);

  const [unlocked, setUnlocked] = useState(() => pinCode.length !== 4);
  const [incomingImportUrl, setIncomingImportUrl] = useState<string | null>(null);

  useEffect(() => {
    const checkHashImport = () => {
      const hash = window.location.hash || '';
      if (hash.includes('v=1&') && hash.includes('r=')) {
        setIncomingImportUrl(window.location.href);
      }
    };
    checkHashImport();
    window.addEventListener('hashchange', checkHashImport);
    return () => window.removeEventListener('hashchange', checkHashImport);
  }, []);

  const clearImportHash = () => {
    setIncomingImportUrl(null);
    if (window.location.hash.includes('v=1&')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    if (pinCode.length !== 4) {
      setUnlocked(true);
    }
  }, [pinCode]);

  useEffect(() => {
    // Apply persisted mascot visibility mode & Oshi color theme
    applyMascotModeClass(mascotMode);
    applyThemeAttr(theme);
    void syncNativeStatusBar(theme);
    void hideNativeSplash();

    // Show onboarding once for brand-new users
    if (!onboarded) {
      setScreen('onboarding');
    }

    // Restore persisted unsaved scanned queue drafts from IndexedDB
    void hydrateQueue();

    // Initialize ONNX Runtime Web Worker (with automatic fallback)
    void detectorClient.init().then((res) => {
      setEngineStatus(res.ready, res.engine, res.message || '');
    });

    // Skip Service Worker inside Capacitor native WebView (assets are bundled locally on-device)
    if (isNativeApp()) {
      setOfflineReady(true);
      return;
    }

    // Register PWA Service Worker for 100% offline usage & auto-reload on update
    registerSW({
      immediate: true,
      onOfflineReady() {
        setOfflineReady(true);
      },
    });

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange);
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, [hydrateQueue, mascotMode, onboarded, setEngineStatus, setOfflineReady, setScreen, theme]);

  return (
    <main className="app-bg h-full w-full overflow-hidden text-[var(--ink)]">
      <div key={screen} className="screen-enter h-full w-full">
        {screen === 'onboarding' && <OnboardingView />}
        {screen === 'gallery' && <GalleryView />}
        {screen === 'events' && <EventsWalletView />}
        {screen === 'scan' && <ScanEntryView />}
        {screen === 'camera' && <CameraView />}
        {screen === 'corners' && <CornerOverlay />}
        {screen === 'enhance' && <EnhancePanel />}
        {screen === 'queue' && <QueueView />}
        {screen === 'memories' && <StatsView />}
        {screen === 'me' && <MeView />}
      </div>

      {incomingImportUrl && unlocked && (
        <ChekirokuBridgeModal
          initialTab="import"
          initialImportUrl={incomingImportUrl}
          onClose={clearImportHash}
          onImported={() => {
            clearImportHash();
            setScreen('gallery');
          }}
        />
      )}

      {!unlocked && pinCode.length === 4 && (
        <PinLockOverlay expectedPin={pinCode} onUnlock={() => setUnlocked(true)} />
      )}
    </main>
  );
};

export default App;
