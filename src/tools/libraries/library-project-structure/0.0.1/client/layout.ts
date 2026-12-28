/* How the canvas of a project's structure is drawn: where each element is on the plane, the curve of each arrow, and how
   large the plane is. The plane is moved by as far as the elements reach left and up, so that one at a negative place
   shows too. An arrow is the curve every canvas of Plicea draws (portal/ide/canvases/canvas.ts): between the sides that face
   each other, or, where an end is at an anchor, out of or into that anchor the way it leaves. Nothing here draws. */
import type { DeepReadonly, Point } from '../../../../../core/client/portal/tool/kit';
import { BOX_ANCHORS, type Side } from '../../../../adp-users/knowledge-scribbles/0.0.1/public';
import type { StructureDocument, StructureElement } from '../document';
import type { FigureAnchor } from '../definition';
import { drawnAs, elementOf } from '../operations';
import { nth } from '../../../../../core/platform/present';

/* the margin around what is on the canvas */
const MARGIN = 48;

export interface Box extends Point {
  width: number;
  height: number;
}
/* an end of an arrow as it is drawn: where, and the side it leaves or comes in at */
export interface Attached extends Point {
  readonly leaves: Side;
}
export interface Curve {
  readonly d: string;
  readonly middle: Point;
  readonly start: Point;
  readonly end: Point;
}

export const anchorsOf = (one: DeepReadonly<StructureElement>): ReadonlyArray<DeepReadonly<FigureAnchor>> =>
  one.is === 'note' ? BOX_ANCHORS : drawnAs(one).anchors;
/* where an anchor of an element is on the plane, with its box there */
const at = (anchor: DeepReadonly<FigureAnchor>, box: Box): Attached => ({
  x: box.x + anchor.x * box.width,
  y: box.y + anchor.y * box.height,
  leaves: anchor.leaves,
});
/* two boxes closer across than this are joined at the top and the bottom, as on every canvas */
const ACROSS = 140;
/* the side of a box that faces another */
const facing = (box: Box, other: Box): Side =>
  Math.abs(box.x + box.width / 2 - other.x - other.width / 2) < ACROSS
    ? other.y > box.y
      ? 'bottom'
      : 'top'
    : other.x > box.x
      ? 'right'
      : 'left';
/* the end of an arrow at an element: at the anchor that is named, or at the side that faces the other end */
export function endAt(one: DeepReadonly<StructureElement>, box: Box, named: string | undefined, other: Box): Attached {
  const anchors = anchorsOf(one);
  const side = facing(box, other);
  const anchor =
    anchors.find(each => each.id === named) ?? anchors.find(each => each.id === side) ?? nth(BOX_ANCHORS, 0);
  return at(anchor, box);
}

const AWAY: Readonly<Record<Side, Point>> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const round = (value: number): number => Math.round(value * 10) / 10;
/* The curve between two ends: out of the first the way it leaves, and into the second from the way that one leaves, with
   its arrowhead just outside it. */
export function curveOf(start: Attached, to: Attached): Curve {
  const end = { x: to.x + AWAY[to.leaves].x * 3, y: to.y + AWAY[to.leaves].y * 3 };
  const reach = (side: Side): number => Math.max(30, Math.abs(AWAY[side].x ? end.x - start.x : end.y - start.y) / 2);
  const out = {
    x: start.x + AWAY[start.leaves].x * reach(start.leaves),
    y: start.y + AWAY[start.leaves].y * reach(start.leaves),
  };
  const into = { x: end.x + AWAY[to.leaves].x * reach(to.leaves), y: end.y + AWAY[to.leaves].y * reach(to.leaves) };
  return {
    d: `M${round(start.x)} ${round(start.y)}C${round(out.x)} ${round(out.y)} ${round(into.x)} ${round(into.y)} ${round(end.x)} ${round(end.y)}`,
    middle: { x: (start.x + 3 * out.x + 3 * into.x + end.x) / 8, y: (start.y + 3 * out.y + 3 * into.y + end.y) / 8 },
    start,
    end,
  };
}
/* the curve from an end of an arrow to where the pointer has the other one, coming in from the side it is on */
export function curveTo(from: Attached, pointer: Point, turned: boolean): string {
  const across = Math.abs(pointer.x - from.x) >= Math.abs(pointer.y - from.y);
  const leaves: Side = across ? (pointer.x > from.x ? 'left' : 'right') : pointer.y > from.y ? 'top' : 'bottom';
  const free = { ...pointer, leaves };
  return (turned ? curveOf(free, from) : curveOf(from, free)).d;
}

/* everything on the canvas as it is drawn, and how large and how far moved its plane is */
export function laidOut(doc: DeepReadonly<StructureDocument>): {
  boxes: ReadonlyMap<string, Box>;
  curves: ReadonlyMap<string, Curve>;
  moved: Point;
  width: number;
  height: number;
} {
  const all = doc.elements;
  const left = Math.min(0, ...all.map(one => one.x));
  const top = Math.min(0, ...all.map(one => one.y));
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = new Map(
    all.map(one => [one.id, { x: one.x + moved.x, y: one.y + moved.y, width: one.width, height: one.height }]),
  );
  const curves = new Map<string, Curve>();
  for (const arrow of doc.relations) {
    const [from, to] = [elementOf(doc, arrow.from), elementOf(doc, arrow.to)];
    const [one, other] = [boxes.get(arrow.from), boxes.get(arrow.to)];
    if (from && to && one && other && from !== to) {
      curves.set(arrow.id, curveOf(endAt(from, one, arrow.fromAnchor, other), endAt(to, other, arrow.toAnchor, one)));
    }
  }
  return {
    boxes,
    curves,
    moved,
    width: Math.max(0, ...all.map(one => one.x + one.width)) + moved.x + MARGIN,
    height: Math.max(0, ...all.map(one => one.y + one.height)) + moved.y + MARGIN,
  };
}
