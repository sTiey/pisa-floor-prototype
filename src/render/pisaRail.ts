import * as THREE from 'three';
import type { PlacedBalcony, PlacedStair } from '../rail/design';

/** A run of the app's rail posts (plan mm; foot = the floor under the post): a balcony's, its inside on the right of the run, or a stair's inner rail (mirror: a stair turning left). */
export type RailRun =
  | { kind: 'balcony'; nodes: { x: number; y: number; foot: number }[]; closed: boolean }
  | { kind: 'stair'; nodes: { x: number; y: number; foot: number }[]; mirror: boolean }
  /** As designed (rail/design.ts): a stair, its box's corner at `at`; a balcony, the calculators' origin and the way out of the house. */
  | { kind: 'placed-stair'; rail: PlacedStair; at: { x: number; y: number } }
  | { kind: 'placed-balcony'; rail: PlacedBalcony; origin: { x: number; y: number }; out: { x: number; y: number } };

/** Rails still loading: a picture waits for them (scene.ts shots). */
const loading = new Set<Promise<unknown>>();
export const railsLoaded = async (): Promise<void> => {
  while (loading.size) await Promise.all(loading);
};

/**
 * The real Pisa rail for a run (pisaRailBuild.ts): an empty group now, filled once the calculators and the
 * parts have loaded; `ready` is called then, to draw again.
 */
export function pisaRail(run: RailRun, ready: () => void): THREE.Group {
  const g = new THREE.Group();
  const job: Promise<void> = import('./pisaRailBuild')
    .then(({ buildRail }) => buildRail(run))
    .then((rail) => {
      g.add(rail);
      ready();
    })
    .catch((e) => console.error('rail', e))
    .finally(() => loading.delete(job));
  loading.add(job);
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
