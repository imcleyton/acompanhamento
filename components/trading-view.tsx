"use client";

import { useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "./page-header";
import { Choice } from "./choice";
import { SummaryTab } from "./trading-summary";
import { CurProvider } from "./trading-bits";
import { DiaryTab } from "./trading-diary";
import { OpsTab, noOpFilters, type OpFilters } from "./trading-ops";
import { AnalysisTab } from "./trading-analysis";
import { CustoDialog, LancDialog, MesaDialog, SaqueDialog } from "./trading-dialogs";
import { formatShort, monthName, type ISODate } from "@/lib/dates";
import { money } from "@/lib/format";
import {
  byAtivo,
  bySetup,
  frequent,
  moedaOf,
  rateOf,
  scopeOf,
  type Custo,
  type DayNote,
  type Lanc,
  type Mercado,
  type MercadoFilter,
  type MesaSettings,
  type Period,
  type Saque,
} from "@/lib/trading";

type Tab = "resumo" | "diario" | "operacoes" | "analises";
const marketOptions: { value: MercadoFilter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "internacional", label: "Internacional" },
  { value: "brasil", label: "Brasil" },
];
const tabs: { value: Tab; label: string }[] = [
  { value: "resumo", label: "Resumo" },
  { value: "diario", label: "Diário" },
  { value: "operacoes", label: "Operações" },
  { value: "analises", label: "Análises" },
];

type Dlg = null | { kind: "lanc"; id?: string; date?: ISODate } | { kind: "custo" } | { kind: "saque" } | { kind: "mesa" };
type Notice = { text: string; undo?: () => void } | null;

