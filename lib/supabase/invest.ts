// Carteira de investimentos e bens da casa lidos do banco, no servidor. Quem tem acesso à tela vê tudo da casa, e é o banco que
// decide (RLS): os ativos e os movimentos também chegam a quem só tem Patrimônio (o patrimônio soma a carteira). Só roda com o
// Supabase ligado.

import { cache } from "react";
import type { Ativo, Movimento } from "../invest";
import type { Bem } from "../wealth";
import { peopleById } from "./finance";
import { ativoFromRow, bemFromRow, movimentoFromRow, type AtivoRow, type BemRow, type MovimentoRow } from "./mappers";
import { createClient } from "./server";

/**
 * Ativos, movimentos lançados (os aportes de Finanças são somados na tela) e a lista de acompanhamento do Radar. Se o banco não
 * responder, falha de verdade: uma carteira vazia faria o Patrimônio e o Painel mostrarem zero de investimento.
 */
export const readInvest = cache(async (): Promise<{ ativos: Ativo[]; movimentos: Movimento[]; watchlist: string[] }> => {
  const byId = await peopleById();
  const supabase = await createClient();
  const [ativos, movs, watch] = await Promise.all([
    supabase
      .from("ativos")
      .select("id, owner_id, ticker, name, cls, price, price_date, history, purpose, sell_by, price_source")
      .order("created_at", { ascending: true }),
    supabase
      .from("movimentos")
      .select("id, ativo_id, date, type, qty, unit, fees, amount, kind, origin")
      .order("date", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("watchlist").select("ticker").order("ticker", { ascending: true }),
  ]);
  const failed = [ativos, movs].find((r) => r.error);
  if (failed?.error) throw new Error(`Não consegui ler os Investimentos: ${failed.error.message}`);
  // O Radar é só de quem vê Investimentos: para as outras pessoas o banco devolve a lista vazia, e isso não é erro.
  return {
    ativos: ((ativos.data ?? []) as AtivoRow[]).map((r) => ativoFromRow(r, byId)),
    movimentos: ((movs.data ?? []) as MovimentoRow[]).map(movimentoFromRow),
    watchlist: watch.error ? [] : ((watch.data ?? []) as { ticker: string }[]).map((r) => r.ticker),
  };
});

/** Os bens da casa. Só quem tem Patrimônio recebe linhas; para as outras pessoas o banco devolve a lista vazia. */
export const readBens = cache(async (): Promise<Bem[]> => {
  const byId = await peopleById();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bens")
    .select("id, owner_id, name, type, acquired, cost, rate")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Não consegui ler os bens: ${error.message}`);
  return ((data ?? []) as BemRow[]).map((r) => bemFromRow(r, byId));
});
