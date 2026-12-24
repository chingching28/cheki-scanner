import { chekiRepository } from '../../db/chekiRepository';
import { StatsSummary } from './statsEngine';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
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
 * Generates a 1080x1350 social-ready stats card.
 * Automatically excludes private memos, exact locations, and any financial info.
 */
export async function generateStatsShareCard(
  summary: StatsSummary,
  options: {
    title: string;
    periodLabel: string;
    hashtags: string;
    totalLabel: string;
    membersLabel: string;
    eventsLabel: string;
    daysLabel: string;
    topMembersLabel: string;
  }
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Rich dark gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090d1f');
  bg.addColorStop(0.5, '#131936');
  bg.addColorStop(1, '#1e1131');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative soft glows
  const glow1 = ctx.createRadialGradient(180, 220, 20, 180, 220, 420);
  glow1.addColorStop(0, 'rgba(236, 72, 153, 0.28)');
  glow1.addColorStop(1, 'rgba(236, 72, 153, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(920, 1080, 20, 920, 1080, 460);
  glow2.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  glow2.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Header Badge
  ctx.fillStyle = 'rgba(236, 72, 153, 0.2)';
  drawRoundRect(ctx, 72, 76, 260, 52, 26);
  ctx.fill();
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillStyle = '#f472b6';
  ctx.fillText('✦ ChekiScan', 106, 111);

  // Period Pill
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  drawRoundRect(ctx, W - 290, 76, 218, 52, 26);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.fillText(options.periodLabel, W - 181, 111);
  ctx.textAlign = 'left';

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillText(options.title, 72, 215);

  // Hero Total Card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  drawRoundRect(ctx, 72, 260, W - 144, 240, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillText(options.totalLabel, 116, 326);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 120px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(String(summary.totalChekis), 112, 456);

  // Mini KPIs inside hero card (right side)
  const kpis = [
    { label: options.membersLabel, val: summary.uniqueMembers, color: '#f472b6' },
    { label: options.eventsLabel, val: summary.uniqueEvents, color: '#38bdf8' },
    { label: options.daysLabel, val: summary.activeDays, color: '#34d399' },
  ];
  kpis.forEach((k, idx) => {
    const x = 510 + idx * 165;
    ctx.fillStyle = k.color;
    ctx.font = '800 52px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(String(k.val), x, 405);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
    ctx.fillText(k.label, x, 452);
  });

  // Top Members Ranking Section
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillText(options.topMembersLabel, 72, 580);

  const topMembers = summary.members.slice(0, 6);
  const maxCount = Math.max(1, topMembers[0]?.count ?? 1);

  topMembers.forEach((m, idx) => {
    const y = 626 + idx * 92;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    drawRoundRect(ctx, 72, y, W - 144, 74, 20);
    ctx.fill();

    // Rank badge
    ctx.fillStyle = idx === 0 ? '#ec4899' : idx === 1 ? '#38bdf8' : '#334155';
    drawRoundRect(ctx, 90, y + 15, 44, 44, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), 112, y + 45);
    ctx.textAlign = 'left';

    // Member name
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
    ctx.fillText(m.name.slice(0, 14), 156, y + 47);

    // Progress bar
    const barX = 460;
    const barMaxW = 390;
    const barW = Math.max(18, Math.round((m.count / maxCount) * barMaxW));
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundRect(ctx, barX, y + 27, barMaxW, 20, 10);
    ctx.fill();

    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barGrad.addColorStop(0, '#ec4899');
    barGrad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = barGrad;
    drawRoundRect(ctx, barX, y + 27, barW, 20, 10);
    ctx.fill();

    // Count
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${m.count}`, W - 102, y + 48);
    ctx.textAlign = 'left';
  });

  // Footer Hashtags
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
  ctx.fillText(options.hashtags.trim() || '#ChekiScan', 72, H - 72);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to generate share card'))),
      'image/jpeg',
      0.94
    );
  });
}

async function loadBlobAsImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Generates a 1170x2532 (iPhone Lock Screen 9:19.5) aesthetic Cheki collage wallpaper
 * using up to 9 Chekis, leaving clean top breathing space for the lock screen clock.
 */
export async function generateChekiWallpaper(
  chekiIds: string[],
  subtitle?: string
): Promise<Blob> {
  const W = 1170;
  const H = 2532;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Soft dark pastel gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e1b4b');
  bg.addColorStop(1, '#31102f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const picked = chekiIds.slice(0, 9);
  const loaded: HTMLImageElement[] = [];
  for (const id of picked) {
    const res = await chekiRepository.getFullImages(id);
    if (res?.frontBlob) {
      loaded.push(await loadBlobAsImage(res.frontBlob));
    }
  }

  // Reserve top 640px for Lock Screen clock, bottom 180px for lock screen buttons
  const areaTop = 640;
  const areaH = H - areaTop - 220;
  const cols = loaded.length <= 2 ? loaded.length || 1 : loaded.length <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(loaded.length / cols));

  const padX = 56;
  const gap = 28;
  const cellW = (W - padX * 2 - gap * (cols - 1)) / cols;
  const cellH = Math.min((areaH - gap * (rows - 1)) / rows, cellW * 1.6);
  const gridTotalH = rows * cellH + (rows - 1) * gap;
  const startY = areaTop + (areaH - gridTotalH) * 0.5;

  loaded.forEach((img, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = padX + col * (cellW + gap) + cellW * 0.5;
    const cy = startY + row * (cellH + gap) + cellH * 0.5;

    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    let drawW = cellW;
    let drawH = drawW / imgRatio;
    if (drawH > cellH) {
      drawH = cellH;
      drawW = drawH * imgRatio;
    }

    // Gentle organic Polaroid tilt (-2.5° to +2.5°)
    const angle = ((idx % 2 === 0 ? -1 : 1) * (1.2 + (idx % 3) * 0.6) * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  });

  if (subtitle) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "PingFang HK", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(subtitle, W / 2, H - 96);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to generate wallpaper'))),
      'image/jpeg',
      0.94
    );
  });
}
