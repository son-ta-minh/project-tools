import { JiraTicket, KeywordEntry, Person } from '../types';

/**
 * RFC-4180 compliant CSV parser handling quoted fields, escaped quotes, and UTF-8 BOM.
 */
export function parseCSV(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (c === '"' && next === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(field.trim());
        field = '';
      } else if (c === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some(Boolean)) rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (c === '\n' || c === '\r') {
        row.push(field.trim());
        if (row.some(Boolean)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += c;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some(Boolean)) rows.push(row);
  }

  return rows;
}

export function parsePeopleCSV(csvText: string): Person[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idxName = headers.findIndex((h) => ['name', 'fullname', 'participant'].includes(h));
  const idxId = headers.findIndex((h) => ['id', 'empid', 'userid', 'employeeid'].includes(h));
  const idxMail = headers.findIndex((h) => ['mail', 'email', 'emailaddress'].includes(h));

  const people: Person[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const name = cols[idxName >= 0 ? idxName : 0] || '';
    const id = cols[idxId >= 0 ? idxId : 1] || '';
    const mail = cols[idxMail >= 0 ? idxMail : 2] || '';
    if (name) {
      people.push({ name, id, mail, present: true });
    }
  }
  return people;
}

export function parseJiraCSV(csvText: string): JiraTicket[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const idxNum = headers.findIndex((h) =>
    ['jiranumber', 'jira', 'key', 'issuekey', 'ticket', 'number', 'id'].includes(h)
  );
  const idxTitle = headers.findIndex((h) => ['title', 'summary', 'subject', 'name'].includes(h));
  const idxStatus = headers.findIndex((h) => ['status', 'state'].includes(h));

  const tickets: JiraTicket[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const number = cols[idxNum >= 0 ? idxNum : 0] || '';
    const title = cols[idxTitle >= 0 ? idxTitle : 1] || '';
    const status = cols[idxStatus >= 0 ? idxStatus : 2] || 'Open';
    if (number) {
      tickets.push({ number, title, status });
    }
  }
  return tickets;
}

export function parseKeywordsCSV(csvText: string): KeywordEntry[] {
  const rows = parseCSV(csvText);
  if (rows.length === 0) return [];

  const firstHeaders = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const wordHeaders = ['keyword', 'keywords', 'word', 'words', 'term', 'terms', 'phrase', 'name', 'acronym', 'abbreviation'];
  const noteHeaders = ['description', 'meaning', 'definition', 'expansion', 'note', 'notes', 'category'];

  const idxWord = firstHeaders.findIndex((h) => wordHeaders.includes(h));
  const idxNote = firstHeaders.findIndex((h) => noteHeaders.includes(h));
  const hasHeader = idxWord >= 0 || idxNote >= 0;

  const startRow = hasHeader ? 1 : 0;
  const wordCol = idxWord >= 0 ? idxWord : 0;
  const noteCol = idxNote >= 0 ? idxNote : 1;

  const seen = new Set<string>();
  const keywords: KeywordEntry[] = [];

  for (let r = startRow; r < rows.length; r++) {
    const cols = rows[r];
    // If single-row multi-word comma-separated list without header, support all cells in the row
    if (!hasHeader && rows.length === 1 && cols.length > 2) {
      for (const cell of cols) {
        const w = cell.trim();
        const key = w.toLowerCase();
        if (w && !seen.has(key)) {
          seen.add(key);
          keywords.push({ word: w });
        }
      }
      continue;
    }

    const word = (cols[wordCol] || '').trim();
    const note = cols.length > noteCol ? (cols[noteCol] || '').trim() : '';
    const key = word.toLowerCase();
    if (word && !seen.has(key)) {
      seen.add(key);
      keywords.push(note ? { word, note } : { word });
    }
  }

  return keywords;
}

export interface KeywordIndex {
  twoChar: Map<string, { entry: KeywordEntry; lower: string }[]>;
  all: { entry: KeywordEntry; lower: string }[];
}

export function buildKeywordIndex(keywords: KeywordEntry[]): KeywordIndex {
  const twoChar = new Map<string, { entry: KeywordEntry; lower: string }[]>();
  const all: { entry: KeywordEntry; lower: string }[] = [];

  for (let i = 0; i < keywords.length; i++) {
    const entry = keywords[i];
    const lower = entry.word.toLowerCase();
    const item = { entry, lower };
    all.push(item);
    if (lower.length >= 2) {
      const bucketKey = lower.slice(0, 2);
      let list = twoChar.get(bucketKey);
      if (!list) {
        list = [];
        twoChar.set(bucketKey, list);
      }
      list.push(item);
    }
  }

  return { twoChar, all };
}

