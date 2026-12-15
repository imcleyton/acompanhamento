/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pasta de saída do build. Fica ".next" no uso normal; só os testes usam outra, para não misturar os dois modos.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
