// Leitura do extrato de um cartão (arquivo CSV) e conversão em lançamentos.
// Não liga em banco nenhum: a pessoa baixa o arquivo no aplicativo do cartão e o envia aqui.

import type { ISODate } from "./dates";
import { parseMoney, type Card, type Titulo } from "./finance";

export type StatementRow = {
  id: string;
  date: ISODate;
  description: string;
  cents: number;
  /** "Parcela 2 de 10" no texto do extrato. */
  installment?: { k: number; n: number };
  /** Compra ou crédito (estorno, pagamento da fatura). Crédito não vira despesa. */
  type: "compra" | "credito";
  category: string;
};

export type StatementResult = {
  rows: StatementRow[];
  /** Linhas que não deu para ler (sem data ou sem valor). */
  skipped: number;
  /** Quando não achou as colunas de data, descrição e valor. */
  error?: string;
};

/** Quebra o texto em linhas e colunas, respeitando aspas. O separador (; , ou tab) é o que mais aparece na primeira linha. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const first = clean.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const sep = [";", "\t", ","].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
  return rows;
}

/** Aceita 2027-03-05, 05/03/2027, 05-03-2027 e 05/03/27. */
export function parseDate(text: string): ISODate | null {
  const s = text.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/.exec(s))) {
    [d, m] = [Number(r[1]), Number(r[2])];
    y = r[3].length === 2 ? 2000 + Number(r[3]) : Number(r[3]);
  } else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "Parcela 2/10", "PARC 02/10", "2 de 10" ou "... 3/6" no fim do texto. */
export function findInstallment(description: string): { k: number; n: number; clean: string } | null {
  const patterns = [/\bparc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i, /[\s(-]+(\d{1,2})\s*\/\s*(\d{1,2})\)?\s*$/];
  for (const re of patterns) {
    const m = re.exec(description);
    if (!m) continue;
    const k = Number(m[1]);
    const n = Number(m[2]);
    if (n >= 2 && n <= 60 && k >= 1 && k <= n) {
      const clean = description
        .replace(m[0], " ")
        .replace(/\s*[-–]\s*$/, "")
        .replace(/\s+/g, " ")
        .trim();
      return { k, n, clean: clean || description };
    }
  }
  return null;
}

const rules: [RegExp, string][] = [
  [/supermerc|mercado|assa[ií]|carrefour|atacad|hortifruti|padaria|a[cç]ougue|extra\b/i, "mercado"],
  [/uber|\b99\b|posto|shell|ipiranga|estaciona|combust[ií]vel|sem parar|pedagio|ped[aá]gio/i, "transporte"],
  [/ifood|restaurante|lanche|burger|pizza|caf[eé]|bar\b|sorvete|outback/i, "restaurantes"],
  [/netflix|spotify|prime|disney|youtube|apple\.com|google|icloud|hbo|globoplay|assinatura/i, "assinaturas"],
  [/farm[aá]c|drog|pague menos|raia|consulta|cl[ií]nica|laborat/i, "saude"],
  [/cinema|ingresso|steam|playstation|viagem|hotel|airbnb|decolar|latam|gol\b|azul\b/i, "lazer"],
  [/curso|escola|alura|udemy|livraria|faculdade/i, "educacao"],
  [/amazon|mercado ?livre|shopee|magalu|americanas|kabum|shein|zara|renner|c&a/i, "compras"],
];
export function suggestCategory(description: string) {
  return rules.find(([re]) => re.test(description))?.[1] ?? "outras-despesas";
}

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function pick(header: string[], names: string[]) {
  const h = header.map(norm);
  return h.findIndex((c) => names.some((n) => c === n || c.startsWith(n)));
}

