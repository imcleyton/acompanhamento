// A casa lida do banco, no servidor: perfis das duas pessoas, cor do sistema de cada uma, o acesso da outra pessoa e as metas.
// Só roda com o Supabase ligado; as regras de quem vê o quê são do banco (RLS), com a identidade da sessão.

import { cache } from "react";
import { defaultMatrix, houseKeeper } from "../access";
import { people, type Person } from "../mock";
import { defaultProfiles, type AccentId, type ProfileData } from "../profile";
import type { Settings } from "../settings";
import {
  accentFromRow,
  matrixFromRows,
  personOfRole,
  profileFromRow,
  settingsFromRow,
  type House,
  type HousePerson,
  type ProfileRow,
} from "./mappers";
import { createClient } from "./server";

export const guestPerson: Person = people.find((p) => p !== houseKeeper) ?? houseKeeper;

export const getHouse = cache(async (): Promise<House> => {
  const supabase = await createClient();
  const [profs, levels, invites] = await Promise.all([
    supabase.from("profiles").select("id, role, name, nickname, color, accent, phrase, photo, photo_path"),
    supabase.from("access_levels").select("member_id, screen, level"),
    supabase.from("invites").select("email, role, used_at"),
  ]);

  const profiles: Record<Person, ProfileData> = { ...defaultProfiles };
  const accents = Object.fromEntries(people.map((p) => [p, "padrao"])) as Record<Person, AccentId>;
  const has: Record<string, boolean> = {};
  const ids = Object.fromEntries(people.map((p) => [p, null])) as Record<Person, string | null>;
  let memberId: string | null = null;
  for (const row of (profs.data ?? []) as ProfileRow[]) {
    const person = personOfRole(row.role, houseKeeper, guestPerson);
    if (!person) continue;
    profiles[person] = profileFromRow(row, defaultProfiles[person]);
    accents[person] = accentFromRow(row);
    has[person] = true;
    ids[person] = row.id;
    if (row.role === "member") memberId = row.id;
  }

  const memberLevels = (levels.data ?? []).filter((l) => l.member_id === memberId);
  const matrix = memberId ? matrixFromRows(memberLevels) : { ...defaultMatrix };

  const waiting = (invites.data ?? []).find((i) => i.role === "member" && !i.used_at);
  const list: HousePerson[] = people.map((person) => ({
    person,
    hasAccount: !!has[person],
    waitingEmail: !has[person] && person === guestPerson ? (waiting?.email ?? undefined) : undefined,
  }));
  return { ids, profiles, accents, matrix, people: list };
});

export const readSettings = cache(async (): Promise<Settings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("house_settings").select("*").limit(1).maybeSingle();
  return settingsFromRow(data as Record<string, unknown> | null);
});
