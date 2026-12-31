import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import {
  OshiSelectionValue,
  OshiSingleSelector,
} from '../../components/OshiSingleSelector';
import {
  ChekiRecord,
  ChekiStatus,
  EventRecord,
  OshiProfile,
  chekiDb,
} from '../../db/chekiDb';
import { ChekiMetaInput, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useSettingsStore } from '../../store/settingsStore';

interface SaveToAlbumModalProps {
  count: number;
  onClose: () => void;
  onConfirm: (
    meta: Omit<ChekiMetaInput, 'formatId' | 'cropMode'>,
    options?: { pairPendingIds: string[] },
  ) => Promise<void>;
}

export const SaveToAlbumModal: React.FC<SaveToAlbumModalProps> = ({
  count,
  onClose,
  onConfirm,
}) => {
  const { t } = useT();
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);

  const [oshiSel, setOshiSel] = useState<OshiSelectionValue>({
    mode: 'none',
    memberName: '',
    groupName: '',
  });
  const [eventId, setEventId] = useState('');
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [priceRaw, setPriceRaw] = useState('');
  const [status, setStatus] = useState<ChekiStatus>('have');
  const [tagsRaw, setTagsRaw] = useState('');
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const [calendarEvents, setCalendarEvents] = useState<EventRecord[]>([]);
  const [recentEvents, setRecentEvents] = useState<string[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [allPending, setAllPending] = useState<ChekiRecord[]>([]);
  const [saveMode, setSaveMode] = useState<'pair' | 'new'>('pair');

  useEffect(() => {
    void Promise.all([
      chekiRepository.listAll(),
      chekiDb.oshis.orderBy('createdAt').toArray(),
      chekiRepository.listAllPending(),
      chekiDb.events.orderBy('date').reverse().toArray(),
    ]).then(([all, oshiList, pendingList, evList]) => {
      setOshis(oshiList);
      setAllPending(pendingList);
      setCalendarEvents(evList);
      const eSet = new Set<string>();
      for (const item of all) {
        if (item.eventName) eSet.add(item.eventName);
      }
      setRecentEvents(Array.from(eSet).slice(0, 5));
    });
  }, []);

  // Match pending records by Oshi / Event / Date (falls back to all pending if none filtered)
  const matchingPending = useMemo(() => {
    if (allPending.length === 0) return [];
    const m = oshiSel.memberName.trim().toLowerCase();
    const ev = eventName.trim().toLowerCase();
    const dt = eventDate.trim();

    const exact = allPending.filter((r) => {
      if (m && r.memberName.trim().toLowerCase() !== m) return false;
      if (ev && r.eventName.trim().toLowerCase() !== ev) return false;
      if (dt && r.eventDate && r.eventDate !== dt) return false;
      return true;
    });
    if (exact.length > 0) return exact;
    // If user hasn't picked a member/event yet, offer all pending records
    if (!m && !ev) return allPending;
    return [];
  }, [allPending, oshiSel.memberName, eventName, eventDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedPrice =
        priceRaw.trim() !== '' && !Number.isNaN(parseFloat(priceRaw))
          ? Math.max(0, parseFloat(priceRaw))
          : undefined;
      const pairIds =
        saveMode === 'pair' && matchingPending.length > 0
          ? matchingPending.slice(0, count).map((r) => r.id)
          : [];
      await onConfirm(
        {
          memberName: oshiSel.memberName,
          groupName: oshiSel.groupName,
          eventId: eventId || undefined,
          eventName,
          eventDate,
          location,
          storageLocation,
          price: parsedPrice,
          status,
          tags,
          memo,
          isFavorite: false,
        },
        { pairPendingIds: pairIds },
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sheet-backdrop">
      <div className="sheet safe-bottom">
        <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
          <h2 className="round text-[18px] font-black text-[var(--ink)]">
            {t.saveModalTitle(count)}
          </h2>
          <button type="button" onClick={onClose} className="iconbtn">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="scroll-area flex-1 space-y-3 overflow-y-auto px-5 py-4"
        >
          <div className="mascot-row">
            <Mascot pose="guide" size={50} />
            <div className="bubble tail-left text-[12px]">{t.saveModalBubble}</div>
          </div>

          {/* Pending Photo Pairing Banner (Spec 1.5 — prevents double counting!) */}
          {matchingPending.length > 0 && (
            <div className="space-y-2 rounded-2xl border-2 border-[var(--mint)] bg-[var(--mint-soft)] p-3">
              <div className="flex items-center gap-1.5 text-xs font-black text-[#159a7c]">
                <Sparkles className="h-4 w-4" />
                <span>搵到待補相記錄（仲有 {matchingPending.length} 張）</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaveMode('pair')}
                  className={`rounded-xl border-2 px-2.5 py-2 text-xs font-black transition ${
                    saveMode === 'pair'
                      ? 'border-[#159a7c] bg-[#159a7c] text-white'
                      : 'border-white bg-white text-[var(--ink)]'
                  }`}
                >
                  配對到待補相（預設）
                </button>
                <button
                  type="button"
                  onClick={() => setSaveMode('new')}
                  className={`rounded-xl border-2 px-2.5 py-2 text-xs font-black transition ${
                    saveMode === 'new'
                      ? 'border-[var(--pink-deep)] bg-[var(--pink)] text-white'
                      : 'border-white bg-white text-[var(--ink)]'
                  }`}
                >
                  新增為新收藏
                </button>
              </div>
              {saveMode === 'pair' && count > matchingPending.length && (
                <p className="text-[11px] font-bold text-[#159a7c]">
                  會補齊 {matchingPending.length} 張待補相，其餘 {count - matchingPending.length}{' '}
                  張自動新增為新收藏。
                </p>
              )}
            </div>
          )}

          {/* Single-source Oshi / Group Selector (auto-fills default price if set on Oshi) */}
          <OshiSingleSelector
            oshis={oshis}
            value={oshiSel}
            onChange={(next) => {
              setOshiSel(next);
              if (next.mode === 'oshi' && next.oshiId) {
                const matched = oshis.find((o) => o.id === next.oshiId);
                if (matched?.defaultPrice !== undefined) {
                  setPriceRaw(String(matched.defaultPrice));
                }
              }
            }}
            onOshiCreated={(created) => setOshis((prev) => [...prev, created])}
            ungroupedLabel={t.oshiUngrouped}
            addOshiLabel={t.oshiAddBtn}
          />

          {/* Pick from Calendar Events (if any) */}
          {calendarEvents.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                連結活動月曆（可選）
              </label>
              <select
                value={eventId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEventId(id);
                  const found = calendarEvents.find((ev) => ev.id === id);
                  if (found) {
                    setEventName(found.title);
                    setEventDate(found.date);
                    if (found.venue && !location.trim()) setLocation(found.venue);
                  }
                }}
                className="input"
              >
                <option value="">— 唔連結 / 手打活動名稱 —</option>
                {calendarEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.date} · {ev.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldDate}
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldEvent}
              </label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => {
                  setEventName(e.target.value);
                  setEventId('');
                }}
                placeholder={t.fieldEventPlaceholder}
                className="input"
              />
            </div>
          </div>

          {recentEvents.length > 0 && (
            <div className="chips">
              {recentEvents.map((ev) => (
                <button
                  key={ev}
                  type="button"
                  onClick={() => setEventName(ev)}
                  className={`chip pink min-h-[32px] px-3 py-0.5 text-xs ${
                    eventName === ev ? 'on' : ''
                  }`}
                >
                  {ev}
                </button>
              ))}
            </div>
          )}

          {/* Price per Cheki */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldPrice} ({currencySymbol})
              </label>
              {count > 1 && priceRaw.trim() !== '' && !Number.isNaN(parseFloat(priceRaw)) && (
                <span className="pill butter text-[10.5px]">
                  {t.fieldPriceTotalHint(
                    count,
                    `${currencySymbol} ${(Math.max(0, parseFloat(priceRaw)) * count).toLocaleString()}`,
                  )}
                </span>
              )}
            </div>
            <input
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={priceRaw}
              onChange={(e) => setPriceRaw(e.target.value)}
              placeholder={t.fieldPricePlaceholder}
              className="input"
            />
            <p className="mt-1 text-[11px] font-bold text-[var(--muted)]">
              {t.fieldPriceSyncExpense}
            </p>
          </div>

          {/* Physical Storage Location & Status */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              {t.fieldStorageLoc}
            </label>
            <input
              type="text"
              value={storageLocation}
              onChange={(e) => setStorageLocation(e.target.value)}
              placeholder={t.fieldStorageLocPlaceholder}
              className="input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              {t.fieldStatus}
            </label>
            <div className="chips">
              {(['have', 'want', 'dup'] as ChekiStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`chip pink min-h-[36px] px-3.5 py-1 text-xs ${
                    status === st ? 'on' : ''
                  }`}
                >
                  {st === 'have' ? t.statusHave : st === 'want' ? t.statusWant : t.statusDup}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldLocation}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t.fieldLocationPlaceholder}
                className="input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldTags}
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder={t.fieldTagsPlaceholder}
                className="input"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              {t.fieldMemo}
            </label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={t.fieldMemoPlaceholder}
              className="input"
            />
          </div>

          <div className="grid grid-cols-[1fr_2fr] gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn ghost sm">
              {t.btnCancel}
            </button>
            <button type="submit" disabled={saving} className="btn sm">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t.btnConfirmSaveAlbum(count)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
