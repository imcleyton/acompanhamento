"use client";

import { Check, Pencil, Plus, Upload } from "lucide-react";
import { Card } from "./ui";
import { EditButton } from "./finance-accounts";
import { categoryOf, monthOf, parcelaDetail, situationOf, type Card as CardData, type Fatura, type Parcela } from "@/lib/finance";
import { addDays, addMonths, formatShort, monthName, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";

/** Aba Cartões: a fatura que vence no mês, o que tem dentro dela e as próximas. */
export function CardsTab({
  cards,
  faturas,
  month,
  today,
  onToggleFatura,
  onEdit,
  onImport,
  onNewCard,
  onEditCard,
}: {
  cards: CardData[];
  faturas: Fatura[];
  month: string;
  today: ISODate;
  onToggleFatura: (key: string) => void;
  onEdit?: (p: Parcela) => void;
  onImport: (cardId: string) => void;
  onNewCard: () => void;
  onEditCard: (card: CardData) => void;
}) {
  if (cards.length === 0) {
    return (
      <Card>
        <h2 className="text-[20px] leading-[26px]">Nenhum cartão cadastrado</h2>
        <p className="mt-2 text-body">
          Cadastre o cartão com o dia em que a fatura fecha e o dia em que vence. Depois, as compras no cartão entram na fatura certa e dá
          para importar o extrato.
        </p>
        <button type="button" className="capsule capsule-action mt-4" onClick={onNewCard}>
          <Plus size={16} aria-hidden />
          Novo cartão
        </button>
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="flex justify-end lg:col-span-2">
        <button type="button" className="capsule" onClick={onNewCard}>
          <Plus size={16} aria-hidden />
          Novo cartão
        </button>
      </div>
      {cards.map((card) => {
        const mine = faturas.filter((f) => f.cardId === card.id);
        const current = mine.find((f) => monthOf(f.due) === month);
        const next = mine.filter((f) => monthOf(f.due) > month).slice(0, 3);
        const s = current ? situationOf({ kind: "pagar", due: current.due, paidOn: current.paidOn }, today) : null;
        const lines = current ? [...current.parcelas].sort((a, b) => (a.purchase ?? a.due).localeCompare(b.purchase ?? b.due)) : [];

        return (
          <Card key={card.id}>
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[20px] leading-[26px]">{card.name}</h2>
                <p className="label">
                  Fecha dia {card.closingDay} · vence dia {card.dueDay}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="capsule" onClick={() => onEditCard(card)} aria-label={`Editar o cartão ${card.name}`}>
                  <Pencil size={16} aria-hidden />
                  Editar
                </button>
                <button type="button" className="capsule" onClick={() => onImport(card.id)}>
                  <Upload size={16} aria-hidden />
                  Importar extrato
                </button>
              </div>
            </header>

            {current && s ? (
              <>
                <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="label">Fatura que vence em {formatShort(current.due)}</p>
                    <p className="num mt-1 [font-variant-numeric:normal]">{brlc(current.cents)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`chip ${s.chip}`}>{s.label}</span>
                    <button
                      type="button"
                      className="capsule"
                      aria-pressed={!!current.paidOn}
                      aria-label={`Fatura paga: ${card.name}`}
                      onClick={() => onToggleFatura(current.key)}
                    >
                      {current.paidOn ? <Check size={16} aria-hidden /> : null}
                      {current.paidOn ? "Fatura paga" : "Marcar como paga"}
                    </button>
                  </div>
                </div>
                <p className="label mt-1">
                  Compras de {formatShort(addDays(addMonths(current.closes, -1), 1))} a {formatShort(current.closes)} entram nesta fatura.
                </p>

                <ul className="mt-4 divide-y divide-edge" aria-label={`Lançamentos da fatura de ${card.name}`}>
                  {lines.map((p) => (
                    <li key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-ink">{p.description}</p>
                        <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            {p.purchase ? `${formatShort(p.purchase)} · ` : ""}
                            {categoryOf(p.category).label}
                            {parcelaDetail(p) ? ` · ${parcelaDetail(p)}` : ""}
                          </span>
                          {p.owner !== "Casa" && <span className="chip">{p.owner}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-ink">{brlc(p.cents)}</span>
                        {onEdit && !p.financingId && <EditButton label={p.description} onClick={() => onEdit(p)} />}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-5 text-body">Nenhuma fatura deste cartão vence em {monthName(`${month}-01`)}.</p>
            )}

            {next.length > 0 && (
              <div className="mt-5 border-t border-edge pt-4">
                <p className="label mb-2">Próximas faturas, só com o que já está lançado</p>
                <ul className="space-y-1.5">
                  {next.map((f) => (
                    <li key={f.key} className="flex items-baseline justify-between gap-3">
                      <span className="text-body">Vence em {formatShort(f.due)}</span>
                      <span className="tabular-nums text-ink">{brlc(f.cents)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
