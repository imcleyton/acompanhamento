// Regras de iniciativas, épicos e metas. Sem dados e sem React:
// servem ao servidor e às telas. Cada regra vive em um lugar só.

import { diffDays, quarterOf, quarterRange, type ISODate } from "./dates";
import type { Epic, EpicTask, Initiative, Person, Priority, Status, Task, TaskLink } from "./mock";
import { contribution } from "./tasks";

export const priorities: Priority[] = ["alta", "media", "baixa"];
export const priorityLabel: Record<Priority, string> = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};
const priorityWeight: Record<Priority, number> = {
  alta: 3,
  media: 2,
  baixa: 1,
};

/** Máximo de iniciativas ativas por pessoa em um trimestre (regra do roadmap). */
export const ACTIVE_LIMIT = 3;

const clamp = (v: number) => Math.min(100, Math.max(0, v));

// ---------- Meta do épico ----------

/**
 * As iniciativas como as telas as mostram: a Agenda e as iniciativas são uma coisa só. O total de cada meta é o que foi feito
 * fora da Agenda (ajuste à mão) mais o que as tarefas concluídas ligadas a ela somaram; as ainda por fazer, de hoje em diante,
 * contam como planejadas. Tarefa ligada a uma meta que não existe mais é ignorada.
 */
export function withAgenda(list: Initiative[], tasks: Task[], today: ISODate): Initiative[] {
  const unit = new Map<string, string>();
  for (const i of list) for (const e of i.epics) for (const t of e.tasks) unit.set(`${i.id}/${e.id}/${t.id}`, t.unit);
  const done = new Map<string, number>();
  const planned = new Map<string, number>();
  for (const t of tasks) {
    if (!t.link) continue;
    const key = `${t.link.initiativeId}/${t.link.epicId}/${t.link.taskId}`;
    const u = unit.get(key);
    if (u === undefined) continue;
    const n = contribution(t, u);
    if (t.done) done.set(key, (done.get(key) ?? 0) + n);
    else if (t.date >= today) planned.set(key, (planned.get(key) ?? 0) + n);
  }
  return list.map((i) => ({
    ...i,
    epics: i.epics.map((e) => ({
      ...e,
      tasks: e.tasks.map((t) => {
        const key = `${i.id}/${e.id}/${t.id}`;
        const d = done.get(key) ?? 0;
        return { ...t, current: t.current + d, agendaDone: d, agendaPlanned: planned.get(key) ?? 0 };
      }),
    })),
  }));
}

/** A meta a que uma tarefa da Agenda está ligada, com a iniciativa e o épico dela. Nulo se não há ligação ou a meta não existe mais. */
export function findGoal(list: Initiative[], link: TaskLink | undefined) {
  if (!link) return null;
  const initiative = list.find((i) => i.id === link.initiativeId);
  const epic = initiative?.epics.find((e) => e.id === link.epicId);
  const goal = epic?.tasks.find((t) => t.id === link.taskId);
  return initiative && epic && goal ? { initiative, epic, goal } : null;
}

/** A ligação escrita como texto, para valor de lista de escolha: "i1/i1e1/i1e1t2". Vazio é "sem meta". */
export const linkKey = (l: TaskLink | undefined) => (l ? `${l.initiativeId}/${l.epicId}/${l.taskId}` : "");
export function parseLinkKey(key: string): TaskLink | undefined {
  const [initiativeId, epicId, taskId] = key.split("/");
  return initiativeId && epicId && taskId ? { initiativeId, epicId, taskId } : undefined;
}

/** O que foi feito fora da Agenda: o total menos o que as tarefas da Agenda somaram. É o que o ajuste à mão mexe. */
export const outsideOf = (t: EpicTask) => Math.max(0, t.current - (t.agendaDone ?? 0));

/** Quanto ainda falta somar e não está planejado na Agenda. */
export const unplanned = (t: EpicTask) => Math.max(0, t.target - t.current - (t.agendaPlanned ?? 0));

