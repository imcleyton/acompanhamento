"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Car, House, Package, Pencil, Plus } from "lucide-react";
import { useScreenAccess } from "./access-provider";
import { PageHeader } from "./page-header";
import { useRefreshOnReturn, useSaveQueue } from "./use-save-queue";
import { Card, CardTitle, Kpi, Progress } from "./ui";
import { WealthChart } from "./wealth-chart";
import { BemDialog } from "./wealth-dialogs";
import { buildParcelas, financingState, monthOf, shiftMonth, type FinanceData } from "@/lib/finance";
import { buildMovimentos, type Ativo, type Movimento } from "@/lib/invest";
import { removeBem as removeBemAction, restoreBem as restoreBemAction, saveBem as saveBemAction } from "@/app/actions/wealth";
import { formatMonthYear, monthName, type ISODate } from "@/lib/dates";
import { brl, brlc, pct } from "@/lib/format";
import {
  bemCosts,
  bemDebt,
  bemTypeLabel,
  bemValueAt,
  changeThisMonth,
  rateLabel,
  wealthAt,
  wealthSeries,
  type Bem,
  type Carteira,
} from "@/lib/wealth";

const signed = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${brlc(Math.abs(c))}`;
const signedPct = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1).replace(".", ",")}%`;

const bemIcon = (t: Bem["type"]) => (t === "imovel" ? House : t === "veiculo" ? Car : Package);

type Dlg = null | "new" | { edit: string };
type Notice = { text: string; undo?: () => void } | null;

