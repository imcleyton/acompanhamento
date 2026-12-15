// Dados de exemplo, montados a partir do Roadmap 2027.
// Nada aqui é real: serve para ver as telas funcionando antes do banco.
// A troca por dados reais acontece em lib/data.ts, sem mexer nas telas.

import { dayShort, daysBetween, weekday, type ISODate } from "./dates";
import type { Bem } from "./wealth";
import type { MonthClosing } from "./painel";
import {
  buildFaturas,
  buildParcelas,
  financingSchedule,
  titleParcelas,
  type Card,
  type FinanceData,
  type Financiamento,
  type Titulo,
} from "./finance";
import { defaultSettings, type Settings } from "./settings";

export type Pillar = "Estudo" | "Trabalho" | "Gestão";
export type Status = "no-ritmo" | "em-risco" | "atrasado" | "concluido" | "planejado";

export const pillarColor: Record<Pillar, string> = {
  Estudo: "var(--pillar-1)",
  Trabalho: "var(--pillar-2)",
  Gestão: "var(--pillar-3)",
};

export const profile = { name: "Cleyton" as Person, monthLabel: "Março de 2027", quarterLabel: "1º trimestre de 2027" };

// ---------- Finanças ----------

/** Metas e valores de referência (fonte única; veja lib/settings.ts). */
export const settings: Settings = defaultSettings;

/**
 * Meses fechados na revisão mensal. O valor do faturamento fica guardado e não muda mais, mesmo que um lançamento antigo de
 * Trading seja corrigido depois. Em reais inteiros. Março, o mês em andamento, ainda não está aqui: ele é calculado ao vivo.
 * Os números de janeiro e fevereiro são os do Trading de exemplo (US$ 400 e US$ 1.450 líquidos a R$ 5,50) e a foto da casa é a
 * que Patrimônio, Finanças e Investimentos calculam para o fim de cada mês (um teste confere que as duas coisas batem).
 */
export const monthClosings: MonthClosing[] = [
  {
    month: "2027-01",
    salary: 9235,
    trading: 2200,
    closedOn: "2027-02-03",
    house: { patrimonio: 24661358, reserva: 601361, resultado: 952897, aporte: 1784930 },
  },
  {
    month: "2027-02",
    salary: 9235,
    trading: 7975,
    closedOn: "2027-03-03",
    house: { patrimonio: 24915602, reserva: 808198, resultado: 906269, aporte: 453480 },
  },
];

// ---------- Iniciativas ----------
// Cada iniciativa tem épicos; cada épico tem tarefas com meta numérica.
// Concluir um épico é o marco da iniciativa, e a recompensa vem com ele.

export type Priority = "alta" | "media" | "baixa";

/**
 * Tarefa com meta de um épico: "ouvir 12 podcasts", "estudar 20 horas em janeiro".
 * Nos dados guardados, `current` é só o que foi feito fora da Agenda (ajuste à mão). O que a Agenda soma vem das tarefas
 * ligadas a esta meta (veja withAgenda em lib/initiatives.ts); nas telas, `current` já é o total e `agendaDone` e
 * `agendaPlanned` dizem quanto veio da Agenda e quanto está planejado nela.
 */
export type EpicTask = {
  id: string;
  title: string;
  unit: string; // "horas", "podcasts", "filmes"
  target: number;
  current: number;
  month?: string; // "2027-01", quando a meta vale para um mês
  /** Só nas telas: quanto as tarefas já feitas na Agenda somaram nesta meta. */
  agendaDone?: number;
  /** Só nas telas: quanto as tarefas ainda por fazer (de hoje em diante) somariam. */
  agendaPlanned?: number;
};

export type Epic = {
  id: string;
  title: string;
  deadline: string; // "2027-03-31"
  effort: number; // horas estimadas
  reward: string; // vazio quando não há
  tasks: EpicTask[];
};

export type Initiative = {
  id: string;
  title: string;
  pillar: Pillar;
  owner: Person;
  shared: boolean;
  priority: Priority;
  start: string;
  reward: string;
  epics: Epic[];
};

