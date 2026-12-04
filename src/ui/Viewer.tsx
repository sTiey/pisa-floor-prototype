import { useEffect, useRef } from 'react';
import type { Product } from '../catalog/types';
import type { Layout, Polygon } from '../engine/types';
import { FloorScene, type ViewMode } from '../render/scene';

export function Viewer(props: { room: Polygon; layout: Layout; product: Product; groutHex: string; showCuts: boolean; view: ViewMode }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<FloorScene | null>(null);
  const { room, layout, product, groutHex, showCuts, view } = props;

  useEffect(() => {
    const s = new FloorScene(host.current!);
    scene.current = s;
    return () => s.dispose();
  }, []);
  useEffect(() => {
    scene.current?.setRoom(room);
    scene.current?.setView(view);
    // the camera refits only when the room changes or the user picks a view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);
  useEffect(() => scene.current?.setFloor(layout, product, groutHex, showCuts), [layout, product, groutHex, showCuts]);
  useEffect(() => scene.current?.setView(view), [view]);

  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}
