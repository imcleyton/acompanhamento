import { MoneyToday } from "@/components/money-today";
import { FinanceView } from "@/components/finance-view";
import { getBens, getFinance, getInvestimentos, getReserve, getSaquesLivres, getSettings, getMoneyToday } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function Financas() {
  const [finance, bens, invest, today, reserve, saques, settings] = await Promise.all([
    getFinance(),
    getBens(),
    getInvestimentos(),
    getMoneyToday(),
    getReserve(),
    getSaquesLivres(),
    getSettings(),
  ]);
  return (
    <MoneyToday today={today}>
      <FinanceView
        initial={finance}
        bens={bens}
        ativos={invest.ativos}
        today={today}
        reserve={{ current: reserve.current, target: reserve.target }}
        saques={saques}
        taxRef={settings.taxRef}
        remote={isSupabaseConfigured()}
      />
    </MoneyToday>
  );
}
