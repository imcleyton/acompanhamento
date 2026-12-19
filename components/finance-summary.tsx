"use client";

import { Card, CardTitle, Kpi, Progress } from "./ui";
import { CashItem } from "./finance-accounts";
import { cashSummary, outlook, upcoming, type CashRow, type Dre, type Parcela } from "@/lib/finance";
import { AdjustCard } from "./finance-adjust";
import { addDays, formatMonthYear, formatShort, monthName, monthShort, type ISODate } from "@/lib/dates";
import { brl, brlc, pct } from "@/lib/format";

/** Aba Resumo: o que entra, o que sai, o que vence logo e quanto já está comprometido nos próximos meses. */
export function SummaryTab({
  rows,
  monthRows,
  parcelas,
  dre,
  month,
  today,
  reserve,
  onToggle,
  onEdit,
}: {
  rows: CashRow[];
  monthRows: CashRow[];
  parcelas: Parcela[];
  dre: Dre;
  month: string;
  today: ISODate;
  reserve: { current: number; target: number };
  onToggle: (row: CashRow) => void;
  onEdit?: (row: CashRow) => void;
}) {
  const s = cashSummary(monthRows, today);
  const soon = upcoming(rows, today, 7);
  const months = outlook(rows, month, 6);
  const top = Math.max(1, ...months.map((m) => m.cents));
  const margin = dre.receitas.total > 0 ? (dre.resultado / dre.receitas.total) * 100 : null;
  const aporte = dre.fora.lines.find((l) => l.category === "aporte-reserva")?.cents ?? 0;
  const reservePct = (reserve.current / reserve.target) * 100;

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Entra no mês" value={brl(s.entra / 100)} note={`${brl(s.jaRecebido / 100)} já recebido`} />
        <Kpi label="Sai no mês" value={brl(s.sai / 100)} note={`${brl(s.jaPago / 100)} já pago`} />
        <Kpi
          label="Resultado do mês"
          value={brl(dre.resultado / 100)}
          note={margin === null ? "Sem receitas lançadas" : `${pct(margin)} das receitas sobra`}
        />
        <Kpi
          label="Falta pagar"
          value={brl(s.faltaPagar / 100)}
          note={`${s.abertas} em aberto${s.atrasadas ? `, ${s.atrasadas} ${s.atrasadas === 1 ? "atrasada" : "atrasadas"}` : ""}`}
        />
      </div>

      <Card className="col-span-12 !p-0 lg:col-span-7">
        <div className="px-5 pt-5 sm:px-6 sm:pt-6">
          <CardTitle title="Próximos vencimentos" hint={`até ${formatShort(addDays(today, 7))}, com o que está atrasado`} />
        </div>
        {soon.length === 0 ? (
          <p className="px-5 pb-5 text-body sm:px-6 sm:pb-6">Nenhuma conta em aberto vence nos próximos 7 dias.</p>
        ) : (
          <ul aria-label="Próximos vencimentos" className="pb-2">
            {soon.map((r) => (
              <CashItem key={r.key} row={r} today={today} onToggle={onToggle} onEdit={onEdit} />
            ))}
          </ul>
        )}
      </Card>

      <div className="col-span-12 grid gap-4 self-start lg:col-span-5">
        <Card>
          <CardTitle title="Reserva de emergência" hint={`meta de ${brl(reserve.target)}`} />
          <p className="num">{brl(reserve.current)}</p>
          <p className="mt-1 text-body">{pct(reservePct)} da meta</p>
          <div className="mt-4">
            <Progress value={reservePct} label="Reserva em relação à meta" />
          </div>
          <p className="mt-4 text-sm text-body">
            Aportes em {monthName(`${month}-01`)}: <span className="text-ink">{brlc(aporte)}</span>. Aporte não é despesa: sai do caixa e
            entra no patrimônio.
          </p>
        </Card>
        <AdjustCard parcelas={parcelas} month={month} />
      </div>

      <Card className="col-span-12">
        <CardTitle title="Saídas já previstas" hint="fixas, parcelas e financiamentos lançados" />
        <ul className="space-y-3">
          {months.map((m) => (
            <li
              key={m.month}
              className="grid grid-cols-[64px_minmax(0,1fr)_96px] items-center gap-3 sm:grid-cols-[72px_minmax(0,1fr)_112px]"
            >
              <span className={`label whitespace-nowrap ${m.month === month ? "!text-ink" : ""}`} title={formatMonthYear(`${m.month}-01`)}>
                {monthShort(`${m.month}-01`)} {m.month.slice(2, 4)}
              </span>
              <div className="bar" aria-hidden>
                <span style={{ width: `${(m.cents / top) * 100}%`, opacity: m.month === month ? 1 : 0.55 }} />
              </div>
              <span className={`text-right tabular-nums ${m.month === month ? "text-ink" : "text-body"}`}>{brl(m.cents / 100)}</span>
            </li>
          ))}
        </ul>
        <p className="label mt-4">Só o que já está lançado: compras novas no cartão e contas variáveis ainda vão somar.</p>
      </Card>
    </div>
  );
}
