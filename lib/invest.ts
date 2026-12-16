// Regras de investimentos. Um lugar só para cada regra, sem React.
//
// Dinheiro em centavos, como em finance.ts. Quantidade é número com casas decimais (Tesouro Direto vende fração).
//   - Ativo: tem um propósito (reserva, curto ou longo prazo), um titular e um preço atual por unidade.
//   - Movimento: compra, venda ou provento. O preço médio e o lucro saem deles, nunca são digitados.
//   - Preço médio: custo total do que está em carteira dividido pela quantidade. A venda baixa o custo pelo preço médio.
//   - Lucro realizado: o que as vendas deram acima ou abaixo do preço médio. Não realizado: valor de mercado menos custo.
//   - Aporte de Finanças ligado a um ativo vira uma compra, ao preço do dia do pagamento (aporteMovimentos).
//   - Cotação: nesta fase vem dos dados de exemplo, digitada ou do arquivo importado. A cotação automática entra na publicação.

import { addDays, addMonths, endOfMonth, type ISODate } from "./dates";
import { monthOf, shiftMonth, type Owner, type Parcela } from "./finance";

export type AssetClass = "acao" | "fii" | "etf" | "internacional" | "cripto" | "tesouro" | "renda-fixa" | "outro";
export const assetClasses: { value: AssetClass; label: string }[] = [
  { value: "acao", label: "Ações" },
  { value: "fii", label: "FIIs" },
  { value: "etf", label: "ETFs" },
  { value: "internacional", label: "Ações internacionais" },
  { value: "cripto", label: "Cripto" },
  { value: "tesouro", label: "Tesouro Direto" },
  { value: "renda-fixa", label: "Renda fixa" },
  { value: "outro", label: "Outros" },
];
export const classLabel = (c: AssetClass) => assetClasses.find((x) => x.value === c)?.label ?? "Outros";

/**
 * Categoria: como a carteira é dividida no Resumo. O que está marcado como Reserva de emergência entra em Reserva,
 * qualquer que seja o tipo; Tesouro Direto e renda fixa juntam-se em Renda fixa; o resto segue o tipo do ativo.
 * A ordem da lista é fixa e é a das cores do gráfico (a cor acompanha a categoria, nunca o tamanho dela).
 */
export type Category = "reserva" | "renda-fixa" | "acao" | "fii" | "etf" | "internacional" | "cripto" | "outro";
export const categories: { value: Category; label: string }[] = [
  { value: "reserva", label: "Reserva" },
  { value: "renda-fixa", label: "Renda fixa" },
  { value: "acao", label: "Ações" },
  { value: "fii", label: "FIIs" },
  { value: "etf", label: "ETFs" },
  { value: "internacional", label: "Ações internacionais" },
  { value: "cripto", label: "Cripto" },
  { value: "outro", label: "Outros" },
];
export const categoryLabel = (c: Category) => categories.find((x) => x.value === c)?.label ?? "Outros";
export function categoryOf(a: { purpose: Purpose; cls: AssetClass }): Category {
  if (a.purpose === "reserva") return "reserva";
  return a.cls === "tesouro" || a.cls === "renda-fixa" ? "renda-fixa" : a.cls;
}

/** Para que o ativo existe: a reserva, algo que será vendido em semanas ou meses, ou algo que fica. */
export type Purpose = "reserva" | "curto" | "longo";
export const purposes: { value: Purpose; label: string; hint: string }[] = [
  { value: "reserva", label: "Reserva de emergência", hint: "Dinheiro de segurança, com liquidez" },
  { value: "curto", label: "Curto prazo", hint: "Será vendido em semanas ou meses" },
  { value: "longo", label: "Longo prazo", hint: "Sem plano de venda" },
];
export const purposeLabel = (p: Purpose) => purposes.find((x) => x.value === p)?.label ?? p;

export type PricePoint = { date: ISODate; cents: number };

/** Preço de um papel, com o histórico para a oscilação. É também o que a consulta de ativos devolve. */
export type Quote = {
  ticker: string;
  name: string;
  cls: AssetClass;
  /** Preço atual por unidade, em centavos. */
  price: number;
  priceDate: ISODate;
  /** Fechamentos, do mais antigo ao mais novo. O último é o preço atual. */
  history: PricePoint[];
};

