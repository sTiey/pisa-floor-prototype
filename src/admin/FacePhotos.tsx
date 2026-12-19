import { ImageOff, ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormulaPage, ListingRow, Person } from '../catalog/backoffice';
import { resolveFormula } from '../catalog/formula';
import { effectiveRules } from '../catalog/rules';
import { formKindOf, photoShape } from '../catalog/kindForm';
import type { Product } from '../catalog/types';
import { wallKindOf } from '../catalog/wallKinds';
import { averageHex } from '../render/textures';
import { T } from '../text';
import * as api from './api';
import { renderCard } from './cardShot';
import { clampCrop, cropToJpeg, fitCrop, type Rect } from './crop';
import { explain } from './explain';

const F = T.admin.photos;
const VIEW_PX = 560; // the photo shown at most this wide while cropping

/** The crop's average colour: the tile's plain colour until its photo loads in the app. */
function cropAverage(src: ImageBitmap, r: Rect): string {
  const c = Object.assign(document.createElement('canvas'), { width: 24, height: 24 });
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, 24, 24);
  return averageHex(ctx.getImageData(0, 0, 24, 24).data);
}

/** The card picture made again from the product as the server now has it, and saved (the shop's name only labels rates: none needed). */
export async function remakeCard(p: Product, page: FormulaPage, shopName: string): Promise<void> {
  // a wall finish's card is its material itself (ui/FinishPic.tsx): no shot of a floor of it
  if (wallKindOf(p) !== 'tile') return;
  const type = page.types.find((t) => t.id === p.materialType) ?? page.types[0];
  const rules = effectiveRules(p, resolveFormula(type.formula, page.overrides[type.id], shopName), page.supplies);
  await api.putCard(p.id, await renderCard(p, rules, page.supplies.groutColors));
}

/**
 * A product's face photos (spec 2026-12-12 §9): one photo a face, cropped to the tile's shape here, saved at
 * most 2048 px. Each change makes the shop card again from the 3D floor. A shop changes its own products'
 * photos; the Library's are SP's.
 */
