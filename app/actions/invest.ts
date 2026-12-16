"use server";

// Gravações de Investimentos: lançamentos (compra, venda, provento), ativos, preços, a importação de arquivo, a meta de aporte e o
// Radar. Cada ação confere a sessão, recusa a prévia "Ver como", valida o que veio do navegador (lib/invest-input.ts) e grava com a
// identidade de quem está logado: o banco confere se a pessoa pode editar a tela (RLS). A carteira é da casa, então as duas pessoas
// gravam em nome próprio; o titular de cada ativo ("Casa", Cleyton ou Camila) é um dado do ativo, não de quem o digitou.

import {
  checkAtivoEdit,
  checkGoal,
  checkId,
  checkImportInput,
  checkMove,
  checkPrice,
  checkPriceState,
  checkRestoreAtivo,
  checkUndoImport,
  checkWatch,
} from "@/lib/invest-input";
import { priceUpdate } from "@/lib/invest";
import { actionContext, explain, fail, type Db, type SaveResult } from "@/lib/supabase/action-context";
import { ativoEditToRow, ativoToRow, movimentoToRow } from "@/lib/supabase/mappers";
import { getSessionUser } from "@/lib/supabase/session";
import { INV_LIMITS } from "@/lib/invest-input";
import type { Owner } from "@/lib/finance";
import type { Person } from "@/lib/mock";

export type { SaveResult };

type Err = { message?: string; code?: string } | null;
const done = (error: Err): SaveResult => (error ? fail(explain(error)) : { ok: true });
const DENIED = "Você não tem permissão para fazer essa alteração.";

type Context = { error: string } | { error?: undefined; supabase: Db; ids: Record<Person, string | null> };
async function context(): Promise<Context> {
  const ctx = await actionContext();
  if (ctx.error !== undefined) return { error: ctx.error };
  return { supabase: ctx.supabase, ids: ctx.ids };
}

/** Um titular que ainda não tem conta não pode receber ativos: o banco só guarda quem existe. */
const missingOwner = (owners: Owner[], ids: Record<Person, string | null>) =>
  owners.some((o) => o !== "Casa" && !ids[o]) ? fail("Esse titular ainda não tem conta no sistema.") : null;

const DUPLICATE = "Já existe um ativo com esse código na carteira. Recarregue a página.";

