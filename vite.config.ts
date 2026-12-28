import { defineConfig } from 'vite';
export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 1200, rollupOptions: { input: { board: 'index.html', phone: 'phone.html' } } },
  server: { allowedHosts: true },
});
