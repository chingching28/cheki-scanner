import { isLandscapeCard, suggestInstaxFormat } from '../../constants/instaxFormats';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import { estimateQuadAspectRatio, getDefaultQuad } from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, renderChekiToBlob } from '../../engine/webglRenderer';
import { useScanStore } from '../../store/scanQueueStore';
import { detectorClient } from '../../workers/detectorClient';

export interface BatchProgress {
  currentFile: number;
  totalFiles: number;
  foundCards: number;
}

/**
 * Processes 1 or multiple image files (1 Cheki per photo).
 * - Single photo -> opens `corners` for immediate 4-corner review.
 * - Multiple photos -> detects & auto-renders all Chekis into `queue` so the user
 *   can tap any card to fine-tune its corners or export all at once.
 */
export async function processBatchFiles(
  files: File[],
  onProgress?: (p: BatchProgress) => void
): Promise<{ totalCards: number; isBatch: boolean }> {
  const { addItem, setItemOutput, setScreen } = useScanStore.getState();
  let foundCards = 0;
  let firstId: string | null = null;
  const createdEntries: Array<{
    id: string;
    img: HTMLImageElement;
    quad: ReturnType<typeof getDefaultQuad>;
    formatId: ReturnType<typeof suggestInstaxFormat>;
    enhance: typeof DEFAULT_ENHANCE_PARAMS;
  }> = [];

  for (let i = 0; i < files.length; i++) {
    onProgress?.({ currentFile: i + 1, totalFiles: files.length, foundCards });

    const file = files[i];
    const sourceUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = sourceUrl;
    });

    const res = await detectorClient.detectFromSource(img, 320);
    const quad = res.detected ? res.quad : getDefaultQuad();
    const ratio = estimateQuadAspectRatio(quad, img.naturalWidth, img.naturalHeight);
    const formatId = suggestInstaxFormat(ratio);
    const landscape = isLandscapeCard(ratio, formatId);
    const wbGains = computeWhiteBorderAWB(img, quad, formatId);
    const enhance = {
      ...DEFAULT_ENHANCE_PARAMS,
      wbGains,
      landscape,
      rotation: 0 as const,
    };

    const id = addItem(
      {
        sourceUrl,
        sourceBlob: file,
        sourceWidth: img.naturalWidth,
        sourceHeight: img.naturalHeight,
        quad,
        formatId,
        cropMode: 'full',
        detectDebug: `${res.engine} ${res.inferenceMs}ms | ${res.debug ?? ''}`,
        enhance,
      },
      firstId === null
    );

    if (!firstId) firstId = id;
    foundCards++;
    createdEntries.push({ id, img, quad, formatId, enhance });
    onProgress?.({ currentFile: i + 1, totalFiles: files.length, foundCards });
  }

  const isBatch = files.length > 1;

  if (isBatch) {
    for (const entry of createdEntries) {
      try {
        const blob = await renderChekiToBlob(
          entry.img,
          entry.quad,
          entry.formatId,
          'full',
          entry.enhance
        );
        setItemOutput(entry.id, blob);
      } catch {
        // Keep item in queue so user can tap it to adjust corners manually
      }
    }
    setScreen('queue');
  } else if (firstId) {
    setScreen('corners');
  }

  return { totalCards: foundCards, isBatch };
}
