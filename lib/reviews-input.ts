// Confere o que chega do navegador antes de gravar uma revisão ou o fechamento de um mês. Funções puras, com teste de unidade.
// Os limites são os do banco (migração 08): o servidor não confia no que vem da tela.

import { UUID } from "./ids";
import type { Answers, Review } from "./mock";
import type { HouseSnapshot, MonthClosing } from "./painel";

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};
const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

export const LIMITS = { period: 80, summary: 600, answer: 2000, priority: 160, priorities: 3 } as const;
const kinds: Review["kind"][] = ["Semanal", "Mensal", "Trimestral", "Anual"];

/** O período que a revisão cobre: a segunda-feira da semana, o mês, o trimestre ("2027-Q1") ou o ano. */
export const isReviewKey = (kind: Review["kind"], key: unknown): key is string => {
  if (kind === "Semanal") return isDate(key);
  if (kind === "Mensal") return isMonth(key);
  if (kind === "Trimestral") return typeof key === "string" && /^\d{4}-Q[1-4]$/.test(key);
  return typeof key === "string" && /^\d{4}$/.test(key);
};

function checkAnswers(v: unknown): Checked<Answers | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (!isObj(v)) return fail("As respostas da revisão não são válidas.");
  const out: Answers = { worked: "", blocked: "", change: "" };
  for (const k of ["worked", "blocked", "change"] as const) {
    const t = v[k] === undefined ? "" : v[k];
    if (typeof t !== "string") return fail("As respostas da revisão não são válidas.");
    if ([...t].length > LIMITS.answer) return fail(`Cada resposta pode ter até ${LIMITS.answer} caracteres.`);
    out[k] = t;
  }
  return { ok: true, value: out };
}

/** A revisão como o servidor a grava: sem `author`, que é sempre quem está logado e o banco põe sozinho. */
export type ReviewInput = Omit<Review, "author">;

export function checkReview(v: unknown): Checked<ReviewInput> {
  if (!isObj(v) || typeof v.id !== "string" || !UUID.test(v.id)) return fail("Revisão inválida.");
  if (!(kinds as unknown[]).includes(v.kind)) return fail("O tipo da revisão não é válido.");
  const kind = v.kind as Review["kind"];
  if (typeof v.period !== "string" || v.period.trim().length === 0 || [...v.period].length > LIMITS.period)
    return fail("O período da revisão não é válido.");
  const summary = v.summary === undefined ? "" : v.summary;
  if (typeof summary !== "string" || [...summary].length > LIMITS.summary) return fail("O resumo da revisão é longo demais.");
  if (!isDate(v.date)) return fail("A data da revisão não é válida.");
  if (!isReviewKey(kind, v.key)) return fail("O período que a revisão cobre não é válido.");
  const answers = checkAnswers(v.answers);
  if (answers.ok === false) return fail(answers.message);
  let priorities: string[] | undefined;
  if (v.priorities !== undefined) {
    if (!Array.isArray(v.priorities) || v.priorities.length > LIMITS.priorities) return fail(`Use até ${LIMITS.priorities} prioridades.`);
    priorities = [];
    for (const p of v.priorities) {
      if (typeof p !== "string") return fail("As prioridades não são válidas.");
      const t = p.trim();
      if (t.length === 0) continue;
      if ([...t].length > LIMITS.priority) return fail(`Cada prioridade pode ter até ${LIMITS.priority} caracteres.`);
      priorities.push(t);
    }
  }
  return {
    ok: true,
    value: {
      id: v.id,
      kind,
      period: v.period.trim(),
      summary,
      date: v.date,
      key: v.key,
      ...(answers.value ? { answers: answers.value } : {}),
      ...(priorities && priorities.length > 0 ? { priorities } : {}),
    },
  };
}

const isCents = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e13;

function checkHouse(v: unknown): Checked<HouseSnapshot | undefined> {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (!isObj(v) || !isCents(v.patrimonio) || !isCents(v.reserva) || !isCents(v.resultado) || !isCents(v.aporte))
    return fail("A foto da casa no fechamento não é válida.");
  return {
    ok: true,
    value: {
      patrimonio: Math.round(v.patrimonio),
      reserva: Math.round(v.reserva),
      resultado: Math.round(v.resultado),
      aporte: Math.round(v.aporte),
    },
  };
}

export function checkClosing(v: unknown): Checked<MonthClosing> {
  if (!isObj(v) || !isMonth(v.month)) return fail("O mês do fechamento não é válido.");
  if (typeof v.salary !== "number" || !Number.isFinite(v.salary) || v.salary < 0 || v.salary > 1e10)
    return fail("O salário do fechamento não é válido.");
  if (typeof v.trading !== "number" || !Number.isFinite(v.trading) || Math.abs(v.trading) > 1e10)
    return fail("O trading do fechamento não é válido.");
  if (!isDate(v.closedOn)) return fail("A data do fechamento não é válida.");
  const house = checkHouse(v.house);
  if (house.ok === false) return fail(house.message);
  return {
    ok: true,
    value: {
      month: v.month,
      salary: Math.round(v.salary),
      trading: Math.round(v.trading),
      closedOn: v.closedOn,
      ...(house.value ? { house: house.value } : {}),
    },
  };
}

export const checkMonth = (v: unknown): Checked<string> => (isMonth(v) ? { ok: true, value: v } : fail("O mês não é válido."));
export const checkId = (v: unknown): Checked<string> =>
  typeof v === "string" && UUID.test(v) ? { ok: true, value: v } : fail("Revisão inválida.");
