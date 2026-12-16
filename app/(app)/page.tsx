import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardTitle, PillarTag, Progress, Ring, StatusChip } from "@/components/ui";
import { IncomeChart, type IncomeBar } from "@/components/income-chart";
import { TodayList } from "@/components/today-list";
import {
  getBens,
  getClosings,
  getFinance,
  getInitiatives,
  getProfile,
  getInvestimentos,
  getPriorities,
  getReserve,
  getSettings,
  getToday,
  getTrading,
  getWeek,
  hoursByPillar,
} from "@/lib/data";
import { formatShort, dayShort, monthName } from "@/lib/dates";
import { initiativePct, initiativeStatus, ownInQuarter, quarterProgress } from "@/lib/initiatives";
import { attentionOf, houseOf, incomeSeries, movingAverage, nextCheckIn, recentAverage, sacadoNoMes, type AlertTone } from "@/lib/painel";
import { brl, moneyWholeSigned, pct, usdc } from "@/lib/format";
import { fmtH, pillars } from "@/lib/tasks";
import { monthOf } from "@/lib/finance";
import { NameOf } from "@/components/avatar";
import { getViewers } from "@/lib/viewer";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const MONTHS_IN_YEAR = 12;

const toneIcon: Record<AlertTone, typeof Info> = { danger: OctagonAlert, warning: AlertTriangle, info: Info };
const toneText: Record<AlertTone, string> = { danger: "text-danger", warning: "text-warning", info: "text-body" };
const toneLabel: Record<AlertTone, string> = { danger: "Urgente", warning: "Atenção", info: "Para lembrar" };

