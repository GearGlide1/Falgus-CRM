import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  envDir: '../..',
  plugins: [react()],
  build: { target: 'es2022' },
  server: {
    host: '127.0.0.1',
    headers: { 'Cache-Control': 'no-store' },
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
});
