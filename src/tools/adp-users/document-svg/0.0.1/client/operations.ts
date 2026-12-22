/* What the handles of a selection do, worked out before anything is drawn or written: a resize about the side across
   from the handle, a turn about the middle, and where the handles of a frame are. */
import { cornersOf, middleOf, onto, scaled, type Box, type Matrix, type Point } from '../format/matrix';
import { present } from '../../../../../core/platform/present';

/* a handle by the sides it is on: a corner by two, the middle of a side by one */
export const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type Handle = (typeof HANDLES)[number];

const across = (handle: Handle): number => (handle.includes('w') ? 0 : handle.includes('e') ? 1 : 0.5);
const down = (handle: Handle): number => (handle.includes('n') ? 0 : handle.includes('s') ? 1 : 0.5);
/** Where a handle is on a box. */
export const handleAt = (box: Box, handle: Handle): Point => ({
  x: box.x + across(handle) * box.width,
  y: box.y + down(handle) * box.height,
});
/** The handles that change something of a box: a line that is level is not made higher. */
export const handlesOf = (box: Box): Handle[] =>
  HANDLES.filter(handle => (box.width || across(handle) === 0.5) && (box.height || down(handle) === 0.5));

/* no smaller than this part of what it was, so that nothing is lost by a drag past its other side */
const LEAST = 0.01;
/** What resizing a box by one of its handles to a place does: about the side across from the handle, or the middle; even
    keeps its proportions. */
export function resizing(box: Box, handle: Handle, to: Point, even: boolean, fromMiddle: boolean): Matrix {
  const [h, v] = [across(handle), down(handle)];
  const about = fromMiddle
    ? middleOf(box)
    : { x: box.x + (h === 0.5 ? 0.5 : 1 - h) * box.width, y: box.y + (v === 0.5 ? 0.5 : 1 - v) * box.height };
  const at = handleAt(box, handle);
  const factor = (now: number, was: number): number => {
    const by = was ? now / was : 1;
    return Math.abs(by) < LEAST ? LEAST * (by < 0 ? -1 : 1) : by;
  };
  let kx = h === 0.5 ? 1 : factor(to.x - about.x, at.x - about.x);
  let ky = v === 0.5 ? 1 : factor(to.y - about.y, at.y - about.y);
  if (even) {
    const k = h === 0.5 ? Math.abs(ky) : v === 0.5 ? Math.abs(kx) : Math.max(Math.abs(kx), Math.abs(ky));
    kx = k * (Math.sign(kx) || 1);
    ky = k * (Math.sign(ky) || 1);
  }
  return scaled(kx, ky, about);
}
/** How far a pointer turned about a middle, in degrees; in steps of 15 where that is asked. */
export function turning(about: Point, from: Point, to: Point, steps: boolean, already = 0): number {
  const angle = (at: Point): number => (Math.atan2(at.y - about.y, at.x - about.x) * 180) / Math.PI;
  const by = angle(to) - angle(from);
  /* the steps are of how it stands then, not of how far it was turned */
  return steps ? Math.round((by + already) / 15) * 15 - already : by;
}
/** The corners of a box that a matrix takes elsewhere, as the points of a polygon. */
export const frameOf = (box: Box, m: Matrix): Point[] => cornersOf(box).map(corner => onto(m, corner));
/** Where the handle that turns is: above the middle of the top side, so far away from it. */
export function turnHandle(corners: readonly Point[], far: number): { from: Point; at: Point } {
  const [a, b, c] = [present(corners[0], 'a corner'), present(corners[1], 'a corner'), present(corners[2], 'a corner')];
  const from = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const side = { x: b.x - c.x, y: b.y - c.y };
  const length = Math.hypot(side.x, side.y);
  return {
    from,
    at: length
      ? { x: from.x + (side.x / length) * far, y: from.y + (side.y / length) * far }
      : { x: from.x, y: from.y - far },
  };
}
/** The box two places span, of equal sides where that is asked. */
export function boxTo(from: Point, to: Point, even: boolean): Box {
  let [width, height] = [to.x - from.x, to.y - from.y];
  if (even) {
    const side = Math.max(Math.abs(width), Math.abs(height));
    width = side * (Math.sign(width) || 1);
    height = side * (Math.sign(height) || 1);
  }
  return {
    x: Math.min(from.x, from.x + width),
    y: Math.min(from.y, from.y + height),
    width: Math.abs(width),
    height: Math.abs(height),
  };
}
