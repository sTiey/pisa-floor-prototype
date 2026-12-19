import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { catalog, rulesOf } from './catalog/active';
import type { Product } from './catalog/types';
import { FillRule, xor } from 'clipper2-ts';
import { AlignHorizontalSpaceAround, AppWindow, Ban, Boxes, DoorOpen, Ellipsis, Fence, FlipHorizontal2, Grid2x2, Import, Minus, PencilRuler, Plus, Redo2, RotateCw, Shapes, SeparatorVertical, SquarePlus, SquareSquare, Trash2, Undo2 } from 'lucide-react';
import { bbox, signedArea } from './engine/geometry';
import { fromClip, toClip } from './engine/region';
import type { FloorState } from './engine/labor';
import { layoutRoom } from './engine/layout';
import { buildRegion } from './engine/region';
import type { Layout, Obstacle, PatternId, Pt } from './engine/types';
import { stairOf } from './engine/stair';
import { isBalcony } from './plan/balcony';
import { DEFAULT_GROUT, firstPattern, wallGrout } from './catalog/shopShot';
import { resizeWindow } from './plan/place';
import { balconyFrame, balconyNeeds, changeBalcony, changeStair, moveStair, placeBalcony, placeStair, railOf, railPieces, replaceRail, roomsFor, setRailLength, stairNeeds, wallsFor, type RailPart } from './plan/rails';
import { balconyFloor, balconyRuns } from './rail/balcony';
import { BALCONY_DEPTH_RANGE_MM, balconyOfShape, designFrom, placedFrom, RUN_CM, STAIR_WIDTH_MM, stairOfShape, startLengths, withDesign, type BalconyRailShape, type PlacedBalcony, type PlacedStair, type RailDesign, type RailKind, type RailShape, type StairRailShape } from './rail/design';
import { standsIn } from './rail/parts';
import { listDesigns, openDesigner, takeReturned } from './rail/source';
import { stairRuns } from './rail/stairBody';
import { layStairSteps, stairFinish, stairFloors, stairStatus } from './plan/stairs';
import type { Finish } from './project/model';
import { addRoom, adjacency, cleanOpenings, removeRoom, roomOpenings } from './plan/adjacency';
import { alignSnap, moveSplit, pushFurthest, removeHole, setEdgeLength, snap, splitEdge, unsplit } from './plan/edit';
import { floorGroups, sameFinish } from './plan/floors';
import { History } from './plan/history';
import { keepLook, onlyLook } from './plan/look';
import { edgeCount, edgeGeom, ringEdge, ringsOf, roomAreaMm2, roomEdge, spanMm } from './plan/poly';
import { planQuote } from './plan/quote';
import { loadPlan, savePlan } from './plan/storage';
import { anyTiled, canPrice, nextOpenRoom, nextUnsetRoom, openRooms, patternKept, roomStatus, tilesDone, unsetRooms, unsetWalls, wallSets } from './plan/progress';
import { box as rect, ceilingOf, defaultFinish, MAX_SPAN_MM, MIN_WIDTH_MM, newPlan, type Opening, type Plan, type PlanRoom, type WallTile } from './plan/types';
import { setWalls, withWalls } from './plan/wallEdit';
import { faceOfEdge, layWall, tileOnFace, wallFaces, wallGroups } from './plan/walls';
import { eyeOnBalcony, eyeOnStair } from './render/eyeShot';
import type { Insets } from './render/fit';
import type { FloorScene, ViewMode, WallItem } from './render/scene';
import { SHEET_LINES_PX, STEP, STEPS_SHOWN, editsPlan, onWalls, stepAfter, stepBefore } from './ui/steps';
import { fmt, T } from './text';
import { Switch } from './ui/controls';
import { Keypad, type KeypadSpec } from './ui/Keypad';
import { moveWithin } from './ui/move';
import { angleFor, dirOptions, PatternDeck, PatternFine, WallPatternDeck } from './ui/PatternStep';
import { QuotePage, type QuoteShots } from './ui/QuotePage';
import { doorSpecOf } from './ui/doors';
import { FloatCard, type CardTool } from './ui/FloatCard';
import { EdgeGrip, type GripPress } from './ui/EdgeGrip';
import { Coach } from './ui/Coach';
import { coachSeen, markCoachSeen } from './ui/coachSeen';
import { isTypingTarget, shortcutOf } from './ui/keys';
import { MoreMenu } from './ui/MoreMenu';
import { PlanBar } from './ui/PlanBar';
import { freeMiddle, roomHandles, type PlanHandle } from './ui/handles';
import { RoomNamePicker } from './ui/RoomNames';
import { BarSwap } from './ui/BarSwap';
import { Presence, tokenMs } from './ui/Presence';
import { afterFrame } from './ui/press';
import { doorDims, obstacleDims, type DimDef } from './ui/roomDims';
import { GROUND_Y, type DimSpec, type DoorSpec } from './render/annotations';
import { putAway, Sheet } from './ui/Sheet';
import { StepPill } from './ui/StepPill';
import { ShopChip } from './ui/ShopChip';
import { NOT_THE_VIEW, tapTarget } from './ui/tapTarget';
import type { TapProbeState } from './dev/tapProbe';
import { materialsName, productOf, SummaryStep } from './ui/SummaryStep';
import { Doorway, Stairs } from './ui/icons';
import { RailSheet } from './ui/RailSheet';
import { RailSizes, type RailSize } from './ui/RailSizes';
import { ShopSheet } from './ui/ShopSheet';
import { Viewer } from './ui/Viewer';
import { cardsOf } from './ui/wallCards';
import { WallTools } from './ui/WallTools';

const FLOORS: FloorState[] = ['flat', 'uneven', 'overlay', 'remove'];
const cm = (mm: number) => `${fmt(mm / 10, 0)} ${T.cmUnit}`;
/** A grout colour of the shop (its first when the id is not one it sells). */
const groutOf = (id?: string) => catalog().supplies.groutColors.find((g) => g.id === id) ?? catalog().supplies.groutColors[0];
/** Taps on these are theirs, not the 3D view's under them. */
const SNAP_PX = 12; // an edge dragged this close (on screen) to the line of another edge lands on it

type SheetKind = 'rail' | 'tile' | 'pattern' | 'apply' | 'price' | 'stairTile' | 'wallTile' | 'wallPattern';

/** The wall pattern step shows this much of a wall's width (m): a whole 4 m wall on a phone is too small to tell the patterns apart. */
const PATTERN_SPAN_M = 2.6;

