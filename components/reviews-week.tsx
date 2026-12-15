"use client";

import Link from "next/link";
import { Card, CardTitle, PillarTag, Progress, StatusChip } from "./ui";
import { Questions, Stat } from "./reviews-bits";
import { formatShort } from "@/lib/dates";
import { brl, usdc } from "@/lib/format";
import type { Answers, Review, Status } from "@/lib/mock";
import { fmtH, pillars } from "@/lib/tasks";
import type { WeekSummary } from "@/lib/reviews";
import { OwnerChip } from "./avatar";

const statusWord: Record<Status, string> = {
  "no-ritmo": "no ritmo",
  "em-risco": "em risco",
  atrasado: "atrasadas",
  concluido: "concluídas",
  planejado: "planejadas",
};
const statusOrder: Status[] = ["no-ritmo", "em-risco", "atrasado", "concluido", "planejado"];

/** O resumo da semana: só leitura, vindo das outras telas, para escrever a revisão com os números na frente. */
function Summary({ week }: { week: WeekSummary }) {
  const { hours, initiatives, trading, priorities } = week;
  const counts = statusOrder.filter((s) => initiatives.counts[s] > 0).map((s) => `${initiatives.counts[s]} ${statusWord[s]}`);
  return (
    <section aria-label="Resumo da semana" className="rounded-xl border border-edge bg-raised p-4" data-week-summary>
      <h3 className="mb-3 text-[16px] leading-6">Resumo da semana</h3>
      <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="label">Horas</dt>
          <dd className="mb-2 flex items-baseline justify-between gap-3 text-ink" data-week-hours>
            <span>
              {fmtH(hours.done)} de {fmtH(hours.planned)} h
            </span>
            <span className="label">{hours.planned > 0 ? Math.round((hours.done / hours.planned) * 100) : 0}%</span>
          </dd>
          <dd>
            <Progress value={hours.planned > 0 ? (hours.done / hours.planned) * 100 : 0} label="Horas da semana" />
          </dd>
          <dd>
            <ul className="mt-3 space-y-1">
              {pillars.map((p) => (
                <li key={p} className="flex items-center justify-between gap-3">
                  <PillarTag pillar={p} />
                  <span className="tabular-nums text-body">
                    {fmtH(hours.byPillar[p].done)} de {fmtH(hours.byPillar[p].planned)} h
                  </span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <Stat
          label="Iniciativas do trimestre"
          note={
            initiatives.attention.length > 0 ? (
              <ul className="mt-1 space-y-1">
                {initiatives.attention.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <StatusChip status={a.status} />
                    <Link href="/objetivos" className="text-body hover:underline">
                      {a.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : undefined
          }
        >
          <span data-week-initiatives>
            {initiatives.total === 0
              ? "Nenhuma no trimestre"
              : `${initiatives.total} ${initiatives.total === 1 ? "iniciativa" : "iniciativas"}: ${counts.join(", ")}`}
          </span>
        </Stat>
        {trading && (
          <Stat label="Trading na semana" note={`${brl(trading.brl)} em reais`}>
            <span data-week-trading>
              {usdc(trading.usd)} líquidos em {trading.days} {trading.days === 1 ? "dia operado" : "dias operados"}
            </span>
          </Stat>
        )}
        <div className="sm:col-span-2">
          <dt className="label">Prioridades da semana</dt>
          <dd>
            {priorities.length === 0 ? (
              <span className="text-muted">Nenhuma definida</span>
            ) : (
              <ol className="list-decimal space-y-1 pl-5 text-ink marker:text-muted">
                {priorities.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
            )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** A aba semanal: o resumo, as três perguntas e as prioridades da semana seguinte. Depois de salva, vira leitura com Editar. */
export function WeekCard({
  week,
  saved,
  editing,
  answers,
  priorities,
  error,
  onAnswers,
  onPriorities,
  onSave,
  onEdit,
  onCancelEdit,
}: {
  week: WeekSummary;
  saved: Review | undefined;
  editing: boolean;
  answers: Answers;
  priorities: string[];
  error: string;
  onAnswers: (a: Answers) => void;
  onPriorities: (p: string[]) => void;
  onSave: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
}) {
  const readOnly = saved !== undefined && !editing;
  return (
    <Card className="col-span-12 lg:col-span-7" data-week-card>
      <CardTitle title="Revisão da semana" hint={week.label} />
      {readOnly ? (
        <div className="space-y-5" data-week-saved>
          <p className="flex flex-wrap items-center gap-2">
            <span className="chip chip-accent">Feita em {formatShort(saved.date)}</span>
            <OwnerChip person={saved.author} />
            <span className="text-sm text-body">{saved.summary}</span>
          </p>
          <Questions
            prefix="semana"
            nextLabel="O que muda na próxima semana"
            value={saved.answers ?? answers}
            onChange={() => {}}
            readOnly
          />
          <div>
            <p className="label mb-1">Prioridades da próxima semana ({week.nextLabel})</p>
            {saved.priorities && saved.priorities.length > 0 ? (
              <ol className="list-decimal space-y-1 pl-5 text-ink marker:text-muted" data-week-next-priorities>
                {saved.priorities.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
            ) : (
              <p className="text-muted">Nenhuma definida</p>
            )}
          </div>
          <button type="button" className="capsule" onClick={onEdit}>
            Editar revisão
          </button>
        </div>
      ) : (
        <form
          className="space-y-5"
          aria-label="Revisão semanal"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <Summary week={week} />
          <Questions
            prefix="semana"
            nextLabel="O que muda na próxima semana"
            value={answers}
            onChange={onAnswers}
            invalid={Boolean(error)}
          />
          <fieldset className="space-y-2">
            <legend className="label mb-1">Prioridades da próxima semana ({week.nextLabel}), até 3</legend>
            {[0, 1, 2].map((i) => (
              <input
                key={i}
                type="text"
                className="input"
                aria-label={`Prioridade ${i + 1} da próxima semana`}
                value={priorities[i] ?? ""}
                onChange={(e) => onPriorities(priorities.map((p, j) => (j === i ? e.target.value : p)))}
              />
            ))}
            <p className="text-sm text-muted">
              Elas vão para Prioridades, em Esta semana, no Painel. Nesta fase o Painel ainda não lê o que é salvo aqui.
            </p>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="capsule capsule-action">
              Salvar revisão
            </button>
            {saved && (
              <button type="button" className="capsule" onClick={onCancelEdit}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
