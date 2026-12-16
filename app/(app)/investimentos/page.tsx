import { InvestView } from "@/components/invest-view";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getFinance, getInvestimentos, getReserve, getToday } from "@/lib/data";

export default async function Investimentos() {
  const [finance, invest, reserve, today] = await Promise.all([getFinance(), getInvestimentos(), getReserve(), getToday()]);
  return (
    <InvestView
      finance={finance}
      ativos={invest.ativos}
      movimentos={invest.movimentos}
      goal={invest.goal}
      catalog={invest.catalog}
      watchlist={invest.watchlist}
      reserveTarget={reserve.target}
      today={today}
      remote={isSupabaseConfigured()}
    />
  );
}
