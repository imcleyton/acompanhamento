"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group, ShareBox } from "./dialog";
import { people, pillarColor, type Epic, type EpicTask, type Initiative, type Person, type Pillar, type Priority } from "@/lib/mock";
import { pillars } from "@/lib/tasks";
import { goalIdsOf, initiativeDeadline, linksLost, priorities, priorityLabel, tasksLinkedTo } from "@/lib/initiatives";
import { useAgenda, type EpicFields, type GoalFields, type InitiativeFields } from "./agenda-store";
import { addMonths, formatRange, type ISODate } from "@/lib/dates";
import { useNameOf } from "./profile-provider";
import { DateField, MonthField } from "./date-field";
import { ComboField } from "./combo-field";
import { newId } from "@/lib/ids";

const UNIT_SUGGESTIONS = ["horas", "podcasts", "filmes", "sessões", "operações", "módulos", "páginas", "reuniões"];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A confirmação de excluir uma iniciativa, um épico ou uma meta, dentro da própria janela de editar. Diz o que sai junto e, se há
 * tarefas da Agenda ligadas, deixa escolher: manter as tarefas (sem a ligação) ou excluí-las também.
 */
function DeleteBlock({
  label,
  question,
  inside,
  goalIds,
  partner,
  onConfirm,
  onBack,
}: {
  label: string;
  question: string;
  /** O que mais sai junto (épicos e metas), já escrito. */
  inside: string;
  goalIds: string[];
  /** Quando a iniciativa é da casa: a outra pessoa, que pode ter tarefas pessoais ligadas que daqui não se enxergam. */
  partner?: string;
  onConfirm: (keepTasks: boolean) => void;
  onBack: () => void;
}) {
  const { tasks } = useAgenda();
  const linked = tasksLinkedTo(tasks, goalIds);
  const done = linked.filter((t) => t.done).length;
  const [keep, setKeep] = useState<"manter" | "apagar">("manter");
  return (
    <div role="group" aria-label={label} className="grid gap-3 rounded-xl border border-danger p-4">
      <p className="text-ink">
        {question}
        {inside && ` ${inside}`}
      </p>
      {linked.length > 0 ? (
        <>
          <p className="text-body">
            {plural(linked.length, "tarefa da Agenda está ligada", "tarefas da Agenda estão ligadas")}
            {done > 0 && ` (${plural(done, "já feita", "já feitas")})`}. O que fazer com {linked.length === 1 ? "ela" : "elas"}?
          </p>
          <Choice
            className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
            label="Tarefas da Agenda"
            value={keep}
            onChange={setKeep}
            options={[
              { value: "manter", label: "Manter as tarefas na Agenda" },
              { value: "apagar", label: "Excluir as tarefas também" },
            ]}
          />
          <p className="label">
            {keep === "manter"
              ? `Elas ficam na Agenda, sem ligação com nenhuma meta; o que já foi feito deixa de somar em meta alguma.`
              : `${linked.length === 1 ? "A tarefa sai" : `As ${linked.length} tarefas saem`} da Agenda junto.`}
          </p>
        </>
      ) : (
        <p className="label">Nenhuma tarefa da Agenda está ligada.</p>
      )}
      {partner && (
        <p className="label">As tarefas pessoais de {partner} que estejam ligadas a ela, e que você não vê, também perdem a ligação.</p>
      )}
      <p className="label">Depois de excluir, dá para desfazer pelo aviso.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="capsule capsule-action" onClick={() => onConfirm(keep === "manter")}>
          {label}
        </button>
        <button type="button" className="capsule" onClick={onBack}>
          Voltar
        </button>
      </div>
    </div>
  );
}

// ---------- Nova e editar iniciativa ----------

type NewInitiativeProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (initiative: Initiative) => void;
  viewer: Person;
  today: ISODate;
};

export function NewInitiativeDialog({ open, onClose, onAdd, viewer, today }: NewInitiativeProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Nova iniciativa">
      <InitiativeForm viewer={viewer} today={today} onClose={onClose} onAdd={onAdd} />
    </Dialog>
  );
}

type EditInitiativeProps = {
  open: boolean;
  onClose: () => void;
  initiative: Initiative | null;
  viewer: Person;
  onSave: (id: string, fields: InitiativeFields) => void;
  onDelete: (id: string, keepTasks: boolean) => void;
};

