import { createLucideIcon } from 'lucide-react';

/*
 * Icons Lucide does not have, drawn the Lucide way (Tai 2026-12-08: every icon in the app is Lucide; one
 * it lacks is drawn to look like one): a 24 grid, 2 px stroke, round ends and joins, kept inside 2..22.
 */

/** A doorway with no leaf: the door-open icon's frame, empty. */
export const Doorway = createLucideIcon('doorway', [
  ['path', { d: 'M2 20h20', key: 'doorway-floor' }],
  ['path', { d: 'M6 20V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v14', key: 'doorway-frame' }],
]);

/** A flight of stairs, seen from the side. */
export const Stairs = createLucideIcon('stairs', [['path', { d: 'M3 20h5v-5h5v-5h5V5h3', key: 'stairs-steps' }]]);
