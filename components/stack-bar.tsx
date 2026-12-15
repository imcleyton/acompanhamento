"use client";

import { useRef, useState, type KeyboardEvent } from "react";

export type Segment = {
  key: string;
  label: string;
  /** Tamanho na barra, sempre positivo. */
  size: number;
  /** Cor do preenchimento, uma variável de app/globals.css, como "var(--viz-1)". */
  color: string;
  /** Listrado em vez de cor cheia: usado para o que se perdeu, que não pode depender só da cor. */
  hatch?: boolean;
  /** Linhas do detalhe que aparece ao passar o mouse ou focar. */
  lines: string[];
};

/**
 * Uma barra horizontal dividida em partes proporcionais, com 2 px entre elas.
 * Passar o mouse ou focar com as setas mostra o detalhe de cada parte. A legenda e os valores ficam em quem usa a barra.
 */
export function StackBar({ segments, ariaLabel, height = 14 }: { segments: Segment[]; ariaLabel: string; height?: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const parts = segments.filter((s) => s.size > 0);
  const total = parts.reduce((s, p) => s + p.size, 0);
  if (parts.length === 0 || total <= 0) return null;

  // Centro de cada parte, em %, para posicionar o detalhe sobre ela.
  let acc = 0;
  const centers = parts.map((p) => {
    const c = ((acc + p.size / 2) / total) * 100;
    acc += p.size;
    return c;
  });

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setHover((h) => Math.min(parts.length - 1, (h ?? -1) + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setHover((h) => Math.max(0, (h ?? parts.length) - 1));
    } else if (e.key === "Escape") setHover(null);
  }

  const tip = hover === null ? null : parts[hover];
  const tipLeft = hover === null ? 0 : Math.min(Math.max(centers[hover], 18), 82);

  return (
    <div className="relative" ref={wrapRef}>
      <div
        className="flex w-full gap-[2px] rounded-full"
        style={{ height }}
        role="img"
        tabIndex={0}
        aria-label={`${ariaLabel} Use as setas para ver cada parte.`}
        onKeyDown={onKey}
        onFocus={() => setHover((h) => h ?? 0)}
        onBlur={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
      >
        {parts.map((p, i) => (
          <span
            key={p.key}
            data-segment={p.key}
            onPointerEnter={() => setHover(i)}
            onPointerDown={() => setHover(i)}
            className="block h-full first:rounded-l-full last:rounded-r-full"
            style={{
              flexGrow: p.size,
              flexShrink: 1,
              flexBasis: 0,
              minWidth: 4,
              opacity: hover === null || hover === i ? 1 : 0.5,
              ...(p.hatch
                ? {
                    backgroundImage: `repeating-linear-gradient(135deg, ${p.color} 0 2px, transparent 2px 5px)`,
                    boxShadow: `inset 0 0 0 1px ${p.color}`,
                  }
                : { background: p.color }),
            }}
          />
        ))}
      </div>

      {tip && (
        <div
          role="status"
          className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-edge bg-raised px-3 py-2 text-sm shadow-lg"
          style={{ left: `${tipLeft}%` }}
        >
          <div className="font-medium text-ink">{tip.label}</div>
          {tip.lines.map((l) => (
            <div key={l} className="text-body">
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Quadradinho de cor da legenda: igual à parte da barra, inclusive o listrado. */
export function Swatch({ color, hatch }: { color: string; hatch?: boolean }) {
  return (
    <span
      aria-hidden
      className="inline-block h-3 w-3 shrink-0 rounded-[4px]"
      style={
        hatch
          ? {
              backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 4px)`,
              boxShadow: `inset 0 0 0 1px ${color}`,
            }
          : { background: color }
      }
    />
  );
}
