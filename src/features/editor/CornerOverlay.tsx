import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Maximize2, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { INSTAX_FORMAT_LIST } from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import { Point2D, Quad, getDefaultQuad } from '../../engine/homography';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { detectorClient } from '../../workers/detectorClient';

const FULL_FRAME_QUAD: Quad = [
  { x: 0.01, y: 0.01 },
  { x: 0.99, y: 0.01 },
  { x: 0.99, y: 0.99 },
  { x: 0.01, y: 0.99 },
];

export const CornerOverlay: React.FC = () => {
  const { t } = useT();
  const items = useScanStore((s) => s.items);
  const activeItemId = useScanStore((s) => s.activeItemId);
  const setScreen = useScanStore((s) => s.setScreen);
  const updateActiveQuad = useScanStore((s) => s.updateActiveQuad);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);

  const item = items.find((it) => it.id === activeItemId);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [redetecting, setRedetecting] = useState(false);
  const [history, setHistory] = useState<Quad[]>([]);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: item?.sourceWidth || 0,
    h: item?.sourceHeight || 0,
  });

  // Sync naturalSize when active item changes (prefer real img.naturalWidth/Height if already loaded)
  useEffect(() => {
    if (!item) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth && img.naturalHeight) {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setNaturalSize({
        w: item.sourceWidth || 0,
        h: item.sourceHeight || 0,
      });
    }
  }, [item?.id, item?.sourceWidth, item?.sourceHeight]);

  // Measure available stage area so the image box fits with exact natural aspect ratio
  // (prevents iOS Safari object-contain letterboxing mismatch between image and quad overlay)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const style = window.getComputedStyle(el);
      const padX =
        (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY =
        (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      setStageSize({
        w: Math.max(0, el.clientWidth - padX),
        h: Math.max(0, el.clientHeight - padY),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pushHistory = (q: Quad) => {
    setHistory((prev) => [...prev.slice(-15), q]);
  };

  // Draw 2.5x magnifying loupe when dragging a corner
  // Uses translate + scale + 3-arg drawImage to avoid Safari/WebKit 9-arg out-of-bounds clamping bug
  useEffect(() => {
    if (draggingIdx === null || !item || !imgRef.current || !loupeCanvasRef.current) return;
    const img = imgRef.current;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || !img.naturalWidth || !img.naturalHeight) return;

    const pt = item.quad[draggingIdx];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxSize = Math.round(112 * dpr);
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }

    const srcRadius = Math.max(40, Math.min(img.naturalWidth, img.naturalHeight) * 0.08);
    const zoomScale = pxSize / (srcRadius * 2);

    ctx.fillStyle = '#33262b';
    ctx.fillRect(0, 0, pxSize, pxSize);

    ctx.save();
    ctx.translate(pxSize / 2, pxSize / 2);
    ctx.scale(zoomScale, zoomScale);
    ctx.drawImage(img, -pt.x * img.naturalWidth, -pt.y * img.naturalHeight);
    ctx.restore();

    const arm = Math.round(14 * dpr);
    ctx.strokeStyle = '#ff7aa8';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(pxSize / 2 - arm, pxSize / 2);
    ctx.lineTo(pxSize / 2 + arm, pxSize / 2);
    ctx.moveTo(pxSize / 2, pxSize / 2 - arm);
    ctx.lineTo(pxSize / 2, pxSize / 2 + arm);
    ctx.stroke();
  }, [draggingIdx, item]);

  if (!item) return null;

  // Compute exact fitted display box so img, svg, and corner handles share 1:1 pixel bounds
  const fittedBox = (() => {
    const nw = naturalSize.w || item.sourceWidth;
    const nh = naturalSize.h || item.sourceHeight;
    if (!nw || !nh || !stageSize.w || !stageSize.h) return null;
    const scale = Math.min(stageSize.w / nw, stageSize.h / nh);
    return {
      width: Math.max(1, Math.round(nw * scale)),
      height: Math.max(1, Math.round(nh * scale)),
    };
  })();

  const updatePointFromClient = (idx: number, clientX: number, clientY: number) => {
    const target = boxRef.current ?? imgRef.current;
    if (!target) return;
    const rect = target.getBoundingClientRect();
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
    if (draggingIdx !== null) setDraggingIdx(null);
  };

  const handleRedetect = async () => {
    if (!imgRef.current) return;
    pushHistory(item.quad);
    setRedetecting(true);
    try {
      const res = await detectorClient.detectFromSource(imgRef.current, 320);
      updateActiveQuad(res.detected ? res.quad : getDefaultQuad());
    } finally {
      setRedetecting(false);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    updateActiveQuad(prev);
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
      className="flex h-full w-full flex-col select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Header */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-4 py-2">
        <button type="button" onClick={() => setScreen('camera')} className="back">
          <ChevronLeft className="h-4 w-4" />
          <span>{t.btnRetake}</span>
        </button>

        <span className="round text-[16px] font-black text-[var(--ink)]">
          {t.titleAdjustCorners}
        </span>

        <button
          type="button"
          onClick={handleRedetect}
          disabled={redetecting}
          className="chip pink on min-h-[36px] px-3 py-1 text-xs"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{redetecting ? t.btnRedetecting : t.btnRedetect}</span>
        </button>
      </div>

      {/* Mascot Tip */}
      <div className="mx-auto w-full max-w-md px-4 pt-2.5">
        <div className="mascot-row">
          <Mascot pose="celebrate" size={46} />
          <div className="bubble tail-left text-[12px]">{t.cornerBubble}</div>
        </div>
      </div>

      {/* Dark Stage + Draggable Quad */}
      <div
        ref={stageRef}
        className="relative mx-4 my-2.5 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[26px] bg-gradient-to-b from-[#50363d] to-[#33262b] p-5"
      >
        {draggingIdx !== null && (
          <div className="pointer-events-none absolute left-3 top-3 z-30 flex flex-col items-center gap-1">
            <canvas
              ref={loupeCanvasRef}
              className="h-28 w-28 rounded-full border-4 border-white shadow-2xl"
            />
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black text-[var(--pink-deep)] shadow">
              {t.cornerLabels[draggingIdx]}
              {t.cornerSuffix}
            </span>
          </div>
        )}

        <div
          ref={boxRef}
          className="relative shrink-0 touch-none"
          style={
            fittedBox
              ? { width: `${fittedBox.width}px`, height: `${fittedBox.height}px` }
              : { maxWidth: '100%', maxHeight: '100%' }
          }
        >
          <img
            ref={imgRef}
            src={item.sourceUrl}
            alt="source cheki"
            draggable={false}
            onLoad={(e) => {
              const el = e.currentTarget;
              if (el.naturalWidth && el.naturalHeight) {
                setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
              }
            }}
            className="block h-full w-full rounded-xl"
          />

          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <polygon
              points={quadPoints}
              fill="rgba(125, 240, 205, 0.16)"
              stroke="#7df0cd"
              strokeWidth="2.5"
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {item.quad.map((pt, idx) => (
            <button
              key={idx}
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                pushHistory(item.quad);
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                setDraggingIdx(idx);
              }}
              style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
              aria-label={t.cornerLabels[idx]}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full touch-none transition-transform ${
                draggingIdx === idx ? 'scale-125' : ''
              }`}
            >
              <span className="h-6 w-6 rounded-full border-[4px] border-[var(--pink-deep)] bg-white shadow-lg" />
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="safe-bottom space-y-3 border-t-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-4 pt-3 pb-3">
        <div className="mx-auto max-w-md space-y-2.5">
          {/* Format & Safety-Net Tools */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {INSTAX_FORMAT_LIST.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => updateActiveFormat(spec.id)}
                  className={`chip min-h-[36px] px-3 py-1 text-xs ${
                    item.formatId === spec.id ? 'on' : ''
                  }`}
                >
                  {spec.shortLabel}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={history.length === 0}
                onClick={handleUndo}
                className="chip min-h-[36px] px-2.5 py-1 text-xs disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>{t.btnUndo}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  pushHistory(item.quad);
                  updateActiveQuad(FULL_FRAME_QUAD);
                }}
                className="chip min-h-[36px] px-2.5 py-1 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{t.btnUseOriginal}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  pushHistory(item.quad);
                  updateActiveQuad(getDefaultQuad());
                }}
                aria-label={t.btnReset}
                className="chip min-h-[36px] px-2.5 py-1 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button type="button" onClick={handleProceedToEnhance} className="btn">
            <Check className="h-4 w-4" />
            <span>{t.btnDeskewAndEnhance}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