/**
 * Uma tarefa da agenda pode ser ligada a metas das iniciativas do próprio responsável e das iniciativas da casa (compartilhadas),
 * de quem for: uma iniciativa da casa é feita pelos dois, e cada um registra suas tarefas nela.
 */
export const linkableInitiatives = (list: Initiative[], owner: Person) => list.filter((i) => i.owner === owner || i.shared);

/** Os códigos de todas as metas de uma iniciativa, de um épico ou de uma só meta. */
export const goalIdsOf = (x: Initiative | Epic | EpicTask): string[] =>
  "epics" in x ? x.epics.flatMap((e) => e.tasks.map((t) => t.id)) : "tasks" in x ? x.tasks.map((t) => t.id) : [x.id];

/** As tarefas ligadas a alguma destas metas. */
export const tasksLinkedTo = (tasks: Task[], goalIds: string[]) => {
  const ids = new Set(goalIds);
  return tasks.filter((t) => t.link && ids.has(t.link.taskId));
};

/**
 * Pode a tarefa estar ligada a uma meta de uma iniciativa assim? A regra de `linkableInitiatives`, escrita para uma tarefa só:
 * vale para o responsável da iniciativa e, se ela é da casa (compartilhada), para qualquer um.
 */
export const mayLink = (task: Pick<Task, "owner">, initiative: Pick<Initiative, "owner" | "shared">) =>
  initiative.shared || task.owner === initiative.owner;

/**
 * As tarefas ligadas às metas da iniciativa que perdem a ligação quando ela passa a ser de outra pessoa ou deixa de ser da casa.
 * As tarefas continuam na Agenda; só deixam de somar nas metas.
 */
export const linksLost = (tasks: Task[], initiative: Initiative, next: Pick<Initiative, "owner" | "shared">) =>
  tasksLinkedTo(tasks, goalIdsOf(initiative)).filter((t) => !mayLink(t, next));

/** O nome da meta como as telas mostram: "Estudar inglês em março". */
export function goalLabel(t: Pick<EpicTask, "title" | "month">, monthLabel: (ym: string) => string) {
  return t.month ? `${t.title} em ${monthLabel(t.month)}` : t.title;
}

export const taskPct = (t: EpicTask) => (t.target > 0 ? clamp((t.current / t.target) * 100) : 0);
export const taskDone = (t: EpicTask) => t.target > 0 && t.current >= t.target;

// ---------- Épico ----------

/** Progresso do épico: média do progresso das metas. Sem metas, zero. */
export const epicPct = (e: Epic) => (e.tasks.length ? e.tasks.reduce((s, t) => s + taskPct(t), 0) / e.tasks.length : 0);
/** Um épico está concluído quando todas as suas metas foram batidas. */
export const epicDone = (e: Epic) => e.tasks.length > 0 && e.tasks.every(taskDone);

/** Épicos na ordem do prazo. */
export const sortEpics = (epics: Epic[]) => [...epics].sort((a, b) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id));

/** O épico começa onde o anterior terminou; o primeiro começa com a iniciativa. */
export function epicStart(init: Initiative, epic: Epic): ISODate {
  const sorted = sortEpics(init.epics);
  const i = sorted.findIndex((e) => e.id === epic.id);
  return i > 0 ? sorted[i - 1].deadline : init.start;
}

/**
 * Situação do épico. Compara o progresso com o que o tempo pede: se o progresso fica
 * mais de 15 pontos abaixo do esperado, está em risco; passou do prazo sem concluir, atrasado.
 */
export function epicStatus(init: Initiative, epic: Epic, today: ISODate): Status {
  if (epicDone(epic)) return "concluido";
  if (today > epic.deadline) return "atrasado";
  const start = epicStart(init, epic);
  const progress = epicPct(epic);
  if (today < start && progress === 0) return "planejado";
  const span = Math.max(1, diffDays(start, epic.deadline));
  const expected = clamp((diffDays(start, today) / span) * 100);
  return expected - progress > 15 ? "em-risco" : "no-ritmo";
}

/** O épico em andamento: o primeiro, na ordem do prazo, que ainda não foi concluído. */
export const currentEpic = (init: Initiative) => sortEpics(init.epics).find((e) => !epicDone(e));

