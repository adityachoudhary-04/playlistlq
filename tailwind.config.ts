import type { Config } from "tailwindcss";
export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { primary: "var(--accent)", card: "var(--surface)", border: "var(--border)" } } },
  plugins: [],
} satisfies Config;
