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

export type WorkerRequest = InitMessage | DetectMessage;

export interface InitResponse {
  type: 'init-result';
  ready: boolean;
  engine: DetectorEngineMode;
  message?: string;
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

export type WorkerResponse = InitResponse | DetectResponse;

let session: ort.InferenceSession | null = null;
let engineMode: DetectorEngineMode = 'fallback';
let inputSize = 256;

async function handleInit(msg: InitMessage) {
  try {
    // Configure local WASM assets for 100% offline execution
    ort.env.wasm.wasmPaths = msg.wasmBaseUrl;
    ort.env.wasm.numThreads = 1; // Safe without COOP/COEP headers on static hosts

    // Verify ONNX model exists locally
    const res = await fetch(msg.modelUrl);
    if (!res.ok) {
      engineMode = 'fallback';
      post({
        type: 'init-result',
        ready: true,
        engine: 'fallback',
        message: `模型下載狀態 HTTP ${res.status}，已切換內建偵測`,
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
        message: '模型檔案無效（過小），已切換內建偵測',
      });
      return;
    }

    session = await ort.InferenceSession.create(modelBuf, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    // Probe input size with a tiny dummy check or inspect metadata if present
    inputSize = 256;
    engineMode = 'onnx';

    post({
      type: 'init-result',
      ready: true,
      engine: 'onnx',
      message: `ONNX AI 就緒 (${session.inputNames.join(',')} → ${session.outputNames.join(',')})`,
    });
  } catch (err) {
    session = null;
    engineMode = 'fallback';
    post({
      type: 'init-result',
      ready: true,
      engine: 'fallback',
      message: `ONNX 載入失敗：${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

/**
 * Resizes RGBA buffer to [1, 3, size, size] NCHW Float32 tensor in BGR order (DocAligner / OpenCV convention),
 * normalized to [0, 1].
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
      // DocAligner (Capybara/OpenCV) expects BGR channel order in [0, 1]
      data[dstIdx] = rgba[srcIdx + 2] / 255.0; // B
      data[plane + dstIdx] = rgba[srcIdx + 1] / 255.0; // G
      data[2 * plane + dstIdx] = rgba[srcIdx] / 255.0; // R
    }
  }

  return new ort.Tensor('float32', data, [1, 3, targetSize, targetSize]);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Decodes DocAligner output tensor.
 * Supports:
 *  - Heatmap output: [1, 4, H, W] (both probability [0..1] and raw logits)
 *  - Direct point regression output: [1, 8] or [1, 4, 2]
 */
function decodeOnnxOutput(
  tensor: ort.Tensor
): { quad: Quad; confidence: number; detected: boolean; debug: string } {
  const dims = tensor.dims;
  const raw = tensor.data as Float32Array;

  // Case 1: Heatmap [1, 4, hmH, hmW]
  if (dims.length === 4 && dims[1] >= 4) {
    const hmH = dims[2];
    const hmW = dims[3];
    const stride = hmH * hmW;

    // Check if values look like raw logits (outside [-0.1, 1.1])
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

      // 5x5 weighted centroid refinement around peak (mirrors DocAligner contour centroid)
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

    const ordered = orderQuadCorners(pts);
    const minPeak = Math.min(...peakConfs);
    const avgPeak = peakConfs.reduce((a, b) => a + b, 0) / 4;
    const valid = avgPeak > 0.12 && minPeak > 0.05 && isValidConvexQuad(ordered, 0.02);

    return {
      quad: valid ? ordered : getDefaultQuad(),
      confidence: avgPeak,
      detected: valid,
      debug: `hm[${dims.join('x')}] conf=${avgPeak.toFixed(2)} min=${minPeak.toFixed(2)}`,
    };
  }

  // Case 2: Direct coordinate regression [1, 8] or [1, 4, 2]
  if (raw.length >= 8) {
    const pts: Point2D[] = [];
    // Detect if coordinates are in pixel space (> 1.5) vs normalized [0..1]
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
    const valid = isValidConvexQuad(ordered, 0.02);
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
    debug: `unknown shape [${dims.join('x')}]`,
  };
}

/**
 * Fallback bright-border quad detector when ONNX model is unavailable.
 */
function detectFallback(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): { quad: Quad; confidence: number; detected: boolean; debug: string } {
  const scale = Math.min(1, 160 / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / h));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / w));
      const idx = (sy * srcW + sx) * 4;
      gray[y * w + x] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    }
  }

  const edgePts: Point2D[] = [];
  let maxGrad = 0;
  const grads = new Float32Array(w * h);

  // Focus away from extreme 4% image borders to avoid frame edge noise
  const marginX = Math.max(3, Math.round(w * 0.04));
  const marginY = Math.max(3, Math.round(h * 0.04));

  for (let y = marginY; y < h - marginY; y++) {
    for (let x = marginX; x < w - marginX; x++) {
      const gx =
        -gray[(y - 1) * w + (x - 1)] +
        gray[(y - 1) * w + (x + 1)] -
        2 * gray[y * w + (x - 1)] +
        2 * gray[y * w + (x + 1)] -
        gray[(y + 1) * w + (x - 1)] +
        gray[(y + 1) * w + (x + 1)];
      const gy =
        -gray[(y - 1) * w + (x - 1)] -
        2 * gray[(y - 1) * w + x] -
        gray[(y - 1) * w + (x + 1)] +
        gray[(y + 1) * w + (x - 1)] +
        2 * gray[(y + 1) * w + x] +
        gray[(y + 1) * w + (x + 1)];
      const mag = Math.hypot(gx, gy);
      grads[y * w + x] = mag;
      if (mag > maxGrad) maxGrad = mag;
    }
  }

  const threshold = Math.max(60, maxGrad * 0.32);
  for (let y = marginY; y < h - marginY; y++) {
    for (let x = marginX; x < w - marginX; x++) {
      if (grads[y * w + x] >= threshold) {
        edgePts.push({ x: x / w, y: y / h });
      }
    }
  }

  if (edgePts.length < 30) {
    return { quad: getDefaultQuad(), confidence: 0, detected: false, debug: 'fallback: low edges' };
  }

  let tl = edgePts[0];
  let tr = edgePts[0];
  let br = edgePts[0];
  let bl = edgePts[0];

  for (const p of edgePts) {
    if (p.x + p.y < tl.x + tl.y) tl = p;
    if (p.y - p.x < tr.y - tr.x) tr = p;
    if (p.x + p.y > br.x + br.y) br = p;
    if (p.y - p.x > bl.y - bl.x) bl = p;
  }

  const quad = orderQuadCorners([tl, tr, br, bl]);
  const valid = isValidConvexQuad(quad, 0.06);
  return {
    quad: valid ? quad : getDefaultQuad(),
    confidence: valid ? 0.65 : 0,
    detected: valid,
    debug: `fallback: edges=${edgePts.length}`,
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
    // Auto-adapt if model expects a different square size (e.g. 512 or 128)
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

  try {
    if (engineMode === 'onnx' && session) {
      const output = await runOnnxWithAutoSize(rgba, msg.width, msg.height);
      const decoded = decodeOnnxOutput(output);
      post({
        type: 'detect-result',
        id: msg.id,
        quad: decoded.quad,
        confidence: decoded.confidence,
        detected: decoded.detected,
        engine: 'onnx',
        inferenceMs: Math.round(performance.now() - t0),
        debug: decoded.debug,
      });
      return;
    }

    const fallback = detectFallback(rgba, msg.width, msg.height);
    post({
      type: 'detect-result',
      id: msg.id,
      quad: fallback.quad,
      confidence: fallback.confidence,
      detected: fallback.detected,
      engine: 'fallback',
      inferenceMs: Math.round(performance.now() - t0),
      debug: fallback.debug,
    });
  } catch (err) {
    post({
      type: 'detect-result',
      id: msg.id,
      quad: getDefaultQuad(),
      confidence: 0,
      detected: false,
      engine: engineMode,
      inferenceMs: Math.round(performance.now() - t0),
      debug: `err: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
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
  }
};