/** Tela Trading: o diário da mesa. Só o Cleyton usa. */
export function TradingView({
  lancs: initialLancs,
  custos: initialCustos,
  saques: initialSaques,
  notes: initialNotes,
  mesa: initialMesa,
  rates: initialRates,
  defaultRate,
  taxRef,
  today,
}: {
  lancs: Lanc[];
  custos: Custo[];
  saques: Saque[];
  notes: DayNote[];
  mesa: MesaSettings;
  rates: Record<string, number>;
  defaultRate: number;
  taxRef: number;
  today: ISODate;
}) {
  const { guard } = useScreenAccess();
  const [lancs, setLancs] = useState(initialLancs);
  const [custos, setCustos] = useState(initialCustos);
  const [saques, setSaques] = useState(initialSaques);
  const [notes, setNotes] = useState(initialNotes);
  const [mesa, setMesa] = useState(initialMesa);
  const [rates, setRates] = useState(initialRates);
  const [tab, setTab] = useState<Tab>("resumo");
  const [filter, setFilter] = useState<MercadoFilter>("todos");
  const [period, setPeriod] = useState<Period>("mes");
  const [anaPeriod, setAnaPeriod] = useState<Period>("tudo");
  const [calMonth, setCalMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<ISODate>(today);
  const [opFilters, setOpFilters] = useState<OpFilters>(noOpFilters);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  // O recorte do mercado escolhido, na moeda da visão, e o recorte Todos para a meta do mês, que vale para os dois mercados.
  const scope = useMemo(
    () => scopeOf(filter, lancs, custos, saques, rates, defaultRate),
    [filter, lancs, custos, saques, rates, defaultRate],
  );
  const all = useMemo(() => scopeOf("todos", lancs, custos, saques, rates, defaultRate), [lancs, custos, saques, rates, defaultRate]);
  const ativos = useMemo(() => frequent(lancs.map((l) => l.ativo)), [lancs]);
  const setups = useMemo(() => frequent(lancs.map((l) => l.setup)), [lancs]);
  const ativoFilter = useMemo(() => frequent(scope.rawLancs.map(byAtivo)), [scope]);
  const setupFilter = useMemo(() => frequent(scope.rawLancs.map(bySetup)), [scope]);
  // O que se lança é no mercado que está na tela; em Todos, no Internacional.
  const novoMercado: Mercado = filter === "todos" ? "internacional" : filter;
  const month = today.slice(0, 7);
  const editing = dlg?.kind === "lanc" && dlg.id ? (lancs.find((l) => l.id === dlg.id) ?? null) : null;

  function label(l: Lanc) {
    return `${l.ativo.trim() || "lançamento"} em ${formatShort(l.date)}`;
  }

  function saveLanc(l: Lanc) {
    const before = lancs.find((x) => x.id === l.id);
    setLancs((list) => (before ? list.map((x) => (x.id === l.id ? l : x)) : [...list, l]));
    setNotice({
      text: `Lançamento de ${label(l)} ${before ? "atualizado" : "salvo"}.`,
      undo: () => setLancs((list) => (before ? list.map((x) => (x.id === l.id ? before : x)) : list.filter((x) => x.id !== l.id))),
    });
  }

  function removeLanc(l: Lanc) {
    setLancs((list) => list.filter((x) => x.id !== l.id));
    setNotice({ text: `Lançamento de ${label(l)} removido.`, undo: () => setLancs((list) => [...list, l]) });
  }

  function saveCusto(c: Custo) {
    setCustos((list) => [...list, c]);
    setNotice({
      text: `Custo ${c.label} de ${money(moedaOf(c), c.cents)} registrado.`,
      undo: () => setCustos((list) => list.filter((x) => x.id !== c.id)),
    });
  }
  function removeCusto(c: Custo) {
    setCustos((list) => list.filter((x) => x.id !== c.id));
    setNotice({ text: `Custo ${c.label} removido.`, undo: () => setCustos((list) => [...list, c]) });
  }

  function saveSaque(s: Saque) {
    setSaques((list) => [...list, s]);
    setNotice({
      text: `Saque de ${money(moedaOf(s), s.valor)} registrado.`,
      undo: () => setSaques((list) => list.filter((x) => x.id !== s.id)),
    });
  }
  function removeSaque(s: Saque) {
    setSaques((list) => list.filter((x) => x.id !== s.id));
    setNotice({ text: `Saque de ${money(moedaOf(s), s.valor)} removido.`, undo: () => setSaques((list) => [...list, s]) });
  }

  function saveMesa(m: MesaSettings, usdBrl: number) {
    const before = { mesa, rates };
    setMesa(m);
    setRates((r) => ({ ...r, [month]: usdBrl }));
    setNotice({
      text: "Dados da mesa atualizados.",
      undo: () => {
        setMesa(before.mesa);
        setRates(before.rates);
      },
    });
  }

  function saveNote(n: DayNote) {
    const before = notes.find((x) => x.date === n.date);
    setNotes((list) => (before ? list.map((x) => (x.date === n.date ? n : x)) : [...list, n]));
    setNotice({
      text: `Anotações de ${formatShort(n.date)} salvas.`,
      undo: () => setNotes((list) => (before ? list.map((x) => (x.date === n.date ? before : x)) : list.filter((x) => x.date !== n.date))),
    });
  }

  return (
    <>
      <PageHeader screen="trading" title="Trading" subtitle="O seu diário de operações: resultado, mesa e análises">
        <button
          type="button"
          className="capsule capsule-action"
          onClick={() => setDlg({ kind: "lanc", date: tab === "diario" ? day : undefined })}
        >
          <Plus size={16} aria-hidden />
          Novo lançamento
        </button>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="max-w-full overflow-x-auto">
          <Choice label="Seção" value={tab} onChange={setTab} options={tabs} />
        </div>
        <div className="max-w-full overflow-x-auto">
          <Choice label="Mercado" value={filter} onChange={setFilter} options={marketOptions} />
        </div>
      </div>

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

      <CurProvider value={scope.cur}>
        {tab === "resumo" && (
          <SummaryTab
            scope={scope}
            all={all}
            filter={filter}
            mesa={mesa}
            rates={rates}
            defaultRate={defaultRate}
            taxRef={taxRef}
            today={today}
            period={period}
            setPeriod={setPeriod}
            calMonth={calMonth}
            setCalMonth={setCalMonth}
            onPickDay={(d) => {
              setDay(d);
              setTab("diario");
            }}
            onSaque={() => setDlg({ kind: "saque" })}
            onCusto={() => setDlg({ kind: "custo" })}
            onMesa={() => setDlg({ kind: "mesa" })}
            onRemoveSaque={guard(removeSaque)}
            onRemoveCusto={guard(removeCusto)}
          />
        )}
        {tab === "diario" && (
          <DiaryTab
            scope={scope}
            notes={notes}
            day={day}
            setDay={setDay}
            today={today}
            onNew={(d) => setDlg({ kind: "lanc", date: d })}
            onEdit={(l) => setDlg({ kind: "lanc", id: l.id })}
            onRemove={guard(removeLanc)}
            onNote={saveNote}
          />
        )}
        {tab === "operacoes" && (
          <OpsTab
            scope={scope}
            ativos={ativoFilter}
            setups={setupFilter}
            filters={opFilters}
            setFilters={setOpFilters}
            today={today}
            onEdit={(l) => setDlg({ kind: "lanc", id: l.id })}
            onRemove={guard(removeLanc)}
          />
        )}
        {tab === "analises" && (
          <AnalysisTab scope={scope} showGoal={filter === "todos"} mesa={mesa} period={anaPeriod} setPeriod={setAnaPeriod} today={today} />
        )}
      </CurProvider>

      <LancDialog
        open={dlg?.kind === "lanc"}
        onClose={() => setDlg(null)}
        onSave={saveLanc}
        today={today}
        lanc={editing}
        date={dlg?.kind === "lanc" ? dlg.date : undefined}
        ativos={ativos}
        setups={setups}
        mesaPct={mesa.mesaPct}
        mercado={novoMercado}
      />
      <CustoDialog open={dlg?.kind === "custo"} onClose={() => setDlg(null)} onSave={saveCusto} today={today} mercado={novoMercado} />
      <SaqueDialog
        open={dlg?.kind === "saque"}
        onClose={() => setDlg(null)}
        onSave={saveSaque}
        today={today}
        rate={rateOf(rates, month, defaultRate)}
        mercado={novoMercado}
      />
      <MesaDialog
        open={dlg?.kind === "mesa"}
        onClose={() => setDlg(null)}
        onSave={saveMesa}
        mesa={mesa}
        usdBrl={rateOf(rates, month, defaultRate)}
        monthLabel={monthName(month)}
      />
    </>
  );
}
