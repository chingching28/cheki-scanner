import { ChekiRecord, CollectionItemType, OshiProfile } from '../../db/chekiDb';

export interface ParsedChekirokuItem {
  date: string;
  event: string;
  venue: string;
  member: string;
  group: string;
  category: string;
  count: number;
  color: string; // 6-char hex without '#' or ''
  withMembers: Array<{ member: string; group: string; color: string }>;
  memo: string;
}

export interface ChekirokuExportLink {
  url: string;
  recordCount: number;
  totalShots: number;
  charLength: number;
  label: string;
}

const MAX_URL_LEN = 2000;
const CHEKIROKU_BASE = 'https://chekiroku.com/add#v=1';

/**
 * Encodes a single field value according to the Chekiroku v1 URL spec:
 * UTF-8 percent-encoding, explicitly encoding `~` as `%7E` (since JS encodeURIComponent leaves `~` raw).
 */
export function encodeChekirokuVal(raw: string): string {
  return encodeURIComponent(raw).replace(/~/g, '%7E');
}

function decodeChekirokuVal(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, '%20'));
  } catch {
    return raw;
  }
}

function normalizeHex6(color?: string): string {
  if (!color) return '';
  const clean = color.trim().replace(/^#/, '').toUpperCase();
  return /^[0-9A-F]{6}$/.test(clean) ? clean : '';
}

function itemTypeToCategory(tp?: CollectionItemType): string {
  if (tp === 'photocard') return '小卡';
  if (tp === 'goods') return '周邊';
  if (tp === 'other') return '其他';
  return '拍立得';
}

export function categoryToItemType(cat: string): CollectionItemType {
  const c = cat.trim().toLowerCase();
  if (c.includes('小卡') || c.includes('card')) return 'photocard';
  if (c.includes('周邊') || c.includes('goods')) return 'goods';
  if (c.includes('自拍') || c.includes('拍立得') || c.includes('cheki') || !c) return 'cheki';
  return 'other';
}

/**
 * Converts OshiVault ChekiRecord[] into one or more Chekiroku v1 import URLs.
 * Respects all Chekiroku constraints:
 * - Groups identical (date, event, venue, member, group, category, memo) into COUNT (1..999)
 * - Max 6 records per link (max 3 if any record has a long memo > 60 chars)
 * - Max 2000 encoded characters per link
 * - Repeats date/event/venue header when splitting the same event across links
 */
export function buildChekirokuExportLinks(
  records: ChekiRecord[],
  oshis: OshiProfile[],
  baseUrl = CHEKIROKU_BASE,
): ChekirokuExportLink[] {
  if (records.length === 0) return [];

  const colorByMember = new Map<string, string>();
  for (const o of oshis) {
    if (o.name.trim()) {
      colorByMember.set(o.name.trim(), normalizeHex6(o.color));
    }
  }

  // Group identical rows into aggregated Chekiroku records
  interface AggRow {
    date: string;
    event: string;
    venue: string;
    member: string;
    group: string;
    category: string;
    count: number;
    color: string;
    memo: string;
  }

  const aggMap = new Map<string, AggRow>();
  for (const rec of records) {
    const date = rec.eventDate || new Date(rec.createdAt).toISOString().slice(0, 10);
    const event = rec.eventName.trim();
    const venue = rec.location.trim();
    const member = rec.memberName.trim() || '未命名';
    const group = rec.groupName.trim();
    const category = itemTypeToCategory(rec.itemType);
    const memo = rec.memo.replace(/[\r\n]+/g, ' ').trim().slice(0, 1000);
    const color = colorByMember.get(member) ?? '';

    const key = [date, event, venue, member, group, category, memo].join('\u0000');
    const existing = aggMap.get(key);
    if (existing) {
      existing.count = Math.min(999, existing.count + 1);
    } else {
      aggMap.set(key, {
        date,
        event,
        venue,
        member,
        group,
        category,
        count: 1,
        color,
        memo,
      });
    }
  }

  // Sort chronologically by date, then event
  const rows = Array.from(aggMap.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.event !== b.event) return a.event.localeCompare(b.event);
    return a.member.localeCompare(b.member);
  });

  const links: ChekirokuExportLink[] = [];
  let curUrl = baseUrl;
  let curRecordCount = 0;
  let curTotalShots = 0;
  let curHasLongMemo = false;
  let lastHeaderKey = '';
  let firstDate = '';
  let lastDate = '';

  const flushLink = () => {
    if (curRecordCount === 0) return;
    links.push({
      url: curUrl,
      recordCount: curRecordCount,
      totalShots: curTotalShots,
      charLength: curUrl.length,
      label: firstDate === lastDate ? firstDate : `${firstDate} ~ ${lastDate}`,
    });
    curUrl = baseUrl;
    curRecordCount = 0;
    curTotalShots = 0;
    curHasLongMemo = false;
    lastHeaderKey = '';
    firstDate = '';
    lastDate = '';
  };

  for (const row of rows) {
    const headerKey = `${row.date}\u0000${row.event}\u0000${row.venue}`;
    const headerSeg = `&date=${encodeChekirokuVal(row.date)}&event=${encodeChekirokuVal(
      row.event,
    )}&venue=${encodeChekirokuVal(row.venue)}`;

    const rParts = [
      encodeChekirokuVal(row.member),
      encodeChekirokuVal(row.group),
      encodeChekirokuVal(row.category),
      String(row.count),
    ];
    if (row.color) {
      rParts.push(encodeChekirokuVal(row.color));
    }
    let recSeg = `&r=${rParts.join('~')}`;
    if (row.memo) {
      recSeg += `&memo=${encodeChekirokuVal(row.memo)}`;
    }

    const rowHasLongMemo = row.memo.length > 60;
    const nextMaxRecs = curHasLongMemo || rowHasLongMemo ? 3 : 6;
    const needHeader = headerKey !== lastHeaderKey;
    const addition = (needHeader ? headerSeg : '') + recSeg;

    if (
      curRecordCount > 0 &&
      (curRecordCount >= nextMaxRecs || curUrl.length + addition.length > MAX_URL_LEN)
    ) {
      flushLink();
    }

    const actualNeedHeader = headerKey !== lastHeaderKey;
    curUrl += (actualNeedHeader ? headerSeg : '') + recSeg;
    lastHeaderKey = headerKey;
    curRecordCount += 1;
    curTotalShots += row.count;
    if (rowHasLongMemo) curHasLongMemo = true;
    if (!firstDate) firstDate = row.date;
    lastDate = row.date;
  }

  flushLink();
  return links;
}