export const initiatives: Initiative[] = [
  {
    id: "i1",
    title: "Alcançar o nível B1 de inglês",
    pillar: "Estudo",
    owner: "Cleyton",
    shared: false,
    priority: "alta",
    start: "2027-01-01",
    reward: "Uma viagem curta para praticar o inglês",
    epics: [
      {
        id: "i1e1",
        title: "Alcançar o nível A2",
        deadline: "2027-03-31",
        effort: 60,
        reward: "Jantar para comemorar",
        tasks: [
          { id: "i1e1t1", title: "Estudar inglês", unit: "horas", target: 20, current: 20, month: "2027-01" },
          { id: "i1e1t2", title: "Estudar inglês", unit: "horas", target: 20, current: 0, month: "2027-02" },
          { id: "i1e1t3", title: "Estudar inglês", unit: "horas", target: 20, current: 4, month: "2027-03" },
          { id: "i1e1t4", title: "Ouvir podcasts em inglês", unit: "podcasts", target: 12, current: 9 },
          { id: "i1e1t5", title: "Ver filmes em inglês com legenda", unit: "filmes", target: 3, current: 2 },
          { id: "i1e1t6", title: "Fazer o teste de nível A2", unit: "teste", target: 1, current: 0 },
        ],
      },
      {
        id: "i1e2",
        title: "Alcançar o nível B1",
        deadline: "2027-09-30",
        effort: 140,
        reward: "Um curso de conversação",
        tasks: [
          { id: "i1e2t1", title: "Estudar inglês de abril a setembro", unit: "horas", target: 120, current: 0 },
          { id: "i1e2t2", title: "Ouvir podcasts em inglês", unit: "podcasts", target: 40, current: 0 },
          { id: "i1e2t3", title: "Ver filmes em inglês com legenda", unit: "filmes", target: 8, current: 0 },
          { id: "i1e2t4", title: "Fazer o teste de nível B1", unit: "teste", target: 1, current: 0 },
        ],
      },
    ],
  },
  {
    id: "i2",
    title: "Método de trading escrito e validado",
    pillar: "Gestão",
    owner: "Cleyton",
    shared: false,
    priority: "alta",
    start: "2027-01-01",
    reward: "",
    epics: [
      {
        id: "i2e1",
        title: "Método escrito, com limites de perda",
        deadline: "2027-02-15",
        effort: 20,
        reward: "Um livro sobre trading",
        tasks: [
          { id: "i2e1t1", title: "Escrever a primeira versão do método", unit: "versão", target: 1, current: 1 },
          { id: "i2e1t2", title: "Definir os limites de perda por operação e por dia", unit: "documento", target: 1, current: 1 },
        ],
      },
      {
        id: "i2e2",
        title: "Método validado em 20 operações",
        deadline: "2027-03-31",
        effort: 40,
        reward: "Uma tarde livre",
        tasks: [
          { id: "i2e2t1", title: "Registrar operações seguindo o método", unit: "operações", target: 20, current: 12 },
          { id: "i2e2t2", title: "Revisar as operações da semana", unit: "revisões", target: 6, current: 3 },
        ],
      },
      {
        id: "i2e3",
        title: "Operar o método na mesa",
        deadline: "2027-06-30",
        effort: 120,
        reward: "",
        tasks: [
          { id: "i2e3t1", title: "Dias operados seguindo o método", unit: "dias", target: 40, current: 0 },
          { id: "i2e3t2", title: "Fechar o resultado do mês", unit: "fechamentos", target: 3, current: 0 },
        ],
      },
    ],
  },
  {
    id: "i3",
    title: "Critérios de PM 3 levantados com o gestor",
    pillar: "Trabalho",
    owner: "Cleyton",
    shared: false,
    priority: "media",
    start: "2027-01-01",
    reward: "",
    epics: [
      {
        id: "i3e1",
        title: "Conversa sobre PM 3 marcada",
        deadline: "2027-01-31",
        effort: 4,
        reward: "",
        tasks: [{ id: "i3e1t1", title: "Marcar a conversa sobre PM 3 com o gestor", unit: "conversa", target: 1, current: 1 }],
      },
      {
        id: "i3e2",
        title: "Critérios de PM 3 registrados",
        deadline: "2027-03-19",
        effort: 12,
        reward: "Um café da manhã especial",
        tasks: [
          { id: "i3e2t1", title: "Pedir os critérios ao gestor por escrito", unit: "pedido", target: 1, current: 0 },
          { id: "i3e2t2", title: "Registrar cada critério no documento", unit: "critérios", target: 6, current: 2 },
        ],
      },
      {
        id: "i3e3",
        title: "Plano de desenvolvimento acordado",
        deadline: "2027-04-30",
        effort: 16,
        reward: "",
        tasks: [
          { id: "i3e3t1", title: "Montar o plano de desenvolvimento", unit: "plano", target: 1, current: 0 },
          { id: "i3e3t2", title: "Reunião para acordar o plano", unit: "reunião", target: 1, current: 0 },
        ],
      },
    ],
  },
  {
    id: "i4",
    title: "IA aplicada a produto: certificação",
    pillar: "Estudo",
    owner: "Cleyton",
    shared: false,
    priority: "media",
    start: "2027-04-01",
    reward: "Um fim de semana livre",
    epics: [
      {
        id: "i4e1",
        title: "Certificação e curso escolhidos",
        deadline: "2027-04-30",
        effort: 6,
        reward: "",
        tasks: [
          { id: "i4e1t1", title: "Comparar certificações", unit: "certificações", target: 3, current: 0 },
          { id: "i4e1t2", title: "Decidir e se inscrever", unit: "inscrição", target: 1, current: 0 },
        ],
      },
      {
        id: "i4e2",
        title: "Curso concluído",
        deadline: "2027-08-31",
        effort: 80,
        reward: "",
        tasks: [
          { id: "i4e2t1", title: "Estudar o curso", unit: "horas", target: 80, current: 0 },
          { id: "i4e2t2", title: "Fazer os exercícios práticos", unit: "exercícios", target: 10, current: 0 },
        ],
      },
    ],
  },
  // Iniciativa da casa, feita pela Camila e compartilhada: aparece para os dois.
  {
    id: "i5",
    title: "Casa: organizar as finanças do casal",
    pillar: "Gestão",
    owner: "Camila",
    shared: true,
    priority: "media",
    start: "2027-01-01",
    reward: "",
    epics: [
      {
        id: "i5e1",
        title: "Contas do mês em dia",
        deadline: "2027-03-31",
        effort: 6,
        reward: "Jantar a dois",
        tasks: [
          { id: "i5e1t1", title: "Fechar as contas do mês", unit: "fechamentos", target: 3, current: 2 },
          { id: "i5e1t2", title: "Reunião de finanças do casal", unit: "reuniões", target: 3, current: 2 },
        ],
      },
      {
        id: "i5e2",
        title: "Orçamento do segundo semestre",
        deadline: "2027-06-30",
        effort: 10,
        reward: "",
        tasks: [{ id: "i5e2t1", title: "Revisar os gastos do primeiro semestre", unit: "revisão", target: 1, current: 0 }],
      },
    ],
  },
  // Iniciativa pessoal da Camila: existe nos dados e nunca chega à tela do Cleyton.
  {
    id: "i6",
    title: "Iniciativa pessoal da Camila (exemplo)",
    pillar: "Estudo",
    owner: "Camila",
    shared: false,
    priority: "media",
    start: "2027-01-01",
    reward: "",
    epics: [
      {
        id: "i6e1",
        title: "Primeiro marco (exemplo)",
        deadline: "2027-03-31",
        effort: 10,
        reward: "",
        tasks: [{ id: "i6e1t1", title: "Tarefa de exemplo", unit: "horas", target: 10, current: 2 }],
      },
    ],
  },
];

