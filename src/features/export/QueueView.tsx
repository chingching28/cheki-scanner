import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Download,
  FolderArchive,
  ImagePlus,
  Share2,
  SlidersHorizontal,
  Trash2,
  Loader2,
} from 'lucide-react';
import { INSTAX_FORMATS } from '../../constants/instaxFormats';
import { ChekiMetaInput, chekiRepository } from '../../db/chekiRepository';
import { renderChekiToBlob } from '../../engine/webglRenderer';
import { useT } from '../../i18n/useI18n';
import { ScannedItem, useScanStore } from '../../store/scanQueueStore';
import { SaveToAlbumModal } from '../gallery/SaveToAlbumModal';
import { BatchProgress, processBatchFiles } from '../import/batchImport';
import { downloadAsZip, saveOrShareImages } from './exportImage';

async function ensureRenderedBlob(
  item: ScannedItem,
  setItemOutput: (id: string, blob: Blob) => void
): Promise<Blob> {
  if (item.outputBlob) return item.outputBlob;
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = item.sourceUrl;
  });
  const blob = await renderChekiToBlob(
    img,
    item.quad,
    item.formatId,
    item.cropMode,
    item.enhance
  );
  setItemOutput(item.id, blob);
  return blob;
}

export const QueueView: React.FC = () => {
  const { t } = useT();
  const items = useScanStore((s) => s.items);
  const setScreen = useScanStore((s) => s.setScreen);
  const selectItem = useScanStore((s) => s.selectItem);
  const setItemOutput = useScanStore((s) => s.setItemOutput);
  const removeItem = useScanStore((s) => s.removeItem);
  const clearQueue = useScanStore((s) => s.clearQueue);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);

  const handleSaveBatchToAlbum = async (
    meta: Omit<ChekiMetaInput, 'formatId' | 'cropMode'>
  ) => {
    for (const item of items) {
      const blob = await ensureRenderedBlob(item, setItemOutput);
      await chekiRepository.save(
        {
          ...meta,
          formatId: item.formatId,
          cropMode: item.cropMode,
        },
        blob
      );
    }
    setShowSaveModal(false);
    clearQueue();
    setScreen('gallery');
  };

  const handleImportMore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setImporting(true);
    setBatchProgress({ currentFile: 1, totalFiles: files.length, foundCards: 0 });
    try {
      await processBatchFiles(files, (p) => setBatchProgress(p));
    } finally {
      setImporting(false);
      setBatchProgress(null);
      e.target.value = '';
    }
  };

  const handleExportAll = async (forceZip = false) => {
    if (items.length === 0) return;
    setExporting(true);
    try {
      const rendered = [];
      for (const item of items) {
        const blob = await ensureRenderedBlob(item, setItemOutput);
        rendered.push({
          blob,
          formatId: item.formatId,
          createdAt: item.createdAt,
        });
      }
      if (forceZip) {
        await downloadAsZip(rendered);
      } else {
        await saveOrShareImages(rendered);
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col bg-slate-950">
      {/* Header */}
      <div className="safe-top flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScreen('camera')}
            className="flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{t.btnScanMore}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="flex items-center gap-1 rounded-full bg-pink-500/20 px-2.5 py-1.5 text-xs font-medium text-pink-200 border border-pink-400/30"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span>{t.batchImportMore}</span>
          </button>
        </div>

        <span className="text-xs font-semibold text-white truncate">
          {t.titleQueue(items.length)}
        </span>

        <button
          type="button"
          onClick={clearQueue}
          className="text-xs font-medium text-rose-400 hover:text-rose-300 shrink-0"
        >
          {t.btnClear}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleImportMore}
          className="hidden"
        />
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="group relative flex flex-col overflow-hidden rounded-2xl bg-slate-900 border border-white/10"
            >
              <button
                type="button"
                onClick={() => selectItem(item.id, 'corners')}
                className="relative aspect-[54/86] w-full overflow-hidden bg-slate-950"
              >
                <img
                  src={item.outputUrl ?? item.sourceUrl}
                  alt="scanned cheki"
                  className="h-full w-full object-contain"
                />
                {!item.outputUrl && (
                  <span className="absolute left-2 top-2 rounded-full bg-amber-500/90 px-2 py-0.5 text-[10px] font-semibold text-slate-950">
                    {t.badgePendingDeskew}
                  </span>
                )}
              </button>

              <div className="flex items-center justify-between px-2.5 py-2">
                <span className="text-[11px] font-medium text-slate-300">
                  {INSTAX_FORMATS[item.formatId].shortLabel} ·{' '}
                  {item.cropMode === 'full' ? t.cropFullShort : t.cropPhotoShort}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => selectItem(item.id, 'corners')}
                    aria-label="重新編輯"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="刪除"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Batch Export & Save-to-Album Footer */}
      <div className="safe-bottom space-y-2 bg-slate-900/95 px-4 pt-3 pb-4 border-t border-white/10">
        <button
          type="button"
          disabled={exporting || items.length === 0}
          onClick={() => setShowSaveModal(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 active:scale-95 transition disabled:opacity-50"
        >
          <BookmarkPlus className="h-4 w-4" />
          <span>{t.btnSaveToAlbum} ({items.length})</span>
        </button>

        <div className="flex items-center gap-2">
          {items.length > 1 && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportAll(true)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-200 active:scale-95 transition disabled:opacity-50"
            >
              <FolderArchive className="h-3.5 w-3.5" />
              <span>ZIP</span>
            </button>
          )}

          <button
            type="button"
            disabled={exporting || items.length === 0}
            onClick={() => void handleExportAll(false)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800 py-2.5 text-xs font-semibold text-slate-100 active:scale-95 transition disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : items.length > 1 ? (
              <Share2 className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {exporting ? t.btnRendering : t.btnSaveAll(items.length)}
            </span>
          </button>
        </div>
        <p className="text-center text-[11px] text-slate-400">
          {t.iosSaveHint}
        </p>
      </div>

      {showSaveModal && (
        <SaveToAlbumModal
          count={items.length}
          onClose={() => setShowSaveModal(false)}
          onConfirm={handleSaveBatchToAlbum}
        />
      )}

      {importing && batchProgress && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-md px-6 text-center">
          <Loader2 className="mb-3 h-9 w-9 animate-spin text-pink-400" />
          <p className="text-sm font-semibold text-white">
            {t.batchScanning(
              batchProgress.currentFile,
              batchProgress.totalFiles,
              batchProgress.foundCards
            )}
          </p>
        </div>
      )}
    </div>
  );
};
