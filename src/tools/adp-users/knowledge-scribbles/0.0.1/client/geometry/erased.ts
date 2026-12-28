/* What is left of a stroke that is rubbed out, and the boxes of labels and memos. */
import { AT, type Frame, HANDLES, type Handle, factors } from './touched';
import { about, within } from '../geometry';
import { type Box, PEN_LOOKS, boxed, off, tenth } from './traced';
import type { DeepReadonly } from '../../../../../../core/client/portal/tool/kit';
import {
  DEFAULTS,
  type ScribblesObject,
  type ScribblesStroke,
  type ScribblesText,
  type ScribblesWords,
  WIDTH_RANGE,
} from '../../document';
import { nth } from '../../../../../../core/platform/present';

/* the place of a handle of a frame on the surface, as the frame is turned */
export function handleAt(frame: Frame, handle: Handle): [number, number] {
  const [partX, partY] = AT[handle];
  return about(
    frame.x + partX * frame.width,
    frame.y + partY * frame.height,
    frame.x + frame.width / 2,
    frame.y + frame.height / 2,
    frame.rotation,
  );
}
/* a scaling: by how much across and down, about which place, in directions that are turned by so much */
export interface Scaling {
  across: number;
  down: number;
  about: [number, number];
  turn: number;
}
/* The scaling a handle that is dragged to a place asks for (research R13): about the handle across from it, which
   stays where it is, in the directions of the frame. A handle of a side scales that side's direction alone. A corner
   keeps the proportions of the frame, by the larger of the two it is dragged to, unless free lets them go. It stops
   as factors says. */
export function scaling(frame: Frame, handle: Handle, [x, y]: readonly [number, number], free = false): Scaling {
  const [partX, partY] = AT[handle];
  /* the place as the frame has it before it is turned */
  const [ownX, ownY] = about(x, y, frame.x + frame.width / 2, frame.y + frame.height / 2, -frame.rotation);
  const [fixedX, fixedY] = [frame.x + (1 - partX) * frame.width, frame.y + (1 - partY) * frame.height];
  const width = partX === 0.5 ? frame.width : partX ? ownX - fixedX : fixedX - ownX;
  const height = partY === 0.5 ? frame.height : partY ? ownY - fixedY : fixedY - ownY;
  let [across, down] = factors(frame, width, height);
  if (partX !== 0.5 && partY !== 0.5 && !free) {
    const both = !frame.width ? down : !frame.height ? across : Math.max(across, down);
    [across, down] = [both, both];
  }
  const opposite = nth(HANDLES, (HANDLES.indexOf(handle) + 4) % 8);
  return { across, down, about: handleAt(frame, opposite), turn: frame.rotation };
}

/* ---- the erasers (research R12) --------------------------------------------------------------------------------- */

/* The part of the line from a to b that is no further than far from the line from c to d, as parts of its length
   from 0 to 1: one stretch, as what lies that near a line has no dent. It is what is in the circle about c, in the
   one about d, or between the two lines that run beside c to d. Nothing where no part is that near. */
function near(
  [ax, ay, bx, by]: readonly [number, number, number, number],
  [cx, cy, dx, dy]: readonly [number, number, number, number],
  far: number,
): [number, number] | undefined {
  const [ux, uy] = [bx - ax, by - ay];
  const long = ux * ux + uy * uy;
  if (!long) {
    return off(ax, ay, cx, cy, dx, dy) <= far ? [0, 1] : undefined;
  }
  let [from, to] = [Infinity, -Infinity];
  /* in the circle about a place */
  for (const [px, py] of [
    [cx, cy],
    [dx, dy],
  ] as const) {
    const half = ux * (ax - px) + uy * (ay - py);
    const under = half * half - long * ((ax - px) ** 2 + (ay - py) ** 2 - far * far);
    if (under < 0) {
      continue;
    }
    const root = Math.sqrt(under);
    from = Math.min(from, (-half - root) / long);
    to = Math.max(to, (-half + root) / long);
  }
  /* beside the line from c to d: between its ends along it, and no further than far across it */
  const [vx, vy] = [dx - cx, dy - cy];
  const length = Math.hypot(vx, vy);
  if (length) {
    const [ex, ey] = [vx / length, vy / length];
    let [enters, leaves] = [-Infinity, Infinity];
    for (const [starts, grows, least, most] of [
      [(ax - cx) * ex + (ay - cy) * ey, ux * ex + uy * ey, 0, length],
      [(ay - cy) * ex - (ax - cx) * ey, uy * ex - ux * ey, -far, far],
    ] as const) {
      if (!grows) {
        if (starts < least || starts > most) {
          [enters, leaves] = [Infinity, -Infinity];
        }
        continue;
      }
      const [one, other] = [(least - starts) / grows, (most - starts) / grows];
      enters = Math.max(enters, Math.min(one, other));
      leaves = Math.min(leaves, Math.max(one, other));
    }
    if (enters <= leaves) {
      [from, to] = [Math.min(from, enters), Math.max(to, leaves)];
    }
  }
  [from, to] = [Math.max(0, from), Math.min(1, to)];
  return from <= to ? [from, to] : undefined;
}
/* The stretches of a stroke that are under a circle that is dragged along a path (FR-025, FR-026), each from one
   place on its line to another, counted in its points: 2.5 is halfway from its third point to its fourth. They are in
   the order of the line and none reaches the next. The path is taken to where the stroke lies before it is turned,
   and the line counts as wide as it is drawn: a brush as wide as at the wider end of a part of its line. A path of
   one place is a circle that stands still. */
