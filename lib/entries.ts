// Editar e excluir lançamentos de Finanças. Sem React e sem dados, para testar.
//
// Um lançamento é um título (lib/finance.ts) que gera parcelas. Editar e excluir valem de três jeitos, conforme o título:
// - à vista: o lançamento todo;
// - parcelado: só aquela parcela ("esta") ou a compra inteira ("todas");
// - todo mês: só aquele mês ("esta"), aquele mês e os próximos ("proximas") ou todos os meses ("todas").
// "Esta" guarda só o que mudou numa exceção do título. "Proximas" guarda uma mudança a partir daquele mês, que vale até a
// próxima mudança: o título continua um só, com os pagamentos e as exceções onde sempre estiveram.

import { addMonths, type ISODate } from "./dates";
import {
  adjustFields,
  adjustable,
  titleParcelas,
  type Adjust,
  type Card,
  type Exception,
  type Financiamento,
  type Mode,
  type Owner,
  type Parcela,
  type Step,
  type Titulo,
} from "./finance";

export type Scope = "esta" | "proximas" | "todas";

/** Os jeitos de aplicar a mudança, na ordem em que aparecem na tela. À vista não pergunta nada. */
export function scopesOf(mode: Mode): Scope[] {
  return mode === "mensal" ? ["esta", "proximas", "todas"] : mode === "parcelado" ? ["esta", "todas"] : [];
}

export function scopeLabel(mode: Mode, scope: Scope): string {
  if (mode === "mensal") return scope === "esta" ? "Só este mês" : scope === "proximas" ? "Este e os próximos" : "Todos os meses";
  return scope === "esta" ? "Só esta parcela" : "Todas as parcelas";
}

/** O jeito que a tela abre selecionado: o que menos surpreende em cada tipo. */
export const defaultScope = (mode: Mode, action: "editar" | "excluir"): Scope =>
  mode === "mensal"
    ? action === "editar"
      ? "proximas"
      : "esta"
    : mode === "parcelado"
      ? action === "editar"
        ? "todas"
        : "esta"
      : "todas";

/** O que o formulário de edição entrega. `count`, `cardId`, `asset` e `ativoId` só valem onde o tipo os usa. */
export type EntryValues = {
  description: string;
  category: string;
  owner: Owner;
  cents: number;
  date: ISODate;
  count?: number;
  cardId?: string;
  asset?: string;
  ativoId?: string;
  /** Desconto, juros e taxa deste pagamento. Só vale no lançamento à vista e em "só esta parcela" ou "só este mês". */
  adj?: Adjust;
};

/** O jeito que de fato vale: à vista é sempre o lançamento todo, e "este e os próximos" no primeiro mês é o mesmo que todos. */
export function effectiveScope(t: Pick<Titulo, "mode">, n: number, scope: Scope): Scope {
  if (t.mode === "avista") return "todas";
  if (t.mode === "mensal" && scope === "proximas" && n <= 1) return "todas";
  return scope;
}

/** A data do mês n de um título "todo mês". */
export const occurrenceDate = (t: Pick<Titulo, "start">, n: number): ISODate => addMonths(t.start, n - 1);

const pick = <T>(map: Record<number, T> | undefined, keep: (n: number) => boolean, shift = 0): Record<number, T> => {
  const out: Record<number, T> = {};
  for (const [k, v] of Object.entries(map ?? {})) if (keep(Number(k))) out[Number(k) + shift] = v;
  return out;
};
const orNone = <T>(m: Record<number, T>) => (Object.keys(m).length ? m : undefined);

/** Põe (ou tira, se `adj` é vazio) o desconto, os juros e a taxa da exceção do pagamento `n`, sem mexer no resto dela. */
function withAdjust(
  map: Record<number, Exception> | undefined,
  n: number,
  adj: Partial<Adjust> | undefined,
): Record<number, Exception> | undefined {
  const out: Record<number, Exception> = { ...(map ?? {}) };
  const { discount: _d, interest: _i, fee: _f, ...rest } = out[n] ?? {};
  const next: Exception = { ...rest, ...adjustFields(adj) };
  if (Object.keys(next).length) out[n] = next;
  else delete out[n];
  return orNone(out);
}

/** Os campos que dependem da categoria: o bem só vale em manutenção e o ativo só em aporte. */
const byCategory = (category: string, v: Pick<EntryValues, "asset" | "ativoId">) => ({
  asset: category === "manutencao" && v.asset ? v.asset : undefined,
  ativoId: (category === "aporte-reserva" || category === "aporte-investimento") && v.ativoId ? v.ativoId : undefined,
});

