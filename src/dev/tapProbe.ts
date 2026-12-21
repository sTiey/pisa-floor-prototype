import * as THREE from 'three';
import { edgeCount, roomEdge } from '../plan/poly';
import { savePlan } from '../plan/storage';
import type { Plan, PlanRoom } from '../plan/types';
import type { FloorScene } from '../render/scene';
import { roomAnchor } from '../ui/cardPlace';
import { markCoachSeen } from '../ui/coachSeen';
import { areaPx, hitShares, inscribedPx, OFF, type HitMap } from '../ui/tapMetrics';
import { stairOf } from '../engine/stair';
import { NOT_THE_VIEW, tapKinds, tapTarget, targetId } from '../ui/tapTarget';
import { classify, hitId, nameOf, type DomFacts } from './domTarget';
import { tapPlan, type TapPlanName } from './tapPlans';

/**
 * The tap audit's probe (dev only, `window.__tap`): what a tap anywhere on the screen lands on, decided by
 * the browser for the page (`elementFromPoint`) and by the app's own `tapTarget` for the 3D view; the tap
 * map that makes, and its numbers (`tapMetrics`). Driven by `scripts/tap-audit.mjs`.
 */

/** What the app tells the probe about the screen it shows. */
export interface TapProbeState {
  scene: FloorScene | null;
  step: number;
  plan: Plan;
  room: PlanRoom;
  pad: boolean;
  coach: boolean;
  sel: { kind: string; id: string } | null;
  edgeSel: number | null;
  roomCard: boolean;
  sheet: string | null;
  menu: boolean;
}

type Rect = { x: number; y: number; w: number; h: number };
export interface Target {
  id: string;
  layer: 'dom' | '3d';
  rect: Rect;
  aim: { x: number; y: number };
}
export interface TargetResult extends Target {
  /** Screen a tap on it lands on (px²). */
  areaPx: number;
  /** The widest circle inside that area (px): the finger room it really has. */
  inscribedPx: number;
  /** What a tap right at its middle lands on. */
  atAim: string;
  /** Share of taps aimed at its middle (sigma per axis) that land on it. */
  pHit: number;
  /** Where the rest land, most first (at most 3). */
  others: { id: string; p: number }[];
  /** Seen, but a tap lands on it over less than a tenth of what is drawn. */
  blocked: boolean;
  /** Its middle is in the top quarter of the screen: a stretch for a thumb, one-handed. */
  top25: boolean;
  /** The same, as Chromium on a phone takes the touch: pulled to a button within PULL_PX. */
  pulled: { atAim: string; pHit: number; others: { id: string; p: number }[] };
}
export interface ScreenResult {
  w: number;
  h: number;
  step: number;
  sigmaPx: number;
  targets: TargetResult[];
  /** Page surfaces that take a tap and do nothing (px²). */
  dead: { id: string; areaPx: number }[];
  /** Drawn, but wholly under a panel: not counted as there to tap. */
  hidden: string[];
  /** How long the map took (not part of the result: it differs run to run). */
  ms: number;
}

const TARGET_SEL = 'button, a[href], input, select, textarea, [role="button"], [role="slider"], [role="tab"], [role="option"]';
/** A surface's name: the element just under one of these, or a card. */
const CONTAINERS = new Set(['app', 'stage', 'dock', 'topbar']);

let get: (() => TapProbeState) | null = null;
let last: { map: HitMap; targets: TargetResult[] } | null = null;
let ids = new WeakMap<Element, string>();

const r1 = (v: number) => Math.round(v * 10) / 10;
const p3 = (v: number) => Math.round(v * 1000) / 1000;
/**
 * How near a button (px, from its box) a touch that lands on a panel's own surface is taken by it, in Chromium
 * on a phone ("touch adjustment"): measured 2026-12-10 in Edge's phone mode: pulled at 9.5, not at 10, the same
 * for every touch size sent (0 to 20 px); a disabled button pulls too. The 3D view is not pulled: its canvas
 * has a click handler (scene.ts), so Chromium counts it as something that takes taps itself (before that, a
 * tap on an arrow beside a card went to the card's delete button).
 */
