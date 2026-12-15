import { FinanceView } from "@/components/finance-view";
import { getBens, getFinance, getInvestimentos, getReserve, getToday } from "@/lib/data";

export default async function Financas() {
  const [finance, bens, invest, today, reserve] = await Promise.all([
    getFinance(),
    getBens(),
    getInvestimentos(),
    getToday(),
    getReserve(),
  ]);
  return (
    <FinanceView
      initial={finance}
      bens={bens}
      ativos={invest.ativos}
      today={today}
      reserve={{ current: reserve.current, target: reserve.target }}
    />
  );
}
