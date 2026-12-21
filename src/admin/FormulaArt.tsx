import { CalendarClock, Hammer, PackagePlus, PaintBucket, PaintRoller, Palette, ReceiptText, ShowerHead, Truck, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/*
 * Line drawings for the prices and formulas page (Tai 2026-12-14: "can it have icons, pictures or line drawings?"):
 * each value shows the thing it prices. Drawn on Lucide's 24 grid with its stroke, so the drawings made here and the
 * icons borrowed from it read as one set.
 */

export type ArtName =
  | 'spare'
  | 'validity'
  | 'adhesive'
  | 'grout'
  | 'skirting'
  | 'transition'
  | 'delivery'
  | 'colors'
  | 'tileSmall'
  | 'tileBig'
  | 'grouting'
  | 'large'
  | 'herringbone'
  | 'diagonal'
  | 'screed'
  | 'remove'
  | 'waterproof'
  | 'waterproofMaterial'
  | 'minimum'
  | 'wet'
  | 'slat'
  | 'sheet'
  | 'paint'
  | 'plaster'
  | 'paper'
  | 'corner'
  | 'panelGlue'
  | 'primer';

const ICON: Partial<Record<ArtName, LucideIcon>> = {
  spare: PackagePlus,
  validity: CalendarClock,
  grout: PaintBucket,
  delivery: Truck,
  colors: Palette,
  remove: Hammer,
  waterproof: PaintRoller,
  minimum: ReceiptText,
  wet: ShowerHead,
  paint: PaintRoller,
  primer: PaintBucket,
};

const zig = (y: number) => `M3 ${y}l4.5-3 4.5 3 4.5-3 4.5 3`;

const DRAWN: Partial<Record<ArtName, ReactNode>> = {
  // ribs of a slatted board side by side, on their back
  slat: <path d="M3 21h18M4.5 3h2.5v18M4.5 3v18M10.7 3h2.6v18M10.7 3v18M17 3h2.5v18M17 3v18" />,
  // a big panel and the edge of the next, a nail of adhesive behind
  sheet: <path d="M3 3h11v18H3zM17 3h4v18h-4M6 7l5 5M6 12l5 5" />,
  // a trowel over a wall
  plaster: <path d="M3 6h18v6H3zM12 12v3.5a2.5 2.5 0 0 0 5 0M4 17.5c2-1.2 3.5 1 5.5 0M4 21c3-1.5 5 1 8 0s5-1 8 0" />,
  // a roll of wallpaper, a length of it hanging
  paper: <path d="M4 6a2.5 2.5 0 0 1 5 0v15h11V6a2.5 2.5 0 0 0-2.5-2.5h-11M4 6v2h5M12.5 9.5h4M12.5 13.5h4" />,
  // the strip over a corner where two tiled sides meet
  corner: <path d="M12 3v15M12 3L4 6v15l8-3 8 3V6zM9.5 4v15M14.5 4v15" />,
  // a tube of adhesive, its nozzle up
  panelGlue: <path d="M8 9h8v12H8zM10 9l1-6h2l1 6M8 13h8M8 17h8" />,
  // a bag of tile adhesive: folded top, a label
  adhesive: <path d="M6.5 4h11l1.5 3.5V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7.5zM5 7.5h14M9.5 12.5h5M10.5 15.5h3" />,
  // the foot of a wall, the skirting strip along it, the floor
  skirting: <path d="M5 3v16h16M5 12.5h3.5V19M12.5 19v2M17 19v2" />,
  // two floors meet at a doorway, a strip between them
  transition: <path d="M2.5 7h7.5v10H2.5M2.5 12l5-5M2.5 17l7.5-7.5M6 17l4-4M14 7h7.5v10H14M10.5 5.5h3v13h-3z" />,
  // tiles up to 30 cm long, and longer
  tileSmall: <path d="M4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3zM9 3v18M15 3v18M3 9h18M3 15h18" />,
  tileBig: <path d="M4.5 3h15A1.5 1.5 0 0 1 21 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3zM12 3v18M3 12h18" />,
  // four tiles, the joints between them filled
  grouting: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1" />
      <path d="M12 4v16M4 12h16" strokeDasharray="0.5 2.5" />
    </>
  ),
  // a big tile beside a small one
  large: (
    <>
      <rect x="3" y="2.5" width="11" height="19" rx="1.5" />
      <rect x="16.5" y="16" width="5" height="5" rx="1" />
    </>
  ),
  herringbone: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d={`${zig(9)}${zig(14)}${zig(19)}`} />
    </>
  ),
  diagonal: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M3 12l9-9M3 21L21 3M12 21l9-9M12 3l9 9M3 3l18 18M3 12l9 9" />
    </>
  ),
  // a tile laid on a bed of sand and cement over an uneven floor
  screed: (
    <>
      <rect x="3" y="4.5" width="18" height="3.5" rx="1" />
      <path d="M3 18.5c2.5-2 4.5 1.5 7 0s4.5-2 7 .5 3 1 4 .5" />
      <path d="M6.5 12h.01M11 13.5h.01M15.5 12h.01M19 14h.01M8.5 15.5h.01M14 16h.01" strokeWidth="2.2" />
    </>
  ),
  // the floor and the foot of the wall coated, water kept out
  waterproofMaterial: <path d="M4 4v16h16M7 4v13h13M16.5 4.5c1.4 1.7 2.1 2.8 2.1 3.8a2.1 2.1 0 0 1-4.2 0c0-1 .7-2.1 2.1-3.8z" />,
};

/** One drawing in its soft tile; `small` for a chip or a list. */
export function Art(props: { name: ArtName; small?: boolean }) {
  const Icon = ICON[props.name];
  const size = props.small ? 16 : 24;
  return (
    <span className={props.small ? 'adm-art small' : 'adm-art'} aria-hidden="true">
      {Icon ? (
        <Icon size={size} strokeWidth={1.5} />
      ) : (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          {DRAWN[props.name]}
        </svg>
      )}
    </span>
  );
}
