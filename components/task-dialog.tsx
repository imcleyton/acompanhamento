"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group, ShareBox } from "./dialog";
import { WeekdayPicker } from "./weekday-picker";
import { people, pillarColor, type Initiative, type Person, type Pillar, type Task, type TaskLink } from "@/lib/mock";
import { fmtH, isHoursUnit, MAX_CREATED, MAX_SPAN_DAYS, pillars, repeatDates, WEEKDAYS } from "@/lib/tasks";
import { findGoal, goalLabel, linkableInitiatives, linkKey, parseLinkKey, taskDone } from "@/lib/initiatives";
import { diffDays, endOfMonth, formatRange, monthName, weekday, type ISODate } from "@/lib/dates";
import { useNameOf } from "./profile-provider";
import { Select } from "./select";
import { DateField } from "./date-field";

/** Os campos de uma tarefa que o formulário preenche. O resto (id, feita, série) a tela decide. */
export type TaskValues = {
  title: string;
  date: ISODate;
  hours: number;
  pillar: Pillar;
  owner: Person;
  shared: boolean;
  link?: TaskLink;
  amount?: number;
};

type Repeat = "nao" | "uteis" | "dias";
export type Scope = "one" | "series";

type Props = {
  open: boolean;
  onClose: () => void;
  viewer: Person;
  initiatives: Initiative[];
  /** Sem tarefa, é uma tarefa nova; com tarefa, é a edição dela. */
  task?: Task | null;
  /** Quantas tarefas da série (esta e as próximas) existem, para o texto da escolha. */
  seriesCount?: number;
  defaultDate: ISODate;
  onCreate: (values: TaskValues, dates: ISODate[]) => void;
  onSave: (task: Task, values: TaskValues, scope: Scope) => void;
  onDelete: (task: Task, scope: Scope) => void;
};

/** Janela da tarefa da agenda: criar (com ligação a uma meta e repetição) ou editar e excluir. */
export function TaskDialog(props: Props) {
  const edit = !!props.task;
  const title = edit ? "Editar tarefa" : "Nova tarefa";
  return (
    <Dialog open={props.open} onClose={props.onClose} title={title}>
      <TaskForm key={props.task?.id ?? "nova"} {...props} />
    </Dialog>
  );
}

type Errors = { title?: string; date?: string; hours?: string; amount?: string; until?: string; days?: string };

const DAY_MAX = 12;

