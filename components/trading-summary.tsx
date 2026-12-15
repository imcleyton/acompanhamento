"use client";

import { Plus, Settings2, X } from "lucide-react";
import { Card, CardTitle, Progress } from "./ui";
import { Choice } from "./choice";
import { TradingCurve } from "./trading-curve";
import { TradingCalendar } from "./trading-calendar";
import { Line, Money, SignedKpi, useMoney } from "./trading-bits";
import { addDays, endOfMonth, formatShort, monthName, weekday, type ISODate } from "@/lib/dates";
import { brlc, brlcm, money, pct, rate, usdc } from "@/lib/format";
import {
  curveOf,
  custosIn,
  lancsIn,
  liquidoBrl,
  mercadoOf,
  moedaOf,
  periods,
  rangeOf,
  rateOf,
  sacadoOf,
  saqueBrl,
  taxOf,
  totalsOf,
  type Custo,
  type MercadoFilter,
  type MesaSettings,
  type Period,
  type Saque,
  type Scope,
} from "@/lib/trading";

type Props = {
  /** O recorte do mercado escolhido, na moeda da visão. */
  scope: Scope;
  /** O recorte Todos, em dólar: a meta do mês vale para os dois mercados juntos. */
  all: Scope;
  filter: MercadoFilter;
  mesa: MesaSettings;
  rates: Record<string, number>;
  defaultRate: number;
  taxRef: number;
  today: ISODate;
  period: Period;
  setPeriod: (p: Period) => void;
  calMonth: string;
  setCalMonth: (m: string) => void;
  onPickDay: (d: ISODate) => void;
  onSaque: () => void;
  onCusto: () => void;
  onMesa: () => void;
  onRemoveSaque: (s: Saque) => void;
  onRemoveCusto: (c: Custo) => void;
};

/** Dias úteis (segunda a sexta) entre amanhã e o fim do mês. */
function weekdaysLeft(today: ISODate): number {
  let n = 0;
  for (let d = addDays(today, 1); d <= endOfMonth(today); d = addDays(d, 1)) if (weekday(d) !== 0 && weekday(d) !== 6) n++;
  return n;
}

const periodName: Record<Period, string> = {
  hoje: "hoje",
  semana: "esta semana",
  mes: "este mês",
  ano: "este ano",
  tudo: "desde o começo",
};

