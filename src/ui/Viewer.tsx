import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Product } from '../catalog/types';
import type { Door, FloorRegion, Layout, Obstacle, Polygon } from '../engine/types';
import { FloorScene, type ViewMode } from '../render/scene';

/**
 * The 3D room. The camera refits only when `fitKey` or `view` changes, not on every room edit,
 * so labels stay under the finger while the user is changing a size.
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
  view: ViewMode;
  fitKey: number;
  overlay: (scene: FloorScene) => ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<FloorScene | null>(null);
  const { room, region, obstacles, doors, layout, product, groutHex, showCuts, view, fitKey } = props;

  useEffect(() => {
    const s = new FloorScene(host.current!);
    setScene(s);
    return () => s.dispose();
  }, []);
  useEffect(() => scene?.setRoom(room, region, obstacles, doors), [scene, room, region, obstacles, doors]);
  useEffect(() => scene?.setFloor(layout, product, groutHex, showCuts), [scene, layout, product, groutHex, showCuts]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => scene?.setView(view), [scene, view, fitKey]);

  return (
    <>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {scene && props.overlay(scene)}
    </>
  );
}
