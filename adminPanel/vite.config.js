import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = 'http://localhost:4000';

export default defineConfig({
  root: 'ui',
  plugins: [react()],
  server: {
    port: 5181,
    strictPort: true,
    proxy: { '/api': API, '/uploads': API },
  },
  build: { outDir: '../dist', emptyOutDir: true },
});
