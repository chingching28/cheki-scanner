import { chekiRepository } from '../../db/chekiRepository';

export type StoryLayoutMode = 'auto' | '3' | '4' | '6' | '9' | '12' | 'random' | 'free';

export type StoryBgPresetId = 'pink' | 'cream' | 'mint' | 'sky' | 'lavender' | 'dark';

export interface StoryBgPreset {
  id: StoryBgPresetId;
  label: string;
  swatch: string;
  gradTop: string;
  gradBottom: string;
  ink: string;
  subInk: string;
  dotColor: string;
}

export const STORY_BG_PRESETS: StoryBgPreset[] = [
  {
    id: 'pink',
    label: '粉紅手帳',
    swatch: '#ff8fab',
    gradTop: '#fff3f7',
    gradBottom: '#ffd6e5',
    ink: '#46303a',
    subInk: '#df4378',
    dotColor: 'rgba(255, 122, 168, 0.14)',
  },
  {
    id: 'cream',
    label: '奶油白紙',
    swatch: '#f7ead6',
    gradTop: '#fffdf9',
    gradBottom: '#f7efe3',
    ink: '#46303a',
    subInk: '#9c7d88',
    dotColor: 'rgba(180, 150, 120, 0.12)',
  },
  {
    id: 'mint',
    label: '薄荷蘇打',
    swatch: '#5ad6b5',
    gradTop: '#f2fdf9',
    gradBottom: '#d2f5e9',
    ink: '#24473e',
    subInk: '#159a7c',
    dotColor: 'rgba(59, 196, 162, 0.14)',
  },
  {
    id: 'sky',
    label: '晴空藍',
    swatch: '#6cc0f7',
    gradTop: '#f2f9ff',
    gradBottom: '#d4ecff',
    ink: '#233c52',
    subInk: '#1e78c8',
    dotColor: 'rgba(86, 180, 245, 0.14)',
  },
  {
    id: 'lavender',
    label: '薰衣草',
    swatch: '#b89cf7',
    gradTop: '#f8f5ff',
    gradBottom: '#e5dcff',
    ink: '#3a2d54',
    subInk: '#7c5cbf',
    dotColor: 'rgba(167, 139, 250, 0.14)',
  },
  {
    id: 'dark',
    label: 'Live 暗夜',
    swatch: '#1c1824',
    gradTop: '#241d2e',
    gradBottom: '#110e17',
    ink: '#fff5f8',
    subInk: '#ff9ec0',
    dotColor: 'rgba(255, 160, 195, 0.12)',
  },
];

export interface StoryCardItem {
  id: string;
  chekiId: string;
  imgUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Center position in normalized 0..1 coordinates of the 9:16 canvas */
  x: number;
  y: number;
  /** Box width fraction of canvas width (0.18 .. 0.92) */
  widthFrac: number;
  /** Rotation in degrees (-45 .. 45) */
  rotation: number;
  zIndex: number;
}

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

/**
 * Computes clean grid coordinates for 3 / 4 / 6 / 9 / 12 / auto layouts,
 * preserving each photo's portrait OR landscape aspect ratio inside its slot.
 */
