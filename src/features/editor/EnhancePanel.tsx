import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Download,
  Frame,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { INSTAX_FORMAT_LIST } from '../../constants/instaxFormats';
import { chekiRepository } from '../../db/chekiRepository';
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
  const fillPendingId = useScanStore((s) => s.fillPendingId);
  const setFillPendingId = useScanStore((s) => s.setFillPendingId);
  const removeItem = useScanStore((s) => s.removeItem);
  const updateActiveFormat = useScanStore((s) => s.updateActiveFormat);
  const updateActiveCropMode = useScanStore((s) => s.updateActiveCropMode);
  const updateActiveEnhance = useScanStore((s) => s.updateActiveEnhance);
  const setItemOutput = useScanStore((s) => s.setItemOutput);

  const item = items.find((it) => it.id === activeItemId);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGLChekiRenderer | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [activeSlider, setActiveSlider] = useState<SliderConfig['key']>('exposure');
  const [activePreset, setActivePreset] = useState<'natural' | 'clear' | 'warm' | null>('natural');
  const [imageLoaded, setImageLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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

  useEffect(() => {
    if (!imageLoaded || !item || !rendererRef.current) return;
    rendererRef.current.render(item.quad, item.formatId, item.cropMode, item.enhance, 0.5);
  }, [imageLoaded, item?.quad, item?.formatId, item?.cropMode, item?.enhance]);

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
      const blob = await renderFinalBlob();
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
  const currentValue = item.enhance[activeConfig.key];

  return (
    <div className="flex h-full w-full flex-col">
      {/* Header */}
      <div className="safe-top flex items-center justify-between border-b-2 border-dashed border-[var(--line)] bg-white px-4 py-2">
        <button type="button" onClick={() => setScreen('corners')} className="back">
          <ChevronLeft className="h-4 w-4" />
          <span>{t.btnAdjustCorners}</span>
        </button>

        <span className="round text-[16px] font-black text-[var(--ink)]">
          {t.titleEnhance}
        </span>

        <button
          type="button"
          onClick={() => {
            setActivePreset('natural');
            updateActiveEnhance({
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

      {/* Live WebGL2 Preview */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        <div className="flex max-h-full max-w-full items-center justify-center rounded-[22px] border-4 border-white bg-white p-1.5 shadow-[0_12px_28px_rgba(70,48,58,0.16)]">
          <canvas
            ref={canvasRef}
            className="max-h-[42vh] max-w-full rounded-[14px] object-contain"
          />
        </div>

        {toast && (
          <div className="absolute bottom-3 rounded-full border-2 border-white bg-[var(--ink)] px-4 py-1.5 text-xs font-black text-white shadow-lg">
            {toast}
          </div>
        )}
      </div>

      {/* Pastel Controls Sheet */}
      <div className="safe-bottom scroll-area max-h-[50vh] overflow-y-auto border-t-2 border-dashed border-[var(--line)] bg-white px-4 pt-3 pb-3">
        <div className="mx-auto max-w-md space-y-2.5">
          {/* Keep Border vs Photo Only + Auto WB */}
          <div className="flex items-center gap-2">
            <div className="seg flex-1">
              <button
                type="button"
                onClick={() => updateActiveCropMode('full')}
                className={item.cropMode === 'full' ? 'on' : ''}
              >
                <Frame className="h-3.5 w-3.5" />
                <span>{t.cropFullCard}</span>
              </button>
              <button
                type="button"
                onClick={() => updateActiveCropMode('photo')}
                className={item.cropMode === 'photo' ? 'on' : ''}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{t.cropPhotoOnly}</span>
              </button>
            </div>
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
                updateActiveEnhance({ autoWhiteBalance: !item.enhance.autoWhiteBalance })
              }
              className="switch"
            />
          </div>

          {/* Presets + Format */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActivePreset('natural');
                  updateActiveEnhance({
                    autoWhiteBalance: true,
                    exposure: 0.06,
                    contrast: 0.08,
                    warmth: 0,
                    saturation: 0.06,
                    shadowLift: 0.14,
                    sharpen: 0.25,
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
                  setActivePreset('clear');
                  updateActiveEnhance({
                    autoWhiteBalance: true,
                    exposure: 0.16,
                    contrast: 0.12,
                    warmth: -0.06,
                    saturation: 0.12,
                    shadowLift: 0.22,
                    sharpen: 0.35,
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
                  updateActiveEnhance({
                    autoWhiteBalance: false,
                    exposure: 0.05,
                    contrast: 0.14,
                    warmth: 0.22,
                    saturation: -0.05,
                    shadowLift: 0.1,
                    sharpen: 0.18,
                  });
                }}
                className={`chip pink min-h-[34px] px-3 py-1 text-xs ${
                  activePreset === 'warm' ? 'on' : ''
                }`}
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
                  className={`chip min-h-[32px] px-2.5 py-0.5 text-[11px] ${
                    item.formatId === spec.id ? 'on' : ''
                  }`}
                >
                  {spec.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* 6 Sliders Selector + Active Range */}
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
                {t[s.labelKey]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 px-1">
            <span className="w-12 text-xs font-black text-[var(--muted)]">
              {t[activeConfig.labelKey]}
            </span>
            <input
              type="range"
              min={activeConfig.min}
              max={activeConfig.max}
              step={0.02}
              value={currentValue}
              onChange={(e) => {
                setActivePreset(null);
                updateActiveEnhance({ [activeConfig.key]: parseFloat(e.target.value) });
              }}
              className="h-2 flex-1 accent-[var(--pink-deep)]"
            />
            <span className="w-10 text-right font-mono text-xs font-black text-[var(--pink-deep)]">
              {Math.round(currentValue * 100)}
            </span>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleInstantExport}
              className="btn ghost sm w-auto px-4"
            >
              <Download className="h-4 w-4" />
              <span>{t.btnSaveNow}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveToQueue}
              className="btn sm"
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
    </div>
  );
};
