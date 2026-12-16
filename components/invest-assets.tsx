"use client";

import { ChevronRight, Pencil, Plus, RefreshCw } from "lucide-react";
import { Card } from "./ui";
import { Choice } from "./choice";
import { FilterSelect } from "./filter-select";
import { Sparkline } from "./sparkline";
import { AtivoChips, Gain, Swing } from "./invest-bits";
import { Composition } from "./invest-composition";
import { formatShort, type ISODate } from "@/lib/dates";
import { brlc, brlcSigned, qtyFmt } from "@/lib/format";
import { owners, type Owner } from "@/lib/finance";
import {
  assetClasses,
  cashOf,
  composicaoOf,
  periodStart,
  periods,
  proventoLabel,
  purposes,
  sortMovs,
  variation,
  type AssetClass,
  type Movimento,
  type Period,
  type Purpose,
  type Row,
} from "@/lib/invest";

export type AssetFilters = { purpose: Purpose | "todos"; cls: AssetClass | "todos"; owner: Owner | "todos" };
export const noAssetFilters: AssetFilters = { purpose: "todos", cls: "todos", owner: "todos" };
/** As opções que valem para o que ficou guardado no navegador. */
export const assetFilterChoices = {
  purpose: ["todos", ...purposes.map((p) => p.value)],
  cls: ["todos", ...assetClasses.map((c) => c.value)],
  owner: ["todos", ...owners],
} as const;

type Props = {
  rows: Row[];
  movs: Movimento[];
  filters: AssetFilters;
  setFilters: (f: AssetFilters) => void;
  period: Period;
  setPeriod: (p: Period) => void;
  today: ISODate;
  openId: string | null;
  onToggle: (id: string | null) => void;
  onPrice: (id: string) => void;
  onEdit: (id: string) => void;
  onMove: (id: string) => void;
};

const sourceLabel = { manual: "digitado", importado: "do arquivo importado", cotacao: "cotação" } as const;

/** Lista dos ativos com filtros, oscilação por período e os detalhes de cada um. */
export function AssetsTab({ rows, movs, filters, setFilters, period, setPeriod, today, openId, onToggle, onPrice, onEdit, onMove }: Props) {
  const dirty = JSON.stringify(filters) !== JSON.stringify(noAssetFilters);
  const set = <K extends keyof AssetFilters>(key: K, value: AssetFilters[K]) => setFilters({ ...filters, [key]: value });
  const shown = rows
    .filter(
      (r) =>
        (filters.purpose === "todos" || r.ativo.purpose === filters.purpose) && (filters.cls === "todos" || r.ativo.cls === filters.cls),
    )
    .filter((r) => filters.owner === "todos" || r.ativo.owner === filters.owner)
    .sort((a, b) => b.value - a.value);
  const periodLabel = periods.find((p) => p.value === period)?.label.toLowerCase() ?? "";

  return (
    <div className="space-y-4">
      <div className="card !p-4 sm:!p-5">
        <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-3">
          <FilterSelect
            label="Para que serve"
            value={filters.purpose}
            onChange={(v) => set("purpose", v)}
            options={[{ value: "todos", label: "Todos" }, ...purposes.map((p) => ({ value: p.value, label: p.label }))]}
          />
          <FilterSelect
            label="Tipo"
            value={filters.cls}
            onChange={(v) => set("cls", v)}
            options={[{ value: "todos", label: "Todos" }, ...assetClasses.map((c) => ({ value: c.value, label: c.label }))]}
          />
          <FilterSelect
            label="De quem é"
            value={filters.owner}
            onChange={(v) => set("owner", v)}
            options={[{ value: "todos", label: "Todos" }, ...owners.map((o) => ({ value: o, label: o }))]}
          />
          {dirty && (
            <button type="button" className="capsule justify-self-start" onClick={() => setFilters(noAssetFilters)}>
              Limpar filtros
            </button>
          )}
          <div className="max-w-full overflow-x-auto sm:ml-auto">
            <Choice label="Oscilação do preço" value={period} onChange={setPeriod} options={periods} />
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="text-body">Nenhum ativo com esses filtros.</p>
        </Card>
      ) : (
        <ul className="card !p-0 overflow-hidden">
          {shown.map((r) => (
            <AssetRow
              key={r.ativo.id}
              row={r}
              movs={movs}
              period={period}
              periodLabel={periodLabel}
              today={today}
              open={openId === r.ativo.id}
              onToggle={onToggle}
              onPrice={onPrice}
              onEdit={onEdit}
              onMove={onMove}
            />
          ))}
        </ul>
      )}
      <p className="label">
        Preço médio = custo do que está em carteira dividido pela quantidade. A venda baixa o custo pelo preço médio. Oscilação = quanto o
        preço mudou no período, sem contar proventos. Total acumulado = valor de mercado + o que as vendas devolveram + proventos; a
        valorização inclui o lucro das vendas.
      </p>
    </div>
  );
}

