"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Circle, CircleCheck, Clock, Gift, Plus } from "lucide-react";
import { PageHeader } from "./page-header";
import { Card, PillarTag, Progress, StatusChip } from "./ui";
import { Choice } from "./choice";
import { FilterSelect } from "./filter-select";
import { InitiativeCard, RewardChip, type CardActions } from "./initiative-card";
import { EpicModal, QuarterBoard, YearTimeline } from "./initiatives-macro";
import {
  EditEpicDialog,
  EditGoalDialog,
  EditInitiativeDialog,
  NewEpicDialog,
  NewGoalTaskDialog,
  NewInitiativeDialog,
} from "./initiative-dialogs";
import { PlanDialog, type PlanInput } from "./plan-dialog";
import { useAgenda, type EpicFields, type GoalFields, type InitiativeFields } from "./agenda-store";
import { useScreenAccess } from "./access-provider";
import { useSavedFilters } from "./use-saved-filters";
import {
  people,
  pillarColor,
  type Epic,
  type EpicTask,
  type Initiative,
  type Person,
  type Pillar,
  type Priority,
  type Status,
} from "@/lib/mock";
import { fmtH, pillars } from "@/lib/tasks";
import {
  currentEpic,
  epicDone,
  epicPct,
  epicStatus,
  goalIdsOf,
  initiativeRange,
  initiativeStatus,
  overlaps,
  ownInQuarter,
  priorities,
  priorityLabel,
  rewardCount,
  sortEpics,
  sortInitiatives,
  tasksLinkedTo,
} from "@/lib/initiatives";
import { formatMonthYear, formatRange, formatShort, quarterLabel, quarterOf, quarterRange, type ISODate, type Quarter } from "@/lib/dates";
import { pct } from "@/lib/format";
import { OwnerChip } from "./avatar";
import { useNameOf } from "./profile-provider";
import { newId } from "@/lib/ids";

type View = "iniciativas" | "ano" | "trimestres" | "prazo";
type QuarterFilter = "1" | "2" | "3" | "4" | "ano";
/** "meus" = as minhas e as da casa (as compartilhadas), que é o padrão de cada pessoa. */
type OwnerFilter = "meus" | Person | "Todos";
type Dlg =
  | { kind: "initiative" }
  | { kind: "epic"; initiativeId: string }
  | { kind: "task"; initiativeId: string; epicId: string }
  | { kind: "plan"; initiativeId: string; epicId: string; goalId: string }
  | { kind: "editInitiative"; initiativeId: string }
  | { kind: "editEpic"; initiativeId: string; epicId: string }
  | { kind: "editGoal"; initiativeId: string; epicId: string; goalId: string }
  | null;

const views: { value: View; label: string }[] = [
  { value: "iniciativas", label: "Lista" },
  { value: "ano", label: "Ano" },
  { value: "trimestres", label: "Trimestres" },
  { value: "prazo", label: "Épicos por prazo" },
];
const quarters: { value: QuarterFilter; label: string }[] = [
  { value: "1", label: "T1" },
  { value: "2", label: "T2" },
  { value: "3", label: "T3" },
  { value: "4", label: "T4" },
  { value: "ano", label: "Ano" },
];
const statusOptions: { value: Status | "Todos"; label: string }[] = [
  { value: "Todos", label: "Todos" },
  { value: "no-ritmo", label: "No ritmo" },
  { value: "em-risco", label: "Em risco" },
  { value: "atrasado", label: "Atrasado" },
  { value: "planejado", label: "Planejado" },
  { value: "concluido", label: "Concluído" },
];