const PULL_PX = 10;
/** A cell the browser may pull: on a panel's surface (or the first-run guide), not on the 3D view or a button. */
const pullable = (id: string) => id.startsWith('dead:') || id === 'coach';
/** Where in a pixel the map reads (see measure). */
const OFFSET = { x: 0.37, y: 0.29 };

/**
 * The part of an element a person can see: its box cut to the screen and to every scrolling or clipping box
 * round it; null when that is nothing, or it is hidden (screen-reader only, aria-hidden, invisible, faded out).
 */
function shown(el: Element): Rect | null {
  if (el.closest('.sr-only, [aria-hidden="true"]') || getComputedStyle(el).visibility === 'hidden') return null;
  let o = 1;
  for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
  if (o <= 0.05) return null;
  const b = el.getBoundingClientRect();
  let x0 = Math.max(0, b.left), y0 = Math.max(0, b.top), x1 = Math.min(innerWidth, b.right), y1 = Math.min(innerHeight, b.bottom);
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const c = e.getBoundingClientRect();
    x0 = Math.max(x0, c.left);
    y0 = Math.max(y0, c.top);
    x1 = Math.min(x1, c.right);
    y1 = Math.min(y1, c.bottom);
  }
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** A box cut to the screen; null if none of it is on it. */
function onScreen(r: Rect): Rect | null {
  const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(innerWidth, r.x + r.w), y1 = Math.min(innerHeight, r.y + r.h);
  return x1 >= x0 && y1 >= y0 && (x1 > x0 || y1 > y0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/**
 * Where a person aims at something: the middle of what they see of it (`prefer`, a room's pin, if that shows).
 * When the middle is under a panel: the centre of the points of a 7 x 7 grid over the box where `sees` holds,
 * or the one of them nearest it if that centre does not show; null if none shows (all hidden).
 */
function aimAt(r: Rect, sees: (x: number, y: number) => boolean, prefer?: { x: number; y: number }): { x: number; y: number } | null {
  // read where the map reads (OFFSET), so the aim and the map agree on which side of an edge it is
  const shows = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < innerWidth - 1 && p.y < innerHeight - 1 && sees(p.x + OFFSET.x, p.y + OFFSET.y);
  const mid = prefer ?? { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  if (shows(mid)) return mid;
  const pts: { x: number; y: number }[] = [];
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) pts.push({ x: r.x + ((i + 0.5) / 7) * r.w, y: r.y + ((j + 0.5) / 7) * r.h });
  const ok = pts.filter(shows);
  if (!ok.length) return null;
  const c = { x: ok.reduce((a, p) => a + p.x, 0) / ok.length, y: ok.reduce((a, p) => a + p.y, 0) / ok.length };
  return shows(c) ? c : ok.reduce((a, b) => (Math.hypot(b.x - c.x, b.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? b : a));
}

function surfaceOf(el: Element): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    if (e.classList.contains('float-card')) return 'float-card';
    const up = e.parentElement;
    if (!up || [...up.classList].some((c) => CONTAINERS.has(c))) return e.classList[0] ?? e.tagName.toLowerCase();
  }
  return 'page';
}

function factsAt(el: Element | null): DomFacts & { target: (NonNullable<DomFacts['target']> & { el?: Element }) | null } {
  if (!el) return { coach: false, pill: null, target: null, view: false, surface: 'off' };
  const pill = el.closest('.step-pill');
  const row = pill?.querySelector('.dashes')?.getBoundingClientRect();
  const t = el.closest(TARGET_SEL);
  return {
    coach: !!el.closest('.coach'),
    pill: row ? { left: row.left, width: row.width, steps: pill!.querySelectorAll('.dashes button').length } : null,
    target: t
      ? { el: t, name: nameOf({ label: t.getAttribute('aria-label'), title: t.getAttribute('title'), text: t.textContent }), disabled: (t as HTMLButtonElement).disabled || t.getAttribute('aria-disabled') === 'true' }
      : null,
    view: !!el.closest('.stage') && !el.closest(NOT_THE_VIEW),
    surface: surfaceOf(el),
  };
}

/** What a tap at (x, y) lands on: a page element, or what the app's own decision gives on the 3D view. */
function resolve(x: number, y: number): string {
  const f = factsAt(document.elementFromPoint(x, y));
  const h = classify(f, x);
  if (h.kind !== 'view') return (h.kind === 'dom' || h.kind === 'disabled') && !f.pill && f.target?.el && ids.get(f.target.el) ? ids.get(f.target.el)! : hitId(h);
  const s = get!();
  if (!s.scene) return 'none';
  return targetId(tapTarget(s.scene, { step: s.step, plan: s.plan, room: s.room, pad: s.pad, coach: s.coach }, x, y));
}

/** Things drawn but wholly under a panel at the last look: not counted as there to tap. */
let hidden: string[] = [];

/** Everything a person can see to tap: page buttons, and on the 3D view its marks, rooms and (plan step) the picked room's walls. */
function targets(): Target[] {
  const s = get!();
  const out: Target[] = [];
  ids = new WeakMap();
  hidden = [];
  const seen = new Map<string, number>();
  const add = (t: Omit<Target, 'aim'>, sees: (x: number, y: number) => boolean, el?: Element, prefer?: { x: number; y: number }) => {
    // off the screen: not there to tap (and not "hidden under a panel" either)
    const rect = onScreen(t.rect);
    if (!rect) return;
    const n = (seen.get(t.id) ?? 0) + 1;
    seen.set(t.id, n);
    const id = n > 1 ? `${t.id}#${n}` : t.id;
    const a = aimAt(rect, sees, prefer);
    if (!a) return void hidden.push(id);
    if (el) ids.set(el, id);
    out.push({ ...t, id, rect: { x: r1(rect.x), y: r1(rect.y), w: r1(rect.w), h: r1(rect.h) }, aim: { x: r1(a.x), y: r1(a.y) } });
  };
  for (const el of document.querySelectorAll(TARGET_SEL)) {
    const rect = shown(el);
    if (!rect) continue;
    const mine = (x: number, y: number) => {
      const e = document.elementFromPoint(x, y);
      return !!e && (e === el || el.contains(e));
    };
    const pill = el.closest('.step-pill');
    if (pill) {
      const all = [...pill.querySelectorAll('.dashes button')];
      add({ id: `dom:step:${all.indexOf(el)}`, layer: 'dom', rect }, (x, y) => !!document.elementFromPoint(x, y)?.closest('.step-pill'));
      continue;
    }
    const f = factsAt(el);
    add({ id: hitId(classify({ ...f, pill: null, view: false }, 0)), layer: 'dom', rect }, mine, el);
  }
  const scene = s.scene;
  // only what can answer a tap now (tapKinds: e.g. with the number pad up, only the arrows)
  const kinds = new Set<string>(tapKinds(s));
  if (!scene || kinds.has('coach')) return out;
  // a point of the 3D view a person can see: no panel or card over it
  const onView = (x: number, y: number) => factsAt(document.elementFromPoint(x, y)).view;
  const stairIds = new Set(s.plan.rooms.flatMap((r) => r.obstacles.filter((o) => stairOf(o)).map((o) => o.id)));
  for (const m of scene.tapMarks()) {
    const kind = m.kind === 'obstacle' && kinds.has('stair') && stairIds.has(m.key) ? 'stair' : m.kind;
    if (kinds.has(kind)) add({ id: `${kind}:${m.key}`, layer: '3d', rect: m.rect }, onView);
  }
  const host = document.querySelector('.canvas-host')!.getBoundingClientRect();
  const at = (x: number, y: number) => {
    const p = scene.project(x, y, 0.02);
    return p.ok ? { x: host.left + p.x, y: host.top + p.y } : null;
  };
  const box = (pts: ({ x: number; y: number } | null)[]): Rect | null => {
    const q = pts.filter((p): p is { x: number; y: number } => !!p);
    if (!q.length) return null;
    const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  };
  for (const room of kinds.has('room') ? s.plan.rooms : []) {
    const rect = box(room.poly.map((p) => at(p.x, p.y)));
    const a = roomAnchor(room.poly, room.holes ?? []);
    // its floor where no panel covers it: aimed at its pin if that shows, else the nearest of it that does
    if (rect) add({ id: `room:${room.id}`, layer: '3d', rect }, (x, y) => onView(x, y) && scene.pickRoom(x, y) === room.id, undefined, at(a.x, a.y) ?? undefined);
  }
  if (kinds.has('edge'))
    for (let i = 0; i < edgeCount(s.room); i++) {
      const e = roomEdge(s.room, i);
      const rect = box([at(e.a.x, e.a.y), at(e.b.x, e.b.y)]);
      const mid = at(e.a.x + (e.t.x * e.len) / 2, e.a.y + (e.t.y * e.len) / 2);
      if (rect) add({ id: `edge:${i}`, layer: '3d', rect }, onView, undefined, mid ?? undefined);
    }
  return out;
}

/**
 * Where to tap to land on a target, as a person who misses once tries again: its aim if a tap there lands on
 * it, else the nearest point of its box (and 24 px round) that does; null if none. The scripts use it to reach
 * a situation; that the aim missed is in the measured numbers.
 */
function spot(id: string): { x: number; y: number; atAim: boolean } | null {
  const t = targets().find((x) => x.id === id);
  if (!t) return null;
  if (resolve(t.aim.x + OFFSET.x, t.aim.y + OFFSET.y) === id) return { x: t.aim.x + OFFSET.x, y: t.aim.y + OFFSET.y, atAim: true };
  let best: { x: number; y: number } | null = null, d = Infinity;
  for (let y = t.rect.y - 24; y <= t.rect.y + t.rect.h + 24; y += 2)
    for (let x = t.rect.x - 24; x <= t.rect.x + t.rect.w + 24; x += 2) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const e = Math.hypot(x - t.aim.x, y - t.aim.y);
      if (e < d && resolve(x + OFFSET.x, y + OFFSET.y) === id) [best, d] = [{ x, y }, e];
    }
  return best && { x: best.x + OFFSET.x, y: best.y + OFFSET.y, atAim: false };
}

