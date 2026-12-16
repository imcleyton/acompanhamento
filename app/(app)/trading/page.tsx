import { TradingView } from "@/components/trading-view";
import { getToday, getTrading } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function Trading() {
  const [trading, today] = await Promise.all([getTrading(), getToday()]);
  return (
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
  );
}
