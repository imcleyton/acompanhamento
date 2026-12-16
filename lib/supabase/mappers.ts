// Do banco para o app e de volta: linhas de profiles, house_settings e access_levels. Funções puras, sem rede, para testar.
// Qualquer valor fora do formato volta ao padrão, tela por tela: um dado estragado nunca quebra a página.

import { defaultMatrix, parseMatrix, type Matrix } from "../access";
import type { Answers, Epic, EpicTask, Initiative, Person, Pillar, Priority, Review, Task, TaskLink } from "../mock";
import type { HouseSnapshot, MonthClosing } from "../painel";
import {
  isPhotoUrl,
  isStoredPhoto,
  parseAccent,
  parseStoredProfile,
  photoUrl,
  sameProfile,
  type AccentId,
  type ProfileData,
} from "../profile";
import { defaultSettings, type Settings } from "../settings";
import type { Custo, DayNote, Direction, Lanc, Mercado, MesaSettings, Saque } from "../trading";
import type { Card, Exception, Financiamento, Mode, Owner, Step, Titulo } from "../finance";
import {
  assetClasses,
  proventoKinds,
  purposes,
  type AssetClass,
  type Ativo,
  type Movimento,
  type PricePoint,
  type Purpose,
} from "../invest";
import { bemTypes, type Bem, type BemType } from "../wealth";

export type ProfileRow = {
  id: string;
  role: string;
  name: string | null;
  nickname: string | null;
  color: string | null;
  accent: string | null;
  phrase: string | null;
  /** A foto no formato antigo (imagem dentro de um texto). Só resta nas fotos que ainda não foram para o Storage. */
  photo: string | null;
  /** O arquivo da foto no Storage: <casa>/<pessoa>/<id>.jpg. */
  photo_path?: string | null;
};

/** O endereço da foto de um perfil, ou null se não tem. A foto no Storage vale mais que a do formato antigo. */
export function photoRefFromRow(row: Pick<ProfileRow, "id" | "photo" | "photo_path">): string | null {
  const m = typeof row.photo_path === "string" ? /\/([0-9a-f-]{36})\.jpg$/.exec(row.photo_path) : null;
  if (m) {
    const url = photoUrl(row.id, m[1]);
    return isPhotoUrl(url) ? url : null;
  }
  return isStoredPhoto(row.photo) ? photoUrl(row.id, "legacy") : null;
}

/** O perfil como o app o usa. Usa as mesmas conferências de quem lê o que estava guardado no navegador. */
export function profileFromRow(
  row: Pick<ProfileRow, "id" | "name" | "nickname" | "color" | "phrase" | "photo" | "photo_path">,
  fallback: ProfileData,
): ProfileData {
  return parseStoredProfile(
    JSON.stringify({ name: row.name, nickname: row.nickname, color: row.color, phrase: row.phrase, photo: photoRefFromRow(row) }),
    fallback,
  );
}

export const accentFromRow = (row: Pick<ProfileRow, "accent">): AccentId => parseAccent(row.accent);

/** O que se grava em profiles ao salvar o perfil. A foto não entra aqui: ela vai para o Storage e a ação cuida de `photo_path`. */
export const profileUpdate = (p: ProfileData) => ({ name: p.name, nickname: p.nickname, color: p.color, phrase: p.phrase });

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
  /** O id do perfil de cada pessoa que já tem conta; nulo enquanto a conta não existe. */
  ids: Record<Person, string | null>;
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

// ---------- Iniciativas e Agenda ----------

export type InitiativeRow = {
  id: string;
  owner_id: string;
  title: string;
  pillar: string;
  priority: string;
  start_date: string;
  reward: string | null;
  shared: boolean;
  created_at?: string | null;
};
export type EpicRow = {
  id: string;
  initiative_id: string;
  title: string;
  deadline: string;
  effort: number | string | null;
  reward: string | null;
  position: number | null;
};
export type GoalRow = {
  id: string;
  epic_id: string;
  title: string;
  unit: string;
  target: number | string;
  current: number | string | null;
  month: string | null;
  position: number | null;
};
export type TaskRow = {
  id: string;
  owner_id: string;
  title: string;
  pillar: string;
  date: string;
  hours: number | string | null;
  shared: boolean;
  done: boolean;
  link_epic_task_id: string | null;
  amount: number | string | null;
  series: string | null;
  created_at?: string | null;
};

