import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { OshiQuickPicker } from '../../components/OshiQuickPicker';
import { ChekiStatus, OshiProfile, chekiDb } from '../../db/chekiDb';
import { ChekiMetaInput, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useSettingsStore } from '../../store/settingsStore';

interface SaveToAlbumModalProps {
  count: number;
  onClose: () => void;
  onConfirm: (
    meta: Omit<ChekiMetaInput, 'formatId' | 'cropMode'>,
    options?: { syncToExpense: boolean },
  ) => Promise<void>;
}

export const SaveToAlbumModal: React.FC<SaveToAlbumModalProps> = ({
  count,
  onClose,
  onConfirm,
}) => {
  const { t } = useT();
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);
  const [memberName, setMemberName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [priceRaw, setPriceRaw] = useState('');
  const [syncToExpense, setSyncToExpense] = useState(true);
  const [status, setStatus] = useState<ChekiStatus>('have');
  const [tagsRaw, setTagsRaw] = useState('');
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const [recentMembers, setRecentMembers] = useState<string[]>([]);
  const [recentEvents, setRecentEvents] = useState<string[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);

  useEffect(() => {
    void Promise.all([chekiRepository.listAll(), chekiDb.oshis.orderBy('createdAt').toArray()]).then(
      ([all, oshiList]) => {
        setOshis(oshiList);
        const mSet = new Set<string>();
        const eSet = new Set<string>();
        for (const item of all) {
          if (item.memberName) mSet.add(item.memberName);
          if (item.eventName) eSet.add(item.eventName);
        }
        setRecentMembers(Array.from(mSet).slice(0, 6));
        setRecentEvents(Array.from(eSet).slice(0, 5));
      },
    );
  }, []);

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
      await onConfirm(
        {
          memberName,
          groupName,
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
        { syncToExpense: Boolean(syncToExpense && parsedPrice !== undefined && parsedPrice > 0) },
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

        <form onSubmit={handleSubmit} className="scroll-area flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <div className="mascot-row">
            <Mascot pose="guide" size={50} />
            <div className="bubble tail-left text-[12px]">{t.saveModalBubble}</div>
          </div>

          {/* 1-Tap Oshi Profile Quick Pick (grouped by Team) */}
          {oshis.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.oshiQuickPickLabel}
              </label>
              <OshiQuickPicker
                oshis={oshis}
                ungroupedLabel={t.oshiUngrouped}
                selectedName={memberName}
                onSelect={(oshi) => {
                  setMemberName(oshi.name);
                  if (oshi.groupName) setGroupName(oshi.groupName);
                }}
              />
            </div>
          )}

          {/* Member + Quick Chips */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              {t.fieldMember}
            </label>
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder={t.fieldMemberPlaceholder}
              className="input"
            />
            {recentMembers.length > 0 && (
              <div className="chips mt-1.5">
                {recentMembers.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMemberName(m)}
                    className={`chip pink min-h-[32px] px-3 py-0.5 text-xs ${
                      memberName === m ? 'on' : ''
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {t.fieldGroup}
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t.fieldGroupPlaceholder}
                className="input"
              />
            </div>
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
          </div>

          {/* Event + Quick Chips */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              {t.fieldEvent}
            </label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder={t.fieldEventPlaceholder}
              className="input"
            />
            {recentEvents.length > 0 && (
              <div className="chips mt-1.5">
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
          </div>

          {/* Price per Cheki + Auto-sync to Private Spending */}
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
            {priceRaw.trim() !== '' && parseFloat(priceRaw) > 0 && (
              <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs font-bold text-[var(--muted)]">
                <input
                  type="checkbox"
                  checked={syncToExpense}
                  onChange={(e) => setSyncToExpense(e.target.checked)}
                  className="h-4 w-4 accent-[var(--pink-deep)]"
                />
                <span>{t.fieldPriceSyncExpense}</span>
              </label>
            )}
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

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn ghost sm w-auto px-5">
              {t.btnCancel}
            </button>
            <button type="submit" disabled={saving} className="btn sm flex-1">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t.btnConfirmSaveAlbum(count)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
