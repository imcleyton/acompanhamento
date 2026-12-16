"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { READONLY_MESSAGE, useAccess } from "./access-provider";
import { PREVIEW_MESSAGE, useRefreshOnReturn, useSaveQueue } from "./use-save-queue";
import type { Epic, EpicTask, Initiative, Person, Task } from "@/lib/mock";
import { linksLost, tasksLinkedTo, withAgenda } from "@/lib/initiatives";
import type { ISODate } from "@/lib/dates";
import {
  createEpic,
  createGoal,
  createInitiative,
  deleteEpic,
  deleteGoal,
  deleteInitiative,
  deleteTasks,
  saveTasks,
  setGoalCurrent,
  updateEpic,
  updateGoal,
  updateInitiative,
  type SaveResult,
} from "@/app/actions/agenda";

/**
 * A Agenda e as Iniciativas são uma coisa só: as duas telas leem e mudam este mesmo estado. Concluir uma tarefa ligada a
 * uma meta soma na meta na hora, e o que se planeja a partir de uma meta aparece na Agenda.
 *
 * Sem banco, o estado vive só na sessão do navegador (some ao recarregar). Com banco (`remote`), cada mudança aparece na hora
 * e é gravada em seguida, uma de cada vez e na ordem; se a gravação falhar, a mudança é desfeita e a tela avisa.
 * Na prévia "Ver como" nada é gravado.
 */
/** O que desfaz a última mudança: devolve o que era (na tela e, com banco, no servidor). */
export type Undo = () => void;
export type InitiativeFields = Pick<Initiative, "title" | "pillar" | "priority" | "owner" | "shared" | "reward">;
export type EpicFields = Pick<Epic, "title" | "deadline" | "effort" | "reward">;
export type GoalFields = Pick<EpicTask, "title" | "unit" | "target" | "month">;

type Store = {
  viewer: Person;
  today: ISODate;
  tasks: Task[];
  /** Iniciativas como as telas as mostram: o total de cada meta já inclui o que a Agenda somou. */
  initiatives: Initiative[];
  addTasks: (list: Task[]) => void;
  /** Muda as tarefas com estes ids. */
  updateTasks: (ids: string[], fn: (t: Task) => Task) => void;
  removeTasks: (ids: string[]) => void;
  addInitiative: (i: Initiative) => void;
  addEpic: (initiativeId: string, e: Epic) => void;
  addGoal: (initiativeId: string, epicId: string, t: EpicTask) => void;
  /** Põe o total da meta num valor: o que a Agenda já somou fica, e a diferença vai no ajuste à mão (nunca abaixo de zero). */
  setGoalTotal: (initiativeId: string, epicId: string, goalId: string, total: number) => void;
  /**
   * Edita a iniciativa. Se ela passa a ser de outra pessoa ou deixa de ser da casa, as tarefas que não podem mais ligar a ela
   * perdem a ligação (ficam na Agenda): `lost` diz quantas. Devolve nulo quando a mudança é barrada.
   */
  editInitiative: (id: string, fields: InitiativeFields, onFail?: () => void) => { lost: number; undo: Undo } | null;
  editEpic: (initiativeId: string, epicId: string, fields: EpicFields, onFail?: () => void) => Undo | null;
  editGoal: (initiativeId: string, epicId: string, goalId: string, fields: GoalFields, onFail?: () => void) => Undo | null;
  /**
   * Exclui com o que há dentro. As tarefas ligadas ficam na Agenda sem a ligação (`keepTasks`) ou são excluídas junto.
   * `onFail` é chamado se a gravação falha e a tela volta atrás (para tirar o aviso de "excluído").
   */
  removeInitiative: (id: string, keepTasks: boolean, onFail?: () => void) => Undo | null;
  removeEpic: (initiativeId: string, epicId: string, keepTasks: boolean, onFail?: () => void) => Undo | null;
  removeGoal: (initiativeId: string, epicId: string, goalId: string, keepTasks: boolean, onFail?: () => void) => Undo | null;
};

