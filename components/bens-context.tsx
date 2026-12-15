"use client";

import { createContext, useContext } from "react";
import type { Bem } from "@/lib/wealth";

/** Os bens da casa, para as telas de Finanças mostrarem o nome do bem em vez do código. */
export const BensContext = createContext<Bem[]>([]);
export const useBens = () => useContext(BensContext);