export const priorities = [
  "Fechar a rotina de inglês: 5 sessões de 1 hora",
  "Registrar no método todas as operações da semana",
  "Pedir ao gestor os critérios de PM 3 por escrito",
];

// ---------- Agenda ----------

export type Person = "Cleyton" | "Camila";
export const people: Person[] = ["Cleyton", "Camila"];

/** A meta de uma iniciativa em que a tarefa da agenda soma quando é concluída. */
export type TaskLink = { initiativeId: string; epicId: string; taskId: string };

/** Tarefa da agenda. O responsável a faz; `shared` diz se a casa inteira a vê. */
export type Task = {
  id: string;
  title: string;
  pillar: Pillar;
  date: string; // "2027-03-10"
  hours: number;
  owner: Person;
  shared: boolean;
  done: boolean;
  /** Quando existe, concluir a tarefa soma na meta (o pilar e o compartilhamento seguem a iniciativa). */
  link?: TaskLink;
  /** Quanto soma em metas que não são em horas (podcasts, filmes...). Sem valor, soma 1. Em horas, soma as horas da tarefa. */
  amount?: number;
  /** Tarefas criadas juntas por "repetir" ou por "planejar na agenda" têm a mesma série. */
  series?: string;
};
export type Activity = { id: string; title: string; pillar: Pillar; hours: number; done: boolean };
export type Day = { short: string; date: number; activities: Activity[] };

