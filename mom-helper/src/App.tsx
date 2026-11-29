import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { InlinePopups, getCaretCoords } from './components/InlinePopups';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { MarkdownToolbox } from './components/MarkdownToolbox';
import { PresenterView } from './components/PresenterView';
import { RightSidebar } from './components/RightSidebar';
import { JiraTicket, KeywordEntry, LineType, MomState, Person, PopupState } from './types';
import {
  buildKeywordIndex,
  downloadTextFile,
  extractKeywordsFromMarkdown,
  parseJiraCSV,
  parseKeywordsCSV,
  parsePeopleCSV,
  queryCombinedKeywordIndexes,
} from './utils/csv';
import {
  buildActionsTableMarkdown,
  buildJiraLegendMarkdown,
  buildRefinePrompt,
  buildSinglePageHtml,
  extractActionItems,
  markdownToConfluence,
  markdownToOutlookHtml,
  markdownToPlainText,
} from './utils/markdown';

const STORAGE_KEY = 'minutedesk_mom_state_v1';
const SYNC_CHANNEL = 'minutedesk_live_sync_v1';

const todayStr = () => new Date().toISOString().slice(0, 10);

const formatTime = (date: Date) =>
  date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const createDefaultMarkdown = (title: string, date: string) =>
  `# ${title}\n\n- **Date:** ${date}\n\n## Discussion & Notes\n\n- `;

