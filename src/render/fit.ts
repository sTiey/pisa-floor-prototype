import * as THREE from 'three';

/** Screen pixels covered by bars and sheets above and below the 3D view. */
export interface Insets {
  top: number;
  bottom: number;
}

export interface Fit {
  target: THREE.Vector3;
  position: THREE.Vector3;
  /** Pixels to shift the picture so its centre sits in the middle of the uncovered band. */
  offsetY: number;
}

/**
 * Camera that shows the whole floor (plan box in mm, plus `marginM` around it for the dimension
 * labels) inside the band left between the bars, looking along `dir` (unit vector from the room).
 * It moves in until a corner touches the band's edge, so the room is as large as it can be.
 */
export function fitView(
  box: { minX: number; maxX: number; minY: number; maxY: number },
  o: { fovDeg: number; aspect: number; heightPx: number; dir: THREE.Vector3; insets: Insets; marginM: number; padPx?: { left: number; right: number; top: number; bottom: number }; solid?: { points: THREE.Vector3[]; at: THREE.Vector3 } },
): Fit {
  // pixels kept free inside the band, for marks drawn a set number of pixels outside the walls
  const pad = o.padPx ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const m = o.marginM * 1000;
  const cx = (box.minX + box.maxX) / 2000, cz = -(box.minY + box.maxY) / 2000;
  // (`solid`: these points to fit round this one instead of the box on the floor: a wall)
  const target = o.solid?.at ?? new THREE.Vector3(cx, 0, cz);
  const offsetY = (o.insets.bottom - o.insets.top) / 2;
  const H = o.heightPx, W = H * o.aspect;
  const corners = o.solid?.points ?? [
    [box.minX - m, box.minY - m],
    [box.maxX + m, box.minY - m],
    [box.maxX + m, box.maxY + m],
    [box.minX - m, box.maxY + m],
  ].map(([x, y]) => new THREE.Vector3(x / 1000, 0, -y / 1000));
  const cam = new THREE.PerspectiveCamera(o.fovDeg, o.aspect, 0.05, 1e6);
  const top = Math.min(o.insets.top, H * 0.4), bottom = Math.min(o.insets.bottom, H * 0.6);
  const fits = (dist: number) => {
    applyFit(cam, { target, position: target.clone().addScaledVector(o.dir, dist), offsetY }, W, H);
    return corners.every((c) => {
      const v = c.clone().project(cam);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
      return v.z < 1 && x >= pad.left && x <= W - pad.right && y >= top + pad.top && y <= H - bottom - pad.bottom;
    });
  };
  // the far end of the search grows until the floor fits: a fixed 200 m left a 100 m room (the longest
  // there may be) running off a phone's sides
  let lo = 0.5, hi = 200;
  while (!fits(hi) && hi < 20_000) [lo, hi] = [hi, hi * 2];
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return { target, position: target.clone().addScaledVector(o.dir, hi * 1.02), offsetY };
}

export function applyFit(cam: THREE.PerspectiveCamera, f: Fit, widthPx: number, heightPx: number) {
  cam.position.copy(f.position);
  cam.lookAt(f.target);
  cam.setViewOffset(widthPx, heightPx, 0, f.offsetY, widthPx, heightPx);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
