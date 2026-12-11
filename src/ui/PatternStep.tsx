import { Check, ChevronDown, ChevronUp, TriangleAlert } from 'lucide-react';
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
  /** The room's pattern was chosen: until then none is shown as chosen, the one laid included. */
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
  // the pattern is what changes the floor most; the rest waits behind one row that says what it is set to
  const [more, setMore] = useState(false);
  const patterns = effectiveRules(p, props.brand).patterns;
  const fill = p.texture.kind === 'wood' ? p.texture.light : p.texture.base;
  const dirLabel: Record<Dir, string> = { along: T.dirAlong, across: T.dirAcross, diagonal: T.dirDiagonal };
  const grout = props.brand.groutColors.find((g) => g.id === props.groutId);
  const summary = [dirLabel[props.dir], T.starts[props.start], `${props.joint} ${T.mm}`, grout?.name].filter(Boolean).join(' · ');
  return (
    <div className="pt">
      {/* first: the patterns, big, all in sight (Tai 2026-12-11: what comes first and what second, at a glance) */}
      <div className="pt-cards">
        {patterns.map((id) => (
          // the pattern laid but not chosen yet is not marked at all (Tai 2026-12-09: drawn as chosen it looked
          // locked; 2026-12-10: dashed, it looked chosen and the bar's button would not go on); a tap frames it
          // each drawn the way it would be laid now: diagonal picked, all of them diagonal (Tai 2026-12-11)
          <button key={id} type="button" className="pt-card" aria-pressed={props.patternSet && id === props.pattern} onClick={() => props.onPattern(id)}>
            <span className="pt-pic">
              <PatternThumb tile={p.tile} pattern={id} angleDeg={angleFor(id, dirOptions(p, id).includes(props.dir) ? props.dir : 'along', true)} fill={fill} material={p.maps} />
              <i className="pt-tick" aria-hidden="true">
                <Check size={13} strokeWidth={3} />
              </i>
            </span>
            {T.patterns[id]}
          </button>
        ))}
      </div>
      {patternWarnings(p.tile, props.pattern).includes('offset-over-third') && (
        <p className="pt-warn">
          <TriangleAlert size={16} aria-hidden="true" />
          {T.warnOffset}
        </p>
      )}

      {/* second: the fine settings, one quiet panel; closed it reads what each is set to */}
      <div className="pt-fine">
        <button type="button" className="pt-fine-head" aria-expanded={more} onClick={() => setMore(!more)}>
          <b>{T.fineTune}</b>
          {!more && <span>{summary}</span>}
          {more ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>
        {more && (
          <>
            <div className="pt-row">
              <span className="pt-label">{T.direction}</span>
              <Seg label={T.direction} value={props.dir} onChange={props.onDir} options={dirOptions(p, props.pattern).map((d) => ({ value: d, label: dirLabel[d] }))} />
            </div>
            <div className="pt-row">
              <span className="pt-label">{T.start}</span>
              <Seg
                label={T.start}
                value={props.start}
                onChange={props.onStart}
                options={(['auto', 'center', 'corner'] as StartMode[]).map((s) => ({ value: s, label: T.starts[s] }))}
              />
              <p className="pt-hint">{T.startHint[props.start]}</p>
            </div>
            <div className="pt-row pt-inline">
              <span className="pt-label">
                {T.joint}
                <small>{T.jointHint(p.recommendedJointMm)}</small>
              </span>
              <Stepper label={T.joint} value={props.joint} min={1} max={10} step={1} format={(v) => `${v} ${T.mm}`} onChange={props.onJoint} />
            </div>
            <div className="pt-row">
              <span className="pt-label">
                {T.groutColor}
                <small>{grout?.name}</small>
              </span>
              <div className="pt-grouts" role="group" aria-label={T.groutColor}>
                {props.brand.groutColors.map((g) => (
                  <button key={g.id} type="button" aria-label={g.name} title={g.name} aria-pressed={g.id === props.groutId} onClick={() => props.onGrout(g.id)}>
                    <i style={{ background: g.hex }} />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
