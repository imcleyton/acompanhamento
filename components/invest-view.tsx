"use client";

import { useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { PageHeader } from "./page-header";
import { Choice } from "./choice";
import { SummaryTab } from "./invest-summary";
import { AssetsTab, assetFilterChoices, noAssetFilters, type AssetFilters } from "./invest-assets";
import { useSavedFilters } from "./use-saved-filters";
import { MovesTab, ProventosTab, noMoveFilters, type MoveFilters } from "./invest-flows";
import { RadarTab } from "./invest-radar";
import { BrokerImportDialog } from "./invest-import";
import { AtivoDialog, MoveDialog, PriceDialog, type MovePreset } from "./invest-dialogs";
import type { ImportPlan } from "@/lib/broker";
import { buildParcelas, monthOf, type FinanceData } from "@/lib/finance";
import { formatShort, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";
import {
  buildMovimentos,
  carteiraSeries,
  rowsAt,
  totalsOf,
  withPrice,
  type Ativo,
  type Movimento,
  type Period,
  type Quote,
} from "@/lib/invest";

type Tab = "resumo" | "ativos" | "proventos" | "movimentos" | "radar";
const tabs: { value: Tab; label: string }[] = [
  { value: "resumo", label: "Resumo" },
  { value: "ativos", label: "Ativos" },
  { value: "proventos", label: "Proventos" },
  { value: "movimentos", label: "Movimentos" },
  { value: "radar", label: "Radar" },
];

type Dlg =
  null | { kind: "import" } | { kind: "move"; preset?: MovePreset } | { kind: "price"; id: string } | { kind: "ativo"; id: string };
type Notice = { text: string; undo?: () => void } | null;

/** Tela Investimentos: a carteira de longo prazo, a reserva e o que vem dela. O trading da mesa fica em outra tela. */
export function InvestView({
  finance,
  ativos: initialAtivos,
  movimentos: initialMovs,
  goal: initialGoal,
  catalog,
  watchlist,
  reserveTarget,
  today,
}: {
  finance: FinanceData;
  ativos: Ativo[];
  /** Só os lançados aqui. Os aportes de Finanças ligados a um ativo são somados abaixo. */
  movimentos: Movimento[];
  /** Meta de aporte por mês, em centavos. */
  goal: number;
  catalog: Quote[];
  watchlist: string[];
  reserveTarget: number;
  today: ISODate;
}) {
  const { guard } = useScreenAccess();
  const month = monthOf(today);
  const [ativos, setAtivos] = useState(initialAtivos);
  const [stored, setStored] = useState(initialMovs);
  const [watch, setWatch] = useState(watchlist);
  const [goal, setGoal] = useState(initialGoal);
  const [tab, setTab] = useState<Tab>("resumo");
  const [period, setPeriod] = useState<Period>("1m");
  // Os filtros dos ativos ficam guardados no navegador, por pessoa. A tela abre em Todos, porque a carteira é da casa.
  const [filters, setFilters] = useSavedFilters<AssetFilters>("investimentos-ativos", noAssetFilters, assetFilterChoices);
  const [moveFilters, setMoveFilters] = useState<MoveFilters>(noMoveFilters);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  const parcelas = useMemo(() => buildParcelas(finance), [finance]);
  const movs = useMemo(() => buildMovimentos(parcelas, ativos, stored), [parcelas, ativos, stored]);
  const rows = useMemo(() => rowsAt(ativos, movs, today), [ativos, movs, today]);
  const totals = useMemo(() => totalsOf(rows), [rows]);
  const series = useMemo(() => carteiraSeries(ativos, movs, month, 13, today), [ativos, movs, month, today]);

  const target = dlg && (dlg.kind === "price" || dlg.kind === "ativo") ? ativos.find((a) => a.id === dlg.id) : undefined;

  function saveMove(m: Movimento, novo?: Ativo) {
    if (novo) setAtivos((list) => [...list, novo]);
    setStored((list) => [...list, m]);
    const a = novo ?? ativos.find((x) => x.id === m.ativoId);
    const what = m.type === "compra" ? "Compra" : m.type === "venda" ? "Venda" : "Provento";
    setNotice({
      text: `${what} de ${a?.ticker ?? "ativo"} lançada${novo ? ", e o ativo entrou na carteira" : ""}.`,
      undo: () => {
        setStored((list) => list.filter((x) => x.id !== m.id));
        if (novo) setAtivos((list) => list.filter((x) => x.id !== novo.id));
      },
    });
  }

  function removeMove(m: Movimento) {
    setStored((list) => list.filter((x) => x.id !== m.id));
    const a = ativos.find((x) => x.id === m.ativoId);
    setNotice({
      text: `Lançamento de ${a?.ticker ?? "ativo"} em ${formatShort(m.date)} removido.`,
      undo: () => setStored((list) => [...list, m]),
    });
  }

  function savePrice(id: string, cents: number, date: ISODate) {
    const before = ativos.find((a) => a.id === id);
    if (!before) return;
    setAtivos((list) => list.map((a) => (a.id === id ? withPrice(a, cents, date) : a)));
    setNotice({
      text: `Preço de ${before.ticker} atualizado para ${brlc(cents)}.`,
      undo: () => setAtivos((list) => list.map((a) => (a.id === id ? before : a))),
    });
  }

  function saveAtivo(next: Ativo) {
    const before = ativos.find((a) => a.id === next.id);
    setAtivos((list) => list.map((a) => (a.id === next.id ? next : a)));
    setNotice({
      text: `${next.ticker} atualizado.`,
      undo: before ? () => setAtivos((list) => list.map((a) => (a.id === before.id ? before : a))) : undefined,
    });
  }

  function importPlan(plan: ImportPlan) {
    const touched = new Map(plan.precos.map((p) => [p.after.id, p]));
    setAtivos((list) => [...list.map((a) => touched.get(a.id)?.after ?? a), ...plan.novos]);
    setStored((list) => [...list, ...plan.movimentos]);
    const n = plan.movimentos.length;
    setNotice({
      text: `${n} ${n === 1 ? "lançamento importado" : "lançamentos importados"}${plan.novos.length ? `, ${plan.novos.length} ${plan.novos.length === 1 ? "ativo novo" : "ativos novos"}` : ""}${plan.precos.length ? `, ${plan.precos.length} ${plan.precos.length === 1 ? "preço atualizado" : "preços atualizados"}` : ""}.`,
      undo: () => {
        const ids = new Set(plan.movimentos.map((m) => m.id));
        const fresh = new Set(plan.novos.map((a) => a.id));
        setStored((list) => list.filter((m) => !ids.has(m.id)));
        setAtivos((list) => list.filter((a) => !fresh.has(a.id)).map((a) => touched.get(a.id)?.before ?? a));
      },
    });
  }

  function changeGoal(cents: number) {
    const before = goal;
    setGoal(cents);
    setNotice({ text: cents > 0 ? `Meta de aporte: ${brlc(cents)} por mês.` : "Meta de aporte removida.", undo: () => setGoal(before) });
  }

  function toggleWatch(ticker: string) {
    setWatch((w) => (w.includes(ticker) ? w.filter((t) => t !== ticker) : [...w, ticker]));
  }

  return (
    <>
      <PageHeader screen="investimentos" title="Investimentos" subtitle="A carteira de longo prazo, a reserva e o que ela rende">
        <button type="button" className="capsule" onClick={() => setDlg({ kind: "import" })}>
          <Upload size={16} aria-hidden />
          Importar arquivo
        </button>
        <button type="button" className="capsule capsule-action" onClick={() => setDlg({ kind: "move" })}>
          <Plus size={16} aria-hidden />
          Novo lançamento
        </button>
      </PageHeader>

      <div className="mb-6 max-w-full overflow-x-auto">
        <Choice label="Seção" value={tab} onChange={setTab} options={tabs} />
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

      {tab === "resumo" && (
        <SummaryTab
          rows={rows}
          totals={totals}
          movs={movs}
          series={series}
          month={month}
          today={today}
          goal={goal}
          reserveTarget={reserveTarget}
          onGoal={changeGoal}
          onOpenAtivo={(id) => {
            setOpenId(id);
            setTab("ativos");
          }}
        />
      )}
      {tab === "ativos" && (
        <AssetsTab
          rows={rows}
          movs={movs}
          filters={filters}
          setFilters={setFilters}
          period={period}
          setPeriod={setPeriod}
          today={today}
          openId={openId}
          onToggle={setOpenId}
          onPrice={(id) => setDlg({ kind: "price", id })}
          onEdit={(id) => setDlg({ kind: "ativo", id })}
          onMove={(id) => setDlg({ kind: "move", preset: { ativoId: id } })}
        />
      )}
      {tab === "proventos" && <ProventosTab rows={rows} movs={movs} month={month} today={today} />}
      {tab === "movimentos" && (
        <MovesTab movs={movs} ativos={ativos} filters={moveFilters} setFilters={setMoveFilters} onRemove={guard(removeMove)} />
      )}
      {tab === "radar" && (
        <RadarTab
          catalog={catalog}
          ativos={ativos}
          watch={watch}
          period={period}
          setPeriod={setPeriod}
          today={today}
          onToggleWatch={guard(toggleWatch)}
          onBuy={(q) => setDlg({ kind: "move", preset: { type: "compra", quote: q } })}
        />
      )}

      <BrokerImportDialog
        open={dlg?.kind === "import"}
        onClose={() => setDlg(null)}
        ativos={ativos}
        movs={movs}
        today={today}
        onImport={importPlan}
      />
      <MoveDialog
        open={dlg?.kind === "move"}
        onClose={() => setDlg(null)}
        onSave={saveMove}
        ativos={ativos}
        movs={movs}
        today={today}
        preset={dlg?.kind === "move" ? dlg.preset : null}
      />
      <PriceDialog
        open={dlg?.kind === "price"}
        onClose={() => setDlg(null)}
        ativo={dlg?.kind === "price" ? (target ?? null) : null}
        today={today}
        onSave={savePrice}
      />
      <AtivoDialog
        open={dlg?.kind === "ativo"}
        onClose={() => setDlg(null)}
        ativo={dlg?.kind === "ativo" ? (target ?? null) : null}
        onSave={saveAtivo}
      />
    </>
  );
}
