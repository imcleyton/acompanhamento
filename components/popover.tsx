"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * A janela flutuante das listas e dos calendários do sistema.
 * No computador abre colada ao campo (embaixo, ou em cima quando falta lugar); no celular abre como folha na base da tela,
 * do mesmo jeito que as janelas de formulário. Dentro de uma janela de formulário ela fica dentro dela, porque o resto da
 * página fica inerte enquanto a janela está aberta. Esc e clique fora fecham.
 */

type Place = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

export function Popover({
  anchor,
  open,
  onClose,
  label,
  id,
  role = "dialog",
  minWidth = 0,
  matchWidth = true,
  sheetOnMobile = true,
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  /** Nome da janela, e título da folha no celular. */
  label: string;
  id?: string;
  role?: "dialog" | "listbox";
  minWidth?: number;
  /** A janela tem a largura do campo (pelo menos `minWidth`). */
  matchWidth?: boolean;
  /** No celular abre como folha por baixo da tela. Desligado, fica colada ao campo (lista de quem está digitando). */
  sheetOnMobile?: boolean;
  children: ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [sheet, setSheet] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    if (!open) return;
    const a = anchor.current;
    if (!a) return;
    setHost((a.closest("dialog") as HTMLElement | null) ?? document.body);

    const compute = () => {
      if (sheetOnMobile && window.matchMedia("(max-width: 639px)").matches) {
        setSheet(true);
        setPlace(null);
        return;
      }
      setSheet(false);
      const r = a.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(Math.max(matchWidth ? r.width : 0, minWidth), vw - 16);
      const left = Math.min(Math.max(8, r.left), vw - width - 8);
      const below = vh - r.bottom - 14;
      const above = r.top - 14;
      const height = panel.current?.offsetHeight ?? 0;
      const up = height > below && above > below;
      setPlace({
        left,
        width,
        top: up ? undefined : r.bottom + 6,
        bottom: up ? vh - r.top + 6 : undefined,
        maxHeight: Math.max(180, Math.min(380, up ? above : below)),
      });
    };
    compute();
    const frame = requestAnimationFrame(compute);
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) compute();
    };
    window.addEventListener("resize", compute);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", compute);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, anchor, matchWidth, minWidth, sheetOnMobile]);

  useEffect(() => {
    if (!open) return;
    document.documentElement.dataset.popoverOpen = "true";
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      closeRef.current();
    };
    // Esc fecha só a janela flutuante: a janela de formulário por baixo fica aberta.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      closeRef.current();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      delete document.documentElement.dataset.popoverOpen;
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, anchor]);

  if (!open || !host) return null;

  const body = (
    <div
      ref={panel}
      id={id}
      role={role}
      aria-label={label}
      className={sheet ? "popover-sheet" : "popover-panel"}
      style={
        sheet || !place
          ? sheet
            ? undefined
            : { opacity: 0, pointerEvents: "none", left: 0, top: 0 }
          : { left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }
      }
      // O foco fica no campo: clicar numa opção não pode roubá-lo.
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("input,button,select,textarea") === null) e.preventDefault();
      }}
    >
      {sheet && (
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
          <span className="font-heading text-[18px] leading-6 text-ink">{label}</span>
          <button type="button" className="capsule !h-9 !w-9 !p-0" aria-label="Fechar" onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </div>
      )}
      {children}
    </div>
  );

  return createPortal(sheet ? <div className="popover-backdrop">{body}</div> : body, host);
}
