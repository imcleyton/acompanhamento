"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, X } from "lucide-react";
import { Card, CardTitle } from "./ui";
import { Field } from "./dialog";
import { Money, useMoney } from "./trading-bits";
import { formatLong, formatShort, type ISODate } from "@/lib/dates";
import { money, qtyFmt } from "@/lib/format";
import {
  dayTotals,
  liquido,
  mercadoOf,
  moedaOf,
  NO_ATIVO,
  NO_SETUP,
  resultado,
  sortLancs,
  type DayNote,
  type Lanc,
  type Scope,
} from "@/lib/trading";
import { DateField } from "./date-field";

/** Uma linha de lançamento, usada no Diário e em Operações. */
export function LancRow({
  l,
  withDate = false,
  onEdit,
  onRemove,
}: {
  l: Lanc;
  withDate?: boolean;
  onEdit: (l: Lanc) => void;
  onRemove: (l: Lanc) => void;
}) {
  const cur = moedaOf(l);
  const usdc = (v: number) => money(cur, v);
  const what = `${l.ativo.trim() || NO_ATIVO}, ${formatShort(l.date)}${l.time ? ` às ${l.time}` : ""}`;
  const detail =
    l.kind === "operacao"
      ? `${l.dir === "venda" ? "Venda" : "Compra"} de ${qtyFmt(l.qty)}`
      : `${qtyFmt(l.qty)} ${l.qty === 1 ? "operação" : "operações"}`;
  return (
    <li
      data-lanc={l.id}
      className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-3 border-t border-edge px-4 py-3 first:border-t-0 sm:px-5"
    >
      <div className="min-w-0">
        <p className="text-ink">
          {l.ativo.trim() || NO_ATIVO} · {l.setup.trim() || NO_SETUP}
        </p>
        <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            {withDate && `${formatShort(l.date)} · `}
            {l.kind === "operacao" ? (l.time ? `${l.time} · ` : "") : "Dia todo · "}
            {detail}
          </span>
          <span className="chip">{l.kind === "operacao" ? "Operação" : "Resumo do dia"}</span>
          {mercadoOf(l) === "brasil" && <span className="chip chip-accent">Brasil</span>}
          {l.plano === true && <span className="chip chip-success">Seguiu o plano</span>}
          {l.plano === false && <span className="chip chip-warning">Fora do plano</span>}
        </p>
        <p className="label mt-1">
          Bruto {usdc(l.bruto)}
          {l.taxas > 0 && ` · taxas −${usdc(l.taxas)}`}
          {l.mesa > 0 && ` · mesa −${usdc(l.mesa)}`}
          {l.risco ? ` · risco ${usdc(l.risco)}` : ""}
        </p>
        {l.note && <p className="mt-1 text-sm text-body">{l.note}</p>}
      </div>
      <div className="text-right">
        <Money cents={resultado(l)} cur={cur} />
        <p className="label mt-0.5 whitespace-nowrap">Líquido {usdc(liquido(l))}</p>
      </div>
      <div className="flex items-start gap-1">
        <button
          type="button"
          className="rounded-md p-1 text-muted hover:text-ink"
          aria-label={`Editar lançamento de ${what}`}
          onClick={() => onEdit(l)}
        >
          <Pencil size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="rounded-md p-1 text-muted hover:text-danger"
          aria-label={`Remover lançamento de ${what}`}
          onClick={() => onRemove(l)}
        >
          <X size={18} aria-hidden />
        </button>
      </div>
    </li>
  );
}

const emptyNote = (date: ISODate): DayNote => ({ date, plano: "", revisao: "", acertos: "", erros: "" });

function NoteForm({ note, initial, onSave }: { note: DayNote; initial: DayNote; onSave: (n: DayNote) => void }) {
  const [draft, setDraft] = useState(initial);
  const dirty =
    draft.plano !== note.plano || draft.revisao !== note.revisao || draft.acertos !== note.acertos || draft.erros !== note.erros;
  const set = (k: "plano" | "revisao" | "acertos" | "erros") => (v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const area = (k: "plano" | "revisao" | "acertos" | "erros", label: string, placeholder: string) => (
    <Field label={label}>
      <textarea
        className="input !h-24 py-2"
        value={draft[k]}
        maxLength={600}
        placeholder={placeholder}
        onChange={(e) => set(k)(e.target.value)}
      />
    </Field>
  );
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {area("plano", "Plano do dia", "O que você vai operar e as regras de hoje")}
        {area("revisao", "Revisão do dia", "Como foi, em poucas palavras")}
        {area("acertos", "O que fiz bem", "O que repetir")}
        {area("erros", "O que errei", "O que corrigir")}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="capsule capsule-action" disabled={!dirty}>
          Salvar anotações
        </button>
        {dirty && <span className="label">Há alterações não salvas.</span>}
      </div>
    </form>
  );
}

