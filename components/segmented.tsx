"use client";

import { useState, type ReactNode } from "react";

/** Seletor em cápsula sem conteúdo associado, como o de período do Painel. */
export function Segmented({ options, label }: { options: string[]; label: string }) {
  const [value, setValue] = useState(options[0]);
  return (
    <div role="group" aria-label={label} className="segmented">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={o === value}
          className="segmented-item"
          aria-selected={o === value}
          onClick={() => setValue(o)}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/** Abas com um painel de conteúdo por aba. */
export function Tabs({ tabs, label }: { tabs: { id: string; label: string; content: ReactNode }[]; label: string }) {
  const [active, setActive] = useState(tabs[0].id);
  return (
    <div>
      <div role="tablist" aria-label={label} className="segmented mb-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === active}
            aria-controls={`panel-${t.id}`}
            className="segmented-item"
            onClick={() => setActive(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== active}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
