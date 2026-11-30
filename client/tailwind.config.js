/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Brand: Primary Purple #6555E2, Soft Lavender #B7AEF4, Background #F5F5F8
        brand: { DEFAULT: "#6555E2", 700: "#4A3BC4", 600: "#5646D6", 300: "#B7AEF4", 200: "#D4CEFA", 100: "#E7E4FC", 50: "#F3F1FE" },
        lavender: "#B7AEF4",
        canvas: "#F5F5F8",
        parchment: "#F3F1FE",
        ink: { DEFAULT: "#1E1B39", soft: "#3A3756" },
        slate: { DEFAULT: "#6E6B85", 300: "#A9A7BB" },
        stone: { DEFAULT: "#ECEBF2", 50: "#F8F8FB" },
        success: { DEFAULT: "#1F9D6B", 50: "#E9F7F0" },
        warn: { DEFAULT: "#B26A00", 50: "#FFF5E6" },
        danger: { DEFAULT: "#D6455A", 50: "#FDEDEF" },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      borderRadius: { DEFAULT: "10px", sm: "8px", md: "14px", xl: "14px", "2xl": "18px" },
      boxShadow: {
        card: "0 1px 2px rgba(30,27,57,0.04), 0 10px 30px -16px rgba(30,27,57,0.12)",
        pop: "0 18px 48px -16px rgba(30,27,57,0.28)",
        brand: "0 10px 24px -10px rgba(101,85,226,0.55)",
      },
      maxWidth: { prose: "68ch" },
    },
  },
  plugins: [],
};
