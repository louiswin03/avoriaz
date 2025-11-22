/** @type {import('tailwindcss').Config} */
export default {
  // CRUCIAL: Indique à Tailwind où chercher les classes CSS à générer
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Pour utiliser une police par défaut plus agréable
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}