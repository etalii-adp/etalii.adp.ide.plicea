/* How a dependency graph is laid out: where each node is, the curve of each dependency, and how large the plane is, as
   ADP's dependency graph draws them (etalii.adp definitions/diagrams/dependency-graph.md, sections 4 and 7). A node is
   placed by its top left corner, at (x, row × 60); the plane is moved by as far as the nodes reach left and up, so
   that a node at a negative place shows too. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { DependencyDocument } from '../document';
import { BOX, nodeOf, ROW } from '../format/operations';
import { nth } from '../../../../../core/platform/present';

/* the margin around the graph */
const MARGIN = 32;

/* a node as it is drawn: its top left corner on the plane */
export interface Placed {
  x: number;
  y: number;
}
/* one dependency as it is drawn: its curve, the middle of it where its label goes, and its two ends */
export interface Curve {
  d: string;
  middle: Point;
  start: Point;
  end: Point;
}

/* the point halfway along a cubic curve */
const halfway = (a: Point, b: Point, c: Point, d: Point): Point => ({
  x: (a.x + 3 * b.x + 3 * c.x + d.x) / 8,
  y: (a.y + 3 * b.y + 3 * c.y + d.y) / 8,
});
const cubic = (a: Point, b: Point, c: Point, d: Point): Curve => ({
  d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)}C${b.x.toFixed(1)} ${b.y.toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${d.x.toFixed(1)} ${d.y.toFixed(1)}`,
  middle: halfway(a, b, c, d),
  start: a,
  end: d,
});

/* A plain curve that leaves a point to the right and comes into another from the left, as one is while it is drawn. */
export function across(from: Point, to: Point): Curve {
  const reach = Math.max(30, Math.abs(to.x - from.x) / 2);
  return cubic(from, { x: from.x + reach, y: from.y }, { x: to.x - reach, y: to.y }, to);
}

/* The curve of a dependency of one node (from) on another (to), each by its top left corner: out of the dependent's
   right side and into the dependency's left side, where the arrowhead is. Where the dependency is right of the
   dependent, it goes straight across between the two sides that face each other; where it is behind it, or they
   overlap, it loops forward out of the dependent and back into the dependency. */
export function dependencyCurve(from: Placed, to: Placed): Curve {
  const start = { x: from.x + BOX.width, y: from.y + BOX.height / 2 };
  /* the arrowhead ends on the edge, the line a little before it */
  const end = { x: to.x - 2, y: to.y + BOX.height / 2 };
  if (end.x > start.x) {
    return across(start, end);
  }
  const loop = Math.max(60, Math.min(160, (start.x - end.x) / 2 + 40));
  return cubic(start, { x: start.x + loop, y: start.y }, { x: end.x - loop, y: end.y }, end);
}

/* every node and dependency of a graph as it is drawn, and how large and how far moved its plane is */
export function laidOut(doc: DeepReadonly<DependencyDocument>): {
  boxes: Placed[];
  curves: Array<Curve | null>;
  moved: Point;
  width: number;
  height: number;
} {
  const raw = doc.elements.map(node => ({ x: node.x, y: node.row * ROW }));
  const left = Math.min(0, ...raw.map(box => box.x));
  const top = Math.min(0, ...raw.map(box => box.y));
  const right = Math.max(BOX.width, ...raw.map(box => box.x + BOX.width));
  const bottom = Math.max(BOX.height, ...raw.map(box => box.y + BOX.height));
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = raw.map(box => ({ x: box.x + moved.x, y: box.y + moved.y }));
  const curves = doc.relations.map(relation => {
    const [from, to] = [nodeOf(doc, relation.from), nodeOf(doc, relation.to)];
    return from >= 0 && to >= 0 && from !== to ? dependencyCurve(nth(boxes, from), nth(boxes, to)) : null;
  });
  /* a loop forward reaches out a little beyond the nodes; there is room for it in the margin, and more to the right */
  return { boxes, curves, moved, width: right - left + MARGIN * 2 + 40, height: bottom - top + MARGIN * 2 };
}
