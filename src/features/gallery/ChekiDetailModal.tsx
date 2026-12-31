import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { ImageLightbox } from '../../components/ImageLightbox';
import { Mascot } from '../../components/Mascot';
import {
  ChekiRecord,
  ChekiStatus,
  EventRecord,
  OshiProfile,
  chekiDb,
} from '../../db/chekiDb';
import { chekiRepository } from '../../db/chekiRepository';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import { getDefaultQuad } from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, renderChekiToBlob } from '../../engine/webglRenderer';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { useSettingsStore } from '../../store/settingsStore';
import { hapticLight } from '../../utils/nativeBridge';
import { detectorClient } from '../../workers/detectorClient';
import { saveOrShareImages } from '../export/exportImage';

interface ChekiDetailModalProps {
  record: ChekiRecord;
  onClose: () => void;
  onUpdated: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  indexLabel?: string;
}

export const ChekiDetailModal: React.FC<ChekiDetailModalProps> = ({
  record,
  onClose,
  onUpdated,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  indexLabel,
}) => {
  const { t, pick } = useT();
  const hideAmounts = useSettingsStore((s) => s.hideAmounts);
  const currencySymbol = useSettingsStore((s) => s.currencySymbol);
  const addItem = useScanStore((s) => s.addItem);
  const setEditingGalleryTarget = useScanStore((s) => s.setEditingGalleryTarget);
  const setCornerBackScreen = useScanStore((s) => s.setCornerBackScreen);
  const setScreen = useScanStore((s) => s.setScreen);
  const backInputRef = useRef<HTMLInputElement | null>(null);

  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [frontBlob, setFrontBlob] = useState<Blob | null>(null);
  const [backBlob, setBackBlob] = useState<Blob | null>(null);
  const [showBack, setShowBack] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);

  const [editing, setEditing] = useState(false);
  const [isFavorite, setIsFavorite] = useState(record.isFavorite);
  const [status, setStatus] = useState<ChekiStatus>(record.status ?? 'have');
  const [memberName, setMemberName] = useState(record.memberName);
  const [groupName, setGroupName] = useState(record.groupName);
  const [eventId, setEventId] = useState(record.eventId ?? '');
  const [eventName, setEventName] = useState(record.eventName);
  const [eventDate, setEventDate] = useState(record.eventDate);
  const [eventsList, setEventsList] = useState<EventRecord[]>([]);
  const [oshisList, setOshisList] = useState<OshiProfile[]>([]);
  const [location, setLocation] = useState(record.location);
  const [storageLocation, setStorageLocation] = useState(record.storageLocation ?? '');
  const [priceRaw, setPriceRaw] = useState(
    record.price !== undefined ? String(record.price) : '',
  );
  const [tagsRaw, setTagsRaw] = useState(record.tags.join(', '));
  const [memo, setMemo] = useState(record.memo);

  // Reset metadata & view state cleanly when navigating Prev / Next to another Cheki
  useEffect(() => {
    setShowBack(false);
    setEditing(false);
    setLightboxOpen(false);
    setFrontUrl(null);
    setBackUrl(null);
    setFrontBlob(null);
    setBackBlob(null);
    setIsFavorite(record.isFavorite);
    setStatus(record.status ?? 'have');
    setMemberName(record.memberName);
    setGroupName(record.groupName);
    setEventId(record.eventId ?? '');
    setEventName(record.eventName);
    setEventDate(record.eventDate);
    setLocation(record.location);
    setStorageLocation(record.storageLocation ?? '');
    setPriceRaw(record.price !== undefined ? String(record.price) : '');
    setTagsRaw(record.tags.join(', '));
    setMemo(record.memo);
  }, [record.id]);

  // Keyboard Left / Right arrow support when not editing or in lightbox
  useEffect(() => {
    if (editing || lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && hasPrev && onPrev) {
        void hapticLight();
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext && onNext) {
        void hapticLight();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, lightboxOpen, hasPrev, hasNext, onPrev, onNext]);

  useEffect(() => {
    let cancelled = false;
    let fUrl: string | null = null;
    let bUrl: string | null = null;

    void chekiRepository.getFullImages(record.id).then((res) => {
      if (cancelled || !res) return;
      setFrontBlob(res.frontBlob);
      fUrl = URL.createObjectURL(res.frontBlob);
      setFrontUrl(fUrl);
      if (res.backBlob) {
        setBackBlob(res.backBlob);
        bUrl = URL.createObjectURL(res.backBlob);
        setBackUrl(bUrl);
      }
    });

    void Promise.all([
      chekiDb.events.orderBy('date').reverse().toArray(),
      chekiDb.oshis.toArray(),
    ]).then(([evs, os]) => {
      if (cancelled) return;
      setEventsList(evs);
      setOshisList(os);
    });

    return () => {
      cancelled = true;
      if (fUrl) URL.revokeObjectURL(fUrl);
      if (bUrl) URL.revokeObjectURL(bUrl);
    };
  }, [record.id]);

  const handleToggleFavorite = async () => {
    const next = !isFavorite;
    setIsFavorite(next);
    await chekiRepository.updateMeta(record.id, { isFavorite: next });
    onUpdated();
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsRaw
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedPrice =
      priceRaw.trim() !== '' && !Number.isNaN(parseFloat(priceRaw))
        ? Math.max(0, parseFloat(priceRaw))
        : undefined;
    await chekiRepository.updateMeta(record.id, {
      memberName: memberName.trim(),
      groupName: groupName.trim(),
      eventId: eventId || undefined,
      eventName: eventName.trim(),
      eventDate,
      location: location.trim(),
      storageLocation: storageLocation.trim(),
      price: parsedPrice,
      status,
      tags,
      memo: memo.trim(),
    });
    setEditing(false);
    onUpdated();
  };

  const handleUploadBack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBack(true);
    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = tempUrl;
      });
      const det = await detectorClient.detectFromSource(img, 320);
      const quad = det.detected ? det.quad : getDefaultQuad();
      const wbGains = computeWhiteBorderAWB(img, quad, record.formatId);
      const rendered = await renderChekiToBlob(img, quad, record.formatId, 'full', {
        ...DEFAULT_ENHANCE_PARAMS,
        wbGains,
      });

      await chekiRepository.attachBackImage(record.id, rendered);
      if (backUrl) URL.revokeObjectURL(backUrl);
      setBackBlob(rendered);
      setBackUrl(URL.createObjectURL(rendered));
      setShowBack(true);
      onUpdated();
    } finally {
      URL.revokeObjectURL(tempUrl);
      setUploadingBack(false);
      e.target.value = '';
    }
  };

  const handleReEditPhoto = async () => {
    const targetBlob = showBack && backBlob ? backBlob : frontBlob;
    if (!targetBlob) return;
    const url = URL.createObjectURL(targetBlob);
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 900, h: img.naturalHeight || 1200 });
        img.onerror = () => resolve({ w: 900, h: 1200 });
        img.src = url;
      });
      addItem(
        {
          sourceBlob: targetBlob,
          sourceUrl: url,
          sourceWidth: dims.w,
          sourceHeight: dims.h,
          quad: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
          formatId: record.formatId,
          // Start at 'full' so already-cropped ('inner') photos are never double-cropped
          cropMode: 'full',
          enhance: { ...DEFAULT_ENHANCE_PARAMS },
        },
        true,
      );
      setEditingGalleryTarget({
        recordId: record.id,
        side: showBack && backBlob ? 'back' : 'front',
      });
      setCornerBackScreen('enhance');
      onClose();
      setScreen('enhance');
    } catch {
      URL.revokeObjectURL(url);
    }
  };

  const handleExport = async () => {
    const targetBlob = showBack && backBlob ? backBlob : frontBlob;
    if (!targetBlob) return;
    await saveOrShareImages([
      {
        blob: targetBlob,
        formatId: `${record.formatId}${showBack ? '_back' : ''}`,
        createdAt: record.createdAt,
      },
    ]);
  };

  const handleDelete = async () => {
    if (!window.confirm(t.confirmDelete)) return;
    await chekiRepository.deleteMany([record.id]);
    onUpdated();
    onClose();
  };

  const statusLabel =
    status === 'want' ? t.statusWant : status === 'dup' ? t.statusDup : t.statusHave;
  const matchedOshiDefaultPrice = oshisList.find(
    (o) => o.name.trim() && o.name.trim() === memberName.trim(),
  )?.defaultPrice;
  const effectiveDisplayPrice =
    priceRaw.trim() !== '' && !Number.isNaN(Number(priceRaw))
      ? Number(priceRaw)
      : matchedOshiDefaultPrice;
  const isUsingDefaultPrice = priceRaw.trim() === '' && matchedOshiDefaultPrice !== undefined;

  return (
    <div className="app-bg modal-enter fixed inset-0 z-50 flex flex-col">
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-white px-4 py-2">
        <button type="button" onClick={onClose} className="back">
          <ChevronLeft className="h-4 w-4" />
          <span>{t.detailBackBtn}</span>
        </button>

        {indexLabel && (
          <span className="pill text-[11px] font-black">{indexLabel}</span>
        )}

        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-label={t.filterFavorites}
          className="iconbtn"
        >
          <Heart
            className={`h-5 w-5 transition ${
              isFavorite ? 'fill-[var(--pink-deep)] text-[var(--pink-deep)]' : 'text-[var(--muted)]'
            }`}
          />
        </button>
      </div>

      {/* Scrollable Detail Content */}
      <div className="safe-bottom scroll-area flex-1 overflow-y-auto px-[18px] pb-8 pt-4">
        <div className="mx-auto max-w-md space-y-3.5">
          {/* Large Framed Cheki (tap to open fullscreen zoom viewer; Left/Right arrows for Prev/Next) */}
          <div className="relative flex min-h-[300px] items-center justify-center rounded-[28px] border-4 border-white bg-[var(--panel2)] p-3 shadow-[0_12px_26px_rgba(70,48,58,0.14)]">
            {onPrev && (
              <button
                type="button"
                disabled={!hasPrev}
                aria-label={pick('上一張', '前の写真', 'Previous photo')}
                onClick={() => {
                  void hapticLight();
                  onPrev();
                }}
                className="absolute left-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-white/90 text-[var(--pink-deep)] shadow-md backdrop-blur-sm transition active:scale-90 disabled:pointer-events-none disabled:opacity-25"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {onNext && (
              <button
                type="button"
                disabled={!hasNext}
                aria-label={pick('下一張', '次の写真', 'Next photo')}
                onClick={() => {
                  void hapticLight();
                  onNext();
                }}
                className="absolute right-2 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-white/90 text-[var(--pink-deep)] shadow-md backdrop-blur-sm transition active:scale-90 disabled:pointer-events-none disabled:opacity-25"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
            {uploadingBack ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--pink-deep)]" />
                <span className="text-xs font-bold text-[var(--muted)]">{t.btnRendering}</span>
              </div>
            ) : showBack && backUrl ? (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="group relative flex items-center justify-center"
                aria-label="放大查看背面相片"
              >
                <img
                  src={backUrl}
                  alt="cheki back"
                  className="max-h-[48vh] max-w-full rounded-[16px] object-contain"
                />
                <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] font-black text-white backdrop-blur-sm">
                  <ZoomIn className="h-3 w-3" />
                  {pick('放大', '拡大', 'Zoom')}
                </span>
              </button>
            ) : frontUrl ? (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="group relative flex items-center justify-center"
                aria-label="放大查看相片"
              >
                <img
                  src={frontUrl}
                  alt="cheki front"
                  className="max-h-[48vh] max-w-full rounded-[16px] object-contain"
                />
                <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10.5px] font-black text-white backdrop-blur-sm">
                  <ZoomIn className="h-3 w-3" />
                  {pick('放大', '拡大', 'Zoom')}
                </span>
              </button>
            ) : (
              <Loader2 className="h-7 w-7 animate-spin text-[var(--muted)]" />
            )}
          </div>

          {/* Front / Back Toggle + Re-edit Photo */}
          <div className="flex items-center gap-2">
            <div className="seg flex-1">
              <button
                type="button"
                onClick={() => setShowBack(false)}
                className={!showBack ? 'on' : ''}
              >
                {t.detailFront}
              </button>
              <button
                type="button"
                onClick={() => (backUrl ? setShowBack(true) : backInputRef.current?.click())}
                className={showBack ? 'on' : ''}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span>{backUrl ? t.detailBack : t.btnAddBack}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={showBack ? !backBlob : !frontBlob}
              onClick={() => void handleReEditPhoto()}
              className="chip pink on min-h-[42px] shrink-0 gap-1.5 px-3.5 text-xs disabled:opacity-40"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{pick('調色 / 裁切', '補正・トリミング', 'Edit Photo')}</span>
            </button>
          </div>

          {/* Status & Format Pills */}
          <div className="flex items-center gap-2">
            <span
              className={`pill ${
                status === 'want' ? 'butter' : status === 'dup' ? '' : 'mint'
              }`}
            >
              {statusLabel}
            </span>
            <span className="pill peach uppercase">{record.formatId}</span>
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="ml-auto inline-flex items-center gap-1 text-xs font-black text-[var(--pink-deep)]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t.btnEditInfo}</span>
            </button>
          </div>

          {/* Highlighted Physical Storage Location Box */}
          <div className="note-box mint flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[var(--mint)] shadow-sm">
              <MapPin className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-[14.5px] font-black text-[var(--ink)]">
                {storageLocation || t.detailStorageTitle}
              </b>
              <span className="block text-[12px] font-semibold text-[var(--muted)]">
                {storageLocation ? t.detailStorageTitle : t.detailStorageEmpty}
              </span>
            </div>
            <Mascot pose="guide" size={44} />
          </div>

          {editing ? (
            <form onSubmit={handleSaveMeta} className="card space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder={t.fieldMember}
                  className="input"
                />
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder={t.fieldGroup}
                  className="input"
                />
              </div>
              {eventsList.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-black text-[var(--pink-deep)]">
                    選擇已建立嘅活動（活動月曆）
                  </label>
                  <select
                    value={eventId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setEventId(id);
                      const found = eventsList.find((ev) => ev.id === id);
                      if (found) {
                        setEventName(found.title);
                        setEventDate(found.date);
                        if (found.venue && !location.trim()) {
                          setLocation(found.venue);
                        }
                      }
                    }}
                    className="input"
                  >
                    <option value="">— 唔連結 / 手打活動名稱 —</option>
                    {eventsList.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.date} · {ev.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={eventName}
                  onChange={(e) => {
                    setEventName(e.target.value);
                    setEventId('');
                  }}
                  placeholder={t.fieldEvent}
                  className="input"
                />
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="input"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  placeholder={t.fieldStorageLocPlaceholder}
                  className="input"
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={priceRaw}
                  onChange={(e) => setPriceRaw(e.target.value)}
                  placeholder={`${t.fieldPrice} (${currencySymbol})`}
                  className="input"
                />
              </div>
              <div className="chips">
                {(['have', 'want', 'dup'] as ChekiStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`chip pink min-h-[34px] px-3 py-0.5 text-xs ${
                      status === st ? 'on' : ''
                    }`}
                  >
                    {st === 'have' ? t.statusHave : st === 'want' ? t.statusWant : t.statusDup}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={t.fieldLocation}
                  className="input"
                />
                <input
                  type="text"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder={t.fieldTags}
                  className="input"
                />
              </div>
              <textarea
                rows={2}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder={t.fieldMemo}
                className="input"
              />
              <div className="grid grid-cols-[1fr_2fr] gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="btn ghost sm"
                >
                  {t.btnCancel}
                </button>
                <button type="submit" className="btn sm">
                  {t.btnSaveChanges}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Key-Value Rows */}
              <div className="divide-y-2 divide-dotted divide-[var(--line)] text-[14px]">
                <div className="flex justify-between py-2.5">
                  <span className="font-bold text-[var(--muted)]">{t.fieldMember}</span>
                  <b className="text-right font-black text-[var(--ink)]">
                    {memberName || '—'}
                    {groupName ? `（${groupName}）` : ''}
                  </b>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="font-bold text-[var(--muted)]">{t.fieldEvent}</span>
                  <b className="text-right font-black text-[var(--ink)]">
                    {eventName || '—'}
                  </b>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="font-bold text-[var(--muted)]">{t.fieldDate}</span>
                  <b className="text-right font-black text-[var(--ink)]">
                    {eventDate}
                    {location ? ` · ${location}` : ''}
                  </b>
                </div>
                {effectiveDisplayPrice !== undefined && (
                  <div className="flex justify-between py-2.5">
                    <span className="font-bold text-[var(--muted)]">{t.fieldPrice}</span>
                    <b className="text-right font-black text-[var(--pink-deep)]">
                      {hideAmounts
                        ? `${currencySymbol} ****`
                        : `${currencySymbol} ${effectiveDisplayPrice.toLocaleString()}`}
                      {isUsingDefaultPrice && (
                        <span className="ml-1 text-[11px] font-bold text-[var(--muted)]">
                          {pick('（預設價）', '（デフォルト）', '(default)')}
                        </span>
                      )}
                    </b>
                  </div>
                )}
              </div>

              {/* Collapsible More Details */}
              {(record.tags.length > 0 || memo) && (
                <details className="card" open={Boolean(memo)}>
                  <summary className="cursor-pointer text-[13.5px] font-black text-[var(--ink)]">
                    {t.detailMoreFields}
                  </summary>
                  <div className="mt-2.5 space-y-2 text-[13px]">
                    {record.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {record.tags.map((tag) => (
                          <span key={tag} className="pill">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                    {memo && (
                      <p className="whitespace-pre-wrap font-semibold text-[var(--ink)]">
                        {memo}
                      </p>
                    )}
                  </div>
                </details>
              )}

              {/* Actions */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => backInputRef.current?.click()}
                  className="btn ghost sm"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span>{backUrl ? t.btnReplaceBack : t.btnAddBack}</span>
                </button>

                <button type="button" onClick={handleExport} className="btn sm">
                  <Download className="h-4 w-4" />
                  <span>{t.btnExportPhoto}</span>
                </button>

                <button type="button" onClick={handleDelete} className="btn danger sm">
                  <Trash2 className="h-4 w-4" />
                  <span>{t.btnDeleteCheki}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <input
        ref={backInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadBack}
        className="hidden"
      />

      {lightboxOpen && frontUrl && (
        <ImageLightbox
          src={frontUrl}
          altSrc={backUrl}
          primaryLabel={t.detailFront}
          altLabel={t.detailBack}
          initialShowingAlt={showBack}
          alt={memberName || 'cheki'}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
};
