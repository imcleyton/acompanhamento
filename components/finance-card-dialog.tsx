"use client";

import { useRef, useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { owners, type Card, type Owner } from "@/lib/finance";
import { newId } from "@/lib/ids";

type Props = {
  open: boolean;
  onClose: () => void;
  /** O cartão que está sendo editado; sem ele, a janela cadastra um novo. */
  card: Card | null;
  /** Quantos lançamentos usam o cartão: com algum, ele não pode ser excluído. */
  uses: number;
  onSave: (card: Card) => void;
  onDelete: (card: Card) => void;
};

/** Cadastro de cartão: nome, de quem é e os dois dias que definem a fatura. */
export function CardDialog(props: Props) {
  const { open, onClose, card } = props;
  return (
    <Dialog open={open} onClose={onClose} title={card ? "Editar cartão" : "Novo cartão"}>
      <CardForm key={card?.id ?? "novo"} {...props} />
    </Dialog>
  );
}

type Errors = { name?: string; closing?: string; due?: string };

const day = (text: string) => {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
};

function CardForm({ card, uses, onClose, onSave, onDelete }: Props) {
  const [name, setName] = useState(card?.name ?? "");
  const [owner, setOwner] = useState<Owner>(card?.owner ?? "Casa");
  const [closing, setClosing] = useState(card ? String(card.closingDay) : "");
  const [due, setDue] = useState(card ? String(card.dueDay) : "");
  const [errors, setErrors] = useState<Errors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const closingRef = useRef<HTMLInputElement>(null);
  const dueRef = useRef<HTMLInputElement>(null);
  const clear = (key: keyof Errors) => setErrors((e) => ({ ...e, [key]: undefined }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.name = "Escreva o nome do cartão, como Nubank ou Itaú Visa.";
    if (day(closing) === null) next.closing = "Informe o dia do mês em que a fatura fecha, de 1 a 31.";
    if (day(due) === null) next.due = "Informe o dia do mês em que a fatura vence, de 1 a 31.";
    setErrors(next);
    if (next.name) return void nameRef.current?.focus();
    if (next.closing) return void closingRef.current?.focus();
    if (next.due) return void dueRef.current?.focus();
    onSave({ id: card?.id ?? newId("c"), name: name.trim(), owner, closingDay: day(closing) as number, dueDay: day(due) as number });
    onClose();
  }

  return (
    <FormFrame
      title={card ? "Editar cartão" : "Novo cartão"}
      submitLabel={card ? "Salvar cartão" : "Adicionar cartão"}
      onClose={onClose}
      onSubmit={submit}
      extra={
        card && uses === 0 && !confirmDelete ? (
          <button type="button" className="capsule" onClick={() => setConfirmDelete(true)}>
            Excluir cartão
          </button>
        ) : undefined
      }
    >
      {card && confirmDelete && (
        <div role="group" aria-label="Excluir cartão" className="grid gap-3 rounded-xl border border-danger p-4">
          <p className="text-ink">Excluir o cartão {card.name}? Ele não tem nenhum lançamento.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="capsule capsule-action"
              onClick={() => {
                onDelete(card);
                onClose();
              }}
            >
              Excluir cartão
            </button>
            <button type="button" className="capsule" onClick={() => setConfirmDelete(false)}>
              Voltar
            </button>
          </div>
        </div>
      )}
      {card && uses > 0 && (
        <p className="label">
          Este cartão tem {uses} {uses === 1 ? "lançamento" : "lançamentos"}. Para excluí-lo, exclua ou mude os lançamentos antes. Mudar os
          dias muda as faturas deles.
        </p>
      )}
      <Field label="Nome" error={errors.name}>
        <input
          ref={nameRef}
          className="input"
          value={name}
          maxLength={60}
          placeholder="Ex.: Nubank"
          onChange={(e) => {
            setName(e.target.value);
            clear("name");
          }}
        />
      </Field>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        <Field label="Dia em que a fatura fecha" error={errors.closing} hint="As compras até esse dia entram na fatura que fecha nele.">
          <input
            ref={closingRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="input"
            value={closing}
            onChange={(e) => {
              setClosing(e.target.value);
              clear("closing");
            }}
          />
        </Field>
        <Field label="Dia em que a fatura vence" error={errors.due}>
          <input
            ref={dueRef}
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="input"
            value={due}
            onChange={(e) => {
              setDue(e.target.value);
              clear("due");
            }}
          />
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
    </FormFrame>
  );
}
