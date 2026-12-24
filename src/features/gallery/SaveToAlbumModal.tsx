import React, { useEffect, useState } from 'react';
import { BookmarkCheck, Loader2, X } from 'lucide-react';
import { ChekiMetaInput, chekiRepository } from '../../db/chekiRepository';
import { useT } from '../../i18n/useI18n';

interface SaveToAlbumModalProps {
  count: number;
  onClose: () => void;
  onConfirm: (meta: Omit<ChekiMetaInput, 'formatId' | 'cropMode'>) => Promise<void>;
}

export const SaveToAlbumModal: React.FC<SaveToAlbumModalProps> = ({
  count,
  onClose,
  onConfirm,
}) => {
  const { t } = useT();
  const [memberName, setMemberName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [memo, setMemo] = useState('');
  const [saving, setSaving] = useState(false);

  const [recentMembers, setRecentMembers] = useState<string[]>([]);
  const [recentEvents, setRecentEvents] = useState<string[]>([]);

  useEffect(() => {
    void chekiRepository.listAll().then((all) => {
      const mSet = new Set<string>();
      const eSet = new Set<string>();
      for (const item of all) {
        if (item.memberName) mSet.add(item.memberName);
        if (item.eventName) eSet.add(item.eventName);
      }
      setRecentMembers(Array.from(mSet).slice(0, 6));
      setRecentEvents(Array.from(eSet).slice(0, 5));
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean);
      await onConfirm({
        memberName,
        groupName,
        eventName,
        eventDate,
        location,
        tags,
        memo,
        isFavorite: false,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center p-0 sm:p-4">
      <div className="safe-bottom flex max-h-[90vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-white/10 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <BookmarkCheck className="h-5 w-5 text-pink-400" />
            <h2 className="text-base font-semibold text-white">
              {t.saveModalTitle(count)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {/* Member Name + Quick Chips */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t.fieldMember}
            </label>
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder={t.fieldMemberPlaceholder}
              className="w-full rounded-xl bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
            />
            {recentMembers.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {recentMembers.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMemberName(m)}
                    className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-pink-200 hover:bg-pink-500/30"
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {t.fieldGroup}
              </label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t.fieldGroupPlaceholder}
                className="w-full rounded-xl bg-slate-950 px-3 py-2.5 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {t.fieldDate}
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl bg-slate-950 px-3 py-2.5 text-sm text-white border border-white/10 focus:border-pink-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Event Name + Quick Chips */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t.fieldEvent}
            </label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder={t.fieldEventPlaceholder}
              className="w-full rounded-xl bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
            />
            {recentEvents.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {recentEvents.map((ev) => (
                  <button
                    key={ev}
                    type="button"
                    onClick={() => setEventName(ev)}
                    className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-sky-200 hover:bg-sky-500/30"
                  >
                    {ev}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {t.fieldLocation}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t.fieldLocationPlaceholder}
                className="w-full rounded-xl bg-slate-950 px-3 py-2.5 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {t.fieldTags}
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder={t.fieldTagsPlaceholder}
                className="w-full rounded-xl bg-slate-950 px-3 py-2.5 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {t.fieldMemo}
            </label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={t.fieldMemoPlaceholder}
              className="w-full rounded-xl bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 border border-white/10 focus:border-pink-400 focus:outline-none"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-800 px-4 py-3 text-sm font-medium text-slate-300"
            >
              {t.btnCancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-pink-500 py-3 text-sm font-semibold text-white shadow-lg shadow-pink-500/25 active:scale-95 transition disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t.btnConfirmSaveAlbum(count)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
