import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/app/login/actions";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSessionUser } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Sem acesso · Acompanhamento 2027" };

export default async function SemAcesso() {
  if (!isSupabaseConfigured()) redirect("/");
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (me.houseId && me.role) redirect("/");
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-[420px] content-center gap-6 px-4 py-10">
      <header className="grid gap-1">
        <h1 className="text-[28px] leading-9">Esta conta ainda não tem acesso</h1>
        <p className="text-body">
          Você entrou como <strong className="text-ink">{me.email}</strong>, mas esse e-mail não foi convidado para a casa. Peça o convite a
          quem cuida dela e entre de novo.
        </p>
      </header>
      <form action={signOut}>
        <button type="submit" className="capsule !h-11 w-full">
          Sair
        </button>
      </form>
    </main>
  );
}
