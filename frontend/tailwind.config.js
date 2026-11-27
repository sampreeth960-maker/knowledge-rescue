/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ivory: "#F7F6F2",
        navy: "#172536",
        steel: "#416B8A",
        sage: "#758777",
        warmgrey: "#777B80",
        softborder: "#E7E5DF",
      },
      fontFamily: {
        heading: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        sans: ["Inter", '"Noto Sans Telugu"', "system-ui", "sans-serif"],
        telugu: ['"Noto Sans Telugu"', "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
