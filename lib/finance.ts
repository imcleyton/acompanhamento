// Regras de finanças da casa. Um lugar só para cada regra, sem React.
//
// Dinheiro em centavos (números inteiros): somar parcelas nunca deixa 1 centavo de diferença.
// Duas leituras do mesmo lançamento:
//   - caixa: o que entra e sai da conta, no dia do vencimento (a fatura do cartão sai inteira no vencimento dela);
//   - DRE (competência): o resultado do mês, em que cada parcela cai no mês dela, e aporte, principal
//     de financiamento e compra de bem ficam de fora, porque mudam o patrimônio e não o resultado.

import { addDays, addMonths, diffDays, endOfMonth, formatShort, type ISODate } from "./dates";
import { brlc } from "./format";
import type { Person } from "./mock";

// ---------- Quem e o quê ----------

export type Owner = "Casa" | Person;
export const owners: Owner[] = ["Casa", "Cleyton", "Camila"];

export type GroupId = "receita" | "fixa" | "variavel" | "lazer" | "financeira" | "fora";
export const groupLabel: Record<GroupId, string> = {
  receita: "Receitas",
  fixa: "Despesas fixas",
  variavel: "Despesas variáveis",
  lazer: "Lazer",
  financeira: "Despesas financeiras",
  fora: "Fora do resultado",
};
export const expenseGroups: GroupId[] = ["fixa", "variavel", "lazer", "financeira"];

/** `system` marca categorias que o sistema usa sozinho e que não aparecem na escolha manual. */
export type Category = { id: string; label: string; group: GroupId; system?: boolean };

export const categories: Category[] = [
  { id: "salario", label: "Salário", group: "receita" },
  { id: "mesa", label: "Retirada da mesa", group: "receita" },
  { id: "dividendos", label: "Dividendos", group: "receita" },
  { id: "outras-receitas", label: "Outras receitas", group: "receita" },
  { id: "moradia", label: "Moradia", group: "fixa" },
  { id: "contas", label: "Contas da casa", group: "fixa" },
  { id: "saude", label: "Saúde", group: "fixa" },
  { id: "educacao", label: "Educação", group: "fixa" },
  { id: "assinaturas", label: "Assinaturas", group: "fixa" },
  { id: "seguros", label: "Seguros e impostos", group: "fixa" },
  { id: "imposto-mesa", label: "Imposto sobre a mesa", group: "fixa" },
  { id: "mercado", label: "Mercado", group: "variavel" },
  { id: "transporte", label: "Transporte", group: "variavel" },
  { id: "compras", label: "Compras", group: "variavel" },
  { id: "manutencao", label: "Manutenção de bens", group: "variavel" },
  { id: "outras-despesas", label: "Outras despesas", group: "variavel" },
  { id: "restaurantes", label: "Restaurantes", group: "lazer" },
  { id: "lazer", label: "Lazer e viagens", group: "lazer" },
  { id: "tarifas", label: "Tarifas e juros", group: "financeira" },
  { id: "juros-financiamento", label: "Juros de financiamento", group: "financeira", system: true },
  { id: "aporte-reserva", label: "Aporte na reserva", group: "fora" },
  { id: "aporte-investimento", label: "Aporte em investimentos", group: "fora" },
  { id: "compra-bem", label: "Compra de bem", group: "fora" },
  { id: "amortizacao", label: "Amortização de financiamento", group: "fora", system: true },
  { id: "financiamento", label: "Financiamento", group: "fora", system: true },
  { id: "fatura", label: "Fatura do cartão", group: "fora", system: true },
];

export const categoryOf = (id: string): Category => categories.find((c) => c.id === id) ?? { id, label: id, group: "variavel" };
/** Categorias que a pessoa pode escolher: receitas para o que entra, o resto para o que sai. */
export const pickable = (kind: Kind) =>
  categories.filter((c) => !c.system && (kind === "receber" ? c.group === "receita" : c.group !== "receita"));

