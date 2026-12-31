/* How a causal loop diagram is laid out: where each variable, arrow and loop mark is, as the canvas draws them and the
   visualization (knowledge-causal-loop-visualization) places them. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/platform/shapes';
import { widthOf } from '../../../../../core/platform/texts/text-width';
import type { CausalLoopDocument } from '../document';
import { nth } from '../../../../../core/platform/present';

/* how high a variable is, and the margin around the diagram */
export const BOX = { height: 30, margin: 28 } as const;
/* how much wider the link icon after the name of a linked variable makes its box: LINK_ICON_WIDTH of ide-links, which
   this file does not import, as the visualization lays the diagram out too and links nothing */
const LINKED_WIDTH = 16;

/* one arrow as it is drawn: its path, where it starts and ends, where its sign goes, and the strokes of a change that
   comes late */
export interface Drawn {
  d: string;
  start: Point;
  end: Point;
  sign: [x: number, y: number];
  late: string;
  /* how far its bend takes it: the point halfway along it */
  reach: [x: number, y: number];
  /* the side it bends to: 1 to its left, -1 to its right */
  side: 1 | -1;
}
/* a variable as it is drawn: its middle, and half its size */
interface Box extends Point {
  w: number;
  h: number;
}
/* The arrow between two boxes, each given by its middle and half its size: bent, from edge to edge. It bends around the
   loop it is part of: away from the mark of a loop that is nearest to it (around), and to its left where there is
   none. Two variables that change each other (both) are a loop by themselves: their arrows bend to their left, each
   away from the other, and further. A flipped arrow bends to the other side. */
export function arrow(from: Box, to: Box, around: readonly Point[], both: boolean, flipped = false): Drawn {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const far = (point: Point): number => Math.hypot(point.x - middle.x, point.y - middle.y);
  const mark = both ? undefined : [...around].sort((a, b) => far(a) - far(b))[0];
  const side = (mark && (mark.x - middle.x) * dy - (mark.y - middle.y) * dx > 0 ? -1 : 1) * (flipped ? -1 : 1);
  const by = side * (both ? 0.3 : 0.2);
  /* the point the arrow bends towards: off the straight line */
  const bend = { x: middle.x + dy * by, y: middle.y - dx * by };
  /* where the way from the middle of a box to a point leaves the box, with a little room */
  const leave = (box: Box, towards: Point, room: number): [number, number] => {
    const ux = towards.x - box.x;
    const uy = towards.y - box.y;
    const reach = Math.min(box.w / (Math.abs(ux) || 1e-6), box.h / (Math.abs(uy) || 1e-6));
    const length = Math.hypot(ux, uy) || 1;
    return [box.x + ux * reach + (ux / length) * room, box.y + uy * reach + (uy / length) * room];
  };
  const start = leave(from, bend, 2);
  const end = leave(to, bend, 5);
  const at = (t: number): [number, number] => [
    (1 - t) ** 2 * start[0] + 2 * (1 - t) * t * bend.x + t ** 2 * end[0],
    (1 - t) ** 2 * start[1] + 2 * (1 - t) * t * bend.y + t ** 2 * end[1],
  ];
  const along = (t: number): [number, number] => {
    const tx = 2 * (1 - t) * (bend.x - start[0]) + 2 * t * (end[0] - bend.x);
    const ty = 2 * (1 - t) * (bend.y - start[1]) + 2 * t * (end[1] - bend.y);
    const length = Math.hypot(tx, ty) || 1;
    return [tx / length, ty / length];
  };
  const near = at(0.8);
  const [nx, ny] = along(0.8);
  const half = at(0.5);
  const [mx, my] = along(0.5);
  const stroke = (shift: number): string => {
    const x = half[0] + mx * shift;
    const y = half[1] + my * shift;
    return `M${(x - my * 5).toFixed(1)} ${(y + mx * 5).toFixed(1)}L${(x + my * 5).toFixed(1)} ${(y - mx * 5).toFixed(1)}`;
  };
  return {
    d: `M${start[0].toFixed(1)} ${start[1].toFixed(1)}Q${bend.x.toFixed(1)} ${bend.y.toFixed(1)} ${end[0].toFixed(1)} ${end[1].toFixed(1)}`,
    start: { x: start[0], y: start[1] },
    end: { x: end[0], y: end[1] },
    sign: [near[0] + ny * 11 * side, near[1] - nx * 11 * side],
    late: stroke(-2.5) + stroke(2.5),
    reach: half,
    side: side < 0 ? -1 : 1,
  };
}

/* how much room the mark of a loop takes around its middle: half the name under it, and the name's height */
export const MARK = { across: 84, up: 18, down: 36 } as const;

/* A causal loop diagram as it is laid out: everything where the document places it, inside the margin. What the
   document places left of or over where it starts moves the whole of it, so that nothing is cut off; nothing else
   does, so what is dragged away from an edge stays where it was let go. linked: the ids of the variables that are linked with items of other documents, whose names the link icon follows
   (ide-links). */
export function laidOut(
  doc: DeepReadonly<CausalLoopDocument>,
  linked: ReadonlySet<string> = new Set(),
): {
  boxes: Array<{ width: number; x: number; y: number; w: number; h: number }>;
  arrows: Array<Drawn | null>;
  moved: { x: number; y: number };
  width: number;
  height: number;
} {
  const boxes = doc.variables.map(variable => {
    const width =
      widthOf(variable.name) + (variable.link ? 26 : 0) + (variable.id && linked.has(variable.id) ? LINKED_WIDTH : 0);
    return {
      width,
      x: variable.x + width / 2,
      y: variable.y + BOX.height / 2,
      w: width / 2,
      h: BOX.height / 2,
    };
  });
  const arrows = doc.links.map(link =>
    boxes[link.from] && boxes[link.to]
      ? arrow(
          nth(boxes, link.from),
          nth(boxes, link.to),
          doc.loops,
          doc.links.some(other => other.from === link.to && other.to === link.from),
          !!link.flipped,
        )
      : null,
  );
  const reaches = arrows.flatMap(drawn => (drawn ? [drawn.reach] : []));
  const left = Math.min(
    ...boxes.map(box => box.x - box.w),
    ...doc.loops.map(loop => loop.x - MARK.across),
    ...reaches.map(reach => reach[0] - 16),
  );
  const top = Math.min(
    ...boxes.map(box => box.y - box.h),
    ...doc.loops.map(loop => loop.y - MARK.up),
    ...reaches.map(reach => reach[1] - 16),
  );
  const right = Math.max(
    0,
    ...boxes.map(box => box.x + box.w),
    ...doc.loops.map(loop => loop.x + MARK.across),
    ...reaches.map(reach => reach[0] + 16),
  );
  const bottom = Math.max(
    0,
    ...boxes.map(box => box.y + box.h),
    ...doc.loops.map(loop => loop.y + MARK.down),
    ...reaches.map(reach => reach[1] + 16),
  );
  return {
    boxes,
    arrows,
    moved: { x: BOX.margin - Math.min(0, left), y: BOX.margin - Math.min(0, top) },
    width: right - Math.min(0, left) + 2 * BOX.margin,
    height: bottom - Math.min(0, top) + 2 * BOX.margin,
  };
}
