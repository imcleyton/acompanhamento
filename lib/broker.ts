// Leitura do arquivo da corretora ou da B3 (CSV) e conversão em lançamentos de investimento.
// Não liga em corretora nenhuma: a pessoa baixa o arquivo e o envia aqui. Arquivo .xlsx: salvar como CSV antes.
//
// Formatos que entende, pelo cabeçalho das colunas:
//   - Negociação da B3:   Data do Negócio; Tipo de Movimentação (Compra/Venda); Código de Negociação; Quantidade; Preço; Valor
//   - Movimentação da B3: Entrada/Saída; Data; Movimentação; Produto; Quantidade; Preço unitário; Valor da Operação
//   - Extrato de corretora: data, tipo, código ou ativo, quantidade, preço, valor e taxas, em qualquer ordem.

import type { ISODate } from "./dates";
import { parseMoney, type Owner } from "./finance";
import {
  cashOf,
  parseQty,
  positionOf,
  withPrice,
  type AssetClass,
  type Ativo,
  type MovType,
  type Movimento,
  type ProventoKind,
  type Purpose,
} from "./invest";
import { norm, parseCsv, parseDate } from "./statement";

export type BrokerRow = {
  id: string;
  date: ISODate;
  type: MovType;
  /** Código do papel (PETR4) ou nome do título (Tesouro Selic 2029), como veio no arquivo. */
  code: string;
  qty: number;
  /** Preço por unidade, em centavos. */
  unit: number;
  fees: number;
  /** Total da operação, quando não bate com quantidade vezes preço. */
  amount?: number;
  kind?: ProventoKind;
};

export type BrokerResult = {
  rows: BrokerRow[];
  /** Linhas que não deu para ler: sem data, código ou valor. */
  skipped: number;
  /** Linhas lidas, mas de um tipo que não vira lançamento aqui (bonificação, desdobramento, transferência de custódia…). */
  ignored: number;
  /** Quando não achou as colunas mínimas. */
  error?: string;
};

/** Primeira coluna que casa com o primeiro nome da lista; depois o segundo, e assim por diante. */
function pickBy(header: string[], names: string[], skip: number[] = []) {
  for (const n of names) {
    const i = header.findIndex((c, k) => !skip.includes(k) && (c === n || c.startsWith(n)));
    if (i >= 0) return i;
  }
  return -1;
}

const TICKER = /\b([A-Z]{4}\d{1,2})F?\b/;

/** Código do papel: PETR4 (e PETR4F, do fracionário), ou o nome inteiro do título do Tesouro. */
export function codeOf(cell: string): string {
  const text = cell.trim().replace(/\s+/g, " ");
  if (!text) return "";
  if (/tesouro/i.test(text)) return text.replace(/\s*-\s*$/, "");
  const m = TICKER.exec(text.toUpperCase());
  if (m) return m[1];
  return /^[A-Za-z0-9 .+-]{3,40}$/.test(text) ? text : "";
}

type Kind = { type: MovType; kind?: ProventoKind } | "ignorar" | null;

function kindOf(tipo: string, direction: string): Kind {
  const t = norm(tipo);
  if (!t) return null;
  if (/\b(juros sobre capital|jcp)\b/.test(t)) return { type: "provento", kind: "jcp" };
  if (/dividendo/.test(t)) return { type: "provento", kind: "dividendo" };
  if (/rendimento/.test(t)) return { type: "provento", kind: "rendimento" };
  if (/\b(juros|cupom)\b/.test(t)) return { type: "provento", kind: "juros" };
  if (/transferencia.*liquidacao|liquidacao/.test(t)) {
    const d = norm(direction);
    return d.startsWith("credito") || d.startsWith("entrada")
      ? { type: "compra" }
      : d.startsWith("debito") || d.startsWith("saida")
        ? { type: "venda" }
        : "ignorar";
  }
  if (/compra/.test(t) || t === "c") return { type: "compra" };
  if (/venda/.test(t) || t === "v") return { type: "venda" };
  return "ignorar";
}

