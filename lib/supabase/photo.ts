// A foto do perfil no Storage do Supabase (bucket privado "avatars", um arquivo por pessoa). Só roda no servidor.
// O que a tela manda (um JPEG de 256 px dentro de um texto) é conferido de novo aqui, pelo conteúdo, e regravado como um JPEG
// novo e limpo (sem EXIF e sem o que mais o arquivo trouxer) antes de ir para o Storage. O nome do arquivo é sempre gerado aqui.

import type { SupabaseClient } from "@supabase/supabase-js";
import { PHOTO_SIZE, isStoredPhoto } from "../profile";

export const PHOTO_BUCKET = "avatars";
/** O bucket também recusa o que passar de 200 KB; um JPEG de 256 px tem poucas dezenas de KB. */
export const PHOTO_OUT_MAX_BYTES = 200 * 1024;
const BAD_PHOTO = "Não consegui ler essa imagem. Escolha outra.";

export type Normalized = { ok: true; bytes: Buffer } | { ok: false; error: string };

/** Confere a foto de verdade (é um JPEG que abre, de tamanho razoável) e devolve o JPEG quadrado de 256 px que vai ser guardado. */
export async function normalizePhoto(dataUrl: unknown): Promise<Normalized> {
  if (!isStoredPhoto(dataUrl)) return { ok: false, error: "A foto não está no formato esperado. Escolha outra." };
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  const jpeg = bytes.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (!jpeg) return { ok: false, error: BAD_PHOTO };
  try {
    const { default: sharp } = await import("sharp");
    const img = sharp(bytes, { failOn: "error", limitInputPixels: 4096 * 4096 });
    const meta = await img.metadata();
    const { format, width, height } = meta;
    if (format !== "jpeg" || !width || !height || width < 32 || height < 32 || width > 2048 || height > 2048)
      return { ok: false, error: BAD_PHOTO };
    const out = await img
      .rotate()
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "centre" })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
    if (out.length === 0 || out.length > PHOTO_OUT_MAX_BYTES) return { ok: false, error: BAD_PHOTO };
    return { ok: true, bytes: out };
  } catch {
    return { ok: false, error: BAD_PHOTO };
  }
}

/** O caminho de uma foto nova: <casa>/<pessoa>/<id-gerado>.jpg (a política do bucket confere as duas primeiras partes). */
export const newPhotoPath = (houseId: string, personId: string) => `${houseId}/${personId}/${crypto.randomUUID()}.jpg`;

/** Envia a foto. Devolve null se deu certo, ou um aviso para a tela. */
export async function uploadPhoto(supabase: SupabaseClient, path: string, bytes: Buffer): Promise<string | null> {
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
  return error ? "Não consegui guardar a foto agora. Tente de novo em instantes." : null;
}

/** Apaga arquivos de foto. É o último passo e nunca derruba o salvamento: um arquivo que sobrar não aparece em lugar nenhum. */
export async function removePhotos(supabase: SupabaseClient, paths: (string | null | undefined)[]): Promise<void> {
  const list = paths.filter((p): p is string => typeof p === "string" && p.length > 0);
  if (list.length === 0) return;
  try {
    await supabase.storage.from(PHOTO_BUCKET).remove(list);
  } catch {
    /* sem rede ou sem permissão: o arquivo fica sem uso */
  }
}

/** A foto de um perfil, como bytes de JPEG: do Storage ou, na foto que ainda estava no banco, do texto antigo. */
export async function readPhoto(
  supabase: SupabaseClient,
  row: { photo: string | null; photo_path: string | null },
): Promise<Uint8Array | null> {
  if (row.photo_path) {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(row.photo_path);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }
  if (isStoredPhoto(row.photo)) return new Uint8Array(Buffer.from(row.photo.slice(row.photo.indexOf(",") + 1), "base64"));
  return null;
}
