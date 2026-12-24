import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  RotateCw,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ChekiRecord } from '../../db/chekiDb';
import { chekiRepository } from '../../db/chekiRepository';
import { computeWhiteBorderAWB } from '../../engine/autoWhiteBalance';
import { getDefaultQuad } from '../../engine/homography';
import { DEFAULT_ENHANCE_PARAMS, renderChekiToBlob } from '../../engine/webglRenderer';
import { useT } from '../../i18n/useI18n';
import { detectorClient } from '../../workers/detectorClient';
import { saveOrShareImages } from '../export/exportImage';

interface ChekiDetailModalProps {
  record: ChekiRecord;
  onClose: () => void;
  onUpdated: () => void;
}

export const ChekiDetailModal: React.FC<ChekiDetailModalProps> = ({
  record,
  onClose,
  onUpdated,
}) => {
  const { t } = useT();
  const backInputRef = useRef<HTMLInputElement | null>(null);

  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [frontBlob, setFrontBlob] = useState<Blob | null>(null);
  const [backBlob, setBackBlob] = useState<Blob | null>(null);
  const [showBack, setShowBack] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);

  const [editing, setEditing] = useState(false);
  const [isFavorite, setIsFavorite] = useState(record.isFavorite);
  const [memberName, setMemberName] = useState(record.memberName);
  const [groupName, setGroupName] = useState(record.groupName);
  const [eventName, setEventName] = useState(record.eventName);
  const [eventDate, setEventDate] = useState(record.eventDate);
  const [location, setLocation] = useState(record.location);
  const [tagsRaw, setTagsRaw] = useState(record.tags.join(', '));
  const [memo, setMemo] = useState(record.memo);

  useEffect(() => {
    let fUrl: string | null = null;
    let bUrl: string | null = null;

    void chekiRepository.getFullImages(record.id).then((res) => {
      if (!res) return;
      setFrontBlob(res.frontBlob);
      fUrl = URL.createObjectURL(res.frontBlob);
      setFrontUrl(fUrl);
      if (res.backBlob) {
        setBackBlob(res.backBlob);
        bUrl = URL.createObjectURL(res.backBlob);
        setBackUrl(bUrl);
      }
    });

    return () => {
      if (fUrl) URL.revokeObjectURL(fUrl);
      if (bUrl) URL.revokeObjectURL(bUrl);
    };
  }, [record.id]);

  const handleToggleFavorite = async () => {
    const next = !isFavorite;
    setIsFavorite(next);
    await chekiRepository.updateMeta(record.id, { isFavorite: next });
    onUpdated();
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsRaw
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean);
    await chekiRepository.updateMeta(record.id, {
      memberName: memberName.trim(),
      groupName: groupName.trim(),
      eventName: eventName.trim(),
      eventDate,
      location: location.trim(),
      tags,
      memo: memo.trim(),
    });
    setEditing(false);
    onUpdated();
  };

  const handleUploadBack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBack(true);
    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = tempUrl;
      });
      // Auto-detect & deskew back side of the Cheki!
      const det = await detectorClient.detectFromSource(img, 320);
      const quad = det.detected ? det.quad : getDefaultQuad();
      const wbGains = computeWhiteBorderAWB(img, quad, record.formatId);
      const rendered = await renderChekiToBlob(img, quad, record.formatId, 'full', {
        ...DEFAULT_ENHANCE_PARAMS,
        wbGains,
      });

      await chekiRepository.attachBackImage(record.id, rendered);
      if (backUrl) URL.revokeObjectURL(backUrl);
      setBackBlob(rendered);
      setBackUrl(URL.createObjectURL(rendered));
      setShowBack(true);
      onUpdated();
    } finally {
      URL.revokeObjectURL(tempUrl);
      setUploadingBack(false);
      e.target.value = '';
    }
  };

  const handleExport = async () => {
    const targetBlob = showBack && backBlob ? backBlob : frontBlob;
    if (!targetBlob) return;
    await saveOrShareImages([
      {
        blob: targetBlob,
        formatId: `${record.formatId}${showBack ? '_back' : ''}`,
        createdAt: record.createdAt,
      },
    ]);
  };

  const handleDelete = async () => {
    if (!window.confirm(t.confirmDelete)) return;
    await chekiRepository.deleteMany([record.id]);
    onUpdated();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md">
      {/* Top Bar */}
      <div className="safe-top flex items-center justify-between px-4 py-3 border-b border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-slate-900 p-2 text-slate-300 border border-white/10"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1 rounded-full bg-slate-900 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setShowBack(false)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              !showBack ? 'bg-pink-500 text-white' : 'text-slate-400'
            }`}
          >
            {t.detailFront}
          </button>
          <button
            type="button"
            onClick={() => (backUrl ? setShowBack(true) : backInputRef.current?.click())}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
              showBack ? 'bg-pink-500 text-white' : 'text-slate-400'
            }`}
          >
            <RotateCw className="h-3 w-3" />
            <span>{backUrl ? t.detailBack : t.btnAddBack}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggleFavorite}
          className="rounded-full bg-slate-900 p-2 border border-white/10"
        >
          <Heart
            className={`h-5 w-5 transition ${
              isFavorite ? 'fill-pink-500 text-pink-500' : 'text-slate-400'
            }`}
          />
        </button>
      </div>

      {/* Main Image Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-5">
        {uploadingBack ? (
          <div className="flex flex-col items-center gap-2 text-slate-300">
            <Loader2 className="h-8 w-8 animate-spin text-pink-400" />
            <span className="text-xs">{t.btnRendering}</span>
          </div>
        ) : showBack && backUrl ? (
          <img
            src={backUrl}
            alt="cheki back"
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
          />
        ) : frontUrl ? (
          <img
            src={frontUrl}
            alt="cheki front"
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
          />
        ) : (
          <Loader2 className="h-7 w-7 animate-spin text-slate-500" />
        )}
      </div>

      {/* Bottom Info or Edit Sheet */}
      <div className="safe-bottom bg-slate-900/95 px-4 pt-3 pb-4 border-t border-white/10">
        {editing ? (
          <form onSubmit={handleSaveMeta} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder={t.fieldMember}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder={t.fieldGroup}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder={t.fieldEvent}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t.fieldLocation}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder={t.fieldTags}
                className="rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
              />
            </div>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={t.fieldMemo}
              className="w-full rounded-xl bg-slate-950 px-3 py-2 text-xs text-white border border-white/10"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs text-slate-300"
              >
                {t.btnCancel}
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-pink-500 py-2 text-xs font-semibold text-white"
              >
                {t.btnSaveChanges}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">
                  {memberName || eventName || eventDate}
                </h3>
                <span className="flex items-center gap-1 text-xs text-slate-400">
                  <Calendar className="h-3.5 w-3.5" />
                  {eventDate}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                {groupName && (
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" /> {groupName}
                  </span>
                )}
                {eventName && memberName && <span>{eventName}</span>}
                {location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {location}
                  </span>
                )}
              </div>
              {record.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {record.tags.map((tag) => (
                    <span
                      key={tag}
                      className="flex items-center gap-0.5 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-pink-200"
                    >
                      <Tag className="h-2.5 w-2.5" />
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {memo && (
                <p className="pt-1 text-xs text-slate-300 whitespace-pre-wrap">{memo}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-pink-500 py-2.5 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.btnExportPhoto}</span>
              </button>
              <button
                type="button"
                onClick={() => backInputRef.current?.click()}
                className="flex items-center justify-center gap-1 rounded-xl bg-slate-800 px-3 py-2.5 text-xs text-slate-200"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{backUrl ? t.btnReplaceBack : t.btnAddBack}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={t.btnEditInfo}
                className="rounded-xl bg-slate-800 p-2.5 text-slate-200"
              >
                <Edit3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                aria-label={t.btnDeleteCheki}
                className="rounded-xl bg-slate-800 p-2.5 text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <input
        ref={backInputRef}
        type="file"
        accept="image/*"
        onChange={handleUploadBack}
        className="hidden"
      />
    </div>
  );
};
