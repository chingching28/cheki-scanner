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

    // Check if the ONNX model exists locally before creating a session
    const head = await fetch(msg.modelUrl, { method: 'HEAD' });
    if (!head.ok) {
      engineMode = 'fallback';
      post({
        type: 'init-result',
        ready: true,
        engine: 'fallback',
        message: '未偵測到 docaligner.onnx，已自動啟用內建輕量邊緣偵測引擎（執行 npm run download-model 可啟用 AI 模型）',
      });
      return;
    }

    session = await ort.InferenceSession.create(msg.modelUrl, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    // Try reading input spatial size from metadata if available, default 256
    inputSize = 256;
    engineMode = 'onnx';

    post({
      type: 'init-result',
      ready: true,
      engine: 'onnx',
      message: 'DocAligner ONNX AI 模型已就緒（可離線運作）',
    });
  } catch (err) {
    session = null;
    engineMode = 'fallback';
    post({
      type: 'init-result',
      ready: true,
      engine: 'fallback',
      message: `AI 模型載入失敗，已切換至內建邊緣偵測：${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

/**
 * Resizes RGBA buffer to [1, 3, size, size] NCHW Float32 tensor normalized to [0, 1].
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
      data[dstIdx] = rgba[srcIdx] / 255.0;
      data[plane + dstIdx] = rgba[srcIdx + 1] / 255.0;
      data[2 * plane + dstIdx] = rgba[srcIdx + 2] / 255.0;
    }
  }

  return new ort.Tensor('float32', data, [1, 3, targetSize, targetSize]);
}

/**
 * Decodes DocAligner output tensor.
 * Supports both:
 *  - Heatmap output: [1, 4, H, W] (4 corner heatmaps with sub-pixel peak refinement)
 *  - Direct point regression output: [1, 8] (normalized x0,y0..x3,y3)
 */
function decodeOnnxOutput(tensor: ort.Tensor): { quad: Quad; confidence: number; detected: boolean } {
  const dims = tensor.dims;
  const raw = tensor.data as Float32Array;

  // Case 1: Heatmap [1, 4, hmH, hmW]
  if (dims.length === 4 && dims[1] >= 4) {
    const hmH = dims[2];
    const hmW = dims[3];
    const stride = hmH * hmW;
    const pts: Point2D[] = [];
    let confSum = 0;

    for (let c = 0; c < 4; c++) {
      const offset = c * stride;
      let maxVal = -Infinity;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < hmH; y++) {
        const rowOff = offset + y * hmW;
        for (let x = 0; x < hmW; x++) {
          const v = raw[rowOff + x];
          if (v > maxVal) {
            maxVal = v;
            maxX = x;
            maxY = y;
          }
        }
      }

      // Sub-pixel 3x3 weighted centroid refinement around peak
      let sumW = 0;
      let sumX = 0;
      let sumY = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = maxY + dy;
        if (ny < 0 || ny >= hmH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = maxX + dx;
          if (nx < 0 || nx >= hmW) continue;
          const w = Math.max(0, raw[offset + ny * hmW + nx]);
          sumW += w;
          sumX += nx * w;
          sumY += ny * w;
        }
      }

      const fx = sumW > 1e-6 ? sumX / sumW : maxX;
      const fy = sumW > 1e-6 ? sumY / sumW : maxY;

      pts.push({
        x: Math.max(0, Math.min(1, (fx + 0.5) / hmW)),
        y: Math.max(0, Math.min(1, (fy + 0.5) / hmH)),
      });
      confSum += Math.max(0, Math.min(1, maxVal));
    }

    const ordered = orderQuadCorners(pts);
    const confidence = confSum / 4;
    const valid = confidence > 0.25 && isValidConvexQuad(ordered, 0.04);
    return {
      quad: valid ? ordered : getDefaultQuad(),
      confidence,
      detected: valid,
    };
  }

  // Case 2: Direct 8-value coordinate regression [1, 8] or [8]
  if (raw.length >= 8) {
    const pts: Point2D[] = [];
    for (let i = 0; i < 4; i++) {
      pts.push({
        x: Math.max(0, Math.min(1, raw[i * 2])),
        y: Math.max(0, Math.min(1, raw[i * 2 + 1])),
      });
    }
    const ordered = orderQuadCorners(pts);
    const valid = isValidConvexQuad(ordered, 0.04);
    return {
      quad: valid ? ordered : getDefaultQuad(),
      confidence: valid ? 0.85 : 0,
      detected: valid,
    };
  }

  return { quad: getDefaultQuad(), confidence: 0, detected: false };
}

/**
 * Lightweight pure-TS edge + bright-card quadrilateral detector used as fallback
 * when docaligner.onnx is not bundled yet.
 */
function detectFallback(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): { quad: Quad; confidence: number; detected: boolean } {
  // Downsample to max 160px for fast gradient + border scan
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

  // Compute Sobel gradient magnitude
  const edgePts: Point2D[] = [];
  let maxGrad = 0;
  const grads = new Float32Array(w * h);

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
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

  const threshold = Math.max(55, maxGrad * 0.28);
  for (let y = 3; y < h - 3; y++) {
    for (let x = 3; x < w - 3; x++) {
      if (grads[y * w + x] >= threshold) {
        edgePts.push({ x: x / w, y: y / h });
      }
    }
  }

  if (edgePts.length < 40) {
    return { quad: getDefaultQuad(), confidence: 0, detected: false };
  }

  // Estimate extremal 4 corners (min x+y, min y-x, max x+y, max y-x)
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
  const valid = isValidConvexQuad(quad, 0.08);
  return {
    quad: valid ? quad : getDefaultQuad(),
    confidence: valid ? 0.65 : 0,
    detected: valid,
  };
}

async function handleDetect(msg: DetectMessage) {
  const t0 = performance.now();
  const rgba = new Uint8ClampedArray(msg.rgba);

  try {
    if (engineMode === 'onnx' && session) {
      const tensor = preprocessRGBA(rgba, msg.width, msg.height, inputSize);
      const feeds: Record<string, ort.Tensor> = {
        [session.inputNames[0]]: tensor,
      };
      const results = await session.run(feeds);
      const firstOutput = results[session.outputNames[0]];
      const decoded = decodeOnnxOutput(firstOutput);
      post({
        type: 'detect-result',
        id: msg.id,
        quad: decoded.quad,
        confidence: decoded.confidence,
        detected: decoded.detected,
        engine: 'onnx',
        inferenceMs: Math.round(performance.now() - t0),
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
    });
  } catch {
    post({
      type: 'detect-result',
      id: msg.id,
      quad: getDefaultQuad(),
      confidence: 0,
      detected: false,
      engine: engineMode,
      inferenceMs: Math.round(performance.now() - t0),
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
