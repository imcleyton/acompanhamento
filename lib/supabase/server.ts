// Cliente do Supabase para o servidor (páginas, layouts e ações). A sessão vive em cookies; quem pode ver o quê é decidido
// pelo banco (RLS), com a identidade desta sessão.

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseKey, supabaseUrl } from "./config";

export async function createClient() {
  const jar = await cookies();
  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Chamado de uma página (só leitura): o middleware já renova a sessão, então não há o que guardar aqui.
        }
      },
    },
  });
}
