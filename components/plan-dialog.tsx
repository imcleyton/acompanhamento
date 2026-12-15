"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { WeekdayPicker } from "./weekday-picker";
import type { Epic, EpicTask, Initiative, Task } from "@/lib/mock";
import { fmtH, isHoursUnit, MAX_SPAN_DAYS, planSessions, WEEKDAYS } from "@/lib/tasks";
import { unplanned } from "@/lib/initiatives";
import { diffDays, endOfMonth, formatRange, monthName, startOfMonth, type ISODate } from "@/lib/dates";
import { useNameOf } from "./profile-provider";
import { DateField } from "./date-field";

/** Quantas horas por dia passam a pesar na agenda: acima disso a janela avisa, sem impedir. */
const LOAD_LIMIT = 8;

export type PlanInput = {
  title: string;
  hours: number;
  amount?: number;
  dates: ISODate[];
};

/**
 * Gera a agenda a partir de uma meta: escolhe os dias da semana, o período e o quanto cada sessão soma, e a janela
 * cria as sessões que faltam para chegar na meta, uma por dia. Planejar de novo só completa o que ainda falta.
 */
export function PlanDialog({
  open,
  onClose,
  initiative,
  epic,
  goal,
  tasks,
  today,
  onPlan,
}: {
  open: boolean;
  onClose: () => void;
  initiative: Initiative | null;
  epic: Epic | null;
  goal: EpicTask | null;
  /** Todas as tarefas da agenda, para evitar dia repetido e avisar de dia cheio. */
  tasks: Task[];
  today: ISODate;
  onPlan: (input: PlanInput) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Planejar na agenda">
      {initiative && epic && goal && (
        <PlanForm initiative={initiative} epic={epic} goal={goal} tasks={tasks} today={today} onClose={onClose} onPlan={onPlan} />
      )}
    </Dialog>
  );
}

type Errors = { title?: string; from?: string; to?: string; per?: string; hours?: string; days?: string };

