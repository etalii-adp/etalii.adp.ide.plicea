/* How a cascading dependency graph is laid out: where each element's box is, the line of each dependency, and how large
   the plane is. A box is placed by its top left corner; the plane is moved by as far as the boxes reach left and up,
   so that a box at a negative place shows too. A dependency runs from the edge of its input's box to the edge of the
   box that depends on it, where its arrowhead is; where two elements depend on each other, both lines bend a little,
   each to its own side, so that they do not lie on each other. A dependency whose route is a curve, angled or rounded
   is routed by the shapes library, as a line of Scribbles is: it leaves the middle of the side of its input's
   box that faces the other box and comes to the middle of the facing side of the other, each end moved a little along
   its side where the two depend on each other. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { CascadingDocument, CascadingRoute } from '../document';
import { routed, type RouteEnd, type Vector } from '../../../../libraries/library-shapes/0.0.1/public';
import { BOX, elementAt } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the margin around the graph */
const MARGIN = 40;
/* how far a line bends where its two elements depend on each other */
const BEND = 18;

export interface Placed {
  x: number;
  y: number;
}
/* one dependency as it is drawn: its path, the middle of it, its two ends, and the box it lies in */
export interface Line {
  d: string;
  middle: Point;
  start: Point;
  end: Point;
  bounds: { x: number; y: number; width: number; height: number };
}
/* the box a line of places lies in */
function boundsOf(...points: Point[]): Line['bounds'] {
  const [xs, ys] = [points.map(one => one.x), points.map(one => one.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const middleOfBox = (box: Placed): Point => ({ x: box.x + BOX.width / 2, y: box.y + BOX.height / 2 });
/* where a line from the middle of a box towards a point leaves the box */
function edgeOf(box: Placed, towards: Point, gap: number): Point {
  const middle = middleOfBox(box);
  const [dx, dy] = [towards.x - middle.x, towards.y - middle.y];
  if (!dx && !dy) {
    return middle;
  }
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
  return {
    d: `M${fixed(start)}Q${fixed(control)} ${fixed(end)}`,
    middle,
    start,
    end,
    bounds: boundsOf(start, end, middle),
  };
}

/* The end of a routed line on a box: the middle of the side that faces a point, with the way out of that side, moved
   along the side by shift (to the left of the way out). Which side faces it is told by the box's own proportions. */
function sideOf(box: Placed, towards: Point, shift: number, gap: number): RouteEnd {
  const middle = middleOfBox(box);
  const [dx, dy] = [(towards.x - middle.x) / BOX.width, (towards.y - middle.y) / BOX.height];
  const leaves: Vector = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
  return {
    x: middle.x + leaves[0] * (BOX.width / 2 + gap) + leaves[1] * shift,
    y: middle.y + leaves[1] * (BOX.height / 2 + gap) - leaves[0] * shift,
    leaves,
  };
}
/* The line of a dependency along a route: straight as above, or as the shapes library routes it. */
export function routedLine(from: Placed, to: Placed, bend: number, route: CascadingRoute = 'straight'): Line {
  if (route === 'straight') {
    return dependencyLine(from, to, bend);
  }
  const start = sideOf(from, middleOfBox(to), bend, 0);
  const end = sideOf(to, middleOfBox(from), -bend, 2);
  const line = routed(route, start, end);
  const points: Point[] = [];
  for (let i = 0; i + 1 < line.points.length; i += 2) {
    points.push({ x: nth(line.points, i), y: nth(line.points, i + 1) });
  }
  return {
    d: line.d,
    middle: { x: line.middle[0], y: line.middle[1] },
    start: { x: start.x, y: start.y },
    end: { x: end.x, y: end.y },
    bounds: boundsOf(...points),
  };
}
/* a straight line from a point to another, as one is while it is drawn */
export const across = (from: Point, to: Point): Line => ({
  d: `M${fixed(from)}L${fixed(to)}`,
  middle: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  start: from,
  end: to,
  bounds: boundsOf(from, to),
});

/* every element and dependency of a graph as it is drawn, and how large and how far moved its plane is */
export function laidOut(doc: DeepReadonly<CascadingDocument>): {
  boxes: Placed[];
  lines: Array<Line | null>;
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
    if (from < 0 || to < 0 || from === to) {
      return null;
    }
    return routedLine(nth(boxes, from), nth(boxes, to), pairs.has(`${one.to}\u0000${one.from}`) ? BEND : 0, one.route);
  });
  return { boxes, lines, moved, width: right - left + MARGIN * 2, height: bottom - top + MARGIN * 2 };
}
