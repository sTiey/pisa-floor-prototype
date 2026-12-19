import { useEffect, useState, type ReactNode } from 'react';
import type { Product } from '../catalog/types';
import type { Layout } from '../engine/types';
import type { FloorGroup } from '../plan/floors';
import type { StairFloor } from '../plan/stairs';
import type { Plan } from '../plan/types';
import type { Insets } from '../render/fit';
import type { DimSpec, DoorSpec, Outline, Spots } from '../render/annotations';
import { FloorScene, type Handle, type TrimItem, type ViewMode, type WallItem } from '../render/scene';

export interface FloorItem {
  group: FloorGroup;
  layout: Layout;
  product: Product;
  groutHex: string;
}

const NO_WALLS: WallItem[] = [];
const NO_TRIMS: TrimItem[] = [];

/** A tiled stair: its steps laid (the quote's own layouts), its tile. */
export interface StairItem {
  floor: StairFloor;
  layouts: Layout[];
  product: Product;
  groutHex: string;
}

/**
 * The 3D plan, filling the screen. The camera refits when `view` changes (preset angle), and when
 * the room being edited goes off screen after an edit (then from above); otherwise it stays put.
 */
export function Viewer(props: {
  plan: Plan;
  groups: FloorGroup[];
  floors: FloorItem[];
  stairs?: StairItem[];
  /** The tiled walls, each laid. */
  wallTiles?: WallItem[];
  /** And their mouldings. */
  wallTrims?: TrimItem[];
  /** The wall steps: the room in focus is fitted with its walls. */
  tall?: boolean;
  /** The walls picked on the wall steps; `face`: one, the camera turned to it. */
  wallPick?: { roomId: string; edges: number[]; face: boolean; frame: boolean; spanM?: number } | null;
  showCuts: boolean;
  walls: boolean;
  selected: string | null;
  selectedRoom: string | null;
  handles: Handle[];
  annotations: { dims: DimSpec[]; doors: DoorSpec[]; outline: Outline | null; spots?: Spots | null };
  view: ViewMode;
  /** The room the view is fitted to in place of the whole plan (the tile step), or null. */
  focusRoom?: string | null;
  /** Metres of the focused room's floor to fill the view (0: all of it). */
  focusSpan?: number;
  /** The view stays put while the sheet under it grows or shrinks by a line or two (the pattern step). */
  steady?: boolean;
  /** Bumped for a new plan: the whole of it is fitted in the view it is in. */
  fitKey: number;
  /** the plan step, no finger dragging: the room picked kept in the middle, refitted when a room changes shape or another is picked */
  planFit?: boolean;
  insets: Insets;
  host: HTMLDivElement | null;
  overlay: (scene: FloorScene) => ReactNode;
}) {
  const [scene, setScene] = useState<FloorScene | null>(null);
  const { plan, groups, floors, showCuts, walls, selected, selectedRoom, handles, annotations, view, fitKey, focusRoom = null, focusSpan = 0, steady = false, planFit = false, insets, host } = props;

  useEffect(() => {
    if (!host) return;
    const s = new FloorScene(host);
    setScene(s);
    return () => s.dispose();
  }, [host]);
  // the plan first: the floors read its rooms for the shading along the walls
  useEffect(() => scene?.setPlan(plan, groups), [scene, plan, groups]);
  const stairs = props.stairs;
  useEffect(() => scene?.setFloors(floors, showCuts, stairs), [scene, plan, floors, showCuts, stairs]);
  useEffect(() => scene?.setWalls(walls), [scene, walls]);
  useEffect(() => scene?.setTall(!!props.tall), [scene, props.tall]);
  const { wallTiles = NO_WALLS, wallTrims = NO_TRIMS, wallPick = null } = props;
  useEffect(() => scene?.setWallTiles(wallTiles, showCuts, wallTrims), [scene, plan, wallTiles, wallTrims, showCuts]);
  useEffect(() => scene?.setWallPick(wallPick), [scene, plan, wallPick]);
  useEffect(() => scene?.setSelected(selected), [scene, selected]);
  useEffect(() => scene?.setSelectedRoom(selectedRoom), [scene, selectedRoom]);
  useEffect(() => scene?.setHandles(handles), [scene, handles]);
  useEffect(() => scene?.setAnnotations(annotations.dims, annotations.doors, annotations.outline, annotations.spots ?? null), [scene, annotations]);
  useEffect(() => scene?.setInsets(insets), [scene, insets]);
  useEffect(() => scene?.setFocus(focusRoom, focusSpan), [scene, focusRoom, focusSpan]);
  useEffect(() => scene?.setSteady(steady), [scene, steady]);
  useEffect(() => scene?.setPlanFit(planFit), [scene, planFit]);
  useEffect(() => scene?.setView(view), [scene, view]);
  // a new plan (fitKey) is fitted whole; on the plan step the room picked is refitted after edits (setPlanFit, meeting 2026-12-11)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (scene && fitKey) scene.setView(view);
  }, [scene, fitKey]);

  return <>{scene && props.overlay(scene)}</>;
}