/** Bens que podem receber manutenção. A ligação com o Patrimônio vem quando essa tela existir. */
export const assets = ["Imóvel", "Veículo", "Outro bem"];

// ---------- Lançamentos ----------

export type Kind = "pagar" | "receber";
/** À vista (uma parcela), parcelado (valor cheio dividido) ou todo mês (valor fixo que se repete). */
export type Mode = "avista" | "parcelado" | "mensal";

export type Card = { id: string; name: string; owner: Owner; closingDay: number; dueDay: number };

/**
 * Uma parcela ou um mês de um título que difere do resto: foi editado só ele, ou foi excluído só ele.
 * Guarda só o que mudou, para que uma edição de "todas" ainda alcance o que não foi mexido.
 */
export type Exception = {
  skipped?: boolean;
  description?: string;
  category?: string;
  owner?: Owner;
  cents?: number;
  /** Vencimento próprio da parcela. Não vale no cartão, onde o vencimento é o da fatura. */
  due?: ISODate;
  /** Desconto, juros e taxa deste pagamento, em centavos (só valores acima de zero são guardados). No à vista ficam na parcela 1. */
  discount?: number;
  interest?: number;
  fee?: number;
};

/** Desconto, juros e taxa de um pagamento, em centavos. */
export type Adjust = { discount: number; interest: number; fee: number };

/** Como uma conta "todo mês" passa a ser a partir de um mês: o que mudou nela e a data desse mês. */
export type Step = {
  description: string;
  category: string;
  owner: Owner;
  cents: number;
  date: ISODate;
  asset?: string;
  ativoId?: string;
};

/**
 * O título financeiro: o que foi comprado ou combinado, com o valor cheio e os dados das parcelas.
 * As parcelas nascem dele (titleParcelas) e só o que foi pago é guardado.
 */
export type Titulo = {
  id: string;
  kind: Kind;
  description: string;
  category: string;
  owner: Owner;
  mode: Mode;
  /** À vista: o valor. Parcelado: o valor cheio das parcelas que faltam. Todo mês: o valor de cada mês. */
  cents: number;
  /** Parcelado: total de parcelas da compra. */
  count: number;
  /** Parcelado: número da primeira parcela que o sistema acompanha (1 numa compra nova; maior ao importar uma fatura). */
  from: number;
  /** Data da compra (no cartão) ou do vencimento. */
  start: ISODate;
  /** Todo mês: último mês, ou vazio se não tem fim. */
  until?: ISODate;
  cardId?: string;
  /** No cartão: mês da fatura em que a primeira parcela entra, quando não dá para deduzir da data da compra. */
  faturaMonth?: string;
  /** Pagamento por número da parcela. No cartão, quem se paga é a fatura. */
  paid: Record<number, ISODate>;
  /** Bem a que a manutenção se refere. */
  asset?: string;
  /** Aporte: ativo em que o dinheiro foi aplicado. O aporte pago vira uma compra em Investimentos. */
  ativoId?: string;
  /** Saque do Trading que originou este lançamento (a retirada da mesa e o imposto dela). Cada saque entra uma vez. */
  saqueId?: string;
  /** Parcelas ou meses editados ou excluídos um a um, pelo número da parcela. */
  exceptions?: Record<number, Exception>;
  /** Só em "todo mês": mudanças que valem a partir de um mês e seguem até a próxima mudança. A chave é o número do mês. */
  steps?: Record<number, Step>;
};

export type Financiamento = {
  id: string;
  description: string;
  owner: Owner;
  asset?: string;
  /** Valor financiado, em centavos. */
  principal: number;
  /** Taxa ao mês, como fração (0,0085 = 0,85%). */
  rate: number;
  count: number;
  first: ISODate;
  paid: Record<number, ISODate>;
};

export type Line = { category: string; cents: number };

