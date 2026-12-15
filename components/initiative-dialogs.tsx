"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group, ShareBox } from "./dialog";
import { people, pillarColor, type Epic, type EpicTask, type Initiative, type Person, type Pillar, type Priority } from "@/lib/mock";
import { pillars } from "@/lib/tasks";
import { initiativeDeadline, priorities, priorityLabel } from "@/lib/initiatives";
import { addMonths, formatRange, type ISODate } from "@/lib/dates";
import { useNameOf } from "./profile-provider";
import { DateField, MonthField } from "./date-field";
import { ComboField } from "./combo-field";

const UNIT_SUGGESTIONS = ["horas", "podcasts", "filmes", "sessões", "operações", "módulos", "páginas", "reuniões"];

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// ---------- Nova iniciativa ----------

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

function InitiativeForm({ viewer, today, onClose, onAdd }: Omit<NewInitiativeProps, "open">) {
  const partner = people.find((p) => p !== viewer) ?? viewer;
  const nameOf = useNameOf();
  const [title, setTitle] = useState("");
  const [pillar, setPillar] = useState<Pillar>("Estudo");
  const [owner, setOwner] = useState<Person>(viewer);
  const [priority, setPriority] = useState<Priority>("media");
  const [reward, setReward] = useState("");
  const [shareChoice, setShareChoice] = useState(false);
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);

  // Iniciativa de outra pessoa sempre fica visível para os dois.
  const forced = owner !== viewer;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Escreva o resultado que você quer alcançar.");
      return void titleRef.current?.focus();
    }
    onAdd({
      id: newId("i"),
      title: title.trim(),
      pillar,
      owner,
      shared: forced || shareChoice,
      priority,
      start: today,
      reward: reward.trim(),
      epics: [],
    });
    onClose();
  }

  return (
    <FormFrame title="Nova iniciativa" submitLabel="Criar iniciativa" onClose={onClose} onSubmit={submit}>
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
        checked={forced || shareChoice}
        forced={forced}
        onChange={setShareChoice}
        what="iniciativa"
        owner={nameOf(owner)}
        partner={nameOf(partner)}
      />
      <p className="label -mt-2">Depois de criar, adicione os épicos: cada um com prazo, esforço e recompensa.</p>
    </FormFrame>
  );
}

// ---------- Novo épico ----------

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

type EpicErrors = { title?: string; deadline?: string; effort?: string };

function EpicForm({
  initiative,
  today,
  onClose,
  onAdd,
}: {
  initiative: Initiative;
  today: ISODate;
  onClose: () => void;
  onAdd: (e: Epic) => void;
}) {
  const last = initiativeDeadline(initiative) ?? today;
  const [title, setTitle] = useState("");
  const [deadline, setDeadline] = useState(addMonths(last > today ? last : today, 1));
  const [effort, setEffort] = useState("20");
  const [reward, setReward] = useState("");
  const [errors, setErrors] = useState<EpicErrors>({});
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
    onAdd({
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
    <FormFrame title="Novo épico" submitLabel="Adicionar épico" onClose={onClose} onSubmit={submit}>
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

// ---------- Nova meta do épico ----------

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

type TaskErrors = { title?: string; target?: string; unit?: string };

function GoalTaskForm({ epic, onClose, onAdd }: { epic: Epic; onClose: () => void; onAdd: (t: EpicTask) => void }) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("1");
  const [unit, setUnit] = useState("");
  const [month, setMonth] = useState("");
  const [errors, setErrors] = useState<TaskErrors>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  const unitRef = useRef<HTMLInputElement>(null);
  const clear = (key: keyof TaskErrors) => setErrors((er) => ({ ...er, [key]: undefined }));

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
    onAdd({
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
    <FormFrame title="Nova meta do épico" submitLabel="Adicionar meta" onClose={onClose} onSubmit={submit}>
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

      <Field label="Mês da meta (opcional)" hint="Use para metas de um mês só, como 20 horas em janeiro.">
        <MonthField clearable value={month} onChange={(v) => setMonth(v)} />
      </Field>
    </FormFrame>
  );
}
