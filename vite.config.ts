import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'VELOCITY X',
        short_name: 'Velocity X',
        description: 'A 3D sports car racing simulator. One car, one circuit, real vehicle physics.',
        theme_color: '#0b0e14',
        background_color: '#0b0e14',
        display: 'fullscreen',
        orientation: 'landscape',
        start_url: './index.html',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html'
      }
    })
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 6000
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts']
  }
} as never);
