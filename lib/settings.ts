// Metas e valores de referência do sistema: a fonte única que Painel, Revisões, Trading, Finanças, Patrimônio e Investimentos leem.
// Funções puras: ler um número digitado em português, conferir os limites e calcular o que dá para tirar dos valores.
// Nesta fase os valores são de exemplo e a tela de Configurações só confere o que se digita; salvar liga com o banco.

export type Settings = {
  /** Salário bruto mensal, em reais (já com o dissídio). */
  salary: number;
  /** Meta de faturamento mensal (salário bruto mais líquido do Trading), em reais. */
  target: number;
  /** Despesa mensal da casa, em reais. */
  householdExpense: number;
  /** Meta da reserva de emergência da casa, em reais. */
  reserveTarget: number;
  /** Meta de aporte mensal na carteira, em reais. */
  aporteGoal: number;
  /** Cotação de referência do dólar, em reais. O Trading ajusta mês a mês. */
  usdBrl: number;
  /** Imposto de referência sobre o resultado do trading, de 0 a 1 (0,2 é 20%). */
  taxRef: number;
  /** Meta de resultado do trading por mês, em dólares. */
  tradingMonthUsd: number;
  /** Meta de resultado por dia operado, em dólares. */
  tradingDayUsd: number;
};

export const defaultSettings: Settings = {
  salary: 9235,
  target: 30000,
  householdExpense: 10000,
  reserveTarget: 30000,
  aporteGoal: 3000,
  usdBrl: 5.5,
  taxRef: 0.2,
  tradingMonthUsd: 3000,
  tradingDayUsd: 189,
};

export type FieldId = keyof Settings;
export type Unit = "reais" | "dolares" | "cotacao" | "percentual";
export type GroupId = "renda" | "trading" | "casa";

export type FieldSpec = {
  id: FieldId;
  group: GroupId;
  label: string;
  unit: Unit;
  hint?: string;
  /** Onde o valor é usado, para quem muda saber o que vai mexer. */
  usedIn: { label: string; href: string }[];
  min: number;
  max: number;
  /** Casas decimais aceitas. */
  decimals: number;
};

export const groups: { id: GroupId; title: string }[] = [
  { id: "renda", title: "Renda" },
  { id: "trading", title: "Trading" },
  { id: "casa", title: "Casa" },
];

export const fields: FieldSpec[] = [
  {
    id: "target",
    group: "renda",
    label: "Meta de faturamento mensal",
    unit: "reais",
    hint: "Salário bruto mais o líquido do Trading, em dezembro de 2027.",
    usedIn: [
      { label: "Painel", href: "/" },
      { label: "Revisões", href: "/revisoes?aba=mensal" },
    ],
    min: 1,
    max: 1_000_000,
    decimals: 2,
  },
  {
    id: "salary",
    group: "renda",
    label: "Salário bruto",
    unit: "reais",
    hint: "Já com o dissídio. PLR e 13º entram em linha separada, depois.",
    usedIn: [
      { label: "Painel", href: "/" },
      { label: "Revisões", href: "/revisoes?aba=mensal" },
    ],
    min: 0,
    max: 1_000_000,
    decimals: 2,
  },
  {
    id: "usdBrl",
    group: "trading",
    label: "Cotação do dólar",
    unit: "cotacao",
    hint: "Ponto de partida; você ajusta mês a mês em Trading.",
    usedIn: [{ label: "Trading", href: "/trading" }],
    min: 1,
    max: 20,
    decimals: 4,
  },
  {
    id: "taxRef",
    group: "trading",
    label: "Imposto de referência",
    unit: "percentual",
    hint: "Estimativa, a validar com o contador.",
    usedIn: [{ label: "Trading", href: "/trading" }],
    min: 0,
    max: 100,
    decimals: 2,
  },
  {
    id: "tradingMonthUsd",
    group: "trading",
    label: "Meta de trading por mês",
    unit: "dolares",
    usedIn: [{ label: "Trading", href: "/trading" }],
    min: 1,
    max: 1_000_000,
    decimals: 2,
  },
  {
    id: "tradingDayUsd",
    group: "trading",
    label: "Meta por dia operado",
    unit: "dolares",
    usedIn: [{ label: "Trading", href: "/trading" }],
    min: 1,
    max: 1_000_000,
    decimals: 2,
  },
  {
    id: "householdExpense",
    group: "casa",
    label: "Despesa mensal da casa",
    unit: "reais",
    hint: "Ponto de comparação; os gastos reais vêm de Finanças.",
    usedIn: [{ label: "Finanças", href: "/financas" }],
    min: 1,
    max: 1_000_000,
    decimals: 2,
  },
  {
    id: "reserveTarget",
    group: "casa",
    label: "Meta da reserva de emergência",
    unit: "reais",
    usedIn: [
      { label: "Painel", href: "/" },
      { label: "Finanças", href: "/financas" },
      { label: "Patrimônio", href: "/patrimonio" },
      { label: "Investimentos", href: "/investimentos" },
    ],
    min: 1,
    max: 100_000_000,
    decimals: 2,
  },
  {
    id: "aporteGoal",
    group: "casa",
    label: "Meta de aporte mensal",
    unit: "reais",
    hint: "O que se quer comprar de ativos por mês.",
    usedIn: [
      { label: "Painel", href: "/" },
      { label: "Investimentos", href: "/investimentos" },
    ],
    min: 0,
    max: 100_000_000,
    decimals: 2,
  },
];

