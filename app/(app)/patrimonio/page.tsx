import { WealthView } from "@/components/wealth-view";
import { getBens, getFinance, getInvestimentos, getReserve, getToday } from "@/lib/data";

export default async function Patrimonio() {
  const [finance, bens, invest, reserve, today] = await Promise.all([
    getFinance(),
    getBens(),
    getInvestimentos(),
    getReserve(),
    getToday(),
  ]);
  return (
    <WealthView
      finance={finance}
      bens={bens}
      ativos={invest.ativos}
      movimentos={invest.movimentos}
      reserveTarget={reserve.target}
      today={today}
    />
  );
}
