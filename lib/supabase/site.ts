// O endereço do próprio site (para o link do e-mail de recuperação voltar para cá). Sai dos cabeçalhos do pedido; o Supabase só
// aceita voltar para endereços liberados em Authentication → URL Configuration, então um cabeçalho forjado não leva a lugar nenhum.

export function siteOrigin(get: (name: string) => string | null): string {
  const origin = get("origin");
  if (origin && /^https?:\/\/[^/\s]+$/.test(origin)) return origin;
  const host = (get("x-forwarded-host") ?? get("host") ?? "localhost:3000").split(",")[0].trim();
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = (get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto}://${host}`;
}
