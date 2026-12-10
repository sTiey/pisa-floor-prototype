import { describe, expect, it } from 'vitest';
import { PAGE_MARGIN, pageSlices } from './quotePdf';

describe('pageSlices', () => {
  const H = 1200;

  it('a short page is one page', () => {
    expect(pageSlices([100, 300], 900, H)).toEqual([[0, 900]]);
  });

  it('cuts between blocks, at the last one that fits, and covers the page with no gap or overlap', () => {
    const cuts = [0, 400, 900, 1100, 1500, 2000, 2300];
    const s = pageSlices(cuts, 2600, H);
    expect(s[0]).toEqual([0, 1100]); // first page room 1200 - 36
    expect(s[0][0]).toBe(0);
    expect(s[s.length - 1][1]).toBe(2600);
    for (let i = 1; i < s.length; i++) expect(s[i][0]).toBe(s[i - 1][1]);
    for (const [a, b] of s.slice(1)) expect(b - a).toBeLessThanOrEqual(H - 2 * PAGE_MARGIN);
    for (const [, b] of s.slice(0, -1)) expect(cuts).toContain(b);
  });

  it('a block taller than half a page is cut where the page is full, never left looping', () => {
    const s = pageSlices([0, 50], 5000, H);
    expect(s[0]).toEqual([0, H - PAGE_MARGIN]);
    expect(s[s.length - 1][1]).toBe(5000);
    expect(s.length).toBeLessThan(10);
  });
});
