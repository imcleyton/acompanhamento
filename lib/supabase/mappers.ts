// Do banco para o app e de volta: linhas de profiles, house_settings e access_levels. Funções puras, sem rede, para testar.
// Qualquer valor fora do formato volta ao padrão, tela por tela: um dado estragado nunca quebra a página.

import { defaultMatrix, parseMatrix, type Matrix } from "../access";
import type { Person } from "../mock";
import { parseAccent, parseStoredProfile, sameProfile, type AccentId, type ProfileData } from "../profile";
import { defaultSettings, type Settings } from "../settings";

export type ProfileRow = {
  id: string;
  role: string;
  name: string | null;
  nickname: string | null;
  color: string | null;
  accent: string | null;
  phrase: string | null;
  photo: string | null;
};

/** O perfil como o app o usa. Usa as mesmas conferências de quem lê o que estava guardado no navegador. */
export function profileFromRow(
  row: Pick<ProfileRow, "name" | "nickname" | "color" | "phrase" | "photo">,
  fallback: ProfileData,
): ProfileData {
  return parseStoredProfile(
    JSON.stringify({ name: row.name, nickname: row.nickname, color: row.color, phrase: row.phrase, photo: row.photo }),
    fallback,
  );
}

export const accentFromRow = (row: Pick<ProfileRow, "accent">): AccentId => parseAccent(row.accent);

/** O que se grava em profiles ao salvar o perfil. */
export const profileUpdate = (p: ProfileData) => ({ name: p.name, nickname: p.nickname, color: p.color, phrase: p.phrase, photo: p.photo });

const num = (v: unknown, fallback: number) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
};

export function settingsFromRow(r: Record<string, unknown> | null | undefined): Settings {
  const d = defaultSettings;
  if (!r) return d;
  return {
    salary: num(r.salary, d.salary),
    target: num(r.target, d.target),
    householdExpense: num(r.household_expense, d.householdExpense),
    reserveTarget: num(r.reserve_target, d.reserveTarget),
    aporteGoal: num(r.aporte_goal, d.aporteGoal),
    usdBrl: num(r.usd_brl, d.usdBrl),
    taxRef: num(r.tax_ref, d.taxRef),
    tradingMonthUsd: num(r.trading_month_usd, d.tradingMonthUsd),
    tradingDayUsd: num(r.trading_day_usd, d.tradingDayUsd),
  };
}

export const settingsUpdate = (s: Settings) => ({
  salary: s.salary,
  target: s.target,
  household_expense: s.householdExpense,
  reserve_target: s.reserveTarget,
  aporte_goal: s.aporteGoal,
  usd_brl: s.usdBrl,
  tax_ref: s.taxRef,
  trading_month_usd: s.tradingMonthUsd,
  trading_day_usd: s.tradingDayUsd,
  updated_at: new Date().toISOString(),
});

/** O acesso de uma pessoa a partir das linhas de access_levels. Tela sem linha fica no padrão da casa. */
export const matrixFromRows = (rows: { screen: string; level: string }[] | null | undefined): Matrix =>
  rows && rows.length > 0 ? parseMatrix(Object.fromEntries(rows.map((r) => [r.screen, r.level]))) : { ...defaultMatrix };

/** Quem é quem: quem cuida da casa é `keeper`; a outra pessoa, `member`. */
export const personOfRole = (role: string, keeper: Person, guest: Person): Person | null =>
  role === "keeper" ? keeper : role === "member" ? guest : null;

export type HousePerson = {
  person: Person;
  /** A conta já existe no Supabase e entrou na casa. */
  hasAccount: boolean;
  /** Só para quem cuida da casa: o e-mail reservado quando a conta ainda não foi criada. */
  waitingEmail?: string;
};

export type House = {
  profiles: Record<Person, ProfileData>;
  accents: Record<Person, AccentId>;
  /** O acesso da outra pessoa, tela por tela. */
  matrix: Matrix;
  people: HousePerson[];
};

/**
 * O que levar do navegador para o banco na primeira vez em que a pessoa entra com o banco ligado. Só se leva o que o banco
 * ainda tem de padrão (nunca se sobrescreve o que já foi salvo lá) e só o que a pessoa de fato mudou neste navegador.
 */
export function planMigration(input: {
  db: ProfileData;
  dbAccent: AccentId;
  stored: ProfileData;
  storedAccent: AccentId;
  fallback: ProfileData;
}): { profile?: ProfileData; accent?: AccentId } {
  const plan: { profile?: ProfileData; accent?: AccentId } = {};
  if (sameProfile(input.db, input.fallback) && !sameProfile(input.stored, input.fallback)) plan.profile = input.stored;
  if (input.dbAccent === "padrao" && input.storedAccent !== "padrao") plan.accent = input.storedAccent;
  return plan;
}
