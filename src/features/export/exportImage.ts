import JSZip from 'jszip';

function formatTimestamp(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Shares one or more images via Web Share API (on iOS Safari this opens
 * the native share sheet with "Save Image" / "Save N Images").
 * Falls back to direct download or ZIP on desktop / unsupported browsers.
 */
export async function saveOrShareImages(
  items: Array<{ blob: Blob; formatId: string; createdAt: number }>
): Promise<'shared' | 'downloaded' | 'zipped'> {
  if (items.length === 0) return 'downloaded';

  const files = items.map((item, idx) => {
    const suffix = items.length > 1 ? `_${String(idx + 1).padStart(2, '0')}` : '';
    const isPng = item.blob.type === 'image/png';
    const ext = isPng ? 'png' : 'jpg';
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const name = `cheki_${item.formatId}_${formatTimestamp(item.createdAt)}${suffix}.${ext}`;
    return new File([item.blob], name, { type: mime });
  });

  // Prefer native Web Share API when supported (best UX on iOS & Android)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files })
  ) {
    try {
      await navigator.share({
        files,
        title: `ChekiScan (${files.length} 張拍立得)`,
      });
      return 'shared';
    } catch (err) {
      // User cancelled share sheet — do not force download
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  // Fallback for desktop or browsers without file-share support
  if (files.length === 1) {
    triggerDownload(files[0], files[0].name);
    return 'downloaded';
  }

  return downloadAsZip(items);
}

export async function downloadAsZip(
  items: Array<{ blob: Blob; formatId: string; createdAt: number }>
): Promise<'zipped'> {
  const zip = new JSZip();
  items.forEach((item, idx) => {
    const name = `cheki_${String(idx + 1).padStart(2, '0')}_${item.formatId}_${formatTimestamp(item.createdAt)}.jpg`;
    zip.file(name, item.blob);
  });
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `cheki_batch_${formatTimestamp(Date.now())}.zip`);
  return 'zipped';
}
