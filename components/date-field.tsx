"use client";

import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useAgenda } from "./agenda-store";
import { useMoneyToday } from "./money-today";
import { Popover } from "./popover";
import { addDays, addMonths, weekday, type ISODate } from "@/lib/dates";
import {
  clampDate,
  formatDateText,
  formatMonthText,
  inRange,
  isRealDate,
  isRealMonth,
  maskDateText,
  maskMonthText,
  monthGrid,
  parseDateText,
  parseMonthText,
  shiftMonth,
  weekdayInitials,
} from "@/lib/calendar";

/**
 * Campo de data e de mês do sistema, no lugar do <input type="date"> e <input type="month"> do navegador.
 * Digita-se "dd/mm/aaaa" (as barras entram sozinhas, e colar "2027-03-10" também vale) ou escolhe-se no calendário.
 * O valor que sai é o mesmo de antes ("2027-03-10", "2027-03"), vazio enquanto a data não está completa.
 * O calendário não deixa escolher dia fora do mínimo e do máximo; digitado, o formulário é quem avisa.
 */

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} de ${MONTHS[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;

type Common = {
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  /** Mostra "Limpar" no calendário (campos que podem ficar vazios). */
  clearable?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  ref?: Ref<HTMLInputElement>;
};

// ---------------------------------------------------------------- campo (partilhado entre dia e mês)

type Kind = "date" | "month";

function Shell({
  kind,
  value,
  onChange,
  min,
  max,
  className = "",
  disabled,
  id,
  name,
  clearable,
  placeholder,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ref,
}: Common & { kind: Kind; value: string; onChange: (v: string) => void; min?: string; max?: string }) {
  const { today: roadmapToday } = useAgenda();
  const today = useMoneyToday() ?? roadmapToday;
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);

  const isDate = kind === "date";
  const format = isDate ? formatDateText : formatMonthText;
  const mask = isDate ? maskDateText : maskMonthText;
  const parse = isDate ? parseDateText : parseMonthText;
  const real = isDate ? isRealDate : isRealMonth;

  const [text, setText] = useState(() => format(value));
  const [open, setOpen] = useState(false);
  const lastEmitted = useRef(value);

  // O texto acompanha o valor quando ele muda por fora (outro botão, "Hoje", limpar). O que a própria pessoa digitou não volta.
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(format(value));
    }
  }, [value, format]);

  const emit = useCallback(
    (v: string) => {
      lastEmitted.current = v;
      onChange(v);
    },
    [onChange],
  );

  const onText = (raw: string) => {
    const t = raw.trim();
    const full = /^\d{4}-\d{2}(-\d{2})?$/.test(t);
    const next = full ? format(t) || mask(raw) : mask(raw);
    const parsed = parse(next) ?? (full ? parse(t) : null);
    if (parsed) {
      // Data fora do mínimo e do máximo fica como foi escrita: o formulário avisa, e o calendário não deixa escolher.
      setText(format(parsed));
      emit(parsed);
    } else {
      setText(next);
      emit("");
    }
  };

  const onBlur = () => {
    // Texto pela metade, ou que o formulário não aceitou, não fica: volta ao valor que está valendo.
    if (text !== format(value)) setText(format(value));
  };

  const pick = (v: string) => {
    setOpen(false);
    setText(format(v));
    emit(v);
    input.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && e.altKey) {
      e.preventDefault();
      if (!disabled) setOpen(true);
    }
  };

  return (
    <>
      <div ref={shell} className={`field-shell ${className}`}>
        <input
          ref={input}
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder ?? (isDate ? "dd/mm/aaaa" : "mm/aaaa")}
          style={{ width: isDate ? "10.5ch" : "7.5ch" }}
          value={text}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-iso={value}
          onChange={(e) => onText(e.target.value)}
          onBlur={onBlur}
          onKeyDown={onKey}
        />
        <button
          type="button"
          className="field-icon"
          aria-label={isDate ? "Abrir o calendário" : "Escolher o mês"}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
        >
          <CalendarDays size={18} aria-hidden />
        </button>
      </div>
      <Popover
        anchor={shell}
        open={open}
        onClose={() => {
          setOpen(false);
          input.current?.focus();
        }}
        label={isDate ? "Escolher a data" : "Escolher o mês"}
        id={`${uid}-calendario`}
        minWidth={isDate ? 296 : 272}
        matchWidth={false}
      >
        <Calendar kind={kind} value={value} min={min} max={max} today={today} clearable={clearable} onPick={pick} />
      </Popover>
    </>
  );
}

// ---------------------------------------------------------------- calendário

