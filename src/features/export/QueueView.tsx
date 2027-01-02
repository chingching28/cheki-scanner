import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  Check,
  ChevronLeft,
  Download,
  FolderArchive,
  ImagePlus,
  Loader2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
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
  const { t, pick } = useT();
  const items = useScanStore((s) => s.items);
  const setScreen = useScanStore((s) => s.setScreen);
  const selectItem = useScanStore((s) => s.selectItem);
  const setItemOutput = useScanStore((s) => s.setItemOutput);
  const removeItem = useScanStore((s) => s.removeItem);
  const clearQueue = useScanStore((s) => s.clearQueue);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saveTargetIds, setSaveTargetIds] = useState<string[] | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [resultBanner, setResultBanner] = useState<string | null>(null);

  useEffect(() => {
    void chekiRepository.listAllPending().then((list) => setPendingCount(list.length));
  }, [items.length]);

  // Prune any selectedIds that were removed from queue
  useEffect(() => {
    const valid = new Set(items.map((it) => it.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [items]);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const allSelected = items.length > 0 && selectedIds.length === items.length;
  const activeSaveIds =
    selectedIds.length > 0 ? selectedIds : items.map((it) => it.id);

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

  const handleSaveBatchToAlbum = async (
    meta: Omit<ChekiMetaInput, 'formatId' | 'cropMode'>,
    options?: { pairPendingIds: string[] },
  ) => {
    const targetIdList = saveTargetIds ?? items.map((it) => it.id);
    const targetIdSet = new Set(targetIdList);
    const targetItems = items.filter((it) => targetIdSet.has(it.id));
    if (targetItems.length === 0) {
      setSaveTargetIds(null);
      return;
    }

    const pairIds = options?.pairPendingIds ?? [];
    let filled = 0;
    let added = 0;

    for (let i = 0; i < targetItems.length; i++) {
      const item = targetItems[i];
      const blob = await ensureRenderedBlob(item, setItemOutput);
      const targetPendingId = pairIds[i];

      if (targetPendingId) {
        await chekiRepository.fillPendingPhoto(targetPendingId, blob, {
          ...meta,
          formatId: item.formatId,
          cropMode: item.cropMode,
        });
        filled++;
      } else {
        await chekiRepository.save(
          {
            ...meta,
            formatId: item.formatId,
            cropMode: item.cropMode,
          },
          blob,
        );
        added++;
      }
    }

    const remainingCount = items.length - targetItems.length;
    setSaveTargetIds(null);
    setSelectedIds((prev) => prev.filter((id) => !targetIdSet.has(id)));

    if (remainingCount <= 0) {
      clearQueue();
      if (filled > 0) {
        setResultBanner(
          added > 0
            ? pick(
                `已補相 ${filled} 張，新增 ${added} 張 ♡`,
                `写真追加 ${filled} 枚、新規 ${added} 枚 ♡`,
                `Filled ${filled}, added ${added} ♡`,
              )
            : pick(`已補相 ${filled} 張 ♡`, `写真追加 ${filled} 枚 ♡`, `Filled ${filled} ♡`),
        );
        window.setTimeout(() => {
          setResultBanner(null);
          setScreen('gallery');
        }, 1200);
      } else {
        setScreen('gallery');
      }
    } else {
      // Partial save: remove only the saved items and stay in Queue so user can classify the rest!
      for (const it of targetItems) {
        removeItem(it.id);
      }
      setScreen('queue');
      setResultBanner(
        filled > 0
          ? pick(
              `已補相 ${filled} 張${added > 0 ? `、新增 ${added} 張` : ''}（仲餘 ${remainingCount} 張待入冊）♡`,
              `写真追加 ${filled} 枚${added > 0 ? `・新規 ${added} 枚` : ''}（残り ${remainingCount} 枚）♡`,
              `Filled ${filled}${added > 0 ? `, added ${added}` : ''} (${remainingCount} left) ♡`,
            )
          : pick(
              `已儲存 ${added} 張到收藏（仲餘 ${remainingCount} 張待入冊）♡`,
              `${added} 枚を保存しました（残り ${remainingCount} 枚）♡`,
              `Saved ${added} to Collection (${remainingCount} left) ♡`,
            ),
      );
      window.setTimeout(() => setResultBanner(null), 2600);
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
    <div className="relative flex h-full w-full flex-col">
      {/* Scrollable Body */}
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-2">
        <div className="mx-auto max-w-md space-y-3.5">
          {resultBanner && (
            <div className="note-box mint text-center text-xs font-black">
              {resultBanner}
            </div>
          )}
          {pendingCount > 0 && items.length > 0 && (
            <div className="note-box mint flex items-center gap-2 text-xs">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                你仲有 {pendingCount} 張「待補相」記錄，撳「儲存到收藏」時可自動配對補相唔會重複計數 ♡
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setScreen('scan')} className="back">
              <ChevronLeft className="h-4 w-4" />
              <span>返回</span>
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={clearQueue}
                className="pill text-xs"
              >
                {t.btnClear}
              </button>
            )}
          </div>

          <div className="p-head">
            <div>
              <h1>{t.titleQueue(items.length)}</h1>
              <p>{t.queueSub}</p>
            </div>
            <Mascot pose="card" size={64} />
          </div>

          {/* Continue Scanning / Add Photos */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setScreen('camera')}
              className="btn ghost sm"
            >
              <Camera className="h-4 w-4" />
              <span>{t.btnScanMore}</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="btn ghost sm"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{t.batchImportMore}</span>
            </button>
          </div>

          {/* Empty State or 2-Column Preview Grid */}
          {items.length === 0 ? (
            <div className="card mt-4 flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="empty" size={88} />
              <b className="mt-2 text-[15px] font-black text-[var(--ink)]">
                {t.queueEmptyTitle}
              </b>
              <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                {t.queueEmptyDesc}
              </p>
            </div>
          ) : (
            <>
              {/* Select All / Selection Status Strip (when 2+ items) */}
              {items.length > 1 && (
                <div className="flex items-center justify-between rounded-2xl bg-[var(--panel2)] px-3 py-2 text-xs">
                  <span className="font-bold text-[var(--muted)]">
                    {selectedIds.length > 0
                      ? pick(
                          `已揀 ${selectedIds.length} / ${items.length} 張`,
                          `${selectedIds.length} / ${items.length} 枚選択中`,
                          `${selectedIds.length} / ${items.length} selected`,
                        )
                      : pick(
                          '可勾選幾張分批入冊，或直接全部儲存',
                          '個別に選ぶか、まとめて保存できます',
                          'Select cards to save separately, or save all',
                        )}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(allSelected ? [] : items.map((it) => it.id))
                    }
                    className="shrink-0 font-black text-[var(--pink-deep)] underline"
                  >
                    {allSelected
                      ? pick('取消全選', '選択解除', 'Clear')
                      : pick('全選', 'すべて選択', 'Select All')}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                {items.map((item) => {
                  const isChecked = selectedIds.includes(item.id);
                  return (
                    <div key={item.id} className="relative">
                      {/* Multi-select checkbox (top-left) */}
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => toggleSelectId(item.id)}
                          aria-pressed={isChecked}
                          aria-label={pick('選取此張', 'この写真を選択', 'Select card')}
                          className={`absolute left-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 shadow transition active:scale-90 ${
                            isChecked
                              ? 'border-white bg-[var(--pink-deep)] text-white'
                              : 'border-white bg-black/35 text-white/80'
                          }`}
                        >
                          {isChecked && <Check className="h-4 w-4" />}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={t.btnDeleteCheki}
                        className="absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--pink)] bg-white text-[var(--pink-deep)] shadow"
                      >
                        <X className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => selectItem(item.id, 'corners')}
                        className={`thumb block w-full overflow-hidden text-left active:scale-[0.98] transition ${
                          isChecked ? 'ring-2 ring-[var(--pink-deep)]' : ''
                        }`}
                      >
                        <div className="relative aspect-[54/86] w-full bg-[var(--panel2)]">
                          <img
                            src={item.outputUrl ?? item.sourceUrl}
                            alt="scanned cheki"
                            className="h-full w-full object-contain"
                          />
                          {!item.outputUrl && (
                            <span className="pill butter absolute bottom-2 left-2 text-[10px]">
                              {t.badgePendingDeskew}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                        <p className="truncate text-[11px] font-bold text-[var(--muted)]">
                          {INSTAX_FORMATS[item.formatId].shortLabel} ·{' '}
                          {item.cropMode === 'full' ? t.cropFullShort : t.cropPhotoShort}
                        </p>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setSaveTargetIds([item.id])}
                            className="shrink-0 rounded-full bg-[var(--pink-soft)] px-2 py-0.5 text-[10.5px] font-black text-[var(--pink-deep)] active:scale-95"
                          >
                            {pick('存此張', 'これだけ保存', 'Save 1')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      {items.length > 0 && (
        <div className="safe-bottom border-t-2 border-dashed border-[var(--line)] bg-white px-4 pt-3 pb-3">
          <div className="mx-auto max-w-md space-y-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setSaveTargetIds(activeSaveIds)}
              className="btn"
            >
              <BookmarkPlus className="h-4 w-4" />
              <span>
                {selectedIds.length > 0 && selectedIds.length < items.length
                  ? pick(
                      `儲存已揀 (${selectedIds.length}) 到收藏 ♡`,
                      `選択した ${selectedIds.length} 枚を保存 ♡`,
                      `Save Selected (${selectedIds.length}) ♡`,
                    )
                  : `${t.btnSaveToAlbum} (${items.length}) ♡`}
              </span>
            </button>

            <div className="flex items-stretch gap-2.5">
              {items.length > 1 && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportAll(true)}
                  className="btn ghost sm auto px-4"
                >
                  <FolderArchive className="h-4 w-4" />
                  <span>ZIP</span>
                </button>
              )}
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportAll(false)}
                className="btn peach sm flex-1"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : items.length > 1 ? (
                  <Share2 className="h-4 w-4" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>
                  {exporting ? t.btnRendering : t.btnSaveAll(items.length)}
                </span>
              </button>
            </div>
            <p className="text-center text-[11px] font-semibold text-[var(--muted)]">
              {t.iosSaveHint}
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleImportMore}
        className="hidden"
      />

      {saveTargetIds && saveTargetIds.length > 0 && (
        <SaveToAlbumModal
          count={saveTargetIds.length}
          onClose={() => setSaveTargetIds(null)}
          onConfirm={handleSaveBatchToAlbum}
        />
      )}

      {importing && batchProgress && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white/90 px-6 text-center backdrop-blur-md">
          <Mascot pose="celebrate" size={96} decorative={false} />
          <Loader2 className="my-3 h-7 w-7 animate-spin text-[var(--pink-deep)]" />
          <p className="text-sm font-black text-[var(--ink)]">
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
