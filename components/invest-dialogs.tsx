"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { owners, parseMoney, type Owner } from "@/lib/finance";
import {
  assetClasses,
  cashOf,
  classLabel,
  parseQty,
  proventoKinds,
  purposes,
  qtyOf,
  type AssetClass,
  type Ativo,
  type MovType,
  type Movimento,
  type ProventoKind,
  type Purpose,
  type Quote,
} from "@/lib/invest";
import { formatShort, type ISODate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { brlc, qtyFmt } from "@/lib/format";
import { Select } from "./select";
import { DateField } from "./date-field";
import { MoneyInput } from "./money-input";
import { moneyText } from "@/lib/money-mask";

const uid = newId;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const money = moneyText;
const NEW = "__novo__";

/** O que a janela de lançamento abre já preenchido: um tipo, um ativo da carteira ou um papel da consulta. */
export type MovePreset = { type?: MovType; ativoId?: string; quote?: Quote };

type MoveProps = {
  open: boolean;
  onClose: () => void;
  /** O lançamento e, quando o ativo é novo, o ativo que nasce com ele. */
  onSave: (m: Movimento, novo?: Ativo) => void;
  ativos: Ativo[];
  /** Todos os movimentos, para conferir que a venda não passa do que há em carteira. */
  movs: Movimento[];
  today: ISODate;
  preset?: MovePreset | null;
};

/** Lançamento à mão: compra, venda ou provento, em um ativo da carteira ou em um ativo novo. */
export function MoveDialog(props: MoveProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title="Novo lançamento">
      <MoveForm {...props} />
    </Dialog>
  );
}

type MoveErrors = {
  ticker?: string;
  name?: string;
  ativo?: string;
  date?: string;
  qty?: string;
  unit?: string;
  amount?: string;
  sellBy?: string;
};