const pillars: Pillar[] = ["Estudo", "Trabalho", "Gestão"];
const priorities: Priority[] = ["alta", "media", "baixa"];
const asPillar = (v: unknown): Pillar => ((pillars as unknown[]).includes(v) ? (v as Pillar) : "Gestão");
const asPriority = (v: unknown): Priority => ((priorities as unknown[]).includes(v) ? (v as Priority) : "media");
const byPosition = <T extends { position: number | null }>(a: T, b: T) => (a.position ?? 0) - (b.position ?? 0);
const byCreated = (a: { created_at?: string | null; id: string }, b: { created_at?: string | null; id: string }) =>
  (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id);

/** Quem é o dono de uma linha: o id do perfil vira o nome da pessoa. Linha de quem não é da casa fica de fora. */
export type PersonOfId = (id: string) => Person | null;

/** As iniciativas com os épicos e as metas dentro, na ordem em que foram criadas. */
export function initiativesFromRows(inits: InitiativeRow[], epics: EpicRow[], goals: GoalRow[], personOf: PersonOfId): Initiative[] {
  const goalsOf = new Map<string, GoalRow[]>();
  for (const g of goals) goalsOf.set(g.epic_id, [...(goalsOf.get(g.epic_id) ?? []), g]);
  const epicsOf = new Map<string, EpicRow[]>();
  for (const e of epics) epicsOf.set(e.initiative_id, [...(epicsOf.get(e.initiative_id) ?? []), e]);
  const out: Initiative[] = [];
  for (const r of [...inits].sort(byCreated)) {
    const owner = personOf(r.owner_id);
    if (!owner) continue;
    out.push({
      id: r.id,
      title: r.title,
      pillar: asPillar(r.pillar),
      owner,
      shared: !!r.shared,
      priority: asPriority(r.priority),
      start: r.start_date,
      reward: r.reward ?? "",
      epics: [...(epicsOf.get(r.id) ?? [])].sort(byPosition).map((e) => ({
        id: e.id,
        title: e.title,
        deadline: e.deadline,
        effort: num(e.effort, 0),
        reward: e.reward ?? "",
        tasks: [...(goalsOf.get(e.id) ?? [])].sort(byPosition).map((g) => ({
          id: g.id,
          title: g.title,
          unit: g.unit,
          target: num(g.target, 0),
          current: num(g.current, 0),
          ...(g.month ? { month: g.month } : {}),
        })),
      })),
    });
  }
  return out;
}

/** Onde cada meta mora, para uma tarefa ligada a uma meta achar a iniciativa e o épico dela. */
export function goalIndex(list: Initiative[]): Map<string, TaskLink> {
  const index = new Map<string, TaskLink>();
  for (const i of list)
    for (const e of i.epics) for (const g of e.tasks) index.set(g.id, { initiativeId: i.id, epicId: e.id, taskId: g.id });
  return index;
}

/** As tarefas da agenda, por data. A ligação com uma meta que a pessoa não vê (ou que não existe mais) é descartada. */
export function tasksFromRows(rows: TaskRow[], index: Map<string, TaskLink>, personOf: PersonOfId): Task[] {
  const out: Task[] = [];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || byCreated(a, b))) {
    const owner = personOf(r.owner_id);
    if (!owner) continue;
    const link = r.link_epic_task_id ? index.get(r.link_epic_task_id) : undefined;
    const amount = r.amount === null || r.amount === undefined ? undefined : num(r.amount, 0);
    out.push({
      id: r.id,
      title: r.title,
      pillar: asPillar(r.pillar),
      date: r.date,
      hours: num(r.hours, 0),
      owner,
      shared: !!r.shared,
      done: !!r.done,
      ...(link ? { link } : {}),
      ...(amount ? { amount } : {}),
      ...(r.series ? { series: r.series } : {}),
    });
  }
  return out;
}

