import JSZip from 'jszip';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';
import {
  ChekiRecord,
  ChekiStatus,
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
  location: string;
  storageLocation?: string;
  price?: number;
  status?: ChekiStatus;
  tags: string[];
  memo?: string;
  isFavorite?: boolean;
}

export interface ChekiListItem extends ChekiRecord {
  thumbBlob?: Blob;
}

export interface StorageInfo {
  usedBytes: number;
  quotaBytes: number;
  persisted: boolean;
}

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
      canvas.toBlob(
        (b) => resolve(b ?? sourceBlob),
        'image/jpeg',
        0.82
      );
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

export const chekiRepository = {
  async save(meta: ChekiMetaInput, frontBlob: Blob, backBlob?: Blob): Promise<string> {
    await requestPersistentStorage();
    const id = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const thumbBlob = await createThumbnailBlob(frontBlob, 320);

    const record: ChekiRecord = {
      id,
      createdAt: Date.now(),
      eventDate: meta.eventDate || new Date().toISOString().slice(0, 10),
      formatId: meta.formatId,
      cropMode: meta.cropMode,
      memberName: meta.memberName.trim(),
      groupName: meta.groupName.trim(),
      eventName: meta.eventName.trim(),
      location: meta.location.trim(),
      storageLocation: (meta.storageLocation ?? '').trim(),
      price:
        typeof meta.price === 'number' && !Number.isNaN(meta.price) && meta.price >= 0
          ? meta.price
          : undefined,
      status: meta.status ?? 'have',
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
      await chekiDb.chekis.update(id, { hasBack: true });
    });
  },

  async removeBackImage(id: string): Promise<void> {
    await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.images, async () => {
      const existing = await chekiDb.images.get(id);
      if (!existing) return;
      await chekiDb.images.put({ id: existing.id, frontBlob: existing.frontBlob });
      await chekiDb.chekis.update(id, { hasBack: false });
    });
  },

  async updateMeta(id: string, patch: Partial<Omit<ChekiRecord, 'id' | 'createdAt'>>): Promise<void> {
    await chekiDb.chekis.update(id, patch);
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
    try {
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
    return { usedBytes, quotaBytes, persisted };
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
          version: 2,
          exportedAt: new Date().toISOString(),
          count: records.length,
          records,
          oshis,
          events,
          tickets,
          expenses,
        },
        null,
        2
      )
    );

    const imgFolder = zip.folder('images');
    for (const rec of records) {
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

  async importBackupZip(file: File): Promise<number> {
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
    let imported = 0;

    for (const rec of records) {
      const frontEntry = zip.file(`images/${rec.id}_front.jpg`);
      if (!frontEntry) continue;
      const frontBlob = await frontEntry.async('blob');
      const backEntry = zip.file(`images/${rec.id}_back.jpg`);
      const backBlob = backEntry ? await backEntry.async('blob') : undefined;
      const thumbBlob = await createThumbnailBlob(frontBlob, 320);

      await chekiDb.transaction('rw', chekiDb.chekis, chekiDb.thumbs, chekiDb.images, async () => {
        await chekiDb.chekis.put({ ...rec, hasBack: Boolean(backBlob) });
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

    return imported;
  },
};
