"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { owners, parseMoney, type Owner } from "@/lib/finance";
import { bemTypes, defaultRate, type Bem, type BemType } from "@/lib/wealth";
import type { ISODate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { brlc } from "@/lib/format";
import { DateField } from "./date-field";
import { MoneyInput } from "./money-input";
import { moneyText } from "@/lib/money-mask";

const uid = () => newId("b");
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** O que em Finanças está ligado a um bem: continua lá depois de excluí-lo, só perde a ligação. */
export type BemUses = { titulos: number; financiamentos: number };

type Props = {
  open: boolean;
  onClose: () => void;
  onSave: (b: Bem) => void;
  /** Exclui o bem (só na edição). */
  onDelete?: (b: Bem) => void;
  uses?: BemUses;
  /** O bem que está sendo editado; vazio para um bem novo. */
  bem?: Bem | null;
  defaultDate: ISODate;
};

/** Cadastro e edição de bem: nome, valor de compra e a taxa fixa de depreciação ou valorização. */
export function BemDialog({ open, onClose, onSave, onDelete, uses, bem, defaultDate }: Props) {
  const title = bem ? "Editar bem" : "Novo bem";
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <BemForm title={title} bem={bem} defaultDate={defaultDate} onClose={onClose} onSave={onSave} onDelete={onDelete} uses={uses} />
    </Dialog>
  );
}

type Errors = { name?: string; cost?: string; date?: string; pct?: string };
type Direction = "deprecia" | "valoriza";

const pctText = (rate: number) =>
  (Math.abs(rate) * 100)
    .toFixed(2)
    .replace(/\.?0+$/, "")
    .replace(".", ",");