export const unitPrefix: Record<Unit, string> = { reais: "R$", dolares: "US$", cotacao: "R$", percentual: "%" };

// ---------- Ler e mostrar números em português ----------

/** Lê "30.000", "30000", "5,5", "R$ 1.234,56" ou "20%". Devolve null quando não é um número. */
export function parseNumberBR(input: string): number | null {
  const s = input.replace(/\s|R\$|US\$|%/g, "");
  if (!s) return null;
  let n: string;
  if (s.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d+$|^\d+,\d+$/.test(s)) return null;
    n = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(".")) {
    // "30.000" é trinta mil; "5.5" é cinco e meio.
    n = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s;
    if (!/^\d+(\.\d+)?$/.test(n)) return null;
  } else {
    if (!/^\d+$/.test(s)) return null;
    n = s;
  }
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}

const decimalsOf = (n: number) => {
  const s = String(n);
  return s.includes(".") ? s.split(".")[1].length : 0;
};

/** O valor como se digita: milhar com ponto e vírgula nos decimais, sem zeros sobrando (a cotação mostra 2 casas). */
export function formatInput(v: number, spec: FieldSpec): string {
  const shown = spec.id === "taxRef" ? Math.round(v * 10000) / 100 : v;
  const min = spec.id === "usdBrl" ? 2 : 0;
  const digits = Math.min(spec.decimals, Math.max(min, decimalsOf(shown)));
  return shown.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const initialInputs = (s: Settings): Record<FieldId, string> =>
  Object.fromEntries(fields.map((f) => [f.id, formatInput(s[f.id], f)])) as Record<FieldId, string>;

// ---------- Conferir ----------

const nf = (n: number) => n.toLocaleString("pt-BR");

/** O aviso de um campo, ou null se o texto digitado está bom. */
export function validateField(spec: FieldSpec, raw: string): string | null {
  if (!raw.trim()) return "Escreva um valor.";
  const n = parseNumberBR(raw);
  if (n === null) return "Use só números, como 30.000 ou 5,50.";
  if (decimalsOf(n) > spec.decimals)
    return spec.decimals === 0 ? "Use um número inteiro." : `Use até ${spec.decimals} casas depois da vírgula.`;
  if (n < spec.min || n > spec.max) {
    return spec.min <= 0 ? `Use um valor de 0 a ${nf(spec.max)}.` : `Use um valor de ${nf(spec.min)} a ${nf(spec.max)}.`;
  }
  return null;
}

export type SettingsCheck = { errors: Partial<Record<FieldId, string>>; values: Partial<Settings> };

/** Confere todos os campos. `values` só traz os que estão bons, já como número (o imposto volta de porcentagem para fração). */
export function checkSettings(raw: Record<FieldId, string>): SettingsCheck {
  const errors: Partial<Record<FieldId, string>> = {};
  const values: Partial<Settings> = {};
  for (const spec of fields) {
    const msg = validateField(spec, raw[spec.id]);
    if (msg) {
      errors[spec.id] = msg;
      continue;
    }
    const n = parseNumberBR(raw[spec.id]) as number;
    values[spec.id] = spec.id === "taxRef" ? Math.round(n * 100) / 10000 : n;
  }
  return { errors, values };
}

// ---------- O que se tira dos valores ----------

export type Readout = { id: string; group: GroupId; text: string };

const reais = (n: number) => `R$ ${Math.round(n).toLocaleString("pt-BR")}`;
const usd = (n: number) => `US$ ${Math.round(n).toLocaleString("pt-BR")}`;

/** Contas simples sobre os valores atuais, mostradas abaixo de cada grupo. Só aparecem com os valores necessários bons. */
export function readouts(v: Partial<Settings>): Readout[] {
  const out: Readout[] = [];
  if (v.target !== undefined && v.salary !== undefined) {
    const gap = v.target - v.salary;
    if (gap <= 0) out.push({ id: "gap", group: "renda", text: "O salário já cobre a meta de faturamento." });
    else {
      const usdPart = v.usdBrl ? ` (${usd(gap / v.usdBrl)} à cotação de referência)` : "";
      out.push({ id: "gap", group: "renda", text: `Para a meta, o trading precisa render ${reais(gap)} líquidos por mês${usdPart}.` });
    }
  }
  if (v.tradingMonthUsd !== undefined && v.tradingDayUsd !== undefined && v.tradingDayUsd > 0) {
    const days = Math.ceil(v.tradingMonthUsd / v.tradingDayUsd);
    out.push({ id: "dias", group: "trading", text: `A meta do mês pede cerca de ${days} dias operados na meta do dia.` });
  }
  if (v.reserveTarget !== undefined && v.householdExpense !== undefined && v.householdExpense > 0) {
    const months = Math.round((v.reserveTarget / v.householdExpense) * 10) / 10;
    out.push({
      id: "meses",
      group: "casa",
      text: `A reserva cobre ${months.toLocaleString("pt-BR")} ${months === 1 ? "mês" : "meses"} da despesa da casa.`,
    });
  }
  return out;
}
