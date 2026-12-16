"use server";

// Gravações de Patrimônio: os bens da casa (imóvel, veículo, outros). Confere a sessão, recusa a prévia "Ver como", valida o que
// veio do navegador (lib/invest-input.ts) e grava com a identidade de quem está logado: o banco confere se a pessoa pode editar a
// tela (RLS). O valor do bem é calculado na tela (valor de compra e taxa ao ano), nunca guardado.

import { checkBem, checkId, checkRestoreBem } from "@/lib/invest-input";
import { actionContext, explain, fail, type SaveResult } from "@/lib/supabase/action-context";
import { bemToRow } from "@/lib/supabase/mappers";

export type { SaveResult };

/** Cria ou atualiza um bem. */
export async function saveBem(input: unknown): Promise<SaveResult> {
  const r = checkBem(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await actionContext();
  if (ctx.error !== undefined) return fail(ctx.error);
  if (r.value.owner !== "Casa" && !ctx.ids[r.value.owner]) return fail("Esse responsável ainda não tem conta no sistema.");
  const { error } = await ctx.supabase.from("bens").upsert(bemToRow(r.value, ctx.ids), { onConflict: "id" });
  return error ? fail(explain(error)) : { ok: true };
}

/**
 * Exclui um bem. Em Finanças, os lançamentos e financiamentos ligados a ele continuam lá e só perdem a ligação ao bem.
 * Já excluído em outro aparelho não é erro; sem permissão é.
 */
export async function removeBem(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await actionContext();
  if (ctx.error !== undefined) return fail(ctx.error);
  const del = await ctx.supabase.from("bens").delete().eq("id", ok.value).select("id");
  if (del.error) return fail(explain(del.error));
  if (!del.data || del.data.length === 0) {
    const still = await ctx.supabase.from("bens").select("id").eq("id", ok.value).maybeSingle();
    return still.data ? fail("Você não tem permissão para fazer essa alteração.") : { ok: true };
  }
  // O vínculo com o bem é um texto, não uma chave do banco: sem isto os lançamentos ficariam apontando para um bem que não existe.
  // Só quem edita Finanças consegue soltá-los; para os outros isto não muda nada.
  await ctx.supabase.from("titulos").update({ asset: null }).eq("asset", ok.value);
  await ctx.supabase.from("financiamentos").update({ asset: null }).eq("asset", ok.value);
  return { ok: true };
}

/** Desfaz a exclusão de um bem: o bem volta e os lançamentos e financiamentos de Finanças que estavam ligados a ele são religados. */
export async function restoreBem(input: unknown): Promise<SaveResult> {
  const r = checkRestoreBem(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await actionContext();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { bem, titulos, financiamentos } = r.value;
  if (bem.owner !== "Casa" && !ctx.ids[bem.owner]) return fail("Esse responsável ainda não tem conta no sistema.");
  const back = await ctx.supabase.from("bens").upsert(bemToRow(bem, ctx.ids), { onConflict: "id" });
  if (back.error) return fail(explain(back.error));
  if (titulos.length > 0) await ctx.supabase.from("titulos").update({ asset: bem.id }).in("id", titulos).is("asset", null);
  if (financiamentos.length > 0)
    await ctx.supabase.from("financiamentos").update({ asset: bem.id }).in("id", financiamentos).is("asset", null);
  return { ok: true };
}
