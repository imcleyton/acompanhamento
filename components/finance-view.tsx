"use client";

import { useScreenAccess } from "./access-provider";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { CardDialog } from "./finance-card-dialog";
import { useRefreshOnReturn, useSaveQueue } from "./use-save-queue";
import {
  deleteCard as deleteCardAction,
  deleteFinanciamento as deleteLoanAction,
  markFatura as markFaturaAction,
  markPaid as markPaidAction,
  saveCard as saveCardAction,
  saveFinanciamento as saveLoanAction,
  saveTitulos as saveTitulosAction,
} from "@/app/actions/finance";
import type { SaqueLivre } from "@/lib/data";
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
  type Card,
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
type Dlg = "entry" | "import" | "loan" | "edit" | "editLoan" | "card" | null;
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
  saques,
  taxRef,
  remote = false,
}: {
  initial: FinanceData;
  bens: Bem[];
  ativos: Ativo[];
  today: ISODate;
  reserve: { current: number; target: number };
  /** Saques do Trading ainda não lançados; vazio para quem não tem acesso ao Trading. */
  saques: SaqueLivre[];
  /** Imposto de referência das Configurações, como fração. */
  taxRef: number;
  /** Com o banco ligado, o que se muda aqui é gravado no servidor (a mudança aparece na hora e é desfeita se não gravar). */
  remote?: boolean;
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
  const [editCardId, setEditCardId] = useState<string | null>(null);
  /** O que a pessoa tinha preenchido no novo lançamento quando a gravação falhou, para a janela reabrir igual. */
  const [draft, setDraft] = useState<Titulo[] | undefined>();

  // Com banco, cada mudança aparece na hora e é gravada em seguida, na ordem; se falhar, é desfeita e a tela avisa.
  const { persist, idle, busy, previewBlocks } = useSaveQueue();
  /** Na prévia "Ver como" nada é gravado (sem banco, a prévia segue podendo experimentar, como antes). */
  const blocked = () => remote && previewBlocks();

  // A página que o servidor manda de novo (ao voltar ao app depois de um tempo) vale mais que o estado daqui, se nada estiver sendo gravado.
  const seen = useRef(initial);
  useEffect(() => {
    if (!remote || seen.current === initial) return;
    if (!idle()) return;
    seen.current = initial;
    setData(initial);
  }, [remote, initial, idle]);
  useRefreshOnReturn(remote, busy);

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

  // ----- Pagamentos -----
  // O que se marca como pago: a fatura de um cartão, uma parcela de um título ou uma parcela de um financiamento.
  type PaidTarget = { type: "fatura"; key: string } | { type: "titulo" | "financiamento"; id: string; n: number };
  function targetOf(row: CashRow): PaidTarget | null {
    if (row.type === "fatura") return { type: "fatura", key: row.ref };
    const p = parcelas.find((x) => x.key === row.ref);
    if (!p) return null;
    return p.financingId ? { type: "financiamento", id: p.financingId, n: p.n } : { type: "titulo", id: p.tituloId, n: p.n };
  }

  /** Põe ou tira a data de pagamento na tela. */
  function applyPaid(t: PaidTarget, on: ISODate | null) {
    if (t.type === "fatura") {
      setData((d) => {
        const next = { ...d.faturasPagas };
        if (on) next[t.key] = on;
        else delete next[t.key];
        return { ...d, faturasPagas: next };
      });
      return;
    }
    const flip = (map: Record<number, ISODate>) => {
      const next = { ...map };
      if (on) next[t.n] = on;
      else delete next[t.n];
      return next;
    };
    setData((d) =>
      t.type === "financiamento"
        ? { ...d, financiamentos: d.financiamentos.map((f) => (f.id === t.id ? { ...f, paid: flip(f.paid) } : f)) }
        : { ...d, titulos: d.titulos.map((x) => (x.id === t.id ? { ...x, paid: flip(x.paid) } : x)) },
    );
  }

  /** Muda o pagamento na tela e grava; se não gravar, volta ao que era. */
  function savePaid(t: PaidTarget, on: ISODate | null, previous: ISODate | null) {
    applyPaid(t, on);
    if (!remote) return;
    persist(
      () => {
        if (t.type === "fatura") {
          const cut = t.key.lastIndexOf(":");
          return markFaturaAction({ cardId: t.key.slice(0, cut), month: t.key.slice(cut + 1), date: on });
        }
        return markPaidAction({ target: t.type, id: t.id, n: t.n, date: on });
      },
      () => applyPaid(t, previous),
    );
  }

  /** Marca ou desmarca como paga: a fatura inteira ou uma parcela. Quem desfaz volta ao estado de antes. */
  function setPaid(row: CashRow, paid: boolean, notify = true) {
    if (blocked()) return;
    const t = targetOf(row);
    if (!t) return;
    const previous = row.paidOn ?? null;
    const on = paid ? today : null;
    savePaid(t, on, previous);
    if (!notify) return;
    const what = paid ? (row.kind === "receber" ? "marcado como recebido" : "marcado como pago") : "voltou para em aberto";
    setNotice({ text: `${row.description}: ${what}.`, undo: () => savePaid(t, previous, on) });
  }

  const togglePaid = (row: CashRow) => setPaid(row, !row.paidOn);
  const toggleFatura = (key: string) => {
    const row = rows.find((r) => r.type === "fatura" && r.ref === key);
    if (row) setPaid(row, !row.paidOn);
  };

  // ----- Lançamentos (títulos) -----
  /** Volta os títulos de `ids` ao que eram em `snap` (ou os tira, se não existiam), cada um no seu lugar. */
  function restore(list: Titulo[], snap: Titulo[], ids: Set<string>): Titulo[] {
    const out = list.flatMap((t) =>
      !ids.has(t.id) ? [t] : snap.some((s) => s.id === t.id) ? [snap.find((s) => s.id === t.id) as Titulo] : [],
    );
    snap.forEach((s, i) => {
      if (ids.has(s.id) && !out.some((t) => t.id === s.id)) out.splice(Math.min(i, out.length), 0, s);
    });
    return out;
  }
  const sameTitulo = (a: Titulo, b: Titulo) => a === b || JSON.stringify(a) === JSON.stringify(b);

  /**
   * Troca a lista de títulos e grava só o que mudou (os novos ou alterados e os que saíram), numa gravação só. Se não gravar,
   * volta ao que era e chama `onFail`. Devolve o "desfazer": uma gravação que leva tudo de volta.
   */
  function changeTitulos(update: (list: Titulo[]) => Titulo[], onFail?: () => void): () => void {
    const before = data.titulos;
    const after = update(before);
    const was = new Map(before.map((t) => [t.id, t]));
    const upsert = after.filter((t) => !was.has(t.id) || !sameTitulo(was.get(t.id) as Titulo, t));
    const kept = new Set(after.map((t) => t.id));
    const remove = before.filter((t) => !kept.has(t.id)).map((t) => t.id);
    const touched = new Set([...upsert.map((t) => t.id), ...remove]);
    if (touched.size === 0) return () => undefined;
    setData((d) => ({ ...d, titulos: after }));
    if (remote)
      persist(
        () => saveTitulosAction({ upsert, remove }),
        () => {
          setData((d) => ({ ...d, titulos: restore(d.titulos, before, touched) }));
          onFail?.();
        },
      );
    return () => {
      setData((d) => ({ ...d, titulos: restore(d.titulos, before, touched) }));
      if (remote)
        persist(
          () =>
            saveTitulosAction({
              upsert: before.filter((t) => touched.has(t.id)),
              remove: upsert.filter((t) => !was.has(t.id)).map((t) => t.id),
            }),
          () => setData((d) => ({ ...d, titulos: restore(d.titulos, after, touched) })),
        );
    };
  }

  function addEntries(list: Titulo[]) {
    if (blocked()) return;
    const t = list[0];
    const undo = changeTitulos(
      (cur) => [...cur, ...list],
      () => {
        // Se não gravar, a janela reabre com o que foi preenchido, para tentar de novo.
        setDraft(list);
        setDlg("entry");
      },
    );
    const first = titleParcelas(t, data.cards, HORIZON)[0];
    // Leva a pessoa para onde o lançamento aparece: a fatura, no caso de cartão, ou a lista de contas.
    if (first) setMonth(monthOf(first.due) < MONTH_MIN ? MONTH_MIN : monthOf(first.due) > MONTH_MAX ? MONTH_MAX : monthOf(first.due));
    setFilters(noFilters);
    setTab(t.cardId ? "cartoes" : "contas");
    const card = data.cards.find((c) => c.id === t.cardId);
    const where = card && first ? ` Entra na fatura do ${card.name}, que vence em ${formatShort(first.due)}.` : "";
    const tax = list[1];
    const text = tax
      ? `${t.description} lançada: ${brlc(t.cents)}, com ${brlc(tax.cents)} de imposto. Líquido no caixa: ${brlc(t.cents - tax.cents)}.`
      : `Lançamento adicionado: ${t.description}.${where}`;
    setNotice({ text, undo });
  }

  function importStatement({ titulos, card, faturaMonth }: ImportResult) {
    if (blocked()) return;
    const undo = changeTitulos((cur) => [...cur, ...titulos]);
    setMonth(monthOf(faturaDue(card, faturaMonth)));
    setTab("cartoes");
    const total = titulos.reduce(
      (s, t) => s + (t.mode === "parcelado" ? Math.round(t.cents / Math.max(1, t.count - t.from + 1)) : t.cents),
      0,
    );
    setNotice({
      text: `${titulos.length} ${titulos.length === 1 ? "lançamento importado" : "lançamentos importados"} na fatura de ${monthName(`${faturaMonth}-01`)} do ${card.name}, ${brlc(total)} no total.`,
      undo,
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

  function saveEntry(scope: Scope, v: EntryValues) {
    if (!editing || blocked()) return;
    const orig = data.titulos.find((t) => t.id === editing.tituloId);
    if (!orig) return;
    const next = editTitulo(data.titulos, editing, scope, v, { cards: data.cards, horizon: HORIZON });
    const undo = changeTitulos(() => next);
    const now = whereIs(next, `${orig.id}:${editing.n}`, data.cards, HORIZON);
    const where = now && monthOf(now.due) !== month ? ` Agora vence em ${formatShort(now.due)}.` : "";
    setNotice({ text: `Lançamento atualizado: ${v.description}.${where}`, undo });
  }

  function deleteEntry(scope: Scope) {
    if (!editing || blocked()) return;
    const orig = data.titulos.find((t) => t.id === editing.tituloId);
    if (!orig) return;
    const undo = changeTitulos((list) => removeTitulo(list, editing, scope));
    const what = orig.mode === "avista" ? "" : ` (${scopeLabel(orig.mode, scope).toLowerCase()})`;
    setNotice({ text: `Lançamento excluído: ${orig.description}${what}.`, undo });
  }

  // ----- Financiamentos -----
  const editLoan = data.financiamentos.find((f) => f.id === editLoanId) ?? null;
  const putLoan = (f: Financiamento, at?: number) =>
    setData((d) => {
      if (d.financiamentos.some((x) => x.id === f.id))
        return { ...d, financiamentos: d.financiamentos.map((x) => (x.id === f.id ? f : x)) };
      const list = [...d.financiamentos];
      list.splice(Math.min(at ?? list.length, list.length), 0, f);
      return { ...d, financiamentos: list };
    });
  const dropLoan = (id: string) => setData((d) => ({ ...d, financiamentos: d.financiamentos.filter((x) => x.id !== id) }));

  function saveLoan(v: LoanValues) {
    if (!editLoan || blocked()) return;
    const orig = editLoan;
    const next = editFinanciamento([orig], orig.id, v)[0];
    putLoan(next);
    if (remote)
      persist(
        () => saveLoanAction(next),
        () => putLoan(orig),
      );
    setNotice({
      text: `Financiamento atualizado: ${v.description}.`,
      undo: () => {
        putLoan(orig);
        if (remote)
          persist(
            () => saveLoanAction(orig),
            () => putLoan(next),
          );
      },
    });
  }

  function deleteLoan() {
    if (!editLoan || blocked()) return;
    const orig = editLoan;
    const index = data.financiamentos.findIndex((f) => f.id === orig.id);
    dropLoan(orig.id);
    if (remote)
      persist(
        () => deleteLoanAction(orig.id),
        () => putLoan(orig, index),
      );
    setNotice({
      text: `Financiamento excluído: ${orig.description}.`,
      undo: () => {
        putLoan(orig, index);
        if (remote)
          persist(
            () => saveLoanAction(orig),
            () => dropLoan(orig.id),
          );
      },
    });
  }

  function addLoan(f: Financiamento) {
    if (blocked()) return;
    putLoan(f);
    if (remote)
      persist(
        () => saveLoanAction(f),
        () => dropLoan(f.id),
      );
    setTab("financiamentos");
    setNotice({
      text: `Financiamento adicionado: ${f.description}.`,
      undo: () => {
        dropLoan(f.id);
        if (remote)
          persist(
            () => deleteLoanAction(f.id),
            () => putLoan(f),
          );
      },
    });
  }

  // ----- Cartões -----
  const editCard = data.cards.find((c) => c.id === editCardId) ?? null;
  const putCard = (c: Card, at?: number) =>
    setData((d) => {
      if (d.cards.some((x) => x.id === c.id)) return { ...d, cards: d.cards.map((x) => (x.id === c.id ? c : x)) };
      const list = [...d.cards];
      list.splice(Math.min(at ?? list.length, list.length), 0, c);
      return { ...d, cards: list };
    });
  const dropCard = (id: string) => setData((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== id) }));
  const openNewCard = () => {
    setEditCardId(null);
    setDlg("card");
  };
  const openEditCard = (c: Card) => {
    setEditCardId(c.id);
    setDlg("card");
  };

  function saveCard(c: Card) {
    if (blocked()) return;
    const orig = data.cards.find((x) => x.id === c.id);
    putCard(c);
    if (remote)
      persist(
        () => saveCardAction(c),
        () => (orig ? putCard(orig) : dropCard(c.id)),
      );
    setTab("cartoes");
    setNotice({
      text: orig ? `Cartão atualizado: ${c.name}.` : `Cartão adicionado: ${c.name}.`,
      undo: () => {
        if (orig) putCard(orig);
        else dropCard(c.id);
        if (remote)
          persist(
            () => (orig ? saveCardAction(orig) : deleteCardAction(c.id)),
            () => putCard(c),
          );
      },
    });
  }

  function deleteCard(c: Card) {
    if (blocked()) return;
    const index = data.cards.findIndex((x) => x.id === c.id);
    dropCard(c.id);
    if (remote)
      persist(
        () => deleteCardAction(c.id),
        () => putCard(c, index),
      );
    setNotice({
      text: `Cartão excluído: ${c.name}.`,
      undo: () => {
        putCard(c, index);
        if (remote)
          persist(
            () => saveCardAction(c),
            () => dropCard(c.id),
          );
      },
    });
  }

  const openImport = (cardId?: string) => {
    setImportCard(cardId ?? data.cards[0]?.id ?? "");
    setDlg("import");
  };
  // Todo lançamento novo feito à mão vem com a data de hoje, em qualquer mês que se esteja olhando (muda-se a data se for outro dia).
  const defaultDate = today;
  const openNewEntry = () => {
    setDraft(undefined);
    setDlg("entry");
  };
  // Saques do Trading que ainda podem virar lançamento (os que já viraram aqui na tela somem na hora) e os que já têm imposto.
  const launched = new Set(data.titulos.flatMap((t) => (t.kind === "receber" && t.saqueId ? [t.saqueId] : [])));
  const freeSaques = saques.filter((s) => !launched.has(s.id));
  const taxedSaques = data.titulos.flatMap((t) => (t.kind === "pagar" && t.saqueId ? [t.saqueId] : []));

  return (
    <BensContext.Provider value={bens}>
      <PageHeader screen="financas" title="Finanças" subtitle="Contas, cartões e resultado da casa">
        <button type="button" className="capsule" onClick={() => openImport()}>
          <Upload size={16} aria-hidden />
          Importar extrato
        </button>
        <button type="button" className="capsule capsule-action" onClick={openNewEntry}>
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
          parcelas={parcelas}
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
          onNew={openNewEntry}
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
          onNewCard={guard(openNewCard)}
          onEditCard={guard(openEditCard)}
        />
      )}
      {tab === "financiamentos" && (
        <LoansTab items={data.financiamentos} month={month} onNew={() => setDlg("loan")} onEdit={guard(openEditLoan)} />
      )}
      {tab === "dre" && <DreTab parcelas={parcelas} month={month} bens={bens} />}

      <NewEntryDialog
        open={dlg === "entry"}
        onClose={() => setDlg(null)}
        onAdd={addEntries}
        cards={data.cards}
        bens={bens}
        ativos={ativos}
        defaultDate={defaultDate}
        saques={freeSaques}
        taxedSaques={taxedSaques}
        taxRef={taxRef}
        draft={draft}
      />
      <CardDialog
        open={dlg === "card"}
        onClose={() => setDlg(null)}
        card={editCard}
        uses={editCard ? data.titulos.filter((t) => t.cardId === editCard.id).length : 0}
        onSave={saveCard}
        onDelete={deleteCard}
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
