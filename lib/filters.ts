// Filtros que ficam guardados no navegador (cache), por pessoa e por tela. Sem React, para testar.
//
// Regra: o que está guardado só vale se ainda for uma opção válida, campo a campo. Um valor que não existe mais
// (uma categoria que saiu, um nome que mudou) volta ao padrão sem derrubar os outros filtros da tela.
// Se tudo estiver igual ao padrão, nada fica guardado: assim o padrão de cada perfil continua mandando.

import type { Person } from "./mock";

export const filtersKey = (person: Person, screen: string) => `filtros:v1:${person}:${screen}`;

export type Choices<T> = { [K in keyof T]?: readonly string[] };

/** O que foi guardado, conferido campo a campo contra as opções válidas. Qualquer coisa fora do formato vira o padrão. */
export function readFilters<T extends Record<string, string>>(raw: unknown, defaults: T, allowed: Choices<T>): T {
  const out: T = { ...defaults };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const key of Object.keys(defaults) as (keyof T & string)[]) {
    const v = src[key];
    const list = allowed[key];
    if (typeof v === "string" && (!list || list.includes(v))) out[key] = v as T[typeof key];
  }
  return out;
}

export const sameFilters = <T extends Record<string, string>>(a: T, b: T) => Object.keys(a).every((k) => a[k] === b[k]);
