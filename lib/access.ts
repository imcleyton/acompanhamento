// Acesso por tela: quem pode abrir e editar o quê. Sem dados e sem React, para testar.
//
// Quem cuida da casa (Cleyton) vê e edita tudo e é o único que muda o acesso. A outra pessoa (Camila) tem um nível em cada
// tela configurável: sem acesso, só ver ou ver e editar. Painel, Revisões e Configurações são sempre dela: o Painel mostra o
// dela e as metas da casa, as Revisões são só as dela, e em Configurações ela mexe no próprio perfil e na aparência.
// Com o banco, estas regras viram políticas de acesso (RLS), que é a proteção de verdade; a interface só as espelha.

import { people, type Person } from "./mock";

export type Screen =
  "painel" | "iniciativas" | "agenda" | "revisoes" | "trading" | "financas" | "investimentos" | "patrimonio" | "configuracoes";
export type Level = "nenhum" | "ver" | "editar";

/** As telas em que o nível pode ser escolhido. As outras (Painel, Revisões, Configurações) são sempre da própria pessoa. */
export const configurable = ["iniciativas", "agenda", "financas", "investimentos", "patrimonio", "trading"] as const;
export type Configurable = (typeof configurable)[number];
export type Matrix = Record<Configurable, Level>;

/** Quem cuida da casa: vê e edita tudo e é o único que muda o acesso. */
export const houseKeeper: Person = "Cleyton";

export const levels: Level[] = ["nenhum", "ver", "editar"];
export const levelLabel: Record<Level, string> = { nenhum: "Sem acesso", ver: "Só ver", editar: "Ver e editar" };

/** O acordo de partida: casa aberta, Trading fechado. */
export const defaultMatrix: Matrix = {
  iniciativas: "editar",
  agenda: "editar",
  financas: "editar",
  investimentos: "editar",
  patrimonio: "editar",
  trading: "nenhum",
};

/** O que cada tela mostra para a pessoa que não cuida da casa, em uma linha. */
export const screenNote: Record<Screen, string> = {
  painel: "O dela, com as metas da casa",
  iniciativas: "As dela e as compartilhadas",
  agenda: "As tarefas dela e as compartilhadas",
  revisoes: "Só as dela",
  trading: "Diário, mesa e análises",
  financas: "A casa toda: contas, cartões e DRE",
  investimentos: "A carteira inteira",
  patrimonio: "O que a casa tem e deve",
  configuracoes: "O perfil e a aparência dela",
};

export const screenLabel: Record<Screen, string> = {
  painel: "Painel",
  iniciativas: "Iniciativas",
  agenda: "Agenda",
  revisoes: "Revisões",
  trading: "Trading",
  financas: "Finanças",
  investimentos: "Investimentos",
  patrimonio: "Patrimônio",
  configuracoes: "Configurações",
};

export const isConfigurable = (s: Screen): s is Configurable => (configurable as readonly string[]).includes(s);

/** O nível de uma pessoa em uma tela. Quem cuida da casa edita tudo; as telas fixas são sempre editáveis pela própria pessoa. */
export function levelOf(viewer: Person, matrix: Matrix, screen: Screen): Level {
  if (viewer === houseKeeper) return "editar";
  return isConfigurable(screen) ? matrix[screen] : "editar";
}

export const canSee = (viewer: Person, matrix: Matrix, screen: Screen) => levelOf(viewer, matrix, screen) !== "nenhum";
export const canEdit = (viewer: Person, matrix: Matrix, screen: Screen) => levelOf(viewer, matrix, screen) === "editar";

/** A tela de um endereço, ou nulo se o endereço não é de uma tela do app. `/casa` e `/perfil` pertencem a Finanças e a Configurações. */
export function screenOfPath(pathname: string): Screen | null {
  if (pathname === "/") return "painel";
  const first = "/" + pathname.split("/")[1];
  const map: Record<string, Screen> = {
    "/objetivos": "iniciativas",
    "/agenda": "agenda",
    "/revisoes": "revisoes",
    "/trading": "trading",
    "/financas": "financas",
    "/casa": "financas",
    "/investimentos": "investimentos",
    "/patrimonio": "patrimonio",
    "/configuracoes": "configuracoes",
    "/perfil": "configuracoes",
  };
  return map[first] ?? null;
}

/** Lê o acesso guardado. Qualquer coisa fora do formato volta ao padrão, tela por tela. */
export function parseMatrix(raw: unknown): Matrix {
  const out: Matrix = { ...defaultMatrix };
  if (!raw || typeof raw !== "object") return out;
  for (const s of configurable) {
    const v = (raw as Record<string, unknown>)[s];
    if (v === "nenhum" || v === "ver" || v === "editar") out[s] = v;
  }
  return out;
}

export const matrixKey = "acesso:v1";
/**
 * A pessoa que o Cleyton está "vendo como". Fica num cookie de sessão (some ao fechar o navegador) para que o servidor
 * também saiba: Painel e Revisões são montados lá com o perfil de quem usa.
 */
export const previewCookie = "acesso-ver-como";

/** A prévia só vale para quem cuida da casa, e só para outra pessoa conhecida. Qualquer outro valor é ignorado. */
export function resolvePreview(real: Person, raw: string | null | undefined): Person | null {
  if (real !== houseKeeper || !raw || raw === houseKeeper) return null;
  return (people as readonly string[]).includes(raw) ? (raw as Person) : null;
}

export const isDefault = (m: Matrix) => configurable.every((s) => m[s] === defaultMatrix[s]);
