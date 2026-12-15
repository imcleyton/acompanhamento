"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { parseMoney } from "@/lib/finance";
import { parseQty } from "@/lib/invest";
import type { ISODate } from "@/lib/dates";
import { money as fmtMoney, qtyFmt, type Cur } from "@/lib/format";
import {
  liquido,
  mercados,
  resultado,
  type Custo,
  type Direction,
  type Lanc,
  type LancKind,
  type Mercado,
  type MesaSettings,
  type Saque,
} from "@/lib/trading";
import { DateField } from "./date-field";
import { ComboField } from "./combo-field";

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const money = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const pctText = (n: number) => String(n).replace(".", ",");
const symbol = (m: Mercado) => (m === "brasil" ? "R$" : "US$");

/** Escolha do mercado: define a moeda em que os valores do lançamento são digitados. */
function MercadoChoice({ value, onChange, label }: { value: Mercado; onChange: (m: Mercado) => void; label: string }) {
  return (
    <Group label="Mercado">
      <Choice
        className="justify-self-start"
        label={label}
        value={value}
        onChange={onChange}
        options={mercados.map((m) => ({ value: m.value, label: `${m.label} (${symbol(m.value)})` }))}
      />
    </Group>
  );
}

// ---------- Lançamento: operação ou resumo do dia ----------

type LancProps = {
  open: boolean;
  onClose: () => void;
  onSave: (l: Lanc) => void;
  today: ISODate;
  /** Edita este lançamento em vez de criar um novo. */
  lanc?: Lanc | null;
  /** Data que a janela abre preenchida, quando for um lançamento novo. */
  date?: ISODate;
  ativos: string[];
  setups: string[];
  mesaPct: number;
  /** O mercado que a janela abre escolhido num lançamento novo. */
  mercado: Mercado;
};

export function LancDialog(props: LancProps) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title={props.lanc ? "Editar lançamento" : "Novo lançamento"}>
      <LancForm {...props} />
    </Dialog>
  );
}

type LancErrors = { date?: string; time?: string; qty?: string; bruto?: string; mesa?: string; taxas?: string; risco?: string };

