import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@mom-helper': path.resolve(__dirname, 'mom-helper'),
      '@schedule-helper': path.resolve(__dirname, 'schedule-helper'),
    },
  },
  build: {
    rollupOptions: {
      input: {
        home: path.resolve(__dirname, 'index.html'),
        'mom-helper': path.resolve(__dirname, 'mom-helper/index.html'),
        'schedule-helper': path.resolve(__dirname, 'schedule-helper/index.html'),
      },
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    host: '0.0.0.0',
  },
});