export type PriceSource = "manual" | "importado" | "cotacao";

export type Ativo = Quote & {
  id: string;
  purpose: Purpose;
  owner: Owner;
  /** Curto prazo: data prevista para vender. */
  sellBy?: ISODate;
  priceSource: PriceSource;
};

export type MovType = "compra" | "venda" | "provento";
export type ProventoKind = "dividendo" | "jcp" | "rendimento" | "juros";
export const proventoKinds: { value: ProventoKind; label: string }[] = [
  { value: "dividendo", label: "Dividendo" },
  { value: "jcp", label: "Juros sobre capital próprio" },
  { value: "rendimento", label: "Rendimento de FII" },
  { value: "juros", label: "Juros de renda fixa" },
];
export const proventoLabel = (k?: ProventoKind) => proventoKinds.find((x) => x.value === k)?.label ?? "Provento";

export type Movimento = {
  id: string;
  ativoId: string;
  date: ISODate;
  type: MovType;
  /** Compra e venda: quantidade. Provento: 0. */
  qty: number;
  /** Compra e venda: preço por unidade, em centavos. */
  unit: number;
  /** Corretagem e taxas, em centavos. */
  fees: number;
  /** Total da operação, quando vem pronto (provento, aporte de Finanças, arquivo). Sem ele, sai de quantidade e preço. */
  amount?: number;
  kind?: ProventoKind;
  origin?: "manual" | "importado" | "financas";
};

/** Quanto a operação movimenta: compra com taxas, venda sem as taxas, ou o provento recebido. */
export function cashOf(m: Movimento): number {
  if (m.amount !== undefined) return m.amount;
  const gross = Math.round(m.qty * m.unit);
  return m.type === "compra" ? gross + m.fees : m.type === "venda" ? gross - m.fees : 0;
}

const order = { compra: 0, provento: 1, venda: 2 } as const;
const byDate = (a: Movimento, b: Movimento) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || a.id.localeCompare(b.id);
export const sortMovs = (movs: Movimento[]) => [...movs].sort(byDate);

// ---------- Posição de um ativo ----------

export type Position = {
  qty: number;
  /** Custo do que está em carteira. */
  cost: number;
  /** Preço médio por unidade, em centavos. */
  avg: number;
  /** Lucro das vendas até a data. */
  realized: number;
  /** Proventos recebidos até a data. */
  proventos: number;
};

/** Posição do ativo numa data, pelo preço médio. Recebe só os movimentos desse ativo. */
export function positionOf(movs: Movimento[], d: ISODate): Position {
  let q = 0;
  let c = 0;
  let realized = 0;
  let prov = 0;
  for (const m of sortMovs(movs.filter((x) => x.date <= d))) {
    if (m.type === "compra") {
      q += m.qty;
      c += cashOf(m);
    } else if (m.type === "venda") {
      const sold = Math.min(m.qty, q);
      if (sold <= 0 || m.qty <= 0) continue;
      const avg = c / q;
      realized += cashOf(m) * (sold / m.qty) - avg * sold;
      c -= avg * sold;
      q -= sold;
    } else prov += cashOf(m);
    if (q < 1e-9) {
      q = 0;
      c = 0;
    }
  }
  return { qty: q, cost: Math.round(c), avg: q > 0 ? c / q : 0, realized: Math.round(realized), proventos: prov };
}

/** Preço do papel numa data: o último fechamento até ela; de hoje em diante, o preço atual. */
export function priceAt(q: Pick<Quote, "price" | "priceDate" | "history">, d: ISODate): number {
  if (d >= q.priceDate) return q.price;
  for (let i = q.history.length - 1; i >= 0; i--) if (q.history[i].date <= d) return q.history[i].cents;
  return q.history[0]?.cents ?? q.price;
}

// ---------- Carteira numa data ----------

export type Row = { ativo: Ativo; pos: Position; price: number; value: number; pl: number; plPct: number | null };

