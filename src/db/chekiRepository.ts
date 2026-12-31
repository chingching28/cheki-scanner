import JSZip from 'jszip';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';
import {
  ChekiRecord,
  ChekiSource,
  ChekiStatus,
  CollectionItemType,
  EventRecord,
  ExpenseRecord,
  OshiProfile,
  TicketRecord,
  chekiDb,
} from './chekiDb';

export interface ChekiMetaInput {
  eventDate: string;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  memberName: string;
  groupName: string;
  eventName: string;
  eventId?: string;
  location: string;
  storageLocation?: string;
  price?: number;
  status?: ChekiStatus;
  source?: ChekiSource;
  itemType?: CollectionItemType;
  tags: string[];
  memo?: string;
  isFavorite?: boolean;
}

export interface PendingBatchInput {
  quantity: number;
  memberName: string;
  groupName: string;
  eventName: string;
  eventId?: string;
  eventDate: string;
  itemType: CollectionItemType;
  memo?: string;
  unitPrice?: number;
  createExpense?: boolean;
  /** Optional custom expense title typed by user (P1-8: never silently overwrite user title!) */
  expenseTitle?: string;
  oshiId?: string;
}

export interface ChekiListItem extends ChekiRecord {
  thumbBlob?: Blob;
}

export interface StorageInfo {
  /** Actual user data size (Cheki photos + thumbs + drafts + metadata records) */
  userDataBytes: number;
  /** Browser offline cache / scan engine size (totalEstimate - userDataBytes) */
  cacheBytes: number;
  usedBytes: number;
  quotaBytes: number;
  persisted: boolean;
}

export type RestoreMode = 'merge' | 'overwrite';

/**
 * Generates a lightweight ~15KB thumbnail (max 320px) for smooth 60fps gallery scrolling.
 */
async function createThumbnailBlob(sourceBlob: Blob, maxDim = 320): Promise<Blob> {
  const url = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return sourceBlob;
    ctx.drawImage(img, 0, 0, w, h);

    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b ?? sourceBlob), 'image/jpeg', 0.82);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // Ignore on browsers without persist support
  }
}

