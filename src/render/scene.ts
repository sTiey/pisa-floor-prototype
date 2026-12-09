import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Product } from '../catalog/types';
import { bbox, nestHoles, rotate, signedArea } from '../engine/geometry';
import type { Door, FloorRegion, Layout, Obstacle, Polygon, Pt } from '../engine/types';
import { adjacency, roomOpenings } from '../plan/adjacency';
import { difference, FillRule, union } from 'clipper2-ts';
import { fromClip, toClip } from '../engine/region';
import { Annotations, BASE_Y, GROUND_Y, PlanWalls, type DimSpec, type DoorSpec, type Outline } from './annotations';
import { edgeGeom, onFloor, ringsOf } from '../plan/poly';
import type { FloorGroup } from '../plan/floors';
import { roomStatus } from '../plan/progress';
import type { Plan } from '../plan/types';
import { applyFit, fitView, type Insets } from './fit';
import { cleanPolygon, pieceShapes, regionShapes } from './shapes';
import { surfaceUV } from './surfaceUV';
import { requestFacePixels } from './faces';
import type { FacePixels } from './textures';
import { wallSpans } from './wallSpans';
import { FloorReflection } from './reflection';
import type { RestingAO } from './ambientOcclusion';
import { exposureFor, linearOf } from './exposure';
import { contactShade, gridFloor, shadowGround, studioBackdrop, PLINTH_M } from './workshop';

/*
 * Plan (mm, y into the room) -> world (m): X = x, Z = -y, Y up.
 * Walls are single planes facing into the room, so the walls between the camera and the floor
 * are back-facing and drop out: the room is always open towards the viewer.
 */

const WALL_H = 2.6;
const DOOR_H = 2.0;
/** Height a wall drops to when it stands between the camera and the room, and when walls are switched off. */
const WALL_CUT_H = 0.3;
const WALL_DOWN_H = 0.06;
const OBSTACLE_H: Record<Obstacle['kind'], number> = { column: WALL_H, 'column-round': WALL_H, cabinet: 0.85, stair: 0.72, bathtub: 0.55 };
const ROUGHNESS: Record<Product['finish'], number> = { polished: 0.06, gloss: 0.16, matte: 0.55, structured: 0.72 };
const NORMAL_SCALE: Record<Product['finish'], number> = { polished: 0.15, gloss: 0.3, matte: 0.6, structured: 1 };
// Scanned material images: pushed up because the room light from every side flattens fine relief
// (vault lesson ambient-light-flattens-normal-maps), less for glossy faces where it would read as ripples.
const NORMAL_SCALE_REAL: Record<Product['finish'], number> = { polished: 0.6, gloss: 1.1, matte: 2.2, structured: 3 };

/** room: a 3D look at the floor; plan: nearly straight down, the angle that reads a plan best; top: straight down. */
export type ViewMode = 'room' | 'plan' | 'top';


/**
 * A plain box (or cylinder, or a few steps) standing where the obstacle stands; `flat`: just its
 * footprint, like the walls drawn as a 2D plan. Selected ones are tinted.
 */
function obstacleMesh(o: Obstacle, selected: boolean, flat = false): THREE.Object3D {
  const color = selected ? '#9db6d6' : flat ? '#d4d9e1' : o.kind === 'bathtub' ? '#f4f4f2' : '#d9d4ca';
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  const h = flat ? 0.035 : OBSTACLE_H[o.kind];
  const g = new THREE.Group();
  const cx = (o.x + o.w / 2) / 1000, cz = -(o.y + o.d / 2) / 1000;
  if (o.kind === 'column-round') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(o.w / 2000, o.w / 2000, h, 32), mat);
    m.position.set(cx, h / 2, cz);
    g.add(m);
  } else if (o.kind === 'stair' && !flat) {
    for (let k = 0; k < 4; k++) {
      const sh = (h * (k + 1)) / 4;
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.w / 1000, sh, o.d / 4000), mat);
      m.position.set(cx, sh / 2, -(o.y + (o.d * (k + 0.5)) / 4) / 1000);
      g.add(m);
    }
  } else {
    const m = new THREE.Mesh(new THREE.BoxGeometry(o.w / 1000, h, o.d / 1000), mat);
    m.position.set(cx, h / 2, cz);
    g.add(m);
  }
  g.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      c.userData.obstacleId = o.id;
    }
  });
  return g;
}

const VIEW_DIR: Record<ViewMode, THREE.Vector3> = {
  room: new THREE.Vector3(-0.38, 0.8, 0.95).normalize(),
  plan: new THREE.Vector3(-0.12, 1, 0.36).normalize(),
  top: new THREE.Vector3(0, 1, 0.001).normalize(),
};
/** A grab handle on the floor: an arrow pushing an edge, or a knob sliding a split point. */
export interface Handle {
  key: string;
  kind: 'edge' | 'split';
  /** Plan point (mm) it stands on, and the plan direction it points / slides along. */
  at: Pt;
  dir: Pt;
  /** The edge it belongs to: hidden when that edge is too short on screen to grab. */
  span: [Pt, Pt];
  /** Pushed out along dir by mm + screen px (each frame), so it clears the wall at any zoom. */
  out?: { mm: number; px: number };
  active?: boolean;
}

const HANDLE_PX = 58; // arrow length on screen, whatever the zoom
/** How far past the walls the arrows, and the overall sizes beyond them, reach on screen. */
const OVERLAY_PX = { arrows: 72, marks: 16 };
/** How long a camera move takes: slow enough to follow, short enough not to wait for. */
const CAMERA_MS = 700;
const NAVY = '#1e3a5f', AMBER = '#f59e0b';
/** The grab arrows' dye (Tai 2026-12-07: "ย้อมสี Midnight"). */
const MIDNIGHT = '#191970';

const PILL_H = 0.08; // arrowhead thickness (in handle units, 1 = its length on screen)

/**
 * An arrowhead pointing out along +x (away from the room): a slim triangle with a soft tip and a
 * base that curves in, raised with rounded edges. A dot behind it is where to take hold.
 */
function headsGeometry(): THREE.BufferGeometry {
  const head = (sx: number) => {
    const s = new THREE.Shape();
    const p = (x: number, y: number) => [x * sx, y] as const;
    s.moveTo(...p(0.16, -0.22));
    s.lineTo(...p(0.465, -0.03));
    s.quadraticCurveTo(...p(0.5, 0), ...p(0.465, 0.03));
    s.lineTo(...p(0.16, 0.22));
    s.quadraticCurveTo(...p(0.3, 0), ...p(0.16, -0.22)); // the base curves in towards the tip
    return s;
  };
  const g = new THREE.ExtrudeGeometry([head(1)], { depth: PILL_H - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 16 });
  g.rotateX(-Math.PI / 2); // shape's y -> plan "into the room" (-z), extrusion goes up
  g.translate(0, 0.015, 0);
  g.computeVertexNormals();
  return g;
}

/** The dot to take hold of, just behind the head (as in the reference: arrowhead over a dot). */
const dotGeometry = () => new THREE.SphereGeometry(0.075, 24, 12).scale(1, 0.55, 1).translate(0.04, 0.04, 0);

/** The lamp's strength at ceiling height (cd), and the exposure that keeps the floor as bright as without it (light floors kept their veins). */
const LAMP_I = 6;
const LAMP_EXPOSURE = 0.86;
/** The ground under the quote's picture of the whole unit: the quote's cover band (styles.css .quote-cover). */
const QUOTE_GROUND = '#eef0f3';
/** How long the view holds still before the occlusion is worked out, and how much of it is laid on. */
const AO_WAIT_MS = 200;
const AO_AMOUNT = 0.85;
/**
 * A phone's screen is 3x: drawn at 2x and stretched, veins, grout lines and the labels came out soft;
 * the view is drawn at the screen's own ratio (up to 3). Drawing moving frames at 2x into a picture
 * and stretching it cost as much as 3x itself on Apple's GPUs (measured), so it is not done. The
 * reflection and the occlusion are still worked at 2x (WORK_PR): they are soft anyway.
 */
