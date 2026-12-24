import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BarChart3,
  Calendar as CalendarIcon,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  Grid,
  HardDrive,
  Heart,
  Loader2,
  RotateCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { ChekiListItem, StorageInfo, chekiRepository } from '../../db/chekiRepository';
import { LOCALE_LABELS } from '../../i18n/translations';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { triggerDownload } from '../export/exportImage';
import { ChekiDetailModal } from './ChekiDetailModal';

interface ThumbCardProps {
  item: ChekiListItem;
  onSelect: () => void;
}

const ThumbCard: React.FC<ThumbCardProps> = ({ item, onSelect }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item.thumbBlob) return;
    const objectUrl = URL.createObjectURL(item.thumbBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [item.thumbBlob]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-slate-900 border border-white/10 text-left active:scale-[0.98] transition"
    >
      <div className="relative aspect-[54/86] w-full bg-slate-950 overflow-hidden">
        {url && (
          <img
            src={url}
            alt={item.memberName || item.eventName || 'cheki'}
            loading="lazy"
            className="h-full w-full object-contain"
          />
        )}
        {item.isFavorite && (
          <span className="absolute right-2 top-2 rounded-full bg-black/60 p-1">
            <Heart className="h-3.5 w-3.5 fill-pink-500 text-pink-500" />
          </span>
        )}
        {item.hasBack && (
          <span className="absolute left-2 top-2 rounded-full bg-black/60 p-1 text-sky-300">
            <RotateCw className="h-3 w-3" />
          </span>
        )}
      </div>
      <div className="px-2.5 py-2">
        <p className="truncate text-xs font-semibold text-white">
          {item.memberName || item.eventName || item.eventDate}
        </p>
        <p className="truncate text-[10px] text-slate-400">
          {item.eventDate}
          {item.eventName && item.memberName ? ` · ${item.eventName}` : ''}
        </p>
      </div>
    </button>
  );
};

