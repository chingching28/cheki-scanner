import { INSTAX_FORMATS, InstaxFormatId } from '../constants/instaxFormats';
import { Quad, applyHomography, computeDestToSrcHomography } from './homography';

export interface WhiteBalanceGains {
  r: number;
  g: number;
  b: number;
}

export const NEUTRAL_WB_GAINS: WhiteBalanceGains = { r: 1, g: 1, b: 1 };

/**
 * Samples the white bottom chin of an Instax card directly from the source image
 * using the card's 4 corners, then computes conservative RGB white-balance gains.
 *
 * Uses the top 70th-95th percentile brightness pixels in the chin region to ignore
 * handwritten marker ink or dark shadows on the border.
 */
export function computeWhiteBorderAWB(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  quad: Quad,
  formatId: InstaxFormatId
): WhiteBalanceGains {
  const sampleSize = 512;
  const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!srcW || !srcH) return NEUTRAL_WB_GAINS;

  const scale = Math.min(1, sampleSize / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return NEUTRAL_WB_GAINS;

  ctx.drawImage(source, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const spec = INSTAX_FORMATS[formatId];
  const H = computeDestToSrcHomography(quad);
  const { uMin, vMin, uMax, vMax } = spec.chinSampleUV;

  const samples: Array<{ r: number; g: number; b: number; luma: number }> = [];
  const gridX = 24;
  const gridY = 8;

  for (let iy = 0; iy < gridY; iy++) {
    const v = vMin + ((iy + 0.5) / gridY) * (vMax - vMin);
    for (let ix = 0; ix < gridX; ix++) {
      const u = uMin + ((ix + 0.5) / gridX) * (uMax - uMin);
      const srcPt = applyHomography(H, u, v);
      const px = Math.round(srcPt.x * (w - 1));
      const py = Math.round(srcPt.y * (h - 1));
      if (px < 0 || px >= w || py < 0 || py >= h) continue;

      const idx = (py * w + px) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      // Ignore very dark ink/marker strokes or clipped pure white glare
      if (luma > 85 && luma < 252) {
        samples.push({ r, g, b, luma });
      }
    }
  }

  if (samples.length < 12) return NEUTRAL_WB_GAINS;

  // Keep bright clean paper pixels (50th to 90th percentile) to ignore ink and specular glare
  samples.sort((a, b) => a.luma - b.luma);
  const start = Math.floor(samples.length * 0.5);
  const end = Math.max(start + 1, Math.floor(samples.length * 0.9));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  const count = end - start;
  for (let i = start; i < end; i++) {
    sumR += samples[i].r;
    sumG += samples[i].g;
    sumB += samples[i].b;
  }

  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const avgLuma = (avgR + avgG + avgB) / 3;

  if (avgR < 40 || avgG < 40 || avgB < 40) return NEUTRAL_WB_GAINS;

  // Guard for non-white Instax borders (pastel, rainbow, mermaid, black, patterned):
  // Only apply white-border AWB if the sampled chin is actually bright & near-neutral white.
  const maxC = Math.max(avgR, avgG, avgB);
  const minC = Math.min(avgR, avgG, avgB);
  const saturation = maxC > 0 ? (maxC - minC) / maxC : 0;
  if (avgLuma < 135 || saturation > 0.14) {
    return NEUTRAL_WB_GAINS;
  }

  // Also check left-vs-right color shift (gradient/rainbow borders change hue across the chin)
  let hueSpread = 0;
  for (let i = start; i < end; i++) {
    const s = samples[i];
    const dr = s.r - avgR;
    const dg = s.g - avgG;
    const db = s.b - avgB;
    hueSpread += Math.sqrt(dr * dr + dg * dg + db * db);
  }
  if (hueSpread / count > 26) {
    return NEUTRAL_WB_GAINS;
  }

  // Blend 75% toward neutral white so we preserve pleasant natural warmth without over-correcting
  const strength = 0.75;
  const clampGain = (val: number) => Math.max(0.72, Math.min(1.38, val));

  const targetR = avgLuma / avgR;
  const targetG = avgLuma / avgG;
  const targetB = avgLuma / avgB;

  return {
    r: clampGain(1 + (targetR - 1) * strength),
    g: clampGain(1 + (targetG - 1) * strength),
    b: clampGain(1 + (targetB - 1) * strength),
  };
}
