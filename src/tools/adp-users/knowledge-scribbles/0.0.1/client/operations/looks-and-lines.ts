/* Changes of how objects look, and of the lines between them. */
import {
  DEFAULTS,
  type ScribblesDocument,
  type ScribblesEnd,
  type ScribblesLine,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesRoute,
  type ScribblesText,
} from '../../document';
import { type Added, type LineLook, type Look, allowed, objectId, orderOf, strokeOf } from './shapes';
import type { DeepReadonly } from '../../../../../../core/client/common/tool/kit';
import { type Measure, cornered, heightened, isLabel } from '../geometry/erased';
import { type Among, amongOf, anchorUnder } from '../geometry';
import { drop } from '../../../../../../core/platform/drop';
import { type Box, tenth } from '../geometry/traced';
import { knownAs } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/* A drawing with its named objects as by makes them. The objects by leaves are the objects they were, and where it
   leaves all of them the drawing is the one that was handed. */
export function changed(
  doc: ScribblesDocument,
  ids: readonly string[],
  by: (object: ScribblesObject) => ScribblesObject,
): ScribblesDocument {
  if (!ids.length) {
    return doc;
  }
  const named = new Set(ids);
  let any = false as boolean;
  const objects = doc.objects.map(object => {
    if (!named.has(object.id)) {
      return object;
    }
    const next = by(object);
    if (next !== object) {
      any = true;
    }
    return next;
  });
  return any ? { ...doc, objects } : doc;
}

/* how a text is written, in the keys every text has */
const WRITTEN = ['font', 'textSize', 'weight', 'italic', 'align'] as const;
const LOOKS = {
  stroke: ['pen', 'dash', 'size', 'colour'],
  shape: ['dash', 'size', 'colour', 'fill'],
  line: ['route', 'begin', 'end', 'dash', 'size', 'colour'],
  label: ['colour', ...WRITTEN],
  memo: ['colour', 'fill', ...WRITTEN],
} as const satisfies Record<string, ReadonlyArray<keyof Look>>;
/* What of a look an object has: a stroke all of a line, a shape and a connection line no pen type, a shape its fill
   beside it, and a label and a memo their colour and how they are written, a memo its background beside them. A
   shape and a line that carry a text have how it is written and its colour as well; without a text they have none
   of it, as a file holds none of it then. */
function looksOf(object: DeepReadonly<ScribblesObject>): ReadonlyArray<keyof Look> {
  if (object.type === 'text') {
    return LOOKS[object.form ?? DEFAULTS.form];
  }
  if (object.type === 'stroke' || !object.text) {
    return LOOKS[object.type];
  }
  return [...LOOKS[object.type], ...WRITTEN, 'textColour'];
}
/* What a key of a look holds where the file does not say: a line begins as it ends, with nothing; a text is upright
   and written from the left, and the one a shape or a line carries from its middle, in the colour of ink. */
function defaultOf(key: keyof Look, object: DeepReadonly<ScribblesObject>): Look[keyof Look] {
  if (key === 'italic') {
    return false;
  }
  if (key === 'align') {
    return object.type === 'text' ? 'left' : 'centre';
  }
  if (key === 'textColour') {
    return DEFAULTS.colour;
  }
  return DEFAULTS[key === 'begin' ? 'end' : key];
}
/* what the objects of a selection have of a look: the keys any of them has, and of each the value where all that
   have it have the same one, said or as its default. A key they differ in is named and has no value. */
export interface SharedLook {
  has: Array<keyof Look>;
  look: Look;
}
const LOOK_KEYS = ['pen', 'route', 'begin', 'end', 'dash', 'size', 'colour', 'fill', ...WRITTEN, 'textColour'] as const;
/* What the objects with these ids have in common in their look, as the toolbar shows it. */
export function sharedLook(doc: DeepReadonly<ScribblesDocument>, ids: readonly string[]): SharedLook {
  const named = new Set(ids);
  const objects = doc.objects.filter(object => named.has(object.id)).map(object => ({ object, has: looksOf(object) }));
  const has = LOOK_KEYS.filter(key => objects.some(each => each.has.includes(key)));
  const look: Record<string, unknown> = {};
  for (const key of has) {
    const values = new Set(
      objects
        .filter(each => each.has.includes(key))
        .map(({ object }) => (object as Look)[key] ?? defaultOf(key, object)),
    );
    if (values.size === 1) {
      [look[key]] = values;
    }
  }
  return { has, look: look };
}
/* The objects that are named get another pen type, stroke type, size, colour or fill, and a text another font, size
   of its letters, weight, alignment, or is italic or upright (FR-014, FR-017, FR-030, FR-033): each what it has of
   them, and only what is said changes; their points, their box and their place in the order are left. A stroke that
   is no brush any more has no widths. A value that is the default is not said. A label and a memo that are written
   otherwise are as large as measure says afterwards (rewritten). */
