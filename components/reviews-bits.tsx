"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Progress } from "./ui";
import type { Answers } from "@/lib/mock";
import type { Check, MonthStatus } from "@/lib/reviews";

export const statusText: Record<MonthStatus, string> = { fechado: "Fechado", "a-fechar": "Falta fechar", "em-andamento": "Em andamento" };
const statusChip: Record<MonthStatus, string> = { fechado: "chip-accent", "a-fechar": "chip-warning", "em-andamento": "" };

/** A situação do mês em palavras, nunca só em cor. */
export function MonthChip({ status }: { status: MonthStatus }) {
  return (
    <span className={`chip ${statusChip[status]}`} data-status={status}>
      {statusText[status]}
    </span>
  );
}

/** Rótulo e valor em coluna, como os números de apoio das outras telas. */
export function Stat({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="text-ink">{children}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}

/** As três perguntas de toda revisão. Só o terceiro rótulo muda: o que muda na próxima semana ou no próximo mês. */
export function Questions({
  prefix,
  nextLabel,
  value,
  onChange,
  invalid,
  readOnly = false,
}: {
  prefix: string;
  nextLabel: string;
  value: Answers;
  onChange: (a: Answers) => void;
  invalid?: boolean;
  readOnly?: boolean;
}) {
  const items: { id: keyof Answers; label: string }[] = [
    { id: "worked", label: "O que funcionou" },
    { id: "blocked", label: "O que travou" },
    { id: "change", label: nextLabel },
  ];
  if (readOnly) {
    return (
      <dl className="space-y-4">
        {items.map((q) => (
          <div key={q.id}>
            <dt className="label">{q.label}</dt>
            <dd className="whitespace-pre-line text-ink" data-answer={q.id}>
              {value[q.id].trim() || <span className="text-muted">Sem resposta</span>}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <div className="space-y-4">
      {items.map((q, i) => (
        <div key={q.id}>
          <label htmlFor={`${prefix}-${q.id}`} className="label mb-1 block">
            {q.label}
          </label>
          <textarea
            id={`${prefix}-${q.id}`}
            rows={3}
            className="input !h-auto py-2 leading-6"
            value={value[q.id]}
            aria-invalid={invalid && i === 0 ? true : undefined}
            onChange={(e) => onChange({ ...value, [q.id]: e.target.value })}
          />
        </div>
      ))}
    </div>
  );
}

const toneIcon = { warning: AlertTriangle, info: Info } as const;
const toneColor = { warning: "text-warning", info: "text-body" } as const;

/** As pendências de um mês, com ícone e texto; sem nenhuma, diz que está tudo em dia. */
export function Checks({ checks }: { checks: Check[] }) {
  if (checks.length === 0) {
    return (
      <p className="flex items-center gap-2 text-body" data-checks-empty>
        <CheckCircle2 aria-hidden size={18} className="text-success" />
        Nada pendente neste mês
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {checks.map((c) => {
        const Icon = toneIcon[c.tone];
        const body = (
          <>
            <Icon aria-hidden size={18} className={`mt-0.5 shrink-0 ${toneColor[c.tone]}`} />
            <span className="min-w-0">
              <span className="block text-ink">{c.title}</span>
              {c.detail && <span className="block text-sm text-body">{c.detail}</span>}
            </span>
          </>
        );
        return (
          <li key={c.id} data-check={c.id} data-tone={c.tone}>
            {c.href ? (
              <Link href={c.href} className="flex items-start gap-3 hover:underline">
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-3">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Horas feitas contra as planejadas, com a barra. */
export function HoursBar({ done, planned, label }: { done: number; planned: number; label: string }) {
  return <Progress value={planned > 0 ? (done / planned) * 100 : 0} label={label} />;
}
