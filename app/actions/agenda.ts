"use server";

// Gravações de Iniciativas e Agenda. Cada ação confere a sessão, recusa a prévia "Ver como", valida o que veio do navegador
// (lib/agenda-input.ts) e grava com a identidade de quem está logado: quem pode gravar o quê é do banco (RLS), não desta camada.

import {
  checkCurrent,
  checkEpic,
  checkEpicEdit,
  checkGoal,
  checkGoalEdit,
  checkIds,
  checkInitiative,
  checkInitiativeEdit,
  checkPosition,
  checkRemoval,
  checkTasks,
} from "@/lib/agenda-input";
import {
  epicEditToRow,
  epicToRow,
  goalEditToRow,
  goalToRow,
  initiativeEditToRow,
  initiativeToRow,
  taskToRow,
} from "@/lib/supabase/mappers";
import { actionContext as context, explain, fail, type Db, type SaveResult } from "@/lib/supabase/action-context";
import { UUID } from "@/lib/ids";
import type { Person } from "@/lib/mock";

export type { SaveResult };

const ownerId = (ids: Record<Person, string | null>, owner: Person) => ids[owner];
const noAccount = (owner: Person) => `A conta de ${owner} ainda não foi criada.`;

/** Cria ou atualiza tarefas da agenda (as que já existem pelo id são atualizadas). */
export async function saveTasks(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkTasks(input);
  if (!checked.ok) return fail(checked.message);
  const rows = [];
  for (const t of checked.value) {
    const id = ownerId(ctx.ids, t.owner);
    if (!id) return fail(noAccount(t.owner));
    rows.push(taskToRow(t, id));
  }
  const { error } = await ctx.supabase.from("tasks").upsert(rows, { onConflict: "id" });
  return error ? fail(explain(error)) : { ok: true };
}

export async function deleteTasks(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkIds(input);
  if (!checked.ok) return fail(checked.message);
  const { data, error } = await ctx.supabase.from("tasks").delete().in("id", checked.value).select("id");
  if (error) return fail(explain(error));
  return (data ?? []).length === 0 ? fail("Não foi possível excluir: a tarefa não existe mais ou não é sua.") : { ok: true };
}

/** Cria uma iniciativa (com os épicos e metas que ela já traga). Repetir o mesmo pedido não duplica. */
export async function createInitiative(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkInitiative(input);
  if (!checked.ok) return fail(checked.message);
  const i = checked.value;
  const id = ownerId(ctx.ids, i.owner);
  if (!id) return fail(noAccount(i.owner));
  const first = await ctx.supabase.from("initiatives").upsert(initiativeToRow(i, id), { onConflict: "id", ignoreDuplicates: true });
  if (first.error) return fail(explain(first.error));
  for (const [n, e] of i.epics.entries()) {
    const r = await insertEpic(ctx.supabase, i.id, e, n);
    if (!r.ok) return r;
  }
  return { ok: true };
}

