import { ChevronDown, Pipette, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormulaPage, FormulaSave, ListingRow } from '../catalog/backoffice';
import { products as demoProducts } from '../catalog/demo';
import { resolveFormula, type MaterialType } from '../catalog/formula';
import { formKindOf } from '../catalog/kindForm';
import type { AccessoryKind, GroutColor, MaterialTypeId, Product, WallSupplyKind } from '../catalog/types';
import type { LaborKey } from '../engine/labor';
import { COATS, type WallRate } from '../engine/wallWork';
import { fmt, T } from '../text';
import * as api from './api';
import { explain } from './explain';
import { Art, type ArtName } from './FormulaArt';
import { accessoryOf, coverChange, coverClash, laborKeysOf, LAY_GRID, layKeyOf, lengthChange, moneyChange, nameChange, rateChange, removeAccessory, rowsFor, setAccessory, setRate, setSpare, setWallSupply, setWork, sizeChange, sizeClash, removeWallSupply, suppliesFor, supplyPriceChange, wallSupplyOf, workRowsFor, type RateRow } from './formulaForm';
import { priceText } from './PriceEdit';
import { KindPicker } from './ProductFields';
import { sampleProduct, sampleQuote, scenariosFor, type Scenario } from './sampleQuote';
import { jumpTo, Row, Section } from './Rows';
import { sizeText } from './Thumb';
import { Toast, type ToastMsg } from './Toast';
import { ValueEdit } from './ValueEdit';

const F = T.admin.formulas;
const P = T.admin.products;
const ART: Record<LaborKey, ArtName> = {
  layPorcelainSmall: 'tileSmall',
  layPorcelain: 'tileBig',
  layCeramicSmall: 'tileSmall',
  layCeramic: 'tileBig',
  layLarge: 'large',
  screed: 'screed',
  grouting: 'grouting',
  herringbone: 'herringbone',
  diagonal: 'diagonal',
  remove: 'remove',
  waterproof: 'waterproof',
  waterproofMaterial: 'waterproofMaterial',
  skirting: 'skirting',
};
const WORK_ART: Record<WallRate, ArtName> = { slat: 'slat', sheet: 'sheet', paint: 'paint', plaster: 'plaster', paperFew: 'paper', paperSome: 'paper', paperMany: 'paper' };
const SUPPLY_ART: Record<WallSupplyKind, ArtName> = { corner: 'corner', 'panel-glue': 'panelGlue', primer: 'primer' };
const SCENARIO_ART: Record<Scenario, ArtName> = { normal: 'tileBig', half: 'skirting', wet: 'wet', uneven: 'screed', remove: 'remove', herringbone: 'herringbone', diagonal: 'diagonal' };
// the sample's tile when the shop sells none of the kind: a plain 60 × 60 of the demo catalogue
const STAND_IN = demoProducts.find((p) => p.tile.lengthMm === 600 && p.tile.widthMm === 600) ?? demoProducts[0];
const today = () => new Date().toISOString().slice(0, 10);
const saveOf = (p: FormulaPage): FormulaSave => ({ overrides: p.overrides, supplies: p.supplies, terms: p.terms, vatIncluded: p.vatIncluded });
// a source as the editor reads it: its name and range, without the web address in brackets
const sourceText = (s: string) => (s === 'none' ? T.noSource : s.replace(/\s*\([^)]*\)/g, ''));

/**
 * The shop's prices and formulas (Tai 2026-12-14: the old page was "the hardest and most confusing"; then "still
 * confusing, simpler, with pictures, a flow from the user's side"). The values down the left in the order the customer's
 * quote reads, each with a line drawing of what it prices; on the right a sample quote for one room, priced by those
 * values through the same engine, that changes the moment a value does: tap a line of it to go to its value. Every
 * value saves as soon as it is set (as a price on the products page does). Work only some jobs have is folded away.
 */
