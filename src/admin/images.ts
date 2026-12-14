/*
 * A folder of face photos matched to the shop's codes by file name (spec 2026-12-12 §8): `<code>-<face>`,
 * `<code>_<face>` or just `<code>` (face 1); .jpg .jpeg .png .webp, any case. Every other picture is listed
 * with why it was left out (code review I6): a kind the system does not take, no product of that code, or
 * two pictures for one face. Hidden system files (.DS_Store) are ignored.
 */

const PHOTO = /\.(jpe?g|png|webp)$/i;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export type Skip = 'type' | 'code' | 'twice';

export function matchImages(names: string[], codes: string[]): { matched: { name: string; code: string; face: number }[]; unmatched: { name: string; reason: Skip }[] } {
  const byCode = new Map(codes.map((c) => [norm(c), c]));
  const found: { name: string; code: string; face: number }[] = [];
  const unmatched: { name: string; reason: Skip }[] = [];
  for (const name of names) {
    if (name.startsWith('.')) continue;
    if (!PHOTO.test(name)) {
      unmatched.push({ name, reason: 'type' });
      continue;
    }
    const stem = name.replace(PHOTO, '');
    const m = /^(.*?)[-_](\d+)$/.exec(stem);
    const numbered = m ? byCode.get(norm(m[1])) : undefined;
    const code = numbered ?? byCode.get(norm(stem));
    if (!code) unmatched.push({ name, reason: 'code' });
    else found.push({ name, code, face: numbered ? Number(m![2]) : 1 });
  }
  const key = (x: { code: string; face: number }) => `${x.code}#${x.face}`;
  const twice = new Set(found.filter((x, i) => found.findIndex((y) => key(y) === key(x)) !== i).map(key));
  return {
    matched: found.filter((x) => !twice.has(key(x))),
    unmatched: [...unmatched, ...found.filter((x) => twice.has(key(x))).map((x) => ({ name: x.name, reason: 'twice' as const }))],
  };
}
