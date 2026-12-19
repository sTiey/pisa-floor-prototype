import { ArrowLeft, Check, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryRow } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { T } from '../text';
import * as api from './api';
import { explain } from './explain';
import { libraryTabs, libraryView } from './libraryList';
import { hashOf } from './nav';
import { priceText } from './PriceEdit';
import { kindsOf } from './productList';
import { sizeText, Thumb } from './Thumb';
import { Toast, type ToastMsg } from './Toast';

const L = T.admin.library;
const P = T.admin.products;

/**
 * The Library (spec 2026-12-12 §6): products most shops sell, kept by SP, laid out like the shop's own products
 * (the same picture cards). What the shop does not sell yet comes first; a tap on a card ticks it; a bar at the
 * foot says how many are ticked and adds them. They go live at once at the brand's list price.
 */
export function LibraryPage() {
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [failed, setFailed] = useState('');
  const [brand, setBrand] = useState('');
  const [type, setType] = useState('');
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // the bar at the foot sinks away rather than vanish (UX review 12)
  const [barOut, setBarOut] = useState(false);
  const [barCount, setBarCount] = useState(0);
  useEffect(() => {
    if (picked.size) return setBarCount(picked.size), setBarOut(false);
    if (!barCount) return;
    setBarOut(true);
    const t = setTimeout(() => setBarCount(0), 180);
    return () => clearTimeout(t);
  }, [picked.size]); // eslint-disable-line react-hooks/exhaustive-deps
  const load = () => (setFailed(''), void api.library().then(setRows, (e) => setFailed(explain(e))));
  useEffect(load, []);
  const all = rows ?? [];
  // only what the shop does not sell yet (UX review: a tab of what it sells already was a dead end beside the products page)
  const open = useMemo(() => all.filter((r) => !r.listed), [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const brands = useMemo(() => [...new Set(open.map((r) => r.brandName))].sort((a, b) => a.localeCompare(b, 'th')), [open]);
  const kinds = kindsOf(open);
  const list = libraryView(all, { tab: 'new', brand, text, type });
  const inShop = libraryTabs(all)[1].count;
  // a search that finds only what the shop sells already says so, with the way there
  const inShopHits = libraryView(all, { tab: 'listed', brand, text, type }).length;
  const filtered = !!text.trim() || !!brand || !!type;
  const say = (t: Omit<ToastMsg, 'n'>) => setToast({ n: (toast?.n ?? 0) + 1, ...t });

  const toggle = (id: string) => setPicked((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  // everything the filters show, ticked (or unticked when all of it is ticked already)
  const shownIds = list.map((r) => r.product.id);
  const allShownPicked = shownIds.length > 0 && shownIds.every((id) => picked.has(id));
  const pickShown = () => setPicked((s) => (allShownPicked ? new Set([...s].filter((id) => !shownIds.includes(id))) : new Set([...s, ...shownIds])));
  const add = async () => {
    setBusy(true);
    try {
      const added = await api.pull([...picked]);
      setPicked(new Set());
      say({ text: L.added(added.length), act: { label: L.goProducts, run: () => (location.hash = hashOf({ page: 'products' })) } });
      load();
      heading.current?.focus();
    } catch (e) {
      say({ text: L.addFailed(explain(e)), bad: true, act: { label: P.retry, run: () => void add() } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="adm-page adm-wide adm-library">
      <a className="adm-crumb" href={hashOf({ page: 'products' })}>
        <ArrowLeft size={16} aria-hidden="true" />
        {P.crumb}
      </a>
      <header className="adm-ph">
        <div>
          <h1 className="adm-h1" ref={heading} tabIndex={-1}>
            {T.admin.pages.library}
            {rows && <span className="adm-h1-n"> {open.length}</span>}
          </h1>
          <p className="adm-sub">
            {L.note}
            {inShop > 0 && (
              <>
                {' '}
                <a className="adm-link" href={hashOf({ page: 'products' })}>
                  {L.inShopLink(inShop)}
                </a>
              </>
            )}
          </p>
        </div>
      </header>
      {failed ? (
        <div className="adm-empty" role="alert">
          <p className="adm-bad">
            {L.loadFailed}: {failed}
          </p>
          <button type="button" className="adm-btn adm-primary" onClick={load}>
            {P.retry}
          </button>
        </div>
      ) : (
        <>
          <div className="adm-toolbar">
            <label className="adm-search">
              <Search size={16} aria-hidden="true" />
              <input ref={search} type="search" value={text} placeholder={P.search} aria-label={P.search} onChange={(e) => setText(e.target.value)} />
            </label>
            <select className="adm-select" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label={P.fields.brandName}>
              <option value="">{L.allBrands}</option>
              {brands.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
            {(kinds.length > 1 || type) && (
              <select className="adm-select" value={type} onChange={(e) => setType(e.target.value)} aria-label={P.fields.materialType}>
                <option value="">{P.allTypes}</option>
                {MATERIAL_TYPES.filter((t) => kinds.includes(t.id) || t.id === type).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          {/* over the cards: what a search found (the count is by the title otherwise), and all of them at once */}
          {rows && list.length > 0 && (
            <div className="adm-listhead">
              <p role="status">{filtered ? P.found(list.length, open.length) : ''}</p>
              <button type="button" className="adm-link" onClick={pickShown}>
                {allShownPicked ? L.unpickShown : list.length === 1 ? L.pickOne : filtered ? L.pickFound : L.pickAll}
              </button>
            </div>
          )}

          {!rows && <p className="adm-msg">{T.admin.loading}</p>}
          {rows && list.length === 0 && (
            <div className="adm-empty">
              <p>{filtered ? (inShopHits ? L.foundInShop(inShopHits) : P.noMatch) : L.allInShop}</p>
              {filtered && inShopHits > 0 && (
                <a className="adm-btn" href={hashOf({ page: 'products' })}>
                  {L.goProducts}
                </a>
              )}
              {filtered && (
                <button type="button" className="adm-btn" onClick={() => (setText(''), setBrand(''), setType(''), search.current?.focus())}>
                  {P.clearFilters}
                </button>
              )}
            </div>
          )}

          {list.length > 0 && (
            <ul className="adm-pgrid">
              {list.map((r) => {
                const on = picked.has(r.product.id);
                const body = (
                  <>
                    <div className="adm-pcard-media">
                      <span className="adm-pcard-pic">
                        <Thumb p={r.product} big />
                      </span>
                      <span className={on ? 'adm-tick on' : 'adm-tick'} aria-hidden="true">
                        <Check size={16} />
                      </span>
                    </div>
                    <small className="adm-pcard-brand">
                      {r.brandName} · {r.product.code}
                    </small>
                    <b className="adm-pcard-name">{r.product.name}</b>
                    <dl className="adm-pcard-facts">
                      <div>
                        <dt>{P.cols.size}</dt>
                        <dd>{sizeText(r.product)}</dd>
                      </div>
                      <div>
                        <dt>{L.listPrice}</dt>
                        <dd>
                          {priceText(r.product.priceThb)}
                          <small className="adm-unit-word">{r.product.pack ? T.per[r.product.pack] : `/${P.units[r.product.priceUnit]}`}</small>
                        </dd>
                      </div>
                    </dl>
                  </>
                );
                // the whole card is one big tick box
                return (
                  <li key={r.product.id} className={on ? 'adm-pcard picked' : 'adm-pcard'}>
                    <button type="button" className="adm-pcard-pick" role="checkbox" aria-checked={on} onClick={() => toggle(r.product.id)}>
                      {body}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {/* what is ticked and the one thing to do with it: at the foot of the screen while anything is ticked */}
      {barCount > 0 && (
        <div className={barOut ? 'adm-pickbar out' : 'adm-pickbar'} role="region" aria-label={L.picked(barCount)}>
          <span>
            <b>{L.picked(barCount)}</b>
            <small>{L.addNote}</small>
          </span>
          <button type="button" className="adm-btn" onClick={() => setPicked(new Set())}>
            {L.clear}
          </button>
          <button type="button" className="adm-btn adm-primary" disabled={busy || !picked.size} onClick={() => void add()}>
            {L.addN(barCount)}
          </button>
        </div>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}
