"use server";

import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error?: string; email?: string };

export async function signIn(_prev: LoginState | undefined, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!isSupabaseConfigured()) redirect("/");
  if (!email || !password) return { error: "Informe o e-mail e a senha.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const wrong = error.code === "invalid_credentials" || /invalid login credentials/i.test(error.message);
    return {
      error: wrong ? "E-mail ou senha incorretos." : "Não foi possível entrar agora. Tente de novo em instantes.",
      email,
    };
  }
  redirect("/");
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
