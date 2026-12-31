/* How an organization structure is laid out, as an org chart is drawn: each unit at the top with what belongs to it
   under it, the units under a unit side by side and the unit centered over them, joined by lines at right angles. Where
   three or more units belong to one unit and nothing shows under any of them, they are stacked under it, a little to the
   right, so that a team of many people does not make the chart wide. A unit whose units are hidden shows how many. The
   lines beside the hierarchy (a dotted line, a membership, working together) are soft curves between the sides of their
   units that face each other. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import type { OrgDocument } from '../document';
import { treeOf, under, unitOf } from '../format/operations';
import { nth, present } from '../../../../../core/platform/present';

/* a unit is 184 by 56; units side by side are 20 apart, and a unit is 48 above the units under it */
export const BOX = { width: 184, height: 56 } as const;
const GAP_X = 20;
const GAP_Y = 48;
/* the units at the top are further apart than units side by side under one */
const GAP_TOPS = 48;
/* stacked units: from how many, how far to the right of their unit, and how far apart */
const STACK = 3;
const INDENT = 24;
const STACK_GAP = 10;
const MARGIN = 32;

/* a unit as it is drawn: its top left corner, and how many units under it are hidden */
export interface Placed {
  at: number;
  x: number;
  y: number;
  hidden: number;
  /* how many units belong to it, shown or hidden */
  kids: number;
}
/* a line of the hierarchy, from a unit to one under it */
export interface Joint {
  d: string;
  child: number;
}
/* a line beside the hierarchy, as it is drawn: its curve, the middle of it where its label goes, and its ends */
export interface Curve {
  d: string;
  middle: Point;
  start: Point;
  end: Point;
}
export interface Laid {
  boxes: Placed[];
  /* the box of each unit that shows, by its place */
  byUnit: Map<number, Placed>;
  joints: Joint[];
  curves: Array<Curve | null>;
  width: number;
  height: number;
}

