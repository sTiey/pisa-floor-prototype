import { T } from '../text';
import type { Change } from './formulaForm';

/** A latitude or longitude as typed: a number in range, undefined when blank, 'bad' otherwise (UX review 2). */
export function readCoord(text: string, kind: 'lat' | 'lng'): number | undefined | 'bad' {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^-?\d+(\.\d+)?$/.test(t)) return 'bad';
  const v = Number(t);
  return Math.abs(v) <= (kind === 'lat' ? 90 : 180) ? v : 'bad';
}

type Place = { kind: 'none' } | { kind: 'place'; lat: number; lng: number } | { kind: 'bad' } | { kind: 'short' };

const pair = (a: string, b: string): Place => {
  const lat = readCoord(a, 'lat'), lng = readCoord(b, 'lng');
  return typeof lat === 'number' && typeof lng === 'number' ? { kind: 'place', lat, lng } : { kind: 'bad' };
};

/**
 * The shop's place in one field (Tai 2026-12-14: an owner does not know two numbers): "lat, lng", or a Google Maps
 * link as its address bar or share box writes it. A short share link (maps.app.goo.gl) holds no place until opened.
 */
export function readPlace(text: string): Place {
  const t = text.trim();
  if (!t) return { kind: 'none' };
  if (/goo\.gl\//i.test(t)) return { kind: 'short' };
  const num = '(-?\\d+(?:\\.\\d+)?)';
  // the shop's pin (!3d…!4d…) before the map's centre (@…): a centre is wherever the map was scrolled to (UX review 2026-12-14)
  const at = t.match(new RegExp(`!3d${num}!4d${num}`)) ?? t.match(new RegExp(`[?&](?:q|ll|query)=${num},${num}`)) ?? t.match(new RegExp(`@${num},${num}`));
  if (at) return pair(at[1], at[2]);
  const two = t.match(new RegExp(`^${num}\\s*[,\\s]\\s*${num}$`));
  return two ? pair(two[1], two[2]) : { kind: 'bad' };
}

/** Leaving the place field: a place saved, blank takes it off (null), a short link refused with what to do instead. */
export function placeChange(text: string, opened: string): Change<{ lat: number; lng: number } | null> {
  if (text.trim() === opened.trim()) return { kind: 'none' };
  const p = readPlace(text);
  if (p.kind === 'none') return opened.trim() ? { kind: 'save', value: null } : { kind: 'none' };
  if (p.kind === 'short') return { kind: 'bad', why: T.admin.shopForm.shortLink };
  return p.kind === 'place' ? { kind: 'save', value: { lat: p.lat, lng: p.lng } } : { kind: 'bad' };
}

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

/** Thai phone numbers, as people write them: 9 digits (a landline) or 10 (a mobile), +66 in front for either; commas between several. Blank = none. */
export function phoneChange(text: string, opened: string): Change<string> {
  const t = text.trim();
  if (t === opened.trim()) return { kind: 'none' };
  if (!t) return { kind: 'save', value: '' };
  const ok = t.split(',').every((part) => {
    if (!/^[\d\s+()-]+$/.test(part.trim())) return false;
    const d = part.replace(/\D/g, '');
    return part.trim().startsWith('+66') ? d.length === 10 || d.length === 11 : d.length === 9 || d.length === 10;
  });
  return ok ? { kind: 'save', value: t } : { kind: 'bad' };
}

/** A LINE ID: letters, digits, . _ - and an @ in front for an official account; "LINE" or "ID:" in front taken off. Blank = none. */
export function lineChange(text: string, opened: string): Change<string> {
  const raw = text.trim();
  if (/lin\.ee\//i.test(raw)) return { kind: 'bad', why: T.admin.shopForm.lineShortLink };
  // a LINE link (line.me/R/ti/p/@id or ~id) gives its ID
  const link = raw.match(/line\.me\/(?:R\/)?ti\/p\/(%40|@|~)?([a-z0-9._-]+)/i);
  const t = link ? `${link[1] === '@' || link[1] === '%40' ? '@' : ''}${link[2]}` : raw.replace(/^(line\s*(id)?|id)\s*[:：]?\s*/i, '');
  if (t === opened.trim()) return { kind: 'none' };
  if (!t) return { kind: 'save', value: '' };
  return /^@?[a-z0-9._-]{3,20}$/i.test(t) ? { kind: 'save', value: t } : { kind: 'bad' };
}

/** A text the shop writes (its name, its address): kept trimmed; a required one refuses blank. */
export function textChange(text: string, opened: string, required: boolean, max = 160): Change<string> {
  const t = text.trim();
  if (t === opened.trim()) return { kind: 'none' };
  if (!t && required) return { kind: 'bad' };
  return { kind: 'save', value: t.slice(0, max) };
}

/** A feature added once, trimmed. */
export function addFeature(list: string[], text: string): string[] {
  const t = text.trim().slice(0, 40);
  return !t || list.some((f) => f.toLowerCase() === t.toLowerCase()) ? list : [...list, t];
}
