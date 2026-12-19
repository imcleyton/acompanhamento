// Confere o que chega do navegador antes de gravar algo de Finanças. Funções puras, com teste de unidade.
// Os limites são os do banco (migração 10 e as regras das tabelas): o servidor não confia no que vem da tela.
// Dinheiro sempre em centavos inteiros.

import {
  owners,
  pickable,
  type Card,
  type Exception,
  type Financiamento,
  type Kind,
  type Mode,
  type Owner,
  type Step,
  type Titulo,
} from "./finance";
import { UUID } from "./ids";
import type { Checked } from "./trading-input";

export type { Checked };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

export const FIN_LIMITS = {
  description: 160,
  cardName: 60,
  category: 40,
  asset: 80,
  cents: 100_000_000_000,
  principal: 1_000_000_000_000,
  count: 600,
  /** Maior número de parcela ou de mês que um título guarda. Cobre "todo mês" do início do roadmap ao fim do horizonte, com folga. */
  slot: 1200,
} as const;

/** Uma data de calendário de verdade entre 2000 e 2100 (um financiamento antigo pode ter começado antes do roadmap). */
export const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  if (y < 2000 || y > 2100) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};
const isMonth = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && Number(v.slice(0, 4)) >= 2000 && Number(v.slice(0, 4)) <= 2100;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const len = (s: string) => [...s].length;

export function checkId(v: unknown): Checked<string> {
  return typeof v === "string" && UUID.test(v) ? { ok: true, value: v } : fail("Item inválido.");
}
export function checkDate(v: unknown): Checked<string> {
  return isDate(v) ? { ok: true, value: v } : fail("A data não é válida.");
}
export function checkMonth(v: unknown): Checked<string> {
  return isMonth(v) ? { ok: true, value: v } : fail("O mês não é válido.");
}

function description(v: unknown): Checked<string> {
  if (typeof v !== "string") return fail("Escreva uma descrição.");
  const t = v.trim();
  if (!t) return fail("Escreva uma descrição.");
  if (len(t) > FIN_LIMITS.description) return fail(`A descrição pode ter até ${FIN_LIMITS.description} caracteres.`);
  return { ok: true, value: t };
}

function owner(v: unknown): Checked<Owner> {
  return typeof v === "string" && (owners as string[]).includes(v) ? { ok: true, value: v as Owner } : fail("O responsável não é válido.");
}

/** Categoria que a pessoa pode ter escolhido para esse tipo de lançamento (as do sistema não valem num título). */
function category(v: unknown, kind: Kind): Checked<string> {
  return typeof v === "string" && pickable(kind).some((c) => c.id === v) ? { ok: true, value: v } : fail("A categoria não é válida.");
}

function money(v: unknown, min: number, max: number, what: string): Checked<number> {
  return isInt(v) && v >= min && v <= max ? { ok: true, value: v } : fail(`${what} não é válido.`);
}

/** Texto opcional, aparado; vazio vira ausente. */
function optText(v: unknown, max: number, what: string): Checked<string | undefined> {
  if (v === undefined || v === null || v === "") return { ok: true, value: undefined };
  if (typeof v !== "string") return fail(`${what} não é válido.`);
  const t = v.trim();
  if (!t) return { ok: true, value: undefined };
  if (len(t) > max) return fail(`${what} pode ter até ${max} caracteres.`);
  return { ok: true, value: t };
}

function optId(v: unknown, what: string): Checked<string | undefined> {
  if (v === undefined || v === null || v === "") return { ok: true, value: undefined };
  return typeof v === "string" && UUID.test(v) ? { ok: true, value: v } : fail(`${what} não é válido.`);
}

/** Pagamentos por número da parcela: chaves de 1 a `max`, valores em datas. */
export function checkPaidMap(v: unknown, max: number): Checked<Record<number, string>> {
  if (v === undefined || v === null) return { ok: true, value: {} };
  if (!isObj(v)) return fail("Os pagamentos não são válidos.");
  const out: Record<number, string> = {};
  const entries = Object.entries(v);
  if (entries.length > FIN_LIMITS.slot) return fail("Há pagamentos demais neste lançamento.");
  for (const [k, d] of entries) {
    const n = Number(k);
    if (!/^[1-9]\d{0,3}$/.test(k) || n > max) return fail("Um pagamento aponta para uma parcela que não existe.");
    if (!isDate(d)) return fail("A data de um pagamento não é válida.");
    out[n] = d;
  }
  return { ok: true, value: out };
}

