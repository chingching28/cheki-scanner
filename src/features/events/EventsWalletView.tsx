import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { EventRecord, TicketRecord, chekiDb } from '../../db/chekiDb';
import { useT } from '../../i18n/useI18n';

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const EventsWalletView: React.FC = () => {
  const { t } = useT();
  const [subTab, setSubTab] = useState<'events' | 'wallet'>('events');
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [chekiCountByDate, setChekiCountByDate] = useState<Map<string, number>>(
    () => new Map(),
  );

  const todayStr = useMemo(() => toLocalDateStr(new Date()), []);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evGroup, setEvGroup] = useState('');
  const [evDate, setEvDate] = useState(todayStr);
  const [evVenue, setEvVenue] = useState('');
  const [evNote, setEvNote] = useState('');

  const [showAddTicket, setShowAddTicket] = useState(false);
  const [tkTitle, setTkTitle] = useState('');
  const [tkGroup, setTkGroup] = useState('');
  const [tkUnit, setTkUnit] = useState('張');
  const [tkBalance, setTkBalance] = useState('1');
  const [tkExpires, setTkExpires] = useState('');

  const refresh = useCallback(async () => {
    const [evs, tks, chekis] = await Promise.all([
      chekiDb.events.orderBy('date').reverse().toArray(),
      chekiDb.tickets.orderBy('createdAt').reverse().toArray(),
      chekiDb.chekis.toArray(),
    ]);
    setEvents(evs);
    setTickets(tks);

    const map = new Map<string, number>();
    for (const c of chekis) {
      const key = c.eventDate || toLocalDateStr(new Date(c.createdAt));
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    setChekiCountByDate(map);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventRecord[]>();
    for (const ev of events) {
      const arr = map.get(ev.date) ?? [];
      arr.push(ev);
      map.set(ev.date, arr);
    }
    return map;
  }, [events]);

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
    setShowAddEvent(true);
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await chekiDb.events.put({
      id: `ev_${Date.now()}`,
      createdAt: Date.now(),
      title: evTitle.trim(),
      groupName: evGroup.trim(),
      date: evDate,
      venue: evVenue.trim(),
      note: evNote.trim(),
      status: evDate >= todayStr ? 'upcoming' : 'done',
    });
    setEvTitle('');
    setEvGroup('');
    setEvVenue('');
    setEvNote('');
    setShowAddEvent(false);
    // Focus the month & day of the newly added event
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

  const handleAddTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tkTitle.trim()) return;
    const bal = Math.max(0, parseInt(tkBalance, 10) || 0);
    await chekiDb.tickets.put({
      id: `tk_${Date.now()}`,
      createdAt: Date.now(),
      title: tkTitle.trim(),
      groupName: tkGroup.trim(),
      unit: tkUnit.trim() || '張',
      balance: bal,
      expiresAt: tkExpires,
      history: bal > 0 ? [{ at: Date.now(), delta: bal }] : [],
    });
    setTkTitle('');
    setTkGroup('');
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
  const selectedDayChekis = selectedDate ? (chekiCountByDate.get(selectedDate) ?? 0) : 0;

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-3.5">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.eventsTitle}</h1>
              <p>{t.eventsSub}</p>
            </div>
            <button
              type="button"
              onClick={() =>
                subTab === 'events' ? openAddEventForDate() : setShowAddTicket(true)
              }
              aria-label={subTab === 'events' ? t.eventsAddBtn : t.walletAddBtn}
              className="iconbtn"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {/* Sub-tabs: Calendar vs Ticket Wallet */}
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
              onClick={() => setSubTab('wallet')}
              className={subTab === 'wallet' ? 'on' : ''}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>
                {t.eventsTabWallet} ({tickets.length})
              </span>
            </button>
          </div>

          {subTab === 'events' ? (
            <div className="space-y-3.5">
              {/* Monthly Calendar Card (always visible directly) */}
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
                    const dayChekis = chekiCountByDate.get(cell.dateStr) ?? 0;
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
                        {(dayEvs.length > 0 || dayChekis > 0) && (
                          <span className="mt-1 flex items-center gap-0.5">
                            {dayEvs.length > 0 && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? 'bg-white' : 'bg-[var(--pink-deep)]'
                                }`}
                              />
                            )}
                            {dayChekis > 0 && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected ? 'bg-white/75' : 'bg-[var(--sky-deep)]'
                                }`}
                              />
                            )}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tiny Legend */}
                <div className="flex items-center justify-end gap-3 pt-0.5 text-[10.5px] font-bold text-[var(--muted)]">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--pink-deep)]" />
                    {t.eventsLegendEvent}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[var(--sky-deep)]" />
                    {t.eventsLegendCheki}
                  </span>
                </div>
              </div>

              {/* Selected Date Detail Panel */}
              {selectedDate ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="field-label m-0">{selectedDate}</p>
                    <button
                      type="button"
                      onClick={() => openAddEventForDate(selectedDate)}
                      className="pill pink cursor-pointer border-0"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t.eventsAddBtn}</span>
                    </button>
                  </div>

                  {selectedDayChekis > 0 && (
                    <div className="rounded-2xl border-2 border-[var(--line)] bg-[var(--sky-soft)] px-3.5 py-2 text-xs font-extrabold text-[var(--sky-deep)]">
                      {t.eventsChekiCountOnDate(selectedDayChekis)}
                    </div>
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
                    selectedDayEvents.map((ev) => (
                      <div key={ev.id} className="card-white space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <b className="text-[15px] font-black text-[var(--ink)]">
                            {ev.groupName ? `${ev.groupName} · ` : ''}
                            {ev.title}
                          </b>
                          <button
                            type="button"
                            onClick={() => void handleDeleteEvent(ev.id)}
                            className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="text-xs font-semibold text-[var(--muted)]">
                          {ev.date}
                          {ev.venue ? ` · ${ev.venue}` : ''}
                        </p>
                        {ev.note && (
                          <p className="text-xs font-semibold text-[var(--ink)]">{ev.note}</p>
                        )}
                      </div>
                    ))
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
                      {upcomingEvents.map((ev) => (
                        <div key={ev.id} className="card-white space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <b className="text-[15px] font-black text-[var(--ink)]">
                              {ev.groupName ? `${ev.groupName} · ` : ''}
                              {ev.title}
                            </b>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEvent(ev.id)}
                              className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-xs font-semibold text-[var(--muted)]">
                            {ev.date}
                            {ev.venue ? ` · ${ev.venue}` : ''}
                          </p>
                          {ev.note && (
                            <p className="text-xs font-semibold text-[var(--ink)]">{ev.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {pastEvents.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="field-label m-0">{t.eventsPast}</p>
                      {pastEvents.map((ev) => (
                        <div key={ev.id} className="card space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <b className="text-[14.5px] font-black text-[var(--ink)]">
                              {ev.groupName ? `${ev.groupName} · ` : ''}
                              {ev.title}
                            </b>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEvent(ev.id)}
                              className="text-[var(--muted)] hover:text-[var(--pink-deep)]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="text-xs font-semibold text-[var(--muted)]">
                            {ev.date}
                            {ev.venue ? ` · ${ev.venue}` : ''}
                          </p>
                          {ev.note && (
                            <p className="text-xs font-semibold text-[var(--ink)]">{ev.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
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
                    onClick={() => setShowAddTicket(true)}
                    className="btn sm mt-4 max-w-[200px]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.walletAddBtn}</span>
                  </button>
                </div>
              ) : (
                tickets.map((tk) => {
                  const last = tk.history[tk.history.length - 1];
                  return (
                    <div key={tk.id} className="card-white space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <b className="text-[15px] font-black text-[var(--ink)]">
                            {tk.groupName ? `${tk.groupName} · ` : ''}
                            {tk.title}
                          </b>
                          <div className="mt-1 flex items-center gap-1.5">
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

      {/* Add Event Sheet */}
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
            <form onSubmit={handleAddEvent} className="space-y-3 p-5">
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
                  type="text"
                  value={evGroup}
                  onChange={(e) => setEvGroup(e.target.value)}
                  placeholder={t.fieldGroupPlaceholder}
                  className="input"
                />
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="input"
                />
              </div>
              <input
                type="text"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                placeholder={t.fieldLocationPlaceholder}
                className="input"
              />
              <textarea
                rows={2}
                value={evNote}
                onChange={(e) => setEvNote(e.target.value)}
                placeholder={t.fieldMemoPlaceholder}
                className="input"
              />
              <button type="submit" className="btn sm">
                {t.btnSaveChanges}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Ticket Sheet */}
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
            <form onSubmit={handleAddTicket} className="space-y-3 p-5">
              <input
                type="text"
                required
                value={tkTitle}
                onChange={(e) => setTkTitle(e.target.value)}
                placeholder="影相特典券 / 簽名券 / 點數"
                className="input"
              />
              <input
                type="text"
                value={tkGroup}
                onChange={(e) => setTkGroup(e.target.value)}
                placeholder={t.fieldGroupPlaceholder}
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
                  placeholder="張 / 點"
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
                {t.btnSaveChanges}
              </button>
            </form>
          </div>
        </div>
      )}

      <TabBar active="events" />
    </div>
  );
};