function LancForm({
  onClose,
  onSave,
  today,
  lanc,
  date: presetDate,
  ativos,
  setups,
  mesaPct,
  mercado: presetMercado,
}: Omit<LancProps, "open">) {
  const [mercado, setMercado] = useState<Mercado>(lanc ? (lanc.mercado ?? "internacional") : presetMercado);
  const cur: Cur = mercado === "brasil" ? "BRL" : "USD";
  const sym = symbol(mercado);
  const usdc = (v: number) => fmtMoney(cur, v);
  const [kind, setKind] = useState<LancKind>(lanc?.kind ?? "resumo");
  const [date, setDate] = useState<string>(lanc?.date ?? presetDate ?? today);
  const [time, setTime] = useState(lanc?.time ?? "");
  const [ativo, setAtivo] = useState(lanc?.ativo ?? "");
  const [setup, setSetup] = useState(lanc?.setup ?? "");
  const [dir, setDir] = useState<Direction>(lanc?.dir ?? "compra");
  const [qty, setQty] = useState(lanc ? qtyFmt(lanc.qty) : "");
  const [bruto, setBruto] = useState(lanc ? money(lanc.bruto) : "");
  const [mesa, setMesa] = useState(lanc && lanc.mesa ? money(lanc.mesa) : "");
  const [taxas, setTaxas] = useState(lanc && lanc.taxas ? money(lanc.taxas) : "");
  const [risco, setRisco] = useState(lanc?.risco ? money(lanc.risco) : "");
  const [plano, setPlano] = useState<"nd" | "sim" | "nao">(lanc?.plano === undefined ? "nd" : lanc.plano ? "sim" : "nao");
  const [note, setNote] = useState(lanc?.note ?? "");
  const [errors, setErrors] = useState<LancErrors>({});
  const refs = {
    date: useRef<HTMLInputElement>(null),
    time: useRef<HTMLInputElement>(null),
    qty: useRef<HTMLInputElement>(null),
    bruto: useRef<HTMLInputElement>(null),
    mesa: useRef<HTMLInputElement>(null),
    taxas: useRef<HTMLInputElement>(null),
    risco: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof LancErrors) => setErrors((e) => ({ ...e, [key]: undefined }));

  const brutoC = parseMoney(bruto);
  const mesaC = mesa.trim() === "" ? 0 : parseMoney(mesa);
  const taxasC = taxas.trim() === "" ? 0 : parseMoney(taxas);
  const preview =
    brutoC !== null && mesaC !== null && taxasC !== null
      ? { resultado: resultado({ bruto: brutoC, taxas: taxasC }), liquido: liquido({ bruto: brutoC, taxas: taxasC, mesa: mesaC }) }
      : null;
  const suggestion = brutoC !== null && brutoC > 0 && mesaPct > 0 ? Math.round((Math.max(0, brutoC - (taxasC ?? 0)) * mesaPct) / 100) : 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: LancErrors = {};
    if (!isDate(date)) next.date = "Escolha uma data.";
    else if (date > today) next.date = "Escolha uma data até hoje. Lançamentos futuros não entram.";
    if (kind === "operacao" && time && !/^\d{2}:\d{2}$/.test(time)) next.time = "Use uma hora, como 09:45.";
    const qtyN = parseQty(qty);
    if (kind === "operacao") {
      if (!qtyN || qtyN <= 0) next.qty = "Informe a quantidade de contratos ou lotes, como 2.";
    } else if (!qtyN || qtyN < 1 || !Number.isInteger(qtyN)) next.qty = "Informe quantas operações o dia teve, como 24.";
    if (brutoC === null) next.bruto = "Informe o resultado bruto, como 289,40 ou −85,00.";
    if (mesaC === null || mesaC < 0) next.mesa = "A parte da mesa precisa ser um valor positivo, como 28,94, ou ficar vazia.";
    if (taxasC === null || taxasC < 0) next.taxas = "As taxas precisam ser um valor positivo, como 14,00, ou ficar vazias.";
    const riscoC = risco.trim() === "" ? null : parseMoney(risco);
    if (kind === "operacao" && risco.trim() !== "" && (riscoC === null || riscoC <= 0))
      next.risco = "O risco precisa ser um valor maior que zero, como 80,00.";
    setErrors(next);
    const bad = (["date", "time", "qty", "bruto", "mesa", "taxas", "risco"] as const).find((k) => next[k]);
    if (bad) return void refs[bad].current?.focus();

    const out: Lanc = {
      id: lanc?.id ?? uid("l"),
      date,
      kind,
      ativo: ativo.trim(),
      setup: setup.trim(),
      qty: qtyN as number,
      bruto: brutoC as number,
      mesa: mesaC as number,
      taxas: taxasC as number,
      mercado,
    };
    if (kind === "operacao") {
      out.dir = dir;
      if (time) out.time = time;
      if (riscoC) out.risco = riscoC;
    }
    if (plano !== "nd") out.plano = plano === "sim";
    if (note.trim()) out.note = note.trim();
    onSave(out);
    onClose();
  }

  return (
    <FormFrame title={lanc ? "Editar lançamento" : "Novo lançamento"} submitLabel="Salvar lançamento" onClose={onClose} onSubmit={submit}>
      <MercadoChoice value={mercado} onChange={setMercado} label="Mercado do lançamento" />
      {!lanc && (
        <Group label="O que você vai lançar">
          <Choice
            className="justify-self-start"
            label="Tipo de lançamento"
            value={kind}
            onChange={(k) => {
              setKind(k);
              setErrors({});
            }}
            options={[
              { value: "resumo", label: "Resumo do dia" },
              { value: "operacao", label: "Operação" },
            ]}
          />
          <span className="label">
            {kind === "resumo"
              ? "Para o dia todo ou um bloco de operações, como no scalping: o resultado e quantas operações foram."
              : "Uma operação só, com a hora, o lado e o risco, para analisar por horário e em R."}
          </span>
        </Group>
      )}

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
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
        {kind === "operacao" && (
          <Field label="Hora (opcional)" error={errors.time}>
            <input
              ref={refs.time}
              type="time"
              className="input"
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                clear("time");
              }}
            />
          </Field>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Ativo (opcional)" hint={kind === "resumo" ? "Se usou mais de um, escreva Vários." : undefined}>
          <ComboField suggestions={ativos} value={ativo} maxLength={30} placeholder="Ex.: NQ" onChange={setAtivo} />
        </Field>
        <Field label="Setup (opcional)" hint={kind === "resumo" ? "Se usou mais de um, escreva Vários." : undefined}>
          <ComboField suggestions={setups} value={setup} maxLength={40} placeholder="Ex.: Pullback na média" onChange={setSetup} />
        </Field>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {kind === "operacao" && (
          <Group label="Lado">
            <Choice
              className="justify-self-start"
              label="Lado"
              value={dir}
              onChange={setDir}
              options={[
                { value: "compra", label: "Compra" },
                { value: "venda", label: "Venda" },
              ]}
            />
          </Group>
        )}
        <Field label={kind === "operacao" ? "Quantidade (contratos ou lotes)" : "Número de operações"} error={errors.qty}>
          <input
            ref={refs.qty}
            className="input"
            inputMode="decimal"
            value={qty}
            placeholder={kind === "operacao" ? "Ex.: 2" : "Ex.: 24"}
            onChange={(e) => {
              setQty(e.target.value);
              clear("qty");
            }}
          />
        </Field>
      </div>

      <fieldset className="grid gap-4 rounded-2xl border border-edge p-4">
        <legend className="label px-1">{mercado === "brasil" ? "Valores em reais" : "Valores em dólar"}</legend>
        <Field label={`Resultado bruto (${sym})`} error={errors.bruto} hint="Antes de qualquer desconto. Pode ser negativo, como −85,00.">
          <input
            ref={refs.bruto}
            className="input"
            inputMode="decimal"
            value={bruto}
            placeholder="Ex.: 289,40"
            onChange={(e) => {
              setBruto(e.target.value);
              clear("bruto");
            }}
          />
        </Field>
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Field label={`Parte da mesa (${sym}, opcional)`} error={errors.mesa}>
            <input
              ref={refs.mesa}
              className="input"
              inputMode="decimal"
              value={mesa}
              placeholder="Ex.: 28,94"
              onChange={(e) => {
                setMesa(e.target.value);
                clear("mesa");
              }}
            />
          </Field>
          <Field label={`Taxas e outros descontos (${sym}, opcional)`} error={errors.taxas}>
            <input
              ref={refs.taxas}
              className="input"
              inputMode="decimal"
              value={taxas}
              placeholder="Ex.: 14,00"
              onChange={(e) => {
                setTaxas(e.target.value);
                clear("taxas");
              }}
            />
          </Field>
        </div>
        {suggestion > 0 && mesa.trim() === "" && (
          <p className="label flex flex-wrap items-center gap-x-2 gap-y-1">
            A mesa costuma ficar com {pctText(mesaPct)}% do lucro: {usdc(suggestion)}.
            <button type="button" className="rounded-md text-accent hover:underline" onClick={() => setMesa(money(suggestion))}>
              Usar
            </button>
          </p>
        )}
        {preview && (
          <p className="text-sm text-body" data-preview>
            Resultado <span className="tabular-nums text-ink">{usdc(preview.resultado)}</span> · Líquido para você{" "}
            <span className="tabular-nums text-ink">{usdc(preview.liquido)}</span>
          </p>
        )}
        {kind === "operacao" && (
          <Field
            label={`Risco da operação (${sym}, opcional)`}
            error={errors.risco}
            hint="Quanto estava arriscado. Com ele, a tela mostra o resultado em R."
          >
            <input
              ref={refs.risco}
              className="input"
              inputMode="decimal"
              value={risco}
              placeholder="Ex.: 80,00"
              onChange={(e) => {
                setRisco(e.target.value);
                clear("risco");
              }}
            />
          </Field>
        )}
      </fieldset>

      <Group label="Seguiu o plano?">
        <Choice
          className="justify-self-start"
          label="Seguiu o plano"
          value={plano}
          onChange={setPlano}
          options={[
            { value: "nd", label: "Não informar" },
            { value: "sim", label: "Sim" },
            { value: "nao", label: "Não" },
          ]}
        />
      </Group>

      <Field label="Nota (opcional)">
        <textarea
          className="input !h-24 py-2"
          value={note}
          maxLength={300}
          placeholder="O que aconteceu, em poucas palavras"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
    </FormFrame>
  );
}

