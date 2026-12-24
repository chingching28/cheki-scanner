import { useRef } from 'react';
import { Quad } from '../../engine/homography';

export interface StabilizerOutput {
  smoothedQuad: Quad | null;
  /** 0..1 progress toward auto-capture lock */
  stabilityProgress: number;
  shouldAutoCapture: boolean;
}

const EMA_ALPHA = 0.42;
const MOVE_THRESHOLD = 0.022;
const REQUIRED_STABLE_FRAMES = 6;

export function useFrameStabilizer() {
  const prevQuadRef = useRef<Quad | null>(null);
  const stableCountRef = useRef(0);
  const cooldownUntilRef = useRef(0);

  const reset = () => {
    prevQuadRef.current = null;
    stableCountRef.current = 0;
  };

  const update = (detected: boolean, rawQuad: Quad): StabilizerOutput => {
    const now = performance.now();
    if (!detected) {
      stableCountRef.current = Math.max(0, stableCountRef.current - 2);
      if (stableCountRef.current === 0) {
        prevQuadRef.current = null;
      }
      return {
        smoothedQuad: prevQuadRef.current,
        stabilityProgress: stableCountRef.current / REQUIRED_STABLE_FRAMES,
        shouldAutoCapture: false,
      };
    }

    const prev = prevQuadRef.current;
    if (!prev) {
      prevQuadRef.current = rawQuad;
      stableCountRef.current = 1;
      return {
        smoothedQuad: rawQuad,
        stabilityProgress: 1 / REQUIRED_STABLE_FRAMES,
        shouldAutoCapture: false,
      };
    }

    // Measure max corner displacement between previous smoothed quad and new raw quad
    let maxDist = 0;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(rawQuad[i].x - prev[i].x, rawQuad[i].y - prev[i].y);
      if (d > maxDist) maxDist = d;
    }

    // Exponential Moving Average for smooth viewfinder overlay
    const smoothed: Quad = [0, 1, 2, 3].map((i) => ({
      x: prev[i].x + (rawQuad[i].x - prev[i].x) * EMA_ALPHA,
      y: prev[i].y + (rawQuad[i].y - prev[i].y) * EMA_ALPHA,
    })) as Quad;

    prevQuadRef.current = smoothed;

    if (maxDist <= MOVE_THRESHOLD) {
      stableCountRef.current = Math.min(REQUIRED_STABLE_FRAMES, stableCountRef.current + 1);
    } else {
      stableCountRef.current = 0;
    }

    const progress = stableCountRef.current / REQUIRED_STABLE_FRAMES;
    const ready =
      stableCountRef.current >= REQUIRED_STABLE_FRAMES && now > cooldownUntilRef.current;

    if (ready) {
      cooldownUntilRef.current = now + 2200;
      stableCountRef.current = 0;
    }

    return {
      smoothedQuad: smoothed,
      stabilityProgress: progress,
      shouldAutoCapture: ready,
    };
  };

  return { update, reset };
}