function measure(o: { step: number; sigmaPx: number }): ScreenResult {
  const t0 = performance.now();
  const list = targets();
  const w = innerWidth, h = innerHeight, step = o.step;
  const cw = Math.ceil(w / step), ch = Math.ceil(h / step);
  const idx = new Map<string, number>();
  const names: string[] = [];
  const index = (id: string) => {
    let k = idx.get(id);
    if (k === undefined) {
      k = names.length;
      names.push(id);
      idx.set(id, k);
    }
    return k;
  };
  list.forEach((t) => index(t.id));
  const cells = new Int32Array(cw * ch);
  // each cell is read a fixed part of a pixel off its centre: a finger lands anywhere within a pixel, and a
  // point on whole pixels can sit exactly on a seam between two triangles of a 3D pad, which a ray misses;
  // a last column or row the screen only half covers is read inside the screen (elementFromPoint rounds)
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) cells[j * cw + i] = index(resolve(Math.min(i * step + step / 2 + OFFSET.x, w - 1), Math.min(j * step + step / 2 + OFFSET.y, h - 1)));
  const map: HitMap = { w, h, step, cells, ids: names };
  // the same screen as Chromium on a phone takes a touch: a touch on a panel's surface within PULL_PX of a
  // button goes to the button (its "touch adjustment", PULL_PX)
  const buttons = list.filter((t) => t.layer === 'dom').map((t) => ({ k: idx.get(t.id)!, r: t.rect }));
  const isButton = new Set(buttons.map((b) => b.k));
  /** What a touch at (x, y) that the exact decision gives `k` ends on: the nearest button within reach, if not one already. */
  const pull = (x: number, y: number, k: number) => {
    if (isButton.has(k) || !pullable(names[k])) return k;
    let best = k, d = Infinity;
    for (const b of buttons) {
      const dx = Math.max(b.r.x - x, 0, x - (b.r.x + b.r.w)), dy = Math.max(b.r.y - y, 0, y - (b.r.y + b.r.h));
      if (Math.max(dx, dy) < PULL_PX && Math.hypot(dx, dy) < d) [best, d] = [b.k, Math.hypot(dx, dy)];
    }
    return best;
  };
  const pulledMap: HitMap = { ...map, cells: cells.map((c, n) => pull((n % cw) * step + step / 2 + OFFSET.x, Math.floor(n / cw) * step + step / 2 + OFFSET.y, c)) };
  const score = (m: HitMap, t: Target, k: number) => {
    const shares = hitShares(m, t.aim, o.sigmaPx);
    const others = [...shares]
      .filter(([id]) => id !== k)
      .sort((a, b) => b[1] - a[1] || (a[0] === OFF ? 'off' : names[a[0]]).localeCompare(b[0] === OFF ? 'off' : names[b[0]]))
      .slice(0, 3)
      .map(([id, p]) => ({ id: id === OFF ? 'off' : names[id], p: p3(p) }))
      .filter((x) => x.p > 0);
    return { pHit: p3(shares.get(k) ?? 0), others };
  };
  const results: TargetResult[] = list.map((t) => {
    const k = idx.get(t.id)!;
    const area = areaPx(map, k);
    const atAim = resolve(t.aim.x + OFFSET.x, t.aim.y + OFFSET.y);
    const pulledAt = names[pull(t.aim.x + OFFSET.x, t.aim.y + OFFSET.y, index(atAim))];
    return {
      ...t,
      areaPx: area,
      inscribedPx: inscribedPx(map, k),
      atAim,
      ...score(map, t, k),
      blocked: area < 0.1 * t.rect.w * t.rect.h,
      top25: t.aim.y < h * 0.25,
      pulled: { atAim: pulledAt, ...score(pulledMap, t, k) },
    };
  });
  const dead = names
    .map((id, k) => ({ id, areaPx: id.startsWith('dead:') ? areaPx(map, k) : 0 }))
    .filter((d) => d.areaPx > 0)
    .sort((a, b) => b.areaPx - a.areaPx || a.id.localeCompare(b.id));
  last = { map, targets: results };
  return { w, h, step, sigmaPx: o.sigmaPx, targets: results, dead, hidden: [...hidden], ms: Math.round(performance.now() - t0) };
}

