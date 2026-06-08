import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Sourdough is offline-first by mandate: nothing leaves your device.
// The service worker precaches the whole app so it runs with network:0.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0, // keep assets as real files so the network panel reads true
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['art/**/*', 'fonts/**/*'],
      manifest: {
        name: 'Sourdough — own your algorithm',
        short_name: 'Sourdough',
        description:
          'A cozy, on-device recommender that re-ranks your Hacker News feed for YOU, tells you why every post rose or sank, and is yours to keep.',
        theme_color: '#FDC74D',
        background_color: '#F5ECD6',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'art/icon/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'art/icon/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'art/icon/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ttf,woff2,json}'],
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
      devOptions: { enabled: false },
    }),
  ],
})