export function computeGridPositions(
  cards: StoryCardItem[],
  mode: Exclude<StoryLayoutMode, 'free' | 'random'>,
  hasTitle: boolean,
): StoryCardItem[] {
  const n = cards.length;
  if (n === 0) return [];

  // Safe area inside 9:16 IG Story (leaves room for IG top profile & bottom reply bar)
  const topY = hasTitle ? 0.16 : 0.11;
  const bottomY = 0.89;
  const leftX = 0.055;
  const rightX = 0.945;
  const availW = rightX - leftX;
  const availH = bottomY - topY;
  const gapX = 0.022;
  const gapY = 0.015;

  // Special hero layout for 3-grid (1 large top + 2 bottom, or 3 clean slots)
  if (mode === '3' || (mode === 'auto' && n === 3)) {
    const slots = [
      { cx: 0.5, cy: topY + availH * 0.27, maxW: availW * 0.72, maxH: availH * 0.48 },
      { cx: 0.28, cy: topY + availH * 0.74, maxW: availW * 0.46, maxH: availH * 0.44 },
      { cx: 0.72, cy: topY + availH * 0.74, maxW: availW * 0.46, maxH: availH * 0.44 },
    ];
    return cards.map((card, i) => {
      const slot = slots[i % slots.length];
      const aspect = Math.max(0.4, Math.min(2.4, card.naturalWidth / Math.max(1, card.naturalHeight)));
      const maxWpx = slot.maxW * STORY_WIDTH;
      const maxHpx = slot.maxH * STORY_HEIGHT;
      const fittedWpx = Math.min(maxWpx, maxHpx * aspect);
      return {
        ...card,
        x: slot.cx,
        y: slot.cy,
        widthFrac: fittedWpx / STORY_WIDTH,
        rotation: 0,
        zIndex: i + 1,
      };
    });
  }

  let cols = 2;
  let rows = 2;

  if (mode === '4') {
    cols = 2;
    rows = 2;
  } else if (mode === '6') {
    cols = 2;
    rows = 3;
  } else if (mode === '9') {
    cols = 3;
    rows = 3;
  } else if (mode === '12') {
    cols = 3;
    rows = 4;
  } else {
    // auto
    if (n === 1) {
      cols = 1;
      rows = 1;
    } else if (n === 2) {
      cols = 1;
      rows = 2;
    } else if (n <= 4) {
      cols = 2;
      rows = 2;
    } else if (n <= 6) {
      cols = 2;
      rows = 3;
    } else if (n <= 9) {
      cols = 3;
      rows = 3;
    } else if (n <= 12) {
      cols = 3;
      rows = 4;
    } else {
      cols = 4;
      rows = Math.ceil(n / 4);
    }
  }

  const cellW = (availW - gapX * (cols - 1)) / cols;
  const cellH = (availH - gapY * (rows - 1)) / rows;

  return cards.map((card, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    // Center last incomplete row nicely
    const itemsInRow = row === rows - 1 ? n - row * cols : cols;
    const rowOffset =
      itemsInRow > 0 && itemsInRow < cols ? ((cols - itemsInRow) * (cellW + gapX)) / 2 : 0;

    const cx = leftX + rowOffset + col * (cellW + gapX) + cellW / 2;
    const cy = topY + row * (cellH + gapY) + cellH / 2;

    // Fit photo inside cell preserving both portrait AND landscape orientation (zero cropping!)
    const aspect = Math.max(0.4, Math.min(2.4, card.naturalWidth / Math.max(1, card.naturalHeight)));
    const maxWpx = cellW * STORY_WIDTH * 0.96;
    const maxHpx = cellH * STORY_HEIGHT * 0.96;
    const fittedWpx = Math.min(maxWpx, maxHpx * aspect);

    return {
      ...card,
      x: cx,
      y: Math.min(0.92, cy),
      widthFrac: fittedWpx / STORY_WIDTH,
      rotation: 0,
      zIndex: i + 1,
    };
  });
}

/**
 * Gives cards a cute scrapbook scattered starting layout when switching directly into Freeform mode.
 */
export function computeScrapbookPositions(cards: StoryCardItem[]): StoryCardItem[] {
  const base = computeGridPositions(cards, 'auto', true);
  const tilts = [-6, 5, -4, 7, -5, 4, -7, 6, -3];
  return base.map((c, i) => ({
    ...c,
    rotation: tilts[i % tilts.length],
  }));
}

/**
 * Generates an aesthetic randomized overlapping polaroid-scatter layout on the 9:16 canvas.
 * Uses a golden-angle spiral from the center outward so the middle is always richly filled
 * (no empty center hole!), while re-calling shuffles order, angles, tilts, and zIndex!
 */
export function computeRandomOverlapPositions(
  cards: StoryCardItem[],
  hasTitle: boolean,
): StoryCardItem[] {
  const n = cards.length;
  if (n === 0) return [];

  const minY = hasTitle ? 0.22 : 0.14;
  const maxY = 0.85;
  const centerX = 0.5;
  const centerY = (minY + maxY) / 2;
  const maxRx = 0.31; // horizontal spread from center (0.19 .. 0.81)
  const maxRy = (maxY - minY) * 0.46;

  // Shuffle which card gets which spiral slot & z-index
  const slotIndices = cards.map((_, i) => i);
  for (let i = slotIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slotIndices[i], slotIndices[j]] = [slotIndices[j], slotIndices[i]];
  }
  const zOrder = cards.map((_, i) => i + 1);
  for (let i = zOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [zOrder[i], zOrder[j]] = [zOrder[j], zOrder[i]];
  }

  const baseAngle = Math.random() * Math.PI * 2;
  const goldenAngle = 2.39996323; // ~137.5°

  // Generous card widths so neighboring polaroids overlap naturally like a real desk scatter
  const baseWidthFrac =
    n === 1
      ? 0.72
      : n === 2
        ? 0.58
        : n <= 4
          ? 0.48
          : n <= 6
            ? 0.43
            : n <= 9
              ? 0.37
              : 0.32;

  return cards.map((card, i) => {
    const slot = slotIndices[i];
    // Slot 0 sits right near the center; subsequent slots spiral smoothly outward
    const normR = n === 1 ? 0 : Math.sqrt(slot / Math.max(1, n - 0.35));
    const angle = baseAngle + slot * goldenAngle + (Math.random() - 0.5) * 0.35;

    const jitterX = (Math.random() - 0.5) * 0.08;
    const jitterY = (Math.random() - 0.5) * 0.06;

    const x = Math.max(0.16, Math.min(0.84, centerX + Math.cos(angle) * maxRx * normR + jitterX));
    const y = Math.max(minY, Math.min(maxY, centerY + Math.sin(angle) * maxRy * normR + jitterY));

    const aspect = Math.max(0.45, Math.min(2.2, card.naturalWidth / Math.max(1, card.naturalHeight)));
    const orientBoost = aspect > 1.05 ? 1.18 : 1.0;
    const scaleJitter = 0.92 + Math.random() * 0.18;
    const widthFrac = Math.min(0.78, Math.max(0.22, baseWidthFrac * orientBoost * scaleJitter));
    const rotation = Math.round((Math.random() * 34 - 17) * 10) / 10; // -17° .. +17°

    return {
      ...card,
      x,
      y,
      widthFrac,
      rotation,
      zIndex: zOrder[i],
    };
  });
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders the final crisp 1080x1920 IG Story image using full-resolution Cheki blobs from IndexedDB.
 */
