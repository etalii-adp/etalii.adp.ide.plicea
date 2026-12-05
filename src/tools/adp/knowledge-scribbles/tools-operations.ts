/* The operations of a drawing (research R16): one function a gesture, from a drawing to a drawing. None changes the
   drawing it is handed: what it answers holds the objects that did not change as the objects they were, so what is drawn of them is
   not drawn again, and a gesture that changes nothing answers the drawing it was given. An object is written as its
   file holds it: a key that has its default is not there. */
import { newShortGuid } from '../../../storage/ids';
import type { DeepReadonly } from '../../../ide/types';
import {
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  LINE_ENDS,
  NO_FILL,
  OBJECT_ID_LENGTH,
  PALETTE,
  PENS,
  ROUTES,
  SIZE_RANGE,
  WIDTH_RANGE,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesPen,
  type ScribblesRoute,
  type ScribblesShape,
  type ScribblesStroke,
} from './tools-document';
import {
  amongOf,
  anchorUnder,
  boxed,
  frameOf,
  left,
  moved,
  rubbed,
  scaledBy,
  stacked,
  tenth,
  turnedBy,
  type Among,
  type Scaling,
} from './tools-geometry';
import { primitiveOf } from './tools-primitives';

/* how a line is drawn: what a pen is chosen with, and what a stroke is given afterwards; what a shape is filled
   with, which can be nothing; and of a connection line its route and what is drawn at its begin and at its end */
export interface Look {
  pen?: ScribblesPen;
  dash?: ScribblesDash;
  size?: number;
  colour?: string;
  fill?: string;
  route?: ScribblesRoute;
  begin?: ScribblesLineEnd;
  end?: ScribblesLineEnd;
}
/* what a connection line is drawn with */
export type LineLook = Pick<Look, 'route' | 'begin' | 'end' | 'dash' | 'size' | 'colour'>;
/* what a pen drew: the places it was at on the surface, x, y, x, y and so on, and for a brush how wide it was at
   each, as a part of its size */
export interface Drawn extends Look {
  points: readonly number[];
  widths?: readonly number[];
}

/* an id as an item has one, cut to its end, where two differ most */
export const newObjectId = (): string => newShortGuid().slice(-OBJECT_ID_LENGTH);
/* an id no object of a drawing has */
export function objectId(objects: readonly { id: string }[], make: () => string = newObjectId): string {
  const taken = new Set(objects.map(object => object.id));
  let id = make();
  while (taken.has(id)) id = make();
  return id;
}

/* a colour a file may hold: one of the palette, or a value */
const isColour = (colour: string): boolean =>
  (PALETTE as readonly string[]).includes(colour) || COLOUR_VALUE.test(colour);
/* what of a look a file may hold; a key that holds anything else is as if it was not said */
export function allowed(look: Look): Look {
  const said: Look = {};
  if (look.pen !== undefined && PENS.includes(look.pen)) said.pen = look.pen;
  if (look.dash !== undefined && DASHES.includes(look.dash)) said.dash = look.dash;
  if (look.size !== undefined && Number.isFinite(look.size)) {
    const size = tenth(look.size);
    if (size >= SIZE_RANGE[0] && size <= SIZE_RANGE[1]) said.size = size;
  }
  if (look.colour !== undefined && isColour(look.colour)) said.colour = look.colour;
  if (look.fill !== undefined && (look.fill === NO_FILL || isColour(look.fill))) said.fill = look.fill;
  if (look.route !== undefined && ROUTES.includes(look.route)) said.route = look.route;
  if (look.begin !== undefined && LINE_ENDS.includes(look.begin)) said.begin = look.begin;
  if (look.end !== undefined && LINE_ENDS.includes(look.end)) said.end = look.end;
  return said;
}
/* a stroke as its file holds it, in the order of its keys: what has its default is not said, and a brush alone has
   the width at each of its points */
