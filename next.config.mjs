/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pasta de saída do build. Fica ".next" no uso normal; só os testes usam outra, para não misturar os dois modos.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Número da versão (7 primeiras letras do commit no Vercel), mostrado em Configurações → Conta para conferir qual versão está aberta.
  env: { NEXT_PUBLIC_APP_VERSION: (process.env.VERCEL_GIT_COMMIT_SHA || "local").slice(0, 7) },
};

export default nextConfig;