const WORK_PR = 2;

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class FloorScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  private controls: OrbitControls;
  private roomGroup = new THREE.Group();
  private wallGroup = new THREE.Group();
  private floorGroup = new THREE.Group();
  private cutGroup = new THREE.Group();
  /** Soft shading along the foot of the walls: shown with the walls. */
  private aoGroup = new THREE.Group();
  private grid = gridFloor();
  private sun = new THREE.DirectionalLight(0xfff1e0, 2.4);
  /**
   * A lamp over the plan, as in a room: walls brighter towards the top, columns shaded down their
   * length, a highlight on a glossy floor. The light from all round alone lit every wall one flat tone.
   */
  private lamp = new THREE.PointLight(0xfff8f0, LAMP_I, 0, 2);
  private plan: Plan | null = null;
  private groups: FloorGroup[] = [];
  /** Every room corner: what the view is fitted to. */
  private corners: Pt[] = [];
  private selectedRoom: string | null = null;
  private selGroup = new THREE.Group();
  private handleGroup = new THREE.Group();
  private ann = new Annotations();
  private planWalls = new PlanWalls();
  private footprint: Polygon[] = [];
  private handles: { h: Handle; obj: THREE.Group }[] = [];
  private skirtGroup = new THREE.Group();
  private walls: { mesh: THREE.Mesh; y0: number; y1: number; h: number; p: Pt; n: Pt }[] = [];
  private wallsUp = true;
  private wallsMoving = false;
  private wallClock = 0;
  private dirty = true;
  private listeners = new Set<() => void>();
  private raf = 0;
  private resize: ResizeObserver;
  private insets: Insets = { top: 0, bottom: 0 };
  private offsetY = 0;
  private tween: { from: { p: THREE.Vector3; t: THREE.Vector3; o: number }; to: { p: THREE.Vector3; t: THREE.Vector3; o: number }; t0: number } | null = null;
  private selected: string | null = null;
  private fitted = false;
  private raycaster = new THREE.Raycaster();

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    // variance shadows, blurred: soft edges like light in a room, not a stamped shape
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    // the shadows are laid again only when something casting one has moved (casterMoved), not every
    // frame: turning the camera leaves them as they are, and they cost most of a frame on a phone
    this.renderer.shadowMap.autoUpdate = false;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // less light from every side, more from the sun: shadows and fine relief read; exposure is
    // metered on each product in setFloor (exposure.ts)
    this.scene.environmentIntensity = 0.62;
    this.scene.background = studioBackdrop();

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.01;
    this.sun.shadow.intensity = 0.85;
    this.sun.shadow.radius = 9;
    this.sun.shadow.blurSamples = 16;
    this.scene.add(this.sun, this.sun.target, this.lamp, this.roomGroup, this.wallGroup, this.skirtGroup, this.floorGroup, this.aoGroup, this.cutGroup, this.selGroup, this.handleGroup, this.ann.group, this.planWalls.group, this.grid.mesh, this.ground);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    // no lower than about 18 degrees above the floor: lower, the floor turns to glare and tells nothing
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
    this.controls.addEventListener('change', () => (this.dirty = true));
    // the person turns or zooms the view: from now on it is theirs, not refitted when the bars change
    this.controls.addEventListener('start', () => (this.held = null));
    // a mouse over something to drag (an arrow, a door) shows a hand
    this.renderer.domElement.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = this.renderer.domElement.style;
      if (e.buttons) {
        if (c.cursor === 'grab') c.cursor = 'grabbing';
        return;
      }
      const over = !!this.pickHandle(e.clientX, e.clientY) || this.pickAnnotation(e.clientX, e.clientY)?.kind === 'opening';
      c.cursor = over ? 'grab' : '';
    });

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.tween) this.step();
      if (this.controls.update()) this.dirty = true;
      if (this.dirty || this.wallsMoving) this.wallsMoving = this.updateWalls();
      if (this.wallsMoving) this.dirty = true;
      if (this.ann.pulse(performance.now())) this.dirty = true;
      if (this.dirty) {
        this.updateClip();
        this.placeOverlays();
        this.render();
        this.dirty = false;
        this.movedAt = performance.now();
        this.aoLevel = 0;
        for (const f of this.listeners) f();
      } else this.settle(performance.now());
    };
    loop();
  }

  private render() {
    this.scene.updateMatrixWorld();
    if (this.casterMoved()) this.renderer.shadowMap.needsUpdate = true;
    if (this.mirrorY !== null)
      this.reflection.update(this.renderer, this.scene, this.camera, this.mirrorY, [this.floorGroup, this.cutGroup, this.aoGroup, this.selGroup, this.handleGroup, this.ann.group, this.planWalls.group, this.grid.mesh]);
    this.renderer.render(this.scene, this.camera);
  }

  /** Size (device pixels) the reflection and the occlusion are worked at. */
  private workSize(): THREE.Vector2 {
    const pr = this.renderer.getPixelRatio();
    return this.renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(Math.min(1, WORK_PR / pr)).round();
  }

  /**
   * Whether anything that casts a shadow, or the sun, has changed since the shadows were last laid:
   * what is shown, its shape and where it stands. The light is fixed to the plan, not the camera.
   */
  private casterMoved(): boolean {
    const now: number[] = [...this.sun.matrixWorld.elements, ...this.sun.shadow.camera.projectionMatrix.elements];
    this.scene.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow) return;
      now.push(o.id, o.geometry.id, ...o.matrixWorld.elements);
    });
    const was = this.casters;
    this.casters = now;
    return was.length !== now.length || now.some((v, i) => v !== was[i]);
  }
  private casters: number[] = [];

  /** The labels, arrows and marks drawn over the room: no occlusion on them or from them. */
  private overlays(): THREE.Object3D[] {
    return [this.ann.group, this.handleGroup, this.selGroup, this.cutGroup];
  }

  /** Left out of the occlusion: the labels and arrows, the soft shading already laid, and the plan drawn flat on the ground (walls switched off, the grid, the ground's shadows), which a real room does not have. */
  private notOccluding(): THREE.Object3D[] {
    return [...this.overlays(), this.aoGroup, this.grid.mesh, this.ground, this.planWalls.group];
  }

  /** Once the view has held still: the occlusion, faded in over a few frames. */
  private settle(now: number) {
    if (this.aoLevel >= 1 || now - this.movedAt < AO_WAIT_MS) return;
    if (!this.halfFloat || this.aoFailed) {
      this.aoLevel = 1; // no occlusion: the view stays as drawn
      return;
    }
    if (!this.ao) return this.loadAO();
    if (this.aoLevel === 0) this.ao.compute(this.renderer, this.notOccluding());
    this.aoLevel = reduceMotion() ? 1 : Math.min(1, this.aoLevel + 0.25);
    this.renderRested(this.aoLevel);
  }

  /** The room without its labels, darkened by the occlusion, then the labels over it. */
  private renderRested(level: number) {
    const marks = this.overlays();
    const shown = marks.map((o) => o.visible);
    for (const o of marks) o.visible = false;
    this.render();
    this.ao!.apply(this.renderer, level * AO_AMOUNT);
    marks.forEach((o, i) => (o.visible = shown[i]));
    // the labels alone, over the picture (its depth kept, so they still hide behind walls)
    const room = [this.roomGroup, this.wallGroup, this.skirtGroup, this.floorGroup, this.aoGroup, this.planWalls.group, this.grid.mesh, this.ground];
    const was = room.map((o) => o.visible);
    for (const o of room) o.visible = false;
    const bg = this.scene.background, autoClear = this.renderer.autoClear;
    this.scene.background = null;
    this.renderer.autoClear = false;
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = autoClear;
    this.scene.background = bg;
    room.forEach((o, i) => (o.visible = was[i]));
  }

  private loadAO() {
    if (this.aoLoading) return;
    this.aoLoading = true;
    import('./ambientOcclusion')
      .then((m) => {
        const size = this.workSize();
        this.ao = new m.RestingAO(this.scene, this.camera, size.x, size.y);
      })
      .catch(() => {
        this.aoFailed = true; // no occlusion then: the picture as it is
      });
  }
  private ao: RestingAO | null = null;
  /** The reflection and the occlusion draw into half-float pictures; a phone that cannot keeps the plain view. */
  private get halfFloat(): boolean {
    const ext = this.renderer.extensions;
    return ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
  }
  private aoLoading = false;
  private aoFailed = false;
  private aoLevel = 0;
  private movedAt = 0;
  private ground = shadowGround();
  /** What glossy floors mirror; drawn only while one is laid (mirrorY = its tile tops). */
  private reflection = new FloorReflection();
  private mirrorY: number | null = null;

  private fit() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const turned = Math.abs(w / h / this.camera.aspect - 1) > 0.15; // phone rotated, window reshaped
    this.renderer.setSize(w, h);
    const work = this.workSize();
    this.reflection.setSize(work.x, work.y);
    this.ao?.setSize(work.x, work.y);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, this.offsetY, w, h);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    // refit then, but not for the small height changes of a phone's address bar
    if (turned && this.fitted) this.setView();
  }

  private clear(g: THREE.Group) {
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture && !v.userData.keep) v.dispose();
          m.dispose();
        }
      }
    });
    g.clear();
  }

  /** A room's doors and open gaps as gaps in its own walls. */
  private gapsOf(roomId: string) {
    return this.plan ? roomOpenings(this.plan, roomId) : [];
  }

  /**
   * Solid walls with their real thickness, built round each room: a wall between two rooms is two
   * halves back to back (inner / 2 each), an outer wall is `outer` thick. Corners close by running
   * each wall on past a convex corner (and stopping short of a concave one) by the next wall's
   * thickness. Doors keep the wall over them; open gaps go up to the ceiling.
   */
  private buildWalls(plan: Plan) {
    this.walls = [];
    this.footprint = [];
    // a touch below white so the walls frame the floor instead of glaring next to it; dark tops read as a cut, like a plan
    const side = new THREE.MeshStandardMaterial({ color: '#e9e4db', roughness: 0.92 });
    const cap = new THREE.MeshStandardMaterial({ color: '#5d5a54', roughness: 0.95 });
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 0.5 });
    const shared = new Map<string, [number, number][]>();
    for (const sh of adjacency(plan))
      for (const sd of [sh.a, sh.b]) {
        const k = `${sd.room}:${sd.edge}`;
        shared.set(k, [...(shared.get(k) ?? []), [sd.from, sd.to]]);
      }
    const half = plan.wallMm.inner / 2, outer = plan.wallMm.outer;
    for (const room of plan.rooms) {
      const P = room.poly, n = P.length;
      const thick = (i: number, s: number) => ((shared.get(`${room.id}:${(i + n) % n}`) ?? []).some(([a, b]) => s > a - 0.5 && s < b + 0.5) ? half : outer);
      const gaps = this.gapsOf(room.id);
      for (let i = 0; i < n; i++) {
        const e = edgeGeom(P, i), next = edgeGeom(P, i + 1);
        const cuts = [...new Set([0, e.len, ...(shared.get(`${room.id}:${i}`) ?? []).flat()].filter((c) => c >= 0 && c <= e.len).map((c) => Math.round(c * 10) / 10))].sort((x, y) => x - y);
        const stretches = cuts.slice(1).map((c, k): [number, number, number] => [cuts[k], c, thick(i, (cuts[k] + c) / 2)]).filter(([a, b]) => b - a > 0.5);
        if (!stretches.length) continue;
        const turn = e.t.x * next.t.y - e.t.y * next.t.x;
        const tNext = thick(i + 1, 1);
        const last = stretches[stretches.length - 1];
        last[1] += turn > 0.5 ? tNext : turn < -0.5 ? -tNext : 0;
        const holes = gaps.filter((g) => g.edge === i).map((g) => ({ a: g.offsetMm, b: g.offsetMm + g.widthMm, door: g.opening.kind === 'door' }));
        for (const [s0, s1, t] of stretches) {
          if (s1 - s0 < 0.5) continue;
          // full-height pieces between the openings, and the wall over each door
          let at = s0;
          for (const h of holes.filter((h) => h.b > s0 && h.a < s1).sort((p, q) => p.a - q.a)) {
            if (h.a > at) this.addWall(e, at, h.a, t, 0, WALL_H, side, cap);
            if (h.door) this.addWall(e, Math.max(h.a, s0), Math.min(h.b, s1), t, DOOR_H, WALL_H, side, cap);
            at = Math.max(at, h.b);
          }
          if (s1 > at) this.addWall(e, at, s1, t, 0, WALL_H, side, cap);
        }
        // skirting along the room side of the solid stretches
        let at = 0;
        const at2 = (d: number) => ({ x: e.a.x + e.t.x * d, y: e.a.y + e.t.y * d });
        for (const h of [...holes].sort((p, q) => p.a - q.a)) {
          if (h.a > at) this.skirtGroup.add(this.wallQuad(at2(at), at2(h.a), 0, 0.08, 0.012, skirtMat));
          at = Math.max(at, h.b);
        }
        if (e.len > at) this.skirtGroup.add(this.wallQuad(at2(at), at2(e.len), 0, 0.08, 0.012, skirtMat));
      }
    }
    // round a hole: an inner wall standing in the hole along each of its edges, skirting on the floor side
    for (const room of plan.rooms)
      for (const H of room.holes ?? [])
        H.forEach((_, i) => {
          const e = edgeGeom(H, i), next = edgeGeom(H, i + 1);
          const turn = e.t.x * next.t.y - e.t.y * next.t.x;
          const end = e.len + (turn > 0.5 ? plan.wallMm.inner : turn < -0.5 ? -plan.wallMm.inner : 0);
          this.addWall(e, 0, end, plan.wallMm.inner, 0, WALL_H, side, cap);
          this.skirtGroup.add(this.wallQuad(e.a, e.b, 0, 0.08, 0.012, skirtMat));
        });
    this.wallsMoving = true;
    // the same walls as a 2D plan: one outline round all the blocks
    const ccw = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
    const res = union(this.footprint.map((q) => toClip(ccw(q))), [], FillRule.NonZero).map(fromClip);
    const outers = res.filter((q) => signedArea(q) > 0), holes = res.filter((q) => signedArea(q) < 0);
    this.planWalls.set(nestHoles(outers, holes));
  }

  /** One block of wall along edge e from s0 to s1 mm, t mm thick on the outer side, from y0 to y1 m. */
  private addWall(e: ReturnType<typeof edgeGeom>, s0: number, s1: number, t: number, y0: number, y1: number, side: THREE.Material, cap: THREE.Material) {
    const L = (s1 - s0) / 1000;
    if (L <= 0) return;
    if (y0 === 0) {
      // its footprint, for the walls drawn as a 2D plan
      const p = (s: number, k: number) => ({ x: e.a.x + e.t.x * s + e.normal.x * k, y: e.a.y + e.t.y * s + e.normal.y * k });
      this.footprint.push([p(s0, 0), p(s1, 0), p(s1, t), p(s0, t)]);
      // walls stand on the workshop ground, not on the floor slab's top
      y0 = -PLINTH_M;
    }
    const mid = (s0 + s1) / 2;
    const cx = e.a.x + e.t.x * mid + (e.normal.x * t) / 2, cy = e.a.y + e.t.y * mid + (e.normal.y * t) / 2;
    const geo = new THREE.BoxGeometry(L, 1, t / 1000);
    geo.translate(0, 0.5, 0);
    // faces: +x, -x, top, bottom, +z, -z
    const mesh = new THREE.Mesh(geo, [side, side, cap, side, side, side]);
    mesh.position.set(cx / 1000, y0, -cy / 1000);
    mesh.rotation.y = Math.atan2(e.t.y, e.t.x);
    mesh.scale.y = y1 - y0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.wallGroup.add(mesh);
    this.walls.push({ mesh, y0, y1, h: y1, p: { x: e.a.x + e.t.x * mid, y: e.a.y + e.t.y * mid }, n: e.normal });
  }

  /**
   * Walls step out of the way like in a game: a wall standing between the camera and the spot the
   * camera looks at drops to a low cut; the walls behind stay up. Looking down from above, or with the
   * walls switched off, every wall is a low line. Heights ease towards their target; true while moving.
   */
  private updateWalls(): boolean {
    if (!this.walls.length) return false;
    const cam = { x: this.camera.position.x * 1000, y: -this.camera.position.z * 1000 };
    const tgt = { x: this.controls.target.x * 1000, y: -this.controls.target.z * 1000 };
    const topDown = this.controls.getPolarAngle() < 0.35;
    const now = performance.now();
    const k = Math.min(1, (now - this.wallClock) / 140);
    this.wallClock = now;
    let moving = false;
    for (const w of this.walls) {
      const sc = (cam.x - w.p.x) * w.n.x + (cam.y - w.p.y) * w.n.y;
      const st = (tgt.x - w.p.x) * w.n.x + (tgt.y - w.p.y) * w.n.y;
      const between = (sc > 50 && st < 0) || (sc < -50 && st > 0);
      const goal = !this.wallsUp ? WALL_DOWN_H : topDown || between ? WALL_CUT_H : w.y1;
      const h = Math.abs(goal - w.h) < 0.002 || reduceMotion() ? goal : w.h + (goal - w.h) * k;
      if (h !== w.h) moving = true;
      w.h = h;
      const shown = Math.min(h, w.y1) - w.y0;
      w.mesh.visible = shown > 0.001;
      w.mesh.scale.y = Math.max(0.001, shown);
    }
    return moving;
  }

  /** The rooms of a plan: walls round each room with gaps for its openings, the slab under the floors, the things standing in the rooms. */
  setPlan(plan: Plan, groups: FloorGroup[]) {
    this.plan = plan;
    this.groups = groups;
    this.corners = plan.rooms.flatMap((r) => r.poly);
    this.clear(this.roomGroup);
    this.clear(this.wallGroup);
    this.clear(this.skirtGroup);
    this.buildWalls(plan);
    for (const room of plan.rooms) for (const o of room.obstacles) this.roomGroup.add(obstacleMesh(o, o.id === this.selected, !this.wallsUp));
    // the floors' base: a slab with a light edge, like an architect's model on the workshop table;
    // a room left bare shows just the slab
    // the base is under the floors only; walls drawn as a plan lie flat on the ground beside it
    const ccwP = (q: Polygon) => (signedArea(q) < 0 ? [...q].reverse() : q);
    // a room not chosen yet on the tile step (no tile, not "not tiled") is a slab of its own with a plain
    // light grey top, so the rooms left show at a glance, apart from a room left bare (the screed) (Tai
    // 2026-12-09). Its own slab, not a sheet laid on the screed: one 2 mm up met the door swings and
    // lengths drawn there and they flickered as the view turned
    const isOpen = (r: (typeof plan.rooms)[number]) => roomStatus(r) === 'open';
    const parts = [...groups.flatMap((g) => [g.region.outer, ...g.region.islands]), ...plan.rooms.filter((r) => !r.finish && !isOpen(r)).map((r) => r.poly)];
    const openParts = plan.rooms.filter(isOpen).map((r) => r.poly);
    // a room's holes go right through it: no slab there
    const voids = plan.rooms.flatMap((r) => r.holes ?? []).map((q) => toClip(ccwP(q)));
    const v2 = (p: Pt) => new THREE.Vector2(p.x / 1000, p.y / 1000);
    const slabOf = (polys: Polygon[], top: string) => {
      const ps = polys.filter((q) => q.length >= 3);
      if (!ps.length) return;
      const joined = union(ps.map((q) => toClip(ccwP(q))), [], FillRule.NonZero);
      const baseRes = (voids.length ? difference(joined, voids, FillRule.NonZero) : joined).map(fromClip);
      const shapes = nestHoles(baseRes.filter((q) => signedArea(q) > 0), baseRes.filter((q) => signedArea(q) < 0)).map(({ outer, holes }) => {
        const s = new THREE.Shape(outer.map(v2));
        s.holes = holes.map((h) => new THREE.Path(h.map(v2)));
        return s;
      });
      const slabGeo = new THREE.ExtrudeGeometry(shapes, { depth: PLINTH_M, bevelEnabled: false, curveSegments: 12 });
      slabGeo.rotateX(-Math.PI / 2);
      slabGeo.translate(0, -PLINTH_M, 0);
      const slab = new THREE.Mesh(slabGeo, [
        new THREE.MeshStandardMaterial({ color: top, roughness: 0.9 }), // top
        new THREE.MeshStandardMaterial({ color: '#ebe7e0', roughness: 0.85 }), // sides
      ]);
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.roomGroup.add(slab);
    };
    slabOf(parts, '#77746e'); // screed under the tiles
    slabOf(openParts, '#d3d8df');

    const b = bbox(this.corners.length ? this.corners : [{ x: 0, y: 0 }]);
    const cx = (b.minX + b.maxX) / 2000, cz = -(b.minY + b.maxY) / 2000;
    const span = Math.max(1, Math.max(b.maxX - b.minX, b.maxY - b.minY) / 1000);
    // high sun: short wall shadows, so the whole floor stays readable
    this.sun.position.set(cx - span * 0.6, span * 2, cz + span * 0.9);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    // wide enough for the walls' shadows on the ground outside the rooms
    sc.left = sc.bottom = -span * 1.5;
    sc.right = sc.top = span * 1.5;
    sc.near = 0.1;
    sc.far = span * 5;
    sc.updateProjectionMatrix();
    // over the middle of the plan; higher (and stronger, the same light under it) over a big plan, so the far rooms are not left dark
    const lampH = Math.max(WALL_H - 0.15, span * 0.45);
    this.lamp.position.set(cx, lampH, cz);
    this.lamp.intensity = LAMP_I * (lampH / (WALL_H - 0.15)) ** 2;

    this.grid.place(cx, cz, span);
    this.drawSelection();
    this.dirty = true;
  }

  /** The selected room's outline, drawn on its floor. */
  private drawSelection(grow = false) {
    // a plain edge round the picked room, lying on its floor
    const room = this.plan?.rooms.find((r) => r.id === this.selectedRoom);
    this.ann.setGlow(room ? ringsOf(room) : null, (this.roomTop.get(room?.id ?? '') ?? 0) + 0.004, grow);
    this.dirty = true;
  }
  private roomTop = new Map<string, number>();

  /** Outline one room as selected (or none). */
  setSelectedRoom(id: string | null) {
    if (id === this.selectedRoom) return;
    this.selectedRoom = id;
    this.drawSelection(true);
    this.dirty = true;
  }

  /** A vertical strip along plan edge a->b, facing into the room (left of a->b), pushed `inset` m inwards. */
  private wallQuad(a: Pt, b: Pt, y0: number, y1: number, inset: number, mat: THREE.Material) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const n = { x: (-dy / len) * inset, y: (dx / len) * inset };
    const A = new THREE.Vector3(a.x / 1000 + n.x, 0, -a.y / 1000 - n.y);
    const B = new THREE.Vector3(b.x / 1000 + n.x, 0, -b.y / 1000 - n.y);
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([A.x, y0, A.z, B.x, y0, B.z, B.x, y1, B.z, A.x, y1, A.z], 3),
    );
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  /** The grab arrows' material: Metal032 (ambientCG, CC0) tinted by `color`, its grain and wear from the maps. */
  private metal(color: string): THREE.MeshStandardMaterial {
    const at = (f: string) => `${import.meta.env.BASE_URL}textures/metal/metal032/${f}.jpg`;
    const tex = (f: string, c: boolean) => {
      const t = this.texture(at(f), c);
      t.repeat.set(2, 2);
      return t;
    };
    return new THREE.MeshStandardMaterial({
      color,
      map: tex('color', true),
      normalMap: tex('normal', false),
      roughnessMap: tex('roughness', false),
      roughness: 1,
      metalness: 0.85,
      envMapIntensity: 1.6,
    });
  }

  /** A material image, loaded once and kept while the page is open (switching products back is instant). */
  private texture(url: string, color: boolean, onReady?: (img: CanvasImageSource) => void): THREE.Texture {
    let t = this.textures.get(url);
    if (t?.image) onReady?.(t.image as CanvasImageSource);
    else if (onReady) this.waiting.set(url, [...(this.waiting.get(url) ?? []), onReady]);
    if (!t) {
      t = new THREE.TextureLoader().load(url, (loaded) => {
        this.dirty = true;
        for (const f of this.waiting.get(url) ?? []) f(loaded.image as CanvasImageSource);
        this.waiting.delete(url);
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      t.userData.keep = true;
      this.textures.set(url, t);
    }
    return t;
  }
  private textures = new Map<string, THREE.Texture>();
  private waiting = new Map<string, ((img: CanvasImageSource) => void)[]>();

  /** Linear brightness of a picture's average colour (a 16 x 16 sample is plenty). */
  private static brightness(img: CanvasImageSource): number {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * linearOf(d[i]) + 0.7152 * linearOf(d[i + 1]) + 0.0722 * linearOf(d[i + 2]);
    return sum / (d.length / 4);
  }
  private metered = new Map<string, number>();
  private static canvasOf(rgba: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    c.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
    return c;
  }

  /** A face's pixels as a texture, set up as a canvas texture would be (same picture on the floor). */
  private faceTexture(rgba: Uint8ClampedArray, w: number, h: number, color: boolean): THREE.Texture {
    const t = new THREE.DataTexture(rgba, w, h);
    t.flipY = true;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    if (color) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    }
    t.needsUpdate = true;
    return t;
  }

  /** Expose for the product on the floor (once its picture is known). */
  private meter(p: Product) {
    const set = (albedo: number) => {
      this.metered.set(p.id, albedo);
      if (this.product === p.id) {
        this.renderer.toneMappingExposure = exposureFor(albedo) * LAMP_EXPOSURE;
        this.dirty = true;
      }
    };
    const known = this.metered.get(p.id);
    if (known !== undefined) return set(known);
    if (!p.maps) return requestFacePixels(p, 0, (px) => set(FloorScene.brightness(FloorScene.canvasOf(px.color, px.w, px.h))));
    this.texture(p.maps.color, true, (img) => set(FloorScene.brightness(img)));
  }
  private product = '';

  /** Lays every floor, metering the exposure on the largest one. */
  setFloors(items: { group: FloorGroup; layout: Layout; product: Product; groutHex: string }[], showCuts: boolean) {
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    this.clear(this.aoGroup);
    const main = items.reduce<(typeof items)[number] | null>((m, it) => (!m || it.group.region.areaMm2 > m.group.region.areaMm2 ? it : m), null);
    if (main) {
      this.product = main.product.id;
      this.meter(main.product);
    }
    const top = new Map<string, number>();
    this.mirrorY = null;
    // every product metered, not only the largest: the quote's detail pictures take each one's own
    for (const it of items) this.meter(it.product);
    for (const it of items) {
      this.addTiles(it.group.region, it.layout, it.product, it.groutHex, showCuts);
      for (const id of it.group.roomIds) top.set(id, it.product.thicknessMm / 1000);
    }
    this.roomTop = top;
    this.drawSelection();
    // soft shading where the walls and the things in each room meet its floor
    for (const room of this.plan?.rooms ?? []) {
      const y = (top.get(room.id) ?? 0) + 0.0008;
      const n = room.poly.length;
      const doors: Door[] = this.gapsOf(room.id).map((g) => ({ id: g.opening.id, edge: g.edge, offsetMm: g.offsetMm, widthMm: g.widthMm, otherFloor: false }));
      const wallEdges = wallSpans(room.poly, doors).flatMap((spans) =>
        spans.map((sp): [Pt, Pt] => {
          const a = room.poly[sp.wall], b = room.poly[(sp.wall + 1) % n];
          const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const at = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / L, y: a.y + ((b.y - a.y) * d) / L });
          return [at(sp.from), at(sp.to)];
        }),
      );
      const wallShade = contactShade(wallEdges, 260, y, 0.2);
      if (wallShade) this.aoGroup.add(wallShade);
      const around = room.obstacles.flatMap((o): [Pt, Pt][] => {
        // edges going clockwise, so the shading falls outside the obstacle
        const ring: Pt[] =
          o.kind === 'column-round'
            ? Array.from({ length: 20 }, (_, k) => {
                const ang = (-k / 20) * Math.PI * 2;
                return { x: o.x + o.w / 2 + (Math.cos(ang) * o.w) / 2, y: o.y + o.d / 2 + (Math.sin(ang) * o.d) / 2 };
              })
            : [{ x: o.x, y: o.y }, { x: o.x, y: o.y + o.d }, { x: o.x + o.w, y: o.y + o.d }, { x: o.x + o.w, y: o.y }];
        return ring.map((q, k) => [q, ring[(k + 1) % ring.length]]);
      });
      const obstacleShade = contactShade(around, 160, y, 0.16);
      if (obstacleShade) this.floorGroup.add(obstacleShade);
    }
    this.dirty = true;
  }

  /** A polished or gloss floor mirrors the room (reflection.ts); matte ones only the room light. */
  private mirror(mat: THREE.MeshStandardMaterial, p: Product) {
    if (!this.halfFloat || (p.finish !== 'polished' && p.finish !== 'gloss')) return;
    this.reflection.apply(mat);
    this.mirrorY = Math.max(this.mirrorY ?? -Infinity, p.thicknessMm / 1000);
  }

  /** One floor's tiles, grout and (when asked) its cut pieces. */
  private addTiles(region: FloorRegion, layout: Layout, p: Product, groutHex: string, showCuts: boolean) {
    const t = p.thicknessMm / 1000;
    const L = p.tile.lengthMm, W = p.tile.widthMm;
    const bevel = p.rectified ? 0.0007 : 0.0016;

    const grout = new THREE.Mesh(
      new THREE.ShapeGeometry(regionShapes(region)),
      // pushed back in depth: the grout sits 1.2 mm under the tile tops and must never show through them
      new THREE.MeshStandardMaterial({ color: groutHex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }),
    );
    grout.geometry.rotateX(-Math.PI / 2);
    grout.position.y = t - 0.0012;
    grout.receiveShadow = true;
    this.floorGroup.add(grout);

    // Real material images: one material, each tile reads its own part of the image.
    // Drawn-in-code faces: one material per face, each tile shows a whole face.
    const real = p.maps;
    const byFace: THREE.BufferGeometry[][] = Array.from({ length: real ? 1 : p.faces }, () => []);
    for (const piece of layout.pieces) {
      if (cleanPolygon(piece.poly).length < 3) continue;
      const face = real ? 0 : piece.key % p.faces;
      const flip = ((piece.key >>> 7) & 1) === 1;
      const toUV = (x: number, y: number) => {
        const l = rotate({ x: x * 1000 - piece.cx, y: y * 1000 - piece.cy }, -piece.rotDeg);
        if (real) return new THREE.Vector2(...surfaceUV(l, p.tile, real.sizeMm, piece.key));
        const u = (l.x + L / 2) / L, v = (l.y + W / 2) / W;
        return flip ? new THREE.Vector2(1 - u, 1 - v) : new THREE.Vector2(u, v);
      };
      const g = new THREE.ExtrudeGeometry(pieceShapes(piece), {
        depth: t - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: 1,
        curveSegments: 1,
        UVGenerator: {
          generateTopUV: (_g, v, a, b, c) => [a, b, c].map((i) => toUV(v[i * 3], v[i * 3 + 1])),
          generateSideWallUV: (_g, v, a, b, c, d) => [a, b, c, d].map((i) => toUV(v[i * 3], v[i * 3 + 1])),
        },
      });
      g.translate(0, 0, bevel);
      g.rotateX(-Math.PI / 2);
      byFace[face].push(g);
    }

    byFace.forEach((list, face) => {
      if (!list.length) return;
      if (real) {
        const mat = new THREE.MeshStandardMaterial({
          map: this.texture(real.color, true),
          normalMap: this.texture(real.normal, false),
          normalScale: new THREE.Vector2(NORMAL_SCALE_REAL[p.finish], NORMAL_SCALE_REAL[p.finish]),
          roughnessMap: this.texture(real.roughness, false),
          roughness: Math.min(1, ROUGHNESS[p.finish] * 1.4),
        });
        this.mirror(mat, p);
        const mesh = new THREE.Mesh(mergeGeometries(list), mat);
        for (const g of list) g.dispose();
        mesh.receiveShadow = true;
        this.floorGroup.add(mesh);
        return;
      }
      // the face is drawn in a worker: the tiles show the product's plain colour until it comes
      const mat = new THREE.MeshStandardMaterial({
        color: p.texture.kind === 'wood' ? p.texture.light : p.texture.base,
        normalScale: new THREE.Vector2(NORMAL_SCALE[p.finish], NORMAL_SCALE[p.finish]),
        roughness: ROUGHNESS[p.finish],
      });
      this.mirror(mat, p);
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      for (const g of list) g.dispose();
      mesh.receiveShadow = true;
      this.floorGroup.add(mesh);
      requestFacePixels(p, face, (px: FacePixels) => {
        if (!mesh.parent) return; // laid again meanwhile: this material is gone
        mat.map = this.faceTexture(px.color, px.w, px.h, true);
        mat.normalMap = this.faceTexture(px.normal, px.w, px.h, false);
        mat.color.set('#ffffff');
        mat.needsUpdate = true;
        this.dirty = true;
      });
    });

    if (showCuts) {
      const cut = layout.pieces.filter((q) => q.kind === 'cut');
      const mk = (pieces: typeof cut, color: string) => {
        if (!pieces.length) return;
        const g = mergeGeometries(pieces.map((q) => new THREE.ShapeGeometry(pieceShapes(q))));
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
        m.position.y = t + 0.002;
        this.cutGroup.add(m);
      };
      mk(cut.filter((q) => !q.sliver), '#f59e0b');
      mk(cut.filter((q) => q.sliver), '#dc2626');
    }
  }


  /** Bars and sheets covering the top and bottom of the view, in CSS pixels. The next fit keeps the floor between them. */
  /**
   * The bars and sheets over the view, measured after they have drawn. A view the app fitted (not
   * since moved by the person) is fitted again to the band they leave: the view is often asked for in
   * the same moment a sheet opens or closes, and was fitted to the old band (Tai 2026-12-08: back from
   * the price sheet, the room sat small and high in the band a 446 px sheet had left, the sheet long gone).
   */
  setInsets(insets: Insets) {
    const changed = insets.top !== this.insets.top || insets.bottom !== this.insets.bottom;
    this.insets = insets;
    if (changed && this.held) this.setView(this.held.mode);
  }
  /** The view the app last fitted, while the person has not moved it since (mode undefined: the direction it had). */
  private held: { mode?: ViewMode } | null = null;

  /** Show the whole floor from a preset direction, or (no mode) from where the camera looks now. */
  /** Turns the camera to look straight down, round the spot it looks at, at the same distance (no zoom). */
  tiltToTop() {
    this.held = null;
    const dist = this.camera.position.distanceTo(this.controls.target);
    const to = { p: this.controls.target.clone().addScaledVector(VIEW_DIR.top, dist), t: this.controls.target.clone(), o: this.offsetY };
    if (to.p.distanceTo(this.camera.position) < 1e-3) return;
    if (reduceMotion()) {
      this.tween = null;
      this.apply(to);
    } else this.tween = { from: { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY }, to, t0: performance.now() };
    this.dirty = true;
  }

  setView(mode?: ViewMode) {
    const h = this.host.clientHeight, w = this.host.clientWidth;
    if (!w || !h || !this.corners.length) return;
    this.held = { mode };
    let dir = mode ? VIEW_DIR[mode] : this.camera.position.clone().sub(this.controls.target).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 0.5) dir = VIEW_DIR.room;
    const opts = { fovDeg: this.camera.fov, aspect: w / h, heightPx: h, dir, insets: this.insets };
    // the arrows sit a set number of pixels outside the walls all round: keep that many pixels free at
    // the screen's edges; with no arrows (the tile step, a sheet up) only a little, so the floor being
    // tried on stays big (Tai 2026-12-08)
    const arrows = this.handles.length > 0, marks = arrows || this.ann.hasMarks();
    const px = arrows ? OVERLAY_PX.arrows : marks ? OVERLAY_PX.marks : 0;
    const f = fitView(bbox(this.corners), {
      ...opts,
      marginM: marks ? 0.25 : 0.6,
      padPx: px ? { left: px, bottom: px, right: px, top: px } : undefined,
    });
    const to = { p: f.position, t: f.target, o: f.offsetY };
    // zoom out at most to 3x the whole-room view: further, the room is a dot
    this.controls.maxDistance = f.position.distanceTo(f.target) * 3;
    this.controls.minDistance = 0.8;
    if (!this.fitted || reduceMotion()) {
      this.fitted = true;
      this.tween = null;
      this.apply(to);
      return;
    }
    this.tween = { from: { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY }, to, t0: performance.now() };
    this.dirty = true;
  }

  /**
   * Near and far follow the zoom, so depth precision is spent where the camera is: with a fixed near of
   * 5 cm, layers a millimetre apart (grout under tile tops) fought when zoomed far out (Tai, 2026-12-07).
   */
  private updateClip() {
    const d = this.camera.position.distanceTo(this.controls.target);
    const near = Math.max(0.05, d * 0.03), far = Math.max(60, d * 6);
    if (Math.abs(near / this.camera.near - 1) > 0.05 || Math.abs(far / this.camera.far - 1) > 0.05) {
      this.camera.near = near;
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
  }

  private apply(v: { p: THREE.Vector3; t: THREE.Vector3; o: number }) {
    this.offsetY = v.o;
    this.controls.target.copy(v.t);
    applyFit(this.camera, { position: v.p, target: v.t, offsetY: v.o }, this.host.clientWidth, this.host.clientHeight);
    this.controls.update();
    this.dirty = true;
  }

  /**
   * One frame of a camera move: eased in and out over CAMERA_MS, swinging round the spot it looks at.
   * Tilt, compass turn and distance each go from start to end together, so going to the view from
   * above tilts down and turns north-up in one movement (turned as a direction, the compass turn
   * would all come at the end, where looking straight down makes it snap round).
   */
  private step() {
    const tw = this.tween!;
    const k = Math.min(1, (performance.now() - tw.t0) / CAMERA_MS);
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    const t = tw.from.t.clone().lerp(tw.to.t, e);
    const a = new THREE.Spherical().setFromVector3(tw.from.p.clone().sub(tw.from.t));
    const b = new THREE.Spherical().setFromVector3(tw.to.p.clone().sub(tw.to.t));
    let dTheta = b.theta - a.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta)); // the short way round
    const now = new THREE.Spherical(a.radius + (b.radius - a.radius) * e, a.phi + (b.phi - a.phi) * e, a.theta + dTheta * e);
    this.apply({ p: t.clone().add(new THREE.Vector3().setFromSpherical(now)), t, o: tw.from.o + (tw.to.o - tw.from.o) * e });
    if (k >= 1) this.tween = null;
  }

  /** Walls up (stepping out of the camera's way), or down to a low line that still shows where they stand. */
  setWalls(on: boolean) {
    const changed = on !== this.wallsUp;
    this.wallsUp = on;
    // off: the walls are a 2D plan drawn at floor level, and nothing stands between the eye and the floor
    this.wallGroup.visible = on;
    this.planWalls.group.visible = !on;
    this.aoGroup.visible = on;
    this.skirtGroup.visible = on;
    this.wallsMoving = true;
    this.dirty = true;
    // columns and cabinets stand up with the walls, and lie flat with them
    if (changed && this.plan) this.setPlan(this.plan, this.groups);
  }

  /** Tint one obstacle as selected (or none). */
  setSelected(id: string | null) {
    if (id === this.selected) return;
    this.selected = id;
    if (this.plan) this.setPlan(this.plan, this.groups);
  }

  /** Turn finger rotation off while something is being dragged. */
  setOrbit(on: boolean) {
    this.controls.enabled = on;
  }

  private ray(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.raycaster;
  }

  /** Grab handles on the floor (rebuilt when the list changes). */
  setHandles(list: Handle[]) {
    this.clear(this.handleGroup);
    this.handles = [];
    const heads = headsGeometry();
    const dot = dotGeometry();
    const knob = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 40).translate(0, 0.04, 0);
    const hit = new THREE.CircleGeometry(0.62, 24).rotateX(-Math.PI / 2);
    for (const h of list) {
      const obj = new THREE.Group();
      const geo = h.kind === 'edge' ? heads.clone() : knob.clone();
      // arrowheads and dot in brushed metal dyed Midnight; the picked edge's turn amber
      const color = h.kind === 'split' ? '#ffffff' : h.active ? AMBER : MIDNIGHT;
      const solid = new THREE.Mesh(geo, h.kind === 'edge' ? this.metal(color) : new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0 }));
      solid.castShadow = true;
      // a faint copy drawn over everything, so a handle behind a wall still shows where it is
      const ghost = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: NAVY, transparent: true, opacity: 0.18, depthTest: false, depthWrite: false, toneMapped: false }));
      ghost.renderOrder = 10;
      const top =
        h.kind === 'edge'
          ? new THREE.Mesh(dot.clone(), this.metal(color))
          : new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 10, 40).rotateX(Math.PI / 2).translate(0, 0.08, 0), new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.4 }));
      top.castShadow = true;
      const pad = new THREE.Mesh(hit, new THREE.MeshBasicMaterial({ visible: false }));
      pad.userData.handleKey = h.key;
      obj.add(ghost, solid, pad, top);
      obj.position.set(h.at.x / 1000, 0.03, -h.at.y / 1000);
      obj.rotation.y = Math.atan2(h.dir.y, h.dir.x);
      this.handleGroup.add(obj);
      this.handles.push({ h, obj });
    }
    this.dirty = true;
  }

  /** Millimetres one screen pixel covers at the spot the camera looks at. */
  mmPerPx() {
    const H = this.host.clientHeight || 1;
    return ((2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / H) * this.camera.position.distanceTo(this.controls.target) * 1000;
  }

  /** Handles and drawing marks for this view: sizes and clearances held in screen pixels. */
  private placeOverlays() {
    this.camera.updateMatrixWorld();
    const mpp = this.mmPerPx();
    const H = this.host.clientHeight || 1;
    const k = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / H;
    for (const { h, obj } of this.handles) {
      const o = h.out ? h.out.mm + h.out.px * mpp : 0;
      // arrows lie outside the walls, on the ground; split knobs sit on the wall line, on the base
      // an arrow lies on whatever is under it: a room's floor (its own hole's side, or the room beyond a
      // shared wall), else the ground outside; under another room's tiles it would only show as a ghost
      const at = { x: h.at.x + h.dir.x * o, y: h.at.y + h.dir.y * o };
      const under = h.kind === 'edge' ? this.plan?.rooms.find((r) => onFloor(at, r)) : undefined;
      const y = under ? (this.roomTop.get(under.id) ?? 0) + 0.004 : h.kind === 'edge' ? GROUND_Y : BASE_Y;
      obj.position.set(at.x / 1000, y, -at.y / 1000);
      const d = this.camera.position.distanceTo(obj.position);
      obj.scale.setScalar(d * k * (h.kind === 'edge' ? HANDLE_PX : HANDLE_PX * 0.55));
      const a = this.project(h.span[0].x, h.span[0].y), b = this.project(h.span[1].x, h.span[1].y);
      // an edge too short on screen to grab gets no arrow, unless it is the one picked
      obj.visible = h.kind === 'split' || !!h.active || Math.hypot(b.x - a.x, b.y - a.y) > 60;
    }
    // arrows never lie on each other: the picked one first, then the longer edges; a crowded one waits
    // until its edge is picked (a tap near the edge)
    const spot = new Map<THREE.Group, { x: number; y: number }>();
    const len = (h: Handle) => Math.hypot(h.span[1].x - h.span[0].x, h.span[1].y - h.span[0].y);
    const order = this.handles.filter((x) => x.h.kind === 'edge' && x.obj.visible).sort((p, q) => Number(!!q.h.active) - Number(!!p.h.active) || len(q.h) - len(p.h));
    for (const { obj } of order) {
      const s = this.project(obj.position.x * 1000, -obj.position.z * 1000, 0.03);
      if ([...spot.values()].some((q) => Math.hypot(q.x - s.x, q.y - s.y) < HANDLE_PX * 0.9)) obj.visible = false;
      else spot.set(obj, s);
    }
    this.ann.update(mpp, (x, y) => this.project(x, y, 0.03));
    this.planWalls.update(mpp);
  }

  /** The drawing marks on the floor: dimensions and length labels, door swings. */
  setAnnotations(dims: DimSpec[], doors: DoorSpec[], outline: Outline | null = null) {
    this.ann.set(dims, doors, outline);
    this.dirty = true;
  }

  /** The length label or door under the finger, if any. */
  pickAnnotation(clientX: number, clientY: number) {
    return this.ann.pick(this.ray(clientX, clientY));
  }

  /** The handle under the finger, if any. */
  pickHandle(clientX: number, clientY: number): string | null {
    const pads = this.handles.filter((x) => x.obj.visible).map((x) => x.obj.children[2]);
    const hit = this.ray(clientX, clientY).intersectObjects(pads, false)[0];
    return hit ? (hit.object.userData.handleKey as string) : null;
  }

  /** The obstacle under the finger, if any. */
  pickObstacle(clientX: number, clientY: number): string | null {
    const hit = this.ray(clientX, clientY).intersectObjects(this.roomGroup.children, true).find((h) => h.object.userData.obstacleId);
    return hit ? (hit.object.userData.obstacleId as string) : null;
  }

  /** The room under the finger, if any. */
  pickRoom(clientX: number, clientY: number): string | null {
    const p = this.floorPoint(clientX, clientY);
    return (p && this.plan?.rooms.find((r) => onFloor(p, r))?.id) || null;
  }

  /** Plan point (mm) on the floor under the finger, or null when the finger is above the horizon. */
  floorPoint(clientX: number, clientY: number): Pt | null {
    const p = this.ray(clientX, clientY).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    return p ? { x: p.x * 1000, y: -p.z * 1000 } : null;
  }

  /**
   * Where a grab arrow is on screen (px in the view), and the screen direction from its edge out to it;
   * null when it is not shown.
   */
  handleOnScreen(key: string): { x: number; y: number; dx: number; dy: number } | null {
    const it = this.handles.find((x) => x.h.key === key);
    if (!it || !it.obj.visible) return null;
    const p = it.obj.position;
    const o = this.project(p.x * 1000, -p.z * 1000, p.y);
    const base = this.project(it.h.at.x, it.h.at.y, p.y);
    if (!o.ok) return null;
    const L = Math.hypot(o.x - base.x, o.y - base.y) || 1;
    const dx = (o.x - base.x) / L, dy = (o.y - base.y) / L;
    // the handle stands on its dot; the arrowhead's middle is a little further out
    const head = HANDLE_PX * 0.3;
    return { x: o.x + dx * head, y: o.y + dy * head, dx, dy };
  }

  /** A plan point (mm) on screen, on the floor of the room it is in (or the ground), as a card anchor. */
  pointOnScreen(p: Pt, lift = 0): { x: number; y: number; dx: number; dy: number } | null {
    const under = this.plan?.rooms.find((r) => onFloor(p, r));
    const s = this.project(p.x, p.y, (under ? this.roomTop.get(under.id) ?? 0 : 0) + lift);
    return s.ok ? { x: s.x, y: s.y, dx: 0, dy: 0 } : null;
  }

  /** A room's box on screen (px), from its corners on its floor; null when it is off screen. */
  roomBoxOnScreen(roomId: string): { cx: number; cy: number; w: number; h: number } | null {
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    if (!room) return null;
    const y = this.roomTop.get(room.id) ?? 0;
    const pts = room.poly.map((q) => this.project(q.x, q.y, y));
    if (pts.some((q) => !q.ok)) return null;
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (x1 < 0 || y1 < 0 || x0 > W || y0 > H) return null;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }

  /** Called after every frame that moved; for HTML labels that follow the floor. */
  onViewChange(fn: () => void): () => void {
    this.listeners.add(fn);
    this.dirty = true;
    return () => this.listeners.delete(fn);
  }

  /** Plan point (mm) at height h (m) -> CSS pixels inside the host. */
  /** The whole room is on screen, clear of the bars at the top and bottom. */
  roomInView(roomId: string | null): boolean {
    const room = this.plan?.rooms.find((r) => r.id === roomId);
    if (!room) return true;
    const w = this.host.clientWidth, h = this.host.clientHeight;
    return room.poly.every((p) => {
      const s = this.project(p.x, p.y);
      return s.ok && s.x >= 0 && s.x <= w && s.y >= this.insets.top && s.y <= h - this.insets.bottom;
    });
  }

  project(x: number, y: number, h = 0): { x: number; y: number; ok: boolean } {
    const v = new THREE.Vector3(x / 1000, h, -y / 1000).project(this.camera);
    return {
      x: ((v.x + 1) / 2) * this.host.clientWidth,
      y: ((1 - v.y) / 2) * this.host.clientHeight,
      ok: v.z > -1 && v.z < 1,
    };
  }

  /** Camera position on the plan (mm), and whether it looks nearly straight down. */
  cameraPlan(): { x: number; y: number; topDown: boolean } {
    return { x: this.camera.position.x * 1000, y: -this.camera.position.z * 1000, topDown: this.controls.getPolarAngle() < 0.35 };
  }

  /** The part of the view the rooms take (CSS px), walls included when shown, a little room round them. */
  private roomsRect(): { x: number; y: number; w: number; h: number } | null {
    const pts = this.corners.flatMap((q) => [this.project(q.x, q.y, 0), ...(this.wallsUp && this.wallGroup.visible ? [this.project(q.x, q.y, WALL_H)] : [])]).filter((q) => q.ok);
    if (!pts.length) return null;
    const pad = 24, W = this.host.clientWidth, H = this.host.clientHeight;
    const x0 = Math.max(0, Math.min(...pts.map((q) => q.x)) - pad), x1 = Math.min(W, Math.max(...pts.map((q) => q.x)) + pad);
    const y0 = Math.max(0, Math.min(...pts.map((q) => q.y)) - pad), y1 = Math.min(H, Math.max(...pts.map((q) => q.y)) + pad);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /** A part of what was just drawn (CSS px), as a picture at most `maxPx` wide. */
  private cut(r: { x: number; y: number; w: number; h: number }, maxPx = 1200, type = 'image/png'): string {
    const src = this.renderer.domElement;
    const k = src.width / (this.host.clientWidth || 1);
    const sw = Math.max(1, r.w * k), sh = Math.max(1, r.h * k);
    const s = Math.min(1, maxPx / sw);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * s));
    out.height = Math.max(1, Math.round(sh * s));
    out.getContext('2d')!.drawImage(src, r.x * k, r.y * k, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL(type, 0.9);
  }

  /** The view drawn in full, occlusion and all. */
  private drawFull() {
    this.updateClip();
    if (this.ao) {
      this.ao.compute(this.renderer, this.notOccluding());
      this.renderRested(1);
      this.aoLevel = 1;
    } else this.render();
  }

  /** Picture of the plan: the view cropped to the rooms (walls included when shown), not the whole screen. */
  snapshot(): string {
    this.drawFull();
    const r = this.roomsRect();
    return r ? this.cut(r) : this.renderer.domElement.toDataURL('image/png');
  }

  /**
   * Pictures for the quote (Tai 2026-12-09): the whole unit from a set three-quarter view (not wherever the
   * person left the camera), and each floor close up, from low over a point in its biggest room, so its
   * tiles, joints and sheen show as laid. Drawn on the live canvas with the camera moved for the moment
   * (the quote page covers it), labels, arrows and walls hidden, each close-up at its own product's
   * exposure; then all put back as it was.
   */
  shots(samples: { key: string; region: FloorRegion; layout: Layout; product: Product; groutHex: string }[]): { hero: string | null; floors: Record<string, string> } {
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (!W || !H || !this.corners.length) return { hero: null, floors: {} };
    const keep = { p: this.camera.position.clone(), t: this.controls.target.clone(), o: this.offsetY };
    const exposure = this.renderer.toneMappingExposure;
    const range = [this.controls.minDistance, this.controls.maxDistance];
    this.controls.minDistance = 0;
    this.controls.maxDistance = Infinity;
    const hide = [...this.overlays(), this.wallGroup, this.skirtGroup, this.planWalls.group];
    const shown = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    // no ceiling lamp: on a polished floor close up it shone as a white blot; the exposure makes up its light
    const lampOn = this.lamp.visible;
    this.lamp.visible = false;
    const noLamp = 1 / LAMP_EXPOSURE;
    this.renderer.toneMappingExposure = exposure * noLamp;
    this.tween = null;

    // the whole unit, from the room view's direction, fitted with no bars to leave free, on a plain ground
    // the colour of the quote's cover band (no workshop grid): the floors sit on the page like a product shot
    const bg = this.scene.background;
    this.scene.background = new THREE.Color(QUOTE_GROUND);
    const gridShown = this.grid.mesh.visible;
    this.grid.mesh.visible = false;
    const f = fitView(bbox(this.corners), { fovDeg: this.camera.fov, aspect: W / H, heightPx: H, dir: VIEW_DIR.room, insets: { top: 0, bottom: 0 }, marginM: 0.3 });
    this.apply({ p: f.position, t: f.target, o: 0 });
    this.drawFull();
    // widened (or deepened) to 4:3 round the rooms, as far as the view goes: a tall unit made a picture
    // taller than the page on a computer
    const rr = this.roomsRect();
    if (rr) {
      const want = 4 / 3;
      if (rr.w / rr.h < want) {
        const w = Math.min(W, rr.h * want);
        rr.x = Math.max(0, Math.min(W - w, rr.x - (w - rr.w) / 2));
        rr.w = w;
      } else {
        const h = Math.min(H, rr.w / want);
        rr.y = Math.max(0, Math.min(H - h, rr.y - (h - rr.h) / 2));
        rr.h = h;
      }
    }
    const hero = rr ? this.cut(rr, 1400, 'image/jpeg') : null;
    this.scene.background = bg;

    // each floor as a detail picture, not a room (Tai 2026-12-09: "ดีเทลกระเบื้อง มุมเดิม pattern เดิม",
    // the relief and the light it gives back showing): a sample of it laid as chosen (tile, pattern, joint,
    // grout), the room's floors set aside for the moment, seen the same way every time, close, with a low
    // light across it from the far side: the relief casts and the sheen comes back to the eye
    const cw = Math.min(W, (H * 4) / 3), ch = cw * 0.75;
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (cw / H));
    const pitch = THREE.MathUtils.degToRad(40);
    const dist = 0.55 / Math.tan(hfov / 2); // 1.1 m of floor across the picture
    const look = new THREE.Vector3(1, 0, -0.55).normalize(); // the eye's way, along the floor
    const sun = { p: this.sun.position.clone(), t: this.sun.target.position.clone(), i: this.sun.intensity };
    const others = [this.roomGroup, this.aoGroup, this.grid.mesh, this.ground];
    const othersShown = others.map((o) => o.visible);
    for (const o of others) o.visible = false;
    const kept = { floor: [...this.floorGroup.children], cut: [...this.cutGroup.children], mirrorY: this.mirrorY };
    this.floorGroup.remove(...kept.floor);
    this.cutGroup.remove(...kept.cut);
    const floors: Record<string, string> = {};
    for (const s of samples) {
      this.mirrorY = null;
      this.addTiles(s.region, s.layout, s.product, s.groutHex, false);
      const b = bbox(s.region.outer);
      const t = new THREE.Vector3((b.minX + b.maxX) / 2000, s.product.thicknessMm / 1000, -(b.minY + b.maxY) / 2000);
      this.apply({ p: t.clone().addScaledVector(look, -Math.cos(pitch) * dist).add(new THREE.Vector3(0, Math.sin(pitch) * dist, 0)), t, o: 0 });
      // the sun low (30 degrees) beyond the floor, a little to the side, near where a gloss tile mirrors it
      // back to the eye: the sheen lies across the far part of the picture; brighter, as it falls flatter
      const sunWay = look.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(12));
      const elev = THREE.MathUtils.degToRad(30);
      this.sun.position.copy(t).addScaledVector(sunWay, Math.cos(elev) * 10).add(new THREE.Vector3(0, Math.sin(elev) * 10, 0));
      this.sun.target.position.copy(t);
      this.sun.target.updateMatrixWorld();
      this.sun.intensity = sun.i * 1.3;
      const albedo = this.metered.get(s.product.id);
      this.renderer.toneMappingExposure = (albedo !== undefined ? exposureFor(albedo) * LAMP_EXPOSURE : exposure) * noLamp;
      this.drawFull();
      floors[s.key] = this.cut({ x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch }, 900, 'image/jpeg');
      this.clear(this.floorGroup);
      this.clear(this.cutGroup);
    }
    this.floorGroup.add(...kept.floor);
    this.cutGroup.add(...kept.cut);
    this.mirrorY = kept.mirrorY;
    others.forEach((o, i) => (o.visible = othersShown[i]));
    this.sun.position.copy(sun.p);
    this.sun.target.position.copy(sun.t);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = sun.i;

    hide.forEach((o, i) => (o.visible = shown[i]));
    this.lamp.visible = lampOn;
    this.grid.mesh.visible = gridShown;
    this.renderer.toneMappingExposure = exposure;
    [this.controls.minDistance, this.controls.maxDistance] = range;
    this.apply(keep);
    this.aoLevel = 0;
    this.dirty = true;
    return { hero, floors };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.controls.dispose();
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    this.clear(this.roomGroup);
    this.clear(this.wallGroup);
    this.clear(this.skirtGroup);
    this.clear(this.aoGroup);
    this.clear(this.selGroup);
    this.clear(this.handleGroup);
    this.ann.clear();
    this.planWalls.clear();
    for (const t of this.textures.values()) t.dispose();
    this.reflection.dispose();
    this.ao?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
