"use client";

import { useState, type ReactNode } from "react";
import { QuantityDialog } from "./quantity-dialog";
import { useAgenda } from "./agenda-store";
import { READONLY_MESSAGE, useAccess } from "./access-provider";
import type { Task } from "@/lib/mock";
import { amountText, contribution, fmtH, isHoursUnit } from "@/lib/tasks";
import { findGoal, goalLabel } from "@/lib/initiatives";
import { monthName } from "@/lib/dates";

/**
 * Marcar e desmarcar tarefa como feita, igual na Agenda e no Painel. Concluir tarefa ligada a uma meta soma na meta:
 * em horas, soma as horas da tarefa; em outra unidade, abre a janela que pergunta quanto contou. `onNotice` recebe o texto
 * de quanto a meta ficou. `dialog` precisa ser renderizado pela tela.
 */
export function useCompletion(onNotice: (text: string) => void): { toggle: (id: string) => void; dialog: ReactNode } {
  const { tasks, initiatives, updateTasks } = useAgenda();
  const { canEdit, notify } = useAccess();
  const [asking, setAsking] = useState<Task | null>(null);

  function goalNotice(t: Task, n: number, undo: boolean) {
    const f = findGoal(initiatives, t.link);
    if (!f) return "";
    const total = Math.max(0, f.goal.current + (undo ? -n : n));
    const label = goalLabel(f.goal, monthName);
    return `${undo ? "Tirou" : "Somou"} ${amountText(n, f.goal.unit)} ${undo ? "de" : "em"} ${label}: ${fmtH(total)} de ${amountText(f.goal.target, f.goal.unit)}.`;
  }

  function toggle(id: string) {
    if (!canEdit("agenda")) return notify(READONLY_MESSAGE);
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    const f = findGoal(initiatives, t.link);
    if (t.done) {
      updateTasks([id], (x) => ({ ...x, done: false }));
      if (f) onNotice(goalNotice(t, contribution(t, f.goal.unit), true));
      return;
    }
    // Meta em horas soma as horas da tarefa, sem perguntar. Meta de outra unidade pergunta quanto contou.
    if (f && !isHoursUnit(f.goal.unit)) return void setAsking(t);
    updateTasks([id], (x) => ({ ...x, done: true }));
    if (f) onNotice(goalNotice(t, contribution(t, f.goal.unit), false));
  }

  function complete(t: Task, amount: number) {
    updateTasks([t.id], (x) => ({ ...x, done: true, amount }));
    onNotice(goalNotice({ ...t, amount }, amount, false));
  }

  const f = asking ? findGoal(initiatives, asking.link) : null;
  const dialog = (
    <QuantityDialog
      open={asking !== null}
      onClose={() => setAsking(null)}
      taskTitle={asking?.title ?? ""}
      goalTitle={f ? goalLabel(f.goal, monthName) : ""}
      unit={f?.goal.unit ?? ""}
      initial={asking?.amount ?? 1}
      missing={f ? Math.max(0, f.goal.target - f.goal.current) : 0}
      onConfirm={(n) => asking && complete(asking, n)}
    />
  );
  return { toggle, dialog };
}
