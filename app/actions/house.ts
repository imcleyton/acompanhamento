"use server";

// Ações de quem está logado sobre a casa: perfil, cor do sistema, acesso da outra pessoa e metas.
// Cada uma confere os dados de novo no servidor e depois grava com a sessão da pessoa, então o banco (RLS) decide por último.

import { configurable, defaultMatrix, levels, type Configurable, type Level } from "@/lib/access";
import {
  cleanProfile,
  isPhotoUrl,
  isStoredPhoto,
  palette,
  PHOTO_URL,
  validateProfile,
  avatarColors,
  type AccentId,
  type ProfileData,
} from "@/lib/profile";
import { checkSettings, fields, type FieldId, type Settings } from "@/lib/settings";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { profileUpdate, settingsUpdate } from "@/lib/supabase/mappers";
import { newPhotoPath, normalizePhoto, removePhotos, uploadPhoto } from "@/lib/supabase/photo";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session";

export type ActionResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): ActionResult => ({ ok: false, error });
const NOT_ALLOWED = "Você não tem permissão para fazer essa mudança.";
const TRY_AGAIN = "Não consegui salvar agora. Tente de novo em instantes.";

async function whoAmI() {
  if (!isSupabaseConfigured()) return null;
  const me = await getSessionUser();
  return me && me.houseId && me.role ? { ...me, houseId: me.houseId, role: me.role } : null;
}

export async function saveProfile(input: ProfileData): Promise<ActionResult> {
  const me = await whoAmI();
  if (!me) return fail(NOT_ALLOWED);
  const p = cleanProfile(input);
  if (Object.keys(validateProfile(p)).length > 0) return fail("Confira o nome, o apelido e a frase.");
  if (!avatarColors.some((c) => c.id === p.color)) return fail("Escolha uma das cores da lista.");
  if (p.photo !== null && !isStoredPhoto(p.photo) && !isPhotoUrl(p.photo))
    return fail("A foto não está no formato esperado. Escolha outra.");
  // Foto que já está no banco: só vale se for a da própria pessoa, e nada muda nela.
  if (p.photo !== null && isPhotoUrl(p.photo) && PHOTO_URL.exec(p.photo)?.[1] !== me.id)
    return fail("A foto não está no formato esperado. Escolha outra.");
  const supabase = await createClient();

  // Foto: uma nova vai para o Storage antes de o perfil apontar para ela; ao tirar ou trocar, o arquivo antigo some por último.
  const photoCols: { photo?: null; photo_path?: string | null } = {};
  let newPath: string | null = null;
  let oldPath: string | null = null;
  if (p.photo === null || isStoredPhoto(p.photo)) {
    const { data: cur } = await supabase.from("profiles").select("photo, photo_path").eq("id", me.id).maybeSingle();
    oldPath = (cur?.photo_path as string | null | undefined) ?? null;
    if (p.photo === null) {
      if (cur?.photo || oldPath) {
        photoCols.photo = null;
        photoCols.photo_path = null;
      }
    } else {
      const img = await normalizePhoto(p.photo);
      if (!img.ok) return fail(img.error);
      newPath = newPhotoPath(me.houseId, me.id);
      const problem = await uploadPhoto(supabase, newPath, img.bytes);
      if (problem) return fail(problem);
      photoCols.photo = null;
      photoCols.photo_path = newPath;
    }
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ ...profileUpdate(p), ...photoCols })
    .eq("id", me.id)
    .select("id");
  if (error || !data || data.length === 0) {
    await removePhotos(supabase, [newPath]);
    return fail(TRY_AGAIN);
  }
  if (photoCols.photo_path !== undefined && oldPath !== newPath) await removePhotos(supabase, [oldPath]);
  return { ok: true };
}

/**
 * Leva para o Storage a foto que ainda estava no banco no formato antigo (profiles.photo). Roda uma vez, quando a própria
 * pessoa abre o sistema: só ela escreve na própria pasta. Se a foto não passar na conferência, ela fica como está.
 */