export function parseBroker(text: string): BrokerResult {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], skipped: 0, ignored: 0, error: "O arquivo está vazio." };

  // O cabeçalho pode não ser a primeira linha (a B3 às vezes põe um título antes).
  let h = -1;
  let cols = { date: -1, tipo: -1, dir: -1, code: -1, qty: -1, price: -1, value: -1 };
  let feeCols: number[] = [];
  for (let r = 0; r < Math.min(table.length, 8); r++) {
    const head = table[r].map(norm);
    const date = pickBy(head, ["data do negocio", "data da operacao", "data movimentacao", "data", "date", "dt"]);
    const code = pickBy(head, ["codigo de negociacao", "codigo", "ticker", "ativo", "papel", "produto", "titulo", "especificacao"]);
    if (date >= 0 && code >= 0) {
      h = r;
      const tipo = pickBy(head, [
        "tipo de movimentacao",
        "tipo movimentacao",
        "tipo de operacao",
        "tipo operacao",
        "tipo",
        "operacao",
        "movimentacao",
        "c v",
        "natureza",
      ]);
      const dir = pickBy(head, ["entrada saida"]);
      const qty = pickBy(head, ["quantidade", "qtd", "qtde", "quant"]);
      const price = pickBy(head, ["preco unitario", "preco medio", "preco", "valor unitario", "cotacao"]);
      const value = pickBy(head, ["valor da operacao", "valor liquido", "valor total", "total", "valor"], [price]);
      cols = { date, tipo, dir, code, qty, price, value };
      feeCols = head.map((c, k) => (/^(taxas?|corretagem|custos?|emolumentos?)\b/.test(c) ? k : -1)).filter((k) => k >= 0);
      break;
    }
  }
  if (h < 0)
    return {
      rows: [],
      skipped: 0,
      ignored: 0,
      error: "Não achei as colunas de data e de código do ativo. Confira o cabeçalho do arquivo.",
    };
  if (cols.tipo < 0) return { rows: [], skipped: 0, ignored: 0, error: "Não achei a coluna que diz se é compra, venda ou provento." };
  if (cols.qty < 0 && cols.value < 0) return { rows: [], skipped: 0, ignored: 0, error: "Não achei as colunas de quantidade e de valor." };

  const cell = (row: string[], k: number) => (k >= 0 ? (row[k] ?? "") : "");
  const out: BrokerRow[] = [];
  let skipped = 0;
  let ignored = 0;
  table.slice(h + 1).forEach((row, i) => {
    const date = parseDate(cell(row, cols.date));
    const code = codeOf(cell(row, cols.code));
    if (!date || !code) return void skipped++;
    const k = kindOf(cell(row, cols.tipo), cell(row, cols.dir));
    if (k === null) return void skipped++;
    if (k === "ignorar") return void ignored++;

    const qtyRaw = parseQty(cell(row, cols.qty).replace(/[^\d.,-]/g, ""));
    const qty = qtyRaw === null ? 0 : Math.abs(qtyRaw);
    const price = parseMoney(cell(row, cols.price));
    const value = parseMoney(cell(row, cols.value));
    const fees = feeCols.reduce((s, c) => s + Math.abs(parseMoney(cell(row, c)) ?? 0), 0);
    const id = `imp-${h + 2 + i}`;

    if (k.type === "provento") {
      const amount = value !== null ? Math.abs(value) : price !== null && qty > 0 ? Math.round(Math.abs(price) * qty) : 0;
      if (amount <= 0) return void skipped++;
      out.push({ id, date, type: "provento", code, qty: 0, unit: 0, fees: 0, amount, kind: k.kind });
      return;
    }

    const total = value !== null ? Math.abs(value) : null;
    let unit = price !== null ? Math.abs(price) : 0;
    if (qty <= 0 || (unit <= 0 && !total)) return void skipped++;
    if (unit <= 0 && total) unit = Math.round(total / qty);
    const gross = Math.round(qty * unit);
    const expected = k.type === "compra" ? gross + fees : gross - fees;
    let amount: number | undefined;
    let f = fees;
    // O valor do arquivo manda quando não bate nem com o bruto nem com o bruto mais ou menos as taxas.
    if (total !== null && Math.abs(expected - total) > 1 && Math.abs(gross - total) > 1) {
      amount = total;
      f = 0;
    }
    out.push({ id, date, type: k.type, code, qty, unit, fees: f, amount });
  });

  if (out.length === 0 && skipped + ignored === 0) return { rows: [], skipped, ignored, error: "O arquivo só tem o cabeçalho." };
  return { rows: out, skipped, ignored };
}