/** Uma parcela de verdade: um valor, um vencimento e um mês de competência. */
export type Parcela = {
  key: string;
  tituloId: string;
  financingId?: string;
  kind: Kind;
  description: string;
  owner: Owner;
  category: string;
  mode: Mode;
  n: number;
  count: number | null;
  due: ISODate;
  competencia: string;
  purchase?: ISODate;
  cents: number;
  paidOn?: ISODate;
  cardId?: string;
  asset?: string;
  ativoId?: string;
  /** Como a parcela entra no DRE. Parcela de financiamento tem duas linhas: juros e principal. */
  lines: Line[];
  /**
   * Quando o pagamento teve desconto, juros ou taxa: o valor de antes dos ajustes (`base`) e os três valores.
   * `cents` já é o que de fato sai da conta (ou entra nela).
   */
  adj?: Adjust & { base: number };
};

// ---------- Datas e dinheiro ----------

const pad = (n: number) => String(n).padStart(2, "0");
export const monthOf = (iso: string) => iso.slice(0, 7);
/** Soma meses a um mês "2027-03". */
export const shiftMonth = (ym: string, n: number) => addMonths(`${ym}-01`, n).slice(0, 7);
const dayIn = (ym: string, day: number) => `${ym}-${pad(Math.min(day, Number(endOfMonth(`${ym}-01`).slice(8))))}`;

/** Divide o total em n parcelas sem perder centavo: as primeiras levam o que sobra. */
export function splitCents(total: number, n: number): number[] {
  const base = Math.floor(total / n);
  const rest = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Lê "1.234,56", "49,9", "R$ 49.90" ou "1234" e devolve centavos; null se não for um valor. */
export function parseMoney(text: string): number | null {
  let s = text.replace(/R\$|\s/g, "");
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!s || !/^[\d.,]+$/.test(s)) return null;
  const hasDot = s.includes(".");
  const hasComma = s.includes(",");
  if (hasDot && hasComma) {
    // O último separador é o decimal.
    const dec = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : ".";
    const thousands = dec === "," ? "." : ",";
    s = s.split(thousands).join("").replace(dec, ".");
  } else if (hasComma) {
    if ((s.match(/,/g) ?? []).length > 1) s = s.split(",").join("");
    else s = s.replace(",", ".");
  } else if (hasDot) {
    // "1.234" é mil duzentos e trinta e quatro; "49.90" é quarenta e nove e noventa.
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.split(".").join("");
    else if ((s.match(/\./g) ?? []).length > 1) return null;
  }
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  const c = Math.round(v * 100);
  return neg ? -c : c;
}

// ---------- Desconto, juros e taxa ----------
//
// O valor do lançamento é o "cheio", de antes dos ajustes. Em um pagamento (uma conta, uma parcela ou um mês):
//   - a pagar:   sai da conta  valor − desconto + juros + taxa;
//   - a receber: entra na conta valor − desconto + juros − taxa.
// No resultado (DRE) cada centavo entra em um lugar só: o desconto abate a própria categoria; os juros e a taxa de uma conta a
// pagar vão para Despesas financeiras (Tarifas e juros); numa conta a receber, o juros soma à própria receita e a taxa é a
// despesa financeira. Assim o total das despesas bate com o que saiu da conta.

/** Id da categoria onde juros e taxas pagos entram no DRE. */
export const TARIFAS = "tarifas";

export const noAdjust: Adjust = { discount: 0, interest: 0, fee: 0 };
export const hasAdjust = (a?: Partial<Adjust> | null) => !!a && ((a.discount ?? 0) > 0 || (a.interest ?? 0) > 0 || (a.fee ?? 0) > 0);

/** Só o que é resultado do mês aceita ajuste: aporte, compra de bem e afins têm o próprio caminho e ficam de fora. */
export const adjustable = (category: string) => categoryOf(category).group !== "fora";