/** Lê o extrato. Acha as colunas pelo cabeçalho (data, descrição, valor); sem cabeçalho, usa essa ordem. */
export function parseStatement(text: string): StatementResult {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], skipped: 0, error: "O arquivo está vazio." };

  let cDate = pick(table[0], ["data", "date", "dt"]);
  let cDesc = pick(table[0], ["descricao", "description", "estabelecimento", "lancamento", "historico", "title", "titulo", "detalhe"]);
  let cVal = pick(table[0], ["valor", "amount", "value", "quantia"]);
  let body = table.slice(1);
  if (cDate < 0 || cDesc < 0 || cVal < 0) {
    // Sem cabeçalho reconhecido: a primeira linha também é dado, e as colunas vêm na ordem data, descrição, valor.
    const looksLikeData = parseDate(table[0][0] ?? "") !== null;
    if (!looksLikeData || table[0].length < 3) {
      return {
        rows: [],
        skipped: 0,
        error: "Não encontrei as colunas de data, descrição e valor. Confira se o arquivo é o extrato da fatura.",
      };
    }
    [cDate, cDesc, cVal] = [0, 1, 2];
    body = table;
  }

  const parsed: { date: ISODate; description: string; cents: number }[] = [];
  let skipped = 0;
  for (const r of body) {
    const date = parseDate(r[cDate] ?? "");
    const cents = parseMoney(r[cVal] ?? "");
    const description = (r[cDesc] ?? "").trim();
    if (!date || cents === null || cents === 0 || !description) {
      skipped++;
      continue;
    }
    parsed.push({ date, description, cents });
  }

  // Compra é o sinal que mais aparece; o sinal contrário é crédito (estorno, pagamento da fatura).
  const positives = parsed.filter((p) => p.cents > 0).length;
  const purchaseSign = positives >= parsed.length - positives ? 1 : -1;

  const rows = parsed.map((p, i): StatementRow => {
    const compra = Math.sign(p.cents) === purchaseSign;
    const inst = compra ? findInstallment(p.description) : null;
    const description = inst ? inst.clean : p.description;
    return {
      id: `imp-${i}`,
      date: p.date,
      description,
      cents: Math.abs(p.cents),
      installment: inst ? { k: inst.k, n: inst.n } : undefined,
      type: compra ? "compra" : "credito",
      category: compra ? suggestCategory(description) : "outras-despesas",
    };
  });
  return { rows, skipped };
}

/** Já existe um lançamento igual neste cartão? Evita lançar duas vezes a mesma fatura. */
export function isDuplicate(row: StatementRow, titulos: Titulo[], cardId: string) {
  const key = norm(row.description);
  return titulos.some((t) => {
    if (t.cardId !== cardId || norm(t.description) !== key) return false;
    if (row.installment) {
      // Mesma compra parcelada: mesmo número de parcelas e mesma parcela (arredondada ao centavo).
      return (
        t.mode === "parcelado" && t.count === row.installment.n && Math.abs(t.cents / Math.max(1, t.count - t.from + 1) - row.cents) <= 1
      );
    }
    return t.start === row.date && t.cents === row.cents;
  });
}

/** Transforma as linhas escolhidas em títulos no cartão, todos na fatura do mês indicado. */
export function titulosFromStatement(
  rows: StatementRow[],
  card: Card,
  faturaMonth: string,
  stamp: string,
  /** Como dar o id de cada título. Com o banco ligado, são UUIDs; sem ele, o padrão é `${stamp}-${posição}`. */
  makeId?: () => string,
): Titulo[] {
  return rows.map((r, i): Titulo => {
    const inst = r.installment;
    return {
      id: makeId ? makeId() : `${stamp}-${i}`,
      kind: "pagar",
      description: r.description,
      category: r.category,
      owner: card.owner,
      mode: inst ? "parcelado" : "avista",
      // Parcelado: o valor das parcelas que faltam, a partir da que está nesta fatura.
      cents: inst ? r.cents * (inst.n - inst.k + 1) : r.cents,
      count: inst ? inst.n : 1,
      from: inst ? inst.k : 1,
      start: r.date,
      cardId: card.id,
      faturaMonth,
      paid: {},
    };
  });
}
