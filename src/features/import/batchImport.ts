import { suggestInstaxFormat } from '../../constants/instaxFormats';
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
 * Processes 1 or multiple image files, automatically detecting 1 or multiple Chekis
 * per image.
 * - If total result is 1 single Cheki from 1 photo -> navigates to `corners` for quick review.
 * - If multiple photos or multiple Chekis in 1 photo -> auto-renders all straightened Chekis
 *   and opens `queue` so the user can inspect/tweak any card or export all at once!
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

    const multiRes = await detectorClient.detectAllFromSource(img, 640);
    const cards =
      multiRes.cards.length > 0
        ? multiRes.cards
        : [
            {
              quad: getDefaultQuad(),
              confidence: 0,
              detected: false,
              engine: 'fallback' as const,
              debug: 'default',
            },
          ];

    for (const card of cards) {
      const quad = card.detected ? card.quad : getDefaultQuad();
      const ratio = estimateQuadAspectRatio(quad, img.naturalWidth, img.naturalHeight);
      const formatId = suggestInstaxFormat(ratio);
      const wbGains = computeWhiteBorderAWB(img, quad, formatId);
      const enhance = {
        ...DEFAULT_ENHANCE_PARAMS,
        wbGains,
      };

      const id = addItem(
        {
          sourceUrl,
          sourceWidth: img.naturalWidth,
          sourceHeight: img.naturalHeight,
          quad,
          formatId,
          cropMode: 'full',
          detectDebug: `${card.engine} ${multiRes.inferenceMs}ms | ${card.debug ?? ''}`,
          enhance,
        },
        firstId === null
      );

      if (!firstId) firstId = id;
      foundCards++;
      createdEntries.push({ id, img, quad, formatId, enhance });
      onProgress?.({ currentFile: i + 1, totalFiles: files.length, foundCards });
    }
  }

  const isBatch = files.length > 1 || foundCards > 1;

  if (isBatch) {
    // Auto-render all straightened Chekis in batch mode so the queue shows crisp results right away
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
        // Keep unrendered item in queue so user can manually adjust corners
      }
    }
    setScreen('queue');
  } else if (firstId) {
    setScreen('corners');
  }

  return { totalCards: foundCards, isBatch };
}
