// Regras do diário de trading. Um lugar só para cada regra, sem React.
//
// Dinheiro em centavos (inteiros), como em finance.ts, na moeda do mercado do lançamento: dólar no Internacional, reais no Brasil
// (WIN, WDO). Nas visões Internacional e Brasil cada mercado aparece na sua moeda. Na visão Todos o que está em reais é convertido
// em dólar pelo dólar do mês do lançamento, só para somar. Esta tela é só do Cleyton.
//   - Lançamento: o que foi operado. Pode ser uma operação detalhada ou o resumo de um dia (scalping, por exemplo).
//     Os descontos ficam no próprio lançamento: a parte da mesa e as taxas.
//   - Bruto: o que o lançamento deu antes de qualquer desconto.
//   - Resultado: bruto menos taxas. É o desempenho da conta, e é a base de todas as análises (curva, dias, acerto, ativo, setup).
//     A parte da mesa fica de fora delas: é uma fatia do lucro e não depende de como se operou.
//   - Líquido: resultado menos a parte da mesa. É o que fica para você. Custos da mesa (avaliação, recomeço) abatem o líquido do mês.
//   - Saque: o dinheiro que chegou. O que ainda não foi sacado é o líquido acumulado menos os saques.
//   - Em reais: o líquido do Internacional de cada mês vezes o dólar daquele mês, mais o líquido do Brasil, que já está em reais.
//     O imposto é uma estimativa pelo percentual de referência.

import { addDays, addMonths, daysBetween, endOfMonth, startOfMonth, startOfWeek, weekday, type ISODate } from "./dates";

export type Direction = "compra" | "venda";
/** Internacional: em dólar. Brasil: índice e dólar futuro da B3, em reais. */
export type Mercado = "internacional" | "brasil";
export type MercadoFilter = Mercado | "todos";
export type Moeda = "USD" | "BRL";
export const mercados: { value: Mercado; label: string; moeda: Moeda }[] = [
  { value: "internacional", label: "Internacional", moeda: "USD" },
  { value: "brasil", label: "Brasil", moeda: "BRL" },
];
/** Sem o campo, vale Internacional. */
export const mercadoOf = (x: { mercado?: Mercado }): Mercado => x.mercado ?? "internacional";
export const moedaOf = (x: { mercado?: Mercado }): Moeda => (mercadoOf(x) === "brasil" ? "BRL" : "USD");
export type LancKind = "operacao" | "resumo";

export type Lanc = {
  id: string;
  date: ISODate;
  /** "HH:MM". Só faz sentido em operação detalhada. */
  time?: string;
  kind: LancKind;
  /** Vazio quando não foi informado. */
  ativo: string;
  setup: string;
  /** Só em operação. */
  dir?: Direction;
  /** Operação: contratos ou lotes. Resumo do dia: quantas operações ele resume. */
  qty: number;
  /** Antes de qualquer desconto; negativo quando perdeu. */
  bruto: number;
  /** Parte da mesa, sempre positiva ou zero. */
  mesa: number;
  /** Taxas e outros descontos, sempre positivos ou zero. */
  taxas: number;
  /** Operação: quanto estava arriscado, para medir em R. */
  risco?: number;
  /** Seguiu o plano? Vazio quando não foi informado. */
  plano?: boolean;
  note?: string;
  /** Em que mercado e moeda os valores foram lançados. Sem o campo, Internacional, em dólar. */
  mercado?: Mercado;
};

/** O desempenho do lançamento: bruto menos taxas. */
export const resultado = (l: Pick<Lanc, "bruto" | "taxas">) => l.bruto - l.taxas;
/** O que fica para você: resultado menos a parte da mesa. */
export const liquido = (l: Pick<Lanc, "bruto" | "taxas" | "mesa">) => l.bruto - l.taxas - l.mesa;
/** Quantas operações o lançamento representa. */
export const opsOf = (l: Pick<Lanc, "kind" | "qty">) => (l.kind === "operacao" ? 1 : Math.max(1, Math.round(l.qty)));

/** Custo da mesa que não é de uma operação: taxa de avaliação, recomeço da conta. Em centavos, positivo. */
export type Custo = { id: string; date: ISODate; label: string; cents: number; mercado?: Mercado };
/**
 * Saque: o que chegou, em centavos da moeda do mercado. No Internacional guarda também o dólar do dia, para saber quanto foi em reais.
 */
