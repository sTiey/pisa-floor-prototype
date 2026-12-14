import { describe, expect, test } from 'vitest';
import { matchImages } from './images';

describe('a folder of face photos matched to the shop\'s codes', () => {
  test('code-n, any case or extension; system files skipped; the rest said not to match', () => {
    const r = matchImages(['KT6012-1.jpg', 'kt6012-2.JPEG', 'AB 1.png', '.DS_Store', 'zz-1.jpg'], ['KT6012', 'ab 1']);
    expect(r.matched).toEqual([
      { name: 'KT6012-1.jpg', code: 'KT6012', face: 1 },
      { name: 'kt6012-2.JPEG', code: 'KT6012', face: 2 },
      { name: 'AB 1.png', code: 'ab 1', face: 1 },
    ]);
    expect(r.unmatched).toEqual([{ name: 'zz-1.jpg', reason: 'code' }]);
  });

  test('two photos for the same face: neither is guessed, both said why', () => {
    const r = matchImages(['KT6012.png', 'KT6012-1.jpg'], ['KT6012']);
    expect(r.matched).toEqual([]);
    expect(r.unmatched).toEqual([
      { name: 'KT6012.png', reason: 'twice' },
      { name: 'KT6012-1.jpg', reason: 'twice' },
    ]);
  });

  test('an iPhone HEIC, a TIFF or a GIF is named as a kind the system does not take (code review I6)', () => {
    expect(matchImages(['KT6012-1.HEIC', 'KT6012-2.tif', 'a.gif'], ['KT6012']).unmatched).toEqual([
      { name: 'KT6012-1.HEIC', reason: 'type' },
      { name: 'KT6012-2.tif', reason: 'type' },
      { name: 'a.gif', reason: 'type' },
    ]);
  });

  test('an underscore works like a dash', () => {
    expect(matchImages(['A1_3.webp'], ['A1']).matched).toEqual([{ name: 'A1_3.webp', code: 'A1', face: 3 }]);
  });
});
