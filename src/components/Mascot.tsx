import React, { useMemo } from 'react';

export type MascotPose =
  | 'welcome'
  | 'guide'
  | 'search'
  | 'empty'
  | 'card'
  | 'camera'
  | 'celebrate'
  | 'warn'
  | 'hearts'
  | 'proud';

interface PoseDef {
  eyes: 'happy' | 'love' | 'wink' | 'worried' | 'dot';
  mouth: 'open' | 'o' | 'wavy' | 'smile';
  armL?: string;
  armR?: string;
  prop: 'card' | 'mag' | 'hearts' | 'confetti' | 'sweat' | 'badge' | 'none';
}

const POSES: Record<MascotPose, PoseDef> = {
  welcome: { eyes: 'happy', mouth: 'open', armR: 'wave', prop: 'card' },
  guide: { eyes: 'dot', mouth: 'smile', armR: 'point', prop: 'none' },
  search: { eyes: 'dot', mouth: 'smile', armR: 'hold', prop: 'mag' },
  empty: { eyes: 'dot', mouth: 'o', armR: 'hold', prop: 'card' },
  card: { eyes: 'happy', mouth: 'smile', armR: 'hold', prop: 'card' },
  camera: { eyes: 'happy', mouth: 'open', armR: 'point', prop: 'none' },
  celebrate: { eyes: 'happy', mouth: 'open', armL: 'up', armR: 'up', prop: 'confetti' },
  warn: { eyes: 'worried', mouth: 'wavy', armR: 'hold', prop: 'sweat' },
  hearts: { eyes: 'love', mouth: 'open', armR: 'hold', prop: 'hearts' },
  proud: { eyes: 'happy', mouth: 'smile', armL: 'hip', armR: 'hip', prop: 'badge' },
};

const INK = '#46303a';
const PINK = '#ff7aa8';
const DEEP = '#e94f84';

function heartPath(x: number, y: number, s: number, fill: string) {
  return `<path transform="translate(${x} ${y}) scale(${s})" fill="${fill}" d="M0 3.2C-1.2.6-4.6-1-7 .8-9.6 2.8-8.8 7 0 12 8.8 7 9.6 2.8 7 .8 4.6-1 1.2.6 0 3.2Z"/>`;
}
function sparkPath(x: number, y: number, s: number, fill: string) {
  return `<path transform="translate(${x} ${y}) scale(${s})" fill="${fill}" d="M0-9C1.2-2.8 2.8-1.2 9 0 2.8 1.2 1.2 2.8 0 9-1.2 2.8-2.8 1.2-9 0-2.8-1.2-1.2-2.8 0-9Z"/>`;
}

function arm(side: 'L' | 'R', kind: string) {
  const x = side === 'L' ? 24 : 96;
  const s = side === 'L' ? -1 : 1;
  const st = 'fill="#fff3df" stroke="#f0b7cb" stroke-width="2.6"';
  if (kind === 'up')
    return `<ellipse cx="${x + s * 4}" cy="42" rx="8" ry="15" ${st} transform="rotate(${s * 38} ${x + s * 4} 42)"/>`;
  if (kind === 'wave')
    return `<ellipse cx="${x + s * 7}" cy="44" rx="8" ry="15" ${st} transform="rotate(${s * 52} ${x + s * 7} 44)"/>`;
  if (kind === 'point')
    return `<ellipse cx="${x + s * 9}" cy="66" rx="14" ry="7.5" ${st} transform="rotate(${s * -18} ${x + s * 9} 66)"/>`;
  if (kind === 'hip')
    return `<ellipse cx="${x + s * 2}" cy="82" rx="13" ry="7.5" ${st} transform="rotate(${s * 32} ${x + s * 2} 82)"/>`;
  return `<ellipse cx="${x + s}" cy="80" rx="13" ry="7.5" ${st} transform="rotate(${s * -24} ${x + s} 80)"/>`;
}

