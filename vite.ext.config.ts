import { defineConfig } from 'vite'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Builds the Hacker News browser extension (Manifest V3): the content script as
// a single self-contained IIFE, plus the static manifest / popup / icons.
const root = process.cwd()

export default defineConfig({
  publicDir: false, // the extension ships its own icons; don't copy the web app's public/
  build: {
    outDir: 'dist-ext',
    emptyOutDir: true,
    target: 'es2020',
    minify: false,
    lib: {
      entry: resolve(root, 'src/extension/content.ts'),
      formats: ['iife'],
      name: 'Sourdough',
      fileName: () => 'content.js',
    },
    rollupOptions: { output: { inlineDynamicImports: true, extend: true } },
  },
  plugins: [
    {
      name: 'sd-copy-ext-static',
      closeBundle() {
        const out = resolve(root, 'dist-ext')
        copyFileSync(resolve(root, 'extension/manifest.json'), resolve(out, 'manifest.json'))
        copyFileSync(resolve(root, 'extension/popup.html'), resolve(out, 'popup.html'))
        mkdirSync(resolve(out, 'icons'), { recursive: true })
        const iconsDir = resolve(root, 'extension/icons')
        for (const f of readdirSync(iconsDir)) copyFileSync(resolve(iconsDir, f), resolve(out, 'icons', f))
      },
    },
  ],
})
