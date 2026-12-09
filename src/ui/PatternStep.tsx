import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { Brand, Product } from '../catalog/types';
import { effectiveRules } from '../catalog/rules';
import { patternWarnings } from '../engine/layout';
import type { PatternId, StartMode } from '../engine/types';
import { T } from '../text';
import { Seg, Stepper } from './controls';
import { PatternThumb } from './PatternThumb';

export type Dir = 'along' | 'across' | 'diagonal';

/** Room-relative direction -> pattern angle. Herringbone's spine runs at 45 deg to its planks. */
export function angleFor(pattern: PatternId, dir: Dir, roomWider: boolean): number {
  if (pattern === 'herringbone') {
    if (dir === 'diagonal') return 0;
    const spineAlongX = (dir === 'along') === roomWider;
    return spineAlongX ? -45 : 45;
  }
  if (dir === 'diagonal') return 45;
  const alongX = (dir === 'along') === roomWider;
  return alongX ? 0 : 90;
}

export function dirOptions(product: Product, pattern: PatternId): Dir[] {
  const square = product.tile.lengthMm === product.tile.widthMm;
  return square || pattern === 'basketweave' ? ['along', 'diagonal'] : ['along', 'across', 'diagonal'];
}

export function PatternStep(props: {
  product: Product;
  brand: Brand;
  pattern: PatternId;
  /** The room's pattern was chosen: until then the one laid is only marked (dashed), not shown as chosen. */
  patternSet: boolean;
  dir: Dir;
  roomWider: boolean;
  start: StartMode;
  joint: number;
  groutId: string;
  onPattern: (p: PatternId) => void;
  onDir: (d: Dir) => void;
  onStart: (s: StartMode) => void;
  onJoint: (j: number) => void;
  onGrout: (id: string) => void;
}) {
  const { product: p } = props;
  // the pattern is what changes the floor most; the rest waits behind one button (Tai 2026-12-08: few words)
  const [more, setMore] = useState(false);
  const fill = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  const dirLabel: Record<Dir, string> = { along: T.dirAlong, across: T.dirAcross, diagonal: T.dirDiagonal };
  return (
    <div className="step">
      <div className="field">
        <div className="patterns">
          {effectiveRules(p, props.brand).patterns.map((id) => (
            // the pattern laid but not chosen yet shows dashed, not as chosen (Tai 2026-12-09: drawn as chosen it
            // looked locked, and a tap on it changed nothing to see); a tap makes it solid
            <button
              key={id}
              type="button"
              className="pattern"
              aria-pressed={props.patternSet && id === props.pattern}
              data-laid={!props.patternSet && id === props.pattern ? '' : undefined}
              onClick={() => props.onPattern(id)}
            >
              <PatternThumb tile={p.tile} pattern={id} angleDeg={angleFor(id, id === props.pattern ? props.dir : 'along', true)} fill={fill} />
              {T.patterns[id]}
            </button>
          ))}
        </div>
        {patternWarnings(p.tile, props.pattern).includes('offset-over-third') && <p className="warn">{T.warnOffset}</p>}
      </div>

      <button type="button" className="shop-link more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
        {T.fineTune}
        {more ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
      </button>
      {more && (
      <>

      <div className="field">
        <span className="label">{T.direction}</span>
        <Seg label={T.direction} value={props.dir} onChange={props.onDir} options={dirOptions(p, props.pattern).map((d) => ({ value: d, label: dirLabel[d] }))} />
      </div>

      <div className="field">
        <span className="label">{T.start}</span>
        <Seg
          label={T.start}
          value={props.start}
          onChange={props.onStart}
          options={(['auto', 'center', 'corner'] as StartMode[]).map((s) => ({ value: s, label: T.starts[s] }))}
        />
        <p className="hint">{T.startHint[props.start]}</p>
      </div>

      <div className="field">
        <span className="label">{T.joint}</span>
        <Stepper label={T.joint} value={props.joint} min={1} max={10} step={1} format={(v) => `${v} ${T.mm}`} onChange={props.onJoint} />
        <p className="hint">{T.jointHint(p.recommendedJointMm)}</p>
      </div>

      <div className="field">
        <span className="label">{T.groutColor}</span>
        <div className="grouts">
          {props.brand.groutColors.map((g) => (
            <button key={g.id} type="button" className="grout" aria-pressed={g.id === props.groutId} onClick={() => props.onGrout(g.id)}>
              <i style={{ background: g.hex }} />
              {g.name}
            </button>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
