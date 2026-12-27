import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Set VITE_BASE_PATH (e.g. `/Noto/`) when the app is served from a sub-path such as GitHub Pages.
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            /node_modules\/(@codemirror\/(state|view|language|commands|autocomplete|search|lang-markdown)|@lezer\/(common|highlight|lr|markdown))\//.test(
              id,
            )
          ) {
            return 'vendor-codemirror';
          }
          if (id.includes('markdown-it') || id.includes('dompurify')) return 'vendor-markdown';
          if (id.includes('d3-')) return 'vendor-d3';
          if (id.includes('react') || id.includes('zustand')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'cloud/**/*.test.ts', 'server/**/*.test.ts'],
    setupFiles: ['./src/test-setup.ts'],
  },
});