// ---------- Custo da mesa ----------

export function CustoDialog({
  open,
  onClose,
  onSave,
  today,
  mercado,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (c: Custo) => void;
  today: ISODate;
  mercado: Mercado;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Registrar custo da mesa">
      <CustoForm onClose={onClose} onSave={onSave} today={today} mercado={mercado} />
    </Dialog>
  );
}

function CustoForm({
  onClose,
  onSave,
  today,
  mercado: presetMercado,
}: {
  onClose: () => void;
  onSave: (c: Custo) => void;
  today: ISODate;
  mercado: Mercado;
}) {
  const [mercado, setMercado] = useState<Mercado>(presetMercado);
  const [date, setDate] = useState<string>(today);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<{ date?: string; label?: string; amount?: string }>({});
  const refs = { date: useRef<HTMLInputElement>(null), label: useRef<HTMLInputElement>(null), amount: useRef<HTMLInputElement>(null) };

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isDate(date)) next.date = "Escolha uma data.";
    else if (date > today) next.date = "Escolha uma data até hoje.";
    if (!label.trim()) next.label = "Escreva o que foi, como Taxa de avaliação ou Recomeço da conta.";
    const c = parseMoney(amount);
    if (c === null || c <= 0) next.amount = "Informe o valor do custo, como 165,00.";
    setErrors(next);
    const bad = (["date", "label", "amount"] as const).find((k) => next[k]);
    if (bad) return void refs[bad].current?.focus();
    onSave({ id: uid("c"), date, label: label.trim(), cents: c as number, mercado });
    onClose();
  }

  return (
    <FormFrame title="Registrar custo da mesa" submitLabel="Salvar custo" onClose={onClose} onSubmit={submit}>
      <p className="label">
        Taxa de avaliação, recomeço da conta e outros custos que não são de uma operação. Eles abatem o líquido do mês.
      </p>
      <MercadoChoice value={mercado} onChange={setMercado} label="Mercado do custo" />
      <Field label="Data" error={errors.date}>
        <DateField
          ref={refs.date}
          value={date}
          max={today}
          onChange={(v) => {
            setDate(v);
            setErrors((x) => ({ ...x, date: undefined }));
          }}
        />
      </Field>
      <Field label="O que foi" error={errors.label}>
        <input
          ref={refs.label}
          className="input"
          value={label}
          maxLength={60}
          placeholder="Ex.: Taxa de avaliação da conta"
          onChange={(e) => {
            setLabel(e.target.value);
            setErrors((x) => ({ ...x, label: undefined }));
          }}
        />
      </Field>
      <Field label={`Valor (${symbol(mercado)})`} error={errors.amount}>
        <input
          ref={refs.amount}
          className="input"
          inputMode="decimal"
          value={amount}
          placeholder="Ex.: 165,00"
          onChange={(e) => {
            setAmount(e.target.value);
            setErrors((x) => ({ ...x, amount: undefined }));
          }}
        />
      </Field>
    </FormFrame>
  );
}

