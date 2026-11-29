import { Assignee, ComputedTask, Dependency, Group, ScheduleState, Task } from '../types';

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* =========================================================
   UTC DATE UTILITIES (Zero timezone drift)
========================================================= */
export function parseUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addCalendarDays(dateStr: string, days: number): string {
  const d = parseUTC(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatUTC(d);
}

export function diffCalendarDays(startStr: string, endStr: string): number {
  return Math.round((parseUTC(endStr).getTime() - parseUTC(startStr).getTime()) / 86400000);
}

export function todayUTC(): string {
  const now = new Date();
  return formatUTC(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function getISOWeek(dateStr: string): { week: number; year: number } {
  const d = parseUTC(dateStr);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return {
    week: Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7),
    year: d.getUTCFullYear(),
  };
}

/* =========================================================
   CALENDAR ENGINE (Group Working Days + Holidays + Leave)
========================================================= */
export type DayStatus = 'work' | 'non-work' | 'holiday' | 'leave';

export function getGroup(state: ScheduleState, groupId?: string | null): Group | undefined {
  return state.groups.find((g) => g.id === groupId) || state.groups[0];
}

export function getAssignee(state: ScheduleState, assigneeId?: string | null): Assignee | null {
  return state.assignees.find((a) => a.id === assigneeId) || null;
}

export function getDayStatus(state: ScheduleState, dateStr: string, groupId?: string | null, assigneeId?: string | null): DayStatus {
  const group = getGroup(state, groupId);
  const assignee = getAssignee(state, assigneeId);
  const effGroup = group || (assignee ? getGroup(state, assignee.groupId) : undefined);
  const dow = parseUTC(dateStr).getUTCDay();

  if (effGroup && !effGroup.workDays.includes(dow)) return 'non-work';
  if (effGroup && (effGroup.holidays || []).includes(dateStr)) return 'holiday';
  if (assignee && (assignee.leaves || []).some((lv) => dateStr >= lv.start && dateStr <= lv.end)) return 'leave';
  return 'work';
}

export function isWorkingDay(state: ScheduleState, dateStr: string, groupId?: string | null, assigneeId?: string | null): boolean {
  return getDayStatus(state, dateStr, groupId, assigneeId) === 'work';
}

export function snapToWorkingDay(state: ScheduleState, dateStr: string, groupId?: string | null, assigneeId?: string | null, dir = 1): string {
  let cur = dateStr;
  for (let i = 0; i < 365; i++) {
    if (isWorkingDay(state, cur, groupId, assigneeId)) return cur;
    cur = addCalendarDays(cur, dir >= 0 ? 1 : -1);
  }
  return dateStr;
}

export function addWorkingDays(state: ScheduleState, startStr: string, workingOffset: number, groupId?: string | null, assigneeId?: string | null): string {
  let cur = startStr;
  if (workingOffset === 0) return snapToWorkingDay(state, cur, groupId, assigneeId, 1);
  const step = workingOffset > 0 ? 1 : -1;
  let remaining = Math.abs(workingOffset);
  for (let i = 0; i < 1000 && remaining > 0; i++) {
    cur = addCalendarDays(cur, step);
    if (isWorkingDay(state, cur, groupId, assigneeId)) remaining--;
  }
  return cur;
}

export function countWorkingDays(state: ScheduleState, startStr: string, endStr: string, groupId?: string | null, assigneeId?: string | null): number {
  if (endStr < startStr) return 0;
  let count = 0;
  let cur = startStr;
  const limit = Math.min(diffCalendarDays(startStr, endStr), 1000);
  for (let i = 0; i <= limit; i++) {
    if (isWorkingDay(state, cur, groupId, assigneeId)) count++;
    cur = addCalendarDays(cur, 1);
  }
  return Math.max(1, count);
}

/* =========================================================
   TREE, WBS, STORY POINTS & 5-LEVEL DEPTH HELPERS
========================================================= */
export function getChildren(tasks: Task[], parentId: string | null): Task[] {
  return tasks.filter((t) => (t.parentId || null) === (parentId || null));
}

export function getDepth(tasks: Task[], taskId: string): number {
  let depth = 1;
  let cur = tasks.find((t) => t.id === taskId);
  const seen = new Set<string>();
  while (cur && cur.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    depth++;
    cur = tasks.find((t) => t.id === cur!.parentId);
  }
  return depth;
}

export function getSubtreeMaxOffset(tasks: Task[], taskId: string): number {
  const children = getChildren(tasks, taskId);
  if (!children.length) return 0;
  return 1 + Math.max(...children.map((c) => getSubtreeMaxOffset(tasks, c.id)));
}

export function isDescendant(tasks: Task[], possibleChildId: string, ancestorId: string): boolean {
  let cur = tasks.find((t) => t.id === possibleChildId);
  const seen = new Set<string>();
  while (cur && cur.parentId && !seen.has(cur.id)) {
    if (cur.parentId === ancestorId) return true;
    seen.add(cur.id);
    cur = tasks.find((t) => t.id === cur!.parentId);
  }
  return false;
}

export function canIndentTask(tasks: Task[], taskId: string): boolean {
  const task = tasks.find((t) => t.id === taskId);
  if (!task || task.isMilestone) return false;
  const siblings = getChildren(tasks, task.parentId);
  const idx = siblings.findIndex((s) => s.id === taskId);
  if (idx <= 0) return false;
  const prevSibling = siblings[idx - 1];
  if (prevSibling.isMilestone) return false;
  const newLevel = getDepth(tasks, prevSibling.id) + 1;
  return newLevel + getSubtreeMaxOffset(tasks, taskId) <= 5;
}

export function matchesAssigneeFilter(task: Task, filterAssignee: string): boolean {
  if (filterAssignee === 'ALL') return true;
  if (filterAssignee === 'UNASSIGNED') return !task.assigneeId;
  return task.assigneeId === filterAssignee;
}

export function computeDisplayList(state: ScheduleState, filterAssignee: string): { allComputed: ComputedTask[]; visible: ComputedTask[] } {
  const map = new Map<string, ComputedTask>();
  const childrenMap = new Map<string | null, ComputedTask[]>();

  state.tasks.forEach((t) => {
    const ct: ComputedTask = {
      ...t,
      _isParent: false,
      _rollSP: t.storyPoints ?? null,
      _autoWbs: '',
      _wbs: '',
      _level: 1,
      _filterContext: false,
    };
    map.set(ct.id, ct);
    const pid = ct.parentId || null;
    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
    childrenMap.get(pid)!.push(ct);
  });

  function rollup(task: ComputedTask): { start: string; end: string; sp: number | null } {
    const kids = childrenMap.get(task.id) || [];
    if (kids.length === 0) {
      return {
        start: task.startDate,
        end: task.isMilestone ? task.startDate : task.endDate,
        sp: task.storyPoints !== null && task.storyPoints !== undefined ? Number(task.storyPoints) : null,
      };
    }

    let minS: string | null = null;
    let maxE: string | null = null;
    let spSum = 0;
    let hasSp = false;

    kids.forEach((k) => {
      const r = rollup(k);
      if (!minS || r.start < minS) minS = r.start;
      if (!maxE || r.end > maxE) maxE = r.end;
      if (r.sp !== null) {
        spSum += r.sp;
        hasSp = true;
      }
    });

    task._rollStart = minS || task.startDate;
    task._rollEnd = maxE || task.endDate;
    task._rollSP = hasSp ? Math.round(spSum * 100) / 100 : null;
    task._isParent = true;

    return { start: task._rollStart, end: task._rollEnd, sp: task._rollSP };
  }

  (childrenMap.get(null) || []).forEach(rollup);

  let includedIds: Set<string> | null = null;
  if (filterAssignee !== 'ALL') {
    includedIds = new Set<string>();
    state.tasks.forEach((t) => {
      if (matchesAssigneeFilter(t, filterAssignee)) {
        includedIds!.add(t.id);
        let cur: Task | undefined = t;
        const seen = new Set<string>();
        while (cur && cur.parentId && !seen.has(cur.id)) {
          seen.add(cur.id);
          includedIds!.add(cur.parentId);
          cur = state.tasks.find((x) => x.id === cur!.parentId);
        }
      }
    });
  }

  const allComputed: ComputedTask[] = [];
  const visible: ComputedTask[] = [];

  function walk(parentId: string | null, prefix: string, level: number, ancestorCollapsed: boolean) {
    const kids = childrenMap.get(parentId) || [];
    kids.forEach((task, idx) => {
      const autoWbs = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
      task._autoWbs = autoWbs;
      task._wbs = task.wbsOverride ? task.wbsOverride : autoWbs;
      task._level = level;
      allComputed.push(task);

      if (includedIds) {
        if (includedIds.has(task.id)) {
          task._filterContext = !matchesAssigneeFilter(task, filterAssignee);
          visible.push(task);
        }
        walk(task.id, autoWbs, level + 1, false);
      } else {
        if (!ancestorCollapsed) visible.push(task);
        walk(task.id, autoWbs, level + 1, ancestorCollapsed || task.collapsed);
      }
    });
  }

  walk(null, '', 1, false);
  return { allComputed, visible };
}

export function getEffectiveDates(t: ComputedTask | Task): { start: string; end: string } {
  if ('_isParent' in t && t._isParent) {
    return { start: t._rollStart || t.startDate, end: t._rollEnd || t.endDate };
  }
  if (t.isMilestone) return { start: t.startDate, end: t.startDate };
  return { start: t.startDate, end: t.endDate };
}

/* =========================================================
   DEPENDENCY SCHEDULER (FS, SS, FF, SF)
========================================================= */
export function getConstraintInfo(state: ScheduleState, pred: ComputedTask, succ: ComputedTask, dep: Dependency): { violated: boolean } {
  const pDates = getEffectiveDates(pred);
  const sDates = getEffectiveDates(succ);
  const lag = Number(dep.lag || 0);
  const gId = succ.groupId;
  const aId = succ.assigneeId;

  if (dep.type === 'FS') {
    const req = addWorkingDays(state, pDates.end, 1 + lag, gId, aId);
    return { violated: sDates.start < req };
  }
  if (dep.type === 'SS') {
    const req = addWorkingDays(state, pDates.start, lag, gId, aId);
    return { violated: sDates.start < req };
  }
  if (dep.type === 'FF') {
    const req = addWorkingDays(state, pDates.end, lag, gId, aId);
    return { violated: sDates.end < req };
  }
  if (dep.type === 'SF') {
    const req = addWorkingDays(state, pDates.start, lag, gId, aId);
    return { violated: sDates.end < req };
  }
  return { violated: false };
}

export function autoScheduleTasks(state: ScheduleState): { nextTasks: Task[]; movedCount: number; hasCycle: boolean } {
  const nextTasks: Task[] = state.tasks.map((t) => ({ ...t, dependencies: [...(t.dependencies || [])] }));
  const leafTasks = nextTasks.filter((t) => getChildren(nextTasks, t.id).length === 0);
  const idSet = new Set(leafTasks.map((t) => t.id));
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  leafTasks.forEach((t) => {
    inDegree.set(t.id, 0);
    adj.set(t.id, []);
  });

  leafTasks.forEach((t) => {
    (t.dependencies || []).forEach((dep) => {
      if (idSet.has(dep.predId)) {
        adj.get(dep.predId)!.push(t.id);
        inDegree.set(t.id, (inDegree.get(t.id) || 0) + 1);
      }
    });
  });

  const queue: string[] = [];
  inDegree.forEach((deg, id) => {
    if (deg === 0) queue.push(id);
  });

  const order: string[] = [];
  while (queue.length) {
    const u = queue.shift()!;
    order.push(u);
    (adj.get(u) || []).forEach((v) => {
      const nextDeg = (inDegree.get(v) || 0) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    });
  }

  if (order.length < leafTasks.length) {
    return { nextTasks: state.tasks, movedCount: 0, hasCycle: true };
  }

  let movedCount = 0;
  const workingState: ScheduleState = { ...state, tasks: nextTasks };

  order.forEach((id) => {
    const task = nextTasks.find((t) => t.id === id)!;
    const dur = task.isMilestone ? 0 : countWorkingDays(workingState, task.startDate, task.endDate, task.groupId, task.assigneeId);

    // Recompute parent rollups so parent predecessors have accurate start/end dates
    const { allComputed } = computeDisplayList(workingState, 'ALL');
    const computedMap = new Map(allComputed.map((c) => [c.id, c]));

    let minStart = snapToWorkingDay(workingState, task.startDate, task.groupId, task.assigneeId, 1);

    (task.dependencies || []).forEach((dep) => {
      const pred = computedMap.get(dep.predId);
      if (!pred) return;
      const pDates = getEffectiveDates(pred);
      const lag = Number(dep.lag || 0);
      let reqStart = minStart;

      if (dep.type === 'FS') {
        reqStart = addWorkingDays(workingState, pDates.end, 1 + lag, task.groupId, task.assigneeId);
      } else if (dep.type === 'SS') {
        reqStart = addWorkingDays(workingState, pDates.start, lag, task.groupId, task.assigneeId);
      } else if (dep.type === 'FF') {
        const reqEnd = addWorkingDays(workingState, pDates.end, lag, task.groupId, task.assigneeId);
        reqStart = task.isMilestone ? reqEnd : addWorkingDays(workingState, reqEnd, -(dur - 1), task.groupId, task.assigneeId);
      } else if (dep.type === 'SF') {
        const reqEnd = addWorkingDays(workingState, pDates.start, lag, task.groupId, task.assigneeId);
        reqStart = task.isMilestone ? reqEnd : addWorkingDays(workingState, reqEnd, -(dur - 1), task.groupId, task.assigneeId);
      }

      if (reqStart > minStart) minStart = reqStart;
    });

    const newEnd = task.isMilestone ? minStart : addWorkingDays(workingState, minStart, dur - 1, task.groupId, task.assigneeId);

    if (task.startDate !== minStart || task.endDate !== newEnd) {
      task.startDate = minStart;
      task.endDate = newEnd;
      movedCount++;
    }
  });

  return { nextTasks, movedCount, hasCycle: false };
}
