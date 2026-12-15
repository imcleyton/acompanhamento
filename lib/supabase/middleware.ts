// Renova a sessão a cada pedido e diz quem está logado. Roda no middleware, antes das páginas.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "./config";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // getUser confere a sessão com o servidor do Supabase (getSession só leria o cookie, que pode ser forjado).
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { response, user };
}
