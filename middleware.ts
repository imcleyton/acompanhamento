// Porteiro do app. Com o Supabase ligado, ninguém abre nenhuma tela sem estar logado; sem ele (modo de exemplo), tudo abre como antes.

import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { updateSession } from "@/lib/supabase/middleware";

/** Vai para outra rota levando junto os cookies de sessão renovados. */
function redirectTo(request: NextRequest, from: NextResponse, path: string) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  const to = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => to.cookies.set(c));
  return to;
}

/** Telas que abrem sem login: entrar, pedir a recuperação da senha e a volta do link do e-mail. */
const publicPaths = ["/login", "/esqueci-senha", "/auth/callback"];
/** Telas só para quem ainda não entrou: quem já está logado vai para o Painel. */
const guestOnly = ["/login", "/esqueci-senha"];

export async function middleware(request: NextRequest) {
  if (!isSupabaseConfigured()) return NextResponse.next();
  const { response, user } = await updateSession(request);
  const path = request.nextUrl.pathname;
  if (!user && !publicPaths.includes(path)) return redirectTo(request, response, "/login");
  if (user && guestOnly.includes(path)) return redirectTo(request, response, "/");
  return response;
}

export const config = {
  // Tudo, menos os arquivos do próprio Next e as imagens.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
