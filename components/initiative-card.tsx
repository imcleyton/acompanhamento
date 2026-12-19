"use client";

import { CalendarPlus, ChevronDown, ChevronRight, Circle, CircleCheck, Flag, Gift, Minus, Pencil, Plus, Users } from "lucide-react";
import { Card, PillarTag, Progress, StatusChip } from "./ui";
import type { Epic, EpicTask, Initiative } from "@/lib/mock";
import {
  epicDone,
  epicPct,
  epicStatus,
  epicsDone,
  initiativeDeadline,
  initiativeEffort,
  initiativePct,
  initiativeStatus,
  priorityLabel,
  sortEpics,
  taskDone,
  taskPct,
  unplanned,
} from "@/lib/initiatives";
import { fmtH } from "@/lib/tasks";
import { formatShort, monthName, type ISODate } from "@/lib/dates";
import { pct } from "@/lib/format";
import { OwnerChip } from "./avatar";

export type CardActions = {
  toggleInitiative: (id: string) => void;
  toggleEpic: (id: string) => void;
  setProgress: (initiativeId: string, epicId: string, taskId: string, value: number) => void;
  addEpic: (initiativeId: string) => void;
  addTask: (initiativeId: string, epicId: string) => void;
  /** Abre o planejamento de uma meta: cria na Agenda as sessões que faltam para chegar nela. */
  planGoal: (initiativeId: string, epicId: string, goalId: string) => void;
  editInitiative: (initiativeId: string) => void;
  editEpic: (initiativeId: string, epicId: string) => void;
  editGoal: (initiativeId: string, epicId: string, goalId: string) => void;
};

/** Recompensa conquistada ou a conquistar, em um rótulo curto. */
export function RewardChip({ won }: { won: boolean }) {
  return <span className={`chip ${won ? "chip-success" : ""}`}>{won ? "Conquistada" : "A conquistar"}</span>;
}