export async function migrateOwnPhoto(): Promise<ActionResult> {
  const me = await whoAmI();
  if (!me) return fail(NOT_ALLOWED);
  const supabase = await createClient();
  const { data: cur } = await supabase.from("profiles").select("photo, photo_path").eq("id", me.id).maybeSingle();
  if (!cur || cur.photo_path || !cur.photo) return { ok: true };
  const img = await normalizePhoto(cur.photo);
  if (!img.ok) return fail(img.error);
  const path = newPhotoPath(me.houseId, me.id);
  const problem = await uploadPhoto(supabase, path, img.bytes);
  if (problem) return fail(problem);
  const { data, error } = await supabase
    .from("profiles")
    .update({ photo: null, photo_path: path })
    .eq("id", me.id)
    .is("photo_path", null)
    .select("id");
  if (error || !data || data.length === 0) {
    await removePhotos(supabase, [path]);
    return fail(TRY_AGAIN);
  }
  return { ok: true };
}

export async function saveAccent(accent: AccentId): Promise<ActionResult> {
  const me = await whoAmI();
  if (!me) return fail(NOT_ALLOWED);
  if (!palette.some((c) => c.id === accent)) return fail("Escolha uma das cores da lista.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ accent }).eq("id", me.id).select("id");
  if (error || !data || data.length === 0) return fail(TRY_AGAIN);
  return { ok: true };
}

/** O id da outra pessoa da casa (quem não cuida dela), se a conta já existe. */
async function memberId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id").eq("role", "member").limit(1).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

const NO_GUEST = `A conta da outra pessoa ainda não foi criada no Supabase. Até lá vale o acesso padrão.`;

export async function setAccessLevel(screen: Configurable, level: Level): Promise<ActionResult> {
  const me = await whoAmI();
  if (!me || me.role !== "keeper") return fail(NOT_ALLOWED);
  if (!(configurable as readonly string[]).includes(screen) || !levels.includes(level)) return fail("Escolha um nível da lista.");
  const id = await memberId();
  if (!id) return fail(NO_GUEST);
  const supabase = await createClient();
  const { data, error } = await supabase.from("access_levels").update({ level }).eq("member_id", id).eq("screen", screen).select("screen");
  if (error || !data || data.length === 0) return fail(TRY_AGAIN);
  return { ok: true };
}

export async function resetAccess(): Promise<ActionResult> {
  const me = await whoAmI();
  if (!me || me.role !== "keeper") return fail(NOT_ALLOWED);
  const id = await memberId();
  if (!id) return fail(NO_GUEST);
  const supabase = await createClient();
  for (const screen of configurable) {
    const { data, error } = await supabase
      .from("access_levels")
      .update({ level: defaultMatrix[screen] })
      .eq("member_id", id)
      .eq("screen", screen)
      .select("screen");
    if (error || !data || data.length === 0) return fail(TRY_AGAIN);
  }
  return { ok: true };
}

export type SaveSettingsResult = { ok: true; settings: Settings } | { ok: false; error: string; errors?: Partial<Record<FieldId, string>> };

/** Salva as metas da casa. O que chega é o texto digitado: é conferido aqui, igual à tela, antes de gravar. */
export async function saveSettings(raw: Record<FieldId, string>): Promise<SaveSettingsResult> {
  const me = await whoAmI();
  if (!me || me.role !== "keeper") return { ok: false, error: NOT_ALLOWED };
  const text = Object.fromEntries(fields.map((f) => [f.id, typeof raw?.[f.id] === "string" ? raw[f.id] : ""])) as Record<FieldId, string>;
  const { errors, values } = checkSettings(text);
  if (Object.keys(errors).length > 0) return { ok: false, error: "Confira os campos marcados.", errors };
  const next = values as Settings;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("house_settings")
    .update(settingsUpdate(next))
    .eq("house_id", me.houseId as string)
    .select("house_id");
  if (error || !data || data.length === 0) return { ok: false, error: TRY_AGAIN };
  return { ok: true, settings: next };
}
