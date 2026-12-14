// @ts-expect-error: the app's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The look is tokens only (Tai 2026-12-12: "UX/UI as a token design, it is buggy"): outside `:root` in styles.css
 * no colour, type size or weight, corner radius, layer, duration or curve may be written as a bare value. A new rule
 * that needs one adds a token to `:root` (or uses one there), so the next change is made in one place.
 */
const read = (path: string) => (readFileSync(new URL(path, import.meta.url), 'utf8') as string).replace(/\/\*[\s\S]*?\*\//g, '');
const css = read('./styles.css');
const root = /^:root \{\n[\s\S]*?\n\}\n/m.exec(css);
// the back office's sheet (spec 2026-12-12 §12) uses the same tokens and has no :root of its own
const admin = read('./admin/admin.css');
const rules = (root ? css.slice(0, root.index) + css.slice(root.index + root[0].length) : css) + '\n' + admin;

/** Every `prop: value` of these properties, with its line, outside :root. */
function decls(props: RegExp): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  rules.split('\n').forEach((l: string, i: number) => {
    for (const m of l.matchAll(new RegExp(`(?<![\\w-])(${props.source}):\\s*([^;}]+)`, 'g'))) out.push({ line: i + 1, text: `${m[1]}: ${m[2].trim()}` });
  });
  return out;
}
const bad = (list: { line: number; text: string }[], ok: (v: string) => boolean) => list.filter((d) => !ok(d.text.slice(d.text.indexOf(':') + 1).trim())).map((d) => d.text);
/** a value's parts outside calc(...) */
const outsideCalc = (v: string) => v.replace(/calc\([^()]*(\([^()]*\)[^()]*)*\)/g, '');

describe('styles are tokens only', () => {
  it('has a :root of tokens, and the back office sheet adds none of its own', () => {
    expect(root).not.toBeNull();
    expect(admin).not.toMatch(/:root/);
  });

  it('writes no colour as a value (hex, rgb with numbers): a --c-* or rgb(var(--*-rgb) / a)', () => {
    expect(rules.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(rules.match(/rgba?\(\s*\d[^)]*\)/g) ?? []).toEqual([]);
  });

  it('writes type sizes and weights as tokens', () => {
    expect(bad(decls(/font-size/), (v) => v.startsWith('var(--fs-') || v === 'inherit' || v === '100%')).toEqual([]);
    expect(bad(decls(/font-weight/), (v) => v.startsWith('var(--fw-') || v === 'inherit' || v === 'normal')).toEqual([]);
  });

  it('writes corner radii as tokens (0 and inherit allowed; numbers inside calc with a token)', () => {
    expect(bad(decls(/border-radius|border-[a-z]+-[a-z]+-radius/), (v) => outsideCalc(v).replace(/var\([^)]*\)/g, '').split(/\s+/).filter(Boolean).every((w) => w === '0' || w === 'inherit'))).toEqual([]);
  });

  it('writes layers as tokens', () => {
    expect(bad(decls(/z-index/), (v) => v.startsWith('var(--z-') || v === 'auto')).toEqual([]);
  });

  it('writes durations and curves as tokens (motion)', () => {
    const motion = decls(/transition(?:-[a-z-]+)?|animation(?:-[a-z-]+)?/);
    // no 0.2s, 160ms … and no ease-out, linear, cubic-bezier(…) of its own
    expect(bad(motion, (v) => !/(?<![\w.-])\d*\.?\d+m?s\b/.test(v.replace(/var\([^)]*\)/g, '')))).toEqual([]);
    expect(bad(motion, (v) => !/(?<![\w-])(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)(?![\w-])|cubic-bezier|steps\(/.test(v.replace(/var\([^)]*\)/g, '')))).toEqual([]);
  });
});
