import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0fdf6",
          100: "#dcfced",
          500: "#1a9c5f",
          600: "#13804d",
          700: "#0f663f",
        },
      },
    },
  },
  plugins: [],
};

export default config;
