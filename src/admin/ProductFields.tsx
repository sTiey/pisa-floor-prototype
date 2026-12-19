import { Check, Pipette } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { ProductInput } from '../catalog/backoffice';
import { products as demoProducts } from '../catalog/demo';
import { MATERIAL_TYPES } from '../catalog/formula';
import { formKindOf, PACKS, ribsOfInput, settle } from '../catalog/kindForm';
import type { Finish, Look, MaterialTypeId, PackUnit, Relief } from '../catalog/types';
import { fmt, T } from '../text';
import { EXAMPLES, hexOfInput, packOfInput, PLASTER_SPREAD, suggestM2 } from './productForm';
import { Thumb } from './Thumb';

const P = T.admin.products;
const K = P.kinds;
const LOOKS: Look[] = ['wood', 'stone', 'plain'];
const FINISHES: Finish[] = ['polished', 'gloss', 'matte', 'structured'];
/** The dark felt behind wooden slats. */
const FELT = '#1d1c1b';

// wall colours to start from, light to dark (any other from the picker)
const COLORS: { name: string; hex: string }[] = [
  { name: 'ขาว', hex: '#f1efe9' },
  { name: 'ครีม', hex: '#ebe0c8' },
  { name: 'เบจ', hex: '#d3c1a3' },
  { name: 'เทาอ่อน', hex: '#c9c9c5' },
  { name: 'เขียวเสจ', hex: '#a7b19a' },
  { name: 'ฟ้าหม่น', hex: '#9fb2bf' },
  { name: 'ดินเผา', hex: '#c28a6c' },
  { name: 'เทา', hex: '#8f908d' },
  { name: 'เขียวเข้ม', hex: '#3c4f44' },
  { name: 'น้ำเงินหมึก', hex: '#3d4a57' },
  { name: 'ดำ', hex: '#2c2c2b' },
];

/** The picture a kind of material is picked by: one of the sample shop's. */
const FACE_OF = new Map(MATERIAL_TYPES.map((t) => [t.id, demoProducts.find((p) => p.materialType === t.id)]));

/**
 * What a product is, as its shop fills it in (Tai 2026-12-19: walls "easy, and the same way as floors"). A new one is
 * picked by a picture of its kind first; the fields under it are that kind's alone (catalog/kindForm.ts fills in the
 * rest), in the order a price list is read: what it is, its size and pack, its price and face.
 */
