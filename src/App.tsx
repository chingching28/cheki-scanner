import React, { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { CameraView } from './features/camera/CameraView';
import { CornerOverlay } from './features/editor/CornerOverlay';
import { EnhancePanel } from './features/editor/EnhancePanel';
import { QueueView } from './features/export/QueueView';
import { GalleryView } from './features/gallery/GalleryView';
import { StatsView } from './features/stats/StatsView';
import { useScanStore } from './store/scanQueueStore';
import { detectorClient } from './workers/detectorClient';

export const App: React.FC = () => {
  const screen = useScanStore((s) => s.screen);
  const setEngineStatus = useScanStore((s) => s.setEngineStatus);
  const setOfflineReady = useScanStore((s) => s.setOfflineReady);

  useEffect(() => {
    // 1. Initialize ONNX Runtime Web Worker (with automatic fallback)
    void detectorClient.init().then((res) => {
      setEngineStatus(res.ready, res.engine, res.message || '');
    });

    // 2. Register PWA Service Worker for 100% offline usage & auto-reload on update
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
  }, [setEngineStatus, setOfflineReady]);

  return (
    <main className="h-full w-full overflow-hidden bg-slate-950 text-slate-50">
      {screen === 'camera' && <CameraView />}
      {screen === 'corners' && <CornerOverlay />}
      {screen === 'enhance' && <EnhancePanel />}
      {screen === 'queue' && <QueueView />}
      {screen === 'gallery' && <GalleryView />}
      {screen === 'stats' && <StatsView />}
    </main>
  );
};

export default App;
