import * as THREE from 'three';
import type { Pt } from '../engine/types';
import { PLINTH_M } from './workshop';

/*
 * The plan's drawing marks, laid on the floor as part of the 3D scene (not drawn over it): dimension
 * lines with ticks and extension lines, length labels, door swings. They tilt with the camera, walls
 * hide them like anything else, and every size that must stay readable (line width, text height,
 * clearances) is set in screen pixels each frame.
 */

const Y = 0.03; // just above the thickest tiles (default height)
/** Height of the workshop ground around the plan's base, for marks outside the walls. */
export const GROUND_Y = -PLINTH_M + 0.002;
/** Height of the base's top, where walls drawn as a plan lie. */
export const BASE_Y = 0.002;
const INK = '#0f172a', NAVY = '#1e3a5f', AMBER = '#f59e0b';
/** Where a drag cannot go: the app's danger red (--c-red-700). */
const RED = '#b42318';
const TEXT_PX = 22; // label height on screen
/** A length shows when its line is at least its label plus this much at each end, on screen. */
const LABEL_CLEAR_PX = 12;
/** Two labels keep at least twice this apart. */
const LABEL_GAP_PX = 2;
const LINE_PX = 1.4;
const TICK_PX = 11;

export interface DimSpec {
  key: string;
  a: Pt;
  b: Pt;
  /** +1: placed to the left of a->b (inside a counter-clockwise room); -1: to the right. */
  side: 1 | -1;
  /** Distance from a->b: millimetres plus screen pixels, so it keeps clear of things sized on screen. */
  mm: number;
  px: number;
  text: string;
  /** Draw the dimension line, ticks and extension lines; otherwise just the label. */
  line: boolean;
  /** Where the extension lines start (the room's real corners); a and b by default. */
  extA?: Pt;
  extB?: Pt;
  /** Label position along a->b, 0..1 (default the middle). */
  labelAt?: number;
  /** Left out when shorter than this on screen, unless active (default: its label plus LABEL_CLEAR_PX each end). */
  minPx?: number;
  active?: boolean;
  /** Height it lies at (m): the surface under it, so it sticks to the floor or the ground. */
  y?: number;
  /** Extension lines start this far out from extA / extB (past the wall), plus a few pixels. */
  extGapMm?: number;
}

export interface DoorSpec {
  key: string;
  /** Start of the gap on the room side of the wall, the direction the gap runs, and the way into the room. */
  hinge: Pt;
  along: Pt;
  into: Pt;
  widthMm: number;
  kind: 'door' | 'open' | 'window';
  active?: boolean;
  /** Height of the floor it is drawn on (m). */
  y?: number;
}

const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
/** A standing strip, 1 m tall from its foot, turned to face the camera each frame. */
const post = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
/**
 * The picked room's corner marks, as on a drafted perspective: a standing line up from each corner and a
 * little past it below, and both floor edges running on past it, so every corner crosses. Held at these
 * screen px whatever the tilt (the standing line is gone seen from straight above, as on a plan); each
 * fades out towards its free end; they grow out of the corner when a room is picked.
 */
const CORNER_UP_PX = 34, CORNER_DOWN_PX = 22, CORNER_RUN_PX = 24, CORNER_PX = 1.2, CORNER_GROW_MS = 260;

/** Opaque at 0, nothing at 1, along u (`alongU`) or v: the fading end of a corner mark (an alpha map). */
const fades = new Map<boolean, THREE.Texture>();
function fade(alongU: boolean): THREE.Texture {
  const hit = fades.get(alongU);
  if (hit) return hit;
  const n = 64;
  const c = document.createElement('canvas');
  c.width = alongU ? n : 1;
  c.height = alongU ? 1 : n;
  const g = c.getContext('2d')!;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = Math.round(255 * Math.pow(1 - t, 1.6));
    g.fillStyle = `rgb(${a},${a},${a})`;
    // a canvas's v runs bottom-up on a texture: row 0 is v = 1
    if (alongU) g.fillRect(i, 0, 1, 1);
    else g.fillRect(0, n - 1 - i, 1, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.userData.keep = true;
  fades.set(alongU, tex);
  return tex;
}
const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

const mat = (color: string, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });

