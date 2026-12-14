import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { setCatalog } from './catalog/active';
import { boot, loadCatalog, loadShops, openShop, SHOP_KEY, type Boot } from './catalog/load';
import { T } from './text';
import { ShopPicker } from './ui/ShopPicker';
import './styles.css';

// an app, not a page (Tai 2026-12-09; the rest is in styles.css): no menu on a long press or a right click but in
// a field typed in, and no page zoom from two fingers in Safari, which keeps its own pinch however touch-action is set
const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type !== 'checkbox');
window.addEventListener('contextmenu', (e) => {
  if (!typing(e.target)) e.preventDefault();
});
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });

/**
 * The shop first, then the app (spec 2026-12-12 §4: one plan, one shop): the app is shown only once its shop's
 * catalogue is set (catalog/load.ts). No server answering: an offline screen, the saved plan untouched.
 */
function Root() {
  const [state, setState] = useState<Boot | null>(null);
  const deps = { serverExpected: import.meta.env.DEV, loadShops, loadCatalog };
  const start = () => {
    setState(null);
    void boot(location.search, localStorage.getItem(SHOP_KEY), deps).then(setState);
  };
  useEffect(start, []);
  if (!state) return <div className="app" aria-busy="true" />;
  if (state.at === 'offline')
    return (
      <main className="picker">
        <p className="picker-none">{T.picker.offline}</p>
        <button type="button" className="primary picker-retry" onClick={start}>
          {T.picker.retry}
        </button>
      </main>
    );
  if (state.at === 'picker')
    return (
      <ShopPicker
        shops={state.shops}
        failed={state.failed}
        onPick={(id) => {
          setState(null);
          void openShop(id, state.shops, deps).then((b) => {
            if (b.at === 'app') localStorage.setItem(SHOP_KEY, id);
            setState(b);
          });
        }}
      />
    );
  setCatalog(state.catalog);
  return <App key={state.shopId} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
