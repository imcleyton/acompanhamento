"use server";

// Gravações de Patrimônio: os bens da casa (imóvel, veículo, outros). Confere a sessão, recusa a prévia "Ver como", valida o que
// veio do navegador (lib/invest-input.ts) e grava com a identidade de quem está logado: o banco confere se a pessoa pode editar a
// tela (RLS). O valor do bem é calculado na tela (valor de compra e taxa ao ano), nunca guardado.

import { checkBem } from "@/lib/invest-input";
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
