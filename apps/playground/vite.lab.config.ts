import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

// Production build of the browser lab (stress tests, focus checks): `npx vite build -c vite.lab.config.ts && npx vite preview -c vite.lab.config.ts --port 5292`
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist-lab', emptyOutDir: true, rollupOptions: { input: resolve(__dirname, 'lab.html') } },
  preview: { host: '127.0.0.1' },
});
