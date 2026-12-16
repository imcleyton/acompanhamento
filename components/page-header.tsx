import type { ReactNode } from "react";
import { joinList, screenNames, unwiredSources, wired, type ScreenId } from "@/lib/live";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ProfileLink } from "./profile-link";

/**
 * Cabeçalho das telas. Sem o banco ligado, todas mostram o selo "Dados de exemplo". Com o banco ligado, o selo some nas telas que
 * já gravam (`wired` em lib/live.ts) e, nas que ainda não, avisa que o que se lança some ao recarregar: assim ninguém perde
 * trabalho sem saber. O Painel só lê: não tem selo, mas diz de quais telas ainda sem gravação vêm alguns dos números.
 */
export function PageHeader({
  title,
  subtitle,
  screen,
  children,
}: {
  title: ReactNode;
  subtitle?: string;
  /** Qual tela é; é daí que vem se ela já grava no banco. */
  screen: ScreenId;
  children?: ReactNode;
}) {
  const live = isSupabaseConfigured();
  const saves = wired[screen];
  const partial = live && screen === "painel" ? unwiredSources() : [];
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="title-grad text-[32px] leading-[38px] [overflow-wrap:anywhere]">{title}</h1>
        {subtitle && <p className="mt-1 text-body">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {!live && (
          <span className="chip" title="Os números desta versão são de exemplo">
            <span className="sm:hidden">Exemplo</span>
            <span className="hidden sm:inline">Dados de exemplo</span>
          </span>
        )}
        {live && !saves && screen !== "painel" && (
          <span className="chip chip-warning" title="Esta tela ainda não grava no banco">
            <span className="sm:hidden">Não grava</span>
            <span className="hidden sm:inline">Ainda não grava</span>
          </span>
        )}
        <ProfileLink />
      </div>
      {partial.length > 0 && (
        <p
          role="note"
          data-partial-notice
          className="basis-full rounded-xl border border-edge bg-surface px-4 py-3 text-[14px] leading-5 text-body"
        >
          <strong className="font-medium text-ink">Alguns números ainda não vêm do banco.</strong>{" "}
          {joinList(partial.map((s) => screenNames[s]))} {partial.length === 1 ? "ainda não grava" : "ainda não gravam"}, então o que
          depende {partial.length === 1 ? "dela" : "delas"} aparece zerado aqui.
        </p>
      )}
      {live && !saves && (
        <p
          role="note"
          data-unsaved-notice
          className="basis-full rounded-xl border border-edge bg-surface px-4 py-3 text-[14px] leading-5 text-body"
        >
          <strong className="font-medium text-ink">Esta tela ainda não grava no banco.</strong> O que você lançar aqui vale só até
          recarregar a página. Estou ligando uma tela de cada vez; até lá, use só para conhecer.
        </p>
      )}
    </header>
  );
}
