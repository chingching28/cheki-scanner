import { Quad } from '../engine/homography';
import type {
  DetectMultiResponse,
  DetectResponse,
  DetectedCardResult,
  DetectorEngineMode,
  InitResponse,
  WorkerResponse,
} from './detector.worker';

export interface DetectionResult {
  quad: Quad;
  confidence: number;
  detected: boolean;
  engine: DetectorEngineMode;
  inferenceMs: number;
  debug?: string;
}

export interface MultiDetectionResult {
  cards: DetectedCardResult[];
  inferenceMs: number;
}

class ChekiDetectorClient {
  private worker: Worker | null = null;
  private initPromise: Promise<InitResponse> | null = null;
  private nextId = 1;
  private pending = new Map<number, (res: DetectResponse) => void>();
  private pendingMulti = new Map<number, (res: DetectMultiResponse) => void>();
  private scratchCanvas: HTMLCanvasElement | null = null;

  public engine: DetectorEngineMode = 'fallback';
  public statusMessage = '正在初始化 AI 引擎...';

  public init(): Promise<InitResponse> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<InitResponse>((resolve) => {
      const worker = new Worker(new URL('./detector.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker = worker;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'init-result') {
          this.engine = msg.engine;
          this.statusMessage = msg.message || '';
          resolve(msg);
        } else if (msg.type === 'detect-result') {
          const cb = this.pending.get(msg.id);
          if (cb) {
            this.pending.delete(msg.id);
            cb(msg);
          }
        } else if (msg.type === 'detect-multi-result') {
          const cb = this.pendingMulti.get(msg.id);
          if (cb) {
            this.pendingMulti.delete(msg.id);
            cb(msg);
          }
        }
      };

      const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;
      worker.postMessage({
        type: 'init',
        modelUrl: `${baseUrl}models/docaligner.onnx`,
        wasmBaseUrl: `${baseUrl}ort/`,
      });
    });

    return this.initPromise;
  }

  /**
   * Runs corner detection on a video frame, image element, canvas, or ImageBitmap.
   * Downscales to maxDim=320px before transferring RGBA buffer to the worker.
   */
  public async detectFromSource(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | ImageBitmap,
    maxDim = 320,
    digitalZoom = 1
  ): Promise<DetectionResult> {
    await this.init();
    if (!this.worker) {
      throw new Error('Detector worker not initialized');
    }

    const srcW =
      source instanceof HTMLVideoElement
        ? source.videoWidth
        : source instanceof HTMLImageElement
          ? source.naturalWidth
          : source.width;
    const srcH =
      source instanceof HTMLVideoElement
        ? source.videoHeight
        : source instanceof HTMLImageElement
          ? source.naturalHeight
          : source.height;

    const z = Math.max(1, digitalZoom);
    const cropW = srcW / z;
    const cropH = srcH / z;
    const sx = (srcW - cropW) * 0.5;
    const sy = (srcH - cropH) * 0.5;

    const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
    const w = Math.max(16, Math.round(cropW * scale));
    const h = Math.max(16, Math.round(cropH * scale));

    if (!this.scratchCanvas) {
      this.scratchCanvas = document.createElement('canvas');
    }
    this.scratchCanvas.width = w;
    this.scratchCanvas.height = h;
    const ctx = this.scratchCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Failed to get 2D context');

    ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const buffer = imgData.data.buffer;

    const id = this.nextId++;
    return new Promise<DetectionResult>((resolve) => {
      this.pending.set(id, (res) => {
        resolve({
          quad: res.quad,
          confidence: res.confidence,
          detected: res.detected,
          engine: res.engine,
          inferenceMs: res.inferenceMs,
          debug: res.debug,
        });
      });

      this.worker!.postMessage(
        {
          type: 'detect',
          id,
          width: w,
          height: h,
          rgba: buffer,
        },
        [buffer]
      );
    });
  }

  /**
   * Detects 1 or multiple Chekis in a single photo using the 2-stage multi-card pipeline.
   */
  public async detectAllFromSource(
    source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
    maxDim = 640
  ): Promise<MultiDetectionResult> {
    await this.init();
    if (!this.worker) {
      throw new Error('Detector worker not initialized');
    }

    const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(32, Math.round(srcW * scale));
    const h = Math.max(32, Math.round(srcH * scale));

    if (!this.scratchCanvas) {
      this.scratchCanvas = document.createElement('canvas');
    }
    this.scratchCanvas.width = w;
    this.scratchCanvas.height = h;
    const ctx = this.scratchCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Failed to get 2D context');

    ctx.drawImage(source, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const buffer = imgData.data.buffer;

    const id = this.nextId++;
    return new Promise<MultiDetectionResult>((resolve) => {
      this.pendingMulti.set(id, (res) => {
        resolve({
          cards: res.cards,
          inferenceMs: res.inferenceMs,
        });
      });

      this.worker!.postMessage(
        {
          type: 'detect-multi',
          id,
          width: w,
          height: h,
          rgba: buffer,
        },
        [buffer]
      );
    });
  }
}

export const detectorClient = new ChekiDetectorClient();
