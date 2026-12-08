import { useEffect, useState, type ReactNode } from 'react';
import type { Product } from '../catalog/types';
import type { Layout } from '../engine/types';
import type { FloorGroup } from '../plan/floors';
import type { Plan } from '../plan/types';
import type { Insets } from '../render/fit';
import type { DimSpec, DoorSpec, Outline } from '../render/annotations';
import { FloorScene, type Handle, type ViewMode } from '../render/scene';

export interface FloorItem {
  group: FloorGroup;
  layout: Layout;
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
  showCuts: boolean;
  walls: boolean;
  selected: string | null;
  selectedRoom: string | null;
  handles: Handle[];
  annotations: { dims: DimSpec[]; doors: DoorSpec[]; outline: Outline | null };
  view: ViewMode;
  fitKey: number;
  insets: Insets;
  host: HTMLDivElement | null;
  overlay: (scene: FloorScene) => ReactNode;
  /** A refit was asked for and the selected room is off screen: show the plan from above instead. */
  onOffScreen: () => void;
}) {
  const [scene, setScene] = useState<FloorScene | null>(null);
  const { plan, groups, floors, showCuts, walls, selected, selectedRoom, handles, annotations, view, fitKey, insets, host } = props;

  useEffect(() => {
    if (!host) return;
    const s = new FloorScene(host);
    setScene(s);
    return () => s.dispose();
  }, [host]);
  // the plan first: the floors read its rooms for the shading along the walls
  useEffect(() => scene?.setPlan(plan, groups), [scene, plan, groups]);
  useEffect(() => scene?.setFloors(floors, showCuts), [scene, plan, floors, showCuts]);
  useEffect(() => scene?.setWalls(walls), [scene, walls]);
  useEffect(() => scene?.setSelected(selected), [scene, selected]);
  useEffect(() => scene?.setSelectedRoom(selectedRoom), [scene, selectedRoom]);
  useEffect(() => scene?.setHandles(handles), [scene, handles]);
  useEffect(() => scene?.setAnnotations(annotations.dims, annotations.doors, annotations.outline), [scene, annotations]);
  useEffect(() => scene?.setInsets(insets), [scene, insets]);
  useEffect(() => scene?.setView(view), [scene, view]);
  // after an edit (fitKey) the camera stays where the person put it while the room is on screen and
  // reads well; out of sight, or left small (an undo of a big room: Tai 2026-12-08), the plan is fitted
  // from above
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (scene && fitKey && (!scene.roomInView(selectedRoom) || scene.planLooksSmall())) props.onOffScreen();
  }, [scene, fitKey]);

  return <>{scene && props.overlay(scene)}</>;
}
