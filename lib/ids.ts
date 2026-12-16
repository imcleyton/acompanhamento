// Ids de coisas criadas nas telas. Com o banco ligado são UUIDs (é o que as tabelas guardam), gerados no navegador para o item
// já nascer com o id definitivo; sem o banco, ids curtos legíveis como sempre foram.

import { isSupabaseConfigured } from "./supabase/config";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** UUID v4. `randomUUID` só existe em página segura (https ou localhost); fora dela monta-se a partir de bytes aleatórios. */
export function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function newId(prefix: string): string {
  if (isSupabaseConfigured()) return uuid();
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