/** A straight mark from a to b (plan mm), `px` wide on screen. */
class Line {
  mesh: THREE.Mesh;
  constructor(
    material: THREE.Material,
    public px = LINE_PX,
    private y = Y,
  ) {
    this.mesh = new THREE.Mesh(strip, material);
    this.mesh.renderOrder = 6;
  }
  set(a: Pt, b: Pt, mmPerPx: number) {
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    this.mesh.visible = L > 0.01;
    this.mesh.position.set(a.x / 1000, this.y, -a.y / 1000);
    this.mesh.rotation.y = Math.atan2(b.y - a.y, b.x - a.x);
    this.mesh.scale.set(L / 1000, 1, (this.px * mmPerPx) / 1000);
  }
}

const labelCache = new Map<string, { tex: THREE.Texture; aspect: number }>();
function labelTexture(text: string, active: boolean) {
  const key = `${text}|${active}`;
  const hit = labelCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const fs = 44, padX = 22, H = 72;
  const font = `600 ${fs}px Inter, "Noto Sans Thai", system-ui, sans-serif`;
  g.font = font;
  const W = Math.ceil(g.measureText(text).width + padX * 2);
  c.width = W;
  c.height = H;
  g.font = font;
  g.fillStyle = active ? NAVY : '#ffffff';
  g.strokeStyle = active ? NAVY : 'rgba(15,23,42,0.18)';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(1.5, 1.5, W - 3, H - 3, 16);
  g.fill();
  g.stroke();
  g.fillStyle = active ? '#ffffff' : INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.keep = true;
  const out = { tex, aspect: W / H };
  labelCache.set(key, out);
  return out;
}

interface DimParts {
  d: DimSpec;
  line?: Line;
  ticks?: [Line, Line];
  ext?: [Line, Line];
  label: THREE.Mesh;
  aspect: number;
}

interface DoorParts {
  d: DoorSpec;
  lines: { line: Line; a: Pt; b: Pt }[];
  pad: THREE.Mesh;
}

const arcPt = (d: DoorSpec, t: number): Pt => ({
  x: d.hinge.x + (d.into.x * Math.cos(t) + d.along.x * Math.sin(t)) * d.widthMm,
  y: d.hinge.y + (d.into.y * Math.cos(t) + d.along.y * Math.sin(t)) * d.widthMm,
});

/** Where a tap would put the extra in hand (the extras step): walls as amber lines, floors as an amber wash. */
export interface Spots {
  lines: { a: Pt; b: Pt }[];
  areas: Pt[][];
  y: number;
}

/** The room being shaped: its outline and holes, and the line an edge has snapped onto. */
export interface Outline {
  poly: Pt[];
  holes?: Pt[][];
  y: number;
  guide?: { axis: 'x' | 'y'; pos: number; lo: number; hi: number } | null;
  /** Letting go now joins two parts (two holes, a room closing on itself, a split taken out): amber and pulsing. */
  merging?: boolean;
  /** Where the floor comes or goes if the finger lets go now (counter-clockwise outlines): filled amber, pulsing. */
  joinArea?: Pt[][];
  /** Rooms beyond a shared wall that move with it: their new outlines, so the finger sees what else changes. */
  others?: Pt[][];
  /**
   * Dragged past what can be done (Tai 2026-12-12, like a game's red where a thing cannot go): the edge where the
   * finger wants it, a red line; and the rooms that stop it, washed and outlined red.
   */
  over?: { a: Pt; b: Pt; rooms: Pt[][] } | null;
}

