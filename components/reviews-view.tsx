"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "./page-header";
import { Choice } from "./choice";
import { FormFrame, Dialog } from "./dialog";
import { WeekCard } from "./reviews-week";
import { MonthDetail, MonthList } from "./reviews-month";
import { AssistantCard, PastReviews } from "./reviews-list";
import { formatShort } from "@/lib/dates";
import type { Answers, Review } from "@/lib/mock";
import type { MonthClosing } from "@/lib/painel";
import {
  cleanPriorities,
  closeMonth,
  emptyAnswers,
  hasAnswers,
  monthlySummaryText,
  monthNumbers,
  reopenMonth,
  reviewOf,
  sortReviews,
  statusOf,
  upsertReview,
  weeklySummaryText,
  type MonthView,
  type WeekSummary,
} from "@/lib/reviews";
import { useProfiles } from "./profile-provider";

type Tab = "semanal" | "mensal";
const tabs: { value: Tab; label: string }[] = [
  { value: "semanal", label: "Semanal" },
  { value: "mensal", label: "Mensal" },
];
type Notice = { text: string; undo?: () => void } | null;

/** Tela Revisões: a semanal (resumo, perguntas e prioridades) e a mensal (onde se fecha o mês). */
export function ReviewsView({
  today,
  goal,
  hasIncome,
  aporteMeta,
  week,
  months,
  closings: initialClosings,
  reviews: initialReviews,
  initialTab,
  initialMonth,
}: {
  today: string;
  goal: number;
  hasIncome: boolean;
  aporteMeta: number;
  week: WeekSummary;
  months: MonthView[];
  closings: MonthClosing[];
  reviews: Review[];
  initialTab: Tab;
  initialMonth: string;
}) {
  const { current } = useProfiles();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [reviews, setReviews] = useState(() => sortReviews(initialReviews));
  const [closings, setClosings] = useState(initialClosings);
  const [notice, setNotice] = useState<Notice>(null);
  const nextId = useRef(1);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  // ---------- Semanal ----------
  const savedWeek = reviewOf(reviews, "Semanal", week.from);
  const pad3 = (p: string[] = []) => [p[0] ?? "", p[1] ?? "", p[2] ?? ""];
  const [wAnswers, setWAnswers] = useState<Answers>(savedWeek?.answers ?? emptyAnswers);
  const [wPriorities, setWPriorities] = useState<string[]>(pad3(savedWeek?.priorities));
  const [wEditing, setWEditing] = useState(false);
  const [wError, setWError] = useState("");

  function saveWeek() {
    if (!hasAnswers(wAnswers)) {
      setWError("Escreva ao menos uma resposta para salvar a revisão.");
      return;
    }
    setWError("");
    const before = { reviews, answers: wAnswers, priorities: wPriorities, editing: wEditing };
    const r: Review = {
      id: savedWeek?.id ?? `rn-${nextId.current++}`,
      author: savedWeek?.author ?? current,
      kind: "Semanal",
      period: week.label,
      summary: weeklySummaryText(week.hours, wAnswers),
      date: today,
      key: week.from,
      answers: wAnswers,
      priorities: cleanPriorities(wPriorities),
    };
    setReviews((list) => upsertReview(list, r));
    setWEditing(false);
    setNotice({
      text: "Revisão da semana salva.",
      undo: () => {
        setReviews(before.reviews);
        setWAnswers(before.answers);
        setWPriorities(before.priorities);
        setWEditing(before.editing);
      },
    });
  }

  // ---------- Mensal ----------
  const [month, setMonth] = useState(initialMonth);
  const [drafts, setDrafts] = useState<Record<string, Answers>>({});
  const [reopen, setReopen] = useState<string | null>(null);
  const view = months.find((m) => m.month === month) ?? months[months.length - 1];
  const idx = months.indexOf(view);
  const draftOf = (m: string): Answers => drafts[m] ?? reviewOf(reviews, "Mensal", m)?.answers ?? emptyAnswers;

  function closeSelected() {
    const next = closeMonth(closings, view, today);
    if (next === closings) return;
    const before = { closings, reviews };
    const answers = draftOf(view.month);
    const n = monthNumbers(view, next);
    const prevReview = reviewOf(reviews, "Mensal", view.month);
    const r: Review = {
      id: prevReview?.id ?? `rn-${nextId.current++}`,
      author: prevReview?.author ?? current,
      kind: "Mensal",
      period: view.label,
      summary: monthlySummaryText(n, goal, answers),
      date: today,
      key: view.month,
      ...(hasAnswers(answers) ? { answers } : {}),
    };
    setClosings(next);
    setReviews((list) => upsertReview(list, r));
    setNotice({
      text: `${view.label} fechado.`,
      undo: () => {
        setClosings(before.closings);
        setReviews(before.reviews);
      },
    });
  }

  function confirmReopen() {
    if (!reopen) return;
    const before = closings;
    const label = months.find((m) => m.month === reopen)?.label ?? reopen;
    setClosings(reopenMonth(closings, reopen));
    setReopen(null);
    setNotice({ text: `${label} reaberto.`, undo: () => setClosings(before) });
  }

  const reopenView = months.find((m) => m.month === reopen);
  const reopenClosing = closings.find((c) => c.month === reopen);

  return (
    <>
      <PageHeader screen="revisoes" title="Revisões" subtitle="Semanal e mensal, com o fechamento do mês" />

      <Choice label="Tipo de revisão" options={tabs} value={tab} onChange={setTab} className="mb-6" />

      <p role="status" className={notice ? "label mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body" : "sr-only"}>
        {notice?.text}
        {notice?.undo && (
          <button
            type="button"
            className="rounded-md text-accent hover:underline"
            onClick={() => {
              notice.undo?.();
              setNotice({ text: "Desfeito." });
            }}
          >
            Desfazer
          </button>
        )}
      </p>

      {tab === "semanal" && (
        <div className="grid grid-cols-12 gap-4" data-tab="semanal">
          <WeekCard
            week={week}
            saved={savedWeek}
            editing={wEditing}
            answers={wAnswers}
            priorities={wPriorities}
            error={wError}
            onAnswers={setWAnswers}
            onPriorities={setWPriorities}
            onSave={saveWeek}
            onEdit={() => {
              setWAnswers(savedWeek?.answers ?? emptyAnswers);
              setWPriorities(pad3(savedWeek?.priorities));
              setWEditing(true);
            }}
            onCancelEdit={() => {
              setWAnswers(savedWeek?.answers ?? emptyAnswers);
              setWPriorities(pad3(savedWeek?.priorities));
              setWError("");
              setWEditing(false);
            }}
          />
          <div className="col-span-12 space-y-4 lg:col-span-5">
            <AssistantCard />
            <PastReviews reviews={reviews} closings={closings} />
          </div>
        </div>
      )}

      {tab === "mensal" && (
        <div className="grid grid-cols-12 gap-4" data-tab="mensal">
          <MonthList months={months} closings={closings} selected={view.month} today={today} hasIncome={hasIncome} onSelect={setMonth} />
          <MonthDetail
            view={view}
            prev={idx > 0 ? months[idx - 1] : undefined}
            closings={closings}
            reviews={reviews}
            today={today}
            goal={goal}
            hasIncome={hasIncome}
            aporteMeta={aporteMeta}
            answers={draftOf(view.month)}
            onAnswers={(a) => setDrafts((d) => ({ ...d, [view.month]: a }))}
            onClose={closeSelected}
            onReopen={() => setReopen(view.month)}
          />
          <div className="col-span-12 lg:col-span-12">
            <PastReviews reviews={reviews} closings={closings} />
          </div>
        </div>
      )}

      <Dialog open={reopen !== null} onClose={() => setReopen(null)} title="Reabrir o mês">
        <FormFrame
          title={`Reabrir ${reopenView ? reopenView.label.split(" de ")[0].toLowerCase() : "o mês"}?`}
          submitLabel={`Reabrir ${reopenView ? reopenView.label.split(" de ")[0].toLowerCase() : "o mês"}`}
          onClose={() => setReopen(null)}
          onSubmit={(e) => {
            e.preventDefault();
            confirmReopen();
          }}
        >
          <div className="space-y-3 text-body">
            <p>
              O valor guardado no fechamento deixa de valer
              {reopenClosing && reopenView && statusOf(reopenView, closings, today) === "fechado"
                ? ` (faturamento de R$ ${(reopenClosing.salary + reopenClosing.trading).toLocaleString("pt-BR")})`
                : ""}
              . O mês volta a acompanhar os dados ao vivo até você fechá-lo de novo.
            </p>
            <p>No Painel, ele passa a aparecer como "Falta fechar" e o gráfico usa o valor ao vivo. A revisão escrita fica guardada.</p>
            {reopenClosing && <p className="label">Fechado em {formatShort(reopenClosing.closedOn)}.</p>}
          </div>
        </FormFrame>
      </Dialog>
    </>
  );
}
