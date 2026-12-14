/// <reference types="vitest/config" />
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'Assets',
  resolve: {
    alias: {
      '@App': path.resolve(__dirname, 'Source/App'),
      '@Infrastructure': path.resolve(__dirname, 'Source/Infrastructure'),
    },
  },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    environment: 'node',
    include: ['Source/**/*.test.ts'],
  },
});
