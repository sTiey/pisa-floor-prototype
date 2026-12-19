import { ArrowLeft, LoaderCircle, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormulaPage, ListingPatch, ListingRow, Person, ProductInput } from '../catalog/backoffice';
import { textureFor } from '../catalog/drawnLook';
import { MATERIAL_TYPES } from '../catalog/formula';
import { formKindOf } from '../catalog/kindForm';
import { productFromInput } from '../catalog/productInput';
import type { Product } from '../catalog/types';
import { fmt, T } from '../text';
import * as api from './api';
import { shopSpare, stockText } from './detailView';
import { explain } from './explain';
import { FacePhotos } from './FacePhotos';
import { setLeaveGuard } from './leave';
import { hasPhoto, readSpare } from './listPrice';
import { reliefText } from './importText';
import { hashOf } from './nav';
import { PriceEdit, priceText } from './PriceEdit';
import { ProductFields } from './ProductFields';
import { canSave, changeKind, emptyInput, fieldIssues, toInput } from './productForm';
import { sizeText, Thumb } from './Thumb';
import { Toast, type ToastMsg } from './Toast';

const P = T.admin.products;
const typeName = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)?.name ?? id;
const mm = (v: number) => `${fmt(v, v % 1 ? 1 : 0)} มม.`;

/** With no photo its colour is the one its name says, also once its name or its look is changed; a paint's is picked. */
function colourByName(i: ProductInput, r: ListingRow | null | undefined): ProductInput {
  const kind = formKindOf(i);
  return kind === 'paint' || kind === 'plaster' || (r && hasPhoto(r.product, r.faceFiles)) ? i : { ...i, texture: undefined };
}

/** What a Library wall finish is, in rows: its pack, its face, its thickness, each where its kind has one. */
function finishRows(p: Product): (readonly [string, string])[] {
  const kind = formKindOf(p), unit = T.units[p.pack ?? 'box'];
  if (kind === 'tile' || kind === 'paint' || kind === 'plaster') return [];
  const holds = [P.kinds.holdsLabel, P.kinds.holds(unit, fmt(p.m2PerBox))] as const;
  if (kind === 'roll') return [holds];
  return [[P.fields.relief, reliefText(p.relief)], [P.read.thickness, mm(p.thicknessMm)], ...(p.pcsPerBox > 1 ? [[P.kinds.perPack(unit), String(p.pcsPerBox)] as const] : []), holds];
}

/**
 * One product a shop sells (spec 2026-12-12 §5), laid out like a product page (ref OOS): its picture large on the
 * left; on the right its name, the price and what the shop sets (stock, spare %, selling or not), each saved as it
 * changes, as in the list; under them the product's data, then its face photos. The Library's data is shown, the
 * shop's own is a form in three groups with its own save. `row` null = a new product of the shop's own, its form
 * beside a picture drawn from what is typed.
 */
