/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import {
  Point2D,
  Quad,
  getDefaultQuad,
  isValidConvexQuad,
  orderQuadCorners,
} from '../engine/homography';

export type DetectorEngineMode = 'onnx' | 'fallback';

export interface InitMessage {
  type: 'init';
  modelUrl: string;
  wasmBaseUrl: string;
}

export interface DetectMessage {
  type: 'detect';
  id: number;
  width: number;
  height: number;
  /** RGBA pixel buffer transferred from main thread */
  rgba: ArrayBuffer;
}

export interface DetectMultiMessage {
  type: 'detect-multi';
  id: number;
  width: number;
  height: number;
  rgba: ArrayBuffer;
}

export type WorkerRequest = InitMessage | DetectMessage | DetectMultiMessage;

export interface InitResponse {
  type: 'init-result';
  ready: boolean;
  engine: DetectorEngineMode;
  message?: string;
}

export interface DetectedCardResult {
  quad: Quad;
  confidence: number;
  detected: boolean;
  engine: DetectorEngineMode;
  debug?: string;
}

export interface DetectResponse {
  type: 'detect-result';
  id: number;
  quad: Quad;
  confidence: number;
  detected: boolean;
  engine: DetectorEngineMode;
  inferenceMs: number;
  debug?: string;
}

export interface DetectMultiResponse {
  type: 'detect-multi-result';
  id: number;
  cards: DetectedCardResult[];
  inferenceMs: number;
}

export type WorkerResponse = InitResponse | DetectResponse | DetectMultiResponse;

let session: ort.InferenceSession | null = null;
let engineMode: DetectorEngineMode = 'fallback';
let inputSize = 256;

