import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Camera,
  ChevronRight,
  Globe,
  Grid,
  Loader2,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { LOCALE_LABELS } from '../../i18n/translations';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { saveOrShareImages } from '../export/exportImage';
import { generateChekiWallpaper, generateStatsShareCard } from './shareCardGenerator';
import { MemberStat, StatsPeriod, computeStats } from './statsEngine';

export const StatsView: React.FC = () => {
  const { t, locale, cycleLocale } = useT();
  const setScreen = useScanStore((s) => s.setScreen);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<StatsPeriod>('all');
  const [hashtags, setHashtags] = useState('#ChekiScan #推し活');
  const [selectedMember, setSelectedMember] = useState<MemberStat | null>(null);
  const [generating, setGenerating] = useState<'card' | 'wallpaper' | null>(null);

  useEffect(() => {
    void chekiRepository.listAll().then((list) => {
      setRecords(list);
      setLoading(false);
    });
  }, []);

  const summary = useMemo(() => computeStats(records, period), [records, period]);

  const periodLabel =
    period === 'all' ? t.periodAll : period === 'year' ? t.periodYear : t.periodMonth;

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
      const sourceList = member
        ? member.chekis
        : records.filter((r) => r.isFavorite).length >= 3
          ? records.filter((r) => r.isFavorite)
          : records;
      const ids = sourceList.slice(0, 9).map((r) => r.id);
      const subtitle = member ? `${member.name} · ${member.count} Chekis` : 'ChekiScan';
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
    <div className="flex h-full w-full flex-col bg-slate-950">
      {/* Header */}
      <div className="safe-top flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-pink-400" />
          <h1 className="text-base font-bold text-white">{t.statsTitle}</h1>
        </div>

        <button
          type="button"
          onClick={cycleLocale}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
        >
          <Globe className="h-3.5 w-3.5 text-sky-400" />
          <span>{LOCALE_LABELS[locale]}</span>
        </button>
      </div>

      {/* Period Filter */}
      {records.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/5">
          {(['all', 'year', 'month'] as StatsPeriod[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                period === p
                  ? 'bg-pink-500 text-white'
                  : 'bg-slate-900 text-slate-400 border border-white/10'
              }`}
            >
              {p === 'all' ? t.periodAll : p === 'year' ? t.periodYear : t.periodMonth}
            </button>
          ))}
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-pink-400" />
          </div>
        ) : records.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 rounded-2xl bg-slate-900 p-4 border border-white/10">
              <Sparkles className="h-9 w-9 text-pink-400" />
            </div>
            <p className="mb-6 max-w-xs text-xs text-slate-400 leading-relaxed">
              {t.statsEmptyHint}
            </p>
            <button
              type="button"
              onClick={() => setScreen('camera')}
              className="rounded-full bg-pink-500 px-6 py-2.5 text-sm font-semibold text-white"
            >
              {t.navScan}
            </button>
          </div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl bg-gradient-to-br from-pink-500/20 to-slate-900 p-3.5 border border-pink-500/30">
                <p className="text-[11px] text-pink-200">{t.kpiTotal}</p>
                <p className="mt-1 text-3xl font-extrabold text-white">{summary.totalChekis}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 p-3.5 border border-white/10">
                <p className="text-[11px] text-slate-400">{t.kpiMembers}</p>
                <p className="mt-1 text-3xl font-extrabold text-sky-400">{summary.uniqueMembers}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 p-3.5 border border-white/10">
                <p className="text-[11px] text-slate-400">{t.kpiEvents}</p>
                <p className="mt-1 text-3xl font-extrabold text-emerald-400">{summary.uniqueEvents}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 p-3.5 border border-white/10">
                <p className="text-[11px] text-slate-400">{t.kpiDays}</p>
                <p className="mt-1 text-3xl font-extrabold text-amber-300">{summary.activeDays}</p>
              </div>
            </div>

            {/* Member Leaderboard (clickable for Timeline & Milestones) */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-300">{t.sectionMemberRank}</h2>
              <div className="space-y-2">
                {summary.members.map((m, idx) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedMember(m)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-slate-900 p-3 border border-white/10 text-left active:scale-[0.99] transition"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                        idx === 0
                          ? 'bg-pink-500 text-white'
                          : idx === 1
                            ? 'bg-sky-500 text-white'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="truncate text-sm font-semibold text-white">
                          {m.name}
                        </span>
                        <span className="ml-2 text-sm font-bold text-pink-300">
                          {m.count}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-pink-500 to-sky-400"
                          style={{ width: `${Math.max(6, m.sharePct)}%` }}
                        />
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </button>
                ))}
              </div>
            </section>

            {/* Monthly Activity Bar Chart */}
            {summary.monthly.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-semibold text-slate-300">{t.sectionMonthlyTrend}</h2>
                <div className="rounded-2xl bg-slate-900 p-4 border border-white/10">
                  <div className="flex h-32 items-end justify-around gap-2">
                    {summary.monthly.map((mo) => (
                      <div key={mo.ym} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold text-slate-300">
                          {mo.count}
                        </span>
                        <div className="flex h-20 w-full items-end justify-center">
                          <div
                            className="w-full max-w-8 rounded-t-lg bg-gradient-to-t from-pink-500 to-sky-400 transition-all"
                            style={{
                              height: `${Math.max(10, Math.round((mo.count / maxMonthly) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500">{mo.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Share & Wallpaper Studio */}
            <section className="space-y-3 rounded-2xl bg-slate-900 p-4 border border-white/10">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">{t.sectionShareStudio}</h2>
                <Sparkles className="h-4 w-4 text-pink-400" />
              </div>

              <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300 border border-emerald-500/20">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t.privacyAutoMasked}</span>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  {t.fieldHashtags}
                </label>
                <input
                  type="text"
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10 focus:border-pink-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={generating !== null || summary.totalChekis === 0}
                  onClick={handleGenerateShareCard}
                  className="flex items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-xs font-semibold text-white shadow-lg shadow-pink-500/25 active:scale-95 transition disabled:opacity-50"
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
                  disabled={generating !== null || records.length === 0}
                  onClick={() => void handleGenerateWallpaper()}
                  className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-xs font-semibold text-slate-100 active:scale-95 transition disabled:opacity-50"
                >
                  {generating === 'wallpaper' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Smartphone className="h-4 w-4 text-sky-400" />
                  )}
                  <span>
                    {generating === 'wallpaper' ? t.generatingImage : t.btnGenWallpaper}
                  </span>
                </button>
              </div>
            </section>
          </>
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
          onClick={() => setScreen('gallery')}
          className="flex flex-col items-center gap-1 py-2.5 text-slate-400 hover:text-white"
        >
          <Grid className="h-5 w-5" />
          <span className="text-[11px] font-medium">{t.navAlbum}</span>
        </button>
        <button
          type="button"
          className="flex flex-col items-center gap-1 py-2.5 text-pink-400"
        >
          <BarChart3 className="h-5 w-5" />
          <span className="text-[11px] font-semibold">{t.navStats}</span>
        </button>
      </div>

      {/* Member Timeline & Milestones Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center p-0 sm:p-4">
          <div className="safe-bottom flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-white/10">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h2 className="text-base font-bold text-white">
                  {t.timelineTitle(selectedMember.name)}
                </h2>
                {selectedMember.groupName && (
                  <p className="text-xs text-slate-400">{selectedMember.groupName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-950 p-3 border border-white/10">
                  <p className="text-[10px] text-slate-400">{t.firstMetLabel}</p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    {selectedMember.firstDate || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-950 p-3 border border-white/10">
                  <p className="text-[10px] text-slate-400">{t.latestMetLabel}</p>
                  <p className="mt-0.5 text-sm font-semibold text-white">
                    {selectedMember.latestDate || '—'}
                  </p>
                </div>
              </div>

              {/* Milestones List */}
              <div className="space-y-3 border-l-2 border-pink-500/40 pl-4 ml-2">
                {selectedMember.milestones.map((ms) => (
                  <div key={ms.number} className="relative">
                    <span className="absolute -left-[25px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-pink-500 ring-4 ring-slate-900">
                      <Award className="h-2.5 w-2.5 text-white" />
                    </span>
                    <p className="text-xs font-bold text-pink-300">
                      {ms.number === 1 ? t.milestoneFirst : t.milestoneNth(ms.number)}
                    </p>
                    <p className="text-xs text-slate-200">
                      {ms.eventDate}
                      {ms.eventName ? ` · ${ms.eventName}` : ''}
                    </p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={generating !== null}
                onClick={() => void handleGenerateWallpaper(selectedMember)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-xs font-semibold text-white active:scale-95 transition disabled:opacity-50"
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
