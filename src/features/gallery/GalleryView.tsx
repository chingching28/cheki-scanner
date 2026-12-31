import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Camera,
  Grid,
  Hash,
  Heart,
  Loader2,
  Plus,
  RotateCw,
  Search,
  Smartphone,
  Sparkles,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { InstallAppSheet } from '../../components/InstallAppSheet';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { ChekiRecord, ChekiStatus, OshiProfile, chekiDb } from '../../db/chekiDb';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { IgStoryCollageModal } from '../stats/IgStoryCollageModal';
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
  const { pick } = useT();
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
          <span className="pill butter text-[10px]">{pick('待補相', '写真待ち', 'Pending')}</span>
          <b className="mt-2 line-clamp-2 text-[12.5px] font-black text-[var(--ink)]">
            {item.memberName || item.groupName || pick('拍立得', 'チェキ', 'Cheki')}
          </b>
          <span className="mt-1 text-[10px] font-bold text-[var(--muted)]">
            {item.eventDate}
          </span>
          <span className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-black text-[var(--pink-deep)]">
            <Camera className="h-3 w-3" />
            <span>{pick('點此補相', '写真を追加', 'Add photo')}</span>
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
  const { t, pick } = useT();
  const setScreen = useScanStore((s) => s.setScreen);
  const setCalendarJumpMonth = useScanStore((s) => s.setCalendarJumpMonth);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [loading, setLoading] = useState(true);
  // 3 views:
  // - 'all': all complete (has-photo) Chekis in a 3-col grid (no pending cards cluttering it)
  // - 'by_person': complete (has-photo) Chekis grouped by person (推)
  // - 'pending': pending_photo cards waiting to be filled
  const [viewTab, setViewTab] = useState<'all' | 'by_person' | 'pending'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChekiStatus | 'fav'>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedMember, setSelectedMember] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedRecord, setSelectedRecord] = useState<ChekiListItem | null>(null);
  const [selectedPending, setSelectedPending] = useState<ChekiRecord | null>(null);
  const [showQuickCount, setShowQuickCount] = useState(false);
  const [showStoryStudio, setShowStoryStudio] = useState(false);

  const pwa = usePwaInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem('hide-install-banner') === '1';
    } catch {
      return false;
    }
  });

  // 6-second Undo toast for deleted pending records
  const [undoDeleted, setUndoDeleted] = useState<ChekiRecord[] | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [list, oshiList] = await Promise.all([
        chekiRepository.listAll(),
        chekiDb.oshis.orderBy('createdAt').toArray(),
      ]);
      setRecords(list);
      setOshis(oshiList);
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

  const oshiColorByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of oshis) {
      map.set(o.name.trim(), o.color);
    }
    return map;
  }, [oshis]);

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
      // 'all' shows complete (has-photo) only; 'pending' shows pending only; 'by_person' shows BOTH!
      if (viewTab === 'all' && pend) return false;
      if (viewTab === 'pending' && !pend) return false;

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
  }, [records, viewTab, statusFilter, selectedGroup, selectedMember, searchQuery]);

  // Group by person (推), then sub-group by date (同一日同一個人 group 埋), including both complete & pending
  const personSections = useMemo(() => {
    if (viewTab !== 'by_person') return [];
    const personMap = new Map<
      string,
      {
        name: string;
        groupName: string;
        totalCount: number;
        pendingCount: number;
        byDate: Map<string, { date: string; eventName: string; items: ChekiListItem[] }>;
      }
    >();

    for (const r of filteredRecords) {
      const pKey = r.memberName.trim();
      const dKey = r.eventDate || '未填日期';
      const isPend = isPendingPhoto(r);

      let person = personMap.get(pKey);
      if (!person) {
        person = {
          name: pKey,
          groupName: r.groupName.trim(),
          totalCount: 0,
          pendingCount: 0,
          byDate: new Map(),
        };
        personMap.set(pKey, person);
      }
      person.totalCount++;
      if (isPend) person.pendingCount++;
      if (!person.groupName && r.groupName) person.groupName = r.groupName.trim();

      let dateBucket = person.byDate.get(dKey);
      if (!dateBucket) {
        dateBucket = { date: dKey, eventName: r.eventName.trim(), items: [] };
        person.byDate.set(dKey, dateBucket);
      }
      if (!dateBucket.eventName && r.eventName) dateBucket.eventName = r.eventName.trim();
      dateBucket.items.push(r);
    }

    return Array.from(personMap.values())
      .map((p) => ({
        name: p.name,
        groupName: p.groupName,
        totalCount: p.totalCount,
        pendingCount: p.pendingCount,
        dateGroups: Array.from(p.byDate.values())
          .map((dg) => ({
            ...dg,
            // Complete photos first, then pending cards within the same day
            items: [...dg.items].sort((a, b) => {
              const pa = isPendingPhoto(a) ? 1 : 0;
              const pb = isPendingPhoto(b) ? 1 : 0;
              return pa - pb;
            }),
          }))
          .sort((a, b) => b.date.localeCompare(a.date)),
      }))
      .sort((a, b) => {
        if (!a.name && b.name) return 1;
        if (a.name && !b.name) return -1;
        return b.totalCount - a.totalCount;
      });
  }, [viewTab, filteredRecords]);

  const getStatusLabel = (st?: ChekiStatus) =>
    st === 'want' ? t.statusWant : st === 'dup' ? t.statusDup : t.statusHave;

  const headerSubtitle =
    counts.pending > 0
      ? pick(
          `共 ${counts.total} 件 · ${counts.pending} 張待補相`,
          `計 ${counts.total} 枚 · 写真待ち ${counts.pending} 枚`,
          `${counts.total} total · ${counts.pending} pending`,
        )
      : t.albumSub(counts.total);

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md md:max-w-xl space-y-3.5">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.albumTitle}</h1>
              <p>{headerSubtitle}</p>
            </div>
            {records.length > 0 && (
              <div className="flex items-center gap-1.5">
                {counts.complete > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowStoryStudio(true)}
                    className="chip min-h-[44px] gap-1 px-3 py-1 text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--pink-deep)]" />
                    <span>IG Story</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQuickCount(true)}
                  className="chip pink on min-h-[44px] gap-1 px-3.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{pick('先記數', '先カウント', 'Quick Count')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Mascot Greeting */}
          <div className="mascot-row">
            <Mascot pose="search" size={54} />
            <div className="bubble tail-left text-[12.5px]">{t.albumBubble}</div>
          </div>

          {/* Install to Home Screen Banner (auto-hidden once installed as PWA) */}
          {!pwa.isStandalone && !installBannerDismissed && (
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[var(--pink)] bg-[var(--pink-soft)] px-3 py-2">
              <button
                type="button"
                onClick={async () => {
                  if (pwa.canNativePrompt) {
                    await pwa.triggerNativeInstall();
                  } else {
                    setShowInstallGuide(true);
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-black text-[var(--pink-deep)]"
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {pick(
                    '加到手機主畫面，離線當 App 用 ♡',
                    'ホーム画面に追加してオフラインアプリとして使う ♡',
                    'Add to Home Screen for offline App mode ♡',
                  )}
                </span>
              </button>
              <button
                type="button"
                aria-label="關閉"
                onClick={() => {
                  setInstallBannerDismissed(true);
                  try {
                    window.sessionStorage.setItem('hide-install-banner', '1');
                  } catch {
                    // ignore
                  }
                }}
                className="shrink-0 p-1 text-[var(--muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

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
                  <span>{pick('喺月曆睇', 'カレンダー', 'Calendar')}</span>
                </button>
              </div>

              {/* 3-Way Segmented Bar: 已有相 | 按推分類 | 待補相 */}
              <div className="seg" role="group" aria-label={pick('收藏檢視切換', '表示切替', 'Collection View')}>
                <button
                  type="button"
                  onClick={() => setViewTab('all')}
                  className={viewTab === 'all' ? 'on' : ''}
                >
                  <Grid className="h-3.5 w-3.5" />
                  <span>
                    {pick('已有相', '写真あり', 'Photos')} ({counts.complete})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('by_person')}
                  className={viewTab === 'by_person' ? 'on' : ''}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {pick('按推', '推し別', 'By Oshi')} ({counts.total})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('pending')}
                  className={viewTab === 'pending' ? 'on' : ''}
                >
                  <span>
                    {pick('待補相', '写真待ち', 'Pending')} ({counts.pending})
                  </span>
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
                  <span>{pick('待補相', '写真待ち', 'Pending')}</span>
                </div>
                <div className="stat mint">
                  <b>{counts.fav}</b>
                  <span>{t.filterFavorites}</span>
                </div>
              </div>

              {/* Filter Chips: Status + Groups + Members (P2-9: flex-wrap so +N 待補 badge is never clipped on right edge) */}
              <div className="chips">
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setSelectedGroup('');
                    setSelectedMember('');
                  }}
                  className={`chip min-h-[40px] ${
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
                    className={`chip sky shrink-0 ${selectedMember === m.name ? 'on' : ''}`}
                  >
                    <span>
                      {m.name} {m.total}
                    </span>
                    {m.pending > 0 && (
                      <span className="ml-1 shrink-0 rounded-full bg-[var(--butter)] px-1.5 py-0.5 text-[9.5px] font-black text-[var(--ink)]">
                        +{m.pending} {pick('待補', '待ち', 'pending')}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Content Area */}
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
                  <span>{pick('先記數，之後補相', '先に枚数カウント（後で写真）', 'Quick Count (add photos later)')}</span>
                </button>
              </div>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="card flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="empty" size={84} />
              <b className="mt-2 text-[15px] font-black text-[var(--ink)]">
                {viewTab === 'pending'
                  ? '暫時冇待補相記錄 ♡'
                  : counts.complete === 0 && counts.pending > 0
                    ? `仲有 ${counts.pending} 張待補相未入相`
                    : t.albumSearchEmptyTitle}
              </b>
              <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                {viewTab === 'pending'
                  ? '全部拍立得都已經齊相，或者可以用右上角「+ 先記數」記低現場張數。'
                  : counts.complete === 0 && counts.pending > 0
                    ? '撳上方「待補相」分頁就可以逐張補相，或者直接掃描新拍立得。'
                    : t.albumSearchEmptyDesc}
              </p>
              {viewTab !== 'pending' && counts.complete === 0 && counts.pending > 0 && (
                <button
                  type="button"
                  onClick={() => setViewTab('pending')}
                  className="btn sm mt-3.5 max-w-[200px]"
                >
                  去「待補相 ({counts.pending})」補相
                </button>
              )}
            </div>
          ) : viewTab === 'by_person' ? (
            <div className="space-y-4">
              {personSections.map((sec) => {
                const badgeColor = oshiColorByName.get(sec.name) || 'var(--pink)';
                return (
                  <section
                    key={sec.name || '__unnamed'}
                    className="card-white space-y-2.5 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-white text-xs font-black text-white shadow"
                          style={{ background: badgeColor }}
                        >
                          {(sec.name || '未').slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <b className="block truncate text-sm font-black text-[var(--ink)]">
                            {sec.name || '未分類'}
                          </b>
                          {sec.groupName && (
                            <span className="block truncate text-[10.5px] font-bold text-[var(--muted)]">
                              {sec.groupName}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {sec.pendingCount > 0 && (
                          <span className="pill butter text-[10px]">
                            +{sec.pendingCount} 待補
                          </span>
                        )}
                        <span className="pill pink text-[11px]">{sec.totalCount} 張</span>
                      </div>
                    </div>

                    {/* Sub-grouped by Date (same person + same day grouped together) */}
                    <div className="space-y-3 pt-0.5">
                      {sec.dateGroups.map((dg) => {
                        const dgPending = dg.items.filter((it) => isPendingPhoto(it)).length;
                        return (
                          <div key={dg.date} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[var(--line)] pb-1 text-[11px]">
                              <span className="truncate font-black text-[var(--muted)]">
                                {dg.date}
                                {dg.eventName ? ` · ${dg.eventName}` : ''}
                              </span>
                              <span className="shrink-0 font-bold text-[var(--muted)]">
                                {dg.items.length} 張
                                {dgPending > 0 ? `（${dgPending} 待補）` : ''}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                              {dg.items.map((item) => (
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
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2.5">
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

      {/* 6-second Undo Toast after deleting pending records */}
      {undoDeleted && (
        <div className="fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-[#33262b] px-4 py-3 text-xs font-black text-white shadow-xl">
          <span>
            {pick(
              `已刪除 ${undoDeleted.length} 張待補相`,
              `写真待ち ${undoDeleted.length} 枚を削除しました`,
              `Deleted ${undoDeleted.length} pending item(s)`,
            )}
          </span>
          <button
            type="button"
            onClick={() => void handleUndoRestore()}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--pink)] px-3 py-1 text-xs font-black text-white"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>{pick('還原', '元に戻す', 'Undo')}</span>
          </button>
        </div>
      )}

      <TabBar active="gallery" />

      {showInstallGuide && (
        <InstallAppSheet
          isIos={pwa.isIos}
          isIosSafari={pwa.isIosSafari}
          onClose={() => setShowInstallGuide(false)}
        />
      )}

      {showStoryStudio && (
        <IgStoryCollageModal
          records={records}
          onClose={() => setShowStoryStudio(false)}
        />
      )}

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

      {selectedRecord && (() => {
        const navList = filteredRecords.filter((r) => !isPendingPhoto(r));
        const idx = navList.findIndex((r) => r.id === selectedRecord.id);
        return (
          <ChekiDetailModal
            record={selectedRecord}
            onClose={() => setSelectedRecord(null)}
            onUpdated={() => void refresh()}
            hasPrev={idx > 0}
            hasNext={idx >= 0 && idx < navList.length - 1}
            onPrev={navList.length > 1 ? () => idx > 0 && setSelectedRecord(navList[idx - 1]) : undefined}
            onNext={
              navList.length > 1
                ? () => idx >= 0 && idx < navList.length - 1 && setSelectedRecord(navList[idx + 1])
                : undefined
            }
            indexLabel={idx >= 0 && navList.length > 1 ? `${idx + 1} / ${navList.length}` : undefined}
          />
        );
      })()}
    </div>
  );
};
