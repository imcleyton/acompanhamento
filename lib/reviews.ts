// Regras das revisões: o resumo da semana, as pendências antes de fechar um mês e as trocas de estado (fechar, reabrir, salvar).
// Sem dados e sem React: servem ao servidor, à tela e aos testes. Os números vêm das mesmas regras do Painel e das telas de origem.

import { addDays, endOfMonth, endOfWeek, formatMonthYear, formatRange, formatShort, monthName, startOfWeek, type ISODate } from "./dates";
import { buildFaturas, buildParcelas, cashRows, monthOf, type FinanceData } from "./finance";
import { brl, pct } from "./format";
import { initiativeStatus, ownInQuarter, quarterProgress } from "./initiatives";
import type { Answers, Day, Initiative, Person, Review, Status } from "./mock";
import { houseAt, liveIncomeOf, type HouseSnapshot, type LiveIncome, type MonthClosing } from "./painel";
import { sumHours, fmtH, type Hours } from "./tasks";
import { custosIn, lancsIn, liquidoBrl, scopeOf, totalsOf, type Custo, type Lanc } from "./trading";
import type { Ativo, Movimento } from "./invest";
import type { Bem } from "./wealth";

const pad = (n: number) => String(n).padStart(2, "0");
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** O trading como as revisões o leem: só o Cleyton tem. */
export type TradingInput = { lancs: Lanc[]; custos: Custo[]; rates: Record<string, number>; defaultRate: number };

// ---------- Semana ----------

export type WeekSummary = {
  from: ISODate;
  to: ISODate;
  /** "8 a 14 de março" */
  label: string;
  /** A semana seguinte, que as prioridades da revisão vão preencher: "15 a 21 de março". */
  nextLabel: string;
  hours: { planned: number; done: number; byPillar: Hours };
  initiatives: {
    /** Quantas iniciativas do trimestre há em cada situação. */
    counts: Record<Status, number>;
    total: number;
    /** As que pedem olhar: em risco ou atrasadas. */
    attention: { id: string; title: string; status: Status }[];
    /** Progresso do trimestre, em %. */
    quarterPct: number;
  };
  /** Líquido da semana no Trading, visão Todos. Nulo para quem não opera. */
  trading: null | { usd: number; brl: number; days: number };
  /** As prioridades que a semana tinha. */
  priorities: string[];
};

/** O resumo da semana de hoje (segunda a domingo), só leitura, calculado pelas regras das telas de origem. */
export function weekSummary(i: {
  days: Day[];
  initiatives: Initiative[];
  owner: Person;
  trading: TradingInput | null;
  priorities: string[];
  today: ISODate;
}): WeekSummary {
  const from = startOfWeek(i.today);
  const to = endOfWeek(i.today);
  const hours = sumHours(i.days.flatMap((d) => d.activities));
  const pillars = Object.values(hours);
  const mine = ownInQuarter(i.initiatives, i.owner, i.today);
  const counts: Record<Status, number> = { "no-ritmo": 0, "em-risco": 0, atrasado: 0, concluido: 0, planejado: 0 };
  const attention: WeekSummary["initiatives"]["attention"] = [];
  for (const init of mine) {
    const st = initiativeStatus(init, i.today);
    counts[st]++;
    if (st === "em-risco" || st === "atrasado") attention.push({ id: init.id, title: init.title, status: st });
  }
  let trading: WeekSummary["trading"] = null;
  if (i.trading) {
    const t = i.trading;
    const range = { from, to };
    const all = scopeOf("todos", t.lancs, t.custos, [], t.rates, t.defaultRate);
    const tot = totalsOf(lancsIn(all.lancs, range), custosIn(all.custos, range));
    const cents = liquidoBrl(lancsIn(t.lancs, range), custosIn(t.custos, range), t.rates, t.defaultRate);
    trading = { usd: tot.liquido, brl: Math.round(cents / 100), days: tot.dias };
  }
  return {
    from,
    to,
    label: formatRange(from, to),
    nextLabel: formatRange(addDays(to, 1), addDays(to, 7)),
    hours: { planned: pillars.reduce((s, p) => s + p.planned, 0), done: pillars.reduce((s, p) => s + p.done, 0), byPillar: hours },
    initiatives: { counts, total: mine.length, attention, quarterPct: quarterProgress(i.initiatives, i.owner, i.today) },
    trading,
    priorities: i.priorities,
  };
}

