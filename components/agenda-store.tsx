"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { READONLY_MESSAGE, useAccess } from "./access-provider";
import type { Epic, EpicTask, Initiative, Person, Task } from "@/lib/mock";
import { withAgenda } from "@/lib/initiatives";
import type { ISODate } from "@/lib/dates";
import { createEpic, createGoal, createInitiative, deleteTasks, saveTasks, setGoalCurrent, type SaveResult } from "@/app/actions/agenda";

/**
 * A Agenda e as Iniciativas são uma coisa só: as duas telas leem e mudam este mesmo estado. Concluir uma tarefa ligada a
 * uma meta soma na meta na hora, e o que se planeja a partir de uma meta aparece na Agenda.
 *
 * Sem banco, o estado vive só na sessão do navegador (some ao recarregar). Com banco (`remote`), cada mudança aparece na hora
 * e é gravada em seguida, uma de cada vez e na ordem; se a gravação falhar, a mudança é desfeita e a tela avisa.
 * Na prévia "Ver como" nada é gravado.
 */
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
};

const Ctx = createContext<Store | null>(null);

/** Quantas tarefas vão por gravação; o servidor aceita até 800. */
const CHUNK = 400;
/** Depois de uma gravação, por quanto tempo uma página nova do servidor ainda pode estar mais velha que ela. */
const SETTLE_MS = 2000;
/** Depois de quanto tempo com a aba escondida os dados são relidos ao voltar a ela. */
const STALE_AFTER_MS = 60_000;
export const PREVIEW_MESSAGE = 'Na prévia "Ver como" nada é gravado. Saia da prévia para editar.';

const sameTask = (a: Task, b: Task) => JSON.stringify(a) === JSON.stringify(b);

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
  const router = useRouter();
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
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  /** Quando a última gravação terminou: uma página mandada de novo logo depois pode ser mais velha que ela e não vale. */
  const settledAt = useRef(0);
  const persist = useCallback(
    (run: () => Promise<SaveResult>, undo: () => void) => {
      pending.current += 1;
      queue.current = queue.current
        .then(async () => {
          let result: SaveResult;
          try {
            result = await run();
          } catch {
            result = { ok: false, message: "Sem conexão com o servidor. Confira a internet e tente de novo." };
          }
          if (!result.ok) {
            undo();
            notify(`Não consegui gravar: ${result.message}`);
          }
        })
        .finally(() => {
          pending.current -= 1;
          settledAt.current = Date.now();
        });
    },
    [notify],
  );

  // Com banco, a página que o servidor manda de novo (depois de "Ver como", ou de voltar à aba) vale mais que o estado daqui,
  // desde que não haja gravação em andamento nem tenha acabado de haver uma. Trocar de pessoa na prévia vale sempre.
  const lastViewer = useRef(viewer);
  useEffect(() => {
    if (!remote) return;
    const changedViewer = lastViewer.current !== viewer;
    lastViewer.current = viewer;
    if (!changedViewer && (pending.current > 0 || Date.now() - settledAt.current < SETTLE_MS)) return;
    setTasks(initialTasks);
    setBase(initialInitiatives);
  }, [remote, viewer, initialTasks, initialInitiatives, setTasks, setBase]);

  // Quem volta ao app depois de um tempo (o celular no bolso, a outra pessoa mexendo) vê o que mudou.
  useEffect(() => {
    if (!remote) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS && pending.current === 0) {
        hiddenAt = 0;
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [remote, router]);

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

  const value = useMemo<Store>(
    () => ({ viewer, today, tasks, initiatives, addTasks, updateTasks, removeTasks, addInitiative, addEpic, addGoal, setGoalTotal }),
    [viewer, today, tasks, initiatives, addTasks, updateTasks, removeTasks, addInitiative, addEpic, addGoal, setGoalTotal],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAgenda(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAgenda precisa estar dentro de AgendaStoreProvider");
  return v;
}