function PlanForm({
  initiative,
  epic,
  goal,
  tasks,
  today,
  onClose,
  onPlan,
}: {
  initiative: Initiative;
  epic: Epic;
  goal: EpicTask;
  tasks: Task[];
  today: ISODate;
  onClose: () => void;
  onPlan: (input: PlanInput) => void;
}) {
  const nameOf = useNameOf();
  const inHours = isHoursUnit(goal.unit);
  const label = goal.month ? `${goal.title} em ${monthName(goal.month)}` : goal.title;
  // O período padrão é o da meta: o mês dela, ou o prazo do épico. Começa hoje ou no início do mês, o que vier depois.
  const defaultTo = goal.month ? endOfMonth(`${goal.month}-01`) : epic.deadline;
  const defaultFrom = goal.month && startOfMonth(today) < `${goal.month}-01` ? `${goal.month}-01` : today;
  const [title, setTitle] = useState(goal.title);
  const [days, setDays] = useState<number[]>(WEEKDAYS);
  const [from, setFrom] = useState<ISODate>(defaultFrom <= defaultTo ? defaultFrom : today);
  const [to, setTo] = useState<ISODate>(defaultTo);
  const [per, setPer] = useState("1");
  const [hours, setHours] = useState("1");
  const [errors, setErrors] = useState<Errors>({});
  const refs = {
    title: useRef<HTMLInputElement>(null),
    from: useRef<HTMLInputElement>(null),
    to: useRef<HTMLInputElement>(null),
    per: useRef<HTMLInputElement>(null),
    hours: useRef<HTMLInputElement>(null),
  };
  const clear = (k: keyof Errors) => setErrors((e) => ({ ...e, [k]: undefined }));

  const perN = Number(per);
  const hoursN = inHours ? perN : Number(hours);
  const missing = unplanned(goal);
  const taken = useMemo(
    () => tasks.filter((t) => t.link?.initiativeId === initiative.id && t.link.taskId === goal.id).map((t) => t.date),
    [tasks, initiative.id, goal.id],
  );
  const spanOk = to >= from && diffDays(from, to) <= MAX_SPAN_DAYS;
  const plan = useMemo(
    () => planSessions({ missing, per: perN > 0 ? perN : 0, from, to: spanOk ? to : from, days, taken }),
    [missing, perN, from, to, spanOk, days, taken],
  );

  // Dias que passariam do limite de horas, somando o que o responsável já tem neles.
  const heavy = useMemo(() => {
    if (!(hoursN > 0)) return 0;
    return plan.dates.filter(
      (d) => tasks.filter((t) => t.owner === initiative.owner && t.date === d).reduce((s, t) => s + t.hours, 0) + hoursN > LOAD_LIMIT,
    ).length;
  }, [plan.dates, tasks, initiative.owner, hoursN]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!title.trim()) next.title = "Escreva o nome das sessões.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) next.from = "Escolha a data de início.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(to)) next.to = "Escolha a data final.";
    else if (to < from) next.to = "A data final precisa ser igual ou depois do início.";
    else if (diffDays(from, to) > MAX_SPAN_DAYS) next.to = "O período pode ter no máximo um ano.";
    if (inHours) {
      if (!(perN >= 0.5 && perN <= 12) || !Number.isInteger(perN * 2)) next.per = "Use de 0,5 a 12 horas, em passos de 0,5.";
    } else {
      if (!(Number.isInteger(perN) && perN >= 1 && perN <= 9999)) next.per = "Use um número inteiro, de 1 em diante.";
      if (!(hoursN >= 0.5 && hoursN <= 12) || !Number.isInteger(hoursN * 2)) next.hours = "Use de 0,5 a 12 horas, em passos de 0,5.";
    }
    if (days.length === 0) next.days = "Escolha ao menos um dia da semana.";
    setErrors(next);
    if (next.title) return void refs.title.current?.focus();
    if (next.from) return void refs.from.current?.focus();
    if (next.to) return void refs.to.current?.focus();
    if (next.per) return void refs.per.current?.focus();
    if (next.hours) return void refs.hours.current?.focus();
    if (next.days) return;
    if (missing <= 0) return void setErrors({ to: "Esta meta já está planejada ou completa. Não falta nada a planejar." });
    if (plan.dates.length === 0)
      return void setErrors({ to: "Não há dia livre nesse período com os dias escolhidos. Mude as datas ou os dias." });
    onPlan({ title: title.trim(), hours: hoursN, ...(inHours ? {} : { amount: perN }), dates: plan.dates });
    onClose();
  }

  const preview =
    !spanOk || days.length === 0 || !(perN > 0)
      ? "Escolha o período, os dias e o valor de cada sessão para ver o plano."
      : plan.dates.length === 0
        ? missing <= 0
          ? "Não falta nada a planejar nesta meta."
          : "Nenhum dia livre nesse período com os dias escolhidos."
        : `Cria ${plan.dates.length} ${plan.dates.length === 1 ? "sessão" : "sessões"}, ${
            plan.dates.length === 1
              ? `em ${formatRange(plan.dates[0], plan.dates[0])}`
              : `de ${formatRange(plan.dates[0], plan.dates[plan.dates.length - 1])}`
          }. Cobre ${fmtH(plan.covers)} de ${fmtH(plan.missing)} (${goal.unit}) do que falta planejar.`;

  return (
    <FormFrame title="Planejar na agenda" submitLabel="Criar sessões" onClose={onClose} onSubmit={submit}>
      <div className="grid gap-1">
        <p className="text-ink">{label}</p>
        <p className="label">
          {initiative.title} › {epic.title}
        </p>
        <p className="label">
          Meta: {fmtH(goal.target)} {goal.unit}. Feito: {fmtH(goal.current)}. Planejado na agenda: {fmtH(goal.agendaPlanned ?? 0)}. Falta
          planejar: {fmtH(missing)}.
        </p>
      </div>

      <Field label="Nome das sessões" error={errors.title}>
        <input
          ref={refs.title}
          className="input"
          value={title}
          maxLength={120}
          onChange={(e) => {
            setTitle(e.target.value);
            clear("title");
          }}
        />
      </Field>

      <Group label="Dias da semana">
        <WeekdayPicker
          value={days}
          onChange={(v) => {
            setDays(v);
            clear("days");
          }}
        />
        {errors.days && (
          <span role="alert" className="text-sm text-danger">
            {errors.days}
          </span>
        )}
      </Group>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="De" error={errors.from}>
          <DateField
            ref={refs.from}
            value={from}
            onChange={(v) => {
              setFrom(v);
              clear("from");
              clear("to");
            }}
          />
        </Field>
        <Field label="Até" error={errors.to}>
          <DateField
            ref={refs.to}
            value={to}
            onChange={(v) => {
              setTo(v);
              clear("to");
            }}
          />
        </Field>
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label={inHours ? "Horas por sessão" : `Quanto soma por sessão (${goal.unit})`} error={errors.per}>
          <input
            ref={refs.per}
            type="number"
            inputMode="decimal"
            step={inHours ? 0.5 : 1}
            min={inHours ? 0.5 : 1}
            className="input"
            value={per}
            onChange={(e) => {
              setPer(e.target.value);
              clear("per");
            }}
          />
        </Field>
        {!inHours && (
          <Field label="Duração da sessão em horas" error={errors.hours}>
            <input
              ref={refs.hours}
              type="number"
              inputMode="decimal"
              step={0.5}
              min={0.5}
              max={12}
              className="input"
              value={hours}
              onChange={(e) => {
                setHours(e.target.value);
                clear("hours");
              }}
            />
          </Field>
        )}
      </div>

      <div className="grid gap-1" role="status">
        <p className="text-ink">{preview}</p>
        {plan.short && (
          <p className="label !text-warning">
            Os dias escolhidos não bastam para cobrir tudo: ainda faltaria planejar {fmtH(plan.missing - plan.covers)} ({goal.unit}).
            Aumente o período, os dias da semana ou o valor por sessão.
          </p>
        )}
        {heavy > 0 && (
          <p className="label !text-warning">
            {heavy} {heavy === 1 ? "dia passaria" : "dias passariam"} de {LOAD_LIMIT} horas com o que já está na agenda.
          </p>
        )}
        <p className="label">
          As sessões são de {nameOf(initiative.owner)}, no pilar {initiative.pillar}
          {initiative.shared ? " e ficam visíveis para a casa" : ""}. Dias que já têm uma tarefa desta meta ficam de fora.
        </p>
      </div>
    </FormFrame>
  );
}