/** The tap map over the screen, for a picture: a tint per target, its borders dark, each aim a dot with its name. */
function overlay(on: boolean) {
  document.getElementById('tap-overlay')?.remove();
  if (!on || !last) return;
  const { map, targets: ts } = last;
  const c = document.createElement('canvas');
  c.id = 'tap-overlay';
  c.width = map.w;
  c.height = map.h;
  Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: `${map.w}px`, height: `${map.h}px`, zIndex: '2147483647', pointerEvents: 'none' });
  const g = c.getContext('2d')!;
  const cw = Math.ceil(map.w / map.step), ch = Math.ceil(map.h / map.step);
  const hue = (s: string) => [...s].reduce((a, ch2) => (a * 31 + ch2.charCodeAt(0)) >>> 0, 7) % 360;
  for (let j = 0; j < ch; j++)
    for (let i = 0; i < cw; i++) {
      const id = map.ids[map.cells[j * cw + i]];
      if (id === 'none') continue;
      const edge = (i + 1 < cw && map.cells[j * cw + i + 1] !== map.cells[j * cw + i]) || (j + 1 < ch && map.cells[(j + 1) * cw + i] !== map.cells[j * cw + i]);
      g.fillStyle = edge ? 'rgba(0,0,0,0.85)' : id.startsWith('dead:') ? 'rgba(120,120,120,0.35)' : `hsla(${hue(id)},85%,50%,0.38)`;
      g.fillRect(i * map.step, j * map.step, map.step, map.step);
    }
  g.font = '10px sans-serif';
  for (const t of ts) {
    g.fillStyle = t.atAim === t.id ? '#111' : '#d00';
    g.beginPath();
    g.arc(t.aim.x, t.aim.y, 3, 0, Math.PI * 2);
    g.fill();
    g.fillText(t.id.slice(0, 18), t.aim.x + 5, t.aim.y - 4);
  }
  document.body.appendChild(c);
}

