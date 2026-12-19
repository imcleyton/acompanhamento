import { MoneyToday } from "@/components/money-today";
import { InvestView } from "@/components/invest-view";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getFinance, getInvestimentos, getReserve, getMoneyToday } from "@/lib/data";

export default async function Investimentos() {
  const [finance, invest, reserve, today] = await Promise.all([getFinance(), getInvestimentos(), getReserve(), getMoneyToday()]);
  return (
    <MoneyToday today={today}>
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
    </MoneyToday>
  );
}