// ---------- Iniciativa ----------

/** Progresso de um grupo de épicos: média do progresso de cada um, ponderada pelo esforço em horas. */
export function epicsPct(epics: Epic[]) {
  if (epics.length === 0) return 0;
  const weight = epics.reduce((s, e) => s + e.effort, 0);
  if (weight <= 0) return epics.reduce((s, e) => s + epicPct(e), 0) / epics.length;
  return epics.reduce((s, e) => s + epicPct(e) * e.effort, 0) / weight;
}

/** Progresso da iniciativa: o de todos os seus épicos. */
export const initiativePct = (init: Initiative) => epicsPct(init.epics);

export const initiativeEffort = (init: Initiative) => init.epics.reduce((s, e) => s + e.effort, 0);
/** O prazo da iniciativa é o do último épico. */
export const initiativeDeadline = (init: Initiative): ISODate | undefined => sortEpics(init.epics).at(-1)?.deadline;
export const epicsDone = (init: Initiative) => init.epics.filter(epicDone).length;

export function initiativeStatus(init: Initiative, today: ISODate): Status {
  const epics = sortEpics(init.epics);
  if (epics.length === 0) return "planejado";
  if (epics.every(epicDone)) return "concluido";
  const open = epics.filter((e) => !epicDone(e)).map((e) => epicStatus(init, e, today));
  if (open.includes("atrasado")) return "atrasado";
  if (open.includes("em-risco")) return "em-risco";
  if (open.includes("no-ritmo") || epics.some(epicDone)) return "no-ritmo";
  return "planejado";
}

/** Recompensas da iniciativa e dos épicos: quantas existem e quantas já foram conquistadas. */
export function rewardCount(init: Initiative, today: ISODate) {
  const items = [
    ...(init.reward ? [initiativeStatus(init, today) === "concluido"] : []),
    ...init.epics.filter((e) => e.reward).map(epicDone),
  ];
  return { total: items.length, won: items.filter(Boolean).length };
}

// ---------- Período, ordem e visibilidade ----------

export type Range = { from: ISODate; to: ISODate };

/** Do início da iniciativa até o prazo do último épico. */
export function initiativeRange(init: Initiative): Range {
  const end = initiativeDeadline(init) ?? init.start;
  return { from: init.start, to: end >= init.start ? end : init.start };
}
export const overlaps = (a: Range, b: Range) => a.from <= b.to && a.to >= b.from;

/** Prioridade mais alta primeiro; em empate, o prazo mais próximo. */
export function sortInitiatives(list: Initiative[]) {
  return [...list].sort(
    (a, b) =>
      priorityWeight[b.priority] - priorityWeight[a.priority] ||
      (initiativeDeadline(a) ?? "9999").localeCompare(initiativeDeadline(b) ?? "9999") ||
      a.title.localeCompare(b.title),
  );
}

/** Iniciativas da pessoa que tocam o trimestre da data dada. */
export function ownInQuarter(list: Initiative[], owner: Person, today: ISODate) {
  const { year, q } = quarterOf(today);
  const range = quarterRange(year, q);
  return sortInitiatives(list.filter((i) => i.owner === owner && overlaps(initiativeRange(i), range)));
}

/**
 * Progresso do trimestre: o avanço dos épicos que vencem no trimestre, por iniciativa da pessoa,
 * ponderado pela prioridade. Épicos de prazo mais distante não entram, para não diluir o número.
 */
export function quarterProgress(list: Initiative[], owner: Person, today: ISODate) {
  const { year, q } = quarterOf(today);
  const range = quarterRange(year, q);
  let weight = 0;
  let sum = 0;
  for (const i of ownInQuarter(list, owner, today)) {
    const due = i.epics.filter((e) => e.deadline >= range.from && e.deadline <= range.to);
    if (due.length === 0) continue;
    sum += epicsPct(due) * priorityWeight[i.priority];
    weight += priorityWeight[i.priority];
  }
  return weight ? sum / weight : 0;
}
