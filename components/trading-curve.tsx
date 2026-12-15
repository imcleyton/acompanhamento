"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatShort } from "@/lib/dates";
import { useMoney } from "./trading-bits";
import { niceScale } from "@/lib/chart-scale";
import type { CurvePoint } from "@/lib/trading";

const R = 16;
const T = 16;
const B = 30;

/** Eixo em dólares, com o sinal de menos de verdade: 1,5 mil, −500, 0. */
export const axisUsd = (v: number, step: number) => {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1000)
    return `${sign}${(a / 1000)
      .toFixed(step < 1000 ? 1 : 0)
      .replace(".", ",")
      .replace(",0", "")} mil`;
  return `${sign}${Math.round(a)}`;
};

/** Resultado acumulado dia a dia, com a linha do zero em destaque: acima dela é lucro, abaixo é prejuízo. */
export function TradingCurve({ data }: { data: CurvePoint[] }) {
  const { c: usdc, cs: usdcSigned } = useMoney();
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  if (data.length === 0) {
    return <p className="text-body">Nenhum lançamento neste período. Use Novo lançamento para começar.</p>;
  }

  const W = Math.max(280, width);
  const narrow = W < 520;
  const H = narrow ? 220 : 260;
  const L = narrow ? 52 : 58;
  const iw = W - L - R;
  const ih = H - T - B;
  const n = data.length;
  const x = (i: number) => (n === 1 ? L + iw / 2 : L + (i / (n - 1)) * iw);

  const vals = [0, ...data.map((p) => p.value / 100)];
  const scale = niceScale(Math.min(...vals), Math.max(...vals));
  const lo = Math.min(...vals) >= 0 ? 0 : scale.lo;
  const { hi, step } = scale;
  const ticks = scale.ticks;
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * ih;
  const path = data.map((p, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(p.value / 100)}`).join(" ");
  const showDots = n <= 45;
  const labelEvery = Math.max(1, Math.ceil(n / (narrow ? 4 : 8)));
  const labelIdx: number[] = [];
  for (let i = 0; i < n; i += labelEvery) labelIdx.push(i);
  if (labelIdx[labelIdx.length - 1] !== n - 1) {
    if (n - 1 - labelIdx[labelIdx.length - 1] < labelEvery) labelIdx.pop();
    labelIdx.push(n - 1);
  }

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = n === 1 ? 0 : Math.round(((px - L) / iw) * (n - 1));
    setHover(i >= 0 && i < n ? i : null);
  }
  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? n - 2) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
    else if (e.key === "Escape") setHover(null);
  }

  const tip = hover === null ? null : data[hover];
  const tipLeft = hover === null ? 0 : Math.min(Math.max((x(hover) / W) * 100, 24), 76);
  const last = data[n - 1];

  return (
    <div>
      <div className="relative" ref={wrapRef}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-pan-y"
          role="img"
          tabIndex={0}
          aria-label={`Resultado acumulado dia a dia, de ${formatShort(data[0].date)} a ${formatShort(last.date)}, terminando em ${usdcSigned(last.value)}. Use as setas para ver cada dia, ou abra a tabela abaixo.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onFocus={() => setHover((h) => h ?? n - 1)}
          onBlur={() => setHover(null)}
        >
          {ticks
            .filter((t) => t >= lo && t <= hi)
            .map((t) => (
              <g key={t}>
                <line
                  x1={L}
                  x2={W - R}
                  y1={y(t)}
                  y2={y(t)}
                  strokeWidth={t === 0 ? 1.5 : 1}
                  style={{ stroke: t === 0 ? "var(--muted)" : "var(--edge)" }}
                />
                <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize={12} style={{ fill: "var(--muted)" }}>
                  {axisUsd(t, step)}
                </text>
              </g>
            ))}
          {labelIdx.map((i) => (
            <text
              key={data[i].date}
              x={x(i)}
              y={H - 8}
              textAnchor={i === 0 && n > 1 ? "start" : i === n - 1 && n > 1 ? "end" : "middle"}
              fontSize={12}
              style={{ fill: "var(--muted)" }}
            >
              {formatShort(data[i].date)}
            </text>
          ))}
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} strokeWidth={1} style={{ stroke: "var(--muted)", opacity: 0.5 }} />
          )}
          <path d={path} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ stroke: "var(--accent)" }} />
          {data.map((p, i) =>
            showDots || hover === i || i === n - 1 ? (
              <circle
                key={p.date}
                cx={x(i)}
                cy={y(p.value / 100)}
                r={hover === i ? 6 : showDots ? 3.5 : 4}
                strokeWidth={2}
                style={{ fill: "var(--accent)", stroke: "var(--surface)" }}
              />
            ) : null,
          )}
        </svg>

        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 -translate-x-1/2 whitespace-nowrap rounded-xl border border-edge bg-raised px-3 py-2 text-sm shadow-lg"
            style={{ left: `${tipLeft}%` }}
          >
            <div className="font-medium text-ink">{formatShort(tip.date)}</div>
            <div className="text-body">Dia: {usdcSigned(tip.day)}</div>
            <div className="text-body">Acumulado: {usdcSigned(tip.value)}</div>
          </div>
        )}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-body">Ver como tabela</summary>
        <div className="max-h-64 overflow-auto">
          <table className="mt-2 w-full text-left">
            <thead>
              <tr className="text-muted">
                <th className="py-1 font-normal">Dia</th>
                <th className="py-1 text-right font-normal">No dia</th>
                <th className="py-1 text-right font-normal">Acumulado</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.date} className="border-t border-edge">
                  <td className="py-1.5">{formatShort(p.date)}</td>
                  <td className="py-1.5 text-right tabular-nums">{usdcSigned(p.day)}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{usdc(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