/** A tarefa como se grava em tasks. `house_id` o banco põe sozinho. */
export const taskToRow = (t: Task, ownerId: string) => ({
  id: t.id,
  owner_id: ownerId,
  title: t.title,
  pillar: t.pillar,
  date: t.date,
  hours: t.hours,
  shared: t.shared,
  done: t.done,
  link_epic_task_id: t.link?.taskId ?? null,
  amount: t.amount ?? null,
  series: t.series ?? null,
});

export const initiativeToRow = (i: Initiative, ownerId: string) => ({
  id: i.id,
  owner_id: ownerId,
  title: i.title,
  pillar: i.pillar,
  priority: i.priority,
  start_date: i.start,
  reward: i.reward,
  shared: i.shared,
});

/** O que Editar iniciativa muda, e só isso: data de início, épicos e metas não são tocados. */
export const initiativeEditToRow = (
  i: { title: string; pillar: Initiative["pillar"]; priority: Initiative["priority"]; shared: boolean; reward: string },
  ownerId: string,
) => ({ owner_id: ownerId, title: i.title, pillar: i.pillar, priority: i.priority, reward: i.reward, shared: i.shared });
export const epicEditToRow = (e: { title: string; deadline: string; effort: number; reward: string }) => ({
  title: e.title,
  deadline: e.deadline,
  effort: e.effort,
  reward: e.reward,
});
/** Nome, unidade, alvo e mês de uma meta; o andamento (`current`) tem a sua própria gravação. */
export const goalEditToRow = (g: { title: string; unit: string; target: number; month?: string }) => ({
  title: g.title,
  unit: g.unit,
  target: g.target,
  month: g.month ?? null,
});

export const epicToRow = (e: Epic, initiativeId: string, position: number) => ({
  id: e.id,
  initiative_id: initiativeId,
  title: e.title,
  deadline: e.deadline,
  effort: e.effort,
  reward: e.reward,
  position,
});

export const goalToRow = (g: EpicTask, epicId: string, position: number) => ({
  id: g.id,
  epic_id: epicId,
  title: g.title,
  unit: g.unit,
  target: g.target,
  current: g.current,
  month: g.month ?? null,
  position,
});

// ---------- Revisões e fechamento do mês ----------

export type ReviewRow = {
  id: string;
  author_id: string;
  kind: string;
  period: string;
  summary: string | null;
  date: string;
  key: string | null;
  answers: unknown;
  priorities: string[] | null;
};
export type ClosingRow = {
  owner_id: string;
  month: string;
  salary: number | string;
  trading: number | string;
  closed_on: string;
  house_snapshot: unknown;
};

const kinds: Review["kind"][] = ["Semanal", "Mensal", "Trimestral", "Anual"];
const asKind = (v: unknown): Review["kind"] => ((kinds as unknown[]).includes(v) ? (v as Review["kind"]) : "Semanal");
const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** As três respostas guardadas em jsonb; qualquer coisa fora do formato vira "sem respostas". */
export function answersFromJson(v: unknown): Answers | undefined {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  return { worked: text(o.worked), blocked: text(o.blocked), change: text(o.change) };
}

/** A revisão como a tela a usa. Quem escreveu é sempre quem leu: o banco só entrega as revisões de quem está logado. */
export function reviewFromRow(r: ReviewRow, author: Person): Review {
  const answers = answersFromJson(r.answers);
  const priorities = Array.isArray(r.priorities) ? r.priorities.filter((p) => typeof p === "string") : [];
  return {
    id: r.id,
    kind: asKind(r.kind),
    period: r.period,
    summary: text(r.summary),
    author,
    date: r.date,
    ...(r.key ? { key: r.key } : {}),
    ...(answers ? { answers } : {}),
    ...(priorities.length > 0 ? { priorities } : {}),
  };
}

/** A revisão como se grava em reviews. `author_id` o banco põe sozinho (quem está logado). */
export const reviewToRow = (r: Omit<Review, "author">) => ({
  id: r.id,
  kind: r.kind,
  period: r.period,
  summary: r.summary,
  date: r.date,
  key: r.key ?? null,
  answers: r.answers ?? null,
  priorities: r.priorities ?? [],
});

