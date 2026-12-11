import { describe, expect, it } from 'vitest';
import { setsOf } from './pisaRailBuild';

describe('a run of the app onto the calculators', () => {
  it('a 3 m balcony front: one side, 2.72 m, its 20 slots filled round and oval, 2 mid posts, both end posts', () => {
    const at = (x: number) => ({ x, y: 0, foot: 0 });
    const [set] = setsOf({ kind: 'balcony', nodes: [at(70), at(2930)], closed: false });
    const parts = set.segs.flatMap((s) => s.parts);
    expect(set.segs[0].o).toBeCloseTo(2.72, 6);
    // the oval takes 2 slots (pisa-patterns slotOf): every slot of the span is filled
    const n = (code: string) => parts.filter((p) => p.code === code).length;
    expect(n('KN-003RD') + 2 * n('KN-75DLE')).toBe(20);
    expect(n('KN-75DLE')).toBeGreaterThan(0);
    expect(parts.filter((p) => p.pieceId === 'mid_post')).toHaveLength(2);
    expect(parts.filter((p) => p.pieceId.startsWith('post_')).map((p) => p.pieceId)).toEqual(['post_bot', 'post_top']);
  });

  it('a run round a corner: a post at each start, both on the last side, none twice', () => {
    const nodes = [{ x: 0, y: 0, foot: 0 }, { x: 2000, y: 0, foot: 0 }, { x: 2000, y: -1500, foot: 0 }];
    const posts = setsOf({ kind: 'balcony', nodes, closed: false }).map((s) => s.segs.flatMap((g) => g.parts).filter((p) => p.pieceId.startsWith('post_')).length);
    expect(posts).toEqual([1, 2]);
  });
});
