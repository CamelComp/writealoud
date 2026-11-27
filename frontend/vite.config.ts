import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Site estático puro: `npm run build` gera `dist/`, servível por qualquer CDN.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