/** Muda uma iniciativa: o que ela é, de quem é e se é da casa; também a exclui. Os épicos e as metas têm as suas próprias janelas. */
export function EditInitiativeDialog({ open, onClose, initiative, viewer, onSave, onDelete }: EditInitiativeProps) {
  return (
    <Dialog open={open && !!initiative} onClose={onClose} title="Editar iniciativa">
      {initiative && (
        <InitiativeForm
          viewer={viewer}
          today={initiative.start}
          initial={initiative}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </Dialog>
  );
}

function InitiativeForm({
  viewer,
  today,
  initial,
  onClose,
  onAdd,
  onSave,
  onDelete,
}: {
  viewer: Person;
  today: ISODate;
  initial?: Initiative;
  onClose: () => void;
  onAdd?: (initiative: Initiative) => void;
  onSave?: (id: string, fields: InitiativeFields) => void;
  onDelete?: (id: string, keepTasks: boolean) => void;
}) {
  const partner = people.find((p) => p !== viewer) ?? viewer;
  const nameOf = useNameOf();
  const { tasks } = useAgenda();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [pillar, setPillar] = useState<Pillar>(initial?.pillar ?? "Estudo");
  const [owner, setOwner] = useState<Person>(initial?.owner ?? viewer);
  const [priority, setPriority] = useState<Priority>(initial?.priority ?? "media");
  const [reward, setReward] = useState(initial?.reward ?? "");
  const [shareChoice, setShareChoice] = useState(initial?.shared ?? false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  // Iniciativa de outra pessoa sempre fica visível para os dois.
  const forced = owner !== viewer;
  const shared = forced || shareChoice;
  // Deixar de ser da casa ou passar para outra pessoa tira a ligação das tarefas que não podem mais somar nas metas dela.
  const lost = initial ? linksLost(tasks, initial, { owner, shared }) : [];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Escreva o resultado que você quer alcançar.");
      return void titleRef.current?.focus();
    }
    if (initial && onSave) {
      onSave(initial.id, { title: title.trim(), pillar, owner, shared, priority, reward: reward.trim() });
      return onClose();
    }
    onAdd?.({
      id: newId("i"),
      title: title.trim(),
      pillar,
      owner,
      shared,
      priority,
      start: today,
      reward: reward.trim(),
      epics: [],
    });
    onClose();
  }

  return (
    <FormFrame
      title={initial ? "Editar iniciativa" : "Nova iniciativa"}
      submitLabel={initial ? "Salvar iniciativa" : "Criar iniciativa"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        initial && onDelete && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir iniciativa
          </button>
        ) : undefined
      }
    >
      {initial && onDelete && confirmDelete && (
        <DeleteBlock
          label="Excluir iniciativa"
          question={`Excluir a iniciativa ${initial.title}?`}
          inside={
            initial.epics.length === 0
              ? "Ela não tem épicos."
              : `${plural(initial.epics.length, "épico", "épicos")} e ${plural(
                  initial.epics.reduce((n, e) => n + e.tasks.length, 0),
                  "meta",
                  "metas",
                )} dela saem junto.`
          }
          goalIds={goalIdsOf(initial)}
          partner={initial.shared ? nameOf(partner) : undefined}
          onConfirm={(keep) => {
            onDelete(initial.id, keep);
            onClose();
          }}
          onBack={() => setConfirmDelete(false)}
        />
      )}
      <Field label="Resultado que você quer alcançar" error={error}>
        <input
          ref={titleRef}
          className="input"
          value={title}
          maxLength={120}
          placeholder="Ex.: Alcançar o nível B1 de inglês"
          onChange={(e) => {
            setTitle(e.target.value);
            setError("");
          }}
        />
      </Field>

      <Group label="Pilar">
        <Choice
          className="justify-self-start"
          label="Pilar"
          value={pillar}
          onChange={setPillar}
          options={pillars.map((p) => ({
            value: p,
            label: p,
            dot: pillarColor[p],
          }))}
        />
      </Group>

      <Group label="Responsável">
        <Choice
          className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
          label="Responsável"
          value={owner}
          onChange={setOwner}
          options={people.map((p) => ({ value: p, label: nameOf(p) }))}
        />
      </Group>

      <Group label="Prioridade">
        <Choice
          className="justify-self-start"
          label="Prioridade"
          value={priority}
          onChange={setPriority}
          options={priorities.map((p) => ({
            value: p,
            label: priorityLabel[p],
          }))}
        />
      </Group>

      <Field label="Recompensa ao concluir a iniciativa (opcional)">
        <input
          className="input"
          value={reward}
          maxLength={80}
          placeholder="Ex.: uma viagem curta"
          onChange={(e) => setReward(e.target.value)}
        />
      </Field>

      <ShareBox
        checked={shared}
        forced={forced}
        onChange={setShareChoice}
        what="iniciativa"
        owner={nameOf(owner)}
        partner={nameOf(partner)}
      />
      {initial && initial.shared && !shared && (
        <p role="note" className="label -mt-2 !text-warning">
          Deixando de ser da casa, as tarefas de {nameOf(partner)} ligadas às metas dela deixam de somar e ficam na Agenda, sem a ligação
          {lost.length > 0 ? ` (${plural(lost.length, "tarefa que você vê", "tarefas que você vê")})` : ""}.
        </p>
      )}
      {initial && owner !== initial.owner && (
        <p role="note" className="label -mt-2 !text-warning">
          {nameOf(owner)} passa a ser {owner === viewer ? "quem cuida" : "o responsável"} desta iniciativa
          {lost.length > 0
            ? `; ${plural(lost.length, "tarefa ligada", "tarefas ligadas")} deixa${lost.length === 1 ? "" : "m"} de somar`
            : ""}
          .
        </p>
      )}
      {!initial && <p className="label -mt-2">Depois de criar, adicione os épicos: cada um com prazo, esforço e recompensa.</p>}
    </FormFrame>
  );
}