function BemForm({ title, bem, defaultDate, onClose, onSave, onDelete, uses }: Omit<Props, "open"> & { title: string }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState(bem?.name ?? "");
  const [type, setType] = useState<BemType>(bem?.type ?? "imovel");
  const [owner, setOwner] = useState<Owner>(bem?.owner ?? "Casa");
  const [acquired, setAcquired] = useState(bem?.acquired ?? defaultDate);
  const [cost, setCost] = useState(bem ? moneyText(bem.cost) : "");
  const [direction, setDirection] = useState<Direction>(
    bem ? (bem.rate > 0 ? "valoriza" : "deprecia") : defaultRate.imovel > 0 ? "valoriza" : "deprecia",
  );
  const [pct, setPct] = useState(bem ? pctText(bem.rate) : pctText(defaultRate.imovel));
  const [pctTouched, setPctTouched] = useState(!!bem);
  const [errors, setErrors] = useState<Errors>({});
  const refs = {
    name: useRef<HTMLInputElement>(null),
    cost: useRef<HTMLInputElement>(null),
    date: useRef<HTMLInputElement>(null),
    pct: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof Errors) => setErrors((e) => ({ ...e, [key]: undefined }));

  const costCents = parseMoney(cost);
  const pctValue = parseMoney(pct);
  const validPct = pctValue !== null && pctValue >= 0 && pctValue <= 10000 && !(direction === "deprecia" && pctValue >= 10000);
  const rate = validPct ? ((direction === "valoriza" ? 1 : -1) * (pctValue as number)) / 10000 : null;
  const preview =
    rate !== null && costCents && costCents > 0
      ? `Em 12 meses, ${brlc(costCents)} viram cerca de ${brlc(Math.round(costCents * (1 + rate)))}.`
      : "Taxa fixa ao ano, só para ter uma base. Ajuste quando houver uma avaliação.";

  // Enquanto a pessoa não mexe na taxa, o tipo do bem sugere uma: imóvel valoriza e o resto deprecia.
  function changeType(t: BemType) {
    setType(t);
    if (!pctTouched) {
      setDirection(defaultRate[t] > 0 ? "valoriza" : "deprecia");
      setPct(pctText(defaultRate[t]));
      clear("pct");
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.name = "Escreva o nome, como Apartamento ou Carro.";
    if (!costCents || costCents <= 0) next.cost = "Informe o valor de compra, como 65.000,00.";
    if (!isDate(acquired)) next.date = "Escolha a data da compra.";
    if (!validPct)
      next.pct = direction === "deprecia" ? "Use um percentual de 0 a menos de 100, como 10." : "Use um percentual de 0 a 100, como 5.";
    setErrors(next);
    const order = ["name", "cost", "date", "pct"] as const;
    const bad = order.find((key) => next[key]);
    if (bad) return void refs[bad].current?.focus();

    onSave({
      id: bem?.id ?? uid(),
      name: name.trim(),
      type,
      owner,
      acquired,
      cost: costCents as number,
      rate: rate as number,
    });
    onClose();
  }

  return (
    <FormFrame
      title={title}
      submitLabel={bem ? "Salvar bem" : "Adicionar bem"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        bem && onDelete && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir bem
          </button>
        ) : undefined
      }
    >
      {bem && onDelete && confirmDelete && (
        <div role="group" aria-label="Excluir bem" className="grid gap-3 rounded-xl border border-danger p-4">
          <p className="text-ink">
            Excluir {bem.name}?
            {uses && uses.titulos + uses.financiamentos > 0
              ? ` Em Finanças, ${[
                  uses.titulos > 0 ? (uses.titulos === 1 ? "1 lançamento" : `${uses.titulos} lançamentos`) : "",
                  uses.financiamentos > 0 ? (uses.financiamentos === 1 ? "1 financiamento" : `${uses.financiamentos} financiamentos`) : "",
                ]
                  .filter(Boolean)
                  .join(
                    " e ",
                  )} ligado${uses.titulos + uses.financiamentos === 1 ? "" : "s"} a ele continua${uses.titulos + uses.financiamentos === 1 ? "" : "m"} lá e só perde${uses.titulos + uses.financiamentos === 1 ? "" : "m"} a ligação; a dívida de um financiamento segue contando no patrimônio.`
              : " Nada em Finanças está ligado a ele."}{" "}
            Depois de excluir, dá para desfazer pelo aviso.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="capsule capsule-action"
              onClick={() => {
                onDelete(bem);
                onClose();
              }}
            >
              Excluir bem
            </button>
            <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
              Voltar
            </button>
          </div>
        </div>
      )}
      <Group label="Tipo">
        <Choice className="justify-self-start" label="Tipo" value={type} onChange={changeType} options={bemTypes} />
      </Group>

      <Field label="Nome" error={errors.name}>
        <input
          ref={refs.name}
          className="input"
          value={name}
          maxLength={60}
          placeholder="Ex.: Apartamento"
          onChange={(e) => {
            setName(e.target.value);
            clear("name");
          }}
        />
      </Field>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Valor de compra" error={errors.cost} hint={errors.cost ? undefined : "Com a entrada, não só o financiado."}>
          <MoneyInput
            ref={refs.cost}
            className="input"
            value={cost}
            placeholder="0,00"
            onChange={(e) => {
              setCost(e.target.value);
              clear("cost");
            }}
          />
        </Field>
        <Field label="Data da compra" error={errors.date}>
          <DateField
            ref={refs.date}
            value={acquired}
            onChange={(v) => {
              setAcquired(v);
              clear("date");
            }}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Group label="O valor do bem">
          <Choice
            className="justify-self-start"
            label="O valor do bem"
            value={direction}
            onChange={(d) => {
              setDirection(d);
              setPctTouched(true);
              clear("pct");
            }}
            options={[
              { value: "deprecia", label: "Deprecia" },
              { value: "valoriza", label: "Valoriza" },
            ]}
          />
        </Group>
        <Field label="Percentual ao ano (%)" error={errors.pct} hint={errors.pct ? undefined : preview}>
          <input
            ref={refs.pct}
            className="input"
            inputMode="decimal"
            value={pct}
            placeholder="Ex.: 10"
            onChange={(e) => {
              setPct(e.target.value);
              setPctTouched(true);
              clear("pct");
            }}
          />
        </Field>
      </div>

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
