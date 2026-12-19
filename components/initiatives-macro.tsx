"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleCheck, Clock, Gift, Pencil, Plus, X } from "lucide-react";
import { Card, PillarTag, Progress, StatusChip } from "./ui";
import { Dialog } from "./dialog";
import { Avatar } from "./avatar";
import { GoalTaskRow, RewardChip, type CardActions } from "./initiative-card";
import { currentEpic, epicDone, epicPct, epicStatus, priorityLabel } from "@/lib/initiatives";
import { epicFrom, epicNeighbors, monthSpans, quarterBoard, todayFrac, yearLayout, type YearSeg } from "@/lib/macro";
import { pillarColor, type Epic, type Initiative, type Status } from "@/lib/mock";
import { fmtH } from "@/lib/tasks";
import { formatShort, quarterOf, type ISODate } from "@/lib/dates";
import { pct } from "@/lib/format";

type Open = (initiativeId: string, epicId: string) => void;
type MacroProps = {
  /** As iniciativas na ordem de prioridade; a posição nesta lista é o número de cada uma. */
  ranked: Initiative[];
  year: number;
  today: ISODate;
  showOwner: boolean;
  onOpen: Open;
  onAddEpic: (initiativeId: string) => void;
};

const pctw = (f: number) => `${f * 100}%`;
const tint = (color: string, p: number) => `color-mix(in srgb, ${color} ${p}%, transparent)`;

/** O número da iniciativa na ordem de prioridade. */
function RankDot({ n }: { n: number }) {
  return (
    <span
      data-rank={n}
      className="mt-[3px] grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-ink text-[11px] font-medium leading-none text-surface"
    >
      <span className="sr-only">Posição </span>
      {n}
    </span>
  );
}

/** O número, o título e a linha de prioridade, pilar e responsável. `extra` (épicos e horas) fica escondido no celular, onde falta espaço. */
function InitiativeLabel({ init, rank, showOwner, extra }: { init: Initiative; rank: number; showOwner: boolean; extra?: string }) {
  return (
    <>
      <div className="flex items-start gap-2">
        <RankDot n={rank} />
        <span className="line-clamp-2 min-w-0 break-words text-ink" title={init.title}>
          {init.title}
        </span>
      </div>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-[26px] text-xs text-muted">
        <span>{priorityLabel[init.priority]}</span>
        <PillarTag pillar={init.pillar} />
        {showOwner && <Avatar person={init.owner} size={14} />}
        {extra && <span className="hidden sm:inline">{extra}</span>}
      </p>
    </>
  );
}

function statusLook(st: Status) {
  const Icon = st === "concluido" ? CircleCheck : st === "atrasado" || st === "em-risco" ? Clock : Circle;
  const cls = st === "concluido" ? "text-success" : st === "atrasado" ? "text-danger" : st === "em-risco" ? "text-warning" : "text-muted";
  return { Icon, cls };
}

// ---------- Linha do ano ----------

function Lines({ months, now }: { months: ReturnType<typeof monthSpans>; now: number | null }) {
  return (
    <>
      {months.slice(1).map((m) => (
        <span
          key={m.month}
          aria-hidden
          className="absolute inset-y-0 border-l"
          style={{
            left: pctw(m.left),
            borderColor: m.month % 3 === 1 ? "color-mix(in srgb, var(--muted) 40%, transparent)" : "var(--edge)",
          }}
        />
      ))}
      {now !== null && (
        <span aria-hidden data-today className="absolute inset-y-0 z-[1] border-l-2 border-accent" style={{ left: pctw(now) }} />
      )}
    </>
  );
}

function segLook(color: string, st: Status, current: boolean) {
  const risk = st === "atrasado" ? "inset 0 -4px 0 var(--danger)" : st === "em-risco" ? "inset 0 -4px 0 var(--warning)" : "";
  const ring = current ? `inset 0 0 0 2px ${color}` : "";
  return {
    background: tint(color, st === "concluido" ? 55 : current ? 42 : 20),
    boxShadow: [ring, risk].filter(Boolean).join(", ") || undefined,
  };
}