// ---------- Novo e editar épico ----------

type NewEpicProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (epic: Epic) => void;
  initiative: Initiative | null;
  today: ISODate;
};

export function NewEpicDialog({ open, onClose, onAdd, initiative, today }: NewEpicProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Novo épico">
      {initiative && <EpicForm initiative={initiative} today={today} onClose={onClose} onAdd={onAdd} />}
    </Dialog>
  );
}

type EditEpicProps = {
  open: boolean;
  onClose: () => void;
  initiative: Initiative | null;
  epic: Epic | null;
  onSave: (epicId: string, fields: EpicFields) => void;
  onDelete: (epicId: string, keepTasks: boolean) => void;
};

export function EditEpicDialog({ open, onClose, initiative, epic, onSave, onDelete }: EditEpicProps) {
  return (
    <Dialog open={open && !!initiative && !!epic} onClose={onClose} title="Editar épico">
      {initiative && epic && (
        <EpicForm initiative={initiative} today={initiative.start} initial={epic} onClose={onClose} onSave={onSave} onDelete={onDelete} />
      )}
    </Dialog>
  );
}

type EpicErrors = { title?: string; deadline?: string; effort?: string };

function EpicForm({
  initiative,
  today,
  initial,
  onClose,
  onAdd,
  onSave,
  onDelete,
}: {
  initiative: Initiative;
  today: ISODate;
  initial?: Epic;
  onClose: () => void;
  onAdd?: (e: Epic) => void;
  onSave?: (epicId: string, fields: EpicFields) => void;
  onDelete?: (epicId: string, keepTasks: boolean) => void;
}) {
  const last = initiativeDeadline(initiative) ?? today;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [deadline, setDeadline] = useState(initial?.deadline ?? addMonths(last > today ? last : today, 1));
  const [effort, setEffort] = useState(initial ? String(initial.effort) : "20");
  const [reward, setReward] = useState(initial?.reward ?? "");
  const [errors, setErrors] = useState<EpicErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameOf = useNameOf();
  const titleRef = useRef<HTMLInputElement>(null);
  const deadlineRef = useRef<HTMLInputElement>(null);
  const effortRef = useRef<HTMLInputElement>(null);
  const clear = (key: keyof EpicErrors) => setErrors((er) => ({ ...er, [key]: undefined }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const h = Number(effort);
    const next: EpicErrors = {};
    if (!title.trim()) next.title = "Escreva o que será entregue neste épico.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) next.deadline = "Escolha o prazo.";
    else if (deadline < initiative.start)
      next.deadline = `O prazo não pode ser antes do início da iniciativa (${formatRange(initiative.start, initiative.start)}).`;
    if (!(h >= 0.5 && h <= 1000)) next.effort = "Informe o esforço em horas, de 0,5 a 1000.";
    setErrors(next);
    if (next.title) return void titleRef.current?.focus();
    if (next.deadline) return void deadlineRef.current?.focus();
    if (next.effort) return void effortRef.current?.focus();
    if (initial && onSave) {
      onSave(initial.id, { title: title.trim(), deadline, effort: h, reward: reward.trim() });
      return onClose();
    }
    onAdd?.({
      id: newId("e"),
      title: title.trim(),
      deadline,
      effort: h,
      reward: reward.trim(),
      tasks: [],
    });
    onClose();
  }

  return (
    <FormFrame
      title={initial ? "Editar épico" : "Novo épico"}
      submitLabel={initial ? "Salvar épico" : "Adicionar épico"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        initial && onDelete && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir épico
          </button>
        ) : undefined
      }
    >
      {initial && onDelete && confirmDelete && (
        <DeleteBlock
          label="Excluir épico"
          question={`Excluir o épico ${initial.title}?`}
          inside={initial.tasks.length === 0 ? "Ele não tem metas." : `${plural(initial.tasks.length, "meta", "metas")} dele saem junto.`}
          goalIds={goalIdsOf(initial)}
          partner={initiative.shared ? nameOf(people.find((p) => p !== initiative.owner) ?? initiative.owner) : undefined}
          onConfirm={(keep) => {
            onDelete(initial.id, keep);
            onClose();
          }}
          onBack={() => setConfirmDelete(false)}
        />
      )}
      <p className="-mt-2 text-body">
        Na iniciativa <span className="text-ink">{initiative.title}</span>. Concluir o épico é um marco da iniciativa.
      </p>

      <Field label="Título do épico" error={errors.title}>
        <input
          ref={titleRef}
          className="input"
          value={title}
          maxLength={120}
          placeholder="Ex.: Alcançar o nível A2"
          onChange={(e) => {
            setTitle(e.target.value);
            clear("title");
          }}
        />
      </Field>

      <div className="grid grid-cols-2 items-start gap-4">
        <Field label="Prazo" error={errors.deadline}>
          <DateField
            ref={deadlineRef}
            value={deadline}
            onChange={(v) => {
              setDeadline(v);
              clear("deadline");
            }}
          />
        </Field>
        <Field label="Esforço em horas" error={errors.effort}>
          <input
            ref={effortRef}
            type="number"
            inputMode="decimal"
            step={0.5}
            min={0.5}
            max={1000}
            className="input"
            value={effort}
            onChange={(e) => {
              setEffort(e.target.value);
              clear("effort");
            }}
          />
        </Field>
      </div>

      <Field label="Recompensa ao concluir o épico (opcional)">
        <input
          className="input"
          value={reward}
          maxLength={80}
          placeholder="Ex.: jantar para comemorar"
          onChange={(e) => setReward(e.target.value)}
        />
      </Field>
    </FormFrame>
  );
}

