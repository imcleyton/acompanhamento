// A foto de perfil de alguém da casa. Só abre para quem está logado e é da mesma casa (o banco confere: o perfil e o arquivo
// são lidos com a sessão da pessoa). O endereço leva a versão da foto (?v=...), então o navegador a guarda para sempre.

import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { readPhoto } from "@/lib/supabase/photo";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const none = (status: number) => new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) return none(404);
  const { id } = await params;
  if (!UUID.test(id)) return none(404);
  const me = await getSessionUser();
  if (!me || !me.houseId) return none(401);
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("photo, photo_path").eq("id", id).maybeSingle();
  if (!data) return none(404);
  const bytes = await readPhoto(supabase, {
    photo: (data.photo as string | null) ?? null,
    photo_path: (data.photo_path as string | null) ?? null,
  });
  if (!bytes) return none(404);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": 'inline; filename="foto.jpg"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