function AssetRow({
  row: r,
  movs,
  period,
  periodLabel,
  today,
  open,
  onToggle,
  onPrice,
  onEdit,
  onMove,
}: {
  row: Row;
  movs: Movimento[];
  period: Period;
  periodLabel: string;
  today: ISODate;
  open: boolean;
  onToggle: (id: string | null) => void;
  onPrice: (id: string) => void;
  onEdit: (id: string) => void;
  onMove: (id: string) => void;
}) {
  const a = r.ativo;
  const swing = variation(a, period, today);
  const start = periodStart(period, today);
  const spark = a.history.filter((h) => h.date >= start).map((h) => h.cents);
  const own = sortMovs(movs.filter((m) => m.ativoId === a.id)).reverse();
  const empty = r.pos.qty === 0;
  const comp = open ? composicaoOf(r, movs, today) : null;

  return (
    <li className="border-t border-edge first:border-t-0">
      {/* A folga em volta do botão deixa o zoom do hover caber dentro do cartão, sem ser cortado. */}
      <div className="px-2 py-1">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`ativo-${a.id}`}
          onClick={() => onToggle(open ? null : a.id)}
          className="row-zoom grid w-full grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-x-3 px-2 py-3 text-left sm:px-3"
        >
          <ChevronRight size={18} aria-hidden className={`mt-1 text-muted transition-transform ${open ? "rotate-90" : ""}`} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-ink">{a.ticker}</span>
              {a.name !== a.ticker && <span className="truncate text-sm text-body">{a.name}</span>}
            </span>
            <span className="mt-1.5 block">
              <AtivoChips ativo={a} today={today} />
            </span>
          </span>
          <span className="text-right">
            <span className="block tabular-nums text-ink">{empty ? "Sem posição" : brlc(r.value)}</span>
            {!empty && <Gain cents={r.pl} pct={r.plPct} className="text-sm" />}
            <span className="label mt-0.5 block">
              {periodLabel}: <Swing value={swing} />
            </span>
          </span>
        </button>
      </div>

      {open && (
        <div id={`ativo-${a.id}`} className="border-t border-edge bg-surface/40 px-4 py-4 sm:px-5 sm:pl-[52px]">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Quantidade" value={qtyFmt(r.pos.qty)} />
            <Stat label="Preço médio" value={r.pos.qty > 0 ? brlc(r.pos.avg) : "–"} />
            <Stat label="Preço atual" value={brlc(a.price)} note={`${formatShort(a.priceDate)} · ${sourceLabel[a.priceSource]}`} />
            <Stat label="Custo em carteira" value={brlc(r.pos.cost)} />
            <Stat label="Proventos recebidos" value={brlc(r.pos.proventos)} />
            <Stat label="Lucro das vendas" value={r.pos.realized === 0 ? "–" : brlcSigned(r.pos.realized)} />
            <div className="col-span-2 flex items-center gap-3">
              <Sparkline values={spark} label={`Preço de ${a.ticker}, ${periodLabel}`} width={120} height={36} />
              <span className="label">
                {spark.length >= 2 ? (
                  <>
                    Oscilação {periodLabel}: <Swing value={swing} />
                  </>
                ) : (
                  "O histórico ainda é curto para esse período."
                )}
              </span>
            </div>
          </dl>

          {comp && <Composition comp={comp} />}

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="capsule" onClick={() => onMove(a.id)}>
              <Plus size={16} aria-hidden />
              Lançar
            </button>
            <button type="button" className="capsule" onClick={() => onPrice(a.id)}>
              <RefreshCw size={16} aria-hidden />
              Atualizar preço
            </button>
            <button type="button" className="capsule" aria-label={`Editar ${a.ticker}`} onClick={() => onEdit(a.id)}>
              <Pencil size={16} aria-hidden />
              Editar
            </button>
          </div>

          {own.length > 0 && (
            <div className="mt-5">
              <h4 className="label mb-2">Últimos lançamentos</h4>
              <ul className="text-sm">
                {own.slice(0, 5).map((m) => (
                  <li key={m.id} className="flex items-baseline justify-between gap-3 border-t border-edge py-2 first:border-t-0">
                    <span className="min-w-0 text-body">
                      {formatShort(m.date)} ·{" "}
                      {m.type === "compra"
                        ? `Compra de ${qtyFmt(m.qty)}${m.origin === "financas" ? " (aporte de Finanças)" : ` a ${brlc(m.unit)}`}`
                        : m.type === "venda"
                          ? `Venda de ${qtyFmt(m.qty)} a ${brlc(m.unit)}`
                          : proventoLabel(m.kind)}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-ink">{brlc(cashOf(m))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="mt-1 tabular-nums text-ink">{value}</dd>
      {note && <dd className="label mt-0.5">{note}</dd>}
    </div>
  );
}
