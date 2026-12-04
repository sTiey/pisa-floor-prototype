/**
 * A length typed by a person, in mm. Numbers above 30 are centimetres off a tape measure ("420"),
 * smaller ones are metres ("4.20"). A comma is read as the decimal point.
 */
export function parseLength(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const v = Number(t);
  if (!Number.isFinite(v) || v <= 0) return null;
  return Math.round(v > 30 ? v * 10 : v * 1000);
}

/** Offsets and small sizes (columns, doors): a whole number is centimetres ("20" = 20 cm), a decimal is metres. 0 is allowed. */
export function parseShort(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const v = Number(t);
  if (!Number.isFinite(v) || v < 0) return null;
  return Math.round(t.includes('.') ? v * 1000 : v * 10);
}
