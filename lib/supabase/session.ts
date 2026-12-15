// Quem está logado e a que casa pertence, lido no servidor. Uma consulta por pedido, mesmo se várias partes da página perguntarem.

import { cache } from "react";
import { createClient } from "./server";

export type SessionUser = {
  id: string;
  email: string;
  /** keeper: quem cuida da casa. member: a outra pessoa. Nulo quando a conta não tem perfil. */
  role: "keeper" | "member" | null;
  /** Nulo quando a conta existe, mas ainda não foi convidada para a casa. */
  houseId: string | null;
};

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: p } = await supabase.from("profiles").select("role, house_id").eq("id", user.id).maybeSingle();
  const role = p?.role === "keeper" || p?.role === "member" ? p.role : null;
  return { id: user.id, email: user.email ?? "", role, houseId: (p?.house_id as string | null) ?? null };
});