/** "Hoje" dos dados de exemplo. Com dados reais, é a data do dia. */
export const today = "2027-03-10";

type Tpl = { title: string; pillar: Pillar; link?: (date: string) => TaskLink | undefined };
// O inglês soma na meta de horas do mês (fevereiro e março) e, de abril em diante, na meta de abril a setembro.
const englishLink = (date: string): TaskLink | undefined =>
  date < "2027-02-01"
    ? undefined
    : date < "2027-03-01"
      ? { initiativeId: "i1", epicId: "i1e1", taskId: "i1e1t2" }
      : date < "2027-04-01"
        ? { initiativeId: "i1", epicId: "i1e1", taskId: "i1e1t3" }
        : date <= "2027-09-30"
          ? { initiativeId: "i1", epicId: "i1e2", taskId: "i1e2t1" }
          : undefined;
const ING: Tpl = { title: "Inglês: audição e fala", pillar: "Estudo", link: englishLink };
const TRD: Tpl = { title: "Trading: revisar as operações", pillar: "Gestão" };
const DAD: Tpl = { title: "Dados: módulo de análise", pillar: "Estudo" };
const PM3: Tpl = { title: "PM 3: levantar critérios", pillar: "Trabalho" };

// Rotina de exemplo por dia da semana (0 = domingo).
const routine: Tpl[][] = [[], [ING, TRD, DAD], [ING, TRD, PM3], [ING, TRD, DAD], [ING, TRD, PM3], [ING, TRD], [DAD]];

const routineTasks: Task[] = daysBetween("2027-02-01", "2027-04-30").flatMap((date) =>
  routine[weekday(date)].map((t, i): Task => ({
    id: `${date}-${i}`,
    title: t.title,
    pillar: t.pillar,
    date,
    hours: 1,
    owner: "Cleyton",
    shared: false,
    done: date < today || (date === today && i === 0),
    ...(t.link?.(date) ? { link: t.link(date) } : {}),
  })),
);
// Na semana de 1 a 7 de março uma sessão ficou para trás: a revisão semanal fala em 14 de 15 horas.
const missed = routineTasks.find((t) => t.id === "2027-03-03-2");
if (missed) missed.done = false;

export const tasks: Task[] = [
  ...routineTasks,
  {
    id: "c1",
    title: "Casa: fechar as contas do mês",
    pillar: "Gestão",
    date: "2027-03-12",
    hours: 1,
    owner: "Camila",
    shared: true,
    done: false,
    link: { initiativeId: "i5", epicId: "i5e1", taskId: "i5e1t1" },
  },
  {
    id: "c2",
    title: "Casa: reunião de finanças do casal",
    pillar: "Gestão",
    date: "2027-03-14",
    hours: 1,
    owner: "Camila",
    shared: true,
    done: false,
    link: { initiativeId: "i5", epicId: "i5e1", taskId: "i5e1t2" },
  },
  // Tarefa pessoal da Camila: existe nos dados e nunca chega à tela do Cleyton.
  {
    id: "c3",
    title: "Tarefa pessoal da Camila (exemplo)",
    pillar: "Estudo",
    date: "2027-03-11",
    hours: 1,
    owner: "Camila",
    shared: false,
    done: false,
  },
];

// A semana do Painel: as tarefas da pessoa de 8 a 14 de março.
export function weekOf(owner: Person) {
  const days: Day[] = daysBetween("2027-03-08", "2027-03-14").map((date) => ({
    short: dayShort(date),
    date: Number(date.slice(8)),
    activities: tasks
      .filter((t) => t.owner === owner && t.date === date)
      .map(({ id, title, pillar, hours, done }) => ({ id, title, pillar, hours, done })),
  }));
  return { label: "8 a 14 de março", todayLabel: "quarta, 10 de março", todayIndex: 2, days };
}

export const week = weekOf("Cleyton");

// ---------- Revisões ----------

/** As três perguntas de toda revisão. */
export type Answers = { worked: string; blocked: string; change: string };

