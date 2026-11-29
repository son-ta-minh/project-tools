import React from 'react';
import { ChevronDown, ChevronRight, Diamond, FileText, IndentDecrease, IndentIncrease, Pencil, Plus } from 'lucide-react';
import { ComputedTask, ScheduleState } from '../types';
import { canIndentTask, getAssignee, getEffectiveDates, getGroup } from '../utils/scheduleEngine';

interface WbsPaneProps {
  state: ScheduleState;
  visibleTasks: ComputedTask[];
  selectedTaskId: string | null;
  widthPx: number;
  fullWidth: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onSelectTask: (id: string) => void;
  onToggleCollapse: (id: string) => void;
  onOpenTaskModal: (taskId: string | null, parentId: string | null, forceMilestone: boolean) => void;
  onIndent: (id: string) => void;
  onOutdent: (id: string) => void;
}

export const WbsPane: React.FC<WbsPaneProps> = ({
  state,
  visibleTasks,
  selectedTaskId,
  widthPx,
  fullWidth,
  scrollRef,
  onScroll,
  onSelectTask,
  onToggleCollapse,
  onOpenTaskModal,
  onIndent,
  onOutdent,
}) => {
  const vo = state.settings.viewOptions;
  const hpp = state.settings.hoursPerPoint || 8;

  const colParts: string[] = [];
  if (vo.colWbs) colParts.push('64px');
  colParts.push('minmax(200px, 1fr)');
  if (vo.colStoryPoints) colParts.push('66px');
  if (vo.colAssignee) colParts.push('148px');
  if (vo.colDueDate) colParts.push('128px');
  const gridTemplateColumns = colParts.join(' ');

  return (
    <div
      className={`flex flex-col bg-white ${
        fullWidth ? 'w-full flex-1 border-r-0' : 'shrink-0 border-r border-slate-300'
      }`}
      style={fullWidth ? undefined : { width: `${widthPx}px`, minWidth: '340px', maxWidth: '80vw' }}
    >
      {/* Sticky Table Header */}
      <div
        className="grid h-11 min-h-11 items-center border-b border-slate-300 bg-slate-100 pr-1 text-[11px] font-semibold text-slate-600"
        style={{ gridTemplateColumns }}
      >
        {vo.colWbs && <div className="truncate px-2">WBS</div>}
        <div className="truncate px-2">Task (ID &amp; Title)</div>
        {vo.colStoryPoints && <div className="truncate px-2 text-right">SP</div>}
        {vo.colAssignee && <div className="truncate px-2">Assignee</div>}
        {vo.colDueDate && <div className="truncate px-2">Due Date</div>}
      </div>

      {/* Rows */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className={`flex-1 overflow-y-auto overflow-x-hidden ${fullWidth ? '' : 'no-v-scrollbar'}`}
      >
        {visibleTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No tasks match the current view.</p>
            <p className="mt-1 text-xs text-slate-500">Adjust the assignee filter or add a new task to get started.</p>
            <button
              type="button"
              onClick={() => onOpenTaskModal(null, null, false)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Task
            </button>
          </div>
        ) : (
          visibleTasks.map((task) => {
            const assignee = getAssignee(state, task.assigneeId);
            const group = getGroup(state, task.groupId || assignee?.groupId);
            const dates = getEffectiveDates(task);
            const indentPx = (task._level - 1) * 14;
            const canAddSub = !task.isMilestone && task._level < 5;
            const canIndent = canIndentTask(state.tasks, task.id);
            const canOutdent = Boolean(task.parentId);
            const isSelected = selectedTaskId === task.id;
            const spVal = task._isParent ? task._rollSP : task.storyPoints;
            const spHours = spVal !== null && spVal !== undefined ? Math.round(spVal * hpp * 100) / 100 : null;

            const hasEst = Boolean(task.estStartDate && task.estEndDate);
            const hasAct = Boolean(task.actStartDate || task.actEndDate);
            let varianceClass = 'text-slate-500';
            if (task.estEndDate && task.actEndDate) {
              varianceClass = task.actEndDate > task.estEndDate ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold';
            }

            return (
              <div
                key={task.id}
                onClick={() => onSelectTask(task.id)}
                className={`group relative grid h-[30px] items-center border-b border-slate-200 transition-colors ${
                  isSelected
                    ? 'bg-blue-50/80'
                    : task._isParent
                      ? 'bg-slate-50/70 font-semibold hover:bg-slate-100/80'
                      : 'bg-white hover:bg-slate-50'
                } ${task._filterContext ? 'opacity-55' : ''}`}
                style={{ gridTemplateColumns }}
              >
                {vo.colWbs && (
                  <div className="flex h-full items-center px-2">
                    <span className="truncate font-mono text-[11px] text-slate-500" title={`WBS Level ${task._level}`}>
                      {task._wbs}
                    </span>
                  </div>
                )}

                {/* Task ID + Title + Hover Actions */}
                <div
                  className="relative flex h-full min-w-0 items-center gap-1 pr-2"
                  style={{ paddingLeft: `${6 + indentPx}px` }}
                >
                  {task._isParent ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCollapse(task.id);
                      }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                      aria-label={task.collapsed ? 'Expand subtasks' : 'Collapse subtasks'}
                    >
                      {task.collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  ) : (
                    <span className="w-4 shrink-0" />
                  )}

                  {task.isMilestone && (
                    <Diamond className="h-3 w-3 shrink-0 fill-purple-600 text-purple-600" aria-label="Milestone" />
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTaskModal(task.id, null, false);
                    }}
                    title={`${task.jiraId ? `[${task.jiraId}] ` : ''}${task.title}${task.details ? `\n\n${task.details}` : ''}`}
                    className="min-w-0 truncate text-left text-xs text-slate-900 hover:text-blue-700 hover:underline"
                  >
                    {vo.colJiraId && task.jiraId ? `[${task.jiraId}] ${task.title}` : task.title}
                  </button>

                  {vo.colNotes && task.details?.trim() && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTaskModal(task.id, null, false);
                      }}
                      title={task.details}
                      className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                      aria-label="View task details"
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Hover Row Actions */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-1.5 top-1/2 z-10 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-slate-200 bg-white/95 p-0.5 shadow-sm group-hover:flex"
                  >
                    <button
                      type="button"
                      disabled={!canAddSub}
                      title={canAddSub ? 'Add Subtask' : 'Max 5 WBS levels reached'}
                      onClick={() => onOpenTaskModal(null, task.id, false)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +Sub
                    </button>
                    <button
                      type="button"
                      disabled={!canIndent}
                      title="Indent task"
                      onClick={() => onIndent(task.id)}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Indent"
                    >
                      <IndentIncrease className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canOutdent}
                      title="Outdent task"
                      onClick={() => onOutdent(task.id)}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Outdent"
                    >
                      <IndentDecrease className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Edit task"
                      onClick={() => onOpenTaskModal(task.id, null, false)}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                      aria-label="Edit"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Story Points */}
                {vo.colStoryPoints && (
                  <div className="flex h-full items-center justify-end px-2">
                    {spVal !== null && spVal !== undefined ? (
                      <span
                        title={`${spVal} Story Point(s) = ${spHours}h (1 pt = ${hpp}h)`}
                        className={`font-mono text-[11px] tabular-nums ${
                          task._isParent ? 'text-slate-600' : 'font-medium text-amber-800'
                        }`}
                      >
                        {task._isParent ? `Σ ${spVal}` : `${spVal} SP`}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-300">-</span>
                    )}
                  </div>
                )}

                {/* Assignee + Group Code (unboxed text, zero pills) */}
                {vo.colAssignee && (
                  <div className="flex h-full min-w-0 items-center gap-1.5 px-2">
                    {assignee ? (
                      <div
                        className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-slate-700"
                        title={`${assignee.name}${group ? ` (${group.name})` : ''}`}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-sm"
                          style={{ backgroundColor: assignee.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{assignee.name}</span>
                        {vo.colLocation && group?.code && (
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">· {group.code}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Unassigned</span>
                    )}
                  </div>
                )}

                {/* Due Date + Est/Act sub-line */}
                {vo.colDueDate && (
                  <div className="flex h-full flex-col justify-center px-2 leading-none">
                    <span className="font-mono text-[11px] text-slate-800" title="Scheduled Due Date">
                      {dates.end}
                    </span>
                    {vo.colEstAct && (hasEst || hasAct) && (
                      <span
                        className={`mt-0.5 truncate font-mono text-[9px] ${varianceClass}`}
                        title={`Est: ${task.estStartDate || '-'} -> ${task.estEndDate || '-'} | Act: ${task.actStartDate || '-'} -> ${task.actEndDate || '-'}`}
                      >
                        {[
                          task.estEndDate ? `E:${task.estEndDate.slice(5)}` : '',
                          task.actEndDate ? `A:${task.actEndDate.slice(5)}` : task.actStartDate ? 'A:active' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
