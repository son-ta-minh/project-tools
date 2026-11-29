import { JiraTicket } from '../types';

export function escapeHtml(str = ''): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(https?:\/\/|mailto:|\/|#)/i.test(trimmed)) {
    return trimmed;
  }
  return '#';
}

export function inlineMarkdown(escaped: string): string {
  return escaped
    // Inline code first
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Links [label](url)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, url: string) => {
      const safe = sanitizeUrl(url);
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    })
    // Semantic MoM tags
    .replace(/\*\*\[ACTION\]\*\*/g, '<span class="md-tag md-tag-action">ACTION</span>')
    .replace(/\*\*\[DECISION\]\*\*/g, '<span class="md-tag md-tag-decision">DECISION</span>')
    .replace(/\*\*\[QUESTION\]\*\*/g, '<span class="md-tag md-tag-question">QUESTION</span>')
    // Bold, Italic, Strikethrough
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    // JIRA Ticket keys in brackets [PROJ-123]
    .replace(/\[([A-Z][A-Z0-9]+-\d+)\]/gi, '<span class="md-tag md-tag-jira">$1</span>')
    // @Mention highlights
    .replace(
      /(^|\s)@([A-Za-z0-9_.-]+(?:\s[A-Za-z0-9_.-]+)?)(?=\s|$|[.,;:!?])/g,
      '$1<span class="md-tag md-tag-assignee">@$2</span>'
    );
}

export function markdownToHtml(md: string): string {
  const lines = md.split('\n');
  let html = '';
  const listStack: { type: 'ul' | 'ol'; indent: number }[] = [];
  let inTable = false;
  let inCode = false;
  let codeLines: string[] = [];

  const closeLists = (targetIndent = -1) => {
    while (listStack.length > 0 && listStack[listStack.length - 1].indent > targetIndent) {
      const top = listStack.pop()!;
      html += `</${top.type}>`;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];

    // Fenced code blocks
    if (rawLine.trim().startsWith('```')) {
      if (!inCode) {
        closeLists();
        if (inTable) {
          html += '</tbody></table>';
          inTable = false;
        }
        inCode = true;
        codeLines = [];
      } else {
        html += `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`;
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    // Markdown tables
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeLists();
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => escapeHtml(c.trim()));
      const nextLine = (lines[i + 1] || '').trim();
      if (!inTable && /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(nextLine)) {
        inTable = true;
        html +=
          '<table><thead><tr>' +
          cells.map((c) => `<th>${inlineMarkdown(c)}</th>`).join('') +
          '</tr></thead><tbody>';
        i++;
        continue;
      } else if (inTable) {
        html +=
          '<tr>' +
          cells.map((c) => `<td>${inlineMarkdown(c)}</td>`).join('') +
          '</tr>';
        continue;
      }
    } else if (inTable) {
      html += '</tbody></table>';
      inTable = false;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      closeLists();
      html += '<hr />';
      continue;
    }

    // Headings H1-H4
    const hMatch = rawLine.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      closeLists();
      const lvl = hMatch[1].length;
      html += `<h${lvl}>${inlineMarkdown(escapeHtml(hMatch[2]))}</h${lvl}>`;
      continue;
    }

    // Blockquote
    const bqMatch = rawLine.match(/^>\s?(.*)$/);
    if (bqMatch) {
      closeLists();
      html += `<blockquote>${inlineMarkdown(escapeHtml(bqMatch[1]))}</blockquote>`;
      continue;
    }

    // Unordered / Task list (supports multi-level indentation)
    const ulMatch = rawLine.match(/^(\s*)[-*+]\s+(.*)$/);
    if (ulMatch) {
      const indent = ulMatch[1].length;
      let content = ulMatch[2];
      let isTask = false;
      let checked = false;

      if (content.startsWith('[ ] ')) {
        isTask = true;
        content = content.slice(4);
      } else if (content.startsWith('[x] ') || content.startsWith('[X] ')) {
        isTask = true;
        checked = true;
        content = content.slice(4);
      }

      if (listStack.length === 0 || indent > listStack[listStack.length - 1].indent) {
        html += '<ul>';
        listStack.push({ type: 'ul', indent });
      } else if (indent < listStack[listStack.length - 1].indent) {
        closeLists(indent);
        if (listStack.length === 0 || listStack[listStack.length - 1].type !== 'ul') {
          html += '<ul>';
          listStack.push({ type: 'ul', indent });
        }
      } else if (listStack[listStack.length - 1].type !== 'ul') {
        closeLists(indent - 1);
        html += '<ul>';
        listStack.push({ type: 'ul', indent });
      }

      const renderedContent = inlineMarkdown(escapeHtml(content));
      if (isTask) {
        html += `<li class="task-item"><input type="checkbox" ${checked ? 'checked' : ''} disabled class="mt-1 accent-blue-600 shrink-0" /><span>${renderedContent}</span></li>`;
      } else {
        html += `<li>${renderedContent}</li>`;
      }
      continue;
    }

    // Ordered list
    const olMatch = rawLine.match(/^(\s*)\d+\.\s+(.*)$/);
    if (olMatch) {
      const indent = olMatch[1].length;
      if (listStack.length === 0 || indent > listStack[listStack.length - 1].indent) {
        html += '<ol>';
        listStack.push({ type: 'ol', indent });
      } else if (indent < listStack[listStack.length - 1].indent) {
        closeLists(indent);
        if (listStack.length === 0 || listStack[listStack.length - 1].type !== 'ol') {
          html += '<ol>';
          listStack.push({ type: 'ol', indent });
        }
      }
      html += `<li>${inlineMarkdown(escapeHtml(olMatch[2]))}</li>`;
      continue;
    }

    closeLists();
    if (trimmed !== '') {
      html += `<p>${inlineMarkdown(escapeHtml(rawLine))}</p>`;
    }
  }

  if (inCode) {
    html += `<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`;
  }
  if (inTable) {
    html += '</tbody></table>';
  }
  closeLists();
  return html;
}

