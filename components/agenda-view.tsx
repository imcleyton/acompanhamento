"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSavedFilters } from "./use-saved-filters";
import { ChevronLeft, ChevronRight, Circle, CircleCheck, Pencil, Plus, Target, Users } from "lucide-react";
import { PageHeader } from "./page-header";
import { Card, CardTitle, PillarTag, Progress } from "./ui";
import { Choice } from "./choice";
import { useCompletion } from "./task-completion";
import { TaskDialog, type Scope, type TaskValues } from "./task-dialog";
import { useAgenda } from "./agenda-store";
import { people, pillarColor, type Person, type Task } from "@/lib/mock";
import { fmtH, pillars, sumHours } from "@/lib/tasks";
import { findGoal, goalLabel } from "@/lib/initiatives";
import {
  addDays,
  addMonths,
  dayNumber,
  dayShort,
  daysBetween,
  diffDays,
  endOfMonth,
  endOfWeek,
  formatLong,
  formatMonthYear,
  formatRange,
  monthName,
  monthShort,
  startOfMonth,
  startOfWeek,
  weekday,
  type ISODate,
} from "@/lib/dates";
import { OwnerChip } from "./avatar";
import { useNameOf } from "./profile-provider";
import { DateField } from "./date-field";

type Mode = "dia" | "semana" | "mes" | "periodo";
type OwnerFilter = Person | "Todos";
type Range = { from: ISODate; to: ISODate };

const modes: { value: Mode; label: string }[] = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
  { value: "periodo", label: "Período" },
];

const hoursTitle: Record<Mode, string> = {
  dia: "Horas do dia",
  semana: "Horas da semana",
  mes: "Horas do mês",
  periodo: "Horas do período",
};

const stepLabels: Record<Exclude<Mode, "periodo">, [string, string]> = {
  dia: ["Dia anterior", "Próximo dia"],
  semana: ["Semana anterior", "Próxima semana"],
  mes: ["Mês anterior", "Próximo mês"],
};

function rangeOf(mode: Mode, anchor: ISODate, custom: Range): Range {
  if (mode === "dia") return { from: anchor, to: anchor };
  if (mode === "semana") return { from: startOfWeek(anchor), to: endOfWeek(anchor) };
  if (mode === "mes") return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
}