/** Diário: um dia por vez, com o que foi lançado e as anotações de plano e revisão. */
export function DiaryTab({
  scope,
  notes,
  day,
  setDay,
  today,
  onNew,
  onEdit,
  onRemove,
  onNote,
  draft,
}: {
  /** O recorte do mercado escolhido: os totais vêm convertidos para a moeda da visão e as linhas mostram cada lançamento como foi feito. */
  scope: Scope;
  notes: DayNote[];
  day: ISODate;
  setDay: (d: ISODate) => void;
  today: ISODate;
  onNew: (d: ISODate) => void;
  onEdit: (l: Lanc) => void;
  onRemove: (l: Lanc) => void;
  onNote: (n: DayNote) => void;
  /** Anotações que não foram gravadas: o formulário do mesmo dia continua com esse texto, para tentar de novo. */
  draft?: DayNote | null;
}) {
  const m = useMoney();
  const operated = [...new Set(scope.lancs.map((l) => l.date))].sort();
  const prev = [...operated].reverse().find((d) => d < day);
  const next = operated.find((d) => d > day);
  const dayLancs = sortLancs(scope.rawLancs.filter((l) => l.date === day));
  const dayCustos = scope.rawCustos.filter((c) => c.date === day);
  const total = dayTotals(scope.lancs.filter((l) => l.date === day))[0];
  const note = notes.find((n) => n.date === day) ?? emptyNote(day);

  return (
    <div className="grid gap-4">
      <div className="card !p-4 sm:!p-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="capsule !h-9 !w-9 !p-0"
            aria-label="Dia operado anterior"
            disabled={!prev}
            onClick={() => prev && setDay(prev)}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="capsule !h-9 !w-9 !p-0"
            aria-label="Próximo dia operado"
            disabled={!next || next > today}
            onClick={() => next && setDay(next)}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
          <label className="flex items-center gap-2">
            <span className="label">Dia</span>
            <DateField className="!h-9 !w-auto" value={day} max={today} onChange={(v) => v && v <= today && setDay(v)} />
          </label>
          {day !== today && (
            <button type="button" className="capsule" onClick={() => setDay(today)}>
              Hoje
            </button>
          )}
          <button type="button" className="capsule capsule-action sm:ml-auto" onClick={() => onNew(day)}>
            <Plus size={16} aria-hidden />
            Lançar neste dia
          </button>
        </div>
        <p className="label mt-3" aria-live="polite" data-day-label>
          {formatLong(day)}
        </p>
      </div>

      <Card>
        <CardTitle
          title="Lançamentos do dia"
          hint={dayLancs.length ? `${dayLancs.length} ${dayLancs.length === 1 ? "lançamento" : "lançamentos"}` : undefined}
        />
        {dayLancs.length === 0 ? (
          <p className="text-body" data-empty-day>
            Nada lançado neste dia. Use Lançar neste dia para registrar o resultado.
          </p>
        ) : (
          <>
            {total && (
              <dl data-day-total className="mb-4 grid grid-cols-1 gap-x-6 gap-y-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="label">Resultado</dt>
                  <dd className="text-[18px] leading-7 sm:text-[20px]">
                    <Money cents={total.resultado} />
                  </dd>
                </div>
                <div>
                  <dt className="label">Parte da mesa</dt>
                  <dd className="text-[18px] leading-7 tabular-nums sm:text-[20px]">{total.mesa > 0 ? `−${m.c(total.mesa)}` : m.c(0)}</dd>
                </div>
                <div>
                  <dt className="label">Líquido do dia</dt>
                  <dd className="text-[18px] leading-7 sm:text-[20px]">
                    <Money cents={total.liquido} />
                  </dd>
                </div>
                <div>
                  <dt className="label">Operações</dt>
                  <dd className="text-[18px] leading-7 tabular-nums sm:text-[20px]">{total.ops}</dd>
                </div>
              </dl>
            )}
            <ul className="-mx-6 overflow-hidden border-t border-edge">
              {dayLancs.map((l) => (
                <LancRow key={l.id} l={l} onEdit={onEdit} onRemove={onRemove} />
              ))}
            </ul>
          </>
        )}
        {dayCustos.length > 0 && (
          <p className="label mt-3">
            Custo da mesa neste dia: {dayCustos.map((c) => `${c.label} (${money(moedaOf(c), c.cents)})`).join(", ")}. Ele abate o líquido do
            mês, não o do dia.
          </p>
        )}
      </Card>

      <Card>
        <CardTitle title="Anotações do dia" hint="plano antes, revisão depois" />
        <NoteForm
          key={day + JSON.stringify(note) + (draft?.date === day ? JSON.stringify(draft) : "")}
          note={note}
          initial={draft?.date === day ? draft : note}
          onSave={onNote}
        />
      </Card>
    </div>
  );
}
