"use server";

// Gravações de Finanças: lançamentos (títulos), cartões, financiamentos e os pagamentos. Cada ação confere a sessão, recusa a
// prévia "Ver como", valida o que veio do navegador (lib/finance-input.ts) e grava com a identidade de quem está logado: o banco
// confere se a pessoa pode editar a tela (RLS). O financeiro é da casa, então as duas pessoas gravam em nome próprio; o
// responsável de cada lançamento ("Casa", Cleyton ou Camila) é um dado do lançamento, não de quem o digitou.

import { checkCard, checkFaturaMark, checkFinanciamento, checkId, checkIds, checkPaidMark, checkTitulos } from "@/lib/finance-input";
import { actionContext, explain, fail, type Db, type SaveResult } from "@/lib/supabase/action-context";
import { cardToRow, financiamentoToRow, tituloToRow } from "@/lib/supabase/mappers";
import type { Owner } from "@/lib/finance";
import type { Person } from "@/lib/mock";

export type { SaveResult };

type Err = { message?: string; code?: string } | null;
const done = (error: Err): SaveResult => (error ? fail(explain(error)) : { ok: true });

type Context = { error: string } | { error?: undefined; supabase: Db; ids: Record<Person, string | null> };
async function context(): Promise<Context> {
  const ctx = await actionContext();
  if (ctx.error !== undefined) return { error: ctx.error };
  return { supabase: ctx.supabase, ids: ctx.ids };
}

/** Um responsável que ainda não tem conta não pode receber lançamentos: o banco só guarda quem existe. */
const missingOwner = (owners: Owner[], ids: Record<Person, string | null>) =>
  owners.some((o) => o !== "Casa" && !ids[o]) ? fail("Esse responsável ainda não tem conta no sistema.") : null;

/** Cria ou atualiza lançamentos e apaga outros, de uma vez só (uma edição pode mexer em mais de um). */
export async function saveTitulos(input: unknown): Promise<SaveResult> {
  const body = typeof input === "object" && input !== null ? (input as { upsert?: unknown; remove?: unknown }) : {};
  const upsert = checkTitulos(body.upsert ?? []);
  if (upsert.ok === false) return fail(upsert.message);
  const remove = checkIds(body.remove ?? []);
  if (remove.ok === false) return fail(remove.message);
  if (upsert.value.length === 0 && remove.value.length === 0) return { ok: true };
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const blocked = missingOwner(
    upsert.value.flatMap((t) => [
      t.owner,
      ...Object.values(t.exceptions ?? {}).flatMap((e) => (e.owner ? [e.owner] : [])),
      ...Object.values(t.steps ?? {}).map((s) => s.owner),
    ]),
    ctx.ids,
  );
  if (blocked) return blocked;
  if (upsert.value.length) {
    const { error } = await ctx.supabase.from("titulos").upsert(
      upsert.value.map((t) => tituloToRow(t, ctx.ids)),
      { onConflict: "id" },
    );
    if (error) return fail(explain(error));
  }
  if (remove.value.length) {
    const { error } = await ctx.supabase.from("titulos").delete().in("id", remove.value);
    if (error) return fail(explain(error));
  }
  return { ok: true };
}

export async function saveCard(input: unknown): Promise<SaveResult> {
  const card = checkCard(input);
  if (card.ok === false) return fail(card.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const blocked = missingOwner([card.value.owner], ctx.ids);
  if (blocked) return blocked;
  const { error } = await ctx.supabase.from("cards").upsert(cardToRow(card.value, ctx.ids), { onConflict: "id" });
  return done(error);
}

export async function deleteCard(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { error } = await ctx.supabase.from("cards").delete().eq("id", ok.value);
  if (error?.code === "23503") return fail("Este cartão tem lançamentos. Exclua ou mude os lançamentos antes de apagar o cartão.");
  return done(error);
}

export async function saveFinanciamento(input: unknown): Promise<SaveResult> {
  const loan = checkFinanciamento(input);
  if (loan.ok === false) return fail(loan.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const blocked = missingOwner([loan.value.owner], ctx.ids);
  if (blocked) return blocked;
  const { error } = await ctx.supabase.from("financiamentos").upsert(financiamentoToRow(loan.value, ctx.ids), { onConflict: "id" });
  return done(error);
}

export async function deleteFinanciamento(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { error } = await ctx.supabase.from("financiamentos").delete().eq("id", ok.value);
  return done(error);
}

/**
 * Marca ou desmarca o pagamento de uma parcela. Lê o que está no banco e muda só aquela parcela, para duas pessoas marcando
 * parcelas diferentes do mesmo lançamento ao mesmo tempo não apagarem a marcação uma da outra.
 */
export async function markPaid(input: unknown): Promise<SaveResult> {
  const mark = checkPaidMark(input);
  if (mark.ok === false) return fail(mark.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { target, id, n, date } = mark.value;
  const table = target === "titulo" ? "titulos" : "financiamentos";
  const { data, error } = await ctx.supabase.from(table).select("paid, count").eq("id", id).maybeSingle();
  if (error) return fail(explain(error));
  if (!data) return fail("Este lançamento não existe mais. Recarregue a página.");
  if (target === "financiamento" && n > (data.count as number)) return fail("Essa parcela não existe.");
  const paid: Record<string, string> = { ...((data.paid as Record<string, string> | null) ?? {}) };
  if (date === null) delete paid[String(n)];
  else paid[String(n)] = date;
  const upd = await ctx.supabase.from(table).update({ paid }).eq("id", id).select("id");
  if (upd.error) return fail(explain(upd.error));
  if (!upd.data || upd.data.length === 0) return fail("Você não tem permissão para fazer essa alteração.");
  return { ok: true };
}

/** Marca ou desmarca o pagamento da fatura de um cartão num mês. */
export async function markFatura(input: unknown): Promise<SaveResult> {
  const mark = checkFaturaMark(input);
  if (mark.ok === false) return fail(mark.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { cardId, month, date } = mark.value;
  if (date === null) {
    const { error } = await ctx.supabase.from("faturas_pagas").delete().eq("card_id", cardId).eq("month", month);
    return done(error);
  }
  const { error } = await ctx.supabase
    .from("faturas_pagas")
    .upsert({ card_id: cardId, month, paid_on: date }, { onConflict: "card_id,month" });
  return done(error);
}
