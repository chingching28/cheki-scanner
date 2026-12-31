import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Crown,
  Hash,
  Loader2,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import {
  CollectionItemType,
  EventRecord,
  ExpenseRecord,
  OshiProfile,
  TicketRecord,
  chekiDb,
} from '../../db/chekiDb';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { OSHI_COLOR_PRESETS, useSettingsStore } from '../../store/settingsStore';
import { saveOrShareImages } from '../export/exportImage';
import { QuickCountModal } from '../gallery/QuickCountModal';
import { IgStoryCollageModal } from './IgStoryCollageModal';
import { isPendingPhoto } from './collectionMetrics';
import { generateChekiWallpaper, generateStatsShareCard } from './shareCardGenerator';
import {
  MemberStat,
  StatsPeriod,
  StatsPeriodFilter,
  assignCompetitionRanks,
  computeStats,
  matchesPeriod,
} from './statsEngine';

const ITEM_TYPE_FILTER_OPTIONS: Array<{ id: CollectionItemType | 'all'; label: string }> = [
  { id: 'all', label: '全部類型' },
  { id: 'cheki', label: '拍立得' },
  { id: 'photocard', label: '小卡' },
  { id: 'goods', label: '周邊' },
  { id: 'other', label: '其他' },
];

function colorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return OSHI_COLOR_PRESETS[hash % OSHI_COLOR_PRESETS.length];
}

