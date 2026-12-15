"use client";

import { Card, CardTitle } from "./ui";
import { Choice } from "./choice";
import { DeltaBars, type DeltaBar } from "./delta-bars";
import { Line, Money, useMoney } from "./trading-bits";
import { diffDays, formatShort, monthShort, startOfMonth, startOfWeek, type ISODate } from "@/lib/dates";
import { pct, qtyFmt } from "@/lib/format";
import {
  byAtivo,
  byHour,
  bySetup,
  byWeekday,
  curveOf,
  custosIn,
  groupBy,
  lancsIn,
  lossStreakDays,
  maxDrawdown,
  monthlyBuckets,
  opStats,
  periods,
  rangeOf,
  totalsOf,
  weekdayOrder,
  weeklyBuckets,
  type Group,
  type MesaSettings,
  type Period,
  type Scope,
} from "@/lib/trading";

const dec = (v: number, d = 2) => v.toFixed(d).replace(".", ",");

function GroupTable({
  title,
  hint,
  groups,
  empty,
  firstLabel,
}: {
  title: string;
  hint?: string;
  groups: Group[];
  empty: string;
  firstLabel: string;
}) {
  return (
    <Card className="col-span-12 self-start lg:col-span-6">
      <CardTitle title={title} hint={hint} />
      {groups.length === 0 ? (
        <p className="text-body">{empty}</p>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full text-left" data-group={title}>
            <thead>
              <tr className="text-muted">
                <th className="py-1.5 pr-3 font-normal">{firstLabel}</th>
                <th className="hidden px-2 py-1.5 text-right font-normal xl:table-cell">Dias</th>
                <th className="hidden px-2 py-1.5 text-right font-normal xl:table-cell">Operações</th>
                <th className="hidden px-2 py-1.5 text-right font-normal sm:table-cell">Acerto</th>
                <th className="py-1.5 pl-2 text-right font-normal">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key} className="border-t border-edge" data-key={g.key}>
                  <th scope="row" className="py-2 pr-3 font-normal text-ink">
                    {g.key}
                    <span className="label block xl:hidden">
                      {g.dias} {g.dias === 1 ? "dia" : "dias"} · {qtyFmt(g.ops)} {g.ops === 1 ? "operação" : "operações"}
                      {g.taxa !== null && <span className="sm:hidden"> · {pct(g.taxa)} de acerto</span>}
                    </span>
                  </th>
                  <td className="hidden px-2 py-2 text-right tabular-nums xl:table-cell">{g.dias}</td>
                  <td className="hidden px-2 py-2 text-right tabular-nums xl:table-cell">{qtyFmt(g.ops)}</td>
                  <td
                    className="hidden px-2 py-2 text-right tabular-nums sm:table-cell"
                    title={g.taxa === null ? "Só conta operações lançadas uma a uma" : `${g.detalhadas} operações detalhadas`}
                  >
                    {g.taxa === null ? "–" : pct(g.taxa)}
                  </td>
                  <td className="py-2 pl-2 text-right">
                    <Money cents={g.resultado} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Análises: os indicadores do período, por ativo, setup, dia da semana e horário, e semana a semana e mês a mês. */
export function AnalysisTab({
  scope,
  showGoal,
  mesa,
  period,
  setPeriod,
  today,
}: {
  /** O recorte do mercado escolhido, na moeda da visão. */
  scope: Scope;
  /** A meta do mês vale para os dois mercados juntos, então só aparece na visão Todos. */
  showGoal: boolean;
  mesa: MesaSettings;
  period: Period;
  setPeriod: (p: Period) => void;
  today: ISODate;
}) {
  const { c: usdc } = useMoney();
  const { lancs, custos } = scope;
  const range = rangeOf(period, today);
  const ls = lancsIn(lancs, range);
  const t = totalsOf(ls, custosIn(custos, range));
  const curve = curveOf(ls);
  const dd = maxDrawdown(curve);
  const streak = lossStreakDays(ls);
  const st = opStats(ls);

  const ativos = groupBy(ls, byAtivo);
  const setups = groupBy(ls, bySetup);
  const weekdays = groupBy(ls, byWeekday).sort((a, b) => weekdayOrder(a.key) - weekdayOrder(b.key));
  const hours = groupBy(ls, byHour).sort((a, b) => a.key.localeCompare(b.key));

  // As barras de semana e de mês começam no primeiro lançamento, para não mostrar meses vazios antes dele.
  const first = lancs.reduce<ISODate | null>((m, l) => (m === null || l.date < m ? l.date : m), null);
  const nWeeks = first ? Math.min(12, Math.max(4, Math.round(diffDays(startOfWeek(first), startOfWeek(today)) / 7) + 1)) : 4;
  const nMonths = first
    ? Math.min(
        12,
        Math.max(
          3,
          (Number(today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(first.slice(5, 7)) + 1,
        ),
      )
    : 3;
  const weekBars: DeltaBar[] = weeklyBuckets(lancs, custos, today, nWeeks).map((b) => ({
    key: b.key,
    label: formatShort(b.start),
    value: b.liquido,
    title: `Semana de ${formatShort(b.start)} a ${formatShort(b.end)}`,
    lines: [`${b.dias} ${b.dias === 1 ? "dia operado" : "dias operados"}`, `Resultado ${usdc(b.resultado)}`],
  }));
  const monthBars: DeltaBar[] = monthlyBuckets(lancs, custos, today, nMonths).map((b) => ({
    key: b.key,
    label: monthShort(startOfMonth(b.start)),
    value: b.liquido,
    title: `${monthShort(b.start)} de ${b.start.slice(0, 4)}`,
    lines: [`${b.dias} ${b.dias === 1 ? "dia operado" : "dias operados"}`, `Resultado ${usdc(b.resultado)}`],
  }));
  const weekdayBars: DeltaBar[] = weekdays.map((g) => ({
    key: g.key,
    label: g.key.slice(0, 3),
    value: g.resultado,
    title: g.key,
    lines: [`${g.dias} ${g.dias === 1 ? "dia" : "dias"} · ${g.ops} operações`],
  }));

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 max-w-full overflow-x-auto">
        <Choice label="Período" value={period} onChange={setPeriod} options={periods} />
      </div>

      {t.dias === 0 ? (
        <Card className="col-span-12">
          <p className="text-body">Nenhum lançamento neste período. Escolha outro período ou use Novo lançamento.</p>
        </Card>
      ) : (
        <>
          <Card className="col-span-12 self-start lg:col-span-6">
            <CardTitle title="Por dia" hint="bruto menos taxas" />
            <dl data-by-day>
              <Line label="Dias operados">{t.dias}</Line>
              <Line label="Dias no positivo" hint={`${t.diasNegativos} no negativo`}>
                {pct((t.diasPositivos / t.dias) * 100)}
              </Line>
              <Line label="Melhor dia" hint={t.melhor ? formatShort(t.melhor.date) : undefined}>
                {t.melhor ? <Money cents={t.melhor.resultado} /> : "–"}
              </Line>
              <Line label="Pior dia" hint={t.pior ? formatShort(t.pior.date) : undefined}>
                {t.pior ? <Money cents={t.pior.resultado} /> : "–"}
              </Line>
              <Line label="Resultado médio por dia">
                <Money cents={Math.round(t.resultado / t.dias)} />
              </Line>
              <Line label="Maior sequência de dias negativos">{streak}</Line>
              <Line label="Maior queda" hint="do ponto mais alto da curva até o fundo seguinte">
                {dd > 0 ? `−${usdc(dd)}` : usdc(0)}
              </Line>
            </dl>
          </Card>

          <Card className="col-span-12 self-start lg:col-span-6">
            <CardTitle title="Por operação" hint={`${st.n} ${st.n === 1 ? "operação detalhada" : "operações detalhadas"}`} />
            {st.n === 0 ? (
              <p className="text-body">
                Neste período só há resumos do dia. Os indicadores por operação aparecem quando você lança as operações uma a uma.
              </p>
            ) : (
              <dl data-by-op>
                <Line label="Taxa de acerto" hint={`${st.wins} ganhos e ${st.losses} perdas`}>
                  {st.taxa === null ? "–" : pct(st.taxa)}
                </Line>
                <Line label="Ganho médio">{st.ganhoMedio === null ? "–" : <Money cents={Math.round(st.ganhoMedio)} />}</Line>
                <Line label="Perda média">{st.perdaMedia === null ? "–" : <Money cents={-Math.round(st.perdaMedia)} />}</Line>
                <Line label="Payoff" hint="ganho médio dividido pela perda média">
                  {st.payoff === null ? "–" : dec(st.payoff)}
                </Line>
                <Line label="Fator de lucro" hint="soma dos ganhos dividida pela soma das perdas">
                  {st.fatorLucro === null ? "–" : dec(st.fatorLucro)}
                </Line>
                <Line label="Expectativa por operação">{st.expectativa === null ? "–" : <Money cents={Math.round(st.expectativa)} />}</Line>
                <Line
                  label="Resultado médio em R"
                  hint={st.nR > 0 ? `${st.nR} operações com risco informado` : "informe o risco ao lançar"}
                >
                  {st.rMedio === null ? "–" : `${st.rMedio > 0 ? "+" : st.rMedio < 0 ? "−" : ""}${dec(Math.abs(st.rMedio))} R`}
                </Line>
                <Line label="Maior sequência de perdas">{st.maiorSequenciaPerdas}</Line>
              </dl>
            )}
            {st.n > 0 && t.ops > st.n && (
              <p className="label mt-3">
                O período tem {qtyFmt(t.ops)} operações no total. Só as {qtyFmt(st.n)} lançadas uma a uma entram aqui; as dos resumos do dia
                entram nas contas por dia.
              </p>
            )}
          </Card>

          <GroupTable title="Por ativo" groups={ativos} empty="Sem lançamentos." firstLabel="Ativo" />
          <GroupTable title="Por setup" groups={setups} empty="Sem lançamentos." firstLabel="Setup" />

          <Card className="col-span-12 self-start lg:col-span-6">
            <CardTitle title="Por dia da semana" hint="resultado somado" />
            <DeltaBars data={weekdayBars} ariaLabel="Resultado somado em cada dia da semana." />
          </Card>
          <GroupTable
            title="Por horário"
            hint="só operações com hora"
            groups={hours}
            empty="Nenhuma operação com hora neste período. Informe a hora ao lançar uma operação para ver quais horários funcionam melhor."
            firstLabel="Hora"
          />
        </>
      )}

      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Semana a semana" hint="líquido para você" />
        <DeltaBars data={weekBars} ariaLabel="Líquido para você em cada semana." />
      </Card>
      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Mês a mês" hint="líquido para você" />
        <DeltaBars
          data={monthBars}
          goal={showGoal ? mesa.goalMonth : undefined}
          goalLabel="Meta do mês"
          ariaLabel="Líquido para você em cada mês."
        />
      </Card>

      <p className="label col-span-12">
        Os indicadores de desempenho (curva, dias, acerto, queda, ativo, setup, dia da semana e horário) usam o resultado, que é o bruto
        menos as taxas, sem tirar a parte da mesa. Assim eles medem o método, e não o contrato da mesa. As barras de semana e de mês mostram
        o líquido para você: o resultado menos a parte da mesa e os custos. O acerto por ativo e por setup só conta as operações lançadas
        uma a uma.
      </p>
    </div>
  );
}