const MD_STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'also', 'always', 'among', 'another',
  'action', 'actions', 'around', 'because', 'been', 'before', 'being', 'below', 'between',
  'both', 'could', 'date', 'decision', 'decisions', 'discussion', 'does', 'doing', 'done',
  'down', 'during', 'each', 'even', 'every', 'from', 'further', 'have', 'having', 'here',
  'hers', 'herself', 'himself', 'into', 'item', 'items', 'itself', 'just', 'keep', 'know',
  'like', 'make', 'many', 'more', 'most', 'much', 'must', 'name', 'need', 'next', 'note',
  'notes', 'only', 'open', 'other', 'ours', 'ourselves', 'over', 'owner', 'participants',
  'question', 'questions', 'same', 'should', 'some', 'status', 'such', 'summary', 'table',
  'take', 'than', 'that', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these',
  'they', 'this', 'those', 'through', 'time', 'topic', 'under', 'until', 'very', 'want',
  'well', 'were', 'what', 'when', 'where', 'which', 'while', 'whom', 'will', 'with', 'would',
  'your', 'yours', 'yourself',
]);

export interface ExtractedMdKeywords {
  entries: KeywordEntry[];
  counts: Map<string, number>;
}

/**
 * Extracts reusable domain terms, identifiers (e.g. SoCModule, CentralGW),
 * acronyms, and meaningful words from the current Markdown content.
 */
export function extractKeywordsFromMarkdown(markdown: string): ExtractedMdKeywords {
  const counts = new Map<string, number>();
  const bestWord = new Map<string, string>();

  if (!markdown) {
    return { entries: [], counts };
  }

  // Strip URLs, JIRA ticket brackets, @mentions, and MD tag markers
  const cleaned = markdown
    .replace(/https?:\/\/[^\s)>\]]+/gi, ' ')
    .replace(/\[[A-Z][A-Z0-9_-]*-\d+\]/g, ' ')
    .replace(/@[A-Za-z0-9_.-]+/g, ' ')
    .replace(/\*\*\[(ACTION|DECISION|QUESTION)\]\*\*/gi, ' ');

  const tokenRe = /\b([A-Za-z][A-Za-z0-9_-]{2,})\b/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(cleaned)) !== null) {
    const raw = m[1].replace(/[-_]+$/, '');
    if (raw.length < 3) continue;

    const lower = raw.toLowerCase();
    const hasInternalUpper = /[a-z][A-Z]/.test(raw) || /[A-Z]{2,}[a-z]/.test(raw);
    const hasDigitOrSymbol = /[\d_-]/.test(raw);
    const isAcronym = raw.length >= 2 && raw.length <= 8 && /^[A-Z0-9]+$/.test(raw);

    if (!hasInternalUpper && !hasDigitOrSymbol && !isAcronym) {
      if (raw.length < 4 || MD_STOP_WORDS.has(lower)) {
        continue;
      }
    }

    counts.set(lower, (counts.get(lower) ?? 0) + 1);
    const existing = bestWord.get(lower);
    if (!existing) {
      bestWord.set(lower, raw);
    } else if (hasInternalUpper && !/[a-z][A-Z]/.test(existing)) {
      // Prefer mixed/CamelCase form when encountered
      bestWord.set(lower, raw);
    }
  }

  const entries: KeywordEntry[] = [];
  bestWord.forEach((word) => {
    entries.push({ word, note: 'From MD notes' });
  });

  return { entries, counts };
}

export function queryKeywordIndex(
  index: KeywordIndex,
  rawQuery: string,
  limit = 10
): KeywordEntry[] {
  const q = rawQuery.toLowerCase().trim();
  if (q.length < 2) return [];

  const results: KeywordEntry[] = [];
  const seen = new Set<string>();

  // 1. Fast O(1) bucket lookup for prefix matches
  const bucket = index.twoChar.get(q.slice(0, 2));
  if (bucket) {
    for (let i = 0; i < bucket.length; i++) {
      const item = bucket[i];
      if (item.lower.startsWith(q)) {
        results.push(item.entry);
        seen.add(item.lower);
        if (results.length >= limit) return results;
      }
    }
  }

  // 2. Fallback substring scan (capped for huge dictionaries)
  const maxScan = Math.min(index.all.length, 30000);
  for (let i = 0; i < maxScan; i++) {
    const item = index.all[i];
    if (!seen.has(item.lower) && item.lower.includes(q)) {
      results.push(item.entry);
      seen.add(item.lower);
      if (results.length >= limit) break;
    }
  }

  return results;
}

export function queryCombinedKeywordIndexes(
  csvIndex: KeywordIndex,
  mdIndex: KeywordIndex,
  mdCounts: Map<string, number>,
  rawQuery: string,
  limit = 10
): KeywordEntry[] {
  const q = rawQuery.toLowerCase().trim();
  if (q.length < 2) return [];

  const csvHits = queryKeywordIndex(csvIndex, q, limit);
  const results: KeywordEntry[] = [...csvHits];
  const seen = new Set(csvHits.map((k) => k.word.toLowerCase()));

  if (results.length < limit) {
    const mdHits = queryKeywordIndex(mdIndex, q, limit + 4);
    for (let i = 0; i < mdHits.length; i++) {
      const entry = mdHits[i];
      const lower = entry.word.toLowerCase();
      if (seen.has(lower)) continue;
      // Skip suggesting the exact single word currently being typed for the first time
      if (lower === q && (mdCounts.get(lower) ?? 0) <= 1) continue;
      results.push(entry);
      seen.add(lower);
      if (results.length >= limit) break;
    }
  }

  return results;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
