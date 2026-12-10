/**
 * The quote's stills finished like a photograph (Tai 2026-12-10: the stills must look better than the
 * live view, a fixed middle-of-the-road grade, since every quote goes through it with no AI in between,
 * and a faint dark vignette). Works on the sRGB pixels of the picture already cut (RGBA, in place):
 *  - contrast: a gentle S-curve, mid grey kept where it is (blacks a little deeper, whites a little cleaner);
 *  - saturation: colours a little richer, greys kept grey (luma kept);
 *  - vignette: corners darker, the middle untouched, smooth all the way (an ellipse fitted to the picture).
 * No DOM, no three.js: tested in stillGrade.test.ts.
 */
export type Grade = {
  /** 0 = none, 1 = the full smoothstep S-curve. */
  contrast: number;
  /** 0 = none; 0.1 = colours 10 % further from their grey. */
  saturation: number;
  /** How much darker the very corners get (0..1). */
  vignette: number;
  /** Where the darkening starts, as a share of the way from the middle to a corner. */
  vignetteFrom: number;
};

export const STILL_GRADE: Grade = { contrast: 0.22, saturation: 0.08, vignette: 0.2, vignetteFrom: 0.35 };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function gradeStill(px: Uint8ClampedArray, w: number, h: number, g: Grade = STILL_GRADE): void {
  // the curve as a table: x + contrast * (smoothstep(x) - x)
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    curve[i] = (x + g.contrast * (smooth(0, 1, x) - x)) * 255;
  }
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    const dy = cy ? (y - cy) / cy : 0;
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      let r = curve[px[k]], gg = curve[px[k + 1]], b = curve[px[k + 2]];
      const l = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      r = l + (r - l) * (1 + g.saturation);
      gg = l + (gg - l) * (1 + g.saturation);
      b = l + (b - l) * (1 + g.saturation);
      const dx = cx ? (x - cx) / cx : 0;
      // 0 in the middle, 1 at a corner
      const d = Math.sqrt((dx * dx + dy * dy) / 2);
      const v = 1 - g.vignette * smooth(g.vignetteFrom, 1, d);
      px[k] = r * v;
      px[k + 1] = gg * v;
      px[k + 2] = b * v;
    }
  }
}
