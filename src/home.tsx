import React from 'react';
import { createRoot } from 'react-dom/client';
import './home.css';

const tools = [
  {
    name: 'MinuteDesk',
    description: 'Meeting minutes, Markdown, participants, tickets, and presenter mode.',
    href: './mom-helper/',
    accent: '#2563eb',
  },
  {
    name: 'Schedule Manager',
    description: 'WBS planning, dependencies, working calendars, leave, and Gantt charts.',
    href: './schedule-helper/',
    accent: '#7c3aed',
  },
];

function Home() {
  return (
    <main className="home-shell">
      <section className="home-header">
        <p className="eyebrow">PROJECT WORKSPACE</p>
        <h1>Project Tools</h1>
        <p className="subtitle">Choose a tool to open it in the shared workspace.</p>
      </section>

      <section className="tool-grid" aria-label="Available tools">
        {tools.map((tool) => (
          <a className="tool-card" href={tool.href} key={tool.name}>
            <span className="tool-dot" style={{ background: tool.accent }} />
            <div>
              <h2>{tool.name}</h2>
              <p>{tool.description}</p>
            </div>
            <span className="tool-arrow" aria-hidden="true">→</span>
          </a>
        ))}
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Home />
  </React.StrictMode>,
);
