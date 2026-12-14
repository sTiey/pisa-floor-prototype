import { ChevronDown, ExternalLink, ImageUp, LocateFixed, MapPin, MessageCircle, Phone, Plus, Sparkles, Store, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { Person, ShopEdit } from '../catalog/backoffice';
import type { MaterialTypeId } from '../catalog/types';
import { T } from '../text';
import { PISA_LOGO_ON_NAVY } from '../ui/brand';
import { ContactBody } from '../ui/ContactDealer';
import { ShopCardFace } from '../ui/ShopPicker';
import * as api from './api';
import { explain } from './explain';
import { jumpTo, Row, Section } from './Rows';
import { addFeature, lineChange, mapsLink, phoneChange, placeChange, textChange } from './shopForm';
import { Toast, type ToastMsg } from './Toast';
import { ValueEdit } from './ValueEdit';

const F = T.admin.shopForm;
const P = T.admin.products;
// a phone's reading of where it is, good enough to be the shop's place (a computer's guess can be kilometres off)
const PLACE_ACCURACY_M = 200;

/**
 * A logo made into a square JPEG at most `max` px a side: the picture whole on white in the middle (a wide logo was
 * cut at its ends by the square it is shown in, UX review 2026-12-14).
 */
export async function toJpeg(file: Blob, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(max, Math.max(bmp.width, bmp.height));
  const k = side / Math.max(bmp.width, bmp.height);
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = Object.assign(document.createElement('canvas'), { width: side, height: side });
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(bmp, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
  bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('jpeg'))), 'image/jpeg', 0.9));
}

const Icon = (props: { icon: LucideIcon }) => (
  <span className="adm-art" aria-hidden="true">
    <props.icon size={24} strokeWidth={1.5} />
  </span>
);
const coords = (s: Pick<ShopEdit, 'lat' | 'lng'>) => (s.lat != null && s.lng != null ? `${s.lat}, ${s.lng}` : '');

/**
 * The shop's own details (Tai 2026-12-14: forms were "only text and text boxes"; ref OOS, the details beside what the
 * customer sees). Each value a row, tapped to edit and saved at once, as on the other pages. Beside them the three
 * places a customer meets the shop: its card in the shop list, its contact sheet, the head of its quote; tap a part of
 * them to go to its value. A place is one field that takes a Google Maps link. The shop's staff see it, nothing to edit.
 */
