import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, existsSync } from 'node:fs'

export default defineConfig({
  base: '/hangar/',
  build: { outDir: 'docs', emptyOutDir: true },
  // GitHub Pages serves 404.html for deep links, so it must be the app itself
  plugins: [react(), { name: 'spa-404', closeBundle() { if (existsSync('docs/index.html')) copyFileSync('docs/index.html', 'docs/404.html') } }],
})
