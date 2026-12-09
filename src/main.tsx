import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// an app, not a page (Tai 2026-12-09; the rest is in styles.css): no menu on a long press or a right click but in
// a field typed in, and no page zoom from two fingers in Safari, which keeps its own pinch however touch-action is set
const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type !== 'checkbox');
window.addEventListener('contextmenu', (e) => {
  if (!typing(e.target)) e.preventDefault();
});
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
