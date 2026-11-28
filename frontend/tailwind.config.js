import { readFileSync } from "node:fs";

/*
 * Colours are read from src/styles/tokens.css, so that file stays the single
 * source of truth: change a --color-* value there and both the CSS variables
 * and the Tailwind utilities (bg-primary, text-text-muted ...) follow.
 */
const tokens = readFileSync(new URL("./src/styles/tokens.css", import.meta.url), "utf8");
const colors = Object.fromEntries(
  [...tokens.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map(([, name, hex]) => [name, hex]),
);

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors,
      fontFamily: {
        display: "var(--font-display)",
        sans: "var(--font-sans)",
      },
      fontSize: {
        display: "var(--text-display)",
        h1: "var(--text-h1)",
        h2: "var(--text-h2)",
        h3: "var(--text-h3)",
      },
      borderRadius: {
        card: "var(--radius-card)",
        control: "var(--radius-control)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        raised: "var(--shadow-raised)",
      },
      spacing: {
        13: "3.25rem",
        15: "3.75rem",
        sidebar: "var(--spacing-sidebar)",
      },
    },
  },
  plugins: [],
};
