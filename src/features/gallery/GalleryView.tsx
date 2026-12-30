import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Grid,
  Heart,
  Loader2,
  RotateCw,
  Search,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { ChekiStatus } from '../../db/chekiDb';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { ChekiDetailModal } from './ChekiDetailModal';

interface ThumbCardProps {
  item: ChekiListItem;
  onSelect: () => void;
  statusLabel: string;
}

const ThumbCard: React.FC<ThumbCardProps> = ({ item, onSelect, statusLabel }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item.thumbBlob) return;
    const objectUrl = URL.createObjectURL(item.thumbBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [item.thumbBlob]);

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

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'calendar'>('grid');
  const [statusFilter, setStatusFilter] = useState<'all' | ChekiStatus | 'fav'>('all');
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [selectedMember, setSelectedMember] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<ChekiListItem | null>(null);

  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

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

  const counts = useMemo(() => {
    let want = 0;
    let dup = 0;
    let fav = 0;
    for (const r of records) {
      if (r.status === 'want') want++;
      if (r.status === 'dup') dup++;
      if (r.isFavorite) fav++;
    }
    return { total: records.length, want, dup, fav };
  }, [records]);

  const groups = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      if (r.groupName) map.set(r.groupName, (map.get(r.groupName) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [records]);

  const members = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      if (selectedGroup && r.groupName !== selectedGroup) continue;
      if (r.memberName) map.set(r.memberName, (map.get(r.memberName) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [records, selectedGroup]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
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
  }, [records, statusFilter, selectedGroup, selectedMember, searchQuery]);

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

  const getStatusLabel = (st?: ChekiStatus) =>
    st === 'want' ? t.statusWant : st === 'dup' ? t.statusDup : t.statusHave;

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-3.5">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.albumTitle}</h1>
              <p>{t.albumSub(records.length)}</p>
            </div>
            <button
              type="button"
              onClick={() => setScreen('me')}
              aria-label={t.backupTitle}
              className="iconbtn"
            >
              <Archive className="h-5 w-5" />
            </button>
          </div>

          {/* Mascot Greeting */}
          <div className="mascot-row">
            <Mascot pose="search" size={54} />
            <div className="bubble tail-left text-[12.5px]">{t.albumBubble}</div>
          </div>

          {/* Grid / Calendar Segmented Control */}
          <div className="seg" role="group" aria-label="View Mode">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={viewMode === 'grid' ? 'on' : ''}
            >
              <Grid className="h-3.5 w-3.5" />
              <span>{t.viewGrid}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={viewMode === 'calendar' ? 'on' : ''}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>{t.viewCalendar}</span>
            </button>
          </div>

          {records.length > 0 && (
            <>
              {/* Search Bar */}
              <label className="search">
                <Search className="h-4 w-4 shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                />
              </label>

              {/* 3-Card Pastel Stat Strip */}
              <div className="stat-strip">
                <div className="stat">
                  <b>{counts.total}</b>
                  <span>{t.kpiTotal} ♡</span>
                </div>
                <div className="stat butter">
                  <b>{counts.want}</b>
                  <span>{t.statusWant} ✦</span>
                </div>
                <div className="stat mint">
                  <b>{counts.fav}</b>
                  <span>{t.filterFavorites}</span>
                </div>
              </div>

              {/* Filter Chips */}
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
                {groups.map(([gName, count]) => (
                  <button
                    key={`grp_${gName}`}
                    type="button"
                    onClick={() => {
                      setSelectedGroup((prev) => (prev === gName ? '' : gName));
                      setSelectedMember('');
                    }}
                    className={`chip pink ${selectedGroup === gName ? 'on' : ''}`}
                  >
                    {gName} {count}
                  </button>
                ))}
                {members.map(([name, count]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedMember((prev) => (prev === name ? '' : name))}
                    className={`chip sky ${selectedMember === name ? 'on' : ''}`}
                  >
                    {name} {count}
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
              <button
                type="button"
                onClick={() => setScreen('scan')}
                className="btn sm mt-4 max-w-[220px]"
              >
                {t.obStartScan}
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            filteredRecords.length === 0 ? (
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
                    onSelect={() => setSelectedRecord(item)}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3.5">
              {/* Calendar Month Switcher */}
              <div className="card flex items-center justify-between py-2.5">
                <button type="button" onClick={() => shiftMonth(-1)} className="iconbtn">
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="round text-[16px] font-black text-[var(--ink)]">
                  {calMonth.year} / {String(calMonth.month + 1).padStart(2, '0')}
                </span>
                <button type="button" onClick={() => shiftMonth(1)} className="iconbtn">
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-black text-[var(--muted)]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
                {calendarCells.map((cell, idx) => {
                  if (!cell.day || !cell.dateStr) return <div key={idx} className="h-12" />;
                  const dayItems = dateMap.get(cell.dateStr) ?? [];
                  const isSelected = selectedDate === cell.dateStr;
                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateStr!)}
                      className={`flex h-12 flex-col items-center justify-center rounded-2xl border-2 transition ${
                        isSelected
                          ? 'border-[var(--pink-deep)] bg-[var(--pink)] text-white'
                          : dayItems.length > 0
                            ? 'border-[var(--pink)] bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                            : 'border-[var(--line)] bg-[var(--panel2)] text-[var(--muted)]'
                      }`}
                    >
                      <span className="text-xs font-black">{cell.day}</span>
                      {dayItems.length > 0 && (
                        <span
                          className={`mt-0.5 rounded-full px-1.5 text-[9px] font-black ${
                            isSelected
                              ? 'bg-white/30 text-white'
                              : 'bg-[var(--pink)] text-white'
                          }`}
                        >
                          +{dayItems.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedDate && (
                <div className="space-y-2 pt-1">
                  <p className="field-label m-0">{selectedDate}</p>
                  {(dateMap.get(selectedDate) ?? []).length === 0 ? (
                    <div className="card py-5 text-center text-xs font-bold text-[var(--muted)]">
                      {t.noChekisOnDate}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2.5">
                      {(dateMap.get(selectedDate) ?? []).map((item) => (
                        <ThumbCard
                          key={item.id}
                          item={item}
                          statusLabel={getStatusLabel(item.status)}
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
      </div>

      <TabBar active="gallery" />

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
