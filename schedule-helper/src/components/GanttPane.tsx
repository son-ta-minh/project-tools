import React from 'react';
import { ComputedTask, ScheduleState } from '../types';
import {
  DAY_NAMES,
  MONTH_NAMES,
  addCalendarDays,
  diffCalendarDays,
  getAssignee,
  getConstraintInfo,
  getDayStatus,
  getEffectiveDates,
  getISOWeek,
  parseUTC,
  todayUTC,
} from '../utils/scheduleEngine';

interface GanttPaneProps {
  state: ScheduleState;
  visibleTasks: ComputedTask[];
  selectedTaskId: string | null;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  onSelectTask: (id: string) => void;
  onOpenTaskModal: (taskId: string) => void;
  onShiftTaskDates: (taskId: string, newStartDate: string, newEndDate: string, commit: boolean) => void;
}

const ROW_H = 30;

export const GanttPane: React.FC<GanttPaneProps> = ({
  state,
  visibleTasks,
  selectedTaskId,
  scrollRef,
  onScroll,
  onSelectTask,
  onOpenTaskModal,
  onShiftTaskDates,
}) => {
  const vo = state.settings.viewOptions;
  const today = todayUTC();

  // Timeline bounds across Scheduled, Est, and Actual dates
  let minD = today;
  let maxD = today;
  state.tasks.forEach((t) => {
    const eff = getEffectiveDates(t);
    [eff.start, t.estStartDate, t.actStartDate].forEach((dt) => {
      if (dt && dt < minD) minD = dt;
    });
    [eff.end, t.estEndDate, t.actEndDate].forEach((dt) => {
      if (dt && dt > maxD) maxD = dt;
    });
  });

  minD = addCalendarDays(minD, -5);
  maxD = addCalendarDays(maxD, 24);

  if (state.viewMode === 'week') {
    const dow = parseUTC(minD).getUTCDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    minD = addCalendarDays(minD, diffToMon);
  }

  const totalDays = diffCalendarDays(minD, maxD) + 1;
  const pxPerDay = state.viewMode === 'day' ? 22 : 8;
  const totalWidth = Math.max(760, totalDays * pxPerDay);
  const totalHeight = Math.max(visibleTasks.length * ROW_H, 260);

  // Month header segments
  const monthSlices: { left: number; width: number; label: string }[] = [];
  let cur = minD;
  while (cur <= maxD) {
    const d = parseUTC(cur);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const nextMonthFirst = `${m === 11 ? y + 1 : y}-${String(m === 11 ? 1 : m + 2).padStart(2, '0')}-01`;
    const endSlice = nextMonthFirst <= maxD ? addCalendarDays(nextMonthFirst, -1) : maxD;
    const startIdx = diffCalendarDays(minD, cur);
    const spanDays = diffCalendarDays(cur, endSlice) + 1;
    monthSlices.push({
      left: startIdx * pxPerDay,
      width: spanDays * pxPerDay,
      label: `${MONTH_NAMES[m]} ${y}`,
    });
    cur = nextMonthFirst;
  }

  // Bottom header cells (Day or ISO Week Number)
  const dayCells: { left: number; width: number; dayNum: string; dayChar: string; isWeekend: boolean; isToday: boolean; isWeekStart: boolean }[] = [];
  const weekCells: { left: number; width: number; label: string; subLabel: string; containsToday: boolean; title: string }[] = [];

  if (state.viewMode === 'day') {
    for (let i = 0; i < totalDays; i++) {
      const dStr = addCalendarDays(minD, i);
      const dObj = parseUTC(dStr);
      const dow = dObj.getUTCDay();
      dayCells.push({
        left: i * pxPerDay,
        width: pxPerDay,
        dayNum: String(dObj.getUTCDate()).padStart(2, '0'),
        dayChar: DAY_NAMES[dow][0],
        isWeekend: dow === 0 || dow === 6,
        isToday: dStr === today,
        isWeekStart: dow === 0,
      });
    }
  } else {
    for (let i = 0; i < totalDays; i += 7) {
      const weekStart = addCalendarDays(minD, i);
      const weekEnd = addCalendarDays(weekStart, 6);
      const iso = getISOWeek(weekStart);
      const span = Math.min(7, totalDays - i);
      weekCells.push({
        left: i * pxPerDay,
        width: span * pxPerDay,
        label: `W${String(iso.week).padStart(2, '0')}`,
        subLabel: weekStart.slice(5),
        containsToday: today >= weekStart && today <= weekEnd,
        title: `${weekStart} to ${weekEnd}`,
      });
    }
  }

  // Precompute bar bounding boxes for SVG Dependency arrows
  const computedMap = new Map(visibleTasks.map((t) => [t.id, t]));
  const barBoxMap = new Map<string, { left: number; right: number; y: number }>();

  visibleTasks.forEach((task, idx) => {
    const dates = getEffectiveDates(task);
    const startOffset = diffCalendarDays(minD, dates.start);
    const endOffset = diffCalendarDays(minD, dates.end);
    const leftPx = startOffset * pxPerDay;
    const widthPx = Math.max(pxPerDay, (endOffset - startOffset + 1) * pxPerDay);

    if (task._isParent) {
      barBoxMap.set(task.id, { left: leftPx, right: leftPx + widthPx, y: idx * ROW_H + 13 });
    } else if (task.isMilestone) {
      const centerX = leftPx + pxPerDay / 2;
      barBoxMap.set(task.id, { left: centerX - 8, right: centerX + 8, y: idx * ROW_H + 14 });
    } else {
      barBoxMap.set(task.id, { left: leftPx, right: leftPx + widthPx, y: idx * ROW_H + 14 });
    }
  });

  const startBarDrag = (e: React.MouseEvent, task: ComputedTask) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const startX = e.clientX;
    const origStart = task.startDate;
    const origEnd = task.endDate;
    let movedDays = 0;

    const onMove = (ev: MouseEvent) => {
      const deltaDays = Math.round((ev.clientX - startX) / pxPerDay);
      if (deltaDays !== movedDays) {
        movedDays = deltaDays;
        const nextStart = addCalendarDays(origStart, deltaDays);
        const nextEnd = task.isMilestone ? nextStart : addCalendarDays(origEnd, deltaDays);
        onShiftTaskDates(task.id, nextStart, nextEnd, false);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (movedDays !== 0) {
        const nextStart = addCalendarDays(origStart, movedDays);
        const nextEnd = task.isMilestone ? nextStart : addCalendarDays(origEnd, movedDays);
        onShiftTaskDates(task.id, nextStart, nextEnd, true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-white">
      <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 overflow-auto">
        <div className="relative min-h-full" style={{ width: `${totalWidth}px` }}>
          {/* Sticky Timeline Header */}
          <div className="sticky top-0 z-20 flex h-11 flex-col border-b border-slate-300 bg-slate-100">
            <div className="relative h-[20px] border-b border-slate-200">
              {monthSlices.map((m, idx) => (
                <div
                  key={idx}
                  style={{ left: `${m.left}px`, width: `${m.width}px` }}
                  className="absolute top-0 flex h-full items-center truncate border-r border-slate-300 pl-2 text-[10.5px] font-semibold text-slate-800"
                >
                  {m.label}
                </div>
              ))}
            </div>
            <div className="relative h-[24px]">
              {state.viewMode === 'day'
                ? dayCells.map((dc, idx) => (
                    <div
                      key={idx}
                      style={{ left: `${dc.left}px`, width: `${dc.width}px` }}
                      className={`absolute top-0 flex h-full select-none flex-col items-center justify-center border-r border-slate-200 font-mono leading-none ${
                        dc.isToday
                          ? 'bg-blue-100 font-bold text-blue-700'
                          : dc.isWeekend
                            ? 'bg-slate-200/50 text-slate-500'
                            : 'text-slate-600'
                      }`}
                    >
                      <span className="text-[9.5px]">{dc.dayNum}</span>
                      <span className="text-[7.5px] opacity-70">{dc.dayChar}</span>
                    </div>
                  ))
                : weekCells.map((wc, idx) => (
                    <div
                      key={idx}
                      title={wc.title}
                      style={{ left: `${wc.left}px`, width: `${wc.width}px` }}
                      className={`absolute top-0 flex h-full select-none flex-col items-center justify-center border-r border-slate-200 font-mono leading-none ${
                        wc.containsToday ? 'bg-blue-100 font-bold text-blue-700' : 'text-slate-600'
                      }`}
                    >
                      <span className="text-[9.5px] font-semibold">{wc.label}</span>
                      <span className="text-[7.5px] opacity-70">{wc.subLabel}</span>
                    </div>
                  ))}
            </div>
          </div>

          {/* Gantt Rows + Grid + Bars + SVG Dependencies */}
          <div className="relative" style={{ height: `${totalHeight}px` }}>
            {/* Grid Columns Background */}
            <div className="pointer-events-none absolute inset-0">
              {state.viewMode === 'day'
                ? dayCells.map((dc, idx) => (
                    <div
                      key={idx}
                      style={{ left: `${dc.left}px`, width: `${dc.width}px` }}
                      className={`absolute bottom-0 top-0 border-r ${
                        dc.isWeekStart ? 'border-slate-200' : 'border-slate-100'
                      } ${dc.isWeekend ? 'bg-slate-50/80' : ''}`}
                    />
                  ))
                : weekCells.map((wc, idx) => (
                    <div
                      key={idx}
                      style={{ left: `${wc.left}px`, width: `${wc.width}px` }}
                      className="absolute bottom-0 top-0 border-r border-slate-200"
                    />
                  ))}
            </div>

            {/* Today Vertical Marker */}
            {vo.ganttTodayLine && today >= minD && today <= maxD && (
              <div
                className="pointer-events-none absolute bottom-0 top-0 z-10 w-0.5 bg-red-500/75"
                style={{ left: `${diffCalendarDays(minD, today) * pxPerDay + pxPerDay / 2}px` }}
              />
            )}

            {/* Milestone Vertical Lines */}
            {visibleTasks
              .filter((t) => t.isMilestone && t.startDate >= minD && t.startDate <= maxD)
              .map((ms) => (
                <div
                  key={`ms-line-${ms.id}`}
                  title={`Milestone: ${ms.jiraId ? `[${ms.jiraId}] ` : ''}${ms.title} (${ms.startDate})`}
                  className="pointer-events-none absolute bottom-0 top-0 z-[2] w-0.5 bg-purple-500/60"
                  style={{ left: `${diffCalendarDays(minD, ms.startDate) * pxPerDay + pxPerDay / 2}px` }}
                />
              ))}

            {/* Task Rows */}
            {visibleTasks.map((task) => {
              const dates = getEffectiveDates(task);
              const startOffset = diffCalendarDays(minD, dates.start);
              const endOffset = diffCalendarDays(minD, dates.end);
              const leftPx = startOffset * pxPerDay;
              const widthPx = Math.max(pxPerDay, (endOffset - startOffset + 1) * pxPerDay);

              const hasConflict = (task.dependencies || []).some((dep) => {
                const pred = computedMap.get(dep.predId);
                return pred ? getConstraintInfo(state, pred, task, dep).violated : false;
              });

              const assignee = getAssignee(state, task.assigneeId);
              const barColor = assignee?.color || '#2563eb';

              // Calendar off-day / holiday / leave shading
              const offBlocks: { left: number; status: 'non-work' | 'holiday' | 'leave'; dateStr: string }[] = [];
              if (vo.ganttCalendarShading && !task._isParent) {
                for (let d = 0; d < totalDays; d++) {
                  const dStr = addCalendarDays(minD, d);
                  const status = getDayStatus(state, dStr, task.groupId, task.assigneeId);
                  if (status !== 'work') {
                    offBlocks.push({ left: d * pxPerDay, status, dateStr: dStr });
                  }
                }
              }

              // Est & Actual bar geometry
              const showEst = vo.ganttEstBars && task.estStartDate && task.estEndDate && task.estEndDate >= task.estStartDate;
              const estLeft = showEst ? diffCalendarDays(minD, task.estStartDate) * pxPerDay : 0;
              const estWidth = showEst
                ? Math.max(pxPerDay, (diffCalendarDays(task.estStartDate, task.estEndDate) + 1) * pxPerDay)
                : 0;

              const showAct = vo.ganttActBars && Boolean(task.actStartDate);
              const actEnd = task.actEndDate && task.actEndDate >= task.actStartDate ? task.actEndDate : task.actStartDate;
              const actLeft = showAct ? diffCalendarDays(minD, task.actStartDate) * pxPerDay : 0;
              const actWidth = showAct
                ? task.actEndDate
                  ? Math.max(pxPerDay, (diffCalendarDays(task.actStartDate, actEnd) + 1) * pxPerDay)
                  : Math.max(8, pxPerDay * 0.5)
                : 0;
              const isActLate = Boolean(
                task.estEndDate && (task.actEndDate ? task.actEndDate > task.estEndDate : today > task.estEndDate),
              );

              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className={`relative h-[30px] border-b border-slate-200 ${
                    selectedTaskId === task.id ? 'bg-blue-50/40' : ''
                  } ${task._filterContext ? 'opacity-55' : ''}`}
                >
                  {/* Calendar Shading */}
                  {offBlocks.map((blk, i) => (
                    <div
                      key={i}
                      style={{ left: `${blk.left}px`, width: `${pxPerDay}px` }}
                      title={
                        blk.status === 'leave'
                          ? `Assignee Leave (${blk.dateStr})`
                          : blk.status === 'holiday'
                            ? `Group Holiday (${blk.dateStr})`
                            : `Non-Working Day (${blk.dateStr})`
                      }
                      className={`pointer-events-none absolute bottom-0.5 top-0.5 z-[1] ${
                        blk.status === 'leave'
                          ? 'gantt-leave-pattern border-b-2 border-red-500/60'
                          : blk.status === 'holiday'
                            ? 'border-x border-dashed border-amber-500 bg-amber-500/15'
                            : 'gantt-nonwork-pattern'
                      }`}
                    />
                  ))}

                  {/* Parent Summary Bracket, Milestone Diamond, or Task Bar */}
                  {(() => {
                    const labelText = `${vo.colJiraId && task.jiraId ? `[${task.jiraId}] ` : ''}${task.title}`;

                    if (task._isParent) {
                      return (
                        <>
                          {vo.ganttLabels && (
                            <div
                              style={{ left: `${leftPx + 6}px` }}
                              className="pointer-events-none absolute top-[8px] z-[2] whitespace-nowrap bg-white/85 text-[11px] font-semibold leading-[12px] text-slate-900"
                            >
                              {labelText}
                            </div>
                          )}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskModal(task.id);
                            }}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            title={`${task.jiraId ? `[${task.jiraId}] ` : ''}${task.title} (${dates.start} -> Due ${dates.end})`}
                            className="absolute top-[5px] z-[3] h-[18px] cursor-pointer rounded-t-[3px] bg-slate-800 shadow-sm"
                          >
                            <div className="relative h-full w-full overflow-hidden">
                              {vo.ganttLabels && (
                                <span className="pointer-events-none absolute left-[6px] top-[3px] whitespace-nowrap text-[11px] font-semibold leading-[12px] text-white">
                                  {labelText}
                                </span>
                              )}
                            </div>
                            <span className="pointer-events-none absolute left-0 top-full border-r-[5px] border-t-[5px] border-r-transparent border-t-slate-800" />
                            <span className="pointer-events-none absolute right-0 top-full border-l-[5px] border-t-[5px] border-l-transparent border-t-slate-800" />
                          </div>
                        </>
                      );
                    }

                    if (task.isMilestone) {
                      const centerX = leftPx + pxPerDay / 2;
                      return (
                        <>
                          <div
                            onMouseDown={(e) => startBarDrag(e, task)}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              onOpenTaskModal(task.id);
                            }}
                            style={{ left: `${centerX}px` }}
                            title={`${task.jiraId ? `[${task.jiraId}] ` : ''}${task.title} (${dates.start})`}
                            className={`absolute top-[8px] z-[4] -ml-[6.5px] h-[13px] w-[13px] rotate-45 cursor-grab rounded-[2px] border-2 border-white bg-purple-600 shadow active:cursor-grabbing ${
                              hasConflict ? 'ring-2 ring-red-500' : ''
                            }`}
                          />
                          {vo.ganttLabels && (
                            <div
                              style={{ left: `${centerX + 11}px` }}
                              className="pointer-events-none absolute top-[8px] z-[4] whitespace-nowrap rounded-sm bg-white/85 px-1 text-[11px] font-semibold leading-[12px] text-purple-800"
                            >
                              {labelText}
                            </div>
                          )}
                        </>
                      );
                    }

                    return (
                      <>
                        {vo.ganttLabels && (
                          <div
                            style={{ left: `${leftPx + 6}px` }}
                            className="pointer-events-none absolute top-[8px] z-[2] whitespace-nowrap bg-white/85 text-[11px] font-semibold leading-[12px] text-slate-800"
                          >
                            {labelText}
                          </div>
                        )}
                        <div
                          onMouseDown={(e) => startBarDrag(e, task)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onOpenTaskModal(task.id);
                          }}
                          style={{ left: `${leftPx}px`, width: `${widthPx}px`, backgroundColor: barColor }}
                          title={`${task.jiraId ? `[${task.jiraId}] ` : ''}${task.title}\nScheduled: ${dates.start} -> ${dates.end} (${task.progress || 0}%)${
                            task.estStartDate || task.estEndDate ? `\nEst: ${task.estStartDate || '-'} -> ${task.estEndDate || '-'}` : ''
                          }${
                            task.actStartDate || task.actEndDate ? `\nActual: ${task.actStartDate || '-'} -> ${task.actEndDate || '-'}` : ''
                          }${hasConflict ? '\nDependency constraint violated!' : ''}`}
                          className={`absolute top-[5px] z-[3] h-[18px] cursor-grab select-none overflow-hidden rounded-[3px] shadow-sm active:cursor-grabbing ${
                            hasConflict ? 'ring-2 ring-red-500 ring-offset-1' : ''
                          }`}
                        >
                          {vo.ganttProgress && (
                            <div
                              className="pointer-events-none absolute bottom-0 left-0 top-0 bg-black/20"
                              style={{ width: `${task.progress || 0}%` }}
                            />
                          )}
                          {vo.ganttLabels && (
                            <span className="pointer-events-none absolute left-[6px] top-[3px] z-[1] whitespace-nowrap text-[11px] font-semibold leading-[12px] text-white">
                              {labelText}
                            </span>
                          )}
                        </div>
                      </>
                    );
                  })()}

                  {/* Est Baseline Bar */}
                  {showEst && (
                    <div
                      style={{ left: `${estLeft}px`, width: `${estWidth}px` }}
                      title={`Est (Manual): ${task.estStartDate} -> ${task.estEndDate}`}
                      className="pointer-events-none absolute top-[23px] z-[2] h-[3px] rounded-sm border border-slate-600 bg-slate-400"
                    />
                  )}

                  {/* Actual Execution Bar */}
                  {showAct && (
                    <div
                      style={{ left: `${actLeft}px`, width: `${actWidth}px` }}
                      title={`Actual (Manual): ${task.actStartDate} -> ${task.actEndDate || 'In Progress'}`}
                      className={`pointer-events-none absolute top-[26px] z-[2] h-[2.5px] rounded-sm ${
                        isActLate ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </div>
              );
            })}

            {/* SVG Dependency Connectors (FS, SS, FF, SF) */}
            {vo.ganttDependencies && (
              <svg className="pointer-events-none absolute left-0 top-0 z-[2]" width={totalWidth} height={totalHeight}>
                <defs>
                  <marker id="gantt-arrow-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                  </marker>
                  <marker id="gantt-arrow-err" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#dc2626" />
                  </marker>
                </defs>
                {visibleTasks.map((succ) => {
                  const sBox = barBoxMap.get(succ.id);
                  if (!sBox) return null;
                  return (succ.dependencies || []).map((dep, di) => {
                    const pred = computedMap.get(dep.predId);
                    const pBox = barBoxMap.get(dep.predId);
                    if (!pred || !pBox) return null;

                    const violated = getConstraintInfo(state, pred, succ, dep).violated;
                    const stroke = violated ? '#dc2626' : '#64748b';
                    const markerUrl = violated ? 'url(#gantt-arrow-err)' : 'url(#gantt-arrow-ok)';

                    const startFromRight = dep.type === 'FS' || dep.type === 'FF';
                    const endAtRight = dep.type === 'FF' || dep.type === 'SF';

                    const x1 = startFromRight ? pBox.right : pBox.left;
                    const y1 = pBox.y;
                    const x2 = endAtRight ? sBox.right : sBox.left;
                    const y2 = sBox.y;

                    const outDir = startFromRight ? 12 : -12;
                    const inDir = endAtRight ? 12 : -12;
                    const midY = y1 + (y2 > y1 ? 20 : -20);

                    let dAttr = '';
                    if ((startFromRight && !endAtRight && x2 >= x1 + 20) || (!startFromRight && endAtRight && x2 <= x1 - 20)) {
                      const midX = (x1 + x2) / 2;
                      dAttr = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
                    } else {
                      dAttr = `M ${x1} ${y1} L ${x1 + outDir} ${y1} L ${x1 + outDir} ${midY} L ${x2 + inDir} ${midY} L ${x2 + inDir} ${y2} L ${x2} ${y2}`;
                    }

                    const lblX = x1 + (startFromRight ? 6 : -24);
                    const lblY = y1 - 5;

                    return (
                      <g key={`${succ.id}-${dep.predId}-${di}`}>
                        <path d={dAttr} fill="none" stroke={stroke} strokeWidth={violated ? 2 : 1.5} markerEnd={markerUrl} />
                        <text x={lblX} y={lblY} fontSize="9.5" fontWeight="700" fill={stroke} className="font-mono">
                          {dep.lag ? `${dep.type}${dep.lag > 0 ? `+${dep.lag}` : dep.lag}` : dep.type}
                        </text>
                      </g>
                    );
                  });
                })}
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
