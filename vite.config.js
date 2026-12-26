import { defineConfig } from 'vite';

export default defineConfig({
  base: '/iron-talon/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
