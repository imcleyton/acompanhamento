"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover } from "./popover";

/**
 * Lista de escolha do sistema, no lugar do <select> do navegador.
 * Usa os mesmos filhos (<option> e <optgroup>), então trocar um pelo outro é só mudar o nome;
 * a diferença é que onChange recebe o valor direto, não o evento.
 * No computador a lista abre colada ao campo; no celular abre como folha por baixo da tela.
 */

export type Item = { kind: "option"; value: string; label: string; disabled: boolean } | { kind: "group"; label: string };

const textOf = (node: ReactNode): string =>
  Children.toArray(node)
    .map((c) =>
      typeof c === "string" || typeof c === "number"
        ? String(c)
        : isValidElement(c)
          ? textOf((c.props as { children?: ReactNode }).children)
          : "",
    )
    .join("");

function collect(children: ReactNode, out: Item[]) {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const p = c.props as { value?: string | number; label?: string; disabled?: boolean; children?: ReactNode };
    if (c.type === Fragment) collect(p.children, out);
    else if (c.type === "optgroup") {
      out.push({ kind: "group", label: p.label ?? "" });
      collect(p.children, out);
    } else if (c.type === "option") {
      out.push({ kind: "option", value: String(p.value ?? textOf(p.children)), label: textOf(p.children), disabled: !!p.disabled });
    }
  });
}

export function Select({
  value,
  onChange,
  children,
  className = "",
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  ref?: Ref<HTMLButtonElement>;
}) {
  const uid = useId();
  const listId = `${uid}-lista`;
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current as HTMLButtonElement);

  const items = useMemo(() => {
    const out: Item[] = [];
    collect(children, out);
    return out;
  }, [children]);
  const options = useMemo(() => items.flatMap((it, i) => (it.kind === "option" ? [{ ...it, at: i }] : [])), [items]);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1); // posição em `items`
  const [heading, setHeading] = useState("Escolher");
  const typed = useRef({ text: "", at: 0 });

  const selected = options.find((o) => o.value === value);
  const shown = selected?.label ?? "";

  const openList = useCallback(() => {
    if (disabled) return;
    // Título da folha no celular: o nome do campo, como aparece acima dele.
    const named = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim() : undefined;
    setHeading(ariaLabel || named || "Escolher");
    setActive(selected && !selected.disabled ? selected.at : (options.find((o) => !o.disabled)?.at ?? -1));
    setOpen(true);
  }, [disabled, selected, options, id, ariaLabel]);

  const close = useCallback(() => setOpen(false), []);

  const choose = (v: string) => {
    setOpen(false);
    if (v !== value) onChange(v);
    trigger.current?.focus();
  };

  const move = (from: number, step: 1 | -1) => {
    for (let i = from + step; i >= 0 && i < items.length; i += step) {
      const it = items[i];
      if (it.kind === "option" && !it.disabled) return i;
    }
    return from;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const k = e.key;
    if (!open) {
      if (k === "ArrowDown" || k === "ArrowUp" || k === "Enter" || k === " ") {
        e.preventDefault();
        openList();
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Digitar a primeira letra, com a lista fechada, já escolhe.
        const hit = options.find((o) => !o.disabled && o.label.toLowerCase().startsWith(k.toLowerCase()));
        if (hit) choose(hit.value);
      }
      return;
    }
    if (k === "ArrowDown") {
      e.preventDefault();
      setActive((a) => move(a, 1));
    } else if (k === "ArrowUp") {
      e.preventDefault();
      setActive((a) => move(a, -1));
    } else if (k === "Home") {
      e.preventDefault();
      setActive(move(-1, 1));
    } else if (k === "End") {
      e.preventDefault();
      setActive(move(items.length, -1));
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      const it = items[active];
      if (it && it.kind === "option") choose(it.value);
    } else if (k === "Tab") {
      setOpen(false);
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now();
      const t = typed.current;
      t.text = now - t.at > 700 ? k.toLowerCase() : t.text + k.toLowerCase();
      t.at = now;
      const hit =
        options.find((o) => !o.disabled && o.at > active && o.label.toLowerCase().startsWith(t.text)) ??
        options.find((o) => !o.disabled && o.label.toLowerCase().startsWith(t.text));
      if (hit) setActive(hit.at);
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        id={id}
        name={name}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${uid}-op-${active}` : undefined}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        data-placeholder={selected === undefined || value === "" ? "true" : undefined}
        data-value={value}
        className={`input select-trigger ${className}`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
      >
        <span>{shown || " "}</span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <Popover anchor={trigger} open={open} onClose={close} label={heading} id={listId} role="listbox" minWidth={200}>
        <OptionList items={items} active={active} setActive={setActive} value={value} idBase={uid} onPick={choose} />
      </Popover>
    </>
  );
}

export function OptionList({
  items,
  active,
  setActive,
  value,
  idBase,
  onPick,
}: {
  items: Item[];
  active: number;
  setActive: (i: number) => void;
  value: string;
  idBase: string;
  onPick: (v: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <div ref={box} className="popover-list">
      {items.map((it, i) =>
        it.kind === "group" ? (
          <div key={`g${i}`} role="presentation" className="option-group">
            {it.label}
          </div>
        ) : (
          <div
            key={`o${i}`}
            id={`${idBase}-op-${i}`}
            role="option"
            aria-selected={it.value === value}
            aria-disabled={it.disabled || undefined}
            data-active={i === active}
            data-value={it.value}
            className="option"
            onMouseMove={() => !it.disabled && i !== active && setActive(i)}
            onClick={() => !it.disabled && onPick(it.value)}
          >
            <span className="min-w-0 flex-1">{it.label || " "}</span>
            {it.value === value && <Check size={16} aria-hidden className="shrink-0 text-accent" />}
          </div>
        ),
      )}
    </div>
  );
}
