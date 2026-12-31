import { EventRecord } from '../../db/chekiDb';
import { ChekiListItem } from '../../db/chekiRepository';
import { isPendingPhoto } from './collectionMetrics';

export type StatsPeriod = 'all' | 'year' | 'month' | 'custom';

export interface StatsPeriodFilter {
  period: StatsPeriod;
  year: number;
  /** 1-12 */
  month: number;
  customStart?: string;
  customEnd?: string;
}

export interface MemberMilestone {
  number: number;
  eventDate: string;
  eventName: string;
  chekiId: string;
}

export interface MemberStat {
  name: string;
  groupName: string;
  count: number;
  pendingCount: number;
  sharePct: number;
  /** Competition rank (1, 2, 3, 4, 4, 4, 7) */
  rank: number;
  firstDate: string;
  latestDate: string;
  milestones: MemberMilestone[];
  chekis: ChekiListItem[];
}

export interface GroupStat {
  name: string;
  count: number;
  pendingCount: number;
  memberCount: number;
  sharePct: number;
  /** Competition rank (1, 2, 3, 4, 4, 4, 7) */
  rank: number;
}

export interface MonthlyStat {
  ym: string; // YYYY-MM
  label: string; // MM
  count: number;
}

export interface StatsSummary {
  totalChekis: number;
  completeChekis: number;
  pendingChekis: number;
  uniqueMembers: number;
  /** Calculated strictly from EventRecord entries (never inferred from Cheki count) */
  uniqueEvents: number;
  /** Calculated strictly from distinct EventRecord dates */
  activeDays: number;
  favoritesCount: number;
  members: MemberStat[];
  groups: GroupStat[];
  monthly: MonthlyStat[];
  topEvents: Array<{ name: string; count: number; date: string }>;
}

const MILESTONE_NUMBERS = [1, 10, 25, 50, 100, 200, 300, 500, 1000];

function normalizeFilter(filter: StatsPeriodFilter | StatsPeriod): StatsPeriodFilter {
  if (typeof filter !== 'string') return filter;
  const now = new Date();
  return {
    period: filter,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  };
}

export function matchesPeriod(dateStr: string, filterOrPeriod: StatsPeriodFilter | StatsPeriod): boolean {
  const f = normalizeFilter(filterOrPeriod);
  if (f.period === 'all') return true;
  const d = (dateStr || '').trim();
  if (!d) return false;
  if (f.period === 'year') {
    return d.startsWith(`${f.year}-`) || d === String(f.year);
  }
  if (f.period === 'month') {
    const ym = `${f.year}-${String(f.month).padStart(2, '0')}`;
    return d.startsWith(ym);
  }
  // custom range
  if (f.customStart && d < f.customStart) return false;
  if (f.customEnd && d > f.customEnd) return false;
  return true;
}

export function filterByPeriod(
  items: ChekiListItem[],
  filterOrPeriod: StatsPeriodFilter | StatsPeriod,
): ChekiListItem[] {
  const f = normalizeFilter(filterOrPeriod);
  if (f.period === 'all') return items;
  // Always use eventDate (activity/collection date), never photo-fill date
  return items.filter((it) => matchesPeriod(it.eventDate || '', f));
}

/** Assigns standard competition ranks (e.g. 1, 2, 3, 4, 4, 4, 7) to a descending-sorted list */
export function assignCompetitionRanks<T extends { count: number }>(
  sortedDesc: T[],
): Array<T & { rank: number }> {
  let prevCount: number | null = null;
  let prevRank = 0;
  return sortedDesc.map((item, idx) => {
    const rank = prevCount !== null && item.count === prevCount ? prevRank : idx + 1;
    prevCount = item.count;
    prevRank = rank;
    return { ...item, rank };
  });
}