export function FormulasPage() {
  const [page, setPage] = useState<FormulaPage | null>(null);
  const [rows, setRows] = useState<ListingRow[]>([]);
  const [failed, setFailed] = useState('');
  const [types, setTypes] = useState<MaterialTypeId[]>([]);
  const [type, setType] = useState<MaterialTypeId>('ceramic');
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [special, setSpecial] = useState(false);
  // saves go one at a time, each from what the server holds when it starts, so none undoes another
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const load = () => {
    setFailed('');
    void Promise.all([api.formulas(), api.listings()]).then(
      ([p, list]) => {
        setPage(p);
        setRows(list);
        // only the kinds of material the shop sells; the first of them if none
        const sold = new Set(list.map((r) => r.product.materialType));
        const kinds = p.types.map((t) => t.id).filter((id) => sold.has(id));
        const shown = kinds.length ? kinds : [p.types[0].id];
        setTypes(shown);
        setType(shown[0]);
      },
      (e) => setFailed(explain(e)),
    );
  };
  useEffect(load, []);

  if (!page) {
    return (
      <section className="adm-page">
        <h1 className="adm-h1">{T.admin.pages.formulas}</h1>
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

  /** One change, saved now; says so in a toast when `loud` (a choice, not a typed value: that one says so in place). */
  const save = (what: string, edit: (s: FormulaSave) => FormulaSave, loud = false): Promise<boolean> => {
    const run = queue.current.then(async () => {
      try {
        // made to the values as the server holds them now: an edit made elsewhere meanwhile is kept (UX review 2026-12-14)
        const p = await api.saveFormulas(edit(saveOf(await api.formulas())));
        setPage(p);
        setToast(loud ? { n: Date.now(), text: T.admin.saved } : null);
        return true;
      } catch (e) {
        // the toast names the value and what was typed; a retry that works says so
        setToast({ n: Date.now(), text: P.saveFailed(what, explain(e)), bad: true, act: { label: P.retry, run: () => void save(what, edit, true) } });
        return false;
      }
    });
    queue.current = run;
    return run;
  };

  /** From the sample quote to the value that made a line, unfolded first if folded away. */
  const jump = (id: string) => {
    if ((laborKeysOf('special', type) as string[]).includes(id)) setSpecial(true);
    setTimeout(() => jumpTo(id), 0);
  };

  const mt = page.types.find((t) => t.id === type) ?? page.types[0];
  const kind = formKindOf({ materialType: mt.id }), onFloor = mt.usedOn === 'floor';
  const ALWAYS = laborKeysOf('always', mt.id), SPECIAL = laborKeysOf('special', mt.id), sells = suppliesFor(mt.id);
  const rates = rowsFor(mt, page.overrides[mt.id]);
  const rowOf = (k: LaborKey) => rates.find((r) => r.key === k)!;
  const saveRate = (r: RateRow, v: number | null) =>
    save(v === null ? r.label : `${r.label} ${fmt(v, v % 1 ? 2 : 0)}`, (s) => ({ ...s, overrides: { ...s.overrides, [mt.id]: setRate(s.overrides[mt.id], r.key, v ?? undefined, today()) } }));
  const rateRow = (k: LaborKey) => {
    const r = rowOf(k);
    return (
      <Row key={k} id={k} art={<Art name={ART[k]} />} title={r.label} when={k === 'waterproof' || k === 'waterproofMaterial' ? F.waterproofWhen(mt.formula.sizes.upturnMm / 10) : F.when[k]}>
        <Rate r={r} onSave={(v) => saveRate(r, v)} />
      </Row>
    );
  };
  const terms = page.terms;
  const setTerm = (what: string, patch: Partial<FormulaSave['terms']>) => save(what, (s) => ({ ...s, terms: { ...s.terms, ...patch } }));
  const ownSpecial = SPECIAL.filter((k) => rowOf(k).value !== undefined).length;
  const product = sampleProduct(rows, mt.id);

  return (
    <section className="adm-page adm-fx">
      <header className="adm-fx-top">
        <h1 className="adm-h1">{T.admin.pages.formulas}</h1>
        <p className="adm-note">{F.note}</p>
        {/* a shop with more than one kind sees one kind's values at a time: what the others go by only got in the way */}
        {types.length > 1 && <KindPicker types={types} value={mt.id} label={F.pickType} onPick={(t) => (setType(t), setScenario('normal'))} />}
      </header>

      <div className="adm-fx-values">
        <Section title={kind === 'tile' ? F.tiles : mt.name} note={kind === 'tile' ? F.tilesNote : F.finishNote} link={{ href: '#/products', label: F.toProducts }}>
          {[mt].map((t) => {
            const id = t.id;
            const own = page.overrides[id]?.sparePercent;
            const v = own ?? t.formula.sparePercent;
            const title = F.spare;
            const setIt = (x: number | undefined) => save(x === undefined ? title : `${title} ${x}%`, (s) => ({ ...s, overrides: { ...s.overrides, [id]: setSpare(s.overrides[id], x) } }));
            return (
              <Row key={id} id="spare" art={<Art name="spare" />} title={title} when={F.spareWhenOf[kind] ?? F.spareWhen}>
                <ValueEdit
                  look="rate"
                  start={String(v)}
                  change={(text, opened) => rateChange(text, opened, own !== undefined, 30)}
                  onSave={(x) => setIt(x ?? undefined)}
                  label={F.edit(title)}
                  spoken={`${v}%`}
                  shown={
                    <>
                      <b>{fmt(v, v % 1 ? 1 : 0)}</b>
                      <small>%</small>
                    </>
                  }
                  sub={own !== undefined ? F.own(`${t.formula.sparePercent}%`) : undefined}
                  unit="%"
                  bad={F.bad.percent(30)}
                  help={`${F.standard} ${t.formula.sparePercent}%`}
                  reset={own !== undefined ? { label: F.reset, run: () => setIt(undefined) } : undefined}
                />
              </Row>
            );
          })}
        </Section>

        <Section title={kind === 'tile' ? F.supplies : F.suppliesWall} note={onFloor ? F.suppliesNote : sells.tiles.length + sells.walls.length ? F.suppliesNoteOf(mt.name) : F.suppliesNone(mt.name)}>
          {sells.tiles.map((k) => {
            const a = accessoryOf(page.supplies, k);
            // a kind the shop does not sell is left out of the quote; a price puts it in
            const sold = page.supplies.accessories.some((x) => x.kind === k);
            const setA = (what: string, patch: Parameters<typeof setAccessory>[2]) => save(what, (s) => ({ ...s, supplies: setAccessory(s.supplies, k, patch) }));
            const unit = `/${T.units[a.unit]}`;
            const m = Number(((a.lengthMm ?? 2400) / 1000).toFixed(2));
            const kg = a.bagKg ?? 20;
            const set = k === 'adhesive' ? `${fmt(kg, 0)} ${T.units.kg}` : `${m} ${T.units.m}`;
            const clash = sold ? sizeClash(a) : null;
            return (
              <Row
                key={k}
                id={k}
                art={<Art name={k} />}
                title={F.kinds[k]}
                detail={
                  // a kind not sold has no name or size to edit yet: those made a ฿0 line (UX review 2026-12-14)
                  sold ? (
                    <>
                      <span className="adm-fx-item">
                        <ValueEdit look="quiet" text start={a.name} change={nameChange} onSave={(name) => setA(F.kinds[k], { name })} label={F.edit(`${F.itemName} ${F.kinds[k]}`)} shown={a.name} bad={F.bad.name} />
                        {k === 'adhesive' && (
                          <ValueEdit look="quiet" start={String(kg)} change={sizeChange} onSave={(bagKg) => setA(F.kinds[k], { bagKg })} label={F.edit(`${F.bagKg} ${F.kinds[k]}`)} shown={F.bagOf(fmt(kg, 0))} spoken={F.bagOf(fmt(kg, 0))} unit={T.units.kg} bad={F.bad.kg} />
                        )}
                        {(k === 'skirting' || k === 'transition') && (
                          <ValueEdit look="quiet" start={String(m)} change={lengthChange} onSave={(lengthMm) => setA(F.kinds[k], { lengthMm })} label={F.edit(`${F.length} ${F.kinds[k]}`)} shown={F.lengthOf(String(m))} spoken={F.lengthOf(String(m))} unit={T.units.m} bad={F.bad.length} />
                        )}
                      </span>
                      {clash && <small className="adm-fx-warn">{F.clash(clash, set)}</small>}
                    </>
                  ) : (
                    <small className="adm-fx-when">{F.notSoldHint}</small>
                  )
                }
                when={sold ? (!onFloor && F.supplyWhenWall[k]) || F.supplyWhen[k] : undefined}
              >
                <ValueEdit
                  look="rate"
                  start={sold ? String(a.priceThb) : ''}
                  change={supplyPriceChange}
                  onSave={(priceThb) =>
                    priceThb === null
                      ? save(F.kinds[k], (s) => ({ ...s, supplies: removeAccessory(s.supplies, k) }))
                      : setA(`${F.priceOf(F.kinds[k])} ${priceText(priceThb)}`, { priceThb })
                  }
                  label={F.edit(F.priceOf(F.kinds[k]))}
                  spoken={sold ? `${priceText(a.priceThb)}${unit}` : F.notSold}
                  shown={sold ? <Money v={a.priceThb} unit={unit} /> : <b className="adm-fx-none">{F.notSold}</b>}
                  prefix="฿"
                  unit={unit}
                  bad={F.bad.supplyPrice}
                  help={sold ? F.stopSelling : undefined}
                />
              </Row>
            );
          })}
          {sells.walls.map((k) => {
            const a = wallSupplyOf(page.supplies, k);
            const sold = !!page.supplies.walls?.some((x) => x.kind === k);
            const setA = (what: string, patch: Parameters<typeof setWallSupply>[2]) => save(what, (s) => ({ ...s, supplies: setWallSupply(s.supplies, k, patch) }));
            const word = T.units[a.unit], unit = `/${word}`;
            const goes = (k === 'corner' ? F.coversM : F.coversM2)(fmt(a.covers, a.covers % 1 ? 1 : 0), word);
            return (
              <Row
                key={k}
                id={k}
                art={<Art name={SUPPLY_ART[k]} />}
                title={F.kinds[k]}
                detail={
                  sold ? (<>
                    <span className="adm-fx-item">
                      <ValueEdit look="quiet" text start={a.name} change={nameChange} onSave={(name) => setA(F.kinds[k], { name })} label={F.edit(`${F.itemName} ${F.kinds[k]}`)} shown={a.name} bad={F.bad.name} />
                      <ValueEdit look="quiet" start={String(a.covers)} change={coverChange} onSave={(covers) => setA(F.kinds[k], { covers })} label={F.edit(`${F.covers} ${F.kinds[k]}`)} shown={goes} spoken={goes} unit={k === 'corner' ? T.units.m : T.units.m2} bad={F.bad.covers} />
                    </span>
                    {coverClash(a) && <small className="adm-fx-warn">{F.clash(coverClash(a)!, `${fmt(a.covers, a.covers % 1 ? 1 : 0)} ${T.units.m}`)}</small>}
                  </>) : (
                    <small className="adm-fx-when">{F.notSoldHint}</small>
                  )
                }
                when={sold ? F.supplyWhen[k] : undefined}
              >
                <ValueEdit
                  look="rate"
                  start={sold ? String(a.priceThb) : ''}
                  change={supplyPriceChange}
                  onSave={(priceThb) => (priceThb === null ? save(F.kinds[k], (s) => ({ ...s, supplies: removeWallSupply(s.supplies, k) })) : setA(`${F.priceOf(F.kinds[k])} ${priceText(priceThb)}`, { priceThb }))}
                  label={F.edit(F.priceOf(F.kinds[k]))}
                  spoken={sold ? `${priceText(a.priceThb)}${unit}` : F.notSold}
                  shown={sold ? <Money v={a.priceThb} unit={unit} /> : <b className="adm-fx-none">{F.notSold}</b>}
                  prefix="฿"
                  unit={unit}
                  bad={F.bad.supplyPrice}
                  help={sold ? F.stopSelling : undefined}
                />
              </Row>
            );
          })}
          {sells.groutColors && <GroutColors
            list={page.supplies.groutColors}
            onSave={(groutColors, loud = true) => save(F.groutColors, (s) => ({ ...s, supplies: { ...s.supplies, groutColors } }), loud)}
            onRemoved={(color, at, list) =>
              // taking a colour off can be undone from the toast
              setToast({
                n: Date.now(),
                text: F.removed(color.name),
                act: { label: F.undo, run: () => void save(F.groutColors, (s) => ({ ...s, supplies: { ...s.supplies, groutColors: [...list.slice(0, at), color, ...list.slice(at)] } }), true) },
              })
            }
          />}
          <Row
            id="delivery"
            art={<Art name="delivery" />}
            title={F.delivery}
            when={F.deliveryWhen}
            detail={
              // free delivery means something only while delivery is charged
              terms.deliveryThb > 0 && (
                <span className="adm-fx-item">
                  <ValueEdit
                    look="quiet"
                    start={terms.freeDeliveryFromThb ? String(terms.freeDeliveryFromThb) : ''}
                    change={moneyChange}
                    onSave={(freeDeliveryFromThb) => setTerm(F.freeFrom, { freeDeliveryFromThb })}
                    label={F.edit(F.freeFrom)}
                    shown={terms.freeDeliveryFromThb ? F.freeFromLine(priceText(terms.freeDeliveryFromThb)) : F.freeFromNone}
                    spoken={terms.freeDeliveryFromThb ? priceText(terms.freeDeliveryFromThb) : F.none}
                    prefix="฿"
                    bad={F.bad.money}
                    help={`${F.freeFrom} · ${F.freeFromWhen} (0 = ${F.none})`}
                  />
                </span>
              )
            }
          >
            <ValueEdit
              look="rate"
              start={terms.deliveryThb ? String(terms.deliveryThb) : ''}
              change={moneyChange}
              onSave={(deliveryThb) => setTerm(F.delivery, { deliveryThb })}
              label={F.edit(F.delivery)}
              spoken={terms.deliveryThb ? `${priceText(terms.deliveryThb)}${F.perTrip}` : F.noCharge}
              shown={terms.deliveryThb ? <Money v={terms.deliveryThb} unit={F.perTrip} /> : <b className="adm-fx-none">{F.noCharge}</b>}
              prefix="฿"
              unit={F.perTrip}
              bad={F.bad.money}
            />
          </Row>
        </Section>

        <Section title={F.labor} note={F.laborNote}>
          {workRowsFor(mt, page.overrides[mt.id]).map((r) => (
            <Row key={r.key} id={r.key} art={<Art name={WORK_ART[r.key]} />} title={r.label} when={r.key === 'paint' ? F.paintWhen(mt.formula.coats ?? COATS.paint) : F.workWhen[r.key]}>
              <Rate
                r={r}
                onSave={(v) => save(v === null ? r.label : `${r.label} ${fmt(v, v % 1 ? 2 : 0)}`, (s) => ({ ...s, overrides: { ...s.overrides, [mt.id]: setWork(s.overrides[mt.id], r.key, v ?? undefined, today()) } }))}
              />
            </Row>
          ))}
          {kind === 'tile' && <LayGrid rowOf={rowOf} onSave={saveRate} smallCm={mt.formula.sizes.smallMaxMm / 10} />}
          {kind === 'tile' && ALWAYS.map(rateRow)}
          {kind === 'tile' && <div className={special ? 'adm-fx-special open' : 'adm-fx-special'}>
            <button type="button" className="adm-fx-special-head" aria-expanded={special} aria-controls="fx-special" onClick={() => setSpecial(!special)}>
              <ChevronDown size={18} aria-hidden="true" className="adm-fx-caret" />
              <span className="adm-fx-what">
                <b>{F.special}</b>
                <small className="adm-fx-when">{F.specialSum(SPECIAL.length, ownSpecial)}</small>
              </span>
              <span className="adm-fx-special-arts" aria-hidden="true">
                {[...new Set(SPECIAL.map((k) => ART[k]))].map((a) => (
                  <Art key={a} name={a} small />
                ))}
              </span>
            </button>
            {special && (
              <div id="fx-special" className="adm-fx-special-body">
                <p className="adm-fx-when">{F.specialWhen}</p>
                {SPECIAL.map(rateRow)}
              </div>
            )}
          </div>}
          <Row id="minimum" art={<Art name="minimum" />} title={F.minimum} when={F.minimumWhen}>
            <ValueEdit
              look="rate"
              start={terms.minimumLaborThb ? String(terms.minimumLaborThb) : ''}
              change={moneyChange}
              onSave={(minimumLaborThb) => setTerm(F.minimum, { minimumLaborThb })}
              label={F.edit(F.minimum)}
              spoken={terms.minimumLaborThb ? priceText(terms.minimumLaborThb) : F.none}
              shown={terms.minimumLaborThb ? <Money v={terms.minimumLaborThb} /> : <b className="adm-fx-none">{F.none}</b>}
              prefix="฿"
              bad={F.bad.money}
            />
          </Row>
        </Section>

        <Section title={F.vatTitle}>
          <div className="adm-fx-vat" id="fx-vat">
            <div className="adm-seg adm-seg-text" role="radiogroup" aria-label={F.vatTitle}>
              {([true, false] as const).map((inc) => (
                <button key={String(inc)} type="button" role="radio" aria-checked={page.vatIncluded === inc} onClick={() => page.vatIncluded !== inc && void save(F.vatTitle, (s) => ({ ...s, vatIncluded: inc }), true)}>
                  {inc ? F.vatOptions.inc : F.vatOptions.exc}
                </button>
              ))}
            </div>
            <p className="adm-fx-when">{F.vatShows(T.vat(page.vatIncluded), page.vatIncluded)}</p>
          </div>
        </Section>
      </div>

      {/* another kind is another quote, not this one changed */}
      <SampleQuote key={mt.id} page={page} mt={mt} product={product} scenario={scenario} onScenario={setScenario} onJump={jump} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}

const Money = (props: { v: number; unit?: string }) => (
  <>
    <b>{priceText(props.v)}</b>
    {props.unit && <small>{props.unit}</small>}
  </>
);

/** A labour rate: the shop's own (it says so under the number) or the standard one, whose source shows while editing. */
function Rate(props: { r: RateRow<string>; onSave: (v: number | null) => Promise<boolean> }) {
  const { r } = props;
  const own = r.value !== undefined;
  const v = r.value ?? r.base.thb;
  const pct = r.unit === 'percent';
  const unit = F.perUnit[r.unit];
  const base = `${fmt(r.base.thb, 0)}${pct ? '%' : ''}`;
  return (
    <ValueEdit
      look="rate"
      start={String(v)}
      change={(text, opened) => rateChange(text, opened, own, pct ? 100 : undefined)}
      onSave={props.onSave}
      label={F.edit(r.label)}
      spoken={`${fmt(v, 0)} ${unit}`}
      shown={
        <>
          <b>{fmt(v, v % 1 ? 2 : 0)}</b>
          <small>{unit}</small>
        </>
      }
      sub={own ? F.own(base) : undefined}
      unit={unit}
      bad={pct ? F.bad.percent(100) : F.bad.rate}
      help={F.from(`${base} ${pct ? '' : unit}`.trim(), sourceText(r.base.source))}
      reset={own ? { label: F.reset, run: () => props.onSave(null) } : undefined}
    />
  );
}

/** The four laying rates as the 2 × 2 they are (Activebench): what the tile is, by how long it is. On a phone, rows. */
export function LayGrid(props: { rowOf: (k: LaborKey) => RateRow; onSave: (r: RateRow, v: number | null) => Promise<boolean>; smallCm: number }) {
  return (
    <div className="adm-fx-lay" role="group" aria-label={F.layTitle}>
      <div className="adm-fx-lay-head">
        <Art name="tileBig" />
        <div className="adm-fx-what">
          <b>{F.layTitle}</b>
          <small className="adm-fx-when">{F.layWhen}</small>
        </div>
        {(['small', 'big'] as const).map((size) => (
          <span key={size} className="adm-fx-lay-colhead" aria-hidden="true">
            <Art name={size === 'small' ? 'tileSmall' : 'tileBig'} small />
            {F.layCols[size](props.smallCm)}
          </span>
        ))}
      </div>
      {LAY_GRID.map((g) => (
        <div key={g.row} className="adm-fx-lay-row">
          <b>{F.layRows[g.row]}</b>
          {(['small', 'big'] as const).map((size) => (
            <div key={size} className="adm-fx-lay-cell" id={`fx-${g[size]}`}>
              <span className="adm-fx-lay-col">
                <Art name={size === 'small' ? 'tileSmall' : 'tileBig'} small />
                {F.layCols[size](props.smallCm)}
              </span>
              <Rate r={props.rowOf(g[size])} onSave={(v) => props.onSave(props.rowOf(g[size]), v)} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * One room's quote, priced by this page's values through the customer's engine. A kind of job adds the lines it
 * would (a bathroom: waterproofing, no skirting). A line changed by the last edit, or added by a kind, flashes.
 * Tap a line: its value. On a phone it folds to its total.
 */
function SampleQuote(props: { page: FormulaPage; mt: MaterialType; product: Product | null; scenario: Scenario; onScenario: (s: Scenario) => void; onJump: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const { page, mt } = props;
  const product = props.product ?? demoProducts.find((p) => p.materialType === mt.id) ?? STAND_IN;
  const onWall = mt.usedOn === 'wall', scenarios = scenariosFor(mt.id);
  const formula = resolveFormula(mt.formula, page.overrides[mt.id], '');
  const q = sampleQuote({ product, formula, supplies: page.supplies, terms: page.terms, vatIncluded: page.vatIncluded, scenario: props.scenario });
  const layKey = layKeyOf(product.tile, product.rectified, props.mt.formula.sizes.smallMaxMm);
  // amounts as they were, by block and line (skirting is a supply and a labour line): a line whose amount moved, or
  // that is new, flashes once; never on the first showing
  const was = useRef<Map<string, number> | null>(null);
  const now = new Map<string, number>();
  const moved = (id: string, cost: number) => (now.set(id, cost), was.current !== null && was.current.get(id) !== cost);
  useEffect(() => {
    was.current = now;
  });
  const qty = (n: number, unit: string, rate: number) => `${fmt(n, n % 1 ? 1 : 0)} ${unit} × ${priceText(rate)}`;
  type Line = { key: string; to: string; name: string; small?: string; cost: number };
  const blocks: { title: string; total: number; lines: Line[] }[] = [
    {
      title: formKindOf(product) === 'tile' ? T.blocks.materials : mt.name,
      total: q.totals.materials,
      lines: q.materials.map((l) => ({ key: 'tiles', to: 'spare', name: `${product.name} ${sizeText(product)}`, small: F.sample.boxes(l.qty, T.units[l.unit], priceText(l.priceThb), formula.sparePercent), cost: l.costThb })),
    },
    {
      title: T.blocks.supplies,
      total: q.totals.supplies,
      lines: q.supplies.map((l) => ({
        key: l.id,
        to: l.id,
        name: l.id === 'delivery' ? T.delivery : (page.supplies.walls?.find((w) => w.kind === l.id)?.name ?? accessoryOf(page.supplies, l.id as AccessoryKind).name),
        small: l.id !== 'delivery' ? qty(l.qty, T.units[l.unit], l.priceThb) : q.freeDelivery ? F.sample.free(priceText(page.terms.freeDeliveryFromThb)) : undefined,
        cost: l.costThb,
      })),
    },
    {
      title: T.blocks.labor,
      total: q.totals.labor,
      lines: q.labor.map((l) => ({
        key: l.id,
        to: l.id === 'lay' ? layKey : l.id === 'paper' ? (l.qty <= 5 ? 'paperFew' : l.qty <= 10 ? 'paperSome' : 'paperMany') : l.id,
        name: T.labor[l.id] ?? l.id,
        small: l.id === 'minimum' ? undefined : l.id === 'paper' && l.qty <= 10 ? `${l.qty} ${T.units.roll}` : qty(l.qty, T.units[l.unit], l.rateThb),
        cost: l.costThb,
      })),
    },
  ];
  const totalMoved = moved('total', q.totals.all);
  // how much the last change moved the total, held a moment beside it (the total pinned where the eye is)
  const [delta, setDelta] = useState<{ n: number; v: number } | null>(null);
  const lastTotal = useRef<number | null>(null);
  useEffect(() => {
    if (lastTotal.current !== null && lastTotal.current !== q.totals.all) setDelta({ n: Date.now(), v: q.totals.all - lastTotal.current });
    lastTotal.current = q.totals.all;
  }, [q.totals.all]);
  return (
    <aside className={open ? 'adm-fx-sample open' : 'adm-fx-sample'} aria-label={F.sample.title}>
      <div className="adm-fx-sample-head">
        <div>
          <h2>{F.sample.title}</h2>
          <small>{onWall ? F.sample.wall(fmt(q.areaM2, 1)) : F.sample.room(fmt(q.areaM2, 0))}</small>
        </div>
        <div className="adm-fx-sample-sum" aria-live="polite">
          <b key={totalMoved ? q.totals.all : 'total'} className={totalMoved ? 'changed' : undefined}>
            {priceText(q.totals.all)}
          </b>
          {delta && (
            <small key={delta.n} className={delta.v > 0 ? 'adm-fx-delta up' : 'adm-fx-delta'} onAnimationEnd={(e) => e.animationName === 'adm-note-out' && setDelta(null)}>
              {delta.v > 0 ? '+' : '−'}
              {priceText(Math.abs(delta.v))}
            </small>
          )}
        </div>
        <button type="button" className="adm-fx-sample-toggle" aria-expanded={open} aria-controls="fx-sample-body" onClick={() => setOpen(!open)}>
          {open ? F.sample.hide : F.sample.show}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="adm-fx-sample-body" id="fx-sample-body">
        {!props.product && <p className="adm-fx-when">{F.sample.noTile}</p>}
        {scenarios.length > 1 && <>
        <p className="adm-fx-kinds-label" id="fx-kinds">
          {F.sample.kind}
        </p>
        <div className="adm-fx-kinds" role="radiogroup" aria-labelledby="fx-kinds">
          {scenarios.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={props.scenario === s} onClick={() => props.onScenario(s)}>
              <Art name={SCENARIO_ART[s]} small />
              {F.sample.kinds[s]}
            </button>
          ))}
        </div>
        </>}
        {blocks.map((b) => (
          <section key={b.title} className="adm-fx-block">
            <header>
              <span>{b.title}</span>
              <span>{priceText(b.total)}</span>
            </header>
            <ul>
              {b.lines.map((l) => (
                <li key={`${l.key}-${l.cost}`} className={moved(`${b.title}:${l.key}`, l.cost) ? 'changed' : undefined}>
                  <button type="button" onClick={() => (setOpen(false), props.onJump(l.to))} aria-label={`${F.sample.goTo(l.name)} ${priceText(l.cost)}`}>
                    <span>
                      {l.name}
                      {l.small && <small>{l.small}</small>}
                    </span>
                    <b>{priceText(l.cost)}</b>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <div className="adm-fx-sample-total">
          <span>{F.sample.total}</span>
          <b key={totalMoved ? q.totals.all : 'total'} className={totalMoved ? 'changed' : undefined}>
            {priceText(q.totals.all)}
          </b>
        </div>
        <small className="adm-fx-when">{T.vat(page.vatIncluded)}</small>
        <p className="adm-fx-sample-note">{F.sample.note}</p>
      </div>
    </aside>
  );
}

// common grout colours to start from (a new colour began grey and was saved under any name, UX review 2026-12-14)
const GROUT_PRESETS: { name: string; hex: string }[] = [
  { name: 'ขาว', hex: '#eceae4' },
  { name: 'ครีม', hex: '#e4dac4' },
  { name: 'เบจ', hex: '#cdbda2' },
  { name: 'เทาอ่อน', hex: '#b9b8b2' },
  { name: 'เทา', hex: '#8a8984' },
  { name: 'เทาเข้ม', hex: '#4a4a48' },
  { name: 'น้ำตาล', hex: '#6e5440' },
  { name: 'ดำ', hex: '#2b2b2a' },
];

/**
 * The grout colours a customer picks from, as a colour card's chips. Tapping one opens it below the chips: a common
 * colour or one picked, its name. As everywhere on the page, leaving it (another chip, closing it) saves what changed;
 * a blank or taken name keeps it open and says why. Taking a colour off can be undone from the toast; one always stays.
 */
function GroutColors(props: { list: GroutColor[]; onSave: (list: GroutColor[], loud?: boolean) => Promise<boolean>; onRemoved: (c: GroutColor, at: number, list: GroutColor[]) => void }) {
  const [open, setOpen] = useState<{ at: number; color: GroutColor } | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const add = useRef<HTMLButtonElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const isNew = open !== null && open.at === props.list.length;
  const focusChip = (at: number | null) => setTimeout(() => (at !== null && at < props.list.length ? chips.current[at] : add.current)?.focus(), 0);
  /** Saves what changed in the open colour; false = it stays open (a bad name, or the save failed). */
  const keep = async (): Promise<boolean> => {
    if (!open) return true;
    const n = name.current?.value.trim() ?? '';
    const was = props.list[open.at];
    if (!isNew && was && was.name === n && was.hex === open.color.hex) return true;
    if (isNew && !n && open.color.hex === '#b9b8b2') return true;
    if (!n) return setBad(F.bad.name), name.current?.focus(), false;
    if (props.list.some((c, i) => i !== open.at && c.name === n)) return setBad(F.dupColor), name.current?.focus(), false;
    const color = { ...open.color, name: n.slice(0, 30) };
    return props.onSave(isNew ? [...props.list, color] : props.list.map((c, i) => (i === open.at ? color : c)));
  };
  const openAt = async (at: number, color: GroutColor) => {
    if (!(await keep())) return;
    setBad(null);
    setOpen({ at, color });
  };
  const close = async (focusBack: boolean) => {
    const at = open && !isNew ? open.at : null;
    if (!(await keep())) return;
    setOpen(null);
    setBad(null);
    if (focusBack) focusChip(at);
  };
  const remove = async () => {
    if (!open || props.list.length <= 1) return;
    const at = open.at;
    const list = props.list.filter((_, i) => i !== at);
    if (!(await props.onSave(list, false))) return;
    props.onRemoved(props.list[at], at, list);
    setOpen(null);
    setBad(null);
    focusChip(Math.max(0, at - 1));
  };
  const pick = (c: { name: string; hex: string }) => {
    setOpen(open && { ...open, color: { ...open.color, hex: c.hex } });
    // a new colour takes the common colour's name too, if none was typed
    if (name.current && !name.current.value.trim()) name.current.value = c.name;
    setBad(null);
  };
  return (
    <div className="adm-fx-row adm-fx-colors" id="fx-colors">
      <Art name="colors" />
      <div className="adm-fx-what">
        <b>{F.groutColors}</b>
        <small className="adm-fx-when">{F.groutWhen}</small>
        <ul className="adm-fx-chips">
          {props.list.map((c, i) => (
            <li key={c.id}>
              <button
                ref={(el) => {
                  chips.current[i] = el;
                }}
                type="button"
                className="adm-fx-chip"
                aria-expanded={open?.at === i}
                aria-label={F.editColor(c.name)}
                onClick={() => void (open?.at === i ? close(true) : openAt(i, c))}
              >
                <i style={{ background: c.hex }} aria-hidden="true" />
                {c.name}
              </button>
            </li>
          ))}
          <li>
            <button
              ref={add}
              type="button"
              className="adm-fx-chip add"
              aria-expanded={isNew}
              onClick={() => void (isNew ? close(true) : openAt(props.list.length, { id: `c${Date.now().toString(36)}`, name: '', hex: '#b9b8b2' }))}
            >
              <Plus size={14} aria-hidden="true" />
              {F.addColor}
            </button>
          </li>
        </ul>
        {open && (
          <div className="adm-fx-color" role="group" aria-label={isNew ? F.addColor : F.editColor(open.color.name)} onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), setOpen(null), setBad(null), focusChip(isNew ? null : open.at))}>
            <div className="adm-fx-presets" role="group" aria-label={F.presets}>
              {GROUT_PRESETS.map((c) => (
                <button key={c.hex} type="button" aria-label={c.name} title={c.name} aria-pressed={open.color.hex === c.hex} style={{ background: c.hex }} onClick={() => pick(c)} />
              ))}
              <label className="adm-fx-swatch" style={{ background: open.color.hex }} title={F.pickColor}>
                <input type="color" aria-label={F.pickColor} value={open.color.hex} onChange={(e) => pick({ name: '', hex: e.target.value })} />
                <span className="adm-fx-swatch-pick" aria-hidden="true">
                  <Pipette size={12} />
                </span>
              </label>
            </div>
            <label className={bad ? 'adm-fx-name bad' : 'adm-fx-name'}>
              <span>{F.colorName}</span>
              <input
                ref={name}
                defaultValue={open.color.name}
                key={open.color.id}
                autoFocus
                aria-invalid={!!bad}
                onFocus={(e) => e.target.select()}
                onChange={() => bad && setBad(null)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void close(true))}
              />
              {bad && <small role="alert">{bad}</small>}
            </label>
            <div className="adm-fx-color-acts">
              <button type="button" className="adm-btn adm-primary" onClick={() => void close(true)}>
                {T.admin.save}
              </button>
              <button type="button" className="adm-btn" onClick={() => (setOpen(null), setBad(null), focusChip(isNew ? null : open.at))}>
                {P.cancelEdit}
              </button>
              {!isNew &&
                (props.list.length > 1 ? (
                  <button type="button" className="adm-link adm-fx-remove" onClick={() => void remove()}>
                    {F.removeColor}
                  </button>
                ) : (
                  <small className="adm-fx-when">{F.lastColor}</small>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
