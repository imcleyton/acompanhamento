"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useAccess } from "./access-provider";
import { filtersKey, readFilters, sameFilters, type Choices } from "@/lib/filters";

/**
 * Filtros de uma tela que o navegador lembra. O padrão (`defaults`) segue o perfil de quem usa; na primeira vez, e quando
 * tudo volta ao padrão, vale ele. O que a pessoa escolhe fica guardado por pessoa e por tela (filtros:v1:<Pessoa>:<tela>).
 * Só a escolha feita na tela é guardada: ler o que já estava guardado não grava nada.
 */
export function useSavedFilters<T extends Record<string, string>>(
  screen: string,
  defaults: T,
  allowed: Choices<T>,
): [T, Dispatch<SetStateAction<T>>] {
  const { viewer } = useAccess();
  const key = filtersKey(viewer, screen);
  const [filters, setFilters] = useState<T>(defaults);
  const base = useRef(defaults);
  base.current = defaults;
  const allow = useRef(allowed);
  allow.current = allowed;
  const touched = useRef(false);

  // Antes da primeira pintura, troca o padrão pelo que estava guardado.
  useLayoutEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setFilters(readFilters(JSON.parse(raw), base.current, allow.current));
    } catch {
      /* sem armazenamento ou valor ilegível: vale o padrão */
    }
  }, [key]);

  useEffect(() => {
    if (!touched.current) return;
    try {
      if (sameFilters(filters, base.current)) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(filters));
    } catch {
      /* o filtro vale até recarregar */
    }
  }, [filters, key]);

  const update = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    touched.current = true;
    setFilters(next);
  }, []);
  return [filters, update];
}
