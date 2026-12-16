// Confere o que chega do navegador antes de gravar algo do Trading. Funções puras, com teste de unidade.
// Os limites são os do banco (migração 09 e as regras das tabelas): o servidor não confia no que vem da tela.
// Dinheiro sempre em centavos inteiros, na moeda do mercado do lançamento.

import { UUID } from "./ids";
import type { Custo, DayNote, Direction, Lanc, LancKind, Mercado, MesaSettings, Saque } from "./trading";

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

export const LIMITS = {
  ativo: 60,
  setup: 80,
  note: 600,
  label: 120,
  dayNote: 1200,
  cents: 100_000_000_000,
  qty: 10_000_000,
  rate: 100,
} as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const len = (s: string) => [...s].length;

/** Uma data de calendário de verdade, num intervalo plausível (pega "0202-03-01" e "2927-03-01"). */
export const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  if (y < 2020 || y > 2100) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};
export const isMonth = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && Number(v.slice(0, 4)) >= 2020 && Number(v.slice(0, 4)) <= 2100;

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const cents = (v: unknown, min: number): v is number => isInt(v) && v >= min && v <= LIMITS.cents;

function mercadoOf(v: unknown): Checked<Mercado> {
  if (v === undefined || v === null) return { ok: true, value: "internacional" };
  if (v === "internacional" || v === "brasil") return { ok: true, value: v };
  return fail("O mercado não é válido.");
}

export function checkId(v: unknown): Checked<string> {
  return typeof v === "string" && UUID.test(v) ? { ok: true, value: v } : fail("Item inválido.");
}
export function checkDate(v: unknown): Checked<string> {
  return isDate(v) ? { ok: true, value: v } : fail("A data não é válida.");
}
export function checkMonth(v: unknown): Checked<string> {
  return isMonth(v) ? { ok: true, value: v } : fail("O mês não é válido.");
}

/** Texto opcional, aparado. Vazio vira ausente. */
function text(v: unknown, max: number, what: string): Checked<string> {
  if (v === undefined || v === null) return { ok: true, value: "" };
  if (typeof v !== "string") return fail(`${what} não é válido.`);
  const t = v.trim();
  if (len(t) > max) return fail(`${what} pode ter até ${max} caracteres.`);
  return { ok: true, value: t };
}

export function checkLanc(v: unknown): Checked<Lanc> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Lançamento inválido.");
  if (!isDate(v.date)) return fail("A data do lançamento não é válida.");
  if (v.kind !== "operacao" && v.kind !== "resumo") return fail("O tipo do lançamento não é válido.");
  const kind: LancKind = v.kind;
  const mercado = mercadoOf(v.mercado);
  if (mercado.ok === false) return fail(mercado.message);
  const ativo = text(v.ativo, LIMITS.ativo, "O ativo");
  if (ativo.ok === false) return fail(ativo.message);
  const setup = text(v.setup, LIMITS.setup, "O setup");
  if (setup.ok === false) return fail(setup.message);
  const note = text(v.note, LIMITS.note, "A observação");
  if (note.ok === false) return fail(note.message);

  if (typeof v.qty !== "number" || !Number.isFinite(v.qty) || v.qty <= 0 || v.qty > LIMITS.qty) return fail("A quantidade não é válida.");
  const qty = Math.round(v.qty * 10000) / 10000;
  if (kind === "resumo" && !Number.isInteger(qty)) return fail("Um resumo do dia conta operações inteiras.");
  if (!isInt(v.bruto) || Math.abs(v.bruto) > LIMITS.cents) return fail("O resultado bruto não é válido.");
  const mesa = v.mesa === undefined ? 0 : v.mesa;
  const taxas = v.taxas === undefined ? 0 : v.taxas;
  if (!cents(mesa, 0)) return fail("A parte da mesa não é válida.");
  if (!cents(taxas, 0)) return fail("As taxas não são válidas.");

  const out: Lanc = {
    id: v.id,
    date: v.date,
    kind,
    ativo: ativo.value,
    setup: setup.value,
    qty,
    bruto: v.bruto,
    mesa,
    taxas,
    mercado: mercado.value,
  };
  if (kind === "operacao") {
    if (v.dir !== undefined && v.dir !== null) {
      if (v.dir !== "compra" && v.dir !== "venda") return fail("A direção não é válida.");
      out.dir = v.dir as Direction;
    }
    if (v.time !== undefined && v.time !== null && v.time !== "") {
      if (typeof v.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) return fail("A hora não é válida.");
      out.time = v.time;
    }
    if (v.risco !== undefined && v.risco !== null) {
      if (!cents(v.risco, 1)) return fail("O risco não é válido.");
      out.risco = v.risco;
    }
  }
  if (v.plano !== undefined && v.plano !== null) {
    if (typeof v.plano !== "boolean") return fail('O campo "seguiu o plano" não é válido.');
    out.plano = v.plano;
  }
  if (note.value) out.note = note.value;
  return { ok: true, value: out };
}

