import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, existsSync } from 'node:fs'

export default defineConfig({
  base: '/hangar/',
  build: { outDir: 'docs', emptyOutDir: true, rolldownOptions: { output: { assetFileNames: a => /\.mjs$/.test(a.names?.[0] ?? '') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]' } } },
  // the reader for old and locked Access files expects these from Node
  resolve: { alias: [{ find: /^buffer$/, replacement: 'buffer/' }, { find: /^stream$/, replacement: 'readable-stream' }] },
  // GitHub Pages serves 404.html for deep links, so it must be the app itself
  plugins: [react(), { name: 'code-margin', transform(t, id) { if (!/@codemirror\/view\/dist\/index\.js/.test(id)) return; const o = t.replaceAll('1000 /* VP.Margin */', '5000 /* VP.Margin */').replaceAll('250 /* VP.MaxCoverMargin */', '1250 /* VP.MaxCoverMargin */'); if (o === t) this.warn('The code editor changed: lines past the edge may load late.'); return { code: o, map: null } } }, // keep more lines ready above and below
     { name: 'spa-404', closeBundle() { if (existsSync('docs/index.html')) copyFileSync('docs/index.html', 'docs/404.html') } }],
})
