"use client";

import { useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Upload } from "lucide-react";
import { PageHeader } from "./page-header";
import { BensContext } from "./bens-context";
import { Choice } from "./choice";
import { SummaryTab } from "./finance-summary";
import { AccountsTab, accountFilterChoices, applyFilters, noFilters, type AccountFilters } from "./finance-accounts";
import { useSavedFilters } from "./use-saved-filters";
import { CardsTab } from "./finance-cards";
import { LoansTab } from "./finance-loans";
import { DreTab } from "./finance-dre";
import { EditFinancingDialog, ImportDialog, NewEntryDialog, NewFinancingDialog, type ImportResult } from "./finance-dialogs";
import { EditEntryDialog, type EditTarget } from "./finance-entry-edit";
import {
  MONTH_MAX,
  MONTH_MIN,
  buildFaturas,
  buildParcelas,
  cashRows,
  dreOf,
  faturaDue,
  monthOf,
  rowsInMonth,
  shiftMonth,
  titleParcelas,
  HORIZON,
  type CashRow,
  type FinanceData,
  type Financiamento,
  type Parcela,
  type Titulo,
} from "@/lib/finance";
import {
  editFinanciamento,
  editTitulo,
  removeFinanciamento,
  removeTitulo,
  scopeLabel,
  whereIs,
  type EntryValues,
  type LoanValues,
  type Scope,
} from "@/lib/entries";
import { formatMonthYear, formatShort, monthName, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";
import type { Bem } from "@/lib/wealth";
import type { Ativo } from "@/lib/invest";

type Tab = "resumo" | "contas" | "cartoes" | "financiamentos" | "dre";
type Dlg = "entry" | "import" | "loan" | "edit" | "editLoan" | null;
type Notice = { text: string; undo?: () => void } | null;

const tabs: { value: Tab; label: string }[] = [
  { value: "resumo", label: "Resumo" },
  { value: "contas", label: "Contas" },
  { value: "cartoes", label: "Cartões" },
  { value: "financiamentos", label: "Financiamentos" },
  { value: "dre", label: "DRE" },
];

export function FinanceView({
  initial,
  bens,
  ativos,
  today,
  reserve,
}: {
  initial: FinanceData;
  bens: Bem[];
  ativos: Ativo[];
  today: ISODate;
  reserve: { current: number; target: number };
}) {
  const { guard } = useScreenAccess();
  const currentMonth = monthOf(today);
  const [data, setData] = useState(initial);
  const [month, setMonth] = useState(currentMonth);
  const [tab, setTab] = useState<Tab>("resumo");
  // Os filtros da aba Contas ficam guardados no navegador, por pessoa. A tela abre em Todos, porque as contas são da casa.
  const [filters, setFilters] = useSavedFilters<AccountFilters>("financas-contas", noFilters, accountFilterChoices);
  const [dlg, setDlg] = useState<Dlg>(null);
  const [importCard, setImportCard] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editLoanId, setEditLoanId] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  const parcelas = useMemo(() => buildParcelas(data), [data]);
  const faturas = useMemo(() => buildFaturas(parcelas, data.cards, data.faturasPagas), [parcelas, data.cards, data.faturasPagas]);
  const rows = useMemo(() => cashRows(parcelas, faturas, data.cards), [parcelas, faturas, data.cards]);
  const monthRows = rowsInMonth(rows, month);
  const dre = dreOf(parcelas, month);
  const filtered = applyFilters(monthRows, filters, today);

  /** Marca ou desmarca como paga: a fatura inteira ou uma parcela. Quem desfaz volta ao estado de antes. */
  function setPaid(row: CashRow, paid: boolean, notify = true) {
    const original = !!row.paidOn;
    if (row.type === "fatura") {
      setData((d) => {
        const next = { ...d.faturasPagas };
        if (paid) next[row.ref] = today;
        else delete next[row.ref];
        return { ...d, faturasPagas: next };
      });
    } else {
      const p = parcelas.find((x) => x.key === row.ref);
      if (!p) return;
      const flip = (map: Record<number, ISODate>) => {
        const next = { ...map };
        if (paid) next[p.n] = today;
        else delete next[p.n];
        return next;
      };
      setData((d) =>
        p.financingId
          ? { ...d, financiamentos: d.financiamentos.map((f) => (f.id === p.financingId ? { ...f, paid: flip(f.paid) } : f)) }
          : { ...d, titulos: d.titulos.map((t) => (t.id === p.tituloId ? { ...t, paid: flip(t.paid) } : t)) },
      );
    }
    if (!notify) return;
    const what = paid ? (row.kind === "receber" ? "marcado como recebido" : "marcado como pago") : "voltou para em aberto";
    setNotice({ text: `${row.description}: ${what}.`, undo: () => setPaid(row, original, false) });
  }

  const togglePaid = (row: CashRow) => setPaid(row, !row.paidOn);
  const toggleFatura = (key: string) => {
    const row = rows.find((r) => r.type === "fatura" && r.ref === key);
    if (row) setPaid(row, !row.paidOn);
  };

  const addTitulos = (list: Titulo[]) => setData((d) => ({ ...d, titulos: [...d.titulos, ...list] }));
  const removeTitulos = (ids: string[]) => setData((d) => ({ ...d, titulos: d.titulos.filter((t) => !ids.includes(t.id)) }));

  function addEntry(t: Titulo) {
    addTitulos([t]);
    const first = titleParcelas(t, data.cards, HORIZON)[0];
    // Leva a pessoa para onde o lançamento aparece: a fatura, no caso de cartão, ou a lista de contas.
    if (first) setMonth(monthOf(first.due) < MONTH_MIN ? MONTH_MIN : monthOf(first.due) > MONTH_MAX ? MONTH_MAX : monthOf(first.due));
    setFilters(noFilters);
    setTab(t.cardId ? "cartoes" : "contas");
    const card = data.cards.find((c) => c.id === t.cardId);
    const where = card && first ? ` Entra na fatura do ${card.name}, que vence em ${formatShort(first.due)}.` : "";
    setNotice({ text: `Lançamento adicionado: ${t.description}.${where}`, undo: () => removeTitulos([t.id]) });
  }

  function importStatement({ titulos, card, faturaMonth }: ImportResult) {
    addTitulos(titulos);
    setMonth(monthOf(faturaDue(card, faturaMonth)));
    setTab("cartoes");
    const total = titulos.reduce(
      (s, t) => s + (t.mode === "parcelado" ? Math.round(t.cents / Math.max(1, t.count - t.from + 1)) : t.cents),
      0,
    );
    setNotice({
      text: `${titulos.length} ${titulos.length === 1 ? "lançamento importado" : "lançamentos importados"} na fatura de ${monthName(`${faturaMonth}-01`)} do ${card.name}, ${brlc(total)} no total.`,
      undo: () => removeTitulos(titulos.map((t) => t.id)),
    });
  }

  // ----- Editar e excluir -----
  const openEdit = (p: Parcela) => {
    if (p.financingId) {
      setEditLoanId(p.financingId);
      setDlg("editLoan");
    } else {
      setEditing({ tituloId: p.tituloId, n: p.n });
      setDlg("edit");
    }
  };
  const openEditRow = (row: CashRow) => {
    const p = parcelas.find((x) => x.key === row.ref);
    if (p) openEdit(p);
  };
  const openEditLoan = (f: Financiamento) => {
    setEditLoanId(f.id);
    setDlg("editLoan");
  };

  /** Desfaz uma edição ou exclusão: devolve o título como era, no mesmo lugar. */
  const restoreTitulo = (orig: Titulo, index: number) =>
    setData((d) => {
      const rest = d.titulos.filter((t) => t.id !== orig.id);
      rest.splice(Math.min(index, rest.length), 0, orig);
      return { ...d, titulos: rest };
    });

  function saveEntry(scope: Scope, v: EntryValues) {
    if (!editing) return;
    const before = data.titulos;
    const index = before.findIndex((t) => t.id === editing.tituloId);
    const orig = before[index];
    if (!orig) return;
    const next = editTitulo(before, editing, scope, v, { cards: data.cards, horizon: HORIZON });
    setData((d) => ({ ...d, titulos: next }));
    const now = whereIs(next, `${orig.id}:${editing.n}`, data.cards, HORIZON);
    const where = now && monthOf(now.due) !== month ? ` Agora vence em ${formatShort(now.due)}.` : "";
    setNotice({ text: `Lançamento atualizado: ${v.description}.${where}`, undo: () => restoreTitulo(orig, index) });
  }

  function deleteEntry(scope: Scope) {
    if (!editing) return;
    const index = data.titulos.findIndex((t) => t.id === editing.tituloId);
    const orig = data.titulos[index];
    if (!orig) return;
    setData((d) => ({ ...d, titulos: removeTitulo(d.titulos, editing, scope) }));
    const what = orig.mode === "avista" ? "" : ` (${scopeLabel(orig.mode, scope).toLowerCase()})`;
    setNotice({ text: `Lançamento excluído: ${orig.description}${what}.`, undo: () => restoreTitulo(orig, index) });
  }

  const editLoan = data.financiamentos.find((f) => f.id === editLoanId) ?? null;

  function saveLoan(v: LoanValues) {
    if (!editLoan) return;
    const orig = editLoan;
    setData((d) => ({ ...d, financiamentos: editFinanciamento(d.financiamentos, orig.id, v) }));
    setNotice({
      text: `Financiamento atualizado: ${v.description}.`,
      undo: () => setData((d) => ({ ...d, financiamentos: d.financiamentos.map((f) => (f.id === orig.id ? orig : f)) })),
    });
  }

  function deleteLoan() {
    if (!editLoan) return;
    const orig = editLoan;
    const index = data.financiamentos.findIndex((f) => f.id === orig.id);
    setData((d) => ({ ...d, financiamentos: removeFinanciamento(d.financiamentos, orig.id) }));
    setNotice({
      text: `Financiamento excluído: ${orig.description}.`,
      undo: () =>
        setData((d) => {
          const rest = d.financiamentos.filter((f) => f.id !== orig.id);
          rest.splice(Math.min(index, rest.length), 0, orig);
          return { ...d, financiamentos: rest };
        }),
    });
  }

  function addLoan(f: Financiamento) {
    setData((d) => ({ ...d, financiamentos: [...d.financiamentos, f] }));
    setTab("financiamentos");
    setNotice({
      text: `Financiamento adicionado: ${f.description}.`,
      undo: () => setData((d) => ({ ...d, financiamentos: d.financiamentos.filter((x) => x.id !== f.id) })),
    });
  }

  const openImport = (cardId?: string) => {
    setImportCard(cardId ?? data.cards[0]?.id ?? "");
    setDlg("import");
  };
  const defaultDate = month === currentMonth ? today : `${month}-10`;

  return (
    <BensContext.Provider value={bens}>
      <PageHeader screen="financas" title="Finanças" subtitle="Contas, cartões e resultado da casa">
        <button type="button" className="capsule" onClick={() => openImport()}>
          <Upload size={16} aria-hidden />
          Importar extrato
        </button>
        <button type="button" className="capsule capsule-action" onClick={() => setDlg("entry")}>
          <Plus size={16} aria-hidden />
          Novo lançamento
        </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="group" aria-label="Mês" className="flex items-center gap-1">
          <button
            type="button"
            className="capsule !w-9 !px-0"
            aria-label="Mês anterior"
            disabled={month <= MONTH_MIN}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <span className="min-w-[148px] text-center font-heading text-[18px] leading-6 text-ink" aria-live="polite">
            {formatMonthYear(`${month}-01`)}
          </span>
          <button
            type="button"
            className="capsule !w-9 !px-0"
            aria-label="Próximo mês"
            disabled={month >= MONTH_MAX}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
          {month !== currentMonth && (
            <button type="button" className="capsule ml-1" onClick={() => setMonth(currentMonth)}>
              Hoje
            </button>
          )}
        </div>
        <div className="max-w-full overflow-x-auto">
          <Choice label="Seção" value={tab} onChange={setTab} options={tabs} />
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

      {tab === "resumo" && (
        <SummaryTab
          rows={rows}
          monthRows={monthRows}
          dre={dre}
          month={month}
          today={today}
          reserve={reserve}
          onToggle={guard(togglePaid)}
          onEdit={guard(openEditRow)}
        />
      )}
      {tab === "contas" && (
        <AccountsTab
          rows={filtered}
          monthRows={monthRows}
          filters={filters}
          setFilters={setFilters}
          today={today}
          onToggle={guard(togglePaid)}
          onEdit={guard(openEditRow)}
          onNew={() => setDlg("entry")}
        />
      )}
      {tab === "cartoes" && (
        <CardsTab
          cards={data.cards}
          faturas={faturas}
          month={month}
          today={today}
          onToggleFatura={guard(toggleFatura)}
          onEdit={guard(openEdit)}
          onImport={openImport}
        />
      )}
      {tab === "financiamentos" && (
        <LoansTab items={data.financiamentos} month={month} onNew={() => setDlg("loan")} onEdit={guard(openEditLoan)} />
      )}
      {tab === "dre" && <DreTab parcelas={parcelas} month={month} bens={bens} />}

      <NewEntryDialog
        open={dlg === "entry"}
        onClose={() => setDlg(null)}
        onAdd={addEntry}
        cards={data.cards}
        bens={bens}
        ativos={ativos}
        defaultDate={defaultDate}
      />
      <ImportDialog
        open={dlg === "import"}
        onClose={() => setDlg(null)}
        onImport={importStatement}
        cards={data.cards}
        titulos={data.titulos}
        defaultCardId={importCard}
        defaultMonth={month}
      />
      <NewFinancingDialog open={dlg === "loan"} onClose={() => setDlg(null)} onAdd={addLoan} bens={bens} defaultDate={defaultDate} />
      <EditEntryDialog
        open={dlg === "edit"}
        onClose={() => setDlg(null)}
        target={editing}
        titulos={data.titulos}
        cards={data.cards}
        bens={bens}
        ativos={ativos}
        onSave={saveEntry}
        onDelete={deleteEntry}
      />
      <EditFinancingDialog
        open={dlg === "editLoan"}
        onClose={() => setDlg(null)}
        loan={editLoan}
        bens={bens}
        onSave={saveLoan}
        onDelete={deleteLoan}
      />
    </BensContext.Provider>
  );
}
