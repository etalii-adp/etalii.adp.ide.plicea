/* The operations of a drawing: one function a gesture, from a drawing to a drawing. None changes the drawing it is
   handed: what it answers holds the objects that did not change as the objects they were, so what is drawn of them is
   not drawn again, and a gesture that changes nothing answers the drawing it was given. An object is written as its
   file holds it: a key that has its default is not there. */
import { newShortGuid } from '../../../storage/ids';
import {
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  OBJECT_ID_LENGTH,
  PALETTE,
  PENS,
  SIZE_RANGE,
  WIDTH_RANGE,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesPen,
  type ScribblesStroke,
} from './tools-document';
import { boxed, tenth } from './tools-geometry';

/* how a line is drawn: what a pen is chosen with, and what a stroke is given afterwards */
export interface Look {
  pen?: ScribblesPen;
  dash?: ScribblesDash;
  size?: number;
  colour?: string;
}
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

/* what of a look a file may hold; a key that holds anything else is as if it was not said */
export function allowed(look: Look): Look {
  const said: Look = {};
  if (look.pen !== undefined && PENS.includes(look.pen)) said.pen = look.pen;
  if (look.dash !== undefined && DASHES.includes(look.dash)) said.dash = look.dash;
  if (look.size !== undefined && Number.isFinite(look.size)) {
    const size = tenth(look.size);
    if (size >= SIZE_RANGE[0] && size <= SIZE_RANGE[1]) said.size = size;
  }
  if (
    look.colour !== undefined &&
    ((PALETTE as readonly string[]).includes(look.colour) || COLOUR_VALUE.test(look.colour))
  )
    said.colour = look.colour;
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

/* The strokes that are named get another pen type, stroke type, size or colour: only what is said changes, and their
   points, their box and their place in the order are left. A stroke that is no brush any more has no widths. */
export function setLook(doc: ScribblesDocument, ids: readonly string[], look: Look): ScribblesDocument {
  const to = allowed(look);
  if (!ids.length || !Object.keys(to).length) return doc;
  const named = new Set(ids);
  let changed = false;
  const objects = doc.objects.map(object => {
    if (object.type !== 'stroke' || !named.has(object.id)) return object;
    const was: Required<Look> = {
      pen: object.pen ?? DEFAULTS.pen,
      dash: object.dash ?? DEFAULTS.dash,
      size: object.size ?? DEFAULTS.size,
      colour: object.colour ?? DEFAULTS.colour,
    };
    const is = { ...was, ...to };
    if (is.pen === was.pen && is.dash === was.dash && is.size === was.size && is.colour === was.colour) return object;
    changed = true;
    return strokeOf(object, is, object.widths);
  });
  return changed ? { ...doc, objects } : doc;
}