/* where a line from the middle of a box towards a point leaves the box */
function edgeOf(box: Placed, toward: Point): Point {
  const centre = { x: box.x + BOX.width / 2, y: box.y + BOX.height / 2 };
  const [dx, dy] = [toward.x - centre.x, toward.y - centre.y];
  if (!dx && !dy) {
    return centre;
  }
  const scale = Math.min(dx ? BOX.width / 2 / Math.abs(dx) : Infinity, dy ? BOX.height / 2 / Math.abs(dy) : Infinity);
  return { x: centre.x + dx * scale, y: centre.y + dy * scale };
}
/* A soft curve between two units, bent a little to one side so that it does not lie on the lines of the hierarchy. */
export function lineCurve(from: Placed, to: Placed): Curve {
  const [a, b] = [
    { x: from.x + BOX.width / 2, y: from.y + BOX.height / 2 },
    { x: to.x + BOX.width / 2, y: to.y + BOX.height / 2 },
  ];
  const start = edgeOf(from, b);
  const end = edgeOf(to, a);
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const far = Math.hypot(dx, dy) || 1;
  const bend = Math.min(60, far / 4);
  const control = { x: (start.x + end.x) / 2 - (dy / far) * bend, y: (start.y + end.y) / 2 + (dx / far) * bend };
  return {
    d: `M${start.x.toFixed(1)} ${start.y.toFixed(1)}Q${control.x.toFixed(1)} ${control.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
    middle: { x: (start.x + 2 * control.x + end.x) / 4, y: (start.y + 2 * control.y + end.y) / 4 },
    start,
    end,
  };
}
/* a curve from a unit to a point, as a line is while it is drawn */
export function toPoint(from: Placed, point: Point): string {
  const start = edgeOf(from, point);
  return `M${start.x.toFixed(1)} ${start.y.toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
}

/* every unit that shows and every line of a chart as it is drawn, and how large its plane is */
export function laidOut(doc: DeepReadonly<OrgDocument>): Laid {
  const tree = treeOf(doc);
  const shown = (at: number): number[] => (nth(doc.units, at).folded ? [] : nth(tree.children, at));
  const stacked = (at: number): boolean => {
    const kids = shown(at);
    return kids.length >= STACK && kids.every(kid => !shown(kid).length);
  };
  /* how wide and high each unit is with what shows under it */
  const sizes = new Map<number, { width: number; height: number }>();
  const measure = (at: number): { width: number; height: number } => {
    const kids = shown(at);
    let size: { width: number; height: number };
    if (!kids.length) {
      size = { width: BOX.width, height: BOX.height };
    } else if (stacked(at)) {
      size = { width: INDENT + BOX.width, height: BOX.height + kids.length * (BOX.height + STACK_GAP) };
    } else {
      const measured = kids.map(measure);
      const across = measured.reduce((sum, one) => sum + one.width, 0) + GAP_X * (kids.length - 1);
      size = {
        width: Math.max(BOX.width, across),
        height: BOX.height + GAP_Y + Math.max(...measured.map(one => one.height)),
      };
    }
    sizes.set(at, size);
    return size;
  };
  const boxes: Placed[] = [];
  const byUnit = new Map<number, Placed>();
  const joints: Joint[] = [];
  const put = (at: number, x: number, y: number): Placed => {
    const placed = {
      at,
      x,
      y,
      hidden: nth(doc.units, at).folded ? under(doc, at, tree).length : 0,
      kids: nth(tree.children, at).length,
    };
    boxes.push(placed);
    byUnit.set(at, placed);
    return placed;
  };
  /* places a unit and what shows under it in the room that starts at left and top, as wide as it measured */
  const place = (at: number, left: number, top: number): Placed => {
    const kids = shown(at);
    const width = present(sizes.get(at), 'sizes.get(at)').width;
    if (!kids.length) {
      return put(at, left + (width - BOX.width) / 2, top);
    }
    if (stacked(at)) {
      const own = put(at, left, top);
      const across = left + INDENT / 2;
      kids.forEach((kid, i) => {
        const y = top + BOX.height + STACK_GAP + i * (BOX.height + STACK_GAP);
        put(kid, left + INDENT, y);
        joints.push({ d: `M${across} ${top + BOX.height}V${y + BOX.height / 2}H${left + INDENT}`, child: kid });
      });
      return own;
    }
    const across =
      kids.reduce((sum, kid) => sum + present(sizes.get(kid), 'sizes.get(kid)').width, 0) + GAP_X * (kids.length - 1);
    let x = left + (width - across) / 2;
    const placed = kids.map(kid => {
      const one = place(kid, x, top + BOX.height + GAP_Y);
      x += present(sizes.get(kid), 'sizes.get(kid)').width + GAP_X;
      return one;
    });
    const centers = placed.map(one => one.x + BOX.width / 2);
    const middle = (nth(centers, 0) + nth(centers, centers.length - 1)) / 2;
    const own = put(at, middle - BOX.width / 2, top);
    const bar = top + BOX.height + GAP_Y / 2;
    for (const one of placed) {
      joints.push({
        d: `M${middle} ${top + BOX.height}V${bar}H${one.x + BOX.width / 2}V${one.y}`,
        child: one.at,
      });
    }
    return own;
  };
  let left = MARGIN;
  let height = 0;
  for (const top of tree.tops) {
    const size = measure(top);
    place(top, left, MARGIN);
    left += size.width + GAP_TOPS;
    height = Math.max(height, size.height);
  }
  const curves = doc.lines.map(line => {
    const [from, to] = [byUnit.get(unitOf(doc, line.from)), byUnit.get(unitOf(doc, line.to))];
    return from && to && from !== to ? lineCurve(from, to) : null;
  });
  return {
    boxes,
    byUnit,
    joints,
    curves,
    width: Math.max(BOX.width + MARGIN * 2, left - GAP_TOPS + MARGIN),
    height: Math.max(BOX.height, height) + MARGIN * 2,
  };
}