async function insertEpic(
  supabase: Db,
  initiativeId: string,
  e: ReturnType<typeof checkEpic> extends infer R ? (R extends { ok: true; value: infer V } ? V : never) : never,
  position: number,
): Promise<SaveResult> {
  const r = await supabase.from("epics").upsert(epicToRow(e, initiativeId, position), { onConflict: "id", ignoreDuplicates: true });
  if (r.error) return fail(explain(r.error));
  if (e.tasks.length > 0) {
    const g = await supabase.from("epic_tasks").upsert(
      e.tasks.map((t, n) => goalToRow(t, e.id, n)),
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (g.error) return fail(explain(g.error));
  }
  return { ok: true };
}

export async function createEpic(initiativeId: unknown, epic: unknown, position: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  if (typeof initiativeId !== "string" || !UUID.test(initiativeId)) return fail("Iniciativa inválida.");
  const checked = checkEpic(epic);
  if (!checked.ok) return fail(checked.message);
  return insertEpic(ctx.supabase, initiativeId, checked.value, checkPosition(position));
}

export async function createGoal(epicId: unknown, goal: unknown, position: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  if (typeof epicId !== "string" || !UUID.test(epicId)) return fail("Épico inválido.");
  const checked = checkGoal(goal);
  if (!checked.ok) return fail(checked.message);
  const { error } = await ctx.supabase
    .from("epic_tasks")
    .upsert(goalToRow(checked.value, epicId, checkPosition(position)), { onConflict: "id", ignoreDuplicates: true });
  return error ? fail(explain(error)) : { ok: true };
}

/** Muda só o andamento (o ajuste à mão) de uma meta; o que a Agenda soma vem das tarefas. */
export async function setGoalCurrent(goalId: unknown, current: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  if (typeof goalId !== "string" || !UUID.test(goalId)) return fail("Meta inválida.");
  const checked = checkCurrent(current);
  if (!checked.ok) return fail(checked.message);
  const { data, error } = await ctx.supabase.from("epic_tasks").update({ current: checked.value }).eq("id", goalId).select("id");
  if (error) return fail(explain(error));
  return (data ?? []).length === 0 ? fail("A meta não existe mais ou você não pode alterá-la.") : { ok: true };
}

// ---------- Editar e excluir iniciativa, épico e meta ----------

const PAGE = 1000;
const GOALS_PER_QUERY = 100;
const IDS_PER_DELETE = 200;

/** Os códigos das metas de uma iniciativa (por épicos) ou de um épico, como o banco deixa esta pessoa ver. */
async function goalIdsIn(supabase: Db, scope: { initiative: string } | { epic: string }): Promise<{ ids: string[] } | { error: string }> {
  let epicIds: string[];
  if ("epic" in scope) epicIds = [scope.epic];
  else {
    const eps = await supabase.from("epics").select("id").eq("initiative_id", scope.initiative);
    if (eps.error) return { error: explain(eps.error) };
    epicIds = (eps.data ?? []).map((e: { id: string }) => e.id);
  }
  const ids: string[] = [];
  for (let n = 0; n < epicIds.length; n += GOALS_PER_QUERY) {
    const g = await supabase
      .from("epic_tasks")
      .select("id")
      .in("epic_id", epicIds.slice(n, n + GOALS_PER_QUERY));
    if (g.error) return { error: explain(g.error) };
    ids.push(...(g.data ?? []).map((x: { id: string }) => x.id));
  }
  return { ids };
}

/** As tarefas ligadas a estas metas que esta pessoa enxerga (as da outra pessoa que não são da casa o banco não mostra). */
async function linkedTasks(supabase: Db, goalIds: string[]): Promise<{ rows: { id: string; owner_id: string }[] } | { error: string }> {
  const rows: { id: string; owner_id: string }[] = [];
  for (let n = 0; n < goalIds.length; n += GOALS_PER_QUERY) {
    const chunk = goalIds.slice(n, n + GOALS_PER_QUERY);
    for (let from = 0; ; from += PAGE) {
      const r = await supabase
        .from("tasks")
        .select("id, owner_id")
        .in("link_epic_task_id", chunk)
        .order("id")
        .range(from, from + PAGE - 1);
      if (r.error) return { error: explain(r.error) };
      const page = (r.data ?? []) as { id: string; owner_id: string }[];
      rows.push(...page);
      if (page.length < PAGE) break;
    }
  }
  return { rows };
}

async function deleteTaskIds(supabase: Db, ids: string[]): Promise<SaveResult> {
  for (let n = 0; n < ids.length; n += IDS_PER_DELETE) {
    const r = await supabase
      .from("tasks")
      .delete()
      .in("id", ids.slice(n, n + IDS_PER_DELETE));
    if (r.error) return fail(explain(r.error));
  }
  return { ok: true };
}

/**
 * Muda título, pilar, prioridade, recompensa, responsável e se é da casa. Ao passar a iniciativa para outra pessoa ou deixar de
 * ser da casa, as tarefas ligadas às metas dela que não podem mais ligar a ela ficam na Agenda, sem a ligação.
 */
export async function updateInitiative(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkInitiativeEdit(input);
  if (!checked.ok) return fail(checked.message);
  const i = checked.value;
  const oid = ownerId(ctx.ids, i.owner);
  if (!oid) return fail(noAccount(i.owner));
  const upd = await ctx.supabase.from("initiatives").update(initiativeEditToRow(i, oid)).eq("id", i.id).select("id");
  if (upd.error) return fail(explain(upd.error));
  if ((upd.data ?? []).length === 0) return fail("A iniciativa não existe mais ou você não pode alterá-la.");
  const goals = await goalIdsIn(ctx.supabase, { initiative: i.id });
  if ("error" in goals) return fail(goals.error);
  if (goals.ids.length === 0) return { ok: true };
  const linked = await linkedTasks(ctx.supabase, goals.ids);
  if ("error" in linked) return fail(linked.error);
  const lost = linked.rows.filter((t) => !(i.shared || t.owner_id === oid)).map((t) => t.id);
  for (let n = 0; n < lost.length; n += IDS_PER_DELETE) {
    const r = await ctx.supabase
      .from("tasks")
      .update({ link_epic_task_id: null })
      .in("id", lost.slice(n, n + IDS_PER_DELETE));
    if (r.error) return fail(explain(r.error));
  }
  return { ok: true };
}

/** Muda nome, prazo, esforço e recompensa de um épico. As metas dele não são tocadas. */
export async function updateEpic(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkEpicEdit(input);
  if (!checked.ok) return fail(checked.message);
  const { data, error } = await ctx.supabase.from("epics").update(epicEditToRow(checked.value)).eq("id", checked.value.id).select("id");
  if (error) return fail(explain(error));
  return (data ?? []).length === 0 ? fail("O épico não existe mais ou você não pode alterá-lo.") : { ok: true };
}

/** Muda nome, unidade, alvo e mês de uma meta. O andamento e as tarefas ligadas ficam como estão. */
export async function updateGoal(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkGoalEdit(input);
  if (!checked.ok) return fail(checked.message);
  const { data, error } = await ctx.supabase
    .from("epic_tasks")
    .update(goalEditToRow(checked.value))
    .eq("id", checked.value.id)
    .select("id");
  if (error) return fail(explain(error));
  return (data ?? []).length === 0 ? fail("A meta não existe mais ou você não pode alterá-la.") : { ok: true };
}

/**
 * Exclui a iniciativa com os épicos e as metas dela. As tarefas ligadas ou ficam na Agenda, sem a ligação (o banco solta
 * sozinho), ou são excluídas junto (`keepTasks: false`). Já excluída em outro aparelho não é erro; sem permissão é.
 */
export async function deleteInitiative(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkRemoval(input);
  if (!checked.ok) return fail(checked.message);
  const { id, keepTasks } = checked.value;
  let doomed: string[] = [];
  if (!keepTasks) {
    const goals = await goalIdsIn(ctx.supabase, { initiative: id });
    if ("error" in goals) return fail(goals.error);
    const linked = await linkedTasks(ctx.supabase, goals.ids);
    if ("error" in linked) return fail(linked.error);
    doomed = linked.rows.map((t) => t.id);
  }
  const del = await ctx.supabase.from("initiatives").delete().eq("id", id).select("id");
  if (del.error) return fail(explain(del.error));
  if ((del.data ?? []).length === 0) {
    const still = await ctx.supabase.from("initiatives").select("id").eq("id", id).maybeSingle();
    if (still.data) return fail("Você não tem permissão para fazer essa alteração.");
  }
  return deleteTaskIds(ctx.supabase, doomed);
}

/** Exclui o épico com as metas dele; as tarefas ligadas ficam ou saem, como em `deleteInitiative`. */
export async function deleteEpic(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkRemoval(input);
  if (!checked.ok) return fail(checked.message);
  const { id, keepTasks } = checked.value;
  let doomed: string[] = [];
  if (!keepTasks) {
    const goals = await goalIdsIn(ctx.supabase, { epic: id });
    if ("error" in goals) return fail(goals.error);
    const linked = await linkedTasks(ctx.supabase, goals.ids);
    if ("error" in linked) return fail(linked.error);
    doomed = linked.rows.map((t) => t.id);
  }
  const del = await ctx.supabase.from("epics").delete().eq("id", id).select("id");
  if (del.error) return fail(explain(del.error));
  if ((del.data ?? []).length === 0) {
    const still = await ctx.supabase.from("epics").select("id").eq("id", id).maybeSingle();
    if (still.data) return fail("Você não tem permissão para fazer essa alteração.");
  }
  return deleteTaskIds(ctx.supabase, doomed);
}

/** Exclui a meta; as tarefas ligadas ficam ou saem, como em `deleteInitiative`. */
export async function deleteGoal(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkRemoval(input);
  if (!checked.ok) return fail(checked.message);
  const { id, keepTasks } = checked.value;
  let doomed: string[] = [];
  if (!keepTasks) {
    const linked = await linkedTasks(ctx.supabase, [id]);
    if ("error" in linked) return fail(linked.error);
    doomed = linked.rows.map((t) => t.id);
  }
  const del = await ctx.supabase.from("epic_tasks").delete().eq("id", id).select("id");
  if (del.error) return fail(explain(del.error));
  if ((del.data ?? []).length === 0) {
    const still = await ctx.supabase.from("epic_tasks").select("id").eq("id", id).maybeSingle();
    if (still.data) return fail("Você não tem permissão para fazer essa alteração.");
  }
  return deleteTaskIds(ctx.supabase, doomed);
}
