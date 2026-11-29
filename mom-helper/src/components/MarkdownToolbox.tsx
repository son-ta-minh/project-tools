import React from 'react';
import {
  Bold,
  Bookmark,
  CheckSquare,
  Code,
  FileCode2,
  HelpCircle,
  Indent,
  Italic,
  Link2,
  List,
  Mic,
  MicOff,
  Minus,
  Outdent,
  Quote,
  Square,
  Strikethrough,
  Table,
  Tag,
  TextCursorInput,
  CheckCircle2,
} from 'lucide-react';
import { LineType } from '../types';

interface MarkdownToolboxProps {
  onApplyLineType: (type: LineType) => void;
  onIndent: (delta: number) => void;
  onWrapSelection: (before: string, after: string, placeholder?: string) => void;
  onInsertSnippet: (snippet: string) => void;
  onInsertActionsTable: () => void;
  onInsertJiraLegend: () => void;
  isListening: boolean;
  voiceLang: string;
  onVoiceLangChange: (lang: string) => void;
  onToggleVoice: () => void;
  autocompleteEnabled: boolean;
  keywordCount: number;
  onToggleAutocomplete: () => void;
}

export const MarkdownToolbox: React.FC<MarkdownToolboxProps> = ({
  onApplyLineType,
  onIndent,
  onWrapSelection,
  onInsertSnippet,
  onInsertActionsTable,
  onInsertJiraLegend,
  isListening,
  voiceLang,
  onVoiceLangChange,
  onToggleVoice,
  autocompleteEnabled,
  keywordCount,
  onToggleAutocomplete,
}) => {
  const btnBase =
    'inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer';
  const btnNeutral = `${btnBase} bg-white border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700`;

  return (
    <div className="bg-slate-50 border-b border-slate-200 px-3 py-2 flex flex-col gap-1.5">
      {/* Row 1: Item Types, 4-Level Nesting, Voice Dictation */}
      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          onClick={() => onApplyLineType('note')}
          className={btnNeutral}
          title="Bullet Note (- )"
        >
          <List className="w-3.5 h-3.5" />
          Note
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('topic')}
          className={`${btnBase} bg-blue-50 border-blue-200 text-blue-900 hover:bg-blue-100`}
          title="Collapsible Topic Header (## )"
        >
          <Bookmark className="w-3.5 h-3.5" />
          Topic
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('action')}
          className={`${btnBase} bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100`}
          title="Action Item (- [ ] **[ACTION]** )"
        >
          <Square className="w-3.5 h-3.5" />
          Action
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('done')}
          className={`${btnBase} bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100`}
          title="Completed Action (- [x] **[ACTION]** )"
        >
          <CheckSquare className="w-3.5 h-3.5" />
          Done
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('decision')}
          className={`${btnBase} bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100`}
          title="Decision (- **[DECISION]** )"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Decision
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('question')}
          className={`${btnBase} bg-purple-50 border-purple-200 text-purple-900 hover:bg-purple-100`}
          title="Question (- **[QUESTION]** )"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          Question
        </button>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onIndent(-2)}
          className={btnNeutral}
          title="Outdent line (Shift+Tab)"
        >
          <Outdent className="w-3.5 h-3.5" />
          L-
        </button>
        <button
          type="button"
          onClick={() => onIndent(2)}
          className={btnNeutral}
          title="Indent line up to 4 levels (Tab)"
        >
          <Indent className="w-3.5 h-3.5" />
          L+
        </button>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleVoice}
          className={`${btnBase} ${
            isListening
              ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
          }`}
          title="Dictate speech directly at cursor"
        >
          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {isListening ? 'Stop Voice' : 'Voice'}
        </button>
        <select
          value={voiceLang}
          onChange={(e) => onVoiceLangChange(e.target.value)}
          aria-label="Voice recognition language"
          className="px-1.5 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-600"
        >
          <option value="en-US">EN-US</option>
          <option value="en-GB">EN-UK</option>
          <option value="vi-VN">VI</option>
          <option value="ja-JP">JA</option>
          <option value="zh-CN">ZH</option>
          <option value="ko-KR">KO</option>
          <option value="de-DE">DE</option>
          <option value="fr-FR">FR</option>
        </select>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleAutocomplete}
          className={`${btnBase} tabular-nums ${
            autocompleteEnabled
              ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
          title="Toggle Keyword Auto-Completion mode while typing"
          aria-pressed={autocompleteEnabled}
        >
          <TextCursorInput className="w-3.5 h-3.5" />
          Auto-Complete{keywordCount > 0 ? ` (${keywordCount.toLocaleString()})` : ''}
        </button>
      </div>

      {/* Row 2: Markdown Formatting & Blocks */}
      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          onClick={() => onWrapSelection('**', '**', 'bold text')}
          className={btnNeutral}
          title="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onWrapSelection('*', '*', 'italic text')}
          className={btnNeutral}
          title="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onWrapSelection('~~', '~~', 'strikethrough')}
          className={btnNeutral}
          title="Strikethrough"
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onWrapSelection('`', '`', 'code')}
          className={btnNeutral}
          title="Inline Code"
        >
          <Code className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onApplyLineType('h1')}
          className={btnNeutral}
          title="Heading 1"
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('h2')}
          className={btnNeutral}
          title="Heading 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('h3')}
          className={btnNeutral}
          title="Heading 3"
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => onApplyLineType('quote')}
          className={btnNeutral}
          title="Blockquote"
        >
          <Quote className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onWrapSelection('[', '](https://)', 'link text')}
          className={btnNeutral}
          title="Insert Link"
        >
          <Link2 className="w-3.5 h-3.5" />
          Link
        </button>
        <button
          type="button"
          onClick={() =>
            onInsertSnippet(
              '\n| Topic | Owner | Status |\n| --- | --- | --- |\n| Item 1 | @Name | Open |\n'
            )
          }
          className={btnNeutral}
          title="Insert Table"
        >
          <Table className="w-3.5 h-3.5" />
          Table
        </button>
        <button
          type="button"
          onClick={() => onInsertSnippet('\n```\n// code or snippet\n```\n')}
          className={btnNeutral}
          title="Insert Code Block"
        >
          <FileCode2 className="w-3.5 h-3.5" />
          Code
        </button>
        <button
          type="button"
          onClick={() => onInsertSnippet('\n---\n')}
          className={btnNeutral}
          title="Insert Horizontal Rule"
        >
          <Minus className="w-3.5 h-3.5" />
          HR
        </button>

        <span className="w-px h-4 bg-slate-300 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onInsertActionsTable}
          className={btnNeutral}
          title="Scan notes and insert Action Items Summary table"
        >
          Actions Table
        </button>
        <button
          type="button"
          onClick={onInsertJiraLegend}
          className={btnNeutral}
          title="Scan notes and insert referenced JIRA details"
        >
          <Tag className="w-3 h-3" />
          JIRA Legend
        </button>
      </div>
    </div>
  );
};