export function setLook(
  doc: ScribblesDocument,
  ids: readonly string[],
  look: Look,
  measure?: Measure,
): ScribblesDocument {
  const to = allowed(look);
  if (!Object.keys(to).length) {
    return doc;
  }
  let among: Among | undefined;
  return changed(doc, ids, object => {
    const has = looksOf(object).filter(key => to[key] !== undefined);
    const was = object as Look;
    if (has.every(key => (was[key] ?? defaultOf(key, object)) === to[key])) {
      return object;
    }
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
    for (const key of has) {
      if (to[key] === defaultOf(key, object)) {
        drop(next, key);
      } else {
        next[key] = to[key];
      }
    }
    if (object.type === 'text') {
      return rewritten(object, knownAs(next), measure);
    }
    if (object.type !== 'line') {
      return knownAs(next);
    }
    /* a line that is no curve any more has no bend, and a line that is written says where its ends are now */
    if ((next.route ?? DEFAULTS.route) !== 'curve') {
      delete next.bend;
    }
    return lineOf(settled(knownAs<ScribblesLine>(next), (among ??= amongOf(doc.objects))));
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
export function settled<T extends DeepReadonly<ScribblesLine>>(line: T, among: Among): T {
  const [from, to] = [endOf(line.from, among), endOf(line.to, among)];
  return sameEnd(from, line.from) && sameEnd(to, line.to) ? line : { ...line, from, to };
}
/* a line as its file holds it, in the order of its keys: what has its default is not said */
export function lineOf(line: ScribblesLine): ScribblesLine {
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
  if (!somewhere(from, among) || !somewhere(to, among)) {
    return { doc, ids: [] };
  }
  const ends = [endOf(from, among), endOf(to, among)];
  if (nth(ends, 0).x === nth(ends, 1).x && nth(ends, 0).y === nth(ends, 1).y) {
    return { doc, ids: [] };
  }
  const { route, begin, end, dash, size, colour } = allowed(look);
  const line = lineOf({
    id: objectId(doc.objects, make),
    type: 'line',
    order: orderOf(doc, false),
    route,
    from: nth(ends, 0),
    to: nth(ends, 1),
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
    if (object.type !== 'line' || !somewhere(end, among)) {
      return object;
    }
    const now = settled({ ...object, [which]: endOf(end, among) }, among);
    if (now.from.x === now.to.x && now.from.y === now.to.y) {
      return object;
    }
    return sameEnd(now.from, object.from) && sameEnd(now.to, object.to) ? object : now;
  });
}
/* The handle of a curve is put elsewhere: its place counted from the middle between the ends of the line, or no
   place, for a curve that bends as its ends say. A line that is no curve has no bend. */
export function setBend(doc: ScribblesDocument, id: string, bend?: readonly [number, number]): ScribblesDocument {
  const among = amongOf(doc.objects);
  return changed(doc, [id], object => {
    if (object.type !== 'line' || (object.route ?? DEFAULTS.route) !== 'curve') {
      return object;
    }
    const to =
      bend && Number.isFinite(bend[0]) && Number.isFinite(bend[1]) ? [tenth(bend[0]), tenth(bend[1])] : undefined;
    if (to?.[0] === object.bend?.[0] && to?.[1] === object.bend?.[1]) {
      return object;
    }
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
/* a memo as high as what it says needs, where that is higher than it is and somebody measures it */
export function holding(memo: ScribblesText, measure?: Measure): ScribblesText {
  return measure && memo.width !== undefined && memo.height !== undefined
    ? heightened(memo as ScribblesText & Box, measure(memo, memo.width)[1])
    : memo;
}
/* A label or a memo after what it says or how it is written changed, by what the caller measures with: a memo is as
   high as its text needs, and a label that is turned has the corner its first line starts at where it was drawn, so
   that it begins where it began. Without a measure nobody knows how large it is, and it is as it says. */
export function rewritten(was: ScribblesText, next: ScribblesText, measure?: Measure): ScribblesText {
  if (!measure) {
    return next;
  }
  if (!isLabel(next)) {
    return holding(next, measure);
  }
  if (!next.rotation) {
    return next;
  }
  const [wide, high] = measure(was);
  const [width, height] = measure(next);
  const turned = { x: next.x, y: next.y, width: tenth(wide), height: tenth(high), rotation: next.rotation };
  const { x, y } = cornered(turned, width, height);
  return x === next.x && y === next.y ? next : { ...next, x, y };
}