export function computeStats(
  items: ChekiListItem[],
  filterOrPeriod: StatsPeriodFilter | StatsPeriod,
  events: EventRecord[] = [],
): StatsSummary {
  const filter = normalizeFilter(filterOrPeriod);
  const filtered = filterByPeriod(items, filter);
  const filteredEvents = events.filter((ev) => matchesPeriod(ev.date || '', filter));

  const totalChekis = filtered.length;
  let completeChekis = 0;
  let pendingChekis = 0;

  const memberMap = new Map<string, ChekiListItem[]>();
  const eventMap = new Map<string, { count: number; date: string }>();
  const monthMap = new Map<string, number>();
  let favoritesCount = 0;

  for (const item of filtered) {
    if (isPendingPhoto(item)) pendingChekis++;
    else completeChekis++;

    if (item.isFavorite) favoritesCount++;
    if (item.eventDate) {
      const ym = item.eventDate.slice(0, 7);
      if (ym.length === 7) {
        monthMap.set(ym, (monthMap.get(ym) ?? 0) + 1);
      }
    }

    const mKey = item.memberName.trim() || '—';
    const arr = memberMap.get(mKey) ?? [];
    arr.push(item);
    memberMap.set(mKey, arr);

    if (item.eventName.trim()) {
      const evKey = item.eventName.trim();
      const existing = eventMap.get(evKey);
      eventMap.set(evKey, {
        count: (existing?.count ?? 0) + 1,
        date: existing
          ? item.eventDate > existing.date
            ? item.eventDate
            : existing.date
          : item.eventDate,
      });
    }
  }

  // Meeting days & count come strictly from EventRecord (Spec 1.6)
  const eventDaySet = new Set<string>();
  for (const ev of filteredEvents) {
    if (ev.date) eventDaySet.add(ev.date);
  }

  // Build member stats & chronological milestones (total includes pending_photo)
  const rawMembers = Array.from(memberMap.entries())
    .map(([name, list]) => {
      const chrono = [...list].sort((a, b) => {
        if (a.eventDate !== b.eventDate) return a.eventDate.localeCompare(b.eventDate);
        return a.createdAt - b.createdAt;
      });

      const milestones: MemberMilestone[] = [];
      for (const num of MILESTONE_NUMBERS) {
        if (chrono.length >= num) {
          const rec = chrono[num - 1];
          milestones.push({
            number: num,
            eventDate: rec.eventDate,
            eventName: rec.eventName,
            chekiId: rec.id,
          });
        }
      }

      const pendingCount = list.filter((it) => isPendingPhoto(it)).length;
      const groupName = list.find((it) => it.groupName)?.groupName ?? '';
      return {
        name,
        groupName,
        count: list.length,
        pendingCount,
        sharePct: totalChekis > 0 ? Math.round((list.length / totalChekis) * 100) : 0,
        firstDate: chrono[0]?.eventDate ?? '',
        latestDate: chrono[chrono.length - 1]?.eventDate ?? '',
        milestones,
        chekis: list,
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const members: MemberStat[] = assignCompetitionRanks(rawMembers);

  // Build group stats
  const groupMap = new Map<string, { list: ChekiListItem[]; memberSet: Set<string> }>();
  for (const item of filtered) {
    const gKey = item.groupName.trim() || '個人 / 未分類';
    const entry = groupMap.get(gKey) ?? { list: [], memberSet: new Set<string>() };
    entry.list.push(item);
    if (item.memberName.trim()) entry.memberSet.add(item.memberName.trim());
    groupMap.set(gKey, entry);
  }
  const rawGroups = Array.from(groupMap.entries())
    .map(([name, { list, memberSet }]) => ({
      name,
      count: list.length,
      pendingCount: list.filter((it) => isPendingPhoto(it)).length,
      memberCount: memberSet.size,
      sharePct: totalChekis > 0 ? Math.round((list.length / totalChekis) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const groups: GroupStat[] = assignCompetitionRanks(rawGroups);

  const sortedMonths = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-8)
    .map(([ym, count]) => ({
      ym,
      label: ym.slice(5),
      count,
    }));

  const topEvents = Array.from(eventMap.entries())
    .map(([name, info]) => ({ name, count: info.count, date: info.date }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const namedMembersCount = members.filter((m) => m.name !== '—').length;

  return {
    totalChekis,
    completeChekis,
    pendingChekis,
    uniqueMembers: namedMembersCount,
    uniqueEvents: filteredEvents.length,
    activeDays: eventDaySet.size,
    favoritesCount,
    members,
    groups,
    monthly: sortedMonths,
    topEvents,
  };
}