export type Review = {
  id: string;
  kind: "Semanal" | "Mensal" | "Trimestral" | "Anual";
  period: string;
  summary: string;
  /** Quem fez a revisão. */
  author: Person;
  /** Quando foi feita. */
  date: string;
  /** O período que a revisão cobre: a segunda-feira da semana ("2027-03-01") ou o mês ("2027-02"). */
  key?: string;
  answers?: Answers;
  /** Semanal: até 3 prioridades da semana seguinte, que vão para o Painel. */
  priorities?: string[];
};

export const reviews: Review[] = [
  {
    id: "r1",
    author: "Cleyton",
    kind: "Semanal",
    period: "1 a 7 de março",
    summary: "14 de 15 horas feitas. Travou: sono curto na quarta-feira.",
    date: "2027-03-07",
    key: "2027-03-01",
    answers: {
      worked: "Cumpri as 5 sessões de inglês e revisei as operações todo dia.",
      blocked: "Sono curto na quarta-feira.",
      change: "Estudar logo cedo e dormir antes das 23h.",
    },
    // São as prioridades que o Painel mostra em "Esta semana" (8 a 14 de março).
    priorities: [...priorities],
  },
  {
    id: "r2",
    author: "Cleyton",
    kind: "Mensal",
    period: "Fevereiro de 2027",
    summary: "Inglês no ritmo e 15 dias operados no trading.",
    date: "2027-03-03",
    key: "2027-02",
    answers: {
      worked: "Inglês no ritmo e 15 dias operados, seguindo o método.",
      blocked: "Poucas horas de dados nas duas últimas semanas.",
      change: "Reservar duas manhãs fixas para o módulo de dados.",
    },
  },
  {
    id: "r4",
    author: "Cleyton",
    kind: "Mensal",
    period: "Janeiro de 2027",
    summary: "Estudo no ritmo; trading abaixo do esperado no primeiro mês.",
    date: "2027-02-03",
    key: "2027-01",
    answers: {
      worked: "Montei a rotina de estudo e comecei o diário de trading.",
      blocked: "O trading rendeu pouco: US$ 400 líquidos em 15 dias.",
      change: "Operar só os setups do método e registrar todos os dias.",
    },
  },
  {
    id: "r3",
    author: "Cleyton",
    kind: "Trimestral",
    period: "4º trimestre de 2026",
    summary: "Retrospectiva de 2026 e plano do primeiro trimestre.",
    date: "2027-01-03",
  },
];

// ---------- Casa ----------

export const reserve = {
  title: "Reserva de emergência",
  target: settings.reserveTarget,
  months: 3,
  entries: [
    { id: "e1", date: "20/01/2027", who: "Cleyton", source: "PLR", amount: 6000 },
    { id: "e2", date: "05/02/2027", who: "Esposa", source: "Salário", amount: 2000 },
    { id: "e3", date: "05/03/2027", who: "Esposa", source: "Salário", amount: 2000 },
    { id: "e4", date: "10/03/2027", who: "Cleyton", source: "Trading", amount: 2000 },
  ],
  expected: [
    { id: "x1", label: "PLR", when: "mês a definir" },
    { id: "x2", label: "Décimo terceiro", when: "novembro e dezembro" },
  ],
};

// ---------- Finanças da casa ----------
// Valores em centavos. Os lançamentos fixos existem desde o meio de 2026, para o DRE ter alguns meses de histórico.
// O que venceu até 9 de março está pago; o resto fica em aberto para mostrar os estados (hoje, atrasado, a vencer).

const PAID_THROUGH: ISODate = "2027-03-09";

const cards: Card[] = [
  { id: "cc1", name: "Cartão Cleyton", owner: "Cleyton", closingDay: 3, dueDay: 10 },
  { id: "cc2", name: "Cartão Camila", owner: "Camila", closingDay: 20, dueDay: 27 },
];

type TituloSeed = Omit<Titulo, "paid" | "count" | "from"> & Partial<Pick<Titulo, "count" | "from">>;

/** Monta o título já com o que venceu até a data marcado como pago (no cartão, quem se paga é a fatura). */
function titulo(seed: TituloSeed, through: ISODate = PAID_THROUGH): Titulo {
  const base: Titulo = { count: 1, from: 1, ...seed, paid: {} };
  if (!base.cardId) {
    for (const p of titleParcelas(base, cards, "2028-12-31")) if (p.due <= through) base.paid[p.n] = p.due;
  }
  return base;
}

