import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyFit, fitView, type Insets } from './fit';

const W = 375, H = 812;
const room = { minX: 0, maxX: 4200, minY: 0, maxY: 3400 };

/** Screen positions of the floor corners (plus the dimension margin) after fitting. */
function cornersOnScreen(dir: THREE.Vector3, insets: Insets, box = room) {
  const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 100);
  const f = fitView(box, { fovDeg: 40, aspect: W / H, heightPx: H, dir, insets, marginM: 1 });
  applyFit(cam, f, W, H);
  const m = 1000; // the margin around the floor the labels use
  const pts = [
    [box.minX - m, box.minY - m],
    [box.maxX + m, box.minY - m],
    [box.maxX + m, box.maxY + m],
    [box.minX - m, box.maxY + m],
  ];
  return pts.map(([x, y]) => {
    const v = new THREE.Vector3(x / 1000, 0, -y / 1000).project(cam);
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H };
  });
}

const inside = (p: { x: number; y: number }, insets: Insets) => {
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.x).toBeLessThanOrEqual(W);
  expect(p.y).toBeGreaterThanOrEqual(insets.top);
  expect(p.y).toBeLessThanOrEqual(H - insets.bottom);
};

describe('fitView', () => {
  const room3d = new THREE.Vector3(-0.38, 0.8, 0.95).normalize();
  const top = new THREE.Vector3(0, 1, 0.001).normalize();

  it('fits the longest room there may be (100 m) on a phone, arrows and all (Tai 2026-12-08: its ends ran off the screen)', () => {
    const insets = { top: 72, bottom: 176 };
    const box = { minX: 0, maxX: 100_000, minY: 0, maxY: 3000 };
    const pad = { left: 90, right: 90, top: 90, bottom: 90 };
    const f = fitView(box, { fovDeg: 40, aspect: W / H, heightPx: H, dir: top, insets, marginM: 0.25, padPx: pad });
    const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 5000);
    applyFit(cam, f, W, H);
    for (const [x, y] of [[0, 0], [100_000, 0], [100_000, 3000], [0, 3000]]) {
      const v = new THREE.Vector3(x / 1000, 0, -y / 1000).project(cam);
      const sx = ((v.x + 1) / 2) * W;
      expect(sx).toBeGreaterThanOrEqual(pad.left - 1);
      expect(sx).toBeLessThanOrEqual(W - pad.right + 1);
    }
  });

  it('keeps the floor between the top bar and the bottom bar', () => {
    const insets = { top: 72, bottom: 150 };
    for (const p of cornersOnScreen(room3d, insets)) inside(p, insets);
  });

  it('moves the floor up when a sheet covers the lower half', () => {
    const insets = { top: 72, bottom: H / 2 };
    for (const p of cornersOnScreen(room3d, insets)) inside(p, insets);
  });

  it('keeps the asked pixels free at the screen edges for marks drawn outside the walls', () => {
    const insets = { top: 72, bottom: 150 };
    const padPx = { left: 96, right: 72, top: 72, bottom: 96 };
    const plan = new THREE.Vector3(-0.12, 1, 0.36).normalize();
    const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 100);
    applyFit(cam, fitView(room, { fovDeg: 40, aspect: W / H, heightPx: H, dir: plan, insets, marginM: 0, padPx }), W, H);
    for (const [x, y] of [[room.minX, room.minY], [room.maxX, room.minY], [room.maxX, room.maxY], [room.minX, room.maxY]]) {
      const v = new THREE.Vector3(x / 1000, 0, -y / 1000).project(cam);
      const sx = ((v.x + 1) / 2) * W, sy = ((1 - v.y) / 2) * H;
      expect(sx).toBeGreaterThanOrEqual(padPx.left - 1);
      expect(sx).toBeLessThanOrEqual(W - padPx.right + 1);
      expect(sy).toBeGreaterThanOrEqual(insets.top + padPx.top - 1);
      expect(sy).toBeLessThanOrEqual(H - insets.bottom - padPx.bottom + 1);
    }
  });

  it('fits a long narrow room seen from above', () => {
    const insets = { top: 72, bottom: 150 };
    for (const p of cornersOnScreen(top, insets, { minX: 0, maxX: 12000, minY: 0, maxY: 2000 })) inside(p, insets);
  });
});
