// Confere o que chega do navegador antes de gravar algo de Investimentos ou Patrimônio. Funções puras, com teste de unidade.
// Os limites são os do banco (migração 12 e as regras das tabelas): o servidor não confia no que vem da tela.
// Dinheiro sempre em centavos inteiros; quantidade é número com casas decimais (fração de Tesouro, de cripto).

import { isDate } from "./finance-input";
import { owners, type Owner } from "./finance";
import { UUID } from "./ids";
import {
  assetClasses,
  proventoKinds,
  purposes,
  type AssetClass,
  type Ativo,
  type Movimento,
  type PricePoint,
  type Purpose,
} from "./invest";
import type { Checked } from "./trading-input";
import { bemTypes, type Bem, type BemType } from "./wealth";

export type { Checked };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

export const INV_LIMITS = {
  ticker: 40,
  name: 120,
  /** Preço por unidade e valor de bem, em centavos. */
  price: 1_000_000_000_000,
  fees: 100_000_000_000,
  amount: 10_000_000_000_000,
  qty: 1_000_000_000_000,
  bemCost: 10_000_000_000_000,
  /** Pontos do histórico de preços de um ativo. */
  history: 5000,
  /** Quanto vem de uma vez num arquivo importado. */
  importAtivos: 500,
  importMovs: 5000,
  /** Meta de aporte, em centavos (R$ 100 milhões, o teto de Configurações). */
  goal: 10_000_000_000,
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const len = (s: string) => [...s].length;
const classes = assetClasses.map((c) => c.value) as string[];
const purposeIds = purposes.map((p) => p.value) as string[];
const kinds = proventoKinds.map((k) => k.value) as string[];
const bemTypeIds = bemTypes.map((b) => b.value) as string[];

export function checkId(v: unknown): Checked<string> {
  return typeof v === "string" && UUID.test(v) ? { ok: true, value: v } : fail("Item inválido.");
}
export function checkDay(v: unknown): Checked<string> {
  return isDate(v) ? { ok: true, value: v } : fail("A data não é válida.");
}

function owner(v: unknown): Checked<Owner> {
  return typeof v === "string" && (owners as string[]).includes(v) ? { ok: true, value: v as Owner } : fail("O responsável não é válido.");
}

function ticker(v: unknown): Checked<string> {
  if (typeof v !== "string") return fail("Escreva o código do ativo.");
  const t = v.trim();
  if (!t) return fail("Escreva o código do ativo.");
  if (len(t) > INV_LIMITS.ticker) return fail(`O código pode ter até ${INV_LIMITS.ticker} caracteres.`);
  return { ok: true, value: t };
}
export const checkTicker = ticker;

function name(v: unknown, fallback: string): Checked<string> {
  if (v === undefined || v === null) return { ok: true, value: fallback };
  if (typeof v !== "string") return fail("O nome não é válido.");
  const t = v.trim();
  if (len(t) > INV_LIMITS.name) return fail(`O nome pode ter até ${INV_LIMITS.name} caracteres.`);
  return { ok: true, value: t || fallback };
}

function cls(v: unknown): Checked<AssetClass> {
  return typeof v === "string" && classes.includes(v) ? { ok: true, value: v as AssetClass } : fail("O tipo do ativo não é válido.");
}
function purpose(v: unknown): Checked<Purpose> {
  return typeof v === "string" && purposeIds.includes(v) ? { ok: true, value: v as Purpose } : fail("Para que serve o ativo não é válido.");
}

function history(v: unknown): Checked<PricePoint[]> {
  if (!Array.isArray(v)) return fail("O histórico de preços não é válido.");
  if (v.length > INV_LIMITS.history) return fail("O histórico de preços é grande demais.");
  const out: PricePoint[] = [];
  for (const p of v) {
    if (!isObj(p) || !isDate(p.date) || !isInt(p.cents) || p.cents < 0 || p.cents > INV_LIMITS.price)
      return fail("Um ponto do histórico de preços não é válido.");
    out.push({ date: p.date, cents: p.cents });
  }
  return { ok: true, value: out.sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Um ativo novo inteiro, como a tela o cria junto com a primeira compra. */
export function checkAtivoNovo(v: unknown): Checked<Ativo> {
  if (!isObj(v)) return fail("Ativo inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Ativo inválido.");
  const t = ticker(v.ticker);
  if (t.ok === false) return fail(t.message);
  const n = name(v.name, t.value);
  if (n.ok === false) return fail(n.message);
  const c = cls(v.cls);
  if (c.ok === false) return fail(c.message);
  const p = purpose(v.purpose);
  if (p.ok === false) return fail(p.message);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  if (!isInt(v.price) || v.price < 0 || v.price > INV_LIMITS.price) return fail("O preço do ativo não é válido.");
  if (!isDate(v.priceDate)) return fail("A data do preço não é válida.");
  const h = history(v.history);
  if (h.ok === false) return fail(h.message);
  if (v.priceSource !== "manual" && v.priceSource !== "importado" && v.priceSource !== "cotacao")
    return fail("A origem do preço não é válida.");
  const out: Ativo = {
    id: id.value,
    ticker: t.value,
    name: n.value,
    cls: c.value,
    price: v.price,
    priceDate: v.priceDate,
    history: h.value,
    purpose: p.value,
    owner: o.value,
    priceSource: v.priceSource,
  };
  if (v.sellBy !== undefined && v.sellBy !== null && v.sellBy !== "") {
    if (!isDate(v.sellBy)) return fail("A previsão de venda não é válida.");
    out.sellBy = v.sellBy;
  }
  return { ok: true, value: out };
}

/** O que a janela Editar ativo muda: nome, tipo, para que serve, de quem é e a previsão de venda. Preço e histórico ficam de fora. */
export type AtivoEdit = { id: string; name: string; cls: AssetClass; purpose: Purpose; owner: Owner; sellBy?: string };
export function checkAtivoEdit(v: unknown): Checked<AtivoEdit> {
  if (!isObj(v)) return fail("Ativo inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Ativo inválido.");
  const n = name(v.name, "");
  if (n.ok === false) return fail(n.message);
  const c = cls(v.cls);
  if (c.ok === false) return fail(c.message);
  const p = purpose(v.purpose);
  if (p.ok === false) return fail(p.message);
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  const out: AtivoEdit = { id: id.value, name: n.value, cls: c.value, purpose: p.value, owner: o.value };
  if (v.sellBy !== undefined && v.sellBy !== null && v.sellBy !== "") {
    if (!isDate(v.sellBy)) return fail("A previsão de venda não é válida.");
    out.sellBy = v.sellBy;
  }
  return { ok: true, value: out };
}

export type PriceInput = { ativoId: string; cents: number; date: string };
export function checkPrice(v: unknown): Checked<PriceInput> {
  if (!isObj(v)) return fail("Preço inválido.");
  const id = checkId(v.ativoId);
  if (id.ok === false) return fail("Ativo inválido.");
  if (!isInt(v.cents) || v.cents < 1 || v.cents > INV_LIMITS.price) return fail("O preço não é válido.");
  if (!isDate(v.date)) return fail("A data do preço não é válida.");
  return { ok: true, value: { ativoId: id.value, cents: v.cents, date: v.date } };
}

/** O preço de um ativo como estava (preço atual, data, histórico e origem): é o que o "Desfazer" de uma mudança de preço devolve. */
export type PriceState = {
  ativoId: string;
  price: number;
  priceDate: string;
  history: PricePoint[];
  priceSource: "manual" | "importado" | "cotacao";
};
export function checkPriceState(v: unknown): Checked<PriceState> {
  if (!isObj(v)) return fail("Preço inválido.");
  const id = checkId(v.ativoId);
  if (id.ok === false) return fail("Ativo inválido.");
  if (!isInt(v.price) || v.price < 0 || v.price > INV_LIMITS.price) return fail("O preço não é válido.");
  if (!isDate(v.priceDate)) return fail("A data do preço não é válida.");
  const h = history(v.history);
  if (h.ok === false) return fail(h.message);
  if (v.priceSource !== "manual" && v.priceSource !== "importado" && v.priceSource !== "cotacao")
    return fail("A origem do preço não é válida.");
  return { ok: true, value: { ativoId: id.value, price: v.price, priceDate: v.priceDate, history: h.value, priceSource: v.priceSource } };
}

/** Um lançamento. Os de origem "financas" não existem no banco: nascem dos aportes de Finanças e são calculados na hora. */
export function checkMovimento(v: unknown): Checked<Movimento> {
  if (!isObj(v)) return fail("Lançamento inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Lançamento inválido.");
  const ativoId = checkId(v.ativoId);
  if (ativoId.ok === false) return fail("O ativo do lançamento não é válido.");
  if (!isDate(v.date)) return fail("A data do lançamento não é válida.");
  if (v.type !== "compra" && v.type !== "venda" && v.type !== "provento") return fail("O tipo do lançamento não é válido.");
  const origin = v.origin === undefined ? "manual" : v.origin;
  if (origin !== "manual" && origin !== "importado") return fail("A origem do lançamento não é válida.");
  if (!isInt(v.fees) || v.fees < 0 || v.fees > INV_LIMITS.fees) return fail("As taxas não são válidas.");
  if (!isInt(v.unit) || v.unit < 0 || v.unit > INV_LIMITS.price) return fail("O preço não é válido.");
  if (typeof v.qty !== "number" || !Number.isFinite(v.qty) || v.qty < 0 || v.qty > INV_LIMITS.qty)
    return fail("A quantidade não é válida.");
  let amount: number | undefined;
  if (v.amount !== undefined && v.amount !== null) {
    if (!isInt(v.amount) || v.amount < 0 || v.amount > INV_LIMITS.amount) return fail("O valor não é válido.");
    amount = v.amount;
  }
  const out: Movimento = {
    id: id.value,
    ativoId: ativoId.value,
    date: v.date,
    type: v.type,
    qty: v.qty,
    unit: v.unit,
    fees: v.fees,
    origin,
  };
  if (v.type === "provento") {
    if (v.qty !== 0 || v.unit !== 0 || v.fees !== 0) return fail("Provento não tem quantidade, preço nem taxas.");
    if (amount === undefined || amount < 1) return fail("Informe o valor recebido.");
    out.amount = amount;
    if (v.kind !== undefined && v.kind !== null) {
      if (typeof v.kind !== "string" || !kinds.includes(v.kind)) return fail("O tipo de provento não é válido.");
      out.kind = v.kind as Movimento["kind"];
    }
  } else {
    if (v.qty <= 0) return fail("A quantidade precisa ser maior que zero.");
    if (v.kind !== undefined && v.kind !== null) return fail("Só provento tem tipo de provento.");
    if (amount !== undefined) out.amount = amount;
  }
  return { ok: true, value: out };
}

function list<T>(v: unknown, one: (x: unknown) => Checked<T>, max: number, what: string): Checked<T[]> {
  if (v === undefined || v === null) return { ok: true, value: [] };
  if (!Array.isArray(v)) return fail(`${what} não são válidos.`);
  if (v.length > max) return fail(`Há ${what} demais de uma vez.`);
  const out: T[] = [];
  for (const x of v) {
    const r = one(x);
    if (r.ok === false) return fail(r.message);
    out.push(r.value);
  }
  return { ok: true, value: out };
}

const unique = (ids: string[]) => new Set(ids).size === ids.length;

export function checkMovimentos(v: unknown): Checked<Movimento[]> {
  const r = list(v, checkMovimento, INV_LIMITS.importMovs, "lançamentos");
  if (r.ok === false) return r;
  return unique(r.value.map((m) => m.id)) ? r : fail("Há lançamentos repetidos.");
}

/** Um lançamento e, quando o ativo é novo, o ativo que nasce com ele. */
export type MoveInput = { movimento: Movimento; novo?: Ativo };
export function checkMove(v: unknown): Checked<MoveInput> {
  if (!isObj(v)) return fail("Lançamento inválido.");
  const m = checkMovimento(v.movimento);
  if (m.ok === false) return m;
  if (v.novo === undefined || v.novo === null) return { ok: true, value: { movimento: m.value } };
  const a = checkAtivoNovo(v.novo);
  if (a.ok === false) return a;
  if (a.value.id !== m.value.ativoId) return fail("O lançamento não é do ativo novo.");
  return { ok: true, value: { movimento: m.value, novo: a.value } };
}

/** O que sai de um arquivo importado: ativos novos, os lançamentos e os preços novos de ativos que já existiam. */
export type ImportInput = { novos: Ativo[]; movimentos: Movimento[]; precos: PriceInput[] };
export function checkImportInput(v: unknown): Checked<ImportInput> {
  if (!isObj(v)) return fail("Importação inválida.");
  const novos = list(v.novos, checkAtivoNovo, INV_LIMITS.importAtivos, "ativos");
  if (novos.ok === false) return novos;
  if (!unique(novos.value.map((a) => a.id))) return fail("Há ativos repetidos.");
  const movimentos = checkMovimentos(v.movimentos);
  if (movimentos.ok === false) return movimentos;
  const precos = list(v.precos, checkPrice, INV_LIMITS.importAtivos, "preços");
  if (precos.ok === false) return precos;
  if (!unique(precos.value.map((p) => p.ativoId))) return fail("Há preços repetidos.");
  if (novos.value.length === 0 && movimentos.value.length === 0 && precos.value.length === 0) return fail("Não há nada para importar.");
  return { ok: true, value: { novos: novos.value, movimentos: movimentos.value, precos: precos.value } };
}

/** O que desfaz uma importação: os lançamentos e os ativos que ela criou e os preços como estavam. */
export type UndoImportInput = { movimentos: string[]; novos: string[]; precos: PriceState[] };
export function checkUndoImport(v: unknown): Checked<UndoImportInput> {
  if (!isObj(v)) return fail("Pedido inválido.");
  const movimentos = list(v.movimentos, checkId, INV_LIMITS.importMovs, "lançamentos");
  if (movimentos.ok === false) return movimentos;
  const novos = list(v.novos, checkId, INV_LIMITS.importAtivos, "ativos");
  if (novos.ok === false) return novos;
  const precos = list(v.precos, checkPriceState, INV_LIMITS.importAtivos, "preços");
  if (precos.ok === false) return precos;
  return { ok: true, value: { movimentos: movimentos.value, novos: novos.value, precos: precos.value } };
}

export function checkBem(v: unknown): Checked<Bem> {
  if (!isObj(v)) return fail("Bem inválido.");
  const id = checkId(v.id);
  if (id.ok === false) return fail("Bem inválido.");
  if (typeof v.name !== "string" || !v.name.trim()) return fail("Escreva o nome do bem.");
  const n = v.name.trim();
  if (len(n) > INV_LIMITS.name) return fail(`O nome pode ter até ${INV_LIMITS.name} caracteres.`);
  if (typeof v.type !== "string" || !bemTypeIds.includes(v.type)) return fail("O tipo do bem não é válido.");
  const o = owner(v.owner);
  if (o.ok === false) return fail(o.message);
  if (!isDate(v.acquired)) return fail("A data da compra não é válida.");
  if (!isInt(v.cost) || v.cost < 1 || v.cost > INV_LIMITS.bemCost) return fail("O valor de compra não é válido.");
  if (typeof v.rate !== "number" || !Number.isFinite(v.rate) || v.rate <= -1 || v.rate >= 1) return fail("A taxa ao ano não é válida.");
  return {
    ok: true,
    value: {
      id: id.value,
      name: n,
      type: v.type as BemType,
      owner: o.value,
      acquired: v.acquired,
      cost: v.cost,
      rate: Math.round(v.rate * 1e6) / 1e6,
    },
  };
}

export function checkGoal(v: unknown): Checked<number> {
  return isInt(v) && v >= 0 && v <= INV_LIMITS.goal ? { ok: true, value: v } : fail("A meta de aporte não é válida.");
}

export type WatchInput = { ticker: string; on: boolean };
export function checkWatch(v: unknown): Checked<WatchInput> {
  if (!isObj(v) || typeof v.on !== "boolean") return fail("Pedido inválido.");
  const t = ticker(v.ticker);
  if (t.ok === false) return fail(t.message);
  return { ok: true, value: { ticker: t.value, on: v.on } };
}

// ---------- Excluir e desfazer a exclusão ----------

/** O que um aviso de Desfazer precisa para trazer de volta um ativo excluído: o ativo, os lançamentos dele e os aportes de Finanças que estavam ligados. */
export type RestoreAtivoInput = { ativo: Ativo; movimentos: Movimento[]; titulos: string[] };
export function checkRestoreAtivo(v: unknown): Checked<RestoreAtivoInput> {
  if (!isObj(v)) return fail("Pedido inválido.");
  const ativo = checkAtivoNovo(v.ativo);
  if (ativo.ok === false) return ativo;
  const movimentos = checkMovimentos(v.movimentos);
  if (movimentos.ok === false) return movimentos;
  if (movimentos.value.some((m) => m.ativoId !== ativo.value.id)) return fail("Há lançamentos de outro ativo.");
  const titulos = list(v.titulos, checkId, INV_LIMITS.importMovs, "lançamentos de Finanças");
  if (titulos.ok === false) return titulos;
  if (!unique(titulos.value)) return fail("Há lançamentos de Finanças repetidos.");
  return { ok: true, value: { ativo: ativo.value, movimentos: movimentos.value, titulos: titulos.value } };
}

/** O mesmo para um bem: o bem e os lançamentos e financiamentos de Finanças que estavam ligados a ele. */
export type RestoreBemInput = { bem: Bem; titulos: string[]; financiamentos: string[] };
export function checkRestoreBem(v: unknown): Checked<RestoreBemInput> {
  if (!isObj(v)) return fail("Pedido inválido.");
  const bem = checkBem(v.bem);
  if (bem.ok === false) return bem;
  const titulos = list(v.titulos, checkId, INV_LIMITS.importMovs, "lançamentos de Finanças");
  if (titulos.ok === false) return titulos;
  const financiamentos = list(v.financiamentos, checkId, INV_LIMITS.importMovs, "financiamentos");
  if (financiamentos.ok === false) return financiamentos;
  if (!unique(titulos.value) || !unique(financiamentos.value)) return fail("Há itens repetidos.");
  return { ok: true, value: { bem: bem.value, titulos: titulos.value, financiamentos: financiamentos.value } };
}
