import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { JiraTicket, KeywordEntry, Person, PopupState } from '../types';

export function getCaretCoords(
  textarea: HTMLTextAreaElement,
  pos: number
): { left: number; top: number } {
  const rect = textarea.getBoundingClientRect();
  const style = window.getComputedStyle(textarea);
  const mirror = document.createElement('div');
  const props: (keyof CSSStyleDeclaration)[] = [
    'boxSizing',
    'width',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'borderWidth',
  ];
  props.forEach((p) => {
    (mirror.style as unknown as Record<string, string>)[p as string] = String(style[p]);
  });
  mirror.style.position = 'fixed';
  mirror.style.visibility = 'hidden';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.top = `${rect.top}px`;
  mirror.style.left = `${rect.left}px`;

  mirror.textContent = textarea.value.slice(0, pos);
  const span = document.createElement('span');
  span.textContent = textarea.value.slice(pos) || '.';
  mirror.appendChild(span);
  document.body.appendChild(mirror);

  const spanRect = span.getBoundingClientRect();
  document.body.removeChild(mirror);

  return {
    left: Math.max(12, Math.min(spanRect.left, window.innerWidth - 356)),
    top: Math.max(12, Math.min(spanRect.bottom - textarea.scrollTop + 6, window.innerHeight - 290)),
  };
}

interface InlinePopupsProps {
  popup: PopupState;
  tickets: JiraTicket[];
  people: Person[];
  keywordMatches: KeywordEntry[];
  onPickJira: (ticket: JiraTicket) => void;
  onPickPerson: (person: Person) => void;
  onPickKeyword: (keyword: KeywordEntry) => void;
  onPickDate: (isoDate: string) => void;
  onClose: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const InlinePopups: React.FC<InlinePopupsProps> = ({
  popup,
  tickets,
  people,
  keywordMatches,
  onPickJira,
  onPickPerson,
  onPickKeyword,
  onPickDate,
  onClose,
}) => {
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());

  useEffect(() => {
    if (popup.mode === 'calendar') {
      const d = new Date();
      setCalYear(d.getFullYear());
      setCalMonth(d.getMonth());
    }
  }, [popup.mode]);

  if (!popup.mode) return null;

  if (popup.mode === 'calendar') {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayIso = new Date().toISOString().slice(0, 10);

    const prevMonth = (e: React.MouseEvent) => {
      e.preventDefault();
      if (calMonth === 0) {
        setCalMonth(11);
        setCalYear((y) => y - 1);
      } else {
        setCalMonth((m) => m - 1);
      }
    };

    const nextMonth = (e: React.MouseEvent) => {
      e.preventDefault();
      if (calMonth === 11) {
        setCalMonth(0);
        setCalYear((y) => y + 1);
      } else {
        setCalMonth((m) => m + 1);
      }
    };

    return (
      <div
        className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-xl w-64 overflow-hidden"
        style={{ left: popup.coords.left, top: popup.coords.top }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Pick Date</span>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 text-slate-500 hover:text-slate-800 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-2.5">
          <div className="flex items-center justify-between mb-2 text-xs font-semibold text-slate-800">
            <button
              type="button"
              onMouseDown={prevMonth}
              className="p-1 hover:bg-slate-100 rounded cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span>
              {MONTH_NAMES[calMonth]} {calYear}
            </span>
            <button
              type="button"
              onMouseDown={nextMonth}
              className="p-1 hover:bg-slate-100 rounded cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} className="text-[10px] font-semibold text-slate-400 py-1">
                {d}
              </div>
            ))}
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onPickDate(iso);
                  }}
                  className={`text-xs py-1 rounded tabular-nums cursor-pointer transition-colors ${
                    isToday
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-2.5 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Inserts YYYY-MM-DD</span>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onPickDate(todayIso);
            }}
            className="px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-700 font-medium hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
          >
            Today
          </button>
        </div>
      </div>
    );
  }

  if (popup.mode === 'keyword') {
    if (keywordMatches.length === 0) return null;
    return (
      <div
        className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-xl w-76 max-h-68 flex flex-col overflow-hidden"
        style={{ left: popup.coords.left, top: popup.coords.top }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
          <span>Autocomplete ({keywordMatches.length})</span>
          <span className="font-normal text-slate-400">Tab accept · ↑↓ · Esc</span>
        </div>
        <div className="overflow-y-auto p-1 flex flex-col gap-0.5">
          {keywordMatches.map((kw, idx) => (
            <button
              key={kw.word}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onPickKeyword(kw);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-md cursor-pointer flex flex-col gap-0.5 transition-colors ${
                idx === popup.selectedIdx
                  ? 'bg-blue-50 text-blue-800'
                  : 'hover:bg-slate-50 text-slate-800'
              }`}
            >
              <span className="text-xs font-semibold truncate">{kw.word}</span>
              {kw.note && (
                <span className="text-[11px] text-slate-500 truncate">{kw.note}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const q = popup.query.toLowerCase().trim();
  const isJira = popup.mode === 'jira';
  const filteredTickets = isJira
    ? tickets
        .filter(
          (t) =>
            t.number.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            t.status.toLowerCase().includes(q)
        )
        .slice(0, 12)
    : [];
  const filteredPeople = !isJira
    ? people
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q) ||
            p.mail.toLowerCase().includes(q)
        )
        .slice(0, 12)
    : [];

  return (
    <div
      className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-xl w-80 max-h-68 flex flex-col overflow-hidden"
      style={{ left: popup.coords.left, top: popup.coords.top }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
        <span>{isJira ? `JIRA Tickets (${filteredTickets.length})` : `Participants (${filteredPeople.length})`}</span>
        <span className="font-normal text-slate-400">Up/Down · Enter · Esc</span>
      </div>

      <div className="overflow-y-auto p-1 flex flex-col gap-0.5">
        {isJira ? (
          filteredTickets.length === 0 ? (
            <div className="p-2.5 text-xs text-slate-500">
              No matching tickets. Import JIRA CSV or load Demo Data.
            </div>
          ) : (
            filteredTickets.map((t, idx) => (
              <button
                key={t.number}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPickJira(t);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-md cursor-pointer flex flex-col gap-0.5 transition-colors ${
                  idx === popup.selectedIdx ? 'bg-blue-50 text-blue-800' : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="font-mono">[{t.number}]</span>
                  <span className="text-[11px] font-normal text-slate-500">{t.status}</span>
                </div>
                <span className="text-[11px] text-slate-500 truncate">{t.title}</span>
              </button>
            ))
          )
        ) : filteredPeople.length === 0 ? (
          <div className="p-2.5 text-xs text-slate-500">
            No matching participants. Import People CSV or load Demo Data.
          </div>
        ) : (
          filteredPeople.map((p, idx) => (
            <button
              key={`${p.name}-${p.id}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onPickPerson(p);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-md cursor-pointer flex flex-col gap-0.5 transition-colors ${
                idx === popup.selectedIdx ? 'bg-blue-50 text-blue-800' : 'hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span>@{p.name}</span>
                <span className="text-[11px] font-mono font-normal text-slate-400">{p.id}</span>
              </div>
              <span className="text-[11px] text-slate-500 truncate">{p.mail}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
