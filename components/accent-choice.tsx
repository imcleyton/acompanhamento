"use client";

import { useState } from "react";
import { palette, type AccentId } from "@/lib/profile";
import { Choice } from "./choice";
import { useProfiles, type SaveOutcome } from "./profile-provider";

const warning: Partial<Record<SaveOutcome, string>> = {
  "browser-failed": "O navegador não deixou guardar a cor. Ela vale até você fechar a página.",
  failed: "Não consegui guardar a cor agora. Ela vale até você fechar a página; tente de novo em instantes.",
  preview: "Você está vendo como outra pessoa: a cor dela não muda por aqui.",
};

/** A cor do sistema de quem está usando. Vale na hora, nas duas escolhas de tema, e fica guardada para essa pessoa. */
export function AccentChoice() {
  const { accent, setAccent } = useProfiles();
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);

  return (
    <div data-accent-choice>
      <p className="label mb-2">Cor do sistema</p>
      <Choice<AccentId>
        label="Cor do sistema"
        className="max-w-full !flex-wrap !rounded-3xl"
        value={accent}
        onChange={(a) => void setAccent(a).then(setOutcome)}
        options={palette.map((c) => ({ value: c.id, label: c.label, dot: c.token }))}
      />
      <p className="label mt-2">
        Muda links, destaques, barras e gráficos de uma série só. As cores de situação, de categoria e dos pilares ficam como estão. Vale só
        para você.
      </p>
      {outcome && warning[outcome] && (
        <p role="status" className="label mt-1 !text-warning">
          {warning[outcome]}
        </p>
      )}
    </div>
  );
}