export interface MarkdownSection {
  key: string;
  level: number; // 0 for preamble before first heading, 1..4 for H1..H4
  headingText: string;
  headingHtml: string;
  bodyHtml: string;
}

/**
 * Splits Markdown into heading-scoped sections with stable keys (h{level}:{slug}:{occurrence})
 * so collapse state is preserved even when new content is added or edited elsewhere.
 */
export function parseMarkdownSections(md: string): MarkdownSection[] {
  const lines = md.split('\n');
  const rawSections: {
    level: number;
    headingText: string;
    bodyLines: string[];
  }[] = [];

  let current = {
    level: 0,
    headingText: '',
    bodyLines: [] as string[],
  };
  let inCode = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      current.bodyLines.push(line);
      continue;
    }
    if (!inCode) {
      const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
      if (hMatch) {
        if (current.level > 0 || current.bodyLines.some((l) => l.trim() !== '')) {
          rawSections.push(current);
        }
        current = {
          level: hMatch[1].length,
          headingText: hMatch[2].trim(),
          bodyLines: [],
        };
        continue;
      }
    }
    current.bodyLines.push(line);
  }

  if (current.level > 0 || current.bodyLines.some((l) => l.trim() !== '') || rawSections.length === 0) {
    rawSections.push(current);
  }

  const seenCounts = new Map<string, number>();

  return rawSections.map((sec) => {
    const slug =
      sec.level === 0
        ? 'preamble'
        : sec.headingText
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'heading';
    const baseKey = `h${sec.level}:${slug}`;
    const count = seenCounts.get(baseKey) ?? 0;
    seenCounts.set(baseKey, count + 1);
    const key = `${baseKey}:${count}`;

    return {
      key,
      level: sec.level,
      headingText: sec.headingText,
      headingHtml: sec.level > 0 ? inlineMarkdown(escapeHtml(sec.headingText)) : '',
      bodyHtml: markdownToHtml(sec.bodyLines.join('\n')),
    };
  });
}

/**
 * Plain Text converter for Notepad / raw text editors.
 */
export function markdownToPlainText(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('----------------------------------------');
      continue;
    }

    // Table separator row -> skip
    if (/^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed)) {
      continue;
    }

    // Table data row -> tab-separated clean text
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => stripInlineMarkdown(c.trim()));
      out.push(cells.join(' | '));
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      const text = stripInlineMarkdown(hMatch[2]);
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      out.push(hMatch[1].length === 1 ? text.toUpperCase() : text);
      if (hMatch[1].length <= 2) {
        out.push((hMatch[1].length === 1 ? '=' : '-').repeat(Math.min(60, Math.max(4, text.length))));
      }
      continue;
    }

    // Task checkboxes & bullets
    let processed = line
      .replace(/^(\s*)[-*+]\s+\[ \]\s+/, '$1[ ] ')
      .replace(/^(\s*)[-*+]\s+\[[xX]\]\s+/, '$1[x] ')
      .replace(/^(\s*)[-*+]\s+/, '$1• ')
      .replace(/^>\s?/, '  > ');

    processed = stripInlineMarkdown(processed);
    out.push(processed);
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*\[(ACTION|DECISION|QUESTION)\]\*\*/g, '[$1]')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

/**
 * Rich inline-styled HTML for pasting cleanly into Microsoft Outlook / Word / Teams.
 */
export function markdownToOutlookHtml(md: string): string {
  let html = markdownToHtml(md);

  // Replace CSS classes with Outlook-compatible inline styles
  html = html
    .replace(/<h1>/g, '<h1 style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:20pt;font-weight:700;color:#0f172a;border-bottom:2px solid #cbd5e1;padding-bottom:4px;margin:0 0 10px 0;">')
    .replace(/<h2>/g, '<h2 style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:15pt;font-weight:700;color:#1e293b;border-bottom:1px solid #e2e8f0;padding-bottom:3px;margin:16px 0 8px 0;">')
    .replace(/<h3>/g, '<h3 style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:12.5pt;font-weight:700;color:#1e293b;margin:12px 0 6px 0;">')
    .replace(/<h4>/g, '<h4 style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;font-weight:700;color:#475569;margin:10px 0 4px 0;">')
    .replace(/<p>/g, '<p style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#1e293b;margin:4px 0;">')
    .replace(/<ul>/g, '<ul style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;color:#1e293b;margin:4px 0 4px 18px;padding-left:14px;">')
    .replace(/<ol>/g, '<ol style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;color:#1e293b;margin:4px 0 4px 18px;padding-left:14px;">')
    .replace(/<li>/g, '<li style="margin:3px 0;">')
    .replace(/<li class="task-item"><input type="checkbox" checked disabled class="mt-1 accent-blue-600 shrink-0" \/><span>/g, '<li style="list-style-type:none;margin:3px 0;">&#9745; <span>')
    .replace(/<li class="task-item"><input type="checkbox" disabled class="mt-1 accent-blue-600 shrink-0" \/><span>/g, '<li style="list-style-type:none;margin:3px 0;">&#9744; <span>')
    .replace(/<blockquote>/g, '<blockquote style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;color:#475569;background-color:#f8fafc;border:1px solid #cbd5e1;padding:8px 12px;margin:8px 0;">')
    .replace(/<pre><code>/g, '<pre style="font-family:Consolas,Courier New,monospace;font-size:10pt;background-color:#f1f5f9;color:#0f172a;padding:10px;border:1px solid #cbd5e1;margin:8px 0;"><code>')
    .replace(/<code>/g, '<code style="font-family:Consolas,Courier New,monospace;font-size:10pt;background-color:#f1f5f9;padding:1px 4px;">')
    .replace(/<table>/g, '<table style="border-collapse:collapse;width:100%;font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:10.5pt;margin:8px 0;">')
    .replace(/<th>/g, '<th style="border:1px solid #cbd5e1;background-color:#f1f5f9;font-weight:700;padding:6px 8px;text-align:left;">')
    .replace(/<td>/g, '<td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">')
    .replace(/<span class="md-tag md-tag-action">/g, '<span style="background-color:#fef3c7;color:#92400e;font-weight:700;padding:1px 5px;font-size:9.5pt;">')
    .replace(/<span class="md-tag md-tag-decision">/g, '<span style="background-color:#dcfce7;color:#166534;font-weight:700;padding:1px 5px;font-size:9.5pt;">')
    .replace(/<span class="md-tag md-tag-question">/g, '<span style="background-color:#f3e8ff;color:#6b21a8;font-weight:700;padding:1px 5px;font-size:9.5pt;">')
    .replace(/<span class="md-tag md-tag-jira">/g, '<span style="background-color:#dbeafe;color:#1e40af;font-family:Consolas,monospace;font-weight:700;padding:1px 5px;font-size:9.5pt;">')
    .replace(/<span class="md-tag md-tag-assignee">/g, '<span style="background-color:#e2e8f0;color:#0f172a;font-weight:600;padding:1px 5px;font-size:9.5pt;">');

  return `<div style="font-family:Calibri,Segoe UI,Arial,sans-serif;font-size:11pt;color:#1e293b;">${html}</div>`;
}

