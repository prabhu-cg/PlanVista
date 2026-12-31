/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { staticHeads } from './scripts/static-heads.ts';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), staticHeads(loadEnv(mode, process.cwd()).VITE_SITE_URL)],
  server: { port: 5190, strictPort: true },
  // Fetched only when an export is used; listed so development doesn't reload the page then.
  optimizeDeps: {
    include: [
      'fflate',
      'jspdf',
      'mediabunny',
      'three-gpu-pathtracer',
      'three-mesh-bvh',
      'three/examples/jsm/postprocessing/Pass.js',
      'three/examples/jsm/exporters/GLTFExporter.js',
      'three/examples/jsm/loaders/GLTFLoader.js',
      'three/examples/jsm/postprocessing/EffectComposer.js',
      'three/examples/jsm/postprocessing/GTAOPass.js',
      'three/examples/jsm/postprocessing/OutputPass.js',
      'three/examples/jsm/postprocessing/RenderPass.js',
    ],
  },
  preview: { port: 4190, strictPort: true },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
