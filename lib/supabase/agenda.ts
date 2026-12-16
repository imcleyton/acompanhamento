// Iniciativas, épicos, metas e tarefas lidos do banco, no servidor. Quem vê o quê é do banco (RLS): cada pessoa recebe as
// suas e as compartilhadas com a casa. Só roda com o Supabase ligado.

import { cache } from "react";
import { people, type Initiative, type Person, type Task } from "../mock";
import { getHouse } from "./house";
import { goalIndex, initiativesFromRows, tasksFromRows, type EpicRow, type GoalRow, type InitiativeRow, type TaskRow } from "./mappers";
import { createClient } from "./server";

export type Agenda = { initiatives: Initiative[]; tasks: Task[] };

/** Lê tudo de uma vez. Se o banco não responder, falha de verdade: mostrar vazio faria a pessoa achar que perdeu os dados. */
export const readAgenda = cache(async (): Promise<Agenda> => {
  const supabase = await createClient();
  const [house, inits, epics, goals, tasks] = await Promise.all([
    getHouse(),
    supabase.from("initiatives").select("id, owner_id, title, pillar, priority, start_date, reward, shared, created_at"),
    supabase.from("epics").select("id, initiative_id, title, deadline, effort, reward, position"),
    supabase.from("epic_tasks").select("id, epic_id, title, unit, target, current, month, position"),
    supabase.from("tasks").select("id, owner_id, title, pillar, date, hours, shared, done, link_epic_task_id, amount, series, created_at"),
  ]);
  const failed = [inits, epics, goals, tasks].find((r) => r.error);
  if (failed?.error) throw new Error(`Não consegui ler iniciativas e agenda: ${failed.error.message}`);

  const byId = new Map<string, Person>();
  for (const person of people) {
    const id = house.ids[person];
    if (id) byId.set(id, person);
  }
  const personOf = (id: string) => byId.get(id) ?? null;
  const initiatives = initiativesFromRows(
    (inits.data ?? []) as InitiativeRow[],
    (epics.data ?? []) as EpicRow[],
    (goals.data ?? []) as GoalRow[],
    personOf,
  );
  return { initiatives, tasks: tasksFromRows((tasks.data ?? []) as TaskRow[], goalIndex(initiatives), personOf) };
});
