// Contas, cartões e financiamentos da casa lidos do banco, no servidor. O financeiro é da casa: quem tem acesso à tela vê tudo,
// e é o banco que decide (RLS). Só roda com o Supabase ligado.

import { cache } from "react";
import { houseKeeper } from "../access";
import type { FinanceData } from "../finance";
import type { Person } from "../mock";
import type { Saque } from "../trading";
import { getHouse } from "./house";
import {
  cardFromRow,
  faturasPagasFromRows,
  financiamentoFromRow,
  saqueFromRow,
  tituloFromRow,
  type CardRow,
  type FaturaPagaRow,
  type FinanciamentoRow,
  type TituloRow,
  type TradingSaqueRow,
} from "./mappers";
import { createClient } from "./server";

/** Quem é quem pelo id do perfil, para trocar o responsável vazio ou numérico pelo nome. */
export async function peopleById(): Promise<Record<string, Person>> {
  const house = await getHouse();
  const out: Record<string, Person> = {};
  for (const [person, id] of Object.entries(house.ids) as [Person, string | null][]) if (id) out[id] = person;
  return out;
}

/**
 * Lê tudo de uma vez. Se o banco não responder, falha de verdade: mostrar a tela vazia faria a pessoa achar que perdeu as contas
 * (e o Painel, o Patrimônio e as Revisões somariam zero de dinheiro).
 */
export const readFinance = cache(async (): Promise<FinanceData> => {
  const byId = await peopleById();
  const supabase = await createClient();
  const [cards, titulos, loans, faturas] = await Promise.all([
    supabase.from("cards").select("id, name, owner_id, closing_day, due_day").order("created_at", { ascending: true }),
    supabase
      .from("titulos")
      .select(
        "id, owner_id, kind, description, category, mode, cents, count, from_n, start_date, until_date, card_id, fatura_month, paid, asset, ativo_id, saque_id, exceptions, steps",
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("financiamentos")
      .select("id, owner_id, description, asset, principal, rate, count, first_date, paid")
      .order("created_at", { ascending: true }),
    supabase.from("faturas_pagas").select("card_id, month, paid_on"),
  ]);
  const failed = [cards, titulos, loans, faturas].find((r) => r.error);
  if (failed?.error) throw new Error(`Não consegui ler as Finanças: ${failed.error.message}`);
  return {
    cards: ((cards.data ?? []) as CardRow[]).map((r) => cardFromRow(r, byId)),
    titulos: ((titulos.data ?? []) as TituloRow[]).map((r) => tituloFromRow(r, byId)),
    financiamentos: ((loans.data ?? []) as FinanciamentoRow[]).map((r) => financiamentoFromRow(r, byId)),
    faturasPagas: faturasPagasFromRows((faturas.data ?? []) as FaturaPagaRow[]),
  };
});

/**
 * Os saques do Trading que ainda não viraram lançamento em Finanças. Quem não tem acesso ao Trading não recebe nenhuma linha
 * (o banco filtra), e a lista chega vazia: a Camila nunca vê o Trading por aqui. Erro de leitura aqui só esconde o atalho.
 */
export async function readSaquesLivres(launched: Set<string>): Promise<Saque[]> {
  const house = await getHouse();
  const owner = house.ids[houseKeeper];
  if (!owner) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trading_saques")
    .select("id, date, valor, usd_brl, mercado")
    .eq("owner_id", owner)
    .order("date", { ascending: false });
  if (error || !data) return [];
  return (data as TradingSaqueRow[]).map(saqueFromRow).filter((s) => !launched.has(s.id));
}
