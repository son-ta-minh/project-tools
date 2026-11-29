import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { ComputedTask, Dependency, DependencyType, ScheduleState, Task } from '../types';
import {
  addWorkingDays,
  countWorkingDays,
  diffCalendarDays,
  getAssignee,
  getDepth,
  getSubtreeMaxOffset,
  isDescendant,
  snapToWorkingDay,
  todayUTC,
} from '../utils/scheduleEngine';

interface TaskModalProps {
  open: boolean;
  state: ScheduleState;
  allComputed: ComputedTask[];
  editingTaskId: string | null;
  defaultParentId: string | null;
  forceMilestone: boolean;
  onClose: () => void;
  onSave: (taskId: string | null, payload: Omit<Task, 'id' | 'collapsed'>) => void;
  onDelete: (taskId: string) => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  state,
  allComputed,
  editingTaskId,
  defaultParentId,
  forceMilestone,
  onClose,
  onSave,
  onDelete,
}) => {
  const existingTask = editingTaskId ? state.tasks.find((t) => t.id === editingTaskId) || null : null;
  const isNew = !existingTask;

  const [jiraId, setJiraId] = useState('');
  const [wbsOverride, setWbsOverride] = useState('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [isMilestone, setIsMilestone] = useState(false);
  const [progress, setProgress] = useState(0);
  const [storyPoints, setStoryPoints] = useState<string>('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [groupId, setGroupId] = useState<string>('');
  const [parentId, setParentId] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [duration, setDuration] = useState(1);
  const [estStartDate, setEstStartDate] = useState('');
  const [estEndDate, setEstEndDate] = useState('');
  const [actStartDate, setActStartDate] = useState('');
  const [actEndDate, setActEndDate] = useState('');
  const [dependencies, setDependencies] = useState<Dependency[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (existingTask) {
      setJiraId(existingTask.jiraId || '');
      setWbsOverride(existingTask.wbsOverride || '');
      setTitle(existingTask.title || '');
      setDetails(existingTask.details || '');
      setIsMilestone(Boolean(existingTask.isMilestone));
      setProgress(existingTask.progress || 0);
      setStoryPoints(
        existingTask.storyPoints !== null && existingTask.storyPoints !== undefined
          ? String(existingTask.storyPoints)
          : '',
      );
      setAssigneeId(existingTask.assigneeId || '');
      setGroupId(existingTask.groupId || state.groups[0]?.id || '');
      setParentId(existingTask.parentId || '');
      setStartDate(existingTask.startDate);
      const effEnd = existingTask.isMilestone ? existingTask.startDate : existingTask.endDate;
      setEndDate(effEnd);
      setDuration(
        existingTask.isMilestone
          ? 0
          : countWorkingDays(state, existingTask.startDate, effEnd, existingTask.groupId, existingTask.assigneeId),
      );
      setEstStartDate(existingTask.estStartDate || '');
      setEstEndDate(existingTask.estEndDate || '');
      setActStartDate(existingTask.actStartDate || '');
      setActEndDate(existingTask.actEndDate || '');
      setDependencies(JSON.parse(JSON.stringify(existingTask.dependencies || [])));
    } else {
      const defAssignee = state.assignees[0]?.id || '';
      const defGroup = getAssignee(state, defAssignee)?.groupId || state.groups[0]?.id || '';
      const s = snapToWorkingDay(state, todayUTC(), defGroup, defAssignee, 1);
      const e = forceMilestone ? s : addWorkingDays(state, s, 2, defGroup, defAssignee);
      setJiraId(`TASK-${state.tasks.length + 101}`);
      setWbsOverride('');
      setTitle('');
      setDetails('');
      setIsMilestone(forceMilestone);
      setProgress(0);
      setStoryPoints(forceMilestone ? '0' : '2');
      setAssigneeId(defAssignee);
      setGroupId(defGroup);
      setParentId(defaultParentId || '');
      setStartDate(s);
      setEndDate(e);
      setDuration(forceMilestone ? 0 : countWorkingDays(state, s, e, defGroup, defAssignee));
      setEstStartDate('');
      setEstEndDate('');
      setActStartDate('');
      setActEndDate('');
      setDependencies([]);
    }
  }, [open, editingTaskId, defaultParentId, forceMilestone]);

  if (!open) return null;

  const hpp = state.settings.hoursPerPoint || 8;
  const hpd = state.settings.hoursPerDay || 8;
  const spNum = storyPoints !== '' ? Number(storyPoints) : null;
  const spHours = spNum !== null && !Number.isNaN(spNum) ? Math.round(spNum * hpp * 100) / 100 : null;

  const handleAssigneeChange = (newAssigneeId: string) => {
    setAssigneeId(newAssigneeId);
    const a = getAssignee(state, newAssigneeId);
    const nextGroup = a?.groupId || groupId;
    if (a?.groupId) setGroupId(a.groupId);
    if (!isMilestone && startDate && endDate) {
      setDuration(countWorkingDays(state, startDate, endDate, nextGroup, newAssigneeId || null));
    }
  };

  const handleGroupChange = (newGroupId: string) => {
    setGroupId(newGroupId);
    if (!isMilestone && startDate && endDate) {
      setDuration(countWorkingDays(state, startDate, endDate, newGroupId, assigneeId || null));
    }
  };

  const handleTypeChange = (milestone: boolean) => {
    setIsMilestone(milestone);
    if (milestone) {
      setParentId('');
      setEndDate(startDate);
      setDuration(0);
    } else {
      const dur = Math.max(1, duration || 1);
      setDuration(dur);
      setEndDate(addWorkingDays(state, startDate, dur - 1, groupId, assigneeId || null));
    }
  };

  const handleStartChange = (newStart: string) => {
    setStartDate(newStart);
    if (isMilestone) {
      setEndDate(newStart);
      setDuration(0);
      return;
    }
    const nextEnd = endDate < newStart ? newStart : endDate;
    setEndDate(nextEnd);
    setDuration(countWorkingDays(state, newStart, nextEnd, groupId, assigneeId || null));
  };

  const handleEndChange = (newEnd: string) => {
    const safeEnd = newEnd < startDate ? startDate : newEnd;
    setEndDate(safeEnd);
    setDuration(countWorkingDays(state, startDate, safeEnd, groupId, assigneeId || null));
  };

  const handleDurationChange = (newDur: number) => {
    if (isMilestone) return;
    const dur = Math.max(1, newDur || 1);
    setDuration(dur);
    const snapped = snapToWorkingDay(state, startDate, groupId, assigneeId || null, 1);
    setStartDate(snapped);
    setEndDate(addWorkingDays(state, snapped, dur - 1, groupId, assigneeId || null));
  };

  const handleApplyStoryPoints = () => {
    if (isMilestone || spNum === null || spNum <= 0) return;
    const days = Math.max(1, Math.ceil((spNum * hpp) / hpd));
    handleDurationChange(days);
  };

  const curSubtreeDepth = existingTask ? getSubtreeMaxOffset(state.tasks, existingTask.id) : 0;
  const parentCandidates = allComputed.filter((cand) => {
    if (cand.isMilestone) return false;
    if (existingTask && (cand.id === existingTask.id || isDescendant(state.tasks, cand.id, existingTask.id))) {
      return false;
    }
    return getDepth(state.tasks, cand.id) + 1 + curSubtreeDepth <= 5;
  });

  const depCandidates = allComputed.filter((c) => c.id !== editingTaskId);

  let varianceText = '';
  let varianceColor = 'text-emerald-700';
  if (estEndDate && actEndDate) {
    const diff = diffCalendarDays(estEndDate, actEndDate);
    if (diff > 0) {
      varianceText = `+${diff}d behind Est`;
      varianceColor = 'text-red-600';
    } else if (diff < 0) {
      varianceText = `${diff}d ahead of Est`;
      varianceColor = 'text-emerald-700';
    } else {
      varianceText = '0d (On Est)';
      varianceColor = 'text-emerald-700';
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      return;
    }
    const safeStart = startDate || todayUTC();
    const safeEnd = isMilestone ? safeStart : endDate < safeStart ? safeStart : endDate;

    onSave(editingTaskId, {
      jiraId: jiraId.trim(),
      wbsOverride: wbsOverride.trim(),
      parentId: isMilestone ? null : parentId || null,
      title: title.trim(),
      details,
      isMilestone,
      storyPoints: spNum !== null && !Number.isNaN(spNum) ? spNum : null,
      assigneeId: assigneeId || null,
      groupId: groupId || state.groups[0]?.id || '',
      startDate: safeStart,
      endDate: safeEnd,
      estStartDate,
      estEndDate,
      actStartDate,
      actEndDate,
      progress: Math.min(100, Math.max(0, Number(progress) || 0)),
      dependencies: dependencies.filter((d) => d.predId),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">
            {isNew ? (forceMilestone ? 'New Milestone' : 'New Task') : `Edit ${jiraId ? `${jiraId} · ` : ''}${title || 'Task'}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {errorMsg && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Core Identity */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Task ID / Jira Number</label>
                <input
                  type="text"
                  value={jiraId}
                  onChange={(e) => setJiraId(e.target.value)}
                  placeholder="e.g. PROJ-101"
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Custom WBS (blank = auto)</label>
                <input
                  type="text"
                  value={wbsOverride}
                  onChange={(e) => setWbsOverride(e.target.value)}
                  placeholder="Auto (e.g. 1.2.1)"
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">Task Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter task name..."
                  autoFocus
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
                <select
                  value={isMilestone ? 'milestone' : 'task'}
                  onChange={(e) => handleTypeChange(e.target.value === 'milestone')}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="task">Task (Duration Bar)</option>
                  <option value="milestone">Milestone (Single Date)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Progress (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Assignee</label>
                <select
                  value={assigneeId}
                  onChange={(e) => handleAssigneeChange(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {state.assignees.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Working Calendar Group</label>
                <select
                  value={groupId}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {state.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Parent Task (up to Level 5{isMilestone ? ' · Milestones are top-level only' : ''})
                </label>
                <select
                  value={isMilestone ? '' : parentId}
                  disabled={isMilestone}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="">(Top Level - L1)</option>
                  {parentCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c._wbs} {c.jiraId ? `[${c.jiraId}] ` : ''}
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <hr className="border-slate-200" />

            {/* Story Point Estimation */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Story Point Estimation</span>
                <span className="text-xs text-slate-500 tabular-nums">
                  1 pt = {hpp}h · 1 day = {hpd}h
                </span>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-36">
                  <label className="mb-1 block text-xs font-medium text-slate-600">Story Points (SP)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={storyPoints}
                    onChange={(e) => setStoryPoints(e.target.value)}
                    placeholder="e.g. 3"
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="pb-1.5 text-xs font-medium text-slate-600 tabular-nums">
                  {spHours !== null ? `= ${spHours}h (${Math.max(1, Math.ceil(spHours / hpd))} working day${Math.ceil(spHours / hpd) === 1 ? '' : 's'})` : 'Not estimated'}
                </div>
                <button
                  type="button"
                  disabled={isMilestone || spNum === null || spNum <= 0}
                  onClick={handleApplyStoryPoints}
                  className="ml-auto rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Apply SP to Working Days
                </button>
              </div>
            </div>

            <hr className="border-slate-200" />

            {/* Scheduled Dates (Tool / Dependency Driven) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Scheduled Dates (Updated by Auto-Schedule / Dependencies)</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">StartDate</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {!isMilestone && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">EndDate (Due Date)</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => handleEndChange(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Working Days</label>
                  <input
                    type="number"
                    min={isMilestone ? 0 : 1}
                    disabled={isMilestone}
                    value={duration}
                    onChange={(e) => handleDurationChange(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm tabular-nums focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>
            </div>

            {/* Est & Actual Manual Dates */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Estimated Baseline (Manual)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEstStartDate(startDate);
                      setEstEndDate(endDate);
                    }}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Copy Scheduled
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">EstStartDate</label>
                    <input
                      type="date"
                      value={estStartDate}
                      onChange={(e) => setEstStartDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">EstEndDate</label>
                    <input
                      type="date"
                      value={estEndDate}
                      onChange={(e) => setEstEndDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Actual Execution (Manual)</span>
                  {varianceText && <span className={`text-xs font-semibold tabular-nums ${varianceColor}`}>{varianceText}</span>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">ActStartDate</label>
                    <input
                      type="date"
                      value={actStartDate}
                      onChange={(e) => setActStartDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">ActEndDate</label>
                    <input
                      type="date"
                      value={actEndDate}
                      onChange={(e) => setActEndDate(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <hr className="border-slate-200" />

            {/* Dependencies */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Dependencies (FS, SS, FF, SF + Lag working days)</span>
                <button
                  type="button"
                  onClick={() => {
                    if (depCandidates.length === 0) return;
                    setDependencies([...dependencies, { predId: depCandidates[0].id, type: 'FS', lag: 0 }]);
                  }}
                  disabled={depCandidates.length === 0}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Dependency
                </button>
              </div>
              {dependencies.length === 0 ? (
                <p className="text-xs text-slate-500">No dependencies linked.</p>
              ) : (
                <div className="space-y-2">
                  {dependencies.map((dep, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_88px_74px_32px] items-center gap-2">
                      <select
                        value={dep.predId}
                        onChange={(e) => {
                          const next = [...dependencies];
                          next[idx] = { ...next[idx], predId: e.target.value };
                          setDependencies(next);
                        }}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                      >
                        {depCandidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c._wbs} {c.jiraId ? `[${c.jiraId}] ` : ''}
                            {c.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={dep.type}
                        onChange={(e) => {
                          const next = [...dependencies];
                          next[idx] = { ...next[idx], type: e.target.value as DependencyType };
                          setDependencies(next);
                        }}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono focus:border-blue-600 focus:outline-none"
                      >
                        {(['FS', 'SS', 'FF', 'SF'] as DependencyType[]).map((tp) => (
                          <option key={tp} value={tp}>
                            {tp}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={dep.lag}
                        onChange={(e) => {
                          const next = [...dependencies];
                          next[idx] = { ...next[idx], lag: Number(e.target.value) };
                          setDependencies(next);
                        }}
                        title="Lag working days (negative = lead)"
                        className="rounded-md border border-slate-300 px-2 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setDependencies(dependencies.filter((_, i) => i !== idx))}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                        aria-label="Remove dependency"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <hr className="border-slate-200" />

            {/* Free-text Task Details */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-800">Task Details (Free Text)</label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Write scope, acceptance criteria, links, blockers, or handoff notes..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm leading-relaxed focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            {!isNew && editingTaskId && (
              <button
                type="button"
                onClick={() => onDelete(editingTaskId)}
                className="mr-auto rounded-md border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                Delete Task
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              Save Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