export function checkCusto(v: unknown): Checked<Custo> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Custo inválido.");
  if (!isDate(v.date)) return fail("A data do custo não é válida.");
  const label = text(v.label, LIMITS.label, "O nome do custo");
  if (label.ok === false) return fail(label.message);
  if (!label.value) return fail("Escreva o que foi o custo.");
  if (!cents(v.cents, 1)) return fail("O valor do custo não é válido.");
  const mercado = mercadoOf(v.mercado);
  if (mercado.ok === false) return fail(mercado.message);
  return { ok: true, value: { id: v.id, date: v.date, label: label.value, cents: v.cents, mercado: mercado.value } };
}

export function checkSaque(v: unknown): Checked<Saque> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Saque inválido.");
  if (!isDate(v.date)) return fail("A data do saque não é válida.");
  if (!cents(v.valor, 1)) return fail("O valor do saque não é válido.");
  const mercado = mercadoOf(v.mercado);
  if (mercado.ok === false) return fail(mercado.message);
  const out: Saque = { id: v.id, date: v.date, valor: v.valor, mercado: mercado.value };
  if (mercado.value === "internacional") {
    if (typeof v.usdBrl !== "number" || !Number.isFinite(v.usdBrl) || v.usdBrl <= 0 || v.usdBrl > LIMITS.rate)
      return fail("O dólar do dia não é válido.");
    out.usdBrl = Math.round(v.usdBrl * 10000) / 10000;
  }
  return { ok: true, value: out };
}

export function checkNote(v: unknown): Checked<DayNote> {
  if (!isObj(v) || !isDate(v.date)) return fail("Anotação inválida.");
  const out: DayNote = { date: v.date, plano: "", revisao: "", acertos: "", erros: "" };
  for (const k of ["plano", "revisao", "acertos", "erros"] as const) {
    const t = v[k] === undefined || v[k] === null ? "" : v[k];
    if (typeof t !== "string") return fail("As anotações não são válidas.");
    if (len(t) > LIMITS.dayNote) return fail(`Cada anotação pode ter até ${LIMITS.dayNote} caracteres.`);
    out[k] = t;
  }
  return { ok: true, value: out };
}
export const noteIsEmpty = (n: Pick<DayNote, "plano" | "revisao" | "acertos" | "erros">) =>
  [n.plano, n.revisao, n.acertos, n.erros].every((t) => t.trim() === "");

export function checkMesa(v: unknown): Checked<MesaSettings> {
  if (!isObj(v)) return fail("Dados da mesa inválidos.");
  if (typeof v.mesaPct !== "number" || !Number.isFinite(v.mesaPct) || v.mesaPct < 0 || v.mesaPct > 100)
    return fail("A parte da mesa precisa ficar entre 0 e 100%.");
  if (!cents(v.goalMonth, 0)) return fail("A meta do mês não é válida.");
  if (!cents(v.goalDay, 0)) return fail("A meta por dia não é válida.");
  return { ok: true, value: { mesaPct: Math.round(v.mesaPct * 100) / 100, goalMonth: v.goalMonth, goalDay: v.goalDay } };
}

export function checkRate(v: unknown): Checked<{ month: string; rate: number }> {
  if (!isObj(v) || !isMonth(v.month)) return fail("O mês do dólar não é válido.");
  if (typeof v.rate !== "number" || !Number.isFinite(v.rate) || v.rate <= 0 || v.rate > LIMITS.rate)
    return fail("O dólar do mês não é válido.");
  return { ok: true, value: { month: v.month, rate: Math.round(v.rate * 10000) / 10000 } };
}
