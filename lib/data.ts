// Ponto único de acesso aos dados.
// Sem o Supabase ligado (modo de exemplo), devolve os dados de lib/mock*.ts. Com o Supabase ligado (produção), nunca devolve
// dado de exemplo: o que ainda não foi ligado ao banco vem vazio, com a data de hoje. À medida que cada tela é ligada ao banco,
// a função dela passa a consultar o Supabase, e as telas continuam como estão.

import { buildParcelas } from "./finance";
import { buildMovimentos } from "./invest";
import * as mock from "./mock";
import * as investMock from "./mock-invest";
import * as tradingMock from "./mock-trading";
import { reserveAt } from "./wealth";
import { isVisibleTo, sumHours } from "./tasks";
import type { Person } from "./mock";
import { withAgenda } from "./initiatives";
import { prioritiesFor } from "./reviews";
import { isSupabaseConfigured } from "./supabase/config";
import { defaultMesa, moneyToday, periodLabels, systemToday, weekFor } from "./live";
import { mercadoOf, saqueBrl } from "./trading";

/** Banco ligado: produção, sem nenhum dado de exemplo. */
const live = () => isSupabaseConfigured();

export async function getProfile() {
  if (live()) return { name: mock.profile.name, ...periodLabels(await getToday()) };
  return mock.profile;
}
/**
 * Vale para quem usa e também para quem logou de verdade. Na prévia ("Ver como"), o que a pessoa da prévia veria só aparece
 * se quem logou também puder ver: o que é pessoal de um nunca chega ao outro, nem na prévia.
 */
const seenBy = (item: { owner: Person; shared: boolean }, viewer: Person) =>
  isVisibleTo(item, viewer) && isVisibleTo(item, mock.profile.name);
/** As metas e referências da casa: do banco quando o Supabase está ligado, e os valores de exemplo sem ele. */
export async function getSettings() {
  if (isSupabaseConfigured()) return (await import("./supabase/house")).readSettings();
  return mock.settings;
}
/** Meses de faturamento já fechados na revisão mensal, com o valor guardado. São de cada pessoa (no banco, só de quem os fechou). */
export async function getClosings(viewer: Person = mock.profile.name) {
  if (live()) return (await (await import("./supabase/reviews")).readReviewsOf(viewer)).closings;
  return mock.monthClosings;
}
/**
 * Iniciativas que a pessoa logada pode ver, como foram guardadas: em cada meta, `current` é só o que foi feito fora da Agenda.
 * É o que o estado compartilhado da Agenda e das Iniciativas recebe. A regra de quem vê é a mesma das tarefas da agenda:
 * o dono sempre vê, e a outra pessoa só quando é compartilhada. No Supabase vira política de acesso (RLS).
 * No Supabase o banco (RLS) já entrega só o que quem logou pode ver; aqui só se aplica a prévia "Ver como".
 */
export async function getInitiativesBase(viewer: Person = mock.profile.name) {
  if (live()) return (await (await import("./supabase/agenda")).readAgenda()).initiatives.filter((i) => isVisibleTo(i, viewer));
  return mock.initiatives.filter((i) => seenBy(i, viewer));
}
/**
 * As mesmas iniciativas com o que a Agenda somou em cada meta (concluir uma tarefa ligada soma na meta). É o que as telas
 * calculadas no servidor (Painel e Revisões) leem, para os números baterem com a Agenda.
 */
export async function getInitiatives(viewer: Person = mock.profile.name) {
  const [list, tasks, today] = await Promise.all([getInitiativesBase(viewer), getTasks(viewer), getToday()]);
  return withAgenda(list, tasks, today);
}
/** As prioridades da semana são da revisão semanal de cada pessoa. Nos dados de exemplo, só há as do Cleyton. */
export async function getPriorities(viewer: Person = mock.profile.name) {
  if (live()) return prioritiesFor(await getReviews(viewer), await getToday());
  return viewer === mock.profile.name ? mock.priorities : [];
}
/** A semana do Painel com as tarefas de quem está usando. */
export async function getWeek(viewer: Person = mock.profile.name) {
  if (live()) return weekFor(await getToday(), await getTasks(viewer), viewer);
  return mock.weekOf(viewer);
}
/**
 * Em produção, o dia de hoje no horário de Brasília (e nunca antes de 1º de janeiro de 2027, quando o roadmap começa);
 * nos dados de exemplo, o dia fixo deles.
 */
export async function getToday() {
  if (live()) return systemToday(new Date(), process.env.APP_FAKE_TODAY);
  return mock.today;
}
/**
 * O "hoje" das telas de dinheiro: em produção, o dia de verdade em Brasília (sem esperar o começo do roadmap);
 * nos dados de exemplo, o dia fixo deles.
 */
export async function getMoneyToday() {
  if (live()) return moneyToday(new Date(), process.env.APP_FAKE_TODAY);
  return mock.today;
}
/**
 * Tarefas que a pessoa logada pode ver. A regra de visibilidade fica aqui, no servidor:
 * a tarefa pessoal de outra pessoa nunca chega à tela. Com o Supabase, a mesma regra
 * vira política de acesso (RLS) no banco.
 */
