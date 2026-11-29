import React, { useMemo, useState } from 'react';
import { ChevronsLeft, ChevronsRight, Ticket, UserPlus, Users } from 'lucide-react';
import { JiraTicket, Person, RightTab } from '../types';

interface RightSidebarProps {
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  tickets: JiraTicket[];
  onInsertTicket: (ticketNumber: string) => void;
  people: Person[];
  onTogglePresent: (name: string) => void;
  onInsertMention: (name: string) => void;
  onInsertAttendeesList: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  tickets,
  onInsertTicket,
  people,
  onTogglePresent,
  onInsertMention,
  onInsertAttendeesList,
}) => {
  const [jiraSearch, setJiraSearch] = useState('');
  const [peopleSearch, setPeopleSearch] = useState('');

  const presentCount = useMemo(() => people.filter((p) => p.present).length, [people]);

  const filteredTickets = useMemo(() => {
    const q = jiraSearch.toLowerCase().trim();
    if (!q) return tickets;
    return tickets.filter(
      (t) =>
        t.number.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
    );
  }, [tickets, jiraSearch]);

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.toLowerCase().trim();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.mail.toLowerCase().includes(q)
    );
  }, [people, peopleSearch]);

  const statusTone = (status: string) => {
    const lower = status.toLowerCase();
    if (lower.includes('done') || lower.includes('closed') || lower.includes('resolved')) {
      return 'text-emerald-700';
    }
    if (lower.includes('progress') || lower.includes('review')) {
      return 'text-blue-700';
    }
    return 'text-amber-700';
  };

  if (collapsed) {
    return (
      <aside className="bg-slate-50 border-l border-slate-200 flex flex-col items-center py-3 select-none h-full">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex flex-col items-center gap-3 text-slate-700 hover:text-blue-700 cursor-pointer px-1.5 py-2 rounded-md hover:bg-blue-50 transition-colors"
          title="Expand JIRA & Participants panel"
          aria-label="Expand JIRA & Participants panel"
        >
          <ChevronsLeft className="w-4 h-4" />
          <span
            className="text-xs font-semibold tracking-wide tabular-nums"
            style={{ writingMode: 'vertical-rl' }}
          >
            {activeTab === 'jira'
              ? `JIRA (${tickets.length})`
              : `Participants (${presentCount}/${people.length})`}
          </span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="bg-white border-l border-slate-200 flex flex-col overflow-hidden h-full min-w-0">
      {/* Header Tabs: JIRA | Participants + Collapse Toggle */}
      <div className="px-2 py-1.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md flex-1 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('jira')}
            className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'jira'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ticket className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>JIRA</span>
            <span className="text-[11px] text-slate-500 tabular-nums">({tickets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('people')}
            className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'people'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>People</span>
            <span className="text-[11px] text-slate-500 tabular-nums">({people.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded transition-colors cursor-pointer shrink-0"
          title="Collapse panel"
          aria-label="Collapse panel"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === 'jira' ? (
        <div className="p-2.5 flex flex-col gap-2 overflow-y-auto flex-1">
          <p className="text-[11px] text-slate-500 leading-snug">
            Click a ticket to insert at cursor, or type{' '}
            <code className="font-mono text-slate-700 bg-slate-100 px-1 rounded">[</code> in the editor.
          </p>
          <input
            type="search"
            value={jiraSearch}
            onChange={(e) => setJiraSearch(e.target.value)}
            placeholder="Search ticket #, title, status..."
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
          />

          <div className="flex flex-col gap-1.5">
            {filteredTickets.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 border border-dashed border-slate-200 rounded-md text-center">
                {tickets.length === 0
                  ? 'No JIRA tickets loaded. Import a JIRA CSV (Jiranumber, title, status) or load Demo Data.'
                  : 'No tickets match your search.'}
              </div>
            ) : (
              filteredTickets.map((t) => (
                <button
                  key={t.number}
                  type="button"
                  onClick={() => onInsertTicket(t.number)}
                  className="w-full text-left p-2.5 rounded-md border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/60 transition-colors cursor-pointer flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-blue-700 tabular-nums">
                      {t.number}
                    </span>
                    <span className={`text-[11px] font-medium ${statusTone(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                  <span className="text-xs text-slate-700 leading-snug line-clamp-2">
                    {t.title}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-2.5 flex flex-col gap-2 overflow-y-auto flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 tabular-nums">
              {presentCount}/{people.length} attending
            </span>
            {people.length > 0 && (
              <button
                type="button"
                onClick={onInsertAttendeesList}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 rounded cursor-pointer transition-colors whitespace-nowrap"
                title="Insert attending participants list at cursor"
              >
                <UserPlus className="w-3 h-3" />
                Insert List
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            Click a name to insert <code className="font-mono text-slate-700 bg-slate-100 px-1 rounded">@Name</code>, or type <code className="font-mono text-slate-700 bg-slate-100 px-1 rounded">@</code> inline.
          </p>

          <input
            type="search"
            value={peopleSearch}
            onChange={(e) => setPeopleSearch(e.target.value)}
            placeholder="Search name, id, mail..."
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
          />

          <div className="flex flex-col gap-1.5">
            {filteredPeople.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 border border-dashed border-slate-200 rounded-md text-center">
                {people.length === 0
                  ? 'No participants loaded. Import a People CSV (name, id, mail) or load Demo Data.'
                  : 'No matching participants.'}
              </div>
            ) : (
              filteredPeople.map((person) => (
                <div
                  key={`${person.name}-${person.id}`}
                  className="p-2 rounded-md border border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/50 transition-colors flex items-start gap-2"
                >
                  <input
                    type="checkbox"
                    checked={person.present}
                    onChange={() => onTogglePresent(person.name)}
                    aria-label={`Mark ${person.name} attending`}
                    title="Present in meeting"
                    className="mt-0.5 w-3.5 h-3.5 accent-blue-600 cursor-pointer shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => onInsertMention(person.name)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                    title={`Click to insert @${person.name}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 hover:text-blue-700">
                      <span className="truncate">{person.name}</span>
                      {person.id && (
                        <span className="text-[10.5px] font-mono font-normal text-slate-400 shrink-0">
                          {person.id}
                        </span>
                      )}
                    </div>
                    {person.mail && (
                      <div className="text-[11px] text-slate-500 truncate">{person.mail}</div>
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
