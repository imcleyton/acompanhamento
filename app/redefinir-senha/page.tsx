import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NewPasswordForm } from "@/components/password-forms";
import { recoveryCookie } from "@/lib/password";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSessionUser } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Nova senha · Acompanhamento 2027" };

export default async function RedefinirSenha() {
  if (!isSupabaseConfigured()) redirect("/");
  const me = await getSessionUser();
  if (!me) redirect("/login");
  // Só quem veio do link do e-mail (cookie de 15 minutos) cria a senha sem informar a atual.
  if (!(await cookies()).get(recoveryCookie)) redirect("/");
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[420px] content-center gap-6 px-4 py-10">
      <header className="grid gap-1">
        <h1 className="text-[28px] leading-9">Nova senha</h1>
        <p className="text-body">
          Crie a senha de <strong className="text-ink [overflow-wrap:anywhere]">{me.email}</strong>. Os outros aparelhos conectados serão
          desconectados.
        </p>
      </header>
      <section className="card" aria-label="Nova senha">
        <NewPasswordForm email={me.email} />
      </section>
    </main>
  );
}