const cents = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/** A foto da casa guardada no fechamento; incompleta ou estragada vira "sem foto" e a tela usa a de agora. */
export function houseFromJson(v: unknown): HouseSnapshot | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const o = v as Record<string, unknown>;
  const [patrimonio, reserva, resultado, aporte] = [cents(o.patrimonio), cents(o.reserva), cents(o.resultado), cents(o.aporte)];
  if (patrimonio === null || reserva === null || resultado === null || aporte === null) return undefined;
  return { patrimonio, reserva, resultado, aporte };
}

export function closingFromRow(r: ClosingRow): MonthClosing {
  const house = houseFromJson(r.house_snapshot);
  return { month: r.month, salary: num(r.salary, 0), trading: num(r.trading, 0), closedOn: r.closed_on, ...(house ? { house } : {}) };
}

export const closingToRow = (c: MonthClosing) => ({
  month: c.month,
  salary: Math.round(c.salary),
  trading: Math.round(c.trading),
  closed_on: c.closedOn,
  house_snapshot: c.house ?? null,
});

// ---------- Trading ----------
// Dinheiro em centavos (bigint no banco), na moeda do mercado. Campos opcionais do app são null no banco.

export type TradingLancRow = {
  id: string;
  date: string;
  time: string | null;
  kind: string;
  ativo: string | null;
  setup: string | null;
  dir: string | null;
  qty: number | string;
  bruto: number | string;
  mesa: number | string;
  taxas: number | string;
  risco: number | string | null;
  plano: boolean | null;
  note: string | null;
  mercado: string | null;
};
export type TradingCustoRow = { id: string; date: string; label: string; cents: number | string; mercado: string | null };
export type TradingSaqueRow = { id: string; date: string; valor: number | string; usd_brl: number | string | null; mercado: string | null };
export type TradingNoteRow = { date: string; plano: string | null; revisao: string | null; acertos: string | null; erros: string | null };
export type TradingRateRow = { month: string; rate: number | string };
export type TradingSettingsRow = { mesa_pct: number | string; goal_month: number | string; goal_day: number | string };

const mercadoFromRow = (v: string | null | undefined): Mercado => (v === "brasil" ? "brasil" : "internacional");

export function lancFromRow(r: TradingLancRow): Lanc {
  const out: Lanc = {
    id: r.id,
    date: r.date,
    kind: r.kind === "resumo" ? "resumo" : "operacao",
    ativo: r.ativo ?? "",
    setup: r.setup ?? "",
    qty: num(r.qty, 0),
    bruto: num(r.bruto, 0),
    mesa: num(r.mesa, 0),
    taxas: num(r.taxas, 0),
    mercado: mercadoFromRow(r.mercado),
  };
  if (r.dir === "compra" || r.dir === "venda") out.dir = r.dir as Direction;
  if (r.time) out.time = r.time;
  if (r.risco !== null && r.risco !== undefined) out.risco = num(r.risco, 0);
  if (typeof r.plano === "boolean") out.plano = r.plano;
  if (r.note) out.note = r.note;
  return out;
}

export function lancToRow(l: Lanc) {
  return {
    id: l.id,
    date: l.date,
    time: l.time ?? null,
    kind: l.kind,
    ativo: l.ativo,
    setup: l.setup,
    dir: l.dir ?? null,
    qty: l.qty,
    bruto: l.bruto,
    mesa: l.mesa,
    taxas: l.taxas,
    risco: l.risco ?? null,
    plano: l.plano ?? null,
    note: l.note ?? null,
    mercado: l.mercado ?? "internacional",
  };
}

export const custoFromRow = (r: TradingCustoRow): Custo => ({
  id: r.id,
  date: r.date,
  label: r.label,
  cents: num(r.cents, 0),
  mercado: mercadoFromRow(r.mercado),
});
export const custoToRow = (c: Custo) => ({ id: c.id, date: c.date, label: c.label, cents: c.cents, mercado: c.mercado ?? "internacional" });

