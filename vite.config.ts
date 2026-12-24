import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'models/*.onnx', 'ort/*.wasm', 'ort/*.mjs'],
      manifest: {
        name: 'ChekiScan — 拍立得自動掃瞄器',
        short_name: 'ChekiScan',
        description: '純本地離線 AI 拍立得自動掃瞄、透視拉直與白邊調色工具',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024, // Allow caching ONNX & WASM up to 30MB
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,mjs,onnx}'],
        runtimeCaching: [
          {
            urlPattern: /\/(models|ort)\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cheki-ai-assets-v1',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
        ],
      },
    }),
  ],
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  worker: {
    format: 'es',
  },
});
