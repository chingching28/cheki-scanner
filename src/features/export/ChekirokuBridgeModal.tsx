import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { ChekiRecord, OshiProfile, chekiDb } from '../../db/chekiDb';
import { chekiRepository } from '../../db/chekiRepository';
import { OSHI_COLOR_PRESETS } from '../../store/settingsStore';
import {
  ParsedChekirokuItem,
  buildChekirokuExportLinks,
  buildOshiVaultAiPrompt,
  categoryToItemType,
  parseChekirokuUrl,
} from './chekirokuBridge';

interface ChekirokuBridgeModalProps {
  initialTab?: 'export' | 'import';
  initialImportUrl?: string;
  onClose: () => void;
  onImported?: (count: number) => void;
}

export const ChekirokuBridgeModal: React.FC<ChekirokuBridgeModalProps> = ({
  initialTab = 'export',
  initialImportUrl = '',
  onClose,
  onImported,
}) => {
  const [tab, setTab] = useState<'export' | 'import'>(initialTab);
  const [records, setRecords] = useState<ChekiRecord[]>([]);
  const [oshis, setOshis] = useState<OshiProfile[]>([]);
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [copiedIdx, setCopiedIdx] = useState<number | 'prompt' | null>(null);

  // Import state
  const [pasteUrl, setPasteUrl] = useState(initialImportUrl);
  const [importing, setImporting] = useState(false);
  const [importDoneMsg, setImportDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      chekiDb.chekis.toArray(),
      chekiDb.oshis.orderBy('createdAt').toArray(),
    ]).then(([recs, os]) => {
      setRecords(recs);
      setOshis(os);
    });
  }, []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const ym = (r.eventDate || '').slice(0, 7);
      if (ym.length === 7) set.add(ym);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (monthFilter === 'all') return records;
    return records.filter((r) => (r.eventDate || '').startsWith(monthFilter));
  }, [records, monthFilter]);

  const exportLinks = useMemo(
    () => buildChekirokuExportLinks(filteredRecords, oshis),
    [filteredRecords, oshis],
  );

  const parsedImportItems: ParsedChekirokuItem[] = useMemo(
    () => parseChekirokuUrl(pasteUrl),
    [pasteUrl],
  );

  const handleCopy = async (text: string, tag: number | 'prompt') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(tag);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConfirmImport = async () => {
    if (parsedImportItems.length === 0) return;
    setImporting(true);
    try {
      const existingOshis = await chekiDb.oshis.toArray();
      const oshiMap = new Map(existingOshis.map((o) => [o.name.trim(), o]));
      const existingEvents = await chekiDb.events.toArray();
      const eventKeySet = new Set(existingEvents.map((e) => `${e.date}__${e.title.trim()}`));

      let totalCreated = 0;

      for (const item of parsedImportItems) {
        // 1. Auto-register Oshi if not already in 我的推
        const mName = item.member.trim();
        let oshi = oshiMap.get(mName);
        if (mName && !oshi) {
          oshi = {
            id: `oshi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            createdAt: Date.now(),
            name: mName,
            groupName: item.group,
            color: item.color
              ? `#${item.color}`
              : OSHI_COLOR_PRESETS[oshiMap.size % OSHI_COLOR_PRESETS.length],
          };
          await chekiDb.oshis.put(oshi);
          oshiMap.set(mName, oshi);
        }

        // 2. Auto-register Event on Calendar if event name provided & not already present
        if (item.event) {
          const evKey = `${item.date}__${item.event}`;
          if (!eventKeySet.has(evKey)) {
            const today = new Date().toISOString().slice(0, 10);
            await chekiDb.events.put({
              id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              createdAt: Date.now(),
              title: item.event,
              groupName: item.group || mName,
              date: item.date,
              venue: item.venue,
              note: '',
              category: 'cheki',
              oshiId: oshi?.id,
              status: item.date >= today ? 'upcoming' : 'done',
            });
            eventKeySet.add(evKey);
          }
        }

        // 3. Create N pending_photo records (preserving with-members in memo if multi-person)
        const withNote =
          item.withMembers.length > 0
            ? `合照：${item.withMembers.map((w) => w.member).join('・')}`
            : '';
        const mergedMemo = [withNote, item.memo].filter(Boolean).join(' / ');

        await chekiRepository.createPendingBatch({
          quantity: item.count,
          memberName: mName,
          groupName: item.group || oshi?.groupName || '',
          oshiId: oshi?.id,
          eventDate: item.date,
          eventName: item.event,
          itemType: categoryToItemType(item.category),
          memo: mergedMemo,
        });
        totalCreated += item.count;
      }

      setImportDoneMsg(`已成功導入 ${totalCreated} 張待補相拍立得 ♡`);
      onImported?.(totalCreated);
      setPasteUrl('');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="sheet-backdrop">
      <div className="sheet safe-bottom">
        <div className="flex items-center justify-between border-b-2 border-dashed border-[var(--line)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-[var(--pink-deep)]" />
            <h2 className="round text-[17px] font-black text-[var(--ink)]">
              Chekiroku / AI 連結互通
            </h2>
          </div>
          <button type="button" onClick={onClose} className="iconbtn">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="scroll-area flex-1 space-y-3.5 overflow-y-auto p-5">
          <div className="seg">
            <button
              type="button"
              onClick={() => setTab('export')}
              className={tab === 'export' ? 'on' : ''}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>匯出到 Chekiroku</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={tab === 'import' ? 'on' : ''}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>由連結導入推藏</span>
            </button>
          </div>

          {tab === 'export' ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold leading-relaxed text-[var(--muted)]">
                自動按 Chekiroku v1 規格（UTF-8、`~` 轉 `%7E`、每條 ≤ 6 筆及 ≤ 2000 字）生成可點擊導入連結。撳落去會直接打開 Chekiroku 確認保存！
              </p>

              {/* Month filter */}
              {availableMonths.length > 0 && (
                <div className="chips scroll">
                  <button
                    type="button"
                    onClick={() => setMonthFilter('all')}
                    className={`chip min-h-[32px] px-3 py-0.5 text-xs ${
                      monthFilter === 'all' ? 'on' : ''
                    }`}
                  >
                    全部 ({records.length}張)
                  </button>
                  {availableMonths.map((ym) => (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => setMonthFilter(ym)}
                      className={`chip min-h-[32px] px-3 py-0.5 text-xs ${
                        monthFilter === ym ? 'on' : ''
                      }`}
                    >
                      {ym}
                    </button>
                  ))}
                </div>
              )}

              {exportLinks.length === 0 ? (
                <div className="card border-dashed py-6 text-center text-xs font-bold text-[var(--muted)]">
                  暫時冇可匯出嘅拍立得記錄
                </div>
              ) : (
                <div className="space-y-2.5">
                  {exportLinks.map((lnk, idx) => (
                    <div key={idx} className="card-white space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <b className="font-black text-[var(--ink)]">
                          連結 {idx + 1}/{exportLinks.length} · {lnk.label}
                        </b>
                        <span className="pill mint text-[10px]">
                          {lnk.recordCount} 筆 · 共 {lnk.totalShots} 張
                        </span>
                      </div>
                      <p className="text-[10.5px] font-bold text-[var(--muted)]">
                        連結長度：{lnk.charLength} / 2000 字元
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn sm no-underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>打開 Chekiroku</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopy(lnk.url, idx)}
                          className="btn ghost sm"
                        >
                          {copiedIdx === idx ? (
                            <Check className="h-3.5 w-3.5 text-[#159a7c]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedIdx === idx ? '已複製 ✓' : '複製連結'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Copy AI Prompt for OshiVault */}
              <div className="card space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-[var(--ink)]">
                  <Sparkles className="h-4 w-4 text-[var(--pink-deep)]" />
                  <span>俾 ChatGPT / Gemini 用嘅「推藏 AI 指令」</span>
                </div>
                <p className="text-[11px] font-semibold text-[var(--muted)]">
                  複製貼俾 AI 後，之後講「今日同 770 影咗 3 張」就可以一撳連結直接入推藏（亦完全兼容 Chekiroku 連結）！
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopy(buildOshiVaultAiPrompt(oshis), 'prompt')}
                  className="btn ghost sm"
                >
                  {copiedIdx === 'prompt' ? (
                    <Check className="h-4 w-4 text-[#159a7c]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>
                    {copiedIdx === 'prompt' ? '已複製 AI 指令 ✓' : '複製推藏 AI 記錄說明'}
                  </span>
                </button>
              </div>

              {/* Paste any Chekiroku or OshiVault #v=1 URL */}
              <div>
                <label className="mb-1 block text-xs font-black text-[var(--pink-deep)]">
                  貼上 Chekiroku / AI 記錄連結
                </label>
                <textarea
                  rows={3}
                  value={pasteUrl}
                  onChange={(e) => {
                    setPasteUrl(e.target.value);
                    setImportDoneMsg(null);
                  }}
                  placeholder="https://chekiroku.com/add#v=1&date=..."
                  className="input text-xs"
                />
              </div>

              {parsedImportItems.length > 0 && (
                <div className="space-y-2">
                  <p className="field-label m-0">
                    預覽將導入 {parsedImportItems.length} 筆記錄（共{' '}
                    {parsedImportItems.reduce((s, x) => s + x.count, 0)} 張待補相）
                  </p>
                  {parsedImportItems.map((it, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {it.color && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ background: `#${it.color}` }}
                            />
                          )}
                          <b className="truncate font-black text-[var(--ink)]">
                            {it.member}
                            {it.group ? ` · ${it.group}` : ''}
                          </b>
                        </div>
                        <span className="block truncate text-[11px] font-semibold text-[var(--muted)]">
                          {it.date}
                          {it.event ? ` · ${it.event}` : ''}
                          {it.memo ? ` · ${it.memo}` : ''}
                        </span>
                      </div>
                      <span className="pill pink shrink-0">×{it.count}</span>
                    </div>
                  ))}

                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleConfirmImport()}
                    className="btn sm"
                  >
                    {importing && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      確認導入 {parsedImportItems.reduce((s, x) => s + x.count, 0)} 張待補相 ♡
                    </span>
                  </button>
                </div>
              )}

              {importDoneMsg && (
                <div className="note-box mint text-center text-xs font-black">
                  {importDoneMsg}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
