import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Loader2,
  Maximize2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import {
  INSTAX_FORMAT_LIST,
  isLandscapeCard,
  suggestInstaxFormat,
} from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import {
  Point2D,
  Quad,
  estimateQuadAspectRatio,
  getDefaultQuad,
} from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, renderChekiToBlob } from '../../engine/webglRenderer';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { detectorClient } from '../../workers/detectorClient';

const FULL_FRAME_QUAD: Quad = [
  { x: 0.01, y: 0.01 },
  { x: 0.99, y: 0.01 },
  { x: 0.99, y: 0.99 },
  { x: 0.01, y: 0.99 },
];

const FRAME_COLORS = [
  { stroke: '#7df0cd', fill: 'rgba(125, 240, 205, 0.16)', badge: '#159a7c' },
  { stroke: '#ff7aa8', fill: 'rgba(255, 122, 168, 0.16)', badge: '#df4378' },
  { stroke: '#56b4f5', fill: 'rgba(86, 180, 245, 0.16)', badge: '#1e78c8' },
  { stroke: '#facc15', fill: 'rgba(250, 204, 21, 0.16)', badge: '#b57a06' },
  { stroke: '#c084fc', fill: 'rgba(192, 132, 252, 0.16)', badge: '#7c3aed' },
  { stroke: '#fb923c', fill: 'rgba(251, 146, 60, 0.16)', badge: '#c2410c' },
];

/**
 * Smart non-overlapping default placement for manually added 2nd, 3rd, 4th... frames
 */
function makeOffsetQuad(index: number): Quad {
  const presets: Quad[] = [
    // #2: right-center
    [
      { x: 0.52, y: 0.12 },
      { x: 0.92, y: 0.12 },
      { x: 0.92, y: 0.72 },
      { x: 0.52, y: 0.72 },
    ],
    // #3: bottom-left
    [
      { x: 0.08, y: 0.42 },
      { x: 0.48, y: 0.42 },
      { x: 0.48, y: 0.92 },
      { x: 0.08, y: 0.92 },
    ],
    // #4: bottom-right
    [
      { x: 0.52, y: 0.42 },
      { x: 0.92, y: 0.42 },
      { x: 0.92, y: 0.92 },
      { x: 0.52, y: 0.92 },
    ],
    // #5: top-left
    [
      { x: 0.08, y: 0.08 },
      { x: 0.48, y: 0.08 },
      { x: 0.48, y: 0.56 },
      { x: 0.08, y: 0.56 },
    ],
  ];
  if (index - 1 < presets.length) {
    return presets[index - 1];
  }
  const shift = ((index - 1) % 4) * 0.04;
  return [
    { x: 0.18 + shift, y: 0.18 + shift },
    { x: 0.68 + shift, y: 0.18 + shift },
    { x: 0.68 + shift, y: 0.78 + shift },
    { x: 0.18 + shift, y: 0.78 + shift },
  ];
}

