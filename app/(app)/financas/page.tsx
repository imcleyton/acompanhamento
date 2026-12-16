import { FinanceView } from "@/components/finance-view";
import { getBens, getFinance, getInvestimentos, getReserve, getSaquesLivres, getSettings, getToday } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function Financas() {
  const [finance, bens, invest, today, reserve, saques, settings] = await Promise.all([
    getFinance(),
    getBens(),
    getInvestimentos(),
    getToday(),
    getReserve(),
    getSaquesLivres(),
    getSettings(),
  ]);
  return (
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
  );
}