export class Annotations {
  group = new THREE.Group();
  private dims: DimParts[] = [];
  private doors: DoorParts[] = [];
  private outline: { line: Line; a: Pt; b: Pt }[] = [];
  private wash: THREE.Mesh | null = null;
  private glow: { line: Line; a: Pt; b: Pt }[] = [];
  private corners: THREE.Mesh[] = [];
  private cornerPost: THREE.MeshBasicMaterial | null = null;
  private cornerRun: THREE.MeshBasicMaterial | null = null;
  private growAt = -Infinity;
  private mmPerPx = 10;
  private inkLine = mat(INK, 0.55);
  private inkExt = mat(INK, 0.3);
  private navyLine = mat(NAVY, 0.95);
  private othersWash = mat(NAVY, 0.1);
  /** The shaped outline while letting go would join: its own material, so the pulse touches nothing else. */
  private joinLine = mat(AMBER, 1);
  private joining = false;
  private joinFill: THREE.MeshBasicMaterial | null = null;
  private doorLine = mat(INK, 0.6);
  private doorActive = mat(AMBER, 1);
  private spotWash = mat(AMBER, 0.2);
  private redLine = mat(RED, 1);
  private redWash = mat(RED, 0.16);

  set(dims: DimSpec[], doors: DoorSpec[], outline: Outline | null = null, spots: Spots | null = null) {
    this.clear();
    if (spots) {
      const v2 = (p: Pt) => new THREE.Vector2(p.x / 1000, p.y / 1000);
      for (const P of spots.areas) {
        const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(v2))).rotateX(Math.PI / 2);
        g.scale(1, 1, -1);
        const m = new THREE.Mesh(g, this.spotWash);
        m.userData.temp = true;
        m.position.y = spots.y + 0.004;
        m.renderOrder = 6;
        this.group.add(m);
      }
      for (const l of spots.lines) {
        const line = new Line(this.doorActive, 4, spots.y + 0.006);
        this.outline.push({ line, a: l.a, b: l.b });
        this.group.add(line.mesh);
      }
    }
    if (outline && outline.poly.length >= 3) {
      // the room as the finger is shaping it: a light wash and a firm navy edge
      const v2 = (p: Pt) => new THREE.Vector2(p.x / 1000, p.y / 1000);
      const shape = new THREE.Shape(outline.poly.map(v2));
      shape.holes = (outline.holes ?? []).map((h) => new THREE.Path(h.map(v2)));
      const geo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
      geo.scale(1, 1, -1);
      const wash = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      wash.position.y = outline.y + 0.004;
      this.joining = !!outline.merging;
      if (this.joining && outline.joinArea?.length) {
        const fill = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
        this.joinFill = fill;
        for (const q of outline.joinArea) {
          const g = new THREE.ShapeGeometry(new THREE.Shape(q.map(v2))).rotateX(Math.PI / 2);
          g.scale(1, 1, -1);
          const m = new THREE.Mesh(g, fill);
          m.userData.temp = true;
          m.position.y = outline.y + 0.0055;
          m.renderOrder = 7;
          this.group.add(m);
        }
      }
      wash.renderOrder = 6;
      this.wash = wash;
      this.group.add(wash);
      for (const P of [outline.poly, ...(outline.holes ?? [])])
        for (let i = 0; i < P.length; i++) {
          const line = new Line(outline.merging ? this.joinLine : this.navyLine, outline.merging ? 3.4 : 2.6, outline.y + 0.005);
          this.outline.push({ line, a: P[i], b: P[(i + 1) % P.length] });
          this.group.add(line.mesh);
        }
      // the rooms that move along with it: a light wash and a thinner navy edge
      for (const P of outline.others ?? []) {
        const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(v2))).rotateX(Math.PI / 2);
        g.scale(1, 1, -1);
        const m = new THREE.Mesh(g, this.othersWash);
        m.userData.temp = true;
        m.position.y = outline.y + 0.004;
        m.renderOrder = 6;
        this.group.add(m);
        for (let i = 0; i < P.length; i++) {
          const line = new Line(this.navyLine, 1.8, outline.y + 0.005);
          this.outline.push({ line, a: P[i], b: P[(i + 1) % P.length] });
          this.group.add(line.mesh);
        }
      }
      // past what can be done: the rooms in the way, then the edge where the finger wants it
      const over = outline.over;
      if (over) {
        for (const P of over.rooms) {
          const g = new THREE.ShapeGeometry(new THREE.Shape(P.map(v2))).rotateX(Math.PI / 2);
          g.scale(1, 1, -1);
          const m = new THREE.Mesh(g, this.redWash);
          m.userData.temp = true;
          m.position.y = outline.y + 0.0045;
          m.renderOrder = 6;
          this.group.add(m);
          for (let i = 0; i < P.length; i++) {
            const line = new Line(this.redLine, 2.4, outline.y + 0.006);
            this.outline.push({ line, a: P[i], b: P[(i + 1) % P.length] });
            this.group.add(line.mesh);
          }
        }
        const line = new Line(this.redLine, 3.4, outline.y + 0.007);
        this.outline.push({ line, a: over.a, b: over.b });
        this.group.add(line.mesh);
      }
      // the line the edge has snapped onto: dashed amber, a little past both edges' ends
      const g = outline.guide;
      if (g) {
        const at = (c: number) => (g.axis === 'x' ? { x: c, y: g.pos } : { x: g.pos, y: c });
        for (let c = g.lo - 600; c < g.hi + 600; c += 300) {
          const line = new Line(this.doorActive, 1.6, outline.y + 0.006);
          this.outline.push({ line, a: at(c), b: at(Math.min(c + 150, g.hi + 600)) });
          this.group.add(line.mesh);
        }
      }
    }
    for (const d of dims) {
      const { tex, aspect } = labelTexture(d.text, !!d.active);
      // pulled toward the camera in depth, past the grey of a room not yet tiled (itself pulled -1/-4 over the floor):
      // a millimetre over it was not enough, the labels were there and tappable but drawn under it (2026-12-12)
      const label = new THREE.Mesh(square, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      label.renderOrder = 7;
      label.userData.dimKey = d.key;
      this.group.add(label);
      const parts: DimParts = { d, label, aspect };
      if (d.line) {
        const lm = d.active ? this.navyLine : this.inkLine;
        const y = d.y ?? Y;
        parts.line = new Line(lm, LINE_PX, y);
        parts.ticks = [new Line(lm, LINE_PX * 1.2, y), new Line(lm, LINE_PX * 1.2, y)];
        parts.ext = [new Line(this.inkExt, 1, y), new Line(this.inkExt, 1, y)];
        this.group.add(parts.line.mesh, ...parts.ticks.map((t) => t.mesh), ...parts.ext.map((t) => t.mesh));
      }
      this.dims.push(parts);
    }
    for (const d of doors) {
      const m = d.active ? this.doorActive : this.doorLine;
      const at = (p: Pt, k: Pt, s: number) => ({ x: p.x + k.x * s, y: p.y + k.y * s });
      const lines: DoorParts['lines'] = [];
      const add = (a: Pt, b: Pt, px: number) => {
        const line = new Line(m, px, d.y ?? Y);
        lines.push({ line, a, b });
        this.group.add(line.mesh);
      };
      const w = d.widthMm;
      const outline: Pt[] = [];
      if (d.kind === 'door') {
        // the leaf standing open and the arc it sweeps, as on an architect's plan
        add(d.hinge, at(d.hinge, d.into, w), 2.2);
        const N = 14;
        for (let i = 0; i < N; i++) add(arcPt(d, (i / N) * (Math.PI / 2)), arcPt(d, ((i + 1) / N) * (Math.PI / 2)), 1.2);
        outline.push(d.hinge, ...Array.from({ length: 11 }, (_, i) => arcPt(d, (i / 10) * (Math.PI / 2))));
      } else if (d.kind === 'window') {
        // a window, as on a plan: its two faces along the wall, the band in front of it to tap
        add(d.hinge, at(d.hinge, d.along, w), 2.2);
        add(at(d.hinge, d.into, 90), at(at(d.hinge, d.into, 90), d.along, w), 1.4);
        outline.push(d.hinge, at(d.hinge, d.along, w), at(at(d.hinge, d.along, w), d.into, 400), at(d.hinge, d.into, 400));
      } else {
        // an open gap: a dashed threshold line across it
        const dash = 120;
        for (let s = 0; s < w; s += dash * 2) add(at(d.hinge, d.along, s), at(d.hinge, d.along, Math.min(w, s + dash)), 1.6);
        outline.push(d.hinge, at(d.hinge, d.along, w), at(at(d.hinge, d.along, w), d.into, 400), at(d.hinge, d.into, 400));
      }
      // what a finger can tap: the swing, or a band across the gap
      const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x / 1000, p.y / 1000)));
      const geo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
      geo.scale(1, 1, -1); // plan y -> world -z
      const pad = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
      pad.position.y = d.y ?? Y;
      pad.userData.openingKey = d.key;
      this.group.add(pad);
      this.doors.push({ d, lines, pad });
    }
  }

  /**
   * Which lengths show: the one being edited always; the rest when the line is long enough on screen to hold its
   * label with LABEL_CLEAR_PX to spare at each end (or its own minPx), longest first, and not over a label already
   * shown. A set minimum of 110 px hid every length of a 4 x 3 m room on a 360 px phone, where the room is ~110 px
   * across, though the long sides' labels fit (2026-12-12); the short sides' still would land on them.
   */
  private fitLabels(mmPerPx: number, project: (x: number, y: number) => { x: number; y: number; ok: boolean }) {
    type Box = { c: { x: number; y: number }; u: { x: number; y: number }; hw: number; hh: number };
    const cands: { p: DimParts; len: number; box: Box }[] = [];
    for (const p of this.dims) {
      const { d } = p;
      const dx = d.b.x - d.a.x, dy = d.b.y - d.a.y;
      const L = Math.hypot(dx, dy) || 1;
      const n = { x: (-dy / L) * d.side, y: (dx / L) * d.side };
      const off = d.mm + d.px * mmPerPx;
      const f = d.labelAt ?? 0.5;
      const sa = project(d.a.x + n.x * off, d.a.y + n.y * off), sb = project(d.b.x + n.x * off, d.b.y + n.y * off);
      const sm = project(d.a.x + dx * f + n.x * off, d.a.y + dy * f + n.y * off);
      if (!sa.ok || !sb.ok || !sm.ok) continue;
      const len = Math.hypot(sb.x - sa.x, sb.y - sa.y);
      const w = TEXT_PX * p.aspect;
      if (!d.active && len < (d.minPx ?? w + 2 * LABEL_CLEAR_PX)) continue;
      const g = 1 / (len || 1);
      cands.push({ p, len: d.active ? Infinity : len, box: { c: sm, u: { x: (sb.x - sa.x) * g, y: (sb.y - sa.y) * g }, hw: w / 2 + LABEL_GAP_PX, hh: TEXT_PX / 2 + LABEL_GAP_PX } });
    }
    cands.sort((a, b) => b.len - a.len);
    const kept: Box[] = [], shown = new Set<DimParts>();
    // two turned rectangles overlap unless one of their four sides' directions separates them
    const apart = (a: Box, b: Box) =>
      [a.u, { x: -a.u.y, y: a.u.x }, b.u, { x: -b.u.y, y: b.u.x }].some((ax) => {
        const r = (q: Box) => q.hw * Math.abs(q.u.x * ax.x + q.u.y * ax.y) + q.hh * Math.abs(-q.u.y * ax.x + q.u.x * ax.y);
        return Math.abs((b.c.x - a.c.x) * ax.x + (b.c.y - a.c.y) * ax.y) > r(a) + r(b);
      });
    for (const c of cands) {
      if (!c.p.d.active && !kept.every((k) => apart(k, c.box))) continue;
      kept.push(c.box);
      shown.add(c.p);
    }
    return shown;
  }

  /** Re-place everything for the current view; `project` maps plan mm to screen px. */
  update(mmPerPx: number, project: (x: number, y: number) => { x: number; y: number; ok: boolean }) {
    const shownSet = this.fitLabels(mmPerPx, project);
    for (const p of this.dims) {
      const { d } = p;
      const dx = d.b.x - d.a.x, dy = d.b.y - d.a.y;
      const L = Math.hypot(dx, dy) || 1;
      const u = { x: dx / L, y: dy / L };
      const n = { x: -u.y * d.side, y: u.x * d.side };
      const off = d.mm + d.px * mmPerPx;
      const A = { x: d.a.x + n.x * off, y: d.a.y + n.y * off }, B = { x: d.b.x + n.x * off, y: d.b.y + n.y * off };
      const sa = project(A.x, A.y), sb = project(B.x, B.y);
      const shown = shownSet.has(p);
      p.label.visible = shown;
      for (const l of [p.line, ...(p.ticks ?? []), ...(p.ext ?? [])]) if (l) l.mesh.visible = shown;
      if (!shown) continue;
      if (p.line && p.ticks && p.ext) {
        p.line.set(A, B, mmPerPx);
        const t = (TICK_PX * mmPerPx) / 2;
        const diag = { x: (u.x + n.x) * Math.SQRT1_2, y: (u.y + n.y) * Math.SQRT1_2 };
        for (const [tick, q] of [[p.ticks[0], A], [p.ticks[1], B]] as const) tick.set({ x: q.x - diag.x * t, y: q.y - diag.y * t }, { x: q.x + diag.x * t, y: q.y + diag.y * t }, mmPerPx);
        for (const [ext, from, to] of [[p.ext[0], d.extA ?? d.a, A], [p.ext[1], d.extB ?? d.b, B]] as const) {
          // from just off the corner (past the wall: it lies on the ground), square to the dimension
          // line, to a little past it
          const k = (to.x - from.x) * n.x + (to.y - from.y) * n.y;
          const s = Math.sign(k) || 1;
          const gap = (d.extGapMm ?? 0) + 4 * mmPerPx;
          const start = { x: to.x - n.x * k + n.x * s * gap, y: to.y - n.y * k + n.y * s * gap };
          ext.set(start, { x: to.x + n.x * s * 8 * mmPerPx, y: to.y + n.y * s * 8 * mmPerPx }, mmPerPx);
        }
      }
      // the label lies on the floor along the line, turned so it never reads upside down
      const f = d.labelAt ?? 0.5;
      const M = { x: A.x + dx * f, y: A.y + dy * f };
      const flip = sb.x < sa.x;
      const h = (TEXT_PX * mmPerPx) / 1000;
      p.label.position.set(M.x / 1000, (d.y ?? Y) + 0.001, -M.y / 1000);
      p.label.rotation.y = Math.atan2(u.y, u.x) + (flip ? Math.PI : 0);
      p.label.scale.set(h * p.aspect, 1, h);
    }
    for (const p of this.doors) for (const { line, a, b } of p.lines) line.set(a, b, mmPerPx);
    for (const { line, a, b } of this.outline) line.set(a, b, mmPerPx);
    for (const { line, a, b } of this.glow) line.set(a, b, mmPerPx);
    this.mmPerPx = mmPerPx;
  }

  /**
   * The selected room (null: none), on its floor at height y: its outline and holes as a plain navy line,
   * and faint drafted corner marks (Tai 2026-12-08), grown out of the corners when `grow`. The floor hides
   * the part below a far corner; a near corner's shows past the slab, like an overshoot.
   */
  setGlow(rings: Pt[][] | null, y: number, grow = false) {
    for (const g of this.glow) this.group.remove(g.line.mesh);
    for (const c of this.corners) this.group.remove(c);
    this.glow = [];
    this.corners = [];
    if (grow && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.growAt = performance.now();
    this.cornerPost ??= new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.6, alphaMap: fade(false), depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.cornerRun ??= new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.6, alphaMap: fade(true), depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const grown = () => {
      const t = Math.min(1, (performance.now() - this.growAt) / CORNER_GROW_MS);
      return 1 - Math.pow(1 - t, 3);
    };
    const mark = (m: THREE.Mesh) => {
      m.renderOrder = 8;
      m.frustumCulled = false; // sized as it is drawn
      this.corners.push(m);
      this.group.add(m);
    };
    for (const poly of rings ?? [])
      poly.forEach((p, i) => {
        // standing: one strip up, one down (flipped), each fading away from the corner
        for (const dir of [1, -1]) {
          const c = new THREE.Mesh(post, this.cornerPost!);
          c.position.set(p.x / 1000, y, -p.y / 1000);
          c.scale.set(0.001, 0.001, 1);
          c.onBeforeRender = (_r, _s, cam) => {
            const dx = cam.position.x - c.position.x, dz = cam.position.z - c.position.z;
            const across = Math.hypot(dx, dz), d = Math.hypot(across, cam.position.y - y);
            // a standing metre shows as (across / d) of a lying one: stretch it back to its screen length
            const m = this.mmPerPx / 1000 / Math.max(across / (d || 1), 0.2);
            const len = dir > 0 ? Math.min(CORNER_UP_PX * m, 1.5) : Math.min(CORNER_DOWN_PX * m, 1);
            c.scale.set((CORNER_PX * this.mmPerPx) / 1000, dir * len * grown(), 1);
            c.rotation.y = Math.atan2(dx, dz);
            c.updateMatrixWorld();
          };
          mark(c);
        }
        // lying: both edges that meet here run on past the corner
        for (const q of [poly[(i + poly.length - 1) % poly.length], poly[(i + 1) % poly.length]]) {
          const r = new THREE.Mesh(strip, this.cornerRun!);
          r.position.set(p.x / 1000, y, -p.y / 1000);
          r.rotation.y = Math.atan2(p.y - q.y, p.x - q.x);
          r.scale.set(0.001, 1, 0.001);
          r.onBeforeRender = () => {
            r.scale.set(((CORNER_RUN_PX * this.mmPerPx) / 1000) * grown(), 1, (CORNER_PX * this.mmPerPx) / 1000);
            r.updateMatrixWorld();
          };
          mark(r);
        }
      });
    for (const poly of rings ?? [])
      poly.forEach((a, i) => {
        const line = new Line(this.navyLine, 2.4, y);
        line.mesh.renderOrder = 8;
        this.glow.push({ line, a, b: poly[(i + 1) % poly.length] });
        this.group.add(line.mesh);
      });
  }

  /** Pulses the joining outline; true while there is something to pulse (the view keeps drawing). */
  pulse(ms: number): boolean {
    const growing = this.corners.length > 0 && ms - this.growAt < CORNER_GROW_MS + 50;
    if (!this.joining || !this.wash) return growing;
    const k = 0.5 + 0.5 * Math.sin(ms / 140);
    this.joinLine.opacity = 0.55 + 0.45 * k;
    if (this.joinFill) this.joinFill.opacity = 0.3 + 0.45 * k;
    return true;
  }

  hasMarks() {
    return this.dims.length > 0 || this.doors.length > 0;
  }

  /** What a ray from the finger hits first: a length label or a door. */
  pick(ray: THREE.Raycaster): { kind: 'dim' | 'opening'; key: string } | null {
    const targets = [...this.dims.filter((p) => p.label.visible).map((p) => p.label), ...this.doors.map((p) => p.pad)];
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return null;
    const o = hit.object.userData;
    return o.dimKey ? { kind: 'dim', key: o.dimKey as string } : { kind: 'opening', key: o.openingKey as string };
  }

  /** What `pick` can hit, each with the object drawn for it: the length labels shown and the door swings. */
  marks(): { kind: 'dim' | 'opening'; key: string; obj: THREE.Object3D }[] {
    return [
      ...this.dims.filter((p) => p.label.visible).map((p) => ({ kind: 'dim' as const, key: p.label.userData.dimKey as string, obj: p.label })),
      ...this.doors.map((p) => ({ kind: 'opening' as const, key: p.pad.userData.openingKey as string, obj: p.pad })),
    ];
  }

  clear() {
    for (const p of this.dims) (p.label.material as THREE.Material).dispose();
    for (const p of this.doors) {
      p.pad.geometry.dispose();
      (p.pad.material as THREE.Material).dispose();
    }
    if (this.wash) {
      this.wash.geometry.dispose();
      (this.wash.material as THREE.Material).dispose();
      this.wash = null;
      this.joining = false;
      this.joinFill?.dispose();
      this.joinFill = null;
    }
    // the shaped-floor fills are made afresh on every set: free their geometry
    for (const c of this.group.children) if (c instanceof THREE.Mesh && c.userData.temp) c.geometry.dispose();
    this.group.clear();
    for (const g of this.glow) this.group.add(g.line.mesh);
    for (const c of this.corners) this.group.add(c);
    this.dims = [];
    this.doors = [];
    this.outline = [];
  }
}