async function handleInit(msg: InitMessage) {
  try {
    // Configure explicit local WASM & MJS paths for 100% offline iOS/Android execution
    ort.env.wasm.wasmPaths = {
      mjs: `${msg.wasmBaseUrl}ort-wasm-simd-threaded.mjs`,
      wasm: `${msg.wasmBaseUrl}ort-wasm-simd-threaded.wasm`,
    };
    ort.env.wasm.numThreads = 1;

    const res = await fetch(msg.modelUrl);
    if (!res.ok) {
      engineMode = 'fallback';
      post({
        type: 'init-result',
        ready: true,
        engine: 'fallback',
        message: `模型 HTTP ${res.status}，已啟用白邊幾何偵測`,
      });
      return;
    }

    const modelBuf = await res.arrayBuffer();
    if (modelBuf.byteLength < 100_000) {
      engineMode = 'fallback';
      post({
        type: 'init-result',
        ready: true,
        engine: 'fallback',
        message: '模型檔案無效，已啟用白邊幾何偵測',
      });
      return;
    }

    session = await ort.InferenceSession.create(modelBuf, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    inputSize = 256;
    engineMode = 'onnx';

    post({
      type: 'init-result',
      ready: true,
      engine: 'onnx',
      message: `ONNX AI (${session.inputNames[0]}→${session.outputNames[0]})`,
    });
  } catch (err) {
    session = null;
    engineMode = 'fallback';
    post({
      type: 'init-result',
      ready: true,
      engine: 'fallback',
      message: `ONNX 降級：${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

/**
 * Resizes RGBA buffer directly to [1, 3, size, size] NCHW Float32 tensor in RGB order [0..1].
 * Direct resize (without dark letterbox borders) matches DocAligner training and prevents
 * false document borders on light/white backgrounds.
 */
function preprocessRGBA(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  targetSize: number
): ort.Tensor {
  const plane = targetSize * targetSize;
  const data = new Float32Array(3 * plane);

  for (let y = 0; y < targetSize; y++) {
    const sy = Math.min(srcH - 1, Math.floor(((y + 0.5) * srcH) / targetSize));
    for (let x = 0; x < targetSize; x++) {
      const sx = Math.min(srcW - 1, Math.floor(((x + 0.5) * srcW) / targetSize));
      const srcIdx = (sy * srcW + sx) * 4;
      const dstIdx = y * targetSize + x;
      data[dstIdx] = rgba[srcIdx] / 255.0; // R
      data[plane + dstIdx] = rgba[srcIdx + 1] / 255.0; // G
      data[2 * plane + dstIdx] = rgba[srcIdx + 2] / 255.0; // B
    }
  }

  return new ort.Tensor('float32', data, [1, 3, targetSize, targetSize]);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function decodeOnnxOutput(
  tensor: ort.Tensor
): { quad: Quad; confidence: number; detected: boolean; debug: string } {
  const dims = tensor.dims;
  const raw = tensor.data as Float32Array;

  // Case 1: Heatmap [1, 4+, hmH, hmW]
  if (dims.length === 4 && dims[1] >= 4) {
    const hmH = dims[2];
    const hmW = dims[3];
    const stride = hmH * hmW;

    let globalMin = Infinity;
    let globalMax = -Infinity;
    for (let i = 0; i < Math.min(raw.length, 4 * stride); i += 7) {
      if (raw[i] < globalMin) globalMin = raw[i];
      if (raw[i] > globalMax) globalMax = raw[i];
    }
    const needsSigmoid = globalMin < -0.25 || globalMax > 1.25;

    const pts: Point2D[] = [];
    const peakConfs: number[] = [];

    for (let c = 0; c < 4; c++) {
      const offset = c * stride;
      let maxVal = -Infinity;
      let maxX = 0;
      let maxY = 0;

      for (let y = 0; y < hmH; y++) {
        const rowOff = offset + y * hmW;
        for (let x = 0; x < hmW; x++) {
          const rawV = raw[rowOff + x];
          if (rawV > maxVal) {
            maxVal = rawV;
            maxX = x;
            maxY = y;
          }
        }
      }

      const peakProb = needsSigmoid ? sigmoid(maxVal) : Math.max(0, Math.min(1, maxVal));
      peakConfs.push(peakProb);

      const threshold = peakProb * 0.45;
      let sumW = 0;
      let sumX = 0;
      let sumY = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = maxY + dy;
        if (ny < 0 || ny >= hmH) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = maxX + dx;
          if (nx < 0 || nx >= hmW) continue;
          const v = raw[offset + ny * hmW + nx];
          const p = needsSigmoid ? sigmoid(v) : v;
          if (p >= threshold && p > 0) {
            sumW += p;
            sumX += nx * p;
            sumY += ny * p;
          }
        }
      }

      const fx = sumW > 1e-6 ? sumX / sumW : maxX;
      const fy = sumW > 1e-6 ? sumY / sumW : maxY;

      pts.push({
        x: Math.max(0.005, Math.min(0.995, (fx + 0.5) / hmW)),
        y: Math.max(0.005, Math.min(0.995, (fy + 0.5) / hmH)),
      });
    }

    // If 3 corners are confident and 1 corner is weak (e.g. covered by marker ink or glare),
    // reconstruct the 4th corner via parallelogram geometry: P_weak = P_adj1 + P_adj2 - P_opp
    let reconstructedIdx = -1;
    const weakIndices = peakConfs
      .map((c, idx) => (c < 0.12 ? idx : -1))
      .filter((idx) => idx >= 0);
    const strongCount = peakConfs.filter((c) => c >= 0.18).length;

    if (weakIndices.length === 1 && strongCount === 3) {
      const wIdx = weakIndices[0];
      const adj1 = pts[(wIdx + 1) % 4];
      const opp = pts[(wIdx + 2) % 4];
      const adj2 = pts[(wIdx + 3) % 4];
      pts[wIdx] = {
        x: Math.max(0.005, Math.min(0.995, adj1.x + adj2.x - opp.x)),
        y: Math.max(0.005, Math.min(0.995, adj1.y + adj2.y - opp.y)),
      };
      reconstructedIdx = wIdx;
    }

    const ordered = orderQuadCorners(pts);
    const minPeak = Math.min(...peakConfs);
    const avgPeak = peakConfs.reduce((a, b) => a + b, 0) / 4;
    const valid =
      ((avgPeak > 0.1 && minPeak > 0.04) || reconstructedIdx >= 0) &&
      isValidConvexQuad(ordered, 0.03);

    const confList = peakConfs.map((c) => c.toFixed(2)).join(',');
    return {
      quad: valid ? ordered : getDefaultQuad(),
      confidence: avgPeak,
      detected: valid,
      debug: `v6 hm[${dims.join('x')}] c=[${confList}]${reconstructedIdx >= 0 ? ` fix#${reconstructedIdx}` : ''}`,
    };
  }

  // Case 2: Direct coordinate regression [1, 8] or [1, 4, 2]
  if (raw.length >= 8) {
    const pts: Point2D[] = [];
    let maxCoord = 0;
    for (let i = 0; i < 8; i++) maxCoord = Math.max(maxCoord, Math.abs(raw[i]));
    const normDiv = maxCoord > 1.5 ? inputSize : 1;

    for (let i = 0; i < 4; i++) {
      pts.push({
        x: Math.max(0.005, Math.min(0.995, raw[i * 2] / normDiv)),
        y: Math.max(0.005, Math.min(0.995, raw[i * 2 + 1] / normDiv)),
      });
    }
    const ordered = orderQuadCorners(pts);
    const valid = isValidConvexQuad(ordered, 0.03);
    return {
      quad: valid ? ordered : getDefaultQuad(),
      confidence: valid ? 0.85 : 0,
      detected: valid,
      debug: `pts[${dims.join('x')}] valid=${valid}`,
    };
  }

  return {
    quad: getDefaultQuad(),
    confidence: 0,
    detected: false,
    debug: `unknown[${dims.join('x')}]`,
  };
}

/**
 * Dedicated Cheki White-Border & Background-Contrast Quad Detector.
 * Estimates background color from image borders, segments the card region via
 * connected components (flood-fill from outside to fill interior photo + ink),
 * and extracts the 4 precise outer corners.
 */
function detectChekiBorder(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): { quad: Quad; confidence: number; detected: boolean; debug: string } {
  const scale = Math.min(1, 200 / Math.max(srcW, srcH));
  const w = Math.max(24, Math.round(srcW * scale));
  const h = Math.max(24, Math.round(srcH * scale));
  const n = w * h;

  const rBuf = new Uint8Array(n);
  const gBuf = new Uint8Array(n);
  const bBuf = new Uint8Array(n);

  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / w));
      const srcIdx = (sy * srcW + sx) * 4;
      const i = y * w + x;
      rBuf[i] = rgba[srcIdx];
      gBuf[i] = rgba[srcIdx + 1];
      bBuf[i] = rgba[srcIdx + 2];
    }
  }

  // 1. Estimate background color from outer 4-pixel ring
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.03));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < ring || x >= w - ring || y < ring || y >= h - ring) {
        const i = y * w + x;
        bgR += rBuf[i];
        bgG += gBuf[i];
        bgB += bBuf[i];
        bgCount++;
      }
    }
  }
  bgR /= Math.max(1, bgCount);
  bgG /= Math.max(1, bgCount);
  bgB /= Math.max(1, bgCount);
  const bgChroma = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);
  const bgLuma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

  const isWhiteOnWhite = bgLuma > 150 && bgChroma < 35;

  // 2. Compute background similarity mask (1 = likely background, 0 = likely card or inner photo)
  const isBg = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rBuf[i];
    const g = gBuf[i];
    const b = bBuf[i];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);

    if (isWhiteOnWhite) {
      // On a light/white table, segment the dark/colored inner Instax photo cleanly
      if (luma > bgLuma - 28 && chroma < 28) {
        isBg[i] = 1;
      }
    } else {
      // On a colored/dark table, bright neutral white paper is strongly NOT background
      const isWhitePaper =
        luma > 175 &&
        chroma < 26 &&
        (bgChroma > 32 || bgLuma < 145);

      if (!isWhitePaper && (dist < 62 || (bgChroma > 35 && chroma > 35))) {
        isBg[i] = 1;
      }
    }
  }

  // 3. Flood-fill background starting from all 4 image edges so interior photo & ink stay as card
  const visitedBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (isBg[idx] && !visitedBg[idx]) {
      visitedBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  // 4. Find largest connected foreground component (visitedBg === 0)
  const compVisited = new Uint8Array(n);
  let bestPixels: number[] = [];

  for (let i = 0; i < n; i++) {
    if (visitedBg[i] || compVisited[i]) continue;
    let cHead = 0;
    let cTail = 0;
    queue[cTail++] = i;
    compVisited[i] = 1;
    const pixels: number[] = [];

    while (cHead < cTail) {
      const cur = queue[cHead++];
      pixels.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;
      const neighbors = [
        x > 0 ? cur - 1 : -1,
        x + 1 < w ? cur + 1 : -1,
        y > 0 ? cur - w : -1,
        y + 1 < h ? cur + w : -1,
      ];
      for (const nb of neighbors) {
        if (nb >= 0 && !visitedBg[nb] && !compVisited[nb]) {
          compVisited[nb] = 1;
          queue[cTail++] = nb;
        }
      }
    }

    if (pixels.length > bestPixels.length) {
      bestPixels = pixels;
    }
  }

  const areaRatio = bestPixels.length / n;
  if (areaRatio < 0.08 || areaRatio > 0.94) {
    return {
      quad: getDefaultQuad(),
      confidence: 0,
      detected: false,
      debug: `border: area=${(areaRatio * 100).toFixed(0)}%`,
    };
  }

  // 5. Extract 4 extremal corners of the foreground card component
  let tl: Point2D = { x: 1, y: 1 };
  let tr: Point2D = { x: 0, y: 1 };
  let br: Point2D = { x: 0, y: 0 };
  let bl: Point2D = { x: 1, y: 0 };

  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const idx of bestPixels) {
    const px = (idx % w) / w;
    const py = ((idx - (idx % w)) / w) / h;
    const sum = px + py;
    const diff = py - px;
    if (sum < minSum) {
      minSum = sum;
      tl = { x: px, y: py };
    }
    if (sum > maxSum) {
      maxSum = sum;
      br = { x: px, y: py };
    }
    if (diff < minDiff) {
      minDiff = diff;
      tr = { x: px, y: py };
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      bl = { x: px, y: py };
    }
  }

  let quad = orderQuadCorners([tl, tr, br, bl]);

  // If white-on-white mode segmented the inner photo window, expand outward to the exact
  // physical outer Instax card border using millimeter ratios!
  if (isWhiteOnWhite && isValidConvexQuad(quad, 0.05)) {
    const [qTL, qTR, qBR, qBL] = quad;
    // Estimate inner photo aspect ratio in pixel space
    const innerW =
      (Math.hypot((qTR.x - qTL.x) * srcW, (qTR.y - qTL.y) * srcH) +
        Math.hypot((qBR.x - qBL.x) * srcW, (qBR.y - qBL.y) * srcH)) *
      0.5;
    const innerH =
      (Math.hypot((qBL.x - qTL.x) * srcW, (qBL.y - qTL.y) * srcH) +
        Math.hypot((qBR.x - qTR.x) * srcW, (qBR.y - qTR.y) * srcH)) *
      0.5;
    const ratio = innerH > 1 ? innerW / innerH : 0.74;

    // Select Instax physical margin ratios relative to inner photo size
    let mLeft = 4 / 46;
    let mRight = 4 / 46;
    let mTop = 7 / 62;
    let mBottom = 17 / 62;
    if (ratio > 1.25) {
      // Wide (99x62 inside 108x86)
      mLeft = 4.5 / 99;
      mRight = 4.5 / 99;
    } else if (ratio > 0.88) {
      // Square (62x62 inside 72x86)
      mLeft = 5 / 62;
      mRight = 5 / 62;
    }

    const clamp = (v: number) => Math.max(0.005, Math.min(0.995, v));
    const topVec = { x: qTR.x - qTL.x, y: qTR.y - qTL.y };
    const botVec = { x: qBR.x - qBL.x, y: qBR.y - qBL.y };
    const leftVec = { x: qBL.x - qTL.x, y: qBL.y - qTL.y };
    const rightVec = { x: qBR.x - qTR.x, y: qBR.y - qTR.y };

    quad = [
      {
        x: clamp(qTL.x - topVec.x * mLeft - leftVec.x * mTop),
        y: clamp(qTL.y - topVec.y * mLeft - leftVec.y * mTop),
      },
      {
        x: clamp(qTR.x + topVec.x * mRight - rightVec.x * mTop),
        y: clamp(qTR.y + topVec.y * mRight - rightVec.y * mTop),
      },
      {
        x: clamp(qBR.x + botVec.x * mRight + rightVec.x * mBottom),
        y: clamp(qBR.y + botVec.y * mRight + rightVec.y * mBottom),
      },
      {
        x: clamp(qBL.x - botVec.x * mLeft + leftVec.x * mBottom),
        y: clamp(qBL.y - botVec.y * mLeft + leftVec.y * mBottom),
      },
    ];
  }

  const valid = isValidConvexQuad(quad, 0.06);
  return {
    quad: valid ? quad : getDefaultQuad(),
    confidence: valid ? 0.78 : 0,
    detected: valid,
    debug: `${isWhiteOnWhite ? 'wow-expand' : 'border'}: area=${(areaRatio * 100).toFixed(0)}%`,
  };
}

async function runOnnxWithAutoSize(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): Promise<ort.Tensor> {
  if (!session) throw new Error('No ONNX session');
  try {
    const tensor = preprocessRGBA(rgba, srcW, srcH, inputSize);
    const results = await session.run({ [session.inputNames[0]]: tensor });
    return results[session.outputNames[0]];
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const match = msg.match(/Expected:\s*(\d+)/i);
    if (match) {
      const expected = parseInt(match[1], 10);
      if (expected >= 64 && expected <= 1024 && expected !== inputSize) {
        inputSize = expected;
        const tensor = preprocessRGBA(rgba, srcW, srcH, inputSize);
        const results = await session.run({ [session.inputNames[0]]: tensor });
        return results[session.outputNames[0]];
      }
    }
    throw err;
  }
}

async function handleDetect(msg: DetectMessage) {
  const t0 = performance.now();
  const rgba = new Uint8ClampedArray(msg.rgba);

  let onnxDebug = '';

  if (engineMode === 'onnx' && session) {
    try {
      const output = await runOnnxWithAutoSize(rgba, msg.width, msg.height);
      const decoded = decodeOnnxOutput(output);
      if (decoded.detected) {
        post({
          type: 'detect-result',
          id: msg.id,
          quad: decoded.quad,
          confidence: decoded.confidence,
          detected: true,
          engine: 'onnx',
          inferenceMs: Math.round(performance.now() - t0),
          debug: decoded.debug,
        });
        return;
      }
      onnxDebug = `onnx-miss(${decoded.debug}) → `;
    } catch (err) {
      onnxDebug = `onnx-err(${err instanceof Error ? err.message.slice(0, 40) : 'err'}) → `;
    }
  }

  // Cascade to dedicated Cheki white-border quad detector
  const borderRes = detectChekiBorder(rgba, msg.width, msg.height);
  post({
    type: 'detect-result',
    id: msg.id,
    quad: borderRes.quad,
    confidence: borderRes.confidence,
    detected: borderRes.detected,
    engine: 'fallback',
    inferenceMs: Math.round(performance.now() - t0),
    debug: `${onnxDebug}${borderRes.debug}`,
  });
}

interface CandidateComponent {
  pixels: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  quad: Quad;
}

/**
 * Extracts a sub-rectangle RGBA buffer from a source RGBA buffer.
 */
function cropRGBA(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x0: number,
  y0: number,
  cw: number,
  ch: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const sy = Math.min(srcH - 1, y0 + y);
    const srcOff = (sy * srcW + x0) * 4;
    const dstOff = y * cw * 4;
    out.set(rgba.subarray(srcOff, srcOff + cw * 4), dstOff);
  }
  return out;
}

/**
 * Expands an inner Instax photo quad outward to the outer white card border.
 */
function expandInnerPhotoQuad(quad: Quad, srcW: number, srcH: number): Quad {
  const [qTL, qTR, qBR, qBL] = quad;
  const innerW =
    (Math.hypot((qTR.x - qTL.x) * srcW, (qTR.y - qTL.y) * srcH) +
      Math.hypot((qBR.x - qBL.x) * srcW, (qBR.y - qBL.y) * srcH)) *
    0.5;
  const innerH =
    (Math.hypot((qBL.x - qTL.x) * srcW, (qBL.y - qTL.y) * srcH) +
      Math.hypot((qBR.x - qTR.x) * srcW, (qBR.y - qTR.y) * srcH)) *
    0.5;
  const ratio = innerH > 1 ? innerW / innerH : 0.74;

  let mLeft = 4 / 46;
  let mRight = 4 / 46;
  let mTop = 7 / 62;
  let mBottom = 17 / 62;
  if (ratio > 1.25) {
    mLeft = 4.5 / 99;
    mRight = 4.5 / 99;
  } else if (ratio > 0.88) {
    mLeft = 5 / 62;
    mRight = 5 / 62;
  }

  const clamp = (v: number) => Math.max(0.005, Math.min(0.995, v));
  const topVec = { x: qTR.x - qTL.x, y: qTR.y - qTL.y };
  const botVec = { x: qBR.x - qBL.x, y: qBR.y - qBL.y };
  const leftVec = { x: qBL.x - qTL.x, y: qBL.y - qTL.y };
  const rightVec = { x: qBR.x - qTR.x, y: qBR.y - qTR.y };

  return [
    {
      x: clamp(qTL.x - topVec.x * mLeft - leftVec.x * mTop),
      y: clamp(qTL.y - topVec.y * mLeft - leftVec.y * mTop),
    },
    {
      x: clamp(qTR.x + topVec.x * mRight - rightVec.x * mTop),
      y: clamp(qTR.y + topVec.y * mRight - rightVec.y * mTop),
    },
    {
      x: clamp(qBR.x + botVec.x * mRight + rightVec.x * mBottom),
      y: clamp(qBR.y + botVec.y * mRight + rightVec.y * mBottom),
    },
    {
      x: clamp(qBL.x - botVec.x * mLeft + leftVec.x * mBottom),
      y: clamp(qBL.y - botVec.y * mLeft + leftVec.y * mBottom),
    },
  ];
}

/**
 * Stage 1 of Multi-Cheki detection: finds all distinct Cheki candidate regions (2 to 12 cards).
 */
function findCandidateComponents(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): { candidates: CandidateComponent[]; isWhiteOnWhite: boolean } {
  const scale = Math.min(1, 240 / Math.max(srcW, srcH));
  const w = Math.max(32, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));
  const n = w * h;

  const rBuf = new Uint8Array(n);
  const gBuf = new Uint8Array(n);
  const bBuf = new Uint8Array(n);

  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / w));
      const srcIdx = (sy * srcW + sx) * 4;
      const i = y * w + x;
      rBuf[i] = rgba[srcIdx];
      gBuf[i] = rgba[srcIdx + 1];
      bBuf[i] = rgba[srcIdx + 2];
    }
  }

  // Estimate background from outer 3% ring
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const ring = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < ring || x >= w - ring || y < ring || y >= h - ring) {
        const i = y * w + x;
        bgR += rBuf[i];
        bgG += gBuf[i];
        bgB += bBuf[i];
        bgCount++;
      }
    }
  }
  bgR /= Math.max(1, bgCount);
  bgG /= Math.max(1, bgCount);
  bgB /= Math.max(1, bgCount);
  const bgChroma = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);
  const bgLuma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
  const isWhiteOnWhite = bgLuma > 150 && bgChroma < 35;

  const isBg = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rBuf[i];
    const g = gBuf[i];
    const b = bBuf[i];
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);

    if (isWhiteOnWhite) {
      if (luma > bgLuma - 28 && chroma < 28) isBg[i] = 1;
    } else {
      const isWhitePaper = luma > 175 && chroma < 26 && (bgChroma > 32 || bgLuma < 145);
      if (!isWhitePaper && (dist < 60 || (bgChroma > 35 && chroma > 35))) {
        isBg[i] = 1;
      }
    }
  }

  // Flood-fill background from image perimeter
  const visitedBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const pushIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (isBg[idx] && !visitedBg[idx]) {
      visitedBg[idx] = 1;
      queue[tail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  // Extract all valid card-sized connected components
  const compVisited = new Uint8Array(n);
  const candidates: CandidateComponent[] = [];

  for (let i = 0; i < n; i++) {
    if (visitedBg[i] || compVisited[i]) continue;
    let cHead = 0;
    let cTail = 0;
    queue[cTail++] = i;
    compVisited[i] = 1;
    const pixels: number[] = [];
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    while (cHead < cTail) {
      const cur = queue[cHead++];
      pixels.push(cur);
      const x = cur % w;
      const y = (cur - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? cur - 1 : -1,
        x + 1 < w ? cur + 1 : -1,
        y > 0 ? cur - w : -1,
        y + 1 < h ? cur + w : -1,
      ];
      for (const nb of neighbors) {
        if (nb >= 0 && !visitedBg[nb] && !compVisited[nb]) {
          compVisited[nb] = 1;
          queue[cTail++] = nb;
        }
      }
    }

    const areaRatio = pixels.length / n;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const bboxRatio = bw / Math.max(1, bh);
    const fillRatio = pixels.length / Math.max(1, bw * bh);

    // Accept card-sized compact regions (up to 9+ cards per photo)
    if (
      areaRatio >= 0.025 &&
      areaRatio <= 0.92 &&
      bboxRatio >= 0.32 &&
      bboxRatio <= 2.6 &&
      fillRatio >= 0.42
    ) {
      let tl: Point2D = { x: 1, y: 1 };
      let tr: Point2D = { x: 0, y: 1 };
      let br: Point2D = { x: 0, y: 0 };
      let bl: Point2D = { x: 1, y: 0 };
      let minSum = Infinity;
      let maxSum = -Infinity;
      let minDiff = Infinity;
      let maxDiff = -Infinity;

      for (const idx of pixels) {
        const px = (idx % w) / w;
        const py = ((idx - (idx % w)) / w) / h;
        const sum = px + py;
        const diff = py - px;
        if (sum < minSum) {
          minSum = sum;
          tl = { x: px, y: py };
        }
        if (sum > maxSum) {
          maxSum = sum;
          br = { x: px, y: py };
        }
        if (diff < minDiff) {
          minDiff = diff;
          tr = { x: px, y: py };
        }
        if (diff > maxDiff) {
          maxDiff = diff;
          bl = { x: px, y: py };
        }
      }

      let quad = orderQuadCorners([tl, tr, br, bl]);
      if (isWhiteOnWhite && isValidConvexQuad(quad, 0.015)) {
        quad = expandInnerPhotoQuad(quad, srcW, srcH);
      }

      if (isValidConvexQuad(quad, 0.018)) {
        candidates.push({
          pixels,
          minX: minX / w,
          maxX: maxX / w,
          minY: minY / h,
          maxY: maxY / h,
          cx: (minX + maxX) / (2 * w),
          cy: (minY + maxY) / (2 * h),
          quad,
        });
      }
    }
  }

  // Sort in natural reading order (top-to-bottom rows, left-to-right within row)
  candidates.sort((a, b) => {
    const rowDiff = Math.floor(a.cy * 4) - Math.floor(b.cy * 4);
    if (rowDiff !== 0) return rowDiff;
    return a.cx - b.cx;
  });

  return { candidates: candidates.slice(0, 12), isWhiteOnWhite };
}

/**
 * 2-Stage Multi-Cheki Detector:
 * - If 0 or 1 card found -> runs full single-card DocAligner pipeline
 * - If 2+ cards found -> runs DocAligner ONNX on each cropped card region for exact corners
 */
async function handleDetectMulti(msg: DetectMultiMessage) {
  const t0 = performance.now();
  const rgba = new Uint8ClampedArray(msg.rgba);

  const { candidates, isWhiteOnWhite } = findCandidateComponents(rgba, msg.width, msg.height);

  // Single card (or fallback) -> use full single-card detection pipeline
  if (candidates.length <= 1) {
    let onnxDebug = '';
    if (engineMode === 'onnx' && session) {
      try {
        const output = await runOnnxWithAutoSize(rgba, msg.width, msg.height);
        const decoded = decodeOnnxOutput(output);
        if (decoded.detected) {
          post({
            type: 'detect-multi-result',
            id: msg.id,
            cards: [
              {
                quad: decoded.quad,
                confidence: decoded.confidence,
                detected: true,
                engine: 'onnx',
                debug: decoded.debug,
              },
            ],
            inferenceMs: Math.round(performance.now() - t0),
          });
          return;
        }
        onnxDebug = `onnx-miss(${decoded.debug}) → `;
      } catch (err) {
        onnxDebug = `onnx-err(${err instanceof Error ? err.message.slice(0, 30) : 'err'}) → `;
      }
    }

    const single = detectChekiBorder(rgba, msg.width, msg.height);
    post({
      type: 'detect-multi-result',
      id: msg.id,
      cards: [
        {
          quad: single.quad,
          confidence: single.confidence,
          detected: single.detected,
          engine: 'fallback',
          debug: `${onnxDebug}${single.debug}`,
        },
      ],
      inferenceMs: Math.round(performance.now() - t0),
    });
    return;
  }

  // Multi-card (2+ Chekis in one photo): Stage 2 per-card ONNX refinement
  const cards: DetectedCardResult[] = [];
  for (let idx = 0; idx < candidates.length; idx++) {
    const c = candidates[idx];

    if (!isWhiteOnWhite && engineMode === 'onnx' && session) {
      // Pad candidate bounding box by 18% for clean DocAligner context
      const bw = c.maxX - c.minX;
      const bh = c.maxY - c.minY;
      const padX = bw * 0.18;
      const padY = bh * 0.18;

      const x0 = Math.max(0, Math.floor((c.minX - padX) * msg.width));
      const y0 = Math.max(0, Math.floor((c.minY - padY) * msg.height));
      const x1 = Math.min(msg.width, Math.ceil((c.maxX + padX) * msg.width));
      const y1 = Math.min(msg.height, Math.ceil((c.maxY + padY) * msg.height));
      const cw = Math.max(16, x1 - x0);
      const ch = Math.max(16, y1 - y0);

      try {
        const subRgba = cropRGBA(rgba, msg.width, msg.height, x0, y0, cw, ch);
        const output = await runOnnxWithAutoSize(subRgba, cw, ch);
        const decoded = decodeOnnxOutput(output);
        if (decoded.detected) {
          const mappedQuad = decoded.quad.map((pt) => ({
            x: Math.max(0.005, Math.min(0.995, (x0 + pt.x * cw) / msg.width)),
            y: Math.max(0.005, Math.min(0.995, (y0 + pt.y * ch) / msg.height)),
          })) as Quad;

          cards.push({
            quad: orderQuadCorners(mappedQuad),
            confidence: decoded.confidence,
            detected: true,
            engine: 'onnx',
            debug: `multi#${idx + 1}/${candidates.length} ${decoded.debug}`,
          });
          continue;
        }
      } catch {
        // Fall through to component quad
      }
    }

    cards.push({
      quad: c.quad,
      confidence: 0.78,
      detected: true,
      engine: 'fallback',
      debug: `multi#${idx + 1}/${candidates.length} ${isWhiteOnWhite ? 'wow-expand' : 'border'}`,
    });
  }

  post({
    type: 'detect-multi-result',
    id: msg.id,
    cards,
    inferenceMs: Math.round(performance.now() - t0),
  });
}

function post(msg: WorkerResponse) {
  self.postMessage(msg);
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    void handleInit(msg);
  } else if (msg.type === 'detect') {
    void handleDetect(msg);
  } else if (msg.type === 'detect-multi') {
    void handleDetectMulti(msg);
  }
};
