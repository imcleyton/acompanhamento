// A volta do link de recuperação de senha: troca o código do e-mail por uma sessão e leva para "Nova senha".
// O código só vale no mesmo navegador em que o pedido foi feito (o Supabase guarda ali a outra metade da chave).

import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { RECOVERY_MAX_AGE_S, recoveryCookie } from "@/lib/password";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const go = (path: string) => {
    const url = request.nextUrl.clone();
    const [pathname, search = ""] = path.split("?");
    url.pathname = pathname;
    url.search = search ? `?${search}` : "";
    return NextResponse.redirect(url);
  };
  if (!isSupabaseConfigured()) return go("/");
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return go("/esqueci-senha?erro=link");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return go("/esqueci-senha?erro=link");

  const jar = await cookies();
  jar.set(recoveryCookie, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: RECOVERY_MAX_AGE_S,
    path: "/",
  });
  return go("/redefinir-senha");
}
