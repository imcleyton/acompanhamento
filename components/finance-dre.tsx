"use client";

import { categoryOf, dreOf, groupLabel, shiftMonth, type Dre, type Parcela } from "@/lib/finance";
import { Card, CardTitle } from "./ui";
import { formatMonthYear, monthShort } from "@/lib/dates";
import { brlc, pct } from "@/lib/format";
import { bensChange, type Bem } from "@/lib/wealth";
import { AdjustCard } from "./finance-adjust";

const monthLabel = (ym: string) => formatMonthYear(`${ym}-01`);
const signed = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${brlc(Math.abs(c))}`;

type Row = { key: string; label: string; cur: number; prev: number; kind: "head" | "line" | "total" | "result" };

/** Linhas da tabela: cada categoria aparece nos dois meses, mesmo que num deles seja zero. */
function rowsOf(cur: Dre, prev: Dre, bens: Bem[]): Row[] {
  const out: Row[] = [];
  const lines = (a: { category: string; cents: number }[], b: { category: string; cents: number }[]) => {
    const ids = [...new Set([...a.map((l) => l.category), ...b.map((l) => l.category)])];
    return ids
      .map((id) => ({ id, cur: a.find((l) => l.category === id)?.cents ?? 0, prev: b.find((l) => l.category === id)?.cents ?? 0 }))
      .sort((x, y) => y.cur - x.cur || y.prev - x.prev);
  };
  const push = (id: string, c: Dre["receitas"], p: Dre["receitas"], label: string) => {
    out.push({ key: `${id}-h`, label, cur: c.total, prev: p.total, kind: "head" });
    for (const l of lines(c.lines, p.lines))
      out.push({ key: `${id}-${l.id}`, label: categoryOf(l.id).label, cur: l.cur, prev: l.prev, kind: "line" });
  };
  push("receita", cur.receitas, prev.receitas, groupLabel.receita);
  cur.despesas.forEach((g, i) => push(g.id, g, prev.despesas[i], groupLabel[g.id]));
  out.push({ key: "desp", label: "Total de despesas", cur: cur.despesasTotal, prev: prev.despesasTotal, kind: "total" });
  out.push({ key: "res", label: "Resultado do mês", cur: cur.resultado, prev: prev.resultado, kind: "result" });
  push("fora", cur.fora, prev.fora, "Fora do resultado (muda o patrimônio)");
  out.push({ key: "livre", label: "Livre no caixa", cur: cur.livre, prev: prev.livre, kind: "total" });
  if (bens.length > 0) {
    // Depreciação e valorização dos bens: o valor muda, mas nenhum dinheiro entra ou sai.
    const vc = bensChange(bens, cur.month);
    const vp = bensChange(bens, prev.month);
    out.push({ key: "bens-h", label: "Variação dos bens (não afeta o caixa)", cur: vc.total, prev: vp.total, kind: "head" });
    for (const b of bens) {
      out.push({
        key: `bens-${b.id}`,
        label: b.name,
        cur: vc.lines.find((l) => l.bem.id === b.id)?.cents ?? 0,
        prev: vp.lines.find((l) => l.bem.id === b.id)?.cents ?? 0,
        kind: "line",
      });
    }
    out.push({
      key: "res-bens",
      label: "Resultado depois da variação dos bens",
      cur: cur.resultado + vc.total,
      prev: prev.resultado + vp.total,
      kind: "total",
    });
  }
  return out;
}

/** Aba DRE: o resultado do mês por competência, contra o mês anterior, e os últimos seis meses. */
export function DreTab({ parcelas, month, bens }: { parcelas: Parcela[]; month: string; bens: Bem[] }) {
  const prevMonth = shiftMonth(month, -1);
  const cur = dreOf(parcelas, month);
  const prev = dreOf(parcelas, prevMonth);
  const rows = rowsOf(cur, prev, bens);
  const history = Array.from({ length: 6 }, (_, i) => dreOf(parcelas, shiftMonth(month, i - 5)));
  const margin = cur.receitas.total > 0 ? (cur.resultado / cur.receitas.total) * 100 : null;

  return (
    <div className="space-y-4">
      <Card className="!p-0">
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <CardTitle
            title={`DRE de ${monthLabel(month).toLowerCase()}`}
            hint={margin === null ? undefined : `Sobra ${pct(margin)} das receitas`}
          />
        </div>
        <div className="overflow-x-auto px-5 pb-5 sm:px-6 sm:pb-6">
          <table className="w-full min-w-[520px] text-left">
            <caption className="sr-only">
              Demonstração do resultado por competência, comparando {monthLabel(month)} com {monthLabel(prevMonth)}
            </caption>
            <thead>
              <tr className="label">
                <th scope="col" className="pb-2 font-normal">
                  Linha
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  {monthLabel(month)}
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  {monthLabel(prevMonth)}
                </th>
                <th scope="col" className="pb-2 text-right font-normal">
                  Variação
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const delta = r.cur - r.prev;
                const strong = r.kind !== "line";
                return (
                  <tr
                    key={r.key}
                    className={`border-t border-edge ${r.kind === "result" ? "bg-[var(--raised)]" : ""} ${strong ? "text-ink" : "text-body"}`}
                  >
                    <th scope="row" className={`py-2 pr-3 text-left ${strong ? "font-medium" : "pl-4 font-normal"}`}>
                      {r.label}
                    </th>
                    <td className="py-2 text-right tabular-nums">{r.cur === 0 && r.kind === "line" ? "–" : brlc(r.cur)}</td>
                    <td className="py-2 text-right tabular-nums text-muted">{r.prev === 0 && r.kind === "line" ? "–" : brlc(r.prev)}</td>
                    <td className="py-2 pl-3 text-right tabular-nums text-muted">{delta === 0 ? "–" : signed(delta)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <AdjustCard parcelas={parcelas} month={month} />

      <Card>
        <CardTitle title="Últimos seis meses" hint="resultado por competência" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left">
            <thead>
              <tr className="label">
                <th scope="col" className="pb-2 font-normal">
                  <span className="sr-only">Linha</span>
                </th>
                {history.map((h) => (
                  <th key={h.month} scope="col" className="pb-2 text-right font-normal">
                    {monthShort(`${h.month}-01`)} {h.month.slice(2, 4)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Receitas", (h: Dre) => h.receitas.total],
                  ["Despesas", (h: Dre) => h.despesasTotal],
                  ["Resultado", (h: Dre) => h.resultado],
                ] as const
              ).map(([label, pick]) => (
                <tr key={label} className={`border-t border-edge ${label === "Resultado" ? "text-ink" : "text-body"}`}>
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    {label}
                  </th>
                  {history.map((h) => (
                    <td key={h.month} className={`py-2 text-right tabular-nums ${h.month === month ? "text-ink" : ""}`}>
                      {brlc(pick(h))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="label">
        Competência: cada parcela do cartão, do seguro ou do financiamento entra no mês dela. Do financiamento, só os juros são despesa.
        Desconto, juros e taxa de um pagamento entram uma vez só: o desconto abate a própria categoria e os juros e a taxa de uma conta a
        pagar vão para Despesas financeiras (Tarifas e juros). Aporte, principal pago e compra de bem ficam fora do resultado e mudam o
        patrimônio. A variação dos bens (depreciação ou valorização) vem da taxa fixa de cada bem em Patrimônio e não mexe no caixa.
      </p>
    </div>
  );
}