export function saqueFromRow(r: TradingSaqueRow): Saque {
  const out: Saque = { id: r.id, date: r.date, valor: num(r.valor, 0), mercado: mercadoFromRow(r.mercado) };
  if (r.usd_brl !== null && r.usd_brl !== undefined) out.usdBrl = num(r.usd_brl, 0);
  return out;
}
export const saqueToRow = (s: Saque) => ({
  id: s.id,
  date: s.date,
  valor: s.valor,
  usd_brl: s.usdBrl ?? null,
  mercado: s.mercado ?? "internacional",
});

export const noteFromRow = (r: TradingNoteRow): DayNote => ({
  date: r.date,
  plano: r.plano ?? "",
  revisao: r.revisao ?? "",
  acertos: r.acertos ?? "",
  erros: r.erros ?? "",
});
export const noteToRow = (n: DayNote) => ({ date: n.date, plano: n.plano, revisao: n.revisao, acertos: n.acertos, erros: n.erros });

export const mesaFromRow = (r: TradingSettingsRow): MesaSettings => ({
  mesaPct: num(r.mesa_pct, 0),
  goalMonth: num(r.goal_month, 0),
  goalDay: num(r.goal_day, 0),
});
export const mesaToRow = (m: MesaSettings) => ({ mesa_pct: m.mesaPct, goal_month: m.goalMonth, goal_day: m.goalDay });

/** O dólar de cada mês, como o app guarda: `{ "2027-03": 5.5 }`. Linha com valor estragado é ignorada. */
export function ratesFromRows(rows: TradingRateRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const n = num(r.rate, 0);
    if (/^\d{4}-\d{2}$/.test(r.month) && n > 0) out[r.month] = n;
  }
  return out;
}

// ---------- Finanças ----------
// A casa é uma só: nas linhas, "Casa" é um responsável vazio (owner_id nulo) e cada pessoa é o id do perfil dela.

export type CardRow = { id: string; name: string; owner_id: string | null; closing_day: number; due_day: number };
export type TituloRow = {
  id: string;
  owner_id: string | null;
  kind: string;
  description: string;
  category: string;
  mode: string;
  cents: number | string;
  count: number;
  from_n: number;
  start_date: string;
  until_date: string | null;
  card_id: string | null;
  fatura_month: string | null;
  paid: unknown;
  asset: string | null;
  ativo_id: string | null;
  saque_id: string | null;
  exceptions: unknown;
  steps: unknown;
};
export type FinanciamentoRow = {
  id: string;
  owner_id: string | null;
  description: string;
  asset: string | null;
  principal: number | string;
  rate: number | string;
  count: number;
  first_date: string;
  paid: unknown;
};
export type FaturaPagaRow = { card_id: string; month: string; paid_on: string };

/** Quem é o responsável: o id do perfil vira o nome; vazio ou desconhecido é "Casa". */
export const ownerFromId = (id: string | null, byId: Record<string, Person>): Owner => (id ? (byId[id] ?? "Casa") : "Casa");
export const ownerToId = (owner: Owner, ids: Record<Person, string | null>): string | null => (owner === "Casa" ? null : ids[owner]);

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Os pagamentos guardados `{ "1": "2027-03-10" }`; o que não for data some. */
function paidFromJson(v: unknown): Record<number, string> {
  const out: Record<number, string> = {};
  if (!isRec(v)) return out;
  for (const [k, d] of Object.entries(v))
    if (/^[1-9]\d*$/.test(k) && typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) out[Number(k)] = d;
  return out;
}
function mapFromJson<T>(v: unknown): Record<number, T> | undefined {
  if (!isRec(v)) return undefined;
  const out: Record<number, T> = {};
  for (const [k, x] of Object.entries(v)) if (/^[1-9]\d*$/.test(k) && isRec(x)) out[Number(k)] = x as T;
  return Object.keys(out).length ? out : undefined;
}

export const cardFromRow = (r: CardRow, byId: Record<string, Person>): Card => ({
  id: r.id,
  name: r.name,
  owner: ownerFromId(r.owner_id, byId),
  closingDay: num(r.closing_day, 1),
  dueDay: num(r.due_day, 1),
});
export const cardToRow = (c: Card, ids: Record<Person, string | null>) => ({
  id: c.id,
  name: c.name,
  owner_id: ownerToId(c.owner, ids),
  closing_day: c.closingDay,
  due_day: c.dueDay,
});