export function InitiativeCard({
  initiative: i,
  today,
  showOwner,
  expanded,
  isEpicOpen,
  actions,
}: {
  initiative: Initiative;
  today: ISODate;
  showOwner: boolean;
  expanded: boolean;
  isEpicOpen: (epic: Epic) => boolean;
  actions: CardActions;
}) {
  const epics = sortEpics(i.epics);
  const progress = initiativePct(i);
  const deadline = initiativeDeadline(i);
  const status = initiativeStatus(i, today);

  return (
    <Card className="!p-0">
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PillarTag pillar={i.pillar} />
            <span className={`chip ${i.priority === "alta" ? "chip-accent" : ""}`}>
              <Flag size={12} className="mr-1.5" aria-hidden />
              Prioridade {priorityLabel[i.priority].toLowerCase()}
            </span>
            {showOwner && <OwnerChip person={i.owner} />}
            {i.shared && <Users size={14} className="text-muted" aria-label="Compartilhada com a casa" />}
          </div>
          <div className="flex items-center gap-2">
            <StatusChip status={status} />
            <button
              type="button"
              className="capsule !h-8 !w-8 !p-0"
              aria-label={`Editar iniciativa: ${i.title}`}
              onClick={() => actions.editInitiative(i.id)}
            >
              <Pencil size={14} aria-hidden />
            </button>
          </div>
        </div>

        <h2 className="text-[20px] leading-[26px]">{i.title}</h2>

        <dl className="mt-4 grid grid-cols-3 gap-4 sm:max-w-md">
          <div>
            <dt className="label">Épicos</dt>
            <dd className="text-ink">
              {epicsDone(i)} de {i.epics.length}
            </dd>
          </div>
          <div>
            <dt className="label">Esforço</dt>
            <dd className="text-ink">{fmtH(initiativeEffort(i))} h</dd>
          </div>
          <div>
            <dt className="label">Prazo</dt>
            <dd className="text-ink">{deadline ? formatShort(deadline) : "A definir"}</dd>
          </div>
        </dl>

        <div className="mt-4 flex items-center gap-4">
          <div className="flex-1">
            <Progress value={progress} label={`Progresso da iniciativa ${i.title}`} />
          </div>
          <span className="w-12 text-right tabular-nums text-ink">{pct(progress)}</span>
        </div>

        {i.reward && (
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <Gift size={16} className="shrink-0 text-muted" aria-hidden />
            <span className="label">Ao concluir:</span>
            <span className="text-ink">{i.reward}</span>
            <RewardChip won={status === "concluido"} />
          </p>
        )}

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => actions.toggleInitiative(i.id)}
          className="mt-5 inline-flex items-center gap-2 rounded-md text-accent hover:underline"
        >
          <ChevronDown size={16} className={expanded ? "rotate-180" : ""} aria-hidden />
          {expanded ? "Ocultar épicos" : i.epics.length === 1 ? "Ver 1 épico" : `Ver ${i.epics.length} épicos`}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-edge">
          {epics.length === 0 ? (
            <p className="p-5 text-body sm:px-6">Ainda sem épicos. Um épico dá prazo, esforço e recompensa à iniciativa.</p>
          ) : (
            <ul>
              {epics.map((e) => (
                <EpicBlock key={e.id} initiative={i} epic={e} today={today} open={isEpicOpen(e)} actions={actions} />
              ))}
            </ul>
          )}
          <div className={`p-4 sm:px-6 ${epics.length ? "border-t border-edge" : ""}`}>
            <button type="button" className="capsule" onClick={() => actions.addEpic(i.id)}>
              <Plus size={16} aria-hidden />
              Adicionar épico
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function EpicBlock({
  initiative,
  epic,
  today,
  open,
  actions,
}: {
  initiative: Initiative;
  epic: Epic;
  today: ISODate;
  open: boolean;
  actions: CardActions;
}) {
  const progress = epicPct(epic);
  const won = epicDone(epic);

  return (
    <li className="border-t border-edge px-4 py-4 first:border-t-0 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => actions.toggleEpic(epic.id)}
          className="flex min-w-0 items-center gap-2 rounded-md text-left"
        >
          <ChevronRight size={18} className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
          <span className="min-w-0 text-ink">{epic.title}</span>
        </button>
        <div className="flex items-center gap-2">
          <StatusChip status={epicStatus(initiative, epic, today)} />
          <button
            type="button"
            className="capsule !h-8 !w-8 !p-0"
            aria-label={`Editar épico: ${epic.title}`}
            onClick={() => actions.editEpic(initiative.id, epic.id)}
          >
            <Pencil size={14} aria-hidden />
          </button>
        </div>
      </div>

      <dl className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 pl-7 text-sm">
        <div className="flex items-center gap-1.5">
          <dt className="label">Prazo</dt>
          <dd className="text-ink">{formatShort(epic.deadline)}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <dt className="label">Esforço</dt>
          <dd className="text-ink">{fmtH(epic.effort)} h</dd>
        </div>
        {epic.reward && (
          <div className="flex flex-wrap items-center gap-1.5">
            <dt className="label inline-flex items-center gap-1">
              <Gift size={14} aria-hidden />
              Recompensa
            </dt>
            <dd className="text-ink">{epic.reward}</dd>
            <dd>
              <RewardChip won={won} />
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-3 flex items-center gap-4 pl-7">
        <div className="flex-1">
          <Progress value={progress} label={`Progresso do épico ${epic.title}`} />
        </div>
        <span className="w-12 text-right tabular-nums text-ink">{pct(progress)}</span>
      </div>

      {open && (
        <div className="mt-3 pl-7">
          {epic.tasks.length === 0 ? (
            <p className="py-2 text-body">Sem metas ainda. Adicione as metas que levam a este épico.</p>
          ) : (
            <ul className="divide-y divide-edge">
              {epic.tasks.map((t) => (
                <GoalTaskRow
                  key={t.id}
                  task={t}
                  onSet={(v) => actions.setProgress(initiative.id, epic.id, t.id, v)}
                  onPlan={() => actions.planGoal(initiative.id, epic.id, t.id)}
                  onEdit={() => actions.editGoal(initiative.id, epic.id, t.id)}
                />
              ))}
            </ul>
          )}
          <button type="button" className="capsule mt-2" onClick={() => actions.addTask(initiative.id, epic.id)}>
            <Plus size={16} aria-hidden />
            Adicionar meta
          </button>
        </div>
      )}
    </li>
  );
}

export function GoalTaskRow({
  task: t,
  onSet,
  onPlan,
  onEdit,
}: {
  task: EpicTask;
  onSet: (value: number) => void;
  onPlan: () => void;
  onEdit: () => void;
}) {
  const complete = taskDone(t);
  const name = t.month ? `${t.title} em ${monthName(t.month)}` : t.title;
  const fromAgenda = t.agendaDone ?? 0;
  const planned = t.agendaPlanned ?? 0;
  const open = unplanned(t);

  return (
    <li className="flex items-start gap-3 py-3">
      <button
        type="button"
        aria-pressed={complete}
        aria-label={`Concluir: ${name}`}
        onClick={() => onSet(complete ? 0 : t.target)}
        className="-m-1.5 mt-[-2px] shrink-0 rounded-full p-1.5 hover:bg-raised"
      >
        {complete ? (
          <CircleCheck size={20} className="text-success" aria-hidden />
        ) : (
          <Circle size={20} className="text-muted" aria-hidden />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <p className={complete ? "text-body" : "text-ink"}>
          {t.title}
          {t.month && <span className="text-muted"> em {monthName(t.month)}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="w-full max-w-[200px]">
            <Progress value={taskPct(t)} label={`Progresso: ${name}`} />
          </div>
          <span className="text-sm tabular-nums text-body">
            {fmtH(t.current)} de {fmtH(t.target)} {t.unit}
          </span>
        </div>
        {(fromAgenda > 0 || planned > 0) && (
          <p className="label mt-1" data-agenda={name}>
            Feito na Agenda: {fmtH(fromAgenda)} {t.unit}
            {planned > 0 ? ` · Planejado: ${fmtH(planned)}` : ""}
            {t.current > fromAgenda ? ` · Ajuste à mão: ${fmtH(t.current - fromAgenda)}` : ""}
          </p>
        )}
        {!complete && (
          <button type="button" className="capsule mt-2 !h-8 !px-3" aria-label={`Planejar na agenda: ${name}`} onClick={onPlan}>
            <CalendarPlus size={14} aria-hidden />
            Planejar na agenda
            {open > 0 && <span className="text-muted"> · faltam {fmtH(open)}</span>}
          </button>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button type="button" className="capsule !h-8 !w-8 !p-0" aria-label={`Editar meta: ${name}`} onClick={onEdit}>
          <Pencil size={14} aria-hidden />
        </button>
        {t.target > 1 && (
          <>
            <button
              type="button"
              className="capsule !h-8 !w-8 !p-0"
              aria-label={`Diminuir: ${name}`}
              disabled={t.current - fromAgenda <= 0}
              onClick={() => onSet(Math.max(fromAgenda, t.current - 1))}
            >
              <Minus size={16} aria-hidden />
            </button>
            <button
              type="button"
              className="capsule !h-8 !w-8 !p-0"
              aria-label={`Aumentar: ${name}`}
              disabled={t.current >= t.target}
              onClick={() => onSet(Math.min(t.target, t.current + 1))}
            >
              <Plus size={16} aria-hidden />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
