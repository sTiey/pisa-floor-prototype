import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { backoffice } from './server/plugin';

export default defineConfig({
  // the shop back office (server/): its API, uploads and /admin live in the dev server only
  plugins: [react(), backoffice()],
  // the stand-in for Pisa's stair and balcony designer is a page of its own: going there is a real page load (rail/source.ts)
  build: { rollupOptions: { input: ['index.html', 'rail-mock.html'] } },
  // every address, so a phone on the same Wi-Fi opens it (spec 2026-12-12 §13.1)
  // the back office's data and the plan workspace are never served as files (server/guard.ts stops them first too)
  server: { host: true, port: 5190, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', 'data/**', '**/.superpowers/**'] } },
  // loaded only when the quote is saved (ui/quotePdf.ts): prepared up front, so the first save needs no reload
  optimizeDeps: { include: ['html2canvas-pro', 'jspdf'] },
});
