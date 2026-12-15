import { displayName } from "@/lib/profile";
import { getHouse } from "@/lib/supabase/house";
import { Card, CardTitle } from "./ui";
import { AvatarView } from "./avatar";

/**
 * As pessoas da casa e a situação da conta de cada uma. Com o banco ligado, ocupa o lugar do convite: as contas são criadas no
 * painel do Supabase (o app nunca guarda a chave de administrador), e o convite reservado define a casa, o nome e a cor de quem entra.
 */
export async function HouseCard() {
  const house = await getHouse();
  const pending = house.people.find((p) => !p.hasAccount);
  return (
    <Card className="col-span-12 lg:col-span-6" data-house-card>
      <CardTitle title="Pessoas da casa" />
      <ul className="divide-y divide-edge">
        {house.people.map((p) => {
          const profile = house.profiles[p.person];
          return (
            <li key={p.person} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0" data-person={p.person}>
              <span className="flex min-w-0 items-center gap-3">
                <AvatarView profile={profile} size={40} className="!border-2" />
                <span className="min-w-0">
                  <span className="block break-words text-ink">{displayName(profile)}</span>
                  {!p.hasAccount && p.waitingEmail && <span className="label block break-all">Reservado para {p.waitingEmail}</span>}
                </span>
              </span>
              <span className={`chip shrink-0 ${p.hasAccount ? "chip-success" : ""}`}>
                {p.hasAccount ? "Conta criada" : "Aguardando a conta"}
              </span>
            </li>
          );
        })}
      </ul>
      {pending && (
        <p className="label mt-4" data-house-pending>
          Para {displayName(house.profiles[pending.person])} entrar, crie a conta dela no Supabase (Authentication, Users, Add user) com
          {pending.waitingEmail ? ` o e-mail ${pending.waitingEmail}` : " o e-mail reservado"} e marque Auto Confirm. Ela entra já nesta
          casa, com o perfil e o acesso padrão.
        </p>
      )}
    </Card>
  );
}
