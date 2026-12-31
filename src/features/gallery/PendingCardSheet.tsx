import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Edit3,
  Hash,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  OshiSelectionValue,
  OshiSingleSelector,
} from '../../components/OshiSingleSelector';
import { ChekiRecord, EventRecord, OshiProfile, chekiDb } from '../../db/chekiDb';
import { chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { processBatchFiles } from '../import/batchImport';

interface PendingCardSheetProps {
  record: ChekiRecord;
  onClose: () => void;
  onUpdated: (undoDeleted?: ChekiRecord[]) => void;
}

export const PendingCardSheet: React.FC<PendingCardSheetProps> = ({
  record,
  onClose,
  onUpdated,
}) => {
  const { t } = useT();
  const setFillPendingId = useScanStore((s) => s.setFillPendingId);
  const setScreen = useScanStore((s) => s.setScreen);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<'actions' | 'edit' | 'adjust_qty'>('actions');
  const [busy, setBusy] = useState(false);

  const [batchRows, setBatchRows] = useState<ChekiRecord[]>([]);
  const [linkedExpenseCount, setLinkedExpenseCount] = useState(0);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);

  // Edit state
  const [applyToBatch, setApplyToBatch] = useState(false);
  const [oshiSel, setOshiSel] = useState<OshiSelectionValue>({
    mode: 'none',
    memberName: record.memberName,
    groupName: record.groupName,
  });
  const [eventDate, setEventDate] = useState(record.eventDate);
  const [eventName, setEventName] = useState(record.eventName);
  const [targetQty, setTargetQty] = useState(1);

  useEffect(() => {
    void Promise.all([
      record.countBatchId
        ? chekiDb.chekis.where('countBatchId').equals(record.countBatchId).toArray()
        : Promise.resolve([record]),
      record.countBatchId
        ? chekiDb.expenses.where('countBatchId').equals(record.countBatchId).count()
        : Promise.resolve(0),
      chekiDb.oshis.orderBy('createdAt').toArray(),
      chekiDb.events.orderBy('date').reverse().toArray(),
    ]).then(([bRows, expCount, oList, evList]) => {
      setBatchRows(bRows);
      setTargetQty(bRows.length);
      setLinkedExpenseCount(expCount);
      setOshis(oList);
      setEvents(evList);

      const matchedOshi = oList.find((o) => o.name === record.memberName);
      if (matchedOshi) {
        setOshiSel({
          mode: 'oshi',
          oshiId: matchedOshi.id,
          memberName: matchedOshi.name,
          groupName: matchedOshi.groupName,
        });
      } else if (record.groupName) {
        setOshiSel({
          mode: 'other_group',
          memberName: '',
          groupName: record.groupName,
        });
      }
    });
  }, [record]);

  const pendingInBatch = batchRows.filter((r) => r.photoStatus === 'pending_photo');
  const completeInBatch = batchRows.filter((r) => r.photoStatus !== 'pending_photo');

  const handleScanFill = () => {
    setFillPendingId(record.id);
    onClose();
    setScreen('camera');
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      setFillPendingId(record.id);
      await processBatchFiles([file]);
      onClose();
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (applyToBatch && record.countBatchId) {
        await chekiRepository.updateBatchMeta(record.countBatchId, {
          memberName: oshiSel.memberName,
          groupName: oshiSel.groupName,
          eventName,
          eventDate,
        });
      } else {
        await chekiRepository.updateMeta(record.id, {
          memberName: oshiSel.memberName,
          groupName: oshiSel.groupName,
          eventName,
          eventDate,
        });
      }
      onUpdated();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustQty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record.countBatchId) return;
    if (targetQty < batchRows.length) {
      const diff = batchRows.length - targetQty;
      const warn =
        linkedExpenseCount > 0
          ? `將會刪除 ${diff} 張未補相記錄並令收藏總數減少（已補相嘅唔受影響；關聯記帳唔會自動刪除）。確定？`
          : `將會刪除 ${diff} 張未補相記錄並令收藏總數減少（已補相嘅唔受影響）。確定？`;
      if (!window.confirm(warn)) return;
    }
    setBusy(true);
    try {
      const res = await chekiRepository.adjustBatchCount(record.countBatchId, targetQty);
      onUpdated(res.removed.length > 0 ? res.removed : undefined);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSingle = async () => {
    const warn =
      linkedExpenseCount > 0
        ? '刪除呢張待補相會令收藏總數減少 1。此批次有關聯記帳（記帳唔會自動刪除）。確定刪除？'
        : '刪除呢張待補相會令收藏總數減少 1。確定刪除？';
    if (!window.confirm(warn)) return;
    await chekiRepository.deleteMany([record.id]);
    onUpdated([record]);
    onClose();
  };

  const handleDeleteBatch = async () => {
    if (pendingInBatch.length === 0) return;
    const warn =
      linkedExpenseCount > 0
        ? `將會整批刪除 ${pendingInBatch.length} 張待補相並令總數減少。此批次有關聯記帳（記帳唔會自動刪除）。確定刪除？`
        : `將會整批刪除 ${pendingInBatch.length} 張待補相並令總數減少。確定刪除？`;
    if (!window.confirm(warn)) return;
    await chekiRepository.deleteMany(pendingInBatch.map((r) => r.id));
    onUpdated(pendingInBatch);
    onClose();
  };

  return (
    <div className="sheet-backdrop">
      <div className="sheet safe-bottom">
        <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
          <div>
            <h2 className="round text-[17px] font-black text-[var(--ink)]">
              {record.memberName || record.groupName || '待補相拍立得'}
            </h2>
            <p className="text-[11px] font-semibold text-[var(--muted)]">
              {record.eventDate}
              {record.eventName ? ` · ${record.eventName}` : ''}
              {batchRows.length > 1
                ? ` · 同批共 ${batchRows.length} 張（待補 ${pendingInBatch.length}）`
                : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="iconbtn">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="scroll-area flex-1 space-y-2.5 overflow-y-auto p-5">
          {mode === 'actions' && (
            <>
              <button type="button" onClick={handleScanFill} className="btn">
                <Camera className="h-4 w-4" />
                <span>掃描補相</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="btn peach sm"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                <span>加入相片補相</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setApplyToBatch(batchRows.length > 1);
                    setMode('edit');
                  }}
                  className="btn ghost sm"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>{batchRows.length > 1 ? '編輯 / 整批改' : '編輯'}</span>
                </button>

                {record.countBatchId && (
                  <button
                    type="button"
                    onClick={() => setMode('adjust_qty')}
                    className="btn ghost sm"
                  >
                    <Hash className="h-4 w-4" />
                    <span>修正數量</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteSingle()}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-[#f2a6b6] text-xs font-black text-[#d6456b]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>刪除此張</span>
                </button>

                {pendingInBatch.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteBatch()}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border-2 border-[#f2a6b6] bg-[#fff0f4] text-xs font-black text-[#d6456b]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>整批刪除 ({pendingInBatch.length})</span>
                  </button>
                )}
              </div>
            </>
          )}

          {mode === 'edit' && (
            <form onSubmit={handleSaveEdit} className="space-y-3">
              {batchRows.length > 1 && (
                <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--pink-soft)] px-3 py-2 text-xs font-black text-[var(--pink-deep)]">
                  <input
                    type="checkbox"
                    checked={applyToBatch}
                    onChange={(e) => setApplyToBatch(e.target.checked)}
                    className="h-4 w-4 accent-[var(--pink-deep)]"
                  />
                  <span>套用到同批全部 {batchRows.length} 張記錄</span>
                </label>
              )}

              <OshiSingleSelector
                oshis={oshis}
                value={oshiSel}
                onChange={setOshiSel}
                onOshiCreated={(created) => setOshis((prev) => [...prev, created])}
                ungroupedLabel={t.oshiUngrouped}
                addOshiLabel={t.oshiAddBtn}
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="input"
                />
                <select
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  className="input"
                >
                  <option value="">唔揀活動</option>
                  {events.slice(0, 25).map((ev) => (
                    <option key={ev.id} value={ev.title}>
                      {ev.date} {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('actions')}
                  className="btn ghost sm"
                >
                  返回
                </button>
                <button type="submit" disabled={busy} className="btn sm">
                  儲存修改 ♡
                </button>
              </div>
            </form>
          )}

          {mode === 'adjust_qty' && (
            <form onSubmit={handleAdjustQty} className="space-y-3.5">
              <p className="text-xs font-bold text-[var(--muted)]">
                同批現有 {batchRows.length} 張（已有相 {completeInBatch.length} 張，待補相{' '}
                {pendingInBatch.length} 張）。減少時只會刪走未補相記錄，已補相唔受影響。
              </p>
              <div className="flex items-center justify-center gap-3 py-2">
                <button
                  type="button"
                  onClick={() => setTargetQty((q) => Math.max(completeInBatch.length, q - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--line)] bg-white text-[var(--ink)]"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="round text-3xl font-black text-[var(--ink)]">{targetQty}</span>
                <button
                  type="button"
                  onClick={() => setTargetQty((q) => Math.min(999, q + 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--pink-deep)] bg-[var(--pink)] text-white"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('actions')}
                  className="btn ghost sm"
                >
                  返回
                </button>
                <button type="submit" disabled={busy} className="btn sm">
                  確認修正數量
                </button>
              </div>
            </form>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoFileSelected}
          className="hidden"
        />
      </div>
    </div>
  );
};