function loadInitialState(): MomState {
  const defaultTitle = 'Weekly Alignment & SME Sync';
  const defaultDate = todayStr();
  const fallback: MomState = {
    title: defaultTitle,
    date: defaultDate,
    markdown: createDefaultMarkdown(defaultTitle, defaultDate),
    people: [],
    tickets: [],
    keywords: [],
    autocompleteEnabled: true,
    jiraCollapsed: false,
    rightTab: 'jira',
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MomState>;
      return {
        ...fallback,
        ...parsed,
        people: Array.isArray(parsed.people) ? parsed.people : [],
        tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
        autocompleteEnabled:
          typeof parsed.autocompleteEnabled === 'boolean' ? parsed.autocompleteEnabled : true,
        rightTab: parsed.rightTab === 'people' ? 'people' : 'jira',
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return fallback;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export default function App() {
  const isPresenterMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('mode') === 'presenter';
  }, []);

  const [state, setState] = useState<MomState>(loadInitialState);
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => formatTime(new Date()));
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [previewCollapsedKeys, setPreviewCollapsedKeys] = useState<Set<string>>(() => new Set());
  const [cursorStats, setCursorStats] = useState({ line: 1, chars: 0 });
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState('en-US');
  const [interimText, setInterimText] = useState('');
  const [popup, setPopup] = useState<PopupState>({
    mode: null,
    triggerStart: 0,
    cursorEnd: 0,
    query: '',
    selectedIdx: 0,
    coords: { left: 0, top: 0 },
  });

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const listeningIntentRef = useRef(false);
  const keywordNavigatedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const keywordIndex = useMemo(() => buildKeywordIndex(state.keywords), [state.keywords]);
  const csvLowerSet = useMemo(
    () => new Set(state.keywords.map((k) => k.word.toLowerCase())),
    [state.keywords]
  );
  const mdExtracted = useMemo(
    () => extractKeywordsFromMarkdown(state.markdown),
    [state.markdown]
  );
  const mdKeywordIndex = useMemo(
    () => buildKeywordIndex(mdExtracted.entries),
    [mdExtracted.entries]
  );
  const totalKeywordCount = useMemo(() => {
    let mdOnly = 0;
    for (let i = 0; i < mdExtracted.entries.length; i++) {
      if (!csvLowerSet.has(mdExtracted.entries[i].word.toLowerCase())) {
        mdOnly++;
      }
    }
    return state.keywords.length + mdOnly;
  }, [state.keywords.length, csvLowerSet, mdExtracted.entries]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Autosave to localStorage + broadcast live updates to Presenter Tab
  useEffect(() => {
    if (isPresenterMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      setLastSavedAt(formatTime(new Date()));
    } catch {
      // ignore quota errors
    }
    if (channelRef.current) {
      try {
        channelRef.current.postMessage({
          type: 'SYNC_STATE',
          title: state.title,
          date: state.date,
          markdown: state.markdown,
        });
      } catch {
        // ignore channel error
      }
    }
  }, [state, isPresenterMode]);

  // Flush autosave on page unload
  useEffect(() => {
    if (isPresenterMode) return;
    const handleBeforeUnload = () => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateRef.current));
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isPresenterMode]);

  // Setup BroadcastChannel & cross-tab storage sync
  useEffect(() => {
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(SYNC_CHANNEL) : null;
    channelRef.current = channel;

    if (channel) {
      channel.onmessage = (e: MessageEvent) => {
        if (isPresenterMode && e.data?.type === 'SYNC_STATE') {
          setState((prev) => ({
            ...prev,
            title: e.data.title ?? prev.title,
            date: e.data.date ?? prev.date,
            markdown: e.data.markdown ?? prev.markdown,
          }));
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (isPresenterMode && e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<MomState>;
          setState((prev) => ({
            ...prev,
            title: parsed.title ?? prev.title,
            date: parsed.date ?? prev.date,
            markdown: parsed.markdown ?? prev.markdown,
          }));
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, [isPresenterMode]);

  const updateCursorStats = useCallback((ta: HTMLTextAreaElement | null, value: string) => {
    const pos = ta ? ta.selectionStart || 0 : 0;
    const line = value.slice(0, pos).split('\n').length;
    setCursorStats({ line, chars: value.length });
  }, []);

  useEffect(() => {
    if (!isPresenterMode) {
      updateCursorStats(editorRef.current, state.markdown);
    }
  }, [isPresenterMode, state.markdown, updateCursorStats]);

  const applyMarkdownChange = useCallback(
    (nextMarkdown: string, selStart?: number, selEnd?: number) => {
      setState((prev) => ({ ...prev, markdown: nextMarkdown }));
      requestAnimationFrame(() => {
        const ta = editorRef.current;
        if (ta) {
          ta.focus();
          if (selStart !== undefined) {
            ta.setSelectionRange(selStart, selEnd ?? selStart);
          }
          updateCursorStats(ta, nextMarkdown);
        }
      });
    },
    [updateCursorStats]
  );

  const insertAtCursor = useCallback(
    (text: string) => {
      const ta = editorRef.current;
      if (!ta) {
        setState((prev) => ({ ...prev, markdown: prev.markdown + text }));
        return;
      }
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const next = val.slice(0, start) + text + val.slice(end);
      applyMarkdownChange(next, start + text.length, start + text.length);
    },
    [applyMarkdownChange]
  );

  const wrapSelection = useCallback(
    (before: string, after: string, placeholder = 'text') => {
      const ta = editorRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const selected = val.slice(start, end);
      if (selected) {
        const next = val.slice(0, start) + before + selected + after + val.slice(end);
        applyMarkdownChange(
          next,
          start + before.length,
          start + before.length + selected.length
        );
      } else {
        const next = val.slice(0, start) + before + placeholder + after + val.slice(end);
        applyMarkdownChange(
          next,
          start + before.length,
          start + before.length + placeholder.length
        );
      }
    },
    [applyMarkdownChange]
  );

  const applyLineType = useCallback(
    (type: LineType) => {
      const ta = editorRef.current;
      if (!ta) return;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      let lineEnd = val.indexOf('\n', end);
      if (lineEnd === -1) lineEnd = val.length;

      const prefixMap: Record<LineType, string> = {
        topic: '## ',
        note: '- ',
        action: '- [ ] **[ACTION]** ',
        done: '- [x] **[ACTION]** ',
        decision: '- **[DECISION]** ',
        question: '- **[QUESTION]** ',
        h1: '# ',
        h2: '## ',
        h3: '### ',
        quote: '> ',
      };
      const newPrefix = prefixMap[type];
      const isHeading = type === 'topic' || type.startsWith('h');
      const lines = val.slice(lineStart, lineEnd).split('\n');
      const updated = lines
        .map((line) => {
          const indentMatch = line.match(/^(\s*)/);
          const indent = isHeading ? '' : indentMatch ? indentMatch[1] : '';
          const stripped = line
            .replace(/^\s*/, '')
            .replace(
              /^(#{1,4}\s+|>\s+|- \[[ xX]\] \*\*\[ACTION\]\*\* |- \[[ xX]\] |- \*\*\[(DECISION|QUESTION)\]\*\* |- |\* |\d+\.\s+)/,
              ''
            );
          return indent + newPrefix + stripped;
        })
        .join('\n');

      const next = val.slice(0, lineStart) + updated + val.slice(lineEnd);
      applyMarkdownChange(next, lineStart + updated.length, lineStart + updated.length);
    },
    [applyMarkdownChange]
  );

  const indentLines = useCallback(
    (delta: number) => {
      const ta = editorRef.current;
      if (!ta) return;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      let lineEnd = val.indexOf('\n', end);
      if (lineEnd === -1) lineEnd = val.length;

      const lines = val.slice(lineStart, lineEnd).split('\n');
      const updated = lines
        .map((line) => {
          const curSpaces = (line.match(/^ */)?.[0] || '').length;
          // 4 levels: 0, 2, 4, 6 spaces
          const nextSpaces = Math.max(0, Math.min(6, curSpaces + delta));
          return ' '.repeat(nextSpaces) + line.slice(curSpaces);
        })
        .join('\n');

      const next = val.slice(0, lineStart) + updated + val.slice(lineEnd);
      applyMarkdownChange(next, lineStart, lineStart + updated.length);
    },
    [applyMarkdownChange]
  );

  // Inline trigger detection (//, [, @, and keyword autocomplete)
  const closePopup = useCallback(() => {
    keywordNavigatedRef.current = false;
    setPopup((prev) => (prev.mode ? { ...prev, mode: null } : prev));
  }, []);

  const detectInlineTrigger = useCallback(
    (ta: HTMLTextAreaElement) => {
      keywordNavigatedRef.current = false;
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos);

      // 1. '//' -> Calendar
      if (before.endsWith('//')) {
        setPopup({
          mode: 'calendar',
          triggerStart: pos - 2,
          cursorEnd: pos,
          query: '',
          selectedIdx: 0,
          coords: getCaretCoords(ta, pos),
        });
        return;
      }

      // 2. '[' -> JIRA auto-suggest
      const openBracket = before.lastIndexOf('[');
      const closeBracket = before.lastIndexOf(']');
      if (openBracket >= 0 && openBracket > closeBracket) {
        const query = before.slice(openBracket + 1);
        if (!/\n/.test(query) && query.length <= 24) {
          setPopup({
            mode: 'jira',
            triggerStart: openBracket,
            cursorEnd: pos,
            query,
            selectedIdx: 0,
            coords: getCaretCoords(ta, pos),
          });
          return;
        }
      }

      // 3. '@' -> People auto-suggest
      const atMatch = before.match(/(?:^|\s)@([^\s@\[]*)$/);
      if (atMatch) {
        const query = atMatch[1];
        const atIndex = before.lastIndexOf('@');
        setPopup({
          mode: 'people',
          triggerStart: atIndex,
          cursorEnd: pos,
          query,
          selectedIdx: 0,
          coords: getCaretCoords(ta, pos),
        });
        return;
      }

      // 4. Keyword auto-complete (CSV + auto-learned from MD content)
      if (state.autocompleteEnabled && (state.keywords.length > 0 || mdExtracted.entries.length > 0)) {
        const nextChar = ta.value[pos] || '';
        if (!nextChar || !/[A-Za-z0-9_-]/.test(nextChar)) {
          const kwMatch = before.match(/(?:^|[\s([{"'`])([A-Za-z0-9_-]{2,})$/);
          if (kwMatch) {
            const token = kwMatch[1];
            const tokenStart = pos - token.length;
            const prefixWindow = before.slice(Math.max(0, tokenStart - 8), tokenStart);
            if (!/(?:https?:\/\/|mailto:)$/.test(prefixWindow)) {
              const matches = queryCombinedKeywordIndexes(
                keywordIndex,
                mdKeywordIndex,
                mdExtracted.counts,
                token,
                10
              );
              const isSingleExactWithoutNote =
                matches.length === 1 &&
                matches[0].word.toLowerCase() === token.toLowerCase() &&
                !matches[0].note;
              if (matches.length > 0 && !isSingleExactWithoutNote) {
                setPopup({
                  mode: 'keyword',
                  triggerStart: tokenStart,
                  cursorEnd: pos,
                  query: token,
                  selectedIdx: 0,
                  coords: getCaretCoords(ta, pos),
                });
                return;
              }
            }
          }
        }
      }

      setPopup((prev) => (prev.mode ? { ...prev, mode: null } : prev));
    },
    [
      state.autocompleteEnabled,
      state.keywords.length,
      keywordIndex,
      mdKeywordIndex,
      mdExtracted.entries.length,
      mdExtracted.counts,
    ]
  );

  const popupMatches = useMemo(() => {
    const q = popup.query.toLowerCase().trim();
    if (popup.mode === 'jira') {
      return state.tickets
        .filter(
          (t) =>
            t.number.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            t.status.toLowerCase().includes(q)
        )
        .slice(0, 12);
    }
    if (popup.mode === 'people') {
      return state.people
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.id.toLowerCase().includes(q) ||
            p.mail.toLowerCase().includes(q)
        )
        .slice(0, 12);
    }
    return [];
  }, [popup.mode, popup.query, state.tickets, state.people]);

  const keywordMatches = useMemo(() => {
    if (popup.mode !== 'keyword' || !state.autocompleteEnabled) return [];
    return queryCombinedKeywordIndexes(
      keywordIndex,
      mdKeywordIndex,
      mdExtracted.counts,
      popup.query,
      10
    );
  }, [
    popup.mode,
    popup.query,
    state.autocompleteEnabled,
    keywordIndex,
    mdKeywordIndex,
    mdExtracted.counts,
  ]);

  const handlePickJira = useCallback(
    (ticket: JiraTicket) => {
      const ta = editorRef.current;
      if (!ta) return;
      const insertText = `[${ticket.number}] `;
      const val = ta.value;
      const next =
        val.slice(0, popup.triggerStart) + insertText + val.slice(popup.cursorEnd);
      const cursor = popup.triggerStart + insertText.length;
      closePopup();
      applyMarkdownChange(next, cursor, cursor);
    },
    [popup.triggerStart, popup.cursorEnd, closePopup, applyMarkdownChange]
  );

  const handlePickPerson = useCallback(
    (person: Person) => {
      const ta = editorRef.current;
      if (!ta) return;
      const insertText = `@${person.name} `;
      const val = ta.value;
      const next =
        val.slice(0, popup.triggerStart) + insertText + val.slice(popup.cursorEnd);
      const cursor = popup.triggerStart + insertText.length;
      closePopup();
      applyMarkdownChange(next, cursor, cursor);
    },
    [popup.triggerStart, popup.cursorEnd, closePopup, applyMarkdownChange]
  );

  const handlePickKeyword = useCallback(
    (kw: KeywordEntry) => {
      const ta = editorRef.current;
      if (!ta) return;
      const insertText = `${kw.word} `;
      const val = ta.value;
      const next =
        val.slice(0, popup.triggerStart) + insertText + val.slice(popup.cursorEnd);
      const cursor = popup.triggerStart + insertText.length;
      closePopup();
      applyMarkdownChange(next, cursor, cursor);
    },
    [popup.triggerStart, popup.cursorEnd, closePopup, applyMarkdownChange]
  );

  const handlePickDate = useCallback(
    (isoDate: string) => {
      const ta = editorRef.current;
      if (!ta) return;
      const insertText = `${isoDate} `;
      const val = ta.value;
      const next =
        val.slice(0, popup.triggerStart) + insertText + val.slice(popup.cursorEnd);
      const cursor = popup.triggerStart + insertText.length;
      closePopup();
      applyMarkdownChange(next, cursor, cursor);
    },
    [popup.triggerStart, popup.cursorEnd, closePopup, applyMarkdownChange]
  );

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;

    // 1. Handle inline popup navigation when open
    if (popup.mode === 'jira' || popup.mode === 'people') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (popupMatches.length > 0) {
          setPopup((p) => ({ ...p, selectedIdx: (p.selectedIdx + 1) % popupMatches.length }));
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (popupMatches.length > 0) {
          setPopup((p) => ({
            ...p,
            selectedIdx: (p.selectedIdx - 1 + popupMatches.length) % popupMatches.length,
          }));
        }
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && popupMatches.length > 0) {
        e.preventDefault();
        const picked = popupMatches[popup.selectedIdx];
        if (popup.mode === 'jira') handlePickJira(picked as JiraTicket);
        else handlePickPerson(picked as Person);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closePopup();
        return;
      }
    } else if (popup.mode === 'calendar' && e.key === 'Escape') {
      e.preventDefault();
      closePopup();
      return;
    } else if (popup.mode === 'keyword' && keywordMatches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        keywordNavigatedRef.current = true;
        setPopup((p) => ({ ...p, selectedIdx: (p.selectedIdx + 1) % keywordMatches.length }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        keywordNavigatedRef.current = true;
        setPopup((p) => ({
          ...p,
          selectedIdx: (p.selectedIdx - 1 + keywordMatches.length) % keywordMatches.length,
        }));
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        const picked = keywordMatches[popup.selectedIdx] ?? keywordMatches[0];
        if (picked) handlePickKeyword(picked);
        return;
      }
      if (e.key === 'Enter' && keywordNavigatedRef.current) {
        e.preventDefault();
        const picked = keywordMatches[popup.selectedIdx] ?? keywordMatches[0];
        if (picked) handlePickKeyword(picked);
        return;
      }
      if (e.key === 'Enter') {
        closePopup();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closePopup();
        return;
      }
    }

    // 2. 4-level Tab / Shift+Tab indentation
    if (e.key === 'Tab') {
      if (popup.mode === 'keyword') closePopup();
      e.preventDefault();
      indentLines(e.shiftKey ? -2 : 2);
      return;
    }

    // 3. Smart Enter list continuation
    if (e.key === 'Enter' && !e.shiftKey) {
      const pos = ta.selectionStart;
      const val = ta.value;
      const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
      const currentLine = val.slice(lineStart, pos);

      const listMatch = currentLine.match(
        /^(\s*)(- \[[ xX]\] \*\*\[ACTION\]\*\* |- \[[ xX]\] |- \*\*\[(DECISION|QUESTION)\]\*\* |- |\* |\d+\.\s+)/
      );
      if (listMatch) {
        e.preventDefault();
        const indent = listMatch[1];
        const prefix = listMatch[2];
        const rest = currentLine.slice(indent.length + prefix.length);

        if (rest.trim() === '') {
          const next = val.slice(0, lineStart) + '\n' + val.slice(pos);
          applyMarkdownChange(next, lineStart + 1, lineStart + 1);
        } else {
          let nextPrefix = prefix;
          if (prefix.includes('[ACTION]')) nextPrefix = '- [ ] **[ACTION]** ';
          else if (prefix.startsWith('- [')) nextPrefix = '- [ ] ';
          else if (prefix.includes('[DECISION]') || prefix.includes('[QUESTION]')) nextPrefix = '- ';
          else if (/^\d+\.\s+/.test(prefix)) {
            const num = parseInt(prefix, 10) + 1;
            nextPrefix = `${num}. `;
          }
          const insert = `\n${indent}${nextPrefix}`;
          const next = val.slice(0, pos) + insert + val.slice(ta.selectionEnd);
          applyMarkdownChange(next, pos + insert.length, pos + insert.length);
        }
      }
    }
  };

  // Browser Voice Recognition
  const toggleVoice = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice recognition requires Chrome or Edge.');
      return;
    }

    if (listeningIntentRef.current && recognitionRef.current) {
      listeningIntentRef.current = false;
      recognitionRef.current.stop();
      setIsListening(false);
      setInterimText('');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;
    recognitionRef.current = rec;

    rec.onstart = () => {
      listeningIntentRef.current = true;
      setIsListening(true);
      setInterimText('Listening...');
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalChunk += transcript;
        else interim += transcript;
      }
      setInterimText(interim ? `Listening: ${interim}` : 'Listening...');

      if (finalChunk.trim()) {
        const ta = editorRef.current;
        const pos = ta ? ta.selectionStart : state.markdown.length;
        const beforeChar = pos > 0 ? (ta?.value[pos - 1] ?? '') : '';
        const sep = beforeChar && !/\s/.test(beforeChar) ? ' ' : '';
        insertAtCursor(`${sep}${finalChunk.trim()} `);
      }
    };

    rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
      if (ev.error === 'not-allowed') {
        showToast('Microphone permission denied. Allow mic access in browser settings.');
        listeningIntentRef.current = false;
        setIsListening(false);
        setInterimText('');
      } else if (ev.error !== 'aborted') {
        showToast(`Voice recognition error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      if (listeningIntentRef.current) {
        try {
          rec.start();
        } catch {
          listeningIntentRef.current = false;
          setIsListening(false);
          setInterimText('');
        }
      } else {
        setIsListening(false);
        setInterimText('');
      }
    };

    try {
      rec.start();
    } catch {
      showToast('Could not start voice recognition.');
    }
  }, [voiceLang, insertAtCursor, showToast, state.markdown.length]);

  // CSV Imports
  const handlePeopleCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const people = parsePeopleCSV(txt);
      if (people.length === 0) {
        showToast('People CSV appears empty or missing "name" column.');
        return;
      }
      setState((prev) => ({ ...prev, people, rightTab: 'people', jiraCollapsed: false }));
      showToast(`Loaded ${people.length} participants`);
    });
    e.target.value = '';
  };

  const handleJiraCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const tickets = parseJiraCSV(txt);
      if (tickets.length === 0) {
        showToast('JIRA CSV appears empty or missing "Jiranumber" column.');
        return;
      }
      setState((prev) => ({ ...prev, tickets, rightTab: 'jira', jiraCollapsed: false }));
      showToast(`Loaded ${tickets.length} JIRA tickets`);
    });
    e.target.value = '';
  };

  const handleKeywordsCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const keywords = parseKeywordsCSV(txt);
      if (keywords.length === 0) {
        showToast('Keywords CSV appears empty. Expected a word list or "keyword" column.');
        return;
      }
      setState((prev) => ({ ...prev, keywords, autocompleteEnabled: true }));
      showToast(`Loaded ${keywords.length.toLocaleString()} keywords (Auto-Complete ON)`);
    });
    e.target.value = '';
  };

  // Copy helpers (Markdown, Plain Text for Notepad, Formatted HTML for Outlook, Confluence Wiki)
  const copyPlainText = async () => {
    setCopyMenuOpen(false);
    const plain = markdownToPlainText(state.markdown);
    try {
      await navigator.clipboard.writeText(plain);
      showToast('Copied as Plain Text (ready for Notepad)');
    } catch {
      showToast('Could not access clipboard');
    }
  };

  const copyFormattedOutlook = async () => {
    setCopyMenuOpen(false);
    const richHtml = markdownToOutlookHtml(state.markdown);
    const plain = markdownToPlainText(state.markdown);

    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const htmlBlob = new Blob([richHtml], { type: 'text/html' });
        const textBlob = new Blob([plain], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob }),
        ]);
        showToast('Copied as Formatted Text (ready to paste in Outlook)');
        return;
      }
    } catch {
      // Fallback below
    }

    // Offscreen DOM selection fallback for browsers restricting ClipboardItem
    try {
      const holder = document.createElement('div');
      holder.contentEditable = 'true';
      holder.style.position = 'fixed';
      holder.style.left = '-9999px';
      holder.innerHTML = richHtml;
      document.body.appendChild(holder);

      const range = document.createRange();
      range.selectNodeContents(holder);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.execCommand('copy');
      sel?.removeAllRanges();
      document.body.removeChild(holder);
      showToast('Copied as Formatted Text (ready to paste in Outlook)');
    } catch {
      showToast('Could not copy formatted HTML to clipboard');
    }
  };

  const copyConfluence = async () => {
    setCopyMenuOpen(false);
    const wiki = markdownToConfluence(state.markdown);
    try {
      await navigator.clipboard.writeText(wiki);
      showToast('Copied in Confluence Wiki format');
    } catch {
      showToast('Could not access clipboard');
    }
  };

  // Demo Data
  const loadDemoData = () => {
    const demoPeople = parsePeopleCSV(
      [
        'name,id,mail',
        'Alice Nguyen,EMP101,alice.nguyen@company.com',
        'Bob Tran,EMP102,bob.tran@company.com',
        'Charlie Sato,EMP103,charlie.sato@company.com',
        'Diana Lee,EMP104,diana.lee@company.com',
      ].join('\n')
    );
    const demoTickets = parseJiraCSV(
      [
        'Jiranumber,title,status',
        'PLAT-204,Migrate Auth Service to OAuth 2.1,In Progress',
        'PLAT-219,Fix webhook retry backoff on 502 errors,To Do',
        'DATA-88,Optimize nightly warehouse ETL pipeline,In Review',
        'SEC-45,Rotate production API signing keys,Done',
      ].join('\n')
    );

    const demoKeywords = parseKeywordsCSV(
      [
        'keyword,note',
        'SoCModule,System-on-Chip compute module',
        'CentralGW,Central Gateway controller',
        'CAN-FD,Controller Area Network Flexible Data-Rate bus',
        'ETH_Switch,Automotive Ethernet switch subsystem',
        'Bootloader,Primary firmware boot & verification stage',
        'Diagnostics,UDS / OBD-II diagnostic service layer',
        'OTA_Agent,Over-the-air firmware update client',
        'Watchdog,Hardware/software fault supervision timer',
        'Architecture,System design & structural alignment',
        'Authentication,Identity verification flow',
        'Circuit Breaker,Fault tolerance pattern for failing downstream calls',
        'Deprecation,Planned phase-out of legacy endpoint or API',
        'Exponential Backoff,Retry strategy with increasing delay',
        'Idempotency,Safe retry guarantee without duplicate side effects',
        'Kubernetes,Container orchestration cluster',
        'Latency,Response time p95/p99 metric',
        'Microservices,Decoupled service architecture',
        'OAuth 2.1,Modern authorization framework standard',
        'Observability,Metrics, logs, and distributed tracing',
        'Rate Limiting,API throttling and quota enforcement',
        'Retrospective,Post-sprint or post-incident review',
        'Rollback,Revert deployment to prior stable state',
        'SLA,Service Level Agreement',
        'Stakeholder,Cross-functional decision owner or reviewer',
        'Throughput,Requests processed per second',
        'Zero-Downtime,Rolling migration without service interruption',
      ].join('\n')
    );

    const d = todayStr();
    const demoMd = [
      '# Platform Architecture & Sprint Alignment',
      '',
      `- **Date:** ${d}`,
      '- **Participants:** Alice Nguyen, Bob Tran, Charlie Sato, Diana Lee',
      '',
      '## OAuth 2.1 Migration & Cutover',
      '',
      '- Reviewed OAuth 2.1 migration timeline [PLAT-204] with @Alice Nguyen',
      '  - **[DECISION]** Keep legacy token endpoint active for 30 days post-cutover',
      `    - [ ] **[ACTION]** Publish deprecation notice to partner portal @Bob Tran (Due ${d})`,
      '      - Verify partner sandbox callback URLs with @Diana Lee',
      '',
      '## Webhook Reliability & ETL',
      '',
      '- **[QUESTION]** Cap exponential backoff at 15 min for [PLAT-219] @Charlie Sato?',
      '',
      '| Service | Owner | Target |',
      '| --- | --- | --- |',
      `| Auth API | @Alice Nguyen | ${d} |`,
      `| Webhook Worker | @Charlie Sato | ${d} |`,
      '',
    ].join('\n');

    setState((prev) => ({
      ...prev,
      title: 'Platform Architecture & Sprint Alignment',
      date: d,
      people: demoPeople,
      tickets: demoTickets,
      keywords: demoKeywords,
      autocompleteEnabled: true,
      markdown: demoMd,
    }));
    showToast('Demo data & keywords loaded');
  };

  const handleClearNotes = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    const d = todayStr();
    const freshTitle = 'New Meeting Minutes';
    setState((prev) => ({
      ...prev,
      title: freshTitle,
      date: d,
      markdown: createDefaultMarkdown(freshTitle, d),
    }));
    setPreviewCollapsedKeys(new Set());
    setConfirmClear(false);
    showToast('Started a fresh MoM (People & JIRA lists kept)');
  };

  const togglePreviewCollapse = useCallback((key: string) => {
    setPreviewCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  if (isPresenterMode) {
    return <PresenterView title={state.title} date={state.date} markdown={state.markdown} />;
  }

  return (
    <div
      className="h-screen flex flex-col bg-slate-100 text-slate-900 overflow-hidden"
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest('textarea')) {
          closePopup();
        }
        if (!target.closest('[data-copy-menu]')) {
          setCopyMenuOpen(false);
        }
      }}
    >
      {/* Top Bar */}
      <header className="px-4 py-2 bg-slate-900 text-slate-100 border-b border-slate-800 flex items-center justify-between gap-4 flex-wrap shrink-0">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <span className="text-sm font-bold tracking-tight whitespace-nowrap shrink-0">
            MinuteDesk
          </span>
          <input
            type="text"
            value={state.title}
            onChange={(e) => setState((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Meeting title..."
            aria-label="Meeting title"
            className="flex-1 max-w-sm px-2.5 py-1 text-xs font-semibold bg-slate-800 border border-slate-700 rounded-md text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <input
            type="date"
            value={state.date}
            onChange={(e) => setState((prev) => ({ ...prev, date: e.target.value }))}
            aria-label="Meeting date"
            className="px-2 py-1 text-xs bg-slate-800 border border-slate-700 rounded-md text-slate-100 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
            title="CSV columns: name, id, mail"
          >
            <Upload className="w-3.5 h-3.5" />
            People CSV
            <input type="file" accept=".csv,text/csv" onChange={handlePeopleCsv} hidden />
          </label>

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
            title="CSV columns: Jiranumber, title, status"
          >
            <Upload className="w-3.5 h-3.5" />
            JIRA CSV
            <input type="file" accept=".csv,text/csv" onChange={handleJiraCsv} hidden />
          </label>

          <label
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
            title="CSV columns: keyword, note (or 1 word per line)"
          >
            <Upload className="w-3.5 h-3.5" />
            Keywords CSV
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={handleKeywordsCsv}
              hidden
            />
          </label>

          <button
            type="button"
            onClick={loadDemoData}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Demo Data
          </button>

          <button
            type="button"
            onClick={handleClearNotes}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md cursor-pointer whitespace-nowrap transition-colors ${
              confirmClear
                ? 'bg-red-600 border-red-500 text-white hover:bg-red-700'
                : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {confirmClear ? 'Confirm Clear?' : 'New MoM'}
          </button>
        </div>
      </header>

      {/* 3-Column Workspace */}
      <main
        className={`flex-1 grid grid-cols-1 overflow-y-auto lg:overflow-hidden min-h-0 ${
          state.jiraCollapsed
            ? 'lg:grid-cols-[minmax(340px,1.15fr)_minmax(320px,0.95fr)_44px]'
            : 'lg:grid-cols-[minmax(340px,1.15fr)_minmax(320px,0.95fr)_285px]'
        }`}
      >
        {/* COLUMN 1: MD Toolbox + Raw Markdown Editor */}
        <section className="flex flex-col min-w-0 min-h-0 bg-white border-r border-slate-200">
          <MarkdownToolbox
            onApplyLineType={applyLineType}
            onIndent={indentLines}
            onWrapSelection={wrapSelection}
            onInsertSnippet={insertAtCursor}
            onInsertActionsTable={() => {
              const table = buildActionsTableMarkdown(state.markdown);
              if (!table) {
                showToast('No "- [ ] ..." or "- [x] ..." action items found.');
                return;
              }
              insertAtCursor(table);
            }}
            onInsertJiraLegend={() => {
              const legend = buildJiraLegendMarkdown(state.markdown, state.tickets);
              if (!legend) {
                showToast('No [TICKET-123] references found in notes.');
                return;
              }
              insertAtCursor(legend);
            }}
            isListening={isListening}
            voiceLang={voiceLang}
            onVoiceLangChange={setVoiceLang}
            onToggleVoice={toggleVoice}
            autocompleteEnabled={state.autocompleteEnabled}
            keywordCount={totalKeywordCount}
            onToggleAutocomplete={() =>
              setState((prev) => ({
                ...prev,
                autocompleteEnabled: !prev.autocompleteEnabled,
              }))
            }
          />

          {isListening && (
            <div className="px-3 py-1 text-xs text-blue-700 bg-blue-50 border-b border-blue-200 italic truncate">
              {interimText || 'Listening...'}
            </div>
          )}

          <div className="flex-1 flex flex-col min-h-0">
            <textarea
              ref={editorRef}
              value={state.markdown}
              onChange={(e) => {
                const ta = e.target;
                setState((prev) => ({ ...prev, markdown: ta.value }));
                updateCursorStats(ta, ta.value);
                detectInlineTrigger(ta);
              }}
              onKeyDown={handleEditorKeyDown}
              onClick={(e) => {
                updateCursorStats(e.currentTarget, e.currentTarget.value);
                detectInlineTrigger(e.currentTarget);
              }}
              onKeyUp={(e) => {
                updateCursorStats(e.currentTarget, e.currentTarget.value);
                if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
                  detectInlineTrigger(e.currentTarget);
                }
              }}
              spellCheck
              placeholder={`Start typing Markdown...\nTips:\n  @   auto-suggest Participants\n  [   auto-suggest JIRA tickets\n  //  Calendar date picker\n  Tab / Shift+Tab  indent / outdent (up to 4 levels)`}
              className="flex-1 w-full p-4 font-mono text-[13px] leading-relaxed text-slate-900 bg-white resize-none focus:outline-none"
              style={{ tabSize: 2 }}
            />

            <div className="px-3 py-1 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="truncate">
                <code className="font-mono text-slate-700">@</code> people ·{' '}
                <code className="font-mono text-slate-700">[</code> JIRA ·{' '}
                <code className="font-mono text-slate-700">//</code> calendar ·{' '}
                <code className="font-mono text-slate-700">Tab</code>/<code className="font-mono text-slate-700">Shift+Tab</code> 4 levels
              </span>
              <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap shrink-0">
                <span>Autosaved {lastSavedAt}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Ln {cursorStats.line} · {cursorStats.chars} ch
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* COLUMN 2: Live Rendered Markdown Preview & Export / Presenter Tab */}
        <section className="flex flex-col min-w-0 min-h-0 bg-white">
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Live Rendered Preview
            </h2>
            <div className="flex items-center gap-1.5 flex-wrap">
              <a
                href="?mode=presenter"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
                title="Open live presenter view in a second tab for another monitor"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Presenter Tab
              </a>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(buildRefinePrompt(state.markdown));
                    showToast('Copied AI Refine Prompt to clipboard');
                  } catch {
                    showToast('Could not access clipboard');
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                title="Copy an AI prompt that refines grammar & conciseness without changing structure or facts"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Refine
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(state.markdown);
                    showToast('Copied raw Markdown');
                  } catch {
                    showToast('Could not access clipboard');
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy MD
              </button>

              {/* Copy As Dropdown: Plain Text (Notepad), Formatted (Outlook), Confluence */}
              <div className="relative" data-copy-menu>
                <button
                  type="button"
                  onClick={() => setCopyMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                  aria-expanded={copyMenuOpen}
                >
                  Copy As
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>

                {copyMenuOpen && (
                  <div className="absolute right-0 mt-1 w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-40">
                    <button
                      type="button"
                      onClick={copyPlainText}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer flex flex-col"
                    >
                      <span className="font-semibold">Plain Text</span>
                      <span className="text-[11px] text-slate-500">Clean text for Notepad</span>
                    </button>
                    <button
                      type="button"
                      onClick={copyFormattedOutlook}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer flex flex-col"
                    >
                      <span className="font-semibold">Formatted Text</span>
                      <span className="text-[11px] text-slate-500">Rich HTML for Outlook / Word</span>
                    </button>
                    <button
                      type="button"
                      onClick={copyConfluence}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer flex flex-col"
                    >
                      <span className="font-semibold">Confluence Format</span>
                      <span className="text-[11px] text-slate-500">Atlassian Wiki Markup</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const slug = (state.title || 'mom').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  downloadTextFile(
                    `${state.date}-${slug}.md`,
                    state.markdown,
                    'text/markdown;charset=utf-8'
                  );
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .md
              </button>

              <button
                type="button"
                onClick={() => {
                  const slug = (state.title || 'mom').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  const htmlDoc = buildSinglePageHtml(
                    state.title,
                    state.date,
                    state.markdown,
                    state.people,
                    state.tickets
                  );
                  downloadTextFile(
                    `${state.date}-${slug}.html`,
                    htmlDoc,
                    'text/html;charset=utf-8'
                  );
                  showToast('Exported as editable one-page HTML');
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                title="Export meeting minutes as a standalone editable single-page HTML file"
              >
                <Download className="w-3.5 h-3.5" />
                .html
              </button>

              <button
                type="button"
                onClick={() => {
                  const actions = extractActionItems(state.markdown);
                  if (actions.length === 0) {
                    showToast('No "- [ ] ..." action items found to export.');
                    return;
                  }
                  const rows = [['Status', 'Action', 'Assignees', 'JIRA']];
                  actions.forEach((a) =>
                    rows.push([
                      a.status,
                      `"${a.text.replace(/"/g, '""')}"`,
                      `"${a.assignees}"`,
                      `"${a.jira}"`,
                    ])
                  );
                  downloadTextFile(
                    `${state.date}-action-items.csv`,
                    rows.map((r) => r.join(',')).join('\n'),
                    'text/csv;charset=utf-8'
                  );
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Actions CSV
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            <MarkdownRenderer
              markdown={state.markdown}
              collapsedKeys={previewCollapsedKeys}
              onToggleCollapse={togglePreviewCollapse}
              className="text-sm text-slate-800"
            />
          </div>
        </section>

        {/* COLUMN 3 (Rightmost): Always-Present Collapsible Sidebar (JIRA + Participants tabs) */}
        <RightSidebar
          activeTab={state.rightTab}
          onTabChange={(tab) => setState((prev) => ({ ...prev, rightTab: tab }))}
          collapsed={state.jiraCollapsed}
          onToggleCollapse={() =>
            setState((prev) => ({ ...prev, jiraCollapsed: !prev.jiraCollapsed }))
          }
          tickets={state.tickets}
          onInsertTicket={(num) => insertAtCursor(`[${num}] `)}
          people={state.people}
          onTogglePresent={(name) =>
            setState((prev) => ({
              ...prev,
              people: prev.people.map((p) =>
                p.name === name ? { ...p, present: !p.present } : p
              ),
            }))
          }
          onInsertMention={(name) => insertAtCursor(`@${name} `)}
          onInsertAttendeesList={() => {
            const attending = state.people.filter((p) => p.present).map((p) => p.name);
            if (attending.length === 0) {
              showToast('No attending participants selected.');
              return;
            }
            insertAtCursor(`- **Participants:** ${attending.join(', ')}\n`);
          }}
        />
      </main>

      {/* Inline Caret Popups (// Calendar, [ JIRA, @ People, Keyword Autocomplete) */}
      <InlinePopups
        popup={popup}
        tickets={state.tickets}
        people={state.people}
        keywordMatches={keywordMatches}
        onPickJira={handlePickJira}
        onPickPerson={handlePickPerson}
        onPickKeyword={handlePickKeyword}
        onPickDate={handlePickDate}
        onClose={closePopup}
      />

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
