"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useMoney } from "./trading-bits";
import { niceScale } from "@/lib/chart-scale";
import { axisUsd } from "./trading-curve";

export type DeltaBar = {
  key: string;
  /** Rótulo curto sob a barra. */
  label: string;
  /** Em centavos de dólar, positivo ou negativo. */
  value: number;
  /** Título e linhas do detalhe que aparece ao passar o mouse ou focar. */
  title: string;
  lines?: string[];
};

const R = 12;
const T = 14;
const B = 28;

/**
 * Barras que podem ser positivas ou negativas, a partir da linha do zero: ganho para cima, perda para baixo.
 * A direção da barra diz o sinal, então a cor nunca é a única pista. Uma linha de meta é opcional.
 */
export function DeltaBars({
  data,
  goal,
  goalLabel = "Meta",
  ariaLabel,
}: {
  data: DeltaBar[];
  goal?: number;
  goalLabel?: string;
  ariaLabel: string;
}) {
  const { cs: usdcSigned } = useMoney();
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(560);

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
  const H = narrow ? 200 : 220;
  const L = narrow ? 50 : 56;
  const iw = W - L - R;
  const ih = H - T - B;
  const slot = iw / data.length;
  const bw = Math.min(26, slot * 0.58);
  const x = (i: number) => L + (i + 0.5) * slot;

  const vals = data.map((d) => d.value / 100);
  const lowest = Math.min(0, ...vals);
  const highest = Math.max(0, ...vals, (goal ?? 0) / 100);
  const scale = niceScale(lowest, Math.max(highest, 1));
  const lo = lowest >= 0 ? 0 : scale.lo;
  const { hi, step } = scale;
  const ticks = scale.ticks.filter((t) => t >= lo && t <= hi);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * ih;
  const zero = y(0);

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.floor((((e.clientX - rect.left) / rect.width) * W - L) / slot);
    setHover(i >= 0 && i < data.length ? i : null);
  }
  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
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
          aria-label={`${ariaLabel} Use as setas para ver cada barra, ou abra a tabela abaixo.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onFocus={() => setHover((h) => h ?? data.length - 1)}
          onBlur={() => setHover(null)}
        >
          {ticks.map((t) => (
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
          {data.map((d, i) => {
            const v = d.value / 100;
            const top = y(Math.max(v, 0));
            const h = Math.max(d.value !== 0 ? 2 : 0, Math.abs(y(v) - zero));
            return (
              <g key={d.key}>
                <rect x={x(i) - slot / 2} y={T} width={slot} height={ih} fill="transparent" />
                {h > 0 && (
                  <rect
                    x={x(i) - bw / 2}
                    y={v >= 0 ? zero - h : top}
                    width={bw}
                    height={h}
                    rx={3}
                    data-bar={d.key}
                    style={{ fill: v >= 0 ? "var(--success)" : "var(--danger)", opacity: hover === null || hover === i ? 1 : 0.55 }}
                  />
                )}
                <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={12} style={{ fill: "var(--muted)" }}>
                  {narrow && data.length > 8 && i % 2 !== (data.length - 1) % 2 ? "" : d.label}
                </text>
              </g>
            );
          })}
          {goal !== undefined && goal > 0 && (
            <line
              x1={L}
              x2={W - R}
              y1={y(goal / 100)}
              y2={y(goal / 100)}
              strokeWidth={1.5}
              strokeDasharray="6 5"
              style={{ stroke: "var(--text)", opacity: 0.7 }}
            />
          )}
        </svg>

        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-xl border border-edge bg-raised px-3 py-2 text-sm shadow-lg"
            style={{ left: `${tipLeft}%` }}
          >
            <div className="font-medium text-ink">{tip.title}</div>
            <div className="text-body">{usdcSigned(tip.value)}</div>
            {tip.lines?.map((l) => (
              <div key={l} className="text-body">
                {l}
              </div>
            ))}
          </div>
        )}
      </div>

      {goal !== undefined && goal > 0 && (
        <p className="mt-2 flex items-center gap-2 text-sm text-body">
          <svg width="22" height="8" aria-hidden>
            <line x1="1" x2="21" y1="4" y2="4" strokeWidth="2" strokeDasharray="5 4" style={{ stroke: "var(--text)", opacity: 0.7 }} />
          </svg>
          {goalLabel}: {usdcSigned(goal).replace("+", "")}
        </p>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-body">Ver como tabela</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-left">
            <tbody>
              {data.map((d) => (
                <tr key={d.key} className="border-t border-edge">
                  <td className="py-1.5">{d.title}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{usdcSigned(d.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
