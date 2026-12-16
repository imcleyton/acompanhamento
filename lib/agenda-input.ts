// Confere o que chega do navegador antes de gravar tarefas, iniciativas, épicos e metas. É a mesma regra das tabelas
// (tamanhos, valores, datas): o servidor não confia no que vem da tela. Funções puras, com teste de unidade.

import { UUID } from "./ids";
import { people, type Epic, type EpicTask, type Initiative, type Person, type Task } from "./mock";

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};
const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const text = (v: unknown, min: number, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= min && t.length <= max ? t : null;
};
const pillars = ["Estudo", "Trabalho", "Gestão"] as const;
const priorities = ["alta", "media", "baixa"] as const;
const isOwner = (v: unknown): v is Person => typeof v === "string" && (people as readonly string[]).includes(v);

/** Limite de tarefas por gravação: cobre "repetir todo dia por um ano" com folga. */
export const MAX_TASKS = 800;
const MAX_EPICS = 60;
const MAX_GOALS = 60;

export function checkTask(v: unknown): Checked<Task> {
  if (!isObj(v)) return fail("Tarefa inválida.");
  if (typeof v.id !== "string" || !UUID.test(v.id)) return fail("Tarefa inválida.");
  const title = text(v.title, 1, 160);
  if (!title) return fail("O título da tarefa precisa ter de 1 a 160 caracteres.");
  if (!(pillars as readonly unknown[]).includes(v.pillar)) return fail("Escolha o pilar da tarefa.");
  if (!isDate(v.date)) return fail("A data da tarefa não é válida.");
  if (!isNum(v.hours, 0, 24)) return fail("As horas da tarefa precisam estar entre 0 e 24.");
  if (!isOwner(v.owner)) return fail("Escolha quem faz a tarefa.");
  if (typeof v.shared !== "boolean" || typeof v.done !== "boolean") return fail("Tarefa inválida.");
  let link: Task["link"];
  if (v.link !== undefined) {
    if (!isObj(v.link) || typeof v.link.taskId !== "string" || !UUID.test(v.link.taskId))
      return fail("A meta ligada à tarefa não é válida.");
    link = { initiativeId: String(v.link.initiativeId ?? ""), epicId: String(v.link.epicId ?? ""), taskId: v.link.taskId };
  }
  let amount: number | undefined;
  if (v.amount !== undefined) {
    if (!isNum(v.amount, 0, 1_000_000_000)) return fail("A quantidade da tarefa não é válida.");
    amount = v.amount;
  }
  let series: string | undefined;
  if (v.series !== undefined) {
    if (typeof v.series !== "string" || !UUID.test(v.series)) return fail("Tarefa inválida.");
    series = v.series;
  }
  return {
    ok: true,
    value: {
      id: v.id,
      title,
      pillar: v.pillar as Task["pillar"],
      date: v.date,
      hours: v.hours,
      owner: v.owner,
      shared: v.shared,
      done: v.done,
      ...(link ? { link } : {}),
      ...(amount !== undefined ? { amount } : {}),
      ...(series ? { series } : {}),
    },
  };
}

export function checkTasks(v: unknown): Checked<Task[]> {
  if (!Array.isArray(v) || v.length === 0) return fail("Nada para gravar.");
  if (v.length > MAX_TASKS) return fail(`São tarefas demais de uma vez (o máximo é ${MAX_TASKS}).`);
  const out: Task[] = [];
  const seen = new Set<string>();
  for (const item of v) {
    const r = checkTask(item);
    if (r.ok === false) return fail(r.message);
    if (seen.has(r.value.id)) return fail("Tarefa repetida na mesma gravação.");
    seen.add(r.value.id);
    out.push(r.value);
  }
  return { ok: true, value: out };
}

export function checkIds(v: unknown): Checked<string[]> {
  if (!Array.isArray(v) || v.length === 0) return fail("Nada para excluir.");
  if (v.length > MAX_TASKS) return fail(`São itens demais de uma vez (o máximo é ${MAX_TASKS}).`);
  if (!v.every((x) => typeof x === "string" && UUID.test(x))) return fail("Item inválido.");
  return { ok: true, value: [...new Set(v as string[])] };
}

export function checkGoal(v: unknown): Checked<EpicTask> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Meta inválida.");
  const title = text(v.title, 1, 160);
  if (!title) return fail("O nome da meta precisa ter de 1 a 160 caracteres.");
  const unit = text(v.unit, 1, 40);
  if (!unit) return fail("A unidade da meta precisa ter de 1 a 40 caracteres.");
  if (!isNum(v.target, 0, 1_000_000_000)) return fail("O alvo da meta não é válido.");
  const current = v.current === undefined ? 0 : v.current;
  if (!isNum(current, 0, 1_000_000_000)) return fail("O andamento da meta não é válido.");
  if (v.month !== undefined && !isMonth(v.month)) return fail("O mês da meta não é válido.");
  return { ok: true, value: { id: v.id, title, unit, target: v.target, current, ...(v.month ? { month: v.month as string } : {}) } };
}