const titulos: Titulo[] = [
  // Receitas
  titulo({
    id: "sal-c",
    kind: "receber",
    description: "Salário Cleyton",
    category: "salario",
    owner: "Cleyton",
    mode: "mensal",
    cents: 710000,
    start: "2026-06-05",
  }),
  titulo({
    id: "sal-m",
    kind: "receber",
    description: "Salário Camila",
    category: "salario",
    owner: "Camila",
    mode: "mensal",
    cents: 420000,
    start: "2026-06-05",
  }),
  titulo({
    id: "mesa",
    kind: "receber",
    description: "Retirada da mesa",
    category: "mesa",
    owner: "Cleyton",
    mode: "mensal",
    cents: 550000,
    start: "2027-01-15",
  }),
  // Despesas fixas
  titulo({
    id: "cond",
    kind: "pagar",
    description: "Condomínio",
    category: "moradia",
    owner: "Casa",
    mode: "mensal",
    cents: 85000,
    start: "2026-06-10",
  }),
  titulo({
    id: "luz",
    kind: "pagar",
    description: "Energia elétrica (média)",
    category: "contas",
    owner: "Casa",
    mode: "mensal",
    cents: 32000,
    start: "2026-06-15",
  }),
  titulo(
    {
      id: "net",
      kind: "pagar",
      description: "Internet",
      category: "contas",
      owner: "Casa",
      mode: "mensal",
      cents: 11990,
      start: "2026-06-08",
    },
    "2027-03-07",
  ),
  titulo({
    id: "plano",
    kind: "pagar",
    description: "Plano de saúde",
    category: "saude",
    owner: "Casa",
    mode: "mensal",
    cents: 78000,
    start: "2026-06-05",
  }),
  titulo({
    id: "ingles",
    kind: "pagar",
    description: "Curso de inglês",
    category: "educacao",
    owner: "Cleyton",
    mode: "mensal",
    cents: 38990,
    start: "2026-09-20",
  }),
  titulo({
    id: "seguro",
    kind: "pagar",
    description: "Seguro do carro",
    category: "seguros",
    owner: "Casa",
    mode: "parcelado",
    cents: 252000,
    count: 12,
    start: "2026-11-20",
    asset: "b-carro",
  }),
  // Variáveis fora do cartão
  titulo({
    id: "pneus",
    kind: "pagar",
    description: "Troca de pneus",
    category: "manutencao",
    owner: "Casa",
    mode: "avista",
    cents: 128000,
    start: "2027-03-18",
    asset: "b-carro",
  }),
  titulo({
    id: "jantar",
    kind: "pagar",
    description: "Jantar de aniversário",
    category: "restaurantes",
    owner: "Casa",
    mode: "avista",
    cents: 26000,
    start: "2027-03-13",
  }),
  // Aportes na reserva (mudam o patrimônio, não o resultado)
  titulo({
    id: "ap-m",
    kind: "pagar",
    description: "Aporte na reserva (Camila)",
    category: "aporte-reserva",
    owner: "Camila",
    mode: "mensal",
    cents: 200000,
    start: "2027-02-05",
    ativoId: "a-selic",
  }),
  titulo(
    {
      id: "ap-c",
      kind: "pagar",
      description: "Aporte na reserva (Cleyton)",
      category: "aporte-reserva",
      owner: "Cleyton",
      mode: "avista",
      cents: 200000,
      start: "2027-03-10",
      ativoId: "a-selic",
    },
    "2027-03-10",
  ),
  // Cartão Cleyton (fecha dia 3, vence dia 10)
  titulo({
    id: "k-mercado",
    kind: "pagar",
    description: "Supermercado (média do mês)",
    category: "mercado",
    owner: "Casa",
    mode: "mensal",
    cents: 90000,
    start: "2026-09-12",
    cardId: "cc1",
  }),
  titulo({
    id: "k-posto",
    kind: "pagar",
    description: "Combustível",
    category: "transporte",
    owner: "Casa",
    mode: "mensal",
    cents: 42000,
    start: "2026-09-25",
    cardId: "cc1",
  }),
  titulo({
    id: "k-netflix",
    kind: "pagar",
    description: "Netflix",
    category: "assinaturas",
    owner: "Casa",
    mode: "mensal",
    cents: 5590,
    start: "2026-10-15",
    cardId: "cc1",
  }),
  titulo({
    id: "k-note",
    kind: "pagar",
    description: "Notebook",
    category: "compras",
    owner: "Cleyton",
    mode: "parcelado",
    cents: 480000,
    count: 10,
    start: "2027-01-12",
    cardId: "cc1",
  }),
  titulo({
    id: "k-dados",
    kind: "pagar",
    description: "Curso de dados",
    category: "educacao",
    owner: "Cleyton",
    mode: "parcelado",
    cents: 180000,
    count: 6,
    start: "2027-02-15",
    cardId: "cc1",
  }),
  titulo({
    id: "k-farm",
    kind: "pagar",
    description: "Farmácia",
    category: "saude",
    owner: "Casa",
    mode: "avista",
    cents: 13420,
    start: "2027-03-01",
    cardId: "cc1",
  }),
  // Cartão Camila (fecha dia 20, vence dia 27)
  titulo({
    id: "m-rest",
    kind: "pagar",
    description: "Restaurantes (média do mês)",
    category: "restaurantes",
    owner: "Casa",
    mode: "mensal",
    cents: 35000,
    start: "2026-09-10",
    cardId: "cc2",
  }),
  titulo({
    id: "m-mercado",
    kind: "pagar",
    description: "Supermercado Pão de Açúcar",
    category: "mercado",
    owner: "Casa",
    mode: "avista",
    cents: 53040,
    start: "2027-03-02",
    cardId: "cc2",
  }),
  titulo({
    id: "m-roupas",
    kind: "pagar",
    description: "Roupas",
    category: "compras",
    owner: "Camila",
    mode: "parcelado",
    cents: 59700,
    count: 3,
    start: "2027-02-25",
    cardId: "cc2",
  }),
  titulo({
    id: "m-uber",
    kind: "pagar",
    description: "Uber",
    category: "transporte",
    owner: "Camila",
    mode: "avista",
    cents: 6320,
    start: "2027-03-08",
    cardId: "cc2",
  }),
  titulo({
    id: "m-spotify",
    kind: "pagar",
    description: "Spotify",
    category: "assinaturas",
    owner: "Casa",
    mode: "mensal",
    cents: 2190,
    start: "2026-12-10",
    cardId: "cc2",
  }),
  titulo({
    id: "m-viagem",
    kind: "pagar",
    description: "Passagens da viagem de julho",
    category: "lazer",
    owner: "Casa",
    mode: "parcelado",
    cents: 240000,
    count: 6,
    start: "2027-02-22",
    cardId: "cc2",
  }),
];

