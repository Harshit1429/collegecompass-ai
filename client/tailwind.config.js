/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#172B3A", 900: "#0F1F2B", 800: "#172B3A", 700: "#223B4D", 600: "#2E4C61" },
        ink: "#202C36",
        forest: { DEFAULT: "#244C40", 50: "#EAF0ED", 100: "#D3E1DA" },
        teal: { DEFAULT: "#285B5B", 50: "#E8F0EF", 100: "#CFE0DF" },
        ivory: "#F6F3EC",
        parchment: "#EFEAE0",
        gold: { DEFAULT: "#B49A65", 50: "#F5F0E5", 100: "#EBE1CB" },
        bronze: "#98784E",
        slate: { DEFAULT: "#697782", 300: "#A3ADB5" },
        stone: { DEFAULT: "#D9D5CC", 50: "#F3F1EC" },
        rust: { DEFAULT: "#9A4A3A", 50: "#F6ECE9" },
      },
      fontFamily: {
        sans: ["Manrope", "system-ui", "sans-serif"],
        serif: ["Newsreader", "Georgia", "serif"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      borderRadius: { DEFAULT: "6px", sm: "4px", md: "8px" },
      boxShadow: {
        panel: "0 1px 0 rgba(23,43,58,0.04)",
        pop: "0 12px 32px -12px rgba(23,43,58,0.28)",
      },
      maxWidth: { prose: "68ch" },
    },
  },
  plugins: [],
};
