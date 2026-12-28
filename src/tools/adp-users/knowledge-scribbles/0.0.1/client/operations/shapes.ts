/* Shapes, strokes and their looks as the document holds them, and adding one. */
import {
  ALIGNS,
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  PALETTE,
  PENS,
  ROUTES,
  SIZE_RANGE,
  type ScribblesAlign,
  type ScribblesDash,
  type ScribblesDocument,
  type ScribblesFont,
  type ScribblesLineEnd,
  type ScribblesPen,
  type ScribblesRoute,
  type ScribblesShape,
  type ScribblesStroke,
  type ScribblesWeight,
  TEXT_SIZE_RANGE,
  WEIGHTS,
  WIDTH_RANGE,
} from '../../document';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { boxed, tenth } from '../geometry/traced';
import { primitiveOf } from '../../../../../libraries/library-shapes/0.0.1/public';
import { nth } from '../../../../../../core/platform/present';

/* how a line is drawn: what a pen is chosen with, and what a stroke is given afterwards; what a shape or a memo is
   filled with, which can be nothing; of a connection line its route and what is drawn at its begin and at its end;
   and how a text is written, where the colour of a label and a memo is its colour and a shape's and a line's own
   text has a colour apart from the one of its line */
export interface Look {
  pen?: ScribblesPen | undefined;
  dash?: ScribblesDash | undefined;
  size?: number | undefined;
  colour?: string | undefined;
  fill?: string;
  route?: ScribblesRoute | undefined;
  begin?: ScribblesLineEnd | undefined;
  end?: ScribblesLineEnd | undefined;
  font?: ScribblesFont | undefined;
  textSize?: number;
  weight?: ScribblesWeight | undefined;
  italic?: boolean;
  align?: ScribblesAlign | undefined;
  textColour?: string;
}
/* how a text is written */
export type TextLook = Pick<Look, 'font' | 'textSize' | 'weight' | 'italic' | 'align' | 'colour' | 'fill'>;
/* what a connection line is drawn with */
/* a look of which every member is chosen */
export type Whole<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };
export type LineLook = Pick<Look, 'route' | 'begin' | 'end' | 'dash' | 'size' | 'colour'>;
/* what a pen drew: the places it was at on the surface, x, y, x, y and so on, and for a brush how wide it was at
   each, as a part of its size */
export interface Drawn extends Look {
  points: readonly number[];
  widths?: readonly number[];
}

/* a new id of an object: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newObjectId = newShortGuid;
/* an id no object of a drawing has */
export function objectId(objects: ReadonlyArray<{ id: string }>, make: () => string = newObjectId): string {
  const taken = new Set(objects.map(object => object.id));
  let id = make();
  while (taken.has(id)) {
    id = make();
  }
  return id;
}

/* a colour a file may hold: one of the palette, or a value */
const isColour = (colour: string): boolean =>
  (PALETTE as readonly string[]).includes(colour) || COLOUR_VALUE.test(colour);
/* what of a look a file may hold; a key that holds anything else is as if it was not said */
export function allowed(look: Look): Look {
  const said: Look = {};
  if (look.pen !== undefined && PENS.includes(look.pen)) {
    said.pen = look.pen;
  }
  if (look.dash !== undefined && DASHES.includes(look.dash)) {
    said.dash = look.dash;
  }
  if (look.size !== undefined && Number.isFinite(look.size)) {
    const size = tenth(look.size);
    if (size >= SIZE_RANGE[0] && size <= SIZE_RANGE[1]) {
      said.size = size;
    }
  }
  if (look.colour !== undefined && isColour(look.colour)) {
    said.colour = look.colour;
  }
  if (look.fill !== undefined && (look.fill === NO_FILL || isColour(look.fill))) {
    said.fill = look.fill;
  }
  if (look.route !== undefined && ROUTES.includes(look.route)) {
    said.route = look.route;
  }
  if (look.begin !== undefined && LINE_ENDS.includes(look.begin)) {
    said.begin = look.begin;
  }
  if (look.end !== undefined && LINE_ENDS.includes(look.end)) {
    said.end = look.end;
  }
  if (look.font !== undefined && FONTS.includes(look.font)) {
    said.font = look.font;
  }
  if (look.textSize !== undefined && Number.isFinite(look.textSize)) {
    const size = tenth(look.textSize);
    if (size >= TEXT_SIZE_RANGE[0] && size <= TEXT_SIZE_RANGE[1]) {
      said.textSize = size;
    }
  }
  if (look.weight !== undefined && WEIGHTS.includes(look.weight)) {
    said.weight = look.weight;
  }
  if (look.italic !== undefined && typeof look.italic === 'boolean') {
    said.italic = look.italic;
  }
  if (look.align !== undefined && ALIGNS.includes(look.align)) {
    said.align = look.align;
  }
  if (look.textColour !== undefined && isColour(look.textColour)) {
    said.textColour = look.textColour;
  }
  return said;
}
/* a stroke as its file holds it, in the order of its keys: what has its default is not said, and a brush alone has
   the width at each of its points */
export function strokeOf(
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
  if (of.rotation) {
    stroke.rotation = of.rotation;
  }
  if (look.pen && look.pen !== DEFAULTS.pen) {
    stroke.pen = look.pen;
  }
  if (look.dash && look.dash !== DEFAULTS.dash) {
    stroke.dash = look.dash;
  }
  if (look.size !== undefined && look.size !== DEFAULTS.size) {
    stroke.size = look.size;
  }
  if (look.colour && look.colour !== DEFAULTS.colour) {
    stroke.colour = look.colour;
  }
  if (widths && stroke.pen === 'brush') {
    stroke.widths = widths;
  }
  /* the streams are the last of a stroke's line */
  const { points, widths: wide, ...first } = stroke;
  return wide ? { ...first, points, widths: wide } : { ...first, points };
}

/* The highest place in the order there is and one, or the lowest and one less: a drawing without objects has
   neither, and what is first in it lies at 1, or at -1. */
export function orderOf(doc: ScribblesDocument, under: boolean): number {
  if (!doc.objects.length) {
    return under ? -1 : 1;
  }
  let [lowest, highest] = [Infinity, -Infinity];
  for (const { order } of doc.objects) {
    if (order < lowest) {
      lowest = order;
    }
    if (order > highest) {
      highest = order;
    }
  }
  return under ? lowest - 1 : highest + 1;
}

/* A stroke is drawn: it lies over everything, or under everything when a highlighter drew it, and is kept as the
   smallest box around the places the pen was at and those places counted from it, each once where the pen stood
   still. One place is a dot. Places that are no numbers are no stroke. */
export function addStroke(doc: ScribblesDocument, drawn: Drawn, make?: () => string): ScribblesDocument {
  const { points } = drawn;
  if (points.length < 2 || points.length % 2 || !points.every(value => Number.isFinite(value))) {
    return doc;
  }
  const look = allowed(drawn);
  const box = boxed(points);
  const brushed = look.pen === 'brush' && drawn.widths?.length === points.length / 2 ? drawn.widths : undefined;
  const places: number[] = [];
  const widths: number[] = [];
  for (let i = 0; i < box.points.length; i += 2) {
    const last = places.length - 2;
    if (i && box.points[i] === places[last] && box.points[i + 1] === places[last + 1]) {
      continue;
    }
    places.push(nth(box.points, i), nth(box.points, i + 1));
    if (!brushed) {
      continue;
    }
    const width = Number.isFinite(brushed[i / 2]) ? nth(brushed, i / 2) : 1;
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
  if (!of || !Number.isFinite(x) || !Number.isFinite(y)) {
    return { doc, ids: [] };
  }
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
