"use client";

import { useRef, useState, type FormEvent } from "react";
import { Dialog, Field, FormFrame } from "./dialog";

/**
 * Pergunta quanto a tarefa concluída soma numa meta que não é em horas (podcasts, filmes, testes...).
 * Começa em 1, ou no valor que a tarefa já trazia.
 */
export function QuantityDialog({
  open,
  onClose,
  taskTitle,
  goalTitle,
  unit,
  initial,
  missing,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  goalTitle: string;
  unit: string;
  initial: number;
  /** Quanto falta para a meta, antes desta tarefa. */
  missing: number;
  onConfirm: (amount: number) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Concluir tarefa">
      <QuantityForm
        taskTitle={taskTitle}
        goalTitle={goalTitle}
        unit={unit}
        initial={initial}
        missing={missing}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    </Dialog>
  );
}

function QuantityForm({
  taskTitle,
  goalTitle,
  unit,
  initial,
  missing,
  onClose,
  onConfirm,
}: Omit<Parameters<typeof QuantityDialog>[0], "open">) {
  const [value, setValue] = useState(String(initial));
  const [error, setError] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(value);
    if (!(Number.isInteger(n) && n >= 1 && n <= 9999)) {
      setError("Use um número inteiro, de 1 em diante.");
      return void ref.current?.focus();
    }
    onConfirm(n);
    onClose();
  }

  return (
    <FormFrame title="Concluir tarefa" submitLabel="Concluir" onClose={onClose} onSubmit={submit}>
      <p className="text-body">
        <span className="text-ink">{taskTitle}</span> soma na meta <span className="text-ink">{goalTitle}</span>.
      </p>
      <Field
        label={`Quanto contou em ${unit}`}
        error={error}
        hint={
          missing > 0
            ? `Faltam ${missing} ${unit} para a meta, antes desta tarefa.`
            : "A meta já está completa; o que passar fica registrado."
        }
      >
        <input
          ref={ref}
          type="number"
          inputMode="numeric"
          step={1}
          min={1}
          className="input"
          value={value}
          autoFocus
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
        />
      </Field>
    </FormFrame>
  );
}
