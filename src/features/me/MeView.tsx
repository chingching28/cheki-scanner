import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Globe,
  HardDrive,
  Loader2,
  Palette,
  ShieldCheck,
  Smile,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { TabBar } from '../../components/TabBar';
import { StorageInfo, chekiRepository } from '../../db/chekiRepository';
import { LOCALE_LABELS, LOCALE_ORDER } from '../../i18n/translations';
import { useI18nStore, useT } from '../../i18n/useI18n';
import { useScanStore } from '../../store/scanQueueStore';
import { MascotMode, THEME_OPTIONS, useSettingsStore } from '../../store/settingsStore';
import { triggerDownload } from '../export/exportImage';

export const MeView: React.FC = () => {
  const { t, locale } = useT();
  const setLocale = useI18nStore((s) => s.setLocale);

  const mascotMode = useSettingsStore((s) => s.mascotMode);
  const setMascotMode = useSettingsStore((s) => s.setMascotMode);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const autoCapture = useSettingsStore((s) => s.autoCapture);
  const setAutoCapture = useSettingsStore((s) => s.setAutoCapture);
  const clearQueue = useScanStore((s) => s.clearQueue);

  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [mascotMenuOpen, setMascotMenuOpen] = useState(false);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const loadInfo = async () => {
    const [info, count] = await Promise.all([
      chekiRepository.getStorageInfo(),
      chekiRepository.count(),
    ]);
    setStorageInfo(info);
    setTotalCount(count);
  };

  useEffect(() => {
    void loadInfo();
  }, []);

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const blob = await chekiRepository.exportBackupZip();
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `oshivault_backup_${dateStr}.zip`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      const count = await chekiRepository.importBackupZip(file);
      setBackupMsg(t.backupImported(count));
      await loadInfo();
    } catch (err) {
      setBackupMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
      e.target.value = '';
    }
  };

  const handleClearStorage = async () => {
    setBackupBusy(true);
    setBackupMsg(null);
    try {
      await chekiRepository.clearAllLocalData();
      clearQueue();
      await loadInfo();
      setBackupMsg(t.storageCleared);
      setConfirmClearOpen(false);
    } finally {
      setBackupBusy(false);
    }
  };

  const mascotModeLabel =
    mascotMode === 'normal'
      ? t.mascotNormal
      : mascotMode === 'less'
        ? t.mascotLess
        : t.mascotCalm;

  return (
    <div className="flex h-full w-full flex-col">
      <div className="safe-top scroll-area flex-1 overflow-y-auto px-[18px] pb-6 pt-3">
        <div className="mx-auto max-w-md space-y-4">
          {/* Header */}
          <div className="p-head">
            <div>
              <h1>{t.meTitle}</h1>
              <p>{t.meSub}</p>
            </div>
            <Mascot pose="proud" size={68} />
          </div>

          <div className="bubble">{t.meBubble}</div>

          {/* Storage & ZIP Backup Card */}
          <section className="card-white space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="h-5 w-5 text-[var(--mint)]" />
                <b className="text-[15px] font-black text-[var(--ink)]">{t.backupTitle}</b>
              </div>
              <span className="pill mint">IndexedDB</span>
            </div>

            {storageInfo && (
              <div className="space-y-1.5 text-xs font-semibold text-[var(--muted)]">
                <p className="round text-[18px] font-black text-[var(--ink)]">
                  {t.storageUsed((storageInfo.usedBytes / (1024 * 1024)).toFixed(1))}
                </p>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      storageInfo.persisted ? 'text-[var(--mint)]' : 'text-[var(--butter)]'
                    }`}
                  />
                  <span
                    className={
                      storageInfo.persisted
                        ? 'font-bold text-[#159a7c]'
                        : 'font-bold text-[#b57a06]'
                    }
                  >
                    {storageInfo.persisted ? t.storagePersisted : t.storageNotPersisted}
                  </span>
                </div>
                <p className="leading-relaxed">{t.iosPwaHint}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={backupBusy || totalCount === 0}
                onClick={handleExportBackup}
                className="btn sm"
              >
                {backupBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{t.btnExportZip}</span>
              </button>

              <button
                type="button"
                disabled={backupBusy}
                onClick={() => importInputRef.current?.click()}
                className="btn ghost sm"
              >
                <Upload className="h-4 w-4" />
                <span>{t.btnImportZip}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={backupBusy}
              onClick={() => setConfirmClearOpen(true)}
              className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#f2a6b6] bg-transparent px-3 text-xs font-black text-[#d6456b] transition hover:bg-[#fff0f4] active:scale-[0.99] disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t.btnClearStorage}</span>
            </button>

            {backupMsg && (
              <p className="text-center text-xs font-black text-[#159a7c]">{backupMsg}</p>
            )}

            <input
              ref={importInputRef}
              type="file"
              accept=".zip,application/zip"
              onChange={handleImportBackup}
              className="hidden"
            />
          </section>

          {/* Preferences Menu */}
          <section className="card-white">
            <p className="field-label mt-0">{t.settingsSection}</p>

            {/* Oshi Theme Color Picker */}
            <div className="border-b-2 border-dotted border-[var(--line)] py-3.5">
              <div className="mb-2.5 flex items-center gap-2.5 text-[15px] font-extrabold text-[var(--ink)]">
                <Palette className="h-5 w-5 text-[var(--pink-deep)]" />
                <span>{t.settingTheme}</span>
                <span className="ml-auto text-xs font-bold text-[var(--muted)]">
                  {t.themeNames[theme]}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      aria-label={t.themeNames[opt.id]}
                      title={t.themeNames[opt.id]}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border-[3px] transition active:scale-90 ${
                        active
                          ? 'scale-110 border-[var(--ink)] shadow-md'
                          : 'border-white shadow'
                      }`}
                      style={{ background: opt.swatch }}
                    >
                      {active && <Check className="h-4 w-4 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Selectable Language Menu (no blind cycling) */}
            <div>
              <button
                type="button"
                aria-expanded={langMenuOpen}
                aria-haspopup="menu"
                onClick={() => setLangMenuOpen((v) => !v)}
                className="menu-row"
              >
                <Globe className="h-5 w-5 text-[var(--sky)]" />
                <span>{t.settingLanguage}</span>
                <span className="val flex items-center gap-1">
                  {LOCALE_LABELS[locale]}
                  {langMenuOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </span>
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label={t.settingLanguage}
                  className="my-2 space-y-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-1.5"
                >
                  {LOCALE_ORDER.map((loc) => {
                    const active = locale === loc;
                    return (
                      <button
                        key={loc}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setLocale(loc);
                          setLangMenuOpen(false);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-black transition ${
                          active
                            ? 'bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        <span>{LOCALE_LABELS[loc]}</span>
                        {active && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mascot Visibility Mode */}
            <div>
              <button
                type="button"
                aria-expanded={mascotMenuOpen}
                aria-haspopup="menu"
                onClick={() => setMascotMenuOpen((v) => !v)}
                className="menu-row"
              >
                <Smile className="h-5 w-5 text-[var(--pink-deep)]" />
                <span>{t.settingMascot}</span>
                <span className="val flex items-center gap-1">
                  {mascotModeLabel}
                  {mascotMenuOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </span>
              </button>

              {mascotMenuOpen && (
                <div
                  role="menu"
                  aria-label={t.settingMascot}
                  className="my-2 space-y-1 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-1.5"
                >
                  {(
                    [
                      ['normal', t.mascotNormal],
                      ['less', t.mascotLess],
                      ['calm', t.mascotCalm],
                    ] as Array<[MascotMode, string]>
                  ).map(([mode, label]) => {
                    const active = mascotMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setMascotMode(mode);
                          setMascotMenuOpen(false);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-black transition ${
                          active
                            ? 'bg-[var(--pink-soft)] text-[var(--pink-deep)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        <span>{label}</span>
                        {active && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Auto Capture Persisted Switch */}
            <div className="menu-row border-b-0">
              <span>{t.settingAutoCapture}</span>
              <button
                type="button"
                role="switch"
                aria-checked={autoCapture}
                aria-label={t.settingAutoCapture}
                onClick={() => setAutoCapture(!autoCapture)}
                className="switch ml-auto"
              />
            </div>
          </section>

          {/* Planned Private Budget Card (clearly marked Planned) */}
          <section className="card space-y-1.5">
            <div className="flex items-center justify-between">
              <b className="text-[14.5px] font-black text-[var(--ink)]">
                {t.plannedBudgetTitle}
              </b>
              <span className="pill butter">{t.plannedBadge}</span>
            </div>
            <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
              {t.plannedBudgetDesc}
            </p>
          </section>
        </div>
      </div>

      {confirmClearOpen && (
        <div className="sheet-backdrop">
          <div className="sheet safe-bottom">
            <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
              <h2 className="round text-[17px] font-black text-[#d6456b]">
                {t.clearStorageTitle}
              </h2>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="iconbtn"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
                {t.clearStorageDesc}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => setConfirmClearOpen(false)}
                  className="btn ghost sm"
                >
                  {t.btnCancel}
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={() => void handleClearStorage()}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border-2 border-[#b92d52] bg-[#e2446d] px-4 text-sm font-black text-white shadow-[0_3px_0_#b92d52] active:translate-y-0.5 disabled:opacity-50"
                >
                  {backupBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  <span>{t.btnConfirmClearStorage}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <TabBar active="me" />
    </div>
  );
};
