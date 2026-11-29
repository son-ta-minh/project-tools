import React, { useCallback, useEffect, useState } from 'react';
import { Crosshair, ChevronsUpDown, Moon, Sun, ZoomIn, ZoomOut } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { parseMarkdownSections } from '../utils/markdown';

interface PresenterViewProps {
  title: string;
  date: string;
  markdown: string;
}

const PRESENTER_COLLAPSE_KEY = 'minutedesk_presenter_collapsed_v1';

function loadCollapsedKeys(): Set<string> {
  try {
    const raw = sessionStorage.getItem(PRESENTER_COLLAPSE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {
    // ignore
  }
  return new Set();
}

export const PresenterView: React.FC<PresenterViewProps> = ({ title, date, markdown }) => {
  const [fontSize, setFontSize] = useState(17);
  const [isDark, setIsDark] = useState(false);
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(loadCollapsedKeys);
  const [laserMode, setLaserMode] = useState(false);
  const [laserPos, setLaserPos] = useState({ x: -100, y: -100 });
  const [pulsePos, setPulsePos] = useState<{ x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isDark]);

  // Persist collapse keys in sessionStorage so presenter collapse state survives updates/reloads
  useEffect(() => {
    try {
      sessionStorage.setItem(PRESENTER_COLLAPSE_KEY, JSON.stringify([...collapsedKeys]));
    } catch {
      // ignore
    }
  }, [collapsedKeys]);

  // Laser cursor tracking & Escape to exit
  useEffect(() => {
    if (!laserMode) return;

    const handleMove = (e: MouseEvent) => {
      setLaserPos({ x: e.clientX, y: e.clientY });
    };
    const handleClick = (e: MouseEvent) => {
      const id = Date.now();
      setPulsePos({ x: e.clientX, y: e.clientY, id });
      window.setTimeout(() => {
        setPulsePos((curr) => (curr && curr.id === id ? null : curr));
      }, 650);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLaserMode(false);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [laserMode]);

  const handleToggleCollapse = useCallback((key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleExpandAll = () => {
    setCollapsedKeys(new Set());
  };

  const handleCollapseTopics = () => {
    const sections = parseMarkdownSections(markdown);
    const topicKeys = sections.filter((s) => s.level >= 2).map((s) => s.key);
    setCollapsedKeys(new Set(topicKeys));
  };

  return (
    <div
      className={`min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors ${
        laserMode ? 'cursor-none' : ''
      }`}
    >
      <header className="px-6 py-3 bg-slate-900 dark:bg-slate-900 text-slate-100 border-b border-slate-800 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-semibold tracking-tight whitespace-nowrap">
            Presenter View
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="text-xs text-slate-300 truncate">
            {title} ({date})
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setLaserMode((l) => !l)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              laserMode
                ? 'bg-red-600 border-red-500 text-white hover:bg-red-700'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100'
            }`}
            title="Toggle Laser Pointer (Esc to exit)"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {laserMode ? 'Laser On (Esc)' : 'Laser Pointer'}
          </button>

          <button
            type="button"
            onClick={collapsedKeys.size > 0 ? handleExpandAll : handleCollapseTopics}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
            title={collapsedKeys.size > 0 ? 'Expand all sections' : 'Collapse all topics'}
          >
            <ChevronsUpDown className="w-3.5 h-3.5" />
            {collapsedKeys.size > 0 ? 'Expand All' : 'Collapse Topics'}
          </button>

          <button
            type="button"
            onClick={() => setFontSize((s) => Math.max(13, s - 2))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer"
            title="Decrease font size"
          >
            <ZoomOut className="w-3.5 h-3.5" />
            A-
          </button>
          <button
            type="button"
            onClick={() => setFontSize((s) => Math.min(28, s + 2))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer"
            title="Increase font size"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            A+
          </button>
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-100 cursor-pointer whitespace-nowrap"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {isDark ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8 sm:px-12">
        <MarkdownRenderer
          markdown={markdown}
          collapsedKeys={collapsedKeys}
          onToggleCollapse={handleToggleCollapse}
          fontSize={fontSize}
          className={`max-w-4xl mx-auto ${laserMode ? '[&_button]:cursor-none' : ''}`}
        />
      </main>

      {/* Laser Pointer Overlay */}
      {laserMode && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed top-0 left-0 z-50"
            style={{
              transform: `translate3d(${laserPos.x}px, ${laserPos.y}px, 0) translate(-50%, -50%)`,
            }}
          >
            <div className="w-5 h-5 rounded-full bg-red-500/30 flex items-center justify-center shadow-[0_0_16px_4px_rgba(239,68,68,0.7)]">
              <div className="w-2.5 h-2.5 rounded-full bg-red-600 ring-1 ring-white/80" />
            </div>
          </div>

          {pulsePos && (
            <div
              key={pulsePos.id}
              aria-hidden="true"
              className="pointer-events-none fixed z-40 w-10 h-10 -ml-5 -mt-5 rounded-full border-2 border-red-500 animate-ping"
              style={{ left: pulsePos.x, top: pulsePos.y }}
            />
          )}
        </>
      )}
    </div>
  );
};