export function InitiativesView() {
  const {
    initiatives: items,
    tasks,
    viewer,
    today,
    addTasks,
    addInitiative: storeAddInitiative,
    addEpic: storeAddEpic,
    addGoal,
    setGoalTotal,
    editInitiative,
    editEpic,
    editGoal,
    removeInitiative,
    removeEpic,
    removeGoal,
  } = useAgenda();
  const { guard } = useScreenAccess();
  const partner = people.find((p) => p !== viewer) ?? viewer;
  const nameOf = useNameOf();
  const { year, q: currentQuarter } = quarterOf(today);
  const defaultQuarter = String(currentQuarter) as QuarterFilter;

  const [view, setView] = useState<View>("iniciativas");
  const [quarter, setQuarter] = useState<QuarterFilter>(defaultQuarter);
  // Os filtros ficam guardados no navegador, por pessoa. O padrão é o perfil: as minhas e as da casa.
  const [saved, setSaved] = useSavedFilters(
    "iniciativas",
    { owner: "meus", pillar: "Todos", priority: "Todos", status: "Todos" } as Record<string, string>,
    {
      owner: ["meus", partner, "Todos"],
      pillar: ["Todos", ...pillars],
      priority: ["Todos", ...priorities],
      status: statusOptions.map((s) => s.value),
    },
  );
  const owner = saved.owner as OwnerFilter;
  const pillar = saved.pillar as Pillar | "Todos";
  const priority = saved.priority as Priority | "Todos";
  const status = saved.status as Status | "Todos";
  const setOwner = (v: OwnerFilter) => setSaved((f) => ({ ...f, owner: v }));
  const setPillar = (v: Pillar | "Todos") => setSaved((f) => ({ ...f, pillar: v }));
  const setPriority = (v: Priority | "Todos") => setSaved((f) => ({ ...f, priority: v }));
  const setStatus = (v: Status | "Todos") => setSaved((f) => ({ ...f, status: v }));
  // Só a iniciativa de maior prioridade abre sozinha, para a página não virar uma lista longa; as outras abrem no clique.
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const first = ownInQuarter(items, viewer, today)[0];
    return first ? { [first.id]: true } : {};
  });
  // O épico em andamento de cada iniciativa abre sozinho só na primeira vez. Depois disso quem manda é o clique:
  // concluir a última tarefa de um épico não fecha a lista debaixo do dedo.
  const [epicOpen, setEpicOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      items.flatMap((i) => {
        const e = currentEpic(i);
        return e ? [[e.id, true]] : [];
      }),
    ),
  );
  const [dlg, setDlg] = useState<Dlg>(null);
  // O épico aberto na janela de detalhes (clicado na linha do ano ou no quadro). Fica à parte de `dlg`: as janelas de
  // editar e de adicionar abrem por cima e, ao fechar, a janela do épico volta.
  const [epicModal, setEpicModal] = useState<{ initiativeId: string; epicId: string } | null>(null);
  const dlgNow = useRef<Dlg>(null);
  dlgNow.current = dlg;
  const [notice, setNotice] = useState("");
  // O que desfaz a última exclusão ou edição, enquanto o aviso dela está na tela.
  const [undo, setUndo] = useState<{ run: () => void } | null>(null);
  // Depois de planejar na agenda, o aviso ganha um atalho para ver as sessões criadas.
  const [toAgenda, setToAgenda] = useState(false);
  const stamp = useRef(0);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => {
      setNotice("");
      setUndo(null);
      setToAgenda(false);
    }, 8000);
    return () => clearTimeout(id);
  }, [notice]);

  /** Mostra o aviso e, se há o que desfazer, o botão Desfazer. Devolve a marca do aviso, para tirá-lo só se ainda for ele. */
  function say(text: string, undoRun?: () => void, agendaLink?: boolean) {
    setNotice(text);
    setUndo(undoRun ? { run: undoRun } : null);
    if (agendaLink !== undefined) setToAgenda(agendaLink);
    stamp.current += 1;
    return stamp.current;
  }
  /** Se a gravação falha e a tela volta atrás, o aviso de "excluído" (com o Desfazer) deixa de valer. */
  function vanish(mark: { at: number }) {
    return () => {
      if (stamp.current !== mark.at) return;
      setNotice("");
      setUndo(null);
      setToAgenda(false);
    };
  }

  // A linha do ano e o quadro por trimestre mostram o ano inteiro: o filtro de trimestre só vale na lista e nos épicos por prazo.
  const wide = view === "ano" || view === "trimestres";
  const range = quarter === "ano" || wide ? { from: `${year}-01-01`, to: `${year}-12-31` } : quarterRange(year, Number(quarter) as Quarter);

  // Filtros que valem nas duas visões: responsável, pilar, prioridade e trimestre.
  const ownerMatches = (i: Initiative) => owner === "Todos" || (owner === "meus" ? i.owner === viewer || i.shared : i.owner === owner);
  const matches = (i: Initiative) =>
    ownerMatches(i) && (pillar === "Todos" || i.pillar === pillar) && (priority === "Todos" || i.priority === priority);
  const scoped = sortInitiatives(items.filter((i) => matches(i) && overlaps(initiativeRange(i), range)));
  const listed = scoped.filter((i) => status === "Todos" || initiativeStatus(i, today) === status);
  const epicRows = sortInitiatives(items.filter(matches))
    .flatMap((init) => sortEpics(init.epics).map((epic) => ({ init, epic })))
    .filter(
      ({ init, epic }) =>
        epic.deadline >= range.from && epic.deadline <= range.to && (status === "Todos" || epicStatus(init, epic, today) === status),
    )
    .sort((a, b) => a.epic.deadline.localeCompare(b.epic.deadline));

  // Números do resumo: valem para o que o responsável, o pilar, a prioridade e o trimestre deixam à vista.
  const active = scoped.filter((i) => initiativeStatus(i, today) !== "concluido").length;
  const epicTotal = scoped.reduce((s, i) => s + i.epics.length, 0);
  const epicWon = scoped.reduce((s, i) => s + i.epics.filter(epicDone).length, 0);
  const rewards = scoped.reduce(
    (s, i) => {
      const r = rewardCount(i, today);
      return { total: s.total + r.total, won: s.won + r.won };
    },
    { total: 0, won: 0 },
  );

  const dirty =
    owner !== "meus" || (!wide && quarter !== defaultQuarter) || pillar !== "Todos" || priority !== "Todos" || status !== "Todos";
  const subtitle = quarter === "ano" || wide ? `Ano de ${year}` : quarterLabel(year, Number(quarter) as Quarter);

  function reset() {
    setSaved({ owner: "meus", pillar: "Todos", priority: "Todos", status: "Todos" });
    setQuarter(defaultQuarter);
  }

  const actions: CardActions = {
    toggleInitiative: (id) => setExpanded((o) => ({ ...o, [id]: !o[id] })),
    toggleEpic: (id) => setEpicOpen((o) => ({ ...o, [id]: !o[id] })),
    setProgress: guard((initiativeId: string, epicId: string, taskId: string, value: number) => {
      setGoalTotal(initiativeId, epicId, taskId, value);
      // O que as tarefas da Agenda somaram só muda lá: o ajuste à mão não passa para baixo disso.
      const g = items
        .find((i) => i.id === initiativeId)
        ?.epics.find((e) => e.id === epicId)
        ?.tasks.find((t) => t.id === taskId);
      if (g && value < (g.agendaDone ?? 0)) {
        setToAgenda(true);
        say(`As tarefas feitas na Agenda somam ${fmtH(g.agendaDone ?? 0)} ${g.unit}. Para reduzir, desmarque-as na Agenda.`);
      }
    }),
    planGoal: (initiativeId, epicId, goalId) => setDlg({ kind: "plan", initiativeId, epicId, goalId }),
    addEpic: (initiativeId) => setDlg({ kind: "epic", initiativeId }),
    addTask: (initiativeId, epicId) => setDlg({ kind: "task", initiativeId, epicId }),
    editInitiative: guard((initiativeId: string) => setDlg({ kind: "editInitiative", initiativeId })),
    editEpic: guard((initiativeId: string, epicId: string) => setDlg({ kind: "editEpic", initiativeId, epicId })),
    editGoal: guard((initiativeId: string, epicId: string, goalId: string) => setDlg({ kind: "editGoal", initiativeId, epicId, goalId })),
  };

  const tasksNote = (n: number, keep: boolean) =>
    n === 0
      ? ""
      : keep
        ? ` ${n === 1 ? "1 tarefa ficou" : `${n} tarefas ficaram`} na Agenda, sem ligação.`
        : ` ${n === 1 ? "1 tarefa foi excluída" : `${n} tarefas foram excluídas`} junto.`;

  function saveInitiative(id: string, fields: InitiativeFields) {
    const mark = { at: -1 };
    const r = editInitiative(id, fields, vanish(mark));
    if (!r) return;
    mark.at = say(
      `Iniciativa atualizada.${
        r.lost > 0
          ? ` ${r.lost === 1 ? "1 tarefa deixou" : `${r.lost} tarefas deixaram`} de somar nas metas e ${r.lost === 1 ? "ficou" : "ficaram"} na Agenda, sem ligação.`
          : ""
      }`,
      r.undo,
      r.lost > 0,
    );
  }

  function dropInitiative(id: string, keepTasks: boolean) {
    const gone = items.find((i) => i.id === id);
    if (!gone) return;
    const n = tasksLinkedTo(tasks, goalIdsOf(gone)).length;
    const mark = { at: -1 };
    const back = removeInitiative(id, keepTasks, vanish(mark));
    if (back) mark.at = say(`Iniciativa excluída: ${gone.title}.${tasksNote(n, keepTasks)}`, back, keepTasks && n > 0);
  }

  function saveEpic(initiativeId: string, epicId: string, fields: EpicFields) {
    const mark = { at: -1 };
    const back = editEpic(initiativeId, epicId, fields, vanish(mark));
    if (back) mark.at = say("Épico atualizado.", back, false);
  }

  function dropEpic(initiativeId: string, epicId: string, keepTasks: boolean) {
    const gone = items.find((i) => i.id === initiativeId)?.epics.find((e) => e.id === epicId);
    if (!gone) return;
    const n = tasksLinkedTo(tasks, goalIdsOf(gone)).length;
    const mark = { at: -1 };
    const back = removeEpic(initiativeId, epicId, keepTasks, vanish(mark));
    if (back) mark.at = say(`Épico excluído: ${gone.title}.${tasksNote(n, keepTasks)}`, back, keepTasks && n > 0);
  }

  function saveGoal(initiativeId: string, epicId: string, goalId: string, fields: GoalFields) {
    const mark = { at: -1 };
    const back = editGoal(initiativeId, epicId, goalId, fields, vanish(mark));
    if (back) mark.at = say("Meta atualizada.", back, false);
  }

  function dropGoal(initiativeId: string, epicId: string, goalId: string, keepTasks: boolean) {
    const gone = items
      .find((i) => i.id === initiativeId)
      ?.epics.find((e) => e.id === epicId)
      ?.tasks.find((t) => t.id === goalId);
    if (!gone) return;
    const n = tasksLinkedTo(tasks, [goalId]).length;
    const mark = { at: -1 };
    const back = removeGoal(initiativeId, epicId, goalId, keepTasks, vanish(mark));
    if (back) mark.at = say(`Meta excluída: ${gone.title}.${tasksNote(n, keepTasks)}`, back, keepTasks && n > 0);
  }

  function addInitiative(i: Initiative) {
    storeAddInitiative(i);
    // Abre o que o filtro esconderia, para a iniciativa nova aparecer.
    const hidden =
      !ownerMatches(i) ||
      (pillar !== "Todos" && pillar !== i.pillar) ||
      (priority !== "Todos" && priority !== i.priority) ||
      status !== "Todos" ||
      !overlaps(initiativeRange(i), range);
    if (hidden) {
      reset();
      if (!ownerMatches(i)) setOwner("Todos");
    }
    // Nas visões do ano e dos trimestres a iniciativa nova já aparece (na lista "sem épicos"), com o botão de adicionar épico.
    if (view === "prazo") setView("iniciativas");
    setExpanded((o) => ({ ...o, [i.id]: true }));
    say(`Iniciativa criada para ${nameOf(i.owner)}. Adicione o primeiro épico.`);
  }

  function addEpic(initiativeId: string, e: Epic) {
    storeAddEpic(initiativeId, e);
    setEpicOpen((o) => ({ ...o, [e.id]: true }));
    setExpanded((o) => ({ ...o, [initiativeId]: true }));
    const title = items.find((i) => i.id === initiativeId)?.title ?? "";
    say(`Épico adicionado a ${title}. Prazo em ${formatShort(e.deadline)}.`);
  }

  function addTask(initiativeId: string, epicId: string, t: EpicTask) {
    addGoal(initiativeId, epicId, t);
    setEpicOpen((o) => ({ ...o, [epicId]: true }));
    say(`Meta adicionada: ${t.title}.`);
  }

  const dialogInitiative = dlg && dlg.kind !== "initiative" ? (items.find((i) => i.id === dlg.initiativeId) ?? null) : null;
  const dialogEpic =
    dlg?.kind === "task" || dlg?.kind === "plan" || dlg?.kind === "editEpic" || dlg?.kind === "editGoal"
      ? (dialogInitiative?.epics.find((e) => e.id === dlg.epicId) ?? null)
      : null;
  const dialogGoal = dlg?.kind === "plan" || dlg?.kind === "editGoal" ? (dialogEpic?.tasks.find((t) => t.id === dlg.goalId) ?? null) : null;

  const modalInitiative = epicModal ? (items.find((i) => i.id === epicModal.initiativeId) ?? null) : null;
  const modalEpic = epicModal ? (modalInitiative?.epics.find((e) => e.id === epicModal.epicId) ?? null) : null;
  // Se o épico deixou de existir (foi excluído, ou o Desfazer tirou o que tinha acabado de ser criado), a janela dele se fecha.
  useEffect(() => {
    if (epicModal && !modalEpic) setEpicModal(null);
  }, [epicModal, modalEpic]);
  const openEpic = (initiativeId: string, epicId: string) => setEpicModal({ initiativeId, epicId });

  const noticeBody = (
    <>
      {notice}
      {undo && (
        <>
          {" "}
          <button
            type="button"
            className="rounded-md text-accent hover:underline"
            onClick={() => {
              undo.run();
              say("Desfeito.", undefined, false);
            }}
          >
            Desfazer
          </button>
        </>
      )}
      {notice && toAgenda && (
        <>
          {" "}
          <Link href="/agenda" className="text-accent hover:underline">
            Abrir a Agenda
          </Link>
        </>
      )}
    </>
  );

  /** Cria na Agenda as sessões planejadas a partir de uma meta: do dono da iniciativa, no pilar dela. */
  function plan(input: PlanInput) {
    if (!dialogInitiative || !dialogEpic || !dialogGoal) return;
    const series = input.dates.length > 1 ? newId("s") : undefined;
    addTasks(
      input.dates.map((date) => ({
        id: newId("p"),
        title: input.title,
        pillar: dialogInitiative.pillar,
        date,
        hours: input.hours,
        owner: dialogInitiative.owner,
        shared: dialogInitiative.shared,
        done: false,
        link: { initiativeId: dialogInitiative.id, epicId: dialogEpic.id, taskId: dialogGoal.id },
        ...(input.amount ? { amount: input.amount } : {}),
        ...(series ? { series } : {}),
      })),
    );
    setToAgenda(true);
    setNotice(
      `${input.dates.length} ${input.dates.length === 1 ? "sessão criada" : "sessões criadas"} na Agenda para ${dialogGoal.title}, de ${formatRange(
        input.dates[0],
        input.dates[input.dates.length - 1],
      )}.`,
    );
  }

  return (
    <>
      <PageHeader screen="iniciativas" title="Iniciativas" subtitle={subtitle}>
        <button type="button" className="capsule capsule-action" onClick={() => setDlg({ kind: "initiative" })}>
          <Plus size={16} aria-hidden />
          Nova iniciativa
        </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Choice label="Visualização" value={view} onChange={setView} options={views} />
        {!wide && <Choice label="Trimestre" value={quarter} onChange={setQuarter} options={quarters} />}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 sm:ml-auto">
          <span className="label">Responsável</span>
          <Choice
            className="max-w-full !flex-wrap !rounded-3xl"
            label="Responsável"
            value={owner}
            onChange={setOwner}
            options={[
              { value: "meus", label: "Minhas e da casa" },
              { value: partner, label: nameOf(partner) },
              { value: "Todos", label: "Todos" },
            ]}
          />
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 items-end gap-x-2 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4">
        <FilterSelect
          label="Pilar"
          value={pillar}
          onChange={setPillar}
          options={[{ value: "Todos", label: "Todos" }, ...pillars.map((p) => ({ value: p, label: p }))]}
        />
        <FilterSelect
          label="Prioridade"
          value={priority}
          onChange={setPriority}
          options={[{ value: "Todos", label: "Todas" }, ...priorities.map((p) => ({ value: p, label: priorityLabel[p] }))]}
        />
        <FilterSelect label="Situação" value={status} onChange={setStatus} options={statusOptions} />
        {dirty && (
          <button type="button" onClick={reset} className="col-span-3 justify-self-start rounded-md text-accent hover:underline">
            Limpar filtros
          </button>
        )}
      </div>

      <p role="status" className={notice ? "label mb-4 text-body" : "sr-only"}>
        {noticeBody}
      </p>

      <Card className="mb-4">
        <dl className="grid grid-cols-3 gap-4">
          <Stat label="Iniciativas ativas" value={String(active)} note="Ainda não concluídas" />
          <Stat label="Épicos concluídos" value={`${epicWon} de ${epicTotal}`} note="Cada um é um marco" />
          <Stat label="Recompensas" value={`${rewards.won} de ${rewards.total}`} note="Conquistadas" />
        </dl>
      </Card>

      {view === "ano" || view === "trimestres" ? (
        listed.length === 0 ? (
          <Empty
            dirty={dirty}
            onReset={reset}
            text={
              items.length === 0
                ? "Você ainda não tem iniciativas. Crie a primeira para começar o ano."
                : "Nenhuma iniciativa com esses filtros."
            }
            create={() => setDlg({ kind: "initiative" })}
          />
        ) : view === "ano" ? (
          <YearTimeline
            ranked={listed}
            year={year}
            today={today}
            showOwner={owner === "Todos" || owner === "meus"}
            onOpen={openEpic}
            onAddEpic={actions.addEpic}
          />
        ) : (
          <QuarterBoard
            ranked={listed}
            year={year}
            today={today}
            showOwner={owner === "Todos" || owner === "meus"}
            onOpen={openEpic}
            onAddEpic={actions.addEpic}
          />
        )
      ) : view === "iniciativas" ? (
        listed.length === 0 ? (
          <Empty
            dirty={dirty}
            onReset={reset}
            text={
              items.length === 0
                ? "Você ainda não tem iniciativas. Crie a primeira para começar o ano."
                : "Nenhuma iniciativa com esses filtros."
            }
            create={() => setDlg({ kind: "initiative" })}
          />
        ) : (
          <div className="space-y-4">
            {listed.map((i) => (
              <InitiativeCard
                key={i.id}
                initiative={i}
                today={today}
                showOwner={owner === "Todos" || owner === "meus"}
                expanded={!!expanded[i.id]}
                isEpicOpen={(e) => !!epicOpen[e.id]}
                actions={actions}
              />
            ))}
          </div>
        )
      ) : epicRows.length === 0 ? (
        <Empty
          dirty={dirty}
          onReset={reset}
          text={
            items.length === 0 ? "Você ainda não tem iniciativas, então não há épicos com prazo." : "Nenhum épico com prazo neste período."
          }
          create={() => setDlg({ kind: "initiative" })}
        />
      ) : (
        <EpicsByDeadline rows={epicRows} today={today} showOwner={owner === "Todos" || owner === "meus"} />
      )}

      <EpicModal
        open={!!epicModal && !dlg}
        onClose={() => {
          // Ao abrir uma janela por cima, esta se fecha para dar lugar e avisa que fechou: aí ela não deve ser esquecida.
          if (!dlgNow.current) setEpicModal(null);
        }}
        initiative={modalInitiative}
        epic={modalEpic}
        today={today}
        actions={actions}
        onGo={(epicId) => epicModal && setEpicModal({ initiativeId: epicModal.initiativeId, epicId })}
        notice={notice ? noticeBody : null}
      />
      <NewInitiativeDialog
        open={dlg?.kind === "initiative"}
        onClose={() => setDlg(null)}
        onAdd={addInitiative}
        viewer={viewer}
        today={today}
      />
      <NewEpicDialog
        open={dlg?.kind === "epic"}
        onClose={() => setDlg(null)}
        initiative={dlg?.kind === "epic" ? dialogInitiative : null}
        today={today}
        onAdd={(e) => dlg?.kind === "epic" && addEpic(dlg.initiativeId, e)}
      />
      <PlanDialog
        open={dlg?.kind === "plan"}
        onClose={() => setDlg(null)}
        initiative={dlg?.kind === "plan" ? dialogInitiative : null}
        epic={dlg?.kind === "plan" ? dialogEpic : null}
        goal={dialogGoal}
        tasks={tasks}
        today={today}
        onPlan={plan}
      />
      <EditInitiativeDialog
        open={dlg?.kind === "editInitiative"}
        onClose={() => setDlg(null)}
        initiative={dlg?.kind === "editInitiative" ? dialogInitiative : null}
        viewer={viewer}
        onSave={saveInitiative}
        onDelete={dropInitiative}
      />
      <EditEpicDialog
        open={dlg?.kind === "editEpic"}
        onClose={() => setDlg(null)}
        initiative={dlg?.kind === "editEpic" ? dialogInitiative : null}
        epic={dlg?.kind === "editEpic" ? dialogEpic : null}
        onSave={(epicId, fields) => dlg?.kind === "editEpic" && saveEpic(dlg.initiativeId, epicId, fields)}
        onDelete={(epicId, keep) => dlg?.kind === "editEpic" && dropEpic(dlg.initiativeId, epicId, keep)}
      />
      <EditGoalDialog
        open={dlg?.kind === "editGoal"}
        onClose={() => setDlg(null)}
        initiative={dlg?.kind === "editGoal" ? dialogInitiative : null}
        epic={dlg?.kind === "editGoal" ? dialogEpic : null}
        goal={dlg?.kind === "editGoal" ? dialogGoal : null}
        onSave={(goalId, fields) => dlg?.kind === "editGoal" && saveGoal(dlg.initiativeId, dlg.epicId, goalId, fields)}
        onDelete={(goalId, keep) => dlg?.kind === "editGoal" && dropGoal(dlg.initiativeId, dlg.epicId, goalId, keep)}
      />
      <NewGoalTaskDialog
        open={dlg?.kind === "task"}
        onClose={() => setDlg(null)}
        epic={dialogEpic}
        onAdd={(t) => dlg?.kind === "task" && addTask(dlg.initiativeId, dlg.epicId, t)}
      />
    </>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0">
      <dt className="label">{label}</dt>
      <dd className="mt-1 font-heading text-[22px] leading-7 text-ink sm:text-[28px] sm:leading-8">{value}</dd>
      <dd className="label mt-0.5">{note}</dd>
    </div>
  );
}

