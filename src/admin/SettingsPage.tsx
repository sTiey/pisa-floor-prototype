import { useEffect, useRef, useState } from 'react';
import type { FormulaPage, SettingsPage as Page } from '../catalog/backoffice';
import { demoCatalog } from '../catalog/demo';
import type { MaterialType } from '../catalog/formula';
import { defaultsOf, editableOf, LIMITS, PLATFORM_DEFAULTS, SOURCE_MAX, type EditableFormula, type SettingsSave } from '../catalog/settings';
import type { MaterialTypeId } from '../catalog/types';
import { wallKindOf } from '../catalog/wallKinds';
import type { LaborKey, LaborRate } from '../engine/labor';
import { PAPER_TIERS, paperLabor, type WallRate } from '../engine/wallWork';
import { fmt, T } from '../text';
import * as api from './api';
import { explain } from './explain';
import { Art, type ArtName } from './FormulaArt';
import { SampleQuote } from './FormulasPage';
import { labelOf, laborKeysOf, LAY_GRID, whenOf, workLabelOf, workWhenOf, type Change } from './formulaForm';
import { priceText } from './PriceEdit';
import { KindPicker } from './ProductFields';
import { jumpTo, Row, Section } from './Rows';
import { nearestSample, type Scenario } from './sampleQuote';
import { historyValue, isDefault, labelOfField, rowsOf, sampleRolls, settingChange, valueAt, withValue, type SettingRow } from './settingsForm';
import { Toast, type ToastMsg } from './Toast';
import { ValueEdit } from './ValueEdit';

const S = T.admin.settings;
const F = T.admin.formulas;
const P = T.admin.products;

const ROW_ART: Record<string, ArtName> = {
  sparePercent: 'spare',
  groutFactor: 'grout',
  'sizes.smallMaxMm': 'tileSmall',
  'sizes.largeShortMinMm': 'large',
  'sizes.largeLongOverMm': 'large',
  'sizes.upturnMm': 'waterproof',
};
const artOf = (type: MaterialTypeId, id: string): ArtName =>
  id.startsWith('adhesive') ? 'adhesive' : id.startsWith('paperTiers') ? 'paper' : id === 'coats' ? (type === 'wall-plaster' ? 'plaster' : 'paint') : (ROW_ART[id] ?? 'spare');
const LABOR_ART: Record<LaborKey, ArtName> = {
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
// a jump from a sample line lands on the row that made it
const JUMP_ID: Record<string, string> = { sparePercent: 'spare', 'adhesive.0.kg': 'adhesive', groutFactor: 'grout' };

const saveOf = (p: Page): SettingsSave => ({ types: Object.fromEntries(p.types.map((t) => [t.id, editableOf(t.formula)])), platform: p.platform });
const num = (v: number) => fmt(v, v % 1 ? 2 : 0);
const sourceChange = (text: string, opened: string): Change<string> => {
  const t = text.trim();
  if (t === opened.trim()) return { kind: 'none' };
  return t && t.length <= SOURCE_MAX ? { kind: 'save', value: t } : { kind: 'bad' };
};
// a source as read: its name and range, without the web address in brackets
const sourceText = (s: string) => (s === 'none' ? T.noSource : s.replace(/\s*\([^)]*\)/g, ''));

/**
 * SP's design settings (spec 2026-12-14-design-settings-design.md): the numbers every shop's quote is worked out with,
 * set here without touching the code. Laid out as the shop's prices and formulas page: values down the left, each with
 * a drawing; on the right a sample quote priced through the same engine. Every value saves when set, for every shop at
 * once; the toast can take it back, and a value set away from what the system came with can go back to it.
 */