export async function renderIgStoryBlob(
  cards: StoryCardItem[],
  opts: {
    bgId: StoryBgPresetId;
    title: string;
    subtitle: string;
    showWatermark: boolean;
  },
): Promise<Blob> {
  const preset = STORY_BG_PRESETS.find((b) => b.id === opts.bgId) ?? STORY_BG_PRESETS[0];
  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d')!;

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
  grad.addColorStop(0, preset.gradTop);
  grad.addColorStop(1, preset.gradBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // 2. Subtle pastel dot pattern
  ctx.fillStyle = preset.dotColor;
  for (let y = 36; y < STORY_HEIGHT; y += 54) {
    for (let x = 36; x < STORY_WIDTH; x += 54) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Optional top title
  if (opts.title.trim()) {
    ctx.textAlign = 'center';
    ctx.fillStyle = preset.ink;
    ctx.font = '900 54px "Hiragino Maru Gothic ProN", "Noto Sans TC", sans-serif';
    ctx.fillText(opts.title.trim(), STORY_WIDTH / 2, 165);
    if (opts.subtitle.trim()) {
      ctx.fillStyle = preset.subInk;
      ctx.font = '700 30px "Hiragino Maru Gothic ProN", "Noto Sans TC", sans-serif';
      ctx.fillText(opts.subtitle.trim(), STORY_WIDTH / 2, 222);
    }
  }

  // 4. Render cards in zIndex order using full-res blobs
  const ordered = [...cards].sort((a, b) => a.zIndex - b.zIndex);
  for (const card of ordered) {
    const full = await chekiRepository.getFullImages(card.chekiId);
    const blobUrl = full?.frontBlob ? URL.createObjectURL(full.frontBlob) : null;
    try {
      const img = await loadImg(blobUrl ?? card.imgUrl);
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const drawW = card.widthFrac * STORY_WIDTH;
      const drawH = drawW / Math.max(0.25, aspect);
      const cx = card.x * STORY_WIDTH;
      const cy = card.y * STORY_HEIGHT;
      const rad = (card.rotation * Math.PI) / 180;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rad);

      // Soft polaroid drop shadow
      ctx.shadowColor = opts.bgId === 'dark' ? 'rgba(0,0,0,0.55)' : 'rgba(70,48,58,0.22)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 14;

      const radius = Math.max(14, Math.min(26, drawW * 0.04));
      drawRoundedRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH, radius);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Clip & draw image crisply
      ctx.shadowColor = 'transparent';
      ctx.save();
      drawRoundedRect(ctx, -drawW / 2, -drawH / 2, drawW, drawH, radius);
      ctx.clip();
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      ctx.restore();
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
  }

  // 5. Optional subtle OshiVault footer watermark
  if (opts.showWatermark) {
    ctx.textAlign = 'center';
    ctx.fillStyle = preset.subInk;
    ctx.globalAlpha = 0.72;
    ctx.font = '800 26px "Hiragino Maru Gothic ProN", "Noto Sans TC", sans-serif';
    ctx.fillText('✦ 推藏 OshiVault ✦', STORY_WIDTH / 2, STORY_HEIGHT - 78);
    ctx.globalAlpha = 1;
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render IG Story'))),
      'image/jpeg',
      0.94,
    );
  });
}
