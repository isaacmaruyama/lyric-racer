import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: {
          desk: "#efe8d8",
          bg: "#f7f2e7",
          sheet: "#fffdf8",
          edge: "#e5dcc8",
          rule: "#cfdae4",
          line: "#d4c9b4",
        },
        ink: {
          DEFAULT: "#1f2430",
          soft: "#4d483f",
          muted: "#7c7466",
          faint: "#ada493",
          line: "#2c2721",
        },
        redpen: {
          DEFAULT: "#c83e2b",
          dark: "#a42f20",
          wash: "#f9e8e4",
          margin: "#dc7e70",
        },
        bluepen: {
          DEFAULT: "#24558a",
          dark: "#193d66",
          wash: "#e8eff6",
        },
        forest: {
          DEFAULT: "#216e43",
          wash: "#e5f1e9",
        },
        marker: {
          DEFAULT: "#f6e38e",
          soft: "#fbf1c0",
          ochre: "#b87614",
        },
        plum: {
          DEFAULT: "#6d3c7a",
          wash: "#f1e9f4",
        },
      },
      fontFamily: {
        serif: ['"Iowan Old Style"', '"Palatino Linotype"', '"Book Antiqua"', "Georgia", "serif"],
        mono: ['"American Typewriter"', '"Courier Prime"', '"Courier New"', "ui-monospace", "SFMono-Regular", "monospace"],
        sans: ["-apple-system", "BlinkMacSystemFont", '"Helvetica Neue"', "Helvetica", "Arial", "sans-serif"],
      },
      boxShadow: {
        "paper-sm": "2px 2px 0px #2c2721",
        paper: "3px 3px 0px #2c2721",
        "paper-lg": "5px 5px 0px #2c2721",
        "paper-soft": "0 1px 0 rgba(44, 39, 33, 0.08), 0 8px 20px -12px rgba(44, 39, 33, 0.18)",
      },
    },
  },
  plugins: [],
};
export default config;
