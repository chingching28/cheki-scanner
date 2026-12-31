import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { OshiProfile, chekiDb } from '../db/chekiDb';
import { useT } from '../i18n/useI18n';
import { OSHI_COLOR_PRESETS } from '../store/settingsStore';
import { groupOshisByTeam } from './OshiQuickPicker';

export interface OshiSelectionValue {
  mode: 'none' | 'oshi' | 'group' | 'other_group';
  oshiId?: string;
  memberName: string;
  groupName: string;
}

interface OshiSingleSelectorProps {
  oshis: OshiProfile[];
  value: OshiSelectionValue;
  onChange: (next: OshiSelectionValue) => void;
  onOshiCreated?: (created: OshiProfile) => void;
  /** When true, each named team bucket also lets the user select the whole group (整團通用) */
  allowWholeGroup?: boolean;
  label?: string;
  ungroupedLabel?: string;
  addOshiLabel?: string;
  otherGroupLabel?: string;
  otherGroupPlaceholder?: string;
  newOshiNamePlaceholder?: string;
  newOshiGroupPlaceholder?: string;
  saveLabel?: string;
}

/**
 * Single-source-of-truth Oshi / Group selector (Spec 2.1):
 * - Users pick an Oshi from `我的推`, OR tap `+ 新增推`, OR choose `其他團體（唔喺清單）`.
 * - Manual group input ONLY appears when `其他團體` is chosen; never allows both simultaneously.
 */
