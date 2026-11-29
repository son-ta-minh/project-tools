import React from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { Group } from '../types';
import { DAY_NAMES } from '../utils/scheduleEngine';

interface GroupsModalProps {
  open: boolean;
  groups: Group[];
  onClose: () => void;
  onUpdateGroups: (nextGroups: Group[]) => void;
  onDeleteGroup: (groupId: string) => void;
}

export const GroupsModal: React.FC<GroupsModalProps> = ({
  open,
  groups,
  onClose,
  onUpdateGroups,
  onDeleteGroup,
}) => {
  if (!open) return null;

  const updateGroup = (idx: number, patch: Partial<Group>) => {
    const next = groups.map((g, i) => (i === idx ? { ...g, ...patch } : g));
    onUpdateGroups(next);
  };

  const toggleWorkDay = (idx: number, dow: number, checked: boolean) => {
    const days = new Set(groups[idx].workDays);
    if (checked) days.add(dow);
    else days.delete(dow);
    updateGroup(idx, { workDays: Array.from(days).sort((a, b) => a - b) });
  };

  const addGroup = () => {
    onUpdateGroups([
      ...groups,
      {
        id: `g_${Date.now()}`,
        name: 'New Location Group',
        code: 'LOC',
        workDays: [1, 2, 3, 4, 5],
        holidays: [],
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">Cross-Location Groups &amp; Working Days</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 divide-y divide-slate-200 overflow-y-auto px-5 py-4">
          {groups.map((g, idx) => (
            <div key={g.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Group / Location Name</label>
                  <input
                    type="text"
                    value={g.name}
                    onChange={(e) => updateGroup(idx, { name: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Short Code</label>
                  <input
                    type="text"
                    value={g.code}
                    onChange={(e) => updateGroup(idx, { code: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {groups.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteGroup(g.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">Working Days</label>
                <div className="flex flex-wrap gap-2">
                  {DAY_NAMES.map((dn, dow) => {
                    const checked = g.workDays.includes(dow);
                    return (
                      <label
                        key={dn}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleWorkDay(idx, dow, e.target.checked)}
                          className="accent-blue-600"
                        />
                        {dn}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Group Holidays (comma-separated YYYY-MM-DD)
                </label>
                <input
                  type="text"
                  value={(g.holidays || []).join(', ')}
                  onChange={(e) =>
                    updateGroup(idx, {
                      holidays: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="e.g. 2026-12-25, 2027-01-01"
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={addGroup}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Group / Location
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