/** Os três valores de uma exceção, ou nada se não há ajuste. */
export function adjustOf(ex?: Partial<Adjust> | null): Adjust | undefined {
  if (!hasAdjust(ex)) return undefined;
  return { discount: ex?.discount ?? 0, interest: ex?.interest ?? 0, fee: ex?.fee ?? 0 };
}

/** Só os valores acima de zero, como ficam guardados na exceção. */
export function adjustFields(a?: Partial<Adjust> | null): Partial<Adjust> {
  const out: Partial<Adjust> = {};
  if ((a?.discount ?? 0) > 0) out.discount = a?.discount;
  if ((a?.interest ?? 0) > 0) out.interest = a?.interest;
  if ((a?.fee ?? 0) > 0) out.fee = a?.fee;
  return out;
}

/** O que de fato sai (ou entra) da conta. */
export function adjustedCents(kind: Kind, base: number, a: Adjust): number {
  return Math.max(0, base - a.discount + a.interest + (kind === "pagar" ? a.fee : -a.fee));
}

/** As linhas do DRE de um pagamento com ajuste: a categoria e, se houver, as Tarifas e juros. A soma bate com `adjustedCents`. */
export function adjustedLines(kind: Kind, category: string, base: number, a: Adjust): Line[] {
  const main = kind === "pagar" ? base - a.discount : base - a.discount + a.interest;
  const tarifas = kind === "pagar" ? a.interest + a.fee : a.fee;
  const out: Line[] = [{ category, cents: Math.max(0, main) }];
  if (tarifas > 0) out.push({ category: TARIFAS, cents: tarifas });
  return out;
}

export type AdjustErrors = Partial<Record<keyof Adjust, string>>;
/** O que não faz sentido: desconto maior que o valor, ou taxa maior que o que se recebe. */
export function checkAdjust(kind: Kind, base: number, a: Adjust): AdjustErrors {
  const out: AdjustErrors = {};
  if (a.discount > base) out.discount = "O desconto não pode ser maior que o valor.";
  if (kind === "receber" && a.fee > Math.max(0, base - a.discount) + a.interest)
    out.fee = "A taxa não pode ser maior que o valor recebido.";
  return out;
}

/** O valor de antes dos ajustes de uma parcela. */
export const baseCents = (p: Pick<Parcela, "cents" | "adj">) => p.adj?.base ?? p.cents;

/** Em uma frase: "valor R$ 100,00 − desconto R$ 44,00 + juros R$ 10,00". Vazio se a parcela não teve ajuste. */
export function adjustNote(p: Pick<Parcela, "kind" | "adj">): string {
  const a = p.adj;
  if (!a) return "";
  const parts = [`valor ${brlc(a.base)}`];
  if (a.discount > 0) parts.push(`− desconto ${brlc(a.discount)}`);
  if (a.interest > 0) parts.push(`+ juros ${brlc(a.interest)}`);
  if (a.fee > 0) parts.push(`${p.kind === "pagar" ? "+" : "−"} taxa ${brlc(a.fee)}`);
  return parts.join(" ");
}

export type AdjustSummary = {
  /** O efeito de cada um no resultado do mês, com sinal: economia (+) ou o que se perdeu (−). */
  discount: number;
  interest: number;
  fee: number;
  /** A soma dos três. */
  net: number;
  /** Quantos pagamentos do mês tiveram ajuste. */
  count: number;
};

/** Os descontos, juros e taxas do mês (por competência). É só uma leitura: o que está aqui já está dentro do resultado e do caixa. */
export function adjustSummary(parcelas: Parcela[], month: string): AdjustSummary {
  const out: AdjustSummary = { discount: 0, interest: 0, fee: 0, net: 0, count: 0 };
  for (const p of parcelas) {
    if (p.competencia !== month || !p.adj) continue;
    const pagar = p.kind === "pagar";
    out.discount += pagar ? p.adj.discount : -p.adj.discount;
    out.interest += pagar ? -p.adj.interest : p.adj.interest;
    out.fee -= p.adj.fee;
    out.count += 1;
  }
  out.net = out.discount + out.interest + out.fee;
  return out;
}

