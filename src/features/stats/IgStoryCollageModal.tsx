import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpToLine,
  Check,
  ChevronLeft,
  Download,
  Grid,
  Hand,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Share2,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { ChekiListItem } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';
import { hapticLight } from '../../utils/nativeBridge';
import { saveOrShareImages } from '../export/exportImage';
import { isPendingPhoto } from './collectionMetrics';
import {
  STORY_BG_PRESETS,
  STORY_HEIGHT,
  STORY_WIDTH,
  StoryBgPresetId,
  StoryCardItem,
  StoryLayoutMode,
  computeGridPositions,
  computeRandomOverlapPositions,
  computeScrapbookPositions,
  renderIgStoryBlob,
} from './igStoryCollage';

interface IgStoryCollageModalProps {
  records: ChekiListItem[];
  onClose: () => void;
}

const LAYOUT_OPTIONS: Array<{ id: StoryLayoutMode; label: string }> = [
  { id: 'auto', label: '自動' },
  { id: 'random', label: '隨機重疊' },
  { id: '3', label: '3 格' },
  { id: '4', label: '4 格' },
  { id: '6', label: '6 格' },
  { id: '9', label: '9 宮格' },
  { id: '12', label: '12 格' },
  { id: 'free', label: '自由拉動' },
];

const MAX_SELECT = 16;

