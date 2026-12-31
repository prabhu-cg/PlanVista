/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { staticHeads } from './scripts/static-heads.ts';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), staticHeads(loadEnv(mode, process.cwd()).VITE_SITE_URL)],
  server: { port: 5190, strictPort: true },
  preview: { port: 4190, strictPort: true },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
