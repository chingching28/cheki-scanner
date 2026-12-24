import Dexie, { Table } from 'dexie';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';

export type ChekiStatus = 'have' | 'want' | 'dup';

export interface ChekiRecord {
  id: string;
  createdAt: number;
  /** YYYY-MM-DD */
  eventDate: string;
  formatId: InstaxFormatId;
  cropMode: CropMode;
  memberName: string;
  groupName: string;
  eventName: string;
  location: string;
  /** Physical storage location e.g. 收藏冊 A · 第 12 頁 */
  storageLocation?: string;
  status?: ChekiStatus;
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
}

export interface TicketHistoryEntry {
  at: number;
  delta: number;
  note?: string;
}

export interface TicketRecord {
  id: string;
  createdAt: number;
  title: string;
  groupName: string;
  unit: string;
  balance: number;
  expiresAt: string;
  targetPoints?: number;
  history: TicketHistoryEntry[];
}

class ChekiDatabase extends Dexie {
  chekis!: Table<ChekiRecord, string>;
  thumbs!: Table<ChekiThumbRow, string>;
  images!: Table<ChekiImageRow, string>;
  queueDrafts!: Table<QueueDraftRow, string>;
  events!: Table<EventRecord, string>;
  tickets!: Table<TicketRecord, string>;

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
  }
}

export const chekiDb = new ChekiDatabase();
