"use server";

// Gravações do Trading: lançamentos, custos da mesa, saques, anotações do dia, ajustes da mesa e o dólar de cada mês. Cada ação
// confere a sessão, recusa a prévia "Ver como", valida o que veio do navegador (lib/trading-input.ts) e grava com a identidade
// de quem está logado. O Trading é do Cleyton: tudo é gravado em nome dele (owner_id), mesmo quando a Camila edita porque ele
// abriu a tela para ela; o banco confere se ela pode (RLS).

import { houseKeeper } from "@/lib/access";
import {
  checkCusto,
  checkDate,
  checkId,
  checkLanc,
  checkMesa,
  checkMonth,
  checkNote,
  checkRate,
  checkSaque,
  noteIsEmpty,
} from "@/lib/trading-input";
import { actionContext, explain, fail, type Db, type SaveResult } from "@/lib/supabase/action-context";
import { custoToRow, lancToRow, mesaToRow, noteToRow, saqueToRow } from "@/lib/supabase/mappers";

export type { SaveResult };

type Context = { error: string } | { error?: undefined; supabase: Db; owner: string };

async function context(): Promise<Context> {
  const ctx = await actionContext();
  if (ctx.error !== undefined) return { error: ctx.error };
  const owner = ctx.ids[houseKeeper];
  if (!owner) return { error: "Não achei o dono do Trading. Recarregue a página." };
  return { supabase: ctx.supabase, owner };
}

type Err = { message?: string; code?: string } | null;
const done = (error: Err): SaveResult => (error ? fail(explain(error)) : { ok: true });

export async function saveLanc(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkLanc(input);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_lancs").upsert({ ...lancToRow(c.value), owner_id: ctx.owner }, { onConflict: "id" });
  return done(error);
}

export async function deleteLanc(id: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkId(id);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_lancs").delete().eq("id", c.value).eq("owner_id", ctx.owner);
  return done(error);
}

export async function saveCusto(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkCusto(input);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_custos").upsert({ ...custoToRow(c.value), owner_id: ctx.owner }, { onConflict: "id" });
  return done(error);
}

export async function deleteCusto(id: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkId(id);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_custos").delete().eq("id", c.value).eq("owner_id", ctx.owner);
  return done(error);
}

export async function saveSaque(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkSaque(input);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_saques").upsert({ ...saqueToRow(c.value), owner_id: ctx.owner }, { onConflict: "id" });
  return done(error);
}

export async function deleteSaque(id: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkId(id);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_saques").delete().eq("id", c.value).eq("owner_id", ctx.owner);
  return done(error);
}

/** Anotações do dia. Tudo em branco apaga a linha: não se guarda anotação vazia. */
export async function saveNote(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkNote(input);
  if (c.ok === false) return fail(c.message);
  if (noteIsEmpty(c.value)) {
    const { error } = await ctx.supabase.from("trading_day_notes").delete().eq("date", c.value.date).eq("owner_id", ctx.owner);
    return done(error);
  }
  const { error } = await ctx.supabase
    .from("trading_day_notes")
    .upsert({ ...noteToRow(c.value), owner_id: ctx.owner }, { onConflict: "owner_id,date" });
  return done(error);
}

export async function deleteNote(date: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkDate(date);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_day_notes").delete().eq("date", c.value).eq("owner_id", ctx.owner);
  return done(error);
}

/** Percentual da mesa e metas. */
export async function saveMesa(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkMesa(input);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase
    .from("trading_settings")
    .upsert({ ...mesaToRow(c.value), owner_id: ctx.owner }, { onConflict: "owner_id" });
  return done(error);
}

/** O dólar de um mês. */
export async function saveRate(input: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkRate(input);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase
    .from("trading_rates")
    .upsert({ month: c.value.month, rate: c.value.rate, owner_id: ctx.owner }, { onConflict: "owner_id,month" });
  return done(error);
}

export async function deleteRate(month: unknown): Promise<SaveResult> {
  const ctx = await context();
  if (ctx.error !== undefined) return fail(ctx.error);
  const c = checkMonth(month);
  if (c.ok === false) return fail(c.message);
  const { error } = await ctx.supabase.from("trading_rates").delete().eq("month", c.value).eq("owner_id", ctx.owner);
  return done(error);
}
