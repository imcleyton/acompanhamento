"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayNumber, formatLong, formatMonthYear, type ISODate } from "@/lib/dates";
import { useMoney } from "./trading-bits";
import { monthCalendar, type Lanc } from "@/lib/trading";

const HEAD = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

/** Valor curto para caber na célula: +289, −85, +1,2 mil. */
const short = (cents: number) => {
  const v = Math.round(Math.abs(cents) / 100);
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  return v >= 1000 ? `${sign}${(v / 1000).toFixed(1).replace(".", ",")} mil` : `${sign}${v}`;
};

/**
 * Calendário do mês com o resultado de cada dia operado. A intensidade da cor segue o tamanho do resultado e o sinal vem escrito (+ ou −),
 * então a cor não é a única pista. Clicar num dia abre esse dia no Diário.
 */
export function TradingCalendar({
  lancs,
  month,
  maxMonth,
  onMonth,
  onPick,
}: {
  lancs: Lanc[];
  month: string;
  /** O último mês que pode ser mostrado. */
  maxMonth: string;
  onMonth: (m: string) => void;
  onPick: (date: ISODate) => void;
}) {
  const { cur, cs: usdcSigned } = useMoney();
  const { weeks, columns } = monthCalendar(lancs, month);
  const days = weeks.flat().flatMap((c) => (c.day ? [c.day] : []));
  const maxAbs = Math.max(1, ...days.map((d) => Math.abs(d.resultado)));
  const step = (n: number) => {
    const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <button type="button" className="capsule !h-9 !w-9 !p-0" aria-label="Mês anterior" onClick={() => onMonth(step(-1))}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <span className="text-ink" aria-live="polite">
          {formatMonthYear(`${month}-01`)}
        </span>
        <button
          type="button"
          className="capsule !h-9 !w-9 !p-0"
          aria-label="Próximo mês"
          disabled={month >= maxMonth}
          onClick={() => onMonth(step(1))}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      <div
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        role="grid"
        aria-label={`Resultado de cada dia de ${formatMonthYear(`${month}-01`)}`}
      >
        {HEAD.slice(0, columns).map((h) => (
          <div key={h} role="columnheader" className="label pb-1 text-center">
            {h}
          </div>
        ))}
        {weeks.flat().map((c, i) => {
          if (!c.date) return <div key={i} role="gridcell" aria-hidden className="h-14 sm:h-16" />;
          const d = c.day;
          if (!d)
            return (
              <div key={c.date} role="gridcell" className="h-14 rounded-lg border border-transparent p-1.5 text-xs text-muted sm:h-16">
                {dayNumber(c.date)}
              </div>
            );
          const tone = d.resultado >= 0 ? "var(--success)" : "var(--danger)";
          const mix = Math.round(14 + (Math.abs(d.resultado) / maxAbs) * 40);
          return (
            <button
              key={c.date}
              type="button"
              role="gridcell"
              data-day={c.date}
              aria-label={`${formatLong(c.date)}: resultado ${usdcSigned(d.resultado)}, ${d.ops} ${d.ops === 1 ? "operação" : "operações"}. Abrir no Diário.`}
              onClick={() => onPick(c.date as ISODate)}
              className="flex h-14 flex-col justify-between rounded-lg border border-edge p-1.5 text-left hover:border-accent sm:h-16"
              style={{ background: `color-mix(in srgb, ${tone} ${mix}%, transparent)` }}
            >
              <span className="text-xs text-body">{dayNumber(c.date)}</span>
              <span className="text-right text-[13px] font-medium leading-none tabular-nums text-ink">{short(d.resultado)}</span>
            </button>
          );
        })}
      </div>
      <p className="label mt-3">
        Resultado do dia em {cur === "USD" ? "dólares" : "reais"} (bruto menos taxas). Toque num dia para abri-lo no Diário.
      </p>
    </div>
  );
}
