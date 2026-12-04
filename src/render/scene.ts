import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Product } from '../catalog/types';
import { bbox, rotate } from '../engine/geometry';
import type { Door, FloorRegion, Layout, Obstacle, Piece, Polygon, Pt } from '../engine/types';
import { faceMaps } from './textures';

/*
 * Plan (mm, y into the room) -> world (m): X = x, Z = -y, Y up.
 * Walls are single planes facing into the room, so the walls between the camera and the floor
 * are back-facing and drop out: the room is always open towards the viewer.
 */

const WALL_H = 2.6;
const DOOR_H = 2.0;
const OBSTACLE_H: Record<Obstacle['kind'], number> = { column: WALL_H, 'column-round': WALL_H, cabinet: 0.85, stair: 0.72, bathtub: 0.55 };
const ROUGHNESS: Record<Product['finish'], number> = { polished: 0.06, gloss: 0.16, matte: 0.55, structured: 0.72 };
const NORMAL_SCALE: Record<Product['finish'], number> = { polished: 0.15, gloss: 0.3, matte: 0.6, structured: 1 };

export type ViewMode = 'room' | 'top';

function cleanPolygon(p: Polygon): Polygon {
  const out: Pt[] = [];
  for (const q of p) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.y - last.y) > 0.01) out.push(q);
  }
  if (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 0.01) out.pop();
  return out;
}

const toShape = (p: Polygon, holes: Polygon[] = []) => {
  const s = new THREE.Shape(p.map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000)));
  for (const h of holes) s.holes.push(new THREE.Path(cleanPolygon(h).map((q) => new THREE.Vector2(q.x / 1000, q.y / 1000))));
  return s;
};

/** The floor as shapes: outline with cut-outs, plus any islands. */
const regionShapes = (f: FloorRegion) => [toShape(cleanPolygon(f.outer), f.holes), ...f.islands.map((i) => toShape(cleanPolygon(i)))];

/** A piece of tile as shapes: its main part with holes, plus split-off bits. */
const pieceShapes = (p: Piece) => [toShape(cleanPolygon(p.poly), p.holes ?? []), ...(p.extra ?? []).map((e) => toShape(cleanPolygon(e)))];

/** A plain box (or cylinder, or a few steps) standing where the obstacle stands. */
function obstacleMesh(o: Obstacle): THREE.Object3D {
  const mat = new THREE.MeshStandardMaterial({ color: o.kind === 'bathtub' ? '#f4f4f2' : '#d9d4ca', roughness: 0.75 });
  const h = OBSTACLE_H[o.kind];
  const g = new THREE.Group();
  const cx = (o.x + o.w / 2) / 1000, cz = -(o.y + o.d / 2) / 1000;
  if (o.kind === 'column-round') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(o.w / 2000, o.w / 2000, h, 32), mat);
    m.position.set(cx, h / 2, cz);
    g.add(m);
  } else if (o.kind === 'stair') {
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
    }
  });
  return g;
}

