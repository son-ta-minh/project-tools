import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/project-tools/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@mom-helper': import.meta.dirname + '/mom-helper',
      '@schedule-helper': import.meta.dirname + '/schedule-helper',
    },
  },
  build: {
    rollupOptions: {
      input: {
        home: path.resolve(import.meta.dirname, 'index.html'),
        'mom-helper': path.resolve(import.meta.dirname, 'mom-helper/index.html'),
        'schedule-helper': path.resolve(import.meta.dirname, 'schedule-helper/index.html'),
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
