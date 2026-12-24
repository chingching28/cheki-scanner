import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Frame,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { INSTAX_FORMAT_LIST } from '../../constants/instaxFormats';
import {
  DEFAULT_ENHANCE_PARAMS,
  EnhanceParams,
  WebGLChekiRenderer,
  renderChekiToBlob,
} from '../../engine/webglRenderer';
import { TranslationDict } from '../../i18n/translations';
import { useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { saveOrShareImages } from '../export/exportImage';

interface SliderConfig {
  key: keyof Pick<
    EnhanceParams,
    'exposure' | 'contrast' | 'warmth' | 'saturation' | 'shadowLift' | 'sharpen'
  >;
  labelKey: keyof Pick<
    TranslationDict,
    | 'sliderExposure'
    | 'sliderContrast'
    | 'sliderWarmth'
    | 'sliderSaturation'
    | 'sliderShadow'
    | 'sliderSharpen'
  >;
  min: number;
  max: number;
}

const SLIDERS: SliderConfig[] = [
  { key: 'exposure', labelKey: 'sliderExposure', min: -1, max: 1 },
  { key: 'contrast', labelKey: 'sliderContrast', min: -1, max: 1 },
  { key: 'warmth', labelKey: 'sliderWarmth', min: -1, max: 1 },
  { key: 'saturation', labelKey: 'sliderSaturation', min: -1, max: 1 },
  { key: 'shadowLift', labelKey: 'sliderShadow', min: 0, max: 1 },
  { key: 'sharpen', labelKey: 'sliderSharpen', min: 0, max: 1 },
];

export const EnhancePanel: React.FC = () => {
  const { t } = useT();
  const items = useScanStore((s) => s.items);
  const activeItemId = useScanStore((s) => s.activeItemId);
  const setScreen = useScanStore((s) => s.setScreen);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveCropMode = useScanStore((s) => s.updateActiveCropMode);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);
  const setItemOutput = useScanStore((s) => s.setItemOutput);

  const item = items.find((it) => it.id === activeItemId);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLChekiRenderer | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [activeSlider, setActiveSlider] = useState<SliderConfig['key']>('exposure');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Initialize WebGL2 renderer and load source image
  useEffect(() => {
    if (!item || !canvasRef.current) return;
    let cancelled = false;

    const renderer = new WebGLChekiRenderer(canvasRef.current);
    rendererRef.current = renderer;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      renderer.setSourceImage(img);
      setImageLoaded(true);
    };
    img.src = item.sourceUrl;

    return () => {
      cancelled = true;
      setImageLoaded(false);
      renderer.dispose();
      rendererRef.current = null;
      imgRef.current = null;
    };
  }, [item?.id, item?.sourceUrl]);

  // Re-render 60fps preview whenever enhance params, format, cropMode, or quad change
  useEffect(() => {
    if (!imageLoaded || !item || !rendererRef.current) return;
    // Preview at 0.5x resolution (~540x860) for instant mobile responsiveness
    rendererRef.current.render(item.quad, item.formatId, item.cropMode, item.enhance, 0.5);
  }, [
    imageLoaded,
    item?.quad,
    item?.formatId,
    item?.cropMode,
    item?.enhance,
  ]);

  if (!item) return null;

  const renderFinalBlob = async (): Promise<Blob | null> => {
    if (!imgRef.current) return null;
    const blob = await renderChekiToBlob(
      imgRef.current,
      item.quad,
      item.formatId,
      item.cropMode,
      item.enhance
    );
    setItemOutput(item.id, blob);
    return blob;
  };

  const handleSaveToQueue = async () => {
    setSaving(true);
    try {
      await renderFinalBlob();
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
  const currentValue = item.enhance[activeConfig.key];

  return (
    <div className="flex h-full w-full flex-col bg-slate-950">
      {/* Header */}
      <div className="safe-top flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button
          type="button"
          onClick={() => setScreen('corners')}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 border border-white/10"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.btnAdjustCorners}</span>
        </button>

        <span className="text-sm font-semibold text-white">{t.titleEnhance}</span>

        <button
          type="button"
          onClick={() =>
            updateActiveEnhance({
              ...DEFAULT_ENHANCE_PARAMS,
              wbGains: item.enhance.wbGains,
            })
          }
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 border border-white/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t.btnReset}</span>
        </button>
      </div>

      {/* Live WebGL2 Preview */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-5">
        <canvas
          ref={canvasRef}
          className="max-h-full max-w-full rounded-md shadow-2xl shadow-black/70 ring-1 ring-white/15"
        />

        {toast && (
          <div className="absolute bottom-4 rounded-full bg-emerald-500/90 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        )}
      </div>

      {/* Controls Sheet */}
      <div className="safe-bottom space-y-3 bg-slate-900/95 px-4 pt-3 pb-4 border-t border-white/10">
        {/* Quick Toggles: Full Card vs Photo Only + Auto White-Border WB + Format */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-full bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => updateActiveCropMode('full')}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                item.cropMode === 'full'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-300'
              }`}
            >
              <Frame className="h-3.5 w-3.5" />
              <span>{t.cropFullCard}</span>
            </button>
            <button
              type="button"
              onClick={() => updateActiveCropMode('photo')}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                item.cropMode === 'photo'
                  ? 'bg-white text-slate-950'
                  : 'text-slate-300'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{t.cropPhotoOnly}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              updateActiveEnhance({ autoWhiteBalance: !item.enhance.autoWhiteBalance })
            }
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
              item.enhance.autoWhiteBalance
                ? 'bg-pink-500/20 text-pink-200 border-pink-400/40'
                : 'bg-slate-800 text-slate-300 border-white/10'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{item.enhance.autoWhiteBalance ? t.autoWbOn : t.autoWbOff}</span>
          </button>
        </div>

        {/* One-Tap Cheki Style Presets */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() =>
                updateActiveEnhance({
                  autoWhiteBalance: true,
                  exposure: 0.06,
                  contrast: 0.08,
                  warmth: 0,
                  saturation: 0.06,
                  shadowLift: 0.14,
                  sharpen: 0.25,
                })
              }
              className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 active:scale-95 transition"
            >
              {t.presetNatural}
            </button>
            <button
              type="button"
              onClick={() =>
                updateActiveEnhance({
                  autoWhiteBalance: true,
                  exposure: 0.16,
                  contrast: 0.12,
                  warmth: -0.06,
                  saturation: 0.12,
                  shadowLift: 0.22,
                  sharpen: 0.35,
                })
              }
              className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-slate-700 active:scale-95 transition"
            >
              {t.presetClear}
            </button>
            <button
              type="button"
              onClick={() =>
                updateActiveEnhance({
                  autoWhiteBalance: false,
                  exposure: 0.05,
                  contrast: 0.14,
                  warmth: 0.22,
                  saturation: -0.05,
                  shadowLift: 0.1,
                  sharpen: 0.18,
                })
              }
              className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-slate-700 active:scale-95 transition"
            >
              {t.presetWarm}
            </button>
          </div>

          <div className="flex gap-1">
            {INSTAX_FORMAT_LIST.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => updateActiveFormat(spec.id)}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                  item.formatId === spec.id
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {spec.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Slider Selector Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {SLIDERS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setActiveSlider(s.key)}
              className={`shrink-0 rounded-lg px-3 py-1 text-xs font-medium transition ${
                activeSlider === s.key
                  ? 'bg-pink-500 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {t[s.labelKey]}
            </button>
          ))}
        </div>

        {/* Active Slider Input */}
        <div className="flex items-center gap-3">
          <span className="w-16 truncate text-xs text-slate-400">{t[activeConfig.labelKey]}</span>
          <input
            type="range"
            min={activeConfig.min}
            max={activeConfig.max}
            step={0.02}
            value={currentValue}
            onChange={(e) =>
              updateActiveEnhance({ [activeConfig.key]: parseFloat(e.target.value) })
            }
            className="h-1.5 flex-1 accent-pink-500"
          />
          <span className="w-10 text-right font-mono text-xs text-slate-300">
            {Math.round(currentValue * 100)}
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={handleInstantExport}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 py-3 text-sm font-medium text-slate-100 active:scale-95 transition disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{t.btnSaveNow}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveToQueue}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 active:scale-95 transition disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{t.btnDoneAddToQueue}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
