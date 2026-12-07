/** sRGB 0..255 -> linear light 0..1. */
export const linearOf = (srgb255: number): number => {
  const c = srgb255 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/**
 * Exposure for a floor whose average colour has linear brightness `albedo` (0..1): metered on the
 * product, the way a photographer exposes for it. Light floors get less, so their lit part stays
 * below where the tone curve flattens it (a white marble at 1.2 lost its veins in the light and the
 * column's shadow read as a stain; 0.75 fixed it). Dark floors get more, so they do not sink.
 */
export function exposureFor(albedo: number): number {
  const e = 0.62 * Math.max(albedo, 1e-3) ** -0.4;
  return Math.min(1.4, Math.max(0.7, e));
}
