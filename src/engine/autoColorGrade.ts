import { INSTAX_FORMATS, InstaxFormatId } from '../constants/instaxFormats';
import { computeWhiteBorderAWB } from './autoWhiteBalance';
import { Quad, applyHomography, computeDestToSrcHomography } from './homography';
import { EnhanceParams } from './webglRenderer';

export interface SmartGradeResult {
  params: Partial<EnhanceParams>;
  summaryTags: string[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = clamp(Math.floor(sorted.length * p), 0, sorted.length - 1);
  return sorted[idx];
}

/**
 * Analyzes the inner photo window of a Cheki (histogram, shadow floor/haze,
 * neutral mid-tone color cast, and saturation) to compute natural portrait-safe
 * auto color-grading parameters in <15ms — works on both white and colored Instax borders.
 */
export function computeSmartAutoGrade(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  quad: Quad,
  formatId: InstaxFormatId,
): SmartGradeResult {
  const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!srcW || !srcH) {
    return {
      params: {
        exposure: 0.08,
        contrast: 0.12,
        warmth: 0,
        saturation: 0.1,
        shadowLift: 0.18,
        sharpen: 0.36,
        dehaze: 0.22,
      },
      summaryTags: ['自然優化'],
    };
  }

  const maxDim = 384;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { params: {}, summaryTags: [] };
  }

  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const spec = INSTAX_FORMATS[formatId];
  const H = computeDestToSrcHomography(quad);
  const { uMin, vMin, uMax, vMax } = spec.photoWindowUV;

  // Inset 6% inside the inner photo window to avoid border edges & corner ink
  const padU = (uMax - uMin) * 0.06;
  const padV = (vMax - vMin) * 0.06;
  const sUMin = uMin + padU;
  const sUMax = uMax - padU;
  const sVMin = vMin + padV;
  const sVMax = vMax - padV;

  const lumas: number[] = [];
  let satSum = 0;
  let satCount = 0;
  let neutralR = 0;
  let neutralG = 0;
  let neutralB = 0;
  let neutralCount = 0;

  const grid = 28;
  for (let iy = 0; iy < grid; iy++) {
    const v = sVMin + ((iy + 0.5) / grid) * (sVMax - sVMin);
    for (let ix = 0; ix < grid; ix++) {
      const u = sUMin + ((ix + 0.5) / grid) * (sUMax - sUMin);
      const pt = applyHomography(H, u, v);
      const px = Math.round(pt.x * (w - 1));
      const py = Math.round(pt.y * (h - 1));
      if (px < 0 || px >= w || py < 0 || py >= h) continue;

      const idx = (py * w + px) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lumas.push(luma);

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      if (luma > 25 && luma < 245) {
        satSum += sat;
        satCount++;
      }
      // Sample low-saturation midtones to detect ambient color cast without skewing skin/outfits
      if (luma > 55 && luma < 225 && sat < 0.34) {
        neutralR += r;
        neutralG += g;
        neutralB += b;
        neutralCount++;
      }
    }
  }

  lumas.sort((a, b) => a - b);
  const p10 = percentile(lumas, 0.1);
  const p25 = percentile(lumas, 0.25);
  const p50 = percentile(lumas, 0.5);
  const p90 = percentile(lumas, 0.9);
  const dynamicRange = Math.max(1, p90 - p10);
  const avgSat = satCount > 0 ? satSum / satCount : 0.24;

  const summaryTags: string[] = [];

  // 1. Auto Exposure (target pleasant portrait median ~128)
  let exposure = 0.04;
  if (p50 < 118) {
    exposure = clamp((126 - p50) / 145, 0.04, 0.42);
    summaryTags.push('提亮曝光');
  } else if (p50 > 158) {
    exposure = clamp((148 - p50) / 160, -0.28, -0.04);
    summaryTags.push('壓抑過曝');
  }

  // 2. Shadow Lift (recovers dark live-house hair & outfits)
  let shadowLift = 0.14;
  if (p25 < 68) {
    shadowLift = clamp(0.16 + ((68 - p25) / 68) * 0.28, 0.16, 0.44);
    summaryTags.push('暗位提亮');
  } else if (p25 > 110) {
    shadowLift = 0.06;
  }

  // 3. Anti-Glare / Dehaze (elevated black floor p10 indicates glossy plastic veiling haze)
  let dehaze = 0.14;
  if (p10 > 26 && dynamicRange < 185) {
    dehaze = clamp(0.16 + ((p10 - 22) / 90) * 0.42, 0.16, 0.56);
    summaryTags.push('去反光');
  }

  // 4. Contrast (boost flat/washed-out shots gently)
  let contrast = 0.1;
  if (dynamicRange < 145) {
    contrast = clamp(0.12 + ((145 - dynamicRange) / 145) * 0.18, 0.12, 0.28);
    summaryTags.push('增強通透');
  } else if (dynamicRange > 195) {
    contrast = 0.04;
  }

  // 5. Warmth / Color Cast Correction (skin-safe, works even on colored borders!)
  let warmth = 0;
  if (neutralCount >= 24) {
    const avgR = neutralR / neutralCount;
    const avgG = neutralG / neutralCount;
    const avgB = neutralB / neutralCount;
    const mean = (avgR + avgG + avgB) / 3;
    const warmBias = (avgR - avgB) / Math.max(1, mean);
    if (warmBias > 0.11) {
      // Strong yellow/tungsten cast -> cool slightly
      warmth = clamp(-(warmBias - 0.07) * 0.9, -0.24, -0.04);
      summaryTags.push('校正偏黃');
    } else if (warmBias < -0.09) {
      // Cold blue/cyan cast -> warm slightly for healthy skin
      warmth = clamp((-warmBias - 0.05) * 0.85, 0.04, 0.2);
      summaryTags.push('暖調膚色');
    }
  }

  // 6. Saturation (revive faded Instax colors without over-saturating)
  let saturation = 0.08;
  if (avgSat < 0.24) {
    saturation = clamp(0.08 + ((0.24 - avgSat) / 0.24) * 0.16, 0.08, 0.22);
  } else if (avgSat > 0.38) {
    saturation = 0.02;
  }

  // 7. Edge-preserving Smart Sharpen
  const sharpen = dehaze > 0.3 ? 0.44 : 0.34;

  // Also refresh white-border AWB (automatically returns neutral 1:1:1 for colored borders!)
  const wbGains = computeWhiteBorderAWB(source, quad, formatId);

  const round2 = (v: number) => Math.round(v * 50) / 50;

  return {
    params: {
      autoWhiteBalance: true,
      wbGains,
      exposure: round2(exposure),
      contrast: round2(contrast),
      warmth: round2(warmth),
      saturation: round2(saturation),
      shadowLift: round2(shadowLift),
      sharpen: round2(sharpen),
      dehaze: round2(dehaze),
    },
    summaryTags: summaryTags.length > 0 ? summaryTags : ['自然通透優化'],
  };
}