function MoveForm({ onClose, onSave, ativos, movs, today, preset }: Omit<MoveProps, "open">) {
  const quote = preset?.quote;
  const [type, setType] = useState<MovType>(preset?.type ?? "compra");
  const [ativoId, setAtivoId] = useState(quote ? NEW : (preset?.ativoId ?? ativos[0]?.id ?? NEW));
  const [ticker, setTicker] = useState(quote?.ticker ?? "");
  const [name, setName] = useState(quote?.name ?? "");
  const [cls, setCls] = useState<AssetClass>(quote?.cls ?? "acao");
  const [purpose, setPurpose] = useState<Purpose>("longo");
  const [owner, setOwner] = useState<Owner>("Casa");
  const [sellBy, setSellBy] = useState("");
  const [date, setDate] = useState(today);
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState(quote ? money(quote.price) : "");
  const [fees, setFees] = useState("");
  const [kind, setKind] = useState<ProventoKind>("dividendo");
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<MoveErrors>({});
  const refs = {
    ticker: useRef<HTMLInputElement>(null),
    name: useRef<HTMLInputElement>(null),
    ativo: useRef<HTMLButtonElement>(null),
    date: useRef<HTMLInputElement>(null),
    qty: useRef<HTMLInputElement>(null),
    unit: useRef<HTMLInputElement>(null),
    amount: useRef<HTMLInputElement>(null),
    sellBy: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof MoveErrors) => setErrors((e) => ({ ...e, [key]: undefined }));

  const isNew = ativoId === NEW;
  const ativo = ativos.find((a) => a.id === ativoId);
  const inPortfolio = ativo && isDate(date) ? qtyOf(movs, ativo.id, date) : 0;
  const qtyN = parseQty(qty);
  const unitC = parseMoney(unit);
  const feesC = fees.trim() === "" ? 0 : parseMoney(fees);
  const total =
    qtyN && unitC && feesC !== null
      ? cashOf({ id: "", ativoId: "", date, type: type === "provento" ? "compra" : type, qty: qtyN, unit: unitC, fees: feesC })
      : null;

  function changeType(t: MovType) {
    setType(t);
    // Ativo novo só nasce de uma compra; venda e provento pedem algo que já está na carteira.
    if (t !== "compra" && ativoId === NEW) setAtivoId(ativos[0]?.id ?? NEW);
    setErrors({});
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: MoveErrors = {};
    const code = ticker.trim().toUpperCase();
    if (isNew) {
      if (!code) next.ticker = "Escreva o código, como PETR4 ou Tesouro Selic 2029.";
      else if (ativos.some((a) => a.ticker.toUpperCase() === code)) next.ticker = "Esse ativo já está na carteira. Escolha-o na lista.";
      if (!name.trim() && !code) next.name = "Escreva o nome do ativo.";
      if (purpose === "curto" && sellBy && !isDate(sellBy)) next.sellBy = "Escolha uma data.";
    } else if (!ativo) next.ativo = "Escolha o ativo.";
    if (!isDate(date)) next.date = "Escolha uma data.";
    else if (date > today) next.date = "Escolha uma data até hoje. Lançamentos futuros não entram.";
    if (type === "provento") {
      const a = parseMoney(amount);
      if (!a || a <= 0) next.amount = "Informe o valor recebido, como 125,40.";
    } else {
      if (!qtyN || qtyN <= 0) next.qty = "Informe a quantidade, como 100 ou 0,25.";
      else if (type === "venda" && qtyN > inPortfolio + 1e-9)
        next.qty = `Você tinha ${qtyFmt(inPortfolio)} em ${formatShort(date)}. A venda não pode passar disso.`;
      if (!unitC || unitC <= 0) next.unit = "Informe o preço por unidade, como 38,80.";
      if (feesC === null) next.unit = next.unit ?? "As taxas precisam ser um valor, como 4,90, ou ficar vazias.";
    }
    setErrors(next);
    const order = ["ticker", "name", "ativo", "sellBy", "date", "qty", "unit", "amount"] as const;
    const bad = order.find((k) => next[k]);
    if (bad) return void refs[bad].current?.focus();

    let target = ativo;
    let novo: Ativo | undefined;
    if (isNew) {
      const price = unitC as number;
      novo = {
        id: uid("a"),
        ticker: code,
        name: name.trim() || code,
        cls,
        price: quote ? quote.price : price,
        priceDate: quote ? quote.priceDate : date,
        history: quote ? quote.history : [{ date, cents: price }],
        purpose,
        owner,
        sellBy: purpose === "curto" && sellBy ? sellBy : undefined,
        priceSource: quote ? "cotacao" : "manual",
      };
      target = novo;
    }
    if (!target) return;
    onSave(
      type === "provento"
        ? {
            id: uid("m"),
            ativoId: target.id,
            date,
            type,
            qty: 0,
            unit: 0,
            fees: 0,
            amount: parseMoney(amount) as number,
            kind,
            origin: "manual",
          }
        : { id: uid("m"), ativoId: target.id, date, type, qty: qtyN as number, unit: unitC as number, fees: feesC ?? 0, origin: "manual" },
      novo,
    );
    onClose();
  }

  const options = type === "compra" ? ativos : ativos.filter((a) => (type === "venda" ? qtyOf(movs, a.id, today) > 0 : true));

  return (
    <FormFrame title="Novo lançamento" submitLabel="Salvar lançamento" onClose={onClose} onSubmit={submit}>
      <Group label="Tipo">
        <Choice
          className="justify-self-start"
          label="Tipo"
          value={type}
          onChange={changeType}
          options={[
            { value: "compra", label: "Compra" },
            { value: "venda", label: "Venda" },
            { value: "provento", label: "Provento" },
          ]}
        />
      </Group>

      <Field label="Ativo" error={errors.ativo}>
        <Select
          ref={refs.ativo}
          value={ativoId}
          onChange={(v) => {
            setAtivoId(v);
            clear("ativo");
          }}
        >
          {options.map((a) => (
            <option key={a.id} value={a.id}>
              {a.ticker} · {a.owner}
            </option>
          ))}
          {type === "compra" && <option value={NEW}>Novo ativo…</option>}
        </Select>
      </Field>

      {isNew && (
        <fieldset className="grid gap-4 rounded-2xl border border-edge p-4">
          <legend className="label px-1">Novo ativo</legend>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field label="Código" error={errors.ticker}>
              <input
                ref={refs.ticker}
                className="input"
                value={ticker}
                maxLength={40}
                placeholder="Ex.: VALE3"
                readOnly={!!quote}
                onChange={(e) => {
                  setTicker(e.target.value);
                  clear("ticker");
                }}
              />
            </Field>
            <Field label="Nome (opcional)" error={errors.name}>
              <input
                ref={refs.name}
                className="input"
                value={name}
                maxLength={60}
                placeholder="Ex.: Vale ON"
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field label="Tipo de ativo">
              <Select value={cls} disabled={!!quote} onChange={(v) => setCls(v as AssetClass)}>
                {assetClasses.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Para que serve" hint={purposes.find((p) => p.value === purpose)?.hint}>
              <Select value={purpose} onChange={(v) => setPurpose(v as Purpose)}>
                {purposes.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Group label="De quem é">
            <Choice
              className="justify-self-start"
              label="De quem é"
              value={owner}
              onChange={setOwner}
              options={owners.map((o) => ({ value: o, label: o }))}
            />
          </Group>
          {purpose === "curto" && (
            <Field label="Previsão de venda (opcional)" error={errors.sellBy} hint="Aparece em Para vender em breve.">
              <DateField ref={refs.sellBy} value={sellBy} onChange={(v) => setSellBy(v)} />
            </Field>
          )}
        </fieldset>
      )}

      <Field label="Data" error={errors.date}>
        <DateField
          ref={refs.date}
          value={date}
          max={today}
          onChange={(v) => {
            setDate(v);
            clear("date");
          }}
        />
      </Field>

      {type === "provento" ? (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Field label="Tipo de provento">
            <Select value={kind} onChange={(v) => setKind(v as ProventoKind)}>
              {proventoKinds.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Valor recebido" error={errors.amount} hint={errors.amount ? undefined : "O valor líquido que caiu na conta."}>
            <MoneyInput
              ref={refs.amount}
              className="input"
              value={amount}
              placeholder="0,00"
              onChange={(e) => {
                setAmount(e.target.value);
                clear("amount");
              }}
            />
          </Field>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field
              label="Quantidade"
              error={errors.qty}
              hint={
                errors.qty
                  ? undefined
                  : type === "venda" && ativo
                    ? `Em carteira nessa data: ${qtyFmt(inPortfolio)}.`
                    : "Aceita frações, como no Tesouro Direto."
              }
            >
              <input
                ref={refs.qty}
                className="input"
                inputMode="decimal"
                value={qty}
                placeholder="0"
                onChange={(e) => {
                  setQty(e.target.value);
                  clear("qty");
                }}
              />
            </Field>
            <Field label="Preço por unidade" error={errors.unit}>
              <MoneyInput
                ref={refs.unit}
                className="input"
                value={unit}
                placeholder="0,00"
                onChange={(e) => {
                  setUnit(e.target.value);
                  clear("unit");
                }}
              />
            </Field>
          </div>
          <Field
            label="Corretagem e taxas (opcional)"
            hint={
              total !== null
                ? `${type === "compra" ? "Total pago" : "Total recebido"}: ${brlc(total)}.`
                : "Entram no custo da compra e abatem a venda."
            }
          >
            <MoneyInput className="input" value={fees} placeholder="0,00" onChange={(e) => setFees(e.target.value)} />
          </Field>
        </>
      )}
    </FormFrame>
  );
}

// ---------- Preço ----------

type PriceProps = {
  open: boolean;
  onClose: () => void;
  ativo: Ativo | null;
  today: ISODate;
  onSave: (ativoId: string, cents: number, date: ISODate) => void;
};

/** Atualiza o preço de um ativo à mão. Com a cotação automática, esta janela deixa de ser necessária. */
export function PriceDialog({ open, onClose, ativo, today, onSave }: PriceProps) {
  return (
    <Dialog open={open && !!ativo} onClose={onClose} title="Atualizar preço">
      {ativo && <PriceForm ativo={ativo} today={today} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function PriceForm({ ativo, today, onClose, onSave }: { ativo: Ativo; today: ISODate; onClose: () => void; onSave: PriceProps["onSave"] }) {
  const [price, setPrice] = useState(money(ativo.price));
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<{ price?: string; date?: string }>({});
  const priceRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const c = parseMoney(price);
    const next: { price?: string; date?: string } = {};
    if (!c || c <= 0) next.price = "Informe o preço por unidade, como 38,80.";
    if (!isDate(date)) next.date = "Escolha uma data.";
    else if (date > today) next.date = "Escolha uma data até hoje.";
    else if (date < ativo.priceDate) next.date = `O último preço é de ${formatShort(ativo.priceDate)}. Use essa data ou uma depois dela.`;
    setErrors(next);
    if (next.price) return void priceRef.current?.focus();
    if (next.date) return void dateRef.current?.focus();
    onSave(ativo.id, c as number, date);
    onClose();
  }

  return (
    <FormFrame title={`Atualizar preço de ${ativo.ticker}`} submitLabel="Salvar preço" onClose={onClose} onSubmit={submit}>
      <p className="text-body">
        Hoje está em {brlc(ativo.price)}, de {formatShort(ativo.priceDate)}. O preço novo muda o valor da carteira, o lucro e o patrimônio.
      </p>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Preço por unidade" error={errors.price}>
          <MoneyInput
            ref={priceRef}
            className="input"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              setErrors((x) => ({ ...x, price: undefined }));
            }}
          />
        </Field>
        <Field label="Data do preço" error={errors.date}>
          <DateField
            ref={dateRef}
            value={date}
            max={today}
            onChange={(v) => {
              setDate(v);
              setErrors((x) => ({ ...x, date: undefined }));
            }}
          />
        </Field>
      </div>
    </FormFrame>
  );
}

// ---------- Ativo ----------

/** O que sai junto com um ativo excluído: os lançamentos daqui e os aportes de Finanças que só perdem a ligação. */
export type AtivoUses = { moves: number; aportes: number };
type AtivoProps = {
  open: boolean;
  onClose: () => void;
  ativo: Ativo | null;
  onSave: (a: Ativo) => void;
  onDelete: (a: Ativo) => void;
  uses: AtivoUses;
};

/** Muda para que o ativo serve, de quem é e a previsão de venda; também exclui o ativo. Preço e histórico não mudam aqui. */
export function AtivoDialog({ open, onClose, ativo, onSave, onDelete, uses }: AtivoProps) {
  return (
    <Dialog open={open && !!ativo} onClose={onClose} title="Editar ativo">
      {ativo && <AtivoForm ativo={ativo} uses={uses} onClose={onClose} onSave={onSave} onDelete={onDelete} />}
    </Dialog>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function AtivoForm({
  ativo,
  uses,
  onClose,
  onSave,
  onDelete,
}: {
  ativo: Ativo;
  uses: AtivoUses;
  onClose: () => void;
  onSave: (a: Ativo) => void;
  onDelete: (a: Ativo) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(ativo.name);
  const [cls, setCls] = useState<AssetClass>(ativo.cls);
  const [purpose, setPurpose] = useState<Purpose>(ativo.purpose);
  const [owner, setOwner] = useState<Owner>(ativo.owner);
  const [sellBy, setSellBy] = useState(ativo.sellBy ?? "");

  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({
      ...ativo,
      name: name.trim() || ativo.ticker,
      cls,
      purpose,
      owner,
      sellBy: purpose === "curto" && isDate(sellBy) ? sellBy : undefined,
    });
    onClose();
  }

  return (
    <FormFrame
      title={`Editar ${ativo.ticker}`}
      submitLabel="Salvar ativo"
      onClose={onClose}
      onSubmit={submit}
      extra={
        !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir ativo
          </button>
        ) : undefined
      }
    >
      {confirmDelete && (
        <div role="group" aria-label="Excluir ativo" className="grid gap-3 rounded-xl border border-danger p-4">
          <p className="text-ink">
            Excluir {ativo.ticker}?{" "}
            {uses.moves > 0
              ? `${plural(uses.moves, "lançamento", "lançamentos")} dele (compras, vendas e proventos) e o histórico de preços saem junto.`
              : "Ele não tem lançamentos; o histórico de preços sai junto."}
            {uses.aportes > 0 &&
              ` Em Finanças, ${uses.aportes === 1 ? "o aporte ligado" : `os ${uses.aportes} aportes ligados`} a ele continua${uses.aportes === 1 ? "" : "m"} lá e só perde${uses.aportes === 1 ? "" : "m"} a ligação.`}{" "}
            Depois de excluir, dá para desfazer pelo aviso.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="capsule capsule-action"
              onClick={() => {
                onDelete(ativo);
                onClose();
              }}
            >
              Excluir ativo
            </button>
            <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
              Voltar
            </button>
          </div>
        </div>
      )}
      <Field label="Nome">
        <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Tipo de ativo">
          <Select value={cls} onChange={(v) => setCls(v as AssetClass)}>
            {assetClasses.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Para que serve" hint={purposes.find((p) => p.value === purpose)?.hint}>
          <Select value={purpose} onChange={(v) => setPurpose(v as Purpose)}>
            {purposes.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Group label="De quem é">
        <Choice
          className="justify-self-start"
          label="De quem é"
          value={owner}
          onChange={setOwner}
          options={owners.map((o) => ({ value: o, label: o }))}
        />
      </Group>
      {purpose === "curto" && (
        <Field label="Previsão de venda" hint="Aparece em Para vender em breve. Pode ficar vazia.">
          <DateField value={sellBy} onChange={(v) => setSellBy(v)} />
        </Field>
      )}
      {purpose === "reserva" && (
        <p className="label">O valor de mercado deste ativo conta como reserva de emergência no Painel e no Patrimônio.</p>
      )}
      <p className="label">Tipo atual: {classLabel(ativo.cls)}.</p>
    </FormFrame>
  );
}
