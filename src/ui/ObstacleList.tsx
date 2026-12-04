import { bbox } from '../engine/geometry';
import type { Door, Obstacle, ObstacleKind, Polygon } from '../engine/types';
import { T } from '../text';
import { NumField, Switch } from './controls';

const DEFAULT: Record<ObstacleKind, { w: number; d: number }> = {
  column: { w: 400, d: 400 },
  'column-round': { w: 400, d: 400 },
  cabinet: { w: 2000, d: 600 },
  stair: { w: 900, d: 2400 },
  bathtub: { w: 1700, d: 750 },
};

const uid = () => Math.random().toString(36).slice(2, 8);

/** Things standing on the floor and doors in the walls: listed with plain number fields. */
export function ObstacleList(props: {
  outline: Polygon;
  obstacles: Obstacle[];
  doors: Door[];
  onObstacles: (o: Obstacle[]) => void;
  onDoors: (d: Door[]) => void;
}) {
  const b = bbox(props.outline);
  const n = props.outline.length;
  const wallLen = (e: number) => {
    const p = props.outline[e % n], q = props.outline[(e + 1) % n];
    return Math.hypot(q.x - p.x, q.y - p.y);
  };
  const setO = (i: number, patch: Partial<Obstacle>) => props.onObstacles(props.obstacles.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const setD = (i: number, patch: Partial<Door>) => props.onDoors(props.doors.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const addO = (kind: ObstacleKind) => {
    const s = DEFAULT[kind];
    props.onObstacles([
      ...props.obstacles,
      { id: uid(), kind, w: s.w, d: s.d, x: Math.round((b.minX + b.maxX - s.w) / 2), y: Math.round((b.minY + b.maxY - s.d) / 2), tiledUnder: false },
    ]);
  };
  return (
    <details className="more" open={props.obstacles.length + props.doors.length > 0}>
      <summary>{T.obstaclesTitle}</summary>
      <div className="more-body">
        {props.obstacles.map((o, i) => (
          <div key={o.id} className="item">
            <div className="item-head">
              <b>{T.obstacleKinds[o.kind]}</b>
              <button type="button" className="text-btn" onClick={() => props.onObstacles(props.obstacles.filter((_, j) => j !== i))}>
                {T.remove}
              </button>
            </div>
            <div className="dims">
              <NumField label={o.kind === 'column-round' ? T.diameter : T.width} unit={T.metre} valueMm={o.w} minMm={50} maxMm={20000} onChange={(w) => setO(i, o.kind === 'column-round' ? { w, d: w } : { w })} />
              {o.kind !== 'column-round' && <NumField label={T.depth} unit={T.metre} valueMm={o.d} minMm={50} maxMm={20000} onChange={(d) => setO(i, { d })} />}
              <NumField label={T.fromLeft} unit={T.metre} valueMm={Math.max(1, o.x - b.minX)} minMm={0} maxMm={30000} onChange={(x) => setO(i, { x: x + b.minX })} />
              <NumField label={T.fromFront} unit={T.metre} valueMm={Math.max(1, o.y - b.minY)} minMm={0} maxMm={30000} onChange={(y) => setO(i, { y: y + b.minY })} />
            </div>
            <Switch label={T.tiledUnder} checked={o.tiledUnder} onChange={(tiledUnder) => setO(i, { tiledUnder })} />
          </div>
        ))}
        <div className="add-row">
          {(Object.keys(DEFAULT) as ObstacleKind[]).map((k) => (
            <button key={k} type="button" className="choice" onClick={() => addO(k)}>
              + {T.obstacleKinds[k]}
            </button>
          ))}
        </div>

        {props.doors.map((d, i) => (
          <div key={d.id} className="item">
            <div className="item-head">
              <b>{T.doorN(i + 1)}</b>
              <button type="button" className="text-btn" onClick={() => props.onDoors(props.doors.filter((_, j) => j !== i))}>
                {T.remove}
              </button>
            </div>
            <div className="wall-pick" role="group" aria-label={T.onWall}>
              {props.outline.map((_, e) => (
                <button key={e} type="button" aria-pressed={d.edge === e} onClick={() => setD(i, { edge: e, offsetMm: Math.min(d.offsetMm, Math.max(0, wallLen(e) - d.widthMm)) })}>
                  {T.wallN(e + 1)}
                </button>
              ))}
            </div>
            <div className="dims">
              <NumField label={T.fromWallStart} unit={T.metre} valueMm={Math.max(1, d.offsetMm)} minMm={0} maxMm={30000} onChange={(offsetMm) => setD(i, { offsetMm })} />
              <NumField label={T.width} unit={T.metre} valueMm={d.widthMm} minMm={400} maxMm={6000} onChange={(widthMm) => setD(i, { widthMm })} />
            </div>
            <Switch label={T.otherFloor} checked={d.otherFloor} onChange={(otherFloor) => setD(i, { otherFloor })} />
          </div>
        ))}
        <button
          type="button"
          className="ghost"
          onClick={() => props.onDoors([...props.doors, { id: uid(), edge: 0, offsetMm: Math.max(0, Math.round((wallLen(0) - 800) / 2)), widthMm: 800, otherFloor: false }])}
        >
          + {T.addDoor}
        </button>
      </div>
    </details>
  );
}