function Empty({ text, dirty, onReset, create }: { text: string; dirty: boolean; onReset: () => void; create: () => void }) {
  return (
    <Card>
      <p className="text-body">{text}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {dirty && (
          <button type="button" className="capsule" onClick={onReset}>
            Limpar filtros
          </button>
        )}
        <button type="button" className="capsule" onClick={create}>
          <Plus size={16} aria-hidden />
          Nova iniciativa
        </button>
      </div>
    </Card>
  );
}

/** Os épicos de todas as iniciativas, agrupados pelo mês do prazo: o que vence em cada mês. */
function EpicsByDeadline({ rows, today, showOwner }: { rows: { init: Initiative; epic: Epic }[]; today: ISODate; showOwner: boolean }) {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const key = r.epic.deadline.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([ym, list]) => (
        <Card key={ym} className="!p-0">
          <h2 className="px-5 pt-5 text-[20px] leading-[26px] sm:px-6 sm:pt-6">{formatMonthYear(`${ym}-01`)}</h2>
          <ul className="mt-3">
            {list.map(({ init, epic }) => {
              const st = epicStatus(init, epic, today);
              const Icon = st === "concluido" ? CircleCheck : st === "atrasado" || st === "em-risco" ? Clock : Circle;
              const cls =
                st === "concluido" ? "text-success" : st === "atrasado" ? "text-danger" : st === "em-risco" ? "text-warning" : "text-muted";
              return (
                <li key={epic.id} className="grid grid-cols-[24px_1fr] gap-3 border-t border-edge px-5 py-4 sm:px-6">
                  <Icon size={20} className={`mt-0.5 shrink-0 ${cls}`} aria-hidden />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className={st === "concluido" ? "text-body" : "text-ink"}>{epic.title}</p>
                      <StatusChip status={st} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                      <span className="inline-flex items-center gap-2">
                        <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: pillarColor[init.pillar] }} />
                        {init.title}
                      </span>
                      {showOwner && <OwnerChip person={init.owner} />}
                    </p>
                    <div className="mt-3 flex items-center gap-4">
                      <span className="label w-[88px] shrink-0 whitespace-nowrap">Até {formatShort(epic.deadline)}</span>
                      <div className="flex-1">
                        <Progress value={epicPct(epic)} label={`Progresso do épico ${epic.title}`} />
                      </div>
                      <span className="w-12 text-right tabular-nums text-ink">{pct(epicPct(epic))}</span>
                    </div>
                    {epic.reward && (
                      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                        <Gift size={14} className="shrink-0 text-muted" aria-hidden />
                        <span className="text-ink">{epic.reward}</span>
                        <RewardChip won={epicDone(epic)} />
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </div>
  );
}
