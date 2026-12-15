"use client";

import { ArrowDownLeft, ArrowUpRight, Coins, Trash2 } from "lucide-react";
import { Card, CardTitle } from "./ui";
import { BarsChart } from "./bars-chart";
import { FilterSelect } from "./filter-select";
import { Gain } from "./invest-bits";
import { addMonths, formatMonthYear, formatShort, monthShort, type ISODate } from "@/lib/dates";
import { brlc, pctSigned, qtyFmt } from "@/lib/format";
import { monthOf, shiftMonth } from "@/lib/finance";
import { cashOf, proventoLabel, proventosOfMonth, sortMovs, type Ativo, type MovType, type Movimento, type Row } from "@/lib/invest";

// ---------- Proventos ----------

/** Dividendos, rendimentos e juros recebidos: mês a mês e por ativo. */
export function ProventosTab({ rows, movs, month, today }: { rows: Row[]; movs: Movimento[]; month: string; today: ISODate }) {
  const bars = Array.from({ length: 12 }, (_, i) => {
    const m = shiftMonth(month, i - 11);
    return { key: m, label: monthShort(`${m}-01`), value: proventosOfMonth(movs, m), title: formatMonthYear(`${m}-01`) };
  });
  const total12 = bars.reduce((s, b) => s + b.value, 0);
  const since = addMonths(today, -12);
  const lines = rows
    .map((r) => {
      const mine = movs.filter((m) => m.ativoId === r.ativo.id && m.type === "provento" && m.date <= today);
      const last12 = mine.filter((m) => m.date > since).reduce((s, m) => s + cashOf(m), 0);
      const all = mine.reduce((s, m) => s + cashOf(m), 0);
      return { r, last12, all, yoc: r.pos.cost > 0 ? (last12 / r.pos.cost) * 100 : null };
    })
    .filter((l) => l.all > 0)
    .sort((a, b) => b.last12 - a.last12);
  const totalAll = lines.reduce((s, l) => s + l.all, 0);

  return (
    <div className="grid grid-cols-12 gap-4">
      <Card className="col-span-12">
        <CardTitle title="Proventos por mês" hint={`${brlc(total12)} nos últimos 12 meses`} />
        <BarsChart data={bars} ariaLabel="Proventos recebidos em cada um dos últimos 12 meses." />
      </Card>

      <Card className="col-span-12">
        <CardTitle title="Por ativo" hint={`${brlc(totalAll)} desde o início`} />
        {lines.length === 0 ? (
          <p className="text-body">Nenhum provento lançado ainda. Use Novo lançamento e escolha Provento.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left">
              <thead>
                <tr className="label">
                  <th className="py-2 font-normal">Ativo</th>
                  <th className="py-2 text-right font-normal">12 meses</th>
                  <th className="py-2 text-right font-normal">Desde o início</th>
                  <th className="py-2 text-right font-normal">Sobre o custo</th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ r, last12, all, yoc }) => (
                  <tr key={r.ativo.id} className="border-t border-edge">
                    <td className="py-2.5 text-ink">{r.ativo.ticker}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink">{brlc(last12)}</td>
                    <td className="py-2.5 text-right tabular-nums">{brlc(all)}</td>
                    <td className="py-2.5 text-right tabular-nums">{yoc === null ? "–" : pctSigned(yoc).replace("+", "")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="label mt-4">
          Sobre o custo = proventos dos últimos 12 meses divididos pelo que você pagou pelo que ainda tem em carteira.
        </p>
      </Card>
    </div>
  );
}

// ---------- Movimentos ----------

export type MoveFilters = { ativo: string; type: MovType | "todos" };
export const noMoveFilters: MoveFilters = { ativo: "todos", type: "todos" };

const originLabel = { manual: "À mão", importado: "Importado", financas: "De Finanças" } as const;
const typeLabel: Record<MovType, string> = { compra: "Compra", venda: "Venda", provento: "Provento" };

/** Tudo o que entrou na carteira, do mais novo para o mais antigo. Só o que foi lançado aqui pode ser removido. */
export function MovesTab({
  movs,
  ativos,
  filters,
  setFilters,
  onRemove,
}: {
  movs: Movimento[];
  ativos: Ativo[];
  filters: MoveFilters;
  setFilters: (f: MoveFilters) => void;
  onRemove: (m: Movimento) => void;
}) {
  const byId = new Map(ativos.map((a) => [a.id, a]));
  const shown = sortMovs(movs)
    .reverse()
    .filter((m) => (filters.ativo === "todos" || m.ativoId === filters.ativo) && (filters.type === "todos" || m.type === filters.type));
  const dirty = JSON.stringify(filters) !== JSON.stringify(noMoveFilters);

  return (
    <div className="space-y-4">
      <div className="card !p-4 sm:!p-5">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-3">
          <FilterSelect
            label="Ativo"
            value={filters.ativo}
            onChange={(v) => setFilters({ ...filters, ativo: v })}
            options={[{ value: "todos", label: "Todos" }, ...ativos.map((a) => ({ value: a.id, label: a.ticker }))]}
          />
          <FilterSelect
            label="Tipo"
            value={filters.type}
            onChange={(v) => setFilters({ ...filters, type: v })}
            options={[
              { value: "todos", label: "Todos" },
              { value: "compra", label: "Compras" },
              { value: "venda", label: "Vendas" },
              { value: "provento", label: "Proventos" },
            ]}
          />
          {dirty && (
            <button type="button" className="capsule justify-self-start" onClick={() => setFilters(noMoveFilters)}>
              Limpar filtros
            </button>
          )}
          <span className="label sm:ml-auto">{shown.length} lançamentos</span>
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="text-body">Nenhum lançamento com esses filtros.</p>
        </Card>
      ) : (
        <ul className="card !p-0 overflow-hidden">
          {shown.map((m) => {
            const a = byId.get(m.ativoId);
            const Icon = m.type === "compra" ? ArrowDownLeft : m.type === "venda" ? ArrowUpRight : Coins;
            const origin = originLabel[m.origin ?? "manual"];
            const removable = m.origin !== "financas";
            return (
              <li
                key={m.id}
                className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-3 border-t border-edge px-4 py-3 first:border-t-0 sm:px-5"
              >
                <Icon size={20} aria-hidden className="mt-0.5 text-muted" />
                <div className="min-w-0">
                  <p className="text-ink">
                    {a?.ticker ?? "Ativo removido"} · {typeLabel[m.type]}
                  </p>
                  <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      {formatShort(m.date)}
                      {m.type === "provento"
                        ? ` · ${proventoLabel(m.kind)}`
                        : m.origin === "financas"
                          ? ` · ${qtyFmt(m.qty)} a ${brlc(m.unit)}, ao preço do dia`
                          : ` · ${qtyFmt(m.qty)} a ${brlc(m.unit)}${m.fees ? ` + ${brlc(m.fees)} de taxas` : ""}`}
                    </span>
                    <span className={`chip ${m.origin === "financas" ? "chip-accent" : ""}`}>{origin}</span>
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="tabular-nums text-ink">
                    {m.type === "compra" ? "−" : "+"}
                    {brlc(cashOf(m))}
                  </span>
                  {removable ? (
                    <button
                      type="button"
                      className="rounded-md p-1 text-muted hover:text-danger"
                      aria-label={`Remover ${typeLabel[m.type].toLowerCase()} de ${a?.ticker ?? "ativo"} em ${formatShort(m.date)}`}
                      title="Remover"
                      onClick={() => onRemove(m)}
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  ) : (
                    <span className="w-6" aria-hidden />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="label">
        Compra aparece como saída de caixa e venda e provento como entrada. Os aportes de Finanças ligados a um ativo entram aqui como
        compra, ao preço do dia do pagamento, e se alteram lá, no lançamento de origem.
      </p>
    </div>
  );
}