// ---------- Saque ----------

export function SaqueDialog({
  open,
  onClose,
  onSave,
  today,
  rate,
  mercado,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (s: Saque) => void;
  today: ISODate;
  /** Dólar sugerido. */
  rate: number;
  mercado: Mercado;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Registrar saque">
      <SaqueForm onClose={onClose} onSave={onSave} today={today} rate={rate} mercado={mercado} />
    </Dialog>
  );
}

function SaqueForm({
  onClose,
  onSave,
  today,
  rate,
  mercado: presetMercado,
}: {
  onClose: () => void;
  onSave: (s: Saque) => void;
  today: ISODate;
  rate: number;
  mercado: Mercado;
}) {
  const [mercado, setMercado] = useState<Mercado>(presetMercado);
  const dollar = mercado === "internacional";
  const [date, setDate] = useState<string>(today);
  const [amount, setAmount] = useState("");
  const [usdBrl, setUsdBrl] = useState(rate.toFixed(2).replace(".", ","));
  const [errors, setErrors] = useState<{ date?: string; amount?: string; rate?: string }>({});
  const refs = { date: useRef<HTMLInputElement>(null), amount: useRef<HTMLInputElement>(null), rate: useRef<HTMLInputElement>(null) };
  const usd = parseMoney(amount);
  const r = parseMoney(usdBrl);

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!isDate(date)) next.date = "Escolha uma data.";
    else if (date > today) next.date = "Escolha uma data até hoje.";
    if (usd === null || usd <= 0) next.amount = "Informe o valor que chegou, como 2.700,00.";
    if (dollar && (r === null || r <= 0)) next.rate = "Informe o dólar do dia, como 5,48.";
    setErrors(next);
    const bad = (["date", "amount", "rate"] as const).find((k) => next[k]);
    if (bad) return void refs[bad].current?.focus();
    const out: Saque = { id: uid("s"), date, valor: usd as number, mercado };
    if (dollar) out.usdBrl = (r as number) / 100;
    onSave(out);
    onClose();
  }

  return (
    <FormFrame title="Registrar saque" submitLabel="Salvar saque" onClose={onClose} onSubmit={submit}>
      <p className="label">
        O dinheiro que chegou até você, já depois da parte da mesa, se houver. Na conta própria, o que você retirou da corretora. Ele
        diminui o que ainda falta sacar.
      </p>
      <MercadoChoice value={mercado} onChange={setMercado} label="Mercado do saque" />
      <Field label="Data do saque" error={errors.date}>
        <DateField
          ref={refs.date}
          value={date}
          max={today}
          onChange={(v) => {
            setDate(v);
            setErrors((x) => ({ ...x, date: undefined }));
          }}
        />
      </Field>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label={`Valor recebido (${symbol(mercado)})`} error={errors.amount}>
          <input
            ref={refs.amount}
            className="input"
            inputMode="decimal"
            value={amount}
            placeholder="Ex.: 2.700,00"
            onChange={(e) => {
              setAmount(e.target.value);
              setErrors((x) => ({ ...x, amount: undefined }));
            }}
          />
        </Field>
        {dollar && (
          <Field label="Dólar do dia (R$)" error={errors.rate}>
            <input
              ref={refs.rate}
              className="input"
              inputMode="decimal"
              value={usdBrl}
              onChange={(e) => {
                setUsdBrl(e.target.value);
                setErrors((x) => ({ ...x, rate: undefined }));
              }}
            />
          </Field>
        )}
      </div>
      {dollar && usd !== null && usd > 0 && r !== null && r > 0 && (
        <p className="text-sm text-body">
          Em reais:{" "}
          <span className="tabular-nums text-ink">
            R$ {((usd * r) / 10000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </p>
      )}
    </FormFrame>
  );
}

// ---------- Dados da mesa ----------

type MesaProps = {
  open: boolean;
  onClose: () => void;
  onSave: (m: MesaSettings, usdBrl: number) => void;
  mesa: MesaSettings;
  /** Dólar do mês de hoje, em reais. */
  usdBrl: number;
  /** Nome do mês de hoje, como "março". */
  monthLabel: string;
};

export function MesaDialog({ open, onClose, ...rest }: MesaProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Dados da mesa">
      <MesaForm onClose={onClose} {...rest} />
    </Dialog>
  );
}

