/**
 * Máscara dos campos de dinheiro: o ponto de milhar entra sozinho enquanto se digita.
 *
 * 3000 vira 3.000, e 3000,50 vira 3.000,50. Os centavos se digitam com vírgula; sem vírgula vale o valor inteiro
 * (3.000 = R$ 3.000,00). Quem usa o ponto do teclado numérico como separador decimal também é atendido: um ponto
 * digitado (não colado) antes de qualquer vírgula vira vírgula. Ao colar um valor de outro lugar, o último separador
 * é o decimal ("1.234,56" e "1234.56" viram 1.234,56).
 *
 * É só a forma do texto: quem lê o valor continua sendo `parseMoney` (lib/finance.ts), que entende "3.000,50".
 */

export type MaskOptions = {
  /** Casas depois da vírgula (padrão 2). */
  decimals?: number;
  /** Aceita o sinal de menos no começo (resultado do trading pode ser negativo). */
  negative?: boolean;
  /** Dígitos antes da vírgula (padrão 13, o que cabe nos limites do banco). */
  maxInt?: number;
  /** Como o texto mudou: digitar um ponto vale como vírgula; colar interpreta o último separador como decimal. */
  how?: "type" | "dot" | "paste" | "delete";
};

export type Masked = { text: string; caret: number };

const MINUS = /^[\s]*[-−–]/;

/** Agrupa os dígitos de três em três com ponto. */
export function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** O valor em centavos como o campo mostra: 1500000 → "15.000,00". */
export function moneyText(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const int = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${groupThousands(String(int))},${dec}`;
}

/** Descobre onde fica a vírgula decimal do texto cru, e devolve o inteiro e os centavos sem separadores. */
function split(raw: string, how: MaskOptions["how"], decimals: number): { int: string; dec: string | null } {
  const s = raw.replace(/R\$|\s|[-−–+]/g, "");
  const commas = (s.match(/,/g) ?? []).length;
  const dots = (s.match(/\./g) ?? []).length;
  let decimalAt = -1;
  if (commas > 0) {
    // A primeira vírgula é a decimal (ao digitar) e, ao colar com ponto e vírgula, a última.
    decimalAt = how === "paste" && dots > 0 ? s.lastIndexOf(",") : s.indexOf(",");
    if (how === "paste" && dots > 0 && s.lastIndexOf(".") > decimalAt) decimalAt = s.lastIndexOf("."); // "1,234.56"
  } else if (dots > 0) {
    if (how === "dot") decimalAt = s.lastIndexOf(".");
    else if (how === "paste") {
      // "1.234" é mil duzentos e trinta e quatro; "49.90" é quarenta e nove e noventa.
      const last = s.lastIndexOf(".");
      const after = s.length - last - 1;
      if (dots === 1 && after >= 1 && after <= decimals && !/^\d{1,3}\.\d{3}$/.test(s)) decimalAt = last;
    }
  }
  const clean = (t: string) => t.replace(/[^\d]/g, "");
  if (decimalAt < 0) return { int: clean(s), dec: null };
  return { int: clean(s.slice(0, decimalAt)), dec: clean(s.slice(decimalAt + 1)) };
}

/** Quantos caracteres "que contam" (dígitos e vírgula) há antes de uma posição do texto. */
function significantBefore(text: string, pos: number): number {
  let n = 0;
  for (let i = 0; i < Math.min(pos, text.length); i++) if (/[\d,]/.test(text[i])) n++;
  return n;
}

/** Aplica a máscara ao que está no campo e devolve o texto novo com a posição do cursor, para ele não pular. */
export function maskMoney(raw: string, caret: number, opts: MaskOptions = {}): Masked {
  const decimals = opts.decimals ?? 2;
  const maxInt = opts.maxInt ?? 13;
  // Um ponto só vale como vírgula quando ainda não há vírgula no campo.
  const how = opts.how === "dot" && raw.includes(",") ? "type" : (opts.how ?? "type");
  const neg = !!opts.negative && MINUS.test(raw);
  const sign = neg ? "-" : "";

  if (raw.trim() === "") return { text: "", caret: 0 };

  let { int, dec } = split(raw, how, decimals);
  if (dec !== null && decimals === 0) dec = null;
  int = int.replace(/^0+(?=\d)/, "").slice(0, maxInt);
  if (dec !== null) dec = dec.slice(0, decimals);

  // Só o sinal, ou nada que sirva: o campo fica só com o sinal ou vazio.
  if (int === "" && dec === null) return neg ? { text: "-", caret: 1 } : { text: "", caret: 0 };
  const padded = int === "";
  if (padded) int = "0";

  const text = sign + groupThousands(int) + (dec !== null ? "," + dec : "");

  // Cursor no fim continua no fim. No meio, fica depois do mesmo número de caracteres que contam (dígitos e vírgula).
  if (caret >= raw.length) return { text, caret: text.length };
  let want = how === "dot" ? significantBefore(raw, caret - 1) + 1 : significantBefore(raw, caret);
  if (padded) want += 1;
  if (want <= 0) return { text, caret: sign.length };
  let pos = sign.length;
  let seen = 0;
  for (let i = sign.length; i < text.length; i++) {
    if (/[\d,]/.test(text[i])) seen++;
    pos = i + 1;
    if (seen >= want) break;
  }
  return { text, caret: pos };
}