function strokeOf(
  of: Pick<ScribblesStroke, 'id' | 'order' | 'x' | 'y' | 'width' | 'height' | 'rotation' | 'points'>,
  look: Look,
  widths: number[] | undefined,
): ScribblesStroke {
  const stroke: ScribblesStroke = {
    id: of.id,
    type: 'stroke',
    order: of.order,
    x: of.x,
    y: of.y,
    width: of.width,
    height: of.height,
    points: of.points,
  };
  if (of.rotation) stroke.rotation = of.rotation;
  if (look.pen && look.pen !== DEFAULTS.pen) stroke.pen = look.pen;
  if (look.dash && look.dash !== DEFAULTS.dash) stroke.dash = look.dash;
  if (look.size !== undefined && look.size !== DEFAULTS.size) stroke.size = look.size;
  if (look.colour && look.colour !== DEFAULTS.colour) stroke.colour = look.colour;
  if (widths && stroke.pen === 'brush') stroke.widths = widths;
  /* the streams are the last of a stroke's line */
  const { points, widths: wide, ...first } = stroke;
  return wide ? { ...first, points, widths: wide } : { ...first, points };
}

/* The highest place in the order there is and one, or the lowest and one less: a drawing without objects has
   neither, and what is first in it lies at 1, or at -1. */
function orderOf(doc: ScribblesDocument, under: boolean): number {
  if (!doc.objects.length) return under ? -1 : 1;
  let [lowest, highest] = [Infinity, -Infinity];
  for (const { order } of doc.objects) {
    if (order < lowest) lowest = order;
    if (order > highest) highest = order;
  }
  return under ? lowest - 1 : highest + 1;
}

/* A stroke is drawn: it lies over everything, or under everything when a highlighter drew it, and is kept as the
   smallest box around the places the pen was at and those places counted from it, each once where the pen stood
   still. One place is a dot. Places that are no numbers are no stroke. */
export function addStroke(doc: ScribblesDocument, drawn: Drawn, make?: () => string): ScribblesDocument {
  const { points } = drawn;
  if (points.length < 2 || points.length % 2 || !points.every(value => Number.isFinite(value))) return doc;
  const look = allowed(drawn);
  const box = boxed(points);
  const brushed = look.pen === 'brush' && drawn.widths?.length === points.length / 2 ? drawn.widths : undefined;
  const places: number[] = [];
  const widths: number[] = [];
  for (let i = 0; i < box.points.length; i += 2) {
    const last = places.length - 2;
    if (i && box.points[i] === places[last] && box.points[i + 1] === places[last + 1]) continue;
    places.push(box.points[i], box.points[i + 1]);
    if (!brushed) continue;
    const width = Number.isFinite(brushed[i / 2]) ? brushed[i / 2] : 1;
    widths.push(tenth(Math.min(WIDTH_RANGE[1], Math.max(WIDTH_RANGE[0], width))));
  }
  const stroke = strokeOf(
    {
      id: objectId(doc.objects, make),
      order: orderOf(doc, look.pen === 'highlighter'),
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      points: places,
    },
    look,
    brushed && widths,
  );
  return { ...doc, objects: [...doc.objects, stroke] };
}

/* what adding made: the drawing with what was added, and the ids of that, which is then what is selected */
export interface Added {
  doc: ScribblesDocument;
  ids: string[];
}
/* A shape of a primitive is added (FR-016): with its middle at a place, at the size its primitive is dropped at
   divided by the zoom that shows, so that it is as large on the screen at every zoom, and over all others. It says
   nothing of its look: it has no fill and the line every object starts with. A primitive the tool has not, and a
   place that is none, add nothing. */
export function addShape(
  doc: ScribblesDocument,
  primitive: string,
  [x, y]: readonly [number, number],
  zoom = 1,
  make?: () => string,
): Added {
  const of = primitiveOf(primitive);
  if (!of || !Number.isFinite(x) || !Number.isFinite(y)) return { doc, ids: [] };
  const shown = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const [width, height] = [tenth(of.width / shown), tenth(of.height / shown)];
  const shape: ScribblesShape = {
    id: objectId(doc.objects, make),
    type: 'shape',
    order: orderOf(doc, false),
    x: tenth(x - width / 2),
    y: tenth(y - height / 2),
    width,
    height,
    primitive,
  };
  return { doc: { ...doc, objects: [...doc.objects, shape] }, ids: [shape.id] };
}

/* A drawing with its named objects as by makes them. The objects by leaves are the objects they were, and where it
   leaves all of them the drawing is the one that was handed. */
function changed(
  doc: ScribblesDocument,
  ids: readonly string[],
  by: (object: ScribblesObject) => ScribblesObject,
): ScribblesDocument {
  if (!ids.length) return doc;
  const named = new Set(ids);
  let any = false;
  const objects = doc.objects.map(object => {
    if (!named.has(object.id)) return object;
    const next = by(object);
    if (next !== object) any = true;
    return next;
  });
  return any ? { ...doc, objects } : doc;
}

