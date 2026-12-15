"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, type LoginState } from "@/app/login/actions";
import { Field } from "./dialog";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState | undefined, FormData>(signIn, undefined);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Field label="E-mail">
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
      <Field label="Senha" error={state?.error}>
        <input className="input" type="password" name="password" autoComplete="current-password" required />
      </Field>
      <button type="submit" className="capsule capsule-action mt-2 !h-11 w-full" disabled={pending}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
      <Link href="/esqueci-senha" className="text-center text-accent hover:underline">
        Esqueci minha senha
      </Link>
    </form>
  );
}
