import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Camera,
  Hash,
  Heart,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Undo2,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { ChekiRecord, ChekiStatus } from '../../db/chekiDb';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { computeCollectionCounts, isPendingPhoto } from '../stats/collectionMetrics';
import { ChekiDetailModal } from './ChekiDetailModal';
import { PendingCardSheet } from './PendingCardSheet';
import { QuickCountModal } from './QuickCountModal';

interface ThumbCardProps {
  item: ChekiListItem;
  onSelect: () => void;
  statusLabel: string;
}

const ThumbCard: React.FC<ThumbCardProps> = ({ item, onSelect, statusLabel }) => {
  const [url, setUrl] = useState<string | null>(null);
  const pending = isPendingPhoto(item);

  useEffect(() => {
    if (pending || !item.thumbBlob) return;
    const objectUrl = URL.createObjectURL(item.thumbBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [pending, item.thumbBlob]);

  // Pending photo card: dashed-border white card (NO fake photo / gray placeholder)
  if (pending) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="flex flex-col text-left active:scale-[0.98] transition"
      >
        <div className="relative flex aspect-[54/86] w-full flex-col items-center justify-center rounded-[18px] border-2 border-dashed border-[var(--pink)] bg-white p-2 text-center shadow-sm">
          <span className="pill butter text-[10px]">待補相</span>
          <b className="mt-2 line-clamp-2 text-[12.5px] font-black text-[var(--ink)]">
            {item.memberName || item.groupName || '拍立得'}
          </b>
          <span className="mt-1 text-[10px] font-bold text-[var(--muted)]">
            {item.eventDate}
          </span>
          <span className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-black text-[var(--pink-deep)]">
            <Camera className="h-3 w-3" />
            <span>點此補相</span>
          </span>
        </div>
        <div className="mt-1.5 px-0.5">
          <p className="truncate text-[12.5px] font-black text-[var(--ink)]">
            {item.memberName || item.eventName || item.eventDate}
          </p>
          <p className="truncate text-[10.5px] font-semibold text-[var(--muted)]">
            {item.eventName || item.eventDate}
          </p>
        </div>
      </button>
    );
  }

  const statusTone =
    item.status === 'want' ? 'butter' : item.status === 'dup' ? '' : 'mint';

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex flex-col text-left active:scale-[0.98] transition"
    >
      <div className="thumb relative aspect-[54/86] w-full overflow-hidden">
        {url && (
          <img
            src={url}
            alt={item.memberName || item.eventName || 'cheki'}
            loading="lazy"
            className="h-full w-full object-contain bg-[var(--panel2)]"
          />
        )}
        {item.isFavorite && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 shadow">
            <Heart className="h-3.5 w-3.5 fill-[var(--pink-deep)] text-[var(--pink-deep)]" />
          </span>
        )}
        {item.hasBack && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-white/90 p-1 text-[var(--mint)] shadow">
            <RotateCw className="h-3 w-3" />
          </span>
        )}
      </div>
      <div className="mt-1.5 px-0.5">
        <p className="truncate text-[12.5px] font-black text-[var(--ink)]">
          {item.memberName || item.eventName || item.eventDate}
        </p>
        <p className="truncate text-[10.5px] font-semibold text-[var(--muted)]">
          {item.storageLocation || item.eventDate}
        </p>
        <span className={`pill mt-1 inline-block text-[9.5px] ${statusTone}`}>
          {statusLabel}
        </span>
      </div>
    </button>
  );
};

