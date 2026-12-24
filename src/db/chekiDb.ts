import Dexie, { Table } from 'dexie';
import { CropMode, InstaxFormatId } from '../constants/instaxFormats';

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

class ChekiDatabase extends Dexie {
  chekis!: Table<ChekiRecord, string>;
  thumbs!: Table<ChekiThumbRow, string>;
  images!: Table<ChekiImageRow, string>;

  constructor() {
    super('ChekiScanDB');
    this.version(1).stores({
      chekis: 'id, createdAt, eventDate, memberName, groupName, eventName, isFavorite, *tags',
      thumbs: 'id',
      images: 'id',
    });
  }
}

export const chekiDb = new ChekiDatabase();
