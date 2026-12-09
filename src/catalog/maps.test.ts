import { describe, expect, it } from 'vitest';
import { products } from './demo';

// every image under public/textures, as the paths the browser asks for
const served = new Set(Object.keys(import.meta.glob('/public/textures/**/*.jpg')).map((k) => k.replace(/^\/public/, '')));

describe('material images', () => {
  const withMaps = products.filter((p) => p.maps);

  it('every product uses real material images (Tai 2026-12-09)', () => {
    expect(products.filter((p) => !p.maps).map((p) => p.id)).toEqual([]);
  });

  it('every image a product names is in public/', () => {
    for (const p of withMaps)
      for (const url of [p.maps!.color, p.maps!.normal, p.maps!.roughness]) expect(served.has(url), `${p.id} ${url}`).toBe(true);
  });
});
