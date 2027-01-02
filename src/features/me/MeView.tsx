import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe,
  HardDrive,
  Heart,
  Link2,
  Loader2,
  Lock,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Smartphone,
  Smile,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { InstallAppSheet } from '../../components/InstallAppSheet';
import { Mascot } from '../../components/Mascot';
import { groupOshisByTeam } from '../../components/OshiQuickPicker';
import { TabBar } from '../../components/TabBar';
import {
  ChekiImageRow,
  ChekiRecord,
  ChekiThumbRow,
  ExpenseRecord,
  OshiProfile,
  TicketRecord,
  chekiDb,
} from '../../db/chekiDb';
import { RestoreMode, StorageInfo, chekiRepository } from '../../db/chekiRepository';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { LOCALE_LABELS, LOCALE_ORDER } from '../../i18n/translations';
import { useI18nStore, useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import {
  ImageQualityMode,
  MascotMode,
  OSHI_COLOR_PRESETS,
  THEME_OPTIONS,
  useSettingsStore,
} from '../../store/settingsStore';
import { ChekirokuBridgeModal } from '../export/ChekirokuBridgeModal';
import { triggerDownload } from '../export/exportImage';

function daysSince(dateStr?: string): number | null {
  if (!dateStr) return null;
  const t = new Date(dateStr).getTime();
  if (Number.isNaN(t)) return null;
  const diff = Math.floor((Date.now() - t) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff + 1 : null;
}

export const MeView: React.FC = () => {
  const { t, locale, pick } = useT();
  const setLocale = useI18nStore((s) => s.setLocale);

  const mascotMode = useSettingsStore((s) => s.mascotMode);
  const setMascotMode = useSettingsStore((s) => s.setMascotMode);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const autoCapture = useSettingsStore((s) => s.autoCapture);
  const setAutoCapture = useSettingsStore((s) => s.setAutoCapture);
  const imageQuality = useSettingsStore((s) => s.imageQuality);
  const setImageQuality = useSettingsStore((s) => s.setImageQuality);
  const pinCode = useSettingsStore((s) => s.pinCode);
  const setPinCode = useSettingsStore((s) => s.setPinCode);
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);
  const firstUsedAt = useSettingsStore((s) => s.firstUsedAt);
  const lastBackupAt = useSettingsStore((s) => s.lastBackupAt);
  const backupReminderDismissedAt = useSettingsStore((s) => s.backupReminderDismissedAt);
  const markBackupDone = useSettingsStore((s) => s.markBackupDone);
  const dismissBackupReminder = useSettingsStore((s) => s.dismissBackupReminder);
  const clearQueue = useScanStore((s) => s.clearQueue);
  const pwa = usePwaInstall();

  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<File | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showChekirokuBridge, setShowChekirokuBridge] = useState(false);
  const [pendingDeleteOshi, setPendingDeleteOshi] = useState<{
    oshi: OshiProfile;
    chekiCount: number;
    expenseCount: number;
    ticketCount: number;
  } | null>(null);
  const [undoDeletedOshi, setUndoDeletedOshi] = useState<{
    oshi: OshiProfile;
    deletedData: boolean;
    chekis: ChekiRecord[];
    thumbs: ChekiThumbRow[];
    images: ChekiImageRow[];
    expenses: ExpenseRecord[];
    tickets: TicketRecord[];
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mascotMenuOpen, setMascotMenuOpen] = useState(false);

  // Add / Edit Oshi sheet
  const [showAddOshi, setShowAddOshi] = useState(false);
  const [editingOshiId, setEditingOshiId] = useState<string | null>(null);
  const [oshiName, setOshiName] = useState('');
  const [oshiGroup, setOshiGroup] = useState('');
  const [oshiColor, setOshiColor] = useState(OSHI_COLOR_PRESETS[0]);
  const [oshiDefaultPrice, setOshiDefaultPrice] = useState('');
  const [oshiBirthday, setOshiBirthday] = useState('');
  const [oshiSince, setOshiSince] = useState('');

  const oshiGroups = useMemo(
    () => groupOshisByTeam(oshis, t.oshiUngrouped),
    [oshis, t.oshiUngrouped],
  );
  const existingTeamNames = useMemo(
    () =>
      Array.from(new Set(oshis.map((o) => o.groupName.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [oshis],
  );

  // PIN sheet
  const [showPinSheet, setShowPinSheet] = useState(false);
  const [pinDraft, setPinDraft] = useState('');

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const loadInfo = async () => {
    const [info, count, oshiList] = await Promise.all([
      chekiRepository.getStorageInfo(),
      chekiRepository.count(),
      chekiDb.oshis.orderBy('createdAt').toArray(),
    ]);
    setStorageInfo(info);
    setTotalCount(count);
    setOshis(oshiList);
  };

  useEffect(() => {
    void loadInfo();
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const openAddOshi = (presetGroup = '') => {
    setEditingOshiId(null);
    setOshiName('');
    setOshiGroup(presetGroup);
    setOshiColor(OSHI_COLOR_PRESETS[oshis.length % OSHI_COLOR_PRESETS.length]);
    setOshiDefaultPrice('');
    setOshiBirthday('');
    setOshiSince('');
    setShowAddOshi(true);
  };

  const openEditOshi = (oshi: OshiProfile) => {
    setEditingOshiId(oshi.id);
    setOshiName(oshi.name);
    setOshiGroup(oshi.groupName);
    setOshiColor(oshi.color);
    setOshiDefaultPrice(oshi.defaultPrice !== undefined ? String(oshi.defaultPrice) : '');
    setOshiBirthday(oshi.birthday ?? '');
    setOshiSince(oshi.sinceDate ?? '');
    setShowAddOshi(true);
  };

  const handleSaveOshi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oshiName.trim()) return;
    const existing = editingOshiId ? oshis.find((o) => o.id === editingOshiId) : undefined;
    const parsedDefaultPrice =
      oshiDefaultPrice.trim() !== '' && !Number.isNaN(parseFloat(oshiDefaultPrice))
        ? Math.max(0, parseFloat(oshiDefaultPrice))
        : undefined;
    await chekiDb.oshis.put({
      id: editingOshiId ?? `oshi_${Date.now()}`,
      createdAt: existing?.createdAt ?? Date.now(),
      name: oshiName.trim(),
      groupName: oshiGroup.trim(),
      color: oshiColor,
      defaultPrice: parsedDefaultPrice,
      birthday: oshiBirthday || undefined,
      sinceDate: oshiSince || undefined,
    });
    setEditingOshiId(null);
    setOshiName('');
    setOshiGroup('');
    setOshiDefaultPrice('');
    setOshiBirthday('');
    setOshiSince('');
    setShowAddOshi(false);
    await loadInfo();
  };

  const handleDeleteOshi = async (oshi: OshiProfile) => {
    const targetName = oshi.name.trim();
    const [relChekis, relExpenses, relTickets] = await Promise.all([
      chekiDb.chekis.filter((c) => targetName !== '' && c.memberName.trim() === targetName).count(),
      chekiDb.expenses
        .filter((ex) => ex.oshiId === oshi.id || (targetName !== '' && (ex.oshiName ?? '').trim() === targetName))
        .count(),
      chekiDb.tickets
        .filter((tk) => tk.oshiId === oshi.id || (targetName !== '' && (tk.memberName ?? '').trim() === targetName))
        .count(),
    ]);
    setPendingDeleteOshi({
      oshi,
      chekiCount: relChekis,
      expenseCount: relExpenses,
      ticketCount: relTickets,
    });
  };

  const handleConfirmDeleteOshi = async (deleteRelatedData: boolean) => {
    if (!pendingDeleteOshi) return;
    const { oshi } = pendingDeleteOshi;
    const targetName = oshi.name.trim();
    setBackupBusy(true);
    try {
      let delChekis: ChekiRecord[] = [];
      let delThumbs: ChekiThumbRow[] = [];
      let delImages: ChekiImageRow[] = [];
      let delExpenses: ExpenseRecord[] = [];
      let delTickets: TicketRecord[] = [];

      if (deleteRelatedData) {
        [delChekis, delExpenses, delTickets] = await Promise.all([
          chekiDb.chekis
            .filter((c) => targetName !== '' && c.memberName.trim() === targetName)
            .toArray(),
          chekiDb.expenses
            .filter(
              (ex) =>
                ex.oshiId === oshi.id ||
                (targetName !== '' && (ex.oshiName ?? '').trim() === targetName),
            )
            .toArray(),
          chekiDb.tickets
            .filter(
              (tk) =>
                tk.oshiId === oshi.id ||
                (targetName !== '' && (tk.memberName ?? '').trim() === targetName),
            )
            .toArray(),
        ]);
        const chekiIds = delChekis.map((c) => c.id);
        if (chekiIds.length > 0) {
          const [thumbsRaw, imagesRaw] = await Promise.all([
            chekiDb.thumbs.bulkGet(chekiIds),
            chekiDb.images.bulkGet(chekiIds),
          ]);
          delThumbs = thumbsRaw.filter((x): x is ChekiThumbRow => Boolean(x));
          delImages = imagesRaw.filter((x): x is ChekiImageRow => Boolean(x));
        }

        await chekiDb.transaction(
          'rw',
          [
            chekiDb.oshis,
            chekiDb.chekis,
            chekiDb.thumbs,
            chekiDb.images,
            chekiDb.expenses,
            chekiDb.tickets,
          ],
          async () => {
            await chekiDb.oshis.delete(oshi.id);
            if (chekiIds.length > 0) {
              await chekiDb.chekis.bulkDelete(chekiIds);
              await chekiDb.thumbs.bulkDelete(chekiIds);
              await chekiDb.images.bulkDelete(chekiIds);
            }
            if (delExpenses.length > 0) {
              await chekiDb.expenses.bulkDelete(delExpenses.map((e) => e.id));
            }
            if (delTickets.length > 0) {
              await chekiDb.tickets.bulkDelete(delTickets.map((tk) => tk.id));
            }
          },
        );
      } else {
        await chekiDb.oshis.delete(oshi.id);
      }

      setPendingDeleteOshi(null);
      setUndoDeletedOshi({
        oshi,
        deletedData: deleteRelatedData,
        chekis: delChekis,
        thumbs: delThumbs,
        images: delImages,
        expenses: delExpenses,
        tickets: delTickets,
      });
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = window.setTimeout(() => {
        setUndoDeletedOshi(null);
      }, 6000);
      await loadInfo();
    } finally {
      setBackupBusy(false);
    }
  };

  const handleUndoDeleteOshi = async () => {
    if (!undoDeletedOshi) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const snap = undoDeletedOshi;
    await chekiDb.transaction(
      'rw',
      [
        chekiDb.oshis,
        chekiDb.chekis,
        chekiDb.thumbs,
        chekiDb.images,
        chekiDb.expenses,
        chekiDb.tickets,
      ],
      async () => {
        await chekiDb.oshis.put(snap.oshi);
        if (snap.chekis.length > 0) await chekiDb.chekis.bulkPut(snap.chekis);
        if (snap.thumbs.length > 0) await chekiDb.thumbs.bulkPut(snap.thumbs);
        if (snap.images.length > 0) await chekiDb.images.bulkPut(snap.images);
        if (snap.expenses.length > 0) await chekiDb.expenses.bulkPut(snap.expenses);
        if (snap.tickets.length > 0) await chekiDb.tickets.bulkPut(snap.tickets);
      },
    );
    setUndoDeletedOshi(null);
    await loadInfo();
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (/^\d{4}$/.test(pinDraft)) {
      setPinCode(pinDraft);
      setPinDraft('');
      setShowPinSheet(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const blob = await chekiRepository.exportBackupZip();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `oshivault_backup_${dateStr}.zip`);
      markBackupDone();
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportJson = async () => {
    setBackupBusy(true);
    try {
      const blob = await chekiRepository.exportJson();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `oshivault_data_${dateStr}.json`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setBackupBusy(true);
    try {
      const blob = await chekiRepository.exportCsv();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `oshivault_chekis_${dateStr}.csv`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingRestoreFile(file);
    e.target.value = '';
  };

  const handleConfirmRestore = async (mode: RestoreMode) => {
    if (!pendingRestoreFile) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const res = await chekiRepository.importBackupZip(pendingRestoreFile, mode);
      setBackupMsg(
        res.pending > 0
          ? `成功還原 ${res.total} 張拍立得（含 ${res.pending} 張待補相）♡`
          : t.backupImported(res.total),
      );
      setPendingRestoreFile(null);
      await loadInfo();
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
    }
  };

  // P1-6: Backup reminder ONLY shows when user has data AND >30 days since last backup (or since first use) & not dismissed within 30 days
  const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
  const nowTs = Date.now();
  const backupBaselineTs = lastBackupAt > 0 ? lastBackupAt : firstUsedAt;
  const showBackupReminder =
    (totalCount > 0 || oshis.length > 0) &&
    backupBaselineTs > 0 &&
    nowTs - backupBaselineTs > THIRTY_DAYS &&
    (backupReminderDismissedAt === 0 || nowTs - backupReminderDismissedAt > THIRTY_DAYS);

  const handleClearStorage = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      await chekiRepository.clearAllLocalData();
      clearQueue();
      await loadInfo();
      setBackupMsg(t.storageCleared);
      setConfirmClearOpen(false);
    } finally {
      setBackupBusy(false);
    }
  };

  const mascotModeLabel =
    mascotMode === 'normal'
      ? t.mascotNormal
      : mascotMode === 'less'
        ? t.mascotLess
        : t.mascotCalm;

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md md:max-w-xl space-y-4">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.meTitle}</h1>
              <p>{t.meSub}</p>
            </div>
            <Mascot pose="proud" size={68} />
          </div>

          {showBackupReminder && (
            <div className="bubble flex items-center justify-between gap-2">
              <span>{t.meBubble}</span>
              <button
                type="button"
                onClick={dismissBackupReminder}
                aria-label="關閉提醒"
                className="shrink-0 text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* My Oshi Profiles Card (Oshi Pocket style) */}
          <section className="card-white space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Heart className="h-5 w-5 text-[var(--pink-deep)]" />
                <b className="text-[15px] font-black text-[var(--ink)]">
                  {t.oshiSectionTitle}
                </b>
              </div>
              <button
                type="button"
                onClick={() => openAddOshi('')}
                className="pill pink cursor-pointer border-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t.oshiAddBtn}</span>
              </button>
            </div>

            {oshis.length === 0 ? (
              <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
                {t.oshiEmptyHint}
              </p>
            ) : (
              <div className="space-y-3">
                {oshiGroups.map((bucket) => (
                  <div
                    key={bucket.groupKey || '__ungrouped'}
                    className="space-y-2 rounded-2xl border-2 border-dashed border-[var(--line)] bg-[var(--panel)] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 shrink-0 text-[var(--pink-deep)]" />
                        <b className="truncate text-xs font-black text-[var(--ink)]">
                          {bucket.groupLabel}
                        </b>
                        <span className="rounded-full bg-[var(--pink-soft)] px-1.5 py-0.5 text-[10px] font-black text-[var(--pink-deep)]">
                          {bucket.members.length}
                        </span>
                      </div>
                      {bucket.groupKey && (
                        <button
                          type="button"
                          onClick={() => openAddOshi(bucket.groupKey)}
                          className="flex items-center gap-0.5 rounded-full bg-[var(--panel2)] px-2 py-0.5 text-[10.5px] font-black text-[var(--pink-deep)] border border-[var(--line)] active:scale-95"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{t.oshiAddMemberShort}</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {bucket.members.map((oshi) => {
                        const days = daysSince(oshi.sinceDate);
                        return (
                          <div
                            key={oshi.id}
                            className="flex items-center gap-2.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] px-3 py-2"
                          >
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-sm font-black text-white shadow"
                              style={{ background: oshi.color }}
                            >
                              {oshi.name.slice(0, 1)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <b className="truncate text-sm font-black text-[var(--ink)]">
                                  {oshi.name}
                                </b>
                                {oshi.defaultPrice !== undefined && (
                                  <span className="pill butter shrink-0 text-[10px]">
                                    預設 {currencySymbol}
                                    {oshi.defaultPrice}
                                  </span>
                                )}
                              </div>
                              {(days !== null || oshi.birthday) && (
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-bold text-[var(--muted)]">
                                  {days !== null && (
                                    <span style={{ color: oshi.color }}>
                                      {t.oshiDaysLabel(days)}
                                    </span>
                                  )}
                                  {oshi.birthday && <span>🎂 {oshi.birthday}</span>}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditOshi(oshi)}
                              aria-label={`編輯推 ${oshi.name}`}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--ink)]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteOshi(oshi)}
                              aria-label={`刪除推 ${oshi.name}`}
                              className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--muted)] hover:text-[var(--pink-deep)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Storage & ZIP Backup Card */}
          <section className="card-white space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-[var(--mint)]" />
                <b className="text-[15px] font-black text-[var(--ink)]">{t.backupTitle}</b>
              </div>
              <span className="pill mint">{pick('本機儲存', '端末保存', 'Local Storage')}</span>
            </div>

            {storageInfo && (
              <div className="space-y-1.5 text-xs font-semibold text-[var(--muted)]">
                <p className="round text-[16px] font-black text-[var(--ink)]">
                  {pick(
                    `呢部裝置用咗約 ${(storageInfo.userDataBytes / (1024 * 1024)).toFixed(1)} MB（包括相片同資料）`,
                    `この端末で約 ${(storageInfo.userDataBytes / (1024 * 1024)).toFixed(1)} MB 使用中（写真・データ）`,
                    `Using ~${(storageInfo.userDataBytes / (1024 * 1024)).toFixed(1)} MB on this device (photos & data)`,
                  )}
                </p>
                {storageInfo.cacheBytes >= 512 * 1024 && (
                  <p className="text-[11px] font-semibold text-[var(--muted)]">
                    {pick(
                      `另含離線 App 同掃描引擎快取約 ${(storageInfo.cacheBytes / (1024 * 1024)).toFixed(1)} MB（唔計入你的收藏資料）`,
                      `別途オフライン用キャッシュ約 ${(storageInfo.cacheBytes / (1024 * 1024)).toFixed(1)} MB（コレクション外）`,
                      `Plus ~${(storageInfo.cacheBytes / (1024 * 1024)).toFixed(1)} MB offline app & scan cache`,
                    )}
                  </p>
                )}
                <div className="flex items-center gap-1.5">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      storageInfo.persisted ? 'text-[var(--mint)]' : 'text-[var(--butter)]'
                    }`}
                  />
                  <span
                    className={
                      storageInfo.persisted
                        ? 'font-bold text-[#159a7c]'
                        : 'font-bold text-[#b57a06]'
                    }
                  >
                    {storageInfo.persisted ? t.storagePersisted : t.storageNotPersisted}
                  </span>
                </div>
                <p className="leading-relaxed">{t.iosPwaHint}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={backupBusy || (totalCount === 0 && oshis.length === 0)}
                onClick={handleExportBackup}
                className="btn sm"
              >
                {backupBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{t.btnExportZip}</span>
              </button>

              <button
                type="button"
                disabled={backupBusy}
                onClick={() => importInputRef.current?.click()}
                className="btn ghost sm"
              >
                <Upload className="h-4 w-4" />
                <span>{t.btnImportZip}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={backupBusy || totalCount === 0}
                onClick={() => void handleExportCsv()}
                className="chip min-h-[36px] justify-center text-xs disabled:opacity-40"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>{pick('匯出 CSV', 'CSV 書き出し', 'Export CSV')}</span>
              </button>
              <button
                type="button"
                disabled={backupBusy || (totalCount === 0 && oshis.length === 0)}
                onClick={() => void handleExportJson()}
                className="chip min-h-[36px] justify-center text-xs disabled:opacity-40"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>{pick('匯出 JSON', 'JSON 書き出し', 'Export JSON')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowChekirokuBridge(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-[var(--lilac)] bg-[var(--lilac-soft)] px-3 text-xs font-black text-[#6f4ea8] transition active:scale-[0.99]"
            >
              <Link2 className="h-4 w-4" />
              <span>
                {pick(
                  '匯出到 Chekiroku / AI 連結導入',
                  'Chekiroku 連携・AIリンク取込',
                  'Chekiroku Export / AI Link Import',
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={pwa.isStandalone}
              onClick={async () => {
                if (pwa.canNativePrompt) {
                  await pwa.triggerNativeInstall();
                } else {
                  setShowInstallGuide(true);
                }
              }}
              className={`flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 px-3 text-xs font-black transition ${
                pwa.isStandalone
                  ? 'border-[var(--mint)] bg-[var(--mint-soft)] text-[#159a7c]'
                  : 'border-[var(--pink)] bg-[var(--pink-soft)] text-[var(--pink-deep)] active:scale-[0.99]'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              <span>
                {pwa.isStandalone
                  ? pick('已安裝為 App ✓', 'アプリとしてインストール済み ✓', 'Installed as App ✓')
                  : pick('加到主畫面（安裝 App）', 'ホーム画面に追加（アプリ化）', 'Add to Home Screen')}
              </span>
            </button>

            <button
              type="button"
              disabled={backupBusy}
              onClick={() => setConfirmClearOpen(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#f2a6b6] bg-transparent px-3 text-xs font-black text-[#d6456b] transition hover:bg-[#fff0f4] active:scale-[0.99] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t.btnClearStorage}</span>
            </button>

            {backupMsg && (
              <p className="text-center text-xs font-black text-[#159a7c]">{backupMsg}</p>
            )}

            <input
              ref={importInputRef}
              type="file"
              accept=".zip,application/zip"
              onChange={handleImportFilePicked}
              className="hidden"
            />
          </section>

          {/* Preferences Menu */}
          <section className="card-white">
            <p className="field-label mt-0">{t.settingsSection}</p>

            {/* Oshi Theme Color Picker */}
            <div className="border-b-2 border-dotted border-[var(--line)] py-3.5">
              <div className="mb-2.5 flex items-center gap-2.5 text-[15px] font-extrabold text-[var(--ink)]">
                <Palette className="h-5 w-5 text-[var(--pink-deep)]" />
                <span>{t.settingTheme}</span>
                <span className="ml-auto text-xs font-bold text-[var(--muted)]">
                  {t.themeNames[theme]}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      aria-label={t.themeNames[opt.id]}
                      title={t.themeNames[opt.id]}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border-[3px] transition active:scale-90 ${
                        active
                          ? 'scale-110 border-[var(--ink)] shadow-md'
                          : 'border-white shadow'
                      }`}
                      style={{ background: opt.swatch }}
                    >
                      {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Selectable Language Menu */}
            <div>
              <button
                type="button"
                aria-expanded={langMenuOpen}
                aria-haspopup="menu"
                onClick={() => setLangMenuOpen((v) => !v)}
                className="menu-row"
              >
                <Globe className="h-5 w-5 text-[var(--sky)]" />
                <span>{t.settingLanguage}</span>
                <span className="val flex items-center gap-1">
                  {LOCALE_LABELS[locale]}
                  {langMenuOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </span>
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label={t.settingLanguage}
                  className="my-2 space-y-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-1.5"
                >
                  {LOCALE_ORDER.map((loc) => {
                    const active = locale === loc;
                    return (
                      <button
                        key={loc}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setLocale(loc);
                          setLangMenuOpen(false);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-black transition ${
                          active
                            ? 'bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        <span>{LOCALE_LABELS[loc]}</span>
                        {active && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mascot Visibility Mode */}
            <div>
              <button
                type="button"
                aria-expanded={mascotMenuOpen}
                aria-haspopup="menu"
                onClick={() => setMascotMenuOpen((v) => !v)}
                className="menu-row"
              >
                <Smile className="h-5 w-5 text-[var(--pink-deep)]" />
                <span>{t.settingMascot}</span>
                <span className="val flex items-center gap-1">
                  {mascotModeLabel}
                  {mascotMenuOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </span>
              </button>

              {mascotMenuOpen && (
                <div
                  role="menu"
                  aria-label={t.settingMascot}
                  className="my-2 space-y-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-1.5"
                >
                  {(
                    [
                      ['normal', t.mascotNormal],
                      ['less', t.mascotLess],
                      ['calm', t.mascotCalm],
                    ] as Array<[MascotMode, string]>
                  ).map(([mode, label]) => {
                    const active = mascotMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setMascotMode(mode);
                          setMascotMenuOpen(false);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-black transition ${
                          active
                            ? 'bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        <span>{label}</span>
                        {active && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4-Digit Privacy PIN Lock */}
            <button
              type="button"
              onClick={() => {
                setPinDraft('');
                setShowPinSheet(true);
              }}
              className="menu-row"
            >
              <Lock className="h-5 w-5 text-[var(--pink-deep)]" />
              <span>{t.settingPinLock}</span>
              <span className="val flex items-center gap-1">
                {pinCode.length === 4 ? t.pinEnabled : t.pinDisabled}
                <ChevronRight className="h-4 w-4" />
              </span>
            </button>

            {/* Scan & Save Image Quality Selector */}
            <div className="border-b-2 border-dotted border-[var(--line)] py-3.5">
              <div className="mb-2 flex items-center justify-between gap-2 text-[15px] font-extrabold text-[var(--ink)]">
                <span>{pick('掃描與儲存畫質', 'スキャン・保存画質', 'Scan & Save Quality')}</span>
                <span className="text-xs font-bold text-[var(--pink-deep)]">
                  {imageQuality === 'ultra'
                    ? pick('超清 PNG（2× 無損）', '最高 PNG（2× 無劣化）', 'Ultra PNG (2×)')
                    : imageQuality === 'hd'
                      ? pick('高清 HD（4K 掃描）', '高画質 HD（4K）', 'HD (4K Scan)')
                      : pick('標準（慳位）', '標準（軽量）', 'Standard')}
                </span>
              </div>
              <div className="seg">
                {(
                  [
                    ['standard', pick('標準', '標準', 'Standard')],
                    ['hd', pick('高清 HD', '高画質 HD', 'HD')],
                    ['ultra', pick('超清 PNG', '最高 PNG', 'Ultra PNG')],
                  ] as Array<[ImageQualityMode, string]>
                ).map(([qMode, label]) => (
                  <button
                    key={qMode}
                    type="button"
                    onClick={() => setImageQuality(qMode)}
                    className={imageQuality === qMode ? 'on' : ''}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Auto Capture Persisted Switch */}
            <div className="menu-row border-b-0">
              <span>{t.settingAutoCapture}</span>
              <button
                type="button"
                role="switch"
                aria-checked={autoCapture}
                aria-label={t.settingAutoCapture}
                onClick={() => setAutoCapture(!autoCapture)}
                className="switch ml-auto"
              />
            </div>
          </section>
        </div>
      </div>

      {/* Add / Edit Oshi Profile Sheet */}
      {showAddOshi && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {editingOshiId ? t.oshiEditBtn : t.oshiAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddOshi(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveOshi} className="space-y-3 p-5">
              <div>
                <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                  {t.fieldGroup}
                </label>
                <input
                  type="text"
                  value={oshiGroup}
                  onChange={(e) => setOshiGroup(e.target.value)}
                  placeholder={t.fieldGroupPlaceholder}
                  className="input"
                />
                {existingTeamNames.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    <span className="block text-[10px] font-bold text-[var(--muted)]">
                      {t.oshiExistingGroups}
                    </span>
                    <div className="chips">
                      {existingTeamNames.map((team) => (
                        <button
                          key={team}
                          type="button"
                          onClick={() => setOshiGroup(team)}
                          className={`chip min-h-[30px] px-2.5 py-0.5 text-xs ${
                            oshiGroup === team ? 'on' : ''
                          }`}
                        >
                          {team}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <input
                type="text"
                required
                value={oshiName}
                onChange={(e) => setOshiName(e.target.value)}
                placeholder={t.oshiNamePlaceholder}
                className="input"
              />
              <div>
                <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                  預設每張拍立得價錢（可選 · {currencySymbol}）
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={oshiDefaultPrice}
                  onChange={(e) => setOshiDefaultPrice(e.target.value)}
                  placeholder="例如：100（相片冇填價錢時自動套用）"
                  className="input"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                    {t.oshiBirthdayLabel}
                  </label>
                  <input
                    type="date"
                    value={oshiBirthday}
                    onChange={(e) => setOshiBirthday(e.target.value)}
                    className="input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                    {t.oshiSinceLabel}
                  </label>
                  <input
                    type="date"
                    value={oshiSince}
                    onChange={(e) => setOshiSince(e.target.value)}
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] font-black text-[var(--muted)]">
                  {t.oshiColorLabel}
                </label>
                <div className="flex flex-wrap gap-2">
                  {OSHI_COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setOshiColor(c)}
                      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${
                        oshiColor === c
                          ? 'scale-110 border-[var(--ink)] shadow'
                          : 'border-white shadow-sm'
                      }`}
                      style={{ background: c }}
                    >
                      {oshiColor === c && <Check className="h-4 w-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" className="btn sm">
                {editingOshiId ? t.btnSaveChanges : '新增'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PIN Lock Settings Sheet */}
      {showPinSheet && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {t.settingPinLock}
              </h2>
              <button
                type="button"
                onClick={() => setShowPinSheet(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePin} className="space-y-3.5 p-5">
              <p className="text-xs font-semibold text-[var(--muted)]">{t.pinSetPrompt}</p>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                required
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="0000"
                className="input text-center text-xl tracking-[0.5em]"
              />
              <button
                type="submit"
                disabled={pinDraft.length !== 4}
                className="btn sm disabled:opacity-50"
              >
                儲存設定
              </button>
              {pinCode.length === 4 && (
                <button
                  type="button"
                  onClick={() => {
                    setPinCode('');
                    setShowPinSheet(false);
                  }}
                  className="btn ghost sm"
                >
                  {t.pinRemoveBtn}
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Restore Backup Mode Sheet (Merge vs Overwrite — never silent overwrite! Spec 1.8) */}
      {pendingRestoreFile && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                選擇還原方式
              </h2>
              <button
                type="button"
                onClick={() => setPendingRestoreFile(null)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs font-semibold text-[var(--muted)]">
                檔案：{pendingRestoreFile.name}。請選擇要「合併」定「覆蓋」本機現有資料：
              </p>
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleConfirmRestore('merge')}
                className="btn sm"
              >
                {backupBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>合併還原（保留現有資料）</span>
              </button>
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleConfirmRestore('overwrite')}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border-2 border-[#b92d52] bg-[#e2446d] px-4 text-sm font-black text-white shadow-[0_3px_0_#b92d52] active:translate-y-0.5 disabled:opacity-50"
              >
                <span>覆蓋還原（清空本機再還原）</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showChekirokuBridge && (
        <ChekirokuBridgeModal
          onClose={() => setShowChekirokuBridge(false)}
          onImported={(count) => {
            setBackupMsg(`已由連結導入 ${count} 筆記錄到待補相 ♡`);
            void loadInfo();
          }}
        />
      )}

      {showInstallGuide && (
        <InstallAppSheet
          isIos={pwa.isIos}
          isIosSafari={pwa.isIosSafari}
          onClose={() => setShowInstallGuide(false)}
        />
      )}

      {/* Clear Local Storage Confirmation Sheet */}
      {confirmClearOpen && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[#d6456b]">
                {t.clearStorageTitle}
              </h2>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
                {t.clearStorageDesc}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => setConfirmClearOpen(false)}
                  className="btn ghost sm"
                >
                  {t.btnCancel}
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleClearStorage()}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[#b92d52] bg-[#e2446d] px-4 text-[13.5px] font-black text-white shadow-[0_5px_0_#b92d52] active:translate-y-1 disabled:opacity-50"
                >
                  {backupBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  <span>{t.btnConfirmClearStorage}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Oshi Mode Sheet: Keep Related Data vs Delete Related Data */}
      {pendingDeleteOshi && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {pick(
                  `刪除推「${pendingDeleteOshi.oshi.name}」`,
                  `推し「${pendingDeleteOshi.oshi.name}」を削除`,
                  `Delete "${pendingDeleteOshi.oshi.name}"`,
                )}
              </h2>
              <button
                type="button"
                aria-label={pick('關閉', '閉じる', 'Close')}
                onClick={() => setPendingDeleteOshi(null)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
                {pendingDeleteOshi.chekiCount +
                  pendingDeleteOshi.expenseCount +
                  pendingDeleteOshi.ticketCount >
                0
                  ? pick(
                      `搵到此推關聯嘅資料：拍立得 ${pendingDeleteOshi.chekiCount} 張、記帳 ${pendingDeleteOshi.expenseCount} 筆、特典券 ${pendingDeleteOshi.ticketCount} 張。請選擇刪除方式：`,
                      `関連データ：チェキ ${pendingDeleteOshi.chekiCount} 枚・出費 ${pendingDeleteOshi.expenseCount} 件・特典券 ${pendingDeleteOshi.ticketCount} 件。削除方法を選択してください：`,
                      `Related data found: ${pendingDeleteOshi.chekiCount} Chekis, ${pendingDeleteOshi.expenseCount} expenses, ${pendingDeleteOshi.ticketCount} tickets. Choose how to delete:`,
                    )
                  : pick(
                      '此推暫時未有關聯嘅拍立得、記帳或特典券。確定刪除？',
                      '関連するチェキ・出費・特典券はありません。削除しますか？',
                      'No linked Chekis, expenses, or tickets found. Confirm delete?',
                    )}
              </p>

              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleConfirmDeleteOshi(false)}
                className="btn sm"
              >
                {backupBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {pick(
                    '只刪除人物（保留所有資料）',
                    '推しのみ削除（データは残す）',
                    'Delete Profile Only (Keep Data)',
                  )}
                </span>
              </button>

              {pendingDeleteOshi.chekiCount +
                pendingDeleteOshi.expenseCount +
                pendingDeleteOshi.ticketCount >
                0 && (
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleConfirmDeleteOshi(true)}
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border-2 border-[#b92d52] bg-[#e2446d] px-4 text-sm font-black text-white shadow-[0_3px_0_#b92d52] active:translate-y-0.5 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {pick(
                      '連同相關資料一併刪除',
                      '関連データもまとめて削除',
                      'Delete Profile & All Related Data',
                    )}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={backupBusy}
                onClick={() => setPendingDeleteOshi(null)}
                className="btn ghost sm"
              >
                {t.btnCancel}
              </button>
            </div>
          </div>
        </div>
      )}

      {undoDeletedOshi && (
        <div className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border-2 border-white bg-[var(--ink)] px-4 py-2.5 text-xs font-black text-white shadow-xl">
          <span>
            {undoDeletedOshi.deletedData
              ? pick(
                  `已刪除「${undoDeletedOshi.oshi.name}」及相關資料`,
                  `「${undoDeletedOshi.oshi.name}」と関連データを削除しました`,
                  `Deleted "${undoDeletedOshi.oshi.name}" & data`,
                )
              : pick(
                  `已刪除推「${undoDeletedOshi.oshi.name}」`,
                  `「${undoDeletedOshi.oshi.name}」を削除しました`,
                  `Deleted "${undoDeletedOshi.oshi.name}"`,
                )}
          </span>
          <button
            type="button"
            onClick={() => void handleUndoDeleteOshi()}
            className="rounded-full bg-[var(--pink)] px-3 py-1 text-white active:scale-95"
          >
            復原
          </button>
        </div>
      )}

      <TabBar active="me" />
    </div>
  );
};
