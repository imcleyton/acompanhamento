"use server";

// Senha da conta: trocar (logado, pedindo a senha atual), pedir o link de recuperação por e-mail e criar a nova senha depois do link.
// A senha nunca é guardada nem registrada aqui: vai direto ao Supabase, que guarda só o hash.

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { validatePasswordChange, type PasswordErrors } from "@/lib/password";
import { recoveryCookie } from "@/lib/password";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session";
import { siteOrigin } from "@/lib/supabase/site";

export type PasswordState = { ok?: boolean; errors?: PasswordErrors; error?: string };
export type ResetRequestState = { sent?: boolean; email?: string; error?: string };

const TRY_AGAIN = "Não consegui agora. Tente de novo em instantes.";
const text = (fd: FormData, key: string) => String(fd.get(key) ?? "");

/** Grava a nova senha e desconecta os outros aparelhos. Devolve o erro para a tela, ou nada se deu certo. */
async function applyNewPassword(supabase: Awaited<ReturnType<typeof createClient>>, next: string): Promise<PasswordState | null> {
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    if (error.code === "same_password") return { errors: { next: "A nova senha precisa ser diferente da atual." } };
    if (error.code === "weak_password") return { errors: { next: "Essa senha é fraca demais. Use uma mais longa e variada." } };
    return { error: "Não consegui trocar a senha agora. Tente de novo em instantes." };
  }
  await supabase.auth.signOut({ scope: "others" });
  return null;
}

/** Logado: troca a senha pedindo a atual (quem só pegou o aparelho emprestado não consegue). */
export async function changePassword(_prev: PasswordState | undefined, formData: FormData): Promise<PasswordState> {
  if (!isSupabaseConfigured()) return { error: "A troca de senha só existe com o banco ligado." };
  const me = await getSessionUser();
  if (!me) redirect("/login");
  const input = { current: text(formData, "current"), next: text(formData, "next"), confirm: text(formData, "confirm") };
  const errors = validatePasswordChange(input, { needCurrent: true });
  if (Object.keys(errors).length > 0) return { errors };

  const supabase = await createClient();
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: me.email, password: input.current });
  if (wrong) {
    const bad = wrong.code === "invalid_credentials" || /invalid login credentials/i.test(wrong.message);
    return bad ? { errors: { current: "A senha atual não confere." } } : { error: TRY_AGAIN };
  }
  return (await applyNewPassword(supabase, input.next)) ?? { ok: true };
}

/** Sem login: manda o link de recuperação. A resposta é a mesma exista o e-mail ou não, para não revelar quem tem conta. */
export async function requestPasswordReset(_prev: ResetRequestState | undefined, formData: FormData): Promise<ResetRequestState> {
  if (!isSupabaseConfigured()) redirect("/");
  const email = text(formData, "email").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Informe o e-mail da sua conta.", email };
  const h = await headers();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteOrigin((n) => h.get(n))}/auth/callback` });
  if (error) {
    const limited = error.status === 429 || error.code === "over_email_send_rate_limit";
    return { error: limited ? "Muitos pedidos seguidos. Espere uns minutos e tente de novo." : TRY_AGAIN, email };
  }
  return { sent: true, email };
}

/** Depois do link do e-mail (cookie de recuperação presente): cria a nova senha, sem pedir a antiga. */
export async function setNewPassword(_prev: PasswordState | undefined, formData: FormData): Promise<PasswordState> {
  if (!isSupabaseConfigured()) redirect("/");
  const me = await getSessionUser();
  if (!me) redirect("/login");
  const jar = await cookies();
  if (!jar.get(recoveryCookie)) redirect("/");
  const input = { current: "", next: text(formData, "next"), confirm: text(formData, "confirm") };
  const errors = validatePasswordChange(input, { needCurrent: false });
  if (Object.keys(errors).length > 0) return { errors };

  const supabase = await createClient();
  const failed = await applyNewPassword(supabase, input.next);
  if (failed) return failed;
  jar.delete(recoveryCookie);
  redirect("/");
}
