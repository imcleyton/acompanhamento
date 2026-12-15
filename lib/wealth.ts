// Regras do patrimônio. Um lugar só para cada regra, sem React.
//
// Patrimônio líquido = o que a casa tem (reserva, investimentos e bens) menos o que deve (financiamentos).
// Dinheiro em centavos, como em finance.ts.
//
//   - Bem: tem valor de compra e uma taxa fixa ao ano, escolhida ao cadastrar. Negativa deprecia, positiva valoriza.
//     O valor muda no começo de cada mês, pela quantidade de meses desde a compra.
//   - Reserva: valor de mercado dos ativos de propósito Reserva (Tesouro e outros), mais aportes sem ativo ligado.
//   - Investimentos: valor de mercado dos ativos de curto e longo prazo.
//   - Dívida: o valor financiado menos o que as parcelas já abateram (a parte de principal).
//   - Passado e futuro: até hoje conta só o que foi pago. Depois de hoje, conta o que vence (projeção), sem prever
//     rendimento nem oscilação: os ativos ficam no valor de hoje e só somam os aportes e parcelas já lançados.

import { addMonths, endOfMonth, type ISODate } from "./dates";
import { rowsAt, type Ativo, type Movimento } from "./invest";
import {
  categoryOf,
  financingSchedule,
  financingState,
  monthOf,
  shiftMonth,
  type Financiamento,
  type Owner,
  type Parcela,
} from "./finance";

export type BemType = "imovel" | "veiculo" | "outro";
export const bemTypes: { value: BemType; label: string }[] = [
  { value: "imovel", label: "Imóvel" },
  { value: "veiculo", label: "Veículo" },
  { value: "outro", label: "Outro bem" },
];
export const bemTypeLabel = (t: BemType) => bemTypes.find((x) => x.value === t)?.label ?? "Outro bem";

/** Taxa que o sistema sugere ao cadastrar, só como ponto de partida: imóvel valoriza, o resto deprecia. */
export const defaultRate: Record<BemType, number> = { imovel: 0.05, veiculo: -0.1, outro: -0.1 };

export type Bem = {
  id: string;
  name: string;
  type: BemType;
  owner: Owner;
  acquired: ISODate;
  /** Valor de compra, em centavos. */
  cost: number;
  /** Taxa ao ano, como fração: -0,10 deprecia 10% ao ano e 0,05 valoriza 5% ao ano. */
  rate: number;
};

/** Os ativos e todos os movimentos, inclusive os que vêm dos aportes de Finanças (buildMovimentos). */
export type Carteira = { ativos: Ativo[]; movimentos: Movimento[] };

// ---------- Valor dos bens ----------

const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

/** Valor do bem no mês: zero antes da compra e depois o valor de compra corrigido pela taxa ao ano, mês a mês. */
export function bemValueAt(b: Bem, ym: string): number {
  const elapsed = monthIndex(ym) - monthIndex(monthOf(b.acquired));
  if (elapsed < 0) return 0;
  return Math.round(b.cost * Math.pow(1 + b.rate, elapsed / 12));
}

/** Quanto o bem ganhou ou perdeu de valor naquele mês. No mês da compra é zero. */
export function bemChange(b: Bem, ym: string): number {
  if (monthOf(b.acquired) >= ym) return 0;
  return bemValueAt(b, ym) - bemValueAt(b, shiftMonth(ym, -1));
}

export type BemChange = { bem: Bem; cents: number };
/** A variação de todos os bens no mês, para o DRE: uma linha por bem e o total. */
export function bensChange(bens: Bem[], ym: string): { lines: BemChange[]; total: number } {
  const lines = bens.filter((b) => monthOf(b.acquired) < ym).map((bem) => ({ bem, cents: bemChange(bem, ym) }));
  return { lines, total: lines.reduce((s, l) => s + l.cents, 0) };
}

/** "valoriza 5,0% ao ano", "deprecia 10,0% ao ano" ou "sem variação". */
export function rateLabel(rate: number) {
  const pct = (Math.abs(rate) * 100).toFixed(1).replace(".", ",");
  if (rate > 0) return `valoriza ${pct}% ao ano`;
  if (rate < 0) return `deprecia ${pct}% ao ano`;
  return "sem variação de valor";
}

// ---------- Reserva, investimentos e dívida numa data ----------

/** Uma parcela entra na conta na data d: se foi paga, quando foi paga; se não, só na projeção e quando já venceu. */
const counted = (paidOn: ISODate | undefined, due: ISODate, d: ISODate, today: ISODate) => (paidOn ? paidOn <= d : d > today && due <= d);

function aportes(parcelas: Parcela[], category: string, after: ISODate | null, d: ISODate, today: ISODate) {
  return parcelas
    .filter((p) => p.category === category && (after === null || p.due > after) && counted(p.paidOn, p.due, d, today))
    .reduce((s, p) => s + p.cents, 0);
}

/**
 * Aportes de Finanças que o valor de mercado ainda não conta, em centavos: os pagos sem ativo ligado (valem o que foi aportado) e, na
 * projeção, os que ainda vão vencer.
 */
function faceAportes(parcelas: Parcela[], category: string, d: ISODate, today: ISODate) {
  return parcelas
    .filter((p) => p.category === category && (p.paidOn ? !p.ativoId && p.paidOn <= d : d > today && p.due <= d))
    .reduce((s, p) => s + p.cents, 0);
}

