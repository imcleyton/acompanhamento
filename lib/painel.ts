// Regras do Painel: o faturamento mês a mês, a média, os números da casa e os avisos de atenção.
// Sem dados e sem React: servem ao servidor e aos testes. Cada número aqui vem da mesma regra da tela de origem
// (Trading, Finanças, Patrimônio, Investimentos, Iniciativas), então o Painel nunca contradiz nenhuma delas.

import { addDays, diffDays, endOfMonth, formatShort, monthName, monthShort, weekday, type ISODate } from "./dates";
import { buildFaturas, buildParcelas, cashRows, dreOf, monthOf, type CashRow, type FinanceData } from "./finance";
import { aporteOfMonth, buildMovimentos, rowsAt, type Ativo, type Movimento } from "./invest";
import { brlc } from "./format";
import { initiativeStatus } from "./initiatives";
import type { Initiative } from "./mock";
import { custosIn, lancsIn, liquidoBrl, saqueBrl, scopeOf, totalsOf, type Custo, type Lanc, type Saque } from "./trading";
import { changeThisMonth, wealthAt, type Bem } from "./wealth";

// ---------- Faturamento mês a mês ----------

/** A casa no fim de um mês, em centavos: o que o fechamento guarda ao lado do faturamento. */
export type HouseSnapshot = { patrimonio: number; reserva: number; resultado: number; aporte: number };

/**
 * Mês fechado na revisão mensal: o valor fica guardado e não muda mais. Salário e trading em reais inteiros;
 * a foto da casa (patrimônio, reserva, resultado e aporte) em centavos.
 */
export type MonthClosing = { month: string; salary: number; trading: number; closedOn: ISODate; house?: HouseSnapshot };

export type MonthState = "fechado" | "em-andamento" | "a-fechar";