/* what of a look an object of each type has: a stroke all of a line, a shape and a connection line no pen type, a
   shape its fill beside it, and a text its colour */
const LOOKS: Record<ScribblesObject['type'], readonly (keyof Look)[]> = {
  stroke: ['pen', 'dash', 'size', 'colour'],
  shape: ['dash', 'size', 'colour', 'fill'],
  line: ['route', 'begin', 'end', 'dash', 'size', 'colour'],
  text: ['colour'],
};
/* what a key of a look holds where the file does not say: a line begins as it ends, with nothing */
const defaultOf = (key: keyof Look): Look[keyof Look] => DEFAULTS[key === 'begin' ? 'end' : key];
/* what the objects of a selection have of a look: the keys any of them has, and of each the value where all that
   have it have the same one, said or as its default. A key they differ in is named and has no value. */
export interface SharedLook {
  has: (keyof Look)[];
  look: Look;
}
const LOOK_KEYS = ['pen', 'route', 'begin', 'end', 'dash', 'size', 'colour', 'fill'] as const;
export function sharedLook(doc: DeepReadonly<ScribblesDocument>, ids: readonly string[]): SharedLook {
  const named = new Set(ids);
  const objects = doc.objects.filter(object => named.has(object.id));
  const has = LOOK_KEYS.filter(key => objects.some(object => LOOKS[object.type].includes(key)));
  const look: Record<string, unknown> = {};
  for (const key of has) {
    const values = new Set(
      objects.filter(object => LOOKS[object.type].includes(key)).map(object => (object as Look)[key] ?? defaultOf(key)),
    );
    if (values.size === 1) [look[key]] = values;
  }
  return { has, look: look as Look };
}
/* The objects that are named get another pen type, stroke type, size, colour or fill (FR-014, FR-017, FR-030): each
   what it has of them, and only what is said changes; their points, their box and their place in the order are
   left. A stroke that is no brush any more has no widths. A value that is the default is not said. */
export function setLook(doc: ScribblesDocument, ids: readonly string[], look: Look): ScribblesDocument {
  const to = allowed(look);
  if (!Object.keys(to).length) return doc;
  let among: Among | undefined;
  return changed(doc, ids, object => {
    const has = LOOKS[object.type].filter(key => to[key] !== undefined);
    const was = object as Look;
    if (has.every(key => (was[key] ?? defaultOf(key)) === to[key])) return object;
    if (object.type === 'stroke') {
      const is: Look = {
        pen: object.pen ?? DEFAULTS.pen,
        dash: object.dash ?? DEFAULTS.dash,
        size: object.size ?? DEFAULTS.size,
        colour: object.colour ?? DEFAULTS.colour,
        ...to,
      };
      return strokeOf(object, is, object.widths);
    }
    const next: Record<string, unknown> = { ...object };
    for (const key of has)
      if (to[key] === defaultOf(key)) delete next[key];
      else next[key] = to[key];
    if (object.type !== 'line') return next as unknown as ScribblesObject;
    /* a line that is no curve any more has no bend, and a line that is written says where its ends are now */
    if ((next.route ?? DEFAULTS.route) !== 'curve') delete next.bend;
    return lineOf(settled(next as unknown as ScribblesLine, (among ??= amongOf(doc.objects))));
  });
}

/* ---- connection lines (research R11) --------------------------------------------------------------------------- */

/* An end of a line as a file holds it now: on an anchor point of a shape of the drawing it is attached, and says
   where that anchor point is; anywhere else it is loose at its place. An end never names a line, a text, a stroke or
   an object the drawing has not. */
function endOf(end: DeepReadonly<ScribblesEnd>, among: Among): ScribblesEnd {
  const anchor = anchorUnder(end, among);
  return anchor
    ? { object: end.object, anchor: end.anchor, x: anchor.x, y: anchor.y }
    : { x: tenth(end.x), y: tenth(end.y) };
}
/* whether an end is anywhere: on an anchor point, or at a place that is two numbers */
const somewhere = (end: DeepReadonly<ScribblesEnd>, among: Among): boolean =>
  !!anchorUnder(end, among) || (Number.isFinite(end.x) && Number.isFinite(end.y));
const sameEnd = (a: DeepReadonly<ScribblesEnd>, b: DeepReadonly<ScribblesEnd>): boolean =>
  a.object === b.object && a.anchor === b.anchor && a.x === b.x && a.y === b.y;
