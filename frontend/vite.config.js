import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative base works at both root (Docker/Vercel) and subpaths (GitHub Pages);
  // Pages CI can also override explicitly via VITE_BASE_PATH.
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Recharts (and its d3 dependencies) dwarf the app code, so give them
        // their own long-cached chunk instead of one large bundle.
        manualChunks: {
          charts: ['recharts'],
        },
      },
    },
  },
  server: {
    port: 5173,
  },
})
