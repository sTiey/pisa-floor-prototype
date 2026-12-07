import type { Template } from '../engine/region';
import type { Room, RoomShape } from '../project/model';
import { fmt, T } from '../text';
import { Seg } from './controls';

export type Mode = RoomShape['mode'];

export const SHAPE_ICON: Record<Template, string> = {
  rect: 'M2 3h14v12H2z',
  L: 'M2 2h8v6h6v8H2z',
  U: 'M2 2h4v6h6V2h4v14H2z',
  T: 'M2 2h14v5h-4.5v9h-5V7H2z',
};

export const ShapeIcon = (props: { t: Template; size?: number }) => (
  <svg width={props.size ?? 18} height={props.size ?? 18} viewBox="0 0 18 18" aria-hidden="true">
    <path d={SHAPE_ICON[props.t]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

/** How the room is measured and its basic shape. Sizes themselves are changed on the 3D view. */
export function ShapeSheet(props: {
  room: Room;
  areaM2: number;
  onMode: (m: Mode) => void;
  onTemplate: (t: Template) => void;
  onRemovePart: (i: number) => void;
  onArea: () => void;
  onRestart: () => void;
}) {
  const s = props.room.shape;
  return (
    <div className="step">
      <Seg label={T.roomMode} value={s.mode} onChange={props.onMode} options={(['parts', 'walls', 'area'] as Mode[]).map((m) => ({ value: m, label: T.modes[m] }))} />

      {s.mode === 'parts' && (
        <>
          <div className="shape-cards">
            {(['rect', 'L', 'U', 'T'] as Template[]).map((t) => (
              <button key={t} type="button" className="shape-card" aria-pressed={s.template === t} onClick={() => props.onTemplate(t)}>
                <ShapeIcon t={t} size={34} />
                {T.templates[t]}
              </button>
            ))}
          </div>
          {s.extra.map((e, i) => (
            <div key={i} className="part-row">
              <span>
                {T.partN(i + 1)}
                <small className="num">
                  {fmt(e.len / 1000)} × {fmt(e.depth / 1000)} {T.metre}
                </small>
              </span>
              <button type="button" className="text-btn" onClick={() => props.onRemovePart(i)}>
                {T.remove}
              </button>
            </div>
          ))}
          <p className="hint">{T.shapeHint}</p>
        </>
      )}

      {s.mode === 'walls' && (
        <>
          <p className="hint">{T.wallsCount(s.walls.length)}</p>
          <button type="button" className="restart" onClick={props.onRestart}>
            {T.restart}
          </button>
        </>
      )}

      {s.mode === 'area' && (
        <>
          <button type="button" className="area-btn" onClick={props.onArea}>
            <span>{T.areaInput}</span>
            <b className="num">
              {fmt(props.areaM2)} {T.areaUnit}
            </b>
          </button>
          <p className="warn">{T.areaOnlyNote}</p>
        </>
      )}
    </div>
  );
}