/* a line with its ends as a file holds them now; the line it was where they are that already */
function settled<T extends DeepReadonly<ScribblesLine>>(line: T, among: Among): T {
  const [from, to] = [endOf(line.from, among), endOf(line.to, among)];
  return sameEnd(from, line.from) && sameEnd(to, line.to) ? line : { ...line, from, to };
}
/* a line as its file holds it, in the order of its keys: what has its default is not said */
function lineOf(line: ScribblesLine): ScribblesLine {
  const { id, type, order, route, from, to, begin, end, bend, size, dash, colour, ...words } = line;
  return {
    id,
    type,
    order,
    ...(route !== undefined && route !== DEFAULTS.route ? { route } : {}),
    from,
    to,
    ...(begin !== undefined && begin !== DEFAULTS.end ? { begin } : {}),
    ...(end !== undefined && end !== DEFAULTS.end ? { end } : {}),
    ...(bend ? { bend } : {}),
    ...(size !== undefined && size !== DEFAULTS.size ? { size } : {}),
    ...(dash !== undefined && dash !== DEFAULTS.dash ? { dash } : {}),
    ...(colour !== undefined && colour !== DEFAULTS.colour ? { colour } : {}),
    ...words,
  };
}
/* A connection line is drawn between two ends (FR-020, FR-021): each on an anchor point of a shape, as
   { object, anchor }, or loose at a place. It lies over all others and says of its look what is not the default. An
   end that names anything but an anchor point of a shape of the drawing is loose where it is; a line cannot be on a
   line, and so not on itself. Two ends at one place are no line, and add nothing. */
export function addLine(
  doc: ScribblesDocument,
  from: DeepReadonly<ScribblesEnd>,
  to: DeepReadonly<ScribblesEnd>,
  look: LineLook = {},
  make?: () => string,
): Added {
  const among = amongOf(doc.objects);
  if (!somewhere(from, among) || !somewhere(to, among)) return { doc, ids: [] };
  const ends = [endOf(from, among), endOf(to, among)];
  if (ends[0].x === ends[1].x && ends[0].y === ends[1].y) return { doc, ids: [] };
  const { route, begin, end, dash, size, colour } = allowed(look);
  const line = lineOf({
    id: objectId(doc.objects, make),
    type: 'line',
    order: orderOf(doc, false),
    route,
    from: ends[0],
    to: ends[1],
    begin,
    end,
    size,
    dash,
    colour,
  });
  return { doc: { ...doc, objects: [...doc.objects, line] }, ids: [line.id] };
}
/* An end of a line is put elsewhere (FR-021, FR-024): on an anchor point of a shape, where it is attached from then
   on, or at a place, where it is loose. The other end is where it is now. An end that comes to where it was, or onto
   the other end, changes nothing. */
export function setEnd(
  doc: ScribblesDocument,
  id: string,
  which: 'from' | 'to',
  end: DeepReadonly<ScribblesEnd>,
): ScribblesDocument {
  const among = amongOf(doc.objects);
  return changed(doc, [id], object => {
    if (object.type !== 'line' || !somewhere(end, among)) return object;
    const now = settled({ ...object, [which]: endOf(end, among) }, among);
    if (now.from.x === now.to.x && now.from.y === now.to.y) return object;
    return sameEnd(now.from, object.from) && sameEnd(now.to, object.to) ? object : now;
  });
}
/* The handle of a curve is put elsewhere: its place counted from the middle between the ends of the line, or no
   place, for a curve that bends as its ends say. A line that is no curve has no bend. */
export function setBend(doc: ScribblesDocument, id: string, bend?: readonly [number, number]): ScribblesDocument {
  const among = amongOf(doc.objects);
  return changed(doc, [id], object => {
    if (object.type !== 'line' || (object.route ?? DEFAULTS.route) !== 'curve') return object;
    const to =
      bend && Number.isFinite(bend[0]) && Number.isFinite(bend[1]) ? [tenth(bend[0]), tenth(bend[1])] : undefined;
    if (to?.[0] === object.bend?.[0] && to?.[1] === object.bend?.[1]) return object;
    const { bend: _was, ...rest } = object;
    return lineOf(settled({ ...rest, ...(to ? { bend: [to[0], to[1]] as [number, number] } : {}) }, among));
  });
}
/* the route of the named lines, and what is drawn at their begin and at their end: a look as every other */
export const setRoute = (doc: ScribblesDocument, ids: readonly string[], route: ScribblesRoute): ScribblesDocument =>
  setLook(doc, ids, { route });
