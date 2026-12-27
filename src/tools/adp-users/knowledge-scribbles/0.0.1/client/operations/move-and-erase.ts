/* Moving, sizing, turning and erasing objects, and the texts on them. */
import {
  DEFAULTS,
  type ScribblesDocument,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesStroke,
  type ScribblesText,
  TEXT_SIZE_RANGE,
} from '../../document';
import { type Measure, type Scaling, isLabel, left, rubbed, sized } from '../geometry/erased';
import { changed, holding, lineOf, rewritten, settled } from './looks-and-lines';
import { type Box, tenth } from '../geometry/traced';
import { moved, scaledBy, turnedBy } from '../geometry/touched';
import { type Among, amongOf, anchorUnder } from '../geometry';
import { type Added, type Look, type TextLook, allowed, objectId, orderOf, strokeOf } from './shapes';
import { present } from '../../../../../../core/platform/present';

/* A line that is moved, scaled or turned with what is selected: an end that is on a shape that is not selected stays
   on it, as it was written; a loose end, and one whose shape goes along, is where the change put it. A line both of
   whose ends stay is the line it was. */
function held(line: ScribblesLine, next: ScribblesLine, named: ReadonlySet<string>): ScribblesLine {
  const stays = (end: ScribblesEnd): boolean => end.object !== undefined && !named.has(end.object);
  const [from, to] = [stays(line.from), stays(line.to)];
  if (from && to) {
    return line;
  }
  return from || to ? { ...next, from: from ? line.from : next.from, to: to ? line.to : next.to } : next;
}
const together = (
  doc: ScribblesDocument,
  ids: readonly string[],
  by: (object: ScribblesObject) => ScribblesObject,
  measure?: Measure,
): ScribblesDocument => {
  const named = new Set(ids);
  return changed(doc, ids, object => {
    if (measure && isLabel(object)) {
      return relabelled(object, by(sized(object, measure)) as ScribblesText, measure);
    }
    const next = by(object);
    /* a memo whose box is another one is as high as its text needs in it */
    if (measure && next.type === 'text' && next !== object) {
      return holding(next, measure);
    }
    return object.type === 'line' && next.type === 'line' && next !== object ? held(object, next, named) : next;
  });
};
/* A label after it was moved, turned or scaled as large as it measures (research R14): where a scaling made its box
   another size its letters are as much larger or smaller, by what its height was scaled by or, where that stayed, its
   width, since a text is not stretched; never smaller or larger than a file holds. It lies about the middle the
   change gave it, as large as it measures then, and says no size: a label is as large as its text. */
function relabelled(label: ScribblesText, next: ScribblesText, measure: Measure): ScribblesText {
  const [wide, high] = measure(label);
  const [width, height] = [next.width ?? 0, next.height ?? 0];
  const by = high > 0 && tenth(height) !== tenth(high) ? height / high : wide > 0 ? width / wide : 1;
  const { width: _width, height: _height, textSize: was = DEFAULTS.textSize, ...rest } = next;
  const textSize = tenth(Math.min(TEXT_SIZE_RANGE[1], Math.max(TEXT_SIZE_RANGE[0], was * by)));
  const said = { ...rest, ...(textSize === DEFAULTS.textSize ? {} : { textSize }) };
  let [x, y] = [next.x, next.y];
  if (textSize !== was) {
    const [toWidth, toHeight] = measure(said);
    [x, y] = [tenth(next.x + width / 2 - toWidth / 2), tenth(next.y + height / 2 - toHeight / 2)];
  }
  const same = x === label.x && y === label.y && textSize === (label.textSize ?? DEFAULTS.textSize);
  return same && (next.rotation ?? 0) === (label.rotation ?? 0) ? label : { ...said, x, y };
}

/* What is selected is moved by so much (FR-029): every named object, of any type, together. An end of a line that is
   on a shape that is not moved stays on it. */
export const move = (doc: ScribblesDocument, ids: readonly string[], dx: number, dy: number): ScribblesDocument =>
  together(doc, ids, object => moved(object, dx, dy));

/* What is selected is scaled together, as a handle of its frame asks (FR-029; scaling in geometry.ts). A
   label is scaled as large as measure says it is, and has letters of another size afterwards; without a measure it
   is a place that is scaled. */
export const scale = (
  doc: ScribblesDocument,
  ids: readonly string[],
  by: Scaling,
  measure?: Measure,
): ScribblesDocument => together(doc, ids, object => scaledBy(object, by.across, by.down, by.about, by.turn), measure);

/* in what steps a turn goes where steps are asked for, in degrees */
const TURN_STEP = 15;
/* What is selected is turned together about a place, by so many degrees clockwise (FR-029): in steps of fifteen
   where that is asked, to the nearest of them. A label turns about the middle of what measure says it is. */
export function turn(
  doc: ScribblesDocument,
  ids: readonly string[],
  degrees: number,
  about: readonly [number, number],
  steps = false,
  measure?: Measure,
): ScribblesDocument {
  const by = steps ? Math.round(degrees / TURN_STEP) * TURN_STEP : tenth(degrees);
  return by ? together(doc, ids, object => turnedBy(object, by, about), measure) : doc;
}