function buildMascotSvg(pose: MascotPose): string {
  const P = POSES[pose] ?? POSES.guide;
  let eyes = '';
  if (P.eyes === 'happy')
    eyes = `<path d="M36 54q6-7 12 0M72 54q6-7 12 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>`;
  else if (P.eyes === 'love') eyes = heartPath(42, 46, 0.95, DEEP) + heartPath(78, 46, 0.95, DEEP);
  else if (P.eyes === 'worried')
    eyes = `<circle cx="42" cy="55" r="3.4" fill="${INK}"/><circle cx="78" cy="55" r="3.4" fill="${INK}"/><path d="M35 45l12 4M85 45l-12 4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  else
    eyes = `<circle cx="42" cy="53" r="3.8" fill="${INK}"/><circle cx="78" cy="53" r="3.8" fill="${INK}"/><circle cx="43.4" cy="51.6" r="1.3" fill="#fff"/><circle cx="79.4" cy="51.6" r="1.3" fill="#fff"/>`;

  let mouth = '';
  if (P.mouth === 'open')
    mouth = `<ellipse cx="60" cy="66" rx="6" ry="7" fill="#a33a5e"/><ellipse cx="60" cy="69.5" rx="3.6" ry="2.8" fill="#ff9ec0"/>`;
  else if (P.mouth === 'o')
    mouth = `<circle cx="60" cy="66" r="3.4" fill="none" stroke="${INK}" stroke-width="2.8"/>`;
  else if (P.mouth === 'wavy')
    mouth = `<path d="M52 67q4-4 8 0t8 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  else mouth = `<path d="M53 63q7 7 14 0" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;

  let prop = '';
  if (P.prop === 'card')
    prop = `<g transform="rotate(-5 60 92)"><rect x="41" y="70" width="38" height="46" rx="6" fill="#fff" stroke="${PINK}" stroke-width="3"/><rect x="46" y="75" width="28" height="30" rx="4" fill="#ffd3e2"/><circle cx="60" cy="87" r="7" fill="#fff"/><circle cx="57.5" cy="86" r="1.2" fill="${INK}"/><circle cx="62.5" cy="86" r="1.2" fill="${INK}"/><path d="M57 90.5q3 2.6 6 0" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>${heartPath(60, 106, 0.62, DEEP)}</g>`;
  else if (P.prop === 'mag')
    prop = `<circle cx="93" cy="82" r="13" fill="rgba(225,242,253,.75)" stroke="#62b6e8" stroke-width="4"/><line x1="102" y1="92" x2="112" y2="104" stroke="#62b6e8" stroke-width="6" stroke-linecap="round"/>${heartPath(93, 77, 0.7, PINK)}`;
  else if (P.prop === 'hearts')
    prop =
      heartPath(16, 34, 0.9, PINK) +
      heartPath(106, 28, 0.75, DEEP) +
      heartPath(110, 58, 0.6, '#ffb59b') +
      heartPath(12, 62, 0.6, '#ffd166');
  else if (P.prop === 'confetti')
    prop =
      heartPath(13, 26, 0.8, PINK) +
      heartPath(108, 22, 0.7, DEEP) +
      sparkPath(104, 50, 0.9, '#f5b93f') +
      sparkPath(15, 54, 0.8, '#ff9ec0') +
      heartPath(60, 6, 0.65, '#ffd166');
  else if (P.prop === 'sweat')
    prop = `<path d="M104 34c5 7 7 11 7 15a7 7 0 1 1-14 0c0-4 2-8 7-15Z" fill="#8fd0f5" stroke="#62b6e8" stroke-width="2"/>`;
  else if (P.prop === 'badge')
    prop = `<circle cx="94" cy="98" r="14" fill="#3ec6a7" stroke="#fff" stroke-width="3.5"/><path d="M87.5 98.5l4.5 4.5 8.5-9" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;

  const pocket = P.prop === 'card' ? '' : heartPath(60, 82, 1.25, PINK);

  return (
    '<svg viewBox="0 0 120 124" aria-hidden="true" focusable="false">' +
    '<ellipse cx="44" cy="114" rx="13" ry="6.5" fill="#ffb3cd"/><ellipse cx="76" cy="114" rx="13" ry="6.5" fill="#ffb3cd"/>' +
    arm('L', P.armL ?? 'hold') +
    '<path d="M60 15c23 0 39 17 39 42 0 27-16 47-39 47S21 84 21 57c0-25 16-42 39-42Z" fill="#fff6e8" stroke="#f0b7cb" stroke-width="3"/>' +
    '<ellipse cx="60" cy="86" rx="24" ry="17" fill="#fffdf6"/>' +
    pocket +
    '<ellipse cx="33" cy="63" rx="8" ry="5" fill="#ffb3cd" opacity=".85"/><ellipse cx="87" cy="63" rx="8" ry="5" fill="#ffb3cd" opacity=".85"/>' +
    eyes +
    mouth +
    `<g transform="rotate(16 86 20)"><ellipse cx="74" cy="20" rx="12" ry="8" fill="${PINK}" stroke="#fff" stroke-width="2.4"/><ellipse cx="98" cy="20" rx="12" ry="8" fill="${PINK}" stroke="#fff" stroke-width="2.4"/><circle cx="86" cy="20" r="6" fill="${DEEP}" stroke="#fff" stroke-width="2.4"/></g>` +
    prop +
    arm('R', P.armR ?? 'hold') +
    '</svg>'
  );
}

interface MascotProps {
  pose: MascotPose;
  size?: number;
  className?: string;
  /** Decorative mascots hide in "calm" mode */
  decorative?: boolean;
}

/** 藏藏 — original cream-mochi mascot with pink bow, drawn as inline SVG. */
export const Mascot: React.FC<MascotProps> = ({ pose, size = 64, className = '', decorative = true }) => {
  const html = useMemo(() => buildMascotSvg(pose), [pose]);
  return (
    <span
      className={`mascot-svg inline-grid shrink-0 place-items-center leading-none ${decorative ? 'mascot-deco' : ''} ${className}`}
      style={{ width: size }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
