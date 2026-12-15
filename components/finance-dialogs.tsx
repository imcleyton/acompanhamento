"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import {
  faturaDue,
  firstFaturaMonth,
  groupLabel,
  owners,
  parseMoney,
  pickable,
  pmtCents,
  rateFromPayment,
  splitCents,
  type Card,
  type Financiamento,
  type GroupId,
  type Kind,
  type Mode,
  type Owner,
  type Titulo,
} from "@/lib/finance";
import { lastPaid, type LoanValues } from "@/lib/entries";
import { isDuplicate, parseStatement, titulosFromStatement, type StatementRow } from "@/lib/statement";
import { addMonths, formatShort, monthName, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";
import type { Bem } from "@/lib/wealth";
import type { Ativo } from "@/lib/invest";
import { Select } from "./select";
import { DateField, MonthField } from "./date-field";

export const uid = () => `n-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Categorias agrupadas, para a lista de escolha (as opções e os grupos, sem o campo). */
export function categoryOptions(kind: Kind) {
  const list = pickable(kind);
  const ids = [...new Set(list.map((c) => c.group))] as GroupId[];
  if (kind === "receber") {
    return list.map((c) => (
      <option key={c.id} value={c.id}>
        {c.label}
      </option>
    ));
  }
  return ids.map((g) => (
    <optgroup key={g} label={groupLabel[g]}>
      {list
        .filter((c) => c.group === g)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
    </optgroup>
  ));
}

// ---------- Novo lançamento ----------

type EntryProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (t: Titulo) => void;
  cards: Card[];
  bens: Bem[];
  ativos: Ativo[];
  defaultDate: ISODate;
};

export function NewEntryDialog({ open, onClose, onAdd, cards, bens, ativos, defaultDate }: EntryProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Novo lançamento">
      <EntryForm cards={cards} bens={bens} ativos={ativos} defaultDate={defaultDate} onClose={onClose} onAdd={onAdd} />
    </Dialog>
  );
}

type EntryErrors = { description?: string; amount?: string; count?: string; date?: string };

function EntryForm({ cards, bens, ativos, defaultDate, onClose, onAdd }: Omit<EntryProps, "open">) {
  const [kind, setKind] = useState<Kind>("pagar");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("outras-despesas");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<Mode>("avista");
  const [count, setCount] = useState("2");
  const [cardId, setCardId] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [owner, setOwner] = useState<Owner>("Casa");
  const [asset, setAsset] = useState(bens.find((b) => b.type === "veiculo")?.id ?? bens[0]?.id ?? "");
  const [ativoId, setAtivoId] = useState("");
  const [errors, setErrors] = useState<EntryErrors>({});
  const descRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const countRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const clear = (key: keyof EntryErrors) => setErrors((e) => ({ ...e, [key]: undefined }));

  const card = cards.find((c) => c.id === cardId);
  const isAporte = kind === "pagar" && (category === "aporte-reserva" || category === "aporte-investimento");
  const ativoOptions = ativos.filter((a) => (category === "aporte-reserva" ? a.purpose === "reserva" : a.purpose !== "reserva"));
  const cents = parseMoney(amount);
  const n = Number(count);
  const validCount = Number.isInteger(n) && n >= 2 && n <= 60;

  function changeKind(k: Kind) {
    setKind(k);
    setCategory(k === "receber" ? "salario" : "outras-despesas");
    if (k === "receber") setCardId("");
  }

  let amountHint: string | undefined;
  if (mode === "mensal") amountHint = "Valor de cada mês, repetido todo mês a partir da data.";
  else if (mode === "parcelado") {
    amountHint =
      cents && cents > 0 && validCount
        ? `${n} parcelas de ${cents % n === 0 ? "" : "cerca de "}${brlc(splitCents(cents, n)[n - 1])}.`
        : "Valor total da compra, que o sistema divide em parcelas.";
  }

  let dateHint: string | undefined;
  if (card && isDate(date)) {
    const fm = firstFaturaMonth(card, date);
    dateHint = `${mode === "parcelado" ? "A 1ª parcela entra" : "Entra"} na fatura de ${monthName(`${fm}-01`)}, com vencimento em ${formatShort(faturaDue(card, fm))}.`;
  }
  const dateLabel = card
    ? "Data da compra"
    : mode === "parcelado"
      ? "Vencimento da 1ª parcela"
      : mode === "mensal"
        ? "Primeiro vencimento"
        : kind === "receber"
          ? "Data prevista"
          : "Vencimento";

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: EntryErrors = {};
    if (!description.trim()) next.description = "Escreva uma descrição, como Condomínio ou Notebook.";
    if (!cents || cents <= 0) next.amount = "Informe o valor, como 1.234,56.";
    if (mode === "parcelado" && !validCount) next.count = "Use de 2 a 60 parcelas.";
    if (!isDate(date)) next.date = "Escolha uma data.";
    setErrors(next);
    if (next.description) return void descRef.current?.focus();
    if (next.amount) return void amountRef.current?.focus();
    if (next.count) return void countRef.current?.focus();
    if (next.date) return void dateRef.current?.focus();
    onAdd({
      id: uid(),
      kind,
      description: description.trim(),
      category,
      owner,
      mode,
      cents: cents as number,
      count: mode === "parcelado" ? n : 1,
      from: 1,
      start: date,
      cardId: card?.id,
      paid: {},
      asset: category === "manutencao" && asset ? asset : undefined,
      ativoId: isAporte && ativoId ? ativoId : undefined,
    });
    onClose();
  }

  return (
    <FormFrame title="Novo lançamento" submitLabel="Adicionar lançamento" onClose={onClose} onSubmit={submit}>
      <Group label="Tipo">
        <Choice
          className="justify-self-start"
          label="Tipo"
          value={kind}
          onChange={changeKind}
          options={[
            { value: "pagar", label: "A pagar" },
            { value: "receber", label: "A receber" },
          ]}
        />
      </Group>

      <Field label="Descrição" error={errors.description}>
        <input
          ref={descRef}
          className="input"
          value={description}
          maxLength={80}
          placeholder={kind === "pagar" ? "Ex.: Condomínio" : "Ex.: Salário"}
          onChange={(e) => {
            setDescription(e.target.value);
            clear("description");
          }}
        />
      </Field>

      <div className={`grid grid-cols-1 items-start gap-4 ${category === "manutencao" ? "sm:grid-cols-2" : ""}`}>
        <Field label="Categoria">
          <Select
            value={category}
            onChange={(v) => {
              setCategory(v);
              setAtivoId("");
            }}
          >
            {categoryOptions(kind)}
          </Select>
        </Field>
        {category === "manutencao" && (
          <Field label="Bem" hint={bens.length === 0 ? "Cadastre o bem em Patrimônio para ligar a manutenção a ele." : undefined}>
            <Select value={asset} onChange={(v) => setAsset(v)}>
              {bens.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              {bens.length === 0 && <option value="">Nenhum bem cadastrado</option>}
            </Select>
          </Field>
        )}
      </div>

      {isAporte && (
        <Field
          label="Ativo comprado"
          hint={
            ativoOptions.length === 0
              ? "Nenhum ativo desse propósito em Investimentos."
              : "O aporte pago vira uma compra nesse ativo, ao preço do dia. Sem ativo, entra só como valor aportado."
          }
        >
          <Select value={ativoId} onChange={(v) => setAtivoId(v)}>
            <option value="">Nenhum (só registrar a saída)</option>
            {ativoOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.ticker}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label="Valor" error={errors.amount} hint={amountHint}>
        <input
          ref={amountRef}
          className="input"
          inputMode="decimal"
          value={amount}
          placeholder="0,00"
          onChange={(e) => {
            setAmount(e.target.value);
            clear("amount");
          }}
        />
      </Field>

      <Group label="Como">
        <Choice
          className="justify-self-start"
          label="Como"
          value={mode}
          onChange={setMode}
          options={[
            { value: "avista", label: "À vista" },
            { value: "parcelado", label: "Parcelado" },
            { value: "mensal", label: "Todo mês" },
          ]}
        />
      </Group>

      {mode === "parcelado" && (
        <Field label="Número de parcelas" error={errors.count}>
          <input
            ref={countRef}
            type="number"
            inputMode="numeric"
            min={2}
            max={60}
            className="input"
            value={count}
            onChange={(e) => {
              setCount(e.target.value);
              clear("count");
            }}
          />
        </Field>
      )}

      {kind === "pagar" && cards.length > 0 && (
        <Field label="Cartão">
          <Select value={cardId} onChange={(v) => setCardId(v)}>
            <option value="">Sem cartão (boleto, Pix ou débito)</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <Field label={dateLabel} error={errors.date} hint={dateHint}>
        <DateField
          ref={dateRef}
          value={date}
          onChange={(v) => {
            setDate(v);
            clear("date");
          }}
        />
      </Field>

      <Group label="Responsável">
        <Choice
          className="justify-self-start"
          label="Responsável"
          value={owner}
          onChange={setOwner}
          options={owners.map((o) => ({ value: o, label: o }))}
        />
      </Group>
    </FormFrame>
  );
}

// ---------- Importar extrato do cartão ----------

export type ImportResult = { titulos: Titulo[]; card: Card; faturaMonth: string };

type ImportProps = {
  open: boolean;
  onClose: () => void;
  onImport: (r: ImportResult) => void;
  cards: Card[];
  titulos: Titulo[];
  defaultCardId: string;
  defaultMonth: string;
};

export function ImportDialog(props: ImportProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title="Importar extrato do cartão" wide>
      <ImportForm {...props} />
    </Dialog>
  );
}

type Reviewed = StatementRow & { on: boolean; dup: boolean };

/** Lê o arquivo com a codificação certa: UTF-8 e, se não for, a dos arquivos antigos de banco. */
async function readText(file: File) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

function ImportForm({ onClose, onImport, cards, titulos, defaultCardId, defaultMonth }: Omit<ImportProps, "open">) {
  const [cardId, setCardId] = useState(defaultCardId || cards[0]?.id || "");
  const [month, setMonth] = useState(defaultMonth);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Reviewed[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const card = cards.find((c) => c.id === cardId);
  const validMonth = /^\d{4}-\d{2}$/.test(month);

  async function pickFile(f: File | undefined) {
    if (!f) return;
    setFileName(f.name);
    setText(await readText(f));
    setError("");
  }

  function read(e: FormEvent) {
    e.preventDefault();
    if (!card) return setError("Escolha o cartão.");
    if (!validMonth) return setError("Escolha o mês da fatura.");
    if (!text.trim()) return setError("Escolha o arquivo do extrato ou cole o texto dele.");
    const r = parseStatement(text);
    if (r.error) return setError(r.error);
    if (r.rows.length === 0) return setError("Não encontrei nenhuma linha com data e valor neste arquivo.");
    setSkipped(r.skipped);
    setRows(
      r.rows.map((row) => {
        const dup = row.type === "compra" && isDuplicate(row, titulos, card.id);
        return { ...row, dup, on: row.type === "compra" && !dup };
      }),
    );
    setError("");
  }

  function confirm(e: FormEvent) {
    e.preventDefault();
    if (!card || !rows) return;
    const chosen = rows.filter((r) => r.on);
    if (chosen.length === 0) return setError("Marque ao menos uma linha para importar.");
    onImport({ titulos: titulosFromStatement(chosen, card, month, uid()), card, faturaMonth: month });
    onClose();
  }

  if (!rows) {
    return (
      <FormFrame title="Importar extrato do cartão" submitLabel="Ler extrato" onClose={onClose} onSubmit={read}>
        <p className="text-body">
          Baixe o extrato da fatura no aplicativo do cartão, em CSV, e envie aqui. O sistema não se conecta ao banco e não guarda senhas.
        </p>
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Field label="Cartão">
            <Select value={cardId} onChange={(v) => setCardId(v)}>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mês da fatura" hint={card && validMonth ? `Vence em ${formatShort(faturaDue(card, month))}.` : undefined}>
            <MonthField value={month} onChange={(v) => setMonth(v)} />
          </Field>
        </div>
        <Field
          label="Arquivo do extrato (CSV)"
          hint={fileName ? `Arquivo lido: ${fileName}` : "As colunas data, descrição e valor são achadas pelo cabeçalho."}
        >
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="input !h-auto py-2"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </Field>
        <Field label="Ou cole o texto do extrato">
          <textarea
            className="input !h-28 py-2 font-mono text-sm"
            value={text}
            placeholder={"Data;Descrição;Valor\n05/03/2027;Padaria;32,50"}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </FormFrame>
    );
  }

  const chosen = rows.filter((r) => r.on);
  const total = chosen.reduce((s, r) => s + r.cents, 0);
  const patch = (id: string, p: Partial<Reviewed>) => setRows((list) => list?.map((r) => (r.id === id ? { ...r, ...p } : r)) ?? null);

  return (
    <FormFrame
      title="Conferir antes de importar"
      submitLabel={`Importar ${chosen.length} ${chosen.length === 1 ? "lançamento" : "lançamentos"}`}
      onClose={onClose}
      onSubmit={confirm}
    >
      <p className="text-body">
        As compras entram na fatura de {card ? `${monthName(`${month}-01`)} de ${month.slice(0, 4)}` : ""} do {card?.name}. Confira as
        categorias e desmarque o que não for gasto.
      </p>
      <p role="status" className="label">
        {chosen.length} de {rows.length} linhas marcadas, {brlc(total)}.
        {skipped > 0 &&
          ` ${skipped} ${skipped === 1 ? "linha não pôde" : "linhas não puderam"} ser lida${skipped === 1 ? "" : "s"} e ficou de fora.`}
      </p>
      <ul className="max-h-[46vh] overflow-y-auto rounded-xl border border-edge" aria-label="Linhas do extrato">
        {rows.map((r) => (
          <li
            key={r.id}
            className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-t border-edge px-3 py-3 first:border-t-0"
          >
            <input
              type="checkbox"
              className="mt-0.5"
              checked={r.on}
              disabled={r.type === "credito"}
              aria-label={`Importar: ${r.description}`}
              onChange={(e) => patch(r.id, { on: e.target.checked })}
            />
            <div className="min-w-0">
              <p className={r.on ? "text-ink" : "text-body"}>{r.description}</p>
              <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {formatShort(r.date)}
                  {r.installment ? ` · Parcela ${r.installment.k} de ${r.installment.n}` : ""}
                </span>
                {r.dup && <span className="chip">Já lançado</span>}
                {r.type === "credito" && <span className="chip">Crédito ou pagamento: não entra</span>}
              </p>
            </div>
            <span className="tabular-nums text-ink">{brlc(r.cents)}</span>
            {r.type === "compra" && (
              <Select
                className="!h-8 !text-sm col-start-2 col-end-4 sm:!w-auto sm:justify-self-start"
                aria-label={`Categoria: ${r.description}`}
                value={r.category}
                onChange={(v) => patch(r.id, { category: v })}
              >
                {categoryOptions("pagar")}
              </Select>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className="justify-self-start rounded-md text-accent hover:underline"
        onClick={() => {
          setRows(null);
          setError("");
        }}
      >
        Escolher outro arquivo
      </button>
    </FormFrame>
  );
}

// ---------- Novo financiamento ----------

type LoanProps = { open: boolean; onClose: () => void; onAdd: (f: Financiamento) => void; bens: Bem[]; defaultDate: ISODate };

type EditLoanProps = {
  open: boolean;
  onClose: () => void;
  loan: Financiamento | null;
  bens: Bem[];
  onSave: (v: LoanValues) => void;
  onDelete: () => void;
};

/** Janela de editar ou excluir um financiamento. As parcelas já pagas continuam pagas. */
export function EditFinancingDialog({ open, onClose, loan, bens, onSave, onDelete }: EditLoanProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Editar financiamento">
      {loan && <LoanForm key={loan.id} bens={bens} defaultDate={loan.first} onClose={onClose} edit={{ loan, onSave, onDelete }} />}
    </Dialog>
  );
}

export function NewFinancingDialog({ open, onClose, onAdd, bens, defaultDate }: LoanProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Novo financiamento">
      <LoanForm bens={bens} defaultDate={defaultDate} onClose={onClose} onAdd={onAdd} />
    </Dialog>
  );
}

type LoanErrors = { description?: string; principal?: string; count?: string; first?: string; rate?: string; paid?: string };

/** "0,85" ou "0,85%" viram 0,0085. */
function parseRate(text: string): number | null {
  const c = parseMoney(text.replace("%", ""));
  return c === null ? null : c / 10000;
}

type LoanEdit = { loan: Financiamento; onSave: (v: LoanValues) => void; onDelete: () => void };

const ratePercentText = (r: number) => (r * 100).toFixed(4).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");

function LoanForm({
  bens,
  defaultDate,
  onClose,
  onAdd,
  edit,
}: Omit<LoanProps, "open" | "onAdd"> & { onAdd?: (f: Financiamento) => void; edit?: LoanEdit }) {
  const loan = edit?.loan;
  const [description, setDescription] = useState(loan?.description ?? "");
  const [owner, setOwner] = useState<Owner>(loan?.owner ?? "Casa");
  const [asset, setAsset] = useState(loan ? (loan.asset ?? "") : (bens.find((b) => b.type === "veiculo")?.id ?? ""));
  const [principal, setPrincipal] = useState(loan ? (loan.principal / 100).toFixed(2).replace(".", ",") : "");
  const [count, setCount] = useState(loan ? String(loan.count) : "");
  const [first, setFirst] = useState(defaultDate);
  const [rate, setRate] = useState(loan ? ratePercentText(loan.rate) : "");
  const [pmt, setPmt] = useState("");
  const [paid, setPaid] = useState("0");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errors, setErrors] = useState<LoanErrors>({});
  const paidSoFar = loan ? lastPaid(loan.paid) : 0;
  const refs = {
    description: useRef<HTMLInputElement>(null),
    principal: useRef<HTMLInputElement>(null),
    count: useRef<HTMLInputElement>(null),
    first: useRef<HTMLInputElement>(null),
    rate: useRef<HTMLInputElement>(null),
    paid: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof LoanErrors) => setErrors((e) => ({ ...e, [key]: undefined }));

  const P = parseMoney(principal);
  const n = Number(count);
  const validN = Number.isInteger(n) && n >= 1 && n <= 600;
  const typedRate = rate.trim() ? parseRate(rate) : null;
  const typedPmt = pmt.trim() ? parseMoney(pmt) : null;
  const rateHint =
    typedRate !== null && P && validN
      ? `Parcela de ${brlc(pmtCents(P, typedRate, n))} pela tabela Price.`
      : "Deixe em branco se você só sabe o valor da parcela.";

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: LoanErrors = {};
    const k = Number(paid);
    if (!description.trim()) next.description = "Escreva o nome, como Financiamento do carro.";
    if (!P || P <= 0) next.principal = "Informe o valor financiado, como 52.000,00.";
    if (!validN) next.count = "Use de 1 a 600 parcelas.";
    if (!isDate(first)) next.first = "Escolha o vencimento da primeira parcela.";
    let r: number | null = null;
    if (typedRate !== null) {
      if (typedRate < 0 || typedRate > 0.1) next.rate = "A taxa ao mês deve ficar entre 0% e 10%.";
      else r = typedRate;
    } else if (typedPmt && typedPmt > 0 && P && validN) {
      r = rateFromPayment(P, n, typedPmt);
      if (r === null) next.rate = "Esses números não fecham: as parcelas somam menos que o valor financiado.";
    } else if (!rate.trim() && !pmt.trim()) next.rate = "Informe a taxa ao mês ou o valor da parcela.";
    else next.rate = "Não entendi esse valor. Use algo como 0,85 ou 1.463,06.";
    if (loan) {
      if (validN && n < paidSoFar) next.count = `Já há parcelas pagas até a ${paidSoFar}. Use ${paidSoFar} ou mais.`;
    } else if (!Number.isInteger(k) || k < 0 || (validN && k > n)) next.paid = "Use de 0 até o número de parcelas.";
    setErrors(next);
    const order = ["description", "principal", "count", "first", "rate", "paid"] as const;
    const bad = order.find((key) => next[key]);
    if (bad) return void refs[bad].current?.focus();

    if (loan && edit) {
      edit.onSave({
        description: description.trim(),
        owner,
        asset: asset || undefined,
        principal: P as number,
        rate: r as number,
        count: n,
        first,
      });
      onClose();
      return;
    }
    const f: Financiamento = {
      id: uid(),
      description: description.trim(),
      owner,
      asset: asset || undefined,
      principal: P as number,
      rate: r as number,
      count: n,
      first,
      paid: {},
    };
    for (let i = 1; i <= k; i++) f.paid[i] = addMonths(first, i - 1);
    onAdd?.(f);
    onClose();
  }

  const paidNow = loan ? Object.keys(loan.paid).length : 0;
  const deleteBox = loan && edit && (
    <div role="group" aria-label="Excluir financiamento" className="grid gap-3 rounded-xl border border-danger p-4">
      <p className="text-ink">
        Excluir este financiamento? Saem todas as parcelas
        {paidNow > 0 ? `, as ${paidNow} já pagas inclusive,` : ""} do resultado da casa e do saldo devedor.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="capsule capsule-action"
          onClick={() => {
            edit.onDelete();
            onClose();
          }}
        >
          Excluir financiamento
        </button>
        <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
          Voltar
        </button>
      </div>
    </div>
  );

  return (
    <FormFrame
      title={loan ? "Editar financiamento" : "Novo financiamento"}
      submitLabel={loan ? "Salvar financiamento" : "Adicionar financiamento"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        loan && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir financiamento
          </button>
        ) : undefined
      }
    >
      {confirmDelete && deleteBox}
      <Field label="Nome" error={errors.description}>
        <input
          ref={refs.description}
          className="input"
          value={description}
          maxLength={80}
          placeholder="Ex.: Financiamento do carro"
          onChange={(e) => {
            setDescription(e.target.value);
            clear("description");
          }}
        />
      </Field>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Valor financiado" error={errors.principal}>
          <input
            ref={refs.principal}
            className="input"
            inputMode="decimal"
            value={principal}
            placeholder="0,00"
            onChange={(e) => {
              setPrincipal(e.target.value);
              clear("principal");
            }}
          />
        </Field>
        <Field label="Número de parcelas" error={errors.count}>
          <input
            ref={refs.count}
            type="number"
            inputMode="numeric"
            min={1}
            max={600}
            className="input"
            value={count}
            onChange={(e) => {
              setCount(e.target.value);
              clear("count");
            }}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Taxa ao mês (%)" error={errors.rate} hint={errors.rate ? undefined : rateHint}>
          <input
            ref={refs.rate}
            className="input"
            inputMode="decimal"
            value={rate}
            placeholder="Ex.: 0,85"
            onChange={(e) => {
              setRate(e.target.value);
              clear("rate");
            }}
          />
        </Field>
        <Field label="Ou o valor da parcela" hint="Com ele, o sistema descobre a taxa.">
          <input
            className="input"
            inputMode="decimal"
            value={pmt}
            placeholder="0,00"
            onChange={(e) => {
              setPmt(e.target.value);
              // Ao editar, a taxa que veio preenchida sairia na frente da parcela digitada: vale o que a pessoa escreveu por último.
              if (loan && e.target.value.trim()) setRate("");
              clear("rate");
            }}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Vencimento da 1ª parcela" error={errors.first}>
          <DateField
            ref={refs.first}
            value={first}
            onChange={(v) => {
              setFirst(v);
              clear("first");
            }}
          />
        </Field>
        {loan ? (
          <p className="label self-end pb-2">
            {paidNow === 0
              ? "Nenhuma parcela paga ainda."
              : `${paidNow} ${paidNow === 1 ? "parcela paga" : "parcelas pagas"}, e continuam pagas.`}{" "}
            Os pagamentos se marcam em Contas.
          </p>
        ) : (
          <Field label="Parcelas já pagas" error={errors.paid}>
            <input
              ref={refs.paid}
              type="number"
              inputMode="numeric"
              min={0}
              className="input"
              value={paid}
              onChange={(e) => {
                setPaid(e.target.value);
                clear("paid");
              }}
            />
          </Field>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Bem financiado">
          <Select value={asset} onChange={(v) => setAsset(v)}>
            {bens.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="">Nenhum</option>
          </Select>
        </Field>
        <Group label="Responsável">
          <Choice
            className="justify-self-start"
            label="Responsável"
            value={owner}
            onChange={setOwner}
            options={owners.map((o) => ({ value: o, label: o }))}
          />
        </Group>
      </div>
    </FormFrame>
  );
}
