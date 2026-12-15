// Ligação com o Supabase. Só a URL do projeto e a chave PÚBLICA (publishable/anon) entram aqui, vindas das variáveis de ambiente.
// A chave de administrador (service role) nunca é usada neste app. Sem as duas variáveis, o app roda em modo de exemplo, sem login.
//
// As variáveis NEXT_PUBLIC_* são lidas com o nome inteiro de propósito: é assim que o Next as embute no código na hora do build.

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured = () => Boolean(supabaseUrl && supabaseKey);
