import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { brandOf, pricePerM2, products } from './catalog/demo';
import { effectiveRules } from './catalog/rules';
import type { Look, Product } from './catalog/types';
import { quoteFromArea, quoteFromLayout } from './engine/estimate';
import { bbox, rectRoom } from './engine/geometry';
import type { FloorState } from './engine/labor';
import { layoutRoom } from './engine/layout';
import { buildRegion, quadFromSides, templateParts, unionParts, wallsOf } from './engine/region';
import type { FloorRegion, ObstacleKind, PatternId, Polygon } from './engine/types';
import { discardsWork, enterDetail, newProject, newRoomShape, resizeTemplate, roomOutline, roomRegion, wallsPolygon, type Room } from './project/model';
import { loadProject, saveProject } from './project/storage';
import type { Insets } from './render/fit';
import type { FloorScene, ViewMode } from './render/scene';
import { fmt, T } from './text';
import { Switch } from './ui/controls';
import { CornerOverlay } from './ui/CornerOverlay';
import { DimOverlay, type DimDef } from './ui/DimOverlay';
import { Keypad, type KeypadSpec } from './ui/Keypad';
import { moveWithin } from './ui/move';
import { angleFor, dirOptions, PatternStep, type Dir } from './ui/PatternStep';
import { PatternThumb } from './ui/PatternThumb';
import { Pins, type Pin } from './ui/Pins';
import { QuotePage } from './ui/QuotePage';
import { addTargets, alongWall, doorDims, newPartOnWall, obstacleDims, partDims, wallDims } from './ui/roomDims';
import { Sheet } from './ui/Sheet';
import { ShapeIcon, ShapeSheet, type Mode } from './ui/ShapeSheet';
import { SummaryStep } from './ui/SummaryStep';
import { swatchUrl } from './ui/swatch';
import { TileStep } from './ui/TileStep';
import { Viewer } from './ui/Viewer';

const DEFAULT_GROUT: Record<Look, string> = { wood: 'brown', stone: 'white', plain: 'light-grey' };
const OBSTACLE_SIZE: Record<ObstacleKind, { w: number; d: number }> = {
  column: { w: 400, d: 400 },
  'column-round': { w: 400, d: 400 },
  cabinet: { w: 2000, d: 600 },
  stair: { w: 900, d: 2400 },
  bathtub: { w: 1700, d: 750 },
};
const WALLS_KEY = 'pisa-floor:walls';
const uid = () => Math.random().toString(36).slice(2, 8);
const cm = (mm: number) => `${fmt(mm / 10, 0)} ${T.cmUnit}`;

type SheetKind = 'shape' | 'add' | 'tile' | 'pattern' | 'price' | 'steps';
type Sel = { kind: 'obstacle' | 'door'; id: string } | null;

