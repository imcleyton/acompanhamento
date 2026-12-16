import { AccentChoice } from "@/components/accent-choice";
import { AccountCard } from "@/components/account-card";
import { AccessCard, OwnerOnly } from "@/components/access-card";
import { PageHeader } from "@/components/page-header";
import { ProfileCard } from "@/components/profile-card";
import { SettingsForm } from "@/components/settings-form";
import { ThemeChoice } from "@/components/theme-choice";
import { Card, CardTitle } from "@/components/ui";
import { HouseCard } from "@/components/house-card";
import { getSettings } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const notifications = [
  { id: "checkin", label: "Check-in da semana", note: "No domingo, para fazer a revisão." },
  { id: "dia", label: "Tarefas do dia", note: "Um resumo de manhã." },
  { id: "contas", label: "Contas que vencem", note: "No dia e na véspera." },
  { id: "mes", label: "Mês por fechar", note: "Quando o mês termina e falta fechar." },
];

export default async function Configuracoes() {
  const s = await getSettings();
  const remote = isSupabaseConfigured();

  return (
    <>
      <PageHeader title="Configurações" subtitle="Aparência, metas, acesso, avisos e convites" screen="configuracoes" />

      <div className="grid grid-cols-12 items-start gap-4">
        <Card className="col-span-12 lg:col-span-6" data-theme-card>
          <CardTitle title="Aparência" />
          <p className="mb-4 text-body">O tema vale para todas as telas e fica salvo neste aparelho.</p>
          <ThemeChoice />
          <div className="mt-5">
            <AccentChoice />
          </div>
        </Card>

        <ProfileCard />

        <OwnerOnly>
          <SettingsForm settings={s} remote={remote} />
        </OwnerOnly>

        <AccessCard />

        <OwnerOnly>
          {remote ? (
            <HouseCard />
          ) : (
            <Card className="col-span-12 lg:col-span-6">
              <CardTitle title="Convidar para a casa" />
              <p className="mb-4 text-body">Sua esposa entra com o login dela, tem o próprio roadmap e usa o acesso definido acima.</p>
              <div className="flex flex-wrap gap-2">
                <input className="input !w-auto min-w-0 flex-1" placeholder="E-mail dela" aria-label="E-mail para o convite" disabled />
                <button type="button" className="capsule capsule-action" disabled>
                  Enviar convite
                </button>
              </div>
              <p className="label mt-2">Liga junto com o login, depois que o banco estiver no ar.</p>
            </Card>
          )}
        </OwnerOnly>

        <Card className="col-span-12 lg:col-span-6" data-notifications>
          <CardTitle title="Notificações" hint="no Android" />
          <ul className="divide-y divide-edge">
            {notifications.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <span className="min-w-0">
                  <span className="block text-ink">{n.label}</span>
                  <span className="label">{n.note}</span>
                </span>
                <input type="checkbox" role="switch" aria-label={n.label} checked disabled readOnly />
              </li>
            ))}
          </ul>
          <p className="label mt-4">Liga depois que o app estiver publicado e instalado no celular.</p>
        </Card>

        <Card className="col-span-12 lg:col-span-6" data-assistant>
          <CardTitle title="Assistente semanal" hint="desligado" />
          <p className="text-body">
            O relatório sob demanda, na tela Revisões, liga quando a chave de API for configurada, no fim do projeto.
          </p>
          <p className="label mt-3">A chave fica só no servidor e nunca aparece nem é digitada aqui.</p>
        </Card>

        <Card className="col-span-12 lg:col-span-6">
          <CardTitle title="Seus dados" />
          <p className="mb-4 text-body">Exporte tudo em CSV para guardar uma cópia fora do banco de dados.</p>
          <button type="button" className="capsule" disabled>
            Exportar em CSV
          </button>
        </Card>

        <AccountCard />
      </div>
    </>
  );
}