// ---------- Cartão ----------

/** Mês da fatura em que uma compra entra: depois do fechamento, vai para a fatura do mês seguinte. */
export function firstFaturaMonth(card: Card, purchase: ISODate) {
  const ym = monthOf(purchase);
  return Number(purchase.slice(8)) > card.closingDay ? shiftMonth(ym, 1) : ym;
}
export const faturaCloses = (card: Card, ym: string) => dayIn(ym, card.closingDay);
/** A fatura de um mês vence no mesmo mês se o vencimento vem depois do fechamento, senão no mês seguinte. */
export const faturaDue = (card: Card, ym: string) => dayIn(card.dueDay > card.closingDay ? ym : shiftMonth(ym, 1), card.dueDay);

// ---------- Parcelas de um título ----------

/** Todas as parcelas do título. Os títulos "todo mês" geram parcelas até o horizonte. */
export function titleParcelas(t: Titulo, cards: Card[], horizon: ISODate): Parcela[] {
  const card = t.cardId ? cards.find((c) => c.id === t.cardId) : undefined;
  const parcelado = t.mode === "parcelado";
  const total = parcelado ? Math.max(1, t.count - t.from + 1) : 1;
  const split = parcelado ? splitCents(t.cents, total) : [t.cents];
  const out: Parcela[] = [];

  // As mudanças "a partir de um mês", da mais antiga para a mais nova.
  const steps = Object.entries(t.steps ?? {})
    .map(([k, s]) => ({ n: Number(k), s }))
    .sort((a, b) => a.n - b.n);

  for (let j = 0; j < (t.mode === "mensal" ? 600 : total); j++) {
    const n = parcelado ? t.from + j : t.mode === "mensal" ? j + 1 : 1;
    const ruleDate = t.mode === "mensal" ? addMonths(t.start, j) : t.start;
    // O "até" corta pelas datas da regra; a mudança a partir de um mês só troca o que vem depois dela.
    if (t.mode === "mensal" && t.until && ruleDate > t.until) break;
    const step = t.mode === "mensal" ? steps.filter((x) => x.n <= n).pop() : undefined;
    const date = step ? addMonths(step.s.date, n - step.n) : ruleDate;

    let due: ISODate;
    let competencia: string;
    if (card) {
      const first = t.mode === "mensal" ? firstFaturaMonth(card, date) : (t.faturaMonth ?? firstFaturaMonth(card, t.start));
      competencia = parcelado ? shiftMonth(first, j) : first;
      due = faturaDue(card, competencia);
    } else {
      due = parcelado ? addMonths(t.start, j) : date;
      competencia = monthOf(due);
    }
    if (t.mode === "mensal" && due > horizon) break;

    const ex = t.exceptions?.[n];
    if (ex?.skipped) continue;
    // Uma parcela com vencimento próprio sai do vencimento da regra; no cartão o vencimento é sempre o da fatura.
    if (!card && ex?.due) {
      due = ex.due;
      competencia = monthOf(due);
    }
    const cents = ex?.cents ?? (step ? step.s.cents : (split[j] ?? t.cents));
    const category = ex?.category ?? step?.s.category ?? t.category;
    const adj = adjustable(category) ? adjustOf(ex) : undefined;
    out.push({
      key: `${t.id}:${n}`,
      tituloId: t.id,
      kind: t.kind,
      description: ex?.description ?? step?.s.description ?? t.description,
      owner: ex?.owner ?? step?.s.owner ?? t.owner,
      category,
      mode: t.mode,
      n,
      count: parcelado ? t.count : null,
      due,
      competencia,
      purchase: card ? (t.mode === "mensal" ? date : t.start) : undefined,
      cents: adj ? adjustedCents(t.kind, cents, adj) : cents,
      paidOn: t.paid[n],
      cardId: t.cardId,
      asset: step ? step.s.asset : t.asset,
      ativoId: step ? step.s.ativoId : t.ativoId,
      lines: adj ? adjustedLines(t.kind, category, cents, adj) : [{ category, cents }],
      ...(adj ? { adj: { base: cents, ...adj } } : {}),
    });
  }
  return out;
}

