"use client";

import { Card, CardTitle, Progress } from "./ui";
import { Checks, MonthChip, Questions, Stat } from "./reviews-bits";
import { formatShort } from "@/lib/dates";
import { brl, moneyWholeSigned, pct, usdc } from "@/lib/format";
import type { Answers, Review } from "@/lib/mock";
import type { MonthClosing } from "@/lib/painel";
import { firstClosingDay, monthNumbers, reviewOf, statusOf, type MonthView } from "@/lib/reviews";

/** A lista dos meses do ano até o de hoje, cada um com a situação e o faturamento. */
export function MonthList({
  months,
  closings,
  selected,
  today,
  hasIncome,
  onSelect,
}: {
  months: MonthView[];
  closings: MonthClosing[];
  selected: string;
  today: string;
  hasIncome: boolean;
  onSelect: (month: string) => void;
}) {
  return (
    <Card className="col-span-12 lg:col-span-4 lg:self-start" data-month-list>
      <CardTitle title={`Meses de ${today.slice(0, 4)}`} />
      <ul className="space-y-2">
        {months.map((m) => {
          const status = statusOf(m, closings, today);
          const n = monthNumbers(m, closings);
          return (
            <li key={m.month}>
              <button
                type="button"
                data-month-item={m.month}
                aria-pressed={m.month === selected}
                onClick={() => onSelect(m.month)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  m.month === selected ? "border-accent bg-raised" : "border-edge hover:border-accent"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-ink">{m.label}</span>
                  <span className="block text-sm tabular-nums text-body">
                    {hasIncome && n ? brl(n.total) : `Resultado ${brl(m.house.resultado / 100)}`}
                  </span>
                </span>
                <MonthChip status={status} />
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** O mês escolhido: o faturamento, a foto da casa, as pendências e, no fim, as três perguntas com Fechar ou Reabrir. */
export function MonthDetail({
  view,
  prev,
  closings,
  reviews,
  today,
  goal,
  hasIncome,
  aporteMeta,
  answers,
  onAnswers,
  onClose,
  onReopen,
}: {
  view: MonthView;
  prev: MonthView | undefined;
  closings: MonthClosing[];
  reviews: Review[];
  today: string;
  goal: number;
  hasIncome: boolean;
  aporteMeta: number;
  answers: Answers;
  onAnswers: (a: Answers) => void;
  onClose: () => void;
  onReopen: () => void;
}) {
  const status = statusOf(view, closings, today);
  const closing = closings.find((c) => c.month === view.month);
  const nums = monthNumbers(view, closings);
  const prevNums = prev ? monthNumbers(prev, closings) : null;
  const review = reviewOf(reviews, "Mensal", view.month);
  const name = view.label.split(" de ")[0].toLowerCase();
  const warns = view.checks.some((c) => c.tone === "warning");
  const first = firstClosingDay(view);
  const house = nums?.house ?? view.house;
  const houseNote =
    status === "fechado"
      ? "Valores guardados no fechamento"
      : status === "a-fechar"
        ? "Valores do fim do mês, ao vivo"
        : "Valores de hoje; o fechamento guarda os do fim do mês";

  return (
    <Card className="col-span-12 lg:col-span-8" data-month-detail={view.month} data-status={status}>
      <CardTitle
        title={view.label}
        hint={
          <span className="inline-flex items-center gap-2">
            {closing ? `Fechado em ${formatShort(closing.closedOn)}` : null}
            <MonthChip status={status} />
          </span>
        }
      />

      {hasIncome && nums && (
        <section aria-label="Faturamento do mês" className="mb-6" data-faturamento>
          <p className="label">Faturamento{status === "em-andamento" ? " até hoje" : ""}</p>
          <p className="num mt-1" data-total>
            {brl(nums.total)}
          </p>
          <p className="mt-1 text-body" data-goal>
            {pct((nums.total / goal) * 100)} da meta de {brl(goal)} por mês
          </p>
          <div className="mt-3">
            <Progress value={(nums.total / goal) * 100} label={`Faturamento de ${view.label} em relação à meta`} />
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
            <Stat label="Salário bruto">
              <span data-salary>{brl(nums.salary)}</span>
            </Stat>
            <Stat label="Trading líquido" note={!closing && view.live ? `${usdc(view.live.tradingUsd)} na visão Todos` : undefined}>
              <span data-trading>{brl(nums.trading)}</span>
            </Stat>
            <Stat
              label="Mês anterior"
              note={
                prevNums && status !== "em-andamento"
                  ? `${moneyWholeSigned("BRL", (nums.total - prevNums.total) * 100)} contra ele`
                  : undefined
              }
            >
              <span data-prev>{prevNums ? brl(prevNums.total) : "–"}</span>
            </Stat>
          </dl>
        </section>
      )}

      <section aria-label="A casa no mês" className="mb-6" data-house>
        <p className="label mb-2">A casa no fim do mês</p>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <HouseStat id="patrimonio" label="Patrimônio líquido" value={brl(house.patrimonio / 100)} />
          <HouseStat id="reserva" label="Reserva" value={brl(house.reserva / 100)} />
          <HouseStat id="resultado" label="Resultado do mês" value={brl(house.resultado / 100)} />
          <HouseStat id="aporte" label="Aporte do mês" value={brl(house.aporte / 100)} note={`Meta de ${brl(aporteMeta / 100)}`} />
        </dl>
        <p className="mt-2 text-sm text-muted">{houseNote}</p>
      </section>

      {status === "a-fechar" && (
        <section aria-label="Antes de fechar" className="mb-6" data-checks>
          <p className="label mb-2">Antes de fechar</p>
          <Checks checks={view.checks} />
        </section>
      )}

      {status === "fechado" && (
        <div data-closed>
          <p className="label mb-2">Revisão do mês</p>
          <Questions
            prefix={`mes-${view.month}`}
            nextLabel="O que muda no próximo mês"
            value={review?.answers ?? { worked: "", blocked: "", change: "" }}
            onChange={() => {}}
            readOnly
          />
          <div className="mt-5">
            <button type="button" className="capsule" onClick={onReopen}>
              Reabrir {name}
            </button>
          </div>
        </div>
      )}

      {status === "a-fechar" && (
        <form
          aria-label={`Fechar ${name}`}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onClose();
          }}
        >
          <p className="label mb-2">Revisão do mês (opcional)</p>
          <Questions prefix={`mes-${view.month}`} nextLabel="O que muda no próximo mês" value={answers} onChange={onAnswers} />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="submit" className="capsule capsule-action">
              {warns ? "Fechar mesmo assim" : `Fechar ${name}`}
            </button>
            <span className="label">Guarda o faturamento e a foto da casa. Dá para reabrir depois.</span>
          </div>
        </form>
      )}

      {status === "em-andamento" && (
        <div data-open>
          <p className="text-body">
            {view.label.split(" de ")[0]} termina em {formatShort(view.lastDay)}. Dá para fechar a partir de {formatShort(first)}.
          </p>
          <div className="mt-4">
            <button type="button" className="capsule" disabled aria-disabled="true">
              Fechar {name}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function HouseStat({ id, label, value, note }: { id: string; label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-edge px-3 py-2" data-house-stat={id}>
      <dt className="label">{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}
