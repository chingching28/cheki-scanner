import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Download,
  Frame,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { INSTAX_FORMAT_LIST } from '../../constants/instaxFormats';
import { chekiRepository } from '../../db/chekiRepository';
import { computeSmartAutoGrade } from '../../engine/autoColorGrade';
import {
  DEFAULT_ENHANCE_PARAMS,
  EnhanceParams,
  WebGLChekiRenderer,
  renderChekiToBlob,
} from '../../engine/webglRenderer';
import { TranslationDict } from '../../i18n/translations';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { ImageQualityMode, useSettingsStore } from '../../store/settingsStore';
import { UpscaleProgressInfo, upscalerClient } from '../../workers/upscalerClient';
import { saveOrShareImages } from '../export/exportImage';

interface SliderConfig {
  key: keyof Pick<
    EnhanceParams,
    'dehaze' | 'sharpen' | 'exposure' | 'contrast' | 'warmth' | 'saturation' | 'shadowLift'
  >;
  labelKey?: keyof Pick<
    TranslationDict,
    | 'sliderExposure'
    | 'sliderContrast'
    | 'sliderWarmth'
    | 'sliderSaturation'
    | 'sliderShadow'
    | 'sliderSharpen'
  >;
  fallbackLabel?: string;
  min: number;
  max: number;
}

const SLIDERS: SliderConfig[] = [
  { key: 'dehaze', fallbackLabel: '去反光', min: 0, max: 1 },
  { key: 'sharpen', labelKey: 'sliderSharpen', min: 0, max: 1 },
  { key: 'exposure', labelKey: 'sliderExposure', min: -1, max: 1 },
  { key: 'contrast', labelKey: 'sliderContrast', min: -1, max: 1 },
  { key: 'warmth', labelKey: 'sliderWarmth', min: -1, max: 1 },
  { key: 'saturation', labelKey: 'sliderSaturation', min: -1, max: 1 },
  { key: 'shadowLift', labelKey: 'sliderShadow', min: 0, max: 1 },
];

