/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Exact Teal Treasury Palette
        krPage: "#f5f4ee",
        krPaper: "#ffffff",
        krInk: "#10292d",
        krMuted: "#66726f",
        krRule: "#e2e0d6",
        krDeep: "#0c2f35",
        krDeepInk: "#eef2ec",
        krDeepMuted: "#93aaa6",
        krGold: "#8c7b33",
        krGoldBright: "#a8963f",
        krLilac: "#cdc8f6",
        krLilacBright: "#a9a2ee",
        krLilacInk: "#1e1a44",
        krAccent: "#0f3238",
        krGood: "#2f7d57",
        // Compatibility aliases mapped onto Teal Treasury tokens
        paper: "#f5f4ee",
        surface: "#ffffff",
        ink: "#10292d",
        rule: "#e2e0d6",
        slateMuted: "#66726f",
      },
      fontFamily: {
        sans: [
          '"Inter Tight"',
          '"Inter"',
          '"Noto Sans Telugu"',
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        display: [
          '"Inter Tight"',
          '"Inter"',
          '"Noto Sans Telugu"',
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        krSoft: "0 2px 6px rgba(16, 41, 45, 0.04)",
        krCard: "0 18px 40px -22px rgba(16, 41, 45, 0.16)",
        krDevice: "0 40px 80px -30px rgba(16, 41, 45, 0.35)",
        krFloat: "0 18px 36px -14px rgba(12, 47, 53, 0.42)",
        krDeep: "0 28px 60px -28px rgba(12, 47, 53, 0.55)",
      },
      borderRadius: {
        krCard: "16px",
        krPanel: "22px",
        krDeep: "20px",
      },
    },
  },
  plugins: [],
};
