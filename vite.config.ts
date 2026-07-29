/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // MapLibre はワーカーを module worker として起動するので ESM で出力する
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      output: {
        // NFR-1: 初期チャンクを小さく保つ。地図エンジンと空間演算の
        // 2つが重いので、それぞれ別チャンクへ切り出す。
        manualChunks(id) {
          if (id.includes('node_modules/maplibre-gl')) return 'maplibre';
          if (id.includes('node_modules/@turf') || id.includes('node_modules/polygon-clipping')) {
            return 'turf';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
