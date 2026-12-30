import React, { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { Mascot } from './Mascot';
import { useT } from '../i18n/useI18n';

interface PinLockOverlayProps {
  expectedPin: string;
  onUnlock: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({ expectedPin, onUnlock }) => {
  const { t } = useT();
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = (d: string) => {
    if (input.length >= 4) return;
    const next = input + d;
    setError(false);
    setInput(next);
    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setInput('');
        }, 380);
      }
    }
  };

  const handleBackspace = () => {
    setError(false);
    setInput((prev) => prev.slice(0, -1));
  };

  return (
    <div className="app-bg fixed inset-0 z-[100] flex flex-col items-center justify-center px-6">
      <div className="card-white flex w-full max-w-xs flex-col items-center gap-4 py-7">
        <Mascot pose="proud" size={72} />
        <div className="flex items-center gap-1.5 text-[var(--pink-deep)]">
          <Lock className="h-4 w-4" />
          <b className="round text-[16px] font-black text-[var(--ink)]">
            {t.pinEnterPrompt}
          </b>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center gap-4 py-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition ${
                error
                  ? 'border-[#e2446d] bg-[#e2446d]'
                  : i < input.length
                    ? 'scale-110 border-[var(--pink-deep)] bg-[var(--pink)]'
                    : 'border-[var(--line)] bg-[var(--panel2)]'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs font-black text-[#e2446d]">{t.pinWrong}</p>}

        {/* Numeric keypad */}
        <div className="grid w-full max-w-[240px] grid-cols-3 gap-2.5 pt-1">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="round flex h-14 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] text-xl font-black text-[var(--ink)] shadow-[0_3px_0_var(--line)] active:translate-y-0.5"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="round flex h-14 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] text-xl font-black text-[var(--ink)] shadow-[0_3px_0_var(--line)] active:translate-y-0.5"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-14 items-center justify-center rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] text-[var(--muted)] active:translate-y-0.5"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
