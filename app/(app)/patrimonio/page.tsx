import { MoneyToday } from "@/components/money-today";
import { WealthView } from "@/components/wealth-view";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getBens, getFinance, getInvestimentos, getReserve, getMoneyToday } from "@/lib/data";

export default async function Patrimonio() {
  const [finance, bens, invest, reserve, today] = await Promise.all([
    getFinance(),
    getBens(),
    getInvestimentos(),
    getReserve(),
    getMoneyToday(),
  ]);
  return (
    <MoneyToday today={today}>
      <WealthView
        finance={finance}
        bens={bens}
        ativos={invest.ativos}
        movimentos={invest.movimentos}
        reserveTarget={reserve.target}
        today={today}
        remote={isSupabaseConfigured()}
      />
    </MoneyToday>
  );
}
