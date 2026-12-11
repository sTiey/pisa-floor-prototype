import * as THREE from 'three';

/** A run of the app's rail posts (plan mm; foot = the floor under the post): a balcony's, its inside on the right of the run, or a stair's inner rail (mirror: a stair turning left). */
export type RailRun =
  | { kind: 'balcony'; nodes: { x: number; y: number; foot: number }[]; closed: boolean }
  | { kind: 'stair'; nodes: { x: number; y: number; foot: number }[]; mirror: boolean };

/**
 * The real Pisa rail for a run (pisaRailBuild.ts): an empty group now, filled once the calculators and the
 * parts have loaded; `ready` is called then, to draw again.
 */
export function pisaRail(run: RailRun, ready: () => void): THREE.Group {
  const g = new THREE.Group();
  import('./pisaRailBuild')
    .then(({ buildRail }) => buildRail(run))
    .then((rail) => {
      g.add(rail);
      ready();
    })
    .catch((e) => console.error('rail', e));
  return g;
}

/** A Pisa product (pisaRailBuild.ts pisaProduct): an empty group now, filled once its file has loaded. */
export function pisaProductModel(name: 'door' | 'win1', ready: () => void): THREE.Group {
  const g = new THREE.Group();
  import('./pisaRailBuild')
    .then(({ pisaProduct }) => pisaProduct(name))
    .then((m) => {
      g.add(m);
      ready();
    })
    .catch((e) => console.error('pisa product', e));
  return g;
}