function MesaForm({ onClose, onSave, mesa, usdBrl, monthLabel }: Omit<MesaProps, "open">) {
  const [pct, setPct] = useState(pctText(mesa.mesaPct));
  const [dolar, setDolar] = useState(usdBrl.toFixed(2).replace(".", ","));
  const [goalMonth, setGoalMonth] = useState(money(mesa.goalMonth));
  const [goalDay, setGoalDay] = useState(money(mesa.goalDay));
  const [errors, setErrors] = useState<{ pct?: string; dolar?: string; goalMonth?: string; goalDay?: string }>({});
  const refs = {
    pct: useRef<HTMLInputElement>(null),
    dolar: useRef<HTMLInputElement>(null),
    goalMonth: useRef<HTMLInputElement>(null),
    goalDay: useRef<HTMLInputElement>(null),
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    const p = pct.trim() === "" ? 0 : Number(pct.replace(",", "."));
    if (!Number.isFinite(p) || p < 0 || p >= 100) next.pct = "Informe um percentual de 0 a 99, como 10.";
    const d = parseMoney(dolar);
    if (d === null || d <= 0) next.dolar = "Informe o dólar do mês, como 5,50.";
    const gm = goalMonth.trim() === "" ? 0 : parseMoney(goalMonth);
    if (gm === null || gm < 0) next.goalMonth = "Informe um valor, como 3.000,00, ou deixe vazio para ficar sem meta.";
    const gd = goalDay.trim() === "" ? 0 : parseMoney(goalDay);
    if (gd === null || gd < 0) next.goalDay = "Informe um valor, como 189,00, ou deixe vazio para ficar sem meta.";
    setErrors(next);
    const bad = (["pct", "dolar", "goalMonth", "goalDay"] as const).find((k) => next[k]);
    if (bad) return void refs[bad].current?.focus();
    onSave({ mesaPct: p, goalMonth: gm as number, goalDay: gd as number }, (d as number) / 100);
    onClose();
  }

  return (
    <FormFrame title="Dados da mesa" submitLabel="Salvar dados" onClose={onClose} onSubmit={submit}>
      <Field
        label="Parte da mesa (%)"
        error={errors.pct}
        hint="Usada só para sugerir o desconto ao lançar. Cada lançamento guarda o valor que você preencher."
      >
        <input
          ref={refs.pct}
          className="input"
          inputMode="decimal"
          value={pct}
          onChange={(e) => {
            setPct(e.target.value);
            setErrors((x) => ({ ...x, pct: undefined }));
          }}
        />
      </Field>
      <Field
        label={`Dólar de ${monthLabel} (R$)`}
        error={errors.dolar}
        hint="Converte o líquido do Internacional em reais e o resultado do Brasil em dólar na visão Todos. Os meses anteriores guardam o dólar que tinham."
      >
        <input
          ref={refs.dolar}
          className="input"
          inputMode="decimal"
          value={dolar}
          onChange={(e) => {
            setDolar(e.target.value);
            setErrors((x) => ({ ...x, dolar: undefined }));
          }}
        />
      </Field>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Meta do mês (US$)" error={errors.goalMonth} hint="Líquido para você.">
          <input
            ref={refs.goalMonth}
            className="input"
            inputMode="decimal"
            value={goalMonth}
            onChange={(e) => {
              setGoalMonth(e.target.value);
              setErrors((x) => ({ ...x, goalMonth: undefined }));
            }}
          />
        </Field>
        <Field label="Meta por dia operado (US$)" error={errors.goalDay} hint="Líquido médio por dia.">
          <input
            ref={refs.goalDay}
            className="input"
            inputMode="decimal"
            value={goalDay}
            onChange={(e) => {
              setGoalDay(e.target.value);
              setErrors((x) => ({ ...x, goalDay: undefined }));
            }}
          />
        </Field>
      </div>
    </FormFrame>
  );
}
