import type { Config } from "tailwindcss";

// Os valores das cores vêm de variáveis CSS (app/globals.css), uma por tema.
// Trocar de tema troca o conjunto de variáveis, sem mexer em nenhum componente.
const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--canvas)",
        surface: "var(--surface)",
        raised: "var(--raised)",
        edge: "var(--edge)",
        ink: "var(--text)",
        body: "var(--body)",
        muted: "var(--muted)",
        accent: "var(--accent)",
        success: "var(--success)",
        warning: "var(--warning)",
        danger: "var(--danger)",
      },
      fontFamily: {
        heading: ['"Manrope Variable"', "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        card: "16px",
        panel: "28px",
      },
    },
  },
  plugins: [],
};

export default config;
