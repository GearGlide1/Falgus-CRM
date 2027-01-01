import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', 'VITE_');
  const apiUrl = (env.VITE_API_URL || process.env.VITE_API_URL || '').trim();
  if (mode === 'production' && !apiUrl) {
    throw new Error(
      'VITE_API_URL is required for production builds. Set it to the API base URL (e.g. https://falgus-crm.onrender.com).',
    );
  }

  return {
    envDir: '../..',
    plugins: [react()],
    build: { target: 'es2022' },
    server: {
      host: '127.0.0.1',
      headers: { 'Cache-Control': 'no-store' },
      proxy: { '/api': 'http://127.0.0.1:4000' },
    },
  };
});
