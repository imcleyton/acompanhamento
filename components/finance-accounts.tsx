"use client";

import { Car, Circle, CircleCheck, House, Package, Pencil } from "lucide-react";
import { useScreenAccess } from "./access-provider";
import { useBens } from "./bens-context";
import { Card } from "./ui";
import { Choice } from "./choice";
import { FilterSelect } from "./filter-select";
import {
  categories,
  categoryOf,
  owners,
  situationOf,
  sumCents,
  type CashRow,
  type Kind,
  type Owner,
  type SituationId,
} from "@/lib/finance";
import { dayNumber, formatShort, monthShort, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";

/** Etiqueta do bem a que a conta se refere: imóvel, veículo ou outro. */
export function AssetChip({ asset }: { asset: string }) {
  const bem = useBens().find((b) => b.id === asset);
  const Icon = bem?.type === "imovel" ? House : bem?.type === "veiculo" ? Car : Package;
  return (
    <span className="chip gap-1">
      <Icon size={12} aria-hidden />
      {bem?.name ?? "Bem"}
    </span>
  );
}

/** O lápis de editar uma linha. Não aparece para quem só pode ver a tela. */
export function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { readonly } = useScreenAccess();
  if (readonly) return null;
  return (
    <button type="button" aria-label={`Editar ${label}`} title="Editar" onClick={onClick} className="capsule !h-8 !w-8 shrink-0 !p-0">
      <Pencil size={15} aria-hidden />
    </button>
  );
}

/** Uma conta a pagar ou a receber, com o botão de marcar como paga e, nas contas que não são fatura, o de editar. */
export function CashItem({
  row,
  today,
  onToggle,
  onEdit,
}: {
  row: CashRow;
  today: ISODate;
  onToggle: (row: CashRow) => void;
  onEdit?: (row: CashRow) => void;
}) {
  const s = situationOf(row, today);
  const rec = row.kind === "receber";
  const Icon = row.paidOn ? CircleCheck : Circle;
  const category = row.type === "fatura" ? "Cartão" : categoryOf(row.category).label;

  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-x-3 border-t border-edge px-4 py-3 first:border-t-0 sm:grid-cols-[28px_36px_minmax(0,1fr)_auto] sm:px-5">
      <button
        type="button"
        aria-pressed={!!row.paidOn}
        aria-label={`${rec ? "Recebido" : "Pago"}: ${row.description}`}
        title={row.paidOn ? "Desmarcar" : rec ? "Marcar como recebido" : "Marcar como pago"}
        onClick={() => onToggle(row)}
        className={`mt-0.5 rounded-full ${row.paidOn ? "text-success" : "text-muted hover:text-ink"}`}
      >
        <Icon size={24} aria-hidden />
      </button>
      <span className="hidden text-center leading-5 sm:block" aria-hidden>
        <span className="block text-ink">{dayNumber(row.due)}</span>
        <span className="label block !text-[12px] !leading-4">{monthShort(row.due)}</span>
      </span>
      <div className="min-w-0">
        <p className={row.paidOn ? "text-body" : "text-ink"}>{row.description}</p>
        <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            <span className="sm:hidden">{formatShort(row.due)} · </span>
            {category}
            {row.detail ? ` · ${row.detail}` : ""}
          </span>
          {row.owner !== "Casa" && <span className="chip">{row.owner}</span>}
          {row.asset && <AssetChip asset={row.asset} />}
        </p>
      </div>
      <div className="flex items-start gap-2">
        <div className="flex flex-col items-end gap-1 text-right">
          <span className={`tabular-nums ${rec ? "text-success" : "text-ink"}`}>
            {rec ? "+" : ""}
            {brlc(row.cents)}
          </span>
          <span className={`chip ${s.chip}`}>{s.label}</span>
        </div>
        {onEdit && row.type === "parcela" && <EditButton label={row.description} onClick={() => onEdit(row)} />}
      </div>
    </li>
  );
}

type KindFilter = Kind | "todas";
type SituationFilter = "todas" | "abertas" | "pagas" | "atrasadas";
type OwnerFilter = Owner | "todos";

export type AccountFilters = { kind: KindFilter; situation: SituationFilter; category: string; owner: OwnerFilter };
export const noFilters: AccountFilters = { kind: "todas", situation: "todas", category: "todas", owner: "todos" };