export function AgendaView() {
  const { tasks, initiatives, viewer, today, addTasks, updateTasks, removeTasks } = useAgenda();
  const partner = people.find((p) => p !== viewer) ?? viewer;
  const nameOf = useNameOf();
  const [mode, setMode] = useState<Mode>("semana");
  const [anchor, setAnchor] = useState<ISODate>(today);
  const [custom, setCustom] = useState<Range>({ from: startOfWeek(today), to: endOfWeek(today) });
  // O responsável abre em "Minhas e da casa" (as suas mais as que a casa compartilha) e fica guardado no navegador.
  // O valor guardado segue "Todos", para quem já tinha esse filtro salvo. A data e a visão (dia, semana, mês) sempre abrem em hoje.
  const [savedFilters, setSavedFilters] = useSavedFilters("agenda", { owner: "Todos" } as Record<string, string>, {
    owner: ["Todos", viewer, partner],
  });
  const owner = savedFilters.owner as OwnerFilter;
  const setOwnerFilter = (o: OwnerFilter) => setSavedFilters({ owner: o });
  // A janela de tarefa: aberta para criar (`"nova"`) ou para editar uma tarefa.
  const [dialog, setDialog] = useState<"nova" | Task | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  const range = rangeOf(mode, anchor, custom);
  const visible = tasks.filter((t) => (owner === "Todos" || t.owner === owner) && t.date >= range.from && t.date <= range.to);
  const hours = sumHours(visible);
  const planned = pillars.reduce((s, p) => s + hours[p].planned, 0);
  const done = pillars.reduce((s, p) => s + hours[p].done, 0);

  const byDate = new Map<ISODate, Task[]>();
  for (const t of visible) {
    const list = byDate.get(t.date);
    if (list) list.push(t);
    else byDate.set(t.date, [t]);
  }
  // Dia e semana mostram todos os dias, até os vazios. Mês e período só os dias com tarefa.
  const listed = mode === "dia" || mode === "semana" ? daysBetween(range.from, range.to) : [...byDate.keys()].sort();
  const spansMonths = range.from.slice(0, 7) !== range.to.slice(0, 7);
  const showOwner = owner === "Todos";

  const subtitle =
    mode === "dia"
      ? formatLong(anchor)
      : mode === "semana"
        ? `Semana de ${formatRange(range.from, range.to)}`
        : mode === "mes"
          ? formatMonthYear(anchor)
          : `Período de ${formatRange(range.from, range.to)}`;

  const scope =
    owner === "Todos"
      ? "Suas tarefas e as da casa"
      : owner === viewer
        ? "Suas tarefas"
        : `Tarefas de ${nameOf(owner)} compartilhadas com você`;

  function step(dir: 1 | -1) {
    if (mode === "dia") setAnchor(addDays(anchor, dir));
    else if (mode === "semana") setAnchor(addDays(anchor, 7 * dir));
    else if (mode === "mes") setAnchor(addMonths(anchor, dir));
  }

  function changeMode(next: Mode) {
    if (next === "periodo") setCustom(range);
    setMode(next);
  }

  const { toggle, dialog: quantityDialog } = useCompletion(setNotice);

  function show(dates: ISODate[]) {
    // Leva a visão até a primeira tarefa e abre o filtro se ele a esconderia.
    const first = dates[0];
    const last = dates[dates.length - 1];
    if (mode === "periodo") setCustom((c) => ({ from: first < c.from ? first : c.from, to: last > c.to ? last : c.to }));
    else setAnchor(first);
  }

  function createTask(v: TaskValues, dates: ISODate[]) {
    const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const series = dates.length > 1 ? `s-${stamp}` : undefined;
    const list: Task[] = dates.map((date, i) => ({
      id: `n-${stamp}-${i}`,
      title: v.title,
      pillar: v.pillar,
      date,
      hours: v.hours,
      owner: v.owner,
      shared: v.shared,
      done: false,
      ...(v.link ? { link: v.link } : {}),
      ...(v.amount ? { amount: v.amount } : {}),
      ...(series ? { series } : {}),
    }));
    addTasks(list);
    show(dates);
    if (owner !== "Todos" && owner !== v.owner) setOwnerFilter("Todos");
    setNotice(
      list.length === 1
        ? `Tarefa adicionada para ${nameOf(v.owner)} em ${formatRange(dates[0], dates[0])}.`
        : `${list.length} tarefas adicionadas para ${nameOf(v.owner)}, de ${formatRange(dates[0], dates[dates.length - 1])}.`,
    );
  }

  /** As tarefas que uma mudança alcança: só a escolhida, ou ela e as próximas da série. */
  function scopeIds(t: Task, scope: Scope) {
    return scope === "series" && t.series ? tasks.filter((x) => x.series === t.series && x.date >= t.date).map((x) => x.id) : [t.id];
  }

  function saveTask(t: Task, v: TaskValues, scope: Scope) {
    const ids = scopeIds(t, scope);
    const delta = diffDays(t.date, v.date);
    updateTasks(ids, (x) => {
      const { link: _l, amount: _a, ...rest } = x;
      return {
        ...rest,
        title: v.title,
        hours: v.hours,
        pillar: v.pillar,
        owner: v.owner,
        shared: v.shared,
        date: delta === 0 ? x.date : addDays(x.date, delta),
        ...(v.link ? { link: v.link } : {}),
        ...(v.amount ? { amount: v.amount } : {}),
      };
    });
    setAnchor(v.date);
    if (owner !== "Todos" && owner !== v.owner) setOwnerFilter("Todos");
    setNotice(ids.length > 1 ? `${ids.length} tarefas atualizadas.` : "Tarefa atualizada.");
  }

  function deleteTask(t: Task, scope: Scope) {
    const ids = scopeIds(t, scope);
    removeTasks(ids);
    setNotice(ids.length > 1 ? `${ids.length} tarefas excluídas.` : "Tarefa excluída.");
  }

  const defaultDate = today >= range.from && today <= range.to ? today : range.from;

  return (
    <>
      <PageHeader title="Agenda" subtitle={subtitle}>
        <button type="button" className="capsule capsule-action" onClick={() => setDialog("nova")}>
          <Plus size={16} aria-hidden />
          Nova tarefa
        </button>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        {mode !== "periodo" ? (
          <div className="flex items-center gap-2">
            <button type="button" className="capsule !w-9 !px-0" aria-label={stepLabels[mode][0]} onClick={() => step(-1)}>
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" className="capsule !w-9 !px-0" aria-label={stepLabels[mode][1]} onClick={() => step(1)}>
              <ChevronRight size={18} aria-hidden />
            </button>
            <button type="button" className="capsule" onClick={() => setAnchor(today)}>
              Hoje
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2">
              <span className="label w-8">De</span>
              <DateField className="!h-9 !w-auto" value={custom.from} onChange={(v) => v && setCustom((c) => ({ ...c, from: v }))} />
            </label>
            <label className="flex items-center gap-2">
              <span className="label w-8">até</span>
              <DateField className="!h-9 !w-auto" value={custom.to} onChange={(v) => v && setCustom((c) => ({ ...c, to: v }))} />
            </label>
          </div>
        )}

        <Choice label="Visualização" value={mode} onChange={changeMode} options={modes} />

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">
          <span className="label">Responsável</span>
          <Choice
            className="max-w-full !flex-wrap !rounded-3xl"
            label="Responsável"
            value={owner}
            onChange={setOwnerFilter}
            options={[
              { value: "Todos", label: "Minhas e da casa" },
              { value: viewer, label: nameOf(viewer) },
              { value: partner, label: nameOf(partner) },
            ]}
          />
        </div>
      </div>

      <p role="status" className={notice ? "label mb-4 text-body" : "sr-only"}>
        {notice}
      </p>

      <div className="grid grid-cols-12 items-start gap-4">
        <Card className="col-span-12 lg:col-span-4">
          <CardTitle title={hoursTitle[mode]} hint={`${fmtH(done)} de ${fmtH(planned)} h`} />
          <p className="label -mt-2 mb-4">{scope}</p>
          <ul className="space-y-5">
            {pillars.map((p) => (
              <li key={p}>
                <div className="mb-2 flex items-center justify-between">
                  <PillarTag pillar={p} />
                  <span className="text-sm tabular-nums text-body">
                    {fmtH(hours[p].done)} de {fmtH(hours[p].planned)} h
                  </span>
                </div>
                <Progress value={(hours[p].done / (hours[p].planned || 1)) * 100} label={`Horas de ${p}`} />
              </li>
            ))}
          </ul>
          <p className="label mt-5">As horas vêm da soma das tarefas marcadas como feitas.</p>
        </Card>

        <Card className="col-span-12 !p-0 lg:col-span-8">
          {listed.length === 0 ? (
            <p className="p-5 text-body">Nenhuma tarefa neste período. Use Nova tarefa para adicionar a primeira.</p>
          ) : (
            <ul>
              {listed.map((date) => {
                const isToday = date === today;
                const dayTasks = byDate.get(date) ?? [];
                const showReview = (mode === "dia" || mode === "semana") && weekday(date) === 0 && owner !== partner;
                return (
                  <li
                    key={date}
                    className="grid grid-cols-[48px_1fr] gap-3 border-t border-edge p-4 first:border-t-0 sm:grid-cols-[72px_1fr] sm:gap-4 sm:p-5"
                  >
                    <div className="text-center">
                      <p className={`label ${isToday ? "!text-accent" : ""}`}>{dayShort(date)}</p>
                      <p
                        className={`mx-auto mt-1 grid h-10 w-10 place-items-center rounded-full font-heading text-lg ${
                          isToday ? "bg-accent text-canvas" : "text-ink"
                        }`}
                      >
                        {dayNumber(date)}
                      </p>
                      {spansMonths && <p className="label mt-1">{monthShort(date)}</p>}
                    </div>
                    <div className="min-w-0">
                      {dayTasks.length === 0 && !showReview && <p className="text-muted">Nada planejado.</p>}
                      <ul className="space-y-2">
                        {dayTasks.map((t) => (
                          <TaskRow
                            key={t.id}
                            task={t}
                            showOwner={showOwner}
                            goal={findGoal(initiatives, t.link)}
                            onToggle={toggle}
                            onEdit={() => setDialog(t)}
                          />
                        ))}
                      </ul>
                      {showReview && (
                        <Link href="/revisoes" className={`inline-block text-accent hover:underline ${dayTasks.length ? "mt-3" : ""}`}>
                          Check-in semanal e revisão da semana
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <TaskDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        viewer={viewer}
        initiatives={initiatives}
        task={dialog && dialog !== "nova" ? dialog : null}
        seriesCount={
          dialog && dialog !== "nova" && dialog.series ? tasks.filter((x) => x.series === dialog.series && x.date >= dialog.date).length : 1
        }
        defaultDate={defaultDate}
        onCreate={createTask}
        onSave={saveTask}
        onDelete={deleteTask}
      />
      {quantityDialog}
    </>
  );
}

type Found = ReturnType<typeof findGoal>;

function TaskRow({
  task: t,
  showOwner,
  goal,
  onToggle,
  onEdit,
}: {
  task: Task;
  showOwner: boolean;
  goal: Found;
  onToggle: (id: string) => void;
  onEdit: () => void;
}) {
  const nameOf = useNameOf();
  return (
    <li className="flex items-start gap-3 sm:items-center">
      <button
        type="button"
        onClick={() => onToggle(t.id)}
        aria-pressed={t.done}
        aria-label={`Marcar como feita: ${t.title}`}
        className="-m-1.5 mt-[-4px] shrink-0 rounded-full p-1.5 hover:bg-raised sm:-mt-1.5"
      >
        {t.done ? <CircleCheck size={20} className="text-success" aria-hidden /> : <Circle size={20} className="text-muted" aria-hidden />}
      </button>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`min-w-0 sm:truncate ${t.done ? "text-body" : "text-ink"}`}>{t.title}</span>
          {t.shared && <Users size={14} className="shrink-0 text-muted" aria-label="Compartilhada com a casa" />}
        </span>
        {goal && (
          <span className="flex min-w-0 items-start gap-1.5 text-sm text-muted" data-goal={goal.goal.id}>
            <Target size={13} className="mt-[3px] shrink-0" aria-hidden />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="sr-only">Soma na meta: </span>
              {goalLabel(goal.goal, monthName)} · {goal.initiative.title}
            </span>
          </span>
        )}
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted sm:hidden">
          <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: pillarColor[t.pillar] }} />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t.pillar}
            {showOwner && ` · ${nameOf(t.owner)}`}
          </span>
        </span>
      </span>
      {showOwner && <OwnerChip person={t.owner} className="hidden sm:inline-flex" />}
      <span aria-hidden className="hidden h-2 w-2 shrink-0 rounded-full sm:inline-block" style={{ background: pillarColor[t.pillar] }} />
      <span className="label w-12 shrink-0 text-right tabular-nums">{fmtH(t.hours)} h</span>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Editar: ${t.title}`}
        className="-m-1.5 shrink-0 rounded-full p-1.5 text-muted hover:bg-raised hover:text-ink"
      >
        <Pencil size={16} aria-hidden />
      </button>
    </li>
  );
}
