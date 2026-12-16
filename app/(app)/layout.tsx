import { AccessGate } from "@/components/access-gate";
import { AccessProvider } from "@/components/access-provider";
import { AgendaStoreProvider } from "@/components/agenda-store";
import { Menu } from "@/components/menu";
import { ProfileProvider } from "@/components/profile-provider";
import { getInitiativesBase, getTasks, getToday } from "@/lib/data";
import { accentIds, accentKey } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getHouse, guestPerson } from "@/lib/supabase/house";
import { getSessionUser } from "@/lib/supabase/session";
import { getViewers } from "@/lib/viewer";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { real, viewer, preview } = await getViewers();
  const supabase = isSupabaseConfigured();
  const [tasks, initiatives, today, house, me] = await Promise.all([
    getTasks(viewer),
    getInitiativesBase(viewer),
    getToday(),
    supabase ? getHouse() : null,
    supabase ? getSessionUser() : null,
  ]);
  // Com o banco, perfis, cor e acesso vêm dele; sem o banco ficam neste navegador.
  const remoteProfiles = house
    ? { profiles: house.profiles, accents: house.accents, canSave: preview === null, email: preview ? "" : (me?.email ?? "") }
    : undefined;
  const remoteAccess = house
    ? { matrix: house.matrix, guestReady: house.people.find((p) => p.person === guestPerson)?.hasAccount ?? false }
    : undefined;
  // Põe a cor do sistema no <html> antes da primeira pintura, como o tema faz, para a tela não piscar na cor errada.
  const serverAccent = house?.accents[viewer];
  const paint = house
    ? serverAccent && serverAccent !== "padrao"
      ? `document.documentElement.setAttribute("data-accent",${JSON.stringify(serverAccent)})`
      : `document.documentElement.removeAttribute("data-accent")`
    : `try{var a=localStorage.getItem(${JSON.stringify(accentKey(viewer))});if(${JSON.stringify(accentIds)}.indexOf(a)>-1)document.documentElement.setAttribute("data-accent",a)}catch(e){}`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: paint }} />
      <ProfileProvider current={viewer} remote={remoteProfiles}>
        <AccessProvider viewer={real} preview={preview} remote={remoteAccess}>
          <AgendaStoreProvider tasks={tasks} initiatives={initiatives} viewer={viewer} today={today} remote={supabase}>
            <div className="min-h-screen">
              <Menu />
              <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 md:pb-12 md:pl-28 md:pr-8 md:pt-8">
                <AccessGate>{children}</AccessGate>
              </main>
            </div>
          </AgendaStoreProvider>
        </AccessProvider>
      </ProfileProvider>
    </>
  );
}
