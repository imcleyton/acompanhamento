"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatMonthYear, monthShort } from "@/lib/dates";
import { brlc } from "@/lib/format";
import { compact, niceScale } from "@/lib/chart-scale";
import type { WealthPoint } from "@/lib/wealth";

const R = 16;
const T = 16;
const B = 32;

/** Evolução do patrimônio líquido, mês a mês: linha cheia no que já aconteceu e tracejada na projeção. */
export function WealthChart({ data }: { data: WealthPoint[] }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);

  // O desenho usa a largura real do cartão (1 unidade = 1 pixel), então o texto mantém o tamanho no celular.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const W = Math.max(280, width);
  const narrow = W < 520;
  const H = narrow ? 240 : 280;
  const L = narrow ? 56 : 60;
  const iw = W - L - R;
  const ih = H - T - B;
  const slot = iw / data.length;
  const x = (i: number) => L + (i + 0.5) * slot;

  const values = data.map((p) => p.liquido / 100);
  const { lo, hi, ticks, step } = niceScale(Math.min(...values), Math.max(...values));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * ih;

  const lastActual = data.reduce((acc, p, i) => (p.projected ? acc : i), -1);
  const real = data.flatMap((p, i) => (p.projected ? [] : [i]));
  const realPath = real.map((i, k) => `${k === 0 ? "M" : "L"} ${x(i)} ${y(values[i])}`).join(" ");
  // A projeção parte do último ponto real, para a linha não ter buraco.
  const projIdx = data.flatMap((p, i) => (p.projected || i === lastActual ? [i] : []));
  const projPath = projIdx.length > 1 ? projIdx.map((i, k) => `${k === 0 ? "M" : "L"} ${x(i)} ${y(values[i])}`).join(" ") : "";

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.floor((px - L) / slot);
    setHover(i >= 0 && i < data.length ? i : null);
  }

  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    const from = Math.max(lastActual, 0);
    if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? from) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? from) - 1));
    else if (e.key === "Escape") setHover(null);
  }

  const tip = hover === null ? null : data[hover];
  const tipLeft = hover === null ? 0 : Math.min(Math.max((x(hover) / W) * 100, 20), 80);

  return (
    <div>
      <div className="relative" ref={wrapRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-pan-y"
          role="img"
          tabIndex={0}
          aria-label="Gráfico do patrimônio líquido no fim de cada mês, com a projeção dos meses seguintes. Use as setas para ver cada mês, ou abra a tabela abaixo."
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onFocus={() => setHover((h) => h ?? Math.max(lastActual, 0))}
          onBlur={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} strokeWidth={1} style={{ stroke: "var(--edge)" }} />
              <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize={12} style={{ fill: "var(--muted)" }}>
                {compact(t, step)}
              </text>
            </g>
          ))}

          {data.map((p, i) => (
            <text key={p.month} x={x(i)} y={H - 10} textAnchor="middle" fontSize={12} style={{ fill: "var(--muted)" }}>
              {narrow ? monthShort(`${p.month}-01`)[0] : monthShort(`${p.month}-01`)}
            </text>
          ))}

          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} strokeWidth={1} style={{ stroke: "var(--muted)", opacity: 0.5 }} />
          )}

          {projPath && (
            <path
              d={projPath}
              fill="none"
              strokeWidth={2}
              strokeDasharray="6 5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ stroke: "var(--accent)" }}
            />
          )}
          {realPath && (
            <path
              d={realPath}
              fill="none"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ stroke: "var(--accent)" }}
            />
          )}

          {data.map((p, i) => (
            <circle
              key={p.month}
              cx={x(i)}
              cy={y(values[i])}
              r={hover === i ? 6 : 4.5}
              strokeWidth={2}
              style={
                p.projected ? { fill: "var(--surface)", stroke: "var(--accent)" } : { fill: "var(--accent)", stroke: "var(--surface)" }
              }
            />
          ))}
        </svg>

        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 -translate-x-1/2 whitespace-nowrap rounded-xl border border-edge bg-raised px-3 py-2 text-sm shadow-lg"
            style={{ left: `${tipLeft}%` }}
          >
            <div className="font-medium text-ink">
              {formatMonthYear(`${tip.month}-01`)}
              {tip.projected ? " (projeção)" : ""}
            </div>
            <div className="text-body">Patrimônio: {brlc(tip.liquido)}</div>
            <div className="text-body">Ativos: {brlc(tip.ativos)}</div>
            <div className="text-body">Dívidas: {brlc(tip.dividas)}</div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-body">
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="8" aria-hidden>
            <line x1="1" x2="21" y1="4" y2="4" strokeWidth="2" strokeLinecap="round" style={{ stroke: "var(--accent)" }} />
          </svg>
          Fim do mês, já realizado
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width="22" height="8" aria-hidden>
            <line x1="1" x2="21" y1="4" y2="4" strokeWidth="2" strokeDasharray="5 4" style={{ stroke: "var(--accent)" }} />
          </svg>
          Projeção
        </span>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-body">Ver como tabela</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[420px] text-left">
            <thead>
              <tr className="text-muted">
                <th className="py-1 font-normal">Mês</th>
                <th className="py-1 text-right font-normal">Ativos</th>
                <th className="py-1 text-right font-normal">Dívidas</th>
                <th className="py-1 text-right font-normal">Patrimônio</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.month} className="border-t border-edge">
                  <td className="py-1.5">
                    {formatMonthYear(`${p.month}-01`)}
                    {p.projected && <span className="label"> · projeção</span>}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{brlc(p.ativos)}</td>
                  <td className="py-1.5 text-right tabular-nums">{brlc(p.dividas)}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{brlc(p.liquido)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