export function tituloFromRow(r: TituloRow, byId: Record<string, Person>): Titulo {
  const out: Titulo = {
    id: r.id,
    kind: r.kind === "receber" ? "receber" : "pagar",
    description: r.description,
    category: r.category,
    owner: ownerFromId(r.owner_id, byId),
    mode: (r.mode === "parcelado" || r.mode === "mensal" ? r.mode : "avista") as Mode,
    cents: num(r.cents, 0),
    count: num(r.count, 1),
    from: num(r.from_n, 1),
    start: r.start_date,
    paid: paidFromJson(r.paid),
  };
  if (r.until_date) out.until = r.until_date;
  if (r.card_id) out.cardId = r.card_id;
  if (r.fatura_month) out.faturaMonth = r.fatura_month;
  if (r.asset) out.asset = r.asset;
  if (r.ativo_id) out.ativoId = r.ativo_id;
  if (r.saque_id) out.saqueId = r.saque_id;
  const exceptions = mapFromJson<Exception>(r.exceptions);
  if (exceptions) out.exceptions = exceptions;
  const steps = mapFromJson<Step>(r.steps);
  if (steps) out.steps = steps;
  return out;
}
export const tituloToRow = (t: Titulo, ids: Record<Person, string | null>) => ({
  id: t.id,
  owner_id: ownerToId(t.owner, ids),
  kind: t.kind,
  description: t.description,
  category: t.category,
  mode: t.mode,
  cents: t.cents,
  count: t.count,
  from_n: t.from,
  start_date: t.start,
  until_date: t.until ?? null,
  card_id: t.cardId ?? null,
  fatura_month: t.faturaMonth ?? null,
  paid: t.paid,
  asset: t.asset ?? null,
  ativo_id: t.ativoId ?? null,
  saque_id: t.saqueId ?? null,
  exceptions: t.exceptions ?? {},
  steps: t.steps ?? {},
});

export function financiamentoFromRow(r: FinanciamentoRow, byId: Record<string, Person>): Financiamento {
  const out: Financiamento = {
    id: r.id,
    description: r.description,
    owner: ownerFromId(r.owner_id, byId),
    principal: num(r.principal, 0),
    rate: num(r.rate, 0),
    count: num(r.count, 1),
    first: r.first_date,
    paid: paidFromJson(r.paid),
  };
  if (r.asset) out.asset = r.asset;
  return out;
}
export const financiamentoToRow = (f: Financiamento, ids: Record<Person, string | null>) => ({
  id: f.id,
  owner_id: ownerToId(f.owner, ids),
  description: f.description,
  asset: f.asset ?? null,
  principal: f.principal,
  rate: f.rate,
  count: f.count,
  first_date: f.first,
  paid: f.paid,
});

/** Faturas pagas como o app guarda: `{ "cartão:mês": "data do pagamento" }`. */
export function faturasPagasFromRows(rows: FaturaPagaRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) out[`${r.card_id}:${r.month}`] = r.paid_on;
  return out;
}

// ---------- Investimentos e Patrimônio ----------

export type AtivoRow = {
  id: string;
  owner_id: string | null;
  ticker: string;
  name: string;
  cls: string;
  price: number | string;
  price_date: string;
  history: unknown;
  purpose: string;
  sell_by: string | null;
  price_source: string;
};
export type MovimentoRow = {
  id: string;
  ativo_id: string;
  date: string;
  type: string;
  qty: number | string;
  unit: number | string;
  fees: number | string;
  amount: number | string | null;
  kind: string | null;
  origin: string;
};
export type BemRow = {
  id: string;
  owner_id: string | null;
  name: string;
  type: string;
  acquired: string;
  cost: number | string;
  rate: number | string;
};

const isoDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** O histórico guardado `[{ "date": "2027-03-10", "cents": 3880 }]`; o que não for um ponto de verdade some. */
function historyFromJson(v: unknown): PricePoint[] {
  if (!Array.isArray(v)) return [];
  const out: PricePoint[] = [];
  for (const p of v) {
    if (isRec(p) && isoDay(p.date) && typeof p.cents === "number" && Number.isFinite(p.cents))
      out.push({ date: p.date, cents: Math.round(p.cents) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

const classIds = assetClasses.map((c) => c.value) as string[];
const purposeIds = purposes.map((p) => p.value) as string[];
const kindIds = proventoKinds.map((k) => k.value) as string[];
const bemTypeIds = bemTypes.map((b) => b.value) as string[];

export function ativoFromRow(r: AtivoRow, byId: Record<string, Person>): Ativo {
  const out: Ativo = {
    id: r.id,
    ticker: r.ticker,
    name: r.name || r.ticker,
    cls: (classIds.includes(r.cls) ? r.cls : "outro") as AssetClass,
    price: num(r.price, 0),
    priceDate: r.price_date,
    history: historyFromJson(r.history),
    purpose: (purposeIds.includes(r.purpose) ? r.purpose : "longo") as Purpose,
    owner: ownerFromId(r.owner_id, byId),
    priceSource: r.price_source === "importado" || r.price_source === "cotacao" ? r.price_source : "manual",
  };
  if (isoDay(r.sell_by)) out.sellBy = r.sell_by;
  return out;
}
/** A linha inteira de um ativo novo. O que muda depois (preço, histórico, edição) é gravado por partes, nas ações. */
export const ativoToRow = (a: Ativo, ids: Record<Person, string | null>) => ({
  id: a.id,
  owner_id: ownerToId(a.owner, ids),
  ticker: a.ticker,
  name: a.name,
  cls: a.cls,
  price: a.price,
  price_date: a.priceDate,
  history: a.history,
  purpose: a.purpose,
  sell_by: a.sellBy ?? null,
  price_source: a.priceSource,
});
/** O que a janela Editar ativo muda, e só isso: preço e histórico não são tocados, para não apagar o que outro aparelho gravou. */
export const ativoEditToRow = (
  e: { name: string; cls: AssetClass; purpose: Purpose; owner: Owner; sellBy?: string },
  ids: Record<Person, string | null>,
) => ({
  name: e.name,
  cls: e.cls,
  purpose: e.purpose,
  owner_id: ownerToId(e.owner, ids),
  sell_by: e.purpose === "curto" ? (e.sellBy ?? null) : null,
});

export function movimentoFromRow(r: MovimentoRow): Movimento {
  const out: Movimento = {
    id: r.id,
    ativoId: r.ativo_id,
    date: r.date,
    type: r.type === "venda" ? "venda" : r.type === "provento" ? "provento" : "compra",
    qty: num(r.qty, 0),
    unit: num(r.unit, 0),
    fees: num(r.fees, 0),
    origin: r.origin === "importado" ? "importado" : "manual",
  };
  if (r.amount !== null && r.amount !== undefined) out.amount = num(r.amount, 0);
  if (r.kind && kindIds.includes(r.kind)) out.kind = r.kind as Movimento["kind"];
  return out;
}
export const movimentoToRow = (m: Movimento) => ({
  id: m.id,
  ativo_id: m.ativoId,
  date: m.date,
  type: m.type,
  qty: m.qty,
  unit: m.unit,
  fees: m.fees,
  amount: m.amount ?? null,
  kind: m.type === "provento" ? (m.kind ?? null) : null,
  origin: m.origin === "importado" ? "importado" : "manual",
});

export const bemFromRow = (r: BemRow, byId: Record<string, Person>): Bem => ({
  id: r.id,
  name: r.name,
  type: (bemTypeIds.includes(r.type) ? r.type : "outro") as BemType,
  owner: ownerFromId(r.owner_id, byId),
  acquired: r.acquired,
  cost: num(r.cost, 0),
  rate: num(r.rate, 0),
});
export const bemToRow = (b: Bem, ids: Record<Person, string | null>) => ({
  id: b.id,
  owner_id: ownerToId(b.owner, ids),
  name: b.name,
  type: b.type,
  acquired: b.acquired,
  cost: b.cost,
  rate: b.rate,
});
