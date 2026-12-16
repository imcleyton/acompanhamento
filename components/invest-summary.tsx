"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Card, CardTitle, Kpi, Progress } from "./ui";
import { InvestChart } from "./invest-chart";
import { BarsChart } from "./bars-chart";
import { Gain } from "./invest-bits";
import { StackBar, Swatch } from "./stack-bar";
import { diffDays, formatMonthYear, formatShort, monthName, monthShort, type ISODate } from "@/lib/dates";
import { brl, brlcSigned, brlc, pct, pct1 } from "@/lib/format";
import { parseMoney, shiftMonth } from "@/lib/finance";
import {
  aporteOfMonth,
  categories,
  categoryShares,
  groupValue,
  proventosOfMonth,
  purposeLabel,
  purposes,
  type CarteiraPoint,
  type Movimento,
  type Row,
  type Totals,
} from "@/lib/invest";
import { MoneyInput } from "./money-input";
import { moneyText } from "@/lib/money-mask";

type Props = {
  rows: Row[];
  totals: Totals;
  movs: Movimento[];
  series: CarteiraPoint[];
  month: string;
  today: ISODate;
  goal: number;
  reserveTarget: number;
  onGoal: (cents: number) => void;
  onOpenAtivo: (id: string) => void;
};

/** Resumo: o tamanho da carteira, o que ela rendeu, para que serve cada parte e o ritmo dos aportes. */
export function SummaryTab({ rows, totals, movs, series, month, today, goal, reserveTarget, onGoal, onOpenAtivo }: Props) {
  const aporte = aporteOfMonth(movs, month);
  const provMonth = proventosOfMonth(movs, month);
  const prov12 = Array.from({ length: 12 }, (_, i) => proventosOfMonth(movs, shiftMonth(month, -i))).reduce((s, v) => s + v, 0);
  const goalPct = goal > 0 ? (aporte / goal) * 100 : 0;

  const byPurpose = groupValue(rows, (r) => r.ativo.purpose);
  const shares = categoryShares(rows);
  const reserveValue = byPurpose.get("reserva") ?? 0;
  const soon = rows
    .filter((r) => r.ativo.purpose === "curto" && r.pos.qty > 0)
    .sort((a, b) => (a.ativo.sellBy ?? "9999").localeCompare(b.ativo.sellBy ?? "9999"));

  const aporteBars = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(month, i - 5);
    const v = aporteOfMonth(movs, m);
    return {
      key: m,
      label: monthShort(`${m}-01`),
      value: v,
      title: formatMonthYear(`${m}-01`),
      lines: goal > 0 ? [v >= goal ? "Meta batida" : `Faltaram ${brlc(goal - v)}`] : undefined,
    };
  });

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Valor da carteira" value={brl(totals.value / 100)} note={`Aplicado: ${brlc(totals.cost)}`} />
        <div className="card flex flex-col gap-1 !p-5">
          <span className="label">Lucro ou prejuízo</span>
          <span className={`num ${totals.pl > 0 ? "text-success" : totals.pl < 0 ? "text-danger" : ""}`}>
            {totals.pl > 0 ? "+" : totals.pl < 0 ? "−" : ""}
            {brl(Math.abs(totals.pl) / 100)}
          </span>
          <span className="text-sm leading-5 text-body">
            {totals.plPct !== null
              ? `${totals.plPct >= 0 ? "+" : "−"}${Math.abs(totals.plPct).toFixed(1).replace(".", ",")}% sobre o custo`
              : "Sem posição"}
            {totals.realized !== 0 && (
              <>
                {" "}
                · Vendas: <span className="whitespace-nowrap">{brlcSigned(totals.realized)}</span>
              </>
            )}
          </span>
        </div>
        <Kpi label={`Proventos em ${monthName(month)}`} value={brl(provMonth / 100)} note={`${brlc(prov12)} nos últimos 12 meses`} />
        <Kpi
          label={`Aporte em ${monthName(month)}`}
          value={brl(aporte / 100)}
          note={goal > 0 ? `${pct(goalPct)} da meta de ${brl(goal / 100)}` : "Sem meta definida"}
        />
      </div>

      <Card className="col-span-12 lg:col-span-8">
        <CardTitle title="Evolução da carteira" hint="no fim de cada mês, em reais" />
        <InvestChart data={series} />
      </Card>

      <Card className="col-span-12 self-start lg:col-span-4">
        <CardTitle title="Para que serve" hint={brlc(totals.value)} />
        <ul className="space-y-4">
          {purposes.map((p) => {
            const v = byPurpose.get(p.value) ?? 0;
            const share = totals.value > 0 ? (v / totals.value) * 100 : 0;
            return (
              <li key={p.value} className="grid gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-ink">{p.label}</span>
                  <span className="whitespace-nowrap tabular-nums text-ink">{brlc(v)}</span>
                </div>
                <Progress value={share} label={`${p.label}: ${pct(share)} da carteira`} />
                <span className="label">
                  {p.value === "reserva"
                    ? `${pct((v / 100 / reserveTarget) * 100)} da meta de ${brl(reserveTarget)}`
                    : `${pct(share)} da carteira · ${p.hint}`}
                </span>
              </li>
            );
          })}
        </ul>
        {reserveValue > 0 && (
          <p className="label mt-4">
            O que está como Reserva de emergência é o que aparece como reserva no Painel e em{" "}
            <Link href="/patrimonio" className="rounded-md text-accent hover:underline">
              Patrimônio
            </Link>
            , pelo valor de mercado.
          </p>
        )}
      </Card>

      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Carteira por categoria" hint="% do valor de mercado" />
        {shares.length === 0 ? (
          <p className="text-body">Nenhum ativo em carteira ainda. Lance uma compra ou importe o arquivo da corretora.</p>
        ) : (
          <>
            <StackBar
              height={16}
              ariaLabel={`Carteira por categoria: ${shares.map((c) => `${c.label} ${pct1(c.share)}`).join(", ")}.`}
              segments={shares.map((c) => ({
                key: c.category,
                label: c.label,
                size: c.value,
                color: colorOf(c.category),
                lines: [brlc(c.value), `${pct1(c.share)} da carteira`],
              }))}
            />
            <ul className="mt-5 space-y-3" data-categorias>
              {shares.map((c) => (
                <li
                  key={c.category}
                  data-categoria={c.category}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-baseline gap-x-3"
                >
                  <span className="self-center">
                    <Swatch color={colorOf(c.category)} />
                  </span>
                  <span className="min-w-0 text-ink">{c.label}</span>
                  <span className="whitespace-nowrap text-sm tabular-nums text-body">{brlc(c.value)}</span>
                  <span className="w-16 whitespace-nowrap text-right font-medium tabular-nums text-ink">{pct1(c.share)}</span>
                </li>
              ))}
            </ul>
            <p className="label mt-4">
              O que está marcado como Reserva de emergência entra em Reserva, qualquer que seja o tipo. Tesouro Direto e renda fixa ficam
              juntos em Renda fixa.
            </p>
          </>
        )}
      </Card>

      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Para vender em breve" hint="ativos de curto prazo" />
        {soon.length === 0 ? (
          <p className="text-body">
            Nenhum ativo de curto prazo em carteira. Ao criar um ativo, escolha Curto prazo e a previsão de venda.
          </p>
        ) : (
          <ul>
            {soon.map((r) => {
              const days = r.ativo.sellBy ? diffDays(today, r.ativo.sellBy) : null;
              return (
                <li key={r.ativo.id} className="border-t border-edge first:border-t-0">
                  <button
                    type="button"
                    onClick={() => onOpenAtivo(r.ativo.id)}
                    className="row-zoom grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{r.ativo.ticker}</span>
                      <span className="label">
                        {r.ativo.sellBy
                          ? days !== null && days >= 0
                            ? `Vender até ${formatShort(r.ativo.sellBy)} · em ${days} ${days === 1 ? "dia" : "dias"}`
                            : `Previsão de ${formatShort(r.ativo.sellBy)} · o prazo passou`
                          : "Sem previsão de venda"}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block tabular-nums text-ink">{brlc(r.value)}</span>
                      <Gain cents={r.pl} className="text-sm" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="col-span-12">
        <CardTitle title="Meta de aporte mensal" hint="o que foi comprado no mês, incluindo aportes de Finanças" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
          <BarsChart data={aporteBars} goal={goal} goalLabel="Meta mensal" ariaLabel="Aportes dos últimos 6 meses contra a meta mensal." />
          <GoalForm goal={goal} onSave={onGoal} />
        </div>
      </Card>
    </div>
  );
}

/** A cor de cada categoria é fixa, na ordem da lista (app/globals.css). */
const colorOf = (c: string) => {
  const i = categories.findIndex((x) => x.value === c);
  return i >= 0 && i < 7 ? `var(--viz-${i + 1})` : "var(--viz-other)";
};

function GoalForm({ goal, onSave }: { goal: number; onSave: (cents: number) => void }) {
  const [text, setText] = useState(moneyText(goal));
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = parseMoney(text);
    if (c === null || c < 0) return void setError("Informe um valor, como 3.000,00. Use 0 para ficar sem meta.");
    setError("");
    onSave(c);
  }

  return (
    <form onSubmit={submit} noValidate className="grid content-start gap-3">
      <label htmlFor="goal" className="label">
        Meta por mês
      </label>
      <MoneyInput
        id="goal"
        className="input"
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby="goal-note"
        onChange={(e) => {
          setText(e.target.value);
          setError("");
        }}
      />
      <span id="goal-note" className={error ? "text-sm text-danger" : "label"} role={error ? "alert" : undefined}>
        {error || "Quanto você quer colocar na carteira por mês. A linha tracejada do gráfico mostra a meta."}
      </span>
      <button type="submit" className="capsule justify-self-start">
        Salvar meta
      </button>
    </form>
  );
}
