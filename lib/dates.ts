// Datas como texto no formato "2027-03-10".
// Tudo é calculado em UTC, para o dia nunca andar por causa do fuso horário.

export type ISODate = string;

const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DAY_LONG = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MONTH_LONG = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTH_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function parts(iso: ISODate) {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}
function toMs(iso: ISODate) {
  const { y, m, d } = parts(iso);
  return Date.UTC(y, m - 1, d);
}
function fromMs(ms: number): ISODate {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export const addDays = (iso: ISODate, n: number) => fromMs(toMs(iso) + n * DAY_MS);
/** 0 = domingo, 1 = segunda, ... 6 = sábado. */
export const weekday = (iso: ISODate) => new Date(toMs(iso)).getUTCDay();
/** A semana vai de segunda a domingo. */
export const startOfWeek = (iso: ISODate) => addDays(iso, -((weekday(iso) + 6) % 7));
export const endOfWeek = (iso: ISODate) => addDays(startOfWeek(iso), 6);
export const startOfMonth = (iso: ISODate) => `${iso.slice(0, 7)}-01`;
export function endOfMonth(iso: ISODate) {
  const { y, m } = parts(iso);
  return fromMs(Date.UTC(y, m, 0));
}
/** Soma meses mantendo o dia, ou o último dia do mês quando ele não existe (31 de jan + 1 = 28 de fev). */
export function addMonths(iso: ISODate, n: number) {
  const { y, m, d } = parts(iso);
  const first = Date.UTC(y, m - 1 + n, 1);
  const t = new Date(first);
  const lastDay = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return fromMs(first + (Math.min(d, lastDay) - 1) * DAY_MS);
}
/** Quantos dias de from até to (negativo quando to vem antes). */
export const diffDays = (from: ISODate, to: ISODate) => Math.round((toMs(to) - toMs(from)) / DAY_MS);
/** Todos os dias de from até to, inclusive. */
export function daysBetween(from: ISODate, to: ISODate) {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export const dayShort = (iso: ISODate) => DAY_SHORT[weekday(iso)];
export const dayNumber = (iso: ISODate) => parts(iso).d;
export const monthShort = (iso: ISODate) => MONTH_SHORT[parts(iso).m - 1];

/** "8 a 14 de março", "28 de fev a 6 de mar" ou "10 de março" quando é um dia só. */
export function formatRange(from: ISODate, to: ISODate) {
  const a = parts(from);
  const b = parts(to);
  if (from === to) return `${a.d} de ${MONTH_LONG[a.m - 1]}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} a ${b.d} de ${MONTH_LONG[a.m - 1]}`;
  if (a.y === b.y) return `${a.d} de ${MONTH_SHORT[a.m - 1]} a ${b.d} de ${MONTH_SHORT[b.m - 1]}`;
  return `${a.d} de ${MONTH_SHORT[a.m - 1]} de ${a.y} a ${b.d} de ${MONTH_SHORT[b.m - 1]} de ${b.y}`;
}
/** "Quarta-feira, 10 de março". */
export function formatLong(iso: ISODate) {
  const { d, m } = parts(iso);
  return cap(`${DAY_LONG[weekday(iso)]}, ${d} de ${MONTH_LONG[m - 1]}`);
}
/** "Março de 2027". */
export function formatMonthYear(iso: ISODate) {
  const { y, m } = parts(iso);
  return `${cap(MONTH_LONG[m - 1])} de ${y}`;
}

export type Quarter = 1 | 2 | 3 | 4;
export function quarterOf(iso: ISODate): { year: number; q: Quarter } {
  const { y, m } = parts(iso);
  return { year: y, q: (Math.floor((m - 1) / 3) + 1) as Quarter };
}
export function quarterRange(year: number, q: Quarter) {
  return { from: `${year}-${pad((q - 1) * 3 + 1)}-01`, to: endOfMonth(`${year}-${pad(q * 3)}-01`) };
}
/** "1º trimestre de 2027". */
export const quarterLabel = (year: number, q: Quarter) => `${q}º trimestre de ${year}`;
/** "2027-01" vira "janeiro". */
export const monthName = (ym: string) => MONTH_LONG[Number(ym.slice(5, 7)) - 1];
/** "31 mar". */
export const formatShort = (iso: ISODate) => `${parts(iso).d} ${MONTH_SHORT[parts(iso).m - 1]}`;
