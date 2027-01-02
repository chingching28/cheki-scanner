import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Images,
  Loader2,
  RotateCcw,
  Zap,
  ZapOff,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { suggestInstaxFormat } from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import {
  Quad,
  estimateQuadAspectRatio,
  getDefaultQuad,
} from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS } from '../../engine/webglRenderer';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import {
  ImageQualityMode,
  getImageQualitySpec,
  useSettingsStore,
} from '../../store/settingsStore';
import { detectorClient } from '../../workers/detectorClient';
import { BatchProgress, processBatchFiles } from '../import/batchImport';
import { useFrameStabilizer } from './useFrameStabilizer';

type CamLifecycleState = 'loading' | 'searching' | 'locked' | 'error';

export const CameraView: React.FC = () => {
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyDetectRef = useRef(false);

  const [camPhase, setCamPhase] = useState<CamLifecycleState>('loading');
  const [retryTick, setRetryTick] = useState(0);
  const [liveQuad, setLiveQuad] = useState<Quad | null>(null);
  const [stability, setStability] = useState(0);
  const [importing, setImporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [videoAspect, setVideoAspect] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [viewfinderSize, setViewfinderSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const autoCapture = useSettingsStore((s) => s.autoCapture);
  const setAutoCapture = useSettingsStore((s) => s.setAutoCapture);
  const imageQuality = useSettingsStore((s) => s.imageQuality);
  const setImageQuality = useSettingsStore((s) => s.setImageQuality);
  const savedCameraZoom = useSettingsStore((s) => s.cameraZoom);
  const setSavedCameraZoom = useSettingsStore((s) => s.setCameraZoom);
  const savedCameraTorch = useSettingsStore((s) => s.cameraTorch);
  const setSavedCameraTorch = useSettingsStore((s) => s.setCameraTorch);

  const [zoom, setZoom] = useState<number>(() => savedCameraZoom || 1);
  const [zoomPresets, setZoomPresets] = useState<number[]>([1, 1.5, 2, 3]);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [digitalZoom, setDigitalZoom] = useState<number>(1);
  const [torchOn, setTorchOn] = useState<boolean>(() => savedCameraTorch);
  const [torchSupported, setTorchSupported] = useState(true);

  const { update: updateStabilizer, reset: resetStabilizer } = useFrameStabilizer();
  const { t } = useT();

  const cycleQuality = () => {
    const order: ImageQualityMode[] = ['standard', 'hd', 'ultra'];
    const next = order[(order.indexOf(imageQuality) + 1) % order.length];
    setImageQuality(next);
  };

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
      setSavedCameraTorch(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
      setSavedCameraTorch(false);
    }
  };

  const engineReady = useScanStore((s) => s.engineReady);
  const items = useScanStore((s) => s.items);
  const addItem = useScanStore((s) => s.addItem);
  const setScreen = useScanStore((s) => s.setScreen);
  const setCornerBackScreen = useScanStore((s) => s.setCornerBackScreen);

  const captureVideoFrame = useCallback(
    async (detectedQuad?: Quad | null) => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || !video.videoHeight) return;

      const z = Math.max(1, digitalZoom);
      const cropW = video.videoWidth / z;
      const cropH = video.videoHeight / z;
      const sx = (video.videoWidth - cropW) * 0.5;
      const sy = (video.videoHeight - cropH) * 0.5;

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(cropW);
      canvas.height = Math.round(cropH);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

      let quad = detectedQuad ?? null;
      if (!quad) {
        const res = await detectorClient.detectFromSource(canvas, 320);
        quad = res.detected ? res.quad : getDefaultQuad();
      }

      const ratio = estimateQuadAspectRatio(quad, canvas.width, canvas.height);
      const formatId = suggestInstaxFormat(ratio);
      const wbGains = computeWhiteBorderAWB(canvas, quad, formatId);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.95)
      );
      if (!blob) return;

      const sourceUrl = URL.createObjectURL(blob);
      addItem(
        {
          sourceUrl,
          sourceBlob: blob,
          sourceWidth: canvas.width,
          sourceHeight: canvas.height,
          quad,
          formatId,
          cropMode: 'full',
          enhance: {
            ...DEFAULT_ENHANCE_PARAMS,
            wbGains,
          },
        },
        true
      );
      resetStabilizer();
      setCornerBackScreen('camera');
      setScreen('corners');
    },
    [addItem, digitalZoom, resetStabilizer, setCornerBackScreen, setScreen]
  );

  const handleSelectZoom = useCallback(
    async (targetZoom: number) => {
      setZoom(targetZoom);
      setSavedCameraZoom(targetZoom);
      resetStabilizer();
      const track = streamRef.current?.getVideoTracks()[0];
      if (track && hwZoomRange) {
        const clamped = Math.max(hwZoomRange.min, Math.min(hwZoomRange.max, targetZoom));
        try {
          await track.applyConstraints({
            advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
          });
          setDigitalZoom(1);
          return;
        } catch {
          // Fallback to digital zoom
        }
      }
      setDigitalZoom(targetZoom);
    },
    [hwZoomRange, resetStabilizer, setSavedCameraZoom]
  );

  // Initialize rear camera
  useEffect(() => {
    let active = true;
    setCamPhase('loading');

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamPhase('error');
        return;
      }
      try {
        const qSpec = getImageQualitySpec(imageQuality);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: qSpec.cameraWidth },
            height: { ideal: qSpec.cameraHeight },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as
          | (MediaTrackCapabilities & { zoom?: { min: number; max: number }; torch?: boolean })
          | undefined;
        const supportsTorch = caps?.torch !== false;
        setTorchSupported(supportsTorch);

        // Restore previous zoom setting (hardware if supported, else digital)
        const targetZoom = useSettingsStore.getState().cameraZoom || 1;
        if (caps?.zoom && caps.zoom.max > caps.zoom.min) {
          setHwZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
          const presets = [1, 1.5, 2];
          if (caps.zoom.max >= 3) presets.push(3);
          setZoomPresets(presets.filter((p) => p <= caps.zoom!.max || p === 1));
          const clampedHw = Math.min(caps.zoom.max, Math.max(caps.zoom.min, targetZoom));
          setZoom(clampedHw);
          setDigitalZoom(1);
          if (clampedHw > caps.zoom.min) {
            try {
              await track.applyConstraints({
                advanced: [{ zoom: clampedHw } as MediaTrackConstraintSet],
              });
            } catch {
              setDigitalZoom(clampedHw);
            }
          }
        } else {
          setHwZoomRange(null);
          setZoomPresets([1, 1.5, 2, 3]);
          setZoom(targetZoom);
          setDigitalZoom(targetZoom);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        // Restore previous flashlight/torch state if it was ON
        const wantTorch = useSettingsStore.getState().cameraTorch;
        if (wantTorch && supportsTorch && track) {
          try {
            await track.applyConstraints({
              advanced: [{ torch: true } as MediaTrackConstraintSet],
            });
            setTorchOn(true);
          } catch {
            setTorchOn(false);
          }
        } else {
          setTorchOn(false);
        }
        setCamPhase('searching');
      } catch {
        setCamPhase('error');
      }
    }

    void startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [retryTick, imageQuality]);

  // Measure viewfinder bounds so <video> and <svg> overlay share 1:1 pixel dimensions
  useEffect(() => {
    const el = viewfinderRef.current;
    if (!el) return;
    const measure = () => {
      setViewfinderSize({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Periodic live detection loop (~6-7 fps)
  useEffect(() => {
    if (!engineReady || camPhase === 'loading' || camPhase === 'error') return;

    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      if (busyDetectRef.current || !video || video.readyState < 2 || !video.videoWidth) {
        return;
      }
      busyDetectRef.current = true;
      try {
        setVideoAspect((prev) =>
          prev.w === video.videoWidth && prev.h === video.videoHeight
            ? prev
            : { w: video.videoWidth, h: video.videoHeight }
        );
        const res = await detectorClient.detectFromSource(video, 256, digitalZoom);
        const stab = updateStabilizer(res.detected, res.quad);
        setLiveQuad(stab.smoothedQuad);
        setStability(stab.stabilityProgress);
        setCamPhase(stab.smoothedQuad ? 'locked' : 'searching');
        if (autoCapture && stab.shouldAutoCapture && stab.smoothedQuad) {
          await captureVideoFrame(stab.smoothedQuad);
        }
      } finally {
        busyDetectRef.current = false;
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [engineReady, camPhase, autoCapture, digitalZoom, updateStabilizer, captureVideoFrame]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setImporting(true);
    setBatchProgress({ currentFile: 1, totalFiles: files.length, foundCards: 0 });
    try {
      await processBatchFiles(files, (p) => setBatchProgress(p));
    } finally {
      setImporting(false);
      setBatchProgress(null);
      e.target.value = '';
    }
  };

  const isLive = camPhase === 'searching' || camPhase === 'locked';
  const fittedVideoBox = (() => {
    if (!videoAspect.w || !videoAspect.h || !viewfinderSize.w || !viewfinderSize.h) {
      return null;
    }
    const scale = Math.min(viewfinderSize.w / videoAspect.w, viewfinderSize.h / videoAspect.h);
    return {
      width: Math.max(1, Math.round(videoAspect.w * scale)),
      height: Math.max(1, Math.round(videoAspect.h * scale)),
    };
  })();
  const statusLabel =
    camPhase === 'loading'
      ? t.camStateLoading
      : camPhase === 'locked'
        ? t.camStateLocked
        : camPhase === 'error'
          ? t.camStateError
          : t.camStateSearching;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#2b1f24]">
      {/* Full-Screen Camera Viewfinder (fills all space above the bottom shutter dock) */}
      <div
        ref={viewfinderRef}
        className="relative flex flex-1 items-center justify-center overflow-hidden bg-black"
      >
        {/* Top Floating Controls Bar */}
        <div className="safe-top absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-3.5 pb-6 pt-2.5">
          <button
            type="button"
            onClick={() => setScreen('scan')}
            className="flex min-h-[38px] items-center gap-1 rounded-full border border-white/25 bg-black/45 px-3 text-xs font-black text-white backdrop-blur-md active:scale-95 transition"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{t.camBack}</span>
          </button>

          <span
            className={`cam-status ${
              camPhase === 'locked' ? 'ok' : camPhase === 'error' ? 'err' : ''
            } text-white`}
            aria-live="polite"
          >
            {statusLabel}
          </span>

          <div className="flex items-center gap-1.5">
            {isLive && torchSupported && (
              <button
                type="button"
                aria-pressed={torchOn}
                aria-label={torchOn ? '關閉閃光燈' : '開啟閃光燈'}
                onClick={() => void handleToggleTorch()}
                className={`flex h-[38px] w-[38px] items-center justify-center rounded-full border backdrop-blur-md active:scale-95 transition ${
                  torchOn
                    ? 'border-[#ffe68a] bg-[#e5a00d]/90 text-[#2b1f24] shadow'
                    : 'border-white/25 bg-black/45 text-white/90'
                }`}
              >
                {torchOn ? (
                  <Flashlight className="h-4 w-4" />
                ) : (
                  <FlashlightOff className="h-4 w-4" />
                )}
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={autoCapture}
              onClick={() => setAutoCapture(!autoCapture)}
              className={`flex min-h-[38px] items-center gap-1 rounded-full border px-3 text-xs font-black backdrop-blur-md active:scale-95 transition ${
                autoCapture
                  ? 'border-[#ff9ec0] bg-[#df4378]/85 text-white'
                  : 'border-white/25 bg-black/45 text-white/80'
              }`}
            >
              {autoCapture ? <Zap className="h-3.5 w-3.5" /> : <ZapOff className="h-3.5 w-3.5" />}
              <span>{t.camAutoTitle}</span>
            </button>
          </div>
        </div>

        {/* Live Video + 1:1 Aligned Quad Overlay */}
        <div
          className={`relative shrink-0 overflow-hidden ${isLive ? 'block' : 'hidden'}`}
          style={
            fittedVideoBox
              ? { width: `${fittedVideoBox.width}px`, height: `${fittedVideoBox.height}px` }
              : { width: '100%', height: '100%' }
          }
        >
          <video
            ref={videoRef}
            playsInline
            muted
            style={
              digitalZoom > 1
                ? { transform: `scale(${digitalZoom})`, transformOrigin: 'center center' }
                : undefined
            }
            className="h-full w-full transition-transform duration-150"
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {liveQuad && (
              <>
                <polygon
                  points={liveQuad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                  fill={
                    stability > 0.4
                      ? 'rgba(125,240,205,0.18)'
                      : 'rgba(255,122,168,0.14)'
                  }
                  stroke={stability > 0.4 ? '#7df0cd' : '#ff7aa8'}
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
                {liveQuad.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x * 100}
                    cy={p.y * 100}
                    r="1.7"
                    fill="#ffffff"
                    stroke="#df4378"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </>
            )}
          </svg>
        </div>

        {/* Loading State */}
        {camPhase === 'loading' && (
          <div className="flex flex-col items-center gap-2 px-6 text-center text-white">
            <Mascot pose="empty" size={88} />
            <b className="text-[16px]">{t.camLoadingTitle}</b>
            <span className="text-xs font-semibold text-white/80">{t.camLoadingDesc}</span>
            <span className="wait-dots mt-1" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}

        {/* Error State (fits cleanly in one screen) */}
        {camPhase === 'error' && (
          <div className="mx-5 max-w-sm rounded-[26px] border-2 border-dashed border-[var(--pink)] bg-white p-5 text-center text-[var(--ink)] shadow-xl">
            <Mascot pose="warn" size={74} className="mx-auto" />
            <h3 className="round mt-2 text-[16px] font-black">{t.camErrDeniedTitle}</h3>
            <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
              {t.camErrDeniedDesc}
            </p>
            <ol className="my-3 list-decimal space-y-1 pl-5 text-left text-xs font-bold">
              <li>{t.camErrStep1}</li>
              <li>{t.camErrStep2}</li>
              <li>{t.camErrStep3}</li>
            </ol>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRetryTick((n) => n + 1)}
                className="btn sm"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t.camErrRetry}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn ghost sm"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{t.camErrAlbum}</span>
              </button>
            </div>
          </div>
        )}

        {/* Bottom Floating Overlay inside Viewfinder: Hints + Progress + Zoom */}
        {isLive && (
          <div className="absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-4">
            {/* Stability Hint Pill */}
            <div className="pointer-events-none flex items-center gap-2 rounded-full border border-white/20 bg-black/55 px-3.5 py-1 text-xs font-black text-white backdrop-blur-md">
              {camPhase === 'locked'
                ? autoCapture && stability > 0.25
                  ? t.camStabilizing(Math.round(stability * 100))
                  : t.camHintLocked
                : t.camBubbleSearching}
            </div>

            {autoCapture && stability > 0.05 && (
              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-[#7df0cd] transition-all duration-150"
                  style={{ width: `${Math.round(stability * 100)}%` }}
                />
              </div>
            )}

            {/* Compact Zoom Pills + Live Scan Quality Pill */}
            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-1 rounded-full border border-white/20 bg-black/55 p-1 backdrop-blur-md"
                role="group"
                aria-label="縮放倍數"
              >
                {zoomPresets.map((zVal) => (
                  <button
                    key={zVal}
                    type="button"
                    onClick={() => void handleSelectZoom(zVal)}
                    className={`min-h-[32px] min-w-[40px] rounded-full px-2.5 text-xs font-black transition active:scale-95 ${
                      zoom === zVal
                        ? 'bg-[var(--pink)] text-white shadow'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {zVal}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={cycleQuality}
                aria-label="切換掃描畫質"
                className={`min-h-[40px] rounded-full border px-3 text-xs font-black backdrop-blur-md transition active:scale-95 ${
                  imageQuality === 'ultra'
                    ? 'border-[#ffe68a] bg-[#8a5f06]/85 text-[#fff6cc]'
                    : imageQuality === 'hd'
                      ? 'border-[#7df0cd] bg-[#1d7a63]/85 text-[#eafff7]'
                      : 'border-white/25 bg-black/55 text-white/85'
                }`}
              >
                {imageQuality === 'ultra' ? '超清' : imageQuality === 'hd' ? 'HD' : '標準'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Fixed Bottom Pastel Shutter Dock (Always visible, zero scroll!) */}
      <div className="safe-bottom shrink-0 border-t-[2.5px] border-dashed border-[var(--line)] bg-white px-5 pt-3 pb-3">
        <div className="mx-auto grid max-w-md grid-cols-3 items-center gap-2">
          {/* Album Import */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="flex flex-col items-center gap-0.5 active:scale-95 transition"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] text-[var(--pink-deep)]">
              {importing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </span>
            <span className="text-[11.5px] font-black text-[var(--ink)]">
              {t.camBtnAlbum}
            </span>
          </button>

          {/* Gated Shutter Button */}
          <div className="flex flex-col items-center">
            <button
              type="button"
              disabled={!isLive || importing}
              onClick={() => void captureVideoFrame(liveQuad)}
              aria-label={t.camShutterReady}
              className="shutter"
            >
              ♡
            </button>
          </div>

          {/* Persisted Scanned Queue */}
          <button
            type="button"
            onClick={() => setScreen('queue')}
            className="flex flex-col items-center gap-0.5 active:scale-95 transition"
          >
            <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] text-[var(--pink-deep)]">
              {items.length > 0 && items[items.length - 1].outputUrl ? (
                <img
                  src={items[items.length - 1].outputUrl}
                  alt="scanned"
                  className="h-full w-full rounded-[14px] object-cover"
                />
              ) : (
                <Images className="h-5 w-5" />
              )}
              <span className="absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-[var(--pink-deep)] px-1 text-[11px] font-black text-white">
                {items.length}
              </span>
            </span>
            <span className="text-[11.5px] font-black text-[var(--ink)]">
              {t.camBtnScanned}
            </span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {importing && batchProgress && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90 px-6 text-center backdrop-blur-md">
          <Mascot pose="celebrate" size={96} decorative={false} />
          <Loader2 className="my-3 h-7 w-7 animate-spin text-[var(--pink-deep)]" />
          <p className="text-sm font-black text-[var(--ink)]">
            {t.batchScanning(
              batchProgress.currentFile,
              batchProgress.totalFiles,
              batchProgress.foundCards
            )}
          </p>
        </div>
      )}
    </div>
  );
};
