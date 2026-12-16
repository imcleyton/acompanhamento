"use server";

// Gravações de Iniciativas e Agenda. Cada ação confere a sessão, recusa a prévia "Ver como", valida o que veio do navegador
// (lib/agenda-input.ts) e grava com a identidade de quem está logado: quem pode gravar o quê é do banco (RLS), não desta camada.

import { cookies } from "next/headers";
import { houseKeeper, previewCookie, resolvePreview } from "@/lib/access";
import { checkCurrent, checkEpic, checkGoal, checkIds, checkInitiative, checkPosition, checkTasks } from "@/lib/agenda-input";
import { epicToRow, goalToRow, initiativeToRow, taskToRow } from "@/lib/supabase/mappers";
import { getHouse, guestPerson } from "@/lib/supabase/house";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session";
import { UUID } from "@/lib/ids";
import type { Person } from "@/lib/mock";

export type SaveResult = { ok: true } | { ok: false; message: string };
const fail = (message: string): SaveResult => ({ ok: false, message });

type Db = Awaited<ReturnType<typeof createClient>>;
type Context = { error: string } | { error?: undefined; supabase: Db; ids: Record<Person, string | null> };

async function context(): Promise<Context> {
  const me = await getSessionUser();
  if (!me || !me.houseId || !me.role) return { error: "Sua sessão expirou. Entre de novo." };
  const real = me.role === "keeper" ? houseKeeper : guestPerson;
  const jar = await cookies();
  if (resolvePreview(real, jar.get(previewCookie)?.value)) {
    return { error: 'Na prévia "Ver como" nada é gravado. Saia da prévia para editar.' };
  }
  const house = await getHouse();
  return { supabase: await createClient(), ids: house.ids };
}

function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Você não tem permissão para fazer essa alteração.";
  if (error.code === "23503") return "Algo ligado a esta alteração não existe mais. Recarregue a página.";
  if (error.code === "23514" || error.code === "22P02") return "Um dos valores não é aceito pelo banco.";
  return "O banco não respondeu. Tente de novo.";
}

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
