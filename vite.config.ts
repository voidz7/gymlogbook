import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Every path is relative, so the same build works at any address,
// including https://<user>.github.io/<any-repository-name>/.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // "prompt" = a new version waits until the app asks for it. Never reloads by itself.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: './',
        name: 'Gym Logbook',
        short_name: 'Logbook',
        description: 'A private, offline gym logbook.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0c0a',
        theme_color: '#0b0c0a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? process.env.npm_package_version ?? 'dev') },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