export function ProductDetail(props: { me: Person; row: ListingRow | null | undefined; onSaved: (r: ListingRow) => void }) {
  const r = props.row;
  const own = r === null || r?.source === 'own';
  const [input, setInput] = useState<ProductInput>(() => (r ? toInput(r.product, r.brandName) : emptyInput('ceramic')));
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [msg, setMsg] = useState('');
  const [libMatch, setLibMatch] = useState<string | null>(null);
  // the code is a Library tile the shop sells already: go to it rather than make a second one (code review I5)
  const [sellsIt, setSellsIt] = useState<string | null>(null);
  // a field says what is wrong once it has been left or the shop pressed save, not on an empty new form (UX review 8)
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(() => JSON.stringify(r ? toInput(r.product, r.brandName) : emptyInput('ceramic')));
  // the form as it was in each kind of material it has been turned to: going back finds its figures
  const kept = useRef(new Map<string, ProductInput>());
  const [page, setPage] = useState<FormulaPage | null>(null);
  const [making, setMaking] = useState(false);
  const [asking, setAsking] = useState(false);
  const [ownSpare, setOwnSpare] = useState(false);
  const [spareBad, setSpareBad] = useState(false);
  useEffect(() => {
    void api.formulas().then(setPage, () => setPage(null));
  }, []);
  // the form follows another product, not a refresh of this one (a photo upload must not wipe what is typed)
  useEffect(() => {
    if (!r) return;
    const fresh = toInput(r.product, r.brandName);
    setInput(fresh);
    setSaved(JSON.stringify(fresh));
    setOwnSpare(r.sparePercent !== null);
  }, [r?.listingId]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = own && JSON.stringify(input) !== saved;
  // leaving with changes not saved asks first (leave.ts); what the shop sets on the right saves as it changes
  useEffect(() => {
    setLeaveGuard(dirty ? T.admin.leave : null);
    return () => setLeaveGuard(null);
  }, [dirty]);
  // the confirm to stop selling closes with Esc
  useEffect(() => {
    if (!asking) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAsking(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [asking]);
  // a product's picture is drawn from what is typed: its colour from its name, its look, its size, as it will be in the app
  const named = useMemo(() => colourByName(input, r), [input, r]);
  const preview = useMemo(() => productFromInput({ ...named, texture: named.texture ?? textureFor(input.look, input.code, input.name) }), [named, input]);
  if (r === undefined) return <p className="adm-msg">{T.admin.loading}</p>;

  const say = (t: Omit<ToastMsg, 'n'>) => setToast({ n: (toast?.n ?? 0) + 1, ...t });
  const issues = fieldIssues(input);
  const shown = (k: keyof ProductInput) => (tried || touched.has(k) ? issues[k] : undefined);
  const set = (patch: Partial<ProductInput>) => (setInput({ ...input, ...patch }), setMsg(''));

  // the shop's side: saved as it changes (the list does the same); a failure says what was not saved, with a retry
  // quiet: the control says it itself (the price shows its own "saved" under it): no second word at the foot
  const patch = async (listing: ListingPatch, what: string, done?: string, quiet?: boolean): Promise<boolean> => {
    if (!r) return false;
    try {
      const next = await api.updateListing(r.listingId, { listing });
      props.onSaved(next);
      // the form's own price follows, so a later save of the form does not put the old price back
      if (listing.priceThb !== undefined) {
        setInput((i) => ({ ...i, priceThb: next.product.priceThb }));
        setSaved((s) => JSON.stringify({ ...JSON.parse(s), priceThb: next.product.priceThb }));
      }
      setToast(null);
      if (!quiet || (next.status === 'draft' && r.status !== 'draft')) say({ text: done ?? (next.status === 'draft' && r.status !== 'draft' ? P.draftNote : T.admin.saved) });
      return true;
    } catch (e) {
      say({ text: P.saveFailed(what, explain(e)), bad: true, act: { label: P.retry, run: () => void patch(listing, what, done, quiet) } });
      return false;
    }
  };

  const save = async () => {
    setTried(true);
    // the first field with a problem brought into view
    if (Object.keys(issues).length) setTimeout(() => (document.querySelector('.has-issue input, .has-issue select') as HTMLElement | null)?.focus(), 0);
    // no code or name: nothing is sent (a nameless draft is no use to anyone)
    if (!canSave(input)) return setMsg(P.needCodeName);
    setMsg(T.admin.saving);
    try {
      const next = r ? await api.updateListing(r.listingId, { input: named }) : await api.createProduct(named);
      // nothing is left unsaved: said before going to the new product's own page, which would ask
      setSaved(JSON.stringify(input));
      setLeaveGuard(null);
      props.onSaved(next);
      setMsg('');
      say({ text: next.status === 'draft' ? P.draftNote : T.admin.saved });
    } catch (e) {
      setMsg(explain(e));
    }
  };
  // a code the Library has (same brand): the shop takes the Library's product instead of typing it again
  const checkLibrary = async () => {
    if (!input.code.trim()) return setLibMatch(null);
    const hits = await api.library({ q: input.code.trim() });
    const hit = hits.find((h) => h.product.code.toLowerCase() === input.code.trim().toLowerCase() && (!input.brandName || h.brandName.toLowerCase() === input.brandName.trim().toLowerCase()));
    setLibMatch(hit && !hit.listed ? hit.product.id : null);
    setSellsIt(hit?.listed && r === null ? ((await api.listings()).find((x) => x.product.id === hit.product.id)?.listingId ?? null) : null);
  };
  const useLibrary = async () => {
    const [row] = await api.pull([libMatch!]);
    if (row) {
      setSaved(JSON.stringify(input)); // nothing left to save: the Library's product stands in for what was typed
      setLeaveGuard(null);
      props.onSaved(row);
      location.hash = hashOf({ page: 'products', id: row.listingId });
    }
  };

  const kind = formKindOf(preview);
  const p = r?.product ?? preview;
  // a wall finish is seen as it is being changed (a paint's colour above all); a tile keeps its shot until it is saved
  const pic: Product = r && dirty && kind !== 'tile' ? { ...preview, id: p.id, ...(p.maps ? { maps: p.maps } : {}), ...(p.faceImages ? { faceImages: p.faceImages } : {}) } : p;
  const colored = kind === 'paint' || kind === 'plaster';
  const waits = !r && (colored ? !input.texture : !(preview.tile.lengthMm > 0 && preview.tile.widthMm > 0));
  const drawn = !hasPhoto(pic, r?.faceFiles ?? []);
  const spare = shopSpare(page, p.materialType);

  // the product's data: the Library's as rows to read (brand and code are over the name already), the shop's own as a form
  const specs = !own ? (
    <dl className="adm-specs">
      {(
        [
          [P.fields.materialType, typeName(p.materialType)],
          [P.cols.size, sizeText(p)],
          ...finishRows(p),
          [P.fields.finish, T.finish[p.finish]],
          ...(kind === 'tile'
            ? ([
                [P.read.thickness, mm(p.thicknessMm)],
                [P.fields.pcsPerBox, `${p.pcsPerBox} แผ่น · ${fmt(p.m2PerBox)} ${T.units.m2}`],
                [P.fields.look, T.looks[p.look]],
                [P.read.faces, String(p.faces)],
                [P.read.joint, mm(p.recommendedJointMm)],
                [P.read.rectified, p.rectified ? P.yes : P.no],
              ] as const)
            : []),
        ] as const
      ).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  ) : (
    <div className="adm-specs-form">
      {sellsIt && (
        <p className="adm-banner">
          {P.alreadyInShop}{' '}
          <a className="adm-btn adm-primary" href={hashOf({ page: 'products', id: sellsIt })}>
            {P.openIt}
          </a>
        </p>
      )}
      {libMatch && (
        <p className="adm-banner">
          {P.matchLibrary}{' '}
          <button type="button" className="adm-btn adm-primary" onClick={() => void useLibrary()}>
            {P.useLibrary}
          </button>
        </p>
      )}
      <ProductFields
        input={input}
        isNew={!r}
        bad={(k) => (shown(k) ? P.issues[shown(k)!] : undefined)}
        onLeave={(k) => setTouched((t) => (t.has(k) ? t : new Set([...t, k])))}
        onChange={set}
        onKind={(type) => (kept.current.set(input.materialType, input), setInput(changeKind(input, type, kept.current.get(type))), setTouched(new Set()), setTried(false), setMsg(''))}
        onCode={() => void checkLibrary()}
      />
      {/* the form's own save: shown while there is something to save (and always for a new product) */}
      {(dirty || !r) && (
        <div className="adm-savebar" role="region" aria-label={P.saveEdits}>
          <span className={msg && msg !== T.admin.saving ? 'adm-msg adm-bad' : 'adm-msg'} key={msg} role="status">
            {msg || (r ? P.unsavedForm : tried && Object.keys(issues).length > 0 ? P.draftNote : '')}
          </span>
          {r && (
            <button type="button" className="adm-btn" onClick={() => (setInput(JSON.parse(saved)), setTried(false), setTouched(new Set()), setMsg(''))}>
              {P.undoEdits}
            </button>
          )}
          <button type="button" className="adm-btn adm-primary" onClick={() => void save()}>
            {/* says what pressing it makes: a draft while something is missing */}
            {Object.keys(issues).length ? P.saveDraft : r ? P.saveEdits : T.admin.save}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <section className="adm-page adm-detail">
      <a className="adm-crumb" href={hashOf({ page: 'products' })}>
        <ArrowLeft size={16} aria-hidden="true" />
        {P.crumb}
      </a>
      <div className="adm-dt">
        {/* a new product with no size yet: nothing to draw (a phone skips the empty picture) */}
        <figure className={waits ? 'adm-dt-media waiting' : 'adm-dt-media'}>
          <div className="adm-dt-pic">
            {waits ? <span className="adm-thumb big" /> : <Thumb p={pic} big />}
            {r && r.status !== 'live' && <span className={`adm-flag ${r.status}`}>{P.status[r.status]}</span>}
            {making && (
              <span className="adm-dt-making" role="status">
                <LoaderCircle size={20} className="spin" aria-hidden="true" /> {T.admin.photos.making}
              </span>
            )}
          </div>
          <figcaption className="adm-dt-cap">{waits ? (colored ? P.kinds.colorWaits : P.picWaits) : drawn ? P.picDrawnShort : P.picCaption}</figcaption>
        </figure>

        <div className="adm-dt-info">
          {r ? (
            <>
              <small className="adm-dt-brand">
                {r.brandName} · {p.code}
              </small>
              <h1 className="adm-dt-name">{p.name}</h1>
              {r.status === 'live' && (
                <p className="adm-dt-state live">
                  <i aria-hidden="true" />
                  {P.status.live}
                </p>
              )}
              {/* not on sale: said plainly, with the way back as a real button */}
              {r.status === 'stopped' && (
                <div className="adm-dt-off">
                  <p>{P.stoppedBanner}</p>
                  <button type="button" className="adm-btn adm-primary" onClick={() => void patch({ status: 'live' }, P.what.status, P.resumed)}>
                    {P.sellAgain}
                  </button>
                </div>
              )}
              {r.status === 'draft' && (
                <p className="adm-dt-why">
                  {P.notLiveWhy} {r.issues.length ? r.issues.map((i) => P.issues[i] ?? i).join(' · ') : P.needPrice}
                </p>
              )}

              <div className="adm-dt-field">
                <span className="adm-dt-label">{P.sellPrice}</span>
                <PriceEdit r={r} big onSave={(v) => patch({ priceThb: v }, P.what.price, undefined, true)} />
                {!own && <small className="adm-dt-sub">{P.listPriceShort(priceText(r.listPriceThb))}</small>}
              </div>

              <div className="adm-dt-field">
                <span className="adm-dt-label">{P.cols.stock}</span>
                <div className="adm-dt-ctl">
                  <div className="adm-seg adm-seg-text" role="radiogroup" aria-label={P.cols.stock}>
                    {(['in', 'order'] as const).map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={r.stock === k} onClick={() => r.stock !== k && void patch({ stock: k }, P.what.stock)}>
                        {P.stock[k]}
                      </button>
                    ))}
                  </div>
                  {r.stock === 'order' && (
                    <label className="adm-unit">
                      <span>{P.within}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        defaultValue={r.leadDays || ''}
                        aria-label={P.leadDays}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
                        onBlur={(e) => {
                          const n = Math.max(0, Math.round(Number(e.target.value) || 0));
                          if (n !== r.leadDays) void patch({ leadDays: n }, P.what.leadDays);
                        }}
                      />
                      <span>{P.days}</span>
                    </label>
                  )}
                </div>
                {r.stock === 'order' && <small className="adm-dt-sub">{stockText(r.stock, r.leadDays)}</small>}
              </div>

              <div className="adm-dt-field">
                <span className="adm-dt-label">{P.spareLabel}</span>
                <div className="adm-dt-ctl">
                  <div className="adm-seg adm-seg-text" role="radiogroup" aria-label={P.spareLabel}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!ownSpare}
                      onClick={() => (setOwnSpare(false), setSpareBad(false), r.sparePercent !== null && void patch({ sparePercent: null }, P.what.spare))}
                    >
                      {P.spareShop(spare)}
                    </button>
                    <button type="button" role="radio" aria-checked={ownSpare} onClick={() => setOwnSpare(true)}>
                      {P.spareOwn}
                    </button>
                  </div>
                  {ownSpare && (
                    <label className={spareBad ? 'adm-unit bad' : 'adm-unit'}>
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={30}
                        defaultValue={r.sparePercent ?? ''}
                        autoFocus={r.sparePercent === null}
                        aria-label={P.spare}
                        aria-invalid={spareBad}
                        onChange={() => spareBad && setSpareBad(false)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
                        onBlur={(e) => {
                          const s = readSpare(e.target.value);
                          // outside 0–30: the field stays, red, and says the range (never cut down quietly)
                          if (!s.ok) return setSpareBad(true);
                          if (s.value === null && r.sparePercent === null) return setOwnSpare(false);
                          if (s.value !== r.sparePercent) void patch({ sparePercent: s.value }, P.what.spare);
                        }}
                      />
                      <span>%</span>
                    </label>
                  )}
                </div>
                <small className={spareBad ? 'adm-dt-sub adm-bad' : 'adm-dt-sub'} role={spareBad ? 'alert' : undefined}>
                  {spareBad ? P.spareRange : (T.admin.formulas.spareWhenOf[kind] ?? P.spareWhy)}
                </small>
              </div>

              {/* stop selling: asked in place, done at once (UX review 5); the safe answer has the keyboard */}
              {r.status !== 'stopped' && (
                <div className="adm-dt-stop">
                  {!asking ? (
                    <button type="button" className="adm-link" onClick={() => setAsking(true)}>
                      {P.stop}
                    </button>
                  ) : (
                    <div className="adm-ask" role="alertdialog" aria-label={P.stop}>
                      <p>{P.stopAsk}</p>
                      <button type="button" className="adm-btn adm-danger" onClick={() => (setAsking(false), void patch({ status: 'stopped' }, P.what.status, P.stopped))}>
                        {P.stopNow}
                      </button>
                      <button type="button" className="adm-btn" autoFocus onClick={() => setAsking(false)}>
                        {P.notNow}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <h1 className="adm-dt-name">{P.newTitle}</h1>
              <p className="adm-dt-sub">{P.newHint}</p>
              {/* a new product: the form sits beside its picture, which draws itself from what is typed */}
              <div className="adm-dt-new">{specs}</div>
            </>
          )}
        </div>
      </div>

      {r && (
        <section className="adm-dt-sec">
          <header>
            <h2>{P.specs}</h2>
            {!own && (
              <small className="adm-lock">
                <Lock size={14} aria-hidden="true" /> {P.libraryLockShort}
              </small>
            )}
          </header>
          {specs}
        </section>
      )}

      {r && <FacePhotos me={props.me} row={r} page={page} onChanged={props.onSaved} onMaking={setMaking} />}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}
