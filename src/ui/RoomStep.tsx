import { fmt, T } from '../text';
import { NumField, Seg } from './controls';

export type Shape = 'rect' | 'L';
export interface Dims {
  w: number;
  d: number;
  cw: number;
  cd: number;
}

const ShapeIcon = ({ l }: { l: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path d={l ? 'M2 2h8v6h6v8H2z' : 'M2 3h14v12H2z'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

export function RoomStep(props: { shape: Shape; dims: Dims; areaM2: number; cutInvalid: boolean; onShape: (s: Shape) => void; onDims: (d: Dims) => void }) {
  const { dims, onDims } = props;
  return (
    <div className="step">
      <div className="field">
        <span className="label">{T.roomShape}</span>
        <Seg
          label={T.roomShape}
          value={props.shape}
          onChange={props.onShape}
          options={[
            { value: 'rect', label: <><ShapeIcon l={false} />{T.shapeRect}</> },
            { value: 'L', label: <><ShapeIcon l />{T.shapeL}</> },
          ]}
        />
      </div>
      <div className="dims">
        <NumField label={T.roomWidth} unit={T.metre} value={dims.w} min={0.6} max={30} onChange={(w) => onDims({ ...dims, w })} />
        <NumField label={T.roomDepth} unit={T.metre} value={dims.d} min={0.6} max={30} onChange={(d) => onDims({ ...dims, d })} />
        {props.shape === 'L' && (
          <>
            <NumField label={T.cutWidth} unit={T.metre} value={dims.cw} min={0.3} max={29} onChange={(cw) => onDims({ ...dims, cw })} />
            <NumField label={T.cutDepth} unit={T.metre} value={dims.cd} min={0.3} max={29} onChange={(cd) => onDims({ ...dims, cd })} />
          </>
        )}
      </div>
      {props.shape === 'L' && props.cutInvalid && <p className="warn">{T.cutTooBig}</p>}
      <p className="label num">{T.area(fmt(props.areaM2))}</p>
    </div>
  );
}
