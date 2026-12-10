import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5190 },
  // loaded only when the quote is saved (ui/quotePdf.ts): prepared up front, so the first save needs no reload
  optimizeDeps: { include: ['html2canvas-pro', 'jspdf'] },
});
