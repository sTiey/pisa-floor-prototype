import type { Look, TextureRecipe } from './types';

/* How a product with no photo is drawn: the form's picture as it is typed, and the server's when it is saved. */

/** A stable number from a code: picks one of a look's colour sets. */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const PALETTE: Record<Look, TextureRecipe[]> = {
  wood: [
    { kind: 'wood', light: '#c9a57a', dark: '#8c623d', rings: 9 },
    { kind: 'wood', light: '#a87b55', dark: '#6b4428', rings: 8 },
    { kind: 'wood', light: '#d8c3a0', dark: '#a3825a', rings: 10 },
  ],
  stone: [
    { kind: 'marble', base: '#eeece8', vein: '#9a9aa0', veins: 3 },
    { kind: 'marble', base: '#d9d2c4', vein: '#a3927a', veins: 2 },
    { kind: 'marble', base: '#bdbab4', vein: '#e2e0dc', veins: 3 },
  ],
  plain: [
    { kind: 'cement', base: '#d9d6cf', spread: 0.05 },
    { kind: 'cement', base: '#a9a7a2', spread: 0.06 },
    { kind: 'cement', base: '#e9e3d6', spread: 0.04 },
  ],
};

/** Colours named in a product's name (Thai or English), lightest first: the drawn look takes the first it finds. */
const NAMED: { words: RegExp; wood: [string, string]; stone: [string, string]; plain: string }[] = [
  { words: /ดำ|black|nero|นีโร|เนโร|ถ่าน|charcoal|anthracite/i, wood: ['#4a3a2e', '#2b211a'], stone: ['#26272a', '#d9d9d6'], plain: '#2f3033' },
  { words: /น้ำตาล|brown|walnut|วอลนัท|chocolate|ช็อกโกแลต|mocha/i, wood: ['#8a5f3e', '#5a3a24'], stone: ['#7a5b44', '#b9a28a'], plain: '#7d6250' },
  { words: /เทาเข้ม|dark ?gr[ae]y|graphite/i, wood: ['#7c7468', '#504a42'], stone: ['#6c6d6f', '#a9aaac'], plain: '#6f7072' },
  { words: /เทา|gr[ae]y|silver|เงิน|cement|ซีเมนต์|concrete/i, wood: ['#a39b8f', '#7a7369'], stone: ['#a7a7a5', '#d4d4d2'], plain: '#a9a8a4' },
  { words: /เบจ|beige|ครีม|cream|sand|ทราย|ivory|งาช้าง|travertin/i, wood: ['#d6bf98', '#b0946c'], stone: ['#dccdb0', '#b8a27e'], plain: '#ddd2bd' },
  { words: /ขาว|white|bianco|snow|หิมะ/i, wood: ['#e4d8c4', '#c2b298'], stone: ['#f1efea', '#a9a9ae'], plain: '#ecebe6' },
];

/** The drawn look of a product without photos: its colour from its name when the name says one, else one of its look's sets picked by its code (UX review 4). */
export function textureFor(look: Look, code: string, name = ''): TextureRecipe {
  const c = NAMED.find((n) => n.words.test(name));
  if (!c) return PALETTE[look][hash(code) % PALETTE[look].length];
  if (look === 'wood') return { kind: 'wood', light: c.wood[0], dark: c.wood[1], rings: 9 };
  if (look === 'stone') return { kind: 'marble', base: c.stone[0], vein: c.stone[1], veins: 3 };
  return { kind: 'cement', base: c.plain, spread: 0.05 };
}