export class FloorScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
  private controls: OrbitControls;
  private roomGroup = new THREE.Group();
  private floorGroup = new THREE.Group();
  private cutGroup = new THREE.Group();
  private sun = new THREE.DirectionalLight(0xfff4e6, 1.6);
  private room: Polygon = [];
  private floor: FloorRegion = { outer: [], holes: [], islands: [], areaMm2: 0, perimeterMm: 0, skirtingMm: 0, transitions: 0, transitionMm: 0 };
  private dirty = true;
  private listeners = new Set<() => void>();
  private raf = 0;
  private resize: ResizeObserver;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.75;
    this.scene.background = new THREE.Color('#eef1f5');

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.01;
    this.scene.add(this.sun, this.sun.target, this.roomGroup, this.floorGroup, this.cutGroup);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
    this.controls.addEventListener('change', () => (this.dirty = true));

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.controls.update()) this.dirty = true;
      if (this.dirty) {
        this.renderer.render(this.scene, this.camera);
        this.dirty = false;
        for (const f of this.listeners) f();
      }
    };
    loop();
  }

  private fit() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private clear(g: THREE.Group) {
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
          m.dispose();
        }
      }
    });
    g.clear();
  }

  setRoom(outline: Polygon, floor: FloorRegion, obstacles: Obstacle[] = [], doors: Door[] = []) {
    this.room = outline;
    this.floor = floor;
    this.clear(this.roomGroup);
    const wallMat = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.92 });
    wallMat.shadowSide = THREE.DoubleSide;
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#fbfaf8', roughness: 0.5 });
    const n = outline.length;
    for (let i = 0; i < n; i++) {
      const a = outline[i], b = outline[(i + 1) % n];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L <= 0) continue;
      const at = (t: number) => ({ x: a.x + ((b.x - a.x) * t) / L, y: a.y + ((b.y - a.y) * t) / L });
      // door openings on this wall, clamped onto it
      const spans = doors
        .filter((d) => ((d.edge % n) + n) % n === i)
        .map((d) => {
          const w = Math.min(Math.max(d.widthMm, 0), L);
          const s0 = Math.min(Math.max(d.offsetMm, 0), L - w);
          return [s0, s0 + w] as [number, number];
        })
        .sort((p, q) => p[0] - q[0]);
      let t = 0;
      for (const [s0, s1] of [...spans, [L, L] as [number, number]]) {
        if (s0 > t) {
          this.roomGroup.add(this.wallQuad(at(t), at(s0), 0, WALL_H, 0, wallMat));
          this.roomGroup.add(this.wallQuad(at(t), at(s0), 0, 0.08, 0.012, skirtMat));
        }
        if (s1 > s0) this.roomGroup.add(this.wallQuad(at(s0), at(s1), DOOR_H, WALL_H, 0, wallMat));
        t = Math.max(t, s1);
      }
    }
    const slab = new THREE.Mesh(new THREE.ShapeGeometry(regionShapes(floor)), new THREE.MeshStandardMaterial({ color: '#77746e' }));
    slab.geometry.rotateX(-Math.PI / 2);
    slab.receiveShadow = true;
    this.roomGroup.add(slab);
    for (const o of obstacles) this.roomGroup.add(obstacleMesh(o));

    const b = bbox(outline);
    const cx = (b.minX + b.maxX) / 2000, cz = -(b.minY + b.maxY) / 2000;
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 1000;
    this.sun.position.set(cx - span * 0.6, span * 1.4, cz + span * 0.9);
    this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -span;
    sc.right = sc.top = span;
    sc.near = 0.1;
    sc.far = span * 4;
    sc.updateProjectionMatrix();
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

  setFloor(layout: Layout, p: Product, groutHex: string, showCuts: boolean) {
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    const t = p.thicknessMm / 1000;
    const L = p.tile.lengthMm, W = p.tile.widthMm;
    const bevel = p.rectified ? 0.0007 : 0.0016;

    const grout = new THREE.Mesh(
      new THREE.ShapeGeometry(regionShapes(this.floor)),
      new THREE.MeshStandardMaterial({ color: groutHex, roughness: 0.95 }),
    );
    grout.geometry.rotateX(-Math.PI / 2);
    grout.position.y = t - 0.0012;
    grout.receiveShadow = true;
    this.floorGroup.add(grout);

    const byFace: THREE.BufferGeometry[][] = Array.from({ length: p.faces }, () => []);
    for (const piece of layout.pieces) {
      if (cleanPolygon(piece.poly).length < 3) continue;
      const face = piece.key % p.faces;
      const flip = ((piece.key >>> 7) & 1) === 1;
      const toUV = (x: number, y: number) => {
        const l = rotate({ x: x * 1000 - piece.cx, y: y * 1000 - piece.cy }, -piece.rotDeg);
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
      const maps = faceMaps(p, face);
      const map = new THREE.CanvasTexture(maps.color);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      const normalMap = new THREE.CanvasTexture(maps.normal);
      const mat = new THREE.MeshStandardMaterial({
        map,
        normalMap,
        normalScale: new THREE.Vector2(NORMAL_SCALE[p.finish], NORMAL_SCALE[p.finish]),
        roughness: ROUGHNESS[p.finish],
      });
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      for (const g of list) g.dispose();
      mesh.receiveShadow = true;
      this.floorGroup.add(mesh);
    });

    if (showCuts) {
      const cut = layout.pieces.filter((q) => q.kind === 'cut');
      const mk = (pieces: typeof cut, color: string) => {
        if (!pieces.length) return;
        const g = mergeGeometries(pieces.map((q) => new THREE.ShapeGeometry(pieceShapes(q))));
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }));
        m.position.y = t + 0.002;
        this.cutGroup.add(m);
      };
      mk(cut.filter((q) => !q.sliver), '#f59e0b');
      mk(cut.filter((q) => q.sliver), '#dc2626');
    }
    this.dirty = true;
  }

  setView(mode: ViewMode) {
    const b = bbox(this.room);
    const cx = (b.minX + b.maxX) / 2000, cz = -(b.minY + b.maxY) / 2000;
    const w = (b.maxX - b.minX) / 1000, dep = (b.maxY - b.minY) / 1000;
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
    // Leave room around the floor for the dimension lines (about 0.4 m out) and their labels.
    const margin = 1.0;
    if (mode === 'top') {
      this.controls.target.set(cx, 0, cz + 0.12 * (dep + margin));
      const dist = Math.max((w + margin * 2) / 2 / Math.tan(hHalf), (dep + margin * 2) / 2 / Math.tan(vHalf)) * 1.08;
      this.camera.position.set(cx, dist, this.controls.target.z + 0.001);
    } else {
      // fit the floor's bounding sphere from the front-left, looking down about 40 degrees;
      // aim a little in front of the centre so the floor sits above the buttons at the bottom
      const r = Math.hypot(w, dep) / 2 + margin * 0.6;
      const dist = r / Math.sin(Math.min(vHalf, hHalf));
      this.controls.target.set(cx, 0, cz + 0.1 * dep);
      const dir = new THREE.Vector3(-0.38, 0.8, 0.95).normalize();
      const t = this.controls.target;
      this.camera.position.set(t.x + dir.x * dist, dir.y * dist, t.z + dir.z * dist);
    }
    this.controls.update();
    this.dirty = true;
  }

  /** Called after every frame that moved; for HTML labels that follow the floor. */
  onViewChange(fn: () => void): () => void {
    this.listeners.add(fn);
    this.dirty = true;
    return () => this.listeners.delete(fn);
  }

  /** Plan point (mm) at height h (m) -> CSS pixels inside the host. */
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

  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.controls.dispose();
    this.clear(this.floorGroup);
    this.clear(this.cutGroup);
    this.clear(this.roomGroup);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