function makeUuid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const chekiRepository = {
  async save(meta: ChekiMetaInput, frontBlob: Blob, backBlob?: Blob): Promise<string> {
    await requestPersistentStorage();
    const id = makeUuid('chk');
    const now = Date.now();
    const thumbBlob = await createThumbnailBlob(frontBlob, 320);

    const record: ChekiRecord = {
      id,
      createdAt: now,
      updatedAt: now,
      eventDate: meta.eventDate || new Date().toISOString().slice(0, 10),
      formatId: meta.formatId,
      cropMode: meta.cropMode,
      memberName: meta.memberName.trim(),
      groupName: meta.groupName.trim(),
      eventName: meta.eventName.trim(),
      eventId: meta.eventId,
      location: meta.location.trim(),
      storageLocation: (meta.storageLocation ?? '').trim(),
      price:
        typeof meta.price === 'number' && !Number.isNaN(meta.price) && meta.price >= 0
          ? meta.price
          : undefined,
      status: meta.status ?? 'have',
      photoStatus: 'complete',
      source: meta.source ?? 'scan',
      itemType: meta.itemType ?? 'cheki',
      tags: meta.tags.map((t) => t.trim()).filter(Boolean),
      memo: (meta.memo ?? '').trim(),
      isFavorite: Boolean(meta.isFavorite),
      hasBack: Boolean(backBlob),
    };

    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
      await chekiDb.chekis.put(record);
      await chekiDb.thumbs.put({ id, blob: thumbBlob });
      await chekiDb.images.put({ id, frontBlob, backBlob });
    });

    return id;
  },

  /**
   * Quick-Count ("先記數"): creates N independent pending_photo records sharing a countBatchId.
   * Optionally creates 1 linked ExpenseRecord when unitPrice > 0 and createExpense is true.
   */
  async createPendingBatch(
    input: PendingBatchInput,
  ): Promise<{ batchId: string; createdIds: string[]; expenseId?: string }> {
    await requestPersistentStorage();
    const qty = Math.max(1, Math.min(999, Math.floor(input.quantity)));
    const batchId = makeUuid('batch');
    const now = Date.now();
    const dateStr = input.eventDate || new Date().toISOString().slice(0, 10);
    const validPrice =
      typeof input.unitPrice === 'number' && !Number.isNaN(input.unitPrice) && input.unitPrice >= 0
        ? input.unitPrice
        : undefined;

    const records: ChekiRecord[] = [];
    for (let i = 0; i < qty; i++) {
      records.push({
        id: makeUuid('chk'),
        createdAt: now + i,
        updatedAt: now + i,
        eventDate: dateStr,
        formatId: 'mini',
        cropMode: 'full',
        memberName: input.memberName.trim(),
        groupName: input.groupName.trim(),
        eventName: input.eventName.trim(),
        eventId: input.eventId || undefined,
        location: '',
        storageLocation: '',
        price: validPrice,
        status: 'have',
        photoStatus: 'pending_photo',
        source: 'manual_count',
        countBatchId: batchId,
        itemType: input.itemType || 'cheki',
        tags: [],
        memo: (input.memo ?? '').trim(),
        isFavorite: false,
        hasBack: false,
      });
    }

    let expenseId: string | undefined;
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.expenses, async () => {
      await chekiDb.chekis.bulkPut(records);
      if (input.createExpense && validPrice !== undefined) {
        expenseId = makeUuid('ex');
        const total = Math.round(validPrice * qty * 100) / 100;
        await chekiDb.expenses.put({
          id: expenseId,
          createdAt: now,
          date: dateStr,
          category: 'cheki',
          title: input.expenseTitle?.trim() || input.memberName.trim() || '拍立得',
          unitPrice: validPrice,
          quantity: qty,
          totalAmount: total,
          oshiId: input.oshiId || undefined,
          oshiName: input.memberName.trim() || undefined,
          eventId: input.eventId || undefined,
          eventTitle: input.eventName.trim() || undefined,
          countBatchId: batchId,
          note: (input.memo ?? '').trim() || undefined,
        });
      }
    });

    return { batchId, createdIds: records.map((r) => r.id), expenseId };
  },

  /**
   * Fills an existing pending_photo record with a scanned/imported photo without creating a duplicate.
   * Preserves the original eventDate so monthly stats stay on the activity date!
   */
  async fillPendingPhoto(
    id: string,
    frontBlob: Blob,
    patch?: Partial<Omit<ChekiMetaInput, 'eventDate'>> & { eventDate?: string },
  ): Promise<boolean> {
    const existing = await chekiDb.chekis.get(id);
    if (!existing) return false;

    const thumbBlob = await createThumbnailBlob(frontBlob, 320);
    const now = Date.now();

    const updated: ChekiRecord = {
      ...existing,
      updatedAt: now,
      photoStatus: 'complete',
      formatId: patch?.formatId ?? existing.formatId,
      cropMode: patch?.cropMode ?? existing.cropMode,
      memberName: patch?.memberName !== undefined ? patch.memberName.trim() : existing.memberName,
      groupName: patch?.groupName !== undefined ? patch.groupName.trim() : existing.groupName,
      eventName: patch?.eventName !== undefined ? patch.eventName.trim() : existing.eventName,
      location: patch?.location !== undefined ? patch.location.trim() : existing.location,
      storageLocation:
        patch?.storageLocation !== undefined
          ? patch.storageLocation.trim()
          : existing.storageLocation,
      price: patch?.price !== undefined ? patch.price : existing.price,
      status: patch?.status ?? existing.status,
      tags: patch?.tags ? patch.tags.map((t) => t.trim()).filter(Boolean) : existing.tags,
      memo: patch?.memo !== undefined ? patch.memo.trim() : existing.memo,
      // Keep original eventDate unless explicitly changed to a non-empty value when existing was empty
      eventDate: existing.eventDate || patch?.eventDate || new Date().toISOString().slice(0, 10),
    };

    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
      await chekiDb.chekis.put(updated);
      await chekiDb.thumbs.put({ id, blob: thumbBlob });
      await chekiDb.images.put({ id, frontBlob });
    });

    return true;
  },

  /**
   * Finds pending_photo records matching member / event / date (exact match first, then all pending).
   */
  async findMatchingPending(filter: {
    memberName?: string;
    eventName?: string;
    eventDate?: string;
  }): Promise<ChekiRecord[]> {
    const allPending = await chekiDb.chekis
      .where('photoStatus')
      .equals('pending_photo')
      .sortBy('createdAt');
    const m = (filter.memberName ?? '').trim().toLowerCase();
    const ev = (filter.eventName ?? '').trim().toLowerCase();
    const dt = (filter.eventDate ?? '').trim();

    return allPending.filter((r) => {
      if (m && r.memberName.trim().toLowerCase() !== m) return false;
      if (ev && r.eventName.trim().toLowerCase() !== ev) return false;
      if (dt && r.eventDate && r.eventDate !== dt) return false;
      return true;
    });
  },

  async listAllPending(): Promise<ChekiRecord[]> {
    return chekiDb.chekis.where('photoStatus').equals('pending_photo').sortBy('createdAt');
  },

  /**
   * Batch-edits all records sharing a countBatchId (P1-8: supports price, memo, eventId, and optional Expense sync).
   */
  async updateBatchMeta(
    countBatchId: string,
    patch: {
      memberName?: string;
      groupName?: string;
      eventId?: string;
      eventName?: string;
      eventDate?: string;
      price?: number | null;
      memo?: string;
      syncLinkedExpense?: boolean;
    },
  ): Promise<number> {
    const rows = await chekiDb.chekis.where('countBatchId').equals(countBatchId).toArray();
    if (rows.length === 0) return 0;
    const now = Date.now();
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.expenses, async () => {
      await chekiDb.chekis.bulkPut(
        rows.map((r) => ({
          ...r,
          memberName: patch.memberName !== undefined ? patch.memberName.trim() : r.memberName,
          groupName: patch.groupName !== undefined ? patch.groupName.trim() : r.groupName,
          eventId: patch.eventId !== undefined ? patch.eventId || undefined : r.eventId,
          eventName: patch.eventName !== undefined ? patch.eventName.trim() : r.eventName,
          eventDate: patch.eventDate !== undefined ? patch.eventDate : r.eventDate,
          price:
            patch.price === null
              ? undefined
              : patch.price !== undefined
                ? patch.price
                : r.price,
          memo: patch.memo !== undefined ? patch.memo.trim() : r.memo,
          updatedAt: now,
        })),
      );
      if (patch.syncLinkedExpense) {
        const linkedExpenses = await chekiDb.expenses
          .where('countBatchId')
          .equals(countBatchId)
          .toArray();
        for (const ex of linkedExpenses) {
          const nextUnit =
            patch.price === null
              ? 0
              : patch.price !== undefined
                ? patch.price
                : ex.unitPrice;
          const nextTotal = Math.round(nextUnit * ex.quantity * 100) / 100;
          await chekiDb.expenses.update(ex.id, {
            unitPrice: nextUnit,
            totalAmount: nextTotal,
            date: patch.eventDate !== undefined ? patch.eventDate : ex.date,
            oshiName:
              patch.memberName !== undefined
                ? patch.memberName.trim() || patch.groupName?.trim() || ex.oshiName
                : ex.oshiName,
            note: patch.memo !== undefined ? patch.memo.trim() || undefined : ex.note,
          });
        }
      }
    });
    return rows.length;
  },

  /**
   * Adjusts total quantity of a Quick-Count batch:
   * - Increasing adds new pending_photo records cloned from the batch template.
   * - Decreasing deletes ONLY un-filled pending_photo records (complete records are never touched).
   * - When syncLinkedExpense is true (P1-8), keeps linked ExpenseRecord quantity & totalAmount in sync!
   */
  async adjustBatchCount(
    countBatchId: string,
    targetTotalCount: number,
    syncLinkedExpense = true,
  ): Promise<{ added: number; removed: ChekiRecord[] }> {
    const rows = await chekiDb.chekis.where('countBatchId').equals(countBatchId).sortBy('createdAt');
    if (rows.length === 0) return { added: 0, removed: [] };

    const completeRows = rows.filter((r) => r.photoStatus !== 'pending_photo');
    const pendingRows = rows.filter((r) => r.photoStatus === 'pending_photo');
    const clampedTarget = Math.max(completeRows.length, Math.min(999, Math.floor(targetTotalCount)));

    if (clampedTarget === rows.length) return { added: 0, removed: [] };

    let added = 0;
    let removed: ChekiRecord[] = [];

    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.expenses, async () => {
      if (clampedTarget > rows.length) {
        const diff = clampedTarget - rows.length;
        const tpl = rows[rows.length - 1];
        const now = Date.now();
        const extra: ChekiRecord[] = [];
        for (let i = 0; i < diff; i++) {
          extra.push({
            ...tpl,
            id: makeUuid('chk'),
            createdAt: now + i,
            updatedAt: now + i,
            photoStatus: 'pending_photo',
            hasBack: false,
          });
        }
        await chekiDb.chekis.bulkPut(extra);
        added = diff;
      } else {
        const toRemoveCount = Math.min(pendingRows.length, rows.length - clampedTarget);
        removed = pendingRows.slice(pendingRows.length - toRemoveCount);
        await chekiDb.chekis.bulkDelete(removed.map((r) => r.id));
      }

      if (syncLinkedExpense) {
        const linkedExpenses = await chekiDb.expenses
          .where('countBatchId')
          .equals(countBatchId)
          .toArray();
        for (const ex of linkedExpenses) {
          const nextTotal = Math.round(ex.unitPrice * clampedTarget * 100) / 100;
          await chekiDb.expenses.update(ex.id, {
            quantity: clampedTarget,
            totalAmount: nextTotal,
          });
        }
      }
    });

    return { added, removed };
  },

  /**
   * Restores previously deleted pending ChekiRecord rows (used by 5s Undo toast).
   */
  async restoreRecords(records: ChekiRecord[]): Promise<void> {
    if (records.length === 0) return;
    await chekiDb.chekis.bulkPut(records);
  },

  async listAll(): Promise<ChekiListItem[]> {
    const records = await chekiDb.chekis.orderBy('createdAt').reverse().toArray();
    if (records.length === 0) return [];
    const thumbs = await chekiDb.thumbs.bulkGet(records.map((r) => r.id));
    return records.map((rec, idx) => ({
      ...rec,
      thumbBlob: thumbs[idx]?.blob,
    }));
  },

  async getFullImages(id: string): Promise<{ frontBlob: Blob; backBlob?: Blob } | null> {
    const row = await chekiDb.images.get(id);
    if (!row) return null;
    return { frontBlob: row.frontBlob, backBlob: row.backBlob };
  },

  async attachBackImage(id: string, backBlob: Blob): Promise<void> {
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.images, async () => {
      const existing = await chekiDb.images.get(id);
      if (!existing) return;
      await chekiDb.images.put({ ...existing, backBlob });
      await chekiDb.chekis.update(id, { hasBack: true, updatedAt: Date.now() });
    });
  },

  /**
   * Replaces the front or back photo of an existing saved Cheki (used when re-editing/re-grading in Collection).
   * Preserves all metadata and the opposite side image, and regenerates the gallery thumbnail for front edits.
   */
  async replacePhoto(
    id: string,
    side: 'front' | 'back',
    blob: Blob,
    metaPatch?: { formatId?: InstaxFormatId; cropMode?: CropMode },
  ): Promise<boolean> {
    const existing = await chekiDb.chekis.get(id);
    if (!existing) return false;
    const thumbBlob = side === 'front' ? await createThumbnailBlob(blob, 320) : null;
    const now = Date.now();

    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
      const imgRow = await chekiDb.images.get(id);
      if (side === 'front') {
        await chekiDb.images.put({
          id,
          frontBlob: blob,
          backBlob: imgRow?.backBlob,
        });
        if (thumbBlob) {
          await chekiDb.thumbs.put({ id, blob: thumbBlob });
        }
        await chekiDb.chekis.update(id, {
          photoStatus: 'complete',
          formatId: metaPatch?.formatId ?? existing.formatId,
          cropMode: metaPatch?.cropMode ?? existing.cropMode,
          updatedAt: now,
        });
      } else {
        await chekiDb.images.put({
          id,
          frontBlob: imgRow?.frontBlob ?? blob,
          backBlob: blob,
        });
        await chekiDb.chekis.update(id, {
          hasBack: true,
          updatedAt: now,
        });
      }
    });
    return true;
  },

  async removeBackImage(id: string): Promise<void> {
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.images, async () => {
      const existing = await chekiDb.images.get(id);
      if (!existing) return;
      await chekiDb.images.put({ id: existing.id, frontBlob: existing.frontBlob });
      await chekiDb.chekis.update(id, { hasBack: false, updatedAt: Date.now() });
    });
  },

  async updateMeta(id: string, patch: Partial<Omit<ChekiRecord, 'id' | 'createdAt'>>): Promise<void> {
    await chekiDb.chekis.update(id, { ...patch, updatedAt: Date.now() });
  },

  async deleteMany(ids: string[]): Promise<void> {
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
      await chekiDb.chekis.bulkDelete(ids);
      await chekiDb.thumbs.bulkDelete(ids);
      await chekiDb.images.bulkDelete(ids);
    });
  },

  async count(): Promise<number> {
    return chekiDb.chekis.count();
  },

  async clearAllLocalData(): Promise<void> {
    await chekiDb.transaction(
      'rw',
      [
        chekiDb.chekis,
        chekiDb.thumbs,
        chekiDb.images,
        chekiDb.queueDrafts,
        chekiDb.events,
        chekiDb.tickets,
        chekiDb.oshis,
        chekiDb.expenses,
      ],
      async () => {
        await Promise.all([
          chekiDb.chekis.clear(),
          chekiDb.thumbs.clear(),
          chekiDb.images.clear(),
          chekiDb.queueDrafts.clear(),
          chekiDb.events.clear(),
          chekiDb.tickets.clear(),
          chekiDb.oshis.clear(),
          chekiDb.expenses.clear(),
        ]);
      },
    );
  },

  async getStorageInfo(): Promise<StorageInfo> {
    let usedBytes = 0;
    let quotaBytes = 0;
    let persisted = false;
    let userDataBytes = 0;
    try {
      const [images, thumbs, drafts, chekiCount, evCount, exCount, tkCount, oshiCount] =
        await Promise.all([
          chekiDb.images.toArray(),
          chekiDb.thumbs.toArray(),
          chekiDb.queueDrafts.toArray(),
          chekiDb.chekis.count(),
          chekiDb.events.count(),
          chekiDb.expenses.count(),
          chekiDb.tickets.count(),
          chekiDb.oshis.count(),
        ]);
      for (const img of images) {
        userDataBytes += (img.frontBlob?.size ?? 0) + (img.backBlob?.size ?? 0);
      }
      for (const th of thumbs) {
        userDataBytes += th.blob?.size ?? 0;
      }
      for (const dr of drafts) {
        userDataBytes += (dr.sourceBlob?.size ?? 0) + (dr.outputBlob?.size ?? 0);
      }
      userDataBytes += (chekiCount + evCount + exCount + tkCount + oshiCount) * 512;

      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        usedBytes = est.usage ?? 0;
        quotaBytes = est.quota ?? 0;
      }
      if (navigator.storage?.persisted) {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // ignore
    }
    const cacheBytes = Math.max(0, usedBytes - userDataBytes);
    return { userDataBytes, cacheBytes, usedBytes, quotaBytes, persisted };
  },

  async exportBackupZip(): Promise<Blob> {
    const zip = new JSZip();
    const [records, oshis, events, tickets, expenses] = await Promise.all([
      chekiDb.chekis.toArray(),
      chekiDb.oshis.toArray(),
      chekiDb.events.toArray(),
      chekiDb.tickets.toArray(),
      chekiDb.expenses.toArray(),
    ]);
    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          version: 3,
          exportedAt: new Date().toISOString(),
          count: records.length,
          pendingCount: records.filter((r) => r.photoStatus === 'pending_photo').length,
          records,
          oshis,
          events,
          tickets,
          expenses,
        },
        null,
        2,
      ),
    );

    const imgFolder = zip.folder('images');
    for (const rec of records) {
      if (rec.photoStatus === 'pending_photo') continue;
      const row = await chekiDb.images.get(rec.id);
      if (row?.frontBlob && imgFolder) {
        imgFolder.file(`${rec.id}_front.jpg`, row.frontBlob);
      }
      if (row?.backBlob && imgFolder) {
        imgFolder.file(`${rec.id}_back.jpg`, row.backBlob);
      }
    }

    return zip.generateAsync({ type: 'blob' });
  },

  async exportJson(): Promise<Blob> {
    const [records, oshis, events, tickets, expenses] = await Promise.all([
      chekiDb.chekis.toArray(),
      chekiDb.oshis.toArray(),
      chekiDb.events.toArray(),
      chekiDb.tickets.toArray(),
      chekiDb.expenses.toArray(),
    ]);
    return new Blob(
      [
        JSON.stringify(
          {
            version: 3,
            exportedAt: new Date().toISOString(),
            records,
            oshis,
            events,
            tickets,
            expenses,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json;charset=utf-8' },
    );
  },

  async exportCsv(): Promise<Blob> {
    const records = await chekiDb.chekis.orderBy('createdAt').reverse().toArray();
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'id',
      'photoStatus',
      'source',
      'countBatchId',
      'eventDate',
      'memberName',
      'groupName',
      'eventName',
      'eventId',
      'itemType',
      'price',
      'status',
      'storageLocation',
      'memo',
    ].join(',');
    const rows = records.map((r) =>
      [
        r.id,
        r.photoStatus ?? 'complete',
        r.source ?? 'scan',
        r.countBatchId ?? '',
        r.eventDate,
        r.memberName,
        r.groupName,
        r.eventName,
        r.eventId ?? '',
        r.itemType ?? 'cheki',
        r.price ?? '',
        r.status ?? 'have',
        r.storageLocation ?? '',
        r.memo,
      ]
        .map(esc)
        .join(','),
    );
    return new Blob(['\ufeff' + [header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
  },

  async importBackupZip(
    file: File,
    mode: RestoreMode = 'merge',
  ): Promise<{ total: number; pending: number }> {
    const zip = await JSZip.loadAsync(file);
    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) {
      throw new Error('Invalid backup archive: missing manifest.json');
    }

    const parsed = JSON.parse(await manifestFile.async('string')) as {
      records?: ChekiRecord[];
      oshis?: OshiProfile[];
      events?: EventRecord[];
      tickets?: TicketRecord[];
      expenses?: ExpenseRecord[];
    };
    const records = parsed.records ?? [];

    if (mode === 'overwrite') {
      await this.clearAllLocalData();
    }

    let imported = 0;
    let pendingImported = 0;

    for (const rec of records) {
      if (rec.photoStatus === 'pending_photo') {
        await chekiDb.chekis.put({
          ...rec,
          photoStatus: 'pending_photo',
          source: rec.source ?? 'manual_count',
          hasBack: false,
        });
        imported++;
        pendingImported++;
        continue;
      }

      const frontEntry = zip.file(`images/${rec.id}_front.jpg`);
      if (!frontEntry) continue;
      const frontBlob = await frontEntry.async('blob');
      const backEntry = zip.file(`images/${rec.id}_back.jpg`);
      const backBlob = backEntry ? await backEntry.async('blob') : undefined;
      const thumbBlob = await createThumbnailBlob(frontBlob, 320);

      await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
        await chekiDb.chekis.put({
          ...rec,
          photoStatus: 'complete',
          source: rec.source ?? 'scan',
          hasBack: Boolean(backBlob),
        });
        await chekiDb.thumbs.put({ id: rec.id, blob: thumbBlob });
        await chekiDb.images.put({ id: rec.id, frontBlob, backBlob });
      });
      imported++;
    }

    if (parsed.oshis?.length) {
      await chekiDb.oshis.bulkPut(parsed.oshis);
    }
    if (parsed.events?.length) {
      await chekiDb.events.bulkPut(parsed.events);
    }
    if (parsed.tickets?.length) {
      await chekiDb.tickets.bulkPut(parsed.tickets);
    }
    if (parsed.expenses?.length) {
      await chekiDb.expenses.bulkPut(parsed.expenses);
    }

    return { total: imported, pending: pendingImported };
  },
};