/**
 * Walls drawn as on a 2D CAD plan: both faces of every wall as crisp dark lines, the wall between
 * them paper white, a sheet with no thickness on the ground beside the floors' base. Nothing stands
 * up, so the floor gets all the light and all the attention.
 */
export class PlanWalls {
  group = new THREE.Group();
  private lines: { line: Line; a: Pt; b: Pt }[] = [];
  private ink = mat(INK, 0.4);
  private poche = new THREE.MeshBasicMaterial({ color: '#fbfbfc', toneMapped: false, side: THREE.DoubleSide });

  /** Wall footprints: outlines (counter-clockwise) with their holes, plan mm. */
  set(parts: { outer: Pt[]; holes: Pt[][] }[]) {
    this.clear();
    const v = (p: Pt) => new THREE.Vector2(p.x / 1000, p.y / 1000);
    const shapes = parts.map(({ outer, holes }) => {
      const s = new THREE.Shape(outer.map(v));
      s.holes = holes.map((h) => new THREE.Path(h.map(v)));
      return s;
    });
    if (shapes.length) {
      const geo = new THREE.ShapeGeometry(shapes).rotateX(Math.PI / 2);
      geo.scale(1, 1, -1); // plan y -> world -z
      const fill = new THREE.Mesh(geo, this.poche);
      fill.position.y = GROUND_Y;
      fill.renderOrder = 5;
      this.group.add(fill);
    }
    for (const ring of parts.flatMap((p) => [p.outer, ...p.holes]))
      ring.forEach((a, i) => {
        const line = new Line(this.ink, 1.4, GROUND_Y + 0.001);
        this.lines.push({ line, a, b: ring[(i + 1) % ring.length] });
        this.group.add(line.mesh);
      });
  }

  update(mmPerPx: number) {
    if (!this.group.visible) return;
    for (const { line, a, b } of this.lines) line.set(a, b, mmPerPx);
  }

  clear() {
    for (const c of this.group.children) if (c instanceof THREE.Mesh && c.geometry !== strip) c.geometry.dispose();
    this.group.clear();
    this.lines = [];
  }
}
