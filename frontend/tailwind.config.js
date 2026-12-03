/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        canvas: "#F4F6FB",
        surface: {
          DEFAULT: "#FFFFFF",
          muted: "#F8FAFC",
          elevated: "#F1F5F9",
          hover: "#E2E8F0",
        },
        line: {
          subtle: "#E8ECF4",
          DEFAULT: "#DCE3EE",
          strong: "#CBD5E1",
        },
        brand: {
          DEFAULT: "#5B46F6",
          hover: "#4B36E0",
          muted: "#7C6AF7",
          soft: "#EEF0FF",
          text: "#5B46F6",
        },
        content: {
          primary: "#0F172A",
          secondary: "#475569",
          muted: "#64748B",
        },
      },
      transitionDuration: {
        micro: "150ms",
        component: "240ms",
        section: "360ms",
        data: "520ms",
      },
      transitionTimingFunction: {
        "out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "in-out-cubic": "cubic-bezier(0.65, 0, 0.35, 1)",
        subtle: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
