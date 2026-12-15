// Quem está usando o sistema, no servidor. Só para telas montadas no servidor (layout, Painel, Revisões).
// Com o Supabase ligado, `real` vem da sessão: quem cuida da casa é o Cleyton e a outra pessoa é a Camila (o app foi desenhado
// para este casal). Sem o Supabase, o logado é o de lib/mock.ts.
// A prévia "Ver como" é um cookie que só vale para quem cuida da casa (ver resolvePreview).

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { houseKeeper, previewCookie, resolvePreview } from "./access";
import { people, profile } from "./mock";
import type { Person } from "./mock";
import { isSupabaseConfigured } from "./supabase/config";
import { getSessionUser } from "./supabase/session";

export type Viewers = {
  /** Quem está logado de verdade. */
  real: Person;
  /** Quem as telas tratam como o usuário: o logado, ou a pessoa da prévia. Os filtros padrão seguem esta. */
  viewer: Person;
  /** A pessoa da prévia, ou nulo. */
  preview: Person | null;
};

/** O logado de verdade. Sem sessão vai para o login; com conta sem casa, para a tela de "sem acesso". */
async function whoIsLoggedIn(): Promise<Person> {
  if (!isSupabaseConfigured()) return profile.name;
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (!me.houseId || !me.role) redirect("/sem-acesso");
  return me.role === "keeper" ? houseKeeper : (people.find((p) => p !== houseKeeper) ?? profile.name);
}

export async function getViewers(): Promise<Viewers> {
  const real = await whoIsLoggedIn();
  const jar = await cookies();
  const preview = resolvePreview(real, jar.get(previewCookie)?.value);
  return { real, viewer: preview ?? real, preview };
}