export type IncomeMonth = {
  /** "2027-03" */
  month: string;
  /** "Mar" */
  label: string;
  /** Salário bruto, em reais inteiros. */
  salary: number;
  /** Líquido do trading em reais, em reais inteiros. */
  trading: number;
  /** Faturamento do mês: salário bruto mais líquido do trading. */
  total: number;
  state: MonthState;
  closed: boolean;
  /** Líquido do trading em dólar na visão Todos, em centavos. Só nos meses ao vivo. */
  tradingUsd: number | null;
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pad = (n: number) => String(n).padStart(2, "0");

export type LiveIncome = { salary: number; trading: number; total: number; tradingUsd: number };

/**
 * O faturamento de um mês calculado ao vivo, sem olhar fechamento: salário bruto mais o líquido do trading em reais
 * (o Internacional ao dólar do mês e o Brasil como foi lançado, a mesma conta do Resumo de Trading). O trading em dólar
 * é o líquido da visão Todos, em centavos.
 */
export function liveIncomeOf(i: {
  month: string;
  lancs: Lanc[];
  custos: Custo[];
  rates: Record<string, number>;
  defaultRate: number;
  /** Em reais. */
  salary: number;
}): LiveIncome {
  const range = { from: `${i.month}-01`, to: endOfMonth(`${i.month}-01`) };
  const all = scopeOf("todos", i.lancs, i.custos, [], i.rates, i.defaultRate);
  const cents = liquidoBrl(lancsIn(i.lancs, range), custosIn(i.custos, range), i.rates, i.defaultRate);
  const trading = Math.round(cents / 100);
  const tradingUsd = totalsOf(lancsIn(all.lancs, range), custosIn(all.custos, range)).liquido;
  return { salary: i.salary, trading, total: i.salary + trading, tradingUsd };
}

/**
 * O faturamento de cada mês do ano, de janeiro até o mês de hoje. Mês fechado usa o valor guardado; os outros são
 * calculados ao vivo: o de hoje fica em andamento e os anteriores, a fechar.
 */
export function incomeSeries(i: {
  lancs: Lanc[];
  custos: Custo[];
  rates: Record<string, number>;
  defaultRate: number;
  /** Em reais. */
  salary: number;
  closings: MonthClosing[];
  today: ISODate;
}): IncomeMonth[] {
  const year = i.today.slice(0, 4);
  const current = monthOf(i.today);
  const out: IncomeMonth[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${pad(m)}`;
    if (month > current) break;
    const label = cap(monthShort(`${month}-01`));
    const closing = i.closings.find((c) => c.month === month);
    if (closing) {
      out.push({
        month,
        label,
        salary: closing.salary,
        trading: closing.trading,
        total: closing.salary + closing.trading,
        state: "fechado",
        closed: true,
        tradingUsd: null,
      });
      continue;
    }
    const live = liveIncomeOf({ ...i, month });
    out.push({
      month,
      label,
      salary: live.salary,
      trading: live.trading,
      total: live.total,
      state: month === current ? "em-andamento" : "a-fechar",
      closed: false,
      tradingUsd: live.tradingUsd,
    });
  }
  return out;
}

/** Média móvel dos meses fechados: em cada mês fechado, a média dele e dos até dois fechados anteriores. Mês aberto fica sem ponto. */
export function movingAverage(series: IncomeMonth[], n = 3): (number | null)[] {
  return series.map((m, i) => {
    if (!m.closed) return null;
    const last = series
      .slice(0, i + 1)
      .filter((x) => x.closed)
      .slice(-n);
    return Math.round(last.reduce((s, x) => s + x.total, 0) / last.length);
  });
}

/** A média dos últimos meses fechados (até n), com quantos entraram. Sem mês fechado, nada. */
export function recentAverage(series: IncomeMonth[], n = 3): { value: number; months: number } | null {
  const last = series.filter((x) => x.closed).slice(-n);
  if (last.length === 0) return null;
  return { value: Math.round(last.reduce((s, x) => s + x.total, 0) / last.length), months: last.length };
}

/** Quanto do trading do mês já chegou: os saques do mês, em centavos de reais (o Internacional ao dólar do dia do saque). */
export function sacadoNoMes(saques: Saque[], month: string): number {
  return saques.filter((s) => monthOf(s.date) === month).reduce((sum, s) => sum + saqueBrl(s), 0);
}

// ---------- Metas da casa ----------

export type House = {
  /** Patrimônio líquido hoje, em centavos. */
  patrimonio: number;
  /** O que mudou no patrimônio desde o fim do mês passado, em centavos. */
  patrimonioMes: number;
  /** Resultado do mês no DRE, em centavos. */
  resultado: number;
  /** Quanto das receitas sobra, em %. Nulo sem receitas lançadas. */
  margem: number | null;
  /** Aporte do mês na carteira, em centavos. */
  aporte: number;
  /** Meta de aporte mensal, em centavos. */
  aporteMeta: number;
};

type HouseInput = {
  finance: FinanceData;
  bens: Bem[];
  ativos: Ativo[];
  /** Os movimentos lançados em Investimentos, sem os que vêm de aportes de Finanças. */
  movimentos: Movimento[];
};

/**
 * A casa em um mês, pelas mesmas funções de Patrimônio, Finanças e Investimentos: patrimônio líquido e reserva no fim do mês
 * (ou hoje, no mês em andamento), resultado do DRE e aporte do mês. É o que o fechamento guarda.
 */
export function houseAt(i: HouseInput & { month: string; today: ISODate }): HouseSnapshot {
  const parcelas = buildParcelas(i.finance);
  const movs = buildMovimentos(parcelas, i.ativos, i.movimentos);
  const carteira = { ativos: i.ativos, movimentos: movs };
  const d = i.month >= monthOf(i.today) ? i.today : endOfMonth(`${i.month}-01`);
  const w = wealthAt(parcelas, i.finance.financiamentos, i.bens, carteira, d, i.today);
  return { patrimonio: w.liquido, reserva: w.reserva, resultado: dreOf(parcelas, i.month).resultado, aporte: aporteOfMonth(movs, i.month) };
}

/** Os números da casa de hoje, para as metas do Painel. */
export function houseOf(i: HouseInput & { goal: number; today: ISODate }): House {
  const parcelas = buildParcelas(i.finance);
  const movs = buildMovimentos(parcelas, i.ativos, i.movimentos);
  const carteira = { ativos: i.ativos, movimentos: movs };
  const month = monthOf(i.today);
  const snap = houseAt({ ...i, month });
  const change = changeThisMonth(parcelas, i.finance.financiamentos, i.bens, carteira, i.today);
  const dre = dreOf(parcelas, month);
  return {
    patrimonio: snap.patrimonio,
    patrimonioMes: change.total,
    resultado: snap.resultado,
    margem: dre.receitas.total > 0 ? (dre.resultado / dre.receitas.total) * 100 : null,
    aporte: snap.aporte,
    aporteMeta: i.goal,
  };
}

// ---------- Agora ----------

/** O próximo domingo, dia do check-in semanal: hoje, se hoje é domingo. */
export const nextCheckIn = (today: ISODate): ISODate => addDays(today, (7 - weekday(today)) % 7);

// ---------- Atenção ----------

export type AlertTone = "danger" | "warning" | "info";
export type Alert = { id: string; tone: AlertTone; title: string; detail?: string; href: string };

/** Quantos dias antes do prazo um ativo de curto prazo entra nos avisos. */
export const SELL_NOTICE_DAYS = 60;
/** A partir de que dia do mês o aporte abaixo da meta vira aviso. */
export const APORTE_NOTICE_DAY = 20;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`);

/**
 * O que pede atenção agora, do mais urgente ao menos: contas atrasadas ou que vencem hoje, iniciativas em risco ou atrasadas,
 * mês de faturamento por fechar, ativo de curto prazo perto do prazo de venda e aporte do mês abaixo da meta depois do dia 20.
 */
export function attentionOf(i: {
  finance: FinanceData;
  initiatives: Initiative[];
  income: IncomeMonth[];
  ativos: Ativo[];
  movimentos: Movimento[];
  goal: number;
  today: ISODate;
}): Alert[] {
  const out: Alert[] = [];
  const parcelas = buildParcelas(i.finance);
  const faturas = buildFaturas(parcelas, i.finance.cards, i.finance.faturasPagas);
  const rows: CashRow[] = cashRows(parcelas, faturas, i.finance.cards);

  // Contas a pagar atrasadas ou que vencem hoje, de todos os meses.
  const open = rows.filter((r) => r.kind === "pagar" && !r.paidOn && r.due <= i.today);
  const late = open.filter((r) => r.due < i.today);
  const dueToday = open.filter((r) => r.due === i.today);
  if (open.length > 0) {
    const parts = [
      late.length > 0 ? `${late.length} ${plural(late.length, "conta atrasada", "contas atrasadas")}` : "",
      dueToday.length > 0 ? `${dueToday.length} ${plural(dueToday.length, "vence", "vencem")} hoje` : "",
    ].filter(Boolean);
    out.push({
      id: "contas",
      tone: late.length > 0 ? "danger" : "warning",
      title: parts.join(" e "),
      detail: list(open.map((r) => r.description)),
      href: "/financas",
    });
  }

  // Iniciativas do trimestre em risco ou atrasadas.
  for (const init of i.initiatives) {
    const st = initiativeStatus(init, i.today);
    if (st === "em-risco" || st === "atrasado") {
      out.push({
        id: `init-${init.id}`,
        tone: st === "atrasado" ? "danger" : "warning",
        title: init.title,
        detail: st === "atrasado" ? "Iniciativa atrasada no trimestre" : "Iniciativa em risco no trimestre",
        href: "/objetivos",
      });
    }
  }

  // Meses de faturamento que ainda não foram fechados na revisão mensal.
  for (const m of i.income.filter((x) => x.state === "a-fechar")) {
    out.push({
      id: `fechar-${m.month}`,
      tone: "info",
      title: `Falta fechar ${monthName(m.month)}`,
      detail: "O fechamento é feito na revisão mensal",
      href: `/revisoes?aba=mensal&mes=${m.month}`,
    });
  }

  // Ativos de curto prazo perto do prazo de venda.
  const parcelasMov = buildMovimentos(parcelas, i.ativos, i.movimentos);
  const soon = rowsAt(i.ativos, parcelasMov, i.today)
    .filter((r) => r.ativo.purpose === "curto" && r.pos.qty > 0 && r.ativo.sellBy)
    .map((r) => ({ ticker: r.ativo.ticker, sellBy: r.ativo.sellBy as ISODate, days: diffDays(i.today, r.ativo.sellBy as ISODate) }))
    .filter((r) => r.days <= SELL_NOTICE_DAYS)
    .sort((a, b) => a.sellBy.localeCompare(b.sellBy));
  for (const s of soon) {
    out.push({
      id: `vender-${s.ticker}`,
      tone: s.days <= 30 ? "warning" : "info",
      title: `${s.ticker} para vender até ${formatShort(s.sellBy)}`,
      detail: s.days < 0 ? "O prazo passou" : s.days === 0 ? "O prazo é hoje" : `Em ${s.days} ${plural(s.days, "dia", "dias")}`,
      href: "/investimentos",
    });
  }

  // Aporte do mês abaixo da meta, nos últimos dias do mês.
  const aporte = aporteOfMonth(parcelasMov, monthOf(i.today));
  if (i.goal > 0 && Number(i.today.slice(8)) > APORTE_NOTICE_DAY && aporte < i.goal) {
    out.push({
      id: "aporte",
      tone: "warning",
      title: "Aporte do mês abaixo da meta",
      detail: `Faltam ${brlc(i.goal - aporte)}`,
      href: "/investimentos",
    });
  }

  const order: Record<AlertTone, number> = { danger: 0, warning: 1, info: 2 };
  return out
    .map((a, idx) => ({ a, idx }))
    .sort((x, y) => order[x.a.tone] - order[y.a.tone] || x.idx - y.idx)
    .map((x) => x.a);
}