function stretches(
  stroke: DeepReadonly<ScribblesStroke>,
  path: readonly number[],
  radius: number,
): Array<[number, number]> {
  const { points, widths } = stroke;
  if (path.length < 2 || points.length < 2) {
    return [];
  }
  const half = ((stroke.size ?? DEFAULTS.size) * PEN_LOOKS[stroke.pen ?? DEFAULTS.pen].times) / 2;
  const wide = (at: number): number => (widths ? (widths[at] ?? 1) : 1);
  const widest = radius + half * Math.max(1, ...(widths ?? []));
  /* the parts of the path that come near the box of the stroke at all */
  const along: Array<[number, number, number, number]> = [];
  const places: Array<[number, number]> = [];
  for (let i = 0; i + 1 < path.length; i += 2) {
    places.push(within(stroke, nth(path, i), nth(path, i + 1)));
  }
  const [width, height] = [stroke.width, stroke.height];
  for (let i = 0; i < Math.max(1, places.length - 1); i++) {
    const [[cx, cy], [dx, dy]] = [nth(places, i), nth(places, Math.min(i + 1, places.length - 1))];
    if (Math.max(cx, dx) < -widest || Math.min(cx, dx) > width + widest) {
      continue;
    }
    if (Math.max(cy, dy) < -widest || Math.min(cy, dy) > height + widest) {
      continue;
    }
    along.push([cx, cy, dx, dy]);
  }
  if (!along.length) {
    return [];
  }
  const found: Array<[number, number]> = [];
  const last = Math.max(1, points.length / 2 - 1);
  for (let i = 0; i < last; i++) {
    const to = Math.min(i + 1, points.length / 2 - 1);
    const part = [nth(points, 2 * i), nth(points, 2 * i + 1), nth(points, 2 * to), nth(points, 2 * to + 1)] as const;
    const far = radius + half * Math.max(wide(i), wide(to));
    for (const drag of along) {
      const stretch = near(part, drag, far);
      if (stretch) {
        found.push([i + stretch[0], i + stretch[1]]);
      }
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const joined: Array<[number, number]> = [];
  for (const stretch of found) {
    const before = joined[joined.length - 1];
    if (before && stretch[0] <= before[1] + 1e-9) {
      before[1] = Math.max(before[1], stretch[1]);
    } else {
      joined.push([stretch[0], stretch[1]]);
    }
  }
  return joined;
}
/* whether a stroke comes under a circle that is dragged along a path: what the stroke eraser takes (FR-025) */
export const rubbed = (stroke: DeepReadonly<ScribblesStroke>, path: readonly number[], radius: number): boolean =>
  stretches(stroke, path, radius).length > 0;

/* a part of a stroke: its own box, its points counted from that, and for a brush the width at each */
export interface StrokePart extends Box {
  points: number[];
  widths?: number[];
}
/* what is left over of a stroke and is shorter than this is nothing */
const CRUMB = 0.1;
/* What is left of a stroke when what is under a circle that is dragged along a path is cut out (FR-026): its parts in
   the order of its line, each with the points it had between its ends, at a cut the place and the width the stroke
   had there, and a box of its own. A part of a stroke that is turned is turned as the stroke is, about its own
   middle, so its box is where it lies before that. Nothing is left where all of the stroke was under the circle; and
   where none of it was, the answer is no parts at all but that it is as it was. */
export function left(
  stroke: DeepReadonly<ScribblesStroke>,
  path: readonly number[],
  radius: number,
): StrokePart[] | undefined {
  const under = stretches(stroke, path, radius);
  if (!under.length) {
    return undefined;
  }
  const { points, widths } = stroke;
  const count = points.length / 2;
  if (count < 2) {
    return [];
  }
  /* a circle that only touched the line took nothing of it */
  const gone = under.filter(([starts, ends]) => ends - starts > 1e-9);
  if (!gone.length) {
    return undefined;
  }
  /* the place and the width on the line, at a point or between two */
  const at = (where: number): [number, number, number] => {
    const from = Math.min(Math.floor(where), count - 2);
    const part = where - from;
    const between = (a: number, b: number): number => a + (b - a) * part;
    return [
      between(nth(points, 2 * from), nth(points, 2 * from + 2)),
      between(nth(points, 2 * from + 1), nth(points, 2 * from + 3)),
      widths ? between(widths[from] ?? 1, widths[from + 1] ?? 1) : 1,
    ];
  };
  const [midX, midY] = [stroke.x + stroke.width / 2, stroke.y + stroke.height / 2];
  const parts: StrokePart[] = [];
  const keep = (from: number, to: number): void => {
    if (to <= from) {
      return;
    }
    const places = [at(from)];
    for (let i = Math.floor(from) + 1; i < to; i++) {
      places.push(at(i));
    }
    places.push(at(to));
    let long = 0;
    for (let i = 1; i < places.length; i++) {
      long += Math.hypot(nth(places, i)[0] - nth(places, i - 1)[0], nth(places, i)[1] - nth(places, i - 1)[1]);
    }
    if (long < CRUMB) {
      return;
    }
    const box = boxed(places.flatMap(([x, y]) => [stroke.x + x, stroke.y + y]));
    const part: StrokePart = { x: box.x, y: box.y, width: box.width, height: box.height, points: [] };
    const wide: number[] = [];
    for (let i = 0; i < places.length; i++) {
      const [x, y] = [nth(box.points, 2 * i), nth(box.points, 2 * i + 1)];
      const before = part.points.length - 2;
      if (i && x === part.points[before] && y === part.points[before + 1]) {
        continue;
      }
      part.points.push(x, y);
      wide.push(tenth(Math.min(WIDTH_RANGE[1], Math.max(WIDTH_RANGE[0], nth(places, i)[2]))));
    }
    if (widths) {
      part.widths = wide;
    }
    if (stroke.rotation) {
      const [x, y] = about(box.x + box.width / 2, box.y + box.height / 2, midX, midY, stroke.rotation);
      [part.x, part.y] = [tenth(x - box.width / 2), tenth(y - box.height / 2)];
    }
    parts.push(part);
  };
  let from = 0;
  for (const [starts, ends] of gone) {
    keep(from, starts);
    from = ends;
  }
  keep(from, count - 1);
  return parts;
}

/* ---- texts (research R14) --------------------------------------------------------------------------------------- */

/* What measures a text: how wide and how high what it says is, written as it says, in the units of the drawing; with
   a width to wrap in, how high it is once its lines are broken to that width. The page measures where it draws, and
   a test hands a measure of its own: a font of the system differs between two computers, so no size of a label is in
   its file. */
export type Measure = (words: DeepReadonly<ScribblesWords>, wrap?: number) => readonly [number, number];
export const isLabel = (object: DeepReadonly<ScribblesObject>): object is DeepReadonly<ScribblesText> =>
  object.type === 'text' && (object.form ?? DEFAULTS.form) === 'label';
/* a label as large as it measures: the label with a box, which what selects, frames, turns and scales works on, and
   which is never written */
export function sized<T extends DeepReadonly<ScribblesText>>(label: T, measure: Measure): T {
  const [width, height] = measure(label);
  return { ...label, width: tenth(width), height: tenth(height) };
}
const SIZED = new WeakMap<Measure, WeakMap<object, object>>();
/* The objects of a drawing with every label as large as it measures. An object that is no label is the object it
   was, and a label that was measured before is the one it was made then, so what is drawn of it is not drawn again. */
export function sizedBy<T extends DeepReadonly<ScribblesObject>>(objects: readonly T[], measure: Measure): T[] {
  if (!objects.some(isLabel)) {
    return objects as T[];
  }
  let made = SIZED.get(measure);
  if (!made) {
    SIZED.set(measure, (made = new WeakMap()));
  }
  return objects.map(object => {
    if (!isLabel(object)) {
      return object;
    }
    let label = made.get(object) as T | undefined;
    if (!label) {
      made.set(object, (label = sized(object, measure) as T));
    }
    return label;
  });
}
/* A box at another size: its upper left corner stays where it is drawn, however the box is turned, and the box
   grows away from it or shrinks towards it. A text starts at that corner, so one that says more or is written larger
   begins where it began. At the size it has it is the box it was. */
export function cornered<T extends Box & { rotation?: number }>(box: T, width: number, height: number): T {
  const [wide, high] = [tenth(width), tenth(height)];
  if (wide === box.width && high === box.height) {
    return box;
  }
  const [dx, dy] = about((wide - box.width) / 2, (high - box.height) / 2, 0, 0, box.rotation ?? 0);
  const [midX, midY] = [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
  return { ...box, x: tenth(midX - wide / 2), y: tenth(midY - high / 2), width: wide, height: high };
}
/* A box that is as high as it has to be, where that is higher than it is: its upper side stays where it is drawn,
   however the box is turned, and the box grows away from it. */
export const heightened = <T extends Box & { rotation?: number }>(box: T, height: number): T =>
  tenth(height) > box.height ? cornered(box, box.width, height) : box;
