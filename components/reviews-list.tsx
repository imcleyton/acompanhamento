"use client";

import { ChevronRight } from "lucide-react";
import { Card, CardTitle } from "./ui";
import { OwnerChip } from "./avatar";
import { Questions } from "./reviews-bits";
import type { Review } from "@/lib/mock";
import type { MonthClosing } from "@/lib/painel";

/** O pedido de relatório ao assistente: continua desligado até as chaves, no fim do projeto. */
export function AssistantCard() {
  return (
    <Card>
      <CardTitle title="Relatório do assistente" />
      <p className="text-body">
        Peça uma análise da semana: horas previstas contra feitas, status das iniciativas e o que travou. O assistente propõe ajustes de
        rota, e você decide o que aceitar.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="capsule capsule-action" disabled aria-disabled="true">
          Pedir relatório
        </button>
        <span className="label">Liga quando a chave de API for configurada.</span>
      </div>
    </Card>
  );
}

/** As revisões já feitas, da mais recente para a mais antiga. Cada uma abre para mostrar as respostas. */
export function PastReviews({ reviews, closings }: { reviews: Review[]; closings: MonthClosing[] }) {
  return (
    <Card data-past-reviews>
      <CardTitle title="Revisões anteriores" hint={`${reviews.length}`} />
      <ul className="divide-y divide-edge">
        {reviews.map((r) => {
          const reopened = r.kind === "Mensal" && r.key !== undefined && !closings.some((c) => c.month === r.key);
          return (
            <li key={r.id} className="py-3 first:pt-0 last:pb-0" data-review={r.id}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-start gap-2">
                  <ChevronRight aria-hidden size={16} className="mt-1 shrink-0 text-muted transition-transform group-open:rotate-90" />
                  <span className="min-w-0">
                    <span className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="chip">{r.kind}</span>
                      <span className="text-sm text-body">{r.period}</span>
                      {reopened && <span className="chip chip-warning">Mês reaberto</span>}
                      <OwnerChip person={r.author} />
                    </span>
                    <span className="block text-ink">{r.summary}</span>
                  </span>
                </summary>
                <div className="mt-3 space-y-4 pl-6">
                  {r.answers ? (
                    <Questions
                      prefix={`r-${r.id}`}
                      nextLabel={r.kind === "Mensal" ? "O que muda no próximo mês" : "O que muda na próxima semana"}
                      value={r.answers}
                      onChange={() => {}}
                      readOnly
                    />
                  ) : (
                    <p className="text-sm text-muted">Sem anotações detalhadas.</p>
                  )}
                  {r.priorities && r.priorities.length > 0 && (
                    <div>
                      <p className="label mb-1">Prioridades definidas para a semana seguinte</p>
                      <ol className="list-decimal space-y-1 pl-5 text-ink marker:text-muted">
                        {r.priorities.map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
