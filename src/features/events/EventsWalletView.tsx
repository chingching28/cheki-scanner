import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Hash,
  Images,
  Minus,
  Plus,
  Ticket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import {
  OshiSelectionValue,
  OshiSingleSelector,
} from '../../components/OshiSingleSelector';
import { TabBar } from '../../components/TabBar';
import {
  ChekiRecord,
  EventCategory,
  EventRecord,
  ExpenseCategory,
  ExpenseRecord,
  OshiProfile,
  TicketRecord,
  TicketType,
  chekiDb,
} from '../../db/chekiDb';
import { ChekiListItem, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { useSettingsStore } from '../../store/settingsStore';
import { ChekiDetailModal } from '../gallery/ChekiDetailModal';
import { PendingCardSheet } from '../gallery/PendingCardSheet';
import { QuickCountModal } from '../gallery/QuickCountModal';
import { isPendingPhoto } from '../stats/collectionMetrics';

const EventChekiThumb: React.FC<{
  item: ChekiListItem;
  onClick: () => void;
}> = ({ item, onClick }) => {
  const [url, setUrl] = useState<string | null>(null);
  const pending = isPendingPhoto(item);

  useEffect(() => {
    if (pending || !item.thumbBlob) return;
    const objUrl = URL.createObjectURL(item.thumbBlob);
    setUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [pending, item.thumbBlob]);

  if (pending) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex aspect-[54/86] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--pink)] bg-white p-1.5 text-center"
      >
        <span className="pill butter text-[9.5px]">待補相</span>
        <b className="mt-1.5 line-clamp-2 text-[11.5px] font-black text-[var(--ink)]">
          {item.memberName || item.groupName || '拍立得'}
        </b>
        <span className="mt-1 inline-flex items-center gap-0.5 text-[9.5px] font-black text-[var(--pink-deep)]">
          <Camera className="h-2.5 w-2.5" /> 補相
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col text-left active:scale-[0.98] transition"
    >
      <div className="thumb aspect-[54/86] w-full overflow-hidden">
        {url && (
          <img
            src={url}
            alt={item.memberName || 'cheki'}
            className="h-full w-full bg-[var(--panel2)] object-contain"
          />
        )}
      </div>
      <p className="mt-1 truncate text-[11.5px] font-black text-[var(--ink)]">
        {item.memberName || item.eventDate}
      </p>
    </button>
  );
};

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const EVENT_CAT_COLORS: Record<EventCategory, string> = {
  live: 'pink',
  cheki: 'sky',
  preorder: 'butter',
  lottery: 'mint',
  other: '',
};

const EXPENSE_CAT_LIST: ExpenseCategory[] = [
  'ticket',
  'cheki',
  'goods',
  'transport',
  'hotel',
  'food',
  'other',
];

const TICKET_TYPE_LIST: TicketType[] = ['cheki', 'point', 'video', 'other'];

const TICKET_TYPE_COLORS: Record<TicketType, string> = {
  cheki: 'pink',
  point: 'sky',
  video: 'butter',
  other: 'mint',
};

const CURRENCY_OPTIONS = ['HK$', '¥', 'NT$', '$'];

const EMPTY_OSHI_SEL: OshiSelectionValue = {
  mode: 'none',
  memberName: '',
  groupName: '',
};

