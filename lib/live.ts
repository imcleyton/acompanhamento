// Modo produção (banco ligado): a data de verdade, a semana de verdade e as listas vazias.
// Sem dados e sem React. Tudo aqui é conta pura, para o servidor, as telas e os testes usarem do mesmo jeito.
// Quem não está ligado ao banco continua com os dados de exemplo de lib/mock*.ts.

import {
  addDays,
  dayNumber,
  dayShort,
  endOfWeek,
  formatLong,
  formatMonthYear,
  formatRange,
  quarterLabel,
  quarterOf,
  startOfWeek,
  type ISODate,
} from "./dates";
import type { FinanceData } from "./finance";
import type { Day, Person, Task } from "./mock";
import type { MesaSettings } from "./trading";
import type { Settings } from "./settings";

/** O fuso do casal: o dia muda à meia-noite de Brasília, e não à do servidor. */
export const TIME_ZONE = "America/Sao_Paulo";

/** O roadmap começa aqui. Antes desta data o sistema usa este dia como "hoje", para o ano, o trimestre e os meses já serem os de 2027. */
export const ROADMAP_START: ISODate = "2027-01-01";

/** Percentual da mesa que vale até a pessoa ajustar em Dados da mesa. */
export const DEFAULT_MESA_PCT = 10;

/**
 * O dia de hoje no horário de Brasília, como "2026-12-15". `override` é só para testes (variável `APP_FAKE_TODAY` no servidor);
 * um valor que não seja uma data de verdade é ignorado.
 */
export function todayInBrazil(now: Date = new Date(), override?: string): ISODate {
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) {
    const [y, m, d] = override.split("-").map(Number);
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d) return override;
  }
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parts; // en-CA já escreve "2026-12-15"
}

/** O cabeçalho do Painel: o mês e o trimestre de hoje. */
export function periodLabels(today: ISODate) {
  const { year, q } = quarterOf(today);
  return { monthLabel: formatMonthYear(today), quarterLabel: quarterLabel(year, q) };
}

/** A semana de segunda a domingo em que hoje cai, com as tarefas da pessoa. */
export function weekFor(today: ISODate, tasks: Task[], owner: Person) {
  const from = startOfWeek(today);
  const days: Day[] = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => ({
    short: dayShort(date),
    date: dayNumber(date),
    activities: tasks
      .filter((t) => t.owner === owner && t.date === date)
      .map(({ id, title, pillar, hours, done }) => ({ id, title, pillar, hours, done })),
  }));
  const todayIndex = days.findIndex((_, i) => addDays(from, i) === today);
  return {
    label: formatRange(from, endOfWeek(today)),
    todayLabel: formatLong(today).replace(/^./, (c) => c.toLowerCase()),
    todayIndex,
    days,
  };
}

export const emptyFinance = (): FinanceData => ({ cards: [], titulos: [], financiamentos: [], faturasPagas: {} });

/** Dados da mesa de quem ainda não ajustou nada: o percentual padrão e as metas de Configurações. */
export function defaultMesa(settings: Pick<Settings, "tradingMonthUsd" | "tradingDayUsd">): MesaSettings {
  return {
    mesaPct: DEFAULT_MESA_PCT,
    goalMonth: Math.round(settings.tradingMonthUsd * 100),
    goalDay: Math.round(settings.tradingDayUsd * 100),
  };
}

/** O "hoje" do sistema em produção: o dia de Brasília, mas nunca antes do começo do roadmap. */
export function systemToday(now: Date = new Date(), override?: string): ISODate {
  const day = todayInBrazil(now, override);
  return day < ROADMAP_START ? ROADMAP_START : day;
}

/**
 * O "hoje" das telas de dinheiro (Finanças, Investimentos, Patrimônio e Trading): o dia de verdade em Brasília, sem o piso de 2027.
 * O dinheiro não espera o roadmap: antes de 1º de janeiro de 2027 o mês aberto, o botão Hoje, a data de um lançamento novo
 * e o que está vencido são os de agora. O Painel, a Agenda, as Iniciativas e as Revisões seguem com `systemToday`.
 */
export function moneyToday(now: Date = new Date(), override?: string): ISODate {
  return todayInBrazil(now, override);
}

// ---------- Quais telas já gravam no banco ----------

export const screenNames = {
  painel: "Painel",
  iniciativas: "Iniciativas",
  agenda: "Agenda",
  revisoes: "Revisões",
  trading: "Trading",
  financas: "Finanças",
  investimentos: "Investimentos",
  patrimonio: "Patrimônio",
  configuracoes: "Configurações",
  perfil: "Perfil",
} as const;
export type ScreenId = keyof typeof screenNames;

/**
 * Telas que leem e gravam no banco. As outras, com o banco ligado, avisam que o que se lança nelas some ao recarregar.
 * O Painel só lê; conta como ligado quando as telas de onde vêm os números estiverem ligadas (ver `unwiredSources`).
 * Ao ligar uma tela nova, vira `true` aqui e o aviso some dela e da nota do Painel.
 */
export const wired: Record<ScreenId, boolean> = {
  painel: true,
  iniciativas: true,
  agenda: true,
  revisoes: true,
  trading: true,
  financas: true,
  investimentos: true,
  patrimonio: true,
  configuracoes: true,
  perfil: true,
};

/** Telas que alimentam o Painel e ainda não gravam, na ordem do menu. */
export const unwiredSources = (): ScreenId[] => (Object.keys(wired) as ScreenId[]).filter((s) => s !== "painel" && !wired[s]);

/** "A, B e C". */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
}
