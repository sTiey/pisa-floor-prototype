import { useEffect, useState, type ReactNode } from 'react';
import type { Product } from '../catalog/types';
import type { Door, FloorRegion, Layout, Obstacle, Polygon } from '../engine/types';
import type { Insets } from '../render/fit';
import { FloorScene, type ViewMode } from '../render/scene';

/**
 * The 3D room, filling the screen. The camera refits when `view` changes (preset angle), and when
 * `fitKey` or the covered bands change (keeping the angle the person turned to).
 */
export function Viewer(props: {
  room: Polygon;
  region: FloorRegion;
  obstacles: Obstacle[];
  doors: Door[];
  layout: Layout;
  product: Product;
  groutHex: string;
  showCuts: boolean;
  walls: boolean;
  selected: string | null;
  view: ViewMode;
  fitKey: number;
  insets: Insets;
  host: HTMLDivElement | null;
  overlay: (scene: FloorScene) => ReactNode;
}) {
  const [scene, setScene] = useState<FloorScene | null>(null);
  const { room, region, obstacles, doors, layout, product, groutHex, showCuts, walls, selected, view, fitKey, insets, host } = props;

  useEffect(() => {
    if (!host) return;
    const s = new FloorScene(host);
    setScene(s);
    return () => s.dispose();
  }, [host]);
  useEffect(() => scene?.setRoom(room, region, obstacles, doors), [scene, room, region, obstacles, doors]);
  useEffect(() => scene?.setFloor(layout, product, groutHex, showCuts), [scene, layout, product, groutHex, showCuts]);
  useEffect(() => scene?.setWalls(walls), [scene, walls]);
  useEffect(() => scene?.setSelected(selected), [scene, selected]);
  useEffect(() => scene?.setInsets(insets), [scene, insets]);
  useEffect(() => scene?.setView(view), [scene, view]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => scene?.setView(), [scene, fitKey, insets]);

  return <>{scene && props.overlay(scene)}</>;
}
