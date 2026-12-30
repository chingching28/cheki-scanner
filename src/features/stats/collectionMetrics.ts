import { ChekiRecord } from '../../db/chekiDb';

export interface MemberCountBreakdown {
  name: string;
  total: number;
  complete: number;
  pending: number;
}

export interface CollectionCounts {
  total: number;
  complete: number;
  pending: number;
  have: number;
  want: number;
  dup: number;
  fav: number;
  byMember: Map<string, MemberCountBreakdown>;
  byGroup: Map<string, { total: number; pending: number }>;
}

export function isPendingPhoto(rec: Pick<ChekiRecord, 'photoStatus'>): boolean {
  return rec.photoStatus === 'pending_photo';
}

/**
 * Single source of truth for all collection counts across Gallery, Memories, Calendar, and Member chips.
 * - Total / member counts / milestones include BOTH complete and pending_photo records.
 * - Complete-only views (e.g. wallpaper / photo collage) filter with `!isPendingPhoto(r)`.
 */
export function computeCollectionCounts(records: ChekiRecord[]): CollectionCounts {
  let complete = 0;
  let pending = 0;
  let have = 0;
  let want = 0;
  let dup = 0;
  let fav = 0;
  const byMember = new Map<string, MemberCountBreakdown>();
  const byGroup = new Map<string, { total: number; pending: number }>();

  for (const r of records) {
    const isPend = isPendingPhoto(r);
    if (isPend) pending++;
    else complete++;

    const st = r.status ?? 'have';
    if (st === 'want') want++;
    else if (st === 'dup') dup++;
    else have++;

    if (r.isFavorite) fav++;

    const mName = r.memberName.trim();
    if (mName) {
      const cur = byMember.get(mName) ?? { name: mName, total: 0, complete: 0, pending: 0 };
      cur.total++;
      if (isPend) cur.pending++;
      else cur.complete++;
      byMember.set(mName, cur);
    }

    const gName = r.groupName.trim();
    if (gName) {
      const cur = byGroup.get(gName) ?? { total: 0, pending: 0 };
      cur.total++;
      if (isPend) cur.pending++;
      byGroup.set(gName, cur);
    }
  }

  return {
    total: records.length,
    complete,
    pending,
    have,
    want,
    dup,
    fav,
    byMember,
    byGroup,
  };
}
