import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Sparkles } from 'lucide-react';
import { INSTAX_FORMAT_LIST } from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import { Point2D, Quad, getDefaultQuad } from '../../engine/homography';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { detectorClient } from '../../workers/detectorClient';

export const CornerOverlay: React.FC = () => {
  const { t } = useT();
  const items = useScanStore((s) => s.items);
  const activeItemId = useScanStore((s) => s.activeItemId);
  const setScreen = useScanStore((s) => s.setScreen);
  const updateActiveQuad = useScanStore((s) => s.updateActiveQuad);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);

  const item = items.find((it) => it.id === activeItemId);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [redetecting, setRedetecting] = useState(false);
  const [lastDebug, setLastDebug] = useState<string>('');

  // Draw 2.5x magnifying loupe when dragging a corner
  useEffect(() => {
    if (draggingIdx === null || !item || !imgRef.current || !loupeCanvasRef.current) return;
    const img = imgRef.current;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || !img.naturalWidth) return;

    const pt = item.quad[draggingIdx];
    const size = 128;
    canvas.width = size;
    canvas.height = size;

    const srcRadius = Math.max(40, Math.min(img.naturalWidth, img.naturalHeight) * 0.08);
    const sx = pt.x * img.naturalWidth - srcRadius;
    const sy = pt.y * img.naturalHeight - srcRadius;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, srcRadius * 2, srcRadius * 2, 0, 0, size, size);

    // Crosshair
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 14, size / 2);
    ctx.lineTo(size / 2 + 14, size / 2);
    ctx.moveTo(size / 2, size / 2 - 14);
    ctx.lineTo(size / 2, size / 2 + 14);
    ctx.stroke();
  }, [draggingIdx, item]);

  if (!item) {
    return null;
  }

  const updatePointFromClient = (idx: number, clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const nextQuad = item.quad.map((p, i) => (i === idx ? { x: nx, y: ny } : p)) as Quad;
    updateActiveQuad(nextQuad);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingIdx === null) return;
    e.preventDefault();
    updatePointFromClient(draggingIdx, e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    if (draggingIdx !== null) {
      setDraggingIdx(null);
    }
  };

  const handleRedetect = async () => {
    if (!imgRef.current) return;
    setRedetecting(true);
    try {
      const res = await detectorClient.detectFromSource(imgRef.current, 320);
      setLastDebug(`${res.engine} ${res.inferenceMs}ms | ${res.debug ?? ''}`);
      updateActiveQuad(res.detected ? res.quad : getDefaultQuad());
    } finally {
      setRedetecting(false);
    }
  };

  const handleProceedToEnhance = () => {
    if (imgRef.current) {
      const wbGains = computeWhiteBorderAWB(imgRef.current, item.quad, item.formatId);
      updateActiveEnhance({ wbGains });
    }
    setScreen('enhance');
  };

  const quadPoints = item.quad.map((p: Point2D) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <div
      className="flex h-full w-full flex-col bg-slate-950 select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Header */}
      <div className="safe-top flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button
          type="button"
          onClick={() => setScreen('camera')}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.btnRetake}</span>
        </button>

        <span className="text-sm font-semibold text-white">{t.titleAdjustCorners}</span>

        <button
          type="button"
          onClick={handleRedetect}
          disabled={redetecting}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-pink-300 border border-pink-500/30"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{redetecting ? t.btnRedetecting : t.btnRedetect}</span>
        </button>
      </div>

      {/* Image + Draggable Quad Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-5">
        {/* Floating Magnifying Loupe */}
        {draggingIdx !== null && (
          <div className="pointer-events-none absolute left-4 top-4 z-30 flex flex-col items-center gap-1">
            <canvas
              ref={loupeCanvasRef}
              className="h-28 w-28 rounded-full border-2 border-pink-400 shadow-2xl shadow-black"
            />
            <span className="rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-medium text-pink-300">
              {t.cornerLabels[draggingIdx]}{t.cornerSuffix}
            </span>
          </div>
        )}

        <div className="relative max-h-full max-w-full touch-none">
          <img
            ref={imgRef}
            src={item.sourceUrl}
            alt="source cheki"
            draggable={false}
            className="block max-h-[62vh] max-w-full rounded-lg object-contain"
          />

          {/* SVG Quad Lines */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <polygon
              points={quadPoints}
              fill="rgba(236, 72, 153, 0.14)"
              stroke="#ec4899"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* 4 Draggable Corner Handles */}
          {item.quad.map((pt, idx) => (
            <button
              key={idx}
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                setDraggingIdx(idx);
              }}
              style={{
                left: `${pt.x * 100}%`,
                top: `${pt.y * 100}%`,
              }}
              aria-label={t.cornerLabels[idx]}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full touch-none transition-transform ${
                draggingIdx === idx ? 'scale-125' : ''
              }`}
            >
              <span className="h-5 w-5 rounded-full border-2 border-white bg-pink-500 shadow-lg shadow-black/60" />
            </button>
          ))}
        </div>

        {(lastDebug || item.detectDebug) && (
          <div className="pointer-events-none absolute bottom-2 inset-x-4 flex justify-center">
            <span className="max-w-full truncate rounded-full bg-black/65 px-3 py-0.5 font-mono text-[10px] text-slate-400">
              {lastDebug || item.detectDebug}
            </span>
          </div>
        )}
      </div>

      {/* Format Selector & Confirm Bar */}
      <div className="safe-bottom space-y-3 bg-slate-900/95 px-4 pt-3 pb-4 border-t border-white/10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">{t.labelFilmFormat}</span>
          <div className="flex gap-1.5">
            {INSTAX_FORMAT_LIST.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => updateActiveFormat(spec.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  item.formatId === spec.id
                    ? 'bg-pink-500 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {spec.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => updateActiveQuad(getDefaultQuad())}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-3 text-sm font-medium text-slate-200 active:scale-95 transition"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t.btnReset}</span>
          </button>

          <button
            type="button"
            onClick={handleProceedToEnhance}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 active:scale-95 transition"
          >
            <Check className="h-4 w-4" />
            <span>{t.btnDeskewAndEnhance}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