export function FacePhotos(props: { me: Person; row: ListingRow; page: FormulaPage | null; onChanged: (r: ListingRow) => void; onMaking: (busy: boolean) => void }) {
  const p = props.row.product;
  const canEdit = props.row.source === 'own' || props.me.role === 'sp';
  const page = props.page;
  const [crop, setCrop] = useState<{ face: number; src: ImageBitmap; r: Rect } | null>(null);
  const [busy, setBusyState] = useState(false);
  // the product page shows the card being made on its large picture
  const setBusy = (b: boolean) => (setBusyState(b), props.onMaking(b));
  const [msg, setMsg] = useState('');
  const kind = formKindOf(p), shape = photoShape(p);
  const fileRef = useRef<HTMLInputElement>(null);
  const forFace = useRef(1);
  const refresh = async () => {
    const row = (await api.listings()).find((r) => r.listingId === props.row.listingId);
    if (row) props.onChanged(row);
    return row;
  };
  const after = async () => {
    const row = await refresh();
    if (row && page) {
      await remakeCard(row.product, page, '');
      await refresh();
    }
  };
  const choose = (face: number) => {
    forFace.current = face;
    fileRef.current?.click();
  };
  const picked = async (file: File | undefined) => {
    if (!file) return;
    try {
      const src = await createImageBitmap(file);
      setCrop({ face: forFace.current, src, r: fitCrop(src.width, src.height, shape!) });
      setMsg('');
    } catch {
      setMsg(T.admin.errors.badPhoto);
    }
  };
  const use = async () => {
    if (!crop) return;
    setBusy(true);
    try {
      await api.putFace(p.id, crop.face, await cropToJpeg(crop.src, crop.r), cropAverage(crop.src, crop.r));
      crop.src.close();
      setCrop(null);
      await after();
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (face: number) => {
    setBusy(true);
    try {
      await api.deleteFace(p.id, face);
      await after();
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  };

  // a paint is a colour: nothing to photograph
  if (!shape) return null;
  const finish = kind !== 'tile', title = finish ? F.finishTitle : F.title;
  const none = !props.row.faceFiles.some(Boolean);
  // a Library product the shop cannot give photos: one line, not a gallery of empty squares (UX review)
  if (!canEdit && none)
    return (
      <section className="adm-dt-sec">
        <header>
          <h2>{title}</h2>
        </header>
        <p className="adm-dt-sub adm-sec-note">{F.libraryNone}</p>
      </section>
    );
  return (
    <section className="adm-dt-sec">
      <header>
        <h2>{title}</h2>
        {canEdit && <small className="adm-lock">{finish ? F.finishNote[kind] : F.note}</small>}
      </header>
      <ul className="adm-faces">
        {props.row.faceFiles.map((file, i) => (
          <li key={i} className="adm-face">
            {file ? (
              <span className="adm-face-pic">
                <img src={`/uploads/${file}`} alt={F.face(i + 1)} />
              </span>
            ) : canEdit ? (
              <button type="button" className="adm-face-pic adm-face-add" disabled={busy} onClick={() => choose(i + 1)}>
                <ImagePlus size={22} aria-hidden="true" />
                <span>{F.choose}</span>
              </button>
            ) : (
              <span className="adm-face-pic adm-face-none">
                <ImageOff size={20} aria-hidden="true" />
              </span>
            )}
            <span className="adm-face-foot">
              {props.row.faceFiles.length > 1 && <span>{F.face(i + 1)}</span>}
              {canEdit && file && (
                <span className="adm-face-acts">
                  <button type="button" className="adm-link" disabled={busy} onClick={() => choose(i + 1)}>
                    {F.change}
                  </button>
                  <button type="button" className="adm-link" disabled={busy} onClick={() => void remove(i + 1)}>
                    {F.remove}
                  </button>
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (void picked(e.target.files?.[0]), (e.target.value = ''))} />
      {crop && <Cropper hint={finish ? F.dragFinish : F.dragHint} crop={crop} busy={busy} onChange={(r) => setCrop({ ...crop, r })} onUse={() => void use()} onCancel={() => (crop.src.close(), setCrop(null))} />}
      {msg && (
        <p className="adm-msg adm-bad" key={msg} role="alert">
          {msg}
        </p>
      )}
    </section>
  );
}

/** The photo with a frame of the tile's shape: drag it onto the tile, the slider sizes it. */
function Cropper(props: { hint: string; crop: { src: ImageBitmap; r: Rect }; busy: boolean; onChange: (r: Rect) => void; onUse: () => void; onCancel: () => void }) {
  const { src, r } = props.crop;
  // never wider than the space it sits in (UX review 6: 560 px ran off a 390 phone)
  const k = Math.min(1, Math.min(VIEW_PX, window.innerWidth - 72) / src.width);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; r: Rect } | null>(null);
  const full = fitCrop(src.width, src.height, { lengthMm: r.w, widthMm: r.h });
  useEffect(() => {
    const c = canvas.current!;
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  }, [src]);
  return (
    <div className="adm-crop">
      <div className="adm-crop-stage" style={{ width: src.width * k, height: src.height * k }}>
        <canvas ref={canvas} width={Math.round(src.width * k)} height={Math.round(src.height * k)} />
        <span
          className="adm-crop-frame"
          aria-label={props.hint}
          style={{ left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, r };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            props.onChange(clampCrop({ ...d.r, x: d.r.x + (e.clientX - d.x) / k, y: d.r.y + (e.clientY - d.y) / k }, src.width, src.height));
          }}
          onPointerUp={() => (drag.current = null)}
        />
      </div>
      <label className="adm-crop-size">
        <span>{F.size}</span>
        <input
          type="range"
          min={20}
          max={100}
          value={Math.round((r.w / full.w) * 100)}
          onChange={(e) => {
            const s = Number(e.target.value) / 100;
            const w = full.w * s, h = full.h * s;
            props.onChange(clampCrop({ x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }, src.width, src.height));
          }}
        />
      </label>
      <p className="adm-note">{props.hint}</p>
      <div className="adm-actions">
        <button type="button" className="adm-btn adm-primary" disabled={props.busy} onClick={props.onUse}>
          {F.use}
        </button>
        <button type="button" className="adm-btn" disabled={props.busy} onClick={props.onCancel}>
          {F.cancel}
        </button>
      </div>
    </div>
  );
}