const Icon = ({ d, size = 20 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ICON = {
  back: 'M15 5l-7 7 7 7',
  next: 'M5 12h14M13 6l6 6-6 6',
  up: 'M6 15l6-6 6 6',
  walls: 'M3 20V6l6-3v14M9 17l12-3V3L9 6',
  top: 'M4 4h16v16H4zM4 12h16M12 4v16',
  cuts: 'M6 4v16M18 4v16M4 8h16M4 16h16',
  plus: 'M12 5v14M5 12h14',
  door: 'M6 21V4h10v17M4 21h16M13 12h.01',
};

export default function App() {
  const [project, setProject] = useState(() => loadProject(localStorage) ?? newProject());
  const [step, setStep] = useState(0);
  const [view, setView] = useState<ViewMode>('room');
  const [showCuts, setShowCuts] = useState(false);
  const [walls, setWalls] = useState(() => localStorage.getItem(WALLS_KEY) !== 'off');
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [pad, setPad] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<'part' | 'door' | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [fitKey, setFitKey] = useState(0);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [quoteShot, setQuoteShot] = useState<string | null | undefined>(undefined);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [insets, setInsets] = useState<Insets>({ top: 0, bottom: 0 });
  const sceneRef = useRef<FloorScene | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const refit = () => setFitKey((k) => k + 1);

  useEffect(() => saveProject(localStorage, project), [project]);
  useEffect(() => localStorage.setItem(WALLS_KEY, walls ? 'on' : 'off'), [walls]);

  // The bars at the top and the dock at the bottom cover the 3D view: keep the floor between them.
  useLayoutEffect(() => {
    const top = topRef.current, dock = dockRef.current, stage = stageRef.current;
    if (!top || !dock || !stage) return;
    const measure = () => {
      const s = stage.getBoundingClientRect();
      const t = Math.round(top.getBoundingClientRect().bottom - s.top);
      const b = Math.round(s.bottom - dock.getBoundingClientRect().top);
      setInsets((i) => (Math.abs(i.top - t) < 2 && Math.abs(i.bottom - b) < 2 ? i : { top: t, bottom: b }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(top);
    ro.observe(dock);
    ro.observe(stage);
    measure();
    return () => ro.disconnect();
  }, []);

  const room = project.rooms[project.activeRoom];
  const updateRoom = (f: (r: Room) => Room) =>
    setProject((p) => ({ ...p, updatedAt: new Date().toISOString(), rooms: p.rooms.map((r, i) => (i === p.activeRoom ? f(r) : r)) }));
  const fin = room.finish;
  const setFinish = (patch: Partial<Room['finish']>) => updateRoom((r) => ({ ...r, finish: { ...r.finish, ...patch } }));

  const product = products.find((p) => p.id === fin.productId) ?? products[0];
  const brand = brandOf(product);
  const grout = brand.groutColors.find((g) => g.id === fin.groutId) ?? brand.groutColors[0];

  // The floor to show and count. Area-only rooms show a square of the same area.
  const regionRes = useMemo(() => roomRegion(room), [room]);
  const { region, outline, error, areaOnly } = useMemo((): { region: FloorRegion; outline: Polygon; error?: string; areaOnly?: { areaM2: number; perimeterM: number } } => {
    if ('region' in regionRes) {
      const o = roomOutline(room);
      return { region: regionRes.region, outline: 'error' in o ? regionRes.region.outer : o };
    }
    if ('areaM2' in regionRes) {
      const side = Math.sqrt(regionRes.areaM2) * 1000;
      const sq = rectRoom(side, side);
      return { region: buildRegion(sq, [], []), outline: sq, areaOnly: regionRes };
    }
    // a detached added part: show the template alone and say why
    const s = room.shape.mode === 'parts' ? room.shape : newRoomShape();
    const fallback = s.mode === 'parts' ? unionParts(templateParts(s.template, s.dims)) : { error: 'empty' as const };
    const o = 'outer' in fallback ? fallback.outer : rectRoom(4200, 3400);
    return { region: buildRegion(o, room.obstacles, room.doors), outline: o, error: T.disjoint };
  }, [regionRes, room]);

  const box = bbox(outline);
  const b = bbox(region.outer);
  const roomWider = b.maxX - b.minX >= b.maxY - b.minY;
  const angleDeg = angleFor(fin.pattern, fin.dir, roomWider);
  const params = useMemo(
    () => ({ tile: product.tile, jointMm: fin.jointMm, pattern: fin.pattern, angleDeg, start: fin.start, seed: 11 }),
    [product.tile, fin.jointMm, fin.pattern, angleDeg, fin.start],
  );
  const input = useDeferredValue({ region, outline, params });
  const layout = useMemo(() => layoutRoom(input.region, input.params), [input]);
  const opts = { jointMm: fin.jointMm, sparePercent: fin.sparePercent, pattern: fin.pattern, angleDeg };
  const quote = areaOnly
    ? quoteFromArea(areaOnly.areaM2, areaOnly.perimeterM, product, brand, room.site, opts)
    : quoteFromLayout(input.region, layout, product, brand, room.site, opts);

  const chooseProduct = (p: Product) => {
    const r = effectiveRules(p, brandOf(p));
    setFinish({
      productId: p.id,
      jointMm: r.jointMm,
      sparePercent: r.sparePercent,
      pattern: r.patterns.includes(fin.pattern) ? fin.pattern : r.patterns.includes('offset-third') && p.look === 'wood' ? 'offset-third' : r.patterns[0],
      ...(p.look !== product.look ? { groutId: DEFAULT_GROUT[p.look] } : {}),
    });
  };
  const choosePattern = (id: PatternId) => setFinish({ pattern: id, ...(dirOptions(product, id).includes(fin.dir) ? {} : { dir: 'along' }) });

  // ---- room sizes, edited on the 3D view
  const wallsInfo = useMemo(() => {
    if (room.shape.mode !== 'walls') return null;
    const wp = wallsPolygon(room.shape);
    const w = room.shape.walls;
    const n = w.length;
    const lengths = w.map((x) => x.lengthMm);
    return {
      poly: wp.poly,
      lengths,
      angles: w.map((_, i) => 180 - w[(i - 1 + n) % n].turnDeg),
      gapMm: wp.gapMm,
      mismatchMm: n === 4 ? Math.max(Math.abs(lengths[0] - lengths[2]), Math.abs(lengths[1] - lengths[3])) : 0,
      diagonalMm: n === 4 ? Math.hypot(wp.poly[2].x - wp.poly[0].x, wp.poly[2].y - wp.poly[0].y) : 0,
    };
  }, [room.shape]);

  const selObstacle = sel?.kind === 'obstacle' ? room.obstacles.find((o) => o.id === sel.id) : undefined;
  const selDoorIdx = sel?.kind === 'door' ? room.doors.findIndex((d) => d.id === sel.id) : -1;
  const selDoor = selDoorIdx >= 0 ? room.doors[selDoorIdx] : undefined;
  const roomDims: DimDef[] = wallsInfo
    ? [
        ...wallDims(wallsInfo.poly, wallsInfo.lengths),
        ...(wallsInfo.lengths.length === 4
          ? [{ key: 'diag', label: T.diagonal, a: wallsInfo.poly[0], b: wallsInfo.poly[2], valueMm: wallsInfo.diagonalMm, inside: true, offsetMm: 0 }]
          : []),
      ]
    : partDims(room);
  const editDims: DimDef[] = selObstacle ? obstacleDims(selObstacle, box) : selDoor ? doorDims(selDoor, outline) : roomDims;
  const dims: DimDef[] = step !== 0 || areaOnly || addMode ? [] : editDims;

  const rangeOf = (key: string): [number, number] => {
    if (key === 'ow' || key === 'od') return [50, 20000];
    if (key === 'ox' || key === 'oy' || key === 'doff') return [0, 30000];
    if (key === 'dw') return [400, 6000];
    if (key === 'diag') return [300, 60000];
    if (room.shape.mode !== 'parts') return [300, 30000];
    const { w, d } = room.shape.dims;
    if (key === 'w' || key === 'd') return [600, 30000];
    if (key === 'a') return [300, w - 300];
    if (key === 'b') return [300, d - 300];
    if (key.endsWith('offset')) return [0, 20000];
    return [300, 20000];
  };
  const setAngle = (i: number, deg: number) =>
    updateRoom((r) => {
      if (r.shape.mode !== 'walls') return r;
      const n = r.shape.walls.length;
      const walls = r.shape.walls.map((w, j) => (j === (i - 1 + n) % n ? { ...w, turnDeg: 180 - deg } : w));
      return { ...r, shape: { ...r.shape, walls } };
    });
  const setDim = (key: string, mm: number) =>
    updateRoom((r) => {
      if (selObstacle && ['ow', 'od', 'ox', 'oy'].includes(key)) {
        const o = selObstacle;
        const next =
          key === 'ow' ? { ...o, w: mm, ...(o.kind === 'column-round' ? { d: mm } : {}) } : key === 'od' ? { ...o, d: mm } : key === 'ox' ? { ...o, x: box.minX + mm } : { ...o, y: box.minY + mm };
        return { ...r, obstacles: r.obstacles.map((x) => (x.id === o.id ? moveWithin(next, next.x, next.y, box) : x)) };
      }
      if (selDoor && (key === 'dw' || key === 'doff')) {
        const len = alongWall(outline, selDoor.edge, 0).len;
        const widthMm = key === 'dw' ? Math.min(mm, len) : selDoor.widthMm;
        const offsetMm = Math.max(0, Math.min(key === 'doff' ? mm : selDoor.offsetMm, len - widthMm));
        return { ...r, doors: r.doors.map((d) => (d.id === selDoor.id ? { ...d, widthMm, offsetMm } : d)) };
      }
      const wm = /^wall(\d+)$/.exec(key);
      if (wm && r.shape.mode === 'walls') {
        const walls = r.shape.walls.map((w, j) => (j === Number(wm[1]) ? { ...w, lengthMm: mm } : w));
        return { ...r, shape: { ...r.shape, walls } };
      }
      if (r.shape.mode !== 'parts') return r;
      const m = /^e(\d+)(len|depth|offset)$/.exec(key);
      if (m) {
        const extra = r.shape.extra.map((e, i) => (i === Number(m[1]) ? { ...e, [m[2]]: mm } : e));
        return { ...r, shape: { ...r.shape, extra } };
      }
      return resizeTemplate(r, { ...r.shape.dims, [key]: mm });
    });

  // ---- the number pad: which value, its range, and what OK does
  const padSpec = (key: string): KeypadSpec | null => {
    if (key === 'area') return { id: key, title: T.areaInput, unit: T.areaUnit, value: room.shape.mode === 'area' ? room.shape.areaM2 : Math.round(quote.areaM2 * 100) / 100, min: 0.5, max: 2000, decimal: true };
    const am = /^angle(\d+)$/.exec(key);
    if (am && wallsInfo) {
      const i = Number(am[1]);
      return { id: key, title: T.cornerN(i + 1), unit: '°', value: Math.round(wallsInfo.angles[i] * 10) / 10, min: 30, max: 270, decimal: true, note: () => T.angleHint };
    }
    const d = editDims.find((x) => x.key === key);
    if (!d) return null;
    const [min, max] = rangeOf(key);
    return { id: key, title: d.label, unit: T.cmUnit, value: d.valueMm / 10, min: Math.ceil(min / 10), max: Math.floor(max / 10), note: (v) => `= ${fmt(v / 100)} ${T.metre}` };
  };
  const onPadOk = (key: string, v: number): string | null => {
    if (key === 'area') updateRoom((r) => ({ ...r, shape: { mode: 'area', areaM2: v } }));
    else if (key.startsWith('angle')) setAngle(Number(key.slice(5)), v);
    else if (key === 'diag') {
      if (!wallsInfo || wallsInfo.lengths.length !== 4) return null;
      const q = quadFromSides(wallsInfo.lengths as [number, number, number, number], v * 10);
      if ('error' in q) return T.diagImpossible;
      updateRoom((r) => (r.shape.mode === 'walls' ? { ...r, shape: { ...r.shape, walls: wallsOf(q) } } : r));
    } else setDim(key, Math.round(v * 10));
    setPad(null);
    refit();
    return null;
  };
  const openPad = (key: string) => {
    setSheet(null);
    setPad(key);
    setSeen((s) => ({ ...s, dim: true }));
  };

  const goStep = (i: number) => {
    setStep(i);
    setSheet(i === 3 ? 'price' : null);
    setPad(null);
    setAddMode(null);
    setSel(null);
  };
  const openSheet = (k: SheetKind) => {
    setPad(null);
    setSheet(k);
    if (k === 'tile' || k === 'pattern') setSeen((s) => ({ ...s, [k]: true }));
  };

  const setMode = (m: Mode) => {
    if (m === room.shape.mode) return;
    if (discardsWork(room, m) && !window.confirm(m === 'walls' ? T.detailWarn : T.discardWarn)) return;
    if (m === 'walls') updateRoom((r) => enterDetail(r));
    else if (m === 'area') updateRoom((r) => ({ ...r, shape: { mode: 'area', areaM2: Math.round(quote.areaM2 * 100) / 100 || 12 } }));
    else updateRoom((r) => ({ ...r, shape: newRoomShape() }));
    setSel(null);
    setAddMode(null);
    refit();
  };

  const addObstacle = (kind: ObstacleKind) => {
    const s = OBSTACLE_SIZE[kind];
    const o = { id: uid(), kind, w: s.w, d: s.d, x: Math.round((box.minX + box.maxX - s.w) / 2), y: Math.round((box.minY + box.maxY - s.d) / 2), tiledUnder: false };
    updateRoom((r) => ({ ...r, obstacles: [...r.obstacles, o] }));
    setSheet(null);
    setSel({ kind: 'obstacle', id: o.id });
  };
  const onWallTarget = (edge: number) => {
    if (addMode === 'part') {
      const a = outline[edge], bb = outline[(edge + 1) % outline.length];
      updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, extra: [...r.shape.extra, newPartOnWall(a, bb)] } } : r));
      refit();
    } else if (addMode === 'door') {
      const len = alongWall(outline, edge, 0).len;
      const widthMm = Math.min(800, len);
      const door = { id: uid(), edge, offsetMm: Math.max(0, Math.round((len - widthMm) / 2)), widthMm, otherFloor: false };
      updateRoom((r) => ({ ...r, doors: [...r.doors, door] }));
      setSel({ kind: 'door', id: door.id });
    }
    setAddMode(null);
  };

  // ---- pins on the room: + on walls while adding, a marker on every door
  const pins: Pin[] = [];
  if (step === 0 && !areaOnly) {
    const out = (edge: number, t: number, by: number) => {
      const w = alongWall(outline, edge, t);
      return { x: w.p.x + w.dir.y * by, y: w.p.y - w.dir.x * by };
    };
    if (addMode) {
      const edges = addMode === 'part' ? addTargets(outline).map((t) => t.edge) : outline.map((_, i) => i).filter((i) => alongWall(outline, i, 0).len >= 500);
      for (const e of edges)
        pins.push({ key: `add${e}`, at: out(e, alongWall(outline, e, 0).len / 2, 450), label: '+', aria: `${addMode === 'part' ? T.addPart : T.addDoor} ${T.wallN(e + 1)}`, className: 'pin add', onTap: () => onWallTarget(e) });
    } else if (!sel) {
      room.doors.forEach((d, i) =>
        pins.push({
          key: d.id,
          at: out(d.edge, d.offsetMm + d.widthMm / 2, -350),
          label: (
            <>
              <Icon d={ICON.door} size={16} />
              {i + 1}
            </>
          ),
          aria: T.doorN(i + 1),
          className: 'pin door',
          onTap: () => setSel({ kind: 'door', id: d.id }),
        }),
      );
    }
  }

  // ---- taps and drags on the 3D view (latest state read through refs: listeners are set once)
  const tapRef = useRef<(x: number, y: number) => void>(() => {});
  tapRef.current = (x, y) => {
    const scene = sceneRef.current;
    if (!scene || pad) return;
    if (step === 0 && !addMode && !areaOnly) {
      const id = scene.pickObstacle(x, y);
      if (id) {
        setSel({ kind: 'obstacle', id });
        setSheet(null);
      } else if (sel) setSel(null);
    } else if (step === 1) openSheet('tile');
    else if (step === 2) openSheet('pattern');
  };
  const live = useRef({ step, sel, room, box });
  live.current = { step, sel, room, box };
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let down: { x: number; y: number; t: number; drag?: { id: string; dx: number; dy: number } } | null = null;
    const onDown = (e: PointerEvent) => {
      const scene = sceneRef.current;
      if (!scene || (e.target as Element).closest('button')) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      const L = live.current;
      if (L.step === 0 && L.sel?.kind === 'obstacle' && scene.pickObstacle(e.clientX, e.clientY) === L.sel.id) {
        const p = scene.floorPoint(e.clientX, e.clientY);
        const o = L.room.obstacles.find((x) => x.id === L.sel!.id);
        if (p && o) {
          down.drag = { id: o.id, dx: o.x - p.x, dy: o.y - p.y };
          scene.setOrbit(false);
          e.stopPropagation();
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // not a live pointer (some browsers): moves still arrive while the finger is over the view
          }
        }
      }
    };
    const onMove = (e: PointerEvent) => {
      const scene = sceneRef.current;
      if (!down?.drag || !scene) return;
      const p = scene.floorPoint(e.clientX, e.clientY);
      if (!p) return;
      const { id, dx, dy } = down.drag;
      const bx = live.current.box;
      updateRoom((r) => ({ ...r, obstacles: r.obstacles.map((o) => (o.id === id ? moveWithin(o, p.x + dx, p.y + dy, bx) : o)) }));
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d) return;
      if (d.drag) {
        sceneRef.current?.setOrbit(true);
        return;
      }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 600) return;
      if ((e.target as Element).closest('button')) return;
      tapRef.current(e.clientX, e.clientY);
    };
    el.addEventListener('pointerdown', onDown, true);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- what the line under the top bar says
  const warn =
    step === 0
      ? error ?? (wallsInfo && wallsInfo.gapMm > 10 ? T.gap(fmt(wallsInfo.gapMm / 10, 1)) : wallsInfo && wallsInfo.mismatchMm > 10 ? T.mismatch(fmt(wallsInfo.mismatchMm / 10, 1)) : null)
      : step === 3
        ? error ?? null
        : null;
  const hint = addMode
    ? addMode === 'part'
      ? T.addPartHint
      : T.addDoorHint
    : step === 0 && selObstacle
      ? T.dragHint
      : step === 0 && !sel && !seen.dim && !areaOnly
        ? T.dimHint
        : step === 1 && !seen.tile
          ? T.tapFloorTile
          : step === 2 && !seen.pattern
            ? T.tapFloorPattern
            : null;
  const notice = warn ?? hint;

  const dirLabel: Record<Dir, string> = { along: T.dirAlong, across: T.dirAcross, diagonal: T.dirDiagonal };
  const fill = product.texture.kind === 'wood' ? product.texture.light : product.texture.base;
  const swatch = useMemo(() => swatchUrl(product), [product]);

  // ---- the bar above the buttons: what is chosen in this step, and how to change it
  const contextBar = () => {
    if (step === 0) {
      if (addMode)
        return (
          <div className="ctx">
            <div className="ctx-text">
              <b>{addMode === 'part' ? T.addPart : T.addDoor}</b>
              <small>{T.pickWall}</small>
            </div>
            <button type="button" className="chip" onClick={() => setAddMode(null)}>
              {T.cancel}
            </button>
          </div>
        );
      if (selObstacle) {
        const o = selObstacle;
        return (
          <div className="ctx">
            <div className="ctx-text">
              <b>{T.obstacleKinds[o.kind]}</b>
              <small className="num">{o.kind === 'column-round' ? `ø ${cm(o.w)}` : `${fmt(o.w / 10, 0)} × ${cm(o.d)}`}</small>
            </div>
            <button
              type="button"
              className="chip"
              aria-pressed={o.tiledUnder}
              onClick={() => updateRoom((r) => ({ ...r, obstacles: r.obstacles.map((x) => (x.id === o.id ? { ...x, tiledUnder: !x.tiledUnder } : x)) }))}
            >
              {T.tiledUnderShort}
            </button>
            <button
              type="button"
              className="chip danger"
              onClick={() => {
                updateRoom((r) => ({ ...r, obstacles: r.obstacles.filter((x) => x.id !== o.id) }));
                setSel(null);
              }}
            >
              {T.remove}
            </button>
            <button type="button" className="chip solid" onClick={() => setSel(null)}>
              {T.done}
            </button>
          </div>
        );
      }
      if (selDoor) {
        const d = selDoor;
        return (
          <div className="ctx">
            <div className="ctx-text">
              <b>{T.doorN(selDoorIdx + 1)}</b>
              <small className="num">
                {T.width} {cm(d.widthMm)}
              </small>
            </div>
            <button
              type="button"
              className="chip"
              aria-pressed={d.otherFloor}
              onClick={() => updateRoom((r) => ({ ...r, doors: r.doors.map((x) => (x.id === d.id ? { ...x, otherFloor: !x.otherFloor } : x)) }))}
            >
              {T.otherFloorShort}
            </button>
            <button
              type="button"
              className="chip danger"
              onClick={() => {
                updateRoom((r) => ({ ...r, doors: r.doors.filter((x) => x.id !== d.id) }));
                setSel(null);
              }}
            >
              {T.remove}
            </button>
            <button type="button" className="chip solid" onClick={() => setSel(null)}>
              {T.done}
            </button>
          </div>
        );
      }
      const s = room.shape;
      return (
        <div className="ctx">
          <span className="ctx-icon">{s.mode === 'parts' ? <ShapeIcon t={s.template} size={22} /> : <Icon d={s.mode === 'walls' ? ICON.walls : ICON.top} size={22} />}</span>
          <button type="button" className="ctx-text" onClick={() => (s.mode === 'area' ? openPad('area') : openSheet('shape'))}>
            <b>{s.mode === 'parts' ? T.templates[s.template] : T.modes[s.mode]}</b>
            <small className="num">{T.area(fmt(quote.areaM2))}</small>
          </button>
          <button type="button" className="chip" onClick={() => openSheet('shape')}>
            {T.editShape}
          </button>
          {s.mode !== 'area' && (
            <button type="button" className="chip" onClick={() => openSheet('add')}>
              <Icon d={ICON.plus} size={16} />
              {T.add}
            </button>
          )}
        </div>
      );
    }
    if (step === 1)
      return (
        <div className="ctx">
          <span className="ctx-swatch" style={{ backgroundColor: fill, backgroundImage: swatch ? `url(${swatch})` : undefined }} />
          <button type="button" className="ctx-text" onClick={() => openSheet('tile')}>
            <b>{product.name}</b>
            <small className="num">
              {T.baht(pricePerM2(product))}
              {T.perM2} · {T.sizeCm(product.tile.lengthMm, product.tile.widthMm)}
            </small>
          </button>
          <button type="button" className="chip" onClick={() => openSheet('tile')}>
            {T.change}
          </button>
        </div>
      );
    if (step === 2)
      return (
        <div className="ctx">
          <span className="ctx-thumb">
            <PatternThumb tile={product.tile} pattern={fin.pattern} angleDeg={angleFor(fin.pattern, fin.dir, true)} fill={fill} />
          </span>
          <button type="button" className="ctx-text" onClick={() => openSheet('pattern')}>
            <b>{T.patterns[fin.pattern]}</b>
            <small>
              {dirLabel[fin.dir]} · {T.joint} {fin.jointMm} {T.mm}
            </small>
          </button>
          <button type="button" className="chip" onClick={() => openSheet('pattern')}>
            {T.change}
          </button>
        </div>
      );
    return (
      <div className="ctx">
        <button type="button" className="ctx-text" onClick={() => openSheet('price')}>
          <b>
            {T.buy} {T.boxes(quote.boxes)}
          </b>
          <small className="num">{T.area(fmt(quote.areaM2))}</small>
        </button>
        <button type="button" className="chip" onClick={() => openSheet('price')}>
          {T.details}
        </button>
      </div>
    );
  };

  const sheetBody = (k: SheetKind) => {
    if (k === 'shape')
      return (
        <ShapeSheet
          room={room}
          areaM2={quote.areaM2}
          onMode={setMode}
          onTemplate={(t) => {
            updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, template: t } } : r));
            refit();
          }}
          onRemovePart={(i) => updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, extra: r.shape.extra.filter((_, j) => j !== i) } } : r))}
          onArea={() => openPad('area')}
          onRestart={() => {
            updateRoom((r) => ({ ...r, shape: newRoomShape(), doors: [], obstacles: [] }));
            setSel(null);
            refit();
          }}
        />
      );
    if (k === 'add')
      return (
        <div className="add-grid">
          {room.shape.mode === 'parts' && (
            <button
              type="button"
              className="add-card"
              onClick={() => {
                setSheet(null);
                setAddMode('part');
              }}
            >
              <Icon d={ICON.plus} size={26} />
              {T.addPart}
            </button>
          )}
          <button
            type="button"
            className="add-card"
            onClick={() => {
              setSheet(null);
              setAddMode('door');
            }}
          >
            <Icon d={ICON.door} size={26} />
            {T.door}
          </button>
          {(Object.keys(OBSTACLE_SIZE) as ObstacleKind[]).map((kind) => (
            <button key={kind} type="button" className="add-card" onClick={() => addObstacle(kind)}>
              <i className={`ob-icon ${kind}`} aria-hidden="true" />
              {T.obstacleKinds[kind]}
            </button>
          ))}
        </div>
      );
    if (k === 'tile') return <TileStep product={product} onProduct={chooseProduct} />;
    if (k === 'pattern')
      return (
        <PatternStep
          product={product}
          brand={brand}
          pattern={fin.pattern}
          dir={fin.dir}
          roomWider={roomWider}
          start={fin.start}
          joint={fin.jointMm}
          groutId={grout.id}
          onPattern={choosePattern}
          onDir={(dir) => setFinish({ dir })}
          onStart={(start) => setFinish({ start })}
          onJoint={(jointMm) => setFinish({ jointMm })}
          onGrout={(groutId) => setFinish({ groutId })}
        />
      );
    if (k === 'price')
      return (
        <>
          <div className="step site">
            <div className="field">
              <span className="label">{T.floorNow}</span>
              <div className="choices">
                {(['flat', 'uneven', 'overlay', 'remove'] as FloorState[]).map((f) => (
                  <button key={f} type="button" className="choice" aria-pressed={room.site.floor === f} onClick={() => updateRoom((r) => ({ ...r, site: { ...r.site, floor: f } }))}>
                    {T.floors[f]}
                  </button>
                ))}
              </div>
              <p className="hint">{T.floorHint[room.site.floor]}</p>
            </div>
            <Switch label={T.wet} hint={T.wetHint} checked={room.site.wet} onChange={(wet) => updateRoom((r) => ({ ...r, site: { ...r.site, wet } }))} />
          </div>
          <SummaryStep
            error={error}
            q={quote}
            brand={brand}
            grout={grout}
            spare={fin.sparePercent}
            showCuts={showCuts}
            onSpare={(sparePercent) => setFinish({ sparePercent })}
            onShowCuts={setShowCuts}
          />
        </>
      );
    return (
      <ol className="step-list">
        {T.steps.map((s, i) => (
          <li key={s}>
            <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => goStep(i)}>
              <span className="n">{i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>
    );
  };
  const sheetTitle: Record<SheetKind, string> = { shape: T.roomShape, add: T.addTitle, tile: T.pickTile, pattern: T.steps[2], price: T.steps[3], steps: T.allSteps };
  const spec = pad ? padSpec(pad) : null;

  return (
    <div className="app">
      <section className="stage" ref={stageRef} aria-label={T.stageLabel}>
        <div ref={setHost} className="canvas-host" />
        <Viewer
          room={input.outline}
          region={input.region}
          obstacles={areaOnly ? [] : room.obstacles}
          doors={areaOnly ? [] : room.doors}
          layout={layout}
          product={product}
          groutHex={grout.hex}
          showCuts={showCuts}
          walls={walls}
          selected={selObstacle?.id ?? null}
          view={view}
          fitKey={fitKey}
          insets={insets}
          host={host}
          overlay={(scene) => {
            sceneRef.current = scene;
            return (
              <>
                {step === 0 && wallsInfo && !addMode && !sel && (
                  <CornerOverlay scene={scene} poly={wallsInfo.poly} angles={wallsInfo.angles} active={pad?.startsWith('angle') ? Number(pad.slice(5)) : null} onPick={(i) => openPad(`angle${i}`)} />
                )}
                <DimOverlay scene={scene} dims={dims} active={pad} onPick={openPad} />
                <Pins scene={scene} pins={pins} />
              </>
            );
          }}
        />
      </section>

      <div className="topbar" ref={topRef}>
        <button type="button" className="round-btn" aria-label={T.back}>
          <Icon d={ICON.back} size={22} />
        </button>
        <button type="button" className="step-pill" onClick={() => openSheet('steps')} aria-label={T.stepOf(step + 1, T.steps.length, T.steps[step])}>
          <b>{T.steps[step]}</b>
          <span className="dashes" aria-hidden="true">
            {T.steps.map((s, i) => (
              <i key={s} className={i <= step ? 'on' : undefined} />
            ))}
          </span>
        </button>
        <span className="round-spacer" />
      </div>

      {notice && (
        <p className={warn ? 'notice warn-chip' : 'notice'} style={{ top: insets.top + 8 }} role={warn ? 'alert' : undefined}>
          {notice}
        </p>
      )}

      <div className="tools" style={{ top: insets.top + 8 }}>
        <button type="button" className="tool" aria-pressed={view === 'top'} onClick={() => setView(view === 'top' ? 'room' : 'top')}>
          <Icon d={ICON.top} size={18} />
          {T.toolTop}
        </button>
        <button type="button" className="tool" aria-pressed={walls} onClick={() => setWalls(!walls)}>
          <Icon d={ICON.walls} size={18} />
          {T.toolWalls}
        </button>
        {!areaOnly && (
          <button type="button" className="tool" aria-pressed={showCuts} onClick={() => setShowCuts(!showCuts)}>
            <Icon d={ICON.cuts} size={18} />
            {T.toolCuts}
          </button>
        )}
      </div>

      <span className="badge-sim" style={{ bottom: insets.bottom + 8 }}>
        {T.simulated}
      </span>

      <div className="dock" ref={dockRef}>
        {spec ? (
          <Keypad key={spec.id} {...spec} onOk={(v) => onPadOk(spec.id, v)} onClose={() => setPad(null)} />
        ) : sheet ? (
          <Sheet title={sheetTitle[sheet]} onClose={() => setSheet(null)}>
            {sheetBody(sheet)}
          </Sheet>
        ) : (
          contextBar()
        )}
        <nav className="navbar">
          <button type="button" className="price-pill" onClick={() => (sheet === 'price' ? setSheet(null) : openSheet('price'))} aria-label={`${T.steps[3]} ${T.baht(quote.totals.all)}`}>
            <b className="num">{T.baht(quote.totals.all)}</b>
            <Icon d={ICON.up} size={16} />
          </button>
          <span className="nav-gap" />
          <button type="button" className="round-btn" aria-label={T.prev} disabled={step === 0} onClick={() => goStep(step - 1)}>
            <Icon d={ICON.back} size={22} />
          </button>
          {step < 3 ? (
            <button type="button" className="primary next" onClick={() => goStep(step + 1)}>
              {T.next}
              <Icon d={ICON.next} size={20} />
            </button>
          ) : (
            <button type="button" className="primary next" disabled={!!error} onClick={() => setQuoteShot(sceneRef.current?.snapshot() ?? null)}>
              {T.requestQuote}
            </button>
          )}
        </nav>
      </div>

      {quoteShot !== undefined && (
        <QuotePage
          q={quote}
          product={product}
          brand={brand}
          grout={grout}
          outline={outline}
          holes={areaOnly ? [] : region.holes}
          layout={areaOnly ? null : layout}
          snapshot={quoteShot}
          onClose={() => setQuoteShot(undefined)}
        />
      )}
    </div>
  );
}
