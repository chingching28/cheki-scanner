import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Globe,
  Grid,
  ImagePlus,
  Images,
  Sparkles,
  Zap,
  ZapOff,
  WifiOff,
  Loader2,
} from 'lucide-react';
import { suggestInstaxFormat } from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import {
  Quad,
  estimateQuadAspectRatio,
  getDefaultQuad,
} from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS } from '../../engine/webglRenderer';
import { LOCALE_LABELS } from '../../i18n/translations';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { detectorClient } from '../../workers/detectorClient';
import { BatchProgress, processBatchFiles } from '../import/batchImport';
import { useFrameStabilizer } from './useFrameStabilizer';

export const CameraView: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyDetectRef = useRef(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoCapture, setAutoCapture] = useState(true);
  const [liveQuad, setLiveQuad] = useState<Quad | null>(null);
  const [stability, setStability] = useState(0);
  const [importing, setImporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [debugText, setDebugText] = useState<string>('');
  const [videoAspect, setVideoAspect] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState<number>(1);
  const [zoomPresets, setZoomPresets] = useState<number[]>([1, 1.5, 2]);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [digitalZoom, setDigitalZoom] = useState<number>(1);

  const { update: updateStabilizer, reset: resetStabilizer } = useFrameStabilizer();
  const { t, locale, cycleLocale } = useT();

  const engineMode = useScanStore((s) => s.engineMode);
  const engineReady = useScanStore((s) => s.engineReady);
  const engineMessage = useScanStore((s) => s.engineMessage);
  const offlineReady = useScanStore((s) => s.offlineReady);
  const items = useScanStore((s) => s.items);
  const addItem = useScanStore((s) => s.addItem);
  const setScreen = useScanStore((s) => s.setScreen);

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
      let detectDebug = '';
      if (!quad) {
        const res = await detectorClient.detectFromSource(canvas, 320);
        quad = res.detected ? res.quad : getDefaultQuad();
        detectDebug = `${res.engine} ${res.inferenceMs}ms | ${res.debug ?? ''}`;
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
          sourceWidth: canvas.width,
          sourceHeight: canvas.height,
          quad,
          formatId,
          cropMode: 'full',
          detectDebug,
          enhance: {
            ...DEFAULT_ENHANCE_PARAMS,
            wbGains,
          },
        },
        true
      );
      resetStabilizer();
      setScreen('corners');
    },
    [addItem, digitalZoom, resetStabilizer, setScreen]
  );

  const handleSelectZoom = useCallback(
    async (targetZoom: number) => {
      setZoom(targetZoom);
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
          // Fallback to digital zoom if hardware constraint rejected
        }
      }
      setDigitalZoom(targetZoom);
    },
    [hwZoomRange, resetStabilizer]
  );

  // Initialize rear camera
  useEffect(() => {
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('unsupported');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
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
          | (MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number } })
          | undefined;
        if (caps?.zoom && caps.zoom.max > caps.zoom.min) {
          setHwZoomRange({ min: caps.zoom.min, max: caps.zoom.max });
          const presets = [1, 1.5, 2];
          if (caps.zoom.max >= 3) presets.push(3);
          setZoomPresets(presets.filter((p) => p <= caps.zoom!.max || p === 1));
        } else {
          setHwZoomRange(null);
          setZoomPresets([1, 1.5, 2, 3]);
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraError(null);
      } catch {
        setCameraError('denied');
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
  }, []);

  // Periodic live detection loop (~6-7 fps)
  useEffect(() => {
    if (!engineReady || cameraError) return;

    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      if (
        busyDetectRef.current ||
        !video ||
        video.readyState < 2 ||
        !video.videoWidth
      ) {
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
        setDebugText(`${res.engine} ${res.inferenceMs}ms | ${res.debug ?? ''}`);
        const stab = updateStabilizer(res.detected, res.quad);
        setLiveQuad(stab.smoothedQuad);
        setStability(stab.stabilityProgress);
        if (autoCapture && stab.shouldAutoCapture && stab.smoothedQuad) {
          await captureVideoFrame(stab.smoothedQuad);
        }
      } finally {
        busyDetectRef.current = false;
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [engineReady, cameraError, autoCapture, digitalZoom, updateStabilizer, captureVideoFrame]);

  // Multi-file & Multi-Cheki album import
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

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-950">
      {/* Top Status Bar */}
      <div className="safe-top absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/85 to-transparent px-4 pb-6 pt-3">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-medium backdrop-blur-md border border-white/10">
            <Sparkles className="h-3.5 w-3.5 text-pink-400" />
            <span>
              {engineMode === 'onnx' ? t.engineOnnx : t.engineFallback}
            </span>
          </div>
          {offlineReady && (
            <div className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
              <WifiOff className="h-3 w-3" />
              <span className="hidden sm:inline">{t.offlineReady}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleLocale}
            className="flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md border border-white/10 active:scale-95 transition"
          >
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            <span>{LOCALE_LABELS[locale]}</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoCapture((v) => !v)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium backdrop-blur-md border transition ${
              autoCapture
                ? 'bg-pink-500/25 text-pink-200 border-pink-400/40'
                : 'bg-slate-900/80 text-slate-300 border-white/10'
            }`}
          >
            {autoCapture ? <Zap className="h-3.5 w-3.5" /> : <ZapOff className="h-3.5 w-3.5" />}
            <span>{autoCapture ? t.autoCaptureOn : t.autoCaptureOff}</span>
          </button>
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div className="relative flex-1 overflow-hidden bg-black">
        {cameraError ? (
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <div className="mb-4 rounded-2xl bg-slate-900 p-4 border border-white/10">
              <Camera className="h-10 w-10 text-slate-400" />
            </div>
            <p className="mb-2 text-base font-semibold text-slate-100">{t.albumModeTitle}</p>
            <p className="mb-6 max-w-xs text-sm text-slate-400">
              {cameraError === 'unsupported' ? t.cameraUnsupported : t.cameraDenied}
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 rounded-full bg-pink-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/30 active:scale-95 transition"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{t.pickFromAlbum}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="relative flex h-full w-full items-center justify-center">
              <div
                className="relative max-h-full max-w-full overflow-hidden"
                style={
                  videoAspect.w && videoAspect.h
                    ? { aspectRatio: `${videoAspect.w} / ${videoAspect.h}`, width: '100%' }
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
                  className="h-full w-full object-contain transition-transform duration-150"
                />

                {/* Live AI Quad Overlay — aligned 1:1 with video frame */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {liveQuad && (
                    <>
                      <polygon
                        points={liveQuad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                        fill={stability > 0.5 ? 'rgba(236,72,153,0.18)' : 'rgba(56,189,248,0.12)'}
                        stroke={stability > 0.5 ? '#ec4899' : '#38bdf8'}
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                      />
                      {liveQuad.map((p, idx) => (
                        <circle
                          key={idx}
                          cx={p.x * 100}
                          cy={p.y * 100}
                          r="1.6"
                          fill="#ffffff"
                          stroke="#ec4899"
                          strokeWidth="1.5"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </>
                  )}
                </svg>
              </div>
            </div>

            {/* Zoom Selector + Stability & Diagnostic hint pill */}
            <div className="absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-2 px-4">
              <div className="flex items-center gap-1 rounded-full bg-slate-950/75 p-1 backdrop-blur-md border border-white/15">
                {zoomPresets.map((zVal) => (
                  <button
                    key={zVal}
                    type="button"
                    onClick={() => void handleSelectZoom(zVal)}
                    className={`min-w-9 rounded-full px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                      zoom === zVal
                        ? 'bg-pink-500 text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {zVal}×
                  </button>
                ))}
              </div>

              <div className="pointer-events-none rounded-full bg-slate-950/75 px-4 py-1.5 text-xs text-slate-200 backdrop-blur-md border border-white/10">
                {liveQuad
                  ? stability > 0.35 && autoCapture
                    ? t.hintStabilizing(Math.round(stability * 100))
                    : t.hintDetected
                  : t.hintAlignCenter}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="safe-bottom z-20 flex items-center justify-around bg-slate-950 px-6 pt-4 pb-4 border-t border-white/10">
        {/* Album Multi-Import */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          className="flex flex-col items-center gap-1 text-slate-300 active:scale-95 transition"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 border border-white/10">
            {importing ? (
              <Loader2 className="h-5 w-5 animate-spin text-pink-400" />
            ) : (
              <ImagePlus className="h-5 w-5 text-slate-200" />
            )}
          </div>
          <span className="text-[11px]">{t.btnAlbumImport}</span>
        </button>

        {/* Shutter Button */}
        <button
          type="button"
          disabled={!!cameraError || importing}
          onClick={() => void captureVideoFrame(liveQuad)}
          aria-label={t.ariaCapture}
          className="relative flex h-18 w-18 items-center justify-center rounded-full border-4 border-white/90 p-1 active:scale-95 transition disabled:opacity-35"
        >
          <div className="h-full w-full rounded-full bg-white" />
        </button>

        {/* Album / Permanent Gallery Shortcut or Queue */}
        <div className="flex items-center gap-3">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setScreen('queue')}
              className="relative flex flex-col items-center gap-1 text-slate-300 active:scale-95 transition"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 border border-white/10 overflow-hidden">
                {items[items.length - 1].outputUrl ? (
                  <img
                    src={items[items.length - 1].outputUrl}
                    alt="latest"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Images className="h-5 w-5 text-slate-200" />
                )}
              </div>
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] font-bold text-white">
                {items.length}
              </span>
              <span className="text-[11px]">{t.btnScannedCount(items.length)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setScreen('gallery')}
            className="flex flex-col items-center gap-1 text-slate-300 active:scale-95 transition"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 border border-white/10">
              <Grid className="h-5 w-5 text-pink-300" />
            </div>
            <span className="text-[11px]">{t.navAlbum}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Batch Import Progress Overlay */}
      {importing && batchProgress && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md px-6 text-center">
          <Loader2 className="mb-3 h-9 w-9 animate-spin text-pink-400" />
          <p className="text-sm font-semibold text-white">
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
