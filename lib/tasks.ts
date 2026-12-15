// Regras das tarefas, sem dados e sem React: servem ao servidor e às telas.

import { addDays, daysBetween, diffDays, weekday, type ISODate } from "./dates";
import type { Person, Pillar, Task } from "./mock";

export const pillars: Pillar[] = ["Estudo", "Trabalho", "Gestão"];

/**
 * Quem pode ver uma tarefa ou iniciativa: o responsável sempre, e a outra pessoa só quando
 * ela é compartilhada com a casa. No Supabase esta regra vira política de acesso (RLS).
 */
export function isVisibleTo(t: { owner: Person; shared: boolean }, viewer: Person) {
  return t.owner === viewer || t.shared;
}

export type Hours = Record<Pillar, { planned: number; done: number }>;

/** Horas planejadas e feitas por pilar. */
export function sumHours(items: { pillar: Pillar; hours: number; done: boolean }[]): Hours {
  const out: Hours = {
    Estudo: { planned: 0, done: 0 },
    Trabalho: { planned: 0, done: 0 },
    Gestão: { planned: 0, done: 0 },
  };
  for (const a of items) {
    out[a.pillar].planned += a.hours;
    if (a.done) out[a.pillar].done += a.hours;
  }
  return out;
}

/** 1 vira "1" e 1,5 vira "1,5". */
export function fmtH(n: number) {
  return String(Math.round(n * 10) / 10).replace(".", ",");
}

// ---------- Soma na meta de uma iniciativa ----------

/** Metas em horas somam as horas da tarefa; as outras (podcasts, filmes, testes...) somam uma quantidade. */
export const isHoursUnit = (unit: string) => unit.trim().toLowerCase() === "horas";

/** Uma quantidade com a unidade da meta: "1 h", "2 podcasts". */
export const amountText = (n: number, unit: string) => `${fmtH(n)} ${isHoursUnit(unit) ? "h" : unit}`;

/** Quanto uma tarefa concluída soma na meta: as horas dela, se a meta é em horas; senão a quantidade (1 sem valor). */
export const contribution = (t: Pick<Task, "hours" | "amount">, unit: string) => (isHoursUnit(unit) ? t.hours : (t.amount ?? 1));

// ---------- Repetir e planejar ----------

/** Quantas tarefas uma repetição ou um planejamento pode criar de uma vez, e até onde o período pode ir. */
export const MAX_CREATED = 366;
export const MAX_SPAN_DAYS = 366;

/** Dias úteis: segunda a sexta (0 é domingo). */
export const WEEKDAYS = [1, 2, 3, 4, 5];

/** As datas de uma repetição: de `from` a `to`, só nos dias da semana escolhidos. Vazio se o período for inválido ou longo demais. */
export function repeatDates(from: ISODate, to: ISODate, days: number[]): ISODate[] {
  if (to < from || diffDays(from, to) > MAX_SPAN_DAYS || days.length === 0) return [];
  return daysBetween(from, to).filter((d) => days.includes(weekday(d)));
}

export type Plan = {
  /** Datas das sessões que serão criadas, da mais cedo para a mais tarde. */
  dates: ISODate[];
  /** Quanto falta somar na meta e ainda não está planejado. */
  missing: number;
  /** Quanto as sessões criadas somam, no total. */
  covers: number;
  /** Dias livres do período nos dias da semana escolhidos (sem sessão desta meta). */
  free: number;
  /** Faltou espaço no período: as sessões não cobrem o que falta. */
  short: boolean;
};

/**
 * Planeja sessões na agenda para o que falta de uma meta. Cada sessão soma `per` na meta, uma por dia escolhido, a partir do
 * primeiro dia livre do período; os dias que já têm uma tarefa desta meta ficam de fora, para planejar de novo não duplicar.
 * O número de dias da semana escolhidos é o que "dilui" a meta: menos dias por semana, mais semanas até cobrir tudo.
 */
export function planSessions(i: { missing: number; per: number; from: ISODate; to: ISODate; days: number[]; taken: ISODate[] }): Plan {
  const missing = Math.max(0, i.missing);
  const free = repeatDates(i.from, i.to, i.days).filter((d) => !i.taken.includes(d));
  if (missing === 0 || !(i.per > 0)) return { dates: [], missing, covers: 0, free: free.length, short: false };
  const needed = Math.min(MAX_CREATED, Math.ceil(missing / i.per - 1e-9));
  const dates = free.slice(0, needed);
  return { dates, missing, covers: dates.length * i.per, free: free.length, short: dates.length < needed };
}
