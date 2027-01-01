/* Where everything of a path dependency graph is drawn: the boxes of its steps and of what holds the path, and the line
   of every way, cut in two at its door, so that what lies behind a door is drawn as far as that opens. The plane is
   moved by as far as the boxes reach left and up, so that one at a negative place shows too. Nothing here draws. */
import type { DeepReadonly, PlaneBox, Point } from '../../../../../core/client/portal/tool/kit';
import type { PathDocument } from '../document';
import { HOLD_BOX, STEP_BOX } from '../format/places';

/* the margin around the graph, and the room a graph has at least, so that a first path can be drawn in it */
const MARGIN = 48;
const ROOM = { width: 720, height: 360 } as const;
/** The box a door is drawn in. */
export const DOOR = 26;

/** The line of a way: up to its door, from there on, and as a whole. */
export interface WayLine {
  readonly before: string;
  readonly after: string;
  readonly whole: string;
  readonly door: Point;
}
export interface Laid {
  readonly steps: readonly PlaneBox[];
  readonly holds: readonly PlaneBox[];
  readonly ways: ReadonlyArray<WayLine | null>;
  /* the line from what holds the path to the step it does so from */
  readonly ties: ReadonlyArray<string | null>;
  readonly moved: Point;
  readonly width: number;
  readonly height: number;
  /* where the document has a point of the plane, and how much longer what is measured in it is on the plane */
  readonly inDocument: (on: Point) => Point;
  readonly scale: Point;
}

const at = ({ x, y }: Point): string => `${x.toFixed(1)} ${y.toFixed(1)}`;
const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const middleOf = (box: PlaneBox): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/** A straight line, as one is while it is drawn. */
export const across = (from: Point, to: Point): string => `M${at(from)}L${at(to)}`;

/* a curve through four points as its two halves, which meet at the door */
export function halves(a: Point, b: Point, c: Point, d: Point): WayLine {
  const [ab, bc, cd] = [between(a, b), between(b, c), between(c, d)];
  const [abc, bcd] = [between(ab, bc), between(bc, cd)];
  const door = between(abc, bcd);
  return {
    before: `M${at(a)}C${at(ab)} ${at(abc)} ${at(door)}`,
    after: `M${at(door)}C${at(bcd)} ${at(cd)} ${at(d)}`,
    whole: `M${at(a)}C${at(b)} ${at(c)} ${at(d)}`,
    door,
  };
}
/** The line of a way: out of the side of a step that faces the other, and into the facing side of that one. */
export function wayLine(from: PlaneBox, to: PlaneBox): WayLine {
  const [a, b] = [middleOf(from), middleOf(to)];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  /* side by side where they do not overlap from left to right, and otherwise one above the other */
  const beside = Math.abs(dx) >= (from.width + to.width) / 2;
  const out = beside ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
  const edge = (box: PlaneBox, way: number, gap: number): Point => ({
    x: box.x + box.width / 2 + out.x * way * (box.width / 2 + gap),
    y: box.y + box.height / 2 + out.y * way * (box.height / 2 + gap),
  });
  const [start, end] = [edge(from, 1, 0), edge(to, -1, 3)];
  const bend = Math.max(24, (beside ? Math.abs(end.x - start.x) : Math.abs(end.y - start.y)) / 2);
  return halves(
    start,
    { x: start.x + out.x * bend, y: start.y + out.y * bend },
    { x: end.x - out.x * bend, y: end.y - out.y * bend },
    end,
  );
}

/** Where everything of a graph is drawn. */
export function laidOut(doc: DeepReadonly<PathDocument>): Laid {
  const sized = [
    ...doc.steps.map(one => ({ x: one.x, y: one.y, ...STEP_BOX })),
    ...doc.gravity.map(one => ({ x: one.x, y: one.y, ...HOLD_BOX })),
  ];
  const [left, top] = [Math.min(0, ...sized.map(box => box.x)), Math.min(0, ...sized.map(box => box.y))];
  const moved = { x: MARGIN - left, y: MARGIN - top };
  const boxes = sized.map(box => ({ ...box, x: box.x + moved.x, y: box.y + moved.y }));
  const [steps, holds] = [boxes.slice(0, doc.steps.length), boxes.slice(doc.steps.length)];
  const byId = new Map(doc.steps.map((step, place) => [step.id, steps[place]] as const));
  return {
    steps,
    holds,
    ways: doc.ways.map(way => {
      const [from, to] = [byId.get(way.from), byId.get(way.to)];
      return from && to && from !== to ? wayLine(from, to) : null;
    }),
    ties: doc.gravity.map((one, place) => {
      const [step, hold] = [byId.get(one.step), holds[place]];
      return step && hold ? across(middleOf(hold), middleOf(step)) : null;
    }),
    moved,
    inDocument: on => ({ x: on.x - moved.x, y: on.y - moved.y }),
    scale: { x: 1, y: 1 },
    width: Math.max(ROOM.width, ...boxes.map(box => box.x + box.width)) + MARGIN,
    height: Math.max(ROOM.height, ...boxes.map(box => box.y + box.height)) + MARGIN,
  };
}
