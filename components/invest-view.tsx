"use client";

import { useAccess, useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { PageHeader } from "./page-header";
import { Choice } from "./choice";
import { SummaryTab } from "./invest-summary";
import { AssetsTab, assetFilterChoices, noAssetFilters, type AssetFilters } from "./invest-assets";
import { useSavedFilters } from "./use-saved-filters";
import { useRefreshOnReturn, useSaveQueue } from "./use-save-queue";
import { MovesTab, ProventosTab, noMoveFilters, type MoveFilters } from "./invest-flows";
import { RadarTab } from "./invest-radar";
import { BrokerImportDialog } from "./invest-import";
import { AtivoDialog, MoveDialog, PriceDialog, type MovePreset } from "./invest-dialogs";
import {
  deleteAtivo as deleteAtivoAction,
  deleteMove as deleteMoveAction,
  restorePrice as restorePriceAction,
  saveAtivo as saveAtivoAction,
  removeAtivo as removeAtivoAction,
  restoreAtivo as restoreAtivoAction,
  saveGoal as saveGoalAction,
  saveImport as saveImportAction,
  saveMove as saveMoveAction,
  savePrice as savePriceAction,
  setWatch as setWatchAction,
  undoImport as undoImportAction,
} from "@/app/actions/invest";
import { houseKeeper } from "@/lib/access";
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
  remote = false,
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
  /** Com o banco ligado, o que se muda aqui é gravado no servidor (a mudança aparece na hora e é desfeita se não gravar). */
  remote?: boolean;
}) {
  const { guard } = useScreenAccess();
  const { realViewer, notify } = useAccess();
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

  // Com banco, cada mudança aparece na hora e é gravada em seguida, na ordem; se falhar, é desfeita e a tela avisa.
  const { persist, idle, busy, previewBlocks } = useSaveQueue();
  /** Na prévia "Ver como" nada é gravado (sem banco, a prévia segue podendo experimentar, como antes). */
  const blocked = () => remote && previewBlocks();

  // A página que o servidor manda de novo (ao voltar ao app depois de um tempo) vale mais que o estado daqui, se nada estiver sendo gravado.
  const seen = useRef(initialAtivos);
  useEffect(() => {
    if (!remote || seen.current === initialAtivos) return;
    if (!idle()) return;
    seen.current = initialAtivos;
    setAtivos(initialAtivos);
    setStored(initialMovs);
    setWatch(watchlist);
    setGoal(initialGoal);
  }, [remote, initialAtivos, initialMovs, watchlist, initialGoal, idle]);
  useRefreshOnReturn(remote, busy);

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

  /** O preço de um ativo como o servidor o guarda: é o que o "Desfazer" de uma mudança de preço devolve. */
  const priceStateOf = (a: Ativo) => ({
    ativoId: a.id,
    price: a.price,
    priceDate: a.priceDate,
    history: a.history,
    priceSource: a.priceSource,
  });
  /** O que a janela Editar ativo muda. */
  const editOf = (a: Ativo) => ({ id: a.id, name: a.name, cls: a.cls, purpose: a.purpose, owner: a.owner, sellBy: a.sellBy });

  /**
   * Mostra o aviso da mudança e devolve o que o tira de novo: se a gravação falha, o motivo aparece no aviso de erro e este
   * ("lançada", com o Desfazer) deixa de valer.
   */
  function announce(note: NonNullable<Notice>) {
    setNotice(note);
    return () => setNotice((n) => (n === note ? null : n));
  }

  function saveMove(m: Movimento, novo?: Ativo) {
    if (blocked()) return;
    const apply = () => {
      if (novo) setAtivos((list) => [...list, novo]);
      setStored((list) => [...list, m]);
    };
    const revert = () => {
      setStored((list) => list.filter((x) => x.id !== m.id));
      if (novo) setAtivos((list) => list.filter((x) => x.id !== novo.id));
    };
    apply();
    const a = novo ?? ativos.find((x) => x.id === m.ativoId);
    const what = m.type === "compra" ? "Compra" : m.type === "venda" ? "Venda" : "Provento";
    const dismiss = announce({
      text: `${what} de ${a?.ticker ?? "ativo"} lançada${novo ? ", e o ativo entrou na carteira" : ""}.`,
      undo: () => {
        revert();
        // Um ativo que nasceu com o lançamento sai com ele; os lançamentos do ativo caem junto.
        if (remote) persist(() => (novo ? deleteAtivoAction(novo.id) : deleteMoveAction(m.id)), apply);
      },
    });
    if (remote)
      persist(
        () => saveMoveAction({ movimento: m, novo }),
        () => {
          revert();
          dismiss();
        },
      );
  }

  function removeMove(m: Movimento) {
    if (blocked() || m.origin === "financas") return;
    const put = () => setStored((list) => [...list, m]);
    const drop = () => setStored((list) => list.filter((x) => x.id !== m.id));
    drop();
    const a = ativos.find((x) => x.id === m.ativoId);
    const dismiss = announce({
      text: `Lançamento de ${a?.ticker ?? "ativo"} em ${formatShort(m.date)} removido.`,
      undo: () => {
        put();
        if (remote) persist(() => saveMoveAction({ movimento: m }), drop);
      },
    });
    if (remote)
      persist(
        () => deleteMoveAction(m.id),
        () => {
          put();
          dismiss();
        },
      );
  }

  function savePrice(id: string, cents: number, date: ISODate) {
    const before = ativos.find((a) => a.id === id);
    if (!before || blocked()) return;
    const after = withPrice(before, cents, date);
    const set = (to: Ativo) => setAtivos((list) => list.map((a) => (a.id === id ? to : a)));
    set(after);
    const dismiss = announce({
      text: `Preço de ${before.ticker} atualizado para ${brlc(cents)}.`,
      undo: () => {
        set(before);
        if (remote)
          persist(
            () => restorePriceAction(priceStateOf(before)),
            () => set(after),
          );
      },
    });
    if (remote)
      persist(
        () => savePriceAction({ ativoId: id, cents, date }),
        () => {
          set(before);
          dismiss();
        },
      );
  }

  function saveAtivo(next: Ativo) {
    const before = ativos.find((a) => a.id === next.id);
    if (!before || blocked()) return;
    const set = (to: Ativo) => setAtivos((list) => list.map((a) => (a.id === next.id ? to : a)));
    set(next);
    const dismiss = announce({
      text: `${next.ticker} atualizado.`,
      undo: () => {
        set(before);
        if (remote)
          persist(
            () => saveAtivoAction(editOf(before)),
            () => set(next),
          );
      },
    });
    if (remote)
      persist(
        () => saveAtivoAction(editOf(next)),
        () => {
          set(before);
          dismiss();
        },
      );
  }

  /**
   * Exclui o ativo com os lançamentos dele. O aviso traz o Desfazer, que devolve o ativo, os lançamentos e, em Finanças, a ligação
   * dos aportes que apontavam para ele (o banco solta essa ligação ao excluir).
   */
  function deleteAtivo(gone: Ativo) {
    if (blocked()) return;
    const mine = stored.filter((m) => m.ativoId === gone.id);
    const linked = finance.titulos.filter((t) => t.ativoId === gone.id).map((t) => t.id);
    const drop = () => {
      setAtivos((list) => list.filter((a) => a.id !== gone.id));
      setStored((list) => list.filter((m) => m.ativoId !== gone.id));
      setOpenId((id) => (id === gone.id ? null : id));
    };
    const back = () => {
      setAtivos((list) => (list.some((a) => a.id === gone.id) ? list : [...list, gone]));
      setStored((list) => [...list, ...mine.filter((m) => !list.some((x) => x.id === m.id))]);
    };
    drop();
    const dismiss = announce({
      text: `${gone.ticker} excluído${mine.length > 0 ? ` com ${mine.length === 1 ? "1 lançamento" : `${mine.length} lançamentos`}` : ""}.`,
      undo: () => {
        back();
        if (remote)
          persist(
            () => restoreAtivoAction({ ativo: gone, movimentos: mine, titulos: linked }),
            () => drop(),
          );
      },
    });
    if (remote)
      persist(
        () => removeAtivoAction(gone.id),
        () => {
          back();
          dismiss();
        },
      );
  }

  function importPlan(plan: ImportPlan) {
    if (blocked()) return;
    const touched = new Map(plan.precos.map((p) => [p.after.id, p]));
    const ids = new Set(plan.movimentos.map((m) => m.id));
    const fresh = new Set(plan.novos.map((a) => a.id));
    const apply = () => {
      setAtivos((list) => [...list.map((a) => touched.get(a.id)?.after ?? a), ...plan.novos]);
      setStored((list) => [...list, ...plan.movimentos]);
    };
    const revert = () => {
      setStored((list) => list.filter((m) => !ids.has(m.id)));
      setAtivos((list) => list.filter((a) => !fresh.has(a.id)).map((a) => touched.get(a.id)?.before ?? a));
    };
    apply();
    const n = plan.movimentos.length;
    const dismiss = announce({
      text: `${n} ${n === 1 ? "lançamento importado" : "lançamentos importados"}${plan.novos.length ? `, ${plan.novos.length} ${plan.novos.length === 1 ? "ativo novo" : "ativos novos"}` : ""}${plan.precos.length ? `, ${plan.precos.length} ${plan.precos.length === 1 ? "preço atualizado" : "preços atualizados"}` : ""}.`,
      undo: () => {
        revert();
        if (remote)
          persist(
            () =>
              undoImportAction({
                movimentos: plan.movimentos.map((m) => m.id),
                novos: plan.novos.map((a) => a.id),
                precos: plan.precos.map((p) => priceStateOf(p.before)),
              }),
            apply,
          );
      },
    });
    if (remote)
      persist(
        () =>
          saveImportAction({
            novos: plan.novos,
            movimentos: plan.movimentos,
            precos: plan.precos.map((p) => ({ ativoId: p.after.id, cents: p.after.price, date: p.after.priceDate })),
          }),
        () => {
          revert();
          dismiss();
        },
      );
  }

  function changeGoal(cents: number) {
    if (blocked()) return;
    // A meta é da casa: só quem cuida dela muda (o banco também confere; aqui o aviso vem antes de a tela mudar).
    if (remote && realViewer !== houseKeeper) return notify("Só quem cuida da casa muda a meta de aporte. Peça ao Cleyton.");
    const before = goal;
    setGoal(cents);
    const dismiss = announce({
      text: cents > 0 ? `Meta de aporte: ${brlc(cents)} por mês.` : "Meta de aporte removida.",
      undo: () => {
        setGoal(before);
        if (remote)
          persist(
            () => saveGoalAction(before),
            () => setGoal(cents),
          );
      },
    });
    if (remote)
      persist(
        () => saveGoalAction(cents),
        () => {
          setGoal(before);
          dismiss();
        },
      );
  }

  function toggleWatch(ticker: string) {
    if (blocked()) return;
    const on = !watch.includes(ticker);
    const set = (to: boolean) => setWatch((w) => (to ? (w.includes(ticker) ? w : [...w, ticker]) : w.filter((t) => t !== ticker)));
    set(on);
    if (remote)
      persist(
        () => setWatchAction({ ticker, on }),
        () => set(!on),
      );
  }

  return (
    <>
      <PageHeader screen="investimentos" title="Investimentos" subtitle="A carteira de longo prazo, a reserva e o que ela rende">
        <button type="button" className="capsule" onClick={guard(() => setDlg({ kind: "import" }))}>
          <Upload size={16} aria-hidden />
          Importar arquivo
        </button>
        <button type="button" className="capsule capsule-action" onClick={guard(() => setDlg({ kind: "move" }))}>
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
          onGoal={guard(changeGoal)}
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
          onPrice={guard((id: string) => setDlg({ kind: "price", id }))}
          onEdit={guard((id: string) => setDlg({ kind: "ativo", id }))}
          onMove={guard((id: string) => setDlg({ kind: "move", preset: { ativoId: id } }))}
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
          onBuy={guard((q: Quote) => setDlg({ kind: "move", preset: { type: "compra", quote: q } }))}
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
        onDelete={deleteAtivo}
        uses={{
          moves: target ? stored.filter((m) => m.ativoId === target.id).length : 0,
          aportes: target ? finance.titulos.filter((t) => t.ativoId === target.id).length : 0,
        }}
      />
    </>
  );
}
