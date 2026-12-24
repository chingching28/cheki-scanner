import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Minus, Plus, Ticket, Trash2, X } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { EventRecord, TicketRecord, chekiDb } from '../../db/chekiDb';
import { useT } from '../../i18n/useI18n';

export const EventsWalletView: React.FC = () => {
  const { t } = useT();
  const [subTab, setSubTab] = useState<'events' | 'wallet'>('events');
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);

  const [showAddEvent, setShowAddEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evGroup, setEvGroup] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evVenue, setEvVenue] = useState('');
  const [evNote, setEvNote] = useState('');

  const [showAddTicket, setShowAddTicket] = useState(false);
  const [tkTitle, setTkTitle] = useState('');
  const [tkGroup, setTkGroup] = useState('');
  const [tkUnit, setTkUnit] = useState('張');
  const [tkBalance, setTkBalance] = useState('1');
  const [tkExpires, setTkExpires] = useState('');

  const refresh = useCallback(async () => {
    const [evs, tks] = await Promise.all([
      chekiDb.events.orderBy('date').reverse().toArray(),
      chekiDb.tickets.orderBy('createdAt').reverse().toArray(),
    ]);
    setEvents(evs);
    setTickets(tks);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    await chekiDb.events.put({
      id: `ev_${Date.now()}`,
      createdAt: Date.now(),
      title: evTitle.trim(),
      groupName: evGroup.trim(),
      date: evDate,
      venue: evVenue.trim(),
      note: evNote.trim(),
      status: evDate >= today ? 'upcoming' : 'done',
    });
    setEvTitle('');
    setEvGroup('');
    setEvVenue('');
    setEvNote('');
    setShowAddEvent(false);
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

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingEvents = events.filter((e) => e.date >= todayStr);
  const pastEvents = events.filter((e) => e.date < todayStr);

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
                subTab === 'events' ? setShowAddEvent(true) : setShowAddTicket(true)
              }
              aria-label={subTab === 'events' ? t.eventsAddBtn : t.walletAddBtn}
              className="iconbtn"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>

          {/* Sub-tabs: Events vs Ticket Wallet */}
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
            events.length === 0 ? (
              <div className="card flex flex-col items-center border-dashed py-8 text-center">
                <Mascot pose="guide" size={88} />
                <b className="mt-2 text-[15px] font-black text-[var(--ink)]">
                  {t.eventsEmptyTitle}
                </b>
                <p className="mt-1 max-w-xs text-xs font-semibold text-[var(--muted)]">
                  {t.eventsEmptyDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddEvent(true)}
                  className="btn sm mt-4 max-w-[200px]"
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
            )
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
                            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--line)] bg-white text-[var(--ink)] shadow-[0_3px_0_var(--line)] active:translate-y-0.5"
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