/** Tela Patrimônio: o que a casa tem, o que deve, como isso evolui e quanto custa manter cada bem. */
export function WealthView({
  finance,
  bens: initialBens,
  ativos,
  movimentos,
  reserveTarget,
  today,
  remote = false,
}: {
  finance: FinanceData;
  bens: Bem[];
  ativos: Ativo[];
  /** Só os lançados na tela Investimentos: os que vêm de aportes de Finanças são somados aqui. */
  movimentos: Movimento[];
  /** Meta da reserva, em reais. */
  reserveTarget: number;
  today: ISODate;
  /** Com o banco ligado, o que se muda aqui é gravado no servidor (a mudança aparece na hora e é desfeita se não gravar). */
  remote?: boolean;
}) {
  const { guard } = useScreenAccess();
  const [bens, setBens] = useState(initialBens);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [notice, setNotice] = useState<Notice>(null);

  // Com banco, cada mudança aparece na hora e é gravada em seguida, na ordem; se falhar, é desfeita e a tela avisa.
  const { persist, idle, busy, previewBlocks } = useSaveQueue();
  // A página que o servidor manda de novo (ao voltar ao app depois de um tempo) vale mais que o estado daqui, se nada estiver sendo gravado.
  const seen = useRef(initialBens);
  useEffect(() => {
    if (!remote || seen.current === initialBens) return;
    if (!idle()) return;
    seen.current = initialBens;
    setBens(initialBens);
  }, [remote, initialBens, idle]);
  useRefreshOnReturn(remote, busy);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  const parcelas = useMemo(() => buildParcelas(finance), [finance]);
  const fin = finance.financiamentos;
  const carteira = useMemo<Carteira>(
    () => ({ ativos, movimentos: buildMovimentos(parcelas, ativos, movimentos) }),
    [parcelas, ativos, movimentos],
  );
  const now = useMemo(() => wealthAt(parcelas, fin, bens, carteira, today, today), [parcelas, fin, bens, carteira, today]);
  const series = useMemo(
    () => wealthSeries(parcelas, fin, bens, carteira, `${today.slice(0, 4)}-01`, 12, today),
    [parcelas, fin, bens, carteira, today],
  );
  const change = useMemo(() => changeThisMonth(parcelas, fin, bens, carteira, today), [parcelas, fin, bens, carteira, today]);

  const month = monthOf(today);
  const reservePct = (now.reserva / 100 / reserveTarget) * 100;
  const editing = typeof dlg === "object" && dlg ? bens.find((b) => b.id === dlg.edit) : undefined;
  const states = fin.map((f) => ({ f, s: financingState(f) }));

  function save(b: Bem) {
    // Na prévia "Ver como" nada é gravado (sem banco, a prévia segue podendo experimentar, como antes).
    if (remote && previewBlocks()) return;
    const before = bens.find((x) => x.id === b.id);
    setBens((list) => (before ? list.map((x) => (x.id === b.id ? b : x)) : [...list, b]));
    const text = before ? `${b.name} atualizado.` : `${b.name} adicionado.`;
    const note: Notice = { text };
    setNotice(note);
    if (remote)
      persist(
        () => saveBemAction(b),
        () => {
          setBens((list) => (before ? list.map((x) => (x.id === b.id ? before : x)) : list.filter((x) => x.id !== b.id)));
          // O aviso de "adicionado" deixa de valer; o motivo aparece no aviso de erro.
          setNotice((n) => (n === note ? null : n));
        },
      );
  }

  /**
   * Exclui o bem. Em Finanças, o que estava ligado a ele (lançamentos e financiamentos) continua e só perde a ligação; o Desfazer
   * traz o bem de volta e religa o que estava ligado.
   */
  function remove(gone: Bem) {
    if (remote && previewBlocks()) return;
    const titulos = finance.titulos.filter((t) => t.asset === gone.id).map((t) => t.id);
    const financiamentos = finance.financiamentos.filter((f) => f.asset === gone.id).map((f) => f.id);
    const drop = () => setBens((list) => list.filter((x) => x.id !== gone.id));
    const back = () => setBens((list) => (list.some((x) => x.id === gone.id) ? list : [...list, gone]));
    drop();
    const note: Notice = {
      text: `${gone.name} excluído.`,
      undo: () => {
        back();
        if (remote)
          persist(
            () => restoreBemAction({ bem: gone, titulos, financiamentos }),
            () => drop(),
          );
      },
    };
    setNotice(note);
    if (remote)
      persist(
        () => removeBemAction(gone.id),
        () => {
          back();
          setNotice((n) => (n === note ? null : n));
        },
      );
  }

  const assetRows = [
    {
      key: "reserva",
      label: "Reserva de emergência",
      note: `${pct(reservePct)} da meta, em ativos de propósito Reserva`,
      cents: now.reserva,
    },
    ...bens.map((b) => ({ key: b.id, label: b.name, note: bemTypeLabel(b.type), cents: bemValueAt(b, month) })),
    { key: "invest", label: "Investimentos", note: "Valor de mercado dos ativos de curto e longo prazo", cents: now.investimentos },
  ];
  const topAsset = Math.max(1, ...assetRows.map((r) => r.cents));

  return (
    <>
      <PageHeader screen="patrimonio" title="Patrimônio" subtitle="O que a casa tem, o que deve e como isso evolui">
        <button type="button" className="capsule capsule-action" onClick={guard(() => setDlg("new"))}>
          <Plus size={16} aria-hidden />
          Novo bem
        </button>
      </PageHeader>

      <p role="status" className={notice ? "label mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body" : "sr-only"}>
        {notice?.text}
        {notice?.undo && (
          <button
            type="button"
            className="rounded-md text-accent hover:underline"
            onClick={() => {
              notice.undo?.();
              setNotice({ text: "Desfeito." });
            }}
          >
            Desfazer
          </button>
        )}
      </p>

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            label="Patrimônio líquido"
            value={brl(now.liquido / 100)}
            note={`${change.total >= 0 ? "+" : "−"}${brl(Math.abs(change.total) / 100)} em ${monthName(month)}`}
          />
          <Kpi label="O que a casa tem" value={brl(now.ativos / 100)} note="Reserva, bens e investimentos" />
          <Kpi
            label="O que a casa deve"
            value={brl(now.dividas / 100)}
            note={now.ativos > 0 ? `${pct((now.dividas / now.ativos) * 100)} do que a casa tem` : undefined}
          />
          <Kpi label="Reserva de emergência" value={brl(now.reserva / 100)} note={`${pct(reservePct)} de ${brl(reserveTarget)}`} />
        </div>

        <Card className="col-span-12 lg:col-span-8">
          <CardTitle title="Evolução do patrimônio" hint="em reais, no fim de cada mês" />
          <WealthChart data={series} />
        </Card>

        <Card className="col-span-12 self-start lg:col-span-4">
          <CardTitle title="O que mudou" hint={`em ${monthName(month)}`} />
          <dl className="space-y-3">
            <Change label="Reserva (aportes e rendimento)" cents={change.reserva} />
            <Change label="Dívida amortizada" cents={change.dividas} />
            <Change label={change.bens >= 0 ? "Valorização dos bens" : "Depreciação dos bens"} cents={change.bens} />
            {change.investimentos !== 0 && <Change label="Investimentos (aportes e oscilação)" cents={change.investimentos} />}
            <div className="flex items-baseline justify-between gap-3 border-t border-edge pt-3">
              <dt className="text-ink">No mês</dt>
              <dd className="font-heading text-[20px] leading-7 tabular-nums text-ink">{signed(change.total)}</dd>
            </div>
          </dl>
          <p className="label mt-4">
            Desde o fim de {monthName(shiftMonth(month, -1))}. Pagar parcela não tira dinheiro do patrimônio: o caixa cai, mas a dívida cai
            junto. Só os juros saem de vez.
          </p>
        </Card>

        <Card className="col-span-12 self-start lg:col-span-7">
          <CardTitle title="O que a casa tem" hint={brlc(now.ativos)} />
          <ul className="space-y-4">
            {assetRows.map((r) => (
              <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <span className="block truncate text-ink">{r.label}</span>
                  <span className="label">{r.note}</span>
                </div>
                <span className="whitespace-nowrap tabular-nums text-ink">{brlc(r.cents)}</span>
                <div className="bar col-span-2" aria-hidden>
                  <span style={{ width: `${(r.cents / topAsset) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="col-span-12 self-start lg:col-span-5">
          <CardTitle title="O que a casa deve" hint={brlc(now.dividas)} />
          {states.length === 0 ? (
            <p className="text-body">Nenhuma dívida cadastrada. Financiamentos e empréstimos entram em Finanças.</p>
          ) : (
            <ul className="space-y-4">
              {states.map(({ f, s }) => (
                <li key={f.id} className="grid gap-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-ink">{f.description}</span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums text-ink">{brlc(s.saldo)}</span>
                  </div>
                  <Progress value={s.amortizedPct} label={`Dívida já amortizada: ${f.description}`} />
                  <span className="label">
                    {pct(s.amortizedPct)} amortizado · {s.paidCount} de {f.count} parcelas pagas
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="label mt-4">
            Cada parcela, os juros e o saldo ficam em{" "}
            <Link href="/financas" className="rounded-md text-accent hover:underline">
              Finanças
            </Link>
            .
          </p>
        </Card>
      </div>

      <div className="mb-4 mt-8 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[22px] leading-[28px]">Bens</h2>
        <span className="label">Valor pela taxa fixa de cada bem e custo dos últimos 12 meses</span>
      </div>

      {bens.length === 0 && (
        <Card>
          <p className="text-body">Nenhum bem cadastrado. Use Novo bem para incluir o imóvel, o carro ou outro bem.</p>
        </Card>
      )}

      <div className="space-y-4">
        {bens.map((b) => {
          const Icon = bemIcon(b.type);
          const value = bemValueAt(b, month);
          const gain = value - b.cost;
          const debt = bemDebt(fin, b.id);
          const costs = bemCosts(parcelas, b.id, today);
          return (
            <Card key={b.id}>
              <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Icon size={20} aria-hidden className="text-muted" />
                <h3 className="text-[20px] leading-[26px]">{b.name}</h3>
                <span className="chip">{bemTypeLabel(b.type)}</span>
                {b.owner !== "Casa" && <span className="chip">{b.owner}</span>}
                <span className={`chip ${b.rate > 0 ? "chip-success" : ""}`}>{rateLabel(b.rate)}</span>
                <button
                  type="button"
                  className="capsule ml-auto"
                  aria-label={`Editar ${b.name}`}
                  onClick={guard(() => setDlg({ edit: b.id }))}
                >
                  <Pencil size={16} aria-hidden />
                  Editar
                </button>
              </header>

              <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label="Valor hoje" value={brlc(value)} />
                <Stat label="Valor de compra" value={brlc(b.cost)} note={`Em ${formatMonthYear(b.acquired).toLowerCase()}`} />
                <Stat label="Desde a compra" value={signed(gain)} note={b.cost > 0 ? signedPct((gain / b.cost) * 100) : undefined} />
                <Stat
                  label="Patrimônio no bem"
                  value={brlc(value - debt)}
                  note={debt > 0 ? `Valor menos ${brlc(debt)} de dívida` : "Sem dívida ligada"}
                />
              </dl>

              <div className="mt-5 border-t border-edge pt-4">
                <h4 className="label mb-3">Quanto custou manter, nos últimos 12 meses</h4>
                <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <Stat label="Manutenção" value={brlc(costs.manutencao)} small />
                  <Stat label="Seguro e outros" value={brlc(costs.outros)} small />
                  <Stat label="Juros do financiamento" value={brlc(costs.juros)} small />
                  <Stat label="Total" value={brlc(costs.total)} small strong />
                </dl>
                {costs.total === 0 && (
                  <p className="label mt-3">Nada ligado a este bem ainda. Em Finanças, lance a manutenção escolhendo este bem.</p>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <p className="label mt-6">
        Valor do bem = valor de compra corrigido pela taxa fixa ao ano, mês a mês, a partir do mês da compra. É uma base para acompanhar,
        não uma avaliação. Parcela do financiamento: só os juros contam como custo, e o principal reduz a dívida. A projeção supõe que as
        parcelas e os aportes já lançados serão pagos.
      </p>

      <BemDialog
        open={dlg !== null}
        onClose={() => setDlg(null)}
        onSave={save}
        onDelete={remove}
        uses={{
          titulos: editing ? finance.titulos.filter((t) => t.asset === editing.id).length : 0,
          financiamentos: editing ? fin.filter((f) => f.asset === editing.id).length : 0,
        }}
        bem={editing}
        defaultDate={today}
      />
    </>
  );
}

function Change({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-body">{label}</dt>
      <dd className="tabular-nums text-ink">{signed(cents)}</dd>
    </div>
  );
}

function Stat({ label, value, note, small, strong }: { label: string; value: string; note?: string; small?: boolean; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd
        className={
          small
            ? `mt-1 tabular-nums ${strong ? "text-ink" : "text-body"}`
            : "mt-1 font-heading text-[20px] leading-7 text-ink sm:text-[24px] sm:leading-8"
        }
      >
        {value}
      </dd>
      {note && <dd className="label mt-0.5">{note}</dd>}
    </div>
  );
}