/** Resumo: o resultado do período, o que fica para você depois da mesa, a meta do mês, o calendário e os saques. */
export function SummaryTab(p: Props) {
  const m = useMoney();
  const { scope } = p;
  const range = rangeOf(p.period, p.today);
  const ls = lancsIn(scope.lancs, range);
  const cs = custosIn(scope.custos, range);
  const t = totalsOf(ls, cs);
  const curve = curveOf(ls);
  // Em reais: o Internacional ao dólar de cada mês e o Brasil como foi lançado, então a conta parte dos itens sem converter.
  const brlNet = liquidoBrl(lancsIn(scope.rawLancs, range), custosIn(scope.rawCustos, range), p.rates, p.defaultRate);
  const tax = taxOf(brlNet, p.taxRef);
  const inReais = m.cur === "USD";

  // A meta do mês olha sempre o mês de hoje e os dois mercados juntos, em dólar, seja qual for o período e o mercado escolhidos.
  const monthRange = rangeOf("mes", p.today);
  const mt = totalsOf(lancsIn(p.all.lancs, monthRange), custosIn(p.all.custos, monthRange));
  const goalPct = p.mesa.goalMonth > 0 ? (mt.liquido / p.mesa.goalMonth) * 100 : 0;
  const left = p.mesa.goalMonth - mt.liquido;
  const days = weekdaysLeft(p.today);

  // O que ainda falta chegar: tudo o que já é seu menos o que você já sacou, no mercado escolhido.
  const all = totalsOf(lancsIn(scope.lancs, rangeOf("tudo", p.today)), scope.custos);
  const sacado = sacadoOf(scope.saques);
  const falta = all.liquido - sacado;

  const dayGoalNote =
    t.mediaDia === null
      ? "Sem dias operados"
      : p.filter !== "todos"
        ? "A meta por dia vale para o total, na visão Todos"
        : p.mesa.goalDay > 0
          ? `${t.mediaDia >= p.mesa.goalDay ? "Acima" : "Abaixo"} da meta de ${usdc(p.mesa.goalDay)} por dia`
          : "Sem meta por dia";

  const sign = (v: number) => (v > 0 ? `−${m.c(v)}` : m.c(0));

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 max-w-full overflow-x-auto">
        <Choice label="Período" value={p.period} onChange={p.setPeriod} options={periods} />
      </div>

      <div className="col-span-12 grid grid-cols-1 gap-4 min-[380px]:grid-cols-2 lg:grid-cols-4">
        <SignedKpi label="Resultado" cents={t.resultado} note={`Bruto menos taxas, ${periodName[p.period]}`} />
        <SignedKpi
          label="Líquido para você"
          cents={t.liquido}
          note={
            t.dias === 0 && t.custos === 0
              ? "Nada lançado no período"
              : inReais
                ? `Cerca de ${brlcm(brlNet)}`
                : "Depois da parte da mesa e dos custos"
          }
        />
        <div className="card flex flex-col gap-1 !p-5">
          <span className="label">Dias operados</span>
          <span className="num-fit">{t.dias}</span>
          <span className="text-sm leading-5 text-body">
            {t.dias > 0
              ? `${t.diasPositivos} no positivo (${pct((t.diasPositivos / t.dias) * 100)}), ${t.diasNegativos} no negativo`
              : "Nenhum dia no período"}
          </span>
        </div>
        <SignedKpi label="Média por dia operado" cents={t.mediaDia === null ? 0 : Math.round(t.mediaDia)} note={dayGoalNote} />
      </div>

      <Card className="col-span-12 lg:col-span-8">
        <CardTitle title="Resultado acumulado" hint="dia a dia, bruto menos taxas" />
        <TradingCurve data={curve} />
      </Card>

      <Card className="col-span-12 self-start lg:col-span-4">
        <CardTitle title={`Meta de ${monthName(p.today.slice(0, 7))}`} hint="líquido, os dois mercados, em dólar" />
        {p.mesa.goalMonth > 0 ? (
          <div className="grid gap-3">
            <div>
              <p className="num-fit" data-goal-value>
                {usdc(mt.liquido)}
              </p>
              <p className="label">de {usdc(p.mesa.goalMonth)}</p>
            </div>
            <Progress value={goalPct} label={`Meta do mês: ${pct(goalPct)}`} />
            <p className="text-body" data-goal-note>
              {left <= 0
                ? `Meta batida, com ${usdc(-left)} a mais.`
                : days > 0
                  ? `Faltam ${usdc(left)}. São ${usdc(Math.ceil(left / days))} por dia útil nos ${days} dias que restam.`
                  : `Faltaram ${usdc(left)}.`}
            </p>
          </div>
        ) : (
          <p className="text-body">Sem meta do mês. Defina em Dados da mesa.</p>
        )}
      </Card>

      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Resultado e mesa" hint={periodName[p.period]} />
        <dl data-account>
          <Line label="Resultado bruto">{m.c(t.bruto)}</Line>
          <Line label="Taxas e descontos">{sign(t.taxas)}</Line>
          <Line label="Resultado" strong>
            <Money cents={t.resultado} />
          </Line>
          <Line label="Parte da mesa">{sign(t.mesa)}</Line>
          <Line label="Custos da mesa">{sign(t.custos)}</Line>
          <Line label="Líquido para você" strong>
            <Money cents={t.liquido} />
          </Line>
          {inReais && (
            <Line label="Em reais" hint="O Internacional ao dólar de cada mês; o Brasil já é em reais">
              {brlcm(brlNet)}
            </Line>
          )}
          <Line label="Imposto de referência" hint={`${pct(p.taxRef * 100)} sobre o líquido em reais, só uma estimativa`}>
            {tax > 0 ? `−${brlc(tax)}` : brlc(0)}
          </Line>
          <Line label="Líquido depois do imposto" strong>
            {brlcm(brlNet - tax)}
          </Line>
        </dl>
        {!inReais && <p className="label mt-3">Nesta visão tudo está em reais, como foi lançado.</p>}
      </Card>

      <Card className="col-span-12 self-start lg:col-span-6">
        <CardTitle title="Calendário" hint="resultado de cada dia" />
        <TradingCalendar
          lancs={scope.lancs}
          month={p.calMonth}
          maxMonth={p.today.slice(0, 7)}
          onMonth={p.setCalMonth}
          onPick={p.onPickDay}
        />
      </Card>

      <Card className="col-span-12">
        <CardTitle title="Saques e custos" hint="só entra no patrimônio o que você saca" />
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className="capsule capsule-action" onClick={p.onSaque}>
            <Plus size={16} aria-hidden />
            Registrar saque
          </button>
          <button type="button" className="capsule" onClick={p.onCusto}>
            <Plus size={16} aria-hidden />
            Registrar custo
          </button>
          <button type="button" className="capsule" onClick={p.onMesa}>
            <Settings2 size={16} aria-hidden />
            Dados da mesa
          </button>
        </div>

        <dl data-saques className="mb-5 grid gap-x-8 gap-y-3 lg:grid-cols-3">
          <div>
            <dt className="label">Líquido acumulado</dt>
            <dd className="num-fit">{m.c(all.liquido)}</dd>
          </div>
          <div>
            <dt className="label">Já sacado</dt>
            <dd className="num-fit">{m.c(sacado)}</dd>
          </div>
          <div>
            <dt className="label">Falta sacar</dt>
            <dd className={`num-fit ${falta < 0 ? "text-danger" : ""}`}>{m.c(falta)}</dd>
          </div>
        </dl>

        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-[16px] font-medium text-ink">Saques</h3>
            {scope.rawSaques.length === 0 ? (
              <p className="text-body">Nenhum saque registrado ainda.</p>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-edge">
                {[...scope.rawSaques]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((s) => {
                    const cur = moedaOf(s);
                    const shown = money(cur, s.valor);
                    return (
                      <li
                        key={s.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-t border-edge px-4 py-3 first:border-t-0"
                        data-saque={s.id}
                      >
                        <div className="min-w-0">
                          <p className="text-ink">
                            {shown}
                            {mercadoOf(s) === "brasil" && <span className="chip ml-2">Brasil</span>}
                          </p>
                          <p className="label mt-0.5">
                            {formatShort(s.date)}
                            {cur === "USD" ? ` · dólar a R$ ${rate(s.usdBrl ?? 0)} · ${brlc(saqueBrl(s))}` : " · em reais"}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="rounded-md p-1 text-muted hover:text-danger"
                          aria-label={`Remover o saque de ${shown} em ${formatShort(s.date)}`}
                          onClick={() => p.onRemoveSaque(s)}
                        >
                          <X size={18} aria-hidden />
                        </button>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-[16px] font-medium text-ink">Custos da mesa</h3>
            {scope.rawCustos.length === 0 ? (
              <p className="text-body">Nenhum custo registrado ainda.</p>
            ) : (
              <ul className="overflow-hidden rounded-2xl border border-edge">
                {[...scope.rawCustos]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((c) => {
                    const cur = moedaOf(c);
                    const mo = c.date.slice(0, 7);
                    return (
                      <li
                        key={c.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-t border-edge px-4 py-3 first:border-t-0"
                        data-custo={c.id}
                      >
                        <div className="min-w-0">
                          <p className="text-ink">
                            {c.label}
                            {mercadoOf(c) === "brasil" && <span className="chip ml-2">Brasil</span>}
                          </p>
                          <p className="label mt-0.5">
                            {formatShort(c.date)} · {money(cur, c.cents)}
                            {cur === "USD" &&
                              ` · em reais, ao dólar de ${monthName(mo)}: ${brlc(Math.round(c.cents * rateOf(p.rates, mo, p.defaultRate)))}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="rounded-md p-1 text-muted hover:text-danger"
                          aria-label={`Remover o custo ${c.label} de ${formatShort(c.date)}`}
                          onClick={() => p.onRemoveCusto(c)}
                        >
                          <X size={18} aria-hidden />
                        </button>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </div>
        <p className="label mt-4">
          O saque é o que chegou até você, já depois da parte da mesa, se houver. Para a conta própria na corretora, registre o que você
          retirar. O Painel e o Patrimônio só contarão esse valor quando os dados forem ligados ao banco de dados.
        </p>
      </Card>
    </div>
  );
}
