import React from 'react';
import { Calendar, Heart, LayoutGrid, ScanLine, User } from 'lucide-react';
import { useT } from '../i18n/useI18n';
import { AppScreen, useScanStore } from '../store/scanQueueStore';
import { hapticLight } from '../utils/nativeBridge';

interface TabBarProps {
  active: 'gallery' | 'events' | 'scan' | 'memories' | 'me';
}

export const TabBar: React.FC<TabBarProps> = ({ active }) => {
  const { t } = useT();
  const setScreen = useScanStore((s) => s.setScreen);
  const queueCount = useScanStore((s) => s.items.length);

  const go = (s: AppScreen) => {
    void hapticLight();
    setScreen(s);
  };

  return (
    <nav className="tabbar shrink-0" aria-label="底部導航">
      <div className="tabbar-inner">
        <button
          type="button"
          onClick={() => go('gallery')}
          className={`tab ${active === 'gallery' ? 'active' : ''}`}
        >
          <LayoutGrid className="h-[22px] w-[22px]" />
          <span>{t.navCollection}</span>
        </button>

        <button
          type="button"
          onClick={() => go('events')}
          className={`tab ${active === 'events' ? 'active' : ''}`}
        >
          <Calendar className="h-[22px] w-[22px]" />
          <span>{t.navEvents}</span>
        </button>

        <div className="flex flex-col items-center gap-0.5 text-[11px] font-black text-[var(--pink-deep)]">
          <button
            type="button"
            onClick={() => go('scan')}
            aria-label={t.navScan}
            className="tab-scan relative"
          >
            <ScanLine className="h-[26px] w-[26px]" />
            {queueCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[var(--ink)] px-1 text-[10px] font-black text-white">
                {queueCount}
              </span>
            )}
          </button>
          <span>{t.navScan}</span>
        </div>

        <button
          type="button"
          onClick={() => go('memories')}
          className={`tab ${active === 'memories' ? 'active' : ''}`}
        >
          <Heart className="h-[22px] w-[22px]" />
          <span>{t.navMemories}</span>
        </button>

        <button
          type="button"
          onClick={() => go('me')}
          className={`tab ${active === 'me' ? 'active' : ''}`}
        >
          <User className="h-[22px] w-[22px]" />
          <span>{t.navMe}</span>
        </button>
      </div>
    </nav>
  );
};