/** Cada ativo com posição, valor de mercado e lucro não realizado na data. */
export function rowsAt(ativos: Ativo[], movs: Movimento[], d: ISODate): Row[] {
  return ativos.map((ativo) => {
    const pos = positionOf(
      movs.filter((m) => m.ativoId === ativo.id),
      d,
    );
    const price = priceAt(ativo, d);
    const value = Math.round(pos.qty * price);
    const pl = value - pos.cost;
    return { ativo, pos, price, value, pl, plPct: pos.cost > 0 ? (pl / pos.cost) * 100 : null };
  });
}

export type Totals = { value: number; cost: number; pl: number; plPct: number | null; realized: number; proventos: number };
export function totalsOf(rows: Row[]): Totals {
  const value = rows.reduce((s, r) => s + r.value, 0);
  const cost = rows.reduce((s, r) => s + r.pos.cost, 0);
  return {
    value,
    cost,
    pl: value - cost,
    plPct: cost > 0 ? ((value - cost) / cost) * 100 : null,
    realized: rows.reduce((s, r) => s + r.pos.realized, 0),
    proventos: rows.reduce((s, r) => s + r.pos.proventos, 0),
  };
}

/** Soma o valor de mercado por uma chave (propósito, categoria ou titular). */
export function groupValue<K extends string>(rows: Row[], key: (r: Row) => K) {
  const map = new Map<K, number>();
  for (const r of rows) if (r.value > 0) map.set(key(r), (map.get(key(r)) ?? 0) + r.value);
  return map;
}

/** Quanto cada categoria pesa na carteira, na ordem fixa de `categories`. Só entram as que têm valor. */
export function categoryShares(rows: Row[]): { category: Category; label: string; value: number; share: number }[] {
  const by = groupValue(rows, (r) => categoryOf(r.ativo));
  const total = [...by.values()].reduce((s, v) => s + v, 0);
  return categories
    .filter((c) => by.has(c.value))
    .map((c) => ({
      category: c.value,
      label: c.label,
      value: by.get(c.value) ?? 0,
      share: total > 0 ? ((by.get(c.value) ?? 0) / total) * 100 : 0,
    }));
}

// ---------- De onde vem o valor de um ativo ----------

/**
 * Aporte, proventos e valorização de um ativo: tudo o que ele já é, dividido pela origem.
 *   - aportado: soma de todas as compras, com taxas.
 *   - proventos: o que ele pagou.
 *   - valorização: lucro não realizado mais o das vendas (negativa quando o ativo perdeu valor).
 *   - total: aportado + proventos + valorização = valor de mercado + o que as vendas devolveram + proventos.
 */
export type Composicao = {
  aportado: number;
  proventos: number;
  valorizacao: number;
  total: number;
  retorno: number;
  retornoPct: number | null;
};

export function composicaoOf(r: Row, movs: Movimento[], d: ISODate): Composicao | null {
  const aportado = movs.filter((m) => m.ativoId === r.ativo.id && m.type === "compra" && m.date <= d).reduce((s, m) => s + cashOf(m), 0);
  if (aportado <= 0) return null;
  const proventos = r.pos.proventos;
  const valorizacao = r.pl + r.pos.realized;
  const retorno = proventos + valorizacao;
  return { aportado, proventos, valorizacao, total: aportado + retorno, retorno, retornoPct: (retorno / aportado) * 100 };
}

// ---------- Oscilação por período ----------

export type Period = "1s" | "1m" | "3m" | "6m" | "12m" | "ano";
export const periods: { value: Period; label: string }[] = [
  { value: "1s", label: "1 semana" },
  { value: "1m", label: "1 mês" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "12m", label: "12 meses" },
  { value: "ano", label: "No ano" },
];

export function periodStart(p: Period, today: ISODate): ISODate {
  switch (p) {
    case "1s":
      return addDays(today, -7);
    case "1m":
      return addMonths(today, -1);
    case "3m":
      return addMonths(today, -3);
    case "6m":
      return addMonths(today, -6);
    case "12m":
      return addMonths(today, -12);
    case "ano":
      return `${Number(today.slice(0, 4)) - 1}-12-31`;
  }
}