/** The rooms left, by name: "ห้องน้ำ, ห้อง 2"; past two, "… และอีก N ห้อง". */
const roomList = (names: string[]) => (names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} ${T.andMore(names.length - 2)}`);
type Sel = { kind: 'obstacle' | 'opening'; id: string } | null;

const ICON = {
  door: DoorOpen,
  window: AppWindow,
  split: SeparatorVertical,
  addRoom: SquarePlus,
  trash: Trash2,
  center: AlignHorizontalSpaceAround,
  gapOpen: Doorway,
  flip: FlipHorizontal2,
  tiles: Grid2x2,
  hole: SquareSquare,
  stair: Stairs,
  balcony: Fence,
  rotate: RotateCw,
  editRail: PencilRuler,
  importRail: Import,
  shape: Shapes,
};

const kindName = (k: RailKind) => (k === 'stair' ? T.obstacleKinds.stair : T.balcony);
/** A balcony's floor in metres: along the house, and out from it. */
const floorOf = (room: PlanRoom, rail?: PlacedStair | PlacedBalcony): [string, string] => {
  const b = bbox(room.poly), f = rail && !('rot' in rail) ? balconyFloor(rail) : { w: b.maxX - b.minX, d: b.maxY - b.minY };
  return [fmt(f.w / 1000), fmt(f.d / 1000)];
};
/** A quarter turn, or the next one round that fits. */
const turnStair = (plan: Plan, id: string, rail: PlacedStair): Plan | null => {
  for (const k of [1, 2, 3]) {
    const next = changeStair(plan, id, { rot: ((rail.rot + k) % 4) as PlacedStair['rot'] });
    if (next) return next;
  }
  return null;
};

/** The drag joins two parts of a room: holes come or go, or (a split point) the edge becomes one again. */
function joins(base: Plan, next: Plan, roomId: string, split: boolean): boolean {
  const a = base.rooms.find((r) => r.id === roomId), b = next.rooms.find((r) => r.id === roomId);
  if (!a || !b) return false;
  if ((a.holes ?? []).length !== (b.holes ?? []).length) return true;
  return split && edgeCount(b) < edgeCount(a);
}

/** The other rooms whose outline a drag has changed (they share the wall being moved): their new outlines. */
function movedWith(base: Plan | null, now: Plan, roomId: string): Pt[][] {
  if (!base) return [];
  return now.rooms.filter((r) => r.id !== roomId && JSON.stringify(r.poly) !== JSON.stringify(base.rooms.find((b) => b.id === r.id)?.poly)).map((r) => r.poly);
}

/**
 * A drag past what can be done: the dragged edge where the finger wants it (dMm out from where the drag started),
 * and the rooms that stop it, the ones left at their narrowest (the room itself, or one squeezed with a shared wall).
 */
function overAt(base: Plan, now: Plan, roomId: string, edge: number, dMm: number): { a: Pt; b: Pt; rooms: Pt[][] } | null {
  const was = base.rooms.find((r) => r.id === roomId);
  if (!was) return null;
  const e = roomEdge(was, edge);
  const at = (p: Pt) => ({ x: p.x + e.normal.x * dMm, y: p.y + e.normal.y * dMm });
  // across the way the edge moves: an edge along x moves in y
  const across = (q: Pt[]) => {
    const v = q.map((p) => (e.axis === 'x' ? p.y : p.x));
    return Math.max(...v) - Math.min(...v);
  };
  const moved = now.rooms.filter((r) => r.id === roomId || JSON.stringify(r.poly) !== JSON.stringify(base.rooms.find((b) => b.id === r.id)?.poly));
  const narrow = moved.filter((r) => across(r.poly) <= MIN_WIDTH_MM + 20).map((r) => r.poly);
  return { a: at(e.a), b: at(e.b), rooms: narrow };
}

/** Where a room's floor would come or go between the plan a drag started from and now (counter-clockwise). */
function joinArea(base: Plan | null, now: PlanRoom): Pt[][] {
  const was = base?.rooms.find((r) => r.id === now.id);
  if (!was) return [];
  const floor = (r: PlanRoom) => ringsOf(r).map((q) => toClip(q));
  return xor(floor(was), floor(now), FillRule.NonZero)
    .map(fromClip)
    .map((q) => (signedArea(q) < 0 ? [...q].reverse() : q))
    .filter((q) => Math.abs(signedArea(q)) > 100);
}

/** What the stair and balcony step holds, to put where the finger taps next: a stair or a balcony with its rail. */
type Held = { kind: 'stair'; rail: PlacedStair } | { kind: 'balcony'; rail: PlacedBalcony };
const held = (kind: RailKind, rail: PlacedStair | PlacedBalcony): Held => ({ kind, rail }) as Held;
/** Back from Pisa's designer (rail/source.ts): read once for the page, however often the app renders. */
let returned: ReturnType<typeof takeReturned> | undefined;
const broughtBack = () => (returned === undefined ? (returned = takeReturned()) : returned);
const RAIL_KINDS: RailKind[] = ['stair', 'balcony'];

export default function App() {
  // tiles this shop does not sell come off a saved plan (one plan, one shop): those rooms wait for a tile again
  const [plan, setPlan] = useState<Plan>(() => loadPlan(localStorage, (id) => catalog().products.some((p) => p.id === id)) ?? newPlan());
  const hist = useRef<History<Plan> | null>(null);
  if (!hist.current) hist.current = new History(plan);
  // a drag shows its result live and goes into the undo list once, when the finger lifts
  const [live, setLiveState] = useState<Plan | null>(null);
  const liveRef = useRef<Plan | null>(null);
  const setLive = (p: Plan | null) => {
    liveRef.current = p;
    setLiveState(p);
  };
  const dragBase = useRef<Plan | null>(null);
  const blocked = useRef(false);
  // the edge reached the longest a room may be (MAX_SPAN_MM): said once the finger lifts
  const atLimit = useRef(false);
  const shown = live ?? plan;

  const [roomId, setRoomId] = useState(() => plan.rooms[0].id);
  const [step, setStep] = useState<number>(() => (broughtBack() ? STEP.extras : STEP.plan));
  // the plan step looks nearly straight down (reads like a drawing); the other steps look into the rooms
  const [view, setView] = useState<ViewMode>('plan');
  const stepView = (s: number): ViewMode => (editsPlan(s) ? 'plan' : 'room');
  const [showCuts, setShowCuts] = useState(false);
  // the floor is what is sold: walls are a 2D plan drawing unless someone asks to see them stand up
  // (unset: the wall steps stand them up, and so does the price once one is tiled; Tai 2026-12-19)
  const [wallsByStep, setWallsByStep] = useState<Partial<Record<number, boolean>>>({});
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [pad, setPad] = useState<string | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [edgeSel, setEdgeSel] = useState<number | null>(null);
  // a hole picked (tap inside it): its arrows show instead of the room's
  const [holeSel, setHoleSel] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  // the picked room's own card (a tap on its floor); other picks close it
  const [roomCard, setRoomCard] = useState(false);
  // that card turned to the room's ready-made names (a tap on its name, on the card or in the bar)
  const [naming, setNaming] = useState(false);
  // the pattern deck's fine settings, in the catalog's panel (a swipe up on the deck's middle card)
  const [fine, setFine] = useState(false);
  /** The stair and balcony step: what the finger holds, what its sheet is for, and the view gone in to look at what was put down. */
  const [arm, setArm] = useState<Held | null>(null);
  const [railPick, setRailPick] = useState<{ kind: RailKind; mode: 'new' | 'shape' | 'look'; id?: string } | null>(null);
  const [railView, setRailView] = useState(false);
  /** A length that could go no further: its number red until what was said goes. */
  const [railOver, setRailOver] = useState<string | null>(null);
  const stepWas = useRef(step);
  useEffect(() => {
    if (stepWas.current === step) return;
    stepWas.current = step;
    setArm(null);
    setRailPick(null);
    setRailView(false);
  }, [step]);
  /** The wall steps: the wall picked in the room (its first edge), and whether the whole room goes with it. */
  const [wallSel, setWallSel] = useState<number | null>(null);
  /** The whole room is being tiled as one: its walls as they were before, given back if it is switched off with nothing chosen since. */
  const [wholeRoom, setWholeRoom] = useState<{ before: WallTile[] | undefined; touched: boolean } | null>(null);
  const pickWall = (edge: number | null) => {
    setWallSel(edge);
    setWholeRoom(null);
  };
  // the price step: a room tapped on the plan, its row found and lit in the sheet
  const [focusRoom, setFocusRoom] = useState<string | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!focusRoom) return;
    if (detailsRef.current) detailsRef.current.open = true;
    document.querySelector(`[data-room="${focusRoom}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const t = window.setTimeout(() => setFocusRoom(null), 1200);
    return () => window.clearTimeout(t);
  }, [focusRoom]);
  // the first-run guide: once per phone, again from the ⋯ menu
  const [coach, setCoach] = useState(() => !coachSeen(localStorage));
  const [dragEdge, setDragEdge] = useState<number | null>(null);
  // letting go now would join two parts: the outline pulses amber and a note says so
  const [merging, setMerging] = useState(false);
  // a drag past what can be done (Tai 2026-12-12, "like a game: red where it cannot go"): where the finger wants the
  // edge (a red line), and the rooms that stop it (red outlines); the room itself stops at the furthest it can go
  const [over, setOver] = useState<{ a: Pt; b: Pt; rooms: Pt[][] } | null>(null);
  /** How far (mm) the edge being dragged has been pushed out, shown by the picked edge's joystick. */
  const [dragD, setDragD] = useState(0);
  /** A finger down on an edge's arrow: the edge's joystick comes up at once and this finger drives it. */
  const [gripPress, setGripPress] = useState<GripPress | null>(null);
  const [guide, setGuide] = useState<{ axis: 'x' | 'y'; pos: number; lo: number; hi: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [quoteShot, setQuoteShot] = useState<QuoteShots | undefined>(undefined);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [insets, setInsets] = useState<Insets>({ top: 0, bottom: 0 });
  const sceneRef = useRef<FloorScene | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const refit = () => setFitKey((k) => k + 1);

  useEffect(() => savePlan(localStorage, plan), [plan]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => {
      setFlash(null);
      setRailOver(null);
    }, 2600);
    return () => clearTimeout(t);
  }, [flash]);

  // The bars at the top and the dock at the bottom cover the 3D view: keep the floor between them.
  useLayoutEffect(() => {
    const top = topRef.current, dock = dockRef.current, stage = stageRef.current;
    if (!top || !dock || !stage) return;
    const measure = () => {
      // a sheet's handle held (or springing back): its stretch is not the dock's size
      if (dock.dataset.held) return;
      const s = stage.getBoundingClientRect();
      const bar = dock.querySelector<HTMLElement>('.plan-bar');
      const t = Math.round(top.getBoundingClientRect().bottom - s.top);
      // the name wheel comes and goes over the view without the view shrinking for it (Tai 2026-12-12: the house went
      // small each time): only the bar counts
      const under = bar && dock.querySelector('.name-picker') ? bar : dock;
      const b = Math.round(s.bottom - under.getBoundingClientRect().top);
      setInsets((i) => (Math.abs(i.top - t) < 2 && Math.abs(i.bottom - b) < 2 ? i : { top: t, bottom: b }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(top);
    ro.observe(dock);
    ro.observe(stage);
    dock.addEventListener('settled', measure);
    measure();
    return () => {
      ro.disconnect();
      dock.removeEventListener('settled', measure);
    };
  }, []);

  /** Keeps an edit (and makes it undoable); false when the edit was refused. */
  const commit = (next: Plan): boolean => {
    const was = hist.current!.present;
    // a tap that changes nothing is not an undo step
    if (next === was || JSON.stringify(next) === JSON.stringify(was)) return false;
    // a tile, its laying, the old floor, a wet room: kept, but not an undo step (look.ts)
    if (onlyLook(was, next)) hist.current!.replace(next);
    else hist.current!.push(next);
    setPlan(next);
    return true;
  };
  const travel = (back: Plan | null) => {
    if (!back) return;
    // the shape goes back; what the rooms are dressed in stays as it is now
    const to = keepLook(back, plan);
    hist.current!.replace(to);
    setPlan(to);
    setSel(null);
    setEdgeSel(null);
    setHoleSel(null);
    setRoomCard(false);
    // the picked room may be gone (undo of an added room): no card follows it to another room
    if (!to.rooms.some((r) => r.id === roomId)) setRoomId(to.rooms[0].id);
    setPad(null);
  };

  const room = shown.rooms.find((r) => r.id === roomId) ?? shown.rooms[0];
  const box = bbox(room.poly);
  const updateRoom = (f: (r: PlanRoom) => PlanRoom, id = room.id) => commit({ ...plan, rooms: plan.rooms.map((r) => (r.id === id ? f(r) : r)) });

  // ---- the floors: worked out from the plan a moment behind the finger, laid once per shape
  // while an edge is being dragged the floors stay as they were (laying tiles every frame would lag
  // behind the finger); the room's new outline is drawn live, and the floor is laid once on release
  const [shaping, setShaping] = useState(false);
  const dPlan = useDeferredValue(shaping ? plan : shown);
  // the camera is fitted to the plan the view is drawing: a fit asked for with a new plan (or a turn to a
  // view) waits for that plan to reach the view, deferred with it; fitted at once, it framed the plan as
  // it was before (Tai 2026-12-08)
  const dView = useDeferredValue(view);
  const dFitKey = useDeferredValue(fitKey);
  // the plan step frames the room picked while no finger drags an edge; deferred with the plan it fits
  const dPlanFit = useDeferredValue(editsPlan(step) && !shaping);
  const groups = useMemo(() => floorGroups(dPlan), [dPlan]);
  const cache = useRef(new Map<string, Layout>());
  const laid = useMemo(
    () =>
      groups.map((group) => {
        const f = group.finish;
        const product = productOf(f.productId);
        const b = bbox(group.region.outer.length ? group.region.outer : [{ x: 0, y: 0 }]);
        const angleDeg = angleFor(f.pattern, f.dir, b.maxX - b.minX >= b.maxY - b.minY);
        const params = { tile: product.tile, jointMm: f.jointMm, pattern: f.pattern, angleDeg, start: f.start, seed: 11 };
        const key = JSON.stringify([group.region.outer, group.region.holes, group.region.islands, params]);
        let layout = cache.current.get(key);
        if (!layout) {
          if (cache.current.size > 40) cache.current.clear();
          layout = layoutRoom(group.region, params);
          cache.current.set(key, layout);
        }
        const grout = groutOf(f.groutId);
        return { group, layout, angleDeg, product, groutHex: grout.hex };
      }),
    [groups],
  );
  // the stairs tiled (their own tile or their room's): each step laid once, for the view and the quote alike
  const laidStairs = useMemo(
    () =>
      stairFloors(dPlan).map((floor) => {
        const p = productOf(floor.finish.productId);
        const grout = groutOf(floor.finish.groutId);
        return { floor, layouts: layStairSteps(floor, p.tile), product: p, groutHex: grout.hex };
      }),
    [dPlan],
  );
  // the tiled walls, each laid once, for the view and the quote alike
  const wallCache = useRef(new Map<string, Layout>());
  const laidWalls = useMemo(() => {
    const H = ceilingOf(dPlan);
    return wallGroups(dPlan, (id) => productOf(id).tile).flatMap((g) =>
      g.parts.map((part): WallItem => {
        const product = productOf(g.finish.productId);
        const key = JSON.stringify([part.region.outer, part.region.holes, part.region.islands, part.band, part.face.len, part.face.edges[0], product.tile, { ...part.tile.finish, sparePercent: 0, groutId: '', patternSet: false }, H]);
        let layout = wallCache.current.get(key);
        if (!layout) {
          if (wallCache.current.size > 80) wallCache.current.clear();
          layout = layWall(part, product.tile, H);
          wallCache.current.set(key, layout);
        }
        return { key: part.face.id, part, layout, product, groutHex: groutOf(part.tile.finish.groutId).hex };
      }),
    );
  }, [dPlan]);
  const pq = useMemo(() => planQuote(dPlan, laid, laidStairs, laidWalls), [dPlan, laid, laidStairs, laidWalls]);

  // ---- the selected room's finish
  const fin = room.finish;
  const product = productOf(fin?.productId ?? defaultFinish().productId);
  const grout = groutOf(fin?.groutId);
  const myFloor = groups.find((g) => g.roomIds.includes(room.id));
  const setFinish = (patch: Partial<Finish>) => updateRoom((r) => ({ ...r, finish: { ...(r.finish ?? defaultFinish()), ...patch } }));
  const chooseProduct = (p: Product) => {
    // the tile it had goes to the front of "tried lately": the way back on this step, which has no undo
    if (fin && product.id !== p.id) setTried((t) => [product.id, ...t.filter((x) => x !== product.id && x !== p.id)].slice(0, 4));
    const base = fin ?? defaultFinish();
    const r = rulesOf(p);
    const pattern = firstPattern(p, r, base.pattern);
    setFinish({
      productId: p.id,
      jointMm: r.jointMm,
      sparePercent: r.sparePercent,
      pattern,
      // the pattern stays set if the new tile keeps it; one the tile changes is the room's to set again
      patternSet: patternKept(fin, r.patterns, pattern),
      ...(p.look !== product.look || !fin ? { groutId: DEFAULT_GROUT[p.look] } : {}),
    });
  };
  const [tried, setTried] = useState<string[]>([]);
  /** A stair's own tile (plan/stairs.ts): laid straight along each step, centred (no pattern to pick); its grout kept while the look stays. */
  const chooseStairProduct = (o: Obstacle, p: Product) => {
    const r = rulesOf(p);
    const was = stairFinish(room, o);
    const groutId = was && productOf(was.productId).look === p.look ? was.groutId : DEFAULT_GROUT[p.look];
    const finish: Finish = { productId: p.id, pattern: 'straight', patternSet: true, dir: 'along', start: 'center', jointMm: r.jointMm, groutId, sparePercent: r.sparePercent };
    updateRoom((x) => ({ ...x, obstacles: x.obstacles.map((q) => (q.id === o.id ? { ...q, finish } : q)) }));
  };
  // ---- the wall steps (spec 2026-12-19 §8): one wall at a time, or every wall of its room together
  const faces = useMemo(() => wallFaces(shown, room), [shown, room]);
  const wallFace = onWalls(step) && wallSel !== null ? faceOfEdge(faces, wallSel) : undefined;
  const wallNow = wallFace && tileOnFace(room, wallFace);
  const wallEdges = wholeRoom ? faces.flatMap((f) => f.edges) : (wallFace?.edges ?? []);
  const wallsTiled = plan.rooms.some((r) => !!r.walls?.length);
  const touchWhole = () => setWholeRoom((w) => w && { ...w, touched: true });
  const chooseWallTile = (p: Product) => {
    const r = rulesOf(p), was = wallNow?.finish;
    // the pattern stays if the new tile has that card too (a square tile has none standing up), else its first
    const cards = cardsOf(p, r.patterns);
    const same = was && cards.find((c) => c.pattern === was.pattern && c.dir === was.dir);
    const { pattern, dir } = same ?? cards[0];
    const finish: Finish = {
      productId: p.id,
      pattern,
      patternSet: cards.length === 1 || (!!same && !!was?.patternSet),
      dir,
      start: was?.start ?? 'auto',
      jointMm: r.jointMm,
      groutId: was && productOf(was.productId).look === p.look ? was.groutId : wallGrout(p, catalog().supplies.groutColors),
      sparePercent: r.sparePercent,
    };
    commit(setWalls(plan, room.id, wallEdges, { fromMm: wallNow?.fromMm ?? 0, toMm: wallNow?.toMm ?? null, ...(wallNow?.band ? { band: wallNow.band } : {}), finish }));
    touchWhole();
  };
  /** Every wall of the room with the one picked: its tile on them all at once; off again before anything else, each as it was. */
  const toggleWhole = () => {
    if (wholeRoom) {
      if (!wholeRoom.touched) updateRoom((r) => withWalls(r, wholeRoom.before));
      return setWholeRoom(null);
    }
    setWholeRoom({ before: room.walls, touched: false });
    if (!wallNow) return;
    const { edge: _its, ...look } = wallNow;
    commit(setWalls(plan, room.id, faces.flatMap((f) => f.edges), look));
  };
  // the pattern of a set of walls: those of the room with the same tile as the one picked (plan/progress.ts)
  const wallSet = wallFace && wallSets(plan).find((s) => s.roomId === room.id && s.edges.some((e) => wallFace.edges.includes(e)));
  const wallsLeft = unsetWalls(plan);
  /** The sets with a pattern to choose: wallpaper and paint have none (ui/wallCards.ts). */
  const choiceSets = wallSets(plan).filter((s) => {
    const w = plan.rooms.find((r) => r.id === s.roomId)?.walls?.find((x) => x.edge === s.edges[0]);
    return !!w && cardsOf(productOf(w.finish.productId), rulesOf(productOf(w.finish.productId)).patterns).length > 1;
  });
  /** The wall of a set with the most tile on it (a door or window takes from it): the one the view turns to while its pattern is chosen. */
  const widestOf = (s: { roomId: string; edges: number[] }) => {
    const areaOf = (e: number) => laidWalls.find((w) => w.part.face.roomId === s.roomId && w.part.face.edges.includes(e))?.part.region.areaMm2 ?? 0;
    return s.edges.reduce((a, b) => (areaOf(b) > areaOf(a) ? b : a));
  };
  const setWallFinish = (patch: Partial<Finish>) =>
    wallSet && updateRoom((r) => withWalls(r, r.walls?.map((w) => (wallSet.edges.includes(w.edge) ? { ...w, finish: { ...w.finish, ...patch } } : w))));
  /** Up comes a set's pattern deck, the view turned to its widest wall. */
  const openWallSet = (s: { roomId: string; edges: number[] }) => {
    setRoomId(s.roomId);
    pickWall(widestOf(s));
    openSheet('wallPattern');
  };
  const wallPick = useMemo(
    () => (wallFace ? { roomId: room.id, edges: wallEdges, face: !wholeRoom, frame: sheet === 'wallTile', spanM: step === STEP.wallPattern ? PATTERN_SPAN_M : 0 } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [room.id, wallEdges.join(), !!wallFace, !!wholeRoom, sheet === 'wallTile', step === STEP.wallPattern],
  );
  // a tap on a pattern sets it, the one already laid included (Tai 2026-12-09: a room is done once its pattern is set);
  // rooms laid as one floor with this one (the same tile, a way through) take it too: one choice a floor (2026-12-10)
  const choosePattern = (id: PatternId) => {
    const patch = { pattern: id, patternSet: true, ...(dirOptions(product, id).includes(fin?.dir ?? 'along') ? {} : { dir: 'along' as const }) };
    const ids = new Set(myFloor?.roomIds ?? [room.id]);
    ids.add(room.id);
    commit({ ...plan, rooms: plan.rooms.map((r) => (ids.has(r.id) && r.finish ? { ...r, finish: { ...r.finish, ...patch } } : r)) });
  };
  // rooms still to choose on this step (the bar says how many)
  const barLeft = step === STEP.tile ? openRooms(plan).length : step === STEP.pattern ? unsetRooms(plan).length : 0;
  // where the bar goes next: the tile step, the nearest room with no tile; the pattern step, this room while its
  // pattern is left, else the nearest room whose pattern is left
  const nextLeft =
    step === STEP.tile ? nextOpenRoom(plan, room.id) : step === STEP.pattern ? (roomStatus(room) === 'unset' ? room.id : nextUnsetRoom(plan, room.id)) : null;

  // ---- dragging edges and split points
  const onEdgeDrag = (edge: number, d: number) => {
    const base = dragBase.current ?? (dragBase.current = plan);
    setDragEdge(edge);
    // near the line of another edge, it lands on that line (a guide shows which)
    const mpp = sceneRef.current?.mmPerPx() ?? 10;
    const al = alignSnap(base, room.id, edge, d, SNAP_PX * mpp);
    d = al.d;
    setDragD(snap(d));
    setGuide(al.guide);
    if (snap(d) === 0) {
      setMerging(false);
      setOver(null);
      return setLive(null);
    }
    const far = pushFurthest(base, room.id, edge, d), next = far.plan;
    blocked.current = next === base;
    setOver(far.d !== snap(d) ? overAt(base, next, room.id, edge, snap(d)) : null);
    // the span the dragged edge changes (an edge along x moves in y), not the room's longest
    const r = next.rooms.find((x) => x.id === room.id);
    const was = base.rooms.find((x) => x.id === room.id);
    const e = was && ringEdge(was, edge).ring === 0 ? roomEdge(was, edge) : null;
    const sp = r ? spanMm(r.poly) : null;
    atLimit.current = !!sp && !!e && d > 0 && (e.axis === 'x' ? sp.y : sp.x) >= MAX_SPAN_MM - 10;
    if (next !== base) {
      setLive(next);
      setMerging(joins(base, next, room.id, false));
    } else {
      setLive(null);
      setMerging(false);
    }
  };
  const onSplitDrag = (vertex: number, along: number) => {
    const base = dragBase.current ?? (dragBase.current = plan);
    const next = moveSplit(base, room.id, vertex, along);
    if (next !== base) {
      setLive(next);
      setMerging(joins(base, next, room.id, true));
    }
  };
  const startDrag = () => {
    dragBase.current = plan;
    blocked.current = false;
    setShaping(true);
    setLive(null);
  };
  // the plan step's camera (meeting 2026-12-11, Tai: as Pong said, the room picked not all of them): the room picked
  // in the middle with a fifth of the band free round it, fitted again each time a room changes shape or another is
  // picked (scene.setPlanFit); an arrow tapped or let go turns it to look from above (Tai 2026-12-10), the room in the middle
  const tapHandle = (h: PlanHandle) => {
    // a balcony's arrow is for pulling: a tap leaves things as they are
    if (step !== STEP.plan) return cancelDrag();
    sceneRef.current?.setView('top');
    pickHandle(h);
  };
  /** An arrow taken: its edge picked (its joystick comes up), or a split point's number pad. */
  const pickHandle = (h: PlanHandle) => {
    setShaping(false);
    setRoomCard(false);
    dragBase.current = null;
    if (h.kind === 'split') return openPad(`split${h.index}`);
    setEdgeSel(h.index);
    setSheet(null);
    setPad(null);
  };
  /** A drag given up (a second finger came down: the view's pinch, not the drag): the plan as it was. */
  const cancelDrag = () => {
    dragBase.current = null;
    setShaping(false);
    setLive(null);
    setDragEdge(null);
    setGuide(null);
    setMerging(false);
    setOver(null);
    blocked.current = false;
    atLimit.current = false;
  };
  const onDragEnd = (fromArrow = true) => {
    const next = liveRef.current;
    dragBase.current = null;
    setShaping(false);
    setLive(null);
    setDragEdge(null);
    setGuide(null);
    setMerging(false);
    setOver(null);
    // corners may have come or gone: the picked edge number would point at another edge
    const count = (p: Plan) => {
      const r = p.rooms.find((x) => x.id === room.id);
      return r ? ringsOf(r).map((q) => q.length).join(',') : '';
    };
    // after an arrow drag: from above, the room fitted again (with its new shape: setPlanFit)
    if (fromArrow && step === STEP.plan) sceneRef.current?.setView('top');
    if (next && count(next) !== count(plan)) setEdgeSel(null);
    if (next) commit(next);
    else if (blocked.current) setFlash(step === STEP.plan ? T.tooNarrow : T.rail.noFit);
    if (fromArrow && step === STEP.plan && atLimit.current) setFlash(T.tooBig);
    blocked.current = false;
    atLimit.current = false;
  };

  // ---- what is selected
  const selObstacle = sel?.kind === 'obstacle' ? room.obstacles.find((o) => o.id === sel.id) : undefined;
  const selOpening = sel?.kind === 'opening' ? shown.openings.find((o) => o.id === sel.id) : undefined;
  const openingRoom = selOpening ? shown.rooms.find((r) => r.id === selOpening.roomA) : undefined;
  const openingNo = selOpening ? shown.openings.indexOf(selOpening) + 1 : 0;
  const edge = edgeSel !== null && edgeSel < edgeCount(room) ? roomEdge(room, edgeSel) : null;
  const holeEdge = edgeSel !== null && ringEdge(room, edgeSel).ring > 0;

  const roomGaps = roomOpenings(shown, room.id);
  const edgeDims: DimDef[] = Array.from({ length: edgeCount(room) }, (_, i) => {
    const e = roomEdge(room, i);
    return { key: `edge${i}`, label: T.edgeN(i + 1), a: e.a, b: e.b, valueMm: e.len, inside: true };
  });
  const selStair = selObstacle ? stairOf(selObstacle) : null;
  const selDims: DimDef[] = selObstacle
    ? selStair
      ? []
      : obstacleDims(selObstacle, box)
    : selOpening && openingRoom
      ? doorDims({ id: selOpening.id, edge: selOpening.edgeA, offsetMm: selOpening.offsetMm, widthMm: selOpening.widthMm, otherFloor: false }, openingRoom.poly)
      : [];
  /** The stair or balcony picked on its step; one put down before rails had shapes of their own has no `rail`. */
  const piece: { kind: RailKind; id: string; rail?: PlacedStair | PlacedBalcony } | null =
    step !== STEP.extras ? null : selObstacle && selStair ? { kind: 'stair', id: selObstacle.id, rail: selObstacle.rail } : !sel && roomCard && isBalcony(room) ? { kind: 'balcony', id: room.id, rail: room.rail } : null;
  const focus = dragEdge ?? edgeSel;
  /** A rail's length to type: the view comes in on the piece and keeps it over the number pad, from the side it is seen from now. */
  const openRailPad = (key: string) => {
    setRailView(true);
    sceneRef.current?.setView();
    openPad(key);
  };
  /** Where what is held can go: rooms for a stair, outside walls for a balcony. */
  const heldRooms = useMemo(() => (arm?.kind === 'stair' ? roomsFor(plan, arm.rail) : []), [arm, plan]);
  const heldWalls = useMemo(() => (arm?.kind === 'balcony' ? wallsFor(plan, arm.rail) : []), [arm, plan]);

  /*
   * The drawing on the floor, in fixed slots out from every edge: inside, the edge's length; then the
   * wall; then the arrow; outermost, the room's overall width and depth with extension lines from its
   * real corners. Nothing is placed by guessing where there is space, so nothing lands on anything.
   */
  const annotations = useMemo(() => {
    if (!editsPlan(step)) return { dims: [] as DimSpec[], doors: [] as DoorSpec[], outline: null, spots: null };
    const len = (mm: number) => `${fmt(mm / 1000)} ${T.metre}`;
    // every mark lies on the surface under it: a room's tiles, or the ground outside the walls
    const floorTop = (roomId: string) => {
      const f = laid.find((l) => l.group.roomIds.includes(roomId));
      return (f ? f.product.thicknessMm / 1000 : 0) + 0.002;
    };
    const ground = { y: GROUND_Y, extGapMm: plan.wallMm.outer };
    let dims: DimSpec[];
    if (step === STEP.extras && !selDims.length) dims = [];
    else if (selDims.length)
      dims = selDims.map((d, i) =>
        selOpening
          ? // a door's sizes run along its wall, outside it (the swing stays clear), one row each
            { key: d.key, a: d.a, b: d.b, side: -1, mm: plan.wallMm.outer, px: 24 + i * 30, text: len(d.valueMm), line: true, active: pad === d.key, ...ground }
          : { key: d.key, a: d.a, b: d.b, side: d.inside ? 1 : -1, mm: d.offsetMm ?? 380, px: 0, text: len(d.valueMm), line: true, active: pad === d.key, y: floorTop(room.id) },
      );
    else
      // every edge's length, inside the room along it (no overall sizes outside: ไท้ 2026-12-07)
      dims = edgeDims.flatMap((d, i): DimSpec[] => {
        const e = roomEdge(room, i);
        const gaps = roomGaps.filter((g) => g.edge === i).sort((p, q) => p.offsetMm - q.offsetMm);
        // round a hole the arrows lie on the floor, so its lengths go inside the hole, past its wall
        const inHole = ringEdge(room, i).ring > 0;
        const place = inHole ? { side: -1 as const, mm: plan.wallMm.inner, y: GROUND_Y } : { side: 1 as const, mm: 120, y: floorTop(room.id) };
        const active = focus === i || pad === d.key;
        if (!gaps.length || active)
          return [{ key: d.key, a: d.a, b: d.b, ...place, px: 16, text: len(e.len), line: false, labelAt: e.len ? freeMiddle(e.len, gaps) / e.len : 0.5, active }];
        // a wall cut by doors or open gaps: each stretch its own length, like a builder's plan
        const at = (s: number) => ({ x: e.a.x + e.t.x * s, y: e.a.y + e.t.y * s });
        const parts: DimSpec[] = [];
        let from = 0;
        gaps.forEach((g, k) => {
          if (g.offsetMm - from > 1) parts.push({ key: `seg${i}_${k}`, a: at(from), b: at(g.offsetMm), ...place, px: 16, text: len(g.offsetMm - from), line: false, minPx: 60 });
          parts.push({ key: `door:${g.opening.id}`, a: at(g.offsetMm), b: at(g.offsetMm + g.widthMm), ...place, px: 16, text: len(g.widthMm), line: false, minPx: 60 });
          from = Math.max(from, g.offsetMm + g.widthMm);
        });
        if (e.len - from > 1) parts.push({ key: `seg${i}_end`, a: at(from), b: at(e.len), ...place, px: 16, text: len(e.len - from), line: false, minPx: 60 });
        return parts;
      });
    const doors: DoorSpec[] = shown.openings.flatMap((o) => doorSpecOf(shown, o, floorTop(o.roomA), sel?.kind === 'opening' && sel.id === o.id) ?? []);
    // the room's outline as the finger moves it (the floor follows on release)
    const outline = shaping && (live || over) ? { poly: room.poly, holes: room.holes ?? [], y: floorTop(room.id), guide, merging, joinArea: merging ? joinArea(dragBase.current, room) : undefined, others: movedWith(dragBase.current, shown, room.id), over } : null;
    // the extras step, something in hand: where a tap would put it, in amber (a door: any wall long enough;
    // a balcony: an outside wall with space beyond; a stair: any room's floor)
    const top = Math.max(0.002, ...shown.rooms.map((r) => floorTop(r.id)));
    const spots =
      step === STEP.extras && arm
        ? { lines: heldWalls, areas: heldRooms.map((r) => r.poly), y: top }
        : null;
    return { dims, doors, outline, spots };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, shown, room, sel, focus, pad, selObstacle, selOpening, laid, shaping, live, guide, merging, arm, heldRooms, heldWalls, over]);

  // ---- the number pad
  const rangeOf = (key: string): [number, number] => {
    if (key === 'ow' || key === 'od') return [50, 20000];
    if (key === 'dw') return [400, 6000];
    return [0, 30000];
  };
  /** A stretch of wall beside a door (key seg<edge>_<the gap after it, or end>): where it runs and how long it is. */
  const segInfo = (key: string) => {
    const m = /^seg(\d+)_(\w+)$/.exec(key);
    if (!m) return null;
    const i = Number(m[1]);
    const gaps = roomGaps.filter((g) => g.edge === i).sort((p, q) => p.offsetMm - q.offsetMm);
    const k = m[2] === 'end' ? gaps.length : Number(m[2]);
    const e = roomEdge(room, i);
    const from = k === 0 ? 0 : gaps[k - 1].offsetMm + gaps[k - 1].widthMm;
    const to = k === gaps.length ? e.len : gaps[k].offsetMm;
    return { i, k, gaps, e, len: to - from };
  };
  /** The number pad's key for one of a rail's lengths. */
  const railPart = (key: string): RailPart | null => (key === 'rw' ? 'width' : key === 'rd' ? 'depth' : /^run\d$/.test(key) ? { run: Number(key[3]) } : null);
  /** Every length of the piece picked, on its own run of the rail. */
  const railSizes = ((): RailSize[] => {
    const p = piece?.rail;
    if (!piece || !p) return [];
    const text = (n: number) => T.rail.cm(Math.round(n));
    const mark = (key: string) => ({ key, active: pad === key, over: railOver === key });
    if ('rot' in p) {
      const o = selObstacle!, s = selStair!, at = (q: Pt) => ({ x: o.x + q.x, y: o.y + q.y });
      const f = s.steps[0], alongX = f.front.x !== 0;
      const edgeAt = alongX ? (f.front.x > 0 ? f.x1 : f.x0) : f.front.y > 0 ? f.y1 : f.y0;
      return [
        ...stairRuns(s).map((r) => ({ ...mark(`run${r.run}`), label: T.rail.run(r.run + 1, p.lengths.length), text: text(p.lengths[r.run]), a: at(r.a), b: at(r.b), za: r.za - 900, zb: r.zb - 900 })),
        { ...mark('rw'), label: T.rail.width, text: text(p.widthMm / 10), a: at(alongX ? { x: edgeAt, y: f.y0 } : { x: f.x0, y: edgeAt }), b: at(alongX ? { x: edgeAt, y: f.y1 } : { x: f.x1, y: edgeAt }), za: 0, zb: 0 },
      ];
    }
    const fr = balconyFrame(shown, piece.id);
    if (!fr) return [];
    // on the floor just inside the rail: the arrows have the outside
    const { w, d } = fr.floor, IN = 330;
    const inside = (q: Pt) => fr.at({ x: Math.max(Math.min(IN, w / 2), Math.min(w - Math.min(IN, w / 2), q.x)), y: Math.min(d - Math.min(IN, d / 2), q.y) });
    return [
      ...balconyRuns(p).map((r) => ({ ...mark(`run${r.run}`), label: T.rail.run(r.run + 1, p.lengths.length), text: text(p.lengths[r.run]), a: inside(r.a), b: inside(r.b), za: 0, zb: 0 })),
      ...(p.shape === 'STRAIGHT' ? [{ ...mark('rd'), label: T.rail.depth, text: text(p.depthMm / 10), a: inside({ x: w, y: 0 }), b: inside({ x: w, y: d }), za: 0, zb: 0 }] : []),
    ];
  })();
  const padSpec = (key: string): KeypadSpec | null => {
    const seg = segInfo(key);
    if (seg) return { id: key, title: T.edgeN(seg.i + 1), unit: T.cmUnit, value: Math.round(seg.len / 10), min: 0, max: MAX_SPAN_MM / 10, note: (x) => `= ${fmt(x / 100)} ${T.metre}` };
    const sm = /^split(\d+)$/.exec(key);
    if (sm) {
      const { ring, k } = ringEdge(room, Number(sm[1]));
      const P = ringsOf(room)[ring];
      const before = edgeGeom(P, k - 1), after = edgeGeom(P, k);
      // halves back in one line: the split can go, and the edge is one again
      const inLine = before.pos === after.pos;
      const extra = inLine
        ? {
            label: T.joinEdge,
            onClick: () => {
              commit(unsplit(plan, room.id, Number(sm[1])));
              setEdgeSel(null);
              setPad(null);
            },
          }
        : undefined;
      return { id: key, title: `${T.splitPoint} · ${T.fromCorner}`, unit: T.cmUnit, value: Math.round(before.len / 10), min: 30, max: Math.floor((before.len + after.len) / 10) - 30, note: (x) => `= ${fmt(x / 100)} ${T.metre}`, extra };
    }
    const part = railPart(key);
    if (part !== null && piece?.rail) {
      const p = piece.rail, z = railSizes.find((x) => x.key === key);
      const [lo, hi] = part === 'width' ? [STAIR_WIDTH_MM.min / 10, STAIR_WIDTH_MM.max / 10] : part === 'depth' ? [BALCONY_DEPTH_RANGE_MM.min / 10, BALCONY_DEPTH_RANGE_MM.max / 10] : [RUN_CM.min, RUN_CM.max];
      const value = part === 'width' ? (p as PlacedStair).widthMm / 10 : part === 'depth' ? (p as PlacedBalcony).depthMm / 10 : p.lengths[part.run];
      return { id: key, title: z?.label ?? '', unit: T.cmUnit, value: Math.round(value), min: lo, max: hi, note: (x) => `= ${fmt(x / 100)} ${T.metre}` };
    }
    const d = (key.startsWith('edge') ? edgeDims : selDims).find((x) => x.key === key);
    if (!d) return null;
    const [min, max] = key.startsWith('edge') ? [300, MAX_SPAN_MM] : rangeOf(key);
    // a door's sizes: one tap puts it in the middle of its wall
    const extra = selOpening && (key === 'dw' || key === 'doff') ? { label: T.centerDoor, onClick: centerDoor } : undefined;
    return { id: key, title: d.label, unit: T.cmUnit, value: Math.round(d.valueMm) / 10, min: Math.ceil(min / 10), max: Math.floor(max / 10), note: (v) => `= ${fmt(v / 100)} ${T.metre}`, extra };
  };
  /** The selected door in the middle of the wall it can stand on (cleanOpenings keeps it on the shared stretch). */
  const centerDoor = () => {
    if (!selOpening || !openingRoom) return;
    const e = edgeGeom(openingRoom.poly, selOpening.edgeA);
    const free = adjacency(plan)
      .flatMap((sh) => [sh.a, sh.b].filter((sd) => sd.room === openingRoom.id && sd.edge === selOpening.edgeA && (sh.a.room === selOpening.roomB || sh.b.room === selOpening.roomB)))
      .map((sd) => [sd.from, sd.to] as [number, number]);
    const [lo, hi] = selOpening.roomB && free.length ? free[0] : [0, e.len];
    const offsetMm = Math.round((lo + hi - selOpening.widthMm) / 2);
    commit(cleanOpenings({ ...plan, openings: plan.openings.map((o) => (o.id === selOpening.id ? { ...o, offsetMm } : o)) }));
    setPad(null);
  };
  const onPadOk = (key: string, v: number): string | null => {
    const mm = Math.round(v * 10);
    const seg = segInfo(key);
    if (seg) {
      // the wall beside a door: typing it slides the door along the wall (the room keeps its size; to
      // change the room, drag an arrow or type the whole edge): the door after this stretch, or before
      // the last one (Tai 2026-12-07: the room must not grow outward)
      const delta = mm - seg.len;
      const { k, gaps } = seg;
      const g = k < gaps.length ? gaps[k] : gaps[k - 1];
      const along = k < gaps.length ? delta : -delta;
      // a door kept on the other room's edge counts from that edge's start, which runs the other way
      const shift = g.opening.roomA === room.id ? along : -along;
      const want = g.opening.offsetMm + shift;
      const next = cleanOpenings({ ...plan, openings: plan.openings.map((x) => (x.id === g.opening.id ? { ...x, offsetMm: want } : x)) });
      const moved = next.openings.find((x) => x.id === g.opening.id);
      // the door would leave its wall, or get narrower: say so instead of placing it somewhere else
      if (delta && (!moved || Math.abs(moved.offsetMm - want) > 0.5 || moved.widthMm !== g.opening.widthMm)) return T.doorNoRoom;
      if (delta) commit(next);
      setPad(null);
      return null;
    }
    const em = /^edge(\d+)$/.exec(key);
    const sm = /^split(\d+)$/.exec(key);
    if (em) {
      const same = Math.abs(roomEdge(room, Number(em[1])).len - mm) < 5;
      if (!same && !commit(setEdgeLength(plan, room.id, Number(em[1]), mm))) return T.tooNarrow;
    } else if (sm) commit(moveSplit(plan, room.id, Number(sm[1]), mm));
    else if (piece?.rail && railPart(key) !== null) {
      // too long for where it stands: as long as it goes there, and how long that is (spec 2026-12-19 §4)
      const part = railPart(key)!, inMm = part === 'width' || part === 'depth';
      const r = setRailLength(plan, piece.id, part, inMm ? mm : Math.round(v));
      commit(r.plan);
      if (r.limited) {
        setRailOver(key);
        setFlash(T.rail.most(Math.round(inMm ? r.value / 10 : r.value)));
      }
    }
    else if (selObstacle && ['ow', 'od', 'ox', 'oy'].includes(key)) {
      const o = selObstacle;
      const next = key === 'ow' ? { ...o, w: mm, ...(o.kind === 'column-round' ? { d: mm } : {}) } : key === 'od' ? { ...o, d: mm } : key === 'ox' ? { ...o, x: box.minX + mm } : { ...o, y: box.minY + mm };
      updateRoom((r) => ({ ...r, obstacles: r.obstacles.map((x) => (x.id === o.id ? moveWithin(next, next.x, next.y, box) : x)) }));
    } else if (selOpening && (key === 'dw' || key === 'doff')) {
      const patch = key === 'dw' ? { widthMm: mm } : { offsetMm: mm };
      commit(cleanOpenings({ ...plan, openings: plan.openings.map((o) => (o.id === selOpening.id ? { ...o, ...patch } : o)) }));
    }
    setPad(null);
    return null;
  };
  const openPad = (key: string) => {
    setSheet(null);
    setPad(key);
  };

  // a sheet over the floor (tiles, patterns, price): the room being worked on stays in sight; when
  // the sheet hides it, the plan is shown from above (the rule for anything off screen)
  // and when the sheet closes, the view it was in comes back
  const viewBeforeSheet = useRef<ViewMode | null>(null);
  const sheetBottom = useRef(insets.bottom);
  useEffect(() => {
    const scene = sceneRef.current;
    const grew = Math.abs(insets.bottom - sheetBottom.current);
    sheetBottom.current = insets.bottom;
    if (!sheet) {
      if (viewBeforeSheet.current) setView(viewBeforeSheet.current);
      viewBeforeSheet.current = null;
      return;
    }
    if (!scene) return;
    // a wall's tiles: the view is the wall's own, straight at it (scene.setWallPick)
    if (sheet === 'wallTile' || sheet === 'wallPattern') {
      viewBeforeSheet.current = null;
      return;
    }
    // the patterns keep the view the step had: no turn to look down (meeting 2026-12-11: no zoom, no change of
    // view on the pattern step); come from a sheet that looked down, the view before it comes back
    if (sheet === 'pattern') {
      if (viewBeforeSheet.current) setView(viewBeforeSheet.current);
      // the room under the sheet: framed again above it, from the same side and slope (no turn); a pattern
      // tapped (a warning line more or less) moves nothing
      else if (grew >= SHEET_LINES_PX && !scene.roomInView(room.id)) scene.setView();
      viewBeforeSheet.current = null;
      return;
    }
    // already looking down for a sheet: a taller or shorter one gets the floor fitted to the band it leaves
    if (viewBeforeSheet.current) {
      // the pattern close-up stays put for a line or two more or less (SHEET_LINES_PX)
      if (step === STEP.pattern && grew < SHEET_LINES_PX) return;
      return scene.setView('top');
    }
    if (scene.roomInView(room.id)) return;
    if (view === 'top') scene.setView('top');
    else {
      viewBeforeSheet.current = view;
      setView('top');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, insets.bottom]);
  // ---- a computer's keyboard: undo/redo, delete what is picked, Esc closes (read through a ref: set once)
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e) => {
    if (pad || isTypingTarget(e.target)) return; // the number pad has its own keys
    const k = shortcutOf(e);
    if (!k) return;
    e.preventDefault();
    // undo belongs to the plan step only (the one list holds plan edits too: on a later step it would
    // quietly change the plan behind the view)
    if (k === 'undo') editsPlan(step) && travel(hist.current!.undo());
    else if (k === 'redo') editsPlan(step) && travel(hist.current!.redo());
    else if (k === 'close') {
      if (menu) return setMenu(false);
      if (putAway()) return;
      if (sheet) return setSheet(null);
      setSel(null);
      setEdgeSel(null);
      setHoleSel(null);
      setRoomCard(false);
    } else if (editsPlan(step)) {
      if (selObstacle) {
        updateRoom((r) => ({ ...r, obstacles: r.obstacles.filter((x) => x.id !== selObstacle.id) }));
        setSel(null);
      } else if (selOpening) {
        commit({ ...plan, openings: plan.openings.filter((x) => x.id !== selOpening.id) });
        setSel(null);
      } else if (holeSel !== null && room.holes?.[holeSel]) {
        commit(removeHole(plan, room.id, edgeCount({ poly: room.poly, holes: room.holes.slice(0, holeSel) })));
        setHoleSel(null);
      } else if (piece) removePiece();
      else if (roomCard && !sheet && edgeSel === null && !sel && holeSel === null && plan.rooms.length > 1) {
        const next = removeRoom(plan, room.id);
        if (commit(next)) {
          setRoomId(next.rooms[0].id);
          setRoomCard(false);
        }
      }
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const restart = () => {
    const fresh = newPlan();
    commit(fresh);
    setRoomId(fresh.rooms[0].id);
    goStep(0);
    refit();
    // one tap, no question: the old plan is one undo away, and this says so
    setFlash(T.restarted);
  };
  const goStep = (to: number) => {
    let i = to;
    // past the tiles waits until every room has its tile or is not tiled, one tiled at least (Tai 2026-12-09);
    // the price waits for every floor's pattern too (2026-12-10: a step of its own). From any step (the bar's
    // button, the step pill) it says which rooms are left and goes to the step they are left on
    if (i > STEP.tile && !tilesDone(plan)) {
      setFlash(T.notChosen(roomList(openRooms(plan).map((r) => r.name))));
      i = STEP.tile;
    } else if (i === STEP.price && !canPrice(plan)) {
      // a floor's pattern first, then a wall's; nothing tiled at all: the walls are the last thing that could be
      if (unsetRooms(plan).length) {
        setFlash(T.patternNotSet(roomList(unsetRooms(plan).map((r) => r.name))));
        i = STEP.pattern;
      } else if (wallsLeft.length) {
        setFlash(T.walls.patternNotSet(roomList([...new Set(wallsLeft.map((s) => plan.rooms.find((r) => r.id === s.roomId)!.name))])));
        i = STEP.wallPattern;
      } else {
        setFlash(T.needOneTile);
        i = STEP.wallTile;
      }
    }
    // a pattern step with nothing tiled on it has nothing to choose: past it going on, before it going back
    if (i === STEP.pattern && !plan.rooms.some((r) => r.finish)) i = step > STEP.pattern ? STEP.tile : STEP.wallTile;
    if (i === STEP.wallPattern && !choiceSets.length) i = step === STEP.wallTile && wallsTiled ? STEP.price : STEP.wallTile;
    setStep(i);
    pickWall(null);
    setNaming(false);
    setFine(false); // the name wheel belongs to the step it was opened on
    // the tile step opens on the current room if it has no tile, else on the nearest one that has none, its shop up;
    // the pattern step the same for patterns, the room's patterns up; nothing left: the tile step shows the room's card
    const want = i === STEP.tile ? 'open' : i === STEP.pattern ? 'unset' : null;
    const target = want && roomStatus(room) !== want ? ((want === 'open' ? nextOpenRoom(plan, room.id) : nextUnsetRoom(plan, room.id)) ?? room.id) : room.id;
    if (target !== room.id) setRoomId(target);
    const status = roomStatus(plan.rooms.find((r) => r.id === target) ?? room);
    const up = want && status === want ? (want === 'open' ? 'tile' : 'pattern') : null;
    setRoomCard(false);
    // with a sheet up, look down at the floor straight away (the step's own view comes back when it closes)
    // (the patterns keep the step's own view: see the sheet effect)
    const down = up && up !== 'pattern';
    viewBeforeSheet.current = down ? stepView(i) : null;
    setView(down ? 'top' : stepView(i));
    setSheet(i === STEP.price ? 'price' : up);
    setPad(null);
    setSel(null);
    setEdgeSel(null);
    setHoleSel(null);
    // the walls' patterns: the set left to choose for (this room's first), else the first there is, its deck up
    if (i === STEP.wallPattern) {
      const sets = wallsLeft.length ? wallsLeft : choiceSets;
      openWallSet(sets.find((s) => s.roomId === room.id) ?? sets[0]);
    }
  };
  const openSheet = (k: SheetKind) => {
    setPad(null);
    setSheet(k);
  };

  // ---- edits from the bars
  // ---- taps and drags on the 3D view (latest state read through refs: listeners are set once)
  // ---- the stair and balcony step (spec 2026-12-19 stair-balcony §4)
  /** Something taken in hand: the spots it can go to come up, or, where none can take it, what it needs is said. */
  const take = (kind: RailKind, rail: PlacedStair | PlacedBalcony, from = plan): boolean => {
    const h = held(kind, rail);
    const ok = h.kind === 'stair' ? roomsFor(from, h.rail).length : wallsFor(from, h.rail).length;
    if (!ok) {
      const m = (mm: number) => fmt(Math.ceil(mm / 100) / 10, 1);
      if (h.kind === 'stair') {
        const n = stairNeeds(h.rail);
        setFlash(T.rail.needRoom(m(n.a), m(n.b)));
      } else setFlash(T.rail.needWall(m(balconyNeeds(h.rail))));
      return false;
    }
    setSheet(null);
    setRailPick(null);
    setSel(null);
    setRoomCard(false);
    setRailView(false);
    // from above, where the spots are plain to see
    setView('plan');
    setArm(h);
    return true;
  };
  /** The piece picked, and the view in to look at its rail. */
  const showPiece = (p: Plan, kind: RailKind, id: string) => {
    if (kind === 'stair') {
      setRoomId(p.rooms.find((r) => r.obstacles.some((o) => o.id === id))?.id ?? roomId);
      setSel({ kind: 'obstacle', id });
      setRoomCard(false);
    } else {
      setRoomId(id);
      setSel(null);
      setRoomCard(true);
    }
    setEdgeSel(null);
    setRailView(true);
    setView('room');
  };
  /** What is held goes where the tap lands, in whichever room or on whichever wall; off the amber it stays in hand. */
  const putDown = (h: Held, x: number, y: number) => {
    const scene = sceneRef.current, p = scene?.floorPoint(x, y);
    if (!scene || !p) return setFlash(T.rail.miss);
    let put: { plan: Plan; id: string } | null = null;
    if (h.kind === 'stair') {
      const rid = scene.pickRoom(x, y);
      if (rid && heldRooms.some((r) => r.id === rid)) put = placeStair(plan, rid, p, h.rail);
    } else {
      const reach = 2 * Math.max(250, 28 * scene.mmPerPx());
      const near = heldWalls
        .map((w) => {
          const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
          const at = Math.max(0, Math.min(L, ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / L));
          return { w, at, d: Math.hypot(w.a.x + ((w.b.x - w.a.x) * at) / L - p.x, w.a.y + ((w.b.y - w.a.y) * at) / L - p.y) };
        })
        .filter((q) => q.d <= reach)
        .sort((a, b) => a.d - b.d)[0];
      if (near) put = placeBalcony(plan, near.w.roomId, near.w.edge, near.at, h.rail);
    }
    if (!put || !commit(put.plan)) return setFlash(T.rail.miss);
    setArm(null);
    showPiece(put.plan, h.kind, put.id);
  };
  /** The piece picked, changed; where it would not fit, it stays as it is and says so. */
  const changePiece = (next: Plan | null) => {
    if (!next) return setFlash(T.rail.noFit);
    commit(next);
  };
  const pickRail = (kind: RailKind, mode: 'new' | 'shape' | 'look', id?: string) => {
    setArm(null);
    setPad(null);
    if (mode === 'new') {
      setSel(null);
      setRoomCard(false);
    }
    setRailPick({ kind, mode, id });
    setSheet('rail');
  };
  const onRailShape = (shape: RailShape) => {
    const pick = railPick!, kind = pick.kind;
    const fresh = kind === 'stair' ? stairOfShape(shape as StairRailShape) : balconyOfShape(shape as BalconyRailShape);
    if (!pick.id) return void take(kind, fresh);
    const now = railOf(plan, pick.id);
    // its look, width and way round stay; the lengths start again (another shape has other runs)
    const r = replaceRail(plan, pick.id, now ? { ...now, shape, lengths: startLengths(shape), skipPicket: undefined } as PlacedStair | PlacedBalcony : fresh);
    if (!r) return setFlash(T.rail.noFit);
    setSheet(null);
    commit(r.plan);
    showPiece(r.plan, kind, r.id);
  };
  const onRailDesign = (d: RailDesign) => {
    const pick = railPick!;
    if (!pick.id) return void take(pick.kind, placedFrom(d));
    const now = railOf(plan, pick.id);
    setSheet(null);
    if (now) changePiece(replaceRail(plan, pick.id, withDesign(now, d, true))?.plan ?? null);
  };
  /** Out to Pisa's designer: the plan is saved first (the page goes), and what comes back knows which piece it is for. */
  const toDesigner = (kind: RailKind, id?: string) => {
    savePlan(localStorage, plan);
    const now = id ? railOf(plan, id) : null;
    openDesigner({ kind, pieceId: id }, now ? designFrom(now, new Date().toISOString(), T.rail.untitled) : undefined);
  };
  // back from the designer: the piece it was for changed at once, or the new design in hand to put down
  useEffect(() => {
    const b = broughtBack();
    if (!b) return;
    returned = null;
    const { trip, design } = b, now = trip.pieceId ? railOf(plan, trip.pieceId) : null;
    if (!design) return now && trip.pieceId ? showPiece(plan, trip.kind, trip.pieceId) : undefined;
    // (nowhere has the room for it: said, and its card is the first of the designs, beside the shapes)
    if (!now || !trip.pieceId) return take(trip.kind, placedFrom(design)) ? undefined : pickRail(trip.kind, 'new');
    const r = replaceRail(plan, trip.pieceId, withDesign(now, design, false));
    if (r) {
      commit(r.plan);
      return showPiece(r.plan, trip.kind, r.id);
    }
    // it has outgrown its place: what was there stays, the new one in hand for another spot
    if (take(trip.kind, withDesign(now, design, false))) setFlash(T.rail.movedOn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tapRef = useRef<(x: number, y: number) => void>(() => {});
  tapRef.current = (x, y) => {
    const scene = sceneRef.current;
    if (!scene) return;
    // a sheet up out of the bar: a tap on the view puts it away, and does nothing else (Tai 2026-12-12)
    if (putAway()) return;
    // what the tap lands on is decided in one place (tapTarget.ts); the tap audit asks the same
    const t = tapTarget(scene, { step, plan, room, pad: !!pad, coach: false }, x, y);
    if (t.kind === 'handle') {
      // the finger went down just beside the arrow and came up on it
      const h = handles.find((x) => x.key === t.key);
      if (h) tapHandle(h);
      return;
    }
    if (pad) return;
    if (step === STEP.extras && arm) return putDown(arm, x, y);
    if (editsPlan(step)) {
      // a length on the floor opens the number pad; a door swing picks the door
      if (t.kind === 'dim') {
        // a door's width picks the door and opens its width to type; any other length opens its number pad
        if (t.key.startsWith('door:')) {
          const o = plan.openings.find((x) => x.id === t.key.slice(5));
          setSel({ kind: 'opening', id: t.key.slice(5) });
          setEdgeSel(null);
          setSheet(null);
          // a window and a door to the outside come one size (Pisa's): nothing to type
          if (o && o.kind !== 'window' && !(o.kind === 'door' && !o.roomB)) setPad('dw');
          return;
        }
        return openPad(t.key);
      }
      if (t.kind === 'opening') {
        setSel({ kind: 'opening', id: t.key });
        setEdgeSel(null);
        setSheet(null);
        return;
      }
      if (t.kind === 'obstacle') {
        const owner = plan.rooms.find((r) => r.obstacles.some((o) => o.id === t.key));
        if (owner) setRoomId(owner.id);
        setSel({ kind: 'obstacle', id: t.key });
        setEdgeSel(null);
        setSheet(null);
        return;
      }
      setHoleSel(t.kind === 'hole' ? t.index : t.kind === 'edge' ? t.hole : null);
      if (t.kind === 'edge') {
        setEdgeSel(t.index);
        setSel(null);
        setSheet(null);
        return;
      }
      setSel(null);
      setEdgeSel(null);
      if (t.kind === 'hole') {
        setRoomCard(false);
        setSheet(null);
        return;
      }
      if (t.kind === 'room') setRoomId(t.key);
      // the extras step: a balcony's card (to take it away); other rooms need no picking there
      setRoomCard(t.kind === 'room' && (step === STEP.plan || isBalcony(plan.rooms.find((r) => r.id === t.key)!)));
      setNaming(false);
      return;
    }
    // the tile step: a stair tapped opens the shop for its treads and landings (its own tile)
    if (t.kind === 'stair' && step === STEP.tile) {
      const stairRoom = plan.rooms.find((r) => r.obstacles.some((o) => o.id === t.key));
      if (stairRoom) setRoomId(stairRoom.id);
      setSel({ kind: 'obstacle', id: t.key });
      setRoomCard(false);
      openSheet('stairTile');
      return;
    }
    const rid = t.kind === 'room' ? t.key : null;
    if (rid) setRoomId(rid);
    if (step === STEP.tile) {
      // a room tapped: straight to its shop, chosen or not (Tai 2026-12-12: no card in between, one tap less);
      // a tap off the rooms puts the shop away (it floats, no frame)
      setRoomCard(false);
      if (rid) openSheet('tile');
      else if (sheet === 'tile' || sheet === 'stairTile') setSheet(null);
    }
    if (onWalls(step)) {
      setRoomCard(false);
      if (t.kind === 'wall') {
        const at = t.key.lastIndexOf(':');
        const id = t.key.slice(0, at), edge = Number(t.key.slice(at + 1));
        // the pattern step: only a wall with a pattern to choose
        if (step === STEP.wallPattern && !choiceSets.some((s) => s.roomId === id && s.edges.includes(edge))) return;
        setRoomId(id);
        pickWall(edge);
        openSheet(step === STEP.wallTile ? 'wallTile' : 'wallPattern');
      } else {
        pickWall(null);
        setSheet(null);
      }
    }
    if (step === STEP.pattern) {
      // a room with a tile: its patterns; one not tiled has none
      const tiled = rid && !!plan.rooms.find((r) => r.id === rid)?.finish;
      if (tiled) openSheet('pattern');
      else setSheet(null);
    }
    if (step === STEP.price) {
      openSheet('price');
      if (rid) setFocusRoom(rid);
    }
  };
  const ringShown = edgeSel !== null && edgeSel < edgeCount(room) ? ringEdge(room, edgeSel).ring : holeSel !== null && holeSel < (room.holes ?? []).length ? holeSel + 1 : 0;
  // a balcony picked on its step has arrows on its open edges (the house's wall has none)
  const balconyOut = piece?.kind === 'balcony' && piece.rail ? balconyFrame(shown, piece.id)?.out : undefined;
  const allHandles = useMemo(
    () =>
      step === STEP.plan && !sel ? roomHandles(room, edgeSel, ringShown)
      : balconyOut ? roomHandles(room, null).filter((h) => h.kind === 'edge' && h.dir.x * balconyOut.x + h.dir.y * balconyOut.y > -0.5)
      : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step, sel, room, edgeSel, ringShown, balconyOut?.x, balconyOut?.y],
  );
  // the picked edge has its joystick (EdgeGrip) in place of its arrow and card, while nothing covers the view
  const gripHandle = step === STEP.plan && !pad && !sheet ? allHandles.find((h) => h.kind === 'edge' && h.active) : undefined;
  const handles = useMemo(() => (gripHandle ? allHandles.filter((h) => h !== gripHandle) : allHandles), [allHandles, gripHandle]);
  const closeCoach = () => {
    setCoach(false);
    markCoachSeen(localStorage);
  };
  const latest = useRef({ step, sel, piece, plan, room, box, commit, handles, startDrag, onEdgeDrag, onSplitDrag, onDragEnd, cancelDrag, tapHandle, pickHandle, setGripPress, coach, closeCoach });
  latest.current = { step, sel, piece, plan, room, box, commit, handles, startDrag, onEdgeDrag, onSplitDrag, onDragEnd, cancelDrag, tapHandle, pickHandle, setGripPress, coach: coach && step === STEP.plan, closeCoach };
  // dev only: the tap audit reads what this screen shows (src/dev/tapProbe.ts, scripts/tap-audit.mjs)
  const probe = useRef<TapProbeState | null>(null);
  probe.current = { scene: sceneRef.current, step, plan, room, pad: !!pad, coach: coach && step === STEP.plan, sel, edgeSel, roomCard, sheet, menu };
  useEffect(() => {
    let off: (() => void) | undefined, gone = false;
    if (import.meta.env.DEV)
      void Promise.all([import('./dev/tapProbe'), import('./dev/shopShots')]).then(([m, shop]) => {
        if (gone) return;
        const a = m.registerTapProbe(() => ({ ...probe.current!, scene: sceneRef.current }));
        const b = shop.registerShopShots(() => sceneRef.current);
        off = () => {
          a();
          b();
        };
      });
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let down: { id: number; x: number; y: number; t: number; grip?: boolean; drag?: { id: string; dx: number; dy: number; base: Plan }; slide?: { id: string; p0: Pt; right: Pt; base: Plan; moved: boolean }; handle?: { h: PlanHandle; p0: Pt; moved: boolean }; door?: { id: string; p0: Pt; t: Pt; offset0: number; width: number; base: Plan; moved: boolean } } | null = null;
    let pending: { x: number; y: number } | null = null;
    let frame = 0;
    // fingers down on the view (each until it lifts, anywhere); two or more: the view's pinch and turn and
    // nothing else, until all have lifted (Tai 2026-12-10: one finger on an arrow in a pinch resized the room)
    const fingers = new Set<number>();
    let many = false;
    const forget = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (!fingers.size) many = false;
    };
    const onDown = (e: PointerEvent) => {
      const scene = sceneRef.current;
      if (!scene || (e.target as Element).closest(NOT_THE_VIEW)) return;
      const L = latest.current;
      fingers.add(e.pointerId);
      if (fingers.size > 1 || many) {
        // a second finger: what the first one held (an arrow, a door, a thing) is given up, the plan as it was;
        // the camera's controls have followed the first finger all along, so the two make a pinch
        many = true;
        if (down?.handle || down?.door || down?.drag || down?.slide) {
          if (frame) cancelAnimationFrame(frame);
          frame = 0;
          pending = null;
          try {
            el.releasePointerCapture(down.id);
          } catch {
            // not held by the view
          }
          L.cancelDrag();
        }
        // a finger on an edge's arrow: its joystick gives the drag up itself
        if (down?.grip) L.setGripPress(null);
        down = null;
        scene.setOrbit(true);
        return;
      }
      // the first-run guide: any touch closes it, and that touch does nothing else
      if (L.coach) {
        L.closeCoach();
        e.stopPropagation();
        down = null;
        return;
      }
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      // a grab handle under the finger: the camera does not turn (a second finger still pinches); the drag starts
      // once the finger moves
      const hk = editsPlan(L.step) ? scene.pickHandle(e.clientX, e.clientY) : null;
      const h = hk ? L.handles.find((x) => x.key === hk) : undefined;
      const p0 = h ? scene.floorPoint(e.clientX, e.clientY) : null;
      if (h && p0 && h.kind === 'edge' && L.step === STEP.plan) {
        // an edge's arrow: its joystick comes up under the finger at once, and this finger drives it from here
        // (EdgeGrip reads it on the window); the camera holds still meanwhile (a second finger still pinches)
        down.grip = true;
        L.pickHandle(h);
        L.setGripPress({ id: e.pointerId, x: e.clientX, y: e.clientY });
        scene.setOrbit(false);
        return;
      }
      if (h && p0) {
        down.handle = { h, p0, moved: false };
        L.startDrag();
        scene.setOrbit(false);
        return;
      }
      // a finger down on a door: dragging slides it along its wall (a tap still picks it)
      const mark = editsPlan(L.step) ? scene.pickAnnotation(e.clientX, e.clientY) : null;
      // the door itself, or its width label lying across it
      const doorId = mark?.kind === 'opening' ? mark.key : mark?.key.startsWith('door:') ? mark.key.slice(5) : null;
      if (doorId) {
        const o = L.plan.openings.find((x) => x.id === doorId);
        const A = o && L.plan.rooms.find((r) => r.id === o.roomA);
        const p0 = scene.floorPoint(e.clientX, e.clientY);
        if (o && A && p0) {
          down.door = { id: o.id, p0, t: edgeGeom(A.poly, o.edgeA).t, offset0: o.offsetMm, width: o.widthMm, base: L.plan, moved: false };
          scene.setOrbit(false);
          return;
        }
      }
      if (editsPlan(L.step) && L.sel?.kind === 'obstacle' && scene.pickObstacle(e.clientX, e.clientY) === L.sel.id) {
        const p = scene.floorPoint(e.clientX, e.clientY);
        const o = L.room.obstacles.find((x) => x.id === L.sel!.id);
        if (p && o) {
          down.drag = { id: o.id, dx: o.x - p.x, dy: o.y - p.y, base: L.plan };
          scene.setOrbit(false);
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // not a live pointer (some browsers): moves still arrive while the finger is over the view
          }
        }
      }
      // a balcony picked: its floor dragged slides it along the wall it hangs on
      if (L.piece?.kind === 'balcony' && L.piece.rail && scene.pickRoom(e.clientX, e.clientY) === L.piece.id) {
        const p = scene.floorPoint(e.clientX, e.clientY), f = balconyFrame(L.plan, L.piece.id);
        if (p && f) {
          down.slide = { id: L.piece.id, p0: p, right: { x: f.out.y, y: -f.out.x }, base: L.plan, moved: false };
          scene.setOrbit(false);
        }
      }
    };
    const onMove = (e: PointerEvent) => {
      // a drag follows its own finger only; with two fingers down the view has them
      if (many || (down && e.pointerId !== down.id) || down?.grip) return;
      const scene = sceneRef.current;
      if (down?.handle && scene) {
        const g = down.handle;
        if (!g.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
        if (!g.moved)
          try {
            el.setPointerCapture(e.pointerId); // only now: a tap must still reach what is under it
          } catch {
            // not a live pointer (some browsers): moves still arrive while the finger is over the view
          }
        g.moved = true;
        // a finger reports more often than the screen draws: work out only the latest spot, once a frame
        pending = { x: e.clientX, y: e.clientY };
        const dragFrame = () => {
          frame = 0;
          const q = pending, gg = down?.handle;
          if (!q || !gg) return;
          const p = sceneRef.current?.floorPoint(q.x, q.y);
          if (p) {
            const { h } = gg;
            if (h.kind === 'edge') latest.current.onEdgeDrag(h.index, ((p.x - gg.p0.x) * h.dir.x + (p.y - gg.p0.y) * h.dir.y) * (h.sign ?? 1));
            else latest.current.onSplitDrag(h.index, (p.x - h.origin!.x) * h.dir.x + (p.y - h.origin!.y) * h.dir.y);
          }
        };
        if (!frame) frame = requestAnimationFrame(dragFrame);
        return;
      }
      if (down?.door && scene) {
        const g = down.door;
        if (!g.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
        if (!g.moved) {
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            // not a live pointer (some browsers): moves still arrive while the finger is over the view
          }
          setSel({ kind: 'opening', id: g.id });
          // the floors hold still under the finger and are laid again on release, as for an edge
          latest.current.startDrag();
        }
        g.moved = true;
        const p = scene.floorPoint(e.clientX, e.clientY);
        if (!p) return;
        const want = snap(g.offset0 + (p.x - g.p0.x) * g.t.x + (p.y - g.p0.y) * g.t.y);
        const next = cleanOpenings({ ...g.base, openings: g.base.openings.map((o) => (o.id === g.id ? { ...o, offsetMm: want } : o)) });
        // at the end of its wall it stops there (cleanOpenings holds it on), never narrower
        if (next.openings.find((o) => o.id === g.id)?.widthMm === g.width) setLive(next);
        return;
      }
      if (down?.slide && scene) {
        const g = down.slide;
        if (!g.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
        g.moved = true;
        const p = scene.floorPoint(e.clientX, e.clientY);
        const next = p && changeBalcony(g.base, g.id, {}, snap((p.x - g.p0.x) * g.right.x + (p.y - g.p0.y) * g.right.y));
        if (next) setLive(next);
        return;
      }
      if (!down?.drag || !scene) return;
      const p = scene.floorPoint(e.clientX, e.clientY);
      if (!p) return;
      const { id, dx, dy, base } = down.drag;
      const { room: r, box: bx } = latest.current;
      // a stair on its rail goes only where it can stand (plan/rails.ts)
      if (railOf(base, id)) {
        const next = moveStair(base, id, p.x + dx, p.y + dy);
        if (next !== base) setLive(next);
        return;
      }
      setLive({ ...base, rooms: base.rooms.map((x) => (x.id === r.id ? { ...x, obstacles: x.obstacles.map((o) => (o.id === id ? moveWithin(o, p.x + dx, p.y + dy, bx) : o)) } : x)) });
    };
    const onUp = (e: PointerEvent) => {
      // a finger of a pinch (forget has already counted it off), or not the finger the drag follows
      if (many || (down && e.pointerId !== down.id)) return;
      const d = down;
      down = null;
      if (!d) return;
      // the joystick had this finger: it has dealt with the lift
      if (d.grip) {
        latest.current.setGripPress(null);
        return void sceneRef.current?.setOrbit(true);
      }
      if (d.handle) {
        sceneRef.current?.setOrbit(true);
        // the last spot the finger reached counts, even if its frame has not come round yet
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        const p = d.handle.moved ? sceneRef.current?.floorPoint(e.clientX, e.clientY) : null;
        const { h, p0 } = d.handle;
        if (p && h.kind === 'edge') latest.current.onEdgeDrag(h.index, ((p.x - p0.x) * h.dir.x + (p.y - p0.y) * h.dir.y) * (h.sign ?? 1));
        else if (p) latest.current.onSplitDrag(h.index, (p.x - h.origin!.x) * h.dir.x + (p.y - h.origin!.y) * h.dir.y);
        pending = null;
        if (d.handle.moved) latest.current.onDragEnd();
        else latest.current.tapHandle(d.handle.h);
        return;
      }
      if (d.door) {
        sceneRef.current?.setOrbit(true);
        if (d.door.moved) return latest.current.onDragEnd(false);
      }
      if (d.slide) sceneRef.current?.setOrbit(true);
      if (d.drag || d.slide?.moved) {
        sceneRef.current?.setOrbit(true);
        const next = liveRef.current;
        setLive(null);
        if (next) latest.current.commit(next);
        return;
      }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 600) return;
      if ((e.target as Element).closest(NOT_THE_VIEW)) return;
      tapRef.current(e.clientX, e.clientY);
    };
    // a touch on the 3D view is read from pointer events above and nothing else: the mouse events and click a
    // phone sends after the finger lifts would land on whatever the tap just opened under it (Tai 2026-12-10:
    // a tap on an arrow brought its card up under the finger, and the click pressed "add room" on it)
    const onTouchEnd = (e: TouchEvent) => {
      if (e.cancelable && !(e.target as Element).closest(NOT_THE_VIEW)) e.preventDefault();
    };
    el.addEventListener('pointerdown', onDown, true);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    // a finger lifts anywhere (over a bar, off the view): no longer down
    window.addEventListener('pointerup', forget, true);
    window.addEventListener('pointercancel', forget, true);
    return () => {
      window.removeEventListener('pointerup', forget, true);
      window.removeEventListener('pointercancel', forget, true);
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('touchend', onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- the line under the top bar
  // a lasting hint is gone: the first-run guide (and the cards) tell what can be done
  const notice = flash ?? (merging && shaping ? T.releaseToJoin : null);

  const areaM2 = roomAreaMm2(room) / 1e6;

  // ---- the picked edge's tools, floating by its arrow
  const edgeTools: CardTool[] =
    edgeSel === null
      ? []
      : [
          {
            key: 'split',
            label: T.splitEdge,
            icon: ICON.split,
            onClick: () => {
              if (!commit(splitEdge(plan, room.id, edgeSel))) setFlash(T.tooNarrow);
              setEdgeSel(null);
            },
          },
          ...(holeEdge
            ? [
                {
                  key: 'unhole',
                  label: T.removeHole,
                  icon: ICON.trash,
                  danger: true,
                  onClick: () => {
                    commit(removeHole(plan, room.id, edgeSel));
                    setEdgeSel(null);
                  },
                },
              ]
            : [
                {
                  key: 'room',
                  label: T.addRoom,
                  icon: ICON.addRoom,
                  onClick: () => {
                    const next = addRoom(plan, room.id, edgeSel);
                    setRoomCard(false);
                    if (commit(next)) {
                      setRoomId(next.rooms[next.rooms.length - 1].id);
                    } else setFlash(T.noSpace);
                    setEdgeSel(null);
                  },
                },
                // doors go in on the extras step now (Tai 2026-12-10): tap the tray, then the wall
              ]),
        ];

  // ---- the cards of the plan step, by what was tapped
  const doorTools = (o: Opening): CardTool[] => [
    { key: 'center', label: T.centerDoor, icon: ICON.center, onClick: centerDoor },
    {
      key: 'leaf',
      label: T.noLeaf,
      icon: ICON.gapOpen,
      pressed: o.kind === 'open',
      onClick: () => commit({ ...plan, openings: plan.openings.map((x) => (x.id === o.id ? { ...x, kind: x.kind === 'door' ? 'open' : 'door' } : x)) }),
    },
    ...(o.kind === 'door'
      ? [{ key: 'flip', label: T.flipDoor, icon: ICON.flip, onClick: () => commit({ ...plan, openings: plan.openings.map((x) => (x.id === o.id ? { ...x, hingeEnd: !x.hingeEnd } : x)) }) }]
      : []),
    {
      key: 'del',
      label: T.remove,
      icon: ICON.trash,
      danger: true,
      onClick: () => {
        commit({ ...plan, openings: plan.openings.filter((x) => x.id !== o.id) });
        setSel(null);
      },
    },
  ];
  // the room's name, on wheels over the bar (Tai 2026-12-10: "iOS-style", not on the card in the 3D view);
  // a balcony keeps its name
  const openNames = () => {
    if (isBalcony(room)) return;
    // up already: the name again puts it away
    if (naming && putAway()) return;
    setPad(null);
    setSheet(null);
    setSel(null);
    setEdgeSel(null);
    setHoleSel(null);
    setNaming(true);
  };
  // the room picked on the plan step: take it away (in the bar, Tai 2026-12-10)
  const removeRoomTool: CardTool = {
    key: 'del',
    label: T.removeRoom,
    icon: ICON.trash,
    danger: true,
    disabled: plan.rooms.length < 2,
    onClick: () => {
      const next = removeRoom(plan, room.id);
      if (commit(next)) {
        setRoomId(next.rooms[0].id);
        setRoomCard(false);
      }
    },
  };
  // "not tiled" on the bar beside the room's name, the tile step only (Tai 2026-12-11: out of the shop): pressed while
  // the room (or the stair whose shop is up) is not tiled; pressed again, it is to be tiled after all and the shop opens
  const stairUp = sheet === 'stairTile' && selObstacle && selStair ? selObstacle : null;
  const roomBare = roomStatus(room) === 'bare';
  const noTileTools: CardTool[] = stairUp
    ? [{ key: 'bare', label: T.noTileStair, icon: Ban, pressed: stairStatus(room, stairUp) === 'bare', onClick: () => {
        if (stairStatus(room, stairUp) === 'bare') return;
        updateRoom((x) => ({ ...x, obstacles: x.obstacles.map((q) => (q.id === stairUp.id ? { ...q, finish: null } : q)) }));
        setSheet(null);
        setSel(null);
      } }]
    : [{ key: 'bare', label: T.noTile, icon: Ban, pressed: roomBare, onClick: () => {
        if (roomBare) {
          updateRoom((r) => ({ ...r, noTile: false }));
          openSheet('tile');
          return;
        }
        updateRoom((r) => ({ ...r, finish: null, noTile: true }));
        setSheet(null);
      } }];
  const offWallTools: CardTool[] = [{ key: 'offWall', label: T.walls.off, icon: Ban, onClick: () => {
    commit(setWalls(plan, room.id, wallEdges, null));
    touchWhole();
  } }];
  const wallTools = [{ key: 'whole', label: T.walls.whole, icon: Boxes, pressed: !!wholeRoom, onClick: toggleWhole }];
  // no "cut a hole" (Tai 2026-12-12, after the meeting: the plan step is rooms only); holes already in a plan stay
  const planRoomTools: CardTool[] = [isBalcony(room) ? { ...removeRoomTool, label: T.remove } : removeRoomTool];
  const planCard = (scene: FloorScene): ReactNode => {
    if (!editsPlan(step) || pad || sheet || shaping) return null;
    if (edge && edgeSel !== null && !sel && !gripHandle)
      return <FloatCard scene={scene} anchor={() => scene.handleOnScreen(`e${edgeSel}`)} caption={T.edgeLength} title={`${fmt(edge.len / 1000)} ${T.metre}`} tools={edgeTools} insets={insets} />;
    if (selOpening?.kind === 'window') {
      // Pisa's window: a sash more or less, taken away
      const o = selOpening, d = doorSpecOf(shown, o, 0, true);
      if (!d) return null;
      const at = { x: d.hinge.x + d.along.x * (d.widthMm / 2) + d.into.x * 300, y: d.hinge.y + d.along.y * (d.widthMm / 2) + d.into.y * 300 };
      const resize = (k: 1 | -1) => {
        const next = resizeWindow(plan, o.id, k);
        if (!next || !commit(next)) setFlash(T.placeMiss);
      };
      return (
        <FloatCard
          scene={scene}
          anchor={() => scene.pointOnScreen(at)}
          caption={T.window}
          title={T.sashes(o.sashes ?? 1, fmt(o.widthMm / 1000))}
          tools={[
            { key: 'less', label: T.sashLess, icon: Minus, disabled: (o.sashes ?? 1) <= 1, onClick: () => resize(-1) },
            { key: 'more', label: T.sashMore, icon: Plus, onClick: () => resize(1) },
            { key: 'del', label: T.remove, icon: ICON.trash, danger: true, onClick: () => {
              commit({ ...plan, openings: plan.openings.filter((x) => x.id !== o.id) });
              setSel(null);
            } },
          ]}
          insets={insets}
        />
      );
    }
    if (selOpening) {
      const d = doorSpecOf(shown, selOpening, 0, true);
      if (!d) return null;
      // the middle of the doorway, a little into the room
      const at = { x: d.hinge.x + d.along.x * (d.widthMm / 2) + d.into.x * 300, y: d.hinge.y + d.along.y * (d.widthMm / 2) + d.into.y * 300 };
      return (
        <FloatCard
          scene={scene}
          anchor={() => scene.pointOnScreen(at)}
          caption={selOpening.kind === 'door' ? T.doorN(openingNo) : T.openN(openingNo)}
          title={`${T.width} ${fmt(selOpening.widthMm / 1000)} ${T.metre}`}
          tools={doorTools(selOpening)}
          insets={insets}
        />
      );
    }
    // a stair or a balcony on its step: its tools are over the bar, its lengths on it (RailSizes), no card in its way
    if (selObstacle && selStair) return null;
    if (selObstacle) {
      const o = selObstacle;
      return (
        <FloatCard
          scene={scene}
          anchor={() => scene.pointOnScreen({ x: o.x + o.w / 2, y: o.y + o.d / 2 }, 0.3)}
          caption={T.obstacleKinds[o.kind]}
          title={o.kind === 'column-round' ? `ø ${cm(o.w)}` : `${fmt(o.w / 10, 0)} × ${cm(o.d)}`}
          tools={[
            { key: 'under', label: T.tiledUnderShort, icon: ICON.tiles, pressed: o.tiledUnder, onClick: () => updateRoom((r) => ({ ...r, obstacles: r.obstacles.map((x) => (x.id === o.id ? { ...x, tiledUnder: !x.tiledUnder } : x)) })) },
            {
              key: 'del',
              label: T.remove,
              icon: ICON.trash,
              danger: true,
              onClick: () => {
                updateRoom((r) => ({ ...r, obstacles: r.obstacles.filter((x) => x.id !== o.id) }));
                setSel(null);
              },
            },
          ]}
          insets={insets}
        />
      );
    }
    if (holeSel !== null && room.holes?.[holeSel]) {
      const hb = bbox(room.holes[holeSel]);
      return (
        <FloatCard
          scene={scene}
          anchor={() => scene.pointOnScreen({ x: (hb.minX + hb.maxX) / 2, y: (hb.minY + hb.maxY) / 2 })}
          caption={T.hole}
          title={`${fmt((hb.maxX - hb.minX) / 10, 0)} × ${cm(hb.maxY - hb.minY)}`}
          tools={[
            {
              key: 'del',
              label: T.removeHole,
              icon: ICON.trash,
              danger: true,
              onClick: () => {
                commit(removeHole(plan, room.id, edgeCount({ poly: room.poly, holes: room.holes!.slice(0, holeSel) })));
                setHoleSel(null);
              },
            },
          ]}
          insets={insets}
        />
      );
    }
    // the plan step's room tools and its name live in the bar (Tai 2026-12-10): no card
    return null;
  };

  // ---- the bar above the buttons: what is chosen, and how to change it

  const sheetBody = (k: SheetKind) => {
    if (k === 'rail' && railPick) {
      const now = railPick.id ? railOf(plan, railPick.id) : null;
      return (
        <RailSheet
          kind={railPick.kind}
          mode={railPick.mode}
          designs={listDesigns(railPick.kind)}
          shape={now?.shape}
          designId={now?.designId}
          onShape={onRailShape}
          onDesign={onRailDesign}
          onDesigner={() => toDesigner(railPick.kind)}
        />
      );
    }
    if (k === 'apply')
      return (
        <div className="choices name-grid">
          {plan.rooms
            .filter((r) => r.id !== room.id)
            .map((r) => (
              <button key={r.id} type="button" className="choice" aria-pressed={sameFinish(r.finish, fin)} onClick={() => updateRoom((x) => ({ ...x, finish: fin }), r.id)}>
                {r.name}
              </button>
            ))}
        </div>
      );
    if (k === 'price')
      return (
        <>
          {/* the answer first: the total, its three parts, what to do next */}
          <div className="step price-top">
            <div className="price-total">
              <b className="num">{T.baht(pq.totals.all)}</b>
              <small>
                {T.vat(pq.vatIncluded)} · {T.priceShort}
              </small>
              {anyPiece && <small className="price-without">{T.rail.notIn}</small>}
            </div>
            <div className="row">
              <span>{materialsName(pq)}</span>
              <b className="num">{T.baht(pq.totals.materials)}</b>
            </div>
            <div className="row">
              <span>{T.blocks.supplies}</span>
              <b className="num">{T.baht(pq.totals.supplies)}</b>
            </div>
            <div className="row">
              <span>{T.blocks.labor}</span>
              <b className="num">{T.baht(pq.totals.labor)}</b>
            </div>
            <div className="price-actions">
              <button
                type="button"
                className="chip"
                onClick={() => {
                  if (detailsRef.current) detailsRef.current.open = true;
                  document.getElementById('unit-floor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }}
              >
                {T.floorBtn}
              </button>
            </div>
          </div>
          <details className="price-more" ref={detailsRef}>
            <summary>{T.byRoomDetail}</summary>
          <div className="step site">
            <div className="field" id="unit-floor">
              <span className="label">{T.unitFloor}</span>
              <div className="choices">
                {FLOORS.map((f) => (
                  <button key={f} type="button" className="choice" aria-pressed={plan.floorState === f} onClick={() => commit({ ...plan, floorState: f })}>
                    {T.floors[f]}
                  </button>
                ))}
              </div>
              <p className="hint">{T.floorHint[plan.floorState]}</p>
            </div>
            <div className="field">
              <span className="label">{T.byRoom}</span>
              {plan.rooms.map((r) => (
                <div key={r.id} className={focusRoom === r.id ? 'room-site focus' : 'room-site'} data-room={r.id}>
                  <b>{r.name}</b>
                  <select
                    value={r.site.floor ?? ''}
                    aria-label={`${T.floorNow} ${r.name}`}
                    onChange={(e) => updateRoom((x) => ({ ...x, site: { ...x.site, floor: (e.target.value || undefined) as FloorState | undefined } }), r.id)}
                  >
                    <option value="">{T.asUnit}</option>
                    {FLOORS.map((f) => (
                      <option key={f} value={f}>
                        {T.floors[f]}
                      </option>
                    ))}
                  </select>
                  <Switch label={T.wet} checked={r.site.wet} onChange={(wet) => updateRoom((x) => ({ ...x, site: { ...x.site, wet } }), r.id)} />
                </div>
              ))}
            </div>
          </div>
          <SummaryStep
            pq={pq}
            plan={plan}
            groups={groups}
            showCuts={showCuts}
            onShowCuts={setShowCuts}
            onWallSpare={(roomId, edges, v) => updateRoom((r) => withWalls(r, r.walls?.map((w) => (edges.includes(w.edge) ? { ...w, finish: { ...w.finish, sparePercent: v } } : w))), roomId)}
            onSpare={(key, v) => {
              const g = groups.find((x) => x.key === key);
              commit({ ...plan, rooms: plan.rooms.map((r) => (g?.roomIds.includes(r.id) && r.finish ? { ...r, finish: { ...r.finish, sparePercent: v } } : r)) });
            }}
          />
          </details>
        </>
      );
    return null;
  };
  const sheetTitle: Record<SheetKind, string> = { tile: T.pickTile, pattern: T.pattern, apply: T.applyOtherTitle, price: T.steps[STEP.price], stairTile: T.pickTile, rail: railPick ? (railPick.mode === 'shape' ? T.rail.reshape : railPick.mode === 'look' ? T.rail.import : kindName(railPick.kind)) : '', wallTile: T.pickTile, wallPattern: T.steps[STEP.wallPattern] };
  const spec = pad ? padSpec(pad) : null;
  // ---- the stair and balcony step's tools and note for the piece picked
  const anyPiece = railPieces(plan).length > 0;
  const pieceNote = !piece ? null : {
    title: piece.rail ? `${kindName(piece.kind)} ${T.rail.shapes[piece.rail.shape]}` : kindName(piece.kind),
    sub: selStair && piece.kind === 'stair' ? T.rail.stairSub(selStair.steps.length, fmt(selStair.steps[selStair.steps.length - 1].top / 1000)) : T.rail.floorSub(...floorOf(room, piece.rail)),
  };
  const removePiece = () => {
    if (piece!.kind === 'stair') updateRoom((r) => ({ ...r, obstacles: r.obstacles.filter((x) => x.id !== piece!.id) }));
    else removeRoomTool.onClick();
    setSel(null);
    setRoomCard(false);
    setRailView(false);
    setView(stepView(step));
  };
  const pieceTools: CardTool[] = !piece ? [] : [
    ...(piece.rail
      ? [
          { key: 'edit', label: T.rail.edit, icon: ICON.editRail, onClick: () => toDesigner(piece.kind, piece.id) },
          { key: 'import', label: T.rail.import, icon: ICON.importRail, onClick: () => pickRail(piece.kind, 'look', piece.id) },
        ]
      : []),
    { key: 'shape', label: T.rail.reshape, icon: ICON.shape, onClick: () => pickRail(piece.kind, 'shape', piece.id) },
    ...(piece.rail && 'rot' in piece.rail ? [{ key: 'turn', label: T.rail.turn, icon: ICON.rotate, onClick: () => changePiece(turnStair(plan, piece.id, piece.rail as PlacedStair)) }] : []),
    // (one the same both ways round has nothing to mirror)
    ...(piece.rail && piece.rail.shape !== 'STRAIGHT' && !(piece.rail.shape === 'U_SHAPE' && piece.rail.lengths[0] === piece.rail.lengths[2])
      ? [{ key: 'mirror', label: T.rail.mirror, icon: ICON.flip, onClick: () => changePiece('rot' in piece.rail! ? changeStair(plan, piece.id, { turn: (piece.rail as PlacedStair).turn === 'RIGHT' ? 'LEFT' : 'RIGHT' }) : changeBalcony(plan, piece.id, { mirrored: !(piece.rail as PlacedBalcony).mirrored })) }]
      : []),
    { key: 'del', label: T.remove, icon: ICON.trash, danger: true, onClick: removePiece },
  ];
  const walls = onWalls(step) || (wallsByStep[step] ?? (step === STEP.price && wallsTiled));
  const last = T.steps.length - 1;

  // what comes up out of the bar (the room's name wheel, or a sheet that is not one of those floating over the view)
  const floats = !!spec || sheet === 'tile' || sheet === 'wallTile' || sheet === 'wallPattern' || (sheet === 'stairTile' && !!selObstacle && !!selStair) || (sheet === 'pattern' && !!fin);
  const cardSheet: SheetKind | 'names' | null = spec ? null : naming ? 'names' : sheet && !floats ? sheet : null;

  return (
    <div className="app">
      <section className="stage" ref={stageRef} aria-label={T.stageLabel}>
        <div ref={setHost} className="canvas-host" />
        <Viewer
          plan={dPlan}
          groups={groups}
          floors={laid}
          stairs={laidStairs}
          showCuts={showCuts}
          walls={walls}
          // a stair picked keeps its own look (its lengths on it say it is picked): it is here to be looked at
          selected={selStair ? null : (selObstacle?.id ?? null)}
          // the extras step picks no room: no room outlined (the amber spots are what a tap can hit)
          selectedRoom={step === STEP.extras || onWalls(step) ? null : room.id}
          handles={handles}
          annotations={annotations}
          view={dView}
          // the tile step: the room being chosen for fills the view, not the whole unit (Tai 2026-12-10)
          wallTiles={laidWalls}
          wallPick={wallPick}
          tall={onWalls(step)}
          focusRoom={step === STEP.tile || step === STEP.pattern || onWalls(step) || (step === STEP.extras && railView) ? room.id : null}
          // the pattern step: no close-up, the view the tile step had; a pattern tapped does not move it (meeting 2026-12-11)
          steady={step === STEP.pattern}
          fitKey={dFitKey}
          planFit={dPlanFit}
          insets={insets}
          host={host}
          overlay={(scene) => {
            sceneRef.current = scene;
            return (
              <>
                {coach && step === STEP.plan && handles.some((h) => h.kind === 'edge') && (
                  <Coach
                    scene={scene}
                    arrowKeys={handles.filter((h) => h.kind === 'edge').map((h) => h.key)}
                    roomId={room.id}
                    onDone={closeCoach}
                  />
                )}
                {planCard(scene)}
                {piece?.rail && !sheet && !arm && <RailSizes scene={scene} sizes={railSizes} onPick={openRailPad} />}
                {step === STEP.plan && gripHandle && edge && edgeSel !== null && !sel && (
                  <EdgeGrip
                    scene={scene}
                    handle={gripHandle}
                    along={edgeTools.filter((t) => t.key !== 'room')}
                    out={edgeTools.find((t) => t.key === 'room')}
                    insets={insets}
                    delta={shaping && dragEdge === edgeSel ? `${dragD > 0 ? '+' : dragD < 0 ? '−' : ''}${fmt(Math.abs(dragD) / 10, 0)} ${T.cmUnit}` : null}
                    over={!!over}
                    onStart={startDrag}
                    onMove={(d) => onEdgeDrag(edgeSel, d)}
                    onEnd={() => onDragEnd()}
                    onCancel={cancelDrag}
                    press={gripPress}
                    onTap={() => sceneRef.current?.setView('top')}
                  />
                )}
                {/* rooms are picked by a tap on their floor; for keyboards and screen readers, a button each */}
                {step < STEP.price && (
                  <div className="sr-only">
                    {plan.rooms.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setRoomId(r.id);
                          setSel(null);
                          setEdgeSel(null);
                          setHoleSel(null);
                          if (step === STEP.tile) openSheet('tile');
                          else if (onWalls(step)) {
                            pickWall(null);
                            setSheet(null);
                          } else setRoomCard(true);
                        }}
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                )}
                {/* and each wall of the room, on the wall steps */}
                {onWalls(step) && (
                  <div className="sr-only">
                    {faces.map((f, i) => (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={f === wallFace}
                        onClick={() => {
                          if (step === STEP.wallPattern && !choiceSets.some((s) => s.roomId === room.id && s.edges.includes(f.edges[0]))) return;
                          pickWall(f.edges[0]);
                          openSheet(step === STEP.wallTile ? 'wallTile' : 'wallPattern');
                        }}
                      >
                        {T.walls.wallN(i + 1)}
                      </button>
                    ))}
                  </div>
                )}
                {/* the arrows are 3D; for screen readers each edge can still be picked */}
                {handles.some((h) => h.kind === 'edge') && (
                  <div className="sr-only">
                    {Array.from({ length: edgeCount(room) }, (_, i) => (
                      <button key={i} type="button" aria-pressed={edgeSel === i} onClick={() => tapHandle(allHandles.find((h) => h.key === `e${i}`)!)}>
                        {T.edgeN(i + 1)}
                      </button>
                    ))}
                  </div>
                )}
                {/* the sizes and doors are drawn on the floor in 3D; screen readers get them as buttons */}
                {step === STEP.plan && (
                  <div className="sr-only">
                    {annotations.dims.map((d) => (
                      <button key={d.key} type="button" onClick={() => openPad(d.key)}>
                        {d.text}
                      </button>
                    ))}
                    {annotations.doors.map((d, i) => (
                      <button key={d.key} type="button" onClick={() => setSel({ kind: 'opening', id: d.key })}>
                        {d.kind === 'window' ? T.window : d.kind === 'door' ? T.doorN(i + 1) : T.openN(i + 1)}
                      </button>
                    ))}
                  </div>
                )}
              </>
            );
          }}
        />
      </section>

      <div className="topbar" ref={topRef}>
        {/* where you are; tap or slide along its bar to change step (StepPill); back and next are also in the bottom bar */}
        {/* the shop this plan is priced by (spec 2026-12-12 §4), where the pill's balancing gap was */}
        <ShopChip />
        <StepPill step={STEPS_SHOWN.indexOf(step as (typeof STEPS_SHOWN)[number])} names={STEPS_SHOWN.map((s) => T.steps[s])} onGo={(i) => goStep(STEPS_SHOWN[i])} />
        <span className="top-actions">
          <button type="button" className="round-btn more-btn" aria-label={T.more} title={T.more} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Ellipsis size={20} aria-hidden="true" />
          </button>
        </span>
        {menu && (
          <MoreMenu
            walls={walls}
            cuts={step >= STEP.tile ? showCuts : undefined}
            coach={step === STEP.plan}
            onView={(m) => {
              // the step's own slant, or from above: the whole plan fitted, even if already in that view
              const mode = m === 'top' ? 'top' : step === STEP.extras ? 'room' : stepView(step);
              if (view === mode) sceneRef.current?.setView(mode);
              else setView(mode);
            }}
            onWalls={onWalls(step) ? undefined : () => setWallsByStep((w) => ({ ...w, [step]: !walls }))}
            onCuts={() => setShowCuts(!showCuts)}
            onCoach={() => setCoach(true)}
            onRestart={restart}
            onClose={() => setMenu(false)}
          />
        )}
      </div>

      {notice && (
        <p className={flash ? 'notice warn-chip' : merging && shaping ? 'notice join' : 'notice'} style={{ top: insets.top + 8 }} role={flash ? 'alert' : undefined}>
          {notice}
        </p>
      )}

      {/* the tile shop floats over the view on its own, off the bar (meeting 2026-12-11: a pop-up, not tied to the
          bottom edge); every other sheet grows out of the bar */}
      <div className="dock" ref={dockRef}>
        {/* the stair and balcony step: the two to choose from; one picked, what can be done to it in their place */}
        {step === STEP.extras && !spec && !sheet && !naming && (
          <div className="extras-tray" role="toolbar" aria-label={pieceNote?.title ?? T.steps[STEP.extras]}>
            {piece?.rail && standsIn(piece.rail.look, piece.kind) && <p className="extras-note">{T.rail.standsIn}</p>}
            {(piece
              ? pieceTools
              : RAIL_KINDS.map((k): CardTool => ({ key: k, label: kindName(k), icon: ICON[k], pressed: arm?.kind === k, onClick: () => (arm?.kind === k ? setArm(null) : pickRail(k, 'new')) }))
            ).map((t) => (
              <button key={t.key} type="button" className={t.danger ? 'danger' : undefined} aria-pressed={t.pressed} onClick={t.onClick}>
                <t.icon size={22} aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        )}
        {/* undo and redo, just above the bar, on the plan step once there is something to take back
            (Tai 2026-12-08); laid over the view, so the bar does not grow and the view does not move */}
        {editsPlan(step) && !spec && !sheet && !naming && (hist.current.canUndo || hist.current.canRedo) && (
          <div className="undo-row">
            <button type="button" className="round-btn" aria-label={T.undo} title={T.undo} disabled={!hist.current.canUndo} onClick={() => travel(hist.current!.undo())}>
              <Undo2 size={20} aria-hidden="true" />
            </button>
            <button type="button" className="round-btn" aria-label={T.redo} title={T.redo} disabled={!hist.current.canRedo} onClick={() => travel(hist.current!.redo())}>
              <Redo2 size={20} aria-hidden="true" />
            </button>
          </div>
        )}
        {spec ? (
          <Keypad key={spec.id} {...spec} onOk={(v) => onPadOk(spec.id, v)} onClose={() => setPad(null)} />
        ) : sheet === 'tile' || sheet === 'stairTile' || sheet === 'wallTile' ? null : sheet === 'pattern' && fin ? (
          // the patterns as a deck over the view, like the tile strip (Tai 2026-12-12): the one laid in the middle
          <PatternDeck product={product} pattern={fin.pattern} patternSet={!!fin.patternSet} dir={fin.dir} onPattern={choosePattern} onFine={() => setFine(true)} away={fine} />
        ) : sheet === 'wallPattern' && wallNow ? (
          <WallPatternDeck
            key={wallSet?.edges.join()}
            product={productOf(wallNow.finish.productId)}
            pattern={wallNow.finish.pattern}
            dir={wallNow.finish.dir}
            patternSet={!!wallNow.finish.patternSet}
            onPattern={(pattern, dir) => setWallFinish({ pattern, dir, patternSet: true })}
            onFine={() => setFine(true)}
            away={fine}
          />
        ) : null}
        {/* the wall picked: what goes with its tile */}
        {wallFace && step === STEP.wallTile && !spec && sheet !== 'wallTile' && <WallTools label={T.steps[STEP.wallTile]} tools={wallTools} />}
        {/* the tile strip comes and goes with a motion of its own (Tai 2026-12-12): its cards rise in, and drop away */}
        <Presence show={!spec && (sheet === 'tile' || sheet === 'wallTile' || (sheet === 'stairTile' && !!selObstacle && !!selStair))} ms={tokenMs('--dur-base')}>
          {(leaving) =>
            sheet === 'stairTile' && selObstacle && selStair ? (
              // a stair's treads and landings: their own tile (until one is picked, its room's); no pattern to pick
              <ShopSheet
                leaving={leaving}
                room={T.stairIn(room.name)}
                areaM2={pq.rooms.find((r) => r.roomId === `stair:${selObstacle.id}`)?.areaM2 ?? 0}
                current={stairFinish(room, selObstacle) ? productOf(stairFinish(room, selObstacle)!.productId) : null}
                recent={tried.map(productOf)}
                onChoose={(p) => {
                  // the strip goes first, the heavy laying a frame on (else the cards stood still until it was done)
                  setSheet(null);
                  afterFrame(() => chooseStairProduct(selObstacle, p));
                }}
                onClose={() => {
                  setSheet(null);
                  setSel(null);
                }}
              />
            ) : sheet === 'wallTile' || (leaving && onWalls(step)) ? (
              <ShopSheet
                key="wall"
                on="wall"
                startLook={room.site.wet || room.preset === 'kitchen' ? 'tile' : 'slat'}
                lead={wallFace && <WallTools bare label={T.steps[STEP.wallTile]} tools={wallTools} />}
                leaving={leaving}
                room={`${room.name} · ${T.walls.tiles}`}
                areaM2={laidWalls.filter((w) => w.part.face.roomId === room.id && w.part.face.edges.some((e) => wallEdges.includes(e))).reduce((t, w) => t + w.part.region.areaMm2 / 1e6, 0)}
                current={wallNow ? productOf(wallNow.finish.productId) : null}
                recent={[]}
                onChoose={(p) => {
                  setSheet(null);
                  afterFrame(() => chooseWallTile(p));
                }}
                onClose={() => setSheet(null)}
              />
            ) : (
              <ShopSheet
                leaving={leaving}
                room={room.name}
                areaM2={pq.rooms.find((r) => r.roomId === room.id)?.areaM2 ?? 0}
                current={fin ? product : null}
                recent={tried.map(productOf)}
                onChoose={(p) => {
                  // a tile tapped is laid and the shop goes: the whole screen is the 3D view again (meeting 2026-12-11).
                  // The strip starts going first and the laying (heavy: ~200 ms) a frame on, so the cards drop away on
                  // their own meanwhile (Tai 2026-12-12; together, they stood still until it was done)
                  setSheet(null);
                  afterFrame(() => chooseProduct(p));
                }}
                onApply={plan.rooms.length > 1 ? () => openSheet('apply') : undefined}
                onClose={() => setSheet(null)}
              />
            )
          }
        </Presence>
        {fine && sheet === 'pattern' && fin && (
          <PatternFine
            product={product}
            groutColors={catalog().supplies.groutColors}
            pattern={fin.pattern}
            dir={fin.dir}
            start={fin.start}
            joint={fin.jointMm}
            groutId={grout.id}
            sub={`${room.name} · ${product.name}`}
            onDir={(dir) => setFinish({ dir })}
            onStart={(start) => setFinish({ start })}
            onJoint={(jointMm) => setFinish({ jointMm })}
            onGrout={(groutId) => setFinish({ groutId })}
            onClose={() => setFine(false)}
          />
        )}
        {fine && sheet === 'wallPattern' && wallNow && (
          <PatternFine
            wall
            product={productOf(wallNow.finish.productId)}
            groutColors={catalog().supplies.groutColors}
            pattern={wallNow.finish.pattern}
            dir={wallNow.finish.dir}
            start={wallNow.finish.start}
            joint={wallNow.finish.jointMm}
            groutId={groutOf(wallNow.finish.groutId).id}
            sub={`${room.name} · ${productOf(wallNow.finish.productId).name}`}
            onStart={(start) => setWallFinish({ start })}
            onJoint={(jointMm) => setWallFinish({ jointMm })}
            onGrout={(groutId) => setWallFinish({ groutId })}
            onClose={() => setFine(false)}
          />
        )}
        {/* the bar, and a sheet that comes up out of it: one box (Tai 2026-12-12) */}
        <div className={`dock-card${cardSheet ? ' open' : ''}`}>
        {cardSheet === 'names' ? (
          <RoomNamePicker
            plan={plan}
            roomId={room.id}
            // the name now, in the bar too; the picker puts itself away a moment later
            onDone={(next) => commit(next)}
            onClose={() => setNaming(false)}
          />
        ) : cardSheet ? (
          <Sheet title={sheetTitle[cardSheet]} onClose={() => setSheet(null)}>
            {sheetBody(cardSheet)}
          </Sheet>
        ) : null}
        <BarSwap step={step}>
        <PlanBar
          rooms={plan.rooms.length}
          areaM2={live ? shown.rooms.reduce((t, r) => t + roomAreaMm2(r) / 1e6, 0) : pq.rooms.reduce((t, r) => t + r.areaM2, 0)}
          totalThb={pq.totals.all}
          picked={step === STEP.plan ? { name: room.name, areaM2, renamable: !isBalcony(room) } : undefined}
          note={
            onWalls(step)
              ? { title: room.name, sub: step === STEP.wallPattern ? (wallsLeft.length ? T.walls.left(wallsLeft.length) : wallNow ? productOf(wallNow.finish.productId).name : T.walls.tapPattern) : !wallFace ? T.walls.tap : wallNow ? productOf(wallNow.finish.productId).name : T.walls.painted }
              : step === STEP.extras
              ? arm ? { title: `${kindName(arm.kind)} ${T.rail.shapes[arm.rail.shape]}`, sub: arm.kind === 'stair' ? T.rail.tapStair : T.rail.tapBalcony } : pieceNote ?? (anyPiece ? { title: T.rail.placed(railPieces(plan).length), sub: T.rail.pickMore } : { title: T.rail.pick, sub: T.rail.pickSub })
              : step === STEP.tile || step === STEP.pattern
                ? // what this step needs (Tai 2026-12-11): the room being chosen for, and how many are left (all done: its
                  // size; both on one line were cut short beside the buttons)
                  { title: room.name, sub: step === STEP.tile && roomBare ? T.notTiled : barLeft ? T.left(barLeft) : `${fmt(areaM2)} ${T.units.m2}` }
                : undefined
          }
          tools={step === STEP.plan ? planRoomTools : step === STEP.tile ? noTileTools : step === STEP.wallTile && wallNow ? offWallTools : undefined}
          nextLabel={step === STEP.plan ? T.steps[stepAfter(step)] : step === STEP.extras ? (anyPiece ? T.steps[stepAfter(step)] : T.rail.skip) : step === STEP.tile ? (nextLeft ? T.nextRoom : T.steps[STEP.pattern]) : step === STEP.pattern ? (nextLeft ? T.nextPattern : T.steps[stepAfter(step)]) : step === STEP.wallTile ? (choiceSets.length ? T.walls.toPattern : wallsTiled ? T.steps[STEP.price] : T.walls.skip) : step === STEP.wallPattern ? (wallsLeft.length ? T.nextPattern : T.steps[STEP.price]) : T.next}
          // the room's patterns are up and none chosen: next would only open them again (Tai 2026-12-10)
          nextBlocked={(step === STEP.pattern && sheet === 'pattern' && roomStatus(room) === 'unset') || (step === STEP.wallPattern && sheet === 'wallPattern' && !!wallSet && !wallSet.set)}
          first={step === STEP.plan}
          last={step === last}
          canQuote={anyTiled(plan)}
          priced={step === STEP.price}
          onPrice={() => (sheet === 'price' ? putAway() || setSheet(null) : openSheet('price'))}
          onName={openNames}
          onBack={() => goStep(stepBefore(step))}
          onNext={() => {
            // rooms left on this step: the next one, its shop up (the tile step) or its patterns (the pattern step)
            // the walls: none tiled, straight to the price; their patterns, the set still left, this room's first
            if (step === STEP.wallTile && !choiceSets.length) return goStep(STEP.price);
            if (step === STEP.wallPattern && wallsLeft.length) return openWallSet(wallsLeft.find((s) => s.roomId === room.id) ?? wallsLeft[0]);
            if (!nextLeft) return goStep(stepAfter(step));
            setRoomId(nextLeft);
            setRoomCard(false);
            openSheet(step === STEP.tile ? 'tile' : 'pattern');
          }}
          onQuote={() => {
            // the pictures for the quote: the whole unit, and a detail of each floor: a 3.2 x 2.6 m sample laid
            // as chosen (tile, pattern and its way, joint, grout), from the middle, the same for every floor
            const closeUps = laid.map(({ group, product, groutHex }) => {
              const f = group.finish;
              const region = buildRegion(rect(0, 0, 3200, 2600), [], []);
              const layout = layoutRoom(region, { tile: product.tile, jointMm: f.jointMm, pattern: f.pattern, angleDeg: angleFor(f.pattern, f.dir, true), start: 'center', seed: 11 });
              return { key: group.key, region, layout, product, groutHex };
            });
            const scene = sceneRef.current;
            if (!scene) return setQuoteShot({ hero: null, views: [], floors: {}, rooms: {}, walls: {}, eyes: {} });
            // and each finish on a room's walls: the one of them with the most of it
            const faces = pq.walls.map((s) => ({ key: s.key, face: laidWalls.filter((w) => s.edges.some((e) => w.part.face.edges.includes(e)) && w.part.face.roomId === s.roomId).reduce((a, b) => (b.part.region.areaMm2 > a.part.region.areaMm2 ? b : a)).part.face }));
            // and every stair and balcony as a person standing in the room sees it
            const eyes = dPlan.rooms.flatMap((r) => [...r.obstacles.map((o) => ({ key: o.id, view: eyeOnStair(r, o.id) })), ...(isBalcony(r) ? [{ key: r.id, view: eyeOnBalcony(dPlan, r.id) }] : [])]).flatMap(({ key, view }) => (view ? [{ key, view }] : []));
            void scene.shots(closeUps, faces, eyes).then(setQuoteShot);
          }}
        />
        </BarSwap>
        </div>
      </div>

      {quoteShot !== undefined && <QuotePage pq={pq} plan={dPlan} floors={laid} shots={quoteShot} onClose={() => setQuoteShot(undefined)} />}
    </div>
  );
}
