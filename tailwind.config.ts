import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        heading: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      colors: {
        background: "#F5F5F7",
        foreground: "#1D1D1F",
        muted: {
          DEFAULT: "#F0F0F3",
          foreground: "#6E6E73",
        },
        primary: {
          DEFAULT: "#0F4C3A",
          hover: "#0B3B2D",
          soft: "#EEF5F2",
          foreground: "#FFFFFF",
        },
        amberBrand: {
          DEFAULT: "#B45309",
          bright: "#F59E0B",
          soft: "#FEF3C7",
        },
        border: "rgba(0, 0, 0, 0.08)",
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#1D1D1F",
        },
      },
      borderRadius: {
        card: "18px",
      },
      boxShadow: {
        apple: "0 1px 2px rgba(0, 0, 0, 0.03), 0 8px 24px -12px rgba(0, 0, 0, 0.08)",
        sheet: "-8px 0 32px rgba(0, 0, 0, 0.08)",
      },
      keyframes: {
        appleShake: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%": { transform: "translateX(-6px)" },
          "40%": { transform: "translateX(6px)" },
          "60%": { transform: "translateX(-4px)" },
          "80%": { transform: "translateX(4px)" },
        },
        pillPop: {
          "0%": { transform: "scale(0.92)" },
          "60%": { transform: "scale(1.06)" },
          "100%": { transform: "scale(1)" },
        },
      },
      animation: {
        "apple-shake": "appleShake 0.42s cubic-bezier(0.36, 0.07, 0.19, 0.97) both",
        "pill-pop": "pillPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [animate],
};

export default config;