/** Quanto o preço variou no período, em %. Vazio quando o histórico não chega tão longe. */
export function variation(q: Pick<Quote, "price" | "priceDate" | "history">, p: Period, today: ISODate): number | null {
  const start = periodStart(p, today);
  const first = q.history[0]?.date;
  if (!first || first > start) return null;
  const base = priceAt(q, start);
  return base > 0 ? (q.price / base - 1) * 100 : null;
}

// ---------- Aportes, proventos e evolução ----------

export const movsInMonth = (movs: Movimento[], month: string) => movs.filter((m) => monthOf(m.date) === month);
/** O que foi comprado no mês: o aporte na carteira. */
export const aporteOfMonth = (movs: Movimento[], month: string) =>
  movsInMonth(movs, month)
    .filter((m) => m.type === "compra")
    .reduce((s, m) => s + cashOf(m), 0);
export const proventosOfMonth = (movs: Movimento[], month: string) =>
  movsInMonth(movs, month)
    .filter((m) => m.type === "provento")
    .reduce((s, m) => s + cashOf(m), 0);

export type CarteiraPoint = { month: string; value: number; cost: number };

/** Valor de mercado e custo da carteira no fim de cada mês, até hoje. */
export function carteiraSeries(ativos: Ativo[], movs: Movimento[], endMonth: string, count: number, today: ISODate): CarteiraPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(endMonth, i - (count - 1));
    const end = endOfMonth(`${month}-01`);
    const t = totalsOf(rowsAt(ativos, movs, end < today ? end : today));
    return { month, value: t.value, cost: t.cost };
  });
}

/** Aportes de Finanças ligados a um ativo viram compras, ao preço do dia do pagamento. */
export function aporteMovimentos(parcelas: Parcela[], ativos: Ativo[]): Movimento[] {
  const out: Movimento[] = [];
  for (const p of parcelas) {
    if (!p.ativoId || !p.paidOn) continue;
    const a = ativos.find((x) => x.id === p.ativoId);
    if (!a) continue;
    const unit = priceAt(a, p.paidOn);
    out.push({
      id: `fin:${p.key}`,
      ativoId: a.id,
      date: p.paidOn,
      type: "compra",
      qty: Math.round((p.cents / unit) * 1e6) / 1e6,
      unit,
      fees: 0,
      amount: p.cents,
      origin: "financas",
    });
  }
  return out;
}

/** Os movimentos lançados aqui mais os que vêm dos aportes de Finanças. */
export const buildMovimentos = (parcelas: Parcela[], ativos: Ativo[], stored: Movimento[]) => [
  ...stored,
  ...aporteMovimentos(parcelas, ativos),
];

/** Quantidade em carteira, de cada ativo, depois de aplicar os movimentos até a data. */
export const qtyOf = (movs: Movimento[], ativoId: string, d: ISODate) =>
  positionOf(
    movs.filter((m) => m.ativoId === ativoId),
    d,
  ).qty;

/**
 * O que um preço novo muda num papel: entra no histórico (trocando o do mesmo dia) e, se for o mais recente, vira o preço atual.
 * Uma regra só, usada pela tela e pelo servidor (que refaz a conta em cima do que está no banco, para não apagar o que outro
 * aparelho gravou).
 */
export function priceUpdate(cur: Pick<Quote, "price" | "priceDate" | "history">, cents: number, date: ISODate) {
  const history = [...cur.history.filter((h) => h.date !== date), { date, cents }].sort((x, y) => x.date.localeCompare(y.date));
  return date >= cur.priceDate
    ? { history, price: cents, priceDate: date, current: true }
    : { history, price: cur.price, priceDate: cur.priceDate, current: false };
}

/** O ativo com um preço novo (ver `priceUpdate`). */
export function withPrice(a: Ativo, cents: number, date: ISODate, source: PriceSource = "manual"): Ativo {
  const u = priceUpdate(a, cents, date);
  return u.current
    ? { ...a, history: u.history, price: u.price, priceDate: u.priceDate, priceSource: source }
    : { ...a, history: u.history };
}

/** "0,25", "100" ou "1.200,5" para número. Vazio ou inválido vira null. */
export function parseQty(text: string): number | null {
  const t = text.trim().replace(/\s/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
}