// ---------- Nova e editar meta do épico ----------

type NewGoalTaskProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (task: EpicTask) => void;
  epic: Epic | null;
};

export function NewGoalTaskDialog({ open, onClose, onAdd, epic }: NewGoalTaskProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Nova meta do épico">
      {epic && <GoalTaskForm epic={epic} onClose={onClose} onAdd={onAdd} />}
    </Dialog>
  );
}

type EditGoalProps = {
  open: boolean;
  onClose: () => void;
  initiative: Initiative | null;
  epic: Epic | null;
  goal: EpicTask | null;
  onSave: (goalId: string, fields: GoalFields) => void;
  onDelete: (goalId: string, keepTasks: boolean) => void;
};

export function EditGoalDialog({ open, onClose, initiative, epic, goal, onSave, onDelete }: EditGoalProps) {
  return (
    <Dialog open={open && !!epic && !!goal} onClose={onClose} title="Editar meta">
      {epic && goal && (
        <GoalTaskForm
          epic={epic}
          initial={goal}
          shared={!!initiative?.shared}
          owner={initiative?.owner}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}
    </Dialog>
  );
}

type TaskErrors = { title?: string; target?: string; unit?: string };

function GoalTaskForm({
  epic,
  initial,
  shared,
  owner,
  onClose,
  onAdd,
  onSave,
  onDelete,
}: {
  epic: Epic;
  initial?: EpicTask;
  shared?: boolean;
  owner?: Person;
  onClose: () => void;
  onAdd?: (t: EpicTask) => void;
  onSave?: (goalId: string, fields: GoalFields) => void;
  onDelete?: (goalId: string, keepTasks: boolean) => void;
}) {
  const nameOf = useNameOf();
  const { tasks } = useAgenda();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [target, setTarget] = useState(initial ? String(initial.target) : "1");
  const [unit, setUnit] = useState(initial?.unit ?? "");
  const [month, setMonth] = useState(initial?.month ?? "");
  const [errors, setErrors] = useState<TaskErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  const unitRef = useRef<HTMLInputElement>(null);
  const clear = (key: keyof TaskErrors) => setErrors((er) => ({ ...er, [key]: undefined }));
  const linkedCount = initial ? tasksLinkedTo(tasks, [initial.id]).length : 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(target);
    const next: TaskErrors = {};
    if (!title.trim()) next.title = "Escreva o nome da meta.";
    if (!(n > 0 && n <= 100000)) next.target = "Informe um valor maior que zero.";
    if (!unit.trim()) next.unit = "Informe a unidade, como horas, podcasts ou filmes.";
    setErrors(next);
    if (next.title) return void titleRef.current?.focus();
    if (next.target) return void targetRef.current?.focus();
    if (next.unit) return void unitRef.current?.focus();
    if (initial && onSave) {
      onSave(initial.id, { title: title.trim(), unit: unit.trim(), target: n, ...(month ? { month } : {}) });
      return onClose();
    }
    onAdd?.({
      id: newId("t"),
      title: title.trim(),
      unit: unit.trim(),
      target: n,
      current: 0,
      ...(month ? { month } : {}),
    });
    onClose();
  }

  return (
    <FormFrame
      title={initial ? "Editar meta" : "Nova meta do épico"}
      submitLabel={initial ? "Salvar meta" : "Adicionar meta"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        initial && onDelete && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir meta
          </button>
        ) : undefined
      }
    >
      {initial && onDelete && confirmDelete && (
        <DeleteBlock
          label="Excluir meta"
          question={`Excluir a meta ${initial.title}?`}
          inside=""
          goalIds={[initial.id]}
          partner={shared && owner ? nameOf(people.find((p) => p !== owner) ?? owner) : undefined}
          onConfirm={(keep) => {
            onDelete(initial.id, keep);
            onClose();
          }}
          onBack={() => setConfirmDelete(false)}
        />
      )}
      <p className="-mt-2 text-body">
        No épico <span className="text-ink">{epic.title}</span>. A meta tem um valor a atingir, e o avanço vem das tarefas concluídas na
        Agenda ou do que você registra à mão.
      </p>

      <Field label="Nome da meta" error={errors.title}>
        <input
          ref={titleRef}
          className="input"
          value={title}
          maxLength={120}
          placeholder="Ex.: Ouvir podcasts em inglês"
          onChange={(e) => {
            setTitle(e.target.value);
            clear("title");
          }}
        />
      </Field>

      <div className="grid grid-cols-2 items-start gap-4">
        <Field label="Valor da meta" error={errors.target}>
          <input
            ref={targetRef}
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            className="input"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              clear("target");
            }}
          />
        </Field>
        <Field label="Unidade" error={errors.unit}>
          <ComboField
            ref={unitRef}
            suggestions={UNIT_SUGGESTIONS}
            value={unit}
            maxLength={24}
            placeholder="horas, podcasts…"
            onChange={(v) => {
              setUnit(v);
              clear("unit");
            }}
          />
        </Field>
      </div>
      {initial && linkedCount > 0 && unit.trim() !== initial.unit && (
        <p role="note" className="label -mt-2 !text-warning">
          Mudando a unidade, {plural(linkedCount, "tarefa ligada passa", "tarefas ligadas passam")} a somar de outro jeito: em horas, pelas
          horas dela; nas outras unidades, pela quantidade dela.
        </p>
      )}

      <Field label="Mês da meta (opcional)" hint="Use para metas de um mês só, como 20 horas em janeiro.">
        <MonthField clearable value={month} onChange={(v) => setMonth(v)} />
      </Field>
    </FormFrame>
  );
}
