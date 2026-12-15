"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { READONLY_MESSAGE, useAccess } from "./access-provider";
import type { Epic, EpicTask, Initiative, Person, Task } from "@/lib/mock";
import { withAgenda } from "@/lib/initiatives";
import type { ISODate } from "@/lib/dates";

/**
 * A Agenda e as Iniciativas são uma coisa só: as duas telas leem e mudam este mesmo estado. Concluir uma tarefa ligada a
 * uma meta soma na meta na hora, e o que se planeja a partir de uma meta aparece na Agenda.
 * O estado vive na sessão do navegador (some ao recarregar a página). Com o banco, `tasks` e `base` passam a vir do Supabase
 * e cada função abaixo vira uma gravação, sem mudar as telas.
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
  /** Muda uma iniciativa e o que há dentro dela. `current` das metas é o que foi feito fora da Agenda. */
  patchInitiative: (id: string, fn: (i: Initiative) => Initiative) => void;
  addInitiative: (i: Initiative) => void;
  addEpic: (initiativeId: string, e: Epic) => void;
  addGoal: (initiativeId: string, epicId: string, t: EpicTask) => void;
  /** Põe o total da meta num valor: o que a Agenda já somou fica, e a diferença vai no ajuste à mão (nunca abaixo de zero). */
  setGoalTotal: (initiativeId: string, epicId: string, goalId: string, total: number) => void;
};

const Ctx = createContext<Store | null>(null);

export function AgendaStoreProvider({
  tasks: initialTasks,
  initiatives: initialInitiatives,
  viewer,
  today,
  children,
}: {
  tasks: Task[];
  initiatives: Initiative[];
  viewer: Person;
  today: ISODate;
  children: ReactNode;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [base, setBase] = useState(initialInitiatives);
  const initiatives = useMemo(() => withAgenda(base, tasks, today), [base, tasks, today]);

  // Defesa em profundidade: mesmo que uma tela deixe passar, quem só pode ver não muda tarefas nem iniciativas.
  const { canEdit, notify } = useAccess();
  const canTasks = canEdit("agenda");
  const canInitiatives = canEdit("iniciativas");

  const addTasks = useCallback(
    (list: Task[]) => (canTasks ? setTasks((ts) => [...ts, ...list]) : notify(READONLY_MESSAGE)),
    [canTasks, notify],
  );
  const updateTasks = useCallback(
    (ids: string[], fn: (t: Task) => Task) =>
      canTasks ? setTasks((ts) => ts.map((t) => (ids.includes(t.id) ? fn(t) : t))) : notify(READONLY_MESSAGE),
    [canTasks, notify],
  );
  const removeTasks = useCallback(
    (ids: string[]) => (canTasks ? setTasks((ts) => ts.filter((t) => !ids.includes(t.id))) : notify(READONLY_MESSAGE)),
    [canTasks, notify],
  );
  const patchInitiative = useCallback(
    (id: string, fn: (i: Initiative) => Initiative) =>
      canInitiatives ? setBase((list) => list.map((i) => (i.id === id ? fn(i) : i))) : notify(READONLY_MESSAGE),
    [canInitiatives, notify],
  );
  const addInitiative = useCallback(
    (i: Initiative) => (canInitiatives ? setBase((list) => [...list, i]) : notify(READONLY_MESSAGE)),
    [canInitiatives, notify],
  );
  const addEpic = useCallback(
    (initiativeId: string, e: Epic) => patchInitiative(initiativeId, (i) => ({ ...i, epics: [...i.epics, e] })),
    [patchInitiative],
  );
  const addGoal = useCallback(
    (initiativeId: string, epicId: string, t: EpicTask) =>
      patchInitiative(initiativeId, (i) => ({
        ...i,
        epics: i.epics.map((e) => (e.id === epicId ? { ...e, tasks: [...e.tasks, t] } : e)),
      })),
    [patchInitiative],
  );

  const setGoalTotal = useCallback(
    (initiativeId: string, epicId: string, goalId: string, total: number) => {
      // O que a Agenda somou vem das tarefas feitas; o ajuste à mão é o resto, e não fica negativo.
      const now = initiatives
        .find((i) => i.id === initiativeId)
        ?.epics.find((e) => e.id === epicId)
        ?.tasks.find((t) => t.id === goalId);
      const fromAgenda = now?.agendaDone ?? 0;
      patchInitiative(initiativeId, (i) => ({
        ...i,
        epics: i.epics.map((e) =>
          e.id !== epicId
            ? e
            : { ...e, tasks: e.tasks.map((t) => (t.id === goalId ? { ...t, current: Math.max(0, total - fromAgenda) } : t)) },
        ),
      }));
    },
    [initiatives, patchInitiative],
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
      patchInitiative,
      addInitiative,
      addEpic,
      addGoal,
      setGoalTotal,
    }),
    [viewer, today, tasks, initiatives, addTasks, updateTasks, removeTasks, patchInitiative, addInitiative, addEpic, addGoal, setGoalTotal],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAgenda(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAgenda precisa estar dentro de AgendaStoreProvider");
  return v;
}
