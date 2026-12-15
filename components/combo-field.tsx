"use client";

import { useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { ChevronDown } from "lucide-react";
import { OptionList, type Item } from "./select";
import { Popover } from "./popover";

/**
 * Campo de texto com sugestões, no lugar do <input list> do navegador.
 * Dá para escrever qualquer coisa; a lista só ajuda a não digitar de novo o que já foi usado.
 */
export function ComboField({
  value,
  onChange,
  suggestions,
  className = "",
  id,
  maxLength,
  placeholder,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "aria-label": ariaLabel,
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  className?: string;
  id?: string;
  maxLength?: number;
  placeholder?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-label"?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Com texto escrito, só o que combina; vazio, tudo. O que já está escrito por inteiro não precisa aparecer de novo.
  const items = useMemo<Item[]>(() => {
    const q = value.trim().toLowerCase();
    return [...new Set(suggestions)]
      .filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q)
      .map((s) => ({ kind: "option", value: s, label: s, disabled: false }));
  }, [suggestions, value]);

  const shown = open && items.length > 0;

  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!shown) {
        setOpen(true);
        setActive(e.key === "ArrowDown" ? 0 : items.length - 1);
        return;
      }
      const n = items.length;
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : (a - 1 + n) % n));
    } else if (e.key === "Enter" && shown && active >= 0) {
      e.preventDefault(); // escolher uma sugestão não envia o formulário
      pick(items[active].kind === "option" ? (items[active] as { value: string }).value : value);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <>
      <div ref={shell} className={`field-shell ${className}`}>
        <input
          ref={input}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={shown ? `${uid}-lista` : undefined}
          aria-activedescendant={shown && active >= 0 ? `${uid}-op-${active}` : undefined}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          autoComplete="off"
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
        {suggestions.length > 0 && (
          <button
            type="button"
            className="field-icon"
            tabIndex={-1}
            aria-label="Ver sugestões"
            onClick={() => {
              setOpen((o) => !o);
              input.current?.focus();
            }}
          >
            <ChevronDown size={16} aria-hidden />
          </button>
        )}
      </div>
      <Popover
        anchor={shell}
        open={shown}
        sheetOnMobile={false}
        onClose={() => setOpen(false)}
        label={ariaLabel ?? "Sugestões"}
        id={`${uid}-lista`}
        role="listbox"
      >
        <OptionList items={items} active={active} setActive={setActive} value={value} idBase={uid} onPick={pick} />
      </Popover>
    </>
  );
}
