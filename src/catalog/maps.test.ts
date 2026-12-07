import { describe, expect, it } from 'vitest';
import { products } from './demo';

// every image under public/textures, as the paths the browser asks for
const served = new Set(Object.keys(import.meta.glob('/public/textures/**/*.jpg')).map((k) => k.replace(/^\/public/, '')));

describe('material images', () => {
  const withMaps = products.filter((p) => p.maps);

  it('the three woods and two marbles use the prepared images', () => {
    expect(withMaps.map((p) => p.id).sort()).toEqual(['a-grey-marble-6060', 'a-oak-20120', 'b-teak-1590', 'b-walnut-20120', 'c-white-marble-6060']);
  });

  it('every image a product names is in public/', () => {
    for (const p of withMaps)
      for (const url of [p.maps!.color, p.maps!.normal, p.maps!.roughness]) expect(served.has(url), `${p.id} ${url}`).toBe(true);
  });
});
