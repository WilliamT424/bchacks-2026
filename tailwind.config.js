/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx}",
    "./src/components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // The design tokens in src/styles/tokens.css (docs/design.md), so pages can write `bg-surface text-muted`.
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        "surface-3": "var(--surface-3)",
        fill: "var(--fill)",
        "fill-strong": "var(--fill-strong)",
        line: "var(--border)",
        separator: "var(--separator)",
        fg: "var(--text)",
        muted: "var(--text-muted)",
        faint: "var(--text-faint)",
        accent: "var(--accent)",
        "accent-fill": "var(--accent-fill)",
        "accent-soft": "var(--accent-soft)",
        "on-accent": "var(--on-accent)",
        ok: "var(--ok)",
        warn: "var(--warn)",
        bad: "var(--bad)",
        info: "var(--info)",
      },
      // iOS text styles (Dynamic Type defaults): `text-headline`, `text-footnote`, …
      fontSize: {
        "large-title": ["34px", { lineHeight: "41px", letterSpacing: "-0.022em", fontWeight: "700" }],
        title1: ["28px", { lineHeight: "34px", letterSpacing: "-0.02em", fontWeight: "700" }],
        title2: ["22px", { lineHeight: "28px", letterSpacing: "-0.018em", fontWeight: "700" }],
        title3: ["20px", { lineHeight: "25px", letterSpacing: "-0.016em", fontWeight: "600" }],
        headline: ["17px", { lineHeight: "22px", letterSpacing: "-0.012em", fontWeight: "600" }],
        body: ["17px", { lineHeight: "22px", letterSpacing: "-0.012em" }],
        callout: ["16px", { lineHeight: "21px", letterSpacing: "-0.01em" }],
        subhead: ["15px", { lineHeight: "20px", letterSpacing: "-0.008em" }],
        footnote: ["13px", { lineHeight: "18px", letterSpacing: "-0.004em" }],
        caption: ["12px", { lineHeight: "16px", letterSpacing: "0" }],
        caption2: ["11px", { lineHeight: "13px", letterSpacing: "0.006em" }],
      },
      borderRadius: {
        sm: "var(--r-sm)",
        md: "var(--r-md)",
        lg: "var(--r-lg)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        pop: "var(--shadow-pop)",
      },
    },
  },
  plugins: [],
};
