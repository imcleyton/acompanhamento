"use client";

import { cloneElement, useEffect, useId, useRef, type FormEvent, type ReactElement, type ReactNode } from "react";
import { X } from "lucide-react";
import { useScreenAccess } from "./access-provider";

/**
 * Janela de formulário. Usa o <dialog> do navegador: foco preso, Esc fecha e o fundo fica inerte.
 * O conteúdo só existe enquanto a janela está aberta, então cada abertura começa com o formulário limpo.
 * A janela corta nos cantos arredondados e só o corpo rola, para a barra de rolagem não quebrar a forma.
 */
export function Dialog({
  open,
  onClose,
  title,
  wide = false,
  readable = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  /** Janela só para ler (detalhes): abre também numa tela só de ver. Os botões de mudar de dentro dela é que pedem permissão. */
  readable?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Em uma tela só de ver, nenhuma janela de formulário abre: quem tentou recebe o aviso.
  const { readonly: screenReadonly, blocked } = useScreenAccess();
  const readonly = screenReadonly && !readable;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (readonly) {
        onClose();
        blocked();
        return;
      }
      d.showModal();
    }
    if (!open && d.open) d.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={wide ? "dialog dialog-wide" : "dialog"}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && !readonly && <div className="dialog-body">{children}</div>}
    </dialog>
  );
}

/** Cabeçalho, campos e botões de uma janela de formulário. */
export function FormFrame({
  title,
  submitLabel,
  onClose,
  onSubmit,
  extra,
  children,
}: {
  title: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  /** Botão à esquerda do rodapé, para uma ação à parte (como excluir). */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-[22px] leading-[28px]">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fechar" className="capsule !h-9 !w-9 !p-0">
          <X size={18} aria-hidden />
        </button>
      </div>
      {children}
      <div className={`flex flex-wrap items-center gap-2 pt-1 ${extra ? "justify-between" : "justify-end"}`}>
        {extra}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="capsule">
            Cancelar
          </button>
          <button type="submit" className="capsule capsule-action">
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

type Control = ReactElement<{
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}>;

/** Rótulo, campo e mensagem de erro (ou dica) ligados entre si. */
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: Control }) {
  const id = useId();
  const noteId = `${id}-nota`;
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? noteId : undefined,
      })}
      {error ? (
        <span id={noteId} role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : hint ? (
        <span id={noteId} className="label">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

/** Grupo de opções em cápsula, com legenda. */
export function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="label mb-2">{label}</legend>
      {children}
    </fieldset>
  );
}

/** Caixa "Compartilhar com a casa", com o texto de quem vê o quê. */
export function ShareBox({
  checked,
  forced,
  onChange,
  what,
  owner,
  partner,
}: {
  checked: boolean;
  forced: boolean;
  onChange: (v: boolean) => void;
  what: "tarefa" | "iniciativa";
  owner: string;
  partner: string;
}) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" className="mt-0.5" checked={checked} disabled={forced} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-ink">Compartilhar com a casa</span>
        <span className="label">
          {forced
            ? `${owner} é quem faz, então vocês dois veem esta ${what}.`
            : checked
              ? `${partner} também vê esta ${what}.`
              : `Só você vê esta ${what}.`}
        </span>
      </span>
    </label>
  );
}
