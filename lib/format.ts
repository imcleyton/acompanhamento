const brlFmt = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const usdFmt = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const numFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const rateFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** R$ 26.175 */
export const brl = (v: number) => brlFmt.format(v).replace(/ /g, " ");
/** US$ 3.080 */
export const usd = (v: number) => usdFmt.format(v).replace(/ /g, " ");
/** 12,5 */
export const num = (v: number) => numFmt.format(v);
/** 5,50 */
export const rate = (v: number) => rateFmt.format(v);
/** 87% */
export const pct = (v: number) => `${Math.round(v)}%`;
/** 12,4% (uma casa, para participações pequenas não virarem 0%). */
export const pct1 = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

const brlcFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
/** R$ 1.234,56, a partir de centavos. */
export const brlc = (cents: number) => brlcFmt.format(cents / 100).replace(/ /g, " ");

/** +US$ 1.297 ou −US$ 268, em dólares inteiros, a partir de centavos de dólar. */
export const usdSigned = (cents: number) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${usd(Math.abs(cents) / 100)}`;

const usdcFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
/** US$ 1.234,56, a partir de centavos de dólar. */
export const usdc = (cents: number) => (cents < 0 ? "−" : "") + usdcFmt.format(Math.abs(cents) / 100).replace(/\u00a0/g, " ");
/** +US$ 1.234,56 ou −US$ 1.234,56, a partir de centavos de dólar. */
export const usdcSigned = (cents: number) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${usdc(Math.abs(cents))}`;

/** R$ 1.234,56, ou −R$ 1.234,56 quando negativo (com o sinal de menos de verdade). */
export const brlcm = (cents: number) => (cents < 0 ? "−" : "") + brlc(Math.abs(cents));

/** +R$ 1.234,56 ou −R$ 1.234,56, a partir de centavos. */
export const brlcSigned = (cents: number) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${brlc(Math.abs(cents))}`;
/** +3,1% ou −0,4%; "–" quando não há valor. */
export const pctSigned = (v: number | null, digits = 1) =>
  v === null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits).replace(".", ",")}%`;
/** 200, 0,7652 ou 1.200: até 4 casas, sem zeros sobrando. */
export const qtyFmt = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 4 });

export type Cur = "USD" | "BRL";
/** US$ 1.234,56 ou R$ 1.234,56 (com o sinal de menos de verdade), conforme a moeda, a partir de centavos. */
export const money = (cur: Cur, cents: number) => (cur === "USD" ? usdc(cents) : brlcm(cents));
/** +US$ 1.234,56 ou −R$ 1.234,56, conforme a moeda. */
export const moneySigned = (cur: Cur, cents: number) => (cur === "USD" ? usdcSigned(cents) : brlcSigned(cents));
/** +US$ 1.297 ou −R$ 268, em valores inteiros, conforme a moeda. */
export const moneyWholeSigned = (cur: Cur, cents: number) =>
  cur === "USD" ? usdSigned(cents) : `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${brl(Math.abs(cents) / 100)}`;
