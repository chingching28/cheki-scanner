import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  ChevronRight,
  Loader2,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { saveOrShareImages } from '../export/exportImage';
import { generateChekiWallpaper, generateStatsShareCard } from './shareCardGenerator';
import { MemberStat, StatsPeriod, computeStats } from './statsEngine';

export const StatsView: React.FC = () => {
  const { t } = useT();
  const setScreen = useScanStore((s) => s.setScreen);

  const [records, setRecords] = useState<ChekiListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<StatsPeriod>('all');
  const [hashtags, setHashtags] = useState('#推藏 #ChekiScan');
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
      const subtitle = member ? `${member.name} · ${member.count} Chekis` : '推藏 OshiVault';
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
        <div className="mx-auto max-w-md space-y-4">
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
          ) : records.length === 0 ? (
            <div className="card flex flex-col items-center border-dashed py-8 text-center">
              <Mascot pose="hearts" size={92} />
              <p className="mt-3 max-w-xs text-xs font-semibold leading-relaxed text-[var(--muted)]">
                {t.statsEmptyHint}
              </p>
              <button
                type="button"
                onClick={() => setScreen('scan')}
                className="btn sm mt-4 max-w-[200px]"
              >
                {t.navScan}
              </button>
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
                <h2 className="round mt-1.5 text-[21px] font-black leading-snug">
                  {t.memoriesHeroSummary(summary.totalChekis, summary.activeDays)}
                </h2>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">{summary.totalChekis}</b>
                    <span className="text-[10.5px] font-black">{t.kpiTotal}</span>
                  </div>
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">{summary.uniqueEvents}</b>
                    <span className="text-[10.5px] font-black">{t.kpiEvents}</span>
                  </div>
                  <div className="rounded-2xl border-2 border-dashed border-white/65 bg-white/20 px-2 py-2 text-center">
                    <b className="round block text-[19px] font-black">{summary.favoritesCount}</b>
                    <span className="text-[10.5px] font-black">{t.filterFavorites}</span>
                  </div>
                </div>
              </div>

              {/* Period Segmented Switcher */}
              <div className="seg" role="group" aria-label="Period">
                {(['all', 'year', 'month'] as StatsPeriod[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={period === p ? 'on' : ''}
                  >
                    {p === 'all' ? t.periodAll : p === 'year' ? t.periodYear : t.periodMonth}
                  </button>
                ))}
              </div>

              {/* 4-Card Pastel KPI Strip */}
              <div className="grid grid-cols-4 gap-2">
                <div className="stat text-center">
                  <b>{summary.totalChekis}</b>
                  <span>{t.kpiTotal}</span>
                </div>
                <div className="stat butter text-center">
                  <b>{summary.uniqueMembers}</b>
                  <span>{t.kpiMembers}</span>
                </div>
                <div className="stat peach text-center">
                  <b>{summary.uniqueEvents}</b>
                  <span>{t.kpiEvents}</span>
                </div>
                <div className="stat mint text-center">
                  <b>{summary.activeDays}</b>
                  <span>{t.kpiDays}</span>
                </div>
              </div>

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

              {/* Member Leaderboard */}
              <section className="space-y-2">
                <p className="field-label mb-1">{t.sectionMemberRank}</p>
                {summary.members.map((m, idx) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedMember(m)}
                    className="card-white flex w-full items-center gap-3 text-left active:scale-[0.99] transition"
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white text-xs font-black shadow ${
                        idx === 0
                          ? 'bg-[var(--pink)] text-white'
                          : idx === 1
                            ? 'bg-[#f08a5c] text-white'
                            : 'bg-[var(--panel2)] text-[var(--muted)]'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="truncate text-[14.5px] font-black text-[var(--ink)]">
                          {m.name}
                        </span>
                        <span className="ml-2 text-sm font-black text-[var(--pink-deep)]">
                          {m.count}
                        </span>
                      </div>
                      <div className="progress mt-1.5">
                        <i style={{ width: `${Math.max(8, m.sharePct)}%` }} />
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                  </button>
                ))}
              </section>

              {/* Share & Wallpaper Studio */}
              <section className="card-white space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="round text-[16px] font-black text-[var(--ink)]">
                    {t.sectionShareStudio}
                  </h2>
                  <Sparkles className="h-4 w-4 text-[var(--pink-deep)]" />
                </div>

                <div className="note-box mint flex items-center gap-2 text-[12px]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{t.privacyAutoMasked}</span>
                </div>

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
                    disabled={generating !== null || summary.totalChekis === 0}
                    onClick={handleGenerateShareCard}
                    className="btn sm"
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
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <TabBar active="memories" />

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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
