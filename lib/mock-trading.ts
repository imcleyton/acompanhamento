// Dados de exemplo do diário de trading. Os números são inventados.
// A sequência é fixa (sem sorteio a cada abertura), para a tela mostrar sempre os mesmos números.
// O líquido de janeiro e de fevereiro (US$ 400 e US$ 1.450) alimenta o faturamento mês a mês do Painel e bate com os meses fechados de lá.

import { addDays, endOfMonth, startOfMonth, weekday, type ISODate } from "./dates";
import type { Custo, DayNote, Lanc, MesaSettings, Saque } from "./trading";
import { defaultSettings } from "./settings";

const TODAY: ISODate = "2027-03-10";
const MESA_PCT = 10;
const FEE_PER_QTY = 140; // US$ 1,40 por contrato

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;

const ATIVOS: [string, number][] = [
  ["NQ", 55],
  ["ES", 35],
  ["CL", 10],
];
const SETUPS = ["Rompimento da abertura", "Pullback na média", "Reversão em suporte", "Scalp de fluxo"];

const pick = <T>(r: Rng, list: T[]): T => list[Math.floor(r() * list.length)];
function ativoOf(r: Rng): string {
  let x = r() * ATIVOS.reduce((s, [, w]) => s + w, 0);
  for (const [a, w] of ATIVOS) {
    if ((x -= w) < 0) return a;
  }
  return ATIVOS[0][0];
}
const mesaOf = (res: number) => (res > 0 ? Math.round((res * MESA_PCT) / 100) : 0);

/** Dias úteis do mês, até o limite, sem o feriado de 1º de janeiro. */
function workdays(month: string, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = startOfMonth(`${month}-01`); d <= endOfMonth(`${month}-01`) && d <= to; d = addDays(d, 1)) {
    if (weekday(d) !== 0 && weekday(d) !== 6 && !d.endsWith("-01-01")) out.push(d);
  }
  return out;
}

/** Dias operados do mês: os obrigatórios e o resto sorteado, em ordem. */
function chooseDays(r: Rng, month: string, count: number, must: ISODate[]): ISODate[] {
  const all = workdays(month, TODAY);
  const rest = all.filter((d) => !must.includes(d));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...must, ...rest.slice(0, count - must.length)].sort();
}

/** Líquido de cada dia, somando exatamente o total do mês. Dois em cada três dias ganham. */
function dayNets(r: Rng, n: number, total: number): number[] {
  const raw = Array.from({ length: n }, () => (r() < 0.66 ? 0.6 + r() * 1.2 : -(0.3 + r() * 0.6)));
  let sum = raw.reduce((s, v) => s + v, 0);
  if (sum <= 0.5) {
    raw[0] = Math.abs(raw[0]) + 2;
    sum = raw.reduce((s, v) => s + v, 0);
  }
  const k = total / sum;
  const nets = raw.map((v) => Math.round(v * k));
  const big = nets.indexOf(Math.max(...nets));
  nets[big] += total - nets.reduce((s, v) => s + v, 0);
  return nets;
}

/** O resultado do dia que, depois da parte da mesa, deixa exatamente o líquido pedido. */
function resultadoFor(liquido: number): number {
  if (liquido <= 0) return liquido;
  const guess = Math.round(liquido / (1 - MESA_PCT / 100));
  for (let d = -3; d <= 3; d++) if (guess + d - mesaOf(guess + d) === liquido) return guess + d;
  return guess;
}

let seq = 0;
const id = () => `l-${String(++seq).padStart(3, "0")}`;

function scalpDay(r: Rng, date: ISODate, res: number): Lanc[] {
  const two = r() < 0.35;
  const parts = two ? [Math.round(res * (0.35 + r() * 0.3))] : [];
  parts.push(res - parts.reduce((s, v) => s + v, 0));
  const mesa = mesaOf(res);
  return parts.map((part, i) => {
    const ops = 14 + Math.floor(r() * 35);
    const taxas = ops * FEE_PER_QTY;
    return {
      id: id(),
      date,
      kind: "resumo" as const,
      ativo: ativoOf(r),
      setup: pick(r, ["Scalp de fluxo", "Rompimento da abertura"]),
      qty: ops,
      bruto: part + taxas,
      mesa: i === parts.length - 1 ? mesa : 0,
      taxas,
    };
  });
}

function detailedDay(r: Rng, date: ISODate, res: number): Lanc[] {
  const n = 3 + Math.floor(r() * 3);
  let u: number[] = [];
  do u = Array.from({ length: n }, () => -0.4 + r() * 1.3);
  while (Math.abs(u.reduce((s, v) => s + v, 0)) < 0.4);
  const total = u.reduce((s, v) => s + v, 0);
  const rs = u.map((v) => Math.round((res * v) / total));
  rs[n - 1] += res - rs.reduce((s, v) => s + v, 0);
  const minutes = Array.from({ length: n }, () => 9 * 60 + 35 + Math.floor(r() * 375)).sort((a, b) => a - b);
  const mesa = mesaOf(res);
  return rs.map((rv, i) => {
    const qty = 1 + Math.floor(r() * 3);
    const taxas = qty * FEE_PER_QTY;
    const hh = String(Math.floor(minutes[i] / 60)).padStart(2, "0");
    const mm = String(minutes[i] % 60).padStart(2, "0");
    const plano = rv > 0 ? r() < 0.92 : r() < 0.6;
    const l: Lanc = {
      id: id(),
      date,
      time: `${hh}:${mm}`,
      kind: "operacao",
      ativo: ativoOf(r),
      setup: pick(r, SETUPS),
      dir: r() < 0.5 ? "compra" : "venda",
      qty,
      bruto: rv + taxas,
      mesa: i === n - 1 ? mesa : 0,
      taxas,
      plano,
    };
    if (r() < 0.7) l.risco = 5000 + Math.floor(r() * 9000);
    if (!plano && rv < 0) l.note = pick(r, ["Entrei antes do sinal.", "Segurei o stop além do plano.", "Operei depois do limite do dia."]);
    return l;
  });
}

