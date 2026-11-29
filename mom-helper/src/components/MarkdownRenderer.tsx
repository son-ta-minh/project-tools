import React, { useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { parseMarkdownSections } from '../utils/markdown';

interface MarkdownRendererProps {
  markdown: string;
  collapsedKeys: Set<string>;
  onToggleCollapse: (key: string) => void;
  fontSize?: number;
  className?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  markdown,
  collapsedKeys,
  onToggleCollapse,
  fontSize,
  className = '',
}) => {
  const sections = useMemo(() => parseMarkdownSections(markdown), [markdown]);

  const headingClasses: Record<number, string> = {
    1: 'text-[1.45rem] font-bold leading-tight pb-2 mb-3 border-b border-slate-200 dark:border-slate-800',
    2: 'text-[1.125rem] font-bold leading-snug mt-5 mb-2 pb-1 border-b border-slate-100 dark:border-slate-800/80',
    3: 'text-[0.98rem] font-semibold mt-4 mb-1.5',
    4: 'text-[0.9rem] font-semibold mt-3 mb-1 text-slate-600 dark:text-slate-400',
  };

  let hiddenAboveLevel: number | null = null;

  return (
    <article
      className={`md-prose ${className}`}
      style={fontSize ? { fontSize: `${fontSize}px` } : undefined}
    >
      {sections.map((sec) => {
        if (hiddenAboveLevel !== null) {
          if (sec.level === 0 || sec.level > hiddenAboveLevel) {
            return null;
          }
          hiddenAboveLevel = null;
        }

        const isCollapsed = sec.level > 0 && collapsedKeys.has(sec.key);
        if (isCollapsed) {
          hiddenAboveLevel = sec.level;
        }

        return (
          <section key={sec.key}>
            {sec.level > 0 && (
              <button
                type="button"
                onClick={() => onToggleCollapse(sec.key)}
                aria-expanded={!isCollapsed}
                className={`group w-full text-left flex items-center gap-1.5 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors ${
                  headingClasses[sec.level] || headingClasses[2]
                }`}
                title={isCollapsed ? 'Click to expand section' : 'Click to collapse section'}
              >
                <span className="inline-flex items-center justify-center w-4 h-4 rounded text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0">
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
                <span
                  className="flex-1 min-w-0"
                  dangerouslySetInnerHTML={{ __html: sec.headingHtml }}
                />
                {isCollapsed && (
                  <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 shrink-0">
                    collapsed
                  </span>
                )}
              </button>
            )}

            {!isCollapsed && sec.bodyHtml && (
              <div dangerouslySetInnerHTML={{ __html: sec.bodyHtml }} />
            )}
          </section>
        );
      })}
    </article>
  );
};
