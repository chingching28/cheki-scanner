import React, { useRef, useState } from 'react';
import { Camera, ChevronRight, Hash, ImagePlus, Images, Loader2 } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { QuickCountModal } from '../gallery/QuickCountModal';
import { BatchProgress, processBatchFiles } from '../import/batchImport';

export const ScanEntryView: React.FC = () => {
  const { t } = useT();
  const setScreen = useScanStore((s) => s.setScreen);
  const queueCount = useScanStore((s) => s.items.length);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [showQuickCount, setShowQuickCount] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  return (
    <div className="relative flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-3.5">
          <div className="p-head">
            <div>
              <h1>{t.scanEntryTitle}</h1>
              <p>{t.scanEntrySub}</p>
            </div>
            <Mascot pose="card" size={70} />
          </div>

          <div className="bubble">{t.scanEntryBubble}</div>

          {/* Option 1: Single Card Live Camera */}
          <button
            type="button"
            onClick={() => setScreen('camera')}
            className="flex w-full items-center gap-3.5 rounded-[24px] border-[2.5px] border-white bg-[var(--pink-soft)] p-4 text-left shadow-[0_5px_0_rgba(241,221,214,0.95)] active:translate-y-0.5 transition"
          >
            <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-[var(--pink)] text-white shadow-md">
              <Camera className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[16px] font-black text-[var(--ink)]">
                {t.scanOptCameraTitle}
              </b>
              <span className="mt-0.5 block text-[12.5px] font-semibold leading-snug text-[var(--muted)]">
                {t.scanOptCameraDesc}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--pink-deep)]" />
          </button>

          {/* Option 2: Add Photos from Album */}
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center gap-3.5 rounded-[24px] border-[2.5px] border-white bg-[var(--peach-soft)] p-4 text-left shadow-[0_5px_0_rgba(241,221,214,0.95)] active:translate-y-0.5 transition"
          >
            <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-[#e8734f] text-white shadow-md">
              <ImagePlus className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[16px] font-black text-[var(--ink)]">
                {t.scanOptAlbumTitle}
              </b>
              <span className="mt-0.5 block text-[12.5px] font-semibold leading-snug text-[var(--muted)]">
                {t.scanOptAlbumDesc}
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[var(--peach)]" />
          </button>

          {/* Option 3: Quick Count ("先記數") */}
          <button
            type="button"
            onClick={() => setShowQuickCount(true)}
            className="flex w-full items-center gap-3.5 rounded-[24px] border-[2.5px] border-white bg-[var(--butter-soft)] p-4 text-left shadow-[0_5px_0_rgba(241,221,214,0.95)] active:translate-y-0.5 transition"
          >
            <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-[#e5a00d] text-white shadow-md">
              <Hash className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[16px] font-black text-[var(--ink)]">
                先記數
              </b>
              <span className="mt-0.5 block text-[12.5px] font-semibold leading-snug text-[var(--muted)]">
                先入數量，之後補相
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#b57a06]" />
          </button>

          {/* Scanned List Shortcut (if items exist) */}
          {queueCount > 0 && (
            <button
              type="button"
              onClick={() => setScreen('queue')}
              className="flex w-full items-center gap-3.5 rounded-[24px] border-[2.5px] border-white bg-[var(--mint-soft)] p-4 text-left shadow-[0_5px_0_rgba(241,221,214,0.95)] active:translate-y-0.5 transition"
            >
              <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-[var(--mint)] text-white shadow-md">
                <Images className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-[16px] font-black text-[var(--ink)]">
                  {t.titleQueue(queueCount)}
                </b>
                <span className="mt-0.5 block text-[12.5px] font-semibold leading-snug text-[var(--muted)]">
                  {t.queueSub}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--mint)]" />
            </button>
          )}

          {/* Album Rules upfront (no duplicate privacy claim) */}
          <div className="note-box sky">
            <b className="block text-[13.5px] font-black text-[var(--ink)]">
              {t.scanRulesTitle}
            </b>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12.5px] font-bold">
              <li>{t.scanRule1}</li>
              <li>{t.scanRule2}</li>
              <li>{t.scanRule3}</li>
            </ul>
          </div>

          {/* Single privacy/offline note per page (Spec 2.4) */}
          <div className="note-box peach text-[12.5px]">{t.scanPrivacyNote}</div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {showQuickCount && (
        <QuickCountModal
          onClose={() => setShowQuickCount(false)}
          onCreated={() => {
            setShowQuickCount(false);
            setScreen('gallery');
          }}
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
              batchProgress.foundCards,
            )}
          </p>
        </div>
      )}

      <TabBar active="scan" />
    </div>
  );
};
