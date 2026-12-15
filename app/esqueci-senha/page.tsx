import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/password-forms";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Esqueci a senha · Acompanhamento 2027" };

export default async function EsqueciSenha({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  if (!isSupabaseConfigured()) redirect("/");
  const { erro } = await searchParams;
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[420px] content-center gap-6 px-4 py-10">
      <header className="grid gap-1">
        <h1 className="text-[28px] leading-9">Esqueci a senha</h1>
        <p className="text-body">Enviamos um link ao e-mail da sua conta para você criar uma nova senha.</p>
      </header>
      <section className="card" aria-label="Pedir o link">
        <ForgotPasswordForm linkError={erro === "link"} />
      </section>
    </main>
  );
}
