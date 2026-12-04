import { useEffect, useState, type ReactNode } from 'react';
import { fmt as fmtN } from '../text';
import type { FloorState } from '../engine/labor';
import type { Template } from '../engine/region';
import type { Room, RoomShape } from '../project/model';
import { fmt, T } from '../text';
import { NumField, Seg, Switch } from './controls';

export type Mode = RoomShape['mode'];

const ICON: Record<Template, string> = {
  rect: 'M2 3h14v12H2z',
  L: 'M2 2h8v6h6v8H2z',
  U: 'M2 2h4v6h6V2h4v14H2z',
  T: 'M2 2h14v5h-4.5v9h-5V7H2z',
};

function AreaField(props: { value: number; onChange: (m2: number) => void }) {
  const [text, setText] = useState(String(props.value));
  useEffect(() => setText(String(props.value)), [props.value]);
  return (
    <label className="num-field">
      <span>{T.areaInput}</span>
      <div>
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = Number(e.target.value.replace(',', '.'));
            if (Number.isFinite(v) && v > 0 && v <= 2000) props.onChange(v);
          }}
          onBlur={() => setText(String(props.value))}
        />
        <em>{T.areaUnit}</em>
      </div>
    </label>
  );
}

export function RoomStep(props: {
  room: Room;
  areaM2: number;
  error?: string;
  addMode: boolean;
  onMode: (m: Mode) => void;
  onTemplate: (t: Template) => void;
  onDim: (key: string, mm: number) => void;
  onRemovePart: (i: number) => void;
  onAddMode: (on: boolean) => void;
  onArea: (m2: number) => void;
  onSite: (site: Room['site']) => void;
  walls?: { count: number; gapMm: number; mismatchMm: number; diagonalMm: number };
  onDiagonal: (mm: number) => boolean;
  onRestart: () => void;
  more?: ReactNode;
}) {
  const [diagErr, setDiagErr] = useState(false);
  const { room } = props;
  const s = room.shape;
  return (
    <div className="step">
      <div className="field">
        <span className="label">{T.roomMode}</span>
        <Seg label={T.roomMode} value={s.mode} onChange={props.onMode} options={(['parts', 'walls', 'area'] as Mode[]).map((m) => ({ value: m, label: T.modes[m] }))} />
      </div>

      {s.mode === 'parts' && (
        <>
          <Seg
            label={T.modes.parts}
            value={s.template}
            onChange={props.onTemplate}
            options={(['rect', 'L', 'U', 'T'] as Template[]).map((t) => ({
              value: t,
              label: (
                <>
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path d={ICON[t]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                  </svg>
                  {T.templates[t]}
                </>
              ),
            }))}
          />
          <div className="dims">
            <NumField label={T.dimLabel.w} unit={T.metre} valueMm={s.dims.w} minMm={600} maxMm={30000} onChange={(mm) => props.onDim('w', mm)} />
            <NumField label={T.dimLabel.d} unit={T.metre} valueMm={s.dims.d} minMm={600} maxMm={30000} onChange={(mm) => props.onDim('d', mm)} />
            {s.template !== 'rect' && (
              <>
                <NumField label={T.dimLabel.a[s.template]} unit={T.metre} valueMm={s.dims.a} minMm={300} maxMm={30000} onChange={(mm) => props.onDim('a', mm)} />
                <NumField label={T.dimLabel.b[s.template]} unit={T.metre} valueMm={s.dims.b} minMm={300} maxMm={30000} onChange={(mm) => props.onDim('b', mm)} />
              </>
            )}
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
          <button type="button" className="ghost" aria-pressed={props.addMode} onClick={() => props.onAddMode(!props.addMode)}>
            {props.addMode ? T.cancel : `+ ${T.addPart}`}
          </button>
          {props.addMode && <p className="hint">{T.addPartHint}</p>}
        </>
      )}

      {s.mode === 'walls' && props.walls && (
        <>
          <p className="hint">{T.wallsCount(props.walls.count)}</p>
          {props.walls.count === 4 && (
            <div className="field">
              <NumField
                label={T.diagonal}
                unit={T.metre}
                valueMm={props.walls.diagonalMm}
                minMm={300}
                maxMm={60000}
                commitOnBlur
                onChange={(mm) => setDiagErr(!props.onDiagonal(mm))}
              />
              <p className="hint">{T.diagonalHint}</p>
              {diagErr && <p className="warn">{T.diagImpossible}</p>}
            </div>
          )}
          {props.walls.mismatchMm > 10 && <p className="warn">{T.mismatch(fmtN(props.walls.mismatchMm / 10, 1))}</p>}
          {props.walls.gapMm > 10 && <p className="warn">{T.gap(fmtN(props.walls.gapMm / 10, 1))}</p>}
          <button type="button" className="restart" onClick={props.onRestart}>
            {T.restart}
          </button>
        </>
      )}

      {s.mode === 'area' && (
        <>
          <AreaField value={s.areaM2} onChange={props.onArea} />
          <p className="warn">{T.areaOnlyNote}</p>
        </>
      )}

      {props.more}
      {props.error && <p className="warn">{props.error}</p>}
      <p className="label num">{T.area(fmt(props.areaM2))}</p>

      <div className="field">
        <span className="label">{T.floorNow}</span>
        <div className="choices">
          {(['flat', 'uneven', 'overlay', 'remove'] as FloorState[]).map((f) => (
            <button key={f} type="button" className="choice" aria-pressed={room.site.floor === f} onClick={() => props.onSite({ ...room.site, floor: f })}>
              {T.floors[f]}
            </button>
          ))}
        </div>
        <p className="hint">{T.floorHint[room.site.floor]}</p>
      </div>
      <Switch label={T.wet} hint={T.wetHint} checked={room.site.wet} onChange={(wet) => props.onSite({ ...room.site, wet })} />
    </div>
  );
}
