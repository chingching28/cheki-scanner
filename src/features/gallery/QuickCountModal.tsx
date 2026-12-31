import React, { useEffect, useState } from 'react';
import { Loader2, Minus, Plus, X } from 'lucide-react';
import {
  OshiSelectionValue,
  OshiSingleSelector,
} from '../../components/OshiSingleSelector';
import {
  CollectionItemType,
  EventRecord,
  OshiProfile,
  chekiDb,
} from '../../db/chekiDb';
import { chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { useSettingsStore } from '../../store/settingsStore';

interface QuickCountModalProps {
  initialDate?: string;
  initialEventId?: string;
  initialEventName?: string;
  onClose: () => void;
  onCreated: (count: number) => void;
}

const ITEM_TYPES: Array<{ id: CollectionItemType; label: string }> = [
  { id: 'cheki', label: '拍立得' },
  { id: 'photocard', label: '小卡' },
  { id: 'goods', label: '周邊' },
  { id: 'other', label: '其他' },
];

export const QuickCountModal: React.FC<QuickCountModalProps> = ({
  initialDate,
  initialEventId,
  initialEventName,
  onClose,
  onCreated,
}) => {
  const { t, pick } = useT();
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);

  const [quantity, setQuantity] = useState(1);
  const [oshiSel, setOshiSel] = useState<OshiSelectionValue>({
    mode: 'none',
    memberName: '',
    groupName: '',
  });
  const [eventDate, setEventDate] = useState(
    () => initialDate || new Date().toISOString().slice(0, 10),
  );
  const [eventId, setEventId] = useState(initialEventId || '');
  const [eventName, setEventName] = useState(initialEventName || '');
  const [itemType, setItemType] = useState<CollectionItemType>('cheki');
  const [memo, setMemo] = useState('');
  const [priceRaw, setPriceRaw] = useState('');
  const [createExpense, setCreateExpense] = useState(true);
  const [saving, setSaving] = useState(false);

  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);

  useEffect(() => {
    void Promise.all([
      chekiDb.oshis.orderBy('createdAt').toArray(),
      chekiDb.events.orderBy('date').reverse().toArray(),
    ]).then(([oList, evList]) => {
      setOshis(oList);
      setEvents(evList);
    });
  }, []);

  const parsedPrice =
    priceRaw.trim() !== '' && !Number.isNaN(parseFloat(priceRaw))
      ? Math.max(0, parseFloat(priceRaw))
      : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeQty = Math.max(1, Math.min(999, Math.floor(quantity) || 1));
    setSaving(true);
    try {
      await chekiRepository.createPendingBatch({
        quantity: safeQty,
        memberName: oshiSel.memberName,
        groupName: oshiSel.groupName,
        oshiId: oshiSel.oshiId,
        eventDate,
        eventId: eventId || undefined,
        eventName,
        itemType,
        memo,
        unitPrice: parsedPrice,
        createExpense: Boolean(parsedPrice !== undefined && createExpense),
      });
      onCreated(safeQty);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sheet-backdrop">
      <div className="sheet safe-bottom">
        <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
          <div>
            <h2 className="round text-[18px] font-black text-[var(--ink)]">
              {pick('先記數', '先カウント', 'Quick Count')}
            </h2>
            <p className="text-[11px] font-semibold text-[var(--muted)]">
              {pick(
                '之後補相 · 只需填數量，10 秒記低現場張數 ♡',
                '後で写真追加・枚数だけで10秒記録 ♡',
                'Add photos later · just enter count in 10s ♡',
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="關閉" className="iconbtn">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="scroll-area flex-1 space-y-3.5 overflow-y-auto px-5 py-4"
        >
          {/* Quantity Stepper (ONLY required field, 1-999) */}
          <div className="rounded-2xl border-2 border-[var(--pink)] bg-[var(--pink-soft)] p-3.5">
            <label className="mb-2 block text-center text-xs font-black text-[var(--pink-deep)]">
              {pick('數量（必填 · 1–999）', '枚数（必須・1–999）', 'Quantity (Required · 1–999)')}
            </label>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="減少數量"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--line)] bg-white text-[var(--ink)] shadow-[0_3px_0_var(--line)] active:translate-y-0.5"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                type="number"
                required
                min={1}
                max={999}
                inputMode="numeric"
                value={quantity}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setQuantity(Number.isNaN(v) ? 1 : Math.max(1, Math.min(999, v)));
                }}
                className="round h-12 w-24 rounded-2xl border-2 border-[var(--pink)] bg-white text-center text-2xl font-black text-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(999, q + 1))}
                aria-label="增加數量"
                className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--pink-deep)] bg-[var(--pink)] text-white shadow-[0_3px_0_var(--pink-deep)] active:translate-y-0.5"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Single-source Oshi selector (auto-fills Oshi default price if set) */}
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

          {/* Date + Optional linked Event (stacked full-width so iOS date picker & long event titles never overlap) */}
          <div className="space-y-3">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {pick('活動 / 收藏日期', 'イベント・記録日', 'Event / Collection Date')}
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="input"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                {pick('活動（可選）', 'イベント（任意）', 'Event (Optional)')}
              </label>
              <select
                value={eventId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEventId(id);
                  const found = events.find((ev) => ev.id === id);
                  setEventName(found ? found.title : '');
                  if (found?.date) setEventDate(found.date);
                }}
                className="input"
              >
                <option value="">{pick('唔揀活動', 'イベント未選択', 'No event')}</option>
                {events.slice(0, 30).map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.date} {ev.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Collection Item Type */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              類型
            </label>
            <div className="chips">
              {ITEM_TYPES.map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => setItemType(tp.id)}
                  className={`chip min-h-[34px] px-3 py-1 text-xs ${
                    itemType === tp.id ? 'on' : ''
                  }`}
                >
                  {tp.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Unit Price — ONLY shows "同時記一筆帳" toggle when price is entered */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              單價（可選 · {currencySymbol}）
            </label>
            <input
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={priceRaw}
              onChange={(e) => setPriceRaw(e.target.value)}
              placeholder="唔填都可以直接建立"
              className="input"
            />
            {parsedPrice !== undefined && (
              <div className="mt-2 flex items-center justify-between rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-3 py-2">
                <div>
                  <span className="block text-xs font-black text-[var(--ink)]">
                    同時記一筆帳
                  </span>
                  <span className="text-[11px] font-bold text-[var(--muted)]">
                    {quantity} × {currencySymbol} {parsedPrice} = {currencySymbol}{' '}
                    {(quantity * parsedPrice).toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={createExpense}
                  onClick={() => setCreateExpense((v) => !v)}
                  className="switch"
                />
              </div>
            )}
          </div>

          {/* Optional Memo */}
          <div>
            <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
              備註（可選）
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="例如：第一部特典會、生誕服裝"
              className="input"
            />
          </div>

          <button type="submit" disabled={saving} className="btn">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {pick(
                `建立 ${quantity} 張待補相`,
                `写真待ち ${quantity} 枚を作成`,
                `Create ${quantity} Pending`,
              )}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
