import { useEffect, useRef } from 'react';
import type { Pt } from '../engine/types';
import type { FloorScene } from '../render/scene';
import { fmt, T } from '../text';

export type DimKey = 'w' | 'd' | 'cw' | 'cd';
export interface DimDef {
  key: DimKey;
  /** Edge of the floor, plan mm, in the room's counter-clockwise order. */
  a: Pt;
  b: Pt;
  valueM: number;
  /** Notch edges of an L room: always label inside the room, never in the empty corner. */
  inside?: boolean;
}

const OFFSET = 380; // mm from the floor edge to the dimension line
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
export function DimOverlay(props: { scene: FloorScene; dims: DimDef[]; active: DimKey | null; onPick: (k: DimKey) => void }) {
  const { scene, dims } = props;
  const parts = useRef<Partial<Record<DimKey, Partial<Parts>>>>({});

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
        const A = at(d.a, OFFSET), B = at(d.b, OFFSET), M = at(m, OFFSET);
        const show = A.ok && B.ok && M.ok;
        const set = (el: SVGLineElement, p: { x: number; y: number }, q: { x: number; y: number }) => {
          el.setAttribute('x1', String(p.x));
          el.setAttribute('y1', String(p.y));
          el.setAttribute('x2', String(q.x));
          el.setAttribute('y2', String(q.y));
        };
        set(p.line, A, B);
        set(p.ext1, at(d.a, 60), at(d.a, OFFSET + EXT));
        set(p.ext2, at(d.b, 60), at(d.b, OFFSET + EXT));
        // 45 degree ticks in screen space
        const ux = B.x - A.x, uy = B.y - A.y;
        const ul = Math.hypot(ux, uy) || 1;
        const tx = ((ux - uy) / ul) * 6, ty = ((uy + ux) / ul) * 6;
        set(p.t1, { x: A.x - tx, y: A.y - ty }, { x: A.x + tx, y: A.y + ty });
        set(p.t2, { x: B.x - tx, y: B.y - ty }, { x: B.x + tx, y: B.y + ty });
        const g = p.line.parentNode as SVGGElement;
        g.style.display = show ? '' : 'none';
        p.btn.style.display = show ? '' : 'none';
        // keep the label fully inside the 3D view even when its line runs off the edge
        const box = p.btn.parentElement!;
        const hw = p.btn.offsetWidth / 2 + 6, hh = p.btn.offsetHeight / 2 + 6;
        const clampX = (x: number) => Math.min(box.clientWidth - hw, Math.max(hw, x));
        const clampY = (y: number) => Math.min(box.clientHeight - hh, Math.max(hh, y));
        let lx = clampX(M.x), ly = clampY(M.y);
        // slide along the dimension line until it no longer covers a label placed before it
        const hits = () => placed.some((r) => Math.abs(r.x - lx) < (r.w + hw * 2) / 2 && Math.abs(r.y - ly) < (r.h + hh * 2) / 2);
        for (let k = 1; k <= 4 && hits(); k++) {
          const dir = k % 2 ? 1 : -1;
          lx = clampX(M.x + (dir * Math.ceil(k / 2) * (ux / ul)) * (hw * 2));
          ly = clampY(M.y + (dir * Math.ceil(k / 2) * (uy / ul)) * (hh * 2 + 4));
        }
        placed.push({ x: lx, y: ly, w: hw * 2, h: hh * 2 });
        p.btn.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -50%)`;
      }
    };
    return scene.onViewChange(place);
  }, [scene, dims]);

  const ref = (k: DimKey, part: keyof Parts) => (el: SVGLineElement | HTMLButtonElement | null) => {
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
          aria-label={`${T.dimName[d.key]} ${fmt(d.valueM)} ${T.metre}`}
          onClick={() => props.onPick(d.key)}
        >
          {fmt(d.valueM)} {T.metre}
        </button>
      ))}
    </>
  );
}