// ---------- Conferência antes de importar ----------

const byTicker = (ativos: Ativo[], code: string) => {
  const c = norm(code);
  return ativos.find((a) => norm(a.ticker) === c || norm(a.name) === c);
};

export type Status = "ok" | "duplicado" | "sem-posicao" | "sem-ativo" | "futuro";
export type Reviewed = BrokerRow & {
  /** Ativo da carteira que casa com o código; vazio quando o ativo ainda não existe. */
  ativoId?: string;
  status: Status;
  on: boolean;
};

const order = { compra: 0, provento: 1, venda: 2 } as const;
const sortRows = <T extends BrokerRow>(rows: T[]) =>
  [...rows].sort((a, b) => a.date.localeCompare(b.date) || order[a.type] - order[b.type] || a.id.localeCompare(b.id));

function asMov(r: BrokerRow, ativoId: string): Movimento {
  return {
    id: r.id,
    ativoId,
    date: r.date,
    type: r.type,
    qty: r.qty,
    unit: r.unit,
    fees: r.fees,
    amount: r.amount,
    kind: r.kind,
    origin: "importado",
  };
}

/** Já lançado: mesmo ativo, dia, tipo e valor. O aporte de Finanças tem a quantidade calculada pelo preço do dia, então só o valor (até 1%) é comparado. */
const sameMov = (existing: Movimento, row: Movimento) => {
  if (existing.ativoId !== row.ativoId || existing.date !== row.date || existing.type !== row.type) return false;
  const diff = Math.abs(cashOf(existing) - cashOf(row));
  if (existing.origin === "financas") return diff <= Math.max(100, cashOf(row) * 0.01);
  return Math.abs(existing.qty - row.qty) < 1e-6 && diff <= 2;
};

/**
 * Marca cada linha: já lançada (confere com um lançamento existente, uma vez por lançamento), data futura, venda sem posição
 * ou provento de ativo que não está na carteira. O que sobra vem marcado para importar.
 */
export function reviewBroker(rows: BrokerRow[], ativos: Ativo[], existing: Movimento[], today: ISODate): Reviewed[] {
  const pool = [...existing];
  const accepted: Movimento[] = [];
  const out = new Map<string, Reviewed>();
  for (const r of sortRows(rows)) {
    const a = byTicker(ativos, r.code);
    const key = a?.id ?? `novo:${norm(r.code)}`;
    let status: Status = "ok";
    if (r.date > today) status = "futuro";
    else if (a) {
      const mov = asMov(r, a.id);
      const at = pool.findIndex((m) => sameMov(m, mov));
      if (at >= 0) {
        pool.splice(at, 1);
        status = "duplicado";
      }
    }
    if (status === "ok" && r.type === "provento" && !a) status = "sem-ativo";
    if (status === "ok" && r.type === "venda") {
      const have = positionOf(
        [...existing, ...accepted].filter((m) => m.ativoId === key),
        r.date,
      ).qty;
      if (r.qty > have + 1e-9) status = "sem-posicao";
    }
    if (status === "ok") accepted.push(asMov(r, key));
    out.set(r.id, { ...r, ativoId: a?.id, status, on: status === "ok" });
  }
  return rows.map((r) => out.get(r.id) as Reviewed);
}

