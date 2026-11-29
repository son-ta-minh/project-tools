import React from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { Assignee, Group } from '../types';
import { todayUTC } from '../utils/scheduleEngine';

interface PeopleModalProps {
  open: boolean;
  assignees: Assignee[];
  groups: Group[];
  onClose: () => void;
  onUpdateAssignees: (nextAssignees: Assignee[]) => void;
  onDeleteAssignee: (assigneeId: string) => void;
}

export const PeopleModal: React.FC<PeopleModalProps> = ({
  open,
  assignees,
  groups,
  onClose,
  onUpdateAssignees,
  onDeleteAssignee,
}) => {
  if (!open) return null;

  const updatePerson = (idx: number, patch: Partial<Assignee>) => {
    const next = assignees.map((a, i) => (i === idx ? { ...a, ...patch } : a));
    onUpdateAssignees(next);
  };

  const addPerson = () => {
    onUpdateAssignees([
      ...assignees,
      {
        id: `a_${Date.now()}`,
        name: 'New Team Member',
        groupId: groups[0]?.id || '',
        color: '#0284c7',
        leaves: [],
      },
    ]);
  };

  const addLeave = (idx: number) => {
    const d = todayUTC();
    const cur = assignees[idx].leaves || [];
    updatePerson(idx, {
      leaves: [...cur, { id: `lv_${Date.now()}`, start: d, end: d, note: 'Leave' }],
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">Assignees &amp; Personal Leave</h2>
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
          {assignees.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">No team members yet. Add a person below.</p>
          )}
          {assignees.map((a, idx) => (
            <div key={a.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_68px_auto] sm:items-end">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Name</label>
                  <input
                    type="text"
                    value={a.name}
                    onChange={(e) => updatePerson(idx, { name: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Location Group</label>
                  <select
                    value={a.groupId}
                    onChange={(e) => updatePerson(idx, { groupId: e.target.value })}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Bar Color</label>
                  <input
                    type="color"
                    value={a.color || '#2563eb'}
                    onChange={(e) => updatePerson(idx, { color: e.target.value })}
                    className="h-[34px] w-full cursor-pointer rounded-md border border-slate-300 bg-white p-0.5"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAssignee(a.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">Leave Dates for {a.name}</span>
                  <button
                    type="button"
                    onClick={() => addLeave(idx)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3 w-3" /> Add Leave
                  </button>
                </div>
                {(a.leaves || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No leave scheduled.</p>
                ) : (
                  <div className="space-y-2">
                    {a.leaves.map((lv, li) => (
                      <div key={lv.id || li} className="grid grid-cols-[1fr_1fr_1fr_32px] items-center gap-2">
                        <input
                          type="date"
                          value={lv.start}
                          onChange={(e) => {
                            const nextLeaves = [...a.leaves];
                            nextLeaves[li] = { ...nextLeaves[li], start: e.target.value };
                            updatePerson(idx, { leaves: nextLeaves });
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono focus:border-blue-600 focus:outline-none"
                        />
                        <input
                          type="date"
                          value={lv.end}
                          onChange={(e) => {
                            const nextLeaves = [...a.leaves];
                            nextLeaves[li] = { ...nextLeaves[li], end: e.target.value };
                            updatePerson(idx, { leaves: nextLeaves });
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono focus:border-blue-600 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={lv.note || ''}
                          placeholder="Note"
                          onChange={(e) => {
                            const nextLeaves = [...a.leaves];
                            nextLeaves[li] = { ...nextLeaves[li], note: e.target.value };
                            updatePerson(idx, { leaves: nextLeaves });
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => updatePerson(idx, { leaves: a.leaves.filter((_, i) => i !== li) })}
                          className="flex h-7 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                          aria-label="Remove leave"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={addPerson}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add Person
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
