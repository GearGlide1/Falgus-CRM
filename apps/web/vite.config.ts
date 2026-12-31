import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', '');
  return {
    envDir: '../..',
    plugins: [react()],
    define: {
      'import.meta.env.VITE_DATA_MODE': JSON.stringify(
        env.VITE_DATA_MODE || (mode === 'live' ? 'live' : 'demo'),
      ),
    },
    build: { target: 'es2022' },
    server: {
      host: '127.0.0.1',
      proxy: { '/api': 'http://localhost:4000' },
    },
  };
});