export const setEnds = (
  doc: ScribblesDocument,
  ids: readonly string[],
  ends: { begin?: ScribblesLineEnd; end?: ScribblesLineEnd },
): ScribblesDocument => setLook(doc, ids, { begin: ends.begin, end: ends.end });

/* A line that is moved, scaled or turned with what is selected: an end that is on a shape that is not selected stays
   on it, as it was written; a loose end, and one whose shape goes along, is where the change put it. A line both of
   whose ends stay is the line it was. */
function held(line: ScribblesLine, next: ScribblesLine, named: ReadonlySet<string>): ScribblesLine {
  const stays = (end: ScribblesEnd): boolean => end.object !== undefined && !named.has(end.object);
  const [from, to] = [stays(line.from), stays(line.to)];
  if (from && to) return line;
  return from || to ? { ...next, from: from ? line.from : next.from, to: to ? line.to : next.to } : next;
}
const together = (
  doc: ScribblesDocument,
  ids: readonly string[],
  by: (object: ScribblesObject) => ScribblesObject,
): ScribblesDocument => {
  const named = new Set(ids);
  return changed(doc, ids, object => {
    const next = by(object);
    return object.type === 'line' && next.type === 'line' && next !== object ? held(object, next, named) : next;
  });
};

/* What is selected is moved by so much (FR-029): every named object, of any type, together. An end of a line that is
   on a shape that is not moved stays on it. */
export const move = (doc: ScribblesDocument, ids: readonly string[], dx: number, dy: number): ScribblesDocument =>
  together(doc, ids, object => moved(object, dx, dy));

/* What is selected is scaled together, as a handle of its frame asks (FR-029; scaling in tools-geometry.ts). */
export const scale = (doc: ScribblesDocument, ids: readonly string[], by: Scaling): ScribblesDocument =>
  together(doc, ids, object => scaledBy(object, by.across, by.down, by.about, by.turn));

/* in what steps a turn goes where steps are asked for, in degrees */
const TURN_STEP = 15;
/* What is selected is turned together about a place, by so many degrees clockwise (FR-029): in steps of fifteen
   where that is asked, to the nearest of them. */
export function turn(
  doc: ScribblesDocument,
  ids: readonly string[],
  degrees: number,
  about: readonly [number, number],
  steps = false,
): ScribblesDocument {
  const by = steps ? Math.round(degrees / TURN_STEP) * TURN_STEP : tenth(degrees);
  return by ? together(doc, ids, object => turnedBy(object, by, about)) : doc;
}

/* an end of a line as it is once the shape it was attached to is gone: loose, where its anchor point was then */
function loosened(end: ScribblesEnd, gone: ReadonlySet<string>, among: Among): ScribblesEnd {
  if (end.object === undefined || !gone.has(end.object)) return end;
  const { x, y } = anchorUnder(end, among) ?? end;
  return { x, y };
}
/* The objects that are named are taken out (FR-031); the others are the objects they were, in their order. A line
   that stays and was attached to a shape that goes has that end loose, in the same step: no end names a shape the
   document does not hold. */
