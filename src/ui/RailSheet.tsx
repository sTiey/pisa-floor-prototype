import { PencilRuler } from 'lucide-react';
import { shapesOf, type RailDesign, type RailKind, type RailShape } from '../rail/design';
import { T } from '../text';
import { RailSide, ShapePlan } from './RailThumb';

/**
 * What to put down on the stair and balcony step (spec 2026-12-19 stair-balcony §4): a shape in the standard rail, or
 * a design made in Pisa, its first card the way there. No prices (Tai 2026-12-19). For a piece already down: its
 * shapes alone (`shape`), or the designs alone (`look`: the rail's look taken from one, the size kept).
 */
export function RailSheet(props: {
  kind: RailKind;
  mode: 'new' | 'shape' | 'look';
  designs: RailDesign[];
  /** The shape or design it has now. */
  shape?: RailShape;
  designId?: string;
  onShape(s: RailShape): void;
  onDesign(d: RailDesign): void;
  onDesigner(): void;
}) {
  const { kind, mode } = props;
  return (
    <div className="rail-pick">
      {mode !== 'look' && (
        <section aria-label={T.rail.shape}>
          {mode === 'new' && <h3>{T.rail.shape}</h3>}
          <div className="rail-strip">
            {shapesOf(kind).map((s) => (
              <button key={s} type="button" className="rail-shape" aria-pressed={props.shape === s} onClick={() => props.onShape(s)}>
                <span>
                  <ShapePlan shape={s} />
                </span>
                {T.rail.shapes[s]}
              </button>
            ))}
          </div>
        </section>
      )}
      {mode !== 'shape' && (
        <section aria-label={T.rail.mine}>
          {mode === 'new' && <h3>{T.rail.mine}</h3>}
          {mode === 'look' && <p className="rail-hint">{T.rail.lookOnly}</p>}
          <div className="rail-strip">
            {mode === 'new' && (
              <button type="button" className="rail-design rail-out" onClick={props.onDesigner}>
                <span>
                  <PencilRuler size={26} aria-hidden="true" />
                </span>
                <b>{T.rail.designer}</b>
                <small>{T.rail.designerSub}</small>
              </button>
            )}
            {props.designs.map((d) => (
              <button key={d.id} type="button" className="rail-design" aria-pressed={props.designId === d.id} onClick={() => props.onDesign(d)}>
                <span>{d.image ? <img src={d.image} alt="" /> : <RailSide look={d} kind={kind} />}</span>
                <b>{d.name}</b>
                <small className="num">{`${T.rail.shapes[d.shape]} · ${T.rail.sizes(d.lengths)}`}</small>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
