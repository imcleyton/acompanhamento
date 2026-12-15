"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

const options = [
  { value: "dark", label: "Escuro" },
  { value: "light", label: "Claro" },
  { value: "system", label: "Do aparelho" },
];

export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? theme : "dark";

  return (
    <div role="group" aria-label="Tema" className="segmented">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="segmented-item"
          aria-selected={current === o.value}
          aria-pressed={current === o.value}
          onClick={() => setTheme(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