export type Saque = { id: string; date: ISODate; valor: number; usdBrl?: number; mercado?: Mercado };
/** Anotações do dia no diário. */
export type DayNote = { date: ISODate; plano: string; revisao: string; acertos: string; erros: string };
/** Ajustes da mesa: percentual que costuma ficar com ela (0 a 100) e metas, em centavos de dólar. */
export type MesaSettings = { mesaPct: number; goalMonth: number; goalDay: number };

const noTime = "99:99";
/** Do mais antigo ao mais novo: por dia, depois pela hora (resumos, que não têm hora, ficam no fim do dia). */
export const sortLancs = (list: Lanc[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? noTime).localeCompare(b.time ?? noTime) || a.id.localeCompare(b.id));

// ---------- Períodos ----------

export type Period = "hoje" | "semana" | "mes" | "ano" | "tudo";
export const periods: { value: Period; label: string }[] = [
  { value: "hoje", label: "Hoje" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
  { value: "ano", label: "Ano" },
  { value: "tudo", label: "Tudo" },
];
export type Range = { from: ISODate; to: ISODate };

/** Hoje; a semana de segunda até hoje; o mês e o ano até hoje; ou tudo. */
export function rangeOf(p: Period, today: ISODate): Range {
  switch (p) {
    case "hoje":
      return { from: today, to: today };
    case "semana":
      return { from: startOfWeek(today), to: today };
    case "mes":
      return { from: startOfMonth(today), to: today };
    case "ano":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "tudo":
      return { from: "0000-01-01", to: today };
  }
}
export const inRange = (d: ISODate, r: Range) => d >= r.from && d <= r.to;
export const lancsIn = (list: Lanc[], r: Range) => list.filter((l) => inRange(l.date, r));
export const custosIn = (list: Custo[], r: Range) => list.filter((c) => inRange(c.date, r));

// ---------- Dias e totais ----------

export type DayTotal = {
  date: ISODate;
  bruto: number;
  taxas: number;
  resultado: number;
  mesa: number;
  liquido: number;
  ops: number;
  n: number;
};

/** Um total por dia com lançamentos, do mais antigo ao mais novo. */
export function dayTotals(list: Lanc[]): DayTotal[] {
  const map = new Map<ISODate, DayTotal>();
  for (const l of list) {
    const d = map.get(l.date) ?? { date: l.date, bruto: 0, taxas: 0, resultado: 0, mesa: 0, liquido: 0, ops: 0, n: 0 };
    d.bruto += l.bruto;
    d.taxas += l.taxas;
    d.resultado += resultado(l);
    d.mesa += l.mesa;
    d.liquido += liquido(l);
    d.ops += opsOf(l);
    d.n += 1;
    map.set(l.date, d);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type Totais = {
  bruto: number;
  taxas: number;
  resultado: number;
  mesa: number;
  custos: number;
  /** Resultado menos a parte da mesa e menos os custos. */
  liquido: number;
  dias: number;
  diasPositivos: number;
  diasNegativos: number;
  ops: number;
  /** Líquido dividido pelos dias operados. */
  mediaDia: number | null;
  melhor: DayTotal | null;
  pior: DayTotal | null;
};

/** Totais de um período. Os lançamentos e os custos já vêm filtrados. */
export function totalsOf(list: Lanc[], custos: Custo[]): Totais {
  const days = dayTotals(list);
  const bruto = list.reduce((s, l) => s + l.bruto, 0);
  const taxas = list.reduce((s, l) => s + l.taxas, 0);
  const mesa = list.reduce((s, l) => s + l.mesa, 0);
  const cust = custos.reduce((s, c) => s + c.cents, 0);
  const resultadoTotal = bruto - taxas;
  const liquidoTotal = resultadoTotal - mesa - cust;
  return {
    bruto,
    taxas,
    resultado: resultadoTotal,
    mesa,
    custos: cust,
    liquido: liquidoTotal,
    dias: days.length,
    diasPositivos: days.filter((d) => d.resultado > 0).length,
    diasNegativos: days.filter((d) => d.resultado < 0).length,
    ops: list.reduce((s, l) => s + opsOf(l), 0),
    mediaDia: days.length > 0 ? liquidoTotal / days.length : null,
    melhor: days.reduce<DayTotal | null>((m, d) => (m === null || d.resultado > m.resultado ? d : m), null),
    pior: days.reduce<DayTotal | null>((m, d) => (m === null || d.resultado < m.resultado ? d : m), null),
  };
}

/** Maior sequência de dias seguidos com resultado negativo (só contam os dias operados). */
export function lossStreakDays(list: Lanc[]): number {
  let best = 0;
  let cur = 0;
  for (const d of dayTotals(list)) {
    cur = d.resultado < 0 ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}

// ---------- Curva e queda máxima ----------

export type CurvePoint = { date: ISODate; value: number; day: number };

/** Resultado acumulado dia a dia, a partir de zero no começo do período. Um ponto por dia operado. */
export function curveOf(list: Lanc[]): CurvePoint[] {
  let acc = 0;
  return dayTotals(list).map((d) => {
    acc += d.resultado;
    return { date: d.date, value: acc, day: d.resultado };
  });
}

/** A maior queda, em centavos, do ponto mais alto da curva (zero conta como ponto de partida) até o fundo seguinte. */
export function maxDrawdown(points: CurvePoint[]): number {
  let peak = 0;
  let worst = 0;
  for (const p of points) {
    peak = Math.max(peak, p.value);
    worst = Math.max(worst, peak - p.value);
  }
  return worst;
}

// ---------- Estatísticas das operações detalhadas ----------

export type OpStats = {
  /** Operações detalhadas. As que estão dentro de um resumo do dia não entram aqui. */
  n: number;
  wins: number;
  losses: number;
  taxa: number | null;
  /** Média das operações que ganharam, em centavos. */
  ganhoMedio: number | null;
  /** Média das que perderam, em centavos, positiva. */
  perdaMedia: number | null;
  /** Ganho médio dividido pela perda média. */
  payoff: number | null;
  /** Soma dos ganhos dividida pela soma das perdas. */
  fatorLucro: number | null;
  /** Resultado médio por operação, em centavos. */
  expectativa: number | null;
  maiorSequenciaPerdas: number;
  /** Média do resultado dividido pelo risco, nas operações que informaram o risco. */
  rMedio: number | null;
  nR: number;
};

export function opStats(list: Lanc[]): OpStats {
  const ops = sortLancs(list.filter((l) => l.kind === "operacao"));
  const rs = ops.map(resultado);
  const gains = rs.filter((r) => r > 0);
  const losses = rs.filter((r) => r < 0);
  const sumG = gains.reduce((s, v) => s + v, 0);
  const sumL = -losses.reduce((s, v) => s + v, 0);
  let best = 0;
  let cur = 0;
  for (const r of rs) {
    cur = r < 0 ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  const withR = ops.filter((l) => (l.risco ?? 0) > 0);
  const ganhoMedio = gains.length ? sumG / gains.length : null;
  const perdaMedia = losses.length ? sumL / losses.length : null;
  return {
    n: ops.length,
    wins: gains.length,
    losses: losses.length,
    taxa: ops.length ? (gains.length / ops.length) * 100 : null,
    ganhoMedio,
    perdaMedia,
    payoff: ganhoMedio !== null && perdaMedia ? ganhoMedio / perdaMedia : null,
    fatorLucro: sumL > 0 ? sumG / sumL : null,
    expectativa: ops.length ? rs.reduce((s, v) => s + v, 0) / ops.length : null,
    maiorSequenciaPerdas: best,
    rMedio: withR.length ? withR.reduce((s, l) => s + resultado(l) / (l.risco as number), 0) / withR.length : null,
    nR: withR.length,
  };
}

// ---------- Análises por ativo, setup, dia da semana e horário ----------

export type Group = {
  key: string;
  /** Lançamentos do grupo. */
  n: number;
  /** Operações que eles representam (um resumo do dia conta pelo número de operações). */
  ops: number;
  dias: number;
  bruto: number;
  resultado: number;
  /** Só operações detalhadas. */
  detalhadas: number;
  wins: number;
  taxa: number | null;
};

/** Agrupa os lançamentos pela chave. Chave nula deixa o lançamento de fora. Do maior resultado ao menor. */
export function groupBy(list: Lanc[], key: (l: Lanc) => string | null): Group[] {
  const map = new Map<string, { g: Group; days: Set<ISODate> }>();
  for (const l of list) {
    const k = key(l);
    if (k === null) continue;
    const e = map.get(k) ?? {
      g: { key: k, n: 0, ops: 0, dias: 0, bruto: 0, resultado: 0, detalhadas: 0, wins: 0, taxa: null },
      days: new Set<ISODate>(),
    };
    e.g.n += 1;
    e.g.ops += opsOf(l);
    e.g.bruto += l.bruto;
    e.g.resultado += resultado(l);
    if (l.kind === "operacao") {
      e.g.detalhadas += 1;
      if (resultado(l) > 0) e.g.wins += 1;
    }
    e.days.add(l.date);
    map.set(k, e);
  }
  return [...map.values()]
    .map(({ g, days }) => ({ ...g, dias: days.size, taxa: g.detalhadas ? (g.wins / g.detalhadas) * 100 : null }))
    .sort((a, b) => b.resultado - a.resultado || a.key.localeCompare(b.key));
}

export const NO_ATIVO = "Sem ativo";
export const NO_SETUP = "Sem setup";
export const byAtivo = (l: Lanc) => l.ativo.trim() || NO_ATIVO;
export const bySetup = (l: Lanc) => l.setup.trim() || NO_SETUP;

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const weekdayLabel = (d: ISODate) => WEEKDAYS[weekday(d)];
export const byWeekday = (l: Lanc) => weekdayLabel(l.date);
/** Horário cheio da operação, como "09h". Resumo do dia e operação sem hora não entram. */
export const byHour = (l: Lanc) => (l.kind === "operacao" && l.time && /^\d{2}:\d{2}$/.test(l.time) ? `${l.time.slice(0, 2)}h` : null);

/** Ordem natural dos dias da semana, de segunda a domingo. */
export const weekdayOrder = (key: string) => (WEEKDAYS.indexOf(key) + 6) % 7;

/** Valores já usados, do mais frequente ao menos, para sugerir ao lançar. */
export function frequent(values: string[], extra: string[] = []): string[] {
  const count = new Map<string, number>();
  for (const v of values.map((x) => x.trim()).filter(Boolean)) count.set(v, (count.get(v) ?? 0) + 1);
  for (const e of extra) if (!count.has(e)) count.set(e, 0);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
}

// ---------- Semanas e meses ----------

export type Bucket = { key: string; start: ISODate; end: ISODate; liquido: number; resultado: number; dias: number };

function bucketOf(list: Lanc[], custos: Custo[], key: string, start: ISODate, end: ISODate): Bucket {
  const r = { from: start, to: end };
  const ls = lancsIn(list, r);
  const t = totalsOf(ls, custosIn(custos, r));
  return { key, start, end, liquido: t.liquido, resultado: t.resultado, dias: t.dias };
}

/** As últimas `count` semanas (de segunda a domingo), terminando na semana de hoje. */
export function weeklyBuckets(list: Lanc[], custos: Custo[], today: ISODate, count = 12): Bucket[] {
  const last = startOfWeek(today);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(last, -7 * (count - 1 - i));
    return bucketOf(list, custos, start, start, addDays(start, 6));
  });
}

/** Os últimos `count` meses, terminando no mês de hoje. */
export function monthlyBuckets(list: Lanc[], custos: Custo[], today: ISODate, count = 12): Bucket[] {
  const lastStart = startOfMonth(today);
  return Array.from({ length: count }, (_, i) => {
    const start = startOfMonth(addMonths(lastStart, -(count - 1 - i)));
    return bucketOf(list, custos, start.slice(0, 7), start, endOfMonth(start));
  });
}

// ---------- Calendário do mês ----------

export type CalendarCell = { date: ISODate | null; day: DayTotal | null };

/** Semanas do mês, de segunda a domingo; só segunda a sexta quando não há lançamento em fim de semana. */
export function monthCalendar(list: Lanc[], month: string): { weeks: CalendarCell[][]; columns: 5 | 7 } {
  const first = `${month}-01`;
  const last = endOfMonth(first);
  const days = new Map(dayTotals(lancsIn(list, { from: first, to: last })).map((d) => [d.date, d]));
  const weekend = [...days.keys()].some((d) => weekday(d) === 0 || weekday(d) === 6);
  const columns = weekend ? 7 : 5;
  const weeks: CalendarCell[][] = [];
  for (let w = startOfWeek(first); w <= last; w = addDays(w, 7)) {
    const row: CalendarCell[] = [];
    for (let i = 0; i < columns; i++) {
      const d = addDays(w, i);
      row.push(d >= first && d <= last ? { date: d, day: days.get(d) ?? null } : { date: null, day: null });
    }
    if (row.some((c) => c.date)) weeks.push(row);
  }
  return { weeks, columns };
}

// ---------- Em reais, imposto e saques ----------

/** Dólar de um mês ("2027-03"): o do mês, senão o último anterior, senão o padrão. */
export function rateOf(rates: Record<string, number>, month: string, fallback: number): number {
  if (rates[month] !== undefined) return rates[month];
  const earlier = Object.keys(rates)
    .filter((m) => m < month)
    .sort();
  return earlier.length ? rates[earlier[earlier.length - 1]] : fallback;
}

/**
 * Líquido em reais, em centavos. O Internacional vale o líquido de cada mês vezes o dólar daquele mês; o Brasil já está em reais.
 * Os itens já vêm filtrados por período e por mercado, mas ainda não convertidos.
 */
export function liquidoBrl(list: Lanc[], custos: Custo[], rates: Record<string, number>, fallback: number): number {
  const months = new Set([...list.map((l) => l.date.slice(0, 7)), ...custos.map((c) => c.date.slice(0, 7))]);
  let total = 0;
  for (const m of months) {
    const net = (mercado: Mercado) =>
      totalsOf(
        list.filter((l) => l.date.startsWith(m) && mercadoOf(l) === mercado),
        custos.filter((c) => c.date.startsWith(m) && mercadoOf(c) === mercado),
      ).liquido;
    total += Math.round(net("internacional") * rateOf(rates, m, fallback)) + net("brasil");
  }
  return total;
}

/** Imposto de referência sobre o líquido em reais; zero quando o período não deu lucro. */
export const taxOf = (brlCents: number, taxRef: number) => (brlCents > 0 ? Math.round(brlCents * taxRef) : 0);

export const sacadoOf = (saques: Saque[]) => saques.reduce((s, x) => s + x.valor, 0);
/** Quanto o saque foi em reais, em centavos: o do Brasil já está em reais; o Internacional vale o dólar do dia. */
export const saqueBrl = (s: Saque) => (mercadoOf(s) === "brasil" ? s.valor : Math.round(s.valor * (s.usdBrl ?? 0)));

/** Todos os dias de um mês, para quem precisa percorrê-lo. */
export const monthDays = (month: string) => daysBetween(`${month}-01`, endOfMonth(`${month}-01`));

// ---------- Mercados: recorte e conversão ----------

export type Scope = {
  /** Moeda em que os números do recorte estão: dólar em Todos e Internacional, reais no Brasil. */
  cur: Moeda;
  /** Lançamentos do recorte, já na moeda `cur` (em Todos, o que era em reais virou dólar pelo dólar do mês). */
  lancs: Lanc[];
  custos: Custo[];
  saques: Saque[];
  /** Os mesmos itens do recorte, como foram lançados, cada um na sua moeda. É o que as listas mostram. */
  rawLancs: Lanc[];
  rawCustos: Custo[];
  rawSaques: Saque[];
};

/** Reais em dólar pelo dólar do mês da data, em centavos. */
export const brlToUsd = (cents: number, date: ISODate, rates: Record<string, number>, fallback: number) =>
  Math.round(cents / rateOf(rates, date.slice(0, 7), fallback));

/** Filtra pelo mercado e, na visão Todos, converte para dólar o que foi lançado em reais, campo a campo. */
export function scopeOf(
  filter: MercadoFilter,
  lancs: Lanc[],
  custos: Custo[],
  saques: Saque[],
  rates: Record<string, number>,
  fallback: number,
): Scope {
  const keep = (x: { mercado?: Mercado }) => filter === "todos" || mercadoOf(x) === filter;
  const rawLancs = lancs.filter(keep);
  const rawCustos = custos.filter(keep);
  const rawSaques = saques.filter(keep);
  if (filter !== "todos")
    return {
      cur: filter === "brasil" ? "BRL" : "USD",
      lancs: rawLancs,
      custos: rawCustos,
      saques: rawSaques,
      rawLancs,
      rawCustos,
      rawSaques,
    };
  const conv = (c: number, date: ISODate) => brlToUsd(c, date, rates, fallback);
  return {
    cur: "USD",
    rawLancs,
    rawCustos,
    rawSaques,
    lancs: rawLancs.map((l) => {
      if (mercadoOf(l) !== "brasil") return l;
      const out: Lanc = { ...l, bruto: conv(l.bruto, l.date), taxas: conv(l.taxas, l.date), mesa: conv(l.mesa, l.date) };
      if (l.risco) out.risco = conv(l.risco, l.date);
      return out;
    }),
    custos: rawCustos.map((c) => (mercadoOf(c) === "brasil" ? { ...c, cents: conv(c.cents, c.date) } : c)),
    saques: rawSaques.map((s) => (mercadoOf(s) === "brasil" ? { ...s, valor: conv(s.valor, s.date) } : s)),
  };
}
