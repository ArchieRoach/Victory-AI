/** @type {import('tailwindcss').Config} */
module.exports = {
  // No sticky hover on touch screens: hover: styles only where a real pointer can hover.
  future: { hoverOnlyWhenSupported: true },
  darkMode: ["class"],
  content: [
    './pages/**/*.{js,jsx}',
    './components/**/*.{js,jsx}',
    './app/**/*.{js,jsx}',
    './src/**/*.{js,jsx}',
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        // Victory AI custom colors — resolve to CSS vars set in src/index.css
        // (light by default, dark via prefers-color-scheme / <html data-theme>).
        // Hex source of truth: src/theme/theme.js (the one theme file; installed as CSS variables at start-up)
        victory: {
          bg: "rgb(var(--victory-bg) / <alpha-value>)",
          card: "rgb(var(--victory-card) / <alpha-value>)",
          "card-highlight": "rgb(var(--victory-card-highlight) / <alpha-value>)",
          border: "rgb(var(--victory-border) / <alpha-value>)",
          lime: "rgb(var(--victory-lime) / <alpha-value>)",
          orange: "rgb(var(--victory-orange) / <alpha-value>)",
          teal: "rgb(var(--victory-teal) / <alpha-value>)",
          danger: "rgb(var(--victory-danger) / <alpha-value>)",
          text: "rgb(var(--victory-text) / <alpha-value>)",
          muted: "rgb(var(--victory-muted) / <alpha-value>)",
        }
      },
      fontFamily: {
        heading: ["Switzer", "Inter", "system-ui", "sans-serif"],
        body: ["Switzer", "Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "Switzer", "ui-monospace", "monospace"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { transform: "translateY(10px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
        "pulse-glow": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(232, 255, 71, 0.4)" },
          "50%": { boxShadow: "0 0 20px 10px rgba(232, 255, 71, 0.2)" },
        },
        "confetti": {
          "0%": { transform: "translateY(0) rotate(0deg)", opacity: "1" },
          "100%": { transform: "translateY(100vh) rotate(720deg)", opacity: "0" },
        },
        "slide-down": {
          from: { transform: "translate(-50%, -20px)", opacity: "0" },
          to:   { transform: "translate(-50%, 0)",     opacity: "1" },
        },
        "scale-in": {
          from: { transform: "scale(0.95)", opacity: "0" },
          to:   { transform: "scale(1)",    opacity: "1" },
        },
        "bounce-slow": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%":      { transform: "translateY(-12px)" },
        },
        "sway": {
          "0%, 100%": { transform: "rotate(-2.5deg) translateX(-3px)" },
          "50%":      { transform: "rotate(2.5deg) translateX(3px)" },
        },
        "float-up": {
          "0%":   { transform: "translate(0, 0) scale(0.6)", opacity: "0" },
          "12%":  { transform: "translate(0, -20px) scale(1)", opacity: "1" },
          "100%": { transform: "translate(var(--drift, 0px), -240px) scale(0.9)", opacity: "0" },
        },
        "fly-across": {
          "0%":   { transform: "translateX(110vw)",  opacity: "0" },
          "8%":   { opacity: "1" },
          "88%":  { opacity: "1" },
          "100%": { transform: "translateX(-110vw)", opacity: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "slide-up": "slide-up 0.3s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
        "confetti": "confetti 3s ease-out forwards",
        "slide-down": "slide-down 0.35s cubic-bezier(0.34,1.56,0.64,1) both",
        "scale-in": "scale-in 0.25s cubic-bezier(0.23,1,0.32,1) both",
        "sway": "sway 3.2s ease-in-out infinite",
        "bounce-slow": "bounce-slow 1.4s ease-in-out infinite",
        "fly-across": "fly-across 4s linear forwards",
        "float-up": "float-up 1.8s ease-out both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}
