// Regras de senha do sistema. Funções puras, sem tela e sem rede: quem troca a senha está em app/actions/account.ts.
// O Supabase só exige 6 caracteres; aqui a conta guarda dados financeiros, então o mínimo é maior.

export const PASSWORD_MIN = 12;
/** O Supabase não aceita senha com mais de 72 caracteres. */
export const PASSWORD_MAX = 72;
/**
 * Cookie curto (15 minutos) que a volta do link de recuperação deixa no navegador. Só com ele a tela "Nova senha" deixa trocar
 * sem pedir a senha atual: quem simplesmente está logado precisa informá-la (Configurações → Conta).
 */
export const recoveryCookie = "senha-recuperacao";
export const RECOVERY_MAX_AGE_S = 15 * 60;

export type PasswordErrors = Partial<Record<"current" | "next" | "confirm", string>>;

const size = (s: string) => Array.from(s).length;

/** Confere os campos da troca de senha. `needCurrent` é falso na recuperação por e-mail (a pessoa não sabe a senha atual). */
export function validatePasswordChange(
  input: { current: string; next: string; confirm: string },
  opts: { needCurrent: boolean },
): PasswordErrors {
  const errors: PasswordErrors = {};
  if (opts.needCurrent && !input.current) errors.current = "Informe a senha atual.";
  if (!input.next) errors.next = "Escolha a nova senha.";
  else if (size(input.next) < PASSWORD_MIN) errors.next = `Use pelo menos ${PASSWORD_MIN} caracteres.`;
  else if (size(input.next) > PASSWORD_MAX) errors.next = `Use no máximo ${PASSWORD_MAX} caracteres.`;
  else if (opts.needCurrent && input.current && input.next === input.current) errors.next = "A nova senha precisa ser diferente da atual.";
  if (!errors.next && input.confirm !== input.next) errors.confirm = "As duas senhas precisam ser iguais.";
  return errors;
}
