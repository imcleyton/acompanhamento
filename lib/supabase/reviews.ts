// Revisões e meses fechados lidos do banco, no servidor. São de quem os escreveu e de mais ninguém (RLS): cada pessoa só recebe
// os seus. Só roda com o Supabase ligado.

import { cache } from "react";
import { houseKeeper } from "../access";
import type { Person, Review } from "../mock";
import type { MonthClosing } from "../painel";
import { guestPerson } from "./house";
import { closingFromRow, reviewFromRow, type ClosingRow, type ReviewRow } from "./mappers";
import { createClient } from "./server";
import { getSessionUser } from "./session";

export type ReviewData = { person: Person | null; reviews: Review[]; closings: MonthClosing[] };

/** Lê tudo de uma vez. Se o banco não responder, falha de verdade: mostrar vazio faria a pessoa achar que perdeu as revisões. */
export const readReviewData = cache(async (): Promise<ReviewData> => {
  const me = await getSessionUser();
  if (!me || !me.role) return { person: null, reviews: [], closings: [] };
  const person = me.role === "keeper" ? houseKeeper : guestPerson;
  const supabase = await createClient();
  const [reviews, closings] = await Promise.all([
    supabase.from("reviews").select("id, author_id, kind, period, summary, date, key, answers, priorities"),
    supabase
      .from("month_closings")
      .select("owner_id, month, salary, trading, closed_on, house_snapshot")
      .order("month", { ascending: true }),
  ]);
  const failed = [reviews, closings].find((r) => r.error);
  if (failed?.error) throw new Error(`Não consegui ler as revisões: ${failed.error.message}`);
  return {
    person,
    reviews: ((reviews.data ?? []) as ReviewRow[]).map((r) => reviewFromRow(r, person)),
    closings: ((closings.data ?? []) as ClosingRow[]).map(closingFromRow),
  };
});

/**
 * As revisões e os fechamentos de quem está sendo visto. Revisão é pessoal: na prévia "Ver como" (que mostra a outra pessoa)
 * não há nada para mostrar, porque o que é dela não passa para o Cleyton nem pela prévia.
 */
export async function readReviewsOf(viewer: Person): Promise<{ reviews: Review[]; closings: MonthClosing[] }> {
  const data = await readReviewData();
  return data.person === viewer ? { reviews: data.reviews, closings: data.closings } : { reviews: [], closings: [] };
}
