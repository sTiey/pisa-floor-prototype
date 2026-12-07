import { useEffect, useRef } from 'react';
import type { Pt } from '../engine/types';
import type { FloorScene } from '../render/scene';
import { fmt, T } from '../text';

export interface DimDef {
  key: string;
  /** What the size is, for the editor title and screen readers. */
  label: string;
  /** Line being measured, plan mm, in the room's counter-clockwise direction. */
  a: Pt;
  b: Pt;
  valueMm: number;
  /** Always label on the room side (notches, offsets along a wall). */
  inside?: boolean;
  /** Distance from the measured line to the dimension line; 0 draws the label on the line itself. */
  offsetMm?: number;
}

const OFFSET = 380; // mm from the measured line to the dimension line
const EXT = 90; // extension line overshoot

interface Parts {
  ext1: SVGLineElement;
  ext2: SVGLineElement;
  line: SVGLineElement;
  t1: SVGLineElement;
  t2: SVGLineElement;
  btn: HTMLButtonElement;
}

/**
 * Architect-style dimension lines drawn over the 3D view. Near edges get their line outside the
 * floor; edges whose wall faces the camera get it inside the floor so the wall cannot hide it.
 */
export function DimOverlay(props: {
  scene: FloorScene;
  dims: DimDef[];
  active: string | null;
  onPick: (k: string) => void;
}) {
  const { scene, dims } = props;
  const parts = useRef<Record<string, Partial<Parts>>>({});

  useEffect(() => {
    const place = () => {
      const cam = scene.cameraPlan();
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      for (const d of dims) {
        const p = parts.current[d.key] as Parts | undefined;
        if (!p?.btn || !p.line) continue;
        const dx = d.b.x - d.a.x, dy = d.b.y - d.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nIn = { x: -dy / len, y: dx / len };
        const m = { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 };
        const near = (cam.x - m.x) * nIn.x + (cam.y - m.y) * nIn.y < 0;
        const s = !d.inside && (cam.topDown || near) ? -1 : 1;
        const at = (q: Pt, k: number) => scene.project(q.x + nIn.x * s * k, q.y + nIn.y * s * k, 0.01);
        const off = d.offsetMm ?? OFFSET;
        const A = at(d.a, off), B = at(d.b, off), M = at(m, off);
        const show = A.ok && B.ok && M.ok;
        const set = (el: SVGLineElement, p: { x: number; y: number }, q: { x: number; y: number }) => {
          el.setAttribute('x1', String(p.x));
          el.setAttribute('y1', String(p.y));
          el.setAttribute('x2', String(q.x));
          el.setAttribute('y2', String(q.y));
        };
        set(p.line, A, B);
        set(p.ext1, at(d.a, Math.min(60, off)), at(d.a, off ? off + EXT : 0));
        set(p.ext2, at(d.b, Math.min(60, off)), at(d.b, off ? off + EXT : 0));
        const ux = B.x - A.x, uy = B.y - A.y;
        const ul = Math.hypot(ux, uy) || 1;
        const tx = ((ux - uy) / ul) * 6, ty = ((uy + ux) / ul) * 6;
        set(p.t1, { x: A.x - tx, y: A.y - ty }, { x: A.x + tx, y: A.y + ty });
        set(p.t2, { x: B.x - tx, y: B.y - ty }, { x: B.x + tx, y: B.y + ty });
        (p.line.parentNode as SVGGElement).style.display = show ? '' : 'none';
        p.btn.style.display = show ? '' : 'none';
        // keep the label inside the view and clear of labels placed before it
        const box = p.btn.parentElement!;
        const hw = p.btn.offsetWidth / 2 + 6, hh = p.btn.offsetHeight / 2 + 6;
        const cx = (x: number) => Math.min(box.clientWidth - hw, Math.max(hw, x));
        const cy = (y: number) => Math.min(box.clientHeight - hh, Math.max(hh, y));
        let lx = cx(M.x), ly = cy(M.y);
        const hits = () => placed.some((r) => Math.abs(r.x - lx) < (r.w + hw * 2) / 2 && Math.abs(r.y - ly) < (r.h + hh * 2) / 2);
        for (let k = 1; k <= 4 && hits(); k++) {
          const dir = k % 2 ? 1 : -1;
          lx = cx(M.x + dir * Math.ceil(k / 2) * (ux / ul) * hw * 2);
          ly = cy(M.y + dir * Math.ceil(k / 2) * (uy / ul) * (hh * 2 + 4));
        }
        placed.push({ x: lx, y: ly, w: hw * 2, h: hh * 2 });
        p.btn.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;
      }
    };
    return scene.onViewChange(place);
  }, [scene, dims]);

  const ref = (k: string, part: keyof Parts) => (el: SVGLineElement | HTMLButtonElement | null) => {
    if (!el) return;
    (parts.current[k] ??= {})[part] = el as never;
  };

  return (
    <>
      <svg className="dims-svg" aria-hidden="true">
        {dims.map((d) => (
          <g key={d.key} className={props.active === d.key ? 'on' : undefined}>
            <line ref={ref(d.key, 'ext1')} className="ext" />
            <line ref={ref(d.key, 'ext2')} className="ext" />
            <line ref={ref(d.key, 'line')} />
            <line ref={ref(d.key, 't1')} />
            <line ref={ref(d.key, 't2')} />
          </g>
        ))}
      </svg>
      {dims.map((d) => (
        <button
          key={d.key}
          ref={ref(d.key, 'btn')}
          type="button"
          className="dim-label num"
          aria-pressed={props.active === d.key}
          aria-label={`${d.label} ${fmt(d.valueMm / 1000)} ${T.metre}`}
          onClick={() => props.onPick(d.key)}
        >
          {fmt(d.valueMm / 1000)} {T.metre}
        </button>
      ))}
    </>
  );
}
