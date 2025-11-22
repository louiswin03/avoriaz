import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Ajout de cette section pour s'assurer que Vite reconnaît la configuration PostCSS
  css: {
    // Utilise explicitement le fichier postcss.config.js à la racine du projet
    postcss: path.resolve(__dirname, 'postcss.config.js'),
  },
})