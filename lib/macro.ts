// Visão macro das iniciativas: onde cada épico cai no ano (linha do ano) e em que trimestre vence (quadro por trimestre).
// Funções puras: recebem as iniciativas já filtradas e na ordem em que devem aparecer.

import { addDays, diffDays, monthShort, type ISODate } from "./dates";
import type { Epic, Initiative } from "./mock";
import { sortEpics } from "./initiatives";

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y: number) => (isLeap(y) ? 366 : 365);
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Posição de um dia no ano, de 0 (1º de janeiro) até perto de 1 (31 de dezembro). */
const frac = (year: number, d: ISODate) => diffDays(`${year}-01-01`, d) / daysInYear(year);

export type MonthSpan = { month: number; label: string; left: number; width: number };
/** Os 12 meses com a largura proporcional aos dias de cada um (frações de 0 a 1). */
export function monthSpans(year: number): MonthSpan[] {
  const total = daysInYear(year);
  let used = 0;
  return Array.from({ length: 12 }, (_, i) => {
    const days = daysInMonth(year, i + 1);
    const span = {
      month: i + 1,
      label: monthShort(`${year}-${String(i + 1).padStart(2, "0")}-01`),
      left: used / total,
      width: days / total,
    };
    used += days;
    return span;
  });
}

/** Onde cai o "hoje" na linha do ano; nada quando a data é de outro ano. */
export function todayFrac(today: ISODate, year: number): number | null {
  if (today.slice(0, 4) !== String(year)) return null;
  return (frac(year, today) * daysInYear(year) + 0.5) / daysInYear(year);
}

/** O dia em que o épico começa: o seguinte ao prazo do anterior; o primeiro começa com a iniciativa. */
export function epicFrom(init: Initiative, epic: Epic): ISODate {
  const sorted = sortEpics(init.epics);
  const i = sorted.findIndex((e) => e.id === epic.id);
  const from = i > 0 ? addDays(sorted[i - 1].deadline, 1) : init.start;
  return from > epic.deadline ? epic.deadline : from;
}

export type YearSeg = {
  epic: Epic;
  /** Posição na sequência da iniciativa (1, 2, 3…). */
  n: number;
  from: ISODate;
  to: ISODate;
  /** Frações da largura da linha do ano. */
  left: number;
  width: number;
  /** O épico começa antes ou termina depois do ano mostrado. */
  cutStart: boolean;
  cutEnd: boolean;
};

/** Os épicos da iniciativa que tocam o ano, em sequência, com a posição na linha do ano; `outside` conta os que ficam de fora dele. */
export function yearLayout(init: Initiative, year: number): { segs: YearSeg[]; outside: number } {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const total = daysInYear(year);
  const sorted = sortEpics(init.epics);
  const segs: YearSeg[] = [];
  let outside = 0;
  sorted.forEach((epic, i) => {
    const from = epicFrom(init, epic);
    const to = epic.deadline;
    if (to < first || from > last) {
      outside += 1;
      return;
    }
    const a = from < first ? first : from;
    const b = to > last ? last : to;
    segs.push({
      epic,
      n: i + 1,
      from,
      to,
      left: diffDays(first, a) / total,
      width: (diffDays(a, b) + 1) / total,
      cutStart: from < first,
      cutEnd: to > last,
    });
  });
  return { segs, outside };
}

/** Épico anterior e seguinte na sequência, e a posição dele (1 de N). */
export function epicNeighbors(init: Initiative, epicId: string) {
  const sorted = sortEpics(init.epics);
  const i = sorted.findIndex((e) => e.id === epicId);
  return {
    prev: i > 0 ? sorted[i - 1] : null,
    next: i >= 0 && i < sorted.length - 1 ? sorted[i + 1] : null,
    n: i + 1,
    total: sorted.length,
  };
}

export type QuarterRow = { init: Initiative; rank: number; epics: { epic: Epic; n: number }[] };
export type QuarterColumn = { q: 1 | 2 | 3 | 4; months: string; rows: QuarterRow[]; epicCount: number; hours: number };

const QUARTER_MONTHS = ["jan a mar", "abr a jun", "jul a set", "out a dez"];

/**
 * O quadro por trimestre: cada épico entra no trimestre do seu prazo, dentro da iniciativa (na ordem recebida, que é a de prioridade).
 * `rank` é a posição da iniciativa na lista recebida (1, 2, 3…). `empty` são as iniciativas sem épicos (ainda sem prazo),
 * `outside` conta os épicos com prazo fora do ano.
 */
export function quarterBoard(ranked: Initiative[], year: number) {
  const cols: QuarterColumn[] = ([1, 2, 3, 4] as const).map((q) => ({
    q,
    months: QUARTER_MONTHS[q - 1],
    rows: [],
    epicCount: 0,
    hours: 0,
  }));
  const empty: { init: Initiative; rank: number }[] = [];
  let outside = 0;
  ranked.forEach((init, idx) => {
    const rank = idx + 1;
    const sorted = sortEpics(init.epics);
    if (sorted.length === 0) {
      empty.push({ init, rank });
      return;
    }
    const byQuarter: Record<number, { epic: Epic; n: number }[]> = { 1: [], 2: [], 3: [], 4: [] };
    sorted.forEach((epic, i) => {
      if (epic.deadline.slice(0, 4) !== String(year)) {
        outside += 1;
        return;
      }
      const month = Number(epic.deadline.slice(5, 7));
      byQuarter[Math.ceil(month / 3)].push({ epic, n: i + 1 });
    });
    for (const col of cols) {
      const list = byQuarter[col.q];
      if (list.length === 0) continue;
      col.rows.push({ init, rank, epics: list });
      col.epicCount += list.length;
      col.hours += list.reduce((s, x) => s + x.epic.effort, 0);
    }
  });
  return { cols, empty, outside };
}
