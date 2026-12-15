"use client";

/** Dias da semana para escolher mais de um: segunda a domingo, com o número do dia do JavaScript (0 é domingo). */
const days: { n: number; label: string; full: string }[] = [
  { n: 1, label: "Seg", full: "segunda" },
  { n: 2, label: "Ter", full: "terça" },
  { n: 3, label: "Qua", full: "quarta" },
  { n: 4, label: "Qui", full: "quinta" },
  { n: 5, label: "Sex", full: "sexta" },
  { n: 6, label: "Sáb", full: "sábado" },
  { n: 0, label: "Dom", full: "domingo" },
];

export function WeekdayPicker({
  value,
  onChange,
  label = "Dias da semana",
}: {
  value: number[];
  onChange: (v: number[]) => void;
  label?: string;
}) {
  function toggle(n: number) {
    onChange(value.includes(n) ? value.filter((d) => d !== n) : [...value, n]);
  }
  return (
    <div role="group" aria-label={label} className="segmented !flex-wrap !rounded-3xl justify-self-start">
      {days.map((d) => (
        <button
          key={d.n}
          type="button"
          aria-pressed={value.includes(d.n)}
          aria-label={d.full}
          className="segmented-item whitespace-nowrap"
          onClick={() => toggle(d.n)}
        >
          {d.label}
        </button>
      ))}
    </div>
  );
}
