import React, { useMemo } from 'react';
import { OshiProfile } from '../db/chekiDb';

export interface OshiGroupBucket {
  groupKey: string;
  groupLabel: string;
  members: OshiProfile[];
}

export function groupOshisByTeam(
  oshis: OshiProfile[],
  ungroupedLabel: string,
): OshiGroupBucket[] {
  const map = new Map<string, OshiProfile[]>();
  for (const o of oshis) {
    const key = o.groupName.trim();
    const list = map.get(key) ?? [];
    list.push(o);
    map.set(key, list);
  }
  const buckets: OshiGroupBucket[] = [];
  for (const [key, members] of map.entries()) {
    buckets.push({
      groupKey: key,
      groupLabel: key || ungroupedLabel,
      members,
    });
  }
  // Named teams first (alphabetical), ungrouped last
  buckets.sort((a, b) => {
    if (!a.groupKey && b.groupKey) return 1;
    if (a.groupKey && !b.groupKey) return -1;
    return a.groupLabel.localeCompare(b.groupLabel);
  });
  return buckets;
}

interface OshiQuickPickerProps {
  oshis: OshiProfile[];
  ungroupedLabel: string;
  selectedId?: string;
  selectedName?: string;
  onSelect: (oshi: OshiProfile) => void;
}

export const OshiQuickPicker: React.FC<OshiQuickPickerProps> = ({
  oshis,
  ungroupedLabel,
  selectedId,
  selectedName,
  onSelect,
}) => {
  const buckets = useMemo(
    () => groupOshisByTeam(oshis, ungroupedLabel),
    [oshis, ungroupedLabel],
  );

  if (oshis.length === 0) return null;

  return (
    <div className="space-y-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-2.5">
      {buckets.map((bucket) => (
        <div key={bucket.groupKey || '__ungrouped'} className="space-y-1">
          <div className="text-[10.5px] font-black text-[var(--muted)]">
            {bucket.groupLabel}
          </div>
          <div className="chips">
            {bucket.members.map((oshi) => {
              const active =
                (selectedId && selectedId === oshi.id) ||
                (!selectedId && selectedName && selectedName === oshi.name);
              return (
                <button
                  key={oshi.id}
                  type="button"
                  onClick={() => onSelect(oshi)}
                  className={`chip min-h-[32px] gap-1.5 px-2.5 py-0.5 text-xs ${
                    active ? 'on' : ''
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: oshi.color }}
                  />
                  <span>{oshi.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
