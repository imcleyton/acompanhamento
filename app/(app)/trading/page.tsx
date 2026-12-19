import { MoneyToday } from "@/components/money-today";
import { TradingView } from "@/components/trading-view";
import { getMoneyToday, getTrading } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function Trading() {
  const [trading, today] = await Promise.all([getTrading(), getMoneyToday()]);
  return (
    <MoneyToday today={today}>
      <TradingView
        lancs={trading.lancs}
        custos={trading.custos}
        saques={trading.saques}
        notes={trading.notes}
        mesa={trading.mesa}
        rates={trading.rates}
        defaultRate={trading.defaultRate}
        taxRef={trading.taxRef}
        today={today}
        remote={isSupabaseConfigured()}
      />
    </MoneyToday>
  );
}
