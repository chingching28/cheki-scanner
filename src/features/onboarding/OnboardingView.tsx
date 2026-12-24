import React, { useState } from 'react';
import { Mascot } from '../../components/Mascot';
import { LOCALE_LABELS, LOCALE_ORDER } from '../../i18n/translations';
import { useI18nStore, useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { useSettingsStore } from '../../store/settingsStore';

export const OnboardingView: React.FC = () => {
  const { t, locale } = useT();
  const setLocale = useI18nStore((s) => s.setLocale);
  const setOnboarded = useSettingsStore((s) => s.setOnboarded);
  const setScreen = useScanStore((s) => s.setScreen);

  const [step, setStep] = useState(0);

  const finish = (target: 'scan' | 'gallery') => {
    setOnboarded(true);
    setScreen(target);
  };

  return (
    <div className="safe-top safe-bottom scroll-area flex h-full w-full flex-col overflow-y-auto px-5 py-4">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between gap-5">
        {/* Language quick pills at top */}
        <div className="flex justify-center gap-1.5">
          {LOCALE_ORDER.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocale(loc)}
              className={`chip ${locale === loc ? 'pink on' : ''}`}
            >
              {LOCALE_LABELS[loc]}
            </button>
          ))}
        </div>

        {/* Hero Sticker Art */}
        <div
          className="relative flex h-64 flex-col items-center justify-end overflow-hidden rounded-[30px] border-4 border-white p-4 shadow-[0_12px_26px_rgba(255,122,168,0.18)]"
          style={{
            background: 'linear-gradient(155deg,#ffe3ec,#fff6e8 55%,#dcf7ee)',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-3 text-center text-sm tracking-[9px] text-white"
          >
            ♡ ✦ ♡ ✦ ♡
          </span>
          <div className="bubble mb-2 text-center text-[13px]">
            {t.obWelcomeBubble}
          </div>
          <Mascot pose={step === 0 ? 'welcome' : 'card'} size={136} decorative={false} />
        </div>

        {/* Copy */}
        <div className="space-y-2.5 text-center">
          <h1 className="round text-[25px] font-black leading-snug text-[var(--ink)]">
            {step === 0 ? t.obTitle1 : t.obTitle2}
          </h1>
          <p className="text-[14px] font-semibold leading-relaxed text-[var(--muted)]">
            {step === 0 ? t.obDesc1 : t.obDesc2}
          </p>
        </div>

        {/* Dots */}
        <div className="flex justify-center gap-2">
          {[0, 1].map((i) => (
            <span
              key={i}
              className={`h-2.5 rounded-full transition-all ${
                step === i ? 'w-7 bg-[var(--pink)]' : 'w-2.5 bg-[var(--line)]'
              }`}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="space-y-2.5">
          {step === 0 ? (
            <button type="button" onClick={() => setStep(1)} className="btn">
              {t.obNext}
            </button>
          ) : (
            <button type="button" onClick={() => finish('scan')} className="btn">
              {t.obStartScan}
            </button>
          )}
          <button
            type="button"
            onClick={() => finish('gallery')}
            className="btn ghost"
          >
            {t.obSkip}
          </button>
          <p className="pt-1 text-center text-xs font-bold text-[var(--muted)]">
            {t.obPrivacyFooter}
          </p>
        </div>
      </div>
    </div>
  );
};
