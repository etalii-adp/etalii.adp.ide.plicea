/* How a cascading dependency graph is laid out: where each element's box is, the line of each dependency, and how large
   the plane is. A box is placed by its top left corner; the plane is moved by as far as the boxes reach left and up,
   so that a box at a negative place shows too. A dependency runs from the edge of its input's box to the edge of the
   box that depends on it, where its arrowhead is; where two elements depend on each other, both lines bend a little,
   each to its own side, so that they do not lie on each other. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../core/client/common/tool/kit';
import type { CascadingDocument } from '../document';
import { BOX, elementAt } from './operations';

/* the margin around the graph */
const MARGIN = 40;
/* how far a line bends where its two elements depend on each other */
const BEND = 18;

export interface Placed {
  x: number;
  y: number;
}
/* one dependency as it is drawn: its path, the middle of it, and its two ends */
export interface Line {
  d: string;
  middle: Point;
  start: Point;
  end: Point;
}

const middleOfBox = (box: Placed): Point => ({ x: box.x + BOX.width / 2, y: box.y + BOX.height / 2 });
/* where a line from the middle of a box towards a point leaves the box */
function edgeOf(box: Placed, towards: Point, gap: number): Point {
  const middle = middleOfBox(box);
  const [dx, dy] = [towards.x - middle.x, towards.y - middle.y];
  if (!dx && !dy) return middle;
  const scale = Math.min(
    dx ? (BOX.width / 2 + gap) / Math.abs(dx) : Infinity,
    dy ? (BOX.height / 2 + gap) / Math.abs(dy) : Infinity,
  );
  return { x: middle.x + dx * scale, y: middle.y + dy * scale };
}
const fixed = (point: Point): string => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;

/* The line of a dependency from one box (the input) to another (the element that depends on it), bent to its left by
   bend. */
export function dependencyLine(from: Placed, to: Placed, bend: number): Line {
  const [a, b] = [middleOfBox(from), middleOfBox(to)];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  /* the point the line is bent towards: beside the middle between the two boxes */
  const control = {
    x: (a.x + b.x) / 2 + ((b.y - a.y) / length) * bend,
    y: (a.y + b.y) / 2 - ((b.x - a.x) / length) * bend,
  };
  const start = edgeOf(from, control, 0);
  /* the arrowhead ends on the edge, the line a little before it */
  const end = edgeOf(to, control, 2);
  const middle = { x: (start.x + 2 * control.x + end.x) / 4, y: (start.y + 2 * control.y + end.y) / 4 };
  return { d: `M${fixed(start)}Q${fixed(control)} ${fixed(end)}`, middle, start, end };
}
/* a straight line from a point to another, as one is while it is drawn */
export const across = (from: Point, to: Point): Line => ({
  d: `M${fixed(from)}L${fixed(to)}`,
  middle: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  start: from,
  end: to,
});

/* every element and dependency of a graph as it is drawn, and how large and how far moved its plane is */
export function laidOut(doc: DeepReadonly<CascadingDocument>): {
  boxes: Placed[];
  lines: (Line | null)[];
  moved: Point;
  width: number;
  height: number;
} {
  const left = Math.min(0, ...doc.elements.map(one => one.x));
  const top = Math.min(0, ...doc.elements.map(one => one.y));
  const right = Math.max(BOX.width, ...doc.elements.map(one => one.x + BOX.width));
  const bottom = Math.max(BOX.height, ...doc.elements.map(one => one.y + BOX.height));
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = doc.elements.map(one => ({ x: one.x + moved.x, y: one.y + moved.y }));
  const pairs = new Set(doc.dependencies.map(one => `${one.from}\u0000${one.to}`));
  const lines = doc.dependencies.map(one => {
    const [from, to] = [elementAt(doc, one.from), elementAt(doc, one.to)];
    if (from < 0 || to < 0 || from === to) return null;
    return dependencyLine(boxes[from], boxes[to], pairs.has(`${one.to}\u0000${one.from}`) ? BEND : 0);
  });
  return { boxes, lines, moved, width: right - left + MARGIN * 2, height: bottom - top + MARGIN * 2 };
}