export const EventsWalletView: React.FC = () => {
  const { t } = useT();
  const hideAmounts = useSettingsStore((s) => s.hideAmounts);
  const setHideAmounts = useSettingsStore((s) => s.setHideAmounts);
  const monthlyBudget = useSettingsStore((s) => s.monthlyBudget);
  const setMonthlyBudget = useSettingsStore((s) => s.setMonthlyBudget);
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);
  const setCurrencySymbol = useSettingsStore((s) => s.setCurrencySymbol);

  const calendarJumpMonth = useScanStore((s) => s.calendarJumpMonth);
  const setCalendarJumpMonth = useScanStore((s) => s.setCalendarJumpMonth);

  const [subTab, setSubTab] = useState<'events' | 'expense' | 'wallet'>('events');
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [chekis, setChekis] = useState<ChekiListItem[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);

  // Event / Day Photo Drawer
  const [inspectPhotos, setInspectPhotos] = useState<{
    title: string;
    date: string;
    eventId?: string;
    eventName?: string;
  } | null>(null);
  const [detailCheki, setDetailCheki] = useState<ChekiRecord | null>(null);
  const [pendingCheki, setPendingCheki] = useState<ChekiRecord | null>(null);

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Sync month if jumped from Gallery ("喺月曆睇")
  useEffect(() => {
    if (calendarJumpMonth) {
      setCalMonth(calendarJumpMonth);
      setSubTab('events');
      setCalendarJumpMonth(null);
    }
  }, [calendarJumpMonth, setCalendarJumpMonth]);

  // Quick-Count shortcut from Calendar
  const [quickCountTarget, setQuickCountTarget] = useState<{
    date: string;
    eventId?: string;
    eventName?: string;
  } | null>(null);

  // Add Event state (single-source OshiSingleSelector — no dual group input)
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayStr);
  const [evVenue, setEvVenue] = useState('');
  const [evNote, setEvNote] = useState('');
  const [evCategory, setEvCategory] = useState<EventCategory>('live');
  const [evOshiSel, setEvOshiSel] = useState<OshiSelectionValue>(EMPTY_OSHI_SEL);

  // Add Expense state
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [exCat, setExCat] = useState<ExpenseCategory>('cheki');
  const [exTitle, setExTitle] = useState('');
  const [exDate, setExDate] = useState(todayStr);
  const [exUnitPrice, setExUnitPrice] = useState('');
  const [exQty, setExQty] = useState('1');
  const [exOshiSel, setExOshiSel] = useState<OshiSelectionValue>(EMPTY_OSHI_SEL);
  const [exEventId, setExEventId] = useState('');
  const [exNote, setExNote] = useState('');
  const [exCreatePending, setExCreatePending] = useState(true);

  // Budget & Cheki calculator state
  const [showBudgetSheet, setShowBudgetSheet] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget || ''));
  const [chekiUnitCalc, setChekiUnitCalc] = useState('100');

  // Add Ticket state
  const [showAddTicket, setShowAddTicket] = useState(false);
  const [tkType, setTkType] = useState<TicketType>('cheki');
  const [tkTitle, setTkTitle] = useState('');
  const [tkOshiSel, setTkOshiSel] = useState<OshiSelectionValue>(EMPTY_OSHI_SEL);
  const [tkUnit, setTkUnit] = useState('張');
  const [tkBalance, setTkBalance] = useState('1');
  const [tkExpires, setTkExpires] = useState('');

  const refresh = useCallback(async () => {
    const [evs, tks, chkList, exps, oshiList] = await Promise.all([
      chekiDb.events.orderBy('date').reverse().toArray(),
      chekiDb.tickets.orderBy('createdAt').reverse().toArray(),
      chekiRepository.listAll(),
      chekiDb.expenses.orderBy('date').reverse().toArray(),
      chekiDb.oshis.orderBy('createdAt').toArray(),
    ]);
    setEvents(evs);
    setTickets(tks);
    setExpenses(exps);
    setChekis(chkList);
    setOshis(oshiList);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const formatMoney = (amount: number) => {
    if (hideAmounts) return `${currencySymbol} ****`;
    return `${currencySymbol} ${amount.toLocaleString()}`;
  };

  // Distinct date maps for complete vs pending Chekis (Spec 2.2)
  const { completeByDate, pendingByDate } = useMemo(() => {
    const comp = new Map<string, number>();
    const pend = new Map<string, number>();
    for (const c of chekis) {
      const key = c.eventDate || toLocalDateStr(new Date(c.createdAt));
      if (isPendingPhoto(c)) {
        pend.set(key, (pend.get(key) ?? 0) + 1);
      } else {
        comp.set(key, (comp.get(key) ?? 0) + 1);
      }
    }
    return { completeByDate: comp, pendingByDate: pend };
  }, [chekis]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventRecord[]>();
    for (const ev of events) {
      const arr = map.get(ev.date) ?? [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [events]);

  const expenseSumByEvent = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of expenses) {
      if (ex.eventId) {
        map.set(ex.eventId, (map.get(ex.eventId) ?? 0) + ex.totalAmount);
      }
    }
    return map;
  }, [expenses]);

  // Shared month key for Calendar & Spending (Spec 2.2)
  const monthKey = `${calMonth.year}-${String(calMonth.month + 1).padStart(2, '0')}`;
  const monthExpenses = useMemo(
    () => expenses.filter((ex) => ex.date.startsWith(monthKey)),
    [expenses, monthKey],
  );

  // Exclude Chekis whose countBatchId is already linked to an ExpenseRecord (zero double-counting!)
  const coveredBatchIds = useMemo(() => {
    const set = new Set<string>();
    for (const ex of expenses) {
      if (ex.countBatchId) set.add(ex.countBatchId);
    }
    return set;
  }, [expenses]);

  const oshiDefaultPriceByName = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of oshis) {
      if (o.name.trim() && typeof o.defaultPrice === 'number' && o.defaultPrice >= 0) {
        map.set(o.name.trim(), o.defaultPrice);
      }
    }
    return map;
  }, [oshis]);

  const monthPricedChekis = useMemo(
    () =>
      chekis
        .map((c) => {
          const explicit = typeof c.price === 'number' ? c.price : undefined;
          const fallback = c.memberName.trim()
            ? oshiDefaultPriceByName.get(c.memberName.trim())
            : undefined;
          const resolvedPrice = explicit !== undefined ? explicit : fallback;
          const usedDefault = explicit === undefined && fallback !== undefined;
          return { record: c, resolvedPrice: resolvedPrice ?? 0, usedDefault };
        })
        .filter(({ record: c, resolvedPrice }) => {
          const d = c.eventDate || toLocalDateStr(new Date(c.createdAt));
          if (!d.startsWith(monthKey)) return false;
          if (resolvedPrice <= 0) return false;
          if (c.countBatchId && coveredBatchIds.has(c.countBatchId)) return false;
          return true;
        })
        .sort((a, b) => (b.record.eventDate || '').localeCompare(a.record.eventDate || '')),
    [chekis, monthKey, coveredBatchIds, oshiDefaultPriceByName],
  );

  const monthChekiSpent = useMemo(
    () => monthPricedChekis.reduce((sum, item) => sum + item.resolvedPrice, 0),
    [monthPricedChekis],
  );
  const monthSpentTotal = useMemo(
    () => monthExpenses.reduce((sum, ex) => sum + ex.totalAmount, 0) + monthChekiSpent,
    [monthExpenses, monthChekiSpent],
  );
  const monthSpentByCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const ex of monthExpenses) {
      map.set(ex.category, (map.get(ex.category) ?? 0) + ex.totalAmount);
    }
    if (monthChekiSpent > 0) {
      map.set('cheki', (map.get('cheki') ?? 0) + monthChekiSpent);
    }
    return map;
  }, [monthExpenses, monthChekiSpent]);

  const calendarCells = useMemo(() => {
    const { year, month } = calMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, dateStr: null });
    const mm = String(month + 1).padStart(2, '0');
    for (let d = 1; d <= daysInMonth; d++) {
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [calMonth]);

  const isCurrentMonth = useMemo(() => {
    const now = new Date();
    return calMonth.year === now.getFullYear() && calMonth.month === now.getMonth();
  }, [calMonth]);

  const shiftMonth = (delta: number) => {
    setCalMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
    setSelectedDate(null);
  };

  const jumpToToday = () => {
    const now = new Date();
    setCalMonth({ year: now.getFullYear(), month: now.getMonth() });
    setSelectedDate(todayStr);
  };

  const openAddEventForDate = (date?: string) => {
    setEvDate(date ?? selectedDate ?? todayStr);
    setEvOshiSel(EMPTY_OSHI_SEL);
    setShowAddEvent(true);
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await chekiDb.events.put({
      id: `ev_${Date.now()}`,
      createdAt: Date.now(),
      title: evTitle.trim(),
      groupName: evOshiSel.groupName.trim() || evOshiSel.memberName.trim(),
      date: evDate,
      venue: evVenue.trim(),
      note: evNote.trim(),
      category: evCategory,
      oshiId: evOshiSel.oshiId || undefined,
      status: evDate >= todayStr ? 'upcoming' : 'done',
    });
    setEvTitle('');
    setEvVenue('');
    setEvNote('');
    setEvOshiSel(EMPTY_OSHI_SEL);
    setShowAddEvent(false);
    const parts = evDate.split('-').map(Number);
    if (parts.length === 3 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      setCalMonth({ year: parts[0], month: parts[1] - 1 });
      setSelectedDate(evDate);
    }
    await refresh();
  };

  const handleDeleteEvent = async (id: string) => {
    await chekiDb.events.delete(id);
    await refresh();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const unit = Math.max(0, parseFloat(exUnitPrice) || 0);
    const qty = Math.max(1, parseInt(exQty, 10) || 1);
    const total = Math.round(unit * qty * 100) / 100;
    const linkedEv = events.find((ev) => ev.id === exEventId);

    // Spec 1.7: If category is Cheki and "同時建立待補相記錄" is ON, create N pending records linked by countBatchId
    if (exCat === 'cheki' && exCreatePending) {
      await chekiRepository.createPendingBatch({
        quantity: qty,
        memberName: exOshiSel.memberName,
        groupName: exOshiSel.groupName,
        oshiId: exOshiSel.oshiId,
        eventDate: exDate,
        eventId: linkedEv?.id,
        eventName: linkedEv?.title ?? '',
        itemType: 'cheki',
        memo: exNote.trim(),
        unitPrice: unit,
        createExpense: true,
      });
    } else {
      await chekiDb.expenses.put({
        id: `ex_${Date.now()}`,
        createdAt: Date.now(),
        date: exDate,
        category: exCat,
        title: exTitle.trim() || t.expenseCategories[exCat],
        unitPrice: unit,
        quantity: qty,
        totalAmount: total,
        oshiId: exOshiSel.oshiId,
        oshiName: exOshiSel.memberName || exOshiSel.groupName || undefined,
        eventId: linkedEv?.id,
        eventTitle: linkedEv?.title,
        note: exNote.trim() || undefined,
      });
    }

    setExTitle('');
    setExUnitPrice('');
    setExQty('1');
    setExNote('');
    setExOshiSel(EMPTY_OSHI_SEL);
    setShowAddExpense(false);
    await refresh();
  };

  const handleDeleteExpense = async (ex: ExpenseRecord) => {
    if (ex.countBatchId) {
      const linkedCount = await chekiDb.chekis
        .where('countBatchId')
        .equals(ex.countBatchId)
        .count();
      if (linkedCount > 0) {
        if (
          !window.confirm(
            `此記帳關聯咗 ${linkedCount} 張拍立得收藏（刪除記帳唔會自動刪除收藏）。確定只刪除呢筆記帳？`,
          )
        ) {
          return;
        }
      }
    }
    await chekiDb.expenses.delete(ex.id);
    await refresh();
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    setMonthlyBudget(Math.max(0, parseFloat(budgetDraft) || 0));
    setShowBudgetSheet(false);
  };

  const handleAddTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle = tkTitle.trim() || t.walletTypes[tkType];
    const bal = Math.max(0, parseInt(tkBalance, 10) || 0);
    await chekiDb.tickets.put({
      id: `tk_${Date.now()}`,
      createdAt: Date.now(),
      ticketType: tkType,
      title: resolvedTitle,
      oshiId: tkOshiSel.oshiId || undefined,
      memberName: tkOshiSel.memberName.trim() || undefined,
      groupName: tkOshiSel.groupName.trim(),
      unit: tkUnit.trim() || (tkType === 'point' ? 'pt' : '張'),
      balance: bal,
      expiresAt: tkExpires,
      history: bal > 0 ? [{ at: Date.now(), delta: bal }] : [],
    });
    setTkType('cheki');
    setTkTitle('');
    setTkOshiSel(EMPTY_OSHI_SEL);
    setTkUnit('張');
    setTkBalance('1');
    setTkExpires('');
    setShowAddTicket(false);
    await refresh();
  };

  const handleStepTicket = async (ticket: TicketRecord, delta: number) => {
    const nextBal = Math.max(0, ticket.balance + delta);
    if (nextBal === ticket.balance) return;
    await chekiDb.tickets.update(ticket.id, {
      balance: nextBal,
      history: [...ticket.history.slice(-19), { at: Date.now(), delta }],
    });
    await refresh();
  };

  const handleDeleteTicket = async (id: string) => {
    await chekiDb.tickets.delete(id);
    await refresh();
  };

  const upcomingEvents = events.filter((e) => e.date >= todayStr);
  const pastEvents = events.filter((e) => e.date < todayStr);
  const selectedDayEvents = selectedDate ? (eventsByDate.get(selectedDate) ?? []) : [];
  const selectedDayComplete = selectedDate ? (completeByDate.get(selectedDate) ?? 0) : 0;
  const selectedDayPending = selectedDate ? (pendingByDate.get(selectedDate) ?? 0) : 0;

  const remainingBudget = monthlyBudget > 0 ? monthlyBudget - monthSpentTotal : 0;
  const chekiUnitNum = Math.max(1, parseFloat(chekiUnitCalc) || 100);
  const canTakeChekis = remainingBudget > 0 ? Math.floor(remainingBudget / chekiUnitNum) : 0;

  // Spec 2.6: Hide top-right + button when active sub-tab is empty (no twin buttons!)
  const showHeaderAddBtn =
    (subTab === 'events' && events.length > 0) ||
    (subTab === 'expense' && (monthExpenses.length > 0 || monthPricedChekis.length > 0)) ||
    (subTab === 'wallet' && tickets.length > 0);

  const renderEventCard = (ev: EventRecord, opts?: { muted?: boolean; hideDate?: boolean }) => {
    const cat = ev.category ?? 'live';
    const cost = expenseSumByEvent.get(ev.id) ?? 0;
    const dayPhotoCount =
      (completeByDate.get(ev.date) ?? 0) + (pendingByDate.get(ev.date) ?? 0);
    return (
      <div
        key={ev.id}
        role="button"
        tabIndex={0}
        onClick={() =>
          setInspectPhotos({
            title: ev.groupName ? `${ev.groupName} · ${ev.title}` : ev.title,
            date: ev.date,
            eventId: ev.id,
            eventName: ev.title,
          })
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setInspectPhotos({
              title: ev.groupName ? `${ev.groupName} · ${ev.title}` : ev.title,
              date: ev.date,
              eventId: ev.id,
              eventName: ev.title,
            });
          }
        }}
        className={`${opts?.muted ? 'card' : 'card-white'} cursor-pointer space-y-1.5 transition active:scale-[0.99]`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className={`pill ${EVENT_CAT_COLORS[cat]}`}>
                {t.eventCategories[cat]}
              </span>
              {dayPhotoCount > 0 && (
                <span className="pill sky inline-flex items-center gap-1">
                  <Images className="h-3 w-3" />
                  {dayPhotoCount} 張相
                </span>
              )}
              {cost > 0 && <span className="pill butter">{formatMoney(cost)}</span>}
            </div>
            <b className="text-[15px] font-black text-[var(--ink)]">
              {ev.groupName ? `${ev.groupName} · ` : ''}
              {ev.title}
            </b>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleDeleteEvent(ev.id);
            }}
            className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
        {(!opts?.hideDate || ev.venue) && (
          <p className="text-xs font-semibold text-[var(--muted)]">
            {!opts?.hideDate ? ev.date : ''}
            {!opts?.hideDate && ev.venue ? ' · ' : ''}
            {ev.venue}
          </p>
        )}
        {ev.note && <p className="text-xs font-semibold text-[var(--ink)]">{ev.note}</p>}
      </div>
    );
  };

  // Photos matching the inspected Event / Day (same eventId OR same date)
  const inspectedPhotos = useMemo(() => {
    if (!inspectPhotos) return [];
    return chekis.filter(
      (c) =>
        (inspectPhotos.eventId && c.eventId === inspectPhotos.eventId) ||
        c.eventDate === inspectPhotos.date,
    );
  }, [inspectPhotos, chekis]);

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-3.5">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.eventsTitle}</h1>
              <p>活動月曆、記帳同特典券錢包</p>
            </div>
            {showHeaderAddBtn && (
              <button
                type="button"
                onClick={() => {
                  if (subTab === 'events') openAddEventForDate();
                  else if (subTab === 'expense') {
                    setExDate(todayStr);
                    setExOshiSel(EMPTY_OSHI_SEL);
                    setShowAddExpense(true);
                  } else {
                    setTkOshiSel(EMPTY_OSHI_SEL);
                    setShowAddTicket(true);
                  }
                }}
                aria-label={
                  subTab === 'events'
                    ? t.eventsAddBtn
                    : subTab === 'expense'
                      ? t.expenseAddBtn
                      : t.walletAddBtn
                }
                className="iconbtn"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* 3 Sub-tabs: Calendar | Private Spending | Ticket Wallet */}
          <div className="seg">
            <button
              type="button"
              onClick={() => setSubTab('events')}
              className={subTab === 'events' ? 'on' : ''}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{t.eventsTabList}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('expense')}
              className={subTab === 'expense' ? 'on' : ''}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>{t.eventsTabExpense}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('wallet')}
              className={subTab === 'wallet' ? 'on' : ''}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>
                {t.eventsTabWallet} ({tickets.length}種)
              </span>
            </button>
          </div>

          {/* TAB 1: SINGLE CALENDAR (Events + Complete Chekis + Pending Chekis) */}
          {subTab === 'events' && (
            <div className="space-y-3.5">
              <div className="card-white space-y-2.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="iconbtn"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="round text-[16px] font-black text-[var(--ink)]">
                      {calMonth.year} / {String(calMonth.month + 1).padStart(2, '0')}
                    </span>
                    {!isCurrentMonth && (
                      <button
                        type="button"
                        onClick={jumpToToday}
                        className="pill pink cursor-pointer border-0"
                      >
                        {t.eventsToday}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="iconbtn"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Weekday Headers + Day Cells */}
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-black text-[var(--muted)]">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                  {calendarCells.map((cell, idx) => {
                    if (!cell.day || !cell.dateStr) {
                      return <div key={idx} className="h-11" />;
                    }
                    const dayEvs = eventsByDate.get(cell.dateStr) ?? [];
                    const dayComp = completeByDate.get(cell.dateStr) ?? 0;
                    const dayPend = pendingByDate.get(cell.dateStr) ?? 0;
                    const isSelected = selectedDate === cell.dateStr;
                    const isToday = cell.dateStr === todayStr;

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() =>
                          setSelectedDate((prev) =>
                            prev === cell.dateStr ? null : cell.dateStr,
                          )
                        }
                        className={`relative flex h-11 flex-col items-center justify-center rounded-2xl border-2 transition ${
                          isSelected
                            ? 'border-[var(--pink-deep)] bg-[var(--pink)] text-white shadow-[0_2px_0_var(--pink-deep)]'
                            : dayEvs.length > 0
                              ? 'border-[var(--pink)] bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                              : isToday
                                ? 'border-[var(--pink-deep)] bg-[var(--panel2)] text-[var(--ink)]'
                                : 'border-transparent bg-[var(--panel2)] text-[var(--ink)] hover:border-[var(--line)]'
                        }`}
                      >
                        <span className="text-xs font-black leading-none">{cell.day}</span>
                        {(dayEvs.length > 0 || dayComp > 0 || dayPend > 0) && (
                          <span className="mt-1 flex items-center gap-0.5">
                            {dayEvs.length > 0 && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? 'bg-white' : 'bg-[var(--pink-deep)]'
                                }`}
                              />
                            )}
                            {dayComp > 0 && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? 'bg-white/80' : 'bg-[var(--sky-deep)]'
                                }`}
                              />
                            )}
                            {dayPend > 0 && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? 'bg-[#ffe68a]' : 'bg-[#e5a00d]'
                                }`}
                              />
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* 3-dot Legend: Event / Complete Cheki / Pending Cheki */}
                <div className="flex items-center justify-end gap-3 pt-0.5 text-[10.5px] font-bold text-[var(--muted)]">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--pink-deep)]" />
                    {t.eventsLegendEvent}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--sky-deep)]" />
                    已有相
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#e5a00d]" />
                    待補相
                  </span>
                </div>
              </div>

              {/* Selected Date Detail Panel (does NOT repeat date on cards; includes Quick-Count shortcut!) */}
              {selectedDate ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="field-label m-0">{selectedDate}</p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setQuickCountTarget({
                            date: selectedDate,
                            eventId: selectedDayEvents[0]?.id,
                            eventName: selectedDayEvents[0]?.title,
                          })
                        }
                        className="pill butter cursor-pointer border-0"
                      >
                        <Hash className="h-3 w-3" />
                        <span>記低今日張數</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddEventForDate(selectedDate)}
                        className="pill pink cursor-pointer border-0"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{t.eventsAddBtn}</span>
                      </button>
                    </div>
                  </div>

                  {(selectedDayComplete > 0 || selectedDayPending > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        setInspectPhotos({
                          title: `${selectedDate} 全部拍立得`,
                          date: selectedDate,
                          eventId: selectedDayEvents[0]?.id,
                          eventName: selectedDayEvents[0]?.title,
                        })
                      }
                      className="flex w-full items-center justify-between rounded-2xl border-2 border-[var(--line)] bg-[var(--sky-soft)] px-3.5 py-2 text-left text-xs font-extrabold text-[var(--sky-deep)] active:scale-[0.99]"
                    >
                      <span>
                        呢日共 {selectedDayComplete + selectedDayPending} 張拍立得
                        {selectedDayPending > 0 ? `（含 ${selectedDayPending} 張待補相）` : ''} ♡
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-black">
                        睇全部相 <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  )}

                  {selectedDayEvents.length === 0 ? (
                    <div className="card flex flex-col items-center border-dashed py-5 text-center">
                      <p className="text-xs font-bold text-[var(--muted)]">
                        {t.eventsNoEventsOnDate}
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddEventForDate(selectedDate)}
                        className="btn sm mt-3 max-w-[220px]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{t.eventsAddOnDate(selectedDate)}</span>
                      </button>
                    </div>
                  ) : (
                    selectedDayEvents.map((ev) => renderEventCard(ev, { hideDate: true }))
                  )}
                </div>
              ) : events.length === 0 ? (
                <div className="card flex flex-col items-center border-dashed py-6 text-center">
                  <Mascot pose="guide" size={76} />
                  <b className="mt-1.5 text-[14.5px] font-black text-[var(--ink)]">
                    {t.eventsEmptyTitle}
                  </b>
                  <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                    {t.eventsEmptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddEventForDate(todayStr)}
                    className="btn sm mt-3.5 max-w-[200px]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.eventsAddBtn}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {upcomingEvents.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="field-label m-0">{t.eventsUpcoming}</p>
                      {upcomingEvents.map((ev) => renderEventCard(ev))}
                    </div>
                  )}

                  {pastEvents.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="field-label m-0">{t.eventsPast}</p>
                      {pastEvents.map((ev) => renderEventCard(ev, { muted: true }))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PRIVATE EXPENSE & BUDGET TRACKER (Synced month with Calendar!) */}
          {subTab === 'expense' && (
            <div className="space-y-3.5">
              <div className="card-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="iconbtn"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <span className="round text-[16px] font-black text-[var(--ink)]">
                    {calMonth.year} / {String(calMonth.month + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="iconbtn"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex items-end justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[var(--muted)]">
                      {t.expenseMonthSpent}
                    </span>
                    <div className="round mt-0.5 text-[28px] font-black leading-tight text-[var(--ink)]">
                      {formatMoney(monthSpentTotal)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHideAmounts(!hideAmounts)}
                    className="chip min-h-[34px] px-3 py-1 text-xs"
                  >
                    {hideAmounts ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t.expenseShowToggle}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>{t.expenseHideToggle}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Monthly Budget Bar */}
                <button
                  type="button"
                  onClick={() => {
                    setBudgetDraft(monthlyBudget ? String(monthlyBudget) : '');
                    setShowBudgetSheet(true);
                  }}
                  className="w-full rounded-2xl border-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-3.5 py-2.5 text-left transition active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-[var(--muted)]">{t.expenseBudgetLabel}</span>
                    <span className="text-[var(--pink-deep)]">
                      {monthlyBudget > 0 ? formatMoney(monthlyBudget) : t.expenseBudgetUnset}
                    </span>
                  </div>
                  {monthlyBudget > 0 && (
                    <>
                      <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.round((monthSpentTotal / monthlyBudget) * 100))}%`,
                            background:
                              monthSpentTotal > monthlyBudget ? '#e2446d' : 'var(--pink)',
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] font-bold text-[var(--muted)]">
                        {remainingBudget >= 0
                          ? t.expenseBudgetRemaining(formatMoney(remainingBudget))
                          : t.expenseBudgetOver(formatMoney(Math.abs(remainingBudget)))}
                      </p>
                    </>
                  )}
                </button>

                {/* Category Breakdown Chips */}
                {(monthExpenses.length > 0 || monthPricedChekis.length > 0) && (
                  <div className="flex flex-wrap gap-1.5">
                    {EXPENSE_CAT_LIST.filter((c) => (monthSpentByCategory.get(c) ?? 0) > 0).map(
                      (c) => (
                        <span key={c} className="pill pink">
                          {t.expenseCategories[c]} · {formatMoney(monthSpentByCategory.get(c) ?? 0)}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </div>

              {/* Venue Cheki Calculator */}
              {monthlyBudget > 0 && (
                <div className="card space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[var(--ink)]">
                    <Calculator className="h-4 w-4 text-[var(--pink-deep)]" />
                    <span>{t.expenseChekiCalcTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-bold text-[var(--muted)]">
                      {t.expenseChekiUnitLabel} ({currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={chekiUnitCalc}
                      onChange={(e) => setChekiUnitCalc(e.target.value)}
                      className="input w-24 py-1.5 text-center text-xs"
                    />
                    <span className="ml-auto rounded-full bg-[var(--pink-soft)] px-3 py-1 text-xs font-black text-[var(--pink-deep)]">
                      {hideAmounts ? '****' : t.expenseChekiCanTake(canTakeChekis)}
                    </span>
                  </div>
                </div>
              )}

              {/* Expense List */}
              {monthExpenses.length === 0 && monthPricedChekis.length === 0 ? (
                <div className="card flex flex-col items-center border-dashed py-7 text-center">
                  <Mascot pose="proud" size={76} />
                  <b className="mt-1.5 text-[14.5px] font-black text-[var(--ink)]">
                    {t.expenseEmptyTitle}
                  </b>
                  <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                    {t.expenseEmptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setExDate(todayStr);
                      setExOshiSel(EMPTY_OSHI_SEL);
                      setShowAddExpense(true);
                    }}
                    className="btn sm mt-3.5 max-w-[200px]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.expenseAddBtn}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {monthPricedChekis.length > 0 && (
                    <div className="space-y-2">
                      <p className="field-label m-0">
                        {t.expenseAutoChekiSection(monthPricedChekis.length)}
                      </p>
                      {monthPricedChekis.map(({ record: c, resolvedPrice, usedDefault }) => (
                        <div
                          key={`chk_ex_${c.id}`}
                          className="card flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="pill mint">{t.expenseAutoBadge}</span>
                              {usedDefault && <span className="pill butter">預設價</span>}
                              <span className="pill pink">{t.expenseCategories.cheki}</span>
                              {c.memberName && <span className="pill sky">{c.memberName}</span>}
                            </div>
                            <b className="block truncate text-[14px] font-black text-[var(--ink)]">
                              {c.groupName ? `${c.groupName} · ` : ''}
                              {c.memberName || t.expenseCategories.cheki}
                            </b>
                            <p className="text-[11px] font-semibold text-[var(--muted)]">
                              {c.eventDate}
                              {c.eventName ? ` · ${c.eventName}` : ''}
                            </p>
                          </div>
                          <b className="round shrink-0 text-[15px] font-black text-[var(--pink-deep)]">
                            {formatMoney(resolvedPrice)}
                          </b>
                        </div>
                      ))}
                    </div>
                  )}

                  {monthExpenses.length > 0 && (
                    <div className="space-y-2">
                      {monthExpenses.map((ex) => (
                        <div key={ex.id} className="card-white flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="pill pink">{t.expenseCategories[ex.category]}</span>
                              {ex.oshiName && <span className="pill sky">{ex.oshiName}</span>}
                              {ex.countBatchId && <span className="pill mint">已連收藏</span>}
                            </div>
                            <b className="block truncate text-[14.5px] font-black text-[var(--ink)]">
                              {ex.title}
                              {ex.quantity > 1 && (
                                <span className="ml-1 text-xs font-bold text-[var(--muted)]">
                                  ×{ex.quantity}（買咗）
                                </span>
                              )}
                            </b>
                            <p className="text-[11px] font-semibold text-[var(--muted)]">
                              {ex.date}
                              {ex.eventTitle ? ` · ${ex.eventTitle}` : ''}
                            </p>
                            {ex.note && (
                              <p className="text-xs font-semibold text-[var(--ink)]">{ex.note}</p>
                            )}
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <b className="round text-[15px] font-black text-[var(--pink-deep)]">
                              {formatMoney(ex.totalAmount)}
                            </b>
                            <button
                              type="button"
                              onClick={() => void handleDeleteExpense(ex)}
                              className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TICKET WALLET (Only counts remaining tickets/points, distinct from Cheki count) */}
          {subTab === 'wallet' && (
            <div className="space-y-3">
              <div className="mascot-row">
                <Mascot pose="proud" size={54} />
                <div className="bubble tail-left text-[12px]">{t.walletBubble}</div>
              </div>

              {tickets.length === 0 ? (
                <div className="card flex flex-col items-center border-dashed py-8 text-center">
                  <Mascot pose="empty" size={84} />
                  <b className="mt-2 text-[15px] font-black text-[var(--ink)]">
                    {t.walletEmptyTitle}
                  </b>
                  <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                    {t.walletEmptyDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTkOshiSel(EMPTY_OSHI_SEL);
                      setShowAddTicket(true);
                    }}
                    className="btn sm mt-4 max-w-[200px]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.walletAddBtn}</span>
                  </button>
                </div>
              ) : (
                tickets.map((tk) => {
                  const last = tk.history[tk.history.length - 1];
                  const tkTypeVal: TicketType = tk.ticketType ?? 'other';
                  const matchedOshi = tk.oshiId
                    ? oshis.find((o) => o.id === tk.oshiId)
                    : tk.memberName
                      ? oshis.find((o) => o.name.trim() === tk.memberName?.trim())
                      : undefined;
                  const oshiDisplayName = tk.memberName?.trim() || matchedOshi?.name?.trim() || '';
                  const isWholeGroup = !oshiDisplayName && Boolean(tk.groupName.trim());
                  const primaryOwner = oshiDisplayName
                    ? oshiDisplayName
                    : isWholeGroup
                      ? `${tk.groupName.trim()}（整團）`
                      : '';
                  return (
                    <div key={tk.id} className="card-white space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <span className={`pill ${TICKET_TYPE_COLORS[tkTypeVal]}`}>
                              {t.walletTypes[tkTypeVal]}
                            </span>
                            {oshiDisplayName ? (
                              <span className="pill sky inline-flex items-center gap-1">
                                {matchedOshi?.color && (
                                  <span
                                    className="inline-block h-2 w-2 rounded-full"
                                    style={{ background: matchedOshi.color }}
                                  />
                                )}
                                {oshiDisplayName}
                                {tk.groupName ? `（${tk.groupName}）` : ''}
                              </span>
                            ) : isWholeGroup ? (
                              <span className="pill peach">整團 · {tk.groupName}</span>
                            ) : null}
                            <span className={`pill ${tk.expiresAt ? 'butter' : 'mint'}`}>
                              {tk.expiresAt
                                ? `${tk.expiresAt} ${t.walletExpires}`
                                : t.walletNoExpiry}
                            </span>
                            {last && (
                              <span className="text-[11px] font-bold text-[var(--muted)]">
                                {t.walletRecentLog(last.delta)}
                              </span>
                            )}
                          </div>
                          <b className="text-[15px] font-black text-[var(--ink)]">
                            {primaryOwner ? `${primaryOwner} · ` : ''}
                            {tk.title}
                          </b>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTicket(tk.id)}
                          className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-black text-[var(--muted)]">剩餘</span>
                        <span className="round text-[32px] font-black leading-none text-[var(--ink)]">
                          {tk.balance}
                        </span>
                        <span className="text-sm font-black text-[var(--muted)]">{tk.unit}</span>

                        <div className="ml-auto flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleStepTicket(tk, -1)}
                            aria-label="Decrease"
                            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--line)] bg-[var(--panel2)] text-[var(--ink)] shadow-[0_3px_0_var(--line)] active:translate-y-0.5"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStepTicket(tk, 1)}
                            aria-label="Increase"
                            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--pink)] bg-[var(--pink)] text-white shadow-[0_3px_0_var(--pink-deep)] active:translate-y-0.5"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Event / Day Photos Sheet (tap any Live card or Day Cheki banner to view all photos on that day!) */}
      {inspectPhotos && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="round truncate text-[17px] font-black text-[var(--ink)]">
                  {inspectPhotos.title}
                </h2>
                <p className="text-[11px] font-semibold text-[var(--muted)]">
                  {inspectPhotos.date} · 共 {inspectedPhotos.length} 張拍立得
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPhotos(null)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="scroll-area flex-1 space-y-3 overflow-y-auto p-5">
              {inspectedPhotos.length === 0 ? (
                <div className="card flex flex-col items-center border-dashed py-6 text-center">
                  <Mascot pose="empty" size={74} />
                  <p className="mt-2 text-xs font-bold text-[var(--muted)]">
                    呢場活動 / 日子暫時未有拍立得記錄
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCountTarget({
                        date: inspectPhotos.date,
                        eventId: inspectPhotos.eventId,
                        eventName: inspectPhotos.eventName,
                      });
                      setInspectPhotos(null);
                    }}
                    className="btn sm mt-3 max-w-[200px]"
                  >
                    <Hash className="h-4 w-4" />
                    <span>記低呢場張數</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {inspectedPhotos.map((item) => (
                    <EventChekiThumb
                      key={item.id}
                      item={item}
                      onClick={() => {
                        if (isPendingPhoto(item)) {
                          setPendingCheki(item);
                        } else {
                          setDetailCheki(item);
                        }
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {detailCheki && (
        <ChekiDetailModal
          record={detailCheki}
          onClose={() => setDetailCheki(null)}
          onUpdated={() => void refresh()}
        />
      )}

      {pendingCheki && (
        <PendingCardSheet
          record={pendingCheki}
          onClose={() => setPendingCheki(null)}
          onUpdated={() => void refresh()}
        />
      )}

      {/* Quick-Count Modal triggered from Calendar */}
      {quickCountTarget && (
        <QuickCountModal
          initialDate={quickCountTarget.date}
          initialEventId={quickCountTarget.eventId}
          initialEventName={quickCountTarget.eventName}
          onClose={() => setQuickCountTarget(null)}
          onCreated={() => {
            setQuickCountTarget(null);
            void refresh();
          }}
        />
      )}

      {/* Add Event Sheet (Single-source OshiSingleSelector; button says "新增") */}
      {showAddEvent && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {t.eventsAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddEvent(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleAddEvent}
              className="scroll-area flex-1 space-y-3 overflow-y-auto p-5"
            >
              <div className="chips">
                {(['live', 'cheki', 'preorder', 'lottery', 'other'] as EventCategory[]).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEvCategory(cat)}
                      className={`chip min-h-[34px] px-3 py-1 text-xs ${
                        evCategory === cat ? 'on' : ''
                      }`}
                    >
                      {t.eventCategories[cat]}
                    </button>
                  ),
                )}
              </div>

              <OshiSingleSelector
                oshis={oshis}
                value={evOshiSel}
                onChange={setEvOshiSel}
                onOshiCreated={(created) => setOshis((prev) => [...prev, created])}
                ungroupedLabel={t.oshiUngrouped}
                addOshiLabel={t.oshiAddBtn}
              />

              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder={t.fieldEventPlaceholder}
                className="input"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="input"
                />
                <input
                  type="text"
                  value={evVenue}
                  onChange={(e) => setEvVenue(e.target.value)}
                  placeholder={t.fieldLocationPlaceholder}
                  className="input"
                />
              </div>
              <textarea
                rows={2}
                value={evNote}
                onChange={(e) => setEvNote(e.target.value)}
                placeholder={t.fieldMemoPlaceholder}
                className="input"
              />
              <button type="submit" className="btn sm">
                新增活動
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Expense Sheet (Single-source OshiSingleSelector + Cheki pending toggle) */}
      {showAddExpense && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {t.expenseAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddExpense(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleAddExpense}
              className="scroll-area flex-1 space-y-3 overflow-y-auto p-5"
            >
              <div className="chips">
                {EXPENSE_CAT_LIST.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setExCat(c)}
                    className={`chip min-h-[34px] px-3 py-1 text-xs ${exCat === c ? 'on' : ''}`}
                  >
                    {t.expenseCategories[c]}
                  </button>
                ))}
              </div>

              <OshiSingleSelector
                oshis={oshis}
                value={exOshiSel}
                onChange={(next) => {
                  setExOshiSel(next);
                  if (exCat === 'cheki' && next.mode === 'oshi' && next.oshiId) {
                    const matched = oshis.find((o) => o.id === next.oshiId);
                    if (matched?.defaultPrice !== undefined) {
                      setExUnitPrice(String(matched.defaultPrice));
                    }
                  }
                }}
                onOshiCreated={(created) => setOshis((prev) => [...prev, created])}
                ungroupedLabel={t.oshiUngrouped}
                addOshiLabel={t.oshiAddBtn}
              />

              <input
                type="text"
                value={exTitle}
                onChange={(e) => setExTitle(e.target.value)}
                placeholder={t.expenseCategories[exCat]}
                className="input"
              />

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                    {t.expenseUnitPrice} ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={exUnitPrice}
                    onChange={(e) => setExUnitPrice(e.target.value)}
                    placeholder="0"
                    className="input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[var(--muted)]">
                    {t.expenseQuantity}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={exQty}
                    onChange={(e) => setExQty(e.target.value)}
                    className="input"
                  />
                </div>
              </div>

              {/* Spec 1.7: Cheki category toggle "同時建立待補相記錄" (default ON) */}
              {exCat === 'cheki' && (
                <div className="flex items-center justify-between rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-3 py-2">
                  <div>
                    <span className="block text-xs font-black text-[var(--ink)]">
                      同時建立待補相記錄
                    </span>
                    <span className="text-[11px] font-bold text-[var(--muted)]">
                      {exCreatePending
                        ? `將會同步建立 ${Math.max(1, parseInt(exQty, 10) || 1)} 張待補相拍立得`
                        : '只記金額，唔會增加收藏數量'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={exCreatePending}
                    onClick={() => setExCreatePending((v) => !v)}
                    className="switch"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={exDate}
                  onChange={(e) => setExDate(e.target.value)}
                  className="input"
                />
                <select
                  value={exEventId}
                  onChange={(e) => setExEventId(e.target.value)}
                  className="input"
                >
                  <option value="">{t.expenseNoEvent}</option>
                  {events.slice(0, 20).map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.date} {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={exNote}
                onChange={(e) => setExNote(e.target.value)}
                placeholder={t.fieldMemoPlaceholder}
                className="input"
              />

              <button type="submit" className="btn sm">
                新增記帳
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Set Monthly Budget & Currency Sheet */}
      {showBudgetSheet && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {t.expenseBudgetLabel}
              </h2>
              <button
                type="button"
                onClick={() => setShowBudgetSheet(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveBudget} className="space-y-3.5 p-5">
              <div className="chips">
                {CURRENCY_OPTIONS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setCurrencySymbol(sym)}
                    className={`chip min-h-[34px] px-3.5 py-1 text-xs ${
                      currencySymbol === sym ? 'on' : ''
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={0}
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                placeholder="3000"
                className="input"
              />
              <button type="submit" className="btn sm">
                儲存設定
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Ticket Sheet (Single-source OshiSingleSelector; button says "新增") */}
      {showAddTicket && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[var(--ink)]">
                {t.walletAddBtn}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddTicket(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={handleAddTicket}
              className="scroll-area flex-1 space-y-3 overflow-y-auto p-5"
            >
              <div>
                <label className="mb-1.5 block text-[11px] font-black text-[var(--muted)]">
                  {t.walletTypeLabel}
                </label>
                <div className="chips">
                  {TICKET_TYPE_LIST.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setTkType(tp);
                        setTkUnit(tp === 'point' ? 'pt' : '張');
                      }}
                      className={`chip min-h-[36px] px-3.5 py-1 text-xs ${
                        tkType === tp ? 'on' : ''
                      }`}
                    >
                      {t.walletTypes[tp]}
                    </button>
                  ))}
                </div>
              </div>

              <OshiSingleSelector
                oshis={oshis}
                value={tkOshiSel}
                onChange={setTkOshiSel}
                onOshiCreated={(created) => setOshis((prev) => [...prev, created])}
                allowWholeGroup
                label="推 / 整團（可選）"
                ungroupedLabel={t.oshiUngrouped}
                addOshiLabel={t.oshiAddBtn}
              />

              <input
                type="text"
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                placeholder={t.walletTitlePlaceholder}
                className="input"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={tkBalance}
                  onChange={(e) => setTkBalance(e.target.value)}
                  className="input"
                />
                <input
                  type="text"
                  value={tkUnit}
                  onChange={(e) => setTkUnit(e.target.value)}
                  placeholder="張 / pt"
                  className="input"
                />
              </div>
              <input
                type="date"
                value={tkExpires}
                onChange={(e) => setTkExpires(e.target.value)}
                className="input"
              />
              <button type="submit" className="btn sm">
                新增特典券
              </button>
            </form>
          </div>
        </div>
      )}

      <TabBar active="events" />
    </div>
  );
};
