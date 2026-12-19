import { useLayoutEffect, useRef } from 'react';
import type { Pt } from '../engine/types';
import type { FloorScene } from '../render/scene';

export interface RailSize {
  key: string;
  /** What it is, for screen readers. */
  label: string;
  text: string;
  a: Pt;
  b: Pt;
  /** Heights of the two ends over the floor (mm). */
  za: number;
  zb: number;
  /** Being typed now; or it could go no further. */
  active?: boolean;
  over?: boolean;
}

/**
 * The lengths of the stair or balcony picked, each a number on its own run of the rail, as Pisa's size step has them:
 * tap one to type it. They ride along with the view (from above and in 3D alike), never over one another.
 */
export function RailSizes({ scene, sizes, onPick }: { scene: FloorScene; sizes: RailSize[]; onPick(key: string): void }) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(sizes);
  latest.current = sizes;
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current;
      if (!el) return;
      const done: { x: number; y: number; w: number; h: number }[] = [];
      latest.current.forEach((s, i) => {
        const chip = el.children[i] as HTMLElement | undefined;
        const p = scene.pointOnScreen(s.a, s.za / 1000), q = scene.pointOnScreen(s.b, s.zb / 1000);
        if (!chip) return;
        chip.classList.toggle('away', !p || !q);
        if (!p || !q) return;
        const w = chip.offsetWidth, h = chip.offsetHeight, c = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, w, h };
        // two runs close together (a U's two flights): the later one steps down clear of the one before
        for (let k = 0; k < 8; k++) {
          const hit = done.find((d) => Math.abs(d.x - c.x) < (d.w + w) / 2 + 4 && Math.abs(d.y - c.y) < (d.h + h) / 2 + 4);
          if (!hit) break;
          c.y = hit.y + (hit.h + h) / 2 + 5;
        }
        done.push(c);
        chip.style.transform = `translate(${Math.round(c.x - w / 2)}px, ${Math.round(c.y - h / 2)}px)`;
      });
    };
    place();
    return scene.onViewChange(place);
  }, [scene, sizes]);
  return (
    <div className="rail-sizes" ref={box}>
      {sizes.map((s) => (
        <button key={s.key} type="button" className={`rail-size num${s.active ? ' active' : ''}${s.over ? ' over' : ''}`} aria-label={`${s.label} ${s.text}`} onClick={() => onPick(s.key)}>
          {s.text}
        </button>
      ))}
    </div>
  );
}
