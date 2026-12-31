import Dexie, { Table } from 'dexie';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';

export type ChekiStatus = 'have' | 'want' | 'dup';
export type PhotoStatus = 'pending_photo' | 'complete';
export type ChekiSource = 'manual_count' | 'scan' | 'import';
export type CollectionItemType = 'cheki' | 'photocard' | 'goods' | 'other';
export type EventCategory = 'live' | 'cheki' | 'preorder' | 'lottery' | 'other';
export type TicketType = 'cheki' | 'point' | 'video' | 'other';
export type ExpenseCategory =
  | 'ticket'
  | 'cheki'
  | 'goods'
  | 'transport'
  | 'hotel'
  | 'food'
  | 'other';

export interface ChekiRecord {
  id: string;
  createdAt: number;
  updatedAt?: number;
  /** YYYY-MM-DD — always the activity/collection date, never the photo-fill date */
  eventDate: string;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  memberName: string;
  groupName: string;
  eventName: string;
  eventId?: string;
  location: string;
  /** Physical storage location e.g. 收藏冊 A · 第 12 頁 */
  storageLocation?: string;
  /** Optional price paid for this Cheki */
  price?: number;
  status?: ChekiStatus;
  /** 'complete' = has photo; 'pending_photo' = counted first, photo to be added later */
  photoStatus?: PhotoStatus;
  source?: ChekiSource;
  /** Shared batch ID for records created in the same Quick-Count action */
  countBatchId?: string;
  /** Collection item type (default 'cheki') */
  itemType?: CollectionItemType;
  tags: string[];
  memo: string;
  isFavorite: boolean;
  hasBack: boolean;
}

export interface ChekiThumbRow {
  id: string;
  blob: Blob;
}

export interface ChekiImageRow {
  id: string;
  frontBlob: Blob;
  backBlob?: Blob;
}

export interface QueueDraftRow {
  id: string;
  createdAt: number;
  sourceWidth: number;
  sourceHeight: number;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  quadJson: string;
  enhanceJson: string;
  sourceBlob: Blob;
  outputBlob?: Blob;
}

export interface EventRecord {
  id: string;
  createdAt: number;
  title: string;
  groupName: string;
  date: string;
  venue: string;
  note: string;
  status: 'upcoming' | 'done';
  category?: EventCategory;
  oshiId?: string;
}

export interface TicketHistoryEntry {
  at: number;
  delta: number;
  note?: string;
}

export interface TicketRecord {
  id: string;
  createdAt: number;
  ticketType?: TicketType;
  title: string;
  oshiId?: string;
  memberName?: string;
  groupName: string;
  unit: string;
  balance: number;
  expiresAt: string;
  targetPoints?: number;
  history: TicketHistoryEntry[];
}

export interface OshiProfile {
  id: string;
  createdAt: number;
  name: string;
  groupName: string;
  color: string;
  /** Default price per Cheki for this Oshi (used automatically if a Cheki has no explicit price) */
  defaultPrice?: number;
  birthday?: string;
  sinceDate?: string;
  note?: string;
}

export interface ExpenseRecord {
  id: string;
  createdAt: number;
  /** YYYY-MM-DD */
  date: string;
  category: ExpenseCategory;
  title: string;
  unitPrice: number;
  quantity: number;
  totalAmount: number;
  oshiId?: string;
  oshiName?: string;
  eventId?: string;
  eventTitle?: string;
  /** Optional link to a Quick-Count batch so we never double-count or silently delete */
  countBatchId?: string;
  note?: string;
}

class ChekiDatabase extends Dexie {
  chekis!: Table<ChekiRecord, string>;
  thumbs!: Table<ChekiThumbRow, string>;
  images!: Table<ChekiImageRow, string>;
  queueDrafts!: Table<QueueDraftRow, string>;
  events!: Table<EventRecord, string>;
  tickets!: Table<TicketRecord, string>;
  oshis!: Table<OshiProfile, string>;
  expenses!: Table<ExpenseRecord, string>;

  constructor() {
    super('ChekiScanDB');
    this.version(1).stores({
      chekis: 'id, createdAt, eventDate, memberName, groupName, eventName, isFavorite, *tags',
      thumbs: 'id',
      images: 'id',
    });
    this.version(2).stores({
      chekis:
        'id, createdAt, eventDate, memberName, groupName, eventName, status, isFavorite, *tags',
      thumbs: 'id',
      images: 'id',
      queueDrafts: 'id, createdAt',
      events: 'id, date, status, createdAt',
      tickets: 'id, expiresAt, createdAt',
    });
    this.version(3).stores({
      chekis:
        'id, createdAt, eventDate, memberName, groupName, eventName, status, isFavorite, *tags',
      thumbs: 'id',
      images: 'id',
      queueDrafts: 'id, createdAt',
      events: 'id, date, status, category, oshiId, createdAt',
      tickets: 'id, expiresAt, createdAt',
      oshis: 'id, createdAt, name',
      expenses: 'id, date, category, oshiId, eventId, createdAt',
    });
    this.version(4)
      .stores({
        chekis:
          'id, createdAt, eventDate, memberName, groupName, eventName, status, photoStatus, countBatchId, isFavorite, *tags',
        thumbs: 'id',
        images: 'id',
        queueDrafts: 'id, createdAt',
        events: 'id, date, status, category, oshiId, createdAt',
        tickets: 'id, expiresAt, createdAt',
        oshis: 'id, createdAt, name',
        expenses: 'id, date, category, oshiId, eventId, countBatchId, createdAt',
      })
      .upgrade(async (tx) => {
        // Preserve 100% of existing records; mark all legacy records as complete + scan
        await tx
          .table('chekis')
          .toCollection()
          .modify((rec: ChekiRecord) => {
            if (!rec.photoStatus) rec.photoStatus = 'complete';
            if (!rec.source) rec.source = 'scan';
            if (!rec.itemType) rec.itemType = 'cheki';
            if (!rec.updatedAt) rec.updatedAt = rec.createdAt;
          });
      });
  }
}

export const chekiDb = new ChekiDatabase();
