// Dados de exemplo de Investimentos: ativos, movimentos e cotações. Os preços são inventados.
// O histórico é gerado por uma sequência fixa (sem sorteio a cada abertura), para a tela mostrar sempre os mesmos números.

import { addDays, type ISODate } from "./dates";
import type { Owner } from "./finance";
import { positionOf, priceAt, type Ativo, type AssetClass, type Movimento, type PricePoint, type Purpose, type Quote } from "./invest";
import { defaultSettings } from "./settings";

const TODAY: ISODate = "2027-03-10";
const WEEKS = 56;
const dates: ISODate[] = Array.from({ length: WEEKS + 1 }, (_, i) => addDays(TODAY, -7 * (WEEKS - i)));

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fechamentos semanais com tendência e oscilação, ajustados para terminar no preço atual. */
function walk(seed: number, now: number, drift: number, vol: number): PricePoint[] {
  const r = rng(seed);
  const raw = [1];
  for (let i = 1; i <= WEEKS; i++) raw.push(raw[i - 1] * (1 + drift + (r() + r() + r() - 1.5) * 2 * vol));
  const k = now / raw[WEEKS];
  return raw.map((v, i) => ({ date: dates[i], cents: Math.max(1, Math.round(v * k)) }));
}

/** Papel que rende por dia (Tesouro Selic, renda fixa): sobe sem oscilar. */
function accrue(now: number, yearly: number): PricePoint[] {
  return dates.map((date, i) => ({ date, cents: Math.round(now / Math.pow(1 + yearly, (WEEKS - i) / 52)) }));
}

type Seed = {
  id: string;
  ticker: string;
  name: string;
  cls: AssetClass;
  purpose: Purpose;
  owner: Owner;
  sellBy?: ISODate;
  history: PricePoint[];
};
const ativo = (s: Seed): Ativo => {
  const { history, ...rest } = s;
  return { ...rest, price: history[history.length - 1].cents, priceDate: TODAY, priceSource: "manual", history };
};

export const ativos: Ativo[] = [
  ativo({
    id: "a-selic",
    ticker: "Tesouro Selic 2029",
    name: "Tesouro Selic 2029",
    cls: "tesouro",
    purpose: "reserva",
    owner: "Casa",
    history: accrue(1584231, 0.125),
  }),
  ativo({
    id: "a-lci",
    ticker: "LCI Banco C 2028",
    name: "LCI Banco C, vence em 2028",
    cls: "renda-fixa",
    purpose: "longo",
    owner: "Camila",
    history: accrue(104880, 0.115),
  }),
  ativo({
    id: "a-ipca",
    ticker: "Tesouro IPCA+ 2035",
    name: "Tesouro IPCA+ 2035",
    cls: "tesouro",
    purpose: "longo",
    owner: "Casa",
    history: walk(11, 351240, 0.0005, 0.012),
  }),
  ativo({
    id: "a-petr4",
    ticker: "PETR4",
    name: "Petrobras PN",
    cls: "acao",
    purpose: "curto",
    owner: "Cleyton",
    sellBy: "2027-05-15",
    history: walk(21, 3880, 0.002, 0.03),
  }),
  ativo({
    id: "a-itub4",
    ticker: "ITUB4",
    name: "Itaú Unibanco PN",
    cls: "acao",
    purpose: "longo",
    owner: "Cleyton",
    history: walk(31, 3210, 0.0015, 0.025),
  }),
  ativo({
    id: "a-wege3",
    ticker: "WEGE3",
    name: "WEG ON",
    cls: "acao",
    purpose: "longo",
    owner: "Camila",
    history: walk(41, 4455, 0.001, 0.03),
  }),
  ativo({
    id: "a-hglg11",
    ticker: "HGLG11",
    name: "CSHG Logística (FII)",
    cls: "fii",
    purpose: "longo",
    owner: "Casa",
    history: walk(51, 15890, 0.0004, 0.01),
  }),
  ativo({
    id: "a-mxrf11",
    ticker: "MXRF11",
    name: "Maxi Renda (FII)",
    cls: "fii",
    purpose: "curto",
    owner: "Camila",
    sellBy: "2027-04-30",
    history: walk(61, 1032, 0, 0.006),
  }),
  ativo({
    id: "a-ivvb11",
    ticker: "IVVB11",
    name: "iShares S&P 500 (ETF)",
    cls: "internacional",
    purpose: "longo",
    owner: "Cleyton",
    history: walk(71, 34120, 0.0022, 0.02),
  }),
  ativo({
    id: "a-bova11",
    ticker: "BOVA11",
    name: "iShares Ibovespa (ETF)",
    cls: "etf",
    purpose: "curto",
    owner: "Camila",
    sellBy: "2027-06-30",
    history: walk(81, 12840, 0.0008, 0.022),
  }),
];

// ---------- Movimentos ----------

let seq = 0;
const compras: Movimento[] = [];
const buy = (ativoId: string, date: ISODate, qty: number, type: "compra" | "venda" = "compra", fees = 0): void => {
  const a = ativos.find((x) => x.id === ativoId) as Ativo;
  compras.push({ id: `m-${++seq}`, ativoId, date, type, qty, unit: priceAt(a, date), fees, origin: "manual" });
};