/** Um lançamento e, quando o ativo é novo, o ativo que nasce com ele. Se o lançamento falha, o ativo novo é desfeito. */
export async function saveMove(input: unknown): Promise<SaveResult> {
  const r = checkMove(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { movimento, novo } = r.value;
  if (novo) {
    const blocked = missingOwner([novo.owner], ctx.ids);
    if (blocked) return blocked;
    const created = await ctx.supabase.from("ativos").upsert(ativoToRow(novo, ctx.ids), { onConflict: "id" });
    if (created.error) return fail(created.error.code === "23505" ? DUPLICATE : explain(created.error));
  }
  const { error } = await ctx.supabase.from("movimentos").upsert(movimentoToRow(movimento), { onConflict: "id" });
  if (error) {
    if (novo) await ctx.supabase.from("ativos").delete().eq("id", novo.id);
    return fail(explain(error));
  }
  return { ok: true };
}

/** Apaga um lançamento. Já apagado em outro aparelho não é erro; sem permissão é. */
export async function deleteMove(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const del = await ctx.supabase.from("movimentos").delete().eq("id", ok.value).select("id");
  if (del.error) return fail(explain(del.error));
  if (del.data && del.data.length > 0) return { ok: true };
  const still = await ctx.supabase.from("movimentos").select("id").eq("id", ok.value).maybeSingle();
  return still.data ? fail(DENIED) : { ok: true };
}

/**
 * Preço novo de um ativo. Lê o histórico que está no banco e acrescenta só este ponto, para dois aparelhos atualizando preços ao
 * mesmo tempo não apagarem os pontos um do outro.
 */
export async function savePrice(input: unknown): Promise<SaveResult> {
  const r = checkPrice(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  return applyPrice(ctx.supabase, r.value.ativoId, r.value.cents, r.value.date, "manual");
}

async function applyPrice(supabase: Db, id: string, cents: number, date: string, source: "manual" | "importado"): Promise<SaveResult> {
  const cur = await supabase.from("ativos").select("price, price_date, history").eq("id", id).maybeSingle();
  if (cur.error) return fail(explain(cur.error));
  if (!cur.data) return fail("Este ativo não existe mais. Recarregue a página.");
  const history = Array.isArray(cur.data.history) ? (cur.data.history as { date: string; cents: number }[]) : [];
  const u = priceUpdate({ price: Number(cur.data.price), priceDate: cur.data.price_date as string, history }, cents, date);
  if (u.history.length > INV_LIMITS.history) return fail("O histórico de preços deste ativo está cheio.");
  const patch = u.current ? { history: u.history, price: u.price, price_date: u.priceDate, price_source: source } : { history: u.history };
  const upd = await supabase.from("ativos").update(patch).eq("id", id).select("id");
  if (upd.error) return fail(explain(upd.error));
  if (!upd.data || upd.data.length === 0) return fail(DENIED);
  return { ok: true };
}

/** Devolve o preço de um ativo ao que era (o "Desfazer" de uma mudança de preço). */
export async function restorePrice(input: unknown): Promise<SaveResult> {
  const r = checkPriceState(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  return putPrice(ctx.supabase, r.value);
}

async function putPrice(supabase: Db, s: { ativoId: string; price: number; priceDate: string; history: unknown; priceSource: string }) {
  const upd = await supabase
    .from("ativos")
    .update({ price: s.price, price_date: s.priceDate, history: s.history, price_source: s.priceSource })
    .eq("id", s.ativoId)
    .select("id");
  if (upd.error) return fail(explain(upd.error));
  if (!upd.data || upd.data.length === 0) return fail(DENIED);
  return { ok: true } as const;
}

/** Apaga um ativo que acabou de ser criado e se desfez (os lançamentos dele caem junto). */
export async function deleteAtivo(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { error } = await ctx.supabase.from("ativos").delete().eq("id", ok.value);
  return done(error);
}

/**
 * Exclui um ativo da carteira. Os lançamentos dele caem junto; em Finanças, os aportes ligados a ele continuam lá e só perdem a
 * ligação (o banco zera o vínculo). Já excluído em outro aparelho não é erro; sem permissão é.
 */
export async function removeAtivo(id: unknown): Promise<SaveResult> {
  const ok = checkId(id);
  if (ok.ok === false) return fail(ok.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const del = await ctx.supabase.from("ativos").delete().eq("id", ok.value).select("id");
  if (del.error) return fail(explain(del.error));
  if (del.data && del.data.length > 0) return { ok: true };
  const still = await ctx.supabase.from("ativos").select("id").eq("id", ok.value).maybeSingle();
  return still.data ? fail(DENIED) : { ok: true };
}

/**
 * Desfaz a exclusão de um ativo: o ativo (com o histórico de preços), os lançamentos dele e, em Finanças, a ligação dos aportes
 * que apontavam para ele. Se os lançamentos não gravam, o ativo que acabou de voltar é tirado de novo.
 */
export async function restoreAtivo(input: unknown): Promise<SaveResult> {
  const r = checkRestoreAtivo(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { ativo, movimentos, titulos } = r.value;
  const blocked = missingOwner([ativo.owner], ctx.ids);
  if (blocked) return blocked;
  const back = await ctx.supabase.from("ativos").upsert(ativoToRow(ativo, ctx.ids), { onConflict: "id" });
  if (back.error)
    return fail(back.error.code === "23505" ? "Já existe outro ativo com esse código; não deu para desfazer." : explain(back.error));
  if (movimentos.length > 0) {
    const moves = await ctx.supabase.from("movimentos").upsert(movimentos.map(movimentoToRow), { onConflict: "id" });
    if (moves.error) {
      await ctx.supabase.from("ativos").delete().eq("id", ativo.id);
      return fail(explain(moves.error));
    }
  }
  if (titulos.length > 0) {
    // Só quem edita Finanças religa os aportes; para os outros isto não muda nada e o ativo volta mesmo assim.
    await ctx.supabase.from("titulos").update({ ativo_id: ativo.id }).in("id", titulos).is("ativo_id", null);
  }
  return { ok: true };
}

/** Nome, tipo, para que serve, titular e previsão de venda. Preço e histórico não são tocados. */
export async function saveAtivo(input: unknown): Promise<SaveResult> {
  const r = checkAtivoEdit(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const blocked = missingOwner([r.value.owner], ctx.ids);
  if (blocked) return blocked;
  const upd = await ctx.supabase.from("ativos").update(ativoEditToRow(r.value, ctx.ids)).eq("id", r.value.id).select("id");
  if (upd.error) return fail(upd.error.code === "23505" ? DUPLICATE : explain(upd.error));
  if (!upd.data || upd.data.length === 0) return fail(DENIED);
  return { ok: true };
}

/**
 * O arquivo da corretora: ativos novos, lançamentos e preços novos. São três gravações seguidas; se uma falha, o que as anteriores
 * criaram é desfeito (os ativos novos, com os lançamentos que caíram em cascata, e os preços como estavam).
 */
export async function saveImport(input: unknown): Promise<SaveResult> {
  const r = checkImportInput(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { novos, movimentos, precos } = r.value;
  const blocked = missingOwner(
    novos.map((a) => a.owner),
    ctx.ids,
  );
  if (blocked) return blocked;

  const undoNovos = async () => {
    if (novos.length) {
      await ctx.supabase
        .from("ativos")
        .delete()
        .in(
          "id",
          novos.map((a) => a.id),
        );
    }
  };
  if (novos.length) {
    const { error } = await ctx.supabase.from("ativos").upsert(
      novos.map((a) => ativoToRow(a, ctx.ids)),
      { onConflict: "id" },
    );
    if (error) return fail(error.code === "23505" ? DUPLICATE : explain(error));
  }

  // Os preços: guarda como estavam para poder voltar atrás.
  const before: { id: string; price: number; price_date: string; history: unknown; price_source: string }[] = [];
  if (precos.length) {
    const cur = await ctx.supabase
      .from("ativos")
      .select("id, price, price_date, history, price_source")
      .in(
        "id",
        precos.map((p) => p.ativoId),
      );
    if (cur.error) {
      await undoNovos();
      return fail(explain(cur.error));
    }
    before.push(...((cur.data ?? []) as typeof before));
  }
  const undoPrecos = async () => {
    for (const b of before) {
      await ctx.supabase
        .from("ativos")
        .update({ price: b.price, price_date: b.price_date, history: b.history, price_source: b.price_source })
        .eq("id", b.id);
    }
  };
  for (const p of precos) {
    const res = await applyPrice(ctx.supabase, p.ativoId, p.cents, p.date, "importado");
    if (!res.ok) {
      await undoPrecos();
      await undoNovos();
      return res;
    }
  }

  if (movimentos.length) {
    const { error } = await ctx.supabase.from("movimentos").upsert(movimentos.map(movimentoToRow), { onConflict: "id" });
    if (error) {
      await undoPrecos();
      await undoNovos();
      return fail(explain(error));
    }
  }
  return { ok: true };
}

/** Desfaz uma importação: apaga os lançamentos e os ativos que ela criou e devolve os preços ao que eram. */
export async function undoImport(input: unknown): Promise<SaveResult> {
  const r = checkUndoImport(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const { movimentos, novos, precos } = r.value;
  if (movimentos.length) {
    const { error } = await ctx.supabase.from("movimentos").delete().in("id", movimentos);
    if (error) return fail(explain(error));
  }
  if (novos.length) {
    const { error } = await ctx.supabase.from("ativos").delete().in("id", novos);
    if (error) return fail(explain(error));
  }
  for (const p of precos) {
    const res = await putPrice(ctx.supabase, p);
    if (!res.ok) return res;
  }
  return { ok: true };
}

/** A meta de aporte por mês, em centavos. É uma meta da casa: só quem cuida dela muda (o banco também confere). */
export async function saveGoal(input: unknown): Promise<SaveResult> {
  const r = checkGoal(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const me = await getSessionUser();
  if (!me || !me.houseId) return fail("Sua sessão expirou. Entre de novo.");
  if (me.role !== "keeper") return fail("Só quem cuida da casa muda a meta de aporte. Peça ao Cleyton.");
  const upd = await ctx.supabase
    .from("house_settings")
    .update({ aporte_goal: r.value / 100, updated_at: new Date().toISOString() })
    .eq("house_id", me.houseId)
    .select("house_id");
  if (upd.error) return fail(explain(upd.error));
  if (!upd.data || upd.data.length === 0) return fail(DENIED);
  return { ok: true };
}

/** Liga ou desliga o acompanhamento de um papel no Radar. */
export async function setWatch(input: unknown): Promise<SaveResult> {
  const r = checkWatch(input);
  if (r.ok === false) return fail(r.message);
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  if (r.value.on) {
    const { error } = await ctx.supabase.from("watchlist").insert({ ticker: r.value.ticker });
    // Já estava acompanhando (outro aparelho): é o que se queria.
    return error && error.code !== "23505" ? fail(explain(error)) : { ok: true };
  }
  const { error } = await ctx.supabase.from("watchlist").delete().eq("ticker", r.value.ticker);
  return done(error);
}
