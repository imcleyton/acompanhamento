"use server";

// Gravações de Revisões: a revisão escrita e o fechamento do mês. Cada ação confere a sessão, recusa a prévia "Ver como",
// valida o que veio do navegador (lib/reviews-input.ts) e grava com a identidade de quem está logado. Revisão e fechamento são
// pessoais: o banco só deixa cada pessoa ler e mudar os seus (RLS), então não há "dono" a escolher.

import { checkClosing, checkId, checkMonth, checkReview } from "@/lib/reviews-input";
import { actionContext as context, explain, fail, type SaveResult } from "@/lib/supabase/action-context";
import { closingToRow, reviewToRow } from "@/lib/supabase/mappers";

export type { SaveResult };

/** Salva a revisão. Se já há uma do mesmo tipo e período, ela é substituída (a mesma regra da tela). */
export async function saveReview(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkReview(input);
  if (!checked.ok) return fail(checked.message);
  const { error } = await ctx.supabase.from("reviews").upsert(reviewToRow(checked.value), { onConflict: "author_id,kind,key" });
  return error ? fail(explain(error)) : { ok: true };
}

export async function deleteReview(id: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkId(id);
  if (!checked.ok) return fail(checked.message);
  const { error } = await ctx.supabase.from("reviews").delete().eq("id", checked.value);
  return error ? fail(explain(error)) : { ok: true };
}

/** Guarda o fechamento de um mês. Fechar de novo o mesmo mês substitui o valor guardado. */
export async function saveClosing(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkClosing(input);
  if (!checked.ok) return fail(checked.message);
  const { error } = await ctx.supabase.from("month_closings").upsert(closingToRow(checked.value), { onConflict: "owner_id,month" });
  return error ? fail(explain(error)) : { ok: true };
}

/** Reabre um mês: apaga o valor guardado. A revisão escrita fica. */
export async function deleteClosing(month: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const checked = checkMonth(month);
  if (!checked.ok) return fail(checked.message);
  const { error } = await ctx.supabase.from("month_closings").delete().eq("month", checked.value);
  return error ? fail(explain(error)) : { ok: true };
}