export default async function Painel() {
  const { viewer } = await getViewers();
  const profile = { ...(await getProfile()), name: viewer };
  const [settings, closings, initiatives, priorities, week, reserve, todayIso, finance, bens, invest] = await Promise.all([
    getSettings(),
    getClosings(viewer),
    getInitiatives(viewer),
    getPriorities(viewer),
    getWeek(viewer),
    getReserve(),
    getToday(),
    getFinance(),
    getBens(),
    getInvestimentos(),
  ]);

  // O faturamento é de cada pessoa, e o trading é só do Cleyton: o Painel da Camila ainda não tem esse bloco.
  const hasIncome = profile.name === "Cleyton";
  const trading = hasIncome ? await getTrading() : null;
  const series = trading
    ? incomeSeries({
        lancs: trading.lancs,
        custos: trading.custos,
        rates: trading.rates,
        defaultRate: trading.defaultRate,
        salary: settings.salary,
        closings,
        today: todayIso,
      })
    : [];
  const avgs = movingAverage(series, 3);
  const recent = recentAverage(series, 3);
  const current = series[series.length - 1];
  const goal = settings.target;
  const sacado = trading ? sacadoNoMes(trading.saques, monthOf(todayIso)) : 0;
  const year = todayIso.slice(0, 4);

  const house = houseOf({ finance, bens, ativos: invest.ativos, movimentos: invest.movimentos, goal: invest.goal, today: todayIso });
  const alerts = attentionOf({
    finance,
    initiatives,
    income: series,
    ativos: invest.ativos,
    movimentos: invest.movimentos,
    goal: invest.goal,
    today: todayIso,
  });

  const trimestre = quarterProgress(initiatives, profile.name, todayIso);
  const doTrimestre = ownInQuarter(initiatives, profile.name, todayIso);
  const today = week.days[week.todayIndex];
  const hours = hoursByPillar(week.days);
  const planned = pillars.reduce((s, p) => s + hours[p].planned, 0);
  const done = pillars.reduce((s, p) => s + hours[p].done, 0);
  const checkIn = nextCheckIn(todayIso);

  const bars: IncomeBar[] = Array.from({ length: MONTHS_IN_YEAR }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const m = series.find((s) => s.month === key);
    const closing = closings.find((c) => c.month === key);
    return {
      key,
      label: cap(monthName(key).slice(0, 3)),
      title: `${cap(monthName(key))} de ${year}`,
      total: m?.total,
      salary: m?.salary,
      trading: m?.trading,
      state: m?.state,
      closedOn: closing?.closedOn,
      avg: m ? avgs[series.indexOf(m)] : undefined,
    };
  });

  const incomePct = current ? (current.total / goal) * 100 : 0;
  const lead = current?.tradingUsd ?? 0;

  return (
    <>
      <PageHeader
        screen="painel"
        title={
          <>
            Olá, <NameOf person={profile.name} />
          </>
        }
        subtitle={profile.monthLabel}
      />

      <div className="grid grid-cols-12 gap-4">
        {/* Metas da casa: legenda e atalho para a tela de cada número */}
        <div className="order-1 col-span-12 grid grid-cols-2 gap-4 lg:grid-cols-4" data-house>
          <Link href="/patrimonio" className="card card-link !p-4 sm:!p-5" data-house-card="patrimonio">
            <span className="label">Patrimônio líquido</span>
            <span className="num-house">{brl(house.patrimonio / 100)}</span>
            <span className="text-sm leading-5 text-body">{moneyWholeSigned("BRL", house.patrimonioMes)} no mês</span>
          </Link>
          <Link href="/investimentos" className="card card-link !p-4 sm:!p-5" data-house-card="reserva">
            <span className="label">Reserva da casa</span>
            <span className="num-house">{brl(reserve.current)}</span>
            <span className="text-sm leading-5 text-body">
              {pct((reserve.current / reserve.target) * 100)} de {brl(reserve.target)}
            </span>
          </Link>
          <Link href="/financas" className="card card-link !p-4 sm:!p-5" data-house-card="resultado">
            <span className="label">Resultado do mês</span>
            <span className="num-house">{brl(house.resultado / 100)}</span>
            <span className="text-sm leading-5 text-body">
              {house.margem === null ? "Sem receitas lançadas" : `${pct(house.margem)} das receitas`}
            </span>
          </Link>
          <Link href="/investimentos" className="card card-link !p-4 sm:!p-5" data-house-card="aporte">
            <span className="label">Aporte do mês</span>
            <span className="num-house">{brl(house.aporte / 100)}</span>
            <span className="text-sm leading-5 text-body">Meta de {brl(house.aporteMeta / 100)}</span>
          </Link>
        </div>

        {/* Esquerda no computador: o rumo e as iniciativas */}
        <div className="contents lg:order-2 lg:col-span-8 lg:flex lg:flex-col lg:gap-4">
          {current ? (
            <section className="panel order-2 col-span-12 flex flex-col justify-between gap-6 lg:order-none" data-hero>
              <div>
                <p className="label">Faturamento de {monthName(current.month)}, em andamento</p>
                <p
                  className="num title-grad mt-2 !text-[40px] !leading-[44px] min-[380px]:!text-[56px] min-[380px]:!leading-[60px]"
                  data-hero-total
                >
                  {brl(current.total)}
                </p>
                <p className="mt-2 text-body">
                  de {brl(goal)} por mês em dezembro de {year}, {pct(incomePct)} da meta
                </p>
              </div>
              <div>
                <Progress value={incomePct} label="Faturamento do mês em relação à meta" />
                <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="label">Salário bruto</dt>
                    <dd className="text-ink" data-hero-salary>
                      {brl(current.salary)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label">Trading líquido</dt>
                    <dd className="text-ink" data-hero-trading>
                      {brl(current.trading)}
                    </dd>
                    <dd className="text-muted">{usdc(lead)} na visão Todos</dd>
                  </div>
                  <div>
                    <dt className="label">Já sacado da mesa</dt>
                    <dd className="text-ink" data-hero-sacado>
                      {brl(Math.round(sacado / 100))}
                    </dd>
                    <dd className="text-muted">Só o saque entra no patrimônio</dd>
                  </div>
                </dl>
                <p className="label mt-4" data-hero-avg>
                  {recent
                    ? `Média dos ${recent.months === 1 ? "último mês fechado" : `últimos ${recent.months} meses fechados`}: ${brl(recent.value)}`
                    : "Nenhum mês fechado ainda"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/trading" className="capsule capsule-action">
                  Abrir trading
                </Link>
                <Link href="/revisoes" className="capsule">
                  Revisões
                </Link>
              </div>
            </section>
          ) : (
            <section className="panel order-2 col-span-12 lg:order-none" data-hero-empty>
              <p className="label">Faturamento do mês</p>
              <p className="mt-2 text-ink">
                A meta de renda mensal de <NameOf person={profile.name} /> ainda não foi definida.
              </p>
              <p className="mt-1 text-body">Quando houver uma, o faturamento mês a mês aparece aqui, como no Painel do Cleyton.</p>
              <div className="mt-4">
                <Link href="/configuracoes" className="capsule capsule-action">
                  Abrir configurações
                </Link>
              </div>
            </section>
          )}

          {current && (
            <Card className="order-5 col-span-12 lg:order-none" data-chart-card>
              <CardTitle title="Faturamento mês a mês" hint={`salário bruto mais trading líquido, ${year}`} />
              <IncomeChart data={bars} goal={goal} avgWindow={3} />
            </Card>
          )}

          <Card className="order-7 col-span-12 lg:order-none">
            <CardTitle
              title="Iniciativas do trimestre"
              hint={
                <Link href="/objetivos" className="text-accent hover:underline">
                  Ver todas
                </Link>
              }
            />
            {doTrimestre.length === 0 ? (
              <p className="text-body" data-empty-quarter>
                Nenhuma iniciativa com épico no {profile.quarterLabel.replace("trimestre", "tri")}.{" "}
                <Link href="/objetivos" className="text-accent hover:underline">
                  Criar uma iniciativa
                </Link>
              </p>
            ) : (
              <div className="mb-5 flex items-center gap-4">
                <Ring value={trimestre} size={96} caption="do trimestre" />
                <p className="text-sm text-body">
                  dos épicos com prazo no {profile.quarterLabel.replace("trimestre", "tri")}, pela prioridade de cada iniciativa. O
                  progresso de cada uma conta todos os épicos, mesmo os de prazo mais distante.
                </p>
              </div>
            )}
            <ul className="space-y-5">
              {doTrimestre.map((i) => (
                <li key={i.id}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <PillarTag pillar={i.pillar} />
                    <StatusChip status={initiativeStatus(i, todayIso)} />
                  </div>
                  <div className="mb-2 flex items-baseline justify-between gap-4">
                    <span className="text-ink">{i.title}</span>
                    <span className="tabular-nums text-body">{pct(initiativePct(i))}</span>
                  </div>
                  <Progress value={initiativePct(i)} label={i.title} />
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Direita no computador: o que fazer agora e o que pede atenção */}
        <div className="contents lg:order-3 lg:col-span-4 lg:flex lg:flex-col lg:gap-4">
          <Card className="order-3 col-span-12 lg:order-none" data-attention-card>
            <CardTitle
              title="Atenção"
              hint={alerts.length > 0 ? `${alerts.length} ${alerts.length === 1 ? "item" : "itens"}` : undefined}
            />
            {alerts.length === 0 ? (
              <p className="flex items-center gap-2 text-body" data-attention-empty>
                <CheckCircle2 aria-hidden size={18} className="text-success" />
                Nada pedindo atenção agora
              </p>
            ) : (
              <ul className="divide-y divide-edge">
                {alerts.map((a) => {
                  const Icon = toneIcon[a.tone];
                  return (
                    <li key={a.id} data-alert={a.id} data-tone={a.tone} className="py-3 first:pt-0 last:pb-0">
                      <Link href={a.href} className="flex items-start gap-3 hover:underline">
                        <Icon aria-hidden size={18} className={`mt-0.5 shrink-0 ${toneText[a.tone]}`} />
                        <span className="min-w-0">
                          <span className="sr-only">{toneLabel[a.tone]}: </span>
                          <span className="block text-ink">{a.title}</span>
                          {a.detail && <span className="block text-sm text-body">{a.detail}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="order-4 col-span-12 lg:order-none" data-today-card>
            <CardTitle
              title="Hoje"
              hint={
                <Link href="/agenda" className="text-accent hover:underline">
                  Abrir agenda
                </Link>
              }
            />
            <p className="label -mt-2 mb-2">{week.todayLabel}</p>
            <TodayList items={today.activities} />
          </Card>

          <Card className="order-6 col-span-12 lg:order-none" data-week-card>
            <CardTitle title="Esta semana" hint={week.label} />
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-ink" data-week-hours>
                {fmtH(done)} de {fmtH(planned)} h
              </span>
              <span className="label">{pct(planned > 0 ? (done / planned) * 100 : 0)}</span>
            </div>
            <Progress value={planned > 0 ? (done / planned) * 100 : 0} label="Horas da semana" />
            <ul className="mt-3 space-y-1 text-sm">
              {pillars.map((p) => (
                <li key={p} className="flex items-center justify-between gap-3">
                  <PillarTag pillar={p} />
                  <span className="tabular-nums text-body">
                    {fmtH(hours[p].done)} de {fmtH(hours[p].planned)} h
                  </span>
                </li>
              ))}
            </ul>
            <p className="label mb-2 mt-5">Prioridades</p>
            {priorities.length === 0 ? (
              <p className="text-sm text-body">Nenhuma ainda. Elas saem da revisão semanal.</p>
            ) : (
              <ol className="list-decimal space-y-2 pl-5 text-ink marker:text-muted">
                {priorities.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
            )}
            <p className="mt-5 text-sm text-body" data-checkin>
              Próxima revisão:{" "}
              <Link href="/revisoes" className="text-accent hover:underline">
                check-in semanal em {dayShort(checkIn).toLowerCase()}, {formatShort(checkIn)}
              </Link>
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
