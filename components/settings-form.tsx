"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";
import { checkSettings, fields, groups, initialInputs, readouts, unitPrefix, type FieldId, type Settings, type Unit } from "@/lib/settings";
import { Card, CardTitle } from "./ui";
import { saveSettings } from "@/app/actions/house";
import { Field } from "./dialog";
import { MoneyInput } from "./money-input";

const unitLabel: Record<Unit, string> = { reais: "R$", dolares: "US$", cotacao: "R$ por US$", percentual: "%" };

/**
 * Metas e valores de referência num lugar só. O que se digita é conferido (número em português, limites, contas que saem dos
 * valores). Com o banco ligado (`remote`), salvar grava para a casa toda e as telas passam a usar os novos valores; sem ele,
 * as telas leem os valores de exemplo e o botão fica desligado.
 */
export function SettingsForm({ settings, remote = false }: { settings: Settings; remote?: boolean }) {
  const router = useRouter();
  // Os valores salvos: começam como o servidor mandou e passam a ser os que acabaram de ser gravados.
  const [saved, setSaved] = useState<Settings>(settings);
  useEffect(() => setSaved(settings), [settings]);
  const initial = initialInputs(saved);
  const [inputs, setInputs] = useState<Record<FieldId, string>>(initial);
  const [touched, setTouched] = useState<Partial<Record<FieldId, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const { errors, values } = checkSettings(inputs);
  const dirty = fields.some((f) => inputs[f.id] !== initial[f.id]);
  const notes = readouts({ ...saved, ...values });
  const hasErrors = Object.keys(errors).length > 0;

  async function save() {
    if (saving) return;
    setTouched(Object.fromEntries(fields.map((f) => [f.id, true])));
    if (hasErrors) {
      setMessage({ text: "Confira os campos marcados.", ok: false });
      return;
    }
    setSaving(true);
    setMessage(null);
    const r = await saveSettings(inputs);
    setSaving(false);
    if (!r.ok) {
      setMessage({ text: r.error, ok: false });
      return;
    }
    setSaved(r.settings);
    setInputs(initialInputs(r.settings));
    setTouched({});
    setMessage({ text: "Metas salvas. As telas já usam os novos valores.", ok: true });
    router.refresh();
  }

  return (
    <Card className="col-span-12" data-metas>
      <CardTitle title="Metas e referências" hint="usadas em todas as telas" />
      <form
        className="space-y-6"
        aria-label="Metas e referências"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (remote) void save();
        }}
      >
        <div className="grid gap-6 lg:grid-cols-3">
          {groups.map((g) => (
            <fieldset key={g.id} className="min-w-0 space-y-4" data-group={g.id}>
              <legend className="mb-3 text-[16px] font-medium leading-6 text-ink">{g.title}</legend>
              {fields
                .filter((f) => f.group === g.id)
                .map((f) => (
                  <div key={f.id} className="space-y-1.5" data-field={f.id}>
                    <Field label={`${f.label} (${unitLabel[f.unit]})`} error={touched[f.id] ? errors[f.id] : undefined} hint={f.hint}>
                      {(() => {
                        const common = {
                          className: "input",
                          autoComplete: "off",
                          value: inputs[f.id],
                          "data-prefix": unitPrefix[f.unit],
                          onChange: (e: ChangeEvent<HTMLInputElement>) => {
                            setInputs((cur) => ({ ...cur, [f.id]: e.target.value }));
                            setTouched((t) => ({ ...t, [f.id]: true }));
                            setMessage(null);
                          },
                          onBlur: () => setTouched((t) => ({ ...t, [f.id]: true })),
                        };
                        // Dinheiro ganha o ponto de milhar enquanto se digita; cotação e percentual ficam como estavam.
                        return f.unit === "reais" || f.unit === "dolares" ? (
                          <MoneyInput {...common} decimals={f.decimals} />
                        ) : (
                          <input {...common} inputMode="decimal" />
                        );
                      })()}
                    </Field>
                    <p className="label" data-used-in>
                      Usado em{" "}
                      {f.usedIn.map((u, i) => (
                        <span key={u.href}>
                          {i > 0 && ", "}
                          <Link href={u.href} className="text-accent hover:underline">
                            {u.label}
                          </Link>
                        </span>
                      ))}
                    </p>
                  </div>
                ))}
              {notes
                .filter((n) => n.group === g.id)
                .map((n) => (
                  <p key={n.id} className="rounded-xl bg-raised px-3 py-2 text-sm text-body" data-readout={n.id}>
                    {n.text}
                  </p>
                ))}
            </fieldset>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {remote ? (
            <button type="submit" className="capsule capsule-action" disabled={!dirty || saving}>
              {saving ? "Salvando…" : "Salvar valores"}
            </button>
          ) : (
            <button type="button" className="capsule capsule-action" disabled aria-disabled="true">
              Salvar valores
            </button>
          )}
          <button
            type="button"
            className="capsule"
            disabled={!dirty}
            onClick={() => {
              setInputs(initial);
              setTouched({});
              setMessage(null);
            }}
          >
            Restaurar valores
          </button>
          {remote ? (
            <span className="label">{dirty ? "Há alterações não salvas." : "Valem para a casa toda."}</span>
          ) : (
            <span className="label">
              {dirty ? "As alterações ainda não ficam salvas. " : ""}O salvamento liga junto com o banco de dados.
            </span>
          )}
        </div>
        <div role="status" className={message ? `label ${message.ok ? "" : "!text-warning"}` : "sr-only"} data-settings-message>
          {message?.text}
        </div>
      </form>
    </Card>
  );
}
