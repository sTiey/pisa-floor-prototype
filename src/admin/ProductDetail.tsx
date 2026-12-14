import { ArrowLeft, LoaderCircle, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormulaPage, ListingPatch, ListingRow, Person, ProductInput } from '../catalog/backoffice';
import { MATERIAL_TYPES } from '../catalog/formula';
import { productFromInput } from '../catalog/productInput';
import type { Finish, Look } from '../catalog/types';
import { fmt, T } from '../text';
import * as api from './api';
import { shopSpare, stockText } from './detailView';
import { explain } from './explain';
import { FacePhotos } from './FacePhotos';
import { setLeaveGuard } from './leave';
import { hasPhoto, readSpare } from './listPrice';
import { hashOf } from './nav';
import { PriceEdit, priceText } from './PriceEdit';
import { canSave, EXAMPLE, emptyInput, fieldIssues, suggestM2, toInput } from './productForm';
import { sizeText, Thumb } from './Thumb';
import { Toast, type ToastMsg } from './Toast';

const P = T.admin.products;
const LOOKS: Look[] = ['wood', 'stone', 'plain'];
const FINISHES: Finish[] = ['polished', 'gloss', 'matte', 'structured'];
const typeName = (id: string) => MATERIAL_TYPES.find((t) => t.id === id)?.name ?? id;
const mm = (v: number) => `${fmt(v, v % 1 ? 1 : 0)} มม.`;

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
  // a new product's picture is drawn from what is typed: its look and its size, as it will be in the app
  const preview = useMemo(() => productFromInput(input), [input]);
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
      const next = r ? await api.updateListing(r.listingId, { input }) : await api.createProduct(input);
      props.onSaved(next);
      setSaved(JSON.stringify(input));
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
      props.onSaved(row);
      location.hash = hashOf({ page: 'products', id: row.listingId });
    }
  };

  const field = (k: keyof ProductInput, el: React.ReactNode, wide?: boolean) => (
    <label className={[shown(k) ? 'has-issue' : '', wide ? 'adm-span' : ''].join(' ').trim() || undefined} onBlur={() => setTouched((t) => (t.has(k) ? t : new Set([...t, k])))}>
      <span>{P.fields[k]}</span>
      {el}
      {shown(k) && <small className="adm-bad">{P.issues[shown(k)!]}</small>}
    </label>
  );
  // a figure: empty until typed, an example in its place (UX review: made-up figures saved unnoticed)
  const num = (k: keyof ProductInput, step = 1) =>
    field(
      k,
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={step}
        placeholder={EXAMPLE[k] ? P.eg(EXAMPLE[k]!) : undefined}
        value={Number(input[k]) || ''}
        onChange={(e) => set({ [k]: e.target.value === '' ? 0 : Number(e.target.value) } as Partial<ProductInput>)}
      />,
    );
  const choice = <K extends string>(k: keyof ProductInput, options: [K, string][], onPick: (v: K) => void) =>
    field(
      k,
      <select value={String(input[k])} onChange={(e) => onPick(e.target.value as K)}>
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>,
    );
  const m2 = suggestM2(input);
  const p = r?.product ?? preview;
  const drawn = !r || !hasPhoto(r.product, r.faceFiles);
  const spare = shopSpare(page, p.materialType);

  // the product's data: the Library's as rows to read (brand and code are over the name already), the shop's own as a form
  const specs = !own ? (
    <dl className="adm-specs">
      {(
        [
          [P.fields.materialType, typeName(p.materialType)],
          [P.cols.size, sizeText(p)],
          [P.read.thickness, mm(p.thicknessMm)],
          [P.fields.pcsPerBox, `${p.pcsPerBox} แผ่น · ${fmt(p.m2PerBox)} ${T.units.m2}`],
          [P.fields.finish, T.finish[p.finish]],
          [P.fields.look, T.looks[p.look]],
          [P.read.faces, String(p.faces)],
          [P.read.joint, mm(p.recommendedJointMm)],
          [P.read.rectified, p.rectified ? P.yes : P.no],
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
      {/* three groups, in the order a shop reads its price list: what it is, its size and box, its price and face */}
      <fieldset className="adm-group">
        <legend>{P.groups.what}</legend>
        {field('code', <input value={input.code} onChange={(e) => set({ code: e.target.value })} onBlur={() => void checkLibrary()} />)}
        {field('brandName', <input value={input.brandName} onChange={(e) => set({ brandName: e.target.value })} onBlur={() => void checkLibrary()} />)}
        {field('name', <input value={input.name} onChange={(e) => set({ name: e.target.value })} />, true)}
        {choice(
          'materialType',
          MATERIAL_TYPES.map((t) => [t.id, t.name]),
          (v) => set({ materialType: v, usedOn: MATERIAL_TYPES.find((t) => t.id === v)?.usedOn ?? 'floor' }),
        )}
        {choice(
          'look',
          LOOKS.map((l) => [l, T.looks[l]]),
          (v) => set({ look: v as Look }),
        )}
      </fieldset>
      <fieldset className="adm-group">
        <legend>{P.groups.size}</legend>
        {num('lengthMm')}
        {num('widthMm')}
        {num('thicknessMm', 0.5)}
        {num('pcsPerBox')}
        {field(
          'm2PerBox',
          <span className="adm-inline">
            <input type="number" inputMode="decimal" min={0} step={0.01} placeholder={P.eg(EXAMPLE.m2PerBox!)} value={input.m2PerBox || ''} onChange={(e) => set({ m2PerBox: Number(e.target.value) })} />
            {m2 !== null && m2 !== input.m2PerBox && (
              <button type="button" className="adm-btn" onClick={() => set({ m2PerBox: m2 })}>
                {P.useM2(fmt(m2))}
              </button>
            )}
          </span>,
        )}
        {num('faces')}
        <label className="adm-check adm-span">
          <input type="checkbox" checked={input.rectified} onChange={(e) => set({ rectified: e.target.checked })} />
          <span>{P.fields.rectified}</span>
        </label>
      </fieldset>
      <fieldset className="adm-group">
        <legend>{P.groups.price}</legend>
        {/* a new product's price is typed here; afterwards it is the price at the top, as in the list */}
        {!r && num('priceThb')}
        {choice(
          'priceUnit',
          Object.entries(P.units) as [string, string][],
          (v) => set({ priceUnit: v as 'box' | 'm2' }),
        )}
        {choice(
          'finish',
          FINISHES.map((f) => [f, T.finish[f]]),
          (v) => set({ finish: v as Finish }),
        )}
        {num('jointMm', 0.5)}
      </fieldset>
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
        <figure className={!r && !(input.lengthMm > 0 && input.widthMm > 0) ? 'adm-dt-media waiting' : 'adm-dt-media'}>
          <div className="adm-dt-pic">
            <Thumb p={p} big />
            {r && r.status !== 'live' && <span className={`adm-flag ${r.status}`}>{P.status[r.status]}</span>}
            {making && (
              <span className="adm-dt-making" role="status">
                <LoaderCircle size={20} className="spin" aria-hidden="true" /> {T.admin.photos.making}
              </span>
            )}
          </div>
          <figcaption className="adm-dt-cap">{!r && !(input.lengthMm > 0 && input.widthMm > 0) ? P.picWaits : drawn ? P.picDrawnShort : P.picCaption}</figcaption>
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
                  {spareBad ? P.spareRange : P.spareWhy}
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