function checkException(v: unknown, kind: Kind): Checked<Exception> {
  if (!isObj(v)) return fail("Um ajuste de parcela não é válido.");
  const out: Exception = {};
  if (v.skipped !== undefined) {
    if (typeof v.skipped !== "boolean") return fail("Um ajuste de parcela não é válido.");
    if (v.skipped) out.skipped = true;
  }
  if (v.description !== undefined) {
    const d = description(v.description);
    if (d.ok === false) return fail(d.message);
    out.description = d.value;
  }
  if (v.category !== undefined) {
    const c = category(v.category, kind);
    if (c.ok === false) return fail(c.message);
    out.category = c.value;
  }
  if (v.owner !== undefined) {
    const o = owner(v.owner);
    if (o.ok === false) return fail(o.message);
    out.owner = o.value;
  }
  if (v.cents !== undefined) {
    const c = money(v.cents, 1, FIN_LIMITS.cents, "O valor de um ajuste");
    if (c.ok === false) return fail(c.message);
    out.cents = c.value;
  }
  if (v.due !== undefined) {
    if (!isDate(v.due)) return fail("O vencimento de um ajuste não é válido.");
    out.due = v.due;
  }
  // Desconto, juros e taxa: só valores acima de zero são guardados (zero e ausente são a mesma coisa).
  for (const [key, label] of [
    ["discount", "O valor do desconto"],
    ["interest", "O valor dos juros"],
    ["fee", "O valor da taxa"],
  ] as const) {
    const x = v[key];
    if (x === undefined || x === null || x === 0) continue;
    const c = money(x, 1, FIN_LIMITS.cents, `${label} de um ajuste`);
    if (c.ok === false) return fail(c.message);
    out[key] = c.value;
  }
  return { ok: true, value: out };
}

function checkStep(v: unknown, kind: Kind): Checked<Step> {
  if (!isObj(v)) return fail("Uma mudança a partir de um mês não é válida.");
  const d = description(v.description);
  if (d.ok === false) return fail(d.message);
  const c = category(v.category, kind);
  if (c.ok === false) return fail(c.message);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  const cents = money(v.cents, 1, FIN_LIMITS.cents, "O valor de uma mudança");
  if (cents.ok === false) return fail(cents.message);
  if (!isDate(v.date)) return fail("A data de uma mudança não é válida.");
  const asset = optText(v.asset, FIN_LIMITS.asset, "O bem");
  if (asset.ok === false) return fail(asset.message);
  const ativoId = optId(v.ativoId, "O ativo");
  if (ativoId.ok === false) return fail(ativoId.message);
  const out: Step = { description: d.value, category: c.value, owner: o.value, cents: cents.value, date: v.date };
  if (asset.value) out.asset = asset.value;
  if (ativoId.value) out.ativoId = ativoId.value;
  return { ok: true, value: out };
}

function checkMap<T>(v: unknown, one: (x: unknown) => Checked<T>, what: string): Checked<Record<number, T> | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (!isObj(v)) return fail(`${what} não são válidos.`);
  const entries = Object.entries(v);
  if (entries.length > FIN_LIMITS.slot) return fail(`Há ${what} demais neste lançamento.`);
  const out: Record<number, T> = {};
  for (const [k, x] of entries) {
    if (!/^[1-9]\d{0,3}$/.test(k) || Number(k) > FIN_LIMITS.slot) return fail(`${what} apontam para uma parcela que não existe.`);
    const r = one(x);
    if (r.ok === false) return fail(r.message);
    out[Number(k)] = r.value;
  }
  return { ok: true, value: Object.keys(out).length ? out : undefined };
}

