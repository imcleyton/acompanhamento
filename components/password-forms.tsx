"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { changePassword, requestPasswordReset, setNewPassword, type PasswordState, type ResetRequestState } from "@/app/actions/account";
import { PASSWORD_MIN } from "@/lib/password";
import { CardTitle } from "./ui";
import { Field } from "./dialog";

/** O e-mail da conta, escondido da vista, para o gerenciador de senhas do navegador saber de qual conta é a senha nova. */
function Username({ email }: { email: string }) {
  return (
    <input type="email" name="username" value={email} autoComplete="username" readOnly tabIndex={-1} aria-hidden className="sr-only" />
  );
}

function PasswordFields({ needCurrent, state }: { needCurrent: boolean; state: PasswordState | undefined }) {
  const e = state?.errors ?? {};
  return (
    <>
      {needCurrent && (
        <Field label="Senha atual" error={e.current}>
          <input className="input" type="password" name="current" autoComplete="current-password" required />
        </Field>
      )}
      <Field
        label="Nova senha"
        error={e.next}
        hint={`Pelo menos ${PASSWORD_MIN} caracteres. Use o gerenciador de senhas do navegador para criar e guardar.`}
      >
        <input className="input" type="password" name="next" autoComplete="new-password" required />
      </Field>
      <Field label="Repita a nova senha" error={e.confirm}>
        <input className="input" type="password" name="confirm" autoComplete="new-password" required />
      </Field>
      {state?.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </>
  );
}

function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<PasswordState | undefined, FormData>(changePassword, undefined);
  if (state?.ok) {
    return (
      <p role="status" className="text-body" data-password-done>
        Senha trocada. Os outros aparelhos em que você estava conectado foram desconectados.
      </p>
    );
  }
  return (
    <form action={action} className="grid max-w-md gap-4" noValidate aria-label="Trocar senha">
      <Username email={email} />
      <PasswordFields needCurrent state={state} />
      <div>
        <button type="submit" className="capsule capsule-action" disabled={pending}>
          {pending ? "Salvando…" : "Salvar nova senha"}
        </button>
      </div>
    </form>
  );
}

/** O cartão "Conta" de Configurações: quem está logado, a versão aberta, trocar a senha e sair. */
export function AccountPanel({ email, signOut }: { email: string; signOut: () => Promise<void> }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <CardTitle title="Conta" />
          <p className="-mt-2 text-body [overflow-wrap:anywhere]">
            Você entrou como <strong className="text-ink">{email}</strong>.
          </p>
          <p className="mt-1 text-sm text-muted">
            Versão do sistema: <span data-app-version>{process.env.NEXT_PUBLIC_APP_VERSION}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="capsule" aria-expanded={open} aria-controls="trocar-senha" onClick={() => setOpen((o) => !o)}>
            Trocar senha
          </button>
          <form action={signOut}>
            <button type="submit" className="capsule">
              Sair da conta
            </button>
          </form>
        </div>
      </div>
      {open && (
        <div id="trocar-senha" className="mt-5 border-t border-edge pt-5">
          <ChangePasswordForm email={email} />
        </div>
      )}
    </>
  );
}

/** Depois do link do e-mail: só a nova senha, duas vezes. */
export function NewPasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<PasswordState | undefined, FormData>(setNewPassword, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate aria-label="Nova senha">
      <Username email={email} />
      <PasswordFields needCurrent={false} state={state} />
      <button type="submit" className="capsule capsule-action mt-2 !h-11 w-full" disabled={pending}>
        {pending ? "Salvando…" : "Salvar nova senha"}
      </button>
    </form>
  );
}

/** Pede o link de recuperação. A resposta é a mesma para qualquer e-mail. */
export function ForgotPasswordForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState<ResetRequestState | undefined, FormData>(requestPasswordReset, undefined);
  if (state?.sent) {
    return (
      <div role="status" className="grid gap-3" data-reset-sent>
        <p className="text-ink">Pedido enviado.</p>
        <p className="text-body">
          Se <strong className="text-ink [overflow-wrap:anywhere]">{state.email}</strong> tiver conta, o link para criar a nova senha chega
          por e-mail em instantes. Abra-o <strong className="text-ink">neste mesmo navegador</strong>.
        </p>
        <Link href="/login" className="text-accent hover:underline">
          Voltar para entrar
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      {linkError && (
        <p role="alert" className="text-sm text-danger" data-link-error>
          Esse link não funcionou. Ele vale por pouco tempo e só abre no navegador em que o pedido foi feito. Peça outro abaixo.
        </p>
      )}
      <Field label="E-mail da sua conta" error={state?.error}>
        <input
          className="input"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          defaultValue={state?.email ?? ""}
          autoFocus
          required
        />
      </Field>
      <button type="submit" className="capsule capsule-action mt-2 !h-11 w-full" disabled={pending}>
        {pending ? "Enviando…" : "Enviar o link"}
      </button>
      <Link href="/login" className="text-center text-accent hover:underline">
        Voltar para entrar
      </Link>
    </form>
  );
}