const kinds: { value: KindFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "pagar", label: "A pagar" },
  { value: "receber", label: "A receber" },
];
const situations: { value: SituationFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "abertas", label: "Em aberto" },
  { value: "atrasadas", label: "Atrasadas" },
  { value: "pagas", label: "Pagas ou recebidas" },
];

/** As opções que valem para o que ficou guardado no navegador. */
export const accountFilterChoices = {
  kind: kinds.map((k) => k.value),
  situation: situations.map((x) => x.value),
  category: ["todas", ...categories.map((c) => c.id)],
  owner: ["todos", ...owners],
} as const;

/** Aplica os filtros da aba Contas. */
export function applyFilters(rows: CashRow[], f: AccountFilters, today: ISODate) {
  return rows.filter((r) => {
    const sit: SituationId = situationOf(r, today).id;
    return (
      (f.kind === "todas" || r.kind === f.kind) &&
      (f.category === "todas" || r.category === f.category) &&
      (f.owner === "todos" || r.owner === f.owner) &&
      (f.situation === "todas" ||
        (f.situation === "pagas" && sit === "paga") ||
        (f.situation === "abertas" && sit !== "paga") ||
        (f.situation === "atrasadas" && sit === "atrasada"))
    );
  });
}

/** Aba Contas: tudo que entra e sai no mês, com filtros. */
export function AccountsTab({
  rows,
  monthRows,
  filters,
  setFilters,
  today,
  onToggle,
  onEdit,
  onNew,
}: {
  rows: CashRow[];
  monthRows: CashRow[];
  filters: AccountFilters;
  setFilters: (f: AccountFilters) => void;
  today: ISODate;
  onToggle: (row: CashRow) => void;
  onEdit?: (row: CashRow) => void;
  onNew: () => void;
}) {
  const dirty = JSON.stringify(filters) !== JSON.stringify(noFilters);
  const set = <K extends keyof AccountFilters>(key: K, value: AccountFilters[K]) => setFilters({ ...filters, [key]: value });
  const entra = sumCents(rows.filter((r) => r.kind === "receber"));
  const sai = sumCents(rows.filter((r) => r.kind === "pagar"));
  // Só oferece as categorias que existem no mês, para o filtro nunca dar lista vazia à toa.
  const present = new Set(monthRows.map((r) => r.category));
  const options = [
    { value: "todas", label: "Todas" },
    ...categories.filter((c) => present.has(c.id) || c.id === filters.category).map((c) => ({ value: c.id, label: c.label })),
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Choice label="Tipo" value={filters.kind} onChange={(v) => set("kind", v)} options={kinds} />
      </div>
      <div className="mb-4 grid grid-cols-2 items-end gap-x-2 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
        <FilterSelect label="Situação" value={filters.situation} onChange={(v) => set("situation", v)} options={situations} />
        <FilterSelect label="Categoria" value={filters.category} onChange={(v) => set("category", v)} options={options} />
        <FilterSelect
          label="Responsável"
          value={filters.owner}
          onChange={(v) => set("owner", v)}
          options={[{ value: "todos" as OwnerFilter, label: "Todos" }, ...owners.map((o) => ({ value: o as OwnerFilter, label: o }))]}
        />
        {dirty && (
          <button
            type="button"
            onClick={() => setFilters(noFilters)}
            className="col-span-2 justify-self-start rounded-md text-accent hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      <p className="label mb-3" aria-live="polite">
        {rows.length} {rows.length === 1 ? "lançamento" : "lançamentos"} · entra {brlc(entra)} · sai {brlc(sai)}
      </p>

      {rows.length === 0 ? (
        <Card>
          <p className="text-body">{dirty ? "Nenhum lançamento com esses filtros neste mês." : "Nada lançado neste mês ainda."}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {dirty && (
              <button type="button" className="capsule" onClick={() => setFilters(noFilters)}>
                Limpar filtros
              </button>
            )}
            <button type="button" className="capsule" onClick={onNew}>
              Novo lançamento
            </button>
          </div>
        </Card>
      ) : (
        <Card className="!p-0">
          <ul aria-label="Contas do mês">
            {rows.map((r) => (
              <CashItem key={r.key} row={r} today={today} onToggle={onToggle} onEdit={onEdit} />
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
