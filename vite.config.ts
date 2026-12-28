/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const preview = process.env.VITE_PREVIEW === '1';
const base = preview ? './' : process.env.GITHUB_PAGES === '1' ? (process.env.PAGES_BASE ?? '/project-85/') : '/';

export default defineConfig({
  base,
  ...(preview && { build: { rolldownOptions: { output: { codeSplitting: false, entryFileNames: 'app.js', assetFileNames: '[name][extname]' } } } }),
  plugins: [
    react(),
    VitePWA({
      disable: preview,
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: [
        'favicon.svg',
        'favicon-32.png',
        'favicon-64.png',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-512x512-maskable.png',
      ],
      manifest: {
        id: '/',
        name: 'P90',
        short_name: 'P90',
        description:
          'Training, food, sleep and weight in one place.',
        theme_color: '#0B0D10',
        background_color: '#0B0D10',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait-primary',
        start_url: base,
        scope: base,
        lang: 'en',
        categories: ['health', 'fitness', 'lifestyle'],
        shortcuts: [
          { name: 'Say it', short_name: 'Say it', description: 'Speak or type what to log', url: `${base}#/?log=voice` },
          { name: 'Log water', short_name: 'Water', url: `${base}#/?log=water` },
          { name: 'Log weight', short_name: 'Weight', url: `${base}#/?log=weight` },
          { name: 'Start workout', short_name: 'Workout', url: `${base}#/train?play=1` },
        ],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2,webmanifest,pdf,bin}'],
        // Brand masters are source assets for icon generation — not runtime-needed.
        globIgnores: ['**/brand/**'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/api/],
        runtimeCaching: [
          {
            // Exercise GIFs: seen once (or fetched ahead for this week), then they play with no signal.
            urlPattern: ({ url }) => url.hostname === 'cdn.jsdelivr.net' && /\.(gif|jpg)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'p85-exercises',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 180 },
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'p85-fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/src/**/*.test.ts'],
  },
});