export const StatsView: React.FC = () => {
  const { t, pick } = useT();
  const setScreen = useScanStore((s) => s.setScreen);
  const hideAmounts = useSettingsStore((s) => s.hideAmounts);
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const now = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<StatsPeriod>('month');
  const [selectedYear, setSelectedYear] = useState(() => now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(() => now.getMonth() + 1);
  const [customStart, setCustomStart] = useState(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [rankTab, setRankTab] = useState<'member' | 'group'>('member');
  const [rankItemType, setRankItemType] = useState<CollectionItemType | 'all'>('all');
  const [rankGroupFilter, setRankGroupFilter] = useState<string>('all');

  const [hashtags, setHashtags] = useState('#推藏 #拍立得');
  const [selectedMember, setSelectedMember] = useState<MemberStat | null>(null);
  const [generating, setGenerating] = useState<'card' | 'wallpaper' | null>(null);
  const [showQuickCount, setShowQuickCount] = useState(false);
  const [showStoryStudio, setShowStoryStudio] = useState(false);

  const periodFilter: StatsPeriodFilter = useMemo(
    () => ({
      period,
      year: selectedYear,
      month: selectedMonth,
      customStart,
      customEnd,
    }),
    [period, selectedYear, selectedMonth, customStart, customEnd],
  );

  const shiftPeriod = (delta: number) => {
    if (period === 'year') {
      setSelectedYear((y) => y + delta);
    } else if (period === 'month') {
      const d = new Date(selectedYear, selectedMonth - 1 + delta, 1);
      setSelectedYear(d.getFullYear());
      setSelectedMonth(d.getMonth() + 1);
    }
  };

  const refresh = async () => {
    setLoading(true);
    try {
      const [chekiList, evList, exList, tkList, oshiList] = await Promise.all([
        chekiRepository.listAll(),
        chekiDb.events.orderBy('date').reverse().toArray(),
        chekiDb.expenses.orderBy('date').reverse().toArray(),
        chekiDb.tickets.toArray(),
        chekiDb.oshis.orderBy('createdAt').toArray(),
      ]);
      setRecords(chekiList);
      setEvents(evList);
      setExpenses(exList);
      setTickets(tkList);
      setOshis(oshiList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const summary = useMemo(
    () => computeStats(records, periodFilter, events),
    [records, periodFilter, events],
  );

  const oshiColorByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of oshis) {
      if (o.name.trim()) map.set(o.name.trim(), o.color);
    }
    return map;
  }, [oshis]);

  const availableRankGroups = useMemo(() => {
    const set = new Set<string>();
    for (const g of summary.groups) {
      if (g.name) set.add(g.name);
    }
    return Array.from(set);
  }, [summary.groups]);

  // Filtered ranking records (by itemType & group) for the Chekiroku-style ranking section
  const { rankedMembers, rankedGroups, rankTotalCount, rankPendingCount } = useMemo(() => {
    const periodRecords = records.filter((r) => matchesPeriod(r.eventDate || '', periodFilter));
    const filtered = periodRecords.filter((r) => {
      if (rankItemType !== 'all' && (r.itemType ?? 'cheki') !== rankItemType) return false;
      if (rankGroupFilter !== 'all') {
        const g = r.groupName.trim() || '個人 / 未分類';
        if (g !== rankGroupFilter) return false;
      }
      return true;
    });

    const total = filtered.length;
    const pendingTotal = filtered.filter((r) => isPendingPhoto(r)).length;

    // Member ranking (tie-aware competition ranks)
    const mMap = new Map<string, { list: ChekiListItem[]; groupName: string }>();
    for (const r of filtered) {
      const mKey = r.memberName.trim() || '—';
      const entry = mMap.get(mKey) ?? { list: [], groupName: '' };
      entry.list.push(r);
      if (!entry.groupName && r.groupName.trim()) entry.groupName = r.groupName.trim();
      mMap.set(mKey, entry);
    }
    const memberStatByName = new Map(summary.members.map((m) => [m.name, m]));
    const rawM = Array.from(mMap.entries())
      .map(([name, { list, groupName }]) => {
        const base = memberStatByName.get(name);
        return {
          name,
          groupName: groupName || base?.groupName || '',
          count: list.length,
          pendingCount: list.filter((it) => isPendingPhoto(it)).length,
          sharePct: total > 0 ? Math.round((list.length / total) * 100) : 0,
          firstDate: base?.firstDate ?? '',
          latestDate: base?.latestDate ?? '',
          milestones: base?.milestones ?? [],
          chekis: list,
        };
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    // Group ranking (tie-aware competition ranks)
    const gMap = new Map<string, { list: ChekiListItem[]; memberSet: Set<string> }>();
    for (const r of filtered) {
      const gKey = r.groupName.trim() || '個人 / 未分類';
      const entry = gMap.get(gKey) ?? { list: [], memberSet: new Set<string>() };
      entry.list.push(r);
      if (r.memberName.trim()) entry.memberSet.add(r.memberName.trim());
      gMap.set(gKey, entry);
    }
    const rawG = Array.from(gMap.entries())
      .map(([name, { list, memberSet }]) => ({
        name,
        count: list.length,
        pendingCount: list.filter((it) => isPendingPhoto(it)).length,
        memberCount: memberSet.size,
        sharePct: total > 0 ? Math.round((list.length / total) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      rankedMembers: assignCompetitionRanks(rawM) as MemberStat[],
      rankedGroups: assignCompetitionRanks(rawG),
      rankTotalCount: total,
      rankPendingCount: pendingTotal,
    };
  }, [records, periodFilter, rankItemType, rankGroupFilter, summary.members]);

  const periodEvents = useMemo(
    () => events.filter((ev) => matchesPeriod(ev.date, periodFilter)),
    [events, periodFilter],
  );
  const periodExpenseTotal = useMemo(() => {
    const manual = expenses
      .filter((ex) => matchesPeriod(ex.date, periodFilter))
      .reduce((s, ex) => s + ex.totalAmount, 0);
    const coveredBatches = new Set(
      expenses.map((ex) => ex.countBatchId).filter(Boolean),
    );
    const defaultPriceByName = new Map<string, number>();
    for (const o of oshis) {
      if (o.name.trim() && typeof o.defaultPrice === 'number' && o.defaultPrice >= 0) {
        defaultPriceByName.set(o.name.trim(), o.defaultPrice);
      }
    }
    const chekiOnly = records
      .filter(
        (c) =>
          matchesPeriod(c.eventDate, periodFilter) &&
          (!c.countBatchId || !coveredBatches.has(c.countBatchId)),
      )
      .reduce((s, c) => {
        const p =
          typeof c.price === 'number'
            ? c.price
            : c.memberName.trim()
              ? (defaultPriceByName.get(c.memberName.trim()) ?? 0)
              : 0;
        return s + (p > 0 ? p : 0);
      }, 0);
    return manual + chekiOnly;
  }, [expenses, records, oshis, periodFilter]);

  const totalTicketBalance = useMemo(
    () => tickets.reduce((s, tk) => s + tk.balance, 0),
    [tickets],
  );

  const hasAnyData =
    records.length > 0 ||
    events.length > 0 ||
    expenses.length > 0 ||
    tickets.length > 0 ||
    oshis.length > 0;

  const completePhotoRecords = useMemo(
    () => records.filter((r) => !isPendingPhoto(r)),
    [records],
  );

  const periodLabel =
    period === 'all'
      ? t.periodAll
      : period === 'year'
        ? pick(`${selectedYear}年`, `${selectedYear}年`, `${selectedYear}`)
        : period === 'month'
          ? pick(
              `${selectedYear}年${selectedMonth}月`,
              `${selectedYear}年${selectedMonth}月`,
              `${selectedYear}/${String(selectedMonth).padStart(2, '0')}`,
            )
          : `${customStart || '…'} ~ ${customEnd || '…'}`;

  const handleGenerateShareCard = async () => {
    setGenerating('card');
    try {
      const blob = await generateStatsShareCard(summary, {
        title: t.shareCardTitle,
        periodLabel,
        hashtags,
        totalLabel: t.kpiTotal,
        membersLabel: t.kpiMembers,
        eventsLabel: t.kpiEvents,
        daysLabel: t.kpiDays,
        topMembersLabel: t.sectionMemberRank.split('（')[0].split('(')[0].trim(),
      });
      await saveOrShareImages([
        { blob, formatId: `stats_${period}`, createdAt: Date.now() },
      ]);
    } finally {
      setGenerating(null);
    }
  };

  const handleGenerateWallpaper = async (member?: MemberStat) => {
    setGenerating('wallpaper');
    try {
      // Only use complete (has-photo) records for wallpaper (Spec 1.6)
      const base = member
        ? member.chekis.filter((r) => !isPendingPhoto(r))
        : completePhotoRecords;
      const favs = base.filter((r) => r.isFavorite);
      const sourceList = favs.length >= 3 ? favs : base;
      const ids = sourceList.slice(0, 9).map((r) => r.id);
      if (ids.length === 0) return;
      const subtitle = member ? `${member.name} · ${member.count} 張拍立得` : '推藏 OshiVault';
      const blob = await generateChekiWallpaper(ids, subtitle);
      await saveOrShareImages([
        { blob, formatId: 'wallpaper', createdAt: Date.now() },
      ]);
    } finally {
      setGenerating(null);
    }
  };

  const maxMonthly = Math.max(1, ...summary.monthly.map((m) => m.count));

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md md:max-w-xl space-y-4">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.memoriesTitle}</h1>
              <p>{t.memoriesSub}</p>
            </div>
            <Mascot pose="hearts" size={62} />
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-[var(--pink-deep)]" />
            </div>
          ) : !hasAnyData ? (
            <div className="card flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="hearts" size={92} />
              <p className="mt-3 max-w-xs text-xs font-semibold leading-relaxed text-[var(--muted)]">
                入咗推、活動、記帳、或者掃描／先記數拍立得之後，呢度就會自動整理你嘅推活回憶 ♡
              </p>
              <div className="mt-4 flex w-full max-w-[240px] flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScreen('scan')}
                  className="btn sm"
                >
                  開始掃描拍立得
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
          ) : (
            <>
              {/* Warm Gradient Memories Hero Card */}
              <div
                className="relative overflow-hidden rounded-[28px] border-4 border-white p-5 text-white shadow-[0_12px_26px_rgba(242,109,141,0.28)]"
                style={{
                  background: 'linear-gradient(150deg,#ff8fab,#f26d8d 55%,#f08a5c)',
                }}
              >
                <span className="text-[11px] font-black tracking-wider opacity-90">
                  ✦ {t.memoriesHeroLabel} · {periodLabel}
                </span>
                <h2 className="round mt-1.5 text-[20px] font-black leading-snug">
                  {pick(
                    `總收藏 ${summary.totalChekis}${summary.pendingChekis > 0 ? `（待補相 ${summary.pendingChekis}）` : ''} · 參加咗 ${summary.uniqueEvents} 場活動 ♡`,
                    `合計 ${summary.totalChekis} 枚${summary.pendingChekis > 0 ? `（写真待ち ${summary.pendingChekis}）` : ''} · イベント ${summary.uniqueEvents} 回 ♡`,
                    `${summary.totalChekis} Collected${summary.pendingChekis > 0 ? ` (${summary.pendingChekis} pending)` : ''} · ${summary.uniqueEvents} Events ♡`,
                  )}
                </h2>
                {summary.pendingChekis > 0 && (
                  <p className="mt-1 text-xs font-bold text-white/90">
                    {pick(
                      `已有相 ${summary.completeChekis} 張 · 待補相 ${summary.pendingChekis} 張（補齊相片後會自動加入相片回憶 ♡）`,
                      `写真あり ${summary.completeChekis} 枚 · 写真待ち ${summary.pendingChekis} 枚（写真追加で自動反映 ♡）`,
                      `${summary.completeChekis} with photos · ${summary.pendingChekis} pending (auto-added once filled ♡)`,
                    )}
                  </p>
                )}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">{summary.totalChekis}</b>
                    <span className="text-[10.5px] font-black">
                      {summary.pendingChekis > 0
                        ? pick(
                            `總收藏 (待補 ${summary.pendingChekis})`,
                            `合計 (待ち ${summary.pendingChekis})`,
                            `Total (${summary.pendingChekis} pend.)`,
                          )
                        : pick('總收藏', '合計', 'Total')}
                    </span>
                  </div>
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">{summary.uniqueEvents}</b>
                    <span className="text-[10.5px] font-black">
                      {pick('見面 / 活動', '現場・イベント', 'Events')}
                    </span>
                  </div>
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">
                      {oshis.length || summary.uniqueMembers}
                    </b>
                    <span className="text-[10.5px] font-black">{pick('推', '推し', 'Oshis')}</span>
                  </div>
                </div>
              </div>

              {/* Period Segmented Switcher (全部 | 年 | 月 | 自訂) + Date Stepper */}
              <div className="space-y-2">
                <div className="seg" role="group" aria-label="Period">
                  {(
                    [
                      ['all', pick('全部', 'すべて', 'All')],
                      ['year', pick('年', '年', 'Year')],
                      ['month', pick('月', '月', 'Month')],
                      ['custom', pick('自訂', 'カスタム', 'Custom')],
                    ] as Array<[StatsPeriod, string]>
                  ).map(([p, label]) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className={period === p ? 'on' : ''}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {(period === 'year' || period === 'month') && (
                  <div className="card-white flex items-center justify-between px-3 py-2">
                    <button
                      type="button"
                      onClick={() => shiftPeriod(-1)}
                      aria-label="上一期"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--panel2)] text-[var(--ink)] active:scale-95"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="round text-[16px] font-black text-[var(--ink)]">
                      {period === 'year'
                        ? `${selectedYear}年`
                        : `${selectedYear}年${selectedMonth}月`}
                    </span>
                    <button
                      type="button"
                      onClick={() => shiftPeriod(1)}
                      aria-label="下一期"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--panel2)] text-[var(--ink)] active:scale-95"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {period === 'custom' && (
                  <div className="card-white space-y-2 p-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <label className="mb-1 block text-[10.5px] font-black text-[var(--muted)]">
                          開始日期
                        </label>
                        <input
                          type="date"
                          value={customStart}
                          onChange={(e) => setCustomStart(e.target.value)}
                          className="input py-1.5 text-xs"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="mb-1 block text-[10.5px] font-black text-[var(--muted)]">
                          結束日期
                        </label>
                        <input
                          type="date"
                          value={customEnd}
                          onChange={(e) => setCustomEnd(e.target.value)}
                          className="input py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Activity & Spending Summary (works even with 0 photos! Spec 2.3) */}
              <div className="grid grid-cols-3 gap-2">
                <div className="stat flex min-w-0 flex-col items-center justify-center overflow-hidden px-2 text-center">
                  <b>{summary.activeDays}</b>
                  <span className="mt-0.5 inline-flex items-center justify-center gap-0.5 whitespace-nowrap">
                    <Calendar className="h-3 w-3 shrink-0" /> {pick('見面日數', '現場日数', 'Event Days')}
                  </span>
                </div>
                <div className="stat butter flex min-w-0 flex-col items-center justify-center overflow-hidden px-2 text-center">
                  <b
                    className="stat-compact w-full"
                    title={
                      hideAmounts
                        ? `${currencySymbol} ****`
                        : `${currencySymbol}${periodExpenseTotal.toLocaleString()}`
                    }
                  >
                    {hideAmounts
                      ? `${currencySymbol} ****`
                      : `${currencySymbol}${periodExpenseTotal.toLocaleString()}`}
                  </b>
                  <span className="mt-0.5 inline-flex items-center justify-center gap-0.5 whitespace-nowrap">
                    <Wallet className="h-3 w-3 shrink-0" /> {pick('推活支出', '推し活出費', 'Spending')}
                  </span>
                </div>
                <div className="stat mint flex min-w-0 flex-col items-center justify-center overflow-hidden px-2 text-center">
                  <b>{totalTicketBalance}</b>
                  <span className="mt-0.5 inline-flex items-center justify-center gap-0.5 whitespace-nowrap">
                    <Ticket className="h-3 w-3 shrink-0" /> {pick('剩餘券數', '残り券', 'Tickets')}
                  </span>
                </div>
              </div>

              {/* Recent Events Recap (visible even with 0 photos!) */}
              {periodEvents.length > 0 && (
                <section className="card-white space-y-2">
                  <p className="field-label mt-0">活動回顧（共 {periodEvents.length} 場）</p>
                  {periodEvents.slice(0, 5).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between border-b border-dashed border-[var(--line)] pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <b className="block truncate text-xs font-black text-[var(--ink)]">
                          {ev.groupName ? `${ev.groupName} · ` : ''}
                          {ev.title}
                        </b>
                        <span className="text-[11px] font-semibold text-[var(--muted)]">
                          {ev.date}
                          {ev.venue ? ` · ${ev.venue}` : ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Monthly Trend Bar Chart */}
              {summary.monthly.length > 0 && (
                <section className="card-white">
                  <p className="field-label mt-0">{t.sectionMonthlyTrend}</p>
                  <div className="flex h-28 items-end justify-around gap-2 pt-2">
                    {summary.monthly.map((mo) => (
                      <div key={mo.ym} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10.5px] font-black text-[var(--pink-deep)]">
                          {mo.count}
                        </span>
                        <div className="flex h-16 w-full items-end justify-center">
                          <div
                            className="w-full max-w-8 rounded-t-xl bg-gradient-to-t from-[var(--pink-deep)] to-[#ff9ec0]"
                            style={{
                              height: `${Math.max(12, Math.round((mo.count / maxMonthly) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10.5px] font-bold text-[var(--muted)]">
                          {mo.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Original OshiVault Podium & Proportion Ranking Section */}
              <section className="card-white space-y-3.5">
                {/* Header: Segmented Toggle (按推 | 按團體) + Share button */}
                <div className="flex items-center justify-between gap-2">
                  <div className="seg flex-1 max-w-[200px]">
                    <button
                      type="button"
                      onClick={() => setRankTab('member')}
                      className={rankTab === 'member' ? 'on' : ''}
                    >
                      {pick('按推排行', '推し別', 'By Oshi')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRankTab('group')}
                      className={rankTab === 'group' ? 'on' : ''}
                    >
                      {pick('按團體', 'グループ別', 'By Group')}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={generating !== null || summary.totalChekis === 0}
                    onClick={() => void handleGenerateShareCard()}
                    className="chip pink on min-h-[34px] gap-1 px-3 py-1 text-[11px] disabled:opacity-40"
                    title={pick('匯出統計圖', '統計画像を書き出す', 'Export stats card')}
                  >
                    {generating === 'card' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )}
                    <span>{pick('分享排行', 'ランキング共有', 'Share Rank')}</span>
                  </button>
                </div>

                {/* Filter Bar + Summary Strip */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="類型篩選"
                    value={rankItemType}
                    onChange={(e) =>
                      setRankItemType(e.target.value as CollectionItemType | 'all')
                    }
                    className="rounded-full border-2 border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11px] font-black text-[var(--ink)] outline-none"
                  >
                    {ITEM_TYPE_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {availableRankGroups.length > 0 && (
                    <select
                      aria-label="團體篩選"
                      value={rankGroupFilter}
                      onChange={(e) => setRankGroupFilter(e.target.value)}
                      className="rounded-full border-2 border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11px] font-black text-[var(--ink)] outline-none"
                    >
                      <option value="all">全部團體</option>
                      {availableRankGroups.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="ml-auto inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[var(--pink-soft)] px-3 py-1 text-[11px] font-black text-[var(--pink-deep)]">
                    <span className="inline-flex items-center gap-1">
                      <BarChart3 className="h-3 w-3" />
                      共 {rankTotalCount} 張
                      {rankPendingCount > 0 ? `（待補相 ${rankPendingCount}）` : ''}
                    </span>
                    <span>·</span>
                    <span>
                      {rankTab === 'member'
                        ? `${rankedMembers.length} 位推`
                        : `${rankedGroups.length} 團`}
                    </span>
                  </div>
                </div>

                {/* Member Ranking: Top-3 Pastel Podium + Oshi-Color Proportion Bars */}
                {rankTab === 'member' ? (
                  rankedMembers.length === 0 ? (
                    <p className="py-5 text-center text-xs font-bold text-[var(--muted)]">
                      呢段時間暫時未有記錄 ♡
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {/* Cute Top-3 Podium when 2+ members */}
                      {rankedMembers.length >= 2 && (
                        <div className="grid grid-cols-3 items-end gap-2 pt-1">
                          {[rankedMembers[1], rankedMembers[0], rankedMembers[2]].map(
                            (m, slotIdx) => {
                              if (!m) {
                                return <div key={`empty_${slotIdx}`} />;
                              }
                              const isFirst = slotIdx === 1;
                              const oshiColor =
                                oshiColorByName.get(m.name) ?? colorForKey(m.name);
                              const initial = Array.from(m.name.trim())[0] || '♡';
                              return (
                                <button
                                  key={m.name}
                                  type="button"
                                  onClick={() => setSelectedMember(m)}
                                  className={`flex flex-col items-center rounded-2xl border-2 px-2 text-center transition active:scale-[0.98] ${
                                    isFirst
                                      ? 'border-[var(--pink)] bg-gradient-to-b from-[var(--pink-soft)] to-white py-3 shadow-sm'
                                      : 'border-[var(--line)] bg-[var(--panel2)] py-2.5'
                                  }`}
                                >
                                  {isFirst ? (
                                    <Crown className="mb-1 h-4 w-4 text-[#e5a000]" />
                                  ) : (
                                    <span className="mb-1 text-[10px] font-black text-[var(--muted)]">
                                      #{m.rank}
                                    </span>
                                  )}
                                  <span
                                    className="round flex h-10 w-10 items-center justify-center rounded-full border-2 border-white text-sm font-black text-white shadow-sm"
                                    style={{ background: oshiColor }}
                                  >
                                    {initial}
                                  </span>
                                  <b className="mt-1.5 w-full truncate text-xs font-black text-[var(--ink)]">
                                    {m.name}
                                  </b>
                                  {m.groupName && (
                                    <span className="w-full truncate text-[10px] font-bold text-[var(--muted)]">
                                      {m.groupName}
                                    </span>
                                  )}
                                  <span
                                    className="round mt-1 text-[15px] font-black"
                                    style={{ color: oshiColor }}
                                  >
                                    {m.count}
                                    <span className="ml-0.5 text-[10px] font-bold text-[var(--muted)]">
                                      張
                                    </span>
                                  </span>
                                  {m.pendingCount > 0 && (
                                    <span className="mt-0.5 text-[9.5px] font-black text-[#b57a06]">
                                      待補相 {m.pendingCount}
                                    </span>
                                  )}
                                </button>
                              );
                            },
                          )}
                        </div>
                      )}

                      {/* Full Oshi-Color Proportion Ranking List (with competition tie-ranks) */}
                      <div className="space-y-2">
                        {rankedMembers.map((m) => {
                          const oshiColor =
                            oshiColorByName.get(m.name) ?? colorForKey(m.name);
                          const initial = Array.from(m.name.trim())[0] || '♡';
                          return (
                            <button
                              key={m.name}
                              type="button"
                              onClick={() => setSelectedMember(m)}
                              className="flex w-full items-center gap-2.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] px-3 py-2.5 text-left transition active:scale-[0.99]"
                            >
                              <span
                                className={`round w-7 shrink-0 text-center text-xs font-black ${
                                  m.rank === 1
                                    ? 'text-[var(--pink-deep)]'
                                    : m.rank === 2
                                      ? 'text-[#e8734f]'
                                      : m.rank === 3
                                        ? 'text-[#d99b00]'
                                        : 'text-[var(--muted)]'
                                }`}
                              >
                                #{m.rank}
                              </span>

                              <span
                                className="round flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-xs font-black text-white shadow-sm"
                                style={{ background: oshiColor }}
                              >
                                {initial}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <b className="truncate text-[13.5px] font-black text-[var(--ink)]">
                                      {m.name}
                                    </b>
                                    {m.groupName && (
                                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--muted)]">
                                        {m.groupName}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex shrink-0 items-baseline gap-1">
                                    {m.pendingCount > 0 && (
                                      <span className="pill butter text-[9px]">
                                        +{m.pendingCount}待補
                                      </span>
                                    )}
                                    <span className="round text-[15px] font-black text-[var(--ink)]">
                                      {m.count}
                                    </span>
                                    <span className="text-[10px] font-bold text-[var(--muted)]">
                                      ({m.sharePct}%)
                                    </span>
                                  </div>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${Math.max(6, m.sharePct)}%`,
                                      background: oshiColor,
                                    }}
                                  />
                                </div>
                              </div>

                              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : rankedGroups.length === 0 ? (
                  <p className="py-5 text-center text-xs font-bold text-[var(--muted)]">
                    呢段時間暫時未有記錄 ♡
                  </p>
                ) : (
                  <div className="space-y-2">
                    {rankedGroups.map((g) => {
                      const groupColor = colorForKey(g.name);
                      return (
                        <button
                          key={g.name}
                          type="button"
                          onClick={() => {
                            setRankGroupFilter(g.name);
                            setRankTab('member');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] px-3 py-2.5 text-left transition active:scale-[0.99]"
                        >
                          <span
                            className={`round w-7 shrink-0 text-center text-xs font-black ${
                              g.rank === 1
                                ? 'text-[var(--pink-deep)]'
                                : g.rank === 2
                                  ? 'text-[#e8734f]'
                                  : g.rank === 3
                                    ? 'text-[#d99b00]'
                                    : 'text-[var(--muted)]'
                            }`}
                          >
                            #{g.rank}
                          </span>

                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-white shadow-sm"
                            style={{ background: groupColor }}
                          >
                            <Users className="h-4 w-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                <b className="block truncate text-[13.5px] font-black text-[var(--ink)]">
                                  {g.name}
                                </b>
                                <span className="text-[10.5px] font-bold text-[var(--muted)]">
                                  {g.memberCount} 位推 · 點擊睇團內排行
                                </span>
                              </div>
                              <div className="flex shrink-0 items-baseline gap-1">
                                <span className="round text-[15px] font-black text-[var(--ink)]">
                                  {g.count}
                                </span>
                                <span className="text-[10px] font-bold text-[var(--muted)]">
                                  ({g.sharePct}%)
                                </span>
                              </div>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${Math.max(6, g.sharePct)}%`,
                                  background: groupColor,
                                }}
                              />
                            </div>
                          </div>

                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Share & Wallpaper Studio (clearly states when photos are required) */}
              <section className="card-white space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="round text-[16px] font-black text-[var(--ink)]">
                    {t.sectionShareStudio}
                  </h2>
                  <Sparkles className="h-4 w-4 text-[var(--pink-deep)]" />
                </div>

                {completePhotoRecords.length === 0 ? (
                  <div className="note-box butter text-xs font-bold">
                    呢部分需要拍立得相先可以生成桌布同相片分享圖。
                    {summary.pendingChekis > 0
                      ? ` 仲有 ${summary.pendingChekis} 張待補相，補齊會自動加入回憶 ♡`
                      : ''}
                  </div>
                ) : (
                  <>
                    <div className="note-box mint flex items-center gap-2 text-[12px]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>{t.privacyAutoMasked}</span>
                    </div>

                    {summary.pendingChekis > 0 && (
                      <p className="text-xs font-bold text-[var(--muted)]">
                        仲有 {summary.pendingChekis} 張待補相，補齊會加入相片回憶 ♡
                      </p>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                        {t.fieldHashtags}
                      </label>
                      <input
                        type="text"
                        value={hashtags}
                        onChange={(e) => setHashtags(e.target.value)}
                        className="input"
                      />
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={generating !== null || completePhotoRecords.length === 0}
                        onClick={() => setShowStoryStudio(true)}
                        className="btn sm"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>
                          {pick(
                            '製作 IG Story 拼圖（3 / 9 / 12 格・自由拉動）',
                            'IGストーリー用コラージュ作成（3・9・12分割 / 自由配置）',
                            'Create IG Story Collage (3 / 9 / 12 Grid & Freeform)',
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={generating !== null || summary.totalChekis === 0}
                        onClick={handleGenerateShareCard}
                        className="btn ghost sm"
                      >
                        {generating === 'card' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                        <span>
                          {generating === 'card' ? t.generatingImage : t.btnGenShareCard}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={generating !== null || completePhotoRecords.length === 0}
                        onClick={() => void handleGenerateWallpaper()}
                        className="btn peach sm"
                      >
                        {generating === 'wallpaper' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Smartphone className="h-4 w-4" />
                        )}
                        <span>
                          {generating === 'wallpaper'
                            ? t.generatingImage
                            : t.btnGenWallpaper}
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
        </div>
      </div>

      <TabBar active="memories" />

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

      {/* Member Timeline & Milestones Sheet */}
      {selectedMember && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <div>
                <h2 className="round text-[17px] font-black text-[var(--ink)]">
                  {t.timelineTitle(selectedMember.name)}
                </h2>
                {selectedMember.groupName && (
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    {selectedMember.groupName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="scroll-area flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="stat">
                  <span className="text-[11px]">{t.firstMetLabel}</span>
                  <b className="text-[16px]">{selectedMember.firstDate || '—'}</b>
                </div>
                <div className="stat mint">
                  <span className="text-[11px]">{t.latestMetLabel}</span>
                  <b className="text-[16px]">{selectedMember.latestDate || '—'}</b>
                </div>
              </div>

              {/* Dotted Pink Timeline */}
              <div className="ml-3 space-y-4 border-l-[3px] border-dashed border-[var(--pink)] pl-6">
                {selectedMember.milestones.map((ms) => (
                  <div key={ms.number} className="relative">
                    <span className="absolute -left-[37px] top-0 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[var(--pink)] text-white shadow">
                      <Award className="h-3.5 w-3.5" />
                    </span>
                    <span className="pill butter text-[10.5px]">
                      {ms.number === 1 ? t.milestoneFirst : t.milestoneNth(ms.number)}
                    </span>
                    <p className="mt-1 text-xs font-bold text-[var(--ink)]">
                      {ms.eventDate}
                      {ms.eventName ? ` · ${ms.eventName}` : ''}
                    </p>
                  </div>
                ))}
              </div>

              {selectedMember.chekis.some((c) => !isPendingPhoto(c)) ? (
                <button
                  type="button"
                  disabled={generating !== null}
                  onClick={() => void handleGenerateWallpaper(selectedMember)}
                  className="btn peach sm"
                >
                  {generating === 'wallpaper' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Smartphone className="h-4 w-4" />
                  )}
                  <span>
                    {generating === 'wallpaper' ? t.generatingImage : t.btnGenWallpaper}
                  </span>
                </button>
              ) : (
                <p className="text-center text-xs font-bold text-[var(--muted)]">
                  呢部分需要拍立得相先可以生成桌布 ♡
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