function Calendar({
  kind,
  value,
  min,
  max,
  today,
  clearable,
  onPick,
}: {
  kind: Kind;
  value: string;
  min?: string;
  max?: string;
  today: ISODate;
  clearable?: boolean;
  onPick: (v: string) => void;
}) {
  const isDate = kind === "date";
  const start = isDate ? clampDate(isRealDate(value) ? value : today, min, max) : isRealMonth(value) ? value : today.slice(0, 7);
  const [mode, setMode] = useState<"days" | "months">(isDate ? "days" : "months");
  const [view, setView] = useState(start.slice(0, 7)); // mês (ou ano) em exibição
  const [focus, setFocus] = useState<ISODate>(isDate ? start : `${start}-01`);
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Ao abrir, o foco vai para o dia (ou mês) marcado, para o teclado seguir daí.
  useEffect(() => {
    const el =
      box.current?.querySelector<HTMLElement>("[data-focus='true']:not([disabled])") ??
      box.current?.querySelector<HTMLElement>("button:not([disabled])");
    el?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!moved.current) return;
    box.current?.querySelector<HTMLElement>("[data-focus='true']:not([disabled])")?.focus({ preventScroll: true });
  }, [focus, view, mode]);

  const go = (d: ISODate) => {
    moved.current = true;
    const fitted = clampDate(d, min, max);
    setFocus(fitted);
    setView(fitted.slice(0, 7));
  };
  const goMonth = (ym: string) => {
    moved.current = true;
    setView(ym);
    setFocus(`${ym}-01`);
  };

  const onDayKey = (e: KeyboardEvent<HTMLElement>) => {
    const step: Record<string, () => ISODate> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
      Home: () => addDays(focus, -weekday(focus)),
      End: () => addDays(focus, 6 - weekday(focus)),
    };
    const f = step[e.key];
    if (f) {
      e.preventDefault();
      go(f());
    }
  };
  const onMonthKey = (e: KeyboardEvent<HTMLElement>) => {
    const f = focus.slice(0, 7);
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    if (e.key in step) {
      e.preventDefault();
      moved.current = true;
      const next = shiftMonth(f, step[e.key]);
      setView(next.slice(0, 4) + "-01");
      setFocus(`${next}-01`);
    }
  };

  const year = Number(view.slice(0, 4));
  const monthOk = (ym: string) => inRange(`${ym}-01`, min && `${min.slice(0, 7)}-01`, max && `${max.slice(0, 7)}-01`);
  const prevMonth = shiftMonth(view, -1);
  const nextMonth = shiftMonth(view, 1);
  const monthsOnly = !isDate;

  return (
    <div ref={box} className="cal">
      <div className="cal-nav">
        <button
          type="button"
          className="field-icon"
          aria-label={mode === "days" ? "Mês anterior" : "Ano anterior"}
          disabled={mode === "days" ? !!min && `${prevMonth}-31` < min : !!min && `${year - 1}-12-31` < min}
          onClick={() => (mode === "days" ? goMonth(prevMonth) : setView(`${year - 1}-01`))}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="cal-title"
          aria-live="polite"
          aria-label={mode === "days" ? `${monthLabel(view)}, escolher mês e ano` : `Ano ${year}`}
          disabled={monthsOnly}
          onClick={() => setMode(mode === "days" ? "months" : "days")}
          style={monthsOnly ? { cursor: "default" } : undefined}
        >
          {mode === "days" ? monthLabel(view).replace(/^./, (c) => c.toUpperCase()) : year}
        </button>
        <button
          type="button"
          className="field-icon"
          aria-label={mode === "days" ? "Próximo mês" : "Próximo ano"}
          disabled={mode === "days" ? !!max && `${nextMonth}-01` > max : !!max && `${year + 1}-01-01` > max}
          onClick={() => (mode === "days" ? goMonth(nextMonth) : setView(`${year + 1}-01`))}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>

      {mode === "days" ? (
        <div role="group" aria-label={monthLabel(view)}>
          <div className="cal-grid" aria-hidden>
            {weekdayInitials.map((w, i) => (
              <span key={i} className="cal-head">
                {w}
              </span>
            ))}
          </div>
          <div className="cal-grid">
            {monthGrid(view).map((d) => {
              const out = d.slice(0, 7) !== view;
              const ok = inRange(d, min, max);
              return (
                <button
                  key={d}
                  type="button"
                  className="cal-day"
                  aria-label={dayLabel(d)}
                  aria-pressed={d === value}
                  aria-current={d === today ? "date" : undefined}
                  data-out={out}
                  data-today={d === today}
                  data-focus={d === focus}
                  data-date={d}
                  disabled={!ok}
                  tabIndex={d === focus ? 0 : -1}
                  onKeyDown={onDayKey}
                  onClick={() => onPick(d)}
                >
                  {Number(d.slice(8, 10))}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="cal-months" role="group" aria-label={`Meses de ${year}`}>
          {MONTHS.map((m, i) => {
            const ym = `${year}-${String(i + 1).padStart(2, "0")}`;
            return (
              <button
                key={ym}
                type="button"
                className="cal-month"
                aria-label={monthLabel(ym)}
                aria-pressed={isDate ? ym === value.slice(0, 7) : ym === value}
                data-today={ym === today.slice(0, 7)}
                data-focus={`${ym}-01` === focus}
                data-month={ym}
                disabled={!monthOk(ym)}
                tabIndex={`${ym}-01` === focus ? 0 : -1}
                onKeyDown={onMonthKey}
                onClick={() => {
                  if (isDate) {
                    setMode("days");
                    goMonth(ym);
                  } else onPick(ym);
                }}
              >
                {m.slice(0, 3)}
              </button>
            );
          })}
        </div>
      )}

      <div className="cal-foot">
        {clearable ? (
          <button type="button" className="cal-link" onClick={() => onPick("")}>
            Limpar
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="cal-link"
          disabled={isDate ? !inRange(today, min, max) : !monthOk(today.slice(0, 7))}
          onClick={() => onPick(isDate ? today : today.slice(0, 7))}
        >
          {isDate ? "Hoje" : "Este mês"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- os dois campos

/** Dia: valor "2027-03-10". */
export function DateField({
  value,
  onChange,
  min,
  max,
  ...rest
}: Common & { value: string; onChange: (value: string) => void; min?: string; max?: string }) {
  return <Shell kind="date" value={value} onChange={onChange} min={min} max={max} {...rest} />;
}

/** Mês: valor "2027-03". */
export function MonthField({
  value,
  onChange,
  min,
  max,
  ...rest
}: Common & { value: string; onChange: (value: string) => void; min?: string; max?: string }) {
  return <Shell kind="month" value={value} onChange={onChange} min={min} max={max} {...rest} />;
}