export const EnhancePanel: React.FC = () => {
  const { t, pick } = useT();
  const imageQuality = useSettingsStore((s) => s.imageQuality);
  const setImageQuality = useSettingsStore((s) => s.setImageQuality);
  const items = useScanStore((s) => s.items);
  const activeItemId = useScanStore((s) => s.activeItemId);
  const setScreen = useScanStore((s) => s.setScreen);
  const fillPendingId = useScanStore((s) => s.fillPendingId);
  const setFillPendingId = useScanStore((s) => s.setFillPendingId);
  const editingGalleryTarget = useScanStore((s) => s.editingGalleryTarget);
  const setEditingGalleryTarget = useScanStore((s) => s.setEditingGalleryTarget);
  const setCornerBackScreen = useScanStore((s) => s.setCornerBackScreen);
  const removeItem = useScanStore((s) => s.removeItem);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveCropMode = useScanStore((s) => s.updateActiveCropMode);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);
  const setItemOutput = useScanStore((s) => s.setItemOutput);

  const item = items.find((it) => it.id === activeItemId);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLChekiRenderer | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [activeSlider, setActiveSlider] = useState<SliderConfig['key']>('dehaze');
  const [activePreset, setActivePreset] = useState<
    'auto' | 'natural' | 'antiglare' | 'clear' | 'warm' | null
  >('natural');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Plan B: On-demand local 2x AI Super-Resolution state
  const [aiBusy, setAiBusy] = useState(false);
  const [aiProgress, setAiProgress] = useState<UpscaleProgressInfo | null>(null);
  const [aiBlob, setAiBlob] = useState<Blob | null>(null);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);

  const clearAiResult = () => {
    setAiBlob(null);
  };

  // Single clean object-URL lifecycle derived strictly from aiBlob (zero double-revoke)
  useEffect(() => {
    if (!aiBlob) {
      setAiPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(aiBlob);
    setAiPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [aiBlob]);

  useEffect(() => {
    if (!item || !canvasRef.current) return;
    let cancelled = false;
    let fallbackObjUrl: string | null = null;
    setImageLoaded(false);
    clearAiResult();

    const loadImg = (src: string, allowBlobFallback: boolean) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled || !canvasRef.current) return;
        imgRef.current = img;
        try {
          if (!rendererRef.current) {
            rendererRef.current = new WebGLChekiRenderer(canvasRef.current);
          }
          rendererRef.current.setSourceImage(img);
          setImageLoaded(true);
        } catch (err) {
          console.error('WebGL2 init failed:', err);
        }
      };
      img.onerror = () => {
        if (cancelled) return;
        if (allowBlobFallback && item.sourceBlob) {
          fallbackObjUrl = URL.createObjectURL(item.sourceBlob);
          loadImg(fallbackObjUrl, false);
        }
      };
      img.src = src;
    };

    loadImg(item.sourceUrl, true);

    return () => {
      cancelled = true;
      if (fallbackObjUrl) URL.revokeObjectURL(fallbackObjUrl);
    };
  }, [item?.id, item?.sourceUrl, item?.sourceBlob]);

  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!imageLoaded || !item || !rendererRef.current) return;
    rendererRef.current.render(item.quad, item.formatId, item.cropMode, item.enhance, 0.72);
  }, [imageLoaded, aiPreviewUrl, item?.quad, item?.formatId, item?.cropMode, item?.enhance]);

  if (!item) return null;

  const renderFinalBlob = async (): Promise<Blob | null> => {
    // If user applied 2x AI Super-Resolution, use that crisp AI-enhanced blob!
    if (aiBlob) {
      setItemOutput(item.id, aiBlob);
      return aiBlob;
    }
    if (!imgRef.current) return null;
    const blob = await renderChekiToBlob(
      imgRef.current,
      item.quad,
      item.formatId,
      item.cropMode,
      item.enhance,
    );
    setItemOutput(item.id, blob);
    return blob;
  };

  const handleRunAiUpscale = async () => {
    if (aiBlob) {
      // Toggle off back to WebGL2 preview
      clearAiResult();
      return;
    }
    if (!imgRef.current) return;
    setAiBusy(true);
    setAiProgress({ stage: 'loading', done: 0, total: 1 });
    try {
      // Render current color-graded image at ~0.55x (~580px) so 2x AI outputs ~1160px crisp result
      const baseBlob = await renderChekiToBlob(
        imgRef.current,
        item.quad,
        item.formatId,
        item.cropMode,
        item.enhance,
        'image/jpeg',
        0.96,
        0.55,
      );
      const enhancedBlob = await upscalerClient.upscaleBlob(baseBlob, (p) => {
        setAiProgress(p);
      });
      setAiBlob(enhancedBlob);
      setToast('✨ AI 高清增強已完成（2× 本機處理）');
      setTimeout(() => setToast(null), 2400);
    } catch {
      setToast('本機高清引擎暫時未載入，已保留去反光銳化畫質');
      setTimeout(() => setToast(null), 2600);
    } finally {
      setAiBusy(false);
      setAiProgress(null);
    }
  };

  const handleCancelGalleryEdit = () => {
    setEditingGalleryTarget(null);
    removeItem(item.id);
    setScreen('gallery');
  };

  const handleSaveToQueue = async () => {
    setSaving(true);
    try {
      const blob = await renderFinalBlob();
      if (editingGalleryTarget && blob) {
        await chekiRepository.replacePhoto(
          editingGalleryTarget.recordId,
          editingGalleryTarget.side,
          blob,
          {
            formatId: item.formatId,
            cropMode: item.cropMode,
          },
        );
        setEditingGalleryTarget(null);
        removeItem(item.id);
        setScreen('gallery');
        return;
      }
      if (fillPendingId && blob) {
        await chekiRepository.fillPendingPhoto(fillPendingId, blob, {
          formatId: item.formatId,
          cropMode: item.cropMode,
        });
        setFillPendingId(null);
        removeItem(item.id);
        setScreen('gallery');
        return;
      }
      setScreen('queue');
    } finally {
      setSaving(false);
    }
  };

  const handleInstantExport = async () => {
    setSaving(true);
    try {
      const blob = await renderFinalBlob();
      if (blob) {
        const result = await saveOrShareImages([
          { blob, formatId: item.formatId, createdAt: item.createdAt },
        ]);
        setToast(result === 'shared' ? t.toastShared : t.toastDownloaded);
        setTimeout(() => setToast(null), 2200);
      }
    } finally {
      setSaving(false);
    }
  };

  const activeConfig = SLIDERS.find((s) => s.key === activeSlider) ?? SLIDERS[0];
  const currentValue = item.enhance[activeConfig.key] ?? 0;
  const getSliderLabel = (s: SliderConfig) =>
    s.labelKey
      ? t[s.labelKey]
      : s.key === 'dehaze'
        ? pick('去反光', '反射除去', 'Anti-Glare')
        : (s.fallbackLabel ?? s.key);

  const applyEnhancePatch = (patch: Partial<EnhanceParams>) => {
    if (aiBlob) clearAiResult();
    updateActiveEnhance(patch);
  };

  return (
    <div className="flex h-full w-full flex-col">
      {/* Header */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-4 py-2">
        {editingGalleryTarget ? (
          <button type="button" onClick={handleCancelGalleryEdit} className="back">
            <ChevronLeft className="h-4 w-4" />
            <span>{pick('取消', 'キャンセル', 'Cancel')}</span>
          </button>
        ) : (
          <button type="button" onClick={() => setScreen('corners')} className="back">
            <ChevronLeft className="h-4 w-4" />
            <span>{t.btnAdjustCorners}</span>
          </button>
        )}

        <span className="round text-[16px] font-black text-[var(--ink)]">
          {editingGalleryTarget
            ? pick('重新調色 / 裁切', '再補正・トリミング', 'Re-edit Photo')
            : t.titleEnhance}
        </span>

        <div className="flex items-center gap-1.5">
          {editingGalleryTarget && (
            <button
              type="button"
              onClick={() => {
                setCornerBackScreen('enhance');
                setScreen('corners');
              }}
              className="chip pink min-h-[36px] px-2.5 py-1 text-xs"
            >
              <span>{t.btnAdjustCorners}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActivePreset('natural');
              applyEnhancePatch({
                ...DEFAULT_ENHANCE_PARAMS,
                wbGains: item.enhance.wbGains,
              });
            }}
            className="chip min-h-[36px] px-3 py-1 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.btnReset}</span>
          </button>
        </div>
      </div>

      {/* Live WebGL2 Preview (or 2x AI Enhanced Preview) */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        <div className="relative flex max-h-full max-w-full items-center justify-center rounded-[22px] border-4 border-white bg-white p-1.5 shadow-[0_12px_28px_rgba(70,48,58,0.16)]">
          {/* Keep WebGL2 canvas mounted & visible (never display:none) so iOS Safari never clears its buffer */}
          <canvas
            ref={canvasRef}
            className="block max-h-[40vh] max-w-full rounded-[14px] object-contain"
          />
          {aiPreviewUrl && (
            <img
              src={aiPreviewUrl}
              alt="AI enhanced cheki"
              className="absolute inset-1.5 h-[calc(100%-0.75rem)] w-[calc(100%-0.75rem)] rounded-[14px] bg-white object-contain"
            />
          )}
          {aiPreviewUrl && (
            <span className="absolute right-3 top-3 z-10 rounded-full bg-[var(--pink-deep)] px-2.5 py-0.5 text-[10.5px] font-black text-white shadow">
              ✨ AI 2× 高清
            </span>
          )}
        </div>

        {toast && (
          <div className="absolute bottom-3 rounded-full border-2 border-white bg-[var(--ink)] px-4 py-1.5 text-xs font-black text-white shadow-lg">
            {toast}
          </div>
        )}
      </div>

      {/* Pastel Controls Sheet */}
      <div className="safe-bottom scroll-area max-h-[52vh] overflow-y-auto border-t-2 border-dashed border-[var(--line)] bg-[var(--panel2)] px-4 pt-3 pb-3">
        <div className="mx-auto max-w-md space-y-2.5">
          {/* Keep Border vs Photo Only + On-Demand 2x AI Super-Resolution Button */}
          <div className="flex items-center gap-2">
            <div className="seg flex-1">
              <button
                type="button"
                onClick={() => {
                  clearAiResult();
                  updateActiveCropMode('full');
                }}
                className={item.cropMode === 'full' ? 'on' : ''}
              >
                <Frame className="h-3.5 w-3.5" />
                <span>{t.cropFullCard}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAiResult();
                  updateActiveCropMode('photo');
                }}
                className={item.cropMode === 'photo' ? 'on' : ''}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{t.cropPhotoOnly}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={aiBusy || saving || !imageLoaded}
              onClick={() => void handleRunAiUpscale()}
              className={`flex min-h-[40px] shrink-0 items-center gap-1 rounded-full border-2 px-3 text-xs font-black transition active:scale-95 disabled:opacity-50 ${
                aiBlob
                  ? 'border-[#159a7c] bg-[var(--mint-soft)] text-[#159a7c]'
                  : 'border-[var(--pink-deep)] bg-[var(--pink-soft)] text-[var(--pink-deep)]'
              }`}
            >
              {aiBusy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {aiProgress?.stage === 'loading'
                      ? '載入模型…'
                      : `${aiProgress?.done ?? 0}/${aiProgress?.total ?? 1}`}
                  </span>
                </>
              ) : aiBlob ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{pick('已高清 ✓', '高画質済 ✓', 'HD ✓')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{pick('AI 高清 2×', 'AI 高画質 2×', 'AI HD 2×')}</span>
                </>
              )}
            </button>
          </div>

          {/* White-Border Auto WB Switch */}
          <div className="card flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <b className="block text-[13px] font-black text-[var(--ink)]">
                {t.autoWbTitle}
              </b>
              <span className="block text-[11px] font-semibold text-[var(--muted)]">
                {t.autoWbDesc}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={item.enhance.autoWhiteBalance}
              aria-label={t.autoWbTitle}
              onClick={() =>
                applyEnhancePatch({ autoWhiteBalance: !item.enhance.autoWhiteBalance })
              }
              className="switch"
            />
          </div>

          {/* 5 Presets (Smart Auto Color Grade + Natural + Anti-Glare HD + Clear + Warm) + Format */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={!imageLoaded}
                onClick={() => {
                  if (!imgRef.current) return;
                  setActivePreset('auto');
                  const res = computeSmartAutoGrade(imgRef.current, item.quad, item.formatId);
                  applyEnhancePatch(res.params);
                  setToast(`✨ 智能調色：${res.summaryTags.slice(0, 3).join('・')}`);
                  setTimeout(() => setToast(null), 2400);
                }}
                className={`chip pink min-h-[34px] gap-1 px-3 py-1 text-xs ${
                  activePreset === 'auto' ? 'on' : ''
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>智能調色</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePreset('natural');
                  applyEnhancePatch({
                    autoWhiteBalance: true,
                    exposure: 0.06,
                    contrast: 0.08,
                    warmth: 0,
                    saturation: 0.06,
                    shadowLift: 0.14,
                    sharpen: 0.28,
                    dehaze: 0.12,
                  });
                }}
                className={`chip pink min-h-[34px] px-3 py-1 text-xs ${
                  activePreset === 'natural' ? 'on' : ''
                }`}
              >
                {t.presetNatural}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePreset('antiglare');
                  applyEnhancePatch({
                    autoWhiteBalance: true,
                    exposure: 0.04,
                    contrast: 0.16,
                    warmth: -0.02,
                    saturation: 0.1,
                    shadowLift: 0.18,
                    sharpen: 0.55,
                    dehaze: 0.52,
                  });
                }}
                className={`chip pink min-h-[34px] px-3 py-1 text-xs ${
                  activePreset === 'antiglare' ? 'on' : ''
                }`}
              >
                去反光高清
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePreset('clear');
                  applyEnhancePatch({
                    autoWhiteBalance: true,
                    exposure: 0.16,
                    contrast: 0.12,
                    warmth: -0.06,
                    saturation: 0.12,
                    shadowLift: 0.22,
                    sharpen: 0.38,
                    dehaze: 0.24,
                  });
                }}
                className={`chip pink min-h-[34px] px-3 py-1 text-xs ${
                  activePreset === 'clear' ? 'on' : ''
                }`}
              >
                {t.presetClear}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePreset('warm');
                  applyEnhancePatch({
                    autoWhiteBalance: false,
                    exposure: 0.05,
                    contrast: 0.14,
                    warmth: 0.22,
                    saturation: -0.05,
                    shadowLift: 0.1,
                    sharpen: 0.2,
                    dehaze: 0.1,
                  });
                }}
                className={`chip pink min-h-[34px] px-3 py-1 text-xs ${
                  activePreset === 'warm' ? 'on' : ''
                }`}
              >
                {t.presetWarm}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {INSTAX_FORMAT_LIST.map((spec) => (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => {
                    clearAiResult();
                    updateActiveFormat(spec.id);
                  }}
                  className={`chip min-h-[32px] px-2.5 py-0.5 text-[11px] ${
                    item.formatId === spec.id ? 'on' : ''
                  }`}
                >
                  {spec.shortLabel}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  applyEnhancePatch({ landscape: !item.enhance.landscape })
                }
                className={`chip min-h-[32px] px-2.5 py-0.5 text-[11px] ${
                  item.enhance.landscape ? 'on' : ''
                }`}
              >
                {item.enhance.landscape ? '橫向' : '直向'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextRot = (((item.enhance.rotation ?? 0) + 90) % 360) as
                    | 0
                    | 90
                    | 180
                    | 270;
                  applyEnhancePatch({ rotation: nextRot });
                }}
                aria-label="旋轉 90°"
                className="chip min-h-[32px] gap-1 px-2.5 py-0.5 text-[11px]"
              >
                <RotateCw className="h-3 w-3" />
                <span>旋轉</span>
              </button>
            </div>
          </div>

          {/* 7 Sliders Selector + Active Range */}
          <div className="chips scroll">
            {SLIDERS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setActiveSlider(s.key)}
                className={`chip min-h-[34px] px-3 py-1 text-xs ${
                  activeSlider === s.key ? 'on' : ''
                }`}
              >
                {getSliderLabel(s)}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 px-1">
            <span className="w-14 text-xs font-black text-[var(--muted)]">
              {getSliderLabel(activeConfig)}
            </span>
            <input
              type="range"
              min={activeConfig.min}
              max={activeConfig.max}
              step={0.02}
              value={currentValue}
              onChange={(e) => {
                setActivePreset(null);
                applyEnhancePatch({ [activeConfig.key]: parseFloat(e.target.value) });
              }}
              className="h-2 flex-1 accent-[var(--pink-deep)]"
            />
            <span className="w-10 text-right font-mono text-xs font-black text-[var(--pink-deep)]">
              {Math.round(currentValue * 100)}
            </span>
          </div>

          {/* Save & Export Quality Selector (Standard / HD / Ultra PNG) */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-1.5">
            <span className="shrink-0 text-[11px] font-black text-[var(--muted)]">
              {pick('儲存畫質', '保存画質', 'Quality')}
            </span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['standard', pick('標準', '標準', 'Standard')],
                  ['hd', pick('高清 HD', '高画質 HD', 'HD')],
                  ['ultra', pick('超清 PNG', '最高 PNG', 'Ultra PNG')],
                ] as Array<[ImageQualityMode, string]>
              ).map(([qMode, label]) => (
                <button
                  key={qMode}
                  type="button"
                  onClick={() => setImageQuality(qMode)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-black transition ${
                    imageQuality === qMode
                      ? 'bg-[var(--pink-deep)] text-white shadow-sm'
                      : 'bg-[var(--panel2)] text-[var(--muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Actions (symmetrical 50/50 left & right buttons) */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving || aiBusy}
              onClick={handleInstantExport}
              className="btn ghost sm"
            >
              <Download className="h-4 w-4" />
              <span>{t.btnSaveNow}</span>
            </button>

            <button
              type="button"
              disabled={saving || aiBusy}
              onClick={handleSaveToQueue}
              className="btn sm"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>
                {editingGalleryTarget
                  ? pick('儲存相片修改', '変更を保存', 'Save Photo')
                  : fillPendingId
                    ? pick('完成並補相 ♡', '写真を追加して完了 ♡', 'Fill Pending ♡')
                    : t.btnDoneAddToQueue}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