export function SettingsPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [failed, setFailed] = useState('');
  const [type, setType] = useState<MaterialTypeId>('ceramic');
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const load = () => {
    setFailed('');
    void api.settings().then(setPage, (e) => setFailed(explain(e)));
  };
  useEffect(load, []);

  if (!page) {
    return (
      <section className="adm-page">
        <h1 className="adm-h1">{S.title}</h1>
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

  /** One change, made to what the server holds now and saved; the toast can put back what was there. */
  const save = (what: string, edit: (s: SettingsSave) => SettingsSave): Promise<boolean> => {
    const run = queue.current.then(async () => {
      try {
        const before = saveOf(await api.settings());
        setPage(await api.saveSettings(edit(before)));
        setToast({ n: Date.now(), text: `${S.changed} · ${what}`, act: { label: S.undo, run: () => void undo(before) } });
        return true;
      } catch (e) {
        setToast({ n: Date.now(), text: P.saveFailed(what, explain(e)), bad: true });
        return false;
      }
    });
    queue.current = run;
    return run;
  };
  const undo = (before: SettingsSave) =>
    (queue.current = queue.current.then(async () => {
      try {
        setPage(await api.saveSettings(before));
        setToast({ n: Date.now(), text: F.kept });
      } catch (e) {
        setToast({ n: Date.now(), text: explain(e), bad: true });
      }
    }));

  const mt = page.types.find((t) => t.id === type) ?? page.types[0];
  const f = editableOf(mt.formula);
  const base = defaultsOf(mt.id);
  const setType_ = (s: SettingsSave, next: EditableFormula): SettingsSave => ({ ...s, types: { ...s.types, [mt.id]: next } });
  const overridden = (key: string) => page.overridden[mt.id]?.[key] ?? 0;
  const tile = wallKindOf({ materialType: mt.id }) === 'tile';

  /** A number of the set, typed in its shown unit. */
  const numberRow = (r: SettingRow) => {
    const v = valueAt(f, r.id) as number;
    const shown = v / r.scale;
    const atBase = isDefault(mt.id, r.id, f);
    const baseShown = (valueAt(base, r.id) as number) / r.scale;
    const setIt = (x: number) => save(`${r.label} ${num(x / r.scale)} ${r.unit}`, (s) => setType_(s, withValue(s.types[mt.id]!, r.id, x)));
    const own = r.id === 'sparePercent' ? overridden('sparePercent') : 0;
    return (
      <Row
        key={r.id}
        id={JUMP_ID[r.id] ?? r.id.replace(/\./g, '-')}
        art={<Art name={artOf(mt.id, r.id)} />}
        title={r.label}
        when={r.id === 'sparePercent' ? S.spareNote : undefined}
        detail={own ? <small className="adm-fx-when">{S.overridden(own)}</small> : undefined}
      >
        <ValueEdit
          look="rate"
          start={String(shown)}
          change={(text, opened) => settingChange(r, text, opened)}
          onSave={setIt}
          label={F.edit(r.label)}
          spoken={`${num(shown)} ${r.unit}`}
          shown={
            <>
              <b>{num(shown)}</b>
              <small>{r.unit}</small>
            </>
          }
          sub={atBase ? undefined : S.systemValue(num(baseShown))}
          unit={r.unit}
          bad={S.range(num(r.limit.min / r.scale), num(r.limit.max / r.scale), r.unit)}
          reset={atBase ? undefined : { label: `${S.resetSystem} ${num(baseShown)}`, run: () => setIt(valueAt(base, r.id) as number) }}
        />
      </Row>
    );
  };

  /** A labour or fitting rate: its number, and the source the quote prints beside it. */
  const rateRow = (path: string, label: string, art: ArtName, when: string, r: LaborRate, was: LaborRate | undefined, own: number) => {
    const pct = r.unit === 'percent';
    const limit = pct ? LIMITS.laborPercent : path.startsWith('work') ? (r.unit === 'm2' ? LIMITS.work : LIMITS.paper) : LIMITS.labor;
    const unit = F.perUnit[r.unit];
    const atBase = was !== undefined && was.thb === r.thb;
    const setThb = (x: number) => save(`${label} ${num(x)}`, (s) => setType_(s, withValue(s.types[mt.id]!, `${path}.thb`, x)));
    return (
      <Row
        key={path}
        id={path.split('.')[1]}
        art={<Art name={art} />}
        title={label}
        when={when}
        detail={
          <span className="adm-set-source">
            <ValueEdit
              look="quiet"
              text
              start={r.source}
              change={sourceChange}
              onSave={(source) => save(`${label} · ${S.source}`, (s) => setType_(s, withValue(s.types[mt.id]!, `${path}.source`, source)))}
              label={F.edit(`${S.source} ${label}`)}
              shown={<span className="adm-set-src">{`${S.source}: ${sourceText(r.source)}`}</span>}
              bad={S.why['a source is 1 to 200 letters']}
              maxLength={SOURCE_MAX}
            />
            {own > 0 && <small className="adm-fx-when">{S.overridden(own)}</small>}
          </span>
        }
      >
        <ValueEdit
          look="rate"
          start={String(r.thb)}
          change={(text, opened) => settingChange({ limit, scale: 1 }, text, opened)}
          onSave={setThb}
          label={F.edit(label)}
          spoken={`${num(r.thb)} ${unit}`}
          shown={
            <>
              <b>{num(r.thb)}</b>
              <small>{unit}</small>
            </>
          }
          sub={atBase || !was ? undefined : S.systemValue(num(was.thb))}
          bad={S.range(num(limit.min), num(limit.max), unit)}
          reset={atBase || !was ? undefined : { label: `${S.resetSystem} ${num(was.thb)}`, run: () => setThb(was.thb) }}
        />
      </Row>
    );
  };

  const laborKeys: LaborKey[] = tile ? [...LAY_GRID.flatMap((g) => [g.small, g.big]), ...laborKeysOf('always', mt.id), ...laborKeysOf('special', mt.id)] : [];
  const rows = rowsOf(mt.id, f);
  const days = page.platform.quoteValidDays;
  const daysRow: SettingRow = { id: 'quoteValidDays', label: S.rows.validDays, unit: S.units.days, limit: LIMITS.quoteValidDays, scale: 1 };
  const setDays = (x: number) => save(`${S.rows.validDays} ${x} ${S.units.days}`, (s) => ({ ...s, platform: { ...s.platform, quoteValidDays: x } }));

  // the sample: the sample shop's supplies and terms, no shop's own numbers on top
  const samplePage: FormulaPage = { types: page.types, overrides: {}, supplies: demoCatalog.supplies, terms: demoCatalog.shop.terms, vatIncluded: true };
  const sampleType: MaterialType = mt;

  return (
    <section className="adm-page adm-fx">
      <header className="adm-fx-top">
        <h1 className="adm-h1">{S.title}</h1>
        <p className="adm-note">
          <b>{S.effect}</b> · {S.selling(page.selling[mt.id] ?? 0)}
          <br />
          {S.sample}
        </p>
        <KindPicker value={mt.id} onPick={(t) => (setType(t), setScenario('normal'))} label={F.pickType} />
      </header>

      <div className="adm-fx-values">
        <Section title={S.material}>
          {rows.map(numberRow)}
          {mt.id === 'wall-roll' && f.work && (
            <p className="adm-fx-when adm-set-rolls">
              {sampleRolls(f.paperTiers ?? PAPER_TIERS).map((n) => `${n} ${S.units.rolls} ${priceText(paperLabor(n, f.work, f.paperTiers)!.costThb)}`).join(' · ')}
            </p>
          )}
        </Section>

        {tile && (
          <Section title={S.labor} note={F.laborNote}>
            {laborKeys.map((k) => rateRow(`labor.${k}`, labelOf(k, f.sizes.smallMaxMm), LABOR_ART[k], whenOf(k, mt.formula), f.labor[k], base.labor[k], overridden(`labor.${k}`)))}
          </Section>
        )}
        {f.work && (
          <Section title={S.work} note={F.laborNote}>
            {(Object.entries(f.work) as [WallRate, LaborRate][]).map(([k, r]) =>
              rateRow(`work.${k}`, workLabelOf(k, mt.formula), WORK_ART[k], workWhenOf(k, mt.formula), r, base.work?.[k], overridden(`work.${k}`)),
            )}
          </Section>
        )}

        <Section title={S.quote}>
          <Row id="validity" art={<Art name="validity" />} title={S.rows.validDays}>
            <ValueEdit
              look="rate"
              start={String(days)}
              change={(text, opened) => settingChange(daysRow, text, opened)}
              onSave={setDays}
              label={F.edit(S.rows.validDays)}
              spoken={`${days} ${S.units.days}`}
              shown={
                <>
                  <b>{days}</b>
                  <small>{S.units.days}</small>
                </>
              }
              sub={days === PLATFORM_DEFAULTS.quoteValidDays ? undefined : S.systemValue(String(PLATFORM_DEFAULTS.quoteValidDays))}
              unit={S.units.days}
              bad={S.range(String(LIMITS.quoteValidDays.min), String(LIMITS.quoteValidDays.max), S.units.days)}
              reset={days === PLATFORM_DEFAULTS.quoteValidDays ? undefined : { label: `${S.resetSystem} ${PLATFORM_DEFAULTS.quoteValidDays}`, run: () => setDays(PLATFORM_DEFAULTS.quoteValidDays) }}
            />
          </Row>
        </Section>

        <Section title={S.history}>
          {page.history.length === 0 ? (
            <p className="adm-fx-when">{S.historyNone}</p>
          ) : (
            <ol className="adm-set-history">
              {page.history.map((h, i) => (
                <li key={i}>
                  <b>{labelOfField(h.entityId, h.field)}</b>
                  <span>
                    {historyValue(h.entityId, h.field, h.before)} → {historyValue(h.entityId, h.field, h.after)}
                  </span>
                  <small>{S.historyLine(h.who, new Date(h.at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }))}</small>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      <SampleQuote key={mt.id} page={samplePage} mt={sampleType} product={nearestSample(demoCatalog.products, mt.id)} scenario={scenario} onScenario={setScenario} onJump={(id) => setTimeout(() => jumpTo(id), 0)} />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </section>
  );
}
