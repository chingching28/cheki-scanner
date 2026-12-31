import type { UpscalerResponse } from './upscaler.worker';

export interface UpscaleProgressInfo {
  stage: 'loading' | 'running';
  done: number;
  total: number;
}

class ChekiUpscalerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    {
      resolve: (res: { width: number; height: number; rgba: Uint8ClampedArray }) => void;
      reject: (err: Error) => void;
      onProgress?: (p: UpscaleProgressInfo) => void;
    }
  >();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./upscaler.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event: MessageEvent<UpscalerResponse>) => {
        const msg = event.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        if (msg.type === 'progress') {
          entry.onProgress?.({ stage: msg.stage, done: msg.done, total: msg.total });
        } else if (msg.type === 'result') {
          this.pending.delete(msg.id);
          if (msg.ok && msg.rgba) {
            entry.resolve({
              width: msg.width,
              height: msg.height,
              rgba: new Uint8ClampedArray(msg.rgba),
            });
          } else {
            entry.reject(new Error(msg.error || 'AI enhance failed'));
          }
        }
      };
    }
    return this.worker;
  }

  /**
   * Runs local 2x AI super-resolution on a Blob (downscales input to max 600px on longest side
   * so 2x output is a crisp ~1200px without exhausting mobile RAM).
   */
  public async upscaleBlob(
    inputBlob: Blob,
    onProgress?: (p: UpscaleProgressInfo) => void,
  ): Promise<Blob> {
    const worker = this.ensureWorker();
    const url = URL.createObjectURL(inputBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });

      // Target ~600px longest side input -> ~1200px crisp 2x AI super-resolved output
      const maxIn = 600;
      const scale = Math.min(1, maxIn / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(32, Math.round(img.naturalWidth * scale));
      const h = Math.max(32, Math.round(img.naturalHeight * scale));

      const inCanvas = document.createElement('canvas');
      inCanvas.width = w;
      inCanvas.height = h;
      const inCtx = inCanvas.getContext('2d', { willReadFrequently: true });
      if (!inCtx) throw new Error('Failed to create 2D context');
      inCtx.drawImage(img, 0, 0, w, h);
      const imgData = inCtx.getImageData(0, 0, w, h);
      const buffer = imgData.data.buffer;

      const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;
      const id = this.nextId++;

      const result = await new Promise<{
        width: number;
        height: number;
        rgba: Uint8ClampedArray;
      }>((resolve, reject) => {
        this.pending.set(id, { resolve, reject, onProgress });
        worker.postMessage(
          {
            type: 'upscale',
            id,
            modelUrl: `${baseUrl}models/upscaler-span2x.onnx`,
            wasmBaseUrl: `${baseUrl}ort/`,
            width: w,
            height: h,
            rgba: buffer,
          },
          [buffer],
        );
      });

      const outCanvas = document.createElement('canvas');
      outCanvas.width = result.width;
      outCanvas.height = result.height;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) throw new Error('Failed to create output 2D context');
      const clamped = new Uint8ClampedArray(result.rgba.length);
      clamped.set(result.rgba);
      outCtx.putImageData(new ImageData(clamped, result.width, result.height), 0, 0);

      return await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error('Failed to encode AI enhanced image'));
          },
          'image/jpeg',
          0.95,
        );
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export const upscalerClient = new ChekiUpscalerClient();
