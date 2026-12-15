"use client";

import { useState } from "react";
import Link from "next/link";
import { pillarColor, type Activity } from "@/lib/mock";
import { useAgenda } from "./agenda-store";
import { useCompletion } from "./task-completion";
import { fmtH } from "@/lib/tasks";

/**
 * As tarefas de hoje de quem está logado, as mesmas da Agenda: marcar aqui marca lá e, se a tarefa está ligada a uma meta,
 * soma na meta (e pergunta a quantidade quando a meta não é em horas). `items` são as de hoje calculadas no servidor,
 * mostradas até o estado da Agenda estar disponível.
 */
export function TodayList({ items }: { items: Activity[] }) {
  const { tasks, viewer, today } = useAgenda();
  const [notice, setNotice] = useState("");
  const { toggle, dialog } = useCompletion(setNotice);
  const mine = tasks.filter((t) => t.owner === viewer && t.date === today);
  const list: Activity[] = mine.length || !items.length ? mine : items;
  const total = list.reduce((s, i) => s + i.hours, 0);
  const finished = list.reduce((s, i) => s + (i.done ? i.hours : 0), 0);

  if (list.length === 0) {
    return <p className="text-body">Nada planejado para hoje. Abra a Agenda para adicionar uma tarefa.</p>;
  }

  return (
    <div>
      <ul className="divide-y divide-edge">
        {list.map((a) => (
          <li key={a.id}>
            <label className="flex cursor-pointer items-center gap-3 py-3">
              <input type="checkbox" checked={a.done} onChange={() => toggle(a.id)} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate ${a.done ? "text-muted line-through" : "text-ink"}`}>{a.title}</span>
                <span className="flex items-center gap-2 text-sm text-muted">
                  <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: pillarColor[a.pillar] }} />
                  {a.pillar}
                </span>
              </span>
              <span className="label tabular-nums">{fmtH(a.hours)} h</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="label mt-3">
        {fmtH(finished)} de {fmtH(total)} horas feitas hoje
      </p>
      <p role="status" className={notice ? "label mt-1 text-body" : "sr-only"}>
        {notice}
        {notice && (
          <>
            {" "}
            <Link href="/objetivos" className="text-accent hover:underline">
              Ver nas Iniciativas
            </Link>
          </>
        )}
      </p>
      {dialog}
    </div>
  );
}
