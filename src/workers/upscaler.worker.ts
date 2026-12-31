/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';

export interface UpscaleRequest {
  type: 'upscale';
  id: number;
  modelUrl: string;
  wasmBaseUrl: string;
  width: number;
  height: number;
  rgba: ArrayBuffer;
}

export interface UpscaleProgress {
  type: 'progress';
  id: number;
  stage: 'loading' | 'running';
  done: number;
  total: number;
}

export interface UpscaleResult {
  type: 'result';
  id: number;
  ok: boolean;
  width: number;
  height: number;
  rgba?: ArrayBuffer;
  error?: string;
}

export type UpscalerResponse = UpscaleProgress | UpscaleResult;

let session: ort.InferenceSession | null = null;
let loadingPromise: Promise<ort.InferenceSession> | null = null;

async function ensureSession(
  modelUrl: string,
  wasmBaseUrl: string,
): Promise<ort.InferenceSession> {
  if (session) return session;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    ort.env.wasm.wasmPaths = wasmBaseUrl;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;

    const resp = await fetch(modelUrl);
    if (!resp.ok) {
      throw new Error(`Model HTTP ${resp.status}`);
    }
    const buf = await resp.arrayBuffer();
    const s = await ort.InferenceSession.create(buf, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    session = s;
    return s;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

function post(msg: UpscalerResponse, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, transfer);
  } else {
    self.postMessage(msg);
  }
}

/**
 * Extracts a padded tile [1, 3, tileH, tileW] NCHW Float32 in [0..1] RGB with edge clamping.
 */
function extractTileNCHW(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x0: number,
  y0: number,
  tileW: number,
  tileH: number,
): Float32Array {
  const plane = tileW * tileH;
  const out = new Float32Array(3 * plane);
  for (let ty = 0; ty < tileH; ty++) {
    const sy = Math.max(0, Math.min(srcH - 1, y0 + ty));
    const rowOff = sy * srcW;
    const dstRow = ty * tileW;
    for (let tx = 0; tx < tileW; tx++) {
      const sx = Math.max(0, Math.min(srcW - 1, x0 + tx));
      const srcIdx = (rowOff + sx) * 4;
      const idx = dstRow + tx;
      out[idx] = rgba[srcIdx] / 255;
      out[plane + idx] = rgba[srcIdx + 1] / 255;
      out[2 * plane + idx] = rgba[srcIdx + 2] / 255;
    }
  }
  return out;
}

async function handleUpscale(req: UpscaleRequest) {
  try {
    post({ type: 'progress', id: req.id, stage: 'loading', done: 0, total: 1 });
    const s = await ensureSession(req.modelUrl, req.wasmBaseUrl);

    const srcRgba = new Uint8ClampedArray(req.rgba);
    const srcW = req.width;
    const srcH = req.height;
    const scale = 2;
    const outW = srcW * scale;
    const outH = srcH * scale;
    const outRgba = new Uint8ClampedArray(outW * outH * 4);

    // Tiled 2x inference (160px interior + 16px overlap pad -> zero tile seams & low mobile RAM)
    const coreTile = 160;
    const pad = 16;
    const cols = Math.ceil(srcW / coreTile);
    const rows = Math.ceil(srcH / coreTile);
    const totalTiles = cols * rows;
    let doneTiles = 0;

    const inputName = s.inputNames[0];
    const outputName = s.outputNames[0];

    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        const coreX = cx * coreTile;
        const coreY = ry * coreTile;
        const coreW = Math.min(coreTile, srcW - coreX);
        const coreH = Math.min(coreTile, srcH - coreY);

        const x0 = coreX - pad;
        const y0 = coreY - pad;
        const tileW = coreW + pad * 2;
        const tileH = coreH + pad * 2;

        const inputData = extractTileNCHW(srcRgba, srcW, srcH, x0, y0, tileW, tileH);
        const tensor = new ort.Tensor('float32', inputData, [1, 3, tileH, tileW]);
        const outputs = await s.run({ [inputName]: tensor });
        const outTensor = outputs[outputName];
        const outData = outTensor.data as Float32Array;

        const outTileW = tileW * scale;
        const outTileH = tileH * scale;
        const plane = outTileW * outTileH;

        const padOut = pad * scale;
        const dstCoreX = coreX * scale;
        const dstCoreY = coreY * scale;
        const dstCoreW = coreW * scale;
        const dstCoreH = coreH * scale;

        for (let ty = 0; ty < dstCoreH; ty++) {
          const srcTy = padOut + ty;
          const dstY = dstCoreY + ty;
          const srcRowOff = srcTy * outTileW;
          const dstRowOff = dstY * outW;
          for (let tx = 0; tx < dstCoreW; tx++) {
            const srcTx = padOut + tx;
            const sIdx = srcRowOff + srcTx;
            const dIdx = (dstRowOff + dstCoreX + tx) * 4;
            outRgba[dIdx] = Math.max(0, Math.min(255, Math.round(outData[sIdx] * 255)));
            outRgba[dIdx + 1] = Math.max(
              0,
              Math.min(255, Math.round(outData[plane + sIdx] * 255)),
            );
            outRgba[dIdx + 2] = Math.max(
              0,
              Math.min(255, Math.round(outData[2 * plane + sIdx] * 255)),
            );
            outRgba[dIdx + 3] = 255;
          }
        }

        doneTiles++;
        post({
          type: 'progress',
          id: req.id,
          stage: 'running',
          done: doneTiles,
          total: totalTiles,
        });
      }
    }

    const buf = outRgba.buffer;
    post({ type: 'result', id: req.id, ok: true, width: outW, height: outH, rgba: buf }, [buf]);
  } catch (err) {
    post({
      type: 'result',
      id: req.id,
      ok: false,
      width: 0,
      height: 0,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = (event: MessageEvent<UpscaleRequest>) => {
  if (event.data.type === 'upscale') {
    void handleUpscale(event.data);
  }
};
