import { useLayoutEffect, useRef } from 'react';
import type { FloorScene } from '../render/scene';
import { T } from '../text';

/**
 * The first-run guide: the view dims, rings mark an arrow and the room's floor, and three short lines
 * say what to do. Any tap closes it.
 */
export function Coach(props: { scene: FloorScene; arrowKeys: string[]; roomId: string; onDone(): void }) {
  const arrow = useRef<HTMLSpanElement>(null);
  const floor = useRef<HTMLSpanElement>(null);
  const { scene, roomId } = props;
  const keys = props.arrowKeys.join(',');
  useLayoutEffect(() => {
    const place = () => {
      // the first arrow that is on screen (crowded ones are hidden)
      const a = keys.split(',').map((k) => scene.handleOnScreen(k)).find((x) => x) ?? null, b = scene.roomBoxOnScreen(roomId);
      const put = (el: HTMLSpanElement | null, p: { x: number; y: number } | null) => {
        if (!el) return;
        el.style.visibility = p ? 'visible' : 'hidden';
        if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      };
      put(arrow.current, a);
      put(floor.current, b && { x: b.cx, y: b.cy });
    };
    place();
    return scene.onViewChange(place);
  }, [scene, keys, roomId]);
  return (
    <div className="coach" role="dialog" aria-label={T.coachTitle} onPointerDown={props.onDone}>
      <span ref={arrow} className="coach-ring" aria-hidden="true" />
      <span ref={floor} className="coach-ring big" aria-hidden="true" />
      <div className="coach-tip">
        <b>{T.coachTitle}</b>
        <ol>
          {T.coachLines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ol>
        <button type="button" className="primary" onClick={props.onDone}>
          {T.coachOk}
        </button>
      </div>
    </div>
  );
}