type MonthPlan = { month: string; days: number; liquido: number; must?: ISODate[]; seed: number };
const plans: MonthPlan[] = [
  { month: "2027-01", days: 15, liquido: 40000, seed: 11 },
  { month: "2027-02", days: 15, liquido: 145000, seed: 22 },
  { month: "2027-03", days: 6, liquido: 112000, must: [TODAY], seed: 33 },
];

export const custos: Custo[] = [
  { id: "c-1", date: "2027-01-05", label: "Taxa de avaliação da conta", cents: 16500 },
  { id: "c-2", date: "2027-02-17", label: "Recomeço da conta", cents: 9900 },
];

const generated: Lanc[] = plans.flatMap((p) => {
  const r = rng(p.seed);
  const days = chooseDays(r, p.month, p.days, p.must ?? []);
  const custosDoMes = custos.filter((c) => c.date.startsWith(p.month)).reduce((s, c) => s + c.cents, 0);
  const nets = dayNets(r, days.length, p.liquido + custosDoMes);
  return days.flatMap((date, i) => {
    const res = resultadoFor(nets[i]);
    return r() < 0.65 ? scalpDay(r, date, res) : detailedDay(r, date, res);
  });
});

/**
 * Alguns dias de índice no Brasil, em reais, só em março, para os meses de janeiro e fevereiro (já fechados no Painel) não mudarem.
 * Uns sem mesa (conta própria na corretora) e um com parte da mesa, porque os dois casos existem.
 */
const brasil: Lanc[] = [
  {
    id: "b-001",
    date: "2027-03-03",
    time: "10:05",
    kind: "operacao",
    ativo: "WIN",
    setup: "Rompimento da abertura",
    dir: "compra",
    qty: 2,
    bruto: 24000,
    mesa: 0,
    taxas: 240,
    risco: 10000,
    plano: true,
    mercado: "brasil",
  },
  {
    id: "b-002",
    date: "2027-03-03",
    time: "11:40",
    kind: "operacao",
    ativo: "WIN",
    setup: "Pullback na média",
    dir: "venda",
    qty: 2,
    bruto: -9000,
    mesa: 0,
    taxas: 240,
    risco: 10000,
    plano: false,
    note: "Entrei antes do sinal.",
    mercado: "brasil",
  },
  {
    id: "b-003",
    date: "2027-03-05",
    kind: "resumo",
    ativo: "WDO",
    setup: "Scalp de fluxo",
    qty: 31,
    bruto: 52000,
    mesa: 4890,
    taxas: 3100,
    mercado: "brasil",
  },
  {
    id: "b-004",
    date: "2027-03-09",
    time: "14:20",
    kind: "operacao",
    ativo: "WIN",
    setup: "Reversão em suporte",
    dir: "compra",
    qty: 3,
    bruto: 18000,
    mesa: 0,
    taxas: 360,
    risco: 15000,
    plano: true,
    mercado: "brasil",
  },
];

export const lancs: Lanc[] = [...generated, ...brasil];

export const saques: Saque[] = [
  { id: "s-1", date: "2027-01-29", valor: 40000, usdBrl: 5.48 },
  { id: "s-2", date: "2027-02-26", valor: 145000, usdBrl: 5.52 },
];

/** Dólar de cada mês, usado para o líquido em reais. */
export const rates: Record<string, number> = { "2027-01": 5.5, "2027-02": 5.5, "2027-03": 5.5 };

export const mesaSettings: MesaSettings = {
  mesaPct: MESA_PCT,
  goalMonth: defaultSettings.tradingMonthUsd * 100,
  goalDay: defaultSettings.tradingDayUsd * 100,
};

const planos = [
  "Operar só a abertura e parar depois de dois stops.",
  "Esperar o pullback na média antes de entrar. Sem operar notícia.",
  "Máximo de três perdas seguidas. Depois disso, fim do dia.",
  "Entrar só com o setup completo e o risco fixo de sempre.",
];
const revisoes = [
  "Respeitei o plano até o fim. Dia limpo.",
  "Entrei cedo demais no segundo trade, mas parei no limite.",
  "Dia de pouca volatilidade. Teria sido melhor operar menos.",
  "Seguro no começo, ansioso no fim da manhã.",
];
const acertos = ["Parei no limite do dia.", "Esperei o sinal completo.", "Reduzi a mão depois da primeira perda.", "Respeitei o horário."];
const erros = ["Operei depois do limite.", "Entrada antes do sinal.", "Aumentei a mão para recuperar.", "Nenhum erro relevante."];

/** Anotações do diário: os últimos dias operados completos, e hoje só com o plano. */
export const dayNotes: DayNote[] = (() => {
  const days = [...new Set(generated.map((l) => l.date))].sort();
  const last = days.slice(-6);
  const earlier = days.slice(0, -6).filter((_, i) => i % 5 === 0);
  return [...earlier, ...last].map((date, i) =>
    date === TODAY
      ? { date, plano: planos[i % planos.length], revisao: "", acertos: "", erros: "" }
      : {
          date,
          plano: planos[i % planos.length],
          revisao: revisoes[i % revisoes.length],
          acertos: acertos[i % acertos.length],
          erros: erros[(i + 1) % erros.length],
        },
  );
})();