// ---------- Financiamento ----------

/** Parcela da tabela Price, em centavos. */
export function pmtCents(principal: number, rate: number, n: number) {
  if (rate === 0) return Math.round(principal / n);
  return Math.round((principal * rate) / (1 - Math.pow(1 + rate, -n)));
}

/** Taxa ao mês que faz o valor financiado virar essa parcela em n meses (bisseção); null se os números não fecham. */
export function rateFromPayment(principal: number, n: number, pmt: number): number | null {
  if (principal <= 0 || n < 1 || pmt <= 0 || pmt * n < principal) return null;
  if (Math.abs(pmt * n - principal) < n) return 0;
  const f = (r: number) => (principal * r) / (1 - Math.pow(1 + r, -n)) - pmt;
  let lo = 0;
  let hi = 0.5;
  if (f(hi) < 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export type FinStep = { n: number; due: ISODate; cents: number; juros: number; amortizacao: number; saldo: number; paidOn?: ISODate };

/** Tabela do financiamento: em cada parcela, quanto é juros e quanto abate a dívida. A última acerta os centavos. */
export function financingSchedule(f: Financiamento): FinStep[] {
  const pmt = pmtCents(f.principal, f.rate, f.count);
  let saldo = f.principal;
  const steps: FinStep[] = [];
  for (let n = 1; n <= f.count; n++) {
    const juros = Math.round(saldo * f.rate);
    const amortizacao = n === f.count ? saldo : pmt - juros;
    saldo -= amortizacao;
    steps.push({ n, due: addMonths(f.first, n - 1), cents: amortizacao + juros, juros, amortizacao, saldo, paidOn: f.paid[n] });
  }
  return steps;
}

export function financingParcelas(f: Financiamento): Parcela[] {
  return financingSchedule(f).map((s) => ({
    key: `${f.id}:${s.n}`,
    tituloId: f.id,
    financingId: f.id,
    kind: "pagar",
    description: f.description,
    owner: f.owner,
    category: "financiamento",
    mode: "parcelado",
    n: s.n,
    count: f.count,
    due: s.due,
    competencia: monthOf(s.due),
    cents: s.cents,
    paidOn: s.paidOn,
    asset: f.asset,
    lines: [
      { category: "juros-financiamento", cents: s.juros },
      { category: "amortizacao", cents: s.amortizacao },
    ],
  }));
}

export type FinancingState = {
  steps: FinStep[];
  paidCount: number;
  /** Dívida que ainda falta pagar: o valor financiado menos o que as parcelas pagas abateram. */
  saldo: number;
  amortizedPct: number;
  next?: FinStep;
  jurosPagos: number;
};

export function financingState(f: Financiamento): FinancingState {
  const steps = financingSchedule(f);
  const done = steps.filter((s) => s.paidOn);
  const saldo = f.principal - done.reduce((s, x) => s + x.amortizacao, 0);
  return {
    steps,
    paidCount: done.length,
    saldo,
    amortizedPct: f.principal ? ((f.principal - saldo) / f.principal) * 100 : 0,
    next: steps.find((s) => !s.paidOn),
    jurosPagos: done.reduce((s, x) => s + x.juros, 0),
  };
}

// ---------- Tudo junto ----------

export type FinanceData = {
  cards: Card[];
  titulos: Titulo[];
  financiamentos: Financiamento[];
  /** Fatura paga: chave "cartão:mês" e a data do pagamento. */
  faturasPagas: Record<string, ISODate>;
};

/** Até onde as parcelas "todo mês" são geradas. */
export const HORIZON: ISODate = "2028-12-31";
export const MONTH_MIN = "2026-10";
export const MONTH_MAX = "2028-12";

export function buildParcelas(d: Pick<FinanceData, "cards" | "titulos" | "financiamentos">): Parcela[] {
  return [...d.titulos.flatMap((t) => titleParcelas(t, d.cards, HORIZON)), ...d.financiamentos.flatMap(financingParcelas)].sort(
    (a, b) => a.due.localeCompare(b.due) || a.description.localeCompare(b.description),
  );
}

export type Fatura = {
  key: string;
  cardId: string;
  month: string;
  closes: ISODate;
  due: ISODate;
  cents: number;
  paidOn?: ISODate;
  parcelas: Parcela[];
};

/** Junta o que entrou em cada cartão, mês a mês: a fatura é o que sai da conta. */
export function buildFaturas(parcelas: Parcela[], cards: Card[], paid: Record<string, ISODate>): Fatura[] {
  const map = new Map<string, Fatura>();
  for (const p of parcelas) {
    const card = cards.find((c) => c.id === p.cardId);
    if (!card) continue;
    const key = `${card.id}:${p.competencia}`;
    let f = map.get(key);
    if (!f) {
      f = {
        key,
        cardId: card.id,
        month: p.competencia,
        closes: faturaCloses(card, p.competencia),
        due: faturaDue(card, p.competencia),
        cents: 0,
        paidOn: paid[key],
        parcelas: [],
      };
      map.set(key, f);
    }
    f.cents += p.cents;
    f.parcelas.push(p);
  }
  return [...map.values()].sort((a, b) => a.due.localeCompare(b.due) || a.cardId.localeCompare(b.cardId));
}

// ---------- Contas a pagar e a receber (caixa) ----------

/** Uma linha de "a pagar e a receber": uma parcela fora do cartão ou a fatura inteira de um cartão. */
export type CashRow = {
  key: string;
  type: "parcela" | "fatura";
  /** Chave da parcela ou da fatura, para marcar como paga. */
  ref: string;
  kind: Kind;
  description: string;
  detail: string;
  owner: Owner;
  category: string;
  due: ISODate;
  cents: number;
  paidOn?: ISODate;
  asset?: string;
};

export function parcelaDetail(p: Parcela) {
  const base = p.count ? `Parcela ${p.n} de ${p.count}` : p.mode === "mensal" ? "Todo mês" : "";
  return [base, adjustNote(p)].filter(Boolean).join(" · ");
}

export function cashRows(parcelas: Parcela[], faturas: Fatura[], cards: Card[]): CashRow[] {
  const rows: CashRow[] = parcelas
    .filter((p) => !p.cardId)
    .map((p) => ({
      key: p.key,
      type: "parcela",
      ref: p.key,
      kind: p.kind,
      description: p.description,
      detail: p.financingId ? `${parcelaDetail(p)} · juros ${brlc(p.lines[0].cents)}` : parcelaDetail(p),
      owner: p.owner,
      category: p.category,
      due: p.due,
      cents: p.cents,
      paidOn: p.paidOn,
      asset: p.asset,
    }));
  for (const f of faturas) {
    const card = cards.find((c) => c.id === f.cardId);
    rows.push({
      key: `fatura:${f.key}`,
      type: "fatura",
      ref: f.key,
      kind: "pagar",
      description: `Fatura ${card?.name ?? "do cartão"}`,
      detail: `${f.parcelas.length} ${f.parcelas.length === 1 ? "lançamento" : "lançamentos"} · fecha em ${formatShort(f.closes)}`,
      owner: card?.owner ?? "Casa",
      category: "fatura",
      due: f.due,
      cents: f.cents,
      paidOn: f.paidOn,
    });
  }
  return rows.sort((a, b) => a.due.localeCompare(b.due) || a.description.localeCompare(b.description));
}

export type SituationId = "paga" | "atrasada" | "hoje" | "proxima" | "aberta";
export type Situation = { id: SituationId; label: string; chip: string };

/** Em que pé está uma conta: paga, atrasada, vence hoje, vence nos próximos 7 dias ou em aberto. */
export function situationOf(row: { kind: Kind; due: ISODate; paidOn?: ISODate }, today: ISODate): Situation {
  const rec = row.kind === "receber";
  if (row.paidOn) return { id: "paga", label: rec ? "Recebido" : "Pago", chip: "chip-success" };
  const d = diffDays(today, row.due);
  if (d < 0) return { id: "atrasada", label: "Atrasado", chip: "chip-danger" };
  if (d === 0) return { id: "hoje", label: rec ? "Recebe hoje" : "Vence hoje", chip: "chip-warning" };
  if (d <= 7) return { id: "proxima", label: d === 1 ? "Amanhã" : `Em ${d} dias`, chip: "chip-warning" };
  return { id: "aberta", label: rec ? "A receber" : "A pagar", chip: "" };
}

export const rowsInMonth = (rows: CashRow[], month: string) => rows.filter((r) => monthOf(r.due) === month);

export const sumCents = (xs: { cents: number }[]) => xs.reduce((s, x) => s + x.cents, 0);

/** O que está em aberto e vence até `days` dias a partir de hoje, mais o que já passou do vencimento. */
export function upcoming(rows: CashRow[], today: ISODate, days: number) {
  const limit = addDays(today, days);
  return rows.filter((r) => !r.paidOn && r.due <= limit);
}

export type CashSummary = {
  entra: number;
  jaRecebido: number;
  sai: number;
  jaPago: number;
  faltaPagar: number;
  abertas: number;
  atrasadas: number;
};

/** Os números do mês no caixa: o que entra, o que sai e o que ainda falta pagar. */
export function cashSummary(monthRows: CashRow[], today: ISODate): CashSummary {
  const rec = monthRows.filter((r) => r.kind === "receber");
  const pag = monthRows.filter((r) => r.kind === "pagar");
  const open = pag.filter((r) => !r.paidOn);
  return {
    entra: sumCents(rec),
    jaRecebido: sumCents(rec.filter((r) => r.paidOn)),
    sai: sumCents(pag),
    jaPago: sumCents(pag.filter((r) => r.paidOn)),
    faltaPagar: sumCents(open),
    abertas: open.length,
    atrasadas: open.filter((r) => r.due < today).length,
  };
}

/** Quanto sai da conta em cada um dos próximos meses, só com o que já está lançado. */
export function outlook(rows: CashRow[], fromMonth: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(fromMonth, i);
    return { month, cents: sumCents(rowsInMonth(rows, month).filter((r) => r.kind === "pagar")) };
  });
}