/** Resolves once what can be tapped has held still for 400 ms (cards and the camera ease into place). */
async function settle(maxMs = 6000) {
  // the web fonts change the width of every label, so the size of buttons and bars: measure with them in
  await document.fonts.ready;
  const t0 = performance.now();
  let was = '', since = performance.now();
  for (;;) {
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const now = JSON.stringify(targets().map((t) => [t.id, Math.round(t.rect.x), Math.round(t.rect.y), Math.round(t.rect.w), Math.round(t.rect.h)]));
    if (now !== was) {
      was = now;
      since = performance.now();
    } else if (performance.now() - since > 400) return;
    if (performance.now() - t0 > maxMs) throw new Error('tap probe: the screen did not hold still');
  }
}

function state() {
  const s = get!();
  const rooms = Object.fromEntries(s.plan.rooms.map((r) => [r.id, r.name]));
  return { step: s.step, sel: s.sel, edgeSel: s.edgeSel, roomId: s.room.id, roomCard: s.roomCard, sheet: s.sheet, pad: s.pad, menu: s.menu, rooms };
}

/** Turn the view (dev only, through the scene's orbit controls): tilt from straight down (deg), round the target (deg), and distance ×zoom. */
function camera(o: { tiltDeg?: number; zoom?: number; turnDeg?: number }) {
  const sc = get!().scene as unknown as { controls: { target: THREE.Vector3; maxPolarAngle: number; update(): void }; camera: THREE.PerspectiveCamera };
  const { controls, camera: cam } = sc;
  const off = cam.position.clone().sub(controls.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  if (o.tiltDeg !== undefined) sph.phi = Math.min(THREE.MathUtils.degToRad(o.tiltDeg), controls.maxPolarAngle);
  if (o.zoom !== undefined) sph.radius *= o.zoom;
  if (o.turnDeg !== undefined) sph.theta += THREE.MathUtils.degToRad(o.turnDeg);
  cam.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  controls.update();
}

/** Each wall piece's height as drawn now, mm (dev only: watching walls step out of the way). */
function wallHeights(): number[] {
  return ((get!().scene as unknown as { walls: { h: number }[] }).walls ?? []).map((w) => Math.round(w.h * 1000));
}

/** Put a test plan in this browser's storage (the guide marked seen); the caller reloads. */
function plan(name: TapPlanName, o: { tiles?: boolean | 'unset'; coach?: boolean } = {}) {
  localStorage.clear();
  savePlan(localStorage, tapPlan(name, o.tiles));
  if (!o.coach) markCoachSeen(localStorage);
}

/** Where the last touch really went down, as the browser decided (Chromium may pull it to a button): an id as resolve gives, 'view' for the 3D view. */
let down: Element | null = null;
function lastDown(): string {
  const f = factsAt(down);
  const h = classify(f, 0);
  if (h.kind === 'view') return 'view';
  return (h.kind === 'dom' || h.kind === 'disabled') && f.target?.el && ids.get(f.target.el) ? ids.get(f.target.el)! : hitId(h);
}

/** Whether the page's own fonts are in (Thai and Latin), not a stand-in: the run stops if not. */
function fonts() {
  return { status: document.fonts.status, thai: document.fonts.check('16px "Noto Sans Thai"', 'ห้องนอน'), latin: document.fonts.check('16px Inter', 'Room') };
}

const api = { resolve, targets, measure, overlay, settle, state, camera, plan, spot, lastDown, fonts, wallHeights, OFFSET };

/** The app hands the probe how to read its screen; `window.__tap` is up until the app goes. */
export function registerTapProbe(g: () => TapProbeState): () => void {
  get = g;
  Object.assign(window, { __tap: api });
  window.addEventListener('pointerdown', (e) => (down = e.target as Element), true);
  return () => {
    if (get !== g) return;
    get = null;
    delete (window as { __tap?: unknown }).__tap;
  };
}
