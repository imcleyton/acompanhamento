"use client";

import { Plus } from "lucide-react";
import { AssetChip, EditButton } from "./finance-accounts";
import { Card, Progress } from "./ui";
import { financingState, monthOf, sumCents, type Financiamento } from "@/lib/finance";
import { formatShort } from "@/lib/dates";
import { brlc, pct } from "@/lib/format";

const ratePct = (r: number) => `${(r * 100).toFixed(2).replace(".", ",")}%`;

/** Aba Financiamentos: a dívida, o que cada parcela tem de juros e de principal e quanto falta. */
export function LoansTab({
  items,
  month,
  onNew,
  onEdit,
}: {
  items: Financiamento[];
  month: string;
  onNew: () => void;
  onEdit?: (f: Financiamento) => void;
}) {
  const states = items.map((f) => ({ f, s: financingState(f) }));
  const inMonth = states.flatMap(({ s }) => s.steps.filter((x) => monthOf(x.due) === month));
  const saldo = sumCents(states.map(({ s }) => ({ cents: s.saldo })));

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <dl className="grid min-w-0 flex-1 grid-cols-3 gap-4">
            <Stat label="Dívida total" value={brlc(saldo)} />
            <Stat label="Parcelas do mês" value={brlc(sumCents(inMonth))} />
            <Stat label="Juros do mês" value={brlc(inMonth.reduce((s, x) => s + x.juros, 0))} note="Só os juros contam no resultado" />
          </dl>
          <button type="button" className="capsule" onClick={onNew}>
            <Plus size={16} aria-hidden />
            Novo financiamento
          </button>
        </div>
      </Card>

      {items.length === 0 && (
        <Card>
          <p className="text-body">Nenhum financiamento cadastrado. Cadastre para ver juros, principal e saldo devedor de cada parcela.</p>
        </Card>
      )}

      {states.map(({ f, s }) => (
        <Card key={f.id}>
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-[20px] leading-[26px]">{f.description}</h2>
            {f.owner !== "Casa" && <span className="chip">{f.owner}</span>}
            {f.asset && <AssetChip asset={f.asset} />}
            {onEdit && (
              <span className="ml-auto">
                <EditButton label={f.description} onClick={() => onEdit(f)} />
              </span>
            )}
          </header>

          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Saldo devedor" value={brlc(s.saldo)} />
            <Stat label="Parcela" value={s.next ? brlc(s.next.cents) : "Quitado"} />
            <Stat label="Parcelas pagas" value={`${s.paidCount} de ${f.count}`} />
            <Stat label="Taxa" value={`${ratePct(f.rate)} ao mês`} />
          </dl>

          <div className="mt-4">
            <Progress value={s.amortizedPct} label={`Dívida já amortizada: ${f.description}`} />
            <p className="label mt-2">
              {pct(s.amortizedPct)} da dívida amortizada · {brlc(s.jurosPagos)} já pagos de juros
            </p>
          </div>

          {s.next && (
            <p className="mt-4 text-body">
              Próxima: parcela {s.next.n}, vence em {formatShort(s.next.due)}. Dos {brlc(s.next.cents)},{" "}
              <span className="text-ink">{brlc(s.next.juros)}</span> são juros e{" "}
              <span className="text-ink">{brlc(s.next.amortizacao)}</span> abatem a dívida.
            </p>
          )}

          {s.next && (
            <details className="mt-4">
              <summary className="cursor-pointer rounded-md text-accent hover:underline">Ver as próximas 6 parcelas</summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[480px] text-left">
                  <thead>
                    <tr className="label">
                      <th className="pb-2 font-normal">Parcela</th>
                      <th className="pb-2 font-normal">Vence</th>
                      <th className="pb-2 text-right font-normal">Juros</th>
                      <th className="pb-2 text-right font-normal">Abate a dívida</th>
                      <th className="pb-2 text-right font-normal">Saldo depois</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.steps
                      .filter((x) => !x.paidOn)
                      .slice(0, 6)
                      .map((x) => (
                        <tr key={x.n} className="border-t border-edge text-ink">
                          <td className="py-2 tabular-nums">{x.n}</td>
                          <td className="py-2">{formatShort(x.due)}</td>
                          <td className="py-2 text-right tabular-nums">{brlc(x.juros)}</td>
                          <td className="py-2 text-right tabular-nums">{brlc(x.amortizacao)}</td>
                          <td className="py-2 text-right tabular-nums">{brlc(x.saldo)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <p className="label mt-2">
                Tabela Price, calculada com a taxa informada. Confira com o contrato, que pode incluir seguro e tarifas.
              </p>
            </details>
          )}
        </Card>
      ))}
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="mt-1 font-heading text-[20px] leading-7 text-ink sm:text-[24px] sm:leading-8">{value}</dd>
      {note && <dd className="label mt-0.5">{note}</dd>}
    </div>
  );
}
