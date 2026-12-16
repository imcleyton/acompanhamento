// O diário de trading lido do banco, no servidor. O Trading é do Cleyton (quem cuida da casa): a Camila só o enxerga se ele abrir a
// tela, e o banco é quem decide (RLS). Por isso toda leitura pede explicitamente as linhas do dono do Trading, e as gravações também
// as escrevem em nome dele (app/actions/trading.ts). Só roda com o Supabase ligado.

import { cache } from "react";
import { houseKeeper } from "../access";
import type { Custo, DayNote, Lanc, MesaSettings, Saque } from "../trading";
import { getHouse } from "./house";
import {
  custoFromRow,
  lancFromRow,
  mesaFromRow,
  noteFromRow,
  ratesFromRows,
  saqueFromRow,
  type TradingCustoRow,
  type TradingLancRow,
  type TradingNoteRow,
  type TradingRateRow,
  type TradingSaqueRow,
  type TradingSettingsRow,
} from "./mappers";
import { createClient } from "./server";

export type TradingData = {
  lancs: Lanc[];
  custos: Custo[];
  saques: Saque[];
  notes: DayNote[];
  /** Os ajustes salvos da mesa; sem linha, a tela usa o padrão das Configurações. */
  mesa: MesaSettings | null;
  rates: Record<string, number>;
};

export const emptyTrading: TradingData = { lancs: [], custos: [], saques: [], notes: [], mesa: null, rates: {} };

/**
 * Lê tudo de uma vez. Se o banco não responder, falha de verdade: mostrar um diário vazio faria a pessoa achar que perdeu as
 * operações (e o Painel e as Revisões somariam zero de trading).
 */
export const readTrading = cache(async (): Promise<TradingData> => {
  const house = await getHouse();
  const owner = house.ids[houseKeeper];
  if (!owner) return emptyTrading;
  const supabase = await createClient();
  const [lancs, custos, saques, notes, rates, settings] = await Promise.all([
    supabase
      .from("trading_lancs")
      .select("id, date, time, kind, ativo, setup, dir, qty, bruto, mesa, taxas, risco, plano, note, mercado")
      .eq("owner_id", owner)
      .order("date", { ascending: true }),
    supabase.from("trading_custos").select("id, date, label, cents, mercado").eq("owner_id", owner).order("date", { ascending: true }),
    supabase.from("trading_saques").select("id, date, valor, usd_brl, mercado").eq("owner_id", owner).order("date", { ascending: true }),
    supabase.from("trading_day_notes").select("date, plano, revisao, acertos, erros").eq("owner_id", owner),
    supabase.from("trading_rates").select("month, rate").eq("owner_id", owner),
    supabase.from("trading_settings").select("mesa_pct, goal_month, goal_day").eq("owner_id", owner).maybeSingle(),
  ]);
  const failed = [lancs, custos, saques, notes, rates, settings].find((r) => r.error);
  if (failed?.error) throw new Error(`Não consegui ler o Trading: ${failed.error.message}`);
  return {
    lancs: ((lancs.data ?? []) as TradingLancRow[]).map(lancFromRow),
    custos: ((custos.data ?? []) as TradingCustoRow[]).map(custoFromRow),
    saques: ((saques.data ?? []) as TradingSaqueRow[]).map(saqueFromRow),
    notes: ((notes.data ?? []) as TradingNoteRow[]).map(noteFromRow),
    mesa: settings.data ? mesaFromRow(settings.data as TradingSettingsRow) : null,
    rates: ratesFromRows((rates.data ?? []) as TradingRateRow[]),
  };
});
