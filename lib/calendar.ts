// Calendário e texto de datas dos campos do sistema. Sem React, para testar.
// A data digitada é "dd/mm/aaaa" e o mês é "mm/aaaa"; o que o sistema guarda é "2027-03-10" e "2027-03".

import { addDays, endOfMonth, weekday, type ISODate } from "./dates";

const pad = (n: number) => String(n).padStart(2, "0");
const YEAR_MIN = 1900;
const YEAR_MAX = 2199;

export const weekdayInitials = ["D", "S", "T", "Q", "Q", "S", "S"];

/** A data existe de verdade? (31 de fevereiro não.) */
export function isRealDate(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < YEAR_MIN || y > YEAR_MAX || mo < 1 || mo > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

const digitsOf = (s: string) => s.replace(/\D/g, "");

/** "2027-03-10" vira "10/03/2027"; vazio ou inválido vira "". */
export function formatDateText(iso: string): string {
  return isRealDate(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
}

/** O que a pessoa digita vira "dd/mm/aaaa" aos poucos: só números, e a barra entra quando vem o próximo número. */
export function maskDateText(raw: string): string {
  const d = digitsOf(raw).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Lê o que foi digitado ou colado: "10/03/2027", "10032027" ou "2027-03-10". Devolve a data ou null. */
export function parseDateText(text: string): ISODate | null {
  const t = text.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return isRealDate(t) ? t : null;
  const d = digitsOf(t);
  if (d.length !== 8) return null;
  const iso = `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
  return isRealDate(iso) ? iso : null;
}

export const isRealMonth = (ym: string) => /^\d{4}-\d{2}$/.test(ym) && isRealDate(`${ym}-01`);

export function formatMonthText(ym: string): string {
  return isRealMonth(ym) ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : "";
}

export function maskMonthText(raw: string): string {
  const d = digitsOf(raw).slice(0, 6);
  return d.length <= 2 ? d : `${d.slice(0, 2)}/${d.slice(2)}`;
}

/** "03/2027", "032027" ou "2027-03" viram "2027-03". */
export function parseMonthText(text: string): string | null {
  const t = text.trim();
  if (/^\d{4}-\d{2}$/.test(t)) return isRealMonth(t) ? t : null;
  const d = digitsOf(t);
  if (d.length !== 6) return null;
  const ym = `${d.slice(2)}-${d.slice(0, 2)}`;
  return isRealMonth(ym) ? ym : null;
}

/** Soma meses a um "2027-03". */
export function shiftMonth(ym: string, n: number): string {
  const total = Number(ym.slice(0, 4)) * 12 + (Number(ym.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Os dias que o calendário mostra: seis semanas, de domingo a sábado, começando na semana do dia 1. */
export function monthGrid(ym: string): ISODate[] {
  const first = `${ym}-01`;
  const start = addDays(first, -weekday(first));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** A data cabe entre o mínimo e o máximo (cada um pode faltar)? */
export function inRange(iso: ISODate, min?: ISODate, max?: ISODate): boolean {
  return (!min || iso >= min) && (!max || iso <= max);
}

/** Puxa a data para dentro do intervalo. */
export function clampDate(iso: ISODate, min?: ISODate, max?: ISODate): ISODate {
  if (max && iso > max) return max;
  if (min && iso < min) return min;
  return iso;
}

/** Último dia de um "2027-03". */
export const lastDayOf = (ym: string): ISODate => endOfMonth(`${ym}-01`);
