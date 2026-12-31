export type InstaxFormatId = 'mini' | 'square' | 'wide';
export type CropMode = 'full' | 'photo';

export interface InstaxFormatSpec {
  id: InstaxFormatId;
  label: string;
  shortLabel: string;
  /** Physical outer card size in mm */
  cardWidthMm: number;
  cardHeightMm: number;
  /** Physical inner photo window size in mm */
  photoWidthMm: number;
  photoHeightMm: number;
  /** Physical margins in mm */
  marginsMm: {
    top: number;
    left: number;
    right: number;
    bottom: number;
  };
  /** High-resolution export size for full card (300+ dpi equivalent) */
  fullResolution: { width: number; height: number };
  /** High-resolution export size for photo-only crop */
  photoResolution: { width: number; height: number };
  /** Normalized [0..1] inner photo window inside the full card */
  photoWindowUV: { uMin: number; vMin: number; uMax: number; vMax: number };
  /** Normalized [0..1] bottom white chin region used for White-Border AWB */
  chinSampleUV: { uMin: number; vMin: number; uMax: number; vMax: number };
}

function makeSpec(
  id: InstaxFormatId,
  label: string,
  shortLabel: string,
  cardWidthMm: number,
  cardHeightMm: number,
  photoWidthMm: number,
  photoHeightMm: number,
  top: number,
  left: number,
  right: number,
  bottom: number,
  pxPerMm = 20
): InstaxFormatSpec {
  return {
    id,
    label,
    shortLabel,
    cardWidthMm,
    cardHeightMm,
    photoWidthMm,
    photoHeightMm,
    marginsMm: { top, left, right, bottom },
    fullResolution: {
      width: Math.round(cardWidthMm * pxPerMm),
      height: Math.round(cardHeightMm * pxPerMm),
    },
    photoResolution: {
      width: Math.round(photoWidthMm * pxPerMm),
      height: Math.round(photoHeightMm * pxPerMm),
    },
    photoWindowUV: {
      uMin: left / cardWidthMm,
      vMin: top / cardHeightMm,
      uMax: (cardWidthMm - right) / cardWidthMm,
      vMax: (cardHeightMm - bottom) / cardHeightMm,
    },
    // Sample central 60% width of the bottom white chin, avoiding outer edges
    chinSampleUV: {
      uMin: 0.2,
      vMin: (cardHeightMm - bottom + 3) / cardHeightMm,
      uMax: 0.8,
      vMax: (cardHeightMm - 3) / cardHeightMm,
    },
  };
}

export const INSTAX_FORMATS: Record<InstaxFormatId, InstaxFormatSpec> = {
  mini: makeSpec('mini', 'Instax Mini', 'Mini', 54, 86, 46, 62, 7, 4, 4, 17, 20),
  square: makeSpec('square', 'Instax Square', 'Square', 72, 86, 62, 62, 7, 5, 5, 17, 20),
  wide: makeSpec('wide', 'Instax Wide', 'Wide', 108, 86, 99, 62, 7, 4.5, 4.5, 17, 20),
};

export const INSTAX_FORMAT_LIST: InstaxFormatSpec[] = [
  INSTAX_FORMATS.mini,
  INSTAX_FORMATS.square,
  INSTAX_FORMATS.wide,
];

/**
 * Suggests the closest Instax format from an estimated card width/height ratio.
 * Handles both portrait (e.g. Mini 54x86 -> 0.63) and horizontal/rotated cards (Mini 86x54 -> 1.59).
 */
export function suggestInstaxFormat(aspectRatio: number): InstaxFormatId {
  if (!aspectRatio || !Number.isFinite(aspectRatio)) return 'mini';
  let best: InstaxFormatId = 'mini';
  let minDiff = Infinity;
  for (const spec of INSTAX_FORMAT_LIST) {
    const target = spec.cardWidthMm / spec.cardHeightMm;
    const diffPortrait = Math.abs(aspectRatio - target);
    const diffRotated = Math.abs(1 / aspectRatio - target);
    const diff = Math.min(diffPortrait, diffRotated);
    if (diff < minDiff) {
      minDiff = diff;
      best = spec.id;
    }
  }
  return best;
}

/**
 * Returns true when a Mini or Square card is photographed horizontally (landscape orientation).
 */
export function isLandscapeCard(aspectRatio: number, formatId: InstaxFormatId): boolean {
  if (formatId === 'wide') return false; // Wide is already natively landscape (108x86)
  return aspectRatio > 1.15;
}
