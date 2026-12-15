"use client";

import { Card } from "./ui";
import { FilterSelect } from "./filter-select";
import { LancRow } from "./trading-diary";
import { Money, useMoney } from "./trading-bits";
import {
  byAtivo,
  bySetup,
  inRange,
  periods,
  rangeOf,
  resultado,
  sortLancs,
  totalsOf,
  type Lanc,
  type Period,
  type Scope,
} from "@/lib/trading";
import type { ISODate } from "@/lib/dates";

export type OpFilters = {
  period: Period;
  ativo: string;
  setup: string;
  kind: "todos" | "operacao" | "resumo";
  result: "todos" | "ganhos" | "perdas";
};
export const noOpFilters: OpFilters = { period: "tudo", ativo: "todos", setup: "todos", kind: "todos", result: "todos" };

/** Operações: todos os lançamentos, do mais novo ao mais antigo, com filtros. */
export function OpsTab({
  scope,
  ativos,
  setups,
  filters,
  setFilters,
  today,
  onEdit,
  onRemove,
}: {
  scope: Scope;
  ativos: string[];
  setups: string[];
  filters: OpFilters;
  setFilters: (f: OpFilters) => void;
  today: ISODate;
  onEdit: (l: Lanc) => void;
  onRemove: (l: Lanc) => void;
}) {
  const range = rangeOf(filters.period, today);
  const shown = sortLancs(scope.rawLancs)
    .reverse()
    .filter(
      (l) =>
        inRange(l.date, range) &&
        (filters.ativo === "todos" || byAtivo(l) === filters.ativo) &&
        (filters.setup === "todos" || bySetup(l) === filters.setup) &&
        (filters.kind === "todos" || l.kind === filters.kind) &&
        (filters.result === "todos" || (filters.result === "ganhos" ? resultado(l) > 0 : resultado(l) < 0)),
    );
  const dirty = JSON.stringify(filters) !== JSON.stringify(noOpFilters);
  // As linhas mostram cada lançamento na sua moeda; o total da lista vem do recorte, já na moeda da visão.
  const ids = new Set(shown.map((l) => l.id));
  const sum = totalsOf(
    scope.lancs.filter((l) => ids.has(l.id)),
    [],
  );
  const m = useMoney();

  return (
    <div className="space-y-4">
      <div className="card !p-4 sm:!p-5">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-3">
          <FilterSelect
            label="Período"
            value={filters.period}
            onChange={(v) => setFilters({ ...filters, period: v })}
            options={periods.map((p) => ({ value: p.value, label: p.label }))}
          />
          <FilterSelect
            label="Ativo"
            value={filters.ativo}
            onChange={(v) => setFilters({ ...filters, ativo: v })}
            options={[{ value: "todos", label: "Todos" }, ...ativos.map((a) => ({ value: a, label: a }))]}
          />
          <FilterSelect
            label="Setup"
            value={filters.setup}
            onChange={(v) => setFilters({ ...filters, setup: v })}
            options={[{ value: "todos", label: "Todos" }, ...setups.map((s) => ({ value: s, label: s }))]}
          />
          <FilterSelect
            label="Tipo"
            value={filters.kind}
            onChange={(v) => setFilters({ ...filters, kind: v })}
            options={[
              { value: "todos", label: "Todos" },
              { value: "operacao", label: "Operações" },
              { value: "resumo", label: "Resumos do dia" },
            ]}
          />
          <FilterSelect
            label="Resultado"
            value={filters.result}
            onChange={(v) => setFilters({ ...filters, result: v })}
            options={[
              { value: "todos", label: "Todos" },
              { value: "ganhos", label: "Só ganhos" },
              { value: "perdas", label: "Só perdas" },
            ]}
          />
          {dirty && (
            <button type="button" className="capsule justify-self-start" onClick={() => setFilters(noOpFilters)}>
              Limpar filtros
            </button>
          )}
          <span className="label sm:ml-auto" data-count>
            {shown.length} {shown.length === 1 ? "lançamento" : "lançamentos"}
          </span>
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="text-body">Nenhum lançamento com esses filtros.</p>
        </Card>
      ) : (
        <>
          <p className="label" data-ops-total>
            Resultado do que está na lista: <Money cents={sum.resultado} /> · líquido {m.c(sum.bruto - sum.taxas - sum.mesa)}
          </p>
          <ul className="card !p-0 overflow-hidden">
            {shown.map((l) => (
              <LancRow key={l.id} l={l} withDate onEdit={onEdit} onRemove={onRemove} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
