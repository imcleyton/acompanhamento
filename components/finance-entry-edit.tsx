"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { categoryOptions } from "./finance-dialogs";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import {
  HORIZON,
  adjustable,
  baseCents,
  faturaDue,
  firstFaturaMonth,
  owners,
  parseMoney,
  splitCents,
  titleParcelas,
  type AdjustErrors,
  type Card,
  type Owner,
  type Parcela,
  type Titulo,
} from "@/lib/finance";
import { defaultScope, effectiveScope, lastPaid, occurrenceDate, scopeLabel, scopesOf, type EntryValues, type Scope } from "@/lib/entries";
import { formatShort, monthName, type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";
import type { Bem } from "@/lib/wealth";
import type { Ativo } from "@/lib/invest";
import { Select } from "./select";
import { DateField } from "./date-field";
import { MoneyInput } from "./money-input";
import { moneyText } from "@/lib/money-mask";
import { AdjustBlock, adjustToText, readAdjust, type AdjustText } from "./finance-adjust";

export type EditTarget = { tituloId: string; n: number };

type Props = {
  open: boolean;
  onClose: () => void;
  target: EditTarget | null;
  titulos: Titulo[];
  cards: Card[];
  bens: Bem[];
  ativos: Ativo[];
  onSave: (scope: Scope, values: EntryValues) => void;
  onDelete: (scope: Scope) => void;
};

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const toInput = moneyText;

/** Janela de editar ou excluir um lançamento: uma conta, uma parcela ou um mês de uma conta que se repete. */
export function EditEntryDialog(props: Props) {
  const { open, onClose, target, titulos, cards } = props;
  const titulo = target ? titulos.find((t) => t.id === target.tituloId) : undefined;
  const parcela = titulo && target ? titleParcelas(titulo, cards, HORIZON).find((p) => p.n === target.n) : undefined;
  return (
    <Dialog open={open} onClose={onClose} title="Editar lançamento">
      {titulo && parcela && <EditForm key={`${titulo.id}:${parcela.n}`} {...props} t={titulo} p={parcela} />}
    </Dialog>
  );
}

type Errors = { description?: string; amount?: string; count?: string; date?: string };

/** O que a pessoa está mudando, em uma frase, para ela saber o tamanho do estrago antes de salvar. */
function scopeNote(t: Titulo, p: Parcela, scope: Scope, custom: number): string {
  const when = monthName(`${p.competencia}-01`);
  const kept =
    custom > 0
      ? ` ${custom === 1 ? `${t.mode === "mensal" ? "O mês ajustado" : "A parcela ajustada"} à mão continua` : `${t.mode === "mensal" ? "Os" : "As"} ${custom} ${t.mode === "mensal" ? "meses ajustados" : "parcelas ajustadas"} à mão continuam`} como ${custom === 1 ? "estava" : "estavam"}.`
      : "";
  if (t.mode === "mensal") {
    if (scope === "esta") return `Muda só ${when}. Os outros meses ficam como estão.`;
    if (scope === "proximas") return `Muda ${when} e os meses seguintes. O que já passou fica como estava.${kept}`;
    return `Muda todos os meses, os que já passaram também.${kept}`;
  }
  return scope === "esta"
    ? "Muda só esta parcela. As outras seguem o valor da compra."
    : `Muda a compra inteira: valor, parcelas, categoria e responsável de todas as parcelas.${kept}`;
}

function EditForm({ t, p, cards, bens, ativos, onClose, onSave, onDelete }: Props & { t: Titulo; p: Parcela }) {
  const scopes = scopesOf(t.mode);
  // Quantos meses ou parcelas foram ajustados à mão e não acompanham a regra: uma mudança geral não os alcança.
  const custom = (s: Scope) =>
    Object.entries(t.exceptions ?? {}).filter(([k, e]) => !e.skipped && (s === "proximas" ? Number(k) > p.n : s === "todas")).length;
  const [scope, setScope] = useState<Scope>(defaultScope(t.mode, "editar"));
  const how = effectiveScope(t, p.n, scope);
  const parcelado = t.mode === "parcelado";
  const paidCount = lastPaid(t.paid);

  const [description, setDescription] = useState(p.description);
  const [category, setCategory] = useState(p.category);
  const [owner, setOwner] = useState<Owner>(p.owner);
  const [asset, setAsset] = useState(p.asset ?? t.asset ?? bens[0]?.id ?? "");
  const [ativoId, setAtivoId] = useState(t.ativoId ?? "");
  const [cardId, setCardId] = useState(t.cardId ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Desconto, juros e taxa deste pagamento (a conta à vista, ou só esta parcela ou só este mês).
  const [adjOpen, setAdjOpen] = useState(!!p.adj);
  const [adjText, setAdjText] = useState<AdjustText>(() => adjustToText(p.adj));
  const [adjErrors, setAdjErrors] = useState<AdjustErrors>({});
  const [errors, setErrors] = useState<Errors>({});
  const refs = {
    description: useRef<HTMLInputElement>(null),
    amount: useRef<HTMLInputElement>(null),
    count: useRef<HTMLInputElement>(null),
    date: useRef<HTMLInputElement>(null),
  };
  const clear = (key: keyof Errors) => setErrors((e) => ({ ...e, [key]: undefined }));

  // O valor, a data e o número de parcelas dependem de a quem a mudança vale: a uma parcela ou à compra toda.
  const initial = (s: Scope) => {
    const h = effectiveScope(t, p.n, s);
    const dateOf = t.cardId ? occurrenceDate(t, p.n) : p.due;
    return {
      amount: toInput(h === "todas" ? t.cents : baseCents(p)),
      date: h === "esta" ? p.due : h === "proximas" ? dateOf : t.start,
      count: String(t.count),
    };
  };
  const [amount, setAmount] = useState(() => initial(scope).amount);
  const [date, setDate] = useState<ISODate>(() => initial(scope).date);
  const [count, setCount] = useState(() => initial(scope).count);

  function changeScope(s: Scope) {
    const i = initial(s);
    setScope(s);
    setAmount(i.amount);
    setDate(i.date);
    setCount(i.count);
    setErrors({});
  }

  const editsCard = how === "todas" && t.kind === "pagar" && cards.length > 0;
  const card = cards.find((c) => c.id === (editsCard ? cardId : (t.cardId ?? "")));
  // Uma parcela no cartão vence com a fatura: só a compra inteira tem data para mudar.
  const showDate = !(card && how === "esta");
  const showCount = parcelado && how === "todas";
  const isAporte = t.kind === "pagar" && (category === "aporte-reserva" || category === "aporte-investimento");
  const ativoOptions = ativos.filter((a) => (category === "aporte-reserva" ? a.purpose === "reserva" : a.purpose !== "reserva"));
  const cents = parseMoney(amount);
  const adjustShown = adjustable(category) && (t.mode === "avista" || how === "esta");
  const n = Number(count);
  const minCount = Math.max(2, t.from, paidCount);
  const validCount = Number.isInteger(n) && n >= minCount && n <= 60;

  let amountLabel = "Valor";
  let amountHint: string | undefined;
  if (t.mode === "mensal") {
    amountLabel = how === "esta" ? "Valor deste mês" : "Valor de cada mês";
  } else if (parcelado) {
    if (how === "esta") amountLabel = "Valor desta parcela";
    else {
      amountLabel = t.from > 1 ? "Valor das parcelas que faltam" : "Valor total da compra";
      const left = validCount ? n - t.from + 1 : 0;
      amountHint =
        cents && cents > 0 && left > 0
          ? `${left} ${left === 1 ? "parcela" : "parcelas"} de ${cents % left === 0 ? "" : "cerca de "}${brlc(splitCents(cents, left)[left - 1])}.`
          : "Valor que o sistema divide nas parcelas.";
    }
  }

  const dateLabel = card
    ? "Data da compra"
    : parcelado && how !== "esta"
      ? t.from > 1
        ? `Vencimento da parcela ${t.from}`
        : "Vencimento da 1ª parcela"
      : t.mode === "mensal" && how === "todas"
        ? "Primeiro vencimento"
        : t.kind === "receber"
          ? "Data prevista"
          : "Vencimento";
  let dateHint: string | undefined;
  if (card && isDate(date) && showDate) {
    const fm = firstFaturaMonth(card, date);
    dateHint = `${parcelado ? "A 1ª parcela entra" : "Entra"} na fatura de ${monthName(`${fm}-01`)}, com vencimento em ${formatShort(faturaDue(card, fm))}.`;
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!description.trim()) next.description = "Escreva uma descrição, como Condomínio ou Notebook.";
    if (!cents || cents <= 0) next.amount = "Informe o valor, como 1.234,56.";
    if (showCount && !validCount)
      next.count =
        minCount > 2 ? `Use de ${minCount} a 60 parcelas: já há parcelas pagas até a ${paidCount || t.from}.` : "Use de 2 a 60 parcelas.";
    if (showDate && !isDate(date)) next.date = "Escolha uma data.";
    const read = adjustShown && adjOpen ? readAdjust(adjText, t.kind, cents && cents > 0 ? cents : null) : null;
    setAdjErrors(read?.errors ?? {});
    setErrors(next);
    if (next.description) return void refs.description.current?.focus();
    if (next.amount) return void refs.amount.current?.focus();
    if (next.count) return void refs.count.current?.focus();
    if (next.date) return void refs.date.current?.focus();
    if (read && Object.keys(read.errors).length > 0) return;
    onSave(scope, {
      description: description.trim(),
      category,
      owner,
      cents: cents as number,
      date: showDate ? date : p.due,
      count: showCount ? n : undefined,
      cardId: editsCard ? cardId : t.cardId,
      asset,
      ativoId,
      adj: read?.adj,
    });
    onClose();
  }

  // ----- Excluir -----
  const [delScope, setDelScope] = useState<Scope>(defaultScope(t.mode, "excluir"));
  const delHow = effectiveScope(t, p.n, delScope);
  const paidIn = (s: Scope) => {
    const list = titleParcelas(t, cards, HORIZON).filter((x) => (s === "esta" ? x.n === p.n : s === "proximas" ? x.n >= p.n : true));
    return list.filter((x) => x.paidOn).length;
  };
  const paidGone = paidIn(delHow);
  const deleteNote = [
    t.mode === "avista"
      ? "Excluir este lançamento?"
      : t.mode === "mensal"
        ? delHow === "esta"
          ? `Excluir só ${monthName(`${p.competencia}-01`)}? Os outros meses ficam.`
          : delHow === "proximas"
            ? `Excluir ${monthName(`${p.competencia}-01`)} e os meses seguintes? O que já passou fica.`
            : "Excluir todos os meses, os que já passaram também?"
        : delHow === "esta"
          ? "Excluir só esta parcela? As outras ficam."
          : "Excluir a compra inteira, com todas as parcelas?",
    paidGone > 0
      ? ` ${paidGone === 1 ? "Há 1 parcela já paga" : `Há ${paidGone} parcelas já pagas`} nisso, e o pagamento sai do resultado junto${isAporte || t.ativoId ? ", e a compra do aporte no ativo também" : ""}.`
      : "",
  ].join("");

  const deleteBox = (
    <div role="group" aria-label="Excluir lançamento" className="grid gap-3 rounded-xl border border-danger p-4">
      {scopes.length > 0 && (
        <Choice
          className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
          label="Excluir"
          value={delScope}
          onChange={setDelScope}
          options={scopes.map((s) => ({ value: s, label: scopeLabel(t.mode, s) }))}
        />
      )}
      <p className="text-ink">{deleteNote}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="capsule capsule-action"
          onClick={() => {
            onDelete(delScope);
            onClose();
          }}
        >
          {t.mode === "avista" ? "Excluir lançamento" : `Excluir: ${scopeLabel(t.mode, delScope).toLowerCase()}`}
        </button>
        <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
          Voltar
        </button>
      </div>
    </div>
  );

  const mode = t.mode === "avista" ? "À vista" : t.mode === "parcelado" ? `Parcelado em ${t.count}x` : "Todo mês";
  const detail = [
    t.kind === "receber" ? "A receber" : "A pagar",
    mode,
    t.mode === "avista" ? "" : p.count ? `parcela ${p.n} de ${p.count}` : `mês de ${monthName(`${p.competencia}-01`)}`,
    p.paidOn ? `${t.kind === "receber" ? "recebido" : "pago"} em ${formatShort(p.paidOn)}` : `vence em ${formatShort(p.due)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <FormFrame
      title="Editar lançamento"
      submitLabel="Salvar lançamento"
      onClose={onClose}
      onSubmit={submit}
      extra={
        !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir lançamento
          </button>
        ) : undefined
      }
    >
      {confirmDelete && deleteBox}

      <p className="label -mt-2">{detail}</p>

      {scopes.length > 0 && (
        <Group label="Aplicar a">
          <Choice
            className="max-w-full justify-self-start !flex-wrap !rounded-3xl"
            label="Aplicar a"
            value={scope}
            onChange={changeScope}
            options={scopes.map((s) => ({ value: s, label: scopeLabel(t.mode, s) }))}
          />
          <span className="label" data-scope-note>
            {scopeNote(t, p, how, custom(how))}
          </span>
        </Group>
      )}

      <Field label="Descrição" error={errors.description}>
        <input
          ref={refs.description}
          className="input"
          value={description}
          maxLength={80}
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
            {categoryOptions(t.kind)}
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
              : "O aporte pago vira uma compra nesse ativo, ao preço do dia."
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

      <Field label={amountLabel} error={errors.amount} hint={amountHint}>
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

      {adjustShown && (
        <AdjustBlock
          kind={t.kind}
          base={cents && cents > 0 ? cents : null}
          open={adjOpen}
          setOpen={setAdjOpen}
          text={adjText}
          setText={setAdjText}
          errors={adjErrors}
          clearError={(key) => setAdjErrors((e) => ({ ...e, [key]: undefined }))}
        />
      )}

      {showCount && (
        <Field
          label="Número de parcelas"
          error={errors.count}
          hint={paidCount > 0 ? `Já há parcelas pagas até a ${paidCount}.` : undefined}
        >
          <input
            ref={refs.count}
            type="number"
            inputMode="numeric"
            min={minCount}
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

      {editsCard && (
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

      {showDate ? (
        <Field label={dateLabel} error={errors.date} hint={dateHint}>
          <DateField
            ref={refs.date}
            value={date}
            onChange={(v) => {
              setDate(v);
              clear("date");
            }}
          />
        </Field>
      ) : (
        <p className="label">
          No {card?.name}, a parcela vence com a fatura, em {formatShort(p.due)}. Para mudar a data, aplique a todas as parcelas.
        </p>
      )}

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