function Segment({
  init,
  seg,
  today,
  current,
  total,
  onOpen,
}: {
  init: Initiative;
  seg: YearSeg;
  today: ISODate;
  current: boolean;
  total: number;
  onOpen: Open;
}) {
  const st = epicStatus(init, seg.epic, today);
  const wide = seg.width >= 0.16;
  const label = `Épico ${seg.n} de ${total}: ${seg.epic.title}, prazo ${formatShort(seg.epic.deadline)}`;
  return (
    <button
      type="button"
      data-seg={`${init.id}/${seg.epic.id}`}
      aria-label={label}
      title={`${seg.epic.title} · prazo ${formatShort(seg.epic.deadline)}`}
      onClick={() => onOpen(init.id, seg.epic.id)}
      className={`absolute top-1/2 z-[2] flex h-9 -translate-y-1/2 items-center justify-center gap-1 overflow-hidden px-1 text-[12px] leading-none text-ink hover:brightness-110 ${
        seg.cutStart ? "rounded-l-none rounded-r-md" : seg.cutEnd ? "rounded-l-md rounded-r-none" : "rounded-md"
      }`}
      style={{
        left: pctw(seg.left),
        width: `calc(${pctw(seg.width)} - 2px)`,
        marginLeft: 1,
        ...segLook(pillarColor[init.pillar], st, current),
      }}
    >
      {seg.cutStart && <ChevronLeft size={12} className="shrink-0" aria-hidden />}
      {st === "concluido" && <Check size={12} className="shrink-0" aria-hidden />}
      <span className="shrink-0 tabular-nums">{seg.n}</span>
      {wide && <span className="min-w-0 truncate">{seg.epic.title}</span>}
      {seg.cutEnd && <ChevronRight size={12} className="shrink-0" aria-hidden />}
    </button>
  );
}

