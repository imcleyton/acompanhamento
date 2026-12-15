import { signOut } from "@/app/login/actions";
import { Card } from "./ui";
import { AccountPanel } from "./password-forms";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSessionUser } from "@/lib/supabase/session";

/** Quem está logado, trocar a senha e sair. Só aparece com o banco ligado. */
export async function AccountCard() {
  if (!isSupabaseConfigured()) return null;
  const me = await getSessionUser();
  if (!me) return null;
  return (
    <Card className="col-span-12" data-account-card>
      <AccountPanel email={me.email} signOut={signOut} />
    </Card>
  );
}
