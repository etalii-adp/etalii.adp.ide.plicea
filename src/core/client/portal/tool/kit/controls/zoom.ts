/* How a plane without an edge is zoomed and moved: the canvas of a level, and the surface of a tool that is one. A
   view says how far the plane is zoomed (k) and where its origin is on the room it shows in (x, y), in pixels of the
   page. The wheel zooms around the pointer, at the same pace everywhere. */
import type { PlaneView } from '../../../../../platform/shapes';
import { clamp } from '../../../dom';

export type { PlaneView };

/* how far a plane zooms out and in, where who zooms does not say */
export const PLANE = { least: 0.25, most: 2 } as const;
/* how far one press of a zoom button zooms */
export const ZOOM_STEP = 1.2;
/* the factor one turn of the wheel zooms by */
export const wheelFactor = (event: WheelEvent): number => Math.exp(-event.deltaY * 0.0015);

/* a view zoomed by a factor around a point of its room, which stays where it is; no further than its limits */
export function zoomedAround(
  view: PlaneView,
  factor: number,
  x: number,
  y: number,
  limits: { least: number; most: number } = PLANE,
): PlaneView {
  const k = clamp(view.k * factor, limits.least, limits.most);
  return { k, x: x - ((x - view.x) * k) / view.k, y: y - ((y - view.y) * k) / view.k };
}
/* where a point of the room is on the plane, in the units of the plane */
export const onPlaneOf = (view: PlaneView, x: number, y: number): { x: number; y: number } => ({
  x: (x - view.x) / view.k,
  y: (y - view.y) / view.k,
});
