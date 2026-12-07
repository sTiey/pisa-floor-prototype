import { useEffect, useRef, type ReactNode } from 'react';
import type { Pt } from '../engine/types';
import type { FloorScene } from '../render/scene';

export interface Pin {
  key: string;
  /** Plan point (mm) and height (m) the pin sits on. */
  at: Pt;
  h?: number;
  label: ReactNode;
  aria: string;
  className?: string;
  onTap: () => void;
}

/** Buttons that stay on a spot of the room while it turns: + on walls, door markers. */
export function Pins(props: { scene: FloorScene; pins: Pin[] }) {
  const { scene, pins } = props;
  const els = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    const place = () => {
      for (const p of pins) {
        const el = els.current[p.key];
        if (!el) continue;
        const q = scene.project(p.at.x, p.at.y, p.h ?? 0.01);
        el.style.display = q.ok ? '' : 'none';
        el.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -50%)`;
      }
    };
    return scene.onViewChange(place);
  }, [scene, pins]);
  return (
    <>
      {pins.map((p) => (
        <button key={p.key} ref={(el) => void (els.current[p.key] = el)} type="button" className={p.className ?? 'pin'} aria-label={p.aria} onClick={p.onTap}>
          {p.label}
        </button>
      ))}
    </>
  );
}