/* an end of a line as it is once the shape it was attached to is gone: loose, where its anchor point was then */
function loosened(end: ScribblesEnd, gone: ReadonlySet<string>, among: Among): ScribblesEnd {
  if (end.object === undefined || !gone.has(end.object)) {
    return end;
  }
  const { x, y } = anchorUnder(end, among) ?? end;
  return { x, y };
}
/* The objects that are named are taken out (FR-031); the others are the objects they were, in their order. A line
   that stays and was attached to a shape that goes has that end loose, in the same step: no end names a shape the
   document does not hold. */
export function remove(doc: ScribblesDocument, ids: readonly string[]): ScribblesDocument {
  const gone = new Set(ids);
  if (!doc.objects.some(object => gone.has(object.id))) {
    return doc;
  }
  const among = amongOf(doc.objects);
  const objects = doc.objects
    .filter(object => !gone.has(object.id))
    .map(object => {
      if (object.type !== 'line') {
        return object;
      }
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
  if (!dragged(path, radius)) {
    return doc;
  }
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
  if (!dragged(path, radius)) {
    return doc;
  }
  const added: ScribblesStroke[] = [];
  let cut = false as boolean;
  const objects = doc.objects.flatMap((object): ScribblesObject[] => {
    if (object.type !== 'stroke') {
      return [object];
    }
    const parts = left(object, path, radius);
    if (!parts) {
      return [object];
    }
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

/* ---- texts (research R14) --------------------------------------------------------------------------------------- */

/* What was typed, as a file holds it: plain lines that end in a line feed, without what trails the last of them. A
   text of spaces and line ends alone says nothing. */
const typed = (text: string): string => text.replace(/\r\n?/g, '\n').trimEnd();
/* how a label or a memo is written, of what a look says: what is the default is not said, and a label has no fill */
function writtenAs(look: Look, memo: boolean): Partial<ScribblesText> {
  const { font, textSize, weight, italic, align, colour, fill } = allowed(look);
  return {
    ...(memo && fill !== undefined && fill !== DEFAULTS.fill ? { fill } : {}),
    ...(font !== undefined && font !== DEFAULTS.font ? { font } : {}),
    ...(textSize !== undefined && textSize !== DEFAULTS.textSize ? { textSize } : {}),
    ...(weight !== undefined && weight !== DEFAULTS.weight ? { weight } : {}),
    ...(italic ? { italic: true as const } : {}),
    ...(align !== undefined && align !== 'left' ? { align } : {}),
    ...(colour !== undefined && colour !== DEFAULTS.colour ? { colour } : {}),
  };
}
/* A label is typed at a place (FR-032): it says what was typed, lies over all others with its corner there, and is
   as large as its text, so it says no size. Of how it is written it says what is not the default. A text that says
   nothing and a place that is none add nothing. */
export function addLabel(
  doc: ScribblesDocument,
  [x, y]: readonly [number, number],
  text: string,
  look: TextLook = {},
  make?: () => string,
): Added {
  const says = typed(text);
  if (!says || !Number.isFinite(x) || !Number.isFinite(y)) {
    return { doc, ids: [] };
  }
  const label: ScribblesText = {
    id: objectId(doc.objects, make),
    type: 'text',
    order: orderOf(doc, false),
    x: tenth(x),
    y: tenth(y),
    text: says,
    ...writtenAs(look, false),
  };
  return { doc: { ...doc, objects: [...doc.objects, label] }, ids: [label.id] };
}
/* A memo is typed into a box that was drawn (FR-032): its text wraps in the box, and it has a background, which can
   be none. Where what it says needs more lines than the box is high, the box is as high as they are, by what measure
   says. A text that says nothing and a box without a place or a size add nothing. */
export function addMemo(
  doc: ScribblesDocument,
  box: Box,
  text: string,
  look: TextLook = {},
  make?: () => string,
  measure?: Measure,
): Added {
  const says = typed(text);
  const numbers = [box.x, box.y, box.width, box.height].every(value => Number.isFinite(value));
  if (!says || !numbers || !(box.width > 0) || !(box.height > 0)) {
    return { doc, ids: [] };
  }
  const memo: ScribblesText = holding(
    {
      id: objectId(doc.objects, make),
      type: 'text',
      order: orderOf(doc, false),
      form: 'memo',
      x: tenth(box.x),
      y: tenth(box.y),
      width: tenth(box.width),
      height: tenth(box.height),
      text: says,
      ...writtenAs(look, true),
    },
    measure,
  );
  return { doc: { ...doc, objects: [...doc.objects, memo] }, ids: [memo.id] };
}
/* What an object says is changed (FR-034, FR-035). A label or a memo that is left saying nothing is taken out, a
   memo is as high as its text needs afterwards, never lower than it was, and a label begins where it began. A shape and a connection line carry a
   text of their own, and without it they have nothing of how it was written either, as their file holds none of it
   then. A stroke carries no text. The text it had changes nothing. */
export function setText(doc: ScribblesDocument, id: string, text: string, measure?: Measure): ScribblesDocument {
  const says = typed(text);
  const object = doc.objects.find(each => each.id === id);
  if (!object || object.type === 'stroke' || (object.text ?? '') === says) {
    return doc;
  }
  if (object.type === 'text') {
    return says ? changed(doc, [id], () => rewritten(object, { ...object, text: says }, measure)) : remove(doc, [id]);
  }
  const { text: _was, font, textSize, weight, italic, align, textColour, ...bare } = object;
  const next = says ? { ...object, text: says } : bare;
  const among = next.type === 'line' ? amongOf(doc.objects) : undefined;
  return changed(doc, [id], () => (next.type === 'line' ? lineOf(settled(next, present(among, 'among'))) : next));
}
