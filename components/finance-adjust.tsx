"use client";

import { Plus } from "lucide-react";
import type { ChangeEvent } from "react";
import { Field } from "./dialog";
import { MoneyInput } from "./money-input";
import {
  adjustSummary,
  adjustedCents,
  checkAdjust,
  hasAdjust,
  noAdjust,
  parseMoney,
  type Adjust,
  type AdjustErrors,
  type Kind,
  type Parcela,
} from "@/lib/finance";
import { Card, CardTitle } from "./ui";
import { formatMonthYear } from "@/lib/dates";
import { moneyText } from "@/lib/money-mask";
import { brlc } from "@/lib/format";

/** O texto dos três campos como a pessoa digitou. Vazio vale zero. */
export type AdjustText = { discount: string; interest: string; fee: string };
export const emptyAdjustText: AdjustText = { discount: "", interest: "", fee: "" };

export const adjustToText = (a?: Adjust): AdjustText =>
  a
    ? {
        discount: a.discount > 0 ? moneyText(a.discount) : "",
        interest: a.interest > 0 ? moneyText(a.interest) : "",
        fee: a.fee > 0 ? moneyText(a.fee) : "",
      }
    : emptyAdjustText;

/** Lê os três campos. `errors` traz o que está escrito de um jeito que não dá para entender ou que não faz sentido com o valor. */
export function readAdjust(text: AdjustText, kind: Kind, base: number | null): { adj: Adjust; errors: AdjustErrors } {
  const adj: Adjust = { ...noAdjust };
  const errors: AdjustErrors = {};
  for (const key of ["discount", "interest", "fee"] as const) {
    const t = text[key].trim();
    if (!t) continue;
    const c = parseMoney(t);
    if (c === null) errors[key] = "Informe um valor, como 10,00.";
    else if (c < 0) errors[key] = "Use um valor positivo.";
    else adj[key] = c;
  }
  if (base && base > 0) Object.assign(errors, { ...checkAdjust(kind, base, adj), ...errors });
  return { adj, errors };
}

/**
 * O "+ Desconto, juros ou taxa" de um lançamento: abre os três campos e mostra o total que de fato sai (ou entra) da conta.
 * `open` e `text` ficam com quem usa, que também lê os valores na hora de salvar (`readAdjust`).
 */
export function AdjustBlock({
  kind,
  base,
  open,
  setOpen,
  text,
  setText,
  errors,
  clearError,
}: {
  kind: Kind;
  /** O valor cheio em centavos, ou null enquanto não foi digitado. */
  base: number | null;
  open: boolean;
  setOpen: (v: boolean) => void;
  text: AdjustText;
  setText: (t: AdjustText) => void;
  errors: AdjustErrors;
  clearError: (key: keyof Adjust) => void;
}) {
  if (!open) {
    return (
      <button type="button" className="capsule justify-self-start" aria-expanded={false} onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden />
        Desconto, juros ou taxa
      </button>
    );
  }

  const { adj, errors: _live } = readAdjust(text, kind, base);
  const ok = Object.keys(_live).length === 0;
  const total = base && base > 0 && ok ? adjustedCents(kind, base, adj) : null;
  const pagar = kind === "pagar";
  const set = (key: keyof Adjust) => (e: ChangeEvent<HTMLInputElement>) => {
    setText({ ...text, [key]: e.target.value });
    clearError(key);
  };

  return (
    <fieldset className="grid gap-3 rounded-xl border border-edge p-4" aria-label="Desconto, juros e taxa" data-adjust>
      <div className="flex items-start justify-between gap-3">
        <p className="label">
          {pagar
            ? "O desconto abate o valor. Os juros e a taxa somam ao que você paga."
            : "O desconto e a taxa reduzem o que você recebe. Os juros somam."}
        </p>
        <button
          type="button"
          className="capsule !h-8 shrink-0 !px-3"
          onClick={() => {
            setText(emptyAdjustText);
            setOpen(false);
            (["discount", "interest", "fee"] as const).forEach(clearError);
          }}
        >
          Remover
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Desconto" error={errors.discount}>
          <MoneyInput className="input" value={text.discount} placeholder="0,00" onChange={set("discount")} />
        </Field>
        <Field label="Juros" error={errors.interest}>
          <MoneyInput className="input" value={text.interest} placeholder="0,00" onChange={set("interest")} />
        </Field>
        <Field label="Taxa" error={errors.fee}>
          <MoneyInput className="input" value={text.fee} placeholder="0,00" onChange={set("fee")} />
        </Field>
      </div>
      <p className="label text-body" aria-live="polite" data-adjust-total>
        {total !== null && base !== null
          ? hasAdjust(adj)
            ? `${pagar ? "Total a pagar" : "Total a receber"}: ${brlc(total)} (valor ${brlc(base)}${adj.discount > 0 ? ` − desconto ${brlc(adj.discount)}` : ""}${adj.interest > 0 ? ` + juros ${brlc(adj.interest)}` : ""}${adj.fee > 0 ? ` ${pagar ? "+" : "−"} taxa ${brlc(adj.fee)}` : ""}).`
            : `${pagar ? "Total a pagar" : "Total a receber"}: ${brlc(total)}.`
          : "Digite o valor do lançamento para ver o total."}
      </p>
    </fieldset>
  );
}

const signed = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${brlc(Math.abs(c))}`;

/**
 * "Descontos, juros e taxas do mês": só uma leitura, com o efeito de cada um no resultado (+ economizou, − custou).
 * O que está aqui já está dentro das categorias e do caixa; não se soma de novo. Some se o mês não teve nenhum.
 */
export function AdjustCard({ parcelas, month, className = "" }: { parcelas: Parcela[]; month: string; className?: string }) {
  const s = adjustSummary(parcelas, month);
  if (s.count === 0) return null;
  const rows: [string, number][] = [
    ["Descontos", s.discount],
    ["Juros", s.interest],
    ["Taxas", s.fee],
  ];
  return (
    <Card className={className} data-adjust-card>
      <CardTitle
        title="Descontos, juros e taxas"
        hint={`em ${formatMonthYear(`${month}-01`).toLowerCase()}, ${s.count} ${s.count === 1 ? "pagamento" : "pagamentos"}`}
      />
      <dl className="grid gap-2">
        {rows.map(([label, cents]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-body">{label}</dt>
            <dd className={`tabular-nums ${cents > 0 ? "text-success" : cents < 0 ? "text-ink" : "text-muted"}`} data-adjust-line={label}>
              {cents === 0 ? "–" : signed(cents)}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-edge pt-2">
          <dt className="text-ink">Efeito no resultado</dt>
          <dd className="tabular-nums text-ink" data-adjust-line="Total">
            {s.net === 0 ? brlc(0) : signed(s.net)}
          </dd>
        </div>
      </dl>
      <p className="label mt-3">
        Já estão dentro do resultado e do caixa, em cada categoria e em Despesas financeiras. Aqui só aparecem à parte, e não somam de novo.
      </p>
    </Card>
  );
}