// ---------- Meses ----------

export type MonthStatus = "fechado" | "a-fechar" | "em-andamento";

export type Check = { id: string; tone: "warning" | "info"; title: string; detail?: string; href?: string };

/** Um mês da revisão mensal, com tudo o que a tela precisa para fechá-lo sem consultar mais nada. */
export type MonthView = {
  /** "2027-03" */
  month: string;
  /** "Março de 2027" */
  label: string;
  /** O último dia do mês. */
  lastDay: ISODate;
  /** O faturamento ao vivo (ignora o fechamento). Nulo para quem não tem meta de faturamento. */
  live: LiveIncome | null;
  /** A casa no fim do mês (ou hoje, no mês em andamento), ao vivo. */
  house: HouseSnapshot;
  /** Pendências a olhar antes de fechar. */
  checks: Check[];
};

/** Os meses do ano até o de hoje, com os números ao vivo e as pendências de cada um. Do mais antigo ao mais novo. */
export function monthViews(i: {
  finance: FinanceData;
  bens: Bem[];
  ativos: Ativo[];
  movimentos: Movimento[];
  trading: TradingInput | null;
  /** Salário bruto em reais, ou nulo sem meta de faturamento. */
  salary: number | null;
  today: ISODate;
}): MonthView[] {
  const year = i.today.slice(0, 4);
  const current = monthOf(i.today);
  const parcelas = buildParcelas(i.finance);
  const rows = cashRows(parcelas, buildFaturas(parcelas, i.finance.cards, i.finance.faturasPagas), i.finance.cards);
  const out: MonthView[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${pad(m)}`;
    if (month > current) break;
    const lastDay = endOfMonth(`${month}-01`);
    const live = i.trading && i.salary !== null ? liveIncomeOf({ month, ...i.trading, salary: i.salary }) : null;
    const checks: Check[] = [];
    const open = rows.filter((r) => r.kind === "pagar" && !r.paidOn && monthOf(r.due) === month);
    if (open.length > 0) {
      checks.push({
        id: "contas",
        tone: "warning",
        title: `${open.length} ${plural(open.length, "conta", "contas")} de ${monthName(`${month}-01`)} em aberto`,
        detail: open.map((r) => r.description).join(", "),
        href: "/financas",
      });
    }
    if (i.trading && lancsIn(i.trading.lancs, { from: `${month}-01`, to: lastDay }).length === 0) {
      checks.push({ id: "sem-trading", tone: "info", title: `Nenhum dia operado em ${monthName(`${month}-01`)}`, href: "/trading" });
    }
    out.push({
      month,
      label: formatMonthYear(`${month}-01`),
      lastDay,
      live,
      house: houseAt({ finance: i.finance, bens: i.bens, ativos: i.ativos, movimentos: i.movimentos, month, today: i.today }),
      checks,
    });
  }
  return out;
}

/** Fechado, a fechar (o mês acabou) ou em andamento. Mesma regra do Painel. */
export function statusOf(view: Pick<MonthView, "month" | "lastDay">, closings: MonthClosing[], today: ISODate): MonthStatus {
  if (closings.some((c) => c.month === view.month)) return "fechado";
  return today > view.lastDay ? "a-fechar" : "em-andamento";
}

/** Fecha o mês: guarda o faturamento e a foto da casa. Só fecha mês que já acabou e ainda não foi fechado. */
export function closeMonth(closings: MonthClosing[], view: MonthView, today: ISODate): MonthClosing[] {
  if (statusOf(view, closings, today) !== "a-fechar") return closings;
  const closing: MonthClosing = {
    month: view.month,
    salary: view.live?.salary ?? 0,
    trading: view.live?.trading ?? 0,
    closedOn: today,
    house: view.house,
  };
  return [...closings, closing].sort((a, b) => a.month.localeCompare(b.month));
}

/** Guarda um fechamento na lista, no lugar do que já houvesse do mesmo mês (usado ao desfazer uma reabertura). */
export const putClosing = (closings: MonthClosing[], c: MonthClosing): MonthClosing[] =>
  [...closings.filter((x) => x.month !== c.month), c].sort((a, b) => a.month.localeCompare(b.month));

/** Reabre um mês fechado: o valor guardado deixa de valer e o mês volta a acompanhar os dados ao vivo. */
export const reopenMonth = (closings: MonthClosing[], month: string): MonthClosing[] => closings.filter((c) => c.month !== month);

/** Os números que a tela mostra de um mês: o valor guardado se está fechado, o ao vivo se não. */
export function monthNumbers(
  view: MonthView,
  closings: MonthClosing[],
): { salary: number; trading: number; total: number; house: HouseSnapshot } | null {
  const closing = closings.find((c) => c.month === view.month);
  if (closing)
    return {
      salary: closing.salary,
      trading: closing.trading,
      total: closing.salary + closing.trading,
      house: closing.house ?? view.house,
    };
  if (!view.live) return null;
  return { salary: view.live.salary, trading: view.live.trading, total: view.live.total, house: view.house };
}

// ---------- Revisões salvas ----------

export const emptyAnswers: Answers = { worked: "", blocked: "", change: "" };
export const hasAnswers = (a: Answers) => Boolean(a.worked.trim() || a.blocked.trim() || a.change.trim());

/** Um trecho curto da resposta: até 80 caracteres, sem ponto no fim. */
export function snippet(text: string, max = 80): string {
  const t = text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "");
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/** A linha-resumo da revisão semanal: as horas e, se houver, o que travou. */
export function weeklySummaryText(hours: { done: number; planned: number }, answers: Answers): string {
  const base = `${fmtH(hours.done)} de ${fmtH(hours.planned)} horas feitas.`;
  return answers.blocked.trim() ? `${base} Travou: ${snippet(answers.blocked)}.` : base;
}

/** A linha-resumo da revisão mensal: o faturamento contra a meta (ou o resultado da casa) e, se houver, o que travou. */
export function monthlySummaryText(n: { total: number; house: HouseSnapshot } | null, goal: number, answers: Answers): string {
  const base =
    n && n.total > 0
      ? `Faturamento de ${brl(n.total)}, ${pct((n.total / goal) * 100)} da meta.`
      : `Resultado da casa de ${brl((n?.house.resultado ?? 0) / 100)}.`;
  return answers.blocked.trim() ? `${base} Travou: ${snippet(answers.blocked)}.` : base;
}

/** As revisões mais recentes primeiro. */
export const sortReviews = (list: Review[]): Review[] => [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

/** Salva a revisão: se já havia uma do mesmo tipo e período, ela é substituída. */
export function upsertReview(list: Review[], r: Review): Review[] {
  const same = (x: Review) => x.kind === r.kind && x.key !== undefined && x.key === r.key;
  return sortReviews([...list.filter((x) => !same(x)), r]);
}

/** A revisão de um período, se existe. */
export const reviewOf = (list: Review[], kind: Review["kind"], key: string): Review | undefined =>
  list.find((r) => r.kind === kind && r.key === key);

/** As prioridades digitadas: sem as vazias, até 3. */
export const cleanPriorities = (list: string[]): string[] =>
  list
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);

/**
 * As prioridades que valem esta semana: as da revisão semanal da semana anterior (cada revisão escolhe as da semana seguinte).
 * Sem essa revisão, nenhuma.
 */
export const prioritiesFor = (list: Review[], today: ISODate): string[] =>
  reviewOf(list, "Semanal", addDays(startOfWeek(today), -7))?.priorities ?? [];

/** O primeiro dia em que o mês pode ser fechado: o seguinte ao último. */
export const firstClosingDay = (view: Pick<MonthView, "lastDay">): ISODate => addDays(view.lastDay, 1);
