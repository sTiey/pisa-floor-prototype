import { Calculator, ChevronsUpDown, Package, SlidersHorizontal, Store, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Person, ShopCard } from '../catalog/backoffice';
import { T } from '../text';
import * as api from './api';
import { mayLeave } from './leave';
import { hashOf, initialOf, menuFor, parseHash, sectionOf, type Page, type Route } from './nav';
import { FormulasPage } from './FormulasPage';
import { ImportPage } from './ImportPage';
import { LibraryPage } from './LibraryPage';
import { ProductsPage } from './ProductsPage';
import { SettingsPage } from './SettingsPage';
import { ShopInfoPage } from './ShopInfoPage';

const ACT_FOR = 'pisa-admin:shop';
const MENU_ICON: Record<Page, LucideIcon> = { products: Package, library: Package, import: Package, formulas: Calculator, shop: Store, settings: SlidersHorizontal };

/**
 * The back office around its pages: who is acting (the stand-in for Pisa's sign-in, spec 2026-12-12 §3),
 * the shop SP staff work for, and the menu that person's role allows. Each page loads its own data.
 */
export function AdminApp() {
  const [me, setMe] = useState<Person | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [shops, setShops] = useState<ShopCard[]>([]);
  const [shopId, setShopId] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));

  useEffect(() => {
    // a page with unsaved changes asks first; "cancel" puts the address back and stays (leave.ts)
    const on = (e: HashChangeEvent) => {
      if (!mayLeave()) return void history.replaceState(null, '', new URL(e.oldURL).hash || '#/');
      setRoute(parseHash(location.hash));
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // the system not answering: said so with a way to try again (UX review: it was a blank page for ever)
  const [down, setDown] = useState(false);
  const start = () => {
    setDown(false);
    void Promise.all([api.me(), api.people(), api.shops()]).then(
      ([m, p, s]) => {
        setPeople(p);
        setShops(s);
        const pick = m.role === 'sp' ? (s.find((x) => x.id === localStorage.getItem(ACT_FOR))?.id ?? s[0]?.id ?? null) : (m.shopId ?? null);
        api.setActingShop(m.role === 'sp' ? pick : null);
        setShopId(pick);
        setMe(m);
      },
      () => setDown(true),
    );
  };
  useEffect(start, []);

  if (down)
    return (
      <div className="adm adm-down">
        <div className="adm-empty" role="alert">
          <p>{T.admin.errors.offline}</p>
          <button type="button" className="adm-btn adm-primary" onClick={start}>
            {T.admin.products.retry}
          </button>
        </div>
      </div>
    );
  if (!me) return <div className="adm" aria-busy="true" />;
  const menu = menuFor(me);
  const page = route.page;
  // a page this role has no right to (typed in the address): said so, not a silent other page
  const allowed = menu.includes(sectionOf(page));
  const actAs = async (id: string) => {
    if (!mayLeave()) return;
    await api.actAs(id);
    location.reload();
  };
  const actFor = (id: string) => {
    if (!mayLeave()) return;
    localStorage.setItem(ACT_FOR, id);
    api.setActingShop(id);
    setShopId(id);
  };

  const shop = shops.find((s) => s.id === shopId);
  const section = sectionOf(page);

  return (
    <div className="adm">
      <aside className="adm-side">
        {/* the shop this back office is for: SP pick the one they work for, a shop's own people just see theirs */}
        <div className="adm-shop">
          <span className="adm-shop-mark" aria-hidden="true">
            {shop?.logo ? <img src={shop.logo} alt="" /> : initialOf(shop?.name ?? '')}
          </span>
          <span className="adm-shop-name">
            <b>{shop?.name ?? ''}</b>
            <small>{T.admin.title}</small>
          </span>
          {me.role === 'sp' && (
            <>
              <ChevronsUpDown size={16} aria-hidden="true" className="adm-shop-more" />
              <select className="adm-over" value={shopId ?? ''} onChange={(e) => actFor(e.target.value)} aria-label={T.admin.actFor}>
                {shops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <nav className="adm-nav" aria-label={T.admin.title}>
          {menu.map((p) => {
            const Icon = MENU_ICON[p];
            return (
              <a key={p} href={hashOf({ page: p })} aria-current={p === section ? 'page' : undefined}>
                <Icon size={18} aria-hidden="true" />
                <span>{T.admin.pages[p]}</span>
              </a>
            );
          })}
        </nav>
        {/* who is acting: the stand-in for Pisa's sign-in, at the foot of the menu (Catalyst, Renewright) */}
        <div className="adm-me">
          <span className="adm-sim">{T.admin.simulated}</span>
          <div className="adm-me-who">
            <span className="adm-me-mark" aria-hidden="true">
              {initialOf(me.name)}
              {/* a phone hides the words: a dot says this sign-in is a stand-in */}
              <i className="adm-me-sim" />
            </span>
            <span className="adm-me-name">
              <b>{me.name}</b>
              <small>{T.admin.roles[me.role]}</small>
            </span>
            <ChevronsUpDown size={16} aria-hidden="true" className="adm-shop-more" />
            <select className="adm-over" value={me.id} onChange={(e) => void actAs(e.target.value)} aria-label={`${T.admin.actAs} (${T.admin.simulated})`}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {T.admin.roles[p.role]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>
      <main className="adm-main" key={`${shopId}:${page}:${route.id ?? ''}`}>
        {!allowed && <p className="adm-msg">{T.admin.errors.noRight}</p>}
        {allowed && page === 'shop' && <ShopInfoPage me={me} />}
        {allowed && page === 'products' && <ProductsPage me={me} id={route.id} />}
        {allowed && page === 'library' && <LibraryPage />}
        {allowed && page === 'formulas' && <FormulasPage />}
        {allowed && page === 'import' && <ImportPage me={me} />}
        {allowed && page === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
