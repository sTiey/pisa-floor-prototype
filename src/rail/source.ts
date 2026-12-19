import { validDesign, type RailDesign, type RailKind } from './design';
import { SAMPLE_DESIGNS } from './samples';

/*
 * The one door between this page and Pisa's stair and balcony designer (spec 2026-12-19 stair-balcony §4, §8, §9): the
 * customer's designs, the way out to the designer and what comes back. Until this page is part of the Pisa app the
 * designer is a stand-in (rail-mock.html) and the designs are samples; joining the app changes this file alone.
 * Going out is a real page load, so the plan must be saved first (App.tsx does).
 */

const MINE = 'pisa-rail:designs', OUT = 'pisa-rail:out', BACK = 'pisa-rail:back', TRIP = 'pisa-rail:trip';

const read = (s: Storage, key: string): unknown => {
  try {
    return JSON.parse(s.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};
const write = (s: Storage, key: string, v: unknown) => {
  try {
    s.setItem(key, JSON.stringify(v));
  } catch {
    // storage full or shut: the trip still goes, it only brings nothing back
  }
};

const mine = (store: Storage): RailDesign[] => {
  const v = read(store, MINE);
  return Array.isArray(v) ? v.filter(validDesign) : [];
};

/** The customer's designs of a kind, newest first. */
export const listDesigns = (kind: RailKind, store: Storage = localStorage): RailDesign[] =>
  [...mine(store), ...SAMPLE_DESIGNS].filter((d) => d.itemType === kind).sort((a, b) => b.savedAt.localeCompare(a.savedAt));

/** What the designer is opened for: the piece on the plan being changed, or (none) a new one to put down. */
export interface Trip {
  kind: RailKind;
  pieceId?: string;
}
/** What the designer is told: the kind, the design to open (a new one: none), where to come back to. */
export interface DesignerOrder {
  kind: RailKind;
  design?: RailDesign;
  back: string;
}

export function openDesigner(trip: Trip, design?: RailDesign): void {
  write(sessionStorage, TRIP, trip);
  write(sessionStorage, OUT, { kind: trip.kind, design, back: location.href } satisfies DesignerOrder);
  sessionStorage.removeItem(BACK);
  location.assign(new URL('rail-mock.html', document.baseURI).href);
}

/** Back on this page: what the trip was for and the design it brought, if any. Read once, then gone. */
export function takeReturned(session: Storage = sessionStorage, store: Storage = localStorage): { trip: Trip; design: RailDesign | null } | null {
  const trip = read(session, TRIP) as Trip | null, design = read(session, BACK);
  for (const k of [TRIP, OUT, BACK]) session.removeItem(k);
  if (!trip || (trip.kind !== 'stair' && trip.kind !== 'balcony')) return null;
  if (!validDesign(design) || design.itemType !== trip.kind) return { trip, design: null };
  write(store, MINE, [design, ...mine(store).filter((d) => d.id !== design.id)].slice(0, 30));
  return { trip, design };
}

// ---- the designer's side (the stand-in page)
export const takeOrder = (): DesignerOrder | null => read(sessionStorage, OUT) as DesignerOrder | null;
/** Where to go back to: this site only. */
const home = (o: DesignerOrder | null): string => {
  try {
    const u = new URL(o?.back ?? '', location.href);
    if (o?.back && u.origin === location.origin) return u.href;
  } catch {
    // no usable address: the page's own front
  }
  return new URL('./', location.href).href;
};
export function goBack(order: DesignerOrder | null, design?: RailDesign): void {
  if (design) write(sessionStorage, BACK, design);
  location.assign(home(order));
}