/** Um título inteiro: o que a tela guarda de cada lançamento (à vista, parcelado ou todo mês). */
export function checkTitulo(v: unknown): Checked<Titulo> {
  if (!isObj(v)) return fail("Lançamento inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Lançamento inválido.");
  if (v.kind !== "pagar" && v.kind !== "receber") return fail("O tipo do lançamento não é válido.");
  const kind: Kind = v.kind;
  if (v.mode !== "avista" && v.mode !== "parcelado" && v.mode !== "mensal") return fail("O jeito do lançamento não é válido.");
  const mode: Mode = v.mode;
  const d = description(v.description);
  if (d.ok === false) return fail(d.message);
  const cat = category(v.category, kind);
  if (cat.ok === false) return fail(cat.message);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  const cents = money(v.cents, 1, FIN_LIMITS.cents, "O valor");
  if (cents.ok === false) return fail(cents.message);
  if (!isDate(v.start)) return fail("A data não é válida.");

  let count = 1;
  let from = 1;
  if (mode === "parcelado") {
    if (!isInt(v.count) || v.count < 2 || v.count > FIN_LIMITS.count) return fail("O número de parcelas não é válido.");
    count = v.count;
    from = v.from === undefined ? 1 : (v.from as number);
    if (!isInt(from) || from < 1 || from > count) return fail("A parcela inicial não é válida.");
  } else if ((v.count !== undefined && v.count !== 1) || (v.from !== undefined && v.from !== 1)) {
    return fail("Só lançamento parcelado tem várias parcelas.");
  }

  let until: string | undefined;
  if (v.until !== undefined && v.until !== null && v.until !== "") {
    if (mode !== "mensal") return fail("Só lançamento de todo mês tem data final.");
    if (!isDate(v.until) || v.until < v.start) return fail("A data final não é válida.");
    until = v.until;
  }

  const cardId = optId(v.cardId, "O cartão");
  if (cardId.ok === false) return fail(cardId.message);
  if (cardId.value && kind !== "pagar") return fail("Só o que se paga pode ir no cartão.");
  let faturaMonth: string | undefined;
  if (v.faturaMonth !== undefined && v.faturaMonth !== null && v.faturaMonth !== "") {
    if (!isMonth(v.faturaMonth)) return fail("O mês da fatura não é válido.");
    faturaMonth = v.faturaMonth;
  }
  const asset = optText(v.asset, FIN_LIMITS.asset, "O bem");
  if (asset.ok === false) return fail(asset.message);
  const ativoId = optId(v.ativoId, "O ativo");
  if (ativoId.ok === false) return fail(ativoId.message);
  const saqueId = optId(v.saqueId, "O saque");
  if (saqueId.ok === false) return fail(saqueId.message);

  const paid = checkPaidMap(v.paid, mode === "parcelado" ? count : mode === "avista" ? 1 : FIN_LIMITS.slot);
  if (paid.ok === false) return fail(paid.message);
  const exceptions = checkMap(v.exceptions, (x) => checkException(x, kind), "ajustes");
  if (exceptions.ok === false) return fail(exceptions.message);
  const steps = checkMap(v.steps, (x) => checkStep(x, kind), "mudanças");
  if (steps.ok === false) return fail(steps.message);
  if (steps.value && mode !== "mensal") return fail("Só lançamento de todo mês muda a partir de um mês.");

  const out: Titulo = {
    id: id.value,
    kind,
    description: d.value,
    category: cat.value,
    owner: o.value,
    mode,
    cents: cents.value,
    count,
    from,
    start: v.start,
    paid: paid.value,
  };
  if (until) out.until = until;
  if (cardId.value) out.cardId = cardId.value;
  if (faturaMonth) out.faturaMonth = faturaMonth;
  if (asset.value) out.asset = asset.value;
  if (ativoId.value) out.ativoId = ativoId.value;
  if (saqueId.value) out.saqueId = saqueId.value;
  if (exceptions.value) out.exceptions = exceptions.value;
  if (steps.value) out.steps = steps.value;
  return { ok: true, value: out };
}

/** Uma lista de títulos: nenhum repetido, e um limite para um pedido só. */
export function checkTitulos(v: unknown): Checked<Titulo[]> {
  if (!Array.isArray(v)) return fail("Lançamentos inválidos.");
  if (v.length > 200) return fail("São lançamentos demais de uma vez.");
  const out: Titulo[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    const t = checkTitulo(x);
    if (t.ok === false) return fail(t.message);
    if (seen.has(t.value.id)) return fail("Um lançamento veio repetido.");
    seen.add(t.value.id);
    out.push(t.value);
  }
  return { ok: true, value: out };
}

