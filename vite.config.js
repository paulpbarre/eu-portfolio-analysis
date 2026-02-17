import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { manifestApi } from './vite-plugin-manifest-api.js';

export default defineConfig({
  plugins: [react(), manifestApi()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0', // Listen on all interfaces
    port: 5174,
  },
});