/** O ano inteiro: uma linha por iniciativa, na ordem de prioridade, com os épicos em sequência numerada. No celular rola para o lado. */
export function YearTimeline({ ranked, year, today, showOwner, onOpen, onAddEpic }: MacroProps) {
  const months = monthSpans(year);
  const now = todayFrac(today, year);
  const rows = ranked.map((init, i) => ({ init, rank: i + 1, ...yearLayout(init, year) }));
  const outside = rows.reduce((s, r) => s + r.outside, 0);

  // No celular o ano não cabe na tela e rola para o lado: já abre mostrando o dia de hoje.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el || now === null || el.scrollWidth <= el.clientWidth) return;
    const label = el.querySelector<HTMLElement>("[data-label-col]")?.getBoundingClientRect().width ?? 0;
    const x = label + now * (el.scrollWidth - label);
    el.scrollLeft = Math.max(0, x - label - (el.clientWidth - label) * 0.3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card className="!p-0" data-year-timeline>
      <div ref={scroller} className="overflow-x-auto rounded-t-card" data-year-scroll>
        <div className="min-w-[800px] [--lw:148px] sm:min-w-[900px] sm:[--lw:230px]">
          <div className="grid grid-cols-[var(--lw)_1fr] border-b border-edge">
            <div data-label-col className="sticky left-0 z-20 flex items-end bg-surface px-3 pb-2 pt-3 sm:px-5">
              <span className="label">{year}, por prioridade</span>
            </div>
            <div className="relative h-[58px]">
              <Lines months={months} now={now} />
              {[0, 3, 6, 9].map((m, k) => (
                <span
                  key={m}
                  className="absolute top-2 z-[1] mx-0.5 rounded-md bg-raised py-0.5 text-center text-xs font-medium text-ink"
                  style={{
                    left: pctw(months[m].left),
                    width: `calc(${pctw(months[m].width + months[m + 1].width + months[m + 2].width)} - 4px)`,
                  }}
                >
                  T{k + 1}
                </span>
              ))}
              {months.map((m) => (
                <span
                  key={m.month}
                  className="absolute bottom-1.5 z-[1] text-center text-xs text-muted"
                  style={{ left: pctw(m.left), width: pctw(m.width) }}
                >
                  {m.label}
                </span>
              ))}
              {now !== null && (
                <span
                  className="absolute bottom-1.5 z-[3] -translate-x-full pr-1 text-[10px] font-medium text-accent"
                  style={{ left: pctw(now) }}
                >
                  hoje
                </span>
              )}
            </div>
          </div>

          {rows.map(({ init, rank, segs }) => {
            const cur = currentEpic(init)?.id;
            const hours = init.epics.reduce((s, e) => s + e.effort, 0);
            return (
              <div key={init.id} data-year-row={init.id} className="grid grid-cols-[var(--lw)_1fr] border-b border-edge last:border-b-0">
                <div className="sticky left-0 z-10 min-w-0 bg-surface px-3 py-3 sm:px-5">
                  <InitiativeLabel
                    init={init}
                    rank={rank}
                    showOwner={showOwner}
                    extra={
                      init.epics.length
                        ? `${init.epics.length} ${init.epics.length === 1 ? "épico" : "épicos"} · ${fmtH(hours)} h`
                        : undefined
                    }
                  />
                </div>
                <div className="relative min-h-[64px]">
                  <Lines months={months} now={now} />
                  {init.epics.length === 0 ? (
                    <div className="absolute inset-x-2 top-1/2 z-[2] flex -translate-y-1/2 flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-edge px-3 py-1.5 text-sm text-muted">
                      <span>Sem épicos ainda: crie os épicos para ela aparecer no ano.</span>
                      <button
                        type="button"
                        className="capsule !h-8 !px-3"
                        onClick={() => onAddEpic(init.id)}
                        aria-label={`Adicionar épico: ${init.title}`}
                      >
                        <Plus size={14} aria-hidden />
                        Adicionar épico
                      </button>
                    </div>
                  ) : segs.length === 0 ? (
                    <p className="absolute inset-x-3 top-1/2 z-[2] -translate-y-1/2 text-sm text-muted">
                      Os épicos desta iniciativa têm prazo fora de {year}.
                    </p>
                  ) : (
                    segs.map((s) => (
                      <Segment
                        key={s.epic.id}
                        init={init}
                        seg={s}
                        today={today}
                        current={s.epic.id === cur}
                        total={init.epics.length}
                        onOpen={onOpen}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="label border-t border-edge px-4 py-3 sm:px-5">
        A linha azul é hoje. O número é a ordem do épico dentro da iniciativa; o destacado é o da vez. Clique num épico para ver o passo a
        passo.
        {outside > 0 &&
          ` ${outside === 1 ? "1 épico tem" : `${outside} épicos têm`} prazo fora de ${year} e não aparece${outside === 1 ? "" : "m"} aqui.`}
      </p>
    </Card>
  );
}

// ---------- Quadro por trimestre ----------

/** Um bloco por trimestre. No computador ficam lado a lado; no celular, empilhados, com só o trimestre atual aberto. */
export function QuarterBoard({ ranked, year, today, showOwner, onOpen, onAddEpic }: MacroProps) {
  const { cols, empty, outside } = quarterBoard(ranked, year);
  const here = quarterOf(today);
  const currentQ = here.year === year ? here.q : 0;
  const [open, setOpen] = useState<Record<number, boolean>>({ [currentQ || 1]: true });

  return (
    <div data-quarter-board>
      <div className="grid gap-4 md:grid-cols-4">
        {cols.map((col) => {
          const isOpen = !!open[col.q];
          return (
            <section key={col.q} data-quarter={col.q} aria-label={`T${col.q}, ${col.months}`} className="min-w-0">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen((o) => ({ ...o, [col.q]: !o[col.q] }))}
                className="flex w-full items-center justify-between gap-2 rounded-xl bg-raised px-4 py-3 text-left md:pointer-events-none"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 text-ink">
                    T{col.q} · {col.months}
                    {col.q === currentQ && <span className="chip chip-accent">Atual</span>}
                  </span>
                  <span className="label mt-0.5 block">
                    {col.epicCount} {col.epicCount === 1 ? "épico" : "épicos"} · {fmtH(col.hours)} h
                  </span>
                </span>
                <ChevronDown size={18} className={`shrink-0 text-muted md:hidden ${isOpen ? "rotate-180" : ""}`} aria-hidden />
              </button>
              <div className={`${isOpen ? "block" : "hidden md:block"} mt-3 space-y-3`}>
                {col.rows.length === 0 && <p className="label px-1">Nenhum épico vence neste trimestre.</p>}
                {col.rows.map(({ init, rank, epics }) => (
                  <Card key={init.id} className="!p-4" data-board-card={init.id}>
                    <InitiativeLabel init={init} rank={rank} showOwner={showOwner} />
                    <ul className="mt-3 space-y-1">
                      {epics.map(({ epic, n }) => {
                        const st = epicStatus(init, epic, today);
                        const { Icon, cls } = statusLook(st);
                        return (
                          <li key={epic.id}>
                            <button
                              type="button"
                              data-seg={`${init.id}/${epic.id}`}
                              aria-label={`Épico ${n} de ${init.epics.length}: ${epic.title}, prazo ${formatShort(epic.deadline)}`}
                              onClick={() => onOpen(init.id, epic.id)}
                              className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-raised"
                            >
                              <Icon size={16} className={`mt-0.5 shrink-0 ${cls}`} aria-hidden />
                              <span className="w-5 shrink-0 tabular-nums text-muted">{n}</span>
                              <span className="min-w-0 flex-1 break-words text-ink">{epic.title}</span>
                              <span className="label shrink-0 whitespace-nowrap">{formatShort(epic.deadline)}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {empty.length > 0 && (
        <Card className="mt-4">
          <h2 className="text-[18px] leading-[24px]">Sem épicos ainda</h2>
          <p className="label mt-1">Sem épico não há prazo, então elas ainda não entram em nenhum trimestre.</p>
          <ul className="mt-3 divide-y divide-edge">
            {empty.map(({ init, rank }) => (
              <li key={init.id} className="flex flex-wrap items-center justify-between gap-2 py-3" data-board-empty={init.id}>
                <div className="min-w-0">
                  <InitiativeLabel init={init} rank={rank} showOwner={showOwner} />
                </div>
                <button
                  type="button"
                  className="capsule !h-8 !px-3"
                  onClick={() => onAddEpic(init.id)}
                  aria-label={`Adicionar épico: ${init.title}`}
                >
                  <Plus size={14} aria-hidden />
                  Adicionar épico
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {outside > 0 && (
        <p className="label mt-3">
          {outside === 1 ? "1 épico tem" : `${outside} épicos têm`} prazo fora de {year} e não aparece{outside === 1 ? "" : "m"} aqui.
        </p>
      )}
    </div>
  );
}

// ---------- Janela do épico ----------

type ModalProps = {
  open: boolean;
  onClose: () => void;
  initiative: Initiative | null;
  epic: Epic | null;
  today: ISODate;
  actions: CardActions;
  /** Vai para outro épico da mesma iniciativa sem fechar a janela. */
  onGo: (epicId: string) => void;
  /** O aviso da última mudança (com o Desfazer), para não ficar escondido atrás da janela. */
  notice: ReactNode;
};

/** Os detalhes de um épico: datas, esforço, andamento e o passo a passo (as metas), com anterior e próximo. */
export function EpicModal({ open, onClose, initiative, epic, today, actions, onGo, notice }: ModalProps) {
  return (
    <Dialog open={open && !!initiative && !!epic} onClose={onClose} title={epic ? `Épico: ${epic.title}` : "Épico"} wide readable>
      {initiative && epic && (
        <EpicDetail initiative={initiative} epic={epic} today={today} actions={actions} onGo={onGo} onClose={onClose} notice={notice} />
      )}
    </Dialog>
  );
}

function EpicDetail({
  initiative,
  epic,
  today,
  actions,
  onGo,
  onClose,
  notice,
}: {
  initiative: Initiative;
  epic: Epic;
  today: ISODate;
  actions: CardActions;
  onGo: (epicId: string) => void;
  onClose: () => void;
  notice: ReactNode;
}) {
  const nb = epicNeighbors(initiative, epic.id);
  const st = epicStatus(initiative, epic, today);
  const progress = epicPct(epic);
  const facts: [string, string][] = [
    ["Começa", formatShort(epicFrom(initiative, epic))],
    ["Prazo", formatShort(epic.deadline)],
    ["Esforço", `${fmtH(epic.effort)} h`],
    ["Andamento", pct(progress)],
  ];

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6" data-epic-modal={epic.id}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label">
            {initiative.title} · épico {nb.n} de {nb.total}
          </p>
          <h2 className="mt-1 text-[22px] leading-[28px]">{epic.title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusChip status={st} />
          <button type="button" onClick={onClose} aria-label="Fechar" className="capsule !h-9 !w-9 !p-0">
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>

      <div role="status" className={notice ? "label text-body" : "sr-only"}>
        {notice}
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-xl bg-raised px-3 py-2.5">
            <dt className="label">{k}</dt>
            <dd className="text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <Progress value={progress} label={`Progresso do épico ${epic.title}`} />

      {epic.reward && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Gift size={14} className="shrink-0 text-muted" aria-hidden />
          <span className="text-ink">{epic.reward}</span>
          <RewardChip won={epicDone(epic)} />
        </p>
      )}

      <div>
        <h3 className="label mb-1">Passo a passo (metas)</h3>
        {epic.tasks.length === 0 ? (
          <p className="py-2 text-body">Sem metas ainda. Adicione as metas que levam a este épico.</p>
        ) : (
          <ul className="divide-y divide-edge">
            {epic.tasks.map((t) => (
              <GoalTaskRow
                key={t.id}
                task={t}
                onSet={(v) => actions.setProgress(initiative.id, epic.id, t.id, v)}
                onPlan={() => actions.planGoal(initiative.id, epic.id, t.id)}
                onEdit={() => actions.editGoal(initiative.id, epic.id, t.id)}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-edge pt-4">
        <div className="flex min-w-0 flex-wrap gap-2">
          {nb.prev && (
            <button
              type="button"
              className="capsule max-w-full"
              aria-label={`Épico anterior: ${nb.prev.title}`}
              onClick={() => onGo(nb.prev!.id)}
            >
              <ChevronLeft size={16} className="shrink-0" aria-hidden />
              <span className="truncate">{nb.prev.title}</span>
            </button>
          )}
          {nb.next && (
            <button
              type="button"
              className="capsule max-w-full"
              aria-label={`Próximo épico: ${nb.next.title}`}
              onClick={() => onGo(nb.next!.id)}
            >
              <span className="truncate">{nb.next.title}</span>
              <ChevronRight size={16} className="shrink-0" aria-hidden />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="capsule" onClick={() => actions.addTask(initiative.id, epic.id)}>
            <Plus size={16} aria-hidden />
            Adicionar meta
          </button>
          <button type="button" className="capsule" onClick={() => actions.editEpic(initiative.id, epic.id)}>
            <Pencil size={14} aria-hidden />
            Editar épico
          </button>
        </div>
      </div>
    </div>
  );
}