const Ctx = createContext<Store | null>(null);

/** Quantas tarefas vão por gravação; o servidor aceita até 800. */
const CHUNK = 400;

const sameTask = (a: Task, b: Task) => JSON.stringify(a) === JSON.stringify(b);

const withoutLink = (t: Task): Task => {
  const { link, ...rest } = t;
  void link;
  return rest;
};

/** Grava as tarefas em levas (o servidor aceita até 800 por vez). */
async function saveAll(list: Task[]): Promise<SaveResult> {
  for (let n = 0; n < list.length; n += CHUNK) {
    const r = await saveTasks(list.slice(n, n + CHUNK));
    if (!r.ok) return r;
  }
  return { ok: true };
}

export function AgendaStoreProvider({
  tasks: initialTasks,
  initiatives: initialInitiatives,
  viewer,
  today,
  remote = false,
  children,
}: {
  tasks: Task[];
  initiatives: Initiative[];
  viewer: Person;
  today: ISODate;
  /** Verdadeiro quando os dados vêm do banco e cada mudança é gravada nele. */
  remote?: boolean;
  children: ReactNode;
}) {
  const { canEdit, notify, preview } = useAccess();
  const canTasks = canEdit("agenda");
  const canInitiatives = canEdit("iniciativas");

  // As listas vivem também em refs: assim duas mudanças seguidas, no mesmo instante, partem sempre da mais recente.
  const [tasks, setTasksState] = useState(initialTasks);
  const [base, setBaseState] = useState(initialInitiatives);
  const tasksRef = useRef(initialTasks);
  const baseRef = useRef(initialInitiatives);
  const setTasks = useCallback((next: Task[]) => {
    tasksRef.current = next;
    setTasksState(next);
  }, []);
  const setBase = useCallback((next: Initiative[]) => {
    baseRef.current = next;
    setBaseState(next);
  }, []);
  const initiatives = useMemo(() => withAgenda(base, tasks, today), [base, tasks, today]);

  // Gravações em fila: uma termina antes de a próxima começar, para o banco ver as coisas na ordem em que a pessoa as fez.
  const { persist, idle, busy } = useSaveQueue();

  // Com banco, a página que o servidor manda de novo (depois de "Ver como", ou de voltar à aba) vale mais que o estado daqui,
  // desde que não haja gravação em andamento nem tenha acabado de haver uma. Trocar de pessoa na prévia vale sempre.
  const lastViewer = useRef(viewer);
  useEffect(() => {
    if (!remote) return;
    const changedViewer = lastViewer.current !== viewer;
    lastViewer.current = viewer;
    if (!changedViewer && !idle()) return;
    setTasks(initialTasks);
    setBase(initialInitiatives);
  }, [remote, viewer, initialTasks, initialInitiatives, setTasks, setBase, idle]);

  // Quem volta ao app depois de um tempo (o celular no bolso, a outra pessoa mexendo) vê o que mudou.
  useRefreshOnReturn(remote, busy);

  /** Barra a mudança quando a pessoa só pode ver, ou está na prévia (onde nada é gravado). */
  const allowed = useCallback(
    (can: boolean) => {
      if (remote && preview) {
        notify(PREVIEW_MESSAGE);
        return false;
      }
      if (!can) {
        notify(READONLY_MESSAGE);
        return false;
      }
      return true;
    },
    [remote, preview, notify],
  );

  const addTasks = useCallback(
    (list: Task[]) => {
      if (!allowed(canTasks) || list.length === 0) return;
      setTasks([...tasksRef.current, ...list]);
      if (!remote) return;
      persist(
        async () => {
          for (let n = 0; n < list.length; n += CHUNK) {
            const r = await saveTasks(list.slice(n, n + CHUNK));
            if (!r.ok) return r;
          }
          return { ok: true };
        },
        () => {
          const gone = new Set(list.map((t) => t.id));
          setTasks(tasksRef.current.filter((t) => !gone.has(t.id)));
        },
      );
    },
    [allowed, canTasks, remote, persist, setTasks],
  );

  const updateTasks = useCallback(
    (ids: string[], fn: (t: Task) => Task) => {
      if (!allowed(canTasks)) return;
      const before = new Map(tasksRef.current.filter((t) => ids.includes(t.id)).map((t) => [t.id, t]));
      const changed: Task[] = [];
      setTasks(
        tasksRef.current.map((t) => {
          if (!before.has(t.id)) return t;
          const next = fn(t);
          if (!sameTask(t, next)) changed.push(next);
          return next;
        }),
      );
      if (!remote || changed.length === 0) return;
      persist(
        async () => {
          for (let n = 0; n < changed.length; n += CHUNK) {
            const r = await saveTasks(changed.slice(n, n + CHUNK));
            if (!r.ok) return r;
          }
          return { ok: true };
        },
        () => setTasks(tasksRef.current.map((t) => (changed.some((c) => c.id === t.id) ? (before.get(t.id) ?? t) : t))),
      );
    },
    [allowed, canTasks, remote, persist, setTasks],
  );

  const removeTasks = useCallback(
    (ids: string[]) => {
      if (!allowed(canTasks)) return;
      const removed = tasksRef.current.filter((t) => ids.includes(t.id));
      if (removed.length === 0) return;
      setTasks(tasksRef.current.filter((t) => !ids.includes(t.id)));
      if (!remote) return;
      persist(
        async () => {
          const all = removed.map((t) => t.id);
          for (let n = 0; n < all.length; n += CHUNK) {
            const r = await deleteTasks(all.slice(n, n + CHUNK));
            if (!r.ok) return r;
          }
          return { ok: true };
        },
        () => setTasks([...tasksRef.current, ...removed.filter((t) => !tasksRef.current.some((x) => x.id === t.id))]),
      );
    },
    [allowed, canTasks, remote, persist, setTasks],
  );

  /** Troca uma iniciativa da lista pelo resultado de `fn`; sem efeito se ela não existe mais. */
  const patchInitiative = useCallback(
    (id: string, fn: (i: Initiative) => Initiative) => setBase(baseRef.current.map((i) => (i.id === id ? fn(i) : i))),
    [setBase],
  );

  const addInitiative = useCallback(
    (i: Initiative) => {
      if (!allowed(canInitiatives)) return;
      setBase([...baseRef.current, i]);
      if (!remote) return;
      persist(
        () => createInitiative(i),
        () => setBase(baseRef.current.filter((x) => x.id !== i.id)),
      );
    },
    [allowed, canInitiatives, remote, persist, setBase],
  );

  const addEpic = useCallback(
    (initiativeId: string, e: Epic) => {
      if (!allowed(canInitiatives)) return;
      const position = baseRef.current.find((i) => i.id === initiativeId)?.epics.length ?? 0;
      patchInitiative(initiativeId, (i) => ({ ...i, epics: [...i.epics, e] }));
      if (!remote) return;
      persist(
        () => createEpic(initiativeId, e, position),
        () => patchInitiative(initiativeId, (i) => ({ ...i, epics: i.epics.filter((x) => x.id !== e.id) })),
      );
    },
    [allowed, canInitiatives, remote, persist, patchInitiative],
  );

  const addGoal = useCallback(
    (initiativeId: string, epicId: string, t: EpicTask) => {
      if (!allowed(canInitiatives)) return;
      const position = baseRef.current.find((i) => i.id === initiativeId)?.epics.find((e) => e.id === epicId)?.tasks.length ?? 0;
      patchInitiative(initiativeId, (i) => ({
        ...i,
        epics: i.epics.map((e) => (e.id === epicId ? { ...e, tasks: [...e.tasks, t] } : e)),
      }));
      if (!remote) return;
      persist(
        () => createGoal(epicId, t, position),
        () =>
          patchInitiative(initiativeId, (i) => ({
            ...i,
            epics: i.epics.map((e) => (e.id === epicId ? { ...e, tasks: e.tasks.filter((x) => x.id !== t.id) } : e)),
          })),
      );
    },
    [allowed, canInitiatives, remote, persist, patchInitiative],
  );

  const setGoalTotal = useCallback(
    (initiativeId: string, epicId: string, goalId: string, total: number) => {
      if (!allowed(canInitiatives)) return;
      // O que a Agenda somou vem das tarefas feitas; o ajuste à mão é o resto, e não fica negativo.
      const shown = withAgenda(baseRef.current, tasksRef.current, today)
        .find((i) => i.id === initiativeId)
        ?.epics.find((e) => e.id === epicId)
        ?.tasks.find((t) => t.id === goalId);
      const stored = baseRef.current
        .find((i) => i.id === initiativeId)
        ?.epics.find((e) => e.id === epicId)
        ?.tasks.find((t) => t.id === goalId);
      if (!stored) return;
      const next = Math.max(0, total - (shown?.agendaDone ?? 0));
      const previous = stored.current;
      const put = (current: number) =>
        patchInitiative(initiativeId, (i) => ({
          ...i,
          epics: i.epics.map((e) => (e.id !== epicId ? e : { ...e, tasks: e.tasks.map((t) => (t.id === goalId ? { ...t, current } : t)) })),
        }));
      put(next);
      if (!remote) return;
      persist(
        () => setGoalCurrent(goalId, next),
        () => put(previous),
      );
    },
    [allowed, canInitiatives, remote, today, persist, patchInitiative],
  );

  // ---------- Editar ----------

  const editInitiative = useCallback(
    (id: string, fields: InitiativeFields, onFail?: () => void) => {
      const before = baseRef.current.find((i) => i.id === id);
      if (!before || !allowed(canInitiatives)) return null;
      const was: InitiativeFields = {
        title: before.title,
        pillar: before.pillar,
        priority: before.priority,
        owner: before.owner,
        shared: before.shared,
        reward: before.reward,
      };
      // As tarefas que perdem a ligação ficam na Agenda; o que foi desligado volta se a mudança é desfeita.
      const lost = linksLost(tasksRef.current, before, fields);
      const lostIds = new Set(lost.map((t) => t.id));
      const unlink = () => setTasks(tasksRef.current.map((t) => (lostIds.has(t.id) ? withoutLink(t) : t)));
      const relink = () => setTasks(tasksRef.current.map((t) => lost.find((x) => x.id === t.id) ?? t));
      patchInitiative(id, (i) => ({ ...i, ...fields }));
      if (lost.length > 0) unlink();
      if (remote)
        persist(
          () => updateInitiative({ id, ...fields }),
          () => {
            patchInitiative(id, (i) => ({ ...i, ...was }));
            relink();
            onFail?.();
          },
        );
      const undo = () => {
        patchInitiative(id, (i) => ({ ...i, ...was }));
        relink();
        if (remote)
          persist(
            async () => {
              const r = await updateInitiative({ id, ...was });
              return r.ok && lost.length > 0 ? saveAll(lost) : r;
            },
            () => {
              patchInitiative(id, (i) => ({ ...i, ...fields }));
              unlink();
            },
          );
      };
      return { lost: lost.length, undo };
    },
    [allowed, canInitiatives, remote, persist, patchInitiative, setTasks],
  );

  const editEpic = useCallback(
    (initiativeId: string, epicId: string, fields: EpicFields, onFail?: () => void) => {
      const before = baseRef.current.find((i) => i.id === initiativeId)?.epics.find((e) => e.id === epicId);
      if (!before || !allowed(canInitiatives)) return null;
      const was: EpicFields = { title: before.title, deadline: before.deadline, effort: before.effort, reward: before.reward };
      const put = (f: EpicFields) =>
        patchInitiative(initiativeId, (i) => ({ ...i, epics: i.epics.map((e) => (e.id === epicId ? { ...e, ...f } : e)) }));
      put(fields);
      if (remote)
        persist(
          () => updateEpic({ id: epicId, ...fields }),
          () => {
            put(was);
            onFail?.();
          },
        );
      return () => {
        put(was);
        if (remote)
          persist(
            () => updateEpic({ id: epicId, ...was }),
            () => put(fields),
          );
      };
    },
    [allowed, canInitiatives, remote, persist, patchInitiative],
  );

  const editGoal = useCallback(
    (initiativeId: string, epicId: string, goalId: string, fields: GoalFields, onFail?: () => void) => {
      const before = baseRef.current
        .find((i) => i.id === initiativeId)
        ?.epics.find((e) => e.id === epicId)
        ?.tasks.find((t) => t.id === goalId);
      if (!before || !allowed(canInitiatives)) return null;
      const was: GoalFields = { title: before.title, unit: before.unit, target: before.target, month: before.month };
      const put = (f: GoalFields) =>
        patchInitiative(initiativeId, (i) => ({
          ...i,
          epics: i.epics.map((e) =>
            e.id !== epicId
              ? e
              : {
                  ...e,
                  tasks: e.tasks.map((t) => {
                    if (t.id !== goalId) return t;
                    const { month, ...rest } = t;
                    void month;
                    return { ...rest, title: f.title, unit: f.unit, target: f.target, ...(f.month ? { month: f.month } : {}) };
                  }),
                },
          ),
        }));
      put(fields);
      if (remote)
        persist(
          () => updateGoal({ id: goalId, ...fields }),
          () => {
            put(was);
            onFail?.();
          },
        );
      return () => {
        put(was);
        if (remote)
          persist(
            () => updateGoal({ id: goalId, ...was }),
            () => put(fields),
          );
      };
    },
    [allowed, canInitiatives, remote, persist, patchInitiative],
  );

  // ---------- Excluir ----------

  /**
   * O que há de comum em excluir uma iniciativa, um épico ou uma meta: sai da tela na hora; as tarefas ligadas perdem a ligação
   * ou saem também; com banco, grava; e devolve o que desfaz (traz tudo de volta, com os mesmos códigos, e religa as tarefas).
   */
  const removal = useCallback(
    (o: {
      goalIds: string[];
      keepTasks: boolean;
      drop: () => void;
      back: () => void;
      call: () => Promise<SaveResult>;
      recreate: () => Promise<SaveResult>;
      onFail?: () => void;
    }): Undo | null => {
      if (!allowed(canInitiatives)) return null;
      const linked = tasksLinkedTo(tasksRef.current, o.goalIds);
      const originals = new Map(linked.map((t) => [t.id, t]));
      const applyTasks = () =>
        setTasks(
          o.keepTasks
            ? tasksRef.current.map((t) => (originals.has(t.id) ? withoutLink(t) : t))
            : tasksRef.current.filter((t) => !originals.has(t.id)),
        );
      const restoreTasks = () => {
        const present = new Set(tasksRef.current.map((t) => t.id));
        setTasks([...tasksRef.current.map((t) => originals.get(t.id) ?? t), ...linked.filter((t) => !present.has(t.id))]);
      };
      o.drop();
      if (linked.length > 0) applyTasks();
      if (remote)
        persist(o.call, () => {
          o.back();
          restoreTasks();
          o.onFail?.();
        });
      return () => {
        o.back();
        restoreTasks();
        if (remote)
          persist(
            async () => {
              const r = await o.recreate();
              return r.ok && linked.length > 0 ? saveAll(linked) : r;
            },
            () => {
              o.drop();
              if (linked.length > 0) applyTasks();
            },
          );
      };
    },
    [allowed, canInitiatives, remote, persist, setTasks],
  );

  const removeInitiative = useCallback(
    (id: string, keepTasks: boolean, onFail?: () => void) => {
      const gone = baseRef.current.find((i) => i.id === id);
      if (!gone) return null;
      return removal({
        goalIds: gone.epics.flatMap((e) => e.tasks.map((t) => t.id)),
        keepTasks,
        drop: () => setBase(baseRef.current.filter((i) => i.id !== id)),
        back: () => setBase(baseRef.current.some((i) => i.id === id) ? baseRef.current : [...baseRef.current, gone]),
        call: () => deleteInitiative({ id, keepTasks }),
        recreate: () => createInitiative(gone),
        onFail,
      });
    },
    [removal, setBase],
  );

  const removeEpic = useCallback(
    (initiativeId: string, epicId: string, keepTasks: boolean, onFail?: () => void) => {
      const owner = baseRef.current.find((i) => i.id === initiativeId);
      const position = owner?.epics.findIndex((e) => e.id === epicId) ?? -1;
      const gone = owner?.epics[position];
      if (!gone) return null;
      return removal({
        goalIds: gone.tasks.map((t) => t.id),
        keepTasks,
        drop: () => patchInitiative(initiativeId, (i) => ({ ...i, epics: i.epics.filter((e) => e.id !== epicId) })),
        back: () =>
          patchInitiative(initiativeId, (i) =>
            i.epics.some((e) => e.id === epicId) ? i : { ...i, epics: [...i.epics.slice(0, position), gone, ...i.epics.slice(position)] },
          ),
        call: () => deleteEpic({ id: epicId, keepTasks }),
        recreate: () => createEpic(initiativeId, gone, position),
        onFail,
      });
    },
    [removal, patchInitiative],
  );

  const removeGoal = useCallback(
    (initiativeId: string, epicId: string, goalId: string, keepTasks: boolean, onFail?: () => void) => {
      const epic = baseRef.current.find((i) => i.id === initiativeId)?.epics.find((e) => e.id === epicId);
      const position = epic?.tasks.findIndex((t) => t.id === goalId) ?? -1;
      const gone = epic?.tasks[position];
      if (!gone) return null;
      const inEpic = (fn: (e: Epic) => Epic) =>
        patchInitiative(initiativeId, (i) => ({ ...i, epics: i.epics.map((e) => (e.id === epicId ? fn(e) : e)) }));
      return removal({
        goalIds: [goalId],
        keepTasks,
        drop: () => inEpic((e) => ({ ...e, tasks: e.tasks.filter((t) => t.id !== goalId) })),
        back: () =>
          inEpic((e) =>
            e.tasks.some((t) => t.id === goalId) ? e : { ...e, tasks: [...e.tasks.slice(0, position), gone, ...e.tasks.slice(position)] },
          ),
        call: () => deleteGoal({ id: goalId, keepTasks }),
        recreate: () => createGoal(epicId, gone, position),
        onFail,
      });
    },
    [removal, patchInitiative],
  );

  const value = useMemo<Store>(
    () => ({
      viewer,
      today,
      tasks,
      initiatives,
      addTasks,
      updateTasks,
      removeTasks,
      addInitiative,
      addEpic,
      addGoal,
      setGoalTotal,
      editInitiative,
      editEpic,
      editGoal,
      removeInitiative,
      removeEpic,
      removeGoal,
    }),
    [
      viewer,
      today,
      tasks,
      initiatives,
      addTasks,
      updateTasks,
      removeTasks,
      addInitiative,
      addEpic,
      addGoal,
      setGoalTotal,
      editInitiative,
      editEpic,
      editGoal,
      removeInitiative,
      removeEpic,
      removeGoal,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAgenda(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAgenda precisa estar dentro de AgendaStoreProvider");
  return v;
}
