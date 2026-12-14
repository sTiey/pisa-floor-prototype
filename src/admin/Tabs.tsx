import { useLayoutEffect, useRef, useState } from 'react';

export interface TabItem<K extends string> {
  id: K;
  label: string;
  count?: number;
}

/**
 * A row of tabs over a list, each with how many it holds (Renewright "All 600 | Pending 3"); a line under the open
 * one slides to the tab tapped. Left/right arrows move along the row.
 */
export function Tabs<K extends string>(props: { items: TabItem<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el) setBar({ x: el.offsetLeft, w: el.offsetWidth });
  }, [props.value, props.items]);
  const move = (by: number) => {
    const i = props.items.findIndex((t) => t.id === props.value);
    const next = props.items[(i + by + props.items.length) % props.items.length];
    props.onChange(next.id);
    row.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div className="adm-tabline" role="tablist" aria-label={props.label} ref={row}>
      {props.items.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          data-tab={t.id}
          aria-selected={t.id === props.value}
          tabIndex={t.id === props.value ? 0 : -1}
          onClick={() => props.onChange(t.id)}
          onKeyDown={(e) => (e.key === 'ArrowRight' ? move(1) : e.key === 'ArrowLeft' ? move(-1) : undefined)}
        >
          {t.label}
          {t.count !== undefined && <span className="adm-tab-n">{t.count}</span>}
        </button>
      ))}
      {bar && <span className="adm-tabline-bar" style={{ transform: `translateX(${bar.x}px)`, width: bar.w }} aria-hidden="true" />}
    </div>
  );
}