/**
 * Parses a Chekiroku v1 URL (https://chekiroku.com/add#v=1&...) or OshiVault #v=1&... hash
 * into structured records ready for confirmation & import.
 */
export function parseChekirokuUrl(input: string): ParsedChekirokuItem[] {
  const trimmed = input.trim();
  const hashIdx = trimmed.indexOf('#');
  const query = hashIdx >= 0 ? trimmed.slice(hashIdx + 1) : trimmed;
  if (!query.includes('r=')) return [];

  const pairs = query.split('&');
  let curDate = new Date().toISOString().slice(0, 10);
  let curEvent = '';
  let curVenue = '';

  const results: ParsedChekirokuItem[] = [];
  let lastItem: ParsedChekirokuItem | null = null;

  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx < 0) continue;
    const key = pair.slice(0, eqIdx);
    const val = pair.slice(eqIdx + 1);

    if (key === 'date') {
      const d = decodeChekirokuVal(val).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) curDate = d;
      // New date block resets event/venue until set
      curEvent = '';
      curVenue = '';
      lastItem = null;
    } else if (key === 'event') {
      curEvent = decodeChekirokuVal(val).trim();
    } else if (key === 'venue') {
      curVenue = decodeChekirokuVal(val).trim();
    } else if (key === 'r') {
      // Split by raw '~' BEFORE decoding so encoded '%7E' inside values stays intact!
      const parts = val.split('~').map(decodeChekirokuVal);
      const member = (parts[0] ?? '').trim();
      const group = (parts[1] ?? '').trim();
      const category = (parts[2] ?? '').trim() || '拍立得';
      const parsedCount = parseInt(parts[3] ?? '1', 10);
      const count = Number.isNaN(parsedCount) ? 1 : Math.max(1, Math.min(999, parsedCount));
      const color = normalizeHex6(parts[4] ?? '');
      if (!member) continue;
      const item: ParsedChekirokuItem = {
        date: curDate,
        event: curEvent,
        venue: curVenue,
        member,
        group,
        category,
        count,
        color,
        withMembers: [],
        memo: '',
      };
      results.push(item);
      lastItem = item;
    } else if (key === 'with' && lastItem) {
      const parts = val.split('~').map(decodeChekirokuVal);
      const member = (parts[0] ?? '').trim();
      if (member) {
        lastItem.withMembers.push({
          member,
          group: (parts[1] ?? '').trim(),
          color: normalizeHex6(parts[2] ?? ''),
        });
      }
    } else if (key === 'memo' && lastItem) {
      lastItem.memo = decodeChekirokuVal(val).trim().slice(0, 1000);
    }
  }

  return results;
}

/**
 * Generates an AI prompt instruction sheet for OshiVault (compatible with Chekiroku v1 format)
 * pre-populated with the user's own Oshi list!
 */
export function buildOshiVaultAiPrompt(oshis: OshiProfile[]): string {
  const now = new Date();
  const ts = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes(),
  ).padStart(2, '0')}`;
  const appBase = `${window.location.origin}${window.location.pathname}`;
  const memberLines =
    oshis.length > 0
      ? oshis
          .map((o) => `- ${o.name}${o.groupName ? ` / ${o.groupName}` : ''}`)
          .join('\n')
      : '- （尚未在「我的推」建立成員）';

  return `# 推藏 OshiVault 記錄連結說明
建立時間: ${ts}

請幫我向「推藏 OshiVault」錄入拍立得記錄。請記住本說明，只需簡短回覆「記住了」。當我告訴你要記誰的記錄、記幾張時，請按下面格式生成可點擊連結發給我，我會在 App 內確認後保存。

## 格式
${appBase}#v=1&date=YYYY-MM-DD&event=EVENT&venue=VENUE&r=MEMBER~GROUP~CATEGORY~COUNT~COLOR&memo=MEMO

## 規則
- 每個 r 是一條記錄，多條重複 &r=…；每條連結最多 6 條記錄且編碼後不超過 2000 字元，超過請分多條連結。
- COUNT 為 1–999 整數；COLOR 為 6 位十六進制色碼（如 FF7AA8，不帶 #）。
- 值內如有 ~ 請轉為 %7E；無說日期時預設今日。

## 類別
- 拍立得
- 小卡
- 周邊

## 成員（姓名 / 團體）
${memberLines}`;
}
