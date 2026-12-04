import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: "hsl(var(--primary))",
        "primary-hover": "hsl(var(--primary-hover))",
        "primary-subtle": "hsl(var(--primary-subtle))",
        "primary-foreground": "hsl(var(--primary-foreground))",
        muted: "hsl(var(--muted))",
        accent: "hsl(var(--accent))",
        "accent-subtle": "hsl(var(--accent-subtle))",
        sand: "hsl(var(--sand))",
        success: "hsl(var(--success))",
        warning: "hsl(var(--warning))",
        "success-subtle": "hsl(var(--success-subtle))",
        "warning-subtle": "hsl(var(--warning-subtle))",
        "warning-foreground": "hsl(var(--warning-foreground))",
        danger: "hsl(var(--danger))",
        "danger-subtle": "hsl(var(--danger-subtle))",
      },
      fontFamily: {
        sans: ["Arial", "sans-serif"],
        heading: ["Montserrat", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
