export interface Person {
  name: string;
  id: string;
  mail: string;
  present: boolean;
}

export interface JiraTicket {
  number: string;
  title: string;
  status: string;
}

export interface KeywordEntry {
  word: string;
  note?: string;
}

export type RightTab = 'jira' | 'people';

export interface MomState {
  title: string;
  date: string;
  markdown: string;
  people: Person[];
  tickets: JiraTicket[];
  keywords: KeywordEntry[];
  autocompleteEnabled: boolean;
  jiraCollapsed: boolean;
  rightTab: RightTab;
}

export type LineType =
  | 'topic'
  | 'note'
  | 'action'
  | 'done'
  | 'decision'
  | 'question'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'quote';

export type PopupMode = 'jira' | 'people' | 'calendar' | 'keyword' | null;

export interface PopupState {
  mode: PopupMode;
  triggerStart: number;
  cursorEnd: number;
  query: string;
  selectedIdx: number;
  coords: { left: number; top: number };
}