function quadCenter(quad: Quad): Point2D {
  return {
    x: (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4,
    y: (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4,
  };
}

export const CornerOverlay: React.FC = () => {
  const { t } = useT();
  const items = useScanStore((s) => s.items);
  const activeItemId = useScanStore((s) => s.activeItemId);
  const setScreen = useScanStore((s) => s.setScreen);
  const cornerBackScreen = useScanStore((s) => s.cornerBackScreen);
  const editingGalleryTarget = useScanStore((s) => s.editingGalleryTarget);
  const addItem = useScanStore((s) => s.addItem);
  const setItemOutput = useScanStore((s) => s.setItemOutput);
  const updateActiveQuad = useScanStore((s) => s.updateActiveQuad);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);

  const item = items.find((it) => it.id === activeItemId);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Manual multi-frame state: starts with 1 frame (the active item's quad).
  // Users can tap "+ 加多個框" to add frames #2, #3, ... for a photo with multiple Chekis.
  const [frames, setFrames] = useState<Quad[]>(() => (item ? [item.quad] : [getDefaultQuad()]));
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [splitting, setSplitting] = useState(false);

  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [redetecting, setRedetecting] = useState(false);
  const [history, setHistory] = useState<Quad[]>([]);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: item?.sourceWidth || 0,
    h: item?.sourceHeight || 0,
  });

  // Reset frames & naturalSize when switching to a different active item
  useEffect(() => {
    if (!item) return;
    setFrames([item.quad]);
    setActiveFrameIdx(0);
    setHistory([]);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth && img.naturalHeight) {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setNaturalSize({
        w: item.sourceWidth || 0,
        h: item.sourceHeight || 0,
      });
    }
  }, [item?.id]);

  // Measure available stage area so the image box fits with exact natural aspect ratio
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

  const currentQuad = frames[activeFrameIdx] ?? frames[0] ?? getDefaultQuad();

  const setCurrentQuad = (nextQuad: Quad) => {
    setFrames((prev) => prev.map((q, i) => (i === activeFrameIdx ? nextQuad : q)));
    if (activeFrameIdx === 0) {
      updateActiveQuad(nextQuad);
    }
  };

  const pushHistory = (q: Quad) => {
    setHistory((prev) => [...prev.slice(-15), q]);
  };

  // Draw 2.5x magnifying loupe when dragging a corner
  useEffect(() => {
    if (draggingIdx === null || !item || !imgRef.current || !loupeCanvasRef.current) return;
    const img = imgRef.current;
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || !img.naturalWidth || !img.naturalHeight) return;

    const pt = currentQuad[draggingIdx];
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
  }, [draggingIdx, item, currentQuad]);

  if (!item) return null;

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
    const nextQuad = currentQuad.map((p, i) => (i === idx ? { x: nx, y: ny } : p)) as Quad;
    setCurrentQuad(nextQuad);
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
    pushHistory(currentQuad);
    setRedetecting(true);
    try {
      const res = await detectorClient.detectFromSource(imgRef.current, 320);
      setCurrentQuad(res.detected ? res.quad : getDefaultQuad());
    } finally {
      setRedetecting(false);
    }
  };

  const handleAddFrame = () => {
    const nextIdx = frames.length;
    const newQuad = makeOffsetQuad(nextIdx);
    setFrames((prev) => [...prev, newQuad]);
    setActiveFrameIdx(nextIdx);
    setHistory([]);
  };

  const handleRemoveActiveFrame = () => {
    if (frames.length <= 1) return;
    const nextFrames = frames.filter((_, i) => i !== activeFrameIdx);
    setFrames(nextFrames);
    const nextIdx = Math.max(0, activeFrameIdx - 1);
    setActiveFrameIdx(nextIdx);
    updateActiveQuad(nextFrames[0]);
    setHistory([]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCurrentQuad(prev);
  };

  const handleProceed = async () => {
    const img = imgRef.current;

    // Single frame: standard flow -> EnhancePanel (auto-detect landscape Chekis!)
    if (frames.length === 1) {
      updateActiveQuad(frames[0]);
      const srcW = img?.naturalWidth || item.sourceWidth;
      const srcH = img?.naturalHeight || item.sourceHeight;
      const ratio = estimateQuadAspectRatio(frames[0], srcW, srcH);
      const landscape = isLandscapeCard(ratio, item.formatId);
      if (img) {
        const wbGains = computeWhiteBorderAWB(img, frames[0], item.formatId);
        updateActiveEnhance({ wbGains, landscape, rotation: 0 });
      } else {
        updateActiveEnhance({ landscape, rotation: 0 });
      }
      setScreen('enhance');
      return;
    }

    // Multiple manual frames: render frame #1 onto activeItem, and spawn N-1 cloned items in Queue
    setSplitting(true);
    try {
      const srcW = img?.naturalWidth || item.sourceWidth;
      const srcH = img?.naturalHeight || item.sourceHeight;

      // 1) Update first item
      const q0 = frames[0];
      const ratio0 = estimateQuadAspectRatio(q0, srcW, srcH);
      const fmt0 = suggestInstaxFormat(ratio0);
      const landscape0 = isLandscapeCard(ratio0, fmt0);
      updateActiveQuad(q0);
      updateActiveFormat(fmt0);
      const wb0 = img ? computeWhiteBorderAWB(img, q0, fmt0) : item.enhance.wbGains;
      const enh0 = { ...item.enhance, wbGains: wb0, landscape: landscape0, rotation: 0 as const };
      updateActiveEnhance({ wbGains: wb0, landscape: landscape0, rotation: 0 });
      if (img) {
        const blob0 = await renderChekiToBlob(img, q0, fmt0, item.cropMode, enh0);
        setItemOutput(item.id, blob0);
      }

      // 2) Create new queue items for frames #2..#N (each auto-detects portrait vs landscape!)
      for (let i = 1; i < frames.length; i++) {
        const qi = frames[i];
        const ratioI = estimateQuadAspectRatio(qi, srcW, srcH);
        const fmtI = suggestInstaxFormat(ratioI);
        const landscapeI = isLandscapeCard(ratioI, fmtI);
        const wbi = img
          ? computeWhiteBorderAWB(img, qi, fmtI)
          : DEFAULT_ENHANCE_PARAMS.wbGains;
        const enhi = {
          ...DEFAULT_ENHANCE_PARAMS,
          wbGains: wbi,
          landscape: landscapeI,
          rotation: 0 as const,
        };
        const clonedUrl = item.sourceBlob
          ? URL.createObjectURL(item.sourceBlob)
          : item.sourceUrl;
        const outputBlob = img
          ? await renderChekiToBlob(img, qi, fmtI, item.cropMode, enhi)
          : undefined;
        const outputUrl = outputBlob ? URL.createObjectURL(outputBlob) : undefined;

        addItem(
          {
            sourceUrl: clonedUrl,
            sourceBlob: item.sourceBlob,
            sourceWidth: item.sourceWidth,
            sourceHeight: item.sourceHeight,
            quad: qi,
            formatId: fmtI,
            cropMode: item.cropMode,
            enhance: enhi,
            outputBlob,
            outputUrl,
          },
          false,
        );
      }

      setScreen('queue');
    } finally {
      setSplitting(false);
    }
  };

  return (
    <div
      className="flex h-full w-full flex-col select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Header */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-4 py-2">
        <button
          type="button"
          onClick={() =>
            setScreen(
              cornerBackScreen === 'enhance'
                ? 'enhance'
                : cornerBackScreen === 'queue'
                  ? 'queue'
                  : 'camera',
            )
          }
          className="back"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>
            {cornerBackScreen === 'enhance'
              ? '返回調色'
              : cornerBackScreen === 'queue'
                ? '已掃清單'
                : t.btnRetake}
          </span>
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

      {/* Multi-Frame Selector Strip (always shows "+ 加多個框" so users can split 1 photo into N Chekis) */}
      <div className="mx-auto flex w-full max-w-md items-center gap-1.5 overflow-x-auto px-4 pt-2">
        {frames.length > 1 ? (
          frames.map((_, idx) => {
            const palette = FRAME_COLORS[idx % FRAME_COLORS.length];
            const isActive = idx === activeFrameIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setActiveFrameIdx(idx);
                  setHistory([]);
                }}
                className={`chip min-h-[34px] shrink-0 gap-1.5 px-3 py-1 text-xs ${
                  isActive ? 'on' : ''
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: palette.badge }}
                />
                <span>{t.frameLabel(idx + 1)}</span>
              </button>
            );
          })
        ) : (
          <div className="mascot-row flex-1">
            <Mascot pose="celebrate" size={40} />
            <div className="bubble tail-left text-[11.5px]">{t.cornerBubble}</div>
          </div>
        )}

        {!editingGalleryTarget && (
          <button
            type="button"
            onClick={handleAddFrame}
            className="chip pink min-h-[34px] shrink-0 gap-1 px-3 py-1 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.btnAddFrame}</span>
          </button>
        )}

        {frames.length > 1 && (
          <button
            type="button"
            onClick={handleRemoveActiveFrame}
            aria-label={t.btnRemoveFrame}
            className="chip min-h-[34px] shrink-0 px-2.5 py-1 text-xs text-[#d6456b]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Dark Stage + Draggable Quads */}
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
              {frames.length > 1 ? `#${activeFrameIdx + 1} · ` : ''}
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

          {/* Draw ALL frames on SVG */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {frames.map((q, fIdx) => {
              const palette = FRAME_COLORS[fIdx % FRAME_COLORS.length];
              const isActive = fIdx === activeFrameIdx;
              const pts = q.map((p: Point2D) => `${p.x * 100},${p.y * 100}`).join(' ');
              return (
                <polygon
                  key={fIdx}
                  points={pts}
                  fill={isActive ? palette.fill : 'rgba(255,255,255,0.08)'}
                  stroke={palette.stroke}
                  strokeWidth={isActive ? '2.8' : '2'}
                  strokeDasharray={isActive ? '6 4' : '4 4'}
                  opacity={isActive ? 1 : 0.7}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>

          {/* Center number badges when multiple frames exist (tap to switch active frame) */}
          {frames.length > 1 &&
            frames.map((q, fIdx) => {
              const c = quadCenter(q);
              const palette = FRAME_COLORS[fIdx % FRAME_COLORS.length];
              const isActive = fIdx === activeFrameIdx;
              return (
                <button
                  key={`badge-${fIdx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveFrameIdx(fIdx);
                    setHistory([]);
                  }}
                  style={{
                    left: `${c.x * 100}%`,
                    top: `${c.y * 100}%`,
                    background: palette.badge,
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-white px-1.5 text-xs font-black text-white shadow-lg transition ${
                    isActive ? 'scale-110 ring-2 ring-white/70' : 'opacity-85'
                  }`}
                >
                  {fIdx + 1}
                </button>
              );
            })}

          {/* Draggable 44px corner handles ONLY for the active frame */}
          {currentQuad.map((pt, idx) => {
            const palette = FRAME_COLORS[activeFrameIdx % FRAME_COLORS.length];
            return (
              <button
                key={idx}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  pushHistory(currentQuad);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  setDraggingIdx(idx);
                }}
                style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                aria-label={t.cornerLabels[idx]}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full touch-none transition-transform ${
                  draggingIdx === idx ? 'scale-125' : ''
                }`}
              >
                <span
                  className="h-6 w-6 rounded-full border-[4px] bg-white shadow-lg"
                  style={{ borderColor: palette.badge }}
                />
              </button>
            );
          })}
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
                  pushHistory(currentQuad);
                  setCurrentQuad(FULL_FRAME_QUAD);
                }}
                className="chip min-h-[36px] px-2.5 py-1 text-xs"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{t.btnUseOriginal}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  pushHistory(currentQuad);
                  setCurrentQuad(getDefaultQuad());
                }}
                aria-label={t.btnReset}
                className="chip min-h-[36px] px-2.5 py-1 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={splitting}
            onClick={() => void handleProceed()}
            className="btn"
          >
            {splitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>
              {frames.length > 1
                ? t.btnSplitAndContinue(frames.length)
                : t.btnDeskewAndEnhance}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
