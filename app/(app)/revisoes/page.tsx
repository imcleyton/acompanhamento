import { getViewers } from "@/lib/viewer";
import { ReviewsView } from "@/components/reviews-view";
import {
  getBens,
  getClosings,
  getFinance,
  getInitiatives,
  getProfile,
  getInvestimentos,
  getPriorities,
  getReviews,
  getSettings,
  getToday,
  getTrading,
  getWeek,
} from "@/lib/data";
import { monthViews, statusOf, weekSummary } from "@/lib/reviews";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Search = { aba?: string; mes?: string };

export default async function Revisoes({ searchParams }: { searchParams: Promise<Search> }) {
  const { aba, mes } = await searchParams;
  const { viewer } = await getViewers();
  const profile = { ...(await getProfile()), name: viewer };
  const [settings, closings, initiatives, priorities, week, reviews, today, finance, bens, invest] = await Promise.all([
    getSettings(),
    getClosings(viewer),
    getInitiatives(viewer),
    getPriorities(viewer),
    getWeek(viewer),
    getReviews(viewer),
    getToday(),
    getFinance(),
    getBens(),
    getInvestimentos(),
  ]);

  // O faturamento é de cada pessoa, e o trading é só do Cleyton: quem não tem meta de faturamento vê só a casa.
  const hasIncome = profile.name === "Cleyton";
  const t = hasIncome ? await getTrading() : null;
  const trading = t ? { lancs: t.lancs, custos: t.custos, rates: t.rates, defaultRate: t.defaultRate } : null;

  const months = monthViews({
    finance,
    bens,
    ativos: invest.ativos,
    movimentos: invest.movimentos,
    trading,
    salary: hasIncome ? settings.salary : null,
    today,
  });
  const summary = weekSummary({ days: week.days, initiatives, owner: profile.name, trading, priorities, today });

  // Abre no mês pedido; sem pedido, no mais antigo que falta fechar; sem nenhum, no de hoje.
  const wanted = months.find((m) => m.month === mes);
  const pending = months.find((m) => statusOf(m, closings, today) === "a-fechar");
  const initialMonth = (wanted ?? pending ?? months[months.length - 1]).month;

  return (
    <ReviewsView
      today={today}
      goal={settings.target}
      hasIncome={hasIncome}
      aporteMeta={invest.goal}
      week={summary}
      months={months}
      closings={closings}
      reviews={reviews}
      initialTab={aba === "mensal" ? "mensal" : "semanal"}
      initialMonth={initialMonth}
      remote={isSupabaseConfigured()}
    />
  );
}
