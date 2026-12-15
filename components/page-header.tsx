import type { ReactNode } from "react";
import { ProfileLink } from "./profile-link";

export function PageHeader({ title, subtitle, children }: { title: ReactNode; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="title-grad text-[32px] leading-[38px] [overflow-wrap:anywhere]">{title}</h1>
        {subtitle && <p className="mt-1 text-body">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <span className="chip" title="Os números desta versão são de exemplo">
          <span className="sm:hidden">Exemplo</span>
          <span className="hidden sm:inline">Dados de exemplo</span>
        </span>
        <ProfileLink />
      </div>
    </header>
  );
}
