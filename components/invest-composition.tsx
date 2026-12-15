import { StackBar, Swatch, type Segment } from "./stack-bar";
import { Gain } from "./invest-bits";
import { brlc, brlcSigned, pct1, pctSigned } from "@/lib/format";
import type { Composicao } from "@/lib/invest";

const C = { aporte: "var(--viz-1)", proventos: "var(--viz-2)", valor: "var(--viz-3)", perda: "var(--danger)" };

/**
 * De onde vem o valor do ativo: quanto foi aportado, quanto ele pagou de proventos e quanto valorizou.
 * Quando perdeu valor, a barra mostra a perda listrada, tirada do aporte.
 */
export function Composition({ comp }: { comp: Composicao }) {
  const { aportado, proventos, valorizacao, total } = comp;
  const loss = valorizacao < 0;
  const share = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const shareLabel = (v: number) => (v < 0 ? pctSigned(share(v)) : pct1(share(v)));
  const shareText = (v: number) => `${shareLabel(v)} do total`;

  const segments: Segment[] = [
    {
      key: "aporte",
      label: "Aportado",
      size: loss ? aportado + valorizacao : aportado,
      color: C.aporte,
      lines: [`${brlc(aportado)} · ${shareText(aportado)}`],
    },
    ...(loss
      ? [
          {
            key: "perda",
            label: "Valorização (perda)",
            size: -valorizacao,
            color: C.perda,
            hatch: true,
            lines: [`${brlcSigned(valorizacao)} · ${shareText(valorizacao)}`, "Parte do aporte que hoje vale menos"],
          },
        ]
      : []),
    { key: "proventos", label: "Proventos", size: proventos, color: C.proventos, lines: [`${brlc(proventos)} · ${shareText(proventos)}`] },
    ...(!loss
      ? [
          {
            key: "valor",
            label: "Valorização",
            size: valorizacao,
            color: C.valor,
            lines: [`${brlcSigned(valorizacao)} · ${shareText(valorizacao)}`],
          },
        ]
      : []),
  ];

  const rows = [
    { key: "aporte", label: "Aportado", color: C.aporte, hatch: false, text: brlc(aportado), v: aportado, tone: "" },
    { key: "proventos", label: "Proventos", color: C.proventos, hatch: false, text: brlc(proventos), v: proventos, tone: "" },
    {
      key: "valor",
      label: "Valorização",
      color: loss ? C.perda : C.valor,
      hatch: loss,
      text: brlcSigned(valorizacao),
      v: valorizacao,
      tone: valorizacao > 0 ? "text-success" : valorizacao < 0 ? "text-danger" : "",
    },
  ];

  return (
    <div className="mt-5 max-w-3xl" data-composition>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="label">Aporte, proventos e valorização</h4>
        <span className="text-sm text-body">
          Total acumulado <span className="tabular-nums text-ink">{brlc(total)}</span>
        </span>
      </div>

      <StackBar
        segments={segments}
        ariaLabel={`De ${brlc(total)} acumulados: ${brlc(aportado)} de aporte, ${brlc(proventos)} de proventos e ${brlcSigned(valorizacao)} de valorização.`}
      />

      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {rows.map((r) => (
          <li key={r.key} data-part={r.key} className="min-w-0">
            <div className="flex items-center gap-2 text-sm text-body">
              <Swatch color={r.color} hatch={r.hatch} />
              {r.label}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className={`whitespace-nowrap tabular-nums ${r.tone || "text-ink"}`}>{r.text}</span>
              <span className="whitespace-nowrap text-sm tabular-nums text-body">{shareLabel(r.v)}</span>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-3 text-sm text-body">
        Retorno com proventos: <Gain cents={comp.retorno} pct={comp.retornoPct} />
        <span className="label"> sobre o aportado</span>
      </p>
    </div>
  );
}