const CRIPTO = /^(HASH|QBTC|QETH|BITH|ETHE|SOLH|XRPH)/;
const INTERNACIONAL = /^(IVVB|NASD|SPXI|WRLD|ACWI|XINA|EURP)/;
const BDR = /^[A-Z]{4}3[2-9]$/;
const ETF = /^(BOVA|SMAL|DIVO|FIND|MATB|XBOV|BOVV|BOVB|ECOO|GOLD|PIBB|XFIX|IMAB|IRFM|B5P2)/;
/** Chute pelo código; a pessoa corrige em Editar quando errar. */
export function guessClass(code: string): AssetClass {
  if (/tesouro/i.test(code)) return "tesouro";
  if (CRIPTO.test(code)) return "cripto";
  if (INTERNACIONAL.test(code) || BDR.test(code)) return "internacional";
  if (ETF.test(code)) return "etf";
  if (/11$/.test(code)) return "fii";
  return "acao";
}

export type ImportOptions = { owner: Owner; purpose: Purpose; updatePrices: boolean };
export type ImportPlan = {
  novos: Ativo[];
  movimentos: Movimento[];
  /** Ativos que já existiam e ganharam o preço do arquivo: o ativo como era e como ficou. */
  precos: { before: Ativo; after: Ativo }[];
  error?: string;
};

/** Transforma as linhas marcadas em ativos novos, lançamentos e preços atualizados. Confere de novo as vendas contra o que foi marcado. */
export function planImport(
  rows: Reviewed[],
  ativos: Ativo[],
  existing: Movimento[],
  opts: ImportOptions,
  today: ISODate,
  newId: () => string,
): ImportPlan {
  const chosen = sortRows(rows.filter((r) => r.on));
  const novos = new Map<string, Ativo>();
  const movimentos: Movimento[] = [];
  const keyOf = (r: Reviewed) => r.ativoId ?? `novo:${norm(r.code)}`;

  for (const r of chosen) {
    if (r.ativoId || novos.has(keyOf(r))) continue;
    // Ativo novo nasce de uma compra ou venda, que trazem o preço. Provento de ativo desconhecido não vem marcado.
    const last = [...chosen].reverse().find((x) => keyOf(x) === keyOf(r) && x.type !== "provento" && x.unit > 0);
    if (!last)
      return { novos: [], movimentos: [], precos: [], error: `Não dá para criar ${r.code} só com proventos. Lance uma compra dele antes.` };
    novos.set(keyOf(r), {
      id: newId(),
      ticker: r.code,
      name: r.code,
      cls: guessClass(r.code),
      price: last.unit,
      priceDate: last.date,
      history: [{ date: last.date, cents: last.unit }],
      purpose: opts.purpose,
      owner: opts.owner,
      priceSource: "importado",
    });
  }

  const accepted: Movimento[] = [];
  for (const r of chosen) {
    const id = r.ativoId ?? novos.get(keyOf(r))?.id;
    if (!id) continue;
    const mov = asMov(r, id);
    if (r.type === "venda") {
      const have = positionOf(
        [...existing, ...accepted].filter((m) => m.ativoId === id),
        r.date,
      ).qty;
      if (r.qty > have + 1e-9)
        return {
          novos: [],
          movimentos: [],
          precos: [],
          error: `A venda de ${r.code} em ${r.date.split("-").reverse().join("/")} passa do que há em carteira. Marque também as compras anteriores.`,
        };
    }
    accepted.push(mov);
    movimentos.push({ ...mov, id: `${newId()}` });
  }

  const precos: ImportPlan["precos"] = [];
  if (opts.updatePrices) {
    for (const a of ativos) {
      const last = [...chosen].reverse().find((x) => x.ativoId === a.id && x.type !== "provento" && x.unit > 0 && x.date <= today);
      if (last && last.date >= a.priceDate && last.unit !== a.price)
        precos.push({ before: a, after: withPrice(a, last.unit, last.date, "importado") });
    }
  }
  return { novos: [...novos.values()], movimentos, precos };
}
