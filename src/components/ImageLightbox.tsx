import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useT } from '../i18n/useI18n';

interface ImageLightboxProps {
  src: string;
  alt?: string;
  /** Optional alternate side (e.g. back/front) so users can flip inside fullscreen */
  altSrc?: string | null;
  altLabel?: string;
  primaryLabel?: string;
  initialShowingAlt?: boolean;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  alt = 'cheki',
  altSrc,
  primaryLabel = '正面',
  altLabel = '背面',
  initialShowingAlt = false,
  onClose,
}) => {
  const { pick } = useT();
  const [showingAlt, setShowingAlt] = useState(initialShowingAlt && Boolean(altSrc));
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const activeSrc = showingAlt && altSrc ? altSrc : src;

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const applyScale = (nextScale: number) => {
    const clamped = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    setScale(clamped);
    if (clamped <= 1.01) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist: Math.max(1, dist), scale };
      dragStartRef.current = null;
    } else if (pointersRef.current.size === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        // Double tap toggles 1x <-> 2.5x
        if (scale > 1.2) {
          resetZoom();
        } else {
          applyScale(2.5);
        }
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }

      if (scale > 1) {
        dragStartRef.current = {
          x: e.clientX,
          y: e.clientY,
          ox: offset.x,
          oy: offset.y,
        };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchStartRef.current.dist;
      applyScale(pinchStartRef.current.scale * ratio);
    } else if (pointersRef.current.size === 1 && dragStartRef.current && scale > 1) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const stageW = stageRef.current?.clientWidth ?? 360;
      const stageH = stageRef.current?.clientHeight ?? 640;
      const maxX = ((scale - 1) * stageW) / 2;
      const maxY = ((scale - 1) * stageH) / 2;
      setOffset({
        x: clamp(dragStartRef.current.ox + dx, -maxX, maxX),
        y: clamp(dragStartRef.current.oy + dy, -maxY, maxY),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    applyScale(scale + delta);
  };

  return (
    <div
      className="lightbox-enter fixed inset-0 z-[70] flex flex-col bg-black/95 text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label="放大查看相片"
    >
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-black text-white backdrop-blur active:scale-95"
        >
          <X className="h-4 w-4" />
          <span>{pick('關閉', '閉じる', 'Close')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {altSrc && (
            <button
              type="button"
              onClick={() => {
                setShowingAlt((v) => !v);
                resetZoom();
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-white/15 px-3 text-xs font-black text-white backdrop-blur active:scale-95"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{showingAlt ? primaryLabel : altLabel}</span>
            </button>
          )}
          <span className="rounded-full bg-white/15 px-3 py-1.5 font-mono text-xs font-black">
            {scale.toFixed(1)}×
          </span>
        </div>
      </div>

      {/* Interactive Zoom Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="relative flex flex-1 items-center justify-center overflow-hidden touch-none px-3"
      >
        <img
          src={activeSrc}
          alt={alt}
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: pointersRef.current.size > 0 ? 'none' : 'transform 140ms ease-out',
          }}
          className="max-h-[78vh] max-w-full rounded-2xl object-contain shadow-2xl"
        />
      </div>

      {/* Bottom Zoom Controls */}
      <div className="safe-bottom flex items-center justify-center gap-2.5 px-4 pb-5 pt-3">
        <button
          type="button"
          disabled={scale <= MIN_SCALE}
          onClick={() => applyScale(scale - 0.5)}
          aria-label="縮小"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur active:scale-95 disabled:opacity-35"
        >
          <ZoomOut className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => (scale > 1.05 ? resetZoom() : applyScale(2.5))}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-black text-white backdrop-blur active:scale-95"
        >
          {scale > 1.05 ? (
            <>
              <RotateCcw className="h-4 w-4" />
              <span>{pick('還原 1×', '1× に戻す', 'Reset 1×')}</span>
            </>
          ) : (
            <>
              <ZoomIn className="h-4 w-4" />
              <span>{pick('放大 2.5×', '2.5× 拡大', 'Zoom 2.5×')}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={scale >= MAX_SCALE}
          onClick={() => applyScale(scale + 0.5)}
          aria-label="放大"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur active:scale-95 disabled:opacity-35"
        >
          <ZoomIn className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
