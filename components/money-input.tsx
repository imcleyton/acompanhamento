"use client";

import { forwardRef, type ChangeEvent, type InputHTMLAttributes } from "react";
import { maskMoney, type MaskOptions } from "@/lib/money-mask";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode"> & Pick<MaskOptions, "decimals" | "negative">;

/**
 * Campo de dinheiro: o ponto de milhar entra sozinho enquanto se digita (3000 vira 3.000; os centavos, com vírgula).
 * É um campo de texto comum para quem usa: o `onChange` recebe o texto já formatado em `e.target.value`, então o
 * resto do formulário não muda; o valor continua sendo lido por `parseMoney`. As regras da máscara estão em
 * `lib/money-mask.ts`.
 */
export const MoneyInput = forwardRef<HTMLInputElement, Props>(function MoneyInput(
  { decimals, negative, onChange, className = "input", autoComplete = "off", ...rest },
  ref,
) {
  function handle(e: ChangeEvent<HTMLInputElement>) {
    const el = e.currentTarget;
    const native = e.nativeEvent as InputEvent;
    const kind = native.inputType ?? "";
    const before = String(rest.value ?? "");
    const caret = el.selectionStart ?? el.value.length;
    const pasted = kind === "insertFromPaste" || kind === "insertFromDrop" || kind === "insertReplacementText";
    const deleted = kind.startsWith("delete");
    // Um ponto digitado (não colado, não de apagar): o teclado numérico do Windows e o do celular podem dar ponto no
    // lugar da vírgula. Conferimos pelo texto também, porque alguns teclados de celular não informam o tipo.
    const typedDot = !pasted && !deleted && el.value.length === before.length + 1 && el.value[caret - 1] === ".";
    const how: MaskOptions["how"] = pasted ? "paste" : deleted ? "delete" : typedDot ? "dot" : "type";
    const { text, caret: at } = maskMoney(el.value, caret, { decimals, negative, how });
    if (text !== el.value) {
      el.value = text;
      try {
        el.setSelectionRange(at, at);
      } catch {
        /* alguns tipos de campo não deixam mexer no cursor */
      }
    }
    onChange?.(e);
  }

  return <input {...rest} ref={ref} type="text" inputMode="decimal" autoComplete={autoComplete} className={className} onChange={handle} />;
});