export function ProductFields(props: {
  input: ProductInput;
  isNew: boolean;
  /** What is wrong with a field, once it is to be said. */
  bad: (k: keyof ProductInput) => string | undefined;
  onLeave: (k: keyof ProductInput) => void;
  onChange: (patch: Partial<ProductInput>) => void;
  onKind: (type: MaterialTypeId) => void;
  /** The code or the brand was left: is it in the Library? */
  onCode: () => void;
}) {
  const { input, isNew, onChange: set } = props;
  const kind = formKindOf(input), pack = packOfInput(input), unit = T.units[pack];
  const eg = EXAMPLES[kind];

  const field = (k: keyof ProductInput, el: ReactNode, o: { label?: string; wide?: boolean } = {}) => (
    <label className={[props.bad(k) ? 'has-issue' : '', o.wide ? 'adm-span' : ''].join(' ').trim() || undefined} onBlur={() => props.onLeave(k)}>
      <span>{o.label ?? P.fields[k]}</span>
      {el}
      {props.bad(k) && <small className="adm-bad">{props.bad(k)}</small>}
    </label>
  );
  // a figure: empty until typed, an example in its place (UX review: made-up figures saved unnoticed). `per`: how many of
  // the kept unit one of the shown unit is (a roll's width is said in cm, its length in m)
  const figure = (value: number, onValue: (v: number) => void, example?: string, step = 1, per = 1) => (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      placeholder={example ? P.eg(example) : undefined}
      value={value ? Number((value / per).toFixed(4)) : ''}
      onChange={(e) => onValue(e.target.value === '' ? 0 : Number((Number(e.target.value) * per).toFixed(4)))}
    />
  );
  const num = (k: keyof ProductInput, o: { step?: number; per?: number; label?: string; wide?: boolean } = {}) => field(k, figure(Number(input[k]), (v) => set({ [k]: v } as Partial<ProductInput>), eg[k], o.step, o.per), o);
  const choice = <V extends string>(k: keyof ProductInput, options: [V, string][], onPick: (v: V) => void) =>
    field(
      k,
      <select value={String(input[k])} onChange={(e) => onPick(e.target.value as V)}>
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>,
    );
  const check = (label: string, on: boolean, onTick: (on: boolean) => void) => (
    <label className="adm-check adm-span">
      <input type="checkbox" checked={on} onChange={(e) => onTick(e.target.checked)} />
      <span>{label}</span>
    </label>
  );

  const m2 = suggestM2(input), settled = settle(input);
  const finishChoice = choice('finish', FINISHES.map((f) => [f, T.finish[f]]), (v) => set({ finish: v as Finish }));
  const lookChoice = choice('look', LOOKS.map((l) => [l, T.looks[l]]), (v) => set({ look: v as Look, ...(isNew ? { texture: undefined } : {}) }));
  const packChoice = kind !== 'tile' && PACKS[kind].length > 1 && choice('pack', PACKS[kind].map((u) => [u, T.units[u]]), (v) => set({ pack: v as PackUnit }));
  // sold one by one: nothing to count
  const pieces = pack !== 'sheet' && num('pcsPerBox', { label: K.perPack(unit) });
  const ribs = ribsOfInput(input);
  const setRibs = (o: { count?: number; gapMm?: number }) => {
    const next = { kind: 'ribs' as const, baseMm: 0, ...ribs, count: ribs?.count ?? 0, gapMm: ribs?.gapMm ?? 0, ...o };
    // a new slat in wood starts on its dark back, as they are sold
    set({ relief: next.count > 0 || next.gapMm > 0 ? ({ ...(ribs || input.look !== 'wood' ? {} : { baseHex: FELT }), ...next } as Relief) : undefined });
  };
  // how much wall one pack is, worked out: shown rather than asked for
  const holds = settled.m2PerBox > 0 && (
    <p className="adm-span adm-holds" role="status">
      {K.holds(unit, fmt(settled.m2PerBox))}
    </p>
  );

  const size = {
    tile: () => (
      <>
        {num('lengthMm')}
        {num('widthMm')}
        {num('thicknessMm', { step: 0.5 })}
        {num('pcsPerBox')}
        {field(
          'm2PerBox',
          <span className="adm-inline">
            {figure(input.m2PerBox, (v) => set({ m2PerBox: v }), eg.m2PerBox, 0.01)}
            {m2 !== null && m2 !== input.m2PerBox && (
              <button type="button" className="adm-btn" onClick={() => set({ m2PerBox: m2 })}>
                {P.useM2(fmt(m2))}
              </button>
            )}
          </span>,
        )}
        {num('faces')}
        {check(P.fields.rectified, input.rectified, (rectified) => set({ rectified }))}
      </>
    ),
    slat: () => (
      <>
        {num('lengthMm')}
        {num('widthMm')}
        {field('relief', figure(ribs?.count ?? 0, (count) => setRibs({ count }), eg.ribs), { label: P.fields.ribs })}
        <label>
          <span>{P.fields.gapMm}</span>
          {figure(ribs?.gapMm ?? 0, (gapMm) => setRibs({ gapMm }), eg.gapMm, 0.5)}
        </label>
        {num('thicknessMm', { step: 0.5 })}
        {packChoice}
        {pieces}
        {!ribs && <p className="adm-span adm-holds">{K.ribsHint}</p>}
        {ribs && check(K.back, !!ribs.baseHex, (on) => set({ relief: { ...ribs, baseHex: on ? FELT : undefined } }))}
        {holds}
      </>
    ),
    sheet: () => (
      <>
        {num('lengthMm')}
        {num('widthMm')}
        {num('thicknessMm', { step: 0.5 })}
        {packChoice}
        {pieces}
        {num('faces', { label: K.facesOf })}
        {check(K.softHint, input.relief?.kind === 'soft', (on) => set({ relief: on ? { kind: 'soft', softMm: 0 } : undefined }))}
        {holds}
      </>
    ),
    roll: () => (
      <>
        {num('widthMm', { label: K.rollWidth, per: 10, step: 0.5 })}
        {num('lengthMm', { label: K.rollLength, per: 1000, step: 0.05 })}
        {holds}
      </>
    ),
    paint: () => (
      <>
        <Color value={hexOfInput(input)} bad={props.bad('texture')} onPick={(hex) => set({ texture: { kind: 'cement', base: hex, spread: 0 } })} />
        {num('m2PerBox', { label: K.coverPaint(unit), wide: true })}
      </>
    ),
    plaster: () => (
      <>
        <Color value={hexOfInput(input)} bad={props.bad('texture')} onPick={(hex) => set({ texture: { kind: 'cement', base: hex, spread: PLASTER_SPREAD } })} />
        {packChoice}
        {num('m2PerBox', { label: K.coverPlaster(unit) })}
      </>
    ),
  }[kind];

  return (
    <>
      {isNew && <KindPicker value={input.materialType} onPick={props.onKind} />}
      <fieldset className="adm-group">
        <legend>{P.groups.what}</legend>
        {field('code', <input value={input.code} onChange={(e) => set({ code: e.target.value })} onBlur={props.onCode} />)}
        {field('brandName', <input value={input.brandName} onChange={(e) => set({ brandName: e.target.value })} onBlur={props.onCode} />)}
        {field('name', <input value={input.name} onChange={(e) => set({ name: e.target.value })} />, { wide: true })}
        {!isNew && (
          <label>
            <span>{P.fields.materialType}</span>
            <select value={input.materialType} onChange={(e) => props.onKind(e.target.value)}>
              {(['floor', 'wall'] as const).map((on) => (
                <optgroup key={on} label={K[on]}>
                  {MATERIAL_TYPES.filter((t) => t.usedOn === on).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {(kind === 'tile' || kind === 'slat' || kind === 'sheet') && lookChoice}
      </fieldset>
      <fieldset className="adm-group">
        <legend>{kind === 'tile' ? P.groups.size : kind === 'paint' || kind === 'plaster' ? K.sizePaint : K.size}</legend>
        {size()}
      </fieldset>
      <fieldset className="adm-group">
        <legend>{P.groups.price}</legend>
        {/* a new product's price is typed here; afterwards it is the price at the top, as in the list */}
        {isNew && num('priceThb', kind === 'tile' ? {} : { label: K.priceOf(unit) })}
        {kind === 'tile' && choice('priceUnit', Object.entries(P.units) as [string, string][], (v) => set({ priceUnit: v as 'box' | 'm2' }))}
        {finishChoice}
        {(kind === 'tile' || (kind === 'sheet' && input.relief?.kind !== 'soft')) && num('jointMm', { step: 0.5, ...(kind === 'sheet' ? { label: K.boardJoint } : {}) })}
      </fieldset>
    </>
  );
}

/** A kind of material, by a picture of one: the floor's, then the walls'. `types`: these alone (unset: all there are). */
export function KindPicker(props: { value: MaterialTypeId; onPick: (type: MaterialTypeId) => void; types?: MaterialTypeId[]; label?: string }) {
  const groups = (['floor', 'wall'] as const).map((on) => ({ on, types: MATERIAL_TYPES.filter((t) => t.usedOn === on && (!props.types || props.types.includes(t.id))) })).filter((g) => g.types.length);
  return (
    <div className="adm-kinds" role="radiogroup" aria-label={props.label ?? K.pick}>
      {groups.map(({ on, types }) => (
        <div key={on} className="adm-kinds-on" style={{ '--n': types.length, '--few': Math.min(3, types.length) } as CSSProperties}>
          <span className="adm-kinds-head">{K[on]}</span>
          <ul>
            {types.map((t) => {
              const face = FACE_OF.get(t.id), on = props.value === t.id;
              return (
                <li key={t.id}>
                  <button type="button" role="radio" aria-checked={on} className="adm-kind" onClick={() => !on && props.onPick(t.id)}>
                    <span className="adm-kind-pic">
                      {face && <Thumb p={face} big />}
                      {on && (
                        <i aria-hidden="true">
                          <Check size={14} strokeWidth={3} />
                        </i>
                      )}
                    </span>
                    <span>{t.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A paint's or a plaster's colour: a common one, or any. */
function Color(props: { value: string; bad?: string; onPick: (hex: string) => void }) {
  const hex = props.value || '#ffffff';
  return (
    <div className={props.bad ? 'adm-span adm-color has-issue' : 'adm-span adm-color'} role="group" aria-label={K.color}>
      <span>{K.color}</span>
      <div className="adm-fx-presets">
        {COLORS.map((c) => (
          <button key={c.hex} type="button" aria-label={c.name} title={c.name} aria-pressed={hex === c.hex} style={{ background: c.hex }} onClick={() => props.onPick(c.hex)} />
        ))}
        <label className="adm-fx-swatch" style={{ background: hex }} title={K.pickColor}>
          <input type="color" aria-label={K.pickColor} value={hex} onChange={(e) => props.onPick(e.target.value)} />
          <span className="adm-fx-swatch-pick" aria-hidden="true">
            <Pipette size={12} />
          </span>
        </label>
      </div>
      {props.bad && <small className="adm-bad">{props.bad}</small>}
    </div>
  );
}
