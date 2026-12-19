import type { LucideIcon } from 'lucide-react';

export interface WallTool {
  key: string;
  label: string;
  icon: LucideIcon;
  /** A switch (on or off); undefined, a button. */
  pressed?: boolean;
  onClick: () => void;
}

/** What can be set for the wall picked, in a row over the tile strip (spec 2026-12-19 §8): the whole room with it, and so on. */
/** `bare`: the buttons alone, inside the strip's own row. */
export function WallTools(props: { label: string; tools: WallTool[]; bare?: boolean }) {
  return (
    <div className={props.bare ? 'wall-lead' : 'wall-tools'} role="toolbar" aria-label={props.label}>
      {props.tools.map((t) => (
        <button key={t.key} type="button" aria-pressed={t.pressed} onClick={t.onClick}>
          <t.icon size={16} aria-hidden="true" />
          {t.label}
        </button>
      ))}
    </div>
  );
}
