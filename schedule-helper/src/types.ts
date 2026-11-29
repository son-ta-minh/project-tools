export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export type ViewMode = 'day' | 'week';

export interface Dependency {
  predId: string;
  type: DependencyType;
  lag: number;
}

export interface Group {
  id: string;
  name: string;
  code: string;
  workDays: number[]; // 0 = Sun ... 6 = Sat
  holidays: string[]; // YYYY-MM-DD
}

export interface LeaveRange {
  id: string;
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  note: string;
}

export interface Assignee {
  id: string;
  name: string;
  groupId: string;
  color: string;
  leaves: LeaveRange[];
}

export interface ViewOptions {
  showWbsPane: boolean;
  showGanttPane: boolean;
  colWbs: boolean;
  colJiraId: boolean;
  colStoryPoints: boolean;
  colNotes: boolean;
  colAssignee: boolean;
  colLocation: boolean;
  colDueDate: boolean;
  colEstAct: boolean;
  ganttDependencies: boolean;
  ganttEstBars: boolean;
  ganttActBars: boolean;
  ganttCalendarShading: boolean;
  ganttProgress: boolean;
  ganttLabels: boolean;
  ganttTodayLine: boolean;
}

export interface ScheduleSettings {
  hoursPerPoint: number;
  hoursPerDay: number;
  viewOptions: ViewOptions;
}

export interface Task {
  id: string;
  jiraId: string;
  wbsOverride: string;
  parentId: string | null;
  title: string;
  details: string;
  isMilestone: boolean;
  storyPoints: number | null;
  assigneeId: string | null;
  groupId: string;
  startDate: string;      // Tool-managed via dependencies
  endDate: string;        // Tool-managed Due Date
  estStartDate: string;   // Manual only
  estEndDate: string;     // Manual only
  actStartDate: string;   // Manual only
  actEndDate: string;     // Manual only
  progress: number;       // 0..100
  collapsed: boolean;
  dependencies: Dependency[];
}

export interface ComputedTask extends Task {
  _isParent: boolean;
  _rollStart?: string;
  _rollEnd?: string;
  _rollSP: number | null;
  _autoWbs: string;
  _wbs: string;
  _level: number;
  _filterContext: boolean;
}

export interface ScheduleState {
  projectName: string;
  viewMode: ViewMode;
  settings: ScheduleSettings;
  groups: Group[];
  assignees: Assignee[];
  tasks: Task[];
}
