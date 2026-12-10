/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development, /api calls go to the Express API so the browser sees one origin
// (that keeps the HttpOnly refresh cookie simple and avoids CORS in dev).
// VITE_BASE is the folder the site is served from. It stays "/" locally and in Docker, and becomes
// "/<repo-name>/" for GitHub Pages, which serves project sites from a sub-folder.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:5000', changeOrigin: true } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
