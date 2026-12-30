import { EventRecord } from '../../db/chekiDb';
import { ChekiListItem } from '../../db/chekiRepository';
import { isPendingPhoto } from './collectionMetrics';

export type StatsPeriod = 'all' | 'year' | 'month';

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
  firstDate: string;
  latestDate: string;
  milestones: MemberMilestone[];
  chekis: ChekiListItem[];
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
  monthly: MonthlyStat[];
  topEvents: Array<{ name: string; count: number; date: string }>;
}

const MILESTONE_NUMBERS = [1, 10, 25, 50, 100, 200, 300, 500, 1000];

export function matchesPeriod(dateStr: string, period: StatsPeriod): boolean {
  if (period === 'all') return true;
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const ym = `${yyyy}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (period === 'year') return (dateStr || '').startsWith(yyyy);
  return (dateStr || '').startsWith(ym);
}

export function filterByPeriod(items: ChekiListItem[], period: StatsPeriod): ChekiListItem[] {
  if (period === 'all') return items;
  // Always use eventDate (activity/collection date), never photo-fill date
  return items.filter((it) => matchesPeriod(it.eventDate || '', period));
}

export function computeStats(
  items: ChekiListItem[],
  period: StatsPeriod,
  events: EventRecord[] = [],
): StatsSummary {
  const filtered = filterByPeriod(items, period);
  const filteredEvents = events.filter((ev) => matchesPeriod(ev.date || '', period));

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
  const members: MemberStat[] = Array.from(memberMap.entries())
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
    .sort((a, b) => b.count - a.count);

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
    monthly: sortedMonths,
    topEvents,
  };
}
