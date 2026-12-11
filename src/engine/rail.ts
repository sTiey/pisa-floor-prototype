/*
 * Where the Pisa rail's posts stand (stair.ts, plan/balcony.ts). What goes between them, and the parts, come
 * from Tai's locked rail calculators (render/pisaRailBuild.ts). Millimetres, heights from the floor this plan is drawn on.
 */

/** A post's centre this far in from the edge of what it stands on (its 130 mm base plate stays on it). */
export const RAIL_INSET_MM = 70;

/** A post: where it stands, the floor under it and the heights of the handrail and bottom rail there (centres). */
export interface RailNode {
  x: number;
  y: number;
  foot: number;
  top: number;
  bottom: number;
}
