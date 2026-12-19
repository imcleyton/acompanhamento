"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ISODate } from "@/lib/dates";

/**
 * O "hoje" das telas de dinheiro (Finanças, Investimentos, Patrimônio e Trading). Antes de o roadmap começar, o resto do sistema
 * trata 1º de janeiro de 2027 como hoje; o dinheiro não: vale o dia de verdade. Os campos de data (o "Hoje" do calendário
 * e o dia marcado) leem daqui quando a tela é de dinheiro e do estado da Agenda nas demais.
 */
const MoneyTodayContext = createContext<ISODate | null>(null);

export function MoneyToday({ today, children }: { today: ISODate; children: ReactNode }) {
  return <MoneyTodayContext.Provider value={today}>{children}</MoneyTodayContext.Provider>;
}

/** O hoje da tela de dinheiro em que o componente está, ou `null` nas outras telas. */
export function useMoneyToday() {
  return useContext(MoneyTodayContext);
}