const PickerThumb: React.FC<{
  item: ChekiListItem;
  selectedIndex: number; // -1 if unselected
  onToggle: () => void;
}> = ({ item, selectedIndex, onToggle }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item.thumbBlob) return;
    const u = URL.createObjectURL(item.thumbBlob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [item.thumbBlob]);

  const isSelected = selectedIndex >= 0;

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`relative overflow-hidden rounded-2xl border-2 bg-[var(--panel2)] transition active:scale-95 ${
        isSelected
          ? 'border-[var(--pink-deep)] ring-2 ring-[var(--pink)]'
          : 'border-[var(--line)]'
      }`}
    >
      <div className="aspect-[3/4] w-full p-1">
        {url && (
          <img
            src={url}
            alt={item.memberName || 'cheki'}
            className="h-full w-full rounded-xl object-contain"
          />
        )}
      </div>
      <span
        className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-black shadow ${
          isSelected
            ? 'bg-[var(--pink-deep)] text-white'
            : 'bg-black/35 text-white'
        }`}
      >
        {isSelected ? selectedIndex + 1 : ''}
      </span>
      <p className="truncate bg-white/90 px-1.5 py-1 text-[10px] font-black text-[var(--ink)]">
        {item.memberName || item.eventDate}
      </p>
    </button>
  );
};

export const IgStoryCollageModal: React.FC<IgStoryCollageModalProps> = ({
  records,
  onClose,
}) => {
  const { pick } = useT();
  const completeRecords = useMemo(
    () => records.filter((r) => !isPendingPhoto(r) && Boolean(r.thumbBlob)),
    [records],
  );

  const [step, setStep] = useState<'pick' | 'arrange'>('pick');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    completeRecords.slice(0, Math.min(9, completeRecords.length)).map((r) => r.id),
  );

  // Arrange state
  const [layoutMode, setLayoutMode] = useState<StoryLayoutMode>('auto');
  const [bgId, setBgId] = useState<StoryBgPresetId>('pink');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [showWatermark, setShowWatermark] = useState(true);
  const [cards, setCards] = useState<StoryCardItem[]>([]);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [allScale, setAllScale] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const stagePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    targetCardId: string | null;
    startWidthFrac: number;
    startAllScale: number;
  } | null>(null);
  const dragRef = useRef<{
    cardId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Clean up object URLs on unmount
  const createdUrlsRef = useRef<string[]>([]);
  useEffect(() => {
    return () => {
      for (const u of createdUrlsRef.current) URL.revokeObjectURL(u);
      createdUrlsRef.current = [];
    };
  }, []);

  const memberOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of completeRecords) {
      if (r.memberName.trim()) set.add(r.memberName.trim());
    }
    return Array.from(set);
  }, [completeRecords]);

  const visiblePickerRecords = useMemo(() => {
    if (memberFilter === 'all') return completeRecords;
    return completeRecords.filter((r) => r.memberName.trim() === memberFilter);
  }, [completeRecords, memberFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECT) return prev;
      return [...prev, id];
    });
  };

  const enterArrangeStep = async () => {
    if (selectedIds.length === 0) return;

    // Revoke previous URLs
    for (const u of createdUrlsRef.current) URL.revokeObjectURL(u);
    createdUrlsRef.current = [];

    const byId = new Map(completeRecords.map((r) => [r.id, r]));
    const loadedCards: StoryCardItem[] = [];

    for (let i = 0; i < selectedIds.length; i++) {
      const rec = byId.get(selectedIds[i]);
      if (!rec?.thumbBlob) continue;
      const url = URL.createObjectURL(rec.thumbBlob);
      createdUrlsRef.current.push(url);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 300, h: img.naturalHeight || 400 });
        img.onerror = () => resolve({ w: 300, h: 400 });
        img.src = url;
      });
      loadedCards.push({
        id: `sc_${rec.id}_${i}`,
        chekiId: rec.id,
        imgUrl: url,
        naturalWidth: dims.w,
        naturalHeight: dims.h,
        x: 0.5,
        y: 0.5,
        widthFrac: 0.3,
        rotation: 0,
        zIndex: i + 1,
      });
    }

    const defaultMode: Exclude<StoryLayoutMode, 'free' | 'random'> =
      loadedCards.length === 3
        ? '3'
        : loadedCards.length === 4
          ? '4'
          : loadedCards.length === 6
            ? '6'
            : loadedCards.length === 9
              ? '9'
              : loadedCards.length === 12
                ? '12'
                : 'auto';

    setLayoutMode(defaultMode);
    setAllScale(1);
    setCards(computeGridPositions(loadedCards, defaultMode, Boolean(title.trim())));
    setActiveCardId(null);
    setStep('arrange');
  };

  const applyLayout = (nextMode: StoryLayoutMode) => {
    void hapticLight();
    setLayoutMode(nextMode);
    setAllScale(1);
    if (nextMode === 'random') {
      setCards((prev) => computeRandomOverlapPositions(prev, Boolean(title.trim())));
    } else if (nextMode === 'free') {
      setCards((prev) => computeScrapbookPositions(prev));
    } else {
      setCards((prev) => computeGridPositions(prev, nextMode, Boolean(title.trim())));
    }
  };

  /** Scales all cards simultaneously by updating allScale (0.5 .. 1.6) */
  const applyAllScale = (nextScale: number) => {
    const clamped = Math.max(0.5, Math.min(1.6, nextScale));
    const ratio = clamped / Math.max(0.1, allScale);
    setAllScale(clamped);
    setCards((prev) =>
      prev.map((c) => ({
        ...c,
        widthFrac: Math.max(0.14, Math.min(0.92, c.widthFrac * ratio)),
      })),
    );
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (stagePointersRef.current.size === 2) {
      dragRef.current = null;
      const pts = Array.from(stagePointersRef.current.values());
      const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const target = activeCardId ? cards.find((c) => c.id === activeCardId) : null;
      pinchStartRef.current = {
        dist,
        targetCardId: target ? target.id : null,
        startWidthFrac: target ? target.widthFrac : 0.35,
        startAllScale: allScale,
      };
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stagePointersRef.current.has(e.pointerId)) return;
    stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (stagePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(stagePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchStartRef.current.dist;
      const { targetCardId, startWidthFrac, startAllScale } = pinchStartRef.current;
      if (targetCardId) {
        const nextW = Math.max(0.14, Math.min(0.92, startWidthFrac * ratio));
        setCards((prev) =>
          prev.map((c) => (c.id === targetCardId ? { ...c, widthFrac: nextW } : c)),
        );
      } else {
        applyAllScale(startAllScale * ratio);
      }
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    stagePointersRef.current.delete(e.pointerId);
    if (stagePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
  };

  // Pointer drag handlers on the 9:16 stage
  const handleCardPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    card: StoryCardItem,
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveCardId(card.id);

    // Bring touched card to front
    const maxZ = cards.reduce((m, c) => Math.max(m, c.zIndex), 0);
    setCards((prev) =>
      prev.map((c) => (c.id === card.id ? { ...c, zIndex: maxZ + 1 } : c)),
    );

    dragRef.current = {
      cardId: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - dragRef.current.startX) / rect.width;
    const dy = (e.clientY - dragRef.current.startY) / rect.height;

    if (Math.abs(dx) > 0.005 || Math.abs(dy) > 0.005) {
      if (layoutMode !== 'free') setLayoutMode('free');
    }

    const nextX = Math.max(0.05, Math.min(0.95, dragRef.current.origX + dx));
    const nextY = Math.max(0.06, Math.min(0.94, dragRef.current.origY + dy));
    const targetId = dragRef.current.cardId;

    setCards((prev) =>
      prev.map((c) => (c.id === targetId ? { ...c, x: nextX, y: nextY } : c)),
    );
  };

  const handleCardPointerUp = () => {
    dragRef.current = null;
  };

  const updateActiveCard = (fn: (card: StoryCardItem) => StoryCardItem) => {
    if (!activeCardId) return;
    if (layoutMode !== 'free') setLayoutMode('free');
    setCards((prev) => prev.map((c) => (c.id === activeCardId ? fn(c) : c)));
  };

  const handleExportStory = async () => {
    if (cards.length === 0) return;
    setExporting(true);
    try {
      const blob = await renderIgStoryBlob(cards, {
        bgId,
        title,
        subtitle,
        showWatermark,
      });
      const res = await saveOrShareImages([
        { blob, formatId: 'ig_story', createdAt: Date.now() },
      ]);
      setToast(
        res === 'shared'
          ? '已打開分享選單，可直接揀 Instagram 限時動態 ♡'
          : '已下載 1080×1920 IG Story 圖片 ♡',
      );
      setTimeout(() => setToast(null), 3000);
    } finally {
      setExporting(false);
    }
  };

  const bgPreset = STORY_BG_PRESETS.find((b) => b.id === bgId) ?? STORY_BG_PRESETS[0];
  const activeCard = cards.find((c) => c.id === activeCardId) ?? null;

  return (
    <div className="app-bg modal-enter fixed inset-0 z-[65] flex flex-col">
      {/* Header */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-white px-4 py-2">
        {step === 'arrange' ? (
          <button type="button" onClick={() => setStep('pick')} className="back">
            <ChevronLeft className="h-4 w-4" />
            <span>{pick('重揀相片', '写真を選び直す', 'Re-select')}</span>
          </button>
        ) : (
          <button type="button" onClick={onClose} className="back">
            <X className="h-4 w-4" />
            <span>{pick('關閉', '閉じる', 'Close')}</span>
          </button>
        )}

        <span className="round text-[16px] font-black text-[var(--ink)]">
          {step === 'pick'
            ? pick('IG Story · 選擇相片', 'IGストーリー・写真選択', 'IG Story · Select Photos')
            : pick('IG Story 拼圖排版', 'IGストーリー配置', 'IG Story Layout')}
        </span>

        {step === 'arrange' ? (
          <button type="button" onClick={onClose} aria-label="關閉" className="iconbtn">
            <X className="h-4 w-4" />
          </button>
        ) : (
          <span className="pill pink text-[11px]">
            {selectedIds.length} / {MAX_SELECT}
          </span>
        )}
      </div>

      {/* STEP 1: PHOTO PICKER */}
      {step === 'pick' && (
        <>
          <div className="scroll-area flex-1 overflow-y-auto px-4 py-3">
            <div className="mx-auto max-w-md space-y-3">
              {/* Quick Member Filter + Quick Pick */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMemberFilter('all')}
                  className={`chip min-h-[34px] px-3 py-0.5 text-xs ${
                    memberFilter === 'all' ? 'on' : ''
                  }`}
                >
                  全部 ({completeRecords.length})
                </button>
                {memberOptions.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMemberFilter(m)}
                    className={`chip pink min-h-[34px] px-3 py-0.5 text-xs ${
                      memberFilter === m ? 'on' : ''
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--muted)]">
                  打直／打橫相片都支援，最多可揀 {MAX_SELECT} 張
                </span>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        visiblePickerRecords.slice(0, Math.min(9, MAX_SELECT)).map((r) => r.id),
                      )
                    }
                    className="font-black text-[var(--pink-deep)] underline"
                  >
                    揀 9 張
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="font-bold text-[var(--muted)] underline"
                  >
                    清除
                  </button>
                </div>
              </div>

              {visiblePickerRecords.length === 0 ? (
                <div className="card py-10 text-center text-xs font-bold text-[var(--muted)]">
                  暫時未有已有相嘅拍立得可以揀 ♡
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {visiblePickerRecords.map((item) => (
                    <PickerThumb
                      key={item.id}
                      item={item}
                      selectedIndex={selectedIds.indexOf(item.id)}
                      onToggle={() => toggleSelect(item.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="safe-bottom border-t-2 border-dashed border-[var(--line)] bg-white px-4 py-3">
            <div className="mx-auto max-w-md">
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => void enterArrangeStep()}
                className="btn disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {pick(
                    `下一步：排版（已揀 ${selectedIds.length} 張）`,
                    `次へ：配置する（${selectedIds.length} 枚選択中）`,
                    `Next: Arrange (${selectedIds.length} selected)`,
                  )}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* STEP 2: 9:16 IG STORY CANVAS + CONTROLS */}
      {step === 'arrange' && (
        <>
          {/* Live 9:16 Canvas Preview */}
          <div
            onClick={() => setActiveCardId(null)}
            className="relative flex flex-1 items-center justify-center overflow-hidden bg-[var(--panel2)] px-4 py-3"
          >
            <div
              ref={stageRef}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              className="relative aspect-[9/16] h-full max-h-[50vh] overflow-hidden rounded-[22px] border-4 border-white shadow-[0_14px_32px_rgba(70,48,58,0.2)] select-none touch-none"
              style={{
                background: `linear-gradient(160deg, ${bgPreset.gradTop}, ${bgPreset.gradBottom})`,
              }}
            >
              {/* Subtle dot pattern overlay */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage: `radial-gradient(${bgPreset.dotColor} 2px, transparent 2.4px)`,
                  backgroundSize: '18px 18px',
                }}
              />

              {/* Optional Title */}
              {title.trim() && (
                <div className="pointer-events-none absolute inset-x-3 top-[4.5%] z-0 text-center">
                  <p
                    className="round truncate text-[15px] font-black leading-tight"
                    style={{ color: bgPreset.ink }}
                  >
                    {title}
                  </p>
                  {subtitle.trim() && (
                    <p
                      className="truncate text-[9px] font-bold"
                      style={{ color: bgPreset.subInk }}
                    >
                      {subtitle}
                    </p>
                  )}
                </div>
              )}

              {/* Interactive Draggable Cheki Cards */}
              {cards.map((card) => {
                const isSelected = card.id === activeCardId;
                const aspect = card.naturalWidth / Math.max(1, card.naturalHeight);
                const heightFrac =
                  (card.widthFrac * STORY_WIDTH) / Math.max(0.25, aspect) / STORY_HEIGHT;

                return (
                  <div
                    key={card.id}
                    onPointerDown={(e) => handleCardPointerDown(e, card)}
                    onPointerMove={handleCardPointerMove}
                    onPointerUp={handleCardPointerUp}
                    onPointerCancel={handleCardPointerUp}
                    style={{
                      left: `${card.x * 100}%`,
                      top: `${card.y * 100}%`,
                      width: `${card.widthFrac * 100}%`,
                      height: `${heightFrac * 100}%`,
                      zIndex: card.zIndex,
                      transform: `translate(-50%, -50%) rotate(${card.rotation}deg)`,
                    }}
                    className={`absolute cursor-grab overflow-hidden rounded-[6px] bg-white shadow-md active:cursor-grabbing ${
                      isSelected ? 'ring-2 ring-[var(--pink-deep)] ring-offset-1' : ''
                    }`}
                  >
                    <img
                      src={card.imgUrl}
                      alt="story cheki"
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  </div>
                );
              })}

              {/* Optional Watermark */}
              {showWatermark && (
                <span
                  className="pointer-events-none absolute inset-x-0 bottom-[3%] text-center text-[8.5px] font-black opacity-75"
                  style={{ color: bgPreset.subInk }}
                >
                  ✦ 推藏 OshiVault ✦
                </span>
              )}
            </div>

            {toast && (
              <div className="absolute bottom-3 rounded-full border-2 border-white bg-[var(--ink)] px-4 py-1.5 text-xs font-black text-white shadow-lg">
                {toast}
              </div>
            )}
          </div>

          {/* Controls Sheet */}
          <div className="safe-bottom scroll-area max-h-[44vh] overflow-y-auto border-t-2 border-dashed border-[var(--line)] bg-white px-4 pb-3 pt-3">
            <div className="mx-auto max-w-md space-y-2.5">
              {/* Active Card Floating Controls (when a photo is tapped) */}
              {activeCard ? (
                <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-2xl border-2 border-[var(--pink)] bg-[var(--pink-soft)] px-2.5 py-2">
                  <span className="text-[11px] font-black text-[var(--pink-deep)]">
                    已選相片（可直接拖曳）
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="縮小相片"
                      onClick={() =>
                        updateActiveCard((c) => ({
                          ...c,
                          widthFrac: Math.max(0.16, c.widthFrac - 0.05),
                        }))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="放大相片"
                      onClick={() =>
                        updateActiveCard((c) => ({
                          ...c,
                          widthFrac: Math.min(0.92, c.widthFrac + 0.05),
                        }))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="向左旋轉"
                      onClick={() =>
                        updateActiveCard((c) => ({
                          ...c,
                          rotation: Math.max(-45, c.rotation - 8),
                        }))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="向右旋轉"
                      onClick={() =>
                        updateActiveCard((c) => ({
                          ...c,
                          rotation: Math.min(45, c.rotation + 8),
                        }))
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="移至最前"
                      onClick={() => {
                        const maxZ = cards.reduce((m, c) => Math.max(m, c.zIndex), 0);
                        updateActiveCard((c) => ({ ...c, zIndex: maxZ + 1 }));
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[var(--pink-deep)] shadow-sm"
                    >
                      <ArrowUpToLine className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="flex items-center justify-center gap-1 text-[11px] font-bold text-[var(--muted)]">
                  <Hand className="h-3.5 w-3.5 text-[var(--pink-deep)]" />
                  <span>揀格數自動排，或者直接點住相片拖曳／縮放／旋轉</span>
                </p>
              )}

              {/* Layout Mode Chips: 自動 / 隨機重疊 / 3格 / 4格 / 6格 / 9宮格 / 12格 / 自由拉動 */}
              <div className="chips scroll">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyLayout(opt.id)}
                    className={`chip min-h-[34px] px-3 py-1 text-xs ${
                      layoutMode === opt.id ? 'pink on' : ''
                    }`}
                  >
                    {opt.id === 'random' ? (
                      <Shuffle className="h-3 w-3" />
                    ) : opt.id === 'free' ? (
                      <Hand className="h-3 w-3" />
                    ) : (
                      <Grid className="h-3 w-3" />
                    )}
                    <span>
                      {opt.id === 'auto'
                        ? pick('自動', '自動', 'Auto')
                        : opt.id === 'random'
                          ? pick('隨機重疊', 'ランダム重ね', 'Random Scatter')
                          : opt.id === 'free'
                            ? pick('自由拉動', '自由配置', 'Freeform')
                            : pick(opt.label, `${opt.id}分割`, `${opt.id} Grid`)}
                    </span>
                  </button>
                ))}
              </div>

              {/* Simultaneous Scale All Photos Slider */}
              <div className="flex items-center gap-2 rounded-2xl bg-[var(--panel2)] px-3 py-1.5">
                <span className="shrink-0 text-[11px] font-black text-[var(--muted)]">
                  {pick('全部縮放', '一括サイズ', 'Scale All')}
                </span>
                <button
                  type="button"
                  aria-label={pick('全部縮小', 'すべて縮小', 'Shrink all')}
                  onClick={() => applyAllScale(allScale - 0.1)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="range"
                  min={0.5}
                  max={1.6}
                  step={0.05}
                  value={allScale}
                  onChange={(e) => applyAllScale(parseFloat(e.target.value))}
                  aria-label={pick('全部縮放比例', '一括サイズ倍率', 'Scale all photos')}
                  className="h-2 flex-1 accent-[var(--pink-deep)]"
                />
                <button
                  type="button"
                  aria-label={pick('全部放大', 'すべて拡大', 'Enlarge all')}
                  onClick={() => applyAllScale(allScale + 0.1)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <span className="w-9 text-right font-mono text-[11px] font-black text-[var(--pink-deep)]">
                  {Math.round(allScale * 100)}%
                </span>
              </div>

              {/* Background Swatches + Watermark Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {STORY_BG_PRESETS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      aria-label={`背景色 ${bg.label}`}
                      onClick={() => setBgId(bg.id)}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition ${
                        bgId === bg.id
                          ? 'scale-110 border-[var(--ink)] shadow'
                          : 'border-white shadow-sm'
                      }`}
                      style={{ background: bg.swatch }}
                    >
                      {bgId === bg.id && (
                        <Check
                          className={`h-3.5 w-3.5 ${
                            bg.id === 'cream' ? 'text-[var(--ink)]' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-black text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={showWatermark}
                    onChange={(e) => setShowWatermark(e.target.checked)}
                    className="h-4 w-4 accent-[var(--pink-deep)]"
                  />
                  <span>{pick('推藏水印', 'ロゴ表示', 'Watermark')}</span>
                </label>
              </div>

              {/* Optional Story Title + Subtitle */}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Story 標題（可選）"
                  className="input py-2 text-xs"
                />
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="副標 / 日期（可選）"
                  className="input py-2 text-xs"
                />
              </div>

              {/* Export IG Story Button */}
              <button
                type="button"
                disabled={exporting || cards.length === 0}
                onClick={() => void handleExportStory()}
                className="btn sm"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                <span>
                  {exporting
                    ? pick('正在生成高清 IG Story...', '高画質画像を生成中...', 'Rendering IG Story...')
                    : pick('匯出 IG Story (1080×1920)', 'IGストーリー用に書き出す (1080×1920)', 'Export IG Story (1080×1920)')}
                </span>
                <Download className="h-3.5 w-3.5 opacity-80" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
