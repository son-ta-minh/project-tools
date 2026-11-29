import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Diamond,
  Download,
  Eye,
  Filter,
  Globe,
  Plus,
  RotateCcw,
  Settings,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import { GanttPane } from './components/GanttPane';
import { GroupsModal } from './components/GroupsModal';
import { PeopleModal } from './components/PeopleModal';
import { SettingsModal } from './components/SettingsModal';
import { TaskModal } from './components/TaskModal';
import { WbsPane } from './components/WbsPane';
import { createSampleState, DEFAULT_VIEW_OPTIONS, normalizeState } from './data/sampleProject';
import { Assignee, Group, ScheduleState, Task, ViewMode, ViewOptions } from './types';
import {
  autoScheduleTasks,
  canIndentTask,
  computeDisplayList,
  getChildren,
  isDescendant,
} from './utils/scheduleEngine';

const STORAGE_KEY = 'schedule_gantt_v4';

export default function App() {
  const [state, setState] = useState<ScheduleState>(() => {
    try {
      const savedV4 = localStorage.getItem(STORAGE_KEY);
      if (savedV4) return normalizeState(JSON.parse(savedV4));
      const savedV3 = localStorage.getItem('schedule_gantt_v3');
      if (savedV3) {
        const migrated = normalizeState(JSON.parse(savedV3));
        return {
          ...migrated,
          settings: {
            ...migrated.settings,
            viewOptions: { ...DEFAULT_VIEW_OPTIONS },
          },
        };
      }
    } catch {
      // fall through to sample state
    }
    return createSampleState();
  });

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [filterAssignee, setFilterAssignee] = useState<string>('ALL');
  const [leftWidth, setLeftWidth] = useState<number>(660);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  // Modals & Popovers
  type DropdownKind = 'new' | 'filter' | 'view' | 'settings';
  const [openMenu, setOpenMenu] = useState<DropdownKind | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; maxHeight: number; width: number }>({
    top: 52,
    left: 12,
    maxHeight: 520,
    width: 260,
  });
  const [groupsModalOpen, setGroupsModalOpen] = useState<boolean>(false);
  const [peopleModalOpen, setPeopleModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [taskModalState, setTaskModalState] = useState<{
    open: boolean;
    taskId: string | null;
    defaultParentId: string | null;
    forceMilestone: boolean;
  }>({ open: false, taskId: null, defaultParentId: null, forceMilestone: false });
  const [confirmSampleReset, setConfirmSampleReset] = useState<boolean>(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string>('');
  const toastTimerRef = useRef<number | null>(null);

  // Refs for scroll sync, file import, and outside-click close
  const leftBodyRef = useRef<HTMLDivElement | null>(null);
  const ganttScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const newBtnRef = useRef<HTMLButtonElement | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);
  const viewBtnRef = useRef<HTMLButtonElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2800);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const getMenuTrigger = (kind: DropdownKind): HTMLButtonElement | null => {
    if (kind === 'new') return newBtnRef.current;
    if (kind === 'filter') return filterBtnRef.current;
    if (kind === 'view') return viewBtnRef.current;
    return settingsBtnRef.current;
  };

  const getMenuWidth = (kind: DropdownKind): number => {
    if (kind === 'new') return 200;
    if (kind === 'filter') return 230;
    if (kind === 'settings') return 245;
    return 288;
  };

  const updateMenuPosition = (kind: DropdownKind) => {
    const btn = getMenuTrigger(kind);
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const desiredW = getMenuWidth(kind);
    const popoverWidth = Math.min(desiredW, window.innerWidth - 24);
    const preferredLeft = rect.left + popoverWidth <= window.innerWidth - 12 ? rect.left : rect.right - popoverWidth;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, preferredLeft));
    const top = rect.bottom + 6;
    const maxHeight = Math.max(180, window.innerHeight - top - 16);
    setMenuPos({ top, left: clampedLeft, maxHeight, width: popoverWidth });
  };

  const toggleMenu = (kind: DropdownKind) => {
    if (openMenu === kind) {
      setOpenMenu(null);
      setConfirmSampleReset(false);
    } else {
      updateMenuPosition(kind);
      setOpenMenu(kind);
      setConfirmSampleReset(false);
    }
  };

  useEffect(() => {
    if (!openMenu) return;
    updateMenuPosition(openMenu);
    const onDocClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setConfirmSampleReset(false);
      }
    };
    const onResize = () => updateMenuPosition(openMenu);
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('resize', onResize);
    };
  }, [openMenu]);

  const { allComputed, visible } = useMemo(
    () => computeDisplayList(state, filterAssignee),
    [state, filterAssignee],
  );

  // Keep filter valid if assignees change
  useEffect(() => {
    if (
      filterAssignee !== 'ALL' &&
      filterAssignee !== 'UNASSIGNED' &&
      !state.assignees.some((a) => a.id === filterAssignee)
    ) {
      setFilterAssignee('ALL');
    }
  }, [state.assignees, filterAssignee]);

  const syncScrollFromLeft = () => {
    if (syncingScrollRef.current || !leftBodyRef.current || !ganttScrollRef.current) return;
    syncingScrollRef.current = true;
    ganttScrollRef.current.scrollTop = leftBodyRef.current.scrollTop;
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const syncScrollFromGantt = () => {
    if (syncingScrollRef.current || !leftBodyRef.current || !ganttScrollRef.current) return;
    syncingScrollRef.current = true;
    leftBodyRef.current.scrollTop = ganttScrollRef.current.scrollTop;
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const startResizerDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startW = leftWidth;
    const onMove = (ev: MouseEvent) => {
      setLeftWidth(Math.max(340, Math.min(window.innerWidth * 0.8, startW + ev.clientX - startX)));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Actions
  const handleAutoSchedule = () => {
    const { nextTasks, movedCount, hasCycle } = autoScheduleTasks(state);
    if (hasCycle) {
      showToast('Circular dependency detected. Remove the cycle before auto-scheduling.');
      return;
    }
    setState((prev) => ({ ...prev, tasks: nextTasks }));
    showToast(movedCount ? `Auto-scheduled ${movedCount} task(s). Est & Actual preserved.` : 'Schedule is already up to date.');
  };

  const handleToggleCollapse = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, collapsed: !t.collapsed } : t)),
    }));
  };

  const handleExpandAll = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => ({ ...t, collapsed: false })),
    }));
    showToast('Expanded all WBS levels');
  };

  const handleCollapseAll = () => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => ({
        ...t,
        collapsed: getChildren(prev.tasks, t.id).length > 0,
      })),
    }));
    showToast('Collapsed all WBS groups');
  };

  const handleIndent = (taskId: string) => {
    if (!canIndentTask(state.tasks, taskId)) {
      showToast('Cannot indent: maximum 5 WBS levels allowed.');
      return;
    }
    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === taskId);
      if (!task) return prev;
      const siblings = getChildren(prev.tasks, task.parentId);
      const idx = siblings.findIndex((s) => s.id === taskId);
      if (idx <= 0) return prev;
      const prevSiblingId = siblings[idx - 1].id;
      return {
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id === taskId) return { ...t, parentId: prevSiblingId };
          if (t.id === prevSiblingId) return { ...t, collapsed: false };
          return t;
        }),
      };
    });
  };

  const handleOutdent = (taskId: string) => {
    setState((prev) => {
      const task = prev.tasks.find((t) => t.id === taskId);
      if (!task || !task.parentId) return prev;
      const parent = prev.tasks.find((t) => t.id === task.parentId);
      const newParentId = parent ? parent.parentId : null;
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, parentId: newParentId } : t)),
      };
    });
  };

  const handleSaveTask = (taskId: string | null, payload: Omit<Task, 'id' | 'collapsed'>) => {
    const safePayload: Omit<Task, 'id' | 'collapsed'> = {
      ...payload,
      parentId: payload.isMilestone ? null : payload.parentId,
    };
    if (taskId) {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...safePayload } : t)),
      }));
      showToast('Task updated');
    } else {
      const newId = `t_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const newTask: Task = { id: newId, collapsed: false, ...safePayload };
      setState((prev) => {
        const nextTasks = [...prev.tasks];
        if (newTask.parentId) {
          let insertIdx = nextTasks.findIndex((t) => t.id === newTask.parentId) + 1;
          while (insertIdx < nextTasks.length && isDescendant(nextTasks, nextTasks[insertIdx].id, newTask.parentId)) {
            insertIdx++;
          }
          nextTasks.splice(insertIdx, 0, newTask);
          return {
            ...prev,
            tasks: nextTasks.map((t) => (t.id === newTask.parentId ? { ...t, collapsed: false } : t)),
          };
        }
        nextTasks.push(newTask);
        return { ...prev, tasks: nextTasks };
      });
      setSelectedTaskId(newId);
      showToast(safePayload.isMilestone ? 'Milestone added' : 'Task added');
    }
    setTaskModalState({ open: false, taskId: null, defaultParentId: null, forceMilestone: false });
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => {
      const toDelete = new Set<string>([taskId]);
      prev.tasks.forEach((t) => {
        if (isDescendant(prev.tasks, t.id, taskId)) toDelete.add(t.id);
      });
      const remaining = prev.tasks
        .filter((t) => !toDelete.has(t.id))
        .map((t) => ({
          ...t,
          dependencies: (t.dependencies || []).filter((d) => !toDelete.has(d.predId)),
        }));
      showToast(`Deleted ${toDelete.size} task(s)`);
      return { ...prev, tasks: remaining };
    });
    setTaskModalState({ open: false, taskId: null, defaultParentId: null, forceMilestone: false });
  };

  const handleShiftTaskDates = (taskId: string, newStartDate: string, newEndDate: string, commit: boolean) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, startDate: newStartDate, endDate: newEndDate } : t)),
    }));
    if (commit) {
      const t = state.tasks.find((x) => x.id === taskId);
      showToast(`Moved ${t?.jiraId || t?.title || 'task'} due date to ${newEndDate}`);
    }
  };

  const toggleViewOption = (key: keyof ViewOptions) => {
    setState((prev) => {
      const cur = prev.settings.viewOptions;
      const nextVal = !cur[key];
      if (!nextVal && key === 'showWbsPane' && !cur.showGanttPane) {
        showToast('At least one panel (WBS or Gantt) must remain visible.');
        return prev;
      }
      if (!nextVal && key === 'showGanttPane' && !cur.showWbsPane) {
        showToast('At least one panel (WBS or Gantt) must remain visible.');
        return prev;
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          viewOptions: { ...cur, [key]: nextVal },
        },
      };
    });
  };

  const handleUpdateGroups = (nextGroups: Group[]) => {
    setState((prev) => ({ ...prev, groups: nextGroups }));
  };

  const handleDeleteGroup = (groupId: string) => {
    setState((prev) => {
      if (prev.groups.length <= 1) return prev;
      const fallback = prev.groups.find((g) => g.id !== groupId)!.id;
      return {
        ...prev,
        groups: prev.groups.filter((g) => g.id !== groupId),
        assignees: prev.assignees.map((a) => (a.groupId === groupId ? { ...a, groupId: fallback } : a)),
        tasks: prev.tasks.map((t) => (t.groupId === groupId ? { ...t, groupId: fallback } : t)),
      };
    });
  };

  const handleUpdateAssignees = (nextAssignees: Assignee[]) => {
    setState((prev) => ({ ...prev, assignees: nextAssignees }));
  };

  const handleDeleteAssignee = (assigneeId: string) => {
    setState((prev) => ({
      ...prev,
      assignees: prev.assignees.filter((a) => a.id !== assigneeId),
      tasks: prev.tasks.map((t) => (t.assigneeId === assigneeId ? { ...t, assigneeId: null } : t)),
    }));
  };

  const handleSaveSettings = (hoursPerPoint: number, hoursPerDay: number) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        hoursPerPoint,
        hoursPerDay,
      },
    }));
    showToast(`Updated settings: 1 pt = ${hoursPerPoint}h`);
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(state.projectName || 'schedule').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported schedule & settings to JSON');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || ''));
        if (!Array.isArray(parsed.tasks) || !Array.isArray(parsed.groups)) {
          throw new Error('Invalid schedule JSON structure.');
        }
        const normalized = normalizeState(parsed);
        setState(normalized);
        setFilterAssignee('ALL');
        showToast(`Imported ${normalized.tasks.length} tasks (1 pt = ${normalized.settings.hoursPerPoint}h)`);
      } catch (err) {
        showToast(`Import failed: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const vo = state.settings.viewOptions;
  const maxDepth = visible.reduce((m, t) => Math.max(m, t._level), 1);
  const totalSP = useMemo(() => {
    const roots = allComputed.filter((t) => !t.parentId);
    return Math.round(roots.reduce((sum, r) => sum + (r._rollSP || 0), 0) * 100) / 100;
  }, [allComputed]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900">
      {/* Top Workspace Header & Grouped Dropdown Controls */}
      <header
        ref={menuContainerRef}
        className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <CalendarClock className="h-4 w-4 shrink-0 text-blue-600" />
            <input
              type="text"
              value={state.projectName}
              onChange={(e) => setState((prev) => ({ ...prev, projectName: e.target.value }))}
              aria-label="Project name"
              className="w-48 rounded-md border border-transparent px-2 py-1 text-sm font-bold text-slate-900 hover:border-slate-200 hover:bg-slate-50 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <span className="h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* New Dropdown */}
          <button
            ref={newBtnRef}
            type="button"
            onClick={() => toggleMenu('new')}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> New <ChevronDown className="h-3.5 w-3.5 opacity-85" />
          </button>

          <button
            type="button"
            onClick={handleAutoSchedule}
            title="Recalculate StartDate & Due Date from FS/SS/FF/SF dependencies & group calendars (Est & Actual preserved)"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Zap className="h-3.5 w-3.5 text-amber-600" /> Auto-Schedule
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scale Switcher: Day vs Week No. */}
          <div className="inline-flex shrink-0 overflow-hidden rounded-md border border-slate-300 bg-white">
            {(['day', 'week'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setState((prev) => ({ ...prev, viewMode: mode }))}
                className={`whitespace-nowrap px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  state.viewMode === mode
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50'
                } ${mode === 'week' ? 'border-l border-slate-300' : ''}`}
              >
                {mode === 'day' ? 'Day' : 'Week No.'}
              </button>
            ))}
          </div>

          {/* Filter Dropdown */}
          <button
            ref={filterBtnRef}
            type="button"
            onClick={() => toggleMenu('filter')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              openMenu === 'filter' || filterAssignee !== 'ALL'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            {filterAssignee === 'ALL'
              ? 'Filter'
              : filterAssignee === 'UNASSIGNED'
                ? 'Filter: Unassigned'
                : `Filter: ${state.assignees.find((a) => a.id === filterAssignee)?.name || 'Assignee'}`}
            <ChevronDown className="h-3.5 w-3.5 opacity-70" />
          </button>

          {/* View Dropdown */}
          <button
            ref={viewBtnRef}
            type="button"
            onClick={() => toggleMenu('view')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              openMenu === 'view'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> View <ChevronDown className="h-3.5 w-3.5 opacity-70" />
          </button>

          {/* Settings Dropdown */}
          <button
            ref={settingsBtnRef}
            type="button"
            onClick={() => toggleMenu('settings')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              openMenu === 'settings'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="h-3.5 w-3.5" /> Settings <ChevronDown className="h-3.5 w-3.5 opacity-70" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        {/* Viewport-Clamped Dropdown Menus */}
        {openMenu === 'new' && (
          <div
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              maxHeight: `${menuPos.maxHeight}px`,
              width: `${menuPos.width}px`,
            }}
            className="fixed z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setTaskModalState({ open: true, taskId: null, defaultParentId: null, forceMilestone: false });
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5 text-blue-600" /> New Task
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setTaskModalState({ open: true, taskId: null, defaultParentId: null, forceMilestone: true });
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Diamond className="h-3.5 w-3.5 text-purple-600" /> New Milestone
            </button>
          </div>
        )}

        {openMenu === 'filter' && (
          <div
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              maxHeight: `${menuPos.maxHeight}px`,
              width: `${menuPos.width}px`,
            }}
            className="fixed z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Filter by Assignee
            </div>
            <button
              type="button"
              onClick={() => {
                setFilterAssignee('ALL');
                setOpenMenu(null);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                filterAssignee === 'ALL' ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>All Assignees</span>
              {filterAssignee === 'ALL' && <Check className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterAssignee('UNASSIGNED');
                setOpenMenu(null);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                filterAssignee === 'UNASSIGNED'
                  ? 'bg-blue-50 font-semibold text-blue-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>Unassigned</span>
              {filterAssignee === 'UNASSIGNED' && <Check className="h-3.5 w-3.5" />}
            </button>
            {state.assignees.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setFilterAssignee(a.id);
                  setOpenMenu(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                  filterAssignee === a.id
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: a.color }} />
                  <span className="truncate">{a.name}</span>
                </span>
                {filterAssignee === a.id && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'view' && (
          <div
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              maxHeight: `${menuPos.maxHeight}px`,
              width: `${menuPos.width}px`,
            }}
            className="fixed z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl"
          >
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 border-b border-slate-100 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  WBS Tree
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleExpandAll();
                      setOpenMenu(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5" /> Expand All
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleCollapseAll();
                      setOpenMenu(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <ChevronsDownUp className="h-3.5 w-3.5" /> Collapse All
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 border-b border-slate-100 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Panels
                </div>
                {(
                  [
                    ['showWbsPane', 'Show WBS Table Panel'],
                    ['showGanttPane', 'Show Gantt Chart Panel'],
                  ] as [keyof ViewOptions, string][]
                ).map(([k, label]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={vo[k]}
                      onChange={() => toggleViewOption(k)}
                      className="accent-blue-600"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div>
                <div className="mb-1.5 border-b border-slate-100 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  WBS Columns
                </div>
                {(
                  [
                    ['colWbs', 'WBS Code'],
                    ['colJiraId', 'Task ID in Title ([ID])'],
                    ['colStoryPoints', 'Story Points (SP)'],
                    ['colNotes', 'Details Note Indicator'],
                    ['colAssignee', 'Assignee'],
                    ['colLocation', 'Location Code'],
                    ['colDueDate', 'Due Date'],
                    ['colEstAct', 'Est / Actual Sub-dates'],
                  ] as [keyof ViewOptions, string][]
                ).map(([k, label]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={vo[k]}
                      onChange={() => toggleViewOption(k)}
                      className="accent-blue-600"
                    />
                    {label}
                  </label>
                ))}
              </div>

              <div>
                <div className="mb-1.5 border-b border-slate-100 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Gantt Chart Layers
                </div>
                {(
                  [
                    ['ganttDependencies', 'Dependency Arrows (FS/SS/FF/SF)'],
                    ['ganttEstBars', 'Est Baseline Bars (Manual)'],
                    ['ganttActBars', 'Actual Execution Bars (Manual)'],
                    ['ganttCalendarShading', 'Non-Working / Holiday / Leave Shading'],
                    ['ganttProgress', 'Progress Fill'],
                    ['ganttLabels', 'Bar Labels'],
                    ['ganttTodayLine', 'Today Line'],
                  ] as [keyof ViewOptions, string][]
                ).map(([k, label]) => (
                  <label key={k} className="flex cursor-pointer items-center gap-2 py-1 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={vo[k]}
                      onChange={() => toggleViewOption(k)}
                      className="accent-blue-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {openMenu === 'settings' && (
          <div
            style={{
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              maxHeight: `${menuPos.maxHeight}px`,
              width: `${menuPos.width}px`,
            }}
            className="fixed z-50 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setGroupsModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Globe className="h-3.5 w-3.5 text-slate-600" /> Groups &amp; Working Days
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setPeopleModalOpen(true);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Users className="h-3.5 w-3.5 text-slate-600" /> People &amp; Personal Leave
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setSettingsModalOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2">
                <Settings className="h-3.5 w-3.5 text-slate-600" /> Story Point Settings
              </span>
              <span className="font-mono text-[11px] text-slate-500">1pt={state.settings.hoursPerPoint}h</span>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                handleExportJSON();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                fileInputRef.current?.click();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Upload className="h-3.5 w-3.5 text-slate-600" /> Import JSON
            </button>

            <div className="my-1 border-t border-slate-100" />

            {confirmSampleReset ? (
              <div className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2">
                <span className="text-xs font-medium text-amber-900">Restore sample?</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setState(createSampleState());
                      setFilterAssignee('ALL');
                      setConfirmSampleReset(false);
                      setOpenMenu(null);
                      showToast('Sample schedule restored');
                    }}
                    className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-amber-700"
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSampleReset(false)}
                    className="rounded px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                  >
                    No
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSampleReset(true)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-600" /> Restore Sample Data
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Split Workspace */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {vo.showWbsPane && (
          <WbsPane
            state={state}
            visibleTasks={visible}
            selectedTaskId={selectedTaskId}
            widthPx={leftWidth}
            fullWidth={!vo.showGanttPane}
            scrollRef={leftBodyRef}
            onScroll={syncScrollFromLeft}
            onSelectTask={setSelectedTaskId}
            onToggleCollapse={handleToggleCollapse}
            onOpenTaskModal={(taskId, defaultParentId, forceMilestone) =>
              setTaskModalState({ open: true, taskId, defaultParentId, forceMilestone })
            }
            onIndent={handleIndent}
            onOutdent={handleOutdent}
          />
        )}

        {vo.showWbsPane && vo.showGanttPane && (
          <div
            onMouseDown={startResizerDrag}
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize WBS and Gantt panels"
            className={`z-20 -ml-[3px] w-[5px] cursor-col-resize transition-colors ${
              isResizing ? 'bg-blue-600/60' : 'bg-transparent hover:bg-blue-500/40'
            }`}
          />
        )}

        {vo.showGanttPane && (
          <GanttPane
            state={state}
            visibleTasks={visible}
            selectedTaskId={selectedTaskId}
            scrollRef={ganttScrollRef}
            onScroll={syncScrollFromGantt}
            onSelectTask={setSelectedTaskId}
            onOpenTaskModal={(taskId) =>
              setTaskModalState({ open: true, taskId, defaultParentId: null, forceMilestone: false })
            }
            onShiftTaskDates={handleShiftTaskDates}
          />
        )}
      </main>

      {/* Legend & Summary Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-1.5 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-sm bg-slate-700" /> Summary
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-sm bg-blue-600" /> Scheduled
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-3.5 rounded-sm border border-slate-600 bg-slate-400" /> Est (Manual)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-3.5 rounded-sm bg-emerald-500" /> Actual (On/Early)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-3.5 rounded-sm bg-red-500" /> Actual (&gt; Est)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rotate-45 bg-purple-600" /> Milestone
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="gantt-leave-pattern inline-block h-2.5 w-3 border-b-2 border-red-500" /> Leave
          </span>
        </div>
        <div className="font-mono tabular-nums text-slate-500">
          {state.tasks.length} tasks ({visible.length} shown{filterAssignee !== 'ALL' ? ' · Filtered' : ''}) · Depth {maxDepth}/5 · Total {totalSP} SP ({Math.round(totalSP * state.settings.hoursPerPoint * 100) / 100}h)
        </div>
      </footer>

      {/* Modals */}
      <TaskModal
        open={taskModalState.open}
        state={state}
        allComputed={allComputed}
        editingTaskId={taskModalState.taskId}
        defaultParentId={taskModalState.defaultParentId}
        forceMilestone={taskModalState.forceMilestone}
        onClose={() => setTaskModalState({ open: false, taskId: null, defaultParentId: null, forceMilestone: false })}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
      />

      <GroupsModal
        open={groupsModalOpen}
        groups={state.groups}
        onClose={() => setGroupsModalOpen(false)}
        onUpdateGroups={handleUpdateGroups}
        onDeleteGroup={handleDeleteGroup}
      />

      <PeopleModal
        open={peopleModalOpen}
        assignees={state.assignees}
        groups={state.groups}
        onClose={() => setPeopleModalOpen(false)}
        onUpdateAssignees={handleUpdateAssignees}
        onDeleteAssignee={handleDeleteAssignee}
      />

      <SettingsModal
        open={settingsModalOpen}
        settings={state.settings}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveSettings}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-10 right-5 z-50 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