/**
 * Converts Markdown into Atlassian Confluence Wiki Markup.
 */
export function markdownToConfluence(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false;
  let inTable = false;

  const convertInline = (text: string): string => {
    return text
      .replace(/`([^`]+)`/g, '{{$1}}')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '[$1|$2]')
      .replace(/\*\*\[ACTION\]\*\*/g, '{status:colour=Yellow|title=ACTION}')
      .replace(/\*\*\[DECISION\]\*\*/g, '{status:colour=Green|title=DECISION}')
      .replace(/\*\*\[QUESTION\]\*\*/g, '{status:colour=Purple|title=QUESTION}')
      .replace(/\*\*([^*]+)\*\*/g, '*$1*')
      .replace(/(^|[^*])\*([^*]+)\*([^*]|$)/g, '$1_$2_$3')
      .replace(/~~([^~]+)~~/g, '-$1-');
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      if (!inCode) {
        const lang = trimmed.slice(3).trim();
        out.push(lang ? `{code:language=${lang}}` : '{code}');
        inCode = true;
      } else {
        out.push('{code}');
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }

    // Tables
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => convertInline(c.trim()));
      const nextLine = (lines[i + 1] || '').trim();
      if (!inTable && /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(nextLine)) {
        inTable = true;
        out.push(`|| ${cells.join(' || ')} ||`);
        i++;
        continue;
      } else if (inTable) {
        out.push(`| ${cells.join(' | ')} |`);
        continue;
      }
    } else if (inTable) {
      inTable = false;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('----');
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      out.push(`h${hMatch[1].length}. ${convertInline(hMatch[2])}`);
      continue;
    }

    // Blockquote
    const bqMatch = line.match(/^>\s?(.*)$/);
    if (bqMatch) {
      out.push(`{quote}${convertInline(bqMatch[1])}{quote}`);
      continue;
    }

    // Unordered / Task list (convert indent spaces to Confluence *, **, ***, ****)
    const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
    if (ulMatch) {
      const depth = Math.min(4, Math.floor(ulMatch[1].length / 2) + 1);
      const stars = '*'.repeat(depth);
      let content = ulMatch[2];
      if (content.startsWith('[ ] ')) {
        content = `( ) ${content.slice(4)}`;
      } else if (content.startsWith('[x] ') || content.startsWith('[X] ')) {
        content = `(/) ${content.slice(4)}`;
      }
      out.push(`${stars} ${convertInline(content)}`);
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);
    if (olMatch) {
      const depth = Math.min(4, Math.floor(olMatch[1].length / 2) + 1);
      const hashes = '#'.repeat(depth);
      out.push(`${hashes} ${convertInline(olMatch[2])}`);
      continue;
    }

    out.push(convertInline(line));
  }

  if (inCode) out.push('{code}');
  return out.join('\n');
}

export interface ExtractedAction {
  status: 'Open' | 'Done';
  text: string;
  assignees: string;
  jira: string;
}

export function extractActionItems(markdown: string): ExtractedAction[] {
  const actions: ExtractedAction[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (match) {
      const done = match[1].toLowerCase() === 'x';
      const rawText = match[2].replace(/\*\*\[ACTION\]\*\*\s*/g, '').trim();
      const assignees = (rawText.match(/@([A-Za-z0-9_.-]+(?:\s[A-Za-z0-9_.-]+)?)/g) || [])
        .map((s) => s.slice(1))
        .join(', ');
      const jira = (rawText.match(/\[([A-Z][A-Z0-9]+-\d+)\]/gi) || [])
        .map((s) => s.slice(1, -1))
        .join(', ');
      actions.push({
        status: done ? 'Done' : 'Open',
        text: rawText,
        assignees: assignees || '-',
        jira: jira || '-',
      });
    }
  }
  return actions;
}

export function buildActionsTableMarkdown(markdown: string): string | null {
  const actions = extractActionItems(markdown);
  if (actions.length === 0) return null;
  const rows = [
    '\n## Action Items Summary\n',
    '| Status | Action Item | Assignee(s) | JIRA |',
    '| --- | --- | --- | --- |',
  ];
  for (const a of actions) {
    rows.push(
      `| ${a.status} | ${a.text.replace(/\|/g, '\\|')} | ${a.assignees} | ${a.jira} |`
    );
  }
  return rows.join('\n') + '\n';
}

export function buildJiraLegendMarkdown(markdown: string, tickets: JiraTicket[]): string | null {
  const matches = markdown.match(/\[([A-Z][A-Z0-9]+-\d+)\]/gi) || [];
  const uniqueKeys = [...new Set(matches.map((m) => m.slice(1, -1).toUpperCase()))];
  if (uniqueKeys.length === 0) return null;

  const lines = ['\n## Referenced JIRA Tickets\n'];
  for (const key of uniqueKeys) {
    const found = tickets.find((t) => t.number.toUpperCase() === key);
    if (found) {
      lines.push(`- **[${found.number}]** (${found.status}): ${found.title}`);
    } else {
      lines.push(`- **[${key}]**`);
    }
  }
  return lines.join('\n') + '\n';
}

/**
 * Generates a fully editable, self-contained, offline-ready single-page HTML file.
 * Includes View/Edit mode toggle, Markdown toolbox, 4-level Tab indentation,
 * collapsible Topics/Headers, embedded People/JIRA quick-inserts, and Save Updated .html/.md.
 */
export function buildSinglePageHtml(
  title: string,
  date: string,
  markdown: string,
  people: { name: string; id: string; mail: string }[] = [],
  tickets: JiraTicket[] = []
): string {
  const safeTitle = escapeHtml(title || 'Meeting Minutes');
  const safeDate = escapeHtml(date || '');
  const payloadJson = JSON.stringify({
    title: title || 'Meeting Minutes',
    date: date || '',
    markdown: markdown || '',
    people: people.map((p) => ({ name: p.name, id: p.id, mail: p.mail })),
    tickets: tickets.map((t) => ({ number: t.number, title: t.title, status: t.status })),
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}${safeDate ? ` (${safeDate})` : ''}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: #f8fafc;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.6;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      background: #0f172a;
      color: #f8fafc;
      padding: 8px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      border-bottom: 1px solid #1e293b;
    }
    .title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      min-width: 220px;
    }
    .title-input {
      background: #1e293b;
      border: 1px solid #334155;
      color: #ffffff;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 13px;
      font-weight: 600;
      flex: 1;
      max-width: 340px;
      display: none;
    }
    body.editing .title-input { display: inline-block; }
    body.editing .title-label { display: none; }
    .date-input {
      background: #1e293b;
      border: 1px solid #334155;
      color: #e2e8f0;
      border-radius: 6px;
      padding: 3px 8px;
      font-size: 12px;
      display: none;
    }
    body.editing .date-input { display: inline-block; }
    body.editing .date-label { display: none; }
    .toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .btn {
      border: 1px solid #334155;
      background: #1e293b;
      color: #f8fafc;
      padding: 5px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: #334155; }
    .btn-primary { background: #2563eb; border-color: #2563eb; color: #ffffff; }
    .btn-primary:hover { background: #1d4ed8; }
    .workspace {
      max-width: 900px;
      margin: 24px auto 48px;
      padding: 0 16px;
    }
    body.editing .workspace {
      max-width: 100%;
      margin: 0;
      padding: 0;
      height: calc(100vh - 49px);
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    @media (max-width: 900px) {
      body.editing .workspace { grid-template-columns: 1fr; height: auto; }
    }
    .editor-pane {
      display: none;
      flex-direction: column;
      background: #ffffff;
      border-right: 1px solid #e2e8f0;
      min-height: 0;
    }
    body.editing .editor-pane { display: flex; }
    .md-toolbox {
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      padding: 6px 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .tbtn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      padding: 3px 8px;
      border-radius: 5px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .tbtn:hover { background: #eff6ff; border-color: #60a5fa; color: #1d4ed8; }
    .quick-select {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      padding: 3px 6px;
      border-radius: 5px;
      font-size: 11.5px;
      max-width: 150px;
    }
    .raw-editor {
      flex: 1;
      width: 100%;
      border: none;
      outline: none;
      resize: none;
      padding: 16px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      line-height: 1.6;
      color: #0f172a;
      tab-size: 2;
      min-height: 360px;
    }
    .editor-status {
      padding: 4px 12px;
      font-size: 11px;
      color: #64748b;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
    }
    .preview-pane {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 34px 40px;
    }
    body.editing .preview-pane {
      border: none;
      border-radius: 0;
      padding: 24px 30px;
      overflow-y: auto;
    }
    .sec-head { margin: 0; }
    .toggle-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      border: none;
      padding: 0;
      font: inherit;
      color: inherit;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    .toggle-btn:hover { color: #2563eb; }
    .chev { font-size: 0.8em; color: #94a3b8; width: 14px; display: inline-block; transition: transform 0.15s; }
    .sec.collapsed > .sec-head .chev { transform: rotate(-90deg); }
    .sec.collapsed > .sec-body { display: none; }
    .hidden-by-parent { display: none !important; }
    h1.sec-head { font-size: 1.5rem; font-weight: 700; padding-bottom: 8px; margin-bottom: 14px; border-bottom: 1px solid #e2e8f0; }
    h2.sec-head { font-size: 1.15rem; font-weight: 700; margin: 20px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #f1f5f9; }
    h3.sec-head { font-size: 1rem; font-weight: 600; margin: 14px 0 6px; }
    h4.sec-head { font-size: 0.92rem; font-weight: 600; margin: 10px 0 4px; color: #475569; }
    p { margin: 7px 0; }
    ul, ol { margin: 5px 0; padding-left: 22px; }
    ul { list-style-type: disc; }
    ul ul { list-style-type: circle; }
    ul ul ul { list-style-type: square; }
    li { margin: 4px 0; }
    li.task-item { list-style-type: none; margin-left: -18px; display: flex; align-items: flex-start; gap: 7px; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.86em;
      background: #f1f5f9;
      padding: 1px 5px;
      border-radius: 4px;
    }
    pre {
      background: #0f172a;
      color: #e2e8f0;
      padding: 12px 14px;
      border-radius: 8px;
      overflow-x: auto;
      font-size: 0.85em;
      line-height: 1.5;
    }
    pre code { background: transparent; color: inherit; padding: 0; }
    blockquote {
      margin: 10px 0;
      padding: 8px 14px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #475569;
    }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 14px 0; }
    table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 0.9em; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 10px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 600; }
    a { color: #2563eb; }
    .md-tag { display: inline-block; font-weight: 600; font-size: 0.78em; padding: 1px 6px; border-radius: 4px; }
    .md-tag-action { background: #fef3c7; color: #92400e; }
    .md-tag-decision { background: #dcfce7; color: #166534; }
    .md-tag-question { background: #f3e8ff; color: #6b21a8; }
    .md-tag-jira { background: #dbeafe; color: #1e40af; font-family: ui-monospace, monospace; }
    .md-tag-assignee { background: #e2e8f0; color: #0f172a; }
    .toast {
      position: fixed;
      bottom: 16px;
      right: 16px;
      background: #0f172a;
      color: #ffffff;
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      display: none;
      z-index: 100;
    }
    @media print {
      body { background: #ffffff; }
      .topbar, .editor-pane, .toast { display: none !important; }
      .workspace { max-width: 100%; margin: 0; padding: 0; display: block !important; }
      .preview-pane { border: none; padding: 0; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="title-wrap">
      <strong class="title-label" id="titleLabel">${safeTitle}</strong>
      <span class="date-label" id="dateLabel" style="color:#94a3b8;font-size:12px;">${safeDate}</span>
      <input id="titleInput" class="title-input" type="text" placeholder="Meeting Title..." />
      <input id="dateInput" class="date-input" type="date" />
    </div>
    <div class="toolbar">
      <button type="button" class="btn btn-primary" id="toggleEditBtn">Edit</button>
      <button type="button" class="btn" id="expandAllBtn">Expand All</button>
      <button type="button" class="btn" id="collapseTopicsBtn">Collapse Topics</button>
      <button type="button" class="btn" id="copyMdBtn">Copy MD</button>
      <button type="button" class="btn" id="saveMdBtn">Download .md</button>
      <button type="button" class="btn" id="saveHtmlBtn">Save .html</button>
      <button type="button" class="btn" onclick="window.print()">Print / PDF</button>
    </div>
  </header>

  <main class="workspace">
    <section class="editor-pane">
      <div class="md-toolbox">
        <button type="button" class="tbtn" data-line="note">Note</button>
        <button type="button" class="tbtn" data-line="topic">Topic</button>
        <button type="button" class="tbtn" data-line="action">Action</button>
        <button type="button" class="tbtn" data-line="done">Done</button>
        <button type="button" class="tbtn" data-line="decision">Decision</button>
        <button type="button" class="tbtn" data-line="question">Question</button>
        <button type="button" class="tbtn" id="outdentBtn">L-</button>
        <button type="button" class="tbtn" id="indentBtn">L+</button>
        <button type="button" class="tbtn" data-wrap="**,**"><b>B</b></button>
        <button type="button" class="tbtn" data-wrap="*,*"><i>I</i></button>
        <button type="button" class="tbtn" data-wrap="\`,\`">Code</button>
        <button type="button" class="tbtn" id="tableBtn">Table</button>
        <select id="peoplePick" class="quick-select" style="display:none;"><option value="">+ @Person...</option></select>
        <select id="jiraPick" class="quick-select" style="display:none;"><option value="">+ [JIRA]...</option></select>
      </div>
      <textarea id="rawEditor" class="raw-editor" spellcheck="true"></textarea>
      <div class="editor-status">
        <span>Tab / Shift+Tab: 4 levels &middot; Enter: continue list</span>
        <span id="autosaveInfo">Ready</span>
      </div>
    </section>

    <section class="preview-pane" id="previewPane"></section>
  </main>

  <div id="toast" class="toast"></div>
  <script id="mom-data" type="application/json">${payloadJson}</${'script'}>
  <script>
    (function () {
      var dataEl = document.getElementById('mom-data');
      var docState = JSON.parse(dataEl.textContent || '{}');
      var storageKey = 'minutedesk_exported_doc_' + (docState.title || 'mom').toLowerCase().replace(/[^a-z0-9]+/g, '_');
      var collapsedKeys = new Set();
      var isEditing = false;

      try {
        var saved = localStorage.getItem(storageKey);
        if (saved) {
          var parsed = JSON.parse(saved);
          if (parsed && typeof parsed.markdown === 'string') {
            docState.markdown = parsed.markdown;
            if (parsed.title) docState.title = parsed.title;
            if (parsed.date) docState.date = parsed.date;
          }
        }
      } catch (e) {}

      var rawEditor = document.getElementById('rawEditor');
      var previewPane = document.getElementById('previewPane');
      var titleInput = document.getElementById('titleInput');
      var dateInput = document.getElementById('dateInput');
      var titleLabel = document.getElementById('titleLabel');
      var dateLabel = document.getElementById('dateLabel');
      var toggleEditBtn = document.getElementById('toggleEditBtn');
      var autosaveInfo = document.getElementById('autosaveInfo');

      function showToast(msg) {
        var el = document.getElementById('toast');
        el.textContent = msg;
        el.style.display = 'block';
        clearTimeout(el._t);
        el._t = setTimeout(function () { el.style.display = 'none'; }, 2400);
      }

      function esc(str) {
        return String(str || '')
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      }

      function inlineMd(escaped) {
        return escaped
          .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
          .replace(/\\[([^\\]]+)\\]\\(([^)]+)\\)/g, function (_m, lbl, url) {
            var safe = /^(https?:\\/\\/|mailto:|\\/|#)/i.test(url.trim()) ? url.trim() : '#';
            return '<a href="' + safe + '" target="_blank" rel="noopener noreferrer">' + lbl + '</a>';
          })
          .replace(/\\*\\*\\[ACTION\\]\\*\\*/g, '<span class="md-tag md-tag-action">ACTION</span>')
          .replace(/\\*\\*\\[DECISION\\]\\*\\*/g, '<span class="md-tag md-tag-decision">DECISION</span>')
          .replace(/\\*\\*\\[QUESTION\\]\\*\\*/g, '<span class="md-tag md-tag-question">QUESTION</span>')
          .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
          .replace(/\\*([^*]+)\\*/g, '<em>$1</em>')
          .replace(/~~([^~]+)~~/g, '<del>$1</del>')
          .replace(/\\[([A-Z][A-Z0-9]+-\\d+)\\]/gi, '<span class="md-tag md-tag-jira">$1</span>')
          .replace(/(^|\\s)@([A-Za-z0-9_.-]+(?:\\s[A-Za-z0-9_.-]+)?)(?=\\s|$|[.,;:!?])/g, '$1<span class="md-tag md-tag-assignee">@$2</span>');
      }

      function mdToHtml(md) {
        var lines = (md || '').split('\\n');
        var html = '', stack = [], inTable = false, inCode = false, codeLines = [];
        function closeLists(target) {
          while (stack.length && stack[stack.length - 1].indent > target) {
            html += '</' + stack.pop().type + '>';
          }
        }
        for (var i = 0; i < lines.length; i++) {
          var raw = lines[i], trimmed = raw.trim();
          if (trimmed.indexOf('\`\`\`') === 0) {
            if (!inCode) { closeLists(-1); if (inTable) { html += '</tbody></table>'; inTable = false; } inCode = true; codeLines = []; }
            else { html += '<pre><code>' + esc(codeLines.join('\\n')) + '</code></pre>'; inCode = false; }
            continue;
          }
          if (inCode) { codeLines.push(raw); continue; }
          if (trimmed[0] === '|' && trimmed[trimmed.length - 1] === '|') {
            closeLists(-1);
            var cells = trimmed.slice(1, -1).split('|').map(function (c) { return esc(c.trim()); });
            var next = (lines[i + 1] || '').trim();
            if (!inTable && /^\\|?(\\s*:?-+:?\\s*\\|)+\\s*:?-+:?\\s*\\|?$/.test(next)) {
              inTable = true;
              html += '<table><thead><tr>' + cells.map(function (c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>';
              i++; continue;
            } else if (inTable) {
              html += '<tr>' + cells.map(function (c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>';
              continue;
            }
          } else if (inTable) { html += '</tbody></table>'; inTable = false; }
          if (/^(-{3,}|\\*{3,}|_{3,})$/.test(trimmed)) { closeLists(-1); html += '<hr />'; continue; }
          var hM = raw.match(/^(#{1,4})\\s+(.*)$/);
          if (hM) { closeLists(-1); html += '<h' + hM[1].length + '>' + inlineMd(esc(hM[2])) + '</h' + hM[1].length + '>'; continue; }
          var bM = raw.match(/^>\\s?(.*)$/);
          if (bM) { closeLists(-1); html += '<blockquote>' + inlineMd(esc(bM[1])) + '</blockquote>'; continue; }
          var uM = raw.match(/^(\\s*)[-*+]\\s+(.*)$/);
          if (uM) {
            var indent = uM[1].length, content = uM[2], isTask = false, chk = false;
            if (content.indexOf('[ ] ') === 0) { isTask = true; content = content.slice(4); }
            else if (content.indexOf('[x] ') === 0 || content.indexOf('[X] ') === 0) { isTask = true; chk = true; content = content.slice(4); }
            if (!stack.length || indent > stack[stack.length - 1].indent) { html += '<ul>'; stack.push({ type: 'ul', indent: indent }); }
            else if (indent < stack[stack.length - 1].indent) { closeLists(indent); if (!stack.length) { html += '<ul>'; stack.push({ type: 'ul', indent: indent }); } }
            var cHtml = inlineMd(esc(content));
            html += isTask ? '<li class="task-item"><input type="checkbox" ' + (chk ? 'checked ' : '') + 'disabled /><span>' + cHtml + '</span></li>' : '<li>' + cHtml + '</li>';
            continue;
          }
          var oM = raw.match(/^(\\s*)\\d+\\.\\s+(.*)$/);
          if (oM) {
            var oInd = oM[1].length;
            if (!stack.length || oInd > stack[stack.length - 1].indent) { html += '<ol>'; stack.push({ type: 'ol', indent: oInd }); }
            else if (oInd < stack[stack.length - 1].indent) { closeLists(oInd); if (!stack.length) { html += '<ol>'; stack.push({ type: 'ol', indent: oInd }); } }
            html += '<li>' + inlineMd(esc(oM[2])) + '</li>'; continue;
          }
          closeLists(-1);
          if (trimmed) html += '<p>' + inlineMd(esc(raw)) + '</p>';
        }
        if (inCode) html += '<pre><code>' + esc(codeLines.join('\\n')) + '</code></pre>';
        if (inTable) html += '</tbody></table>';
        closeLists(-1);
        return html;
      }

      function parseSections(md) {
        var lines = (md || '').split('\\n'), secs = [], cur = { level: 0, text: '', lines: [] }, inCode = false;
        lines.forEach(function (line) {
          if (line.trim().indexOf('\`\`\`') === 0) { inCode = !inCode; cur.lines.push(line); return; }
          if (!inCode) {
            var hM = line.match(/^(#{1,4})\\s+(.*)$/);
            if (hM) {
              if (cur.level > 0 || cur.lines.some(function (l) { return l.trim() !== ''; })) secs.push(cur);
              cur = { level: hM[1].length, text: hM[2].trim(), lines: [] };
              return;
            }
          }
          cur.lines.push(line);
        });
        if (cur.level > 0 || cur.lines.some(function (l) { return l.trim() !== ''; }) || !secs.length) secs.push(cur);
        var seen = {};
        return secs.map(function (s) {
          var slug = s.level === 0 ? 'preamble' : (s.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'heading');
          var base = 'h' + s.level + ':' + slug;
          var cnt = seen[base] || 0;
          seen[base] = cnt + 1;
          return { key: base + ':' + cnt, level: s.level, text: s.text, bodyHtml: mdToHtml(s.lines.join('\\n')) };
        });
      }

      function renderPreview() {
        var secs = parseSections(docState.markdown);
        var hiddenAbove = null;
        previewPane.innerHTML = secs.map(function (s) {
          if (hiddenAbove !== null) {
            if (s.level === 0 || s.level > hiddenAbove) return '';
            hiddenAbove = null;
          }
          var isCol = s.level > 0 && collapsedKeys.has(s.key);
          if (isCol) hiddenAbove = s.level;
          if (s.level === 0) return '<div>' + s.bodyHtml + '</div>';
          var tag = 'h' + s.level;
          return '<section class="sec ' + (isCol ? 'collapsed' : '') + '" data-key="' + esc(s.key) + '">' +
            '<' + tag + ' class="sec-head"><button type="button" class="toggle-btn" aria-expanded="' + (!isCol) + '">' +
            '<span class="chev">&#9662;</span><span>' + inlineMd(esc(s.text)) + '</span></button></' + tag + '>' +
            '<div class="sec-body">' + s.bodyHtml + '</div></section>';
        }).join('');

        previewPane.querySelectorAll('.toggle-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var key = btn.closest('section.sec').getAttribute('data-key');
            if (collapsedKeys.has(key)) collapsedKeys.delete(key); else collapsedKeys.add(key);
            renderPreview();
          });
        });
      }

      function saveLocal() {
        try {
          localStorage.setItem(storageKey, JSON.stringify({ title: docState.title, date: docState.date, markdown: docState.markdown }));
          autosaveInfo.textContent = 'Autosaved ' + new Date().toLocaleTimeString();
        } catch (e) {}
      }

      function setMd(next, s, e) {
        docState.markdown = next;
        rawEditor.value = next;
        rawEditor.focus();
        if (s !== undefined) rawEditor.setSelectionRange(s, e !== undefined ? e : s);
        saveLocal();
        renderPreview();
      }

      function insertAt(txt) {
        var s = rawEditor.selectionStart, e = rawEditor.selectionEnd, v = rawEditor.value;
        setMd(v.slice(0, s) + txt + v.slice(e), s + txt.length, s + txt.length);
      }

      function applyLine(type) {
        var v = rawEditor.value, s = rawEditor.selectionStart, e = rawEditor.selectionEnd;
        var ls = v.lastIndexOf('\\n', s - 1) + 1, le = v.indexOf('\\n', e); if (le === -1) le = v.length;
        var map = { note: '- ', topic: '## ', action: '- [ ] **[ACTION]** ', done: '- [x] **[ACTION]** ', decision: '- **[DECISION]** ', question: '- **[QUESTION]** ' };
        var pfx = map[type] || '- ';
        var upd = v.slice(ls, le).split('\\n').map(function (ln) {
          var ind = type === 'topic' ? '' : (ln.match(/^(\\s*)/)[1] || '');
          var str = ln.replace(/^\\s*/, '').replace(/^(#{1,4}\\s+|\\>\\s+|- \\[[ xX]\\] \\*\\*\\[ACTION\\]\\*\\* |- \\[[ xX]\\] |- \\*\\*\\[(DECISION|QUESTION)\\]\\*\\* |- |\\* |\\d+\\.\\s+)/, '');
          return ind + pfx + str;
        }).join('\\n');
        setMd(v.slice(0, ls) + upd + v.slice(le), ls + upd.length, ls + upd.length);
      }

      function indent(delta) {
        var v = rawEditor.value, s = rawEditor.selectionStart, e = rawEditor.selectionEnd;
        var ls = v.lastIndexOf('\\n', s - 1) + 1, le = v.indexOf('\\n', e); if (le === -1) le = v.length;
        var upd = v.slice(ls, le).split('\\n').map(function (ln) {
          var cur = (ln.match(/^ */)[0] || '').length;
          return ' '.repeat(Math.max(0, Math.min(6, cur + delta))) + ln.slice(cur);
        }).join('\\n');
        setMd(v.slice(0, ls) + upd + v.slice(le), ls, ls + upd.length);
      }

      // Initialize UI
      rawEditor.value = docState.markdown || '';
      titleInput.value = docState.title || '';
      dateInput.value = docState.date || '';

      if (Array.isArray(docState.people) && docState.people.length) {
        var pp = document.getElementById('peoplePick');
        pp.style.display = 'inline-block';
        docState.people.forEach(function (p) {
          var opt = document.createElement('option');
          opt.value = p.name; opt.textContent = '@' + p.name;
          pp.appendChild(opt);
        });
        pp.addEventListener('change', function () {
          if (pp.value) { insertAt('@' + pp.value + ' '); pp.value = ''; }
        });
      }

      if (Array.isArray(docState.tickets) && docState.tickets.length) {
        var jp = document.getElementById('jiraPick');
        jp.style.display = 'inline-block';
        docState.tickets.forEach(function (t) {
          var opt = document.createElement('option');
          opt.value = t.number; opt.textContent = '[' + t.number + '] ' + t.title;
          jp.appendChild(opt);
        });
        jp.addEventListener('change', function () {
          if (jp.value) { insertAt('[' + jp.value + '] '); jp.value = ''; }
        });
      }

      rawEditor.addEventListener('input', function () {
        docState.markdown = rawEditor.value;
        saveLocal();
        renderPreview();
      });

      rawEditor.addEventListener('keydown', function (e) {
        if (e.key === 'Tab') { e.preventDefault(); indent(e.shiftKey ? -2 : 2); }
      });

      titleInput.addEventListener('input', function () {
        docState.title = titleInput.value;
        titleLabel.textContent = docState.title || 'Meeting Minutes';
        document.title = titleLabel.textContent + (docState.date ? ' (' + docState.date + ')' : '');
        saveLocal();
      });

      dateInput.addEventListener('change', function () {
        docState.date = dateInput.value;
        dateLabel.textContent = docState.date;
        saveLocal();
      });

      toggleEditBtn.addEventListener('click', function () {
        isEditing = !isEditing;
        document.body.classList.toggle('editing', isEditing);
        toggleEditBtn.textContent = isEditing ? 'Done Editing' : 'Edit';
        if (isEditing) rawEditor.focus();
      });

      document.querySelectorAll('[data-line]').forEach(function (btn) {
        btn.addEventListener('click', function () { applyLine(btn.getAttribute('data-line')); });
      });
      document.querySelectorAll('[data-wrap]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var parts = btn.getAttribute('data-wrap').split(',');
          var s = rawEditor.selectionStart, e = rawEditor.selectionEnd, v = rawEditor.value, sel = v.slice(s, e) || 'text';
          setMd(v.slice(0, s) + parts[0].trim() + sel + parts[1].trim() + v.slice(e), s + parts[0].trim().length, s + parts[0].trim().length + sel.length);
        });
      });
      document.getElementById('outdentBtn').addEventListener('click', function () { indent(-2); });
      document.getElementById('indentBtn').addEventListener('click', function () { indent(2); });
      document.getElementById('tableBtn').addEventListener('click', function () {
        insertAt('\\n| Topic | Owner | Status |\\n| --- | --- | --- |\\n| Item | @Name | Open |\\n');
      });

      document.getElementById('expandAllBtn').addEventListener('click', function () {
        collapsedKeys.clear();
        renderPreview();
      });
      document.getElementById('collapseTopicsBtn').addEventListener('click', function () {
        parseSections(docState.markdown).forEach(function (s) { if (s.level >= 2) collapsedKeys.add(s.key); });
        renderPreview();
      });

      document.getElementById('copyMdBtn').addEventListener('click', function () {
        navigator.clipboard.writeText(docState.markdown).then(function () { showToast('Copied Markdown'); });
      });

      function dl(name, content, mime) {
        var b = new Blob([content], { type: mime }), u = URL.createObjectURL(b), a = document.createElement('a');
        a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u);
      }

      document.getElementById('saveMdBtn').addEventListener('click', function () {
        var slug = (docState.title || 'mom').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        dl((docState.date || 'mom') + '-' + slug + '.md', docState.markdown, 'text/markdown;charset=utf-8');
      });

      document.getElementById('saveHtmlBtn').addEventListener('click', function () {
        var clone = document.documentElement.cloneNode(true);
        clone.querySelector('body').classList.remove('editing');
        clone.querySelector('#toggleEditBtn').textContent = 'Edit';
        clone.querySelector('#titleLabel').textContent = docState.title || 'Meeting Minutes';
        clone.querySelector('#dateLabel').textContent = docState.date || '';
        clone.querySelector('#previewPane').innerHTML = '';
        clone.querySelector('#rawEditor').textContent = '';
        clone.querySelector('#mom-data').textContent = JSON.stringify(docState).replace(/</g, '\\\\u003c');
        var slug = (docState.title || 'mom').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        dl((docState.date || 'mom') + '-' + slug + '.html', '<!doctype html>\\n' + clone.outerHTML, 'text/html;charset=utf-8');
        showToast('Saved updated editable .html');
      });

      renderPreview();
    })();
  </${'script'}>
</body>
</html>`;
}

/**
 * Generates a structured AI copywriting prompt for refining the MoM text
 * while strictly preserving Markdown structure and factual details.
 */
export function buildRefinePrompt(markdown: string): string {
  return [
    'Please refine and polish the following Meeting Minutes (MoM) so the wording is more concise, clear, and grammatically correct.',
    '',
    'Strict Rules:',
    '1. DO NOT change the Markdown structure, heading hierarchy (#, ##, ###, ####), bullet nesting/indentation levels, task checkboxes (- [ ] / - [x]), tables, or section order.',
    '2. DO NOT change, omit, or invent any facts, numbers, dates, names, @mentions, [JIRA-123] ticket keys, or tags (**[ACTION]**, **[DECISION]**, **[QUESTION]**).',
    '3. Only improve grammar, clarity, and conciseness within each existing line or cell.',
    '4. Return ONLY the refined Markdown inside a single markdown code block so I can paste it back directly.',
    '',
    '--- BEGIN MOM MARKDOWN ---',
    markdown.trim(),
    '--- END MOM MARKDOWN ---',
  ].join('\n');
}


