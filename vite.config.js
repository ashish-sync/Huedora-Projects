import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backend = (env.VITE_BACKEND_URL || 'http://localhost:5000').replace(/\/$/, '');

  return {
    plugins: [react()],
    // Loaded only when a file is picked; prepared up front so the dev server doesn't reload the page then
    optimizeDeps: { include: ['pdf-lib', 'pdfjs-dist/legacy/build/pdf.mjs'] },
    test: {
      environment: 'jsdom',
      // Busy build machines can need more than the default 5s for the heavier screens
      testTimeout: 15000,
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 600,
      assetsInlineLimit: 4096,
      modulePreload: {
        polyfill: true,
      },
      rollupOptions: {
        output: {
          // Hashed filenames enable long-lived immutable caching at the CDN/edge.
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-select')) return 'vendor-select';
            if (id.includes('docx-preview') || id.includes('html2pdf.js') || id.includes('jszip')) {
              return 'vendor-docs';
            }
            // Keep the React runtime graph in one chunk to avoid vendor ↔ vendor-react cycles.
            if (
              id.includes('react-dom') ||
              id.includes('react-router') ||
              id.includes('scheduler') ||
              /[/\\](react|react-dom)[/\\]/.test(id)
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backend,
          changeOrigin: true,
        },
        '/uploads': {
          target: backend,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 5173,
      proxy: {
        '/api': {
          target: backend,
          changeOrigin: true,
        },
        '/uploads': {
          target: backend,
          changeOrigin: true,
        },
      },
    },
  };
});
