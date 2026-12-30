import React from 'react';
import { Check, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { Mascot } from './Mascot';

interface InstallAppSheetProps {
  isIos: boolean;
  isIosSafari: boolean;
  onClose: () => void;
}

export const InstallAppSheet: React.FC<InstallAppSheetProps> = ({
  isIos,
  isIosSafari,
  onClose,
}) => {
  return (
    <div className="sheet-backdrop">
      <div className="sheet safe-bottom">
        <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[var(--pink-deep)]" />
            <h2 className="round text-[17px] font-black text-[var(--ink)]">
              加到手機主畫面（App 模式）
            </h2>
          </div>
          <button type="button" onClick={onClose} className="iconbtn">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="mascot-row">
            <Mascot pose="proud" size={56} />
            <div className="bubble tail-left text-[12px]">
              加到主畫面之後會變全螢幕 App，離線秒開兼更安全保存相片 ♡
            </div>
          </div>

          {isIos && !isIosSafari && (
            <div className="note-box butter text-xs font-bold">
              ⚠️ 偵測到你而家唔係用 Safari 打開。iPhone 請先撳右下／右上角用{' '}
              <b>Safari</b> 打開呢個網址，再照以下 3 步加入主畫面！
            </div>
          )}

          <ol className="space-y-2.5 text-xs font-bold text-[var(--ink)]">
            <li className="flex items-center gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--pink-soft)] text-[var(--pink-deep)]">
                <Share className="h-4 w-4" />
              </span>
              <span>
                1. 撳瀏覽器下方（或上方）嘅 <b>「分享」圖示</b>
              </span>
            </li>

            <li className="flex items-center gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--sky-soft)] text-[var(--sky-deep)]">
                <PlusSquare className="h-4 w-4" />
              </span>
              <span>
                2. 向上滑動選單，揀 <b>「加入主畫面」</b>（Add to Home Screen）
              </span>
            </li>

            <li className="flex items-center gap-3 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[#159a7c]">
                <Check className="h-4 w-4" />
              </span>
              <span>
                3. 撳右上角 <b>「新增」</b>，桌面就會出現「推藏」App 圖示 ♡
              </span>
            </li>
          </ol>

          <button type="button" onClick={onClose} className="btn sm">
            明白喇 ♡
          </button>
        </div>
      </div>
    </div>
  );
};