buy("a-ipca", "2026-04-08", 1.5);
buy("a-ipca", "2026-09-16", 1.2);
buy("a-ipca", "2027-01-13", 0.8);
buy("a-lci", "2026-08-12", 5);
buy("a-petr4", "2026-05-13", 200, "compra", 490);
buy("a-petr4", "2026-11-04", 100, "compra", 490);
buy("a-petr4", "2027-02-24", 100, "venda", 490);
buy("a-itub4", "2026-03-18", 150);
buy("a-itub4", "2026-07-22", 100);
buy("a-itub4", "2026-12-09", 80);
buy("a-wege3", "2026-06-10", 100);
buy("a-wege3", "2026-10-14", 50);
buy("a-hglg11", "2026-04-22", 60);
buy("a-hglg11", "2026-08-26", 40);
buy("a-hglg11", "2027-01-20", 30);
buy("a-mxrf11", "2026-09-02", 800);
buy("a-mxrf11", "2027-01-27", 400);
buy("a-ivvb11", "2026-05-27", 30);
buy("a-ivvb11", "2026-11-18", 20);
buy("a-bova11", "2026-08-05", 40);
buy("a-bova11", "2027-02-03", 20);

// O PLR de janeiro entrou na reserva. Os aportes de fevereiro e março vêm de Finanças (aporteMovimentos).
const selic = ativos[0];
const plrUnit = priceAt(selic, "2027-01-20");
compras.push({
  id: `m-${++seq}`,
  ativoId: "a-selic",
  date: "2027-01-20",
  type: "compra",
  qty: Math.round((600000 / plrUnit) * 1e6) / 1e6,
  unit: plrUnit,
  fees: 0,
  amount: 600000,
  origin: "manual",
});

const qtyOnDate = (ativoId: string, d: ISODate) =>
  positionOf(
    compras.filter((m) => m.ativoId === ativoId),
    d,
  ).qty;

/** Proventos: valor por cota ou ação vezes o que se tinha na data do pagamento. */
const proventos: Movimento[] = [];
const pay = (ativoId: string, date: ISODate, perUnit: number, kind: "dividendo" | "jcp" | "rendimento" | "juros") => {
  const qty = qtyOnDate(ativoId, date);
  if (qty <= 0) return;
  proventos.push({
    id: `m-${++seq}`,
    ativoId,
    date,
    type: "provento",
    qty: 0,
    unit: 0,
    fees: 0,
    amount: Math.round(qty * perUnit),
    kind,
    origin: "manual",
  });
};
const monthly = (ativoId: string, from: string, to: string, day: number, perUnit: number) => {
  for (let ym = from; ym <= to; ym = nextMonth(ym)) pay(ativoId, `${ym}-${String(day).padStart(2, "0")}`, perUnit, "rendimento");
};
function nextMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
monthly("a-hglg11", "2026-05", "2027-02", 14, 110);
monthly("a-mxrf11", "2026-10", "2027-02", 14, 10);
pay("a-itub4", "2026-06-01", 45, "jcp");
pay("a-itub4", "2026-09-01", 45, "jcp");
pay("a-itub4", "2026-12-01", 52, "jcp");
pay("a-petr4", "2026-08-20", 115, "dividendo");
pay("a-petr4", "2026-11-20", 98, "dividendo");
pay("a-wege3", "2026-09-15", 12, "dividendo");
pay("a-wege3", "2026-12-15", 14, "dividendo");

export const movimentos: Movimento[] = [...compras, ...proventos];

/** Meta de aporte por mês na carteira, em centavos. */
export const investGoal = defaultSettings.aporteGoal * 100;

// ---------- Consulta de ativos fora da carteira (exemplo) ----------

const quote = (ticker: string, name: string, cls: AssetClass, history: PricePoint[]): Quote => ({
  ticker,
  name,
  cls,
  price: history[history.length - 1].cents,
  priceDate: TODAY,
  history,
});

export const catalog: Quote[] = [
  quote("VALE3", "Vale ON", "acao", walk(101, 6120, 0.0006, 0.028)),
  quote("BBAS3", "Banco do Brasil ON", "acao", walk(111, 2890, 0.0018, 0.026)),
  quote("ABEV3", "Ambev ON", "acao", walk(121, 1245, -0.0004, 0.02)),
  quote("RENT3", "Localiza ON", "acao", walk(131, 4880, 0.0011, 0.032)),
  quote("KNRI11", "Kinea Renda Imobiliária (FII)", "fii", walk(141, 16240, 0.0003, 0.009)),
  quote("BTLG11", "BTG Logística (FII)", "fii", walk(151, 10110, 0.0002, 0.01)),
  quote("SMAL11", "iShares Small Caps (ETF)", "etf", walk(161, 11200, 0.0009, 0.027)),
  quote("HASH11", "Hashdex Cripto (ETF)", "cripto", walk(171, 3980, 0.003, 0.06)),
  quote("NASD11", "Trend Nasdaq 100 (ETF)", "internacional", walk(181, 1410, 0.0021, 0.021)),
  quote("AAPL34", "Apple (BDR)", "internacional", walk(191, 7320, 0.0017, 0.024)),
  quote("Tesouro Prefixado 2029", "Tesouro Prefixado 2029", "tesouro", accrue(76500, 0.118)),
  // Estes dois também estão na carteira: a consulta mostra "Na carteira" neles.
  ...[ativos[3], ativos[6]].map((a) => quote(a.ticker, a.name, a.cls, a.history)),
];

/** O que já está na lista de acompanhamento ao abrir a tela. */
export const watchlist = ["VALE3", "KNRI11"];
