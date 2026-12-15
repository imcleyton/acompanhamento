"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Eye, Lock } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { useAccess } from "./access-provider";
import { useNameOf } from "./profile-provider";
import { screenLabel, screenOfPath } from "@/lib/access";

/**
 * Guarda de acesso de cada tela: sem acesso, mostra um aviso no lugar da tela; só ver, deixa a tela à vista com um aviso e as
 * ações que mudam dados barradas; e, na prévia "Ver como", mostra a faixa para voltar ao próprio acesso.
 */
export function AccessGate({ children }: { children: ReactNode }) {
  const { preview, viewer, stopPreview, level, flash } = useAccess();
  const pathname = usePathname();
  const nameOf = useNameOf();
  const screen = screenOfPath(pathname);
  const lvl = screen ? level(screen) : "editar";

  return (
    <div data-readonly={lvl === "ver" ? "true" : undefined}>
      {preview && (
        <div
          role="region"
          aria-label="Prévia do acesso"
          data-preview-bar
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-edge bg-soft px-4 py-3"
        >
          <p className="flex min-w-0 items-center gap-2 text-ink">
            <Eye size={18} className="shrink-0 text-accent" aria-hidden />
            <span className="min-w-0">
              Você está vendo o sistema como {nameOf(preview)}.{" "}
              <span className="text-body">
                O acesso, o painel e os filtros padrão são os dela; o que é pessoal de cada um segue escondido.
              </span>
            </span>
          </p>
          <button type="button" className="capsule" onClick={stopPreview}>
            Voltar ao meu acesso
          </button>
        </div>
      )}

      {lvl === "nenhum" && screen ? (
        <section data-no-access className="mx-auto mt-10 grid max-w-md justify-items-center gap-3 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full border border-edge text-muted">
            <Lock size={22} aria-hidden />
          </span>
          <h1 className="text-[24px] leading-8">Sem acesso a {screenLabel[screen]}</h1>
          <p className="text-body">Quem cuida da casa libera esta tela em Configurações, no cartão Acesso.</p>
          <Link href="/" className="capsule">
            Voltar ao Painel
          </Link>
        </section>
      ) : (
        <>
          {lvl === "ver" && (
            <p data-readonly-banner className="mb-4 flex items-center gap-2 text-body">
              <Eye size={16} className="shrink-0" aria-hidden />
              Você só pode ver esta tela.
            </p>
          )}
          {/* <output> já é uma região viva (status). Sem o atributo role, não se confunde com os avisos e tooltips das telas. */}
          <output data-access-flash className={flash ? "label mb-4 block text-warning" : "sr-only"}>
            {flash}
          </output>
          {/* Quem está sendo visto muda: a tela recomeça, e os filtros padrão voltam para o perfil novo. */}
          <Fragment key={viewer}>{children}</Fragment>
        </>
      )}
    </div>
  );
}