export function checkIds(v: unknown): Checked<string[]> {
  if (!Array.isArray(v) || v.length > 200) return fail("Itens inválidos.");
  const out: string[] = [];
  for (const x of v) {
    const id = checkId(x);
    if (id.ok === false) return fail(id.message);
    out.push(id.value);
  }
  return { ok: true, value: [...new Set(out)] };
}

export function checkCard(v: unknown): Checked<Card> {
  if (!isObj(v)) return fail("Cartão inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Cartão inválido.");
  if (typeof v.name !== "string") return fail("Escreva o nome do cartão.");
  const name = v.name.trim();
  if (!name) return fail("Escreva o nome do cartão.");
  if (len(name) > FIN_LIMITS.cardName) return fail(`O nome pode ter até ${FIN_LIMITS.cardName} caracteres.`);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  const day = (x: unknown) => isInt(x) && x >= 1 && x <= 31;
  if (!day(v.closingDay)) return fail("O dia de fechamento deve ser de 1 a 31.");
  if (!day(v.dueDay)) return fail("O dia de vencimento deve ser de 1 a 31.");
  return { ok: true, value: { id: id.value, name, owner: o.value, closingDay: v.closingDay as number, dueDay: v.dueDay as number } };
}

export function checkFinanciamento(v: unknown): Checked<Financiamento> {
  if (!isObj(v)) return fail("Financiamento inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Financiamento inválido.");
  const d = description(v.description);
  if (d.ok === false) return fail(d.message);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  const asset = optText(v.asset, FIN_LIMITS.asset, "O bem");
  if (asset.ok === false) return fail(asset.message);
  const principal = money(v.principal, 1, FIN_LIMITS.principal, "O valor financiado");
  if (principal.ok === false) return fail(principal.message);
  if (typeof v.rate !== "number" || !Number.isFinite(v.rate) || v.rate < 0 || v.rate >= 1)
    return fail("A taxa ao mês deve ficar entre 0% e 100%.");
  if (!isInt(v.count) || v.count < 1 || v.count > FIN_LIMITS.count) return fail("O número de parcelas não é válido.");
  if (!isDate(v.first)) return fail("A data da 1ª parcela não é válida.");
  const paid = checkPaidMap(v.paid, v.count);
  if (paid.ok === false) return fail(paid.message);
  const out: Financiamento = {
    id: id.value,
    description: d.value,
    owner: o.value,
    principal: principal.value,
    rate: v.rate,
    count: v.count,
    first: v.first,
    paid: paid.value,
  };
  if (asset.value) out.asset = asset.value;
  return { ok: true, value: out };
}

/** Marcar ou desmarcar o pagamento de uma parcela (título ou financiamento) ou de uma fatura. `date` nulo desmarca. */
export type PaidMark = { target: "titulo" | "financiamento"; id: string; n: number; date: string | null };
export function checkPaidMark(v: unknown): Checked<PaidMark> {
  if (!isObj(v)) return fail("Pagamento inválido.");
  if (v.target !== "titulo" && v.target !== "financiamento") return fail("Pagamento inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail(id.message);
  if (!isInt(v.n) || v.n < 1 || v.n > FIN_LIMITS.slot) return fail("A parcela não é válida.");
  if (v.date !== null && !isDate(v.date)) return fail("A data do pagamento não é válida.");
  return { ok: true, value: { target: v.target, id: id.value, n: v.n, date: v.date as string | null } };
}

export type FaturaMark = { cardId: string; month: string; date: string | null };
export function checkFaturaMark(v: unknown): Checked<FaturaMark> {
  if (!isObj(v)) return fail("Pagamento inválido.");
  const card = checkId(v.cardId);
  if (card.ok === false) return fail("O cartão não é válido.");
  const month = checkMonth(v.month);
  if (month.ok === false) return fail(month.message);
  if (v.date !== null && !isDate(v.date)) return fail("A data do pagamento não é válida.");
  return { ok: true, value: { cardId: card.value, month: month.value, date: v.date as string | null } };
}
