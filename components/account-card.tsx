import { signOut } from "@/app/login/actions";
import { Card, CardTitle } from "./ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSessionUser } from "@/lib/supabase/session";

/** Quem está logado e o botão de sair. Só aparece com o banco ligado. */
export async function AccountCard() {
  if (!isSupabaseConfigured()) return null;
  const me = await getSessionUser();
  if (!me) return null;
  return (
    <Card className="col-span-12" data-account-card>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <CardTitle title="Conta" />
          <p className="-mt-2 text-body [overflow-wrap:anywhere]">
            Você entrou como <strong className="text-ink">{me.email}</strong>.
          </p>
        </div>
        <form action={signOut}>
          <button type="submit" className="capsule">
            Sair da conta
          </button>
        </form>
      </div>
    </Card>
  );
}