/** Valor de mercado dos ativos na data (de hoje em diante, o de hoje) separado em reserva e investimentos. */
function marketAt(carteira: Carteira, d: ISODate, today: ISODate) {
  const rows = rowsAt(carteira.ativos, carteira.movimentos, d > today ? today : d);
  const sum = (reserva: boolean) => rows.filter((r) => (r.ativo.purpose === "reserva") === reserva).reduce((s, r) => s + r.value, 0);
  return { reserva: sum(true), investimentos: sum(false) };
}

/** Reserva de emergência na data. */
export function reserveAt(parcelas: Parcela[], carteira: Carteira, d: ISODate, today: ISODate) {
  return marketAt(carteira, d, today).reserva + faceAportes(parcelas, "aporte-reserva", d, today);
}

/** Investimentos na data: ativos de curto e longo prazo. */
export function investedAt(parcelas: Parcela[], carteira: Carteira, d: ISODate, today: ISODate) {
  return marketAt(carteira, d, today).investimentos + faceAportes(parcelas, "aporte-investimento", d, today);
}

/** Dívida do financiamento na data: valor financiado menos o principal das parcelas que já contam. */
export function debtAt(f: Financiamento, d: ISODate, today: ISODate) {
  if (d < addMonths(f.first, -1)) return 0;
  const done = financingSchedule(f).filter((s) => counted(s.paidOn, s.due, d, today));
  return f.principal - done.reduce((s, x) => s + x.amortizacao, 0);
}

// ---------- Patrimônio numa data ----------

export type Wealth = {
  date: ISODate;
  reserva: number;
  investimentos: number;
  bens: number;
  ativos: number;
  dividas: number;
  liquido: number;
};

export function wealthAt(
  parcelas: Parcela[],
  financiamentos: Financiamento[],
  bens: Bem[],
  carteira: Carteira,
  d: ISODate,
  today: ISODate,
): Wealth {
  const r = reserveAt(parcelas, carteira, d, today);
  const inv = investedAt(parcelas, carteira, d, today);
  const b = bens.reduce((s, x) => s + bemValueAt(x, monthOf(d)), 0);
  const dividas = financiamentos.reduce((s, f) => s + debtAt(f, d, today), 0);
  const ativos = r + inv + b;
  return { date: d, reserva: r, investimentos: inv, bens: b, ativos, dividas, liquido: ativos - dividas };
}

export type WealthPoint = Wealth & { month: string; projected: boolean };

/** O patrimônio no fim de cada mês. Os meses que ainda não acabaram são projeção. */
export function wealthSeries(
  parcelas: Parcela[],
  financiamentos: Financiamento[],
  bens: Bem[],
  carteira: Carteira,
  startMonth: string,
  count: number,
  today: ISODate,
): WealthPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(startMonth, i);
    const d = endOfMonth(`${month}-01`);
    return { ...wealthAt(parcelas, financiamentos, bens, carteira, d, today), month, projected: d > today };
  });
}

export type WealthChange = { reserva: number; investimentos: number; bens: number; dividas: number; total: number };

/** O que mudou no patrimônio do fim do mês anterior até hoje, em cada parte. A dívida que cai conta como ganho. */
export function changeThisMonth(
  parcelas: Parcela[],
  financiamentos: Financiamento[],
  bens: Bem[],
  carteira: Carteira,
  today: ISODate,
): WealthChange {
  const before = wealthAt(parcelas, financiamentos, bens, carteira, endOfMonth(`${shiftMonth(monthOf(today), -1)}-01`), today);
  const now = wealthAt(parcelas, financiamentos, bens, carteira, today, today);
  const out = {
    reserva: now.reserva - before.reserva,
    investimentos: now.investimentos - before.investimentos,
    bens: now.bens - before.bens,
    dividas: before.dividas - now.dividas,
  };
  return { ...out, total: out.reserva + out.investimentos + out.bens + out.dividas };
}

// ---------- Custo de ter cada bem ----------

export type BemCosts = {
  manutencao: number;
  /** Seguro, imposto e outras despesas ligadas ao bem. */
  outros: number;
  /** Só os juros do financiamento: o principal vira patrimônio e não custo. */
  juros: number;
  total: number;
};

/** O que o bem custou nos 12 meses até o mês de hoje, por competência. */
export function bemCosts(parcelas: Parcela[], bemId: string, today: ISODate): BemCosts {
  const to = monthOf(today);
  const from = shiftMonth(to, -11);
  const out = { manutencao: 0, outros: 0, juros: 0, total: 0 };
  for (const p of parcelas) {
    if (p.asset !== bemId || p.competencia < from || p.competencia > to) continue;
    for (const l of p.lines) {
      const group = categoryOf(l.category).group;
      if (l.category === "juros-financiamento") out.juros += l.cents;
      else if (l.category === "manutencao") out.manutencao += l.cents;
      else if (group !== "fora" && group !== "receita") out.outros += l.cents;
    }
  }
  out.total = out.manutencao + out.outros + out.juros;
  return out;
}

/** Dívida de financiamentos ligados ao bem, hoje. */
export const bemDebt = (financiamentos: Financiamento[], bemId: string) =>
  financiamentos.filter((f) => f.asset === bemId).reduce((s, f) => s + financingState(f).saldo, 0);