export const OshiSingleSelector: React.FC<OshiSingleSelectorProps> = ({
  oshis,
  value,
  onChange,
  onOshiCreated,
  allowWholeGroup = false,
  label,
  ungroupedLabel,
  addOshiLabel,
  otherGroupLabel,
  otherGroupPlaceholder,
  newOshiNamePlaceholder,
  newOshiGroupPlaceholder,
  saveLabel,
}) => {
  const { pick } = useT();
  const resolvedLabel = label ?? pick('推（可選）', '推し（任意）', 'Oshi (Optional)');
  const resolvedUngrouped = ungroupedLabel ?? pick('個人 / 未分類', 'ソロ / 未分類', 'Solo / Ungrouped');
  const resolvedAddOshi = addOshiLabel ?? pick('新增推', '推しを追加', 'Add Oshi');
  const resolvedOtherGroup = otherGroupLabel ?? pick('其他團體（唔喺清單）', 'その他のグループ', 'Other Group');
  const resolvedOtherPlaceholder = otherGroupPlaceholder ?? pick('輸入團體名稱', 'グループ名を入力', 'Enter group name');
  const resolvedNewName = newOshiNamePlaceholder ?? pick('推嘅名字', '推しの名前', 'Oshi name');
  const resolvedNewGroup = newOshiGroupPlaceholder ?? pick('團體（可選）', 'グループ（任意）', 'Group (optional)');
  const resolvedSave = saveLabel ?? pick('新增', '追加', 'Add');
  const [addingInline, setAddingInline] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('');

  const buckets = useMemo(
    () => groupOshisByTeam(oshis, resolvedUngrouped),
    [oshis, resolvedUngrouped],
  );

  const handleQuickCreateOshi = async () => {
    if (!newName.trim()) return;
    const created: OshiProfile = {
      id: `oshi_${Date.now()}`,
      createdAt: Date.now(),
      name: newName.trim(),
      groupName: newGroup.trim(),
      color: OSHI_COLOR_PRESETS[oshis.length % OSHI_COLOR_PRESETS.length],
    };
    await chekiDb.oshis.put(created);
    onOshiCreated?.(created);
    onChange({
      mode: 'oshi',
      oshiId: created.id,
      memberName: created.name,
      groupName: created.groupName,
    });
    setNewName('');
    setNewGroup('');
    setAddingInline(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-black text-[var(--pink-deep)]">{resolvedLabel}</label>
        {value.mode !== 'none' && (
          <button
            type="button"
            onClick={() =>
              onChange({ mode: 'none', oshiId: undefined, memberName: '', groupName: '' })
            }
            className="text-[11px] font-bold text-[var(--muted)] underline"
          >
            {pick('清除選擇', '選択解除', 'Clear')}
          </button>
        )}
      </div>

      <div className="space-y-2 rounded-2xl border-2 border-[var(--line)] bg-[var(--panel2)] p-2.5">
        {buckets.map((bucket) => {
          const isGroupSelected =
            allowWholeGroup &&
            Boolean(bucket.groupKey) &&
            value.mode === 'group' &&
            value.groupName === bucket.groupKey;
          return (
            <div key={bucket.groupKey || '__ungrouped'} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-black text-[var(--muted)]">
                  {bucket.groupLabel}
                </span>
                {allowWholeGroup && bucket.groupKey && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isGroupSelected) {
                        onChange({
                          mode: 'none',
                          oshiId: undefined,
                          memberName: '',
                          groupName: '',
                        });
                      } else {
                        onChange({
                          mode: 'group',
                          oshiId: undefined,
                          memberName: '',
                          groupName: bucket.groupKey,
                        });
                      }
                    }}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-black transition ${
                      isGroupSelected
                        ? 'border-[var(--pink-deep)] bg-[var(--pink-deep)] text-white'
                        : 'border-[var(--line)] bg-white text-[var(--pink-deep)]'
                    }`}
                  >
                    {isGroupSelected
                      ? pick(`✓ 整團（${bucket.groupLabel}）`, `✓ グループ全体（${bucket.groupLabel}）`, `✓ All (${bucket.groupLabel})`)
                      : pick('選整團', 'グループ全体', 'Whole Group')}
                  </button>
                )}
              </div>
              <div className="chips">
                {bucket.members.map((oshi) => {
                  const active = value.mode === 'oshi' && value.oshiId === oshi.id;
                  return (
                    <button
                      key={oshi.id}
                      type="button"
                      onClick={() => {
                        if (active) {
                          onChange({
                            mode: 'none',
                            oshiId: undefined,
                            memberName: '',
                            groupName: '',
                          });
                        } else {
                          onChange({
                            mode: 'oshi',
                            oshiId: oshi.id,
                            memberName: oshi.name,
                            groupName: oshi.groupName,
                          });
                        }
                      }}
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
          );
        })}

        {/* Bottom actions: + 新增推 | 其他團體（唔喺清單） */}
        <div className="flex flex-wrap gap-1.5 border-t border-dashed border-[var(--line)] pt-2">
          <button
            type="button"
            onClick={() => setAddingInline((v) => !v)}
            className="chip pink min-h-[30px] gap-1 px-2.5 py-0.5 text-[11px]"
          >
            <Plus className="h-3 w-3" />
            <span>{resolvedAddOshi}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (value.mode === 'other_group') {
                onChange({ mode: 'none', oshiId: undefined, memberName: '', groupName: '' });
              } else {
                onChange({
                  mode: 'other_group',
                  oshiId: undefined,
                  memberName: '',
                  groupName: '',
                });
              }
            }}
            className={`chip min-h-[30px] px-2.5 py-0.5 text-[11px] ${
              value.mode === 'other_group' ? 'on' : ''
            }`}
          >
            {resolvedOtherGroup}
          </button>
        </div>

        {/* Inline Quick-Add Oshi */}
        {addingInline && (
          <div className="space-y-2 rounded-xl border-2 border-[var(--pink)] bg-white p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-[var(--pink-deep)]">
                {resolvedAddOshi}
              </span>
              <button
                type="button"
                onClick={() => setAddingInline(false)}
                className="text-[var(--muted)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={resolvedNewName}
                className="input py-1.5 text-xs"
              />
              <input
                type="text"
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                placeholder={resolvedNewGroup}
                className="input py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={!newName.trim()}
              onClick={() => void handleQuickCreateOshi()}
              className="btn sm py-1.5 text-xs disabled:opacity-50"
            >
              {resolvedSave}
            </button>
          </div>
        )}

        {/* Manual Group input ONLY when "其他團體" is selected */}
        {value.mode === 'other_group' && (
          <input
            type="text"
            value={value.groupName}
            onChange={(e) =>
              onChange({
                mode: 'other_group',
                oshiId: undefined,
                memberName: '',
                groupName: e.target.value,
              })
            }
            placeholder={resolvedOtherPlaceholder}
            className="input bg-white"
          />
        )}
      </div>
    </div>
  );
};
