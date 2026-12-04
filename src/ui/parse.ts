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
