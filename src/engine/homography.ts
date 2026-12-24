export interface Point2D {
  x: number;
  y: number;
}

/** Ordered quad: [topLeft, topRight, bottomRight, bottomLeft] */
export type Quad = [Point2D, Point2D, Point2D, Point2D];

/**
 * Orders 4 arbitrary points into [TL, TR, BR, BL] clockwise order.
 */
export function orderQuadCorners(points: Point2D[]): Quad {
  if (points.length !== 4) {
    throw new Error(`Expected 4 points, received ${points.length}`);
  }
  // Sort by y first to separate top two and bottom two, then by x,
  // but sum/diff heuristic is more robust under rotation up to ~40 deg.
  const sortedBySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const tl = sortedBySum[0];
  const br = sortedBySum[3];

  const remaining = [sortedBySum[1], sortedBySum[2]];
  const sortedByDiff = remaining.sort((a, b) => a.y - a.x - (b.y - b.x));
  const tr = sortedByDiff[0];
  const bl = sortedByDiff[1];

  return [tl, tr, br, bl];
}

/**
 * Checks if a quad [TL, TR, BR, BL] is strictly convex and has reasonable area.
 */
export function isValidConvexQuad(quad: Quad, minArea = 0.01): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const p0 = quad[i];
    const p1 = quad[(i + 1) % 4];
    const p2 = quad[(i + 2) % 4];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (Math.abs(cross) < 1e-6) return false;
    const currentSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = currentSign;
    else if (sign !== currentSign) return false;
  }
  return computeQuadArea(quad) >= minArea;
}

/**
 * Shoelace formula for quad area.
 */
export function computeQuadArea(quad: Quad): number {
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

/**
 * Estimates the physical aspect ratio (width / height) of a quad in pixel space.
 */
export function estimateQuadAspectRatio(quad: Quad, imgWidth: number, imgHeight: number): number {
  const px = quad.map((p) => ({ x: p.x * imgWidth, y: p.y * imgHeight }));
  const dist = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y);
  const topW = dist(px[0], px[1]);
  const bottomW = dist(px[3], px[2]);
  const leftH = dist(px[0], px[3]);
  const rightH = dist(px[1], px[2]);
  const avgW = (topW + bottomW) * 0.5;
  const avgH = (leftH + rightH) * 0.5;
  return avgH > 1 ? avgW / avgH : 0.628;
}

/**
 * Default centered Instax-like quad in normalized [0..1] coordinates.
 */
export function getDefaultQuad(): Quad {
  return [
    { x: 0.18, y: 0.12 },
    { x: 0.82, y: 0.12 },
    { x: 0.82, y: 0.88 },
    { x: 0.18, y: 0.88 },
  ];
}

/**
 * Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solve8x8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-12) {
      throw new Error('Degenerate quad: cannot compute homography');
    }
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes the 3x3 Homography matrix H (column-major Float32Array for WebGL uniformMatrix3fv)
 * that maps destination UV coordinates `dst` -> source UV coordinates `src`.
 *
 * For GPU perspective warping:
 * Given output pixel UV (u, v) in [0..1], H * [u, v, 1]^T gives homogeneous [x', y', w']
 * so source texture UV is (x'/w', y'/w').
 */
export function computeDestToSrcHomography(
  srcQuad: Quad,
  dstRect: { uMin: number; vMin: number; uMax: number; vMax: number } = {
    uMin: 0,
    vMin: 0,
    uMax: 1,
    vMax: 1,
  }
): Float32Array {
  // First map full-card [0..1] x [0..1] -> srcQuad
  const fullDst: Point2D[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];

  // If cropping to inner photo window, remap output [0..1] into [uMin..uMax] x [vMin..vMax]
  // by solving directly from dstCorners -> corresponding points, or composing with scale/offset.
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = fullDst[i].x;
    const v = fullDst[i].y;
    const x = srcQuad[i].x;
    const y = srcQuad[i].y;

    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);

    A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }

  const h = solve8x8(A, b);
  // Row-major H_full:
  // [ h0 h1 h2 ]
  // [ h3 h4 h5 ]
  // [ h6 h7 1  ]

  // Compose H_final = H_full * T_crop, where T_crop maps output [0..1] -> [uMin..uMax, vMin..vMax]
  const su = dstRect.uMax - dstRect.uMin;
  const sv = dstRect.vMax - dstRect.vMin;
  const tu = dstRect.uMin;
  const tv = dstRect.vMin;

  // T_crop (row-major):
  // [ su  0  tu ]
  // [  0 sv  tv ]
  // [  0  0   1 ]
  const m00 = h[0] * su;
  const m01 = h[1] * sv;
  const m02 = h[0] * tu + h[1] * tv + h[2];

  const m10 = h[3] * su;
  const m11 = h[4] * sv;
  const m12 = h[3] * tu + h[4] * tv + h[5];

  const m20 = h[6] * su;
  const m21 = h[7] * sv;
  const m22 = h[6] * tu + h[7] * tv + 1;

  // Return column-major 3x3 for WebGL (transpose=false)
  return new Float32Array([m00, m10, m20, m01, m11, m21, m02, m12, m22]);
}

/**
 * Applies a column-major 3x3 homography to a 2D point.
 */
export function applyHomography(H: Float32Array, u: number, v: number): Point2D {
  const x = H[0] * u + H[3] * v + H[6];
  const y = H[1] * u + H[4] * v + H[7];
  const w = H[2] * u + H[5] * v + H[8];
  return { x: x / w, y: y / w };
}
