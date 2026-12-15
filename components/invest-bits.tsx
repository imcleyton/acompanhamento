import { brlcSigned, pctSigned } from "@/lib/format";
import { classLabel, purposeLabel, type Ativo } from "@/lib/invest";
import { formatShort, diffDays, type ISODate } from "@/lib/dates";

/** Valor com sinal, verde quando ganhou e vermelho quando perdeu. */
export function Gain({ cents, pct, className = "" }: { cents: number; pct?: number | null; className?: string }) {
  const tone = cents > 0 ? "text-success" : cents < 0 ? "text-danger" : "text-body";
  return (
    <span className={`tabular-nums ${tone} ${className}`}>
      {brlcSigned(cents)}
      {pct !== undefined && pct !== null && <span className="ml-1">({pctSigned(pct)})</span>}
    </span>
  );
}

/** Oscilação de preço em %, com a cor do sinal. */
export function Swing({ value }: { value: number | null }) {
  const tone = value === null ? "text-muted" : value > 0 ? "text-success" : value < 0 ? "text-danger" : "text-body";
  return <span className={`tabular-nums ${tone}`}>{pctSigned(value)}</span>;
}

/** Etiquetas do ativo: propósito, tipo, titular e, no curto prazo, a data prevista para vender. */
export function AtivoChips({ ativo, today }: { ativo: Ativo; today: ISODate }) {
  const days = ativo.sellBy ? diffDays(today, ativo.sellBy) : null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={`chip ${ativo.purpose === "reserva" ? "chip-accent" : ""}`}>{purposeLabel(ativo.purpose)}</span>
      <span className="chip">{classLabel(ativo.cls)}</span>
      {ativo.owner !== "Casa" && <span className="chip">{ativo.owner}</span>}
      {ativo.purpose === "curto" && ativo.sellBy && (
        <span className={`chip ${days !== null && days <= 30 ? "chip-warning" : ""}`}>
          Vender até {formatShort(ativo.sellBy)}
          {days !== null && days >= 0 ? ` · em ${days} ${days === 1 ? "dia" : "dias"}` : days !== null ? " · prazo passou" : ""}
        </span>
      )}
    </span>
  );
}