function TaskForm({ viewer, initiatives, task, seriesCount = 1, defaultDate, onClose, onCreate, onSave, onDelete }: Props) {
  const edit = !!task;
  const nameOf = useNameOf();
  const partner = people.find((p) => p !== viewer) ?? viewer;
  const [title, setTitle] = useState(task?.title ?? "");
  const [date, setDate] = useState<ISODate>(task?.date ?? defaultDate);
  const [hours, setHours] = useState(String(task?.hours ?? 1));
  const [pillar, setPillar] = useState<Pillar>(task?.pillar ?? "Estudo");
  const [owner, setOwner] = useState<Person>(task?.owner ?? viewer);
  const [shareChoice, setShareChoice] = useState(task?.shared ?? false);
  const [goalKey, setGoalKey] = useState(linkKey(task?.link));
  const [amount, setAmount] = useState(String(task?.amount ?? 1));
  const [repeat, setRepeat] = useState<Repeat>("nao");
  const [days, setDays] = useState<number[]>([weekday(task?.date ?? defaultDate)]);
  const [untilInput, setUntilInput] = useState<ISODate | null>(null);
  const [scope, setScope] = useState<Scope>("one");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const refs = {
    title: useRef<HTMLInputElement>(null),
    date: useRef<HTMLInputElement>(null),
    hours: useRef<HTMLInputElement>(null),
    amount: useRef<HTMLInputElement>(null),
    until: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof Errors) => setErrors((er) => ({ ...er, [key]: undefined }));

  // As metas que a tarefa pode somar: só as das iniciativas do responsável, das ainda abertas (e a que já está ligada).
  const options = useMemo(() => {
    const own = linkableInitiatives(initiatives, owner);
    return own
      .flatMap((i) =>
        i.epics.map((e) => ({
          group: `${i.title} › ${e.title}`,
          goals: e.tasks.filter((t) => !taskDone(t) || linkKey({ initiativeId: i.id, epicId: e.id, taskId: t.id }) === linkKey(task?.link)),
          i,
          e,
        })),
      )
      .filter((g) => g.goals.length > 0);
  }, [initiatives, owner, task?.link]);
  const valid = options.some((g) => g.goals.some((t) => linkKey({ initiativeId: g.i.id, epicId: g.e.id, taskId: t.id }) === goalKey));
  const link = valid ? parseLinkKey(goalKey) : undefined;
  const found = findGoal(initiatives, link);
  const hoursGoal = found ? isHoursUnit(found.goal.unit) : false;

  // Com meta, o pilar e o compartilhamento seguem a iniciativa. Tarefa de outra pessoa sempre fica visível para os dois.
  const effPillar = found ? found.initiative.pillar : pillar;
  const forced = owner !== viewer || !!found?.initiative.shared;
  const shared = forced || shareChoice;

  const until = untilInput ?? endOfMonth(date);
  const repeatDays = repeat === "uteis" ? WEEKDAYS : days;
  const tooLong = repeat !== "nao" && until >= date && diffDays(date, until) > MAX_SPAN_DAYS;
  const dates = useMemo<ISODate[]>(
    () => (edit || repeat === "nao" ? [date] : repeatDates(date, until, repeatDays)),
    [edit, repeat, date, until, repeatDays],
  );

  function values(h: number, a?: number): TaskValues {
    return {
      title: title.trim(),
      date,
      hours: h,
      pillar: effPillar,
      owner,
      shared,
      ...(link ? { link } : {}),
      ...(link && !hoursGoal && a ? { amount: a } : {}),
    };
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const h = Number(hours);
    const a = Number(amount);
    const next: Errors = {};
    if (!title.trim()) next.title = "Escreva o que precisa ser feito.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = "Escolha uma data.";
    if (!(h >= 0.5 && h <= DAY_MAX) || !Number.isInteger(h * 2)) next.hours = "Use de 0,5 a 12 horas, em passos de 0,5.";
    if (link && !hoursGoal && !(Number.isInteger(a) && a >= 1 && a <= 9999)) next.amount = "Use um número inteiro, de 1 em diante.";
    if (!edit && repeat !== "nao") {
      if (until < date) next.until = "A data final precisa ser igual ou depois da data da tarefa.";
      else if (tooLong) next.until = "O período pode ter no máximo um ano.";
      else if (repeat === "dias" && days.length === 0) next.days = "Escolha ao menos um dia da semana.";
      else if (dates.length === 0) next.until = "Nenhum dos dias escolhidos cai nesse período.";
      else if (dates.length > MAX_CREATED) next.until = `Isso criaria mais de ${MAX_CREATED} tarefas. Encurte o período.`;
    }
    setErrors(next);
    if (next.title) return void refs.title.current?.focus();
    if (next.date) return void refs.date.current?.focus();
    if (next.hours) return void refs.hours.current?.focus();
    if (next.amount) return void refs.amount.current?.focus();
    if (next.until) return void refs.until.current?.focus();
    if (next.days) return;
    if (task) onSave(task, values(h, a), scope);
    else onCreate(values(h, a), dates);
    onClose();
  }

  const seriesOn = edit && !!task?.series && seriesCount > 1;
  const goalHint = found
    ? hoursGoal
      ? `Ao concluir, soma as horas da tarefa em ${found.goal.unit}.`
      : `Ao concluir, você confirma quanto soma em ${found.goal.unit}.`
    : `Aparecem as metas das iniciativas de ${nameOf(owner)} e as da casa.`;

  const deleteBox = (
    <div role="group" aria-label="Excluir tarefa" className="grid gap-3 rounded-xl border border-danger p-4">
      <p className="text-ink">
        {seriesOn
          ? "Excluir só esta tarefa ou também as próximas da série?"
          : "Excluir esta tarefa? Se estava feita e ligada a uma meta, o que ela somou sai da meta."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="capsule capsule-action" onClick={() => (onDelete(task!, "one"), onClose())}>
          {seriesOn ? "Excluir só esta" : "Excluir tarefa"}
        </button>
        {seriesOn && (
          <button type="button" className="capsule capsule-action" onClick={() => (onDelete(task!, "series"), onClose())}>
            Excluir esta e as próximas ({seriesCount})
          </button>
        )}
        <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
          Voltar
        </button>
      </div>
    </div>
  );

  return (
    <FormFrame
      title={edit ? "Editar tarefa" : "Nova tarefa"}
      submitLabel={edit ? "Salvar tarefa" : "Adicionar tarefa"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        edit && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir tarefa
          </button>
        ) : undefined
      }
    >
      {confirmDelete && deleteBox}

      <Field label="Título" error={errors.title}>
        <input
          ref={refs.title}
          className="input"
          value={title}
          maxLength={120}
          placeholder="Ex.: Inglês: audição e fala"
          onChange={(e) => {
            setTitle(e.target.value);
            clear("title");
          }}
        />
      </Field>

      <div className="grid grid-cols-2 items-start gap-4">
        <Field label="Data" error={errors.date}>
          <DateField
            ref={refs.date}
            value={date}
            onChange={(v) => {
              setDate(v);
              clear("date");
            }}
          />
        </Field>
        <Field label="Duração em horas" error={errors.hours}>
          <input
            ref={refs.hours}
            type="number"
            inputMode="decimal"
            step={0.5}
            min={0.5}
            max={DAY_MAX}
            className="input"
            value={hours}
            onChange={(e) => {
              setHours(e.target.value);
              clear("hours");
            }}
          />
        </Field>
      </div>

      <Group label="Responsável">
        <Choice
          className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
          label="Responsável"
          value={owner}
          onChange={setOwner}
          options={people.map((p) => ({ value: p, label: nameOf(p) }))}
        />
      </Group>

      <Field label="Ligar a uma meta" hint={goalHint}>
        <Select value={valid ? goalKey : ""} onChange={(v) => setGoalKey(v)}>
          <option value="">Sem meta</option>
          {options.map((g) => (
            <optgroup key={`${g.i.id}/${g.e.id}`} label={g.group}>
              {g.goals.map((t) => (
                <option key={t.id} value={linkKey({ initiativeId: g.i.id, epicId: g.e.id, taskId: t.id })}>
                  {goalLabel(t, monthName)} ({t.unit})
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      {found && !hoursGoal && (
        <Field label={`Quanto soma em ${found.goal.unit}`} error={errors.amount} hint="Você confirma o valor quando concluir a tarefa.">
          <input
            ref={refs.amount}
            type="number"
            inputMode="numeric"
            step={1}
            min={1}
            className="input"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("amount");
            }}
          />
        </Field>
      )}

      {found ? (
        <p className="label -mt-2">
          O pilar segue a iniciativa: {found.initiative.pillar}.{found.initiative.shared ? " Ela é da casa, então a tarefa também é." : ""}
        </p>
      ) : (
        <Group label="Pilar">
          <Choice
            className="justify-self-start"
            label="Pilar"
            value={pillar}
            onChange={setPillar}
            options={pillars.map((p) => ({ value: p, label: p, dot: pillarColor[p] }))}
          />
        </Group>
      )}

      <ShareBox checked={shared} forced={forced} onChange={setShareChoice} what="tarefa" owner={nameOf(owner)} partner={nameOf(partner)} />

      {!edit && (
        <>
          <Group label="Repetir">
            <Choice
              className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
              label="Repetir"
              value={repeat}
              onChange={(v) => {
                setRepeat(v);
                setErrors((er) => ({ ...er, until: undefined, days: undefined }));
              }}
              options={[
                { value: "nao", label: "Não repete" },
                { value: "uteis", label: "Dias úteis" },
                { value: "dias", label: "Dias escolhidos" },
              ]}
            />
          </Group>
          {repeat === "dias" && (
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
          )}
          {repeat !== "nao" && (
            <>
              <Field label="Repetir até" error={errors.until}>
                <DateField
                  ref={refs.until}
                  value={until}
                  onChange={(v) => {
                    setUntilInput(v || null);
                    clear("until");
                  }}
                />
              </Field>
              <p className="label -mt-2" role="status">
                {dates.length > 0 && !tooLong && until >= date
                  ? `Cria ${dates.length} ${dates.length === 1 ? "tarefa" : "tarefas"}, de ${formatRange(dates[0], dates[dates.length - 1])}, de ${fmtH(Number(hours) || 0)} h cada.`
                  : "Escolha o período e os dias para ver quantas tarefas serão criadas."}
              </p>
            </>
          )}
        </>
      )}

      {seriesOn && !confirmDelete && (
        <Group label="Aplicar a">
          <Choice
            className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
            label="Aplicar a"
            value={scope}
            onChange={setScope}
            options={[
              { value: "one", label: "Só esta" },
              { value: "series", label: `Esta e as próximas (${seriesCount})` },
            ]}
          />
          {scope === "series" && task && date !== task.date && (
            <span className="label">
              As próximas andam {Math.abs(diffDays(task.date, date))} {Math.abs(diffDays(task.date, date)) === 1 ? "dia" : "dias"}{" "}
              {diffDays(task.date, date) > 0 ? "para frente" : "para trás"}, como esta.
            </span>
          )}
        </Group>
      )}
    </FormFrame>
  );
}
