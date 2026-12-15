"use client";

import { createContext, useContext, type ReactNode } from "react";
import { money, moneySigned, moneyWholeSigned, type Cur } from "@/lib/format";

/** A moeda da visão atual: dólar em Todos e Internacional, reais no Brasil. Os gráficos e cartões leem daqui. */
const CurContext = createContext<Cur>("USD");
export const CurProvider = CurContext.Provider;
export const useCur = () => useContext(CurContext);

/** Formatadores na moeda da visão. */
export function useMoney() {
  const cur = useCur();
  return {
    cur,
    /** US$ 1.234,56 */
    c: (v: number) => money(cur, v),
    /** +US$ 1.234,56 */
    cs: (v: number) => moneySigned(cur, v),
    /** +US$ 1.234 */
    ws: (v: number) => moneyWholeSigned(cur, v),
  };
}

/** Valor com o sinal escrito (+ ou −) e a cor de apoio: o sinal nunca depende só da cor. Sem `cur`, usa a moeda da visão. */
export function Money({ cents, cur, className = "" }: { cents: number; cur?: Cur; className?: string }) {
  const ctx = useCur();
  const tone = cents > 0 ? "text-success" : cents < 0 ? "text-danger" : "";
  return <span className={`whitespace-nowrap tabular-nums ${tone} ${className}`}>{moneySigned(cur ?? ctx, cents)}</span>;
}

/** Cartão de indicador com valor assinado: o valor vem colorido pelo sinal. */
export function SignedKpi({ label, cents, note }: { label: string; cents: number; note?: ReactNode }) {
  const cur = useCur();
  const tone = cents > 0 ? "text-success" : cents < 0 ? "text-danger" : "";
  return (
    <div className="card flex flex-col gap-1 !p-5">
      <span className="label">{label}</span>
      <span className={`num-fit ${tone}`}>{moneyWholeSigned(cur, cents)}</span>
      {note && <span className="text-sm leading-5 text-body">{note}</span>}
    </div>
  );
}

/** Uma linha de conta: nome à esquerda, valor à direita. */
export function Line({ label, children, strong = false, hint }: { label: string; children: ReactNode; strong?: boolean; hint?: string }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-t border-edge py-2.5 first:border-t-0 ${strong ? "text-ink" : "text-body"}`}
    >
      <dt className="min-w-0">
        <span className={strong ? "font-medium" : ""}>{label}</span>
        {hint && <span className="label block">{hint}</span>}
      </dt>
      <dd className="whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  );
}
