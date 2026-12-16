// O que toda gravação de uma tela precisa conferir antes de tocar no banco, no servidor: há sessão, a conta tem casa e a pessoa
// não está na prévia "Ver como" (que é só para olhar). Devolve o cliente do banco com a identidade de quem está logado.
// Não é "use server": as ações das telas (app/actions/*.ts) é que são.

import { cookies } from "next/headers";
import { houseKeeper, previewCookie, resolvePreview } from "../access";
import type { Person } from "../mock";
import { getHouse, guestPerson } from "./house";
import { createClient } from "./server";
import { getSessionUser } from "./session";

export type SaveResult = { ok: true } | { ok: false; message: string };
export const fail = (message: string): SaveResult => ({ ok: false, message });

export type Db = Awaited<ReturnType<typeof createClient>>;
export type ActionContext = { error: string } | { error?: undefined; supabase: Db; ids: Record<Person, string | null>; person: Person };

export async function actionContext(): Promise<ActionContext> {
  const me = await getSessionUser();
  if (!me || !me.houseId || !me.role) return { error: "Sua sessão expirou. Entre de novo." };
  const real = me.role === "keeper" ? houseKeeper : guestPerson;
  const jar = await cookies();
  if (resolvePreview(real, jar.get(previewCookie)?.value)) {
    return { error: 'Na prévia "Ver como" nada é gravado. Saia da prévia para editar.' };
  }
  const house = await getHouse();
  return { supabase: await createClient(), ids: house.ids, person: real };
}

/** O que o banco recusou, em palavras de quem usa o app. */
export function explain(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "Você não tem permissão para fazer essa alteração.";
  if (error.code === "23503") return "Algo ligado a esta alteração não existe mais. Recarregue a página.";
  if (error.code === "23505") return "Isso já está lançado (talvez em outro aparelho). Recarregue a página.";
  if (error.code === "23514" || error.code === "22P02") return "Um dos valores não é aceito pelo banco.";
  return "O banco não respondeu. Tente de novo.";
}