export async function getTasks(viewer: Person = mock.profile.name) {
  if (live()) return (await (await import("./supabase/agenda")).readAgenda()).tasks.filter((t) => isVisibleTo(t, viewer));
  return mock.tasks.filter((t) => seenBy(t, viewer));
}
/** As revisões são só de quem as escreveu. */
export async function getReviews(viewer: Person = mock.profile.name) {
  if (live()) return (await (await import("./supabase/reviews")).readReviewsOf(viewer)).reviews;
  return mock.reviews.filter((r) => r.author === viewer);
}
/**
 * A reserva de emergência: o valor de mercado dos ativos de propósito Reserva (Tesouro e outros) mais aportes sem ativo ligado.
 * Painel, Finanças, Patrimônio e Investimentos mostram sempre o mesmo número.
 */
export async function getReserve() {
  const [finance, invest, today, settings] = await Promise.all([getFinance(), getInvestimentos(), getMoneyToday(), getSettings()]);
  const parcelas = buildParcelas(finance);
  const carteira = { ativos: invest.ativos, movimentos: buildMovimentos(parcelas, invest.ativos, invest.movimentos) };
  const cents = reserveAt(parcelas, carteira, today, today);
  return { target: settings.reserveTarget, months: mock.reserve.months, current: cents / 100 };
}
/** Ativos, movimentos lançados (sem os que vêm de Finanças), meta de aporte e consulta de ativos. */
export async function getInvestimentos() {
  if (live()) {
    const [settings, invest] = await Promise.all([getSettings(), import("./supabase/invest").then((m) => m.readInvest())]);
    // A consulta de ativos fora da carteira entra com a cotação automática; até lá o Radar mostra só o que a pessoa acompanha.
    return {
      ativos: invest.ativos,
      movimentos: invest.movimentos,
      goal: Math.round(settings.aporteGoal * 100),
      catalog: [],
      watchlist: invest.watchlist,
    };
  }
  return {
    ativos: investMock.ativos,
    movimentos: investMock.movimentos,
    goal: investMock.investGoal,
    catalog: investMock.catalog,
    watchlist: investMock.watchlist,
  };
}
/**
 * Diário de trading: lançamentos, custos da mesa, saques, anotações do dia e ajustes. É só do Cleyton: no Supabase vira política
 * de acesso (RLS) que nega a leitura para qualquer outra pessoa.
 */
export async function getTrading() {
  const settings = await getSettings();
  if (live()) {
    const t = await (await import("./supabase/trading")).readTrading();
    return {
      lancs: t.lancs,
      custos: t.custos,
      saques: t.saques,
      notes: t.notes,
      mesa: t.mesa ?? defaultMesa(settings),
      rates: t.rates,
      defaultRate: settings.usdBrl,
      taxRef: settings.taxRef,
    };
  }
  return {
    lancs: tradingMock.lancs,
    custos: tradingMock.custos,
    saques: tradingMock.saques,
    notes: tradingMock.dayNotes,
    mesa: tradingMock.mesaSettings,
    rates: tradingMock.rates,
    defaultRate: settings.usdBrl,
    taxRef: settings.taxRef,
  };
}
/** Bens da casa, com valor de compra e a taxa fixa de depreciação ou valorização. */
export async function getBens() {
  if (live()) return (await import("./supabase/invest")).readBens();
  return mock.bens;
}
/**
 * Contas, cartões e financiamentos da casa. Nesta tela os dois veem tudo: a decisão do casal foi abrir
 * o financeiro, então não há filtro de visibilidade aqui (no Supabase, a política de acesso é a da casa).
 */
export async function getFinance() {
  if (live()) return (await import("./supabase/finance")).readFinance();
  return mock.finance;
}
/**
 * Os saques do Trading que ainda não viraram lançamento de "Retirada da mesa" em Finanças, do mais novo ao mais antigo, com o
 * quanto cada um foi em reais. Quem não tem acesso ao Trading recebe a lista vazia (o banco não entrega as linhas): a Camila só
 * vê em Finanças o lançamento já feito, com data e valor.
 */
export async function getSaquesLivres() {
  const finance = await getFinance();
  const launched = new Set(finance.titulos.flatMap((t) => (t.kind === "receber" && t.saqueId ? [t.saqueId] : [])));
  const list = live()
    ? await (await import("./supabase/finance")).readSaquesLivres(launched)
    : tradingMock.saques.filter((s) => !launched.has(s.id)).sort((a, b) => b.date.localeCompare(a.date));
  return list.map((s) => ({ id: s.id, date: s.date, brl: saqueBrl(s), mercado: mercadoOf(s), valor: s.valor, usdBrl: s.usdBrl ?? null }));
}
export type SaqueLivre = Awaited<ReturnType<typeof getSaquesLivres>>[number];

// ---------- Cálculos (um lugar só para cada regra) ----------

/** Horas planejadas e feitas por pilar em uma semana. */
export function hoursByPillar(week: mock.Day[]) {
  return sumHours(week.flatMap((day) => day.activities));
}