// ---------- DRE (competência) ----------

export type DreGroup = { id: GroupId; lines: Line[]; total: number };
export type Dre = {
  month: string;
  receitas: DreGroup;
  despesas: DreGroup[];
  despesasTotal: number;
  resultado: number;
  fora: DreGroup;
  /** O que sobra no caixa depois do resultado menos aportes e principal de financiamento. */
  livre: number;
};

export function dreOf(parcelas: Parcela[], month: string): Dre {
  const byCat = new Map<string, number>();
  for (const p of parcelas) {
    if (p.competencia !== month) continue;
    for (const l of p.lines) byCat.set(l.category, (byCat.get(l.category) ?? 0) + l.cents);
  }
  const group = (id: GroupId): DreGroup => {
    const lines = [...byCat.entries()]
      .filter(([cat]) => categoryOf(cat).group === id)
      .map(([category, cents]) => ({ category, cents }))
      .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category));
    return { id, lines, total: sumCents(lines) };
  };
  const receitas = group("receita");
  const despesas = expenseGroups.map(group);
  const despesasTotal = despesas.reduce((s, g) => s + g.total, 0);
  const fora = group("fora");
  const resultado = receitas.total - despesasTotal;
  return { month, receitas, despesas, despesasTotal, resultado, fora, livre: resultado - fora.total };
}
