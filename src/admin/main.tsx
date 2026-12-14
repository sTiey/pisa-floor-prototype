import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import './admin.css';
import { AdminApp } from './AdminApp';

// the shop back office (spec 2026-12-12): /admin on the dev server only, not in the build for the test link
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
