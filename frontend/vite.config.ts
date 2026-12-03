import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Plain static site: `npm run build` outputs `dist/`, servable by any CDN.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