export const GalleryView: React.FC = () => {
  const { t } = useT();
  const setScreen = useScanStore((s) => s.setScreen);
  const setCalendarJumpMonth = useScanStore((s) => s.setCalendarJumpMonth);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [photoFilter, setPhotoFilter] = useState<'all' | 'complete' | 'pending'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChekiStatus | 'fav'>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedMember, setSelectedMember] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedRecord, setSelectedRecord] = useState<ChekiListItem | null>(null);
  const [selectedPending, setSelectedPending] = useState<ChekiRecord | null>(null);
  const [showQuickCount, setShowQuickCount] = useState(false);

  // 5-second Undo toast for deleted pending records
  const [undoDeleted, setUndoDeleted] = useState<ChekiRecord[] | null>(null);
  const undoTimerRef = useRef<number | null>(null);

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
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, [refresh]);

  const showUndoToast = (deleted: ChekiRecord[]) => {
    if (deleted.length === 0) return;
    setUndoDeleted(deleted);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDeleted(null);
    }, 6000);
  };

  const handleUndoRestore = async () => {
    if (!undoDeleted) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    await chekiRepository.restoreRecords(undoDeleted);
    setUndoDeleted(null);
    await refresh();
  };

  // Single source of truth for counts
  const counts = useMemo(() => computeCollectionCounts(records), [records]);

  const groups = useMemo(
    () => Array.from(counts.byGroup.entries()).sort((a, b) => b[1].total - a[1].total),
    [counts.byGroup],
  );

  const members = useMemo(() => {
    const filteredByGrp = selectedGroup
      ? records.filter((r) => r.groupName === selectedGroup)
      : records;
    const subCounts = computeCollectionCounts(filteredByGrp);
    return Array.from(subCounts.byMember.values()).sort((a, b) => b.total - a.total);
  }, [records, selectedGroup]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      const pend = isPendingPhoto(r);
      if (photoFilter === 'complete' && pend) return false;
      if (photoFilter === 'pending' && !pend) return false;

      const st = r.status ?? 'have';
      if (statusFilter === 'fav' && !r.isFavorite) return false;
      if (
        (statusFilter === 'have' || statusFilter === 'want' || statusFilter === 'dup') &&
        st !== statusFilter
      ) {
        return false;
      }
      if (selectedGroup && r.groupName !== selectedGroup) return false;
      if (selectedMember && r.memberName !== selectedMember) return false;
      if (q) {
        const hay = `${r.memberName} ${r.groupName} ${r.eventName} ${r.location} ${r.storageLocation ?? ''} ${r.tags.join(' ')} ${r.memo} ${r.eventDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, photoFilter, statusFilter, selectedGroup, selectedMember, searchQuery]);

  const getStatusLabel = (st?: ChekiStatus) =>
    st === 'want' ? t.statusWant : st === 'dup' ? t.statusDup : t.statusHave;

  // Header subtitle format: "共 128 件 · 5 張待補相" (or "共 128 件拍立得" when 0 pending)
  const headerSubtitle =
    counts.pending > 0
      ? `共 ${counts.total} 件 · ${counts.pending} 張待補相`
      : t.albumSub(counts.total);

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-3.5">
          {/* Header: no duplicate backup icon; shows "+ 先記數" when non-empty */}
          <div className="p-head">
            <div>
              <h1>{t.albumTitle}</h1>
              <p>{headerSubtitle}</p>
            </div>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => setShowQuickCount(true)}
                className="chip pink on min-h-[38px] gap-1 px-3 py-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>先記數</span>
              </button>
            )}
          </div>

          {/* Mascot Greeting */}
          <div className="mascot-row">
            <Mascot pose="search" size={54} />
            <div className="bubble tail-left text-[12.5px]">{t.albumBubble}</div>
          </div>

          {records.length > 0 && (
            <>
              {/* Search Bar + Single Calendar Jump Link */}
              <div className="flex items-center gap-2">
                <label className="search flex-1">
                  <Search className="h-4 w-4 shrink-0" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarJumpMonth({ year: now.getFullYear(), month: now.getMonth() });
                    setScreen('events');
                  }}
                  className="chip min-h-[42px] shrink-0 gap-1 px-3 text-xs"
                >
                  <CalendarIcon className="h-3.5 w-3.5 text-[var(--pink-deep)]" />
                  <span>喺月曆睇</span>
                </button>
              </div>

              {/* Photo-Status Segmented Filter: 全部 / 已有相 / 待補相 */}
              <div className="seg" role="group" aria-label="Photo Status Filter">
                <button
                  type="button"
                  onClick={() => setPhotoFilter('all')}
                  className={photoFilter === 'all' ? 'on' : ''}
                >
                  <span>全部 ({counts.total})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoFilter('complete')}
                  className={photoFilter === 'complete' ? 'on' : ''}
                >
                  <span>已有相 ({counts.complete})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoFilter('pending')}
                  className={photoFilter === 'pending' ? 'on' : ''}
                >
                  <span>待補相 ({counts.pending})</span>
                </button>
              </div>

              {/* 3-Card Pastel Stat Strip */}
              <div className="stat-strip">
                <div className="stat">
                  <b>{counts.total}</b>
                  <span>{t.kpiTotal}</span>
                </div>
                <div className="stat butter">
                  <b>{counts.pending}</b>
                  <span>待補相</span>
                </div>
                <div className="stat mint">
                  <b>{counts.fav}</b>
                  <span>{t.filterFavorites}</span>
                </div>
              </div>

              {/* Filter Chips: Status + Groups + Members (with +N 待補 badge) */}
              <div className="chips scroll">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSelectedGroup('');
                    setSelectedMember('');
                  }}
                  className={`chip ${
                    statusFilter === 'all' && !selectedGroup && !selectedMember ? 'on' : ''
                  }`}
                >
                  {t.filterAll} {counts.total}
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter((s) => (s === 'fav' ? 'all' : 'fav'))}
                  className={`chip pink ${statusFilter === 'fav' ? 'on' : ''}`}
                >
                  <Heart className="h-3.5 w-3.5" />
                  <span>
                    {t.filterFavorites} {counts.fav}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter((s) => (s === 'have' ? 'all' : 'have'))}
                  className={`chip ${statusFilter === 'have' ? 'on' : ''}`}
                >
                  {t.statusHave}
                </button>
                {counts.want > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter((s) => (s === 'want' ? 'all' : 'want'))}
                    className={`chip ${statusFilter === 'want' ? 'on' : ''}`}
                  >
                    {t.statusWant} {counts.want}
                  </button>
                )}
                {counts.dup > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter((s) => (s === 'dup' ? 'all' : 'dup'))}
                    className={`chip ${statusFilter === 'dup' ? 'on' : ''}`}
                  >
                    {t.statusDup} {counts.dup}
                  </button>
                )}
                {groups.map(([gName, info]) => (
                  <button
                    key={`grp_${gName}`}
                    type="button"
                    onClick={() => {
                      setSelectedGroup((prev) => (prev === gName ? '' : gName));
                      setSelectedMember('');
                    }}
                    className={`chip pink ${selectedGroup === gName ? 'on' : ''}`}
                  >
                    {gName} {info.total}
                  </button>
                ))}
                {members.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedMember((prev) => (prev === m.name ? '' : m.name))}
                    className={`chip sky ${selectedMember === m.name ? 'on' : ''}`}
                  >
                    <span>
                      {m.name} {m.total}
                    </span>
                    {m.pending > 0 && (
                      <span className="ml-1 rounded-full bg-[var(--butter)] px-1.5 text-[9.5px] font-black text-[var(--ink)]">
                        +{m.pending} 待補
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Content Area (Pure Grid — Single Calendar lives in Events) */}
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--pink-deep)]" />
            </div>
          ) : records.length === 0 ? (
            <div className="card mt-2 flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="empty" size={96} />
              <b className="mt-2 text-[16px] font-black text-[var(--ink)]">
                {t.albumEmptyTitle}
              </b>
              <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                {t.albumEmptyDesc}
              </p>
              <div className="mt-4 flex w-full max-w-[240px] flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('scan')}
                  className="btn sm"
                >
                  {t.obStartScan}
                </button>
                <button
                  type="button"
                  onClick={() => setShowQuickCount(true)}
                  className="btn ghost sm"
                >
                  <Hash className="h-4 w-4" />
                  <span>先記數，之後補相</span>
                </button>
              </div>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="card flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="empty" size={84} />
              <b className="mt-2 text-[15px] font-black text-[var(--ink)]">
                {t.albumSearchEmptyTitle}
              </b>
              <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                {t.albumSearchEmptyDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {filteredRecords.map((item) => (
                <ThumbCard
                  key={item.id}
                  item={item}
                  statusLabel={getStatusLabel(item.status)}
                  onSelect={() => {
                    if (isPendingPhoto(item)) {
                      setSelectedPending(item);
                    } else {
                      setSelectedRecord(item);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 5+ second Undo Toast after deleting pending records */}
      {undoDeleted && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-[#33262b] px-4 py-3 text-xs font-black text-white shadow-xl">
          <span>已刪除 {undoDeleted.length} 張待補相</span>
          <button
            type="button"
            onClick={() => void handleUndoRestore()}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--pink)] px-3 py-1 text-xs font-black text-white"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>還原</span>
          </button>
        </div>
      )}

      <TabBar active="gallery" />

      {showQuickCount && (
        <QuickCountModal
          onClose={() => setShowQuickCount(false)}
          onCreated={() => {
            setShowQuickCount(false);
            void refresh();
          }}
        />
      )}

      {selectedPending && (
        <PendingCardSheet
          record={selectedPending}
          onClose={() => setSelectedPending(null)}
          onUpdated={(deleted) => {
            if (deleted && deleted.length > 0) showUndoToast(deleted);
            void refresh();
          }}
        />
      )}

      {selectedRecord && (
        <ChekiDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onUpdated={() => void refresh()}
        />
      )}
    </div>
  );
};