export function ShopInfoPage(props: { me: Person }) {
  const edit = props.me.role !== 'staff';
  const [s, setS] = useState<ShopEdit | null>(null);
  const [types, setTypes] = useState<MaterialTypeId[]>([]);
  const [failed, setFailed] = useState('');
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [feature, setFeature] = useState('');
  // features added and not yet answered: shown at once (a tapped idea sat there for the whole save, UX review 2026-12-14)
  const [adding, setAdding] = useState<string[]>([]);
  const [dup, setDup] = useState<string | null>(null);
  const [busy, setBusy] = useState<'logo' | 'here' | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const fileRef = useRef<HTMLInputElement>(null);
  const featureField = useRef<HTMLInputElement>(null);

  const load = () => {
    setFailed('');
    void Promise.all([api.shop(), api.listings()]).then(
      ([x, rows]) => {
        setS(x);
        // the kinds it sells, as the shop list says them (its products on sale)
        setTypes([...new Set(rows.filter((r) => r.status === 'live').map((r) => r.product.materialType))]);
      },
      (e) => setFailed(explain(e)),
    );
  };
  useEffect(load, []);

  if (!s) {
    return (
      <section className="adm-page">
        <h1 className="adm-h1">{T.admin.pages.shop}</h1>
        {failed ? (
          <div className="adm-fx-failed" role="alert">
            <p>{failed}</p>
            <button type="button" className="adm-btn" onClick={load}>
              {P.retry}
            </button>
          </div>
        ) : (
          <p className="adm-msg">{T.admin.loading}</p>
        )}
      </section>
    );
  }

  /**
   * One change, saved now, one at a time. It is made to the shop as the server holds it this moment, so an edit made
   * elsewhere meanwhile (the owner and SP at once) is kept, not written over (UX review 2026-12-14). A toast when `loud`
   * or when it fails (naming the value, with a retry).
   */
  const save = (what: string, change: (x: ShopEdit) => ShopEdit, loud = false): Promise<boolean> => {
    const run = queue.current.then(async () => {
      try {
        const x = await api.saveShop(change(await api.shop()));
        setS(x);
        setToast(loud ? { n: Date.now(), text: T.admin.saved } : null);
        return true;
      } catch (e) {
        setToast({ n: Date.now(), text: P.saveFailed(what, explain(e)), bad: true, act: { label: P.retry, run: () => void save(what, change, true) } });
        return false;
      }
    });
    queue.current = run;
    return run;
  };
  const logo = async (f: File | undefined) => {
    if (!f) return;
    setBusy('logo');
    try {
      const { url } = await api.uploadLogo(await toJpeg(f, 512));
      setS((x) => x && { ...x, logo: url });
      setToast({ n: Date.now(), text: T.admin.saved });
    } catch (e) {
      const why = e instanceof DOMException || (e as Error).name === 'InvalidStateError' ? T.admin.errors.badPhoto : explain(e);
      setToast({ n: Date.now(), text: P.saveFailed(F.logo, why), bad: true });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  /** Where this device is, as the shop's place: only a close reading, and it can be undone (it replaces the place there was). */
  const here = () => {
    if (!navigator.geolocation) return setToast({ n: Date.now(), text: F.hereFailed, bad: true });
    setBusy('here');
    const was = { lat: s.lat, lng: s.lng };
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(null);
        if (p.coords.accuracy > PLACE_ACCURACY_M) return setToast({ n: Date.now(), text: F.hereRough(Math.round(p.coords.accuracy)), bad: true });
        const lat = Number(p.coords.latitude.toFixed(5)), lng = Number(p.coords.longitude.toFixed(5));
        void save(F.placeTitle, (x) => ({ ...x, lat, lng })).then(
          (ok) =>
            ok &&
            setToast({
              n: Date.now(),
              text: F.placeSet(`${lat}, ${lng}`),
              act: { label: T.admin.formulas.undo, run: () => void save(F.placeTitle, (x) => ({ ...x, ...was }), true) },
            }),
        );
      },
      () => (setBusy(null), setToast({ n: Date.now(), text: F.hereFailed, bad: true })),
      { timeout: 8000, enableHighAccuracy: true },
    );
  };
  const addOne = (text: string, from?: 'idea') => {
    const t = text.trim();
    if (!t) return;
    const all = [...s.features, ...adding];
    if (addFeature(all, t).length === all.length) return setDup(all.find((f) => f.toLowerCase() === t.toLowerCase()) ?? t);
    setDup(null);
    setFeature('');
    setAdding((a) => [...a, t]);
    void save(`${F.features} ${t}`, (x) => ({ ...x, features: addFeature(x.features, t) })).then(() => setAdding((a) => a.filter((y) => y !== t)));
    // the keyboard stays where the adding is: the next idea, or the field
    if (from === 'idea') setTimeout(() => (document.querySelector<HTMLElement>('.adm-sp-ideas button') ?? featureField.current)?.focus(), 0);
  };
  const removeOne = (f: string) => {
    const at = s.features.indexOf(f);
    setDup(null);
    void save(`${F.features} ${f}`, (x) => ({ ...x, features: x.features.filter((y) => y !== f) })).then(
      (ok) =>
        ok &&
        setToast({
          n: Date.now(),
          text: F.removed(f),
          act: { label: T.admin.formulas.undo, run: () => void save(F.features, (x) => ({ ...x, features: x.features.includes(f) ? x.features : [...x.features.slice(0, at), f, ...x.features.slice(at)] }), true) },
        }),
    );
  };
  const empty = <span className="adm-sp-empty">{F.notYet}</span>;
  const text = (key: 'name' | 'address', required: boolean) => (
    <ValueEdit
      look="line"
      text
      readOnly={!edit}
      start={s[key]}
      change={(t, o) => textChange(t, o, required, key === 'name' ? 60 : 200)}
      onSave={(v) => save(`${F[key]} ${v}`, (x) => ({ ...x, [key]: v }))}
      label={F.edit(F[key])}
      shown={s[key] || empty}
      spoken={s[key] || F.notYet}
      bad={F.needName}
      maxLength={key === 'name' ? 60 : 200}
    />
  );
  const ideas = F.ideas.filter((i) => !s.features.includes(i) && !adding.includes(i));
  const shown = { ...s, features: [...s.features, ...adding.filter((a) => !s.features.includes(a))] };

  return (
    <section className="adm-page adm-fx">
      <header className="adm-fx-top">
        <h1 className="adm-h1">{T.admin.pages.shop}</h1>
        <p className="adm-note">{edit ? F.note : F.readOnly}</p>
      </header>

      <div className="adm-fx-values">
        <Section title={F.shop}>
          <Row
            id="logo"
            art={<span className="adm-art adm-sp-logo">{s.logo ? <img src={s.logo} alt="" /> : <ImageUp size={24} strokeWidth={1.5} aria-hidden="true" />}</span>}
            title={F.logo}
            detail={!s.logo ? empty : undefined}
            when={F.logoWhen}
          >
            {edit && (
              <>
                <button type="button" className="adm-btn" disabled={busy === 'logo'} onClick={() => fileRef.current?.click()}>
                  <ImageUp size={16} aria-hidden="true" />
                  {busy === 'logo' ? F.uploading : s.logo ? F.changeLogo : F.uploadLogo}
                </button>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void logo(e.target.files?.[0])} />
              </>
            )}
          </Row>
          <Row id="name" art={<Icon icon={Store} />} title={F.name} detail={text('name', true)} when={F.nameWhen} />
          <Row id="address" art={<Icon icon={MapPin} />} title={F.address} detail={text('address', false)} when={F.addressWhen} />
        </Section>

        <Section title={F.contact} note={F.contactNote}>
          <Row
            id="phone"
            art={<Icon icon={Phone} />}
            title={F.phone}
            detail={
              <ValueEdit
                look="line"
                text
                inputMode="tel"
                readOnly={!edit}
                start={s.phone}
                change={phoneChange}
                onSave={(phone) => save(`${F.phone} ${phone}`, (x) => ({ ...x, phone }))}
                label={F.edit(F.phone)}
                shown={s.phone || empty}
                spoken={s.phone || F.notYet}
                bad={F.badPhone}
                maxLength={60}
              />
            }
            when={F.phoneWhen}
          />
          <Row
            id="line"
            art={<Icon icon={MessageCircle} />}
            title={F.line}
            detail={
              <ValueEdit
                look="line"
                text
                plain
                readOnly={!edit}
                start={s.line ?? ''}
                change={lineChange}
                onSave={(line) => save(`${F.line} ${line}`, (x) => ({ ...x, line }))}
                label={F.edit(F.line)}
                shown={s.line || empty}
                spoken={s.line || F.notYet}
                bad={F.badLine}
                format={(v) => v}
              />
            }
            when={F.lineWhen}
          />
        </Section>

        <Section title={F.placeTitle} note={F.placeNote}>
          <Row
            id="place"
            art={<Icon icon={LocateFixed} />}
            title={F.place}
            detail={
              <>
                <ValueEdit
                  look="line"
                  text
                  plain
                  readOnly={!edit}
                  start={coords(s)}
                  change={placeChange}
                  onSave={(p) => save(`${F.placeTitle} ${p ? coords(p) : ''}`.trim(), (x) => ({ ...x, lat: p?.lat, lng: p?.lng }))}
                  label={F.edit(F.place)}
                  shown={coords(s) || empty}
                  spoken={coords(s) || F.notYet}
                  bad={F.badPlace}
                  help={F.placeHelp}
                  format={(p) => (p ? coords(p) : '')}
                />
                <span className="adm-sp-acts">
                  {edit && (
                    <button type="button" className="adm-link adm-sp-act" disabled={busy === 'here'} onClick={here}>
                      <LocateFixed size={14} aria-hidden="true" />
                      {busy === 'here' ? F.locating : F.here}
                    </button>
                  )}
                  {s.lat != null && s.lng != null && (
                    <a className="adm-link adm-sp-act" href={mapsLink(s.lat, s.lng)} target="_blank" rel="noreferrer">
                      <ExternalLink size={14} aria-hidden="true" />
                      {F.onMap}
                    </a>
                  )}
                </span>
              </>
            }
            when={F.placeWhen}
          />
        </Section>

        <Section title={F.features} note={F.featuresNote}>
          <div className="adm-fx-row" id="fx-features">
            <Icon icon={Sparkles} />
            <div className="adm-fx-what">
              <b>{F.featuresRow}</b>
              {shown.features.length === 0 && <small className="adm-fx-when">{edit ? F.noFeatures : F.noFeaturesRead}</small>}
              <ul className="adm-fx-chips">
                {shown.features.map((f) => (
                  <li key={f}>
                    <span className={`adm-fx-chip adm-sp-feature${adding.includes(f) ? ' saving' : ''}${dup === f ? ' dup' : ''}`} key={dup === f ? `${f}-dup` : f}>
                      {f}
                      {edit && !adding.includes(f) && (
                        <button type="button" aria-label={`${F.remove} ${f}`} onClick={() => removeOne(f)}>
                          <X size={14} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {edit && (
                <>
                  <form
                    className="adm-sp-add"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addOne(feature);
                    }}
                  >
                    <input
                      ref={featureField}
                      value={feature}
                      placeholder={F.featureHint}
                      aria-label={F.addFeature}
                      aria-describedby={dup ? 'fx-feature-dup' : undefined}
                      maxLength={40}
                      onChange={(e) => (setFeature(e.target.value), setDup(null))}
                    />
                    <button type="submit" className="adm-btn" disabled={!feature.trim()}>
                      {F.add}
                    </button>
                  </form>
                  {dup && (
                    <small className="adm-val-why" id="fx-feature-dup" role="status">
                      {F.featureDup(dup)}
                    </small>
                  )}
                  {ideas.length > 0 && (
                    <div className="adm-sp-ideas">
                      <small className="adm-fx-when">{F.ideasLabel}</small>
                      <ul className="adm-fx-chips">
                        {ideas.map((i) => (
                          <li key={i}>
                            <button type="button" className="adm-fx-chip add" onClick={() => addOne(i, 'idea')}>
                              <Plus size={14} aria-hidden="true" />
                              {i}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </Section>
      </div>

      <ShopPreview shop={shown} types={types} edit={edit} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}

/**
 * The three places a customer meets the shop, drawn by the customer app's own parts: its card in the shop list, its
 * contact sheet, the head of its quote. A part that shows a value goes to it when tapped (a picture for the eye: the
 * values themselves are the rows, so it is kept from screen readers). On a phone it stays
 * at the top folded to the shop's name; open, all three.
 */
function ShopPreview(props: { shop: ShopEdit; types: MaterialTypeId[]; edit: boolean }) {
  const [open, setOpen] = useState(false);
  const s = props.shop;
  // which value a tapped part shows (the customer app's parts are not made to be tapped here); none: not one of the shop's values
  const go = (pairs: [string, string][]) => (e: MouseEvent) => {
    const hit = pairs.find(([sel]) => (e.target as HTMLElement).closest(sel));
    if (!hit) return;
    // on a phone the open preview folds out of the way first
    setOpen(false);
    setTimeout(() => jumpTo(hit[1]), 0);
  };
  const contactLine = [s.address, s.phone, s.line && `LINE ${s.line}`].filter(Boolean).join(' · ');
  return (
    <aside className={open ? 'adm-fx-sample adm-sp-preview open' : 'adm-fx-sample adm-sp-preview'} aria-label={F.preview}>
      <div className="adm-fx-sample-head">
        <span className="adm-sp-mini" aria-hidden="true">
          {s.logo ? <img src={s.logo} alt="" /> : <Store size={16} />}
        </span>
        <div>
          <h2>{F.preview}</h2>
          <small className="adm-sp-note">{props.edit ? F.previewNote : F.previewRead}</small>
          {/* folded on a phone: the shop's name, so a change of it shows where the eye is */}
          <small className="adm-sp-name">{s.name}</small>
        </div>
        <button type="button" className="adm-fx-sample-toggle" aria-expanded={open} aria-controls="shop-preview-more" onClick={() => setOpen(!open)}>
          {open ? F.fold : F.seeAll}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="adm-sp-more" id="shop-preview-more" aria-hidden="true">
        <p className="adm-sp-where">{F.inList}</p>
        <div className="picker-shop adm-sp-card" onClick={go([['.picker-logo', 'logo'], ['.picker-tags em.feature', 'features'], ['small', 'address'], ['b', 'name']])}>
          <ShopCardFace shop={{ ...s, types: props.types }} km={null} />
        </div>
        <p className="adm-sp-where">{F.inContact}</p>
        <div className="adm-sp-contact" onClick={go([['img', 'logo'], ['.contact-act.primary', 'phone'], ['.contact-act', 'line'], ['.hint:not(:last-child)', 'phone'], ['small', 'address'], ['b', 'name']])}>
          <ContactBody shop={s} preview />
        </div>
        <p className="adm-sp-where">{F.inQuote}</p>
        <div className="quote-band adm-sp-band" onClick={go([['img', 'logo'], ['.quote-band-shop', 'name'], ['.adm-sp-band-line', 'address']])}>
          <div>
            <img className="quote-band-pisa" src={PISA_LOGO_ON_NAVY} alt="Pisa" />
            <span className="quote-band-shop">
              {s.logo && <img src={s.logo} alt="" />}
              {s.name}
            </span>
            {contactLine && <span className="adm-sp-band-line">{contactLine}</span>}
          </div>
        </div>
      </div>
    </aside>
  );
}