function financing(f: Omit<Financiamento, "paid">, through: ISODate = PAID_THROUGH): Financiamento {
  const base: Financiamento = { ...f, paid: {} };
  for (const s of financingSchedule(base)) if (s.due <= through) base.paid[s.n] = s.due;
  return base;
}

const financiamentos: Financiamento[] = [
  financing({
    id: "f-imovel",
    description: "Financiamento do imóvel",
    owner: "Casa",
    asset: "b-imovel",
    principal: 28000000,
    rate: 0.0085,
    count: 360,
    first: "2024-07-05",
  }),
  financing({
    id: "f-carro",
    description: "Financiamento do carro",
    owner: "Casa",
    asset: "b-carro",
    principal: 5200000,
    rate: 0.013,
    count: 48,
    first: "2025-10-15",
  }),
];

const faturasPagas: Record<string, ISODate> = {};
for (const f of buildFaturas(buildParcelas({ cards, titulos, financiamentos }), cards, {}))
  if (f.due <= PAID_THROUGH) faturasPagas[f.key] = f.due;

export const finance: FinanceData = { cards, titulos, financiamentos, faturasPagas };

// ---------- Patrimônio ----------
// Os dois bens financiados. O valor de compra inclui a entrada, por isso passa do que foi financiado.
// A taxa é fixa: o imóvel valoriza e o carro deprecia, só para ter uma base até haver uma avaliação.

export const bens: Bem[] = [
  { id: "b-imovel", name: "Apartamento", type: "imovel", owner: "Casa", acquired: "2024-07-05", cost: 35000000, rate: 0.05 },
  { id: "b-carro", name: "Carro", type: "veiculo", owner: "Casa", acquired: "2025-10-15", cost: 6500000, rate: -0.1 },
];
