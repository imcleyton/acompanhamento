"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { brl } from "@/lib/format";
import { compact, niceScale } from "@/lib/chart-scale";
import { formatShort } from "@/lib/dates";

export type IncomeBar = {
  key: string;
  /** Rótulo curto sob a barra, como "Jan". */
  label: string;
  /** Nome completo do mês, para o detalhe e a tabela. */
  title: string;
  /** Faturamento em reais inteiros. Sem valor, o mês ainda não chegou. */
  total?: number;
  salary?: number;
  trading?: number;
  state?: "fechado" | "em-andamento" | "a-fechar";
  /** Quando o mês foi fechado, se foi. */
  closedOn?: string;
  /** Média móvel dos meses fechados, em reais, no mês fechado. */
  avg?: number | null;
};

const R = 12;
const T = 14;
const B = 28;

const stateLabel = { fechado: "Fechado", "em-andamento": "Em andamento", "a-fechar": "Falta fechar" } as const;

/**
 * Faturamento mês a mês: barras a partir do zero (cheia no mês fechado, listrada no que ainda não fechou),
 * a linha fixa da meta e a média móvel dos meses fechados. Valores em reais inteiros.
 */
export function IncomeChart({ data, goal, avgWindow = 3 }: { data: IncomeBar[]; goal: number; avgWindow?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipSize, setTipSize] = useState({ w: 200, h: 130 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const W = Math.max(260, width);
  const narrow = W < 480;
  const H = narrow ? (W < 300 ? 310 : 280) : 260;
  const L = narrow ? 48 : 56;
  const iw = W - L - R;
  const ih = H - T - B;
  const slot = iw / data.length;
  const bw = Math.min(30, slot * 0.58);
  const x = (i: number) => L + (i + 0.5) * slot;

  const top = Math.max(1, goal, ...data.map((d) => d.total ?? 0));
  const { hi, ticks, step } = niceScale(0, top);
  const shown = ticks.filter((t) => t >= 0 && t <= hi);
  const y = (v: number) => T + (1 - v / hi) * ih;

  const withData = data.map((d, i) => (d.total === undefined ? -1 : i)).filter((i) => i >= 0);
  const avgPoints = data.flatMap((d, i) => (d.avg === null || d.avg === undefined ? [] : [{ i, v: d.avg }]));
  const avgPath = avgPoints.map((p, k) => `${k === 0 ? "M" : "L"} ${x(p.i)} ${y(p.v)}`).join(" ");

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.floor((((e.clientX - rect.left) / rect.width) * W - L) / slot);
    setHover(withData.includes(i) ? i : null);
  }
  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (withData.length === 0) return;
    if (e.key === "ArrowRight") setHover((h) => withData[Math.min(withData.length - 1, (h === null ? -1 : withData.indexOf(h)) + 1)]);
    else if (e.key === "ArrowLeft") setHover((h) => withData[Math.max(0, (h === null ? withData.length : withData.indexOf(h)) - 1)]);
    else if (e.key === "Escape") setHover(null);
  }

  const tip = hover === null ? null : data[hover];
  // O detalhe fica acima da barra, sem cobri-la; se a barra é alta demais, ao lado dela. Sempre dentro do gráfico.
  const scale = width / W;
  useLayoutEffect(() => {
    if (tipRef.current) setTipSize({ w: tipRef.current.offsetWidth, h: tipRef.current.offsetHeight });
  }, [hover]);
  const tipPos = (() => {
    if (hover === null) return { left: 0, top: 0 };
    const cx = x(hover) * scale;
    const total = data[hover].total ?? 0;
    const barTop = (T + (1 - total / hi) * ih) * scale;
    const clampX = (v: number) => Math.min(Math.max(v, 0), Math.max(0, width - tipSize.w));
    if (barTop - tipSize.h - 6 >= 0) return { left: clampX(cx - tipSize.w / 2), top: barTop - tipSize.h - 6 };
    const half = (bw / 2) * scale + 10;
    const right = cx + half;
    return { left: clampX(right + tipSize.w <= width ? right : cx - half - tipSize.w), top: 0 };
  })();
  const hatch = `${uid}-hatch`;

  return (
    <div data-income-chart>
      <div className="relative" ref={wrapRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-pan-y"
          role="img"
          tabIndex={0}
          aria-label={`Faturamento de cada mês do ano, salário bruto mais líquido do trading, contra a meta de ${brl(goal)}. Use as setas para ver cada mês, ou abra a tabela abaixo.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onFocus={() => setHover((h) => h ?? withData[withData.length - 1] ?? null)}
          onBlur={() => setHover(null)}
        >
          <defs>
            <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" strokeWidth="2.5" style={{ stroke: "var(--accent)" }} />
            </pattern>
          </defs>
          {shown.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} strokeWidth={1} style={{ stroke: "var(--edge)" }} />
              <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize={12} style={{ fill: "var(--muted)" }}>
                {compact(t, step)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const h = d.total === undefined ? 0 : Math.max(d.total > 0 ? 2 : 0, (d.total / hi) * ih);
            const open = d.state !== "fechado";
            return (
              <g key={d.key} data-month={d.key} data-state={d.state ?? "futuro"}>
                <rect x={x(i) - slot / 2} y={T} width={slot} height={ih} fill="transparent" />
                {h > 0 && (
                  <rect
                    x={x(i) - bw / 2}
                    y={T + ih - h}
                    width={bw}
                    height={h}
                    rx={4}
                    style={{
                      fill: open ? `url(#${hatch})` : "var(--accent)",
                      stroke: "var(--accent)",
                      strokeWidth: open ? 1.5 : 0,
                      opacity: hover === null || hover === i ? 1 : 0.55,
                    }}
                  />
                )}
                <text
                  x={x(i)}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={12}
                  style={{ fill: d.total === undefined ? "var(--muted)" : "var(--body)", opacity: d.total === undefined ? 0.7 : 1 }}
                >
                  {narrow ? d.label.charAt(0) : d.label}
                </text>
              </g>
            );
          })}
          <line
            x1={L}
            x2={W - R}
            y1={y(goal)}
            y2={y(goal)}
            strokeWidth={1.5}
            strokeDasharray="6 5"
            style={{ stroke: "var(--text)", opacity: 0.7 }}
          />
          {avgPoints.length > 1 && (
            <path d={avgPath} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: "var(--viz-2)" }} />
          )}
          {avgPoints.map((p) => (
            <circle
              key={p.i}
              data-avg={data[p.i].key}
              cx={x(p.i)}
              cy={y(p.v)}
              r={4}
              strokeWidth={2}
              style={{ fill: "var(--viz-2)", stroke: "var(--surface)" }}
            />
          ))}
        </svg>

        {tip && tip.total !== undefined && (
          <div
            ref={tipRef}
            role="status"
            className="pointer-events-none absolute whitespace-nowrap rounded-xl border border-edge bg-raised px-3 py-2 text-sm shadow-lg"
            style={{ left: tipPos.left, top: tipPos.top }}
          >
            <div className="font-medium text-ink">{tip.title}</div>
            <div className="text-body">
              {brl(tip.total)} · {stateLabel[tip.state ?? "fechado"].toLowerCase()}
            </div>
            <div className="text-body">Salário bruto {brl(tip.salary ?? 0)}</div>
            <div className="text-body">Trading líquido {brl(tip.trading ?? 0)}</div>
            {tip.avg !== null && tip.avg !== undefined && (
              <div className="text-body">
                Média de {avgWindow} meses {brl(tip.avg)}
              </div>
            )}
            {tip.closedOn && <div className="text-body">Fechado em {formatShort(tip.closedOn)}</div>}
          </div>
        )}
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-body" aria-label="Legenda">
        <li className="flex items-center gap-2">
          <svg width="14" height="12" aria-hidden>
            <rect x="1" y="1" width="12" height="10" rx="3" style={{ fill: "var(--accent)" }} />
          </svg>
          Mês fechado
        </li>
        <li className="flex items-center gap-2">
          <svg width="14" height="12" aria-hidden>
            <rect x="1" y="1" width="12" height="10" rx="3" strokeWidth="1.5" style={{ fill: `url(#${hatch})`, stroke: "var(--accent)" }} />
          </svg>
          Em andamento
        </li>
        <li className="flex items-center gap-2">
          <svg width="22" height="8" aria-hidden>
            <line x1="1" x2="21" y1="4" y2="4" strokeWidth="2" strokeDasharray="5 4" style={{ stroke: "var(--text)", opacity: 0.7 }} />
          </svg>
          Meta de {brl(goal)}
        </li>
        <li className="flex items-center gap-2">
          <svg width="22" height="10" aria-hidden>
            <line x1="1" x2="21" y1="5" y2="5" strokeWidth="2" style={{ stroke: "var(--viz-2)" }} />
            <circle cx="11" cy="5" r="3.5" strokeWidth="1.5" style={{ fill: "var(--viz-2)", stroke: "var(--surface)" }} />
          </svg>
          Média de {avgWindow} meses fechados
        </li>
      </ul>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-body">Ver como tabela</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-left" data-income-table>
            <thead>
              <tr className="label">
                <th className="py-1.5 font-normal">Mês</th>
                <th className="py-1.5 text-right font-normal">Faturamento</th>
                <th className="py-1.5 pl-3 font-normal">Situação</th>
                <th className="py-1.5 text-right font-normal">Média</th>
              </tr>
            </thead>
            <tbody>
              {data
                .filter((d) => d.total !== undefined)
                .map((d) => (
                  <tr key={d.key} className="border-t border-edge" data-row={d.key}>
                    <td className="py-1.5">{d.title}</td>
                    <td className="py-1.5 text-right tabular-nums text-ink">{brl(d.total ?? 0)}</td>
                    <td className="py-1.5 pl-3">{stateLabel[d.state ?? "fechado"]}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.avg === null || d.avg === undefined ? "–" : brl(d.avg)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
