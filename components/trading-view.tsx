"use client";

import { useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "./page-header";
import { Choice } from "./choice";
import { SummaryTab } from "./trading-summary";
import { CurProvider } from "./trading-bits";
import { DiaryTab } from "./trading-diary";
import { OpsTab, noOpFilters, type OpFilters } from "./trading-ops";
import { AnalysisTab } from "./trading-analysis";
import { CustoDialog, LancDialog, MesaDialog, SaqueDialog } from "./trading-dialogs";
import { useRefreshOnReturn, useSaveQueue } from "./use-save-queue";
import {
  deleteCusto as deleteCustoAction,
  deleteLanc as deleteLancAction,
  deleteNote as deleteNoteAction,
  deleteRate as deleteRateAction,
  deleteSaque as deleteSaqueAction,
  saveCusto as saveCustoAction,
  saveLanc as saveLancAction,
  saveMesa as saveMesaAction,
  saveNote as saveNoteAction,
  saveRate as saveRateAction,
  saveSaque as saveSaqueAction,
} from "@/app/actions/trading";
import { formatShort, monthName, type ISODate } from "@/lib/dates";
import { noteIsEmpty } from "@/lib/trading-input";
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

/** `draft`: o lançamento que não foi gravado, para a janela reabrir com o que a pessoa tinha preenchido. */
type Dlg = null | { kind: "lanc"; id?: string; date?: ISODate; draft?: Lanc } | { kind: "custo" } | { kind: "saque" } | { kind: "mesa" };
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
  remote = false,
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
  /** Com o banco ligado, o que se muda aqui é gravado no servidor (a mudança aparece na hora e é desfeita se não gravar). */
  remote?: boolean;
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
  /** As anotações do dia que não foram gravadas, para o formulário continuar com o texto escrito. */
  const [lostNote, setLostNote] = useState<DayNote | null>(null);

  // Com banco, cada mudança aparece na hora e é gravada em seguida, na ordem; se falhar, é desfeita e a tela avisa.
  const { persist, idle, busy, previewBlocks } = useSaveQueue();
  /** Na prévia "Ver como" nada é gravado (sem banco, a prévia segue podendo experimentar, como antes). */
  const blocked = () => remote && previewBlocks();

  // A página que o servidor manda de novo (ao voltar ao app depois de um tempo) vale mais que o estado daqui, se nada estiver sendo gravado.
  const seen = useRef({
    lancs: initialLancs,
    custos: initialCustos,
    saques: initialSaques,
    notes: initialNotes,
    mesa: initialMesa,
    rates: initialRates,
  });
  useEffect(() => {
    if (!remote) return;
    const s = seen.current;
    if (
      s.lancs === initialLancs &&
      s.custos === initialCustos &&
      s.saques === initialSaques &&
      s.notes === initialNotes &&
      s.mesa === initialMesa &&
      s.rates === initialRates
    )
      return;
    if (!idle()) return;
    seen.current = {
      lancs: initialLancs,
      custos: initialCustos,
      saques: initialSaques,
      notes: initialNotes,
      mesa: initialMesa,
      rates: initialRates,
    };
    setLancs(initialLancs);
    setCustos(initialCustos);
    setSaques(initialSaques);
    setNotes(initialNotes);
    setMesa(initialMesa);
    setRates(initialRates);
  }, [remote, initialLancs, initialCustos, initialSaques, initialNotes, initialMesa, initialRates, idle]);
  useRefreshOnReturn(remote, busy);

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

  // As trocas que se repetem: pôr um item na lista (novo ou no lugar do antigo) e tirá-lo.
  const putLanc = (x: Lanc) =>
    setLancs((list) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]));
  const dropLanc = (id: string) => setLancs((list) => list.filter((x) => x.id !== id));
  const putCusto = (x: Custo) => setCustos((list) => (list.some((y) => y.id === x.id) ? list : [...list, x]));
  const dropCusto = (id: string) => setCustos((list) => list.filter((x) => x.id !== id));
  const putSaque = (x: Saque) => setSaques((list) => (list.some((y) => y.id === x.id) ? list : [...list, x]));
  const dropSaque = (id: string) => setSaques((list) => list.filter((x) => x.id !== id));
  const putNote = (x: DayNote) =>
    setNotes((list) => (list.some((y) => y.date === x.date) ? list.map((y) => (y.date === x.date ? x : y)) : [...list, x]));
  const dropNote = (date: ISODate) => setNotes((list) => list.filter((x) => x.date !== date));

  function saveLanc(l: Lanc) {
    if (blocked()) return;
    const before = lancs.find((x) => x.id === l.id);
    const restore = () => (before ? putLanc(before) : dropLanc(l.id));
    putLanc(l);
    // Se não gravar, volta ao que havia e reabre a janela com o que foi preenchido, para tentar de novo.
    if (remote)
      persist(
        () => saveLancAction(l),
        () => {
          restore();
          setDlg({ kind: "lanc", id: before?.id, draft: l });
        },
      );
    setNotice({
      text: `Lançamento de ${label(l)} ${before ? "atualizado" : "salvo"}.`,
      undo: () => {
        restore();
        if (remote)
          persist(
            () => (before ? saveLancAction(before) : deleteLancAction(l.id)),
            () => putLanc(l),
          );
      },
    });
  }

  function removeLanc(l: Lanc) {
    if (blocked()) return;
    dropLanc(l.id);
    if (remote)
      persist(
        () => deleteLancAction(l.id),
        () => putLanc(l),
      );
    setNotice({
      text: `Lançamento de ${label(l)} removido.`,
      undo: () => {
        putLanc(l);
        if (remote)
          persist(
            () => saveLancAction(l),
            () => dropLanc(l.id),
          );
      },
    });
  }

  function saveCusto(c: Custo) {
    if (blocked()) return;
    putCusto(c);
    if (remote)
      persist(
        () => saveCustoAction(c),
        () => dropCusto(c.id),
      );
    setNotice({
      text: `Custo ${c.label} de ${money(moedaOf(c), c.cents)} registrado.`,
      undo: () => {
        dropCusto(c.id);
        if (remote)
          persist(
            () => deleteCustoAction(c.id),
            () => putCusto(c),
          );
      },
    });
  }
  function removeCusto(c: Custo) {
    if (blocked()) return;
    dropCusto(c.id);
    if (remote)
      persist(
        () => deleteCustoAction(c.id),
        () => putCusto(c),
      );
    setNotice({
      text: `Custo ${c.label} removido.`,
      undo: () => {
        putCusto(c);
        if (remote)
          persist(
            () => saveCustoAction(c),
            () => dropCusto(c.id),
          );
      },
    });
  }

  function saveSaque(s: Saque) {
    if (blocked()) return;
    putSaque(s);
    if (remote)
      persist(
        () => saveSaqueAction(s),
        () => dropSaque(s.id),
      );
    setNotice({
      text: `Saque de ${money(moedaOf(s), s.valor)} registrado.`,
      undo: () => {
        dropSaque(s.id);
        if (remote)
          persist(
            () => deleteSaqueAction(s.id),
            () => putSaque(s),
          );
      },
    });
  }
  function removeSaque(s: Saque) {
    if (blocked()) return;
    dropSaque(s.id);
    if (remote)
      persist(
        () => deleteSaqueAction(s.id),
        () => putSaque(s),
      );
    setNotice({
      text: `Saque de ${money(moedaOf(s), s.valor)} removido.`,
      undo: () => {
        putSaque(s);
        if (remote)
          persist(
            () => saveSaqueAction(s),
            () => dropSaque(s.id),
          );
      },
    });
  }

  function saveMesa(m: MesaSettings, usdBrl: number) {
    if (blocked()) return;
    const before = { mesa, rate: rates[month] as number | undefined };
    const setRate = (v: number | undefined) =>
      setRates((r) => {
        const next = { ...r };
        if (v === undefined) delete next[month];
        else next[month] = v;
        return next;
      });
    setMesa(m);
    setRate(usdBrl);
    // O dólar do mês e os ajustes são gravações separadas: cada uma se desfaz sozinha se falhar.
    if (remote) {
      persist(
        () => saveMesaAction(m),
        () => setMesa(before.mesa),
      );
      persist(
        () => saveRateAction({ month, rate: usdBrl }),
        () => setRate(before.rate),
      );
    }
    setNotice({
      text: "Dados da mesa atualizados.",
      undo: () => {
        setMesa(before.mesa);
        setRate(before.rate);
        if (remote) {
          persist(
            () => saveMesaAction(before.mesa),
            () => setMesa(m),
          );
          persist(
            () => (before.rate === undefined ? deleteRateAction(month) : saveRateAction({ month, rate: before.rate })),
            () => setRate(usdBrl),
          );
        }
      },
    });
  }

  function saveNote(n: DayNote) {
    if (blocked()) return;
    const before = notes.find((x) => x.date === n.date);
    const restore = () => (before ? putNote(before) : dropNote(n.date));
    setLostNote(null);
    // Com banco, anotação toda em branco não se guarda: apaga a do dia.
    if (remote && noteIsEmpty(n)) dropNote(n.date);
    else putNote(n);
    // Se não gravar, volta ao que havia e o formulário continua com o texto escrito.
    if (remote)
      persist(
        () => saveNoteAction(n),
        () => {
          restore();
          setLostNote(n);
        },
      );
    setNotice({
      text: `Anotações de ${formatShort(n.date)} salvas.`,
      undo: () => {
        restore();
        if (remote)
          persist(
            () => (before ? saveNoteAction(before) : deleteNoteAction(n.date)),
            () => putNote(n),
          );
      },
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
            draft={lostNote}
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
        lanc={(dlg?.kind === "lanc" ? dlg.draft : undefined) ?? editing}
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