export function remove(doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument {
  const gone = new Set(ids);
  if (!doc.objects.some(object => gone.has(object.id))) return doc;
  const among = amongOf(doc.objects);
  const objects = doc.objects
    .filter(object => !gone.has(object.id))
    .map(object => {
      if (object.type !== 'line') return object;
      const from = loosened(object.from, gone, among);
      const to = loosened(object.to, gone, among);
      return from === object.from && to === object.to ? object : { ...object, from, to };
    });
  return { ...doc, objects };
}

/* ---- the erasers (research R12) --------------------------------------------------------------------------------- */

/* whether a drag of an eraser is one: places that are numbers, x, y, x, y and so on, and a circle that has a size */
const dragged = (path: readonly number[], radius: number): boolean =>
  path.length >= 2 && path.length % 2 === 0 && path.every(value => Number.isFinite(value)) && radius > 0;
/* The stroke eraser was dragged (FR-025): every stroke its circle came over, as wide as the stroke is drawn, is taken
   out as a whole. A shape, a connection line and a text stay (FR-027), and the others are the objects they were. A
   drag that came over no stroke gives the drawing it was given. */
export function eraseStrokes(doc: ScribblesDocument, path: readonly number[], radius: number): ScribblesDocument {
  if (!dragged(path, radius)) return doc;
  const objects = doc.objects.filter(object => object.type !== 'stroke' || !rubbed(object, path, radius));
  return objects.length === doc.objects.length ? doc : { ...doc, objects };
}
/* The area eraser was dragged (FR-026): of every stroke what was under its circle is cut out. Of the parts that are
   left of a stroke the first keeps its id, and so its line of the file, and the others are added after everything
   with ids of their own; each has the look, the turn and the order of the stroke, and a box of its own. A stroke of
   which nothing is left is taken out. A shape, a connection line and a text stay (FR-027), and a drag that came over
   no stroke gives the drawing it was given. */
export function eraseArea(
  doc: ScribblesDocument,
  path: readonly number[],
  radius: number,
  make?: () => string,
): ScribblesDocument {
  if (!dragged(path, radius)) return doc;
  const added: ScribblesStroke[] = [];
  let cut = false;
  const objects = doc.objects.flatMap((object): ScribblesObject[] => {
    if (object.type !== 'stroke') return [object];
    const parts = left(object, path, radius);
    if (!parts) return [object];
    cut = true;
    const strokes = parts.map((part, i) =>
      strokeOf(
        {
          id: i ? objectId([...doc.objects, ...added], make) : object.id,
          order: object.order,
          x: part.x,
          y: part.y,
          width: part.width,
          height: part.height,
          rotation: object.rotation,
          points: part.points,
        },
        object,
        part.widths,
      ),
    );
    added.push(...strokes.slice(1));
    return strokes.slice(0, 1);
  });
  return cut ? { ...doc, objects: [...objects, ...added] } : doc;
}

/* ---- copying (research R15) ------------------------------------------------------------------------------------ */

/* How objects are written as the lines a file holds, and read from such lines as a file's are, where an end of a
   line that names a shape that is not among them is loose, and lines that are no objects are nothing. The form of a
   project on disk has both (storage/disk/scribbles.ts); what works on a drawing is handed them, and knows no file. */
export interface AsLines {
  lines: (objects: readonly ScribblesObject[]) => string[];
  objects: (lines: readonly string[]) => readonly ScribblesObject[] | undefined;
}
/* What is copied: the lines of the named objects as the file holds them, in the order the document has them in. A
   connection line is copied with its ends where they are now, so an end whose shape is not copied with it is loose
   there. */
export const copied = (doc: ScribblesDocument, ids: readonly string[], as: AsLines): string[] => {
  const named = new Set(ids);
  const among = amongOf(doc.objects);
  return as.lines(
    doc.objects
      .filter(object => named.has(object.id))
      .map(object => (object.type === 'line' ? settled(object, among) : object)),
  );
};

/* how far a paste puts its copies right of and under what they are copies of, a step */
export const PASTE_STEP = 16;
/* what a paste made: the drawing with the copies, and their ids, in the order of what was copied */
export interface Pasted {
  doc: ScribblesDocument;
  ids: string[];
}
/* What was copied is pasted (FR-042): its lines are read as the reader reads a file, every object of them gets an id
   no object of the document has and lies over everything, in the order they had among themselves, and a line stays
   attached to a shape that was copied with it. The copies are so many steps of sixteen units right of and under what
   they are copies of, or with their middle at a place where one is given, as for another document. Lines that are
   not what a file holds paste nothing. */
export function paste(
  doc: ScribblesDocument,
  lines: readonly string[],
  as: AsLines,
  where: { step?: number; about?: readonly [number, number] } = {},
  make: () => string = newObjectId,
): Pasted {
  const read = as.objects(lines);
  const frame = read && frameOf(read);
  if (!read || !frame) return { doc, ids: [] };
  const taken = new Set(doc.objects.map(object => object.id));
  const ids = new Map<string, string>();
  for (const { id } of read) {
    let now = make();
    while (taken.has(now)) now = make();
    taken.add(now);
    ids.set(id, now);
  }
  const first = orderOf(doc, false);
  const orders = new Map(stacked(read).map((object, at) => [object.id, first + at]));
  const far = PASTE_STEP * (where.step ?? 1);
  const [dx, dy] = where.about
    ? [where.about[0] - (frame.x + frame.width / 2), where.about[1] - (frame.y + frame.height / 2)]
    : [far, far];
  const end = (of: ScribblesEnd): ScribblesEnd =>
    of.object === undefined ? of : { ...of, object: ids.get(of.object) };
  const copies = read.map(object => {
    const copy = { ...object, id: ids.get(object.id)!, order: orders.get(object.id)! };
    return moved(copy.type === 'line' ? { ...copy, from: end(copy.from), to: end(copy.to) } : copy, dx, dy);
  });
  return { doc: { ...doc, objects: [...doc.objects, ...copies] }, ids: copies.map(copy => copy.id) };
}

/* What is cut: the lines a copy gives, and the drawing a removal leaves. */
export const cut = (
  doc: ScribblesDocument,
  ids: readonly string[],
  as: AsLines,
): { lines: string[]; doc: ScribblesDocument } => ({ lines: copied(doc, ids, as), doc: remove(doc, ids) });
/* What is selected once more, a step beside itself: a copy that is pasted at once. */
export const duplicate = (doc: ScribblesDocument, ids: readonly string[], as: AsLines, make?: () => string): Pasted =>
  paste(doc, copied(doc, ids, as), as, {}, make);

/* ---- the order of objects (research R3) ------------------------------------------------------------------------ */

/* the objects of a drawing from the one that lies under all, and which of them are named */
function lying(doc: ScribblesDocument, ids: readonly string[]): { stack: ScribblesObject[]; named: Set<string> } {
  const has = new Set(ids);
  const stack = stacked(doc.objects);
  return { stack, named: new Set(stack.filter(object => has.has(object.id)).map(object => object.id)) };
}
/* a drawing whose objects have the numbers that are given for them; an object that has its number is the one it was */
const numbered = (doc: ScribblesDocument, to: ReadonlyMap<string, number>): ScribblesDocument =>
  changed(doc, [...to.keys()], object => {
    const order = to.get(object.id);
    return order === undefined || order === object.order ? object : { ...object, order };
  });
/* What is selected lies over everything, or under everything (FR-043): it gets the numbers after the highest of the
   others, or before the lowest, in the order it had among itself, and no other object changes. What lies there
   already is left. */
function toEnd(doc: ScribblesDocument, ids: readonly string[], front: boolean): ScribblesDocument {
  const { stack, named } = lying(doc, ids);
  const rest = stack.filter(object => !named.has(object.id));
  if (!named.size || !rest.length) return doc;
  /* it is there where none of the others lies beyond the nearest of it */
  const beyond = front ? stack.slice(-named.size) : stack.slice(0, named.size);
  if (beyond.every(object => named.has(object.id))) return doc;
  const edge = front ? rest[rest.length - 1].order + 1 : rest[0].order - named.size;
  return numbered(
    doc,
    new Map(stack.filter(object => named.has(object.id)).map((object, at) => [object.id, edge + at])),
  );
}
export const toFront = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => toEnd(doc, ids, true);
export const toBack = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => toEnd(doc, ids, false);

/* What is selected goes one step in the order (FR-043): each of it, and those of it that lie together as one, passes
   the nearest object over it, or under it, and the two swap their numbers, so that the selection and what it passed
   change and no other. Where two have one number, of which the id decides, the one that is to lie higher gets the
   next number, and so do those over it that this reaches. What has nothing to pass is left. */
function step(doc: ScribblesDocument, ids: readonly string[], up: boolean): ScribblesDocument {
  const { stack, named } = lying(doc, ids);
  if (!named.size || named.size === stack.length) return doc;
  const numbers = stack.map(object => object.order);
  const to = [...stack];
  const pass = (at: number, by: number): void => {
    if (named.has(to[at].id) && !named.has(to[at + by].id)) [to[at], to[at + by]] = [to[at + by], to[at]];
  };
  if (up) for (let at = to.length - 2; at >= 0; at--) pass(at, 1);
  else for (let at = 1; at < to.length; at++) pass(at, -1);
  if (to.every((object, at) => object === stack[at])) return doc;
  const orders = new Map<string, number>();
  let under: { order: number; id: string } | undefined;
  to.forEach((object, at) => {
    const lies = under && (numbers[at] < under.order || (numbers[at] === under.order && object.id < under.id));
    under = { order: lies ? under!.order + 1 : numbers[at], id: object.id };
    orders.set(object.id, under.order);
  });
  return numbered(doc, orders);
}
export const forward = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => step(doc, ids, true);
export const backward = (doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument => step(doc, ids, false);
