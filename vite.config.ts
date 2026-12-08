import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A relative base lets the static build run from any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 },
});
