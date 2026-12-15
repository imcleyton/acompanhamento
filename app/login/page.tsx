import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Entrar · Acompanhamento 2027" };

export default function LoginPage() {
  // Sem o banco ligado não há o que entrar: o app abre direto, no modo de exemplo.
  if (!isSupabaseConfigured()) redirect("/");
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[420px] content-center gap-6 px-4 py-10">
      <header className="grid gap-1">
        <h1 className="text-[28px] leading-9">Acompanhamento 2027</h1>
        <p className="text-body">Entre para ver o seu roadmap e o da casa.</p>
      </header>
      <section className="card" aria-label="Entrar">
        <LoginForm />
      </section>
      <p className="label">Acesso só por convite. Para criar ou trocar a senha, fale com quem cuida da casa.</p>
    </main>
  );
}
