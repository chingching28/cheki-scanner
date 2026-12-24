import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ImagePlus,
  Images,
  Loader2,
  RotateCcw,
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
import { useSettingsStore } from '../../store/settingsStore';
import { detectorClient } from '../../workers/detectorClient';
import { BatchProgress, processBatchFiles } from '../import/batchImport';
import { useFrameStabilizer } from './useFrameStabilizer';

type CamLifecycleState = 'loading' | 'searching' | 'locked' | 'error';

export const CameraView: React.FC = () => {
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
  const [zoom, setZoom] = useState<number>(1);
  const [zoomPresets, setZoomPresets] = useState<number[]>([1, 1.5, 2, 3]);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [digitalZoom, setDigitalZoom] = useState<number>(1);

  const { update: updateStabilizer, reset: resetStabilizer } = useFrameStabilizer();
  const { t } = useT();

  const autoCapture = useSettingsStore((s) => s.autoCapture);
  const setAutoCapture = useSettingsStore((s) => s.setAutoCapture);

  const engineReady = useScanStore((s) => s.engineReady);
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
          // Fallback to digital zoom
        }
      }
      setDigitalZoom(targetZoom);
    },
    [hwZoomRange, resetStabilizer]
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
          | (MediaTrackCapabilities & { zoom?: { min: number; max: number } })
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
  }, [retryTick]);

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
  const statusLabel =
    camPhase === 'loading'
      ? t.camStateLoading
      : camPhase === 'locked'
        ? t.camStateLocked
        : camPhase === 'error'
          ? t.camStateError
          : t.camStateSearching;

  return (
    <div className="relative flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-4 pt-2">
        <div className="mx-auto max-w-md space-y-3">
          {/* Top Back + Offline Pill */}
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setScreen('scan')} className="back">
              <ChevronLeft className="h-4 w-4" />
              <span>{t.camBack}</span>
            </button>
            {offlineReady && (
              <span className="pill mint text-[11px]">{t.offlineBadge}</span>
            )}
          </div>

          {/* Dark Camera Stage embedded inside Light Theme */}
          <div className="cam-stage p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-[13px] font-black text-white/90">
                {t.scanOptCameraTitle}
              </span>
              <span
                className={`cam-status ${
                  camPhase === 'locked' ? 'ok' : camPhase === 'error' ? 'err' : ''
                }`}
                aria-live="polite"
              >
                {statusLabel}
              </span>
            </div>

            {/* Viewfinder Box */}
            <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-[20px] bg-black/40">
              {/* Video always mounted so ref works on retry */}
              <div
                className={`relative max-h-full max-w-full overflow-hidden ${
                  isLive ? 'block' : 'hidden'
                }`}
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

                {/* 1:1 Aligned Tracking Quad Overlay */}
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
                <div className="flex flex-col items-center gap-2 px-6 text-center">
                  <Mascot pose="empty" size={88} />
                  <b className="text-[15px]">{t.camLoadingTitle}</b>
                  <span className="text-xs font-semibold text-white/80">
                    {t.camLoadingDesc}
                  </span>
                  <span className="wait-dots mt-1" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              )}

              {/* Error State */}
              {camPhase === 'error' && (
                <div className="flex flex-col items-center gap-2 px-6 text-center">
                  <Mascot pose="warn" size={86} />
                  <b className="text-[15px]">{t.camErrTitle}</b>
                  <span className="text-xs font-semibold text-white/85">
                    {t.camBubbleError}
                  </span>
                </div>
              )}
            </div>

            {/* Hints & Stabilization Progress (Live only) */}
            {isLive && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {camPhase === 'locked' ? (
                    <span className="hint-chip good">
                      {autoCapture && stability > 0.25
                        ? t.camStabilizing(Math.round(stability * 100))
                        : t.camHintLocked}
                    </span>
                  ) : (
                    <>
                      <span className="hint-chip">{t.camHintDistance}</span>
                      <span className="hint-chip">{t.camHintAlign}</span>
                      <span className="hint-chip">{t.camHintSteady}</span>
                    </>
                  )}
                </div>

                {/* Stability Progress Bar */}
                {autoCapture && (
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#7df0cd] transition-all duration-150"
                      style={{ width: `${Math.max(8, Math.round(stability * 100))}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Corner Mascot Helper */}
            <div className="mascot-row mt-3">
              <Mascot pose={camPhase === 'error' ? 'warn' : 'camera'} size={48} />
              <div className="bubble tail-left text-[12px]">
                {camPhase === 'locked'
                  ? t.camBubbleLocked
                  : camPhase === 'error'
                    ? t.camBubbleError
                    : t.camBubbleSearching}
              </div>
            </div>
          </div>

          {/* Step-by-Step Error Recovery Card */}
          {camPhase === 'error' && (
            <div className="card-white border-dashed border-[var(--pink)] space-y-2.5">
              <h3 className="round text-[15px] font-black text-[var(--ink)]">
                {t.camErrDeniedTitle}
              </h3>
              <p className="text-xs font-semibold text-[var(--muted)]">
                {t.camErrDeniedDesc}
              </p>
              <ol className="list-decimal space-y-1 pl-5 text-xs font-bold text-[var(--ink)]">
                <li>{t.camErrStep1}</li>
                <li>{t.camErrStep2}</li>
                <li>{t.camErrStep3}</li>
              </ol>
              <div className="grid grid-cols-2 gap-2 pt-1">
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

          {/* Zoom Selector (1x / 1.5x / 2x / 3x) */}
          <div className="flex justify-center gap-2" role="group" aria-label="Zoom">
            {zoomPresets.map((zVal) => (
              <button
                key={zVal}
                type="button"
                disabled={!isLive}
                onClick={() => void handleSelectZoom(zVal)}
                className={`chip ${zoom === zVal ? 'pink on' : ''} disabled:opacity-40`}
              >
                {zVal}×
              </button>
            ))}
          </div>

          {/* Persisted Auto-Capture Switch */}
          <div className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <b className="block text-[14px] font-black text-[var(--ink)]">
                {t.camAutoTitle}
              </b>
              <span className="block text-[12px] font-semibold text-[var(--muted)]">
                {t.camAutoDesc}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoCapture}
              aria-label={t.camAutoTitle}
              onClick={() => setAutoCapture(!autoCapture)}
              className="switch"
            />
          </div>

          {/* Bottom Camera Action Dock (Safe-Area Protected) */}
          <div className="safe-bottom card grid grid-cols-3 items-center gap-2">
            {/* Album Import */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="flex flex-col items-center gap-1 py-1 text-center active:scale-95 transition"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-white text-[var(--pink-deep)]">
                {importing ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <ImagePlus className="h-5 w-5" />
                )}
              </span>
              <span className="text-xs font-black text-[var(--ink)]">{t.camBtnAlbum}</span>
              <span className="text-[10.5px] font-bold text-[var(--muted)]">
                {t.camBtnAlbumSub}
              </span>
            </button>

            {/* Gated Shutter Button */}
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                disabled={!isLive || importing}
                onClick={() => void captureVideoFrame(liveQuad)}
                aria-label={t.camShutterReady}
                className="shutter"
              >
                ♡
              </button>
              <span className="text-[11px] font-black text-[var(--muted)]">
                {isLive ? t.camShutterReady : t.camShutterWait}
              </span>
            </div>

            {/* Persisted Scanned Queue */}
            <button
              type="button"
              onClick={() => setScreen('queue')}
              className="flex flex-col items-center gap-1 py-1 text-center active:scale-95 transition"
            >
              <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-white text-[var(--pink-deep)] overflow-visible">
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
              <span className="text-xs font-black text-[var(--ink)]">
                {t.camBtnScanned}
              </span>
              <span className="text-[10.5px] font-bold text-[var(--muted)]">
                {items.length > 0
                  ? t.camBtnScannedCount(items.length)
                  : t.camBtnScannedEmpty}
              </span>
            </button>
          </div>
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