export const GalleryView: React.FC = () => {
  const { t, locale, cycleLocale } = useT();
  const setScreen = useScanStore((s) => s.setScreen);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'calendar'>('grid');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedMember, setSelectedMember] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<ChekiListItem | null>(null);

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() }; // 0-indexed month
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Backup drawer state
  const [showBackup, setShowBackup] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await chekiRepository.listAll();
      setRecords(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (showBackup) {
      void chekiRepository.getStorageInfo().then(setStorageInfo);
    }
  }, [showBackup]);

  const members = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of records) {
      if (r.memberName) counts.set(r.memberName, (counts.get(r.memberName) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (onlyFavorites && !r.isFavorite) return false;
      if (selectedMember && r.memberName !== selectedMember) return false;
      if (q) {
        const hay = `${r.memberName} ${r.groupName} ${r.eventName} ${r.location} ${r.tags.join(' ')} ${r.memo} ${r.eventDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, onlyFavorites, selectedMember, searchQuery]);

  // Calendar date counts map
  const dateMap = useMemo(() => {
    const map = new Map<string, ChekiListItem[]>();
    for (const r of filteredRecords) {
      const arr = map.get(r.eventDate) ?? [];
      arr.push(r);
      map.set(r.eventDate, arr);
    }
    return map;
  }, [filteredRecords]);

  const calendarCells = useMemo(() => {
    const { year, month } = calMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr?: string }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [calMonth]);

  const shiftMonth = (delta: number) => {
    setCalMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
    setSelectedDate(null);
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const blob = await chekiRepository.exportBackupZip();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `chekiscan_backup_${dateStr}.zip`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const count = await chekiRepository.importBackupZip(file);
      setBackupMsg(t.backupImported(count));
      await refresh();
      const info = await chekiRepository.getStorageInfo();
      setStorageInfo(info);
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-slate-950">
      {/* Header */}
      <div className="safe-top flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
        <h1 className="text-base font-bold text-white truncate">
          {t.albumTitle(records.length)}
        </h1>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-full bg-slate-900 p-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                viewMode === 'grid' ? 'bg-pink-500 text-white' : 'text-slate-400'
              }`}
            >
              <Grid className="h-3 w-3" />
              <span>{t.viewGrid}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                viewMode === 'calendar' ? 'bg-pink-500 text-white' : 'text-slate-400'
              }`}
            >
              <CalendarIcon className="h-3 w-3" />
              <span>{t.viewCalendar}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBackup(true)}
            className="flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
          >
            <Archive className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{t.btnBackup}</span>
          </button>

          <button
            type="button"
            onClick={cycleLocale}
            className="flex items-center gap-1 rounded-full bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
          >
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            <span>{LOCALE_LABELS[locale]}</span>
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      {records.length > 0 && (
        <div className="space-y-2 px-4 pt-3 pb-2 border-b border-white/5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-xl bg-slate-900 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setOnlyFavorites(false);
                setSelectedMember('');
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                !onlyFavorites && !selectedMember
                  ? 'bg-white text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-white/10'
              }`}
            >
              {t.filterAll}
            </button>
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                onlyFavorites
                  ? 'bg-pink-500 text-white'
                  : 'bg-slate-900 text-slate-300 border border-white/10'
              }`}
            >
              <Heart className="h-3 w-3" />
              <span>{t.filterFavorites}</span>
            </button>
            {members.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedMember((prev) => (prev === name ? '' : name))}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedMember === name
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-900 text-slate-300 border border-white/10'
                }`}
              >
                {name} ({count})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-pink-400" />
          </div>
        ) : records.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 rounded-2xl bg-slate-900 p-4 border border-white/10">
              <Camera className="h-9 w-9 text-pink-400" />
            </div>
            <h2 className="mb-2 text-base font-semibold text-white">{t.albumEmptyTitle}</h2>
            <p className="mb-6 max-w-xs text-xs text-slate-400 leading-relaxed">
              {t.albumEmptyDesc}
            </p>
            <button
              type="button"
              onClick={() => setScreen('camera')}
              className="rounded-full bg-pink-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-pink-500/25"
            >
              {t.navScan}
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {filteredRecords.map((item) => (
              <ThumbCard
                key={item.id}
                item={item}
                onSelect={() => setSelectedRecord(item)}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Month Header */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 border border-white/10">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-full p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="text-sm font-bold text-white">
                {calMonth.year} / {String(calMonth.month + 1).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-full p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Weekday Grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.dateStr) {
                  return <div key={idx} className="h-12" />;
                }
                const dayItems = dateMap.get(cell.dateStr) ?? [];
                const isSelected = selectedDate === cell.dateStr;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr!)}
                    className={`flex h-12 flex-col items-center justify-center rounded-xl transition ${
                      isSelected
                        ? 'bg-pink-500 text-white'
                        : dayItems.length > 0
                          ? 'bg-slate-900 text-white border border-pink-500/40'
                          : 'text-slate-400 hover:bg-slate-900/50'
                    }`}
                  >
                    <span className="text-xs font-semibold">{cell.day}</span>
                    {dayItems.length > 0 && (
                      <span
                        className={`mt-0.5 rounded-full px-1.5 text-[9px] font-bold ${
                          isSelected ? 'bg-white/25 text-white' : 'bg-pink-500/30 text-pink-300'
                        }`}
                      >
                        {dayItems.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Day Chekis */}
            {selectedDate && (
              <div className="space-y-2 pt-2">
                <h3 className="text-xs font-semibold text-slate-300">{selectedDate}</h3>
                {(dateMap.get(selectedDate) ?? []).length === 0 ? (
                  <p className="rounded-xl bg-slate-900/60 py-6 text-center text-xs text-slate-500">
                    {t.noChekisOnDate}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {(dateMap.get(selectedDate) ?? []).map((item) => (
                      <ThumbCard
                        key={item.id}
                        item={item}
                        onSelect={() => setSelectedRecord(item)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3-Tab Bottom Navigation */}
      <div className="safe-bottom grid grid-cols-3 bg-slate-950 border-t border-white/10">
        <button
          type="button"
          onClick={() => setScreen('camera')}
          className="flex flex-col items-center gap-1 py-2.5 text-slate-400 hover:text-white"
        >
          <Camera className="h-5 w-5" />
          <span className="text-[11px] font-medium">{t.navScan}</span>
        </button>
        <button
          type="button"
          className="flex flex-col items-center gap-1 py-2.5 text-pink-400"
        >
          <Grid className="h-5 w-5" />
          <span className="text-[11px] font-semibold">{t.navAlbum}</span>
        </button>
        <button
          type="button"
          onClick={() => setScreen('stats')}
          className="flex flex-col items-center gap-1 py-2.5 text-slate-400 hover:text-white"
        >
          <BarChart3 className="h-5 w-5" />
          <span className="text-[11px] font-medium">{t.navStats}</span>
        </button>
      </div>

      {/* Detail Modal */}
      {selectedRecord && (
        <ChekiDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onUpdated={() => void refresh()}
        />
      )}

      {/* Backup & Storage Modal */}
      {showBackup && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center p-0 sm:p-4">
          <div className="safe-bottom w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-slate-900 p-5 border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">{t.backupTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBackup(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {storageInfo && (
              <div className="rounded-2xl bg-slate-950 p-3.5 space-y-1.5 border border-white/10">
                <p className="text-xs font-medium text-slate-200">
                  {t.storageUsed((storageInfo.usedBytes / (1024 * 1024)).toFixed(1))}
                </p>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${
                      storageInfo.persisted ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  />
                  <span
                    className={
                      storageInfo.persisted ? 'text-emerald-300' : 'text-amber-300'
                    }
                  >
                    {storageInfo.persisted ? t.storagePersisted : t.storageNotPersisted}
                  </span>
                </div>
                <p className="pt-1 text-[11px] text-slate-400 leading-relaxed">
                  {t.iosPwaHint}
                </p>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={backupBusy || records.length === 0}
                onClick={handleExportBackup}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-sm font-semibold text-white disabled:opacity-45"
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
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-sm font-medium text-slate-100 disabled:opacity-45"
              >
                <Upload className="h-4 w-4" />
                <span>{t.btnImportZip}</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={handleImportBackup}
                className="hidden"
              />
            </div>

            {backupMsg && (
              <p className="text-center text-xs font-medium text-emerald-300">{backupMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
