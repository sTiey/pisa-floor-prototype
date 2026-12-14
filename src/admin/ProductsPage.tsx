import { ArrowLeft, ImageOff, LayoutGrid, List, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ListingRow, Person } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { T } from '../text';
import * as api from './api';
import { explain } from './explain';
import { hashOf } from './nav';
import { ProductDetail } from './ProductDetail';
import { AddMenu } from './AddMenu';
import { hasPhoto } from './listPrice';
import { PriceEdit } from './PriceEdit';
import { kindsOf, listView, markDrawn, tabsOf, type ListTab } from './productList';
import { Tabs } from './Tabs';
import { sizeText, Thumb } from './Thumb';

const P = T.admin.products;
type View = 'grid' | 'table';
const VIEW_KEY = 'pisa-admin:view';
/**
 * The shop's products (spec 2026-12-12 §5): everything it sells, the Library's and its own, with the price and
 * stock edited in place. A product's own page (#/products/<listing>) holds the rest; #/products/new a new one.
 */
export function ProductsPage(props: { me: Person; id?: string }) {
  const [rows, setRows] = useState<ListingRow[] | null>(null);
  const [msg, setMsg] = useState('');
  const [text, setText] = useState('');
  const [type, setType] = useState('');
  const [tab, setTab] = useState<ListTab>('all');
  const [view, setViewState] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'grid'));
  const [failed, setFailed] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const load = () => {
    setFailed('');
    void api.listings().then(setRows, (e) => setFailed(explain(e)));
  };
  useEffect(load, []);
  // things to do first: drafts, then products without a photo (Renewright sorts by what waits on the person)
  const list = useMemo(() => listView(rows ?? [], { tab, text, type, order: 'todo' }), [rows, tab, text, type]);

  if (failed)
    return (
      <section className="adm-page">
        <p className="adm-msg adm-bad" role="alert">
          {P.loadFailed}: {failed}
        </p>
        <button type="button" className="adm-btn adm-primary" onClick={load}>
          {P.retry}
        </button>
      </section>
    );
  // a link to a product the shop does not have (any more): said so, not loading for ever
  if (props.id && props.id !== 'new' && rows && !rows.some((r) => r.listingId === props.id))
    return (
      <section className="adm-page">
        <a className="adm-crumb" href={hashOf({ page: 'products' })}>
          <ArrowLeft size={16} aria-hidden="true" />
          {P.crumb}
        </a>
        <p className="adm-msg adm-bad" role="alert">
          {P.notFound}
        </p>
      </section>
    );
  if (props.id)
    return (
      <ProductDetail
        me={props.me}
        row={props.id === 'new' ? null : (rows?.find((r) => r.listingId === props.id) ?? undefined)}
        onSaved={(r) => {
          setRows((all) => (all ? [...all.filter((x) => x.listingId !== r.listingId), r] : [r]));
          if (props.id === 'new') location.hash = hashOf({ page: 'products', id: r.listingId });
        }}
      />
    );

  const patch = async (r: ListingRow, listing: Parameters<typeof api.updateListing>[1]['listing']) => {
    try {
      const next = await api.updateListing(r.listingId, { listing });
      setRows((all) => all!.map((x) => (x.listingId === r.listingId ? next : x)));
      setMsg('');
      return true;
    } catch (e) {
      setMsg(explain(e));
      return false;
    }
  };
  const tabs = tabsOf(rows ?? [], tab).map((t) => ({ ...t, label: P.tabs[t.id] }));
  const setView = (v: View) => (localStorage.setItem(VIEW_KEY, v), setViewState(v));
  const filtered = !!text.trim() || !!type;
  const kinds = kindsOf(rows ?? []);
  const mark = markDrawn(rows ?? []);
  const allDrawn = !!rows?.length && rows.every((r) => !hasPhoto(r.product, r.faceFiles));
  const at = (r: ListingRow) => hashOf({ page: 'products', id: r.listingId });

  return (
    <section className="adm-page adm-wide">
      <header className="adm-ph">
        <h1 className="adm-h1">
          {T.admin.pages.products}
          {/* one tab only ("all"): no row of tabs, the count sits by the title */}
          {rows && tabs.length < 2 && <span className="adm-h1-n"> {rows.length}</span>}
        </h1>
        <AddMenu />
      </header>
      {tabs.length > 1 && <Tabs items={tabs} value={tab} onChange={setTab} label={T.admin.pages.products} />}
      <div className="adm-toolbar">
        <label className="adm-search">
          <Search size={16} aria-hidden="true" />
          <input ref={search} type="search" value={text} placeholder={P.search} aria-label={P.search} onChange={(e) => setText(e.target.value)} />
        </label>
        {/* a kind filter only when the shop sells more than one kind (one kind filters nothing) */}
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
        <div className="adm-seg" role="group" aria-label={P.views.label}>
          <button type="button" aria-pressed={view === 'grid'} aria-label={P.views.grid} title={P.views.grid} onClick={() => setView('grid')}>
            <LayoutGrid size={18} aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={view === 'table'} aria-label={P.views.table} title={P.views.table} onClick={() => setView('table')}>
            <List size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {/* what the search and filter left, said once (the tabs count the whole shop) */}
      {rows && filtered && list.length > 0 && (
        <p className="adm-found" role="status">
          {P.found(list.length, rows.length)}
        </p>
      )}
      {/* every picture is drawn: one line says so, not a mark on every card */}
      {allDrawn && !filtered && (
        <p className="adm-note-line">
          <ImageOff size={16} aria-hidden="true" />
          {P.allDrawn(rows!.length)}
        </p>
      )}
      {msg && (
        <p className="adm-msg adm-bad" key={msg} role="alert">
          {msg}
        </p>
      )}
      {!rows && <p className="adm-msg">{T.admin.loading}</p>}
      {rows && rows.length === 0 && (
        <div className="adm-empty">
          <p>{P.emptyShop}</p>
          <a className="adm-btn adm-primary" href={hashOf({ page: 'library' })}>
            {P.ways.library.title}
          </a>
        </div>
      )}
      {rows && rows.length > 0 && list.length === 0 && (
        <div className="adm-empty">
          <p>{P.noMatch}</p>
          {filtered && (
            <button type="button" className="adm-btn" onClick={() => (setText(''), setType(''), search.current?.focus())}>
              {P.clearFilters}
            </button>
          )}
        </div>
      )}
      {view === 'grid' && list.length > 0 && (
        <ul className="adm-pgrid">
          {list.map((r) => (
            <li key={r.listingId} className="adm-pcard">
              <div className="adm-pcard-media">
                <a className="adm-pcard-pic" href={at(r)} tabIndex={-1} aria-hidden="true">
                  <Thumb p={r.product} big />
                </a>
                {/* marks only for what sets a product apart: not on sale, or drawn among photos */}
                {r.status !== 'live' && <span className={`adm-flag ${r.status}`}>{P.status[r.status]}</span>}
                {mark && !hasPhoto(r.product, r.faceFiles) && <span className="adm-flag drawn">{P.drawn}</span>}
              </div>
              <small className="adm-pcard-brand">
                {r.brandName} · {r.product.code}
              </small>
              <a className="adm-pcard-name" href={at(r)}>
                {r.product.name}
              </a>
              {r.issues.length > 0 && <small className="adm-pcard-issue">{P.issues[r.issues[0]] ?? r.issues[0]}</small>}
              <dl className="adm-pcard-facts">
                <div>
                  <dt>{P.cols.size}</dt>
                  <dd>{sizeText(r.product)}</dd>
                </div>
                <div>
                  <dt>{P.cols.price}</dt>
                  <dd>
                    <PriceEdit r={r} onSave={(v) => patch(r, { priceThb: v })} />
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
      {view === 'table' && list.length > 0 && (
        <table className="adm-tbl">
          <thead>
            <tr>
              <th>{P.cols.name}</th>
              <th className="adm-wide-only adm-right">{P.cols.size}</th>
              <th className="adm-right">{P.cols.price}</th>
              <th className="adm-wide-only">{P.cols.stock}</th>
              <th className="adm-wide-only">{P.cols.status}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.listingId}>
                <td>
                  <a className="adm-tbl-item" href={at(r)}>
                    <Thumb p={r.product} />
                    <span>
                      <b>{r.product.name}</b>
                      <small>
                        {r.brandName} · {r.product.code}
                      </small>
                    </span>
                  </a>
                </td>
                <td className="adm-wide-only adm-num adm-right">{sizeText(r.product)}</td>
                <td className="adm-right">
                  <PriceEdit r={r} onSave={(v) => patch(r, { priceThb: v })} />
                </td>
                <td className="adm-wide-only">
                  <select className="adm-ghost" value={r.stock} aria-label={`${P.cols.stock} ${r.product.name}`} onChange={(e) => void patch(r, { stock: e.target.value as 'in' | 'order' })}>
                    {Object.entries(P.stock).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="adm-wide-only">
                  {/* on sale is the usual: plain words; a pill only for what needs a look */}
                  {r.status === 'live' ? <span className="adm-quiet">{P.status.live}</span> : <span className={`adm-status ${r.status}`}>{P.status[r.status]}</span>}
                  {mark && !hasPhoto(r.product, r.faceFiles) && <span className="adm-status drawn">{P.drawn}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