/** Aplica a edição. Devolve a lista nova de títulos; a de antes não é alterada. */
export function editTitulo(
  list: Titulo[],
  at: { tituloId: string; n: number },
  scope: Scope,
  v: EntryValues,
  ctx: { cards: Card[]; horizon: ISODate },
): Titulo[] {
  const t = list.find((x) => x.id === at.tituloId);
  if (!t) return list;
  const how = effectiveScope(t, at.n, scope);

  if (how === "todas") {
    const parcelado = t.mode === "parcelado";
    const count = parcelado ? (v.count ?? t.count) : t.count;
    const cardId = t.kind === "pagar" ? v.cardId || undefined : undefined;
    const next: Titulo = {
      ...t,
      description: v.description,
      category: v.category,
      owner: v.owner,
      cents: v.cents,
      start: v.date,
      count,
      cardId,
      // O mês da fatura de um extrato importado só vale enquanto a data e o cartão não mudam.
      faturaMonth: v.date === t.start && cardId === t.cardId ? t.faturaMonth : undefined,
      ...byCategory(v.category, v),
      paid: parcelado ? pick(t.paid, (k) => k <= count) : t.paid,
      exceptions: orNone(pick(t.exceptions, (k) => !parcelado || k <= count)),
      // A regra nova vale para todos os meses: as mudanças "a partir de" que existiam saem. Os meses ajustados um a um ficam.
      steps: undefined,
    };
    // À vista é o único tipo em que o lançamento todo tem ajuste: ele vive na parcela 1.
    if (t.mode === "avista") next.exceptions = withAdjust(next.exceptions, 1, adjustable(v.category) ? v.adj : undefined);
    return list.map((x) => (x.id === t.id ? next : x));
  }

  if (how === "esta") {
    // Compara com o que a regra gera sem a exceção antiga, para guardar só o que mudou de verdade.
    const clean: Titulo = { ...t, exceptions: orNone(pick(t.exceptions, (k) => k !== at.n)) };
    const base = titleParcelas(clean, ctx.cards, ctx.horizon).find((p) => p.n === at.n);
    if (!base) return list;
    const ex: Exception = {};
    if (v.description !== base.description) ex.description = v.description;
    if (v.category !== base.category) ex.category = v.category;
    if (v.owner !== base.owner) ex.owner = v.owner;
    if (v.cents !== base.cents) ex.cents = v.cents;
    if (!t.cardId && v.date !== base.due) ex.due = v.date;
    if (adjustable(v.category)) Object.assign(ex, adjustFields(v.adj));
    const exceptions = { ...(clean.exceptions ?? {}) };
    if (Object.keys(ex).length) exceptions[at.n] = ex;
    return list.map((x) => (x.id === t.id ? { ...t, exceptions: orNone(exceptions) } : x));
  }

  // "proximas", só em "todo mês": uma mudança a partir deste mês, que vale até a próxima mudança. O que já passou fica,
  // e as mudanças que estavam mais adiante saem, porque esta passa por cima delas.
  const steps: Record<number, Step> = {
    ...pick(t.steps, (k) => k < at.n),
    [at.n]: {
      description: v.description,
      category: v.category,
      owner: v.owner,
      cents: v.cents,
      date: v.date,
      ...byCategory(v.category, v),
    },
  };
  // O mês editado ganha o valor novo; o ajuste que ele tinha sai. Os dos meses seguintes ficam.
  // Só o desconto, os juros e a taxa daquele mês (o que de fato aconteceu naquele pagamento) continuam com ele.
  const kept = adjustable(v.category) ? adjustFields(t.exceptions?.[at.n]) : undefined;
  const exceptions = withAdjust(orNone(pick(t.exceptions, (k) => k !== at.n)), at.n, kept);
  return list.map((x) => (x.id === t.id ? { ...t, steps, exceptions } : x));
}

/** Aplica a exclusão. Devolve a lista nova de títulos. */
export function removeTitulo(list: Titulo[], at: { tituloId: string; n: number }, scope: Scope): Titulo[] {
  const t = list.find((x) => x.id === at.tituloId);
  if (!t) return list;
  const how = effectiveScope(t, at.n, scope);
  if (how === "todas") return list.filter((x) => x.id !== t.id);
  if (how === "esta") {
    const paid = { ...t.paid };
    delete paid[at.n];
    return list.map((x) => (x.id === t.id ? { ...t, paid, exceptions: { ...(t.exceptions ?? {}), [at.n]: { skipped: true } } } : x));
  }
  return list.map((x) =>
    x.id === t.id
      ? {
          ...t,
          until: addMonths(t.start, at.n - 2),
          paid: pick(t.paid, (k) => k < at.n),
          exceptions: orNone(pick(t.exceptions, (k) => k < at.n)),
          steps: orNone(pick(t.steps, (k) => k < at.n)),
        }
      : x,
  );
}

/** Onde a parcela editada foi parar, para avisar quando ela muda de mês. */
export function whereIs(list: Titulo[], key: string, cards: Card[], horizon: ISODate): Parcela | undefined {
  return list.flatMap((t) => titleParcelas(t, cards, horizon)).find((p) => p.key === key);
}

// ---------- Financiamento ----------

export type LoanValues = {
  description: string;
  owner: Owner;
  asset?: string;
  principal: number;
  rate: number;
  count: number;
  first: ISODate;
};

/** Edita o financiamento. Os pagamentos ficam; os de parcelas que deixaram de existir saem. */
export function editFinanciamento(list: Financiamento[], id: string, v: LoanValues): Financiamento[] {
  return list.map((f) =>
    f.id === id
      ? {
          ...f,
          description: v.description,
          owner: v.owner,
          asset: v.asset || undefined,
          principal: v.principal,
          rate: v.rate,
          count: v.count,
          first: v.first,
          paid: pick(f.paid, (k) => k <= v.count),
        }
      : f,
  );
}

export const removeFinanciamento = (list: Financiamento[], id: string) => list.filter((f) => f.id !== id);

/** A maior parcela já paga de um financiamento, para o número de parcelas não ficar abaixo dela. */
export const lastPaid = (paid: Record<number, ISODate>) => Math.max(0, ...Object.keys(paid).map(Number));
