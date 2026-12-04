import { useEffect, useRef } from 'react';
import type { Polygon } from '../engine/types';
import type { FloorScene } from '../render/scene';
import { T } from '../text';

const fmtDeg = (d: number) => `${Math.abs(d - Math.round(d)) < 0.05 ? Math.round(d) : d.toFixed(1)}°`;

/** Interior angle badges at each corner (detail mode); tap one to change it. */
export function CornerOverlay(props: { scene: FloorScene; poly: Polygon; angles: number[]; active: number | null; onPick: (i: number) => void }) {
  const { scene, poly } = props;
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const place = () => {
      poly.forEach((c, i) => {
        const el = btns.current[i];
        if (!el) return;
        const p = poly[(i - 1 + poly.length) % poly.length], n = poly[(i + 1) % poly.length];
        const u1 = { x: p.x - c.x, y: p.y - c.y }, u2 = { x: n.x - c.x, y: n.y - c.y };
        const l1 = Math.hypot(u1.x, u1.y) || 1, l2 = Math.hypot(u2.x, u2.y) || 1;
        let bx = u1.x / l1 + u2.x / l2, by = u1.y / l1 + u2.y / l2;
        const bl = Math.hypot(bx, by) || 1;
        // reflex corners point their bisector out of the room: flip it back in
        const cross = (c.x - p.x) * (n.y - c.y) - (c.y - p.y) * (n.x - c.x);
        const s = cross < 0 ? -1 : 1;
        bx = (bx / bl) * s;
        by = (by / bl) * s;
        const q = scene.project(c.x + bx * 420, c.y + by * 420, 0.01);
        el.style.display = q.ok ? '' : 'none';
        el.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -50%)`;
      });
    };
    return scene.onViewChange(place);
  }, [scene, poly]);
  return (
    <>
      {poly.map((_, i) => (
        <button
          key={i}
          ref={(el) => void (btns.current[i] = el)}
          type="button"
          className="angle-label num"
          aria-pressed={props.active === i}
          aria-label={`${T.cornerN(i + 1)} ${fmtDeg(props.angles[i])}`}
          onClick={() => props.onPick(i)}
        >
          {fmtDeg(props.angles[i])}
        </button>
      ))}
    </>
  );
}

/** Same bar as the size editor, for a corner angle in degrees. */
export function AngleEditor(props: { label: string; deg: number; onChange: (d: number) => void; onDone: () => void }) {
  const set = (d: number) => props.onChange(Math.min(270, Math.max(30, Math.round(d * 10) / 10)));
  const step = (d: number) => (
    <button type="button" className="big-step" aria-label={`${props.label} ${d > 0 ? '+' : ''}${d}°`} onClick={() => set(props.deg + d)}>
      {d > 0 ? '+' : '−'}
      {Math.abs(d)}°
    </button>
  );
  return (
    <div className="dim-editor" role="dialog" aria-label={props.label}>
      <div className="dim-editor-head">
        <span>{props.label}</span>
        <button type="button" className="primary small" onClick={props.onDone}>
          {T.done}
        </button>
      </div>
      <div className="dim-editor-row">
        {step(-5)}
        {step(-1)}
        <output className="angle-value num">{fmtDeg(props.deg)}</output>
        {step(1)}
        {step(5)}
      </div>
      <p className="hint">{T.angleHint}</p>
    </div>
  );
}