export function checkEpic(v: unknown): Checked<Epic> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Épico inválido.");
  const title = text(v.title, 1, 160);
  if (!title) return fail("O nome do épico precisa ter de 1 a 160 caracteres.");
  if (!isDate(v.deadline)) return fail("O prazo do épico não é válido.");
  if (!isNum(v.effort, 0, 100_000)) return fail("O esforço do épico não é válido.");
  const reward = v.reward === undefined ? "" : text(v.reward, 0, 200);
  if (reward === null) return fail("A recompensa do épico pode ter até 200 caracteres.");
  const rawGoals = v.tasks === undefined ? [] : v.tasks;
  if (!Array.isArray(rawGoals) || rawGoals.length > MAX_GOALS) return fail("Metas demais no épico.");
  const tasks: EpicTask[] = [];
  for (const g of rawGoals) {
    const r = checkGoal(g);
    if (r.ok === false) return fail(r.message);
    tasks.push(r.value);
  }
  return { ok: true, value: { id: v.id, title, deadline: v.deadline, effort: v.effort, reward, tasks } };
}

export function checkInitiative(v: unknown): Checked<Initiative> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Iniciativa inválida.");
  const title = text(v.title, 1, 160);
  if (!title) return fail("O nome da iniciativa precisa ter de 1 a 160 caracteres.");
  if (!(pillars as readonly unknown[]).includes(v.pillar)) return fail("Escolha o pilar da iniciativa.");
  if (!(priorities as readonly unknown[]).includes(v.priority)) return fail("Escolha a prioridade da iniciativa.");
  if (!isOwner(v.owner)) return fail("Escolha quem é o responsável.");
  if (typeof v.shared !== "boolean") return fail("Iniciativa inválida.");
  if (!isDate(v.start)) return fail("A data de início não é válida.");
  const reward = v.reward === undefined ? "" : text(v.reward, 0, 200);
  if (reward === null) return fail("A recompensa da iniciativa pode ter até 200 caracteres.");
  const rawEpics = v.epics === undefined ? [] : v.epics;
  if (!Array.isArray(rawEpics) || rawEpics.length > MAX_EPICS) return fail("Épicos demais na iniciativa.");
  const epics: Epic[] = [];
  for (const e of rawEpics) {
    const r = checkEpic(e);
    if (r.ok === false) return fail(r.message);
    epics.push(r.value);
  }
  return {
    ok: true,
    value: {
      id: v.id,
      title,
      pillar: v.pillar as Initiative["pillar"],
      owner: v.owner,
      shared: v.shared,
      priority: v.priority as Initiative["priority"],
      start: v.start,
      reward,
      epics,
    },
  };
}

export const checkPosition = (v: unknown): number => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 10_000 ? v : 0);
export const checkCurrent = (v: unknown): Checked<number> =>
  isNum(v, 0, 1_000_000_000) ? { ok: true, value: v } : fail("O andamento da meta não é válido.");

// ---------- Editar e excluir ----------

/** O que a janela Editar iniciativa muda: tudo menos a data de início e o que ela contém. */
export type InitiativeEdit = Pick<Initiative, "id" | "title" | "pillar" | "priority" | "owner" | "shared" | "reward">;
export function checkInitiativeEdit(v: unknown): Checked<InitiativeEdit> {
  if (!isObj(v)) return fail("Iniciativa inválida.");
  const r = checkInitiative({ ...v, start: "2027-01-01", epics: [] });
  if (r.ok === false) return fail(r.message);
  const { id, title, pillar, priority, owner, shared, reward } = r.value;
  return { ok: true, value: { id, title, pillar, priority, owner, shared, reward } };
}

/** O que a janela Editar épico muda: tudo menos as metas dele. */
export type EpicEdit = Pick<Epic, "id" | "title" | "deadline" | "effort" | "reward">;
export function checkEpicEdit(v: unknown): Checked<EpicEdit> {
  if (!isObj(v)) return fail("Épico inválido.");
  const r = checkEpic({ ...v, tasks: [] });
  if (r.ok === false) return fail(r.message);
  const { id, title, deadline, effort, reward } = r.value;
  return { ok: true, value: { id, title, deadline, effort, reward } };
}

/** O que a janela Editar meta muda: nome, unidade, alvo e mês. O andamento tem o seu próprio ajuste. */
export type GoalEdit = Pick<EpicTask, "id" | "title" | "unit" | "target" | "month">;
export function checkGoalEdit(v: unknown): Checked<GoalEdit> {
  if (!isObj(v)) return fail("Meta inválida.");
  const r = checkGoal({ ...v, current: 0 });
  if (r.ok === false) return fail(r.message);
  const { id, title, unit, target, month } = r.value;
  return { ok: true, value: { id, title, unit, target, ...(month ? { month } : {}) } };
}

/** Excluir iniciativa, épico ou meta: o que se exclui e o que acontece com as tarefas da Agenda ligadas a ele. */
export type Removal = { id: string; keepTasks: boolean };
export function checkRemoval(v: unknown): Checked<Removal> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Pedido inválido.");
  if (typeof v.keepTasks !== "boolean") return fail("Pedido inválido.");
  return { ok: true, value: { id: v.id, keepTasks: v.keepTasks } };
}
