/* The file of a Scribbles document (project-format.md): one `<name>.adp` that holds what identifies the document
   (identity.ts) and every object on its surface, each on a line of its own, read from its text and written back. A
   drawing is written in one form: a file in that form that is read and written again is the same text, and a change
   differs in the lines of what changed and in no other.

   A drawing can be large, and is read after every change of it. So a line in the form the writer writes is read here,
   line by line: its streams of numbers without the YAML reader, and the rest of the line with it. A line that was read
   or written before gives the object it gave then, the same one, by which whoever draws knows that it did not change.
   A file in another layout of YAML is read whole. Nothing here reads a disk. */
import { isScalar, LineCounter, parseDocument, type Node } from 'yaml';
import {
  ALIGNS,
  COLOUR_VALUE,
  DASHES,
  DEFAULTS,
  FONTS,
  LINE_ENDS,
  NO_FILL,
  OBJECT_ID,
  OBJECT_TYPES,
  PALETTE,
  PENS,
  ROUTES,
  SIZE_RANGE,
  TEXT_FORMS,
  TEXT_SIZE_RANGE,
  WEIGHTS,
  WIDTH_RANGE,
} from './values';
import type {
  ScribblesDocument,
  ScribblesEnd,
  ScribblesLine,
  ScribblesObject,
  ScribblesShape,
  ScribblesStroke,
  ScribblesText,
  ScribblesWords,
} from '../document';
import {
  IDENTITY,
  identityLines,
  identityOf,
  type DocumentIdentity,
} from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import {
  fail,
  flag,
  list as listed,
  number,
  once,
  pairsOf,
  quoted,
  text,
  Unreadable,
  word,
} from '../../../../ide/ide-settings/0.0.1/disk/public';
import type { DiskForm } from '../../../../../core/platform/disk';

/* what a file read as: what identifies the document and the drawing; or why it cannot be read */
export type ScribblesRead = { identity: DocumentIdentity; drawing: ScribblesDocument } | { error: string };

/* ---- the lines that were read or written before ------------------------------------------------------------- */

/* the object a line read as, by the text of the line, for as many lines as a few large drawings have */
const KEPT = 60000;
const OBJECTS = new Map<string, ScribblesObject>();
/* the line an object is written as */
const LINES = new WeakMap<ScribblesObject, string>();
function keep(line: string, object: ScribblesObject): void {
  if (OBJECTS.size >= KEPT) {
    let drop = KEPT / 2;
    for (const key of OBJECTS.keys()) {
      if (!drop--) {
        break;
      }
      OBJECTS.delete(key);
    }
  }
  OBJECTS.set(line, object);
}

/* ---- reading ------------------------------------------------------------------------------------------------- */

type Keys = Map<string, Node | null>;
const COMMON = ['id', 'type', 'order'] as const;
const BOX = ['x', 'y', 'width', 'height', 'rotation'] as const;
const WORDS = ['text', 'font', 'textSize', 'weight', 'italic', 'align'] as const;
const KEYS: Record<ScribblesObject['type'], readonly string[]> = {
  stroke: [...COMMON, ...BOX, 'pen', 'dash', 'size', 'colour', 'points', 'widths'],
  shape: [...COMMON, ...BOX, 'primitive', 'fill', 'size', 'dash', 'colour', ...WORDS, 'textColour'],
  line: [...COMMON, 'route', 'from', 'to', 'begin', 'end', 'bend', 'size', 'dash', 'colour', ...WORDS, 'textColour'],
  text: [...COMMON, ...BOX, 'form', 'fill', ...WORDS, 'colour'],
};
const EVERY = [...new Set(Object.values(KEYS).flat())];
const ID = OBJECT_ID;
/* a tenth is as fine as a place, a size and a point are kept */
const tenth = (value: number): number => {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
};
/* how far a point may lie outside its box and still be a rounding of a point on it */
const SLACK = 0.05;

const oneOf = <T extends string>(node: Node | null | undefined, what: string, known: readonly T[]): T => {
  const value = text(node, what);
  return (known as readonly string[]).includes(value)
    ? (value as T)
    : fail(`${what} is "${value}", and is one of ${known.join(', ')}.`);
};
const within = (node: Node | null | undefined, what: string, [least, most]: readonly [number, number]): number => {
  const value = number(node, what);
  return value >= least && value <= most
    ? value
    : fail(`${what} is ${value}, and is at least ${least} and at most ${most}.`);
};
const colourOf = (node: Node | null | undefined, what: string, orNone = false): string => {
  const value = text(node, what);
  return (PALETTE as readonly string[]).includes(value) || COLOUR_VALUE.test(value) || (orNone && value === NO_FILL)
    ? value
    : fail(
        `${what} is "${value}", and is one of ${PALETTE.join(', ')}${orNone ? `, ${NO_FILL}` : ''} or a value as "#rrggbb" in lower case.`,
      );
};
/* a stream: the numbers of a list, as the YAML reader gives them or as the text between its brackets */
const streamOf = (found: Keys, streams: Record<string, string> | undefined, key: string, what: string): number[] => {
  const of = `${what}, ${key}`;
  const numbers =
    streams && Object.hasOwn(streams, key)
      ? streams[key]
          .split(',')
          .map(part => part.trim())
          .filter((part, _index, all) => part !== '' || all.length > 1)
          .map(part => (A_NUMBER.test(part) ? Number(part) : fail(`${of} is not a list of numbers.`)))
      : listed(found.get(key), of).map(item =>
          isScalar(item) && typeof item.value === 'number' && Number.isFinite(item.value)
            ? item.value
            : fail(`${of} is not a list of numbers.`),
        );
  return numbers.map(tenth);
};
const A_NUMBER = /^-?\d+(\.\d+)?$/;

/* the keys of a box: its corner always, its size where the object has one, and how far it is turned */
function boxOf(
  found: Keys,
  what: string,
  sized: boolean,
): { x: number; y: number; width?: number; height?: number; rotation?: number } {
  const box: ReturnType<typeof boxOf> = {
    x: tenth(number(found.get('x'), `${what}, x`)),
    y: tenth(number(found.get('y'), `${what}, y`)),
  };
  for (const side of ['width', 'height'] as const) {
    if (!sized) {
      if (found.has(side)) {
        fail(`${what} has a ${side}, which a label does not have: it is as large as its text.`);
      }
      continue;
    }
    const value = tenth(number(found.get(side), `${what}, ${side}`));
    if (value < 0) {
      fail(`${what}, ${side} is ${value}, and is 0 or more.`);
    }
    box[side] = value;
  }
  if (found.has('rotation')) {
    const rotation = tenth(number(found.get('rotation'), `${what}, rotation`));
    if (rotation <= -180 || rotation > 180) {
      fail(`${what}, rotation is ${rotation}, and is more than -180 and at most 180.`);
    }
    if (rotation !== 0) {
      box.rotation = rotation;
    }
  }
  return box;
}
/* how a line is drawn: its size, its stroke type and its colour, where they are not the default */
function lookOf(found: Keys, what: string): { size?: number; dash?: ScribblesStroke['dash']; colour?: string } {
  const look: ReturnType<typeof lookOf> = {};
  if (found.has('size')) {
    const size = within(found.get('size'), `${what}, size`, SIZE_RANGE);
    if (size !== DEFAULTS.size) {
      look.size = size;
    }
  }
  if (found.has('dash')) {
    const dash = oneOf(found.get('dash'), `${what}, dash`, DASHES);
    if (dash !== DEFAULTS.dash) {
      look.dash = dash;
    }
  }
  if (found.has('colour')) {
    const colour = colourOf(found.get('colour'), `${what}, colour`);
    if (colour !== DEFAULTS.colour) {
      look.colour = colour;
    }
  }
  return look;
}
/* the text of an object and how it is written; own is true for the text a shape and a line carry of their own */
function wordsOf(found: Keys, what: string, own: boolean): ScribblesWords {
  const words: ScribblesWords = {};
  if (found.has('text')) {
    words.text = text(found.get('text'), `${what}, text`);
    if (!words.text) {
      fail(`${what}, text is empty; an object without a text has no text.`);
    }
  } else {
    const without = [...WORDS, 'textColour'].find(key => found.has(key));
    if (without) {
      fail(`${what} has ${without} and no text.`);
    }
    return words;
  }
  if (found.has('font')) {
    const font = oneOf(found.get('font'), `${what}, font`, FONTS);
    if (font !== DEFAULTS.font) {
      words.font = font;
    }
  }
  if (found.has('textSize')) {
    const size = within(found.get('textSize'), `${what}, textSize`, TEXT_SIZE_RANGE);
    if (size !== DEFAULTS.textSize) {
      words.textSize = size;
    }
  }
  if (found.has('weight')) {
    const weight = oneOf(found.get('weight'), `${what}, weight`, WEIGHTS);
    if (weight !== DEFAULTS.weight) {
      words.weight = weight;
    }
  }
  if (found.has('italic') && flag(found.get('italic'), `${what}, italic`)) {
    words.italic = true;
  }
  if (found.has('align')) {
    const align = oneOf(found.get('align'), `${what}, align`, ALIGNS);
    if (align !== (own ? 'centre' : 'left')) {
      words.align = align;
    }
  }
  if (own && found.has('textColour')) {
    const colour = colourOf(found.get('textColour'), `${what}, textColour`);
    if (colour !== DEFAULTS.colour) {
      words.textColour = colour;
    }
  }
  return words;
}
function endOf(node: Node | null | undefined, what: string): ScribblesEnd {
  if (node == null) {
    fail(`${what} is not there: a line has two ends.`);
  }
  const found = once(pairsOf(node, what), what, ['object', 'anchor', 'x', 'y']);
  const end: ScribblesEnd = {
    x: tenth(number(found.get('x'), `${what}, x`)),
    y: tenth(number(found.get('y'), `${what}, y`)),
  };
  if (found.has('object') !== found.has('anchor')) {
    fail(`${what} names an object and an anchor point, or neither.`);
  }
  if (found.has('object')) {
    end.object = text(found.get('object'), `${what}, object`);
    end.anchor = text(found.get('anchor'), `${what}, anchor`);
  }
  return end;
}

/* one object, from the keys of its line; streams holds the streams of a line that were taken out of it as text */
function objectOf(
  pairs: Array<[string, Node | null]>,
  what: string,
  streams?: Record<string, string>,
): ScribblesObject {
  const all = once(pairs, what, EVERY);
  const type = oneOf(all.get('type'), `${what}, type`, OBJECT_TYPES);
  for (const key of [...all.keys(), ...Object.keys(streams ?? {})]) {
    if (!KEYS[type].includes(key)) {
      fail(`${what} has the key "${key}", which a ${NAMED[type]} does not have.`);
    }
  }
  const id = text(all.get('id'), `${what}, id`);
  if (!ID.test(id)) {
    fail(`${what}, id is "${id}", and is 25 characters of 0-9 and a-z.`);
  }
  const order = number(all.get('order'), `${what}, order`);
  if (!Number.isInteger(order)) {
    fail(`${what}, order is ${order}, and is a whole number.`);
  }
  const has = (key: string): boolean => all.has(key) || (!!streams && Object.hasOwn(streams, key));
  if (type === 'stroke') {
    const box = boxOf(all, what, true) as Required<Pick<ScribblesStroke, 'x' | 'y' | 'width' | 'height'>>;
    const stroke: ScribblesStroke = { id, type, order, ...box, points: [] };
    if (all.has('pen')) {
      const pen = oneOf(all.get('pen'), `${what}, pen`, PENS);
      if (pen !== DEFAULTS.pen) {
        stroke.pen = pen;
      }
    }
    Object.assign(stroke, lookOf(all, what));
    if (!has('points')) {
      fail(`${what} has no points: a stroke is the places the pen was at.`);
    }
    stroke.points = streamOf(all, streams, 'points', what);
    if (stroke.points.length < 2 || stroke.points.length % 2) {
      fail(`${what}, points holds ${stroke.points.length} numbers, and is an even count of at least two.`);
    }
    stroke.points.forEach((value, index) => {
      const most = index % 2 ? stroke.height : stroke.width;
      if (value < -SLACK || value > most + SLACK) {
        fail(`${what}, points holds ${value}, which lies outside the box of the stroke (0 to ${most}).`);
      }
    });
    if (has('widths')) {
      if ((stroke.pen ?? DEFAULTS.pen) !== 'brush') {
        fail(`${what} has widths, which only a brush has.`);
      }
      stroke.widths = streamOf(all, streams, 'widths', what);
      if (stroke.widths.length !== stroke.points.length / 2) {
        fail(`${what}, widths holds ${stroke.widths.length} numbers for ${stroke.points.length / 2} points.`);
      }
      for (const value of stroke.widths) {
        if (value < WIDTH_RANGE[0] || value > WIDTH_RANGE[1]) {
          fail(`${what}, widths holds ${value}, and each is at least ${WIDTH_RANGE[0]} and at most ${WIDTH_RANGE[1]}.`);
        }
      }
    }
    return stroke;
  }
  if (type === 'shape') {
    const box = boxOf(all, what, true) as Required<Pick<ScribblesShape, 'x' | 'y' | 'width' | 'height'>>;
    const shape: ScribblesShape = {
      id,
      type,
      order,
      ...box,
      primitive: text(all.get('primitive'), `${what}, primitive`),
    };
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(shape.primitive)) {
      fail(`${what}, primitive is "${shape.primitive}", and names a primitive as <group>/<id>.`);
    }
    if (all.has('fill')) {
      const fill = colourOf(all.get('fill'), `${what}, fill`, true);
      if (fill !== DEFAULTS.fill) {
        shape.fill = fill;
      }
    }
    return Object.assign(shape, lookOf(all, what), wordsOf(all, what, true));
  }
  if (type === 'line') {
    const line: ScribblesLine = {
      id,
      type,
      order,
      from: endOf(all.get('from'), `${what}, from`),
      to: endOf(all.get('to'), `${what}, to`),
    };
    if (all.has('route')) {
      const route = oneOf(all.get('route'), `${what}, route`, ROUTES);
      if (route !== DEFAULTS.route) {
        line.route = route;
      }
    }
    for (const key of ['begin', 'end'] as const) {
      if (all.has(key)) {
        const end = oneOf(all.get(key), `${what}, ${key}`, LINE_ENDS);
        if (end !== DEFAULTS.end) {
          line[key] = end;
        }
      }
    }
    if (all.has('bend')) {
      const bend = listed(all.get('bend'), `${what}, bend`).map(item => tenth(number(item, `${what}, bend`)));
      if (bend.length !== 2) {
        fail(`${what}, bend holds ${bend.length} numbers, and is a place: [x, y].`);
      }
      line.bend = [bend[0], bend[1]];
    }
    return Object.assign(line, lookOf(all, what), wordsOf(all, what, true));
  }
  const form = all.has('form') ? oneOf(all.get('form'), `${what}, form`, TEXT_FORMS) : DEFAULTS.form;
  const words = wordsOf(all, what, false);
  const says = words.text ?? fail(`${what} has no text: a label and a memo say something.`);
  const label: ScribblesText = { id, type, order, ...boxOf(all, what, form === 'memo'), ...words, text: says };
  if (form !== DEFAULTS.form) {
    label.form = form;
  }
  if (all.has('fill')) {
    if (form !== 'memo') {
      fail(`${what} has a fill, which only a memo has.`);
    }
    const fill = colourOf(all.get('fill'), `${what}, fill`, true);
    if (fill !== DEFAULTS.fill) {
      label.fill = fill;
    }
  }
  if (all.has('colour')) {
    const colour = colourOf(all.get('colour'), `${what}, colour`);
    if (colour !== DEFAULTS.colour) {
      label.colour = colour;
    }
  }
  return label;
}
const NAMED: Record<ScribblesObject['type'], string> = {
  stroke: 'stroke',
  shape: 'shape',
  line: 'connection line',
  text: 'text',
};

/* the streams of a line in the writer's form, and the line without them */
const STREAM = /, (points|widths): \[([^\][{}]*)\]/g;
/* an object's line as the writer writes it, read without the YAML reader where it holds numbers alone */
function lineOf(line: string, at: number): ScribblesObject {
  const kept = OBJECTS.get(line);
  if (kept) {
    return kept;
  }
  const what = `Line ${at}`;
  const streams: Record<string, string> = {};
  /* the streams are the last of a line, after every text it holds: what is between quotes is never taken for one */
  const texts = line.lastIndexOf('"') + 1;
  const rest =
    line.slice(4, Math.max(4, texts)) +
    line.slice(Math.max(4, texts)).replace(STREAM, (_all, key: string, numbers: string) => {
      if (Object.hasOwn(streams, key)) {
        fail(`${what} has the key "${key}" twice.`);
      }
      streams[key] = numbers;
      return '';
    });
  const document = parseDocument(rest, { uniqueKeys: false, schema: 'core', version: '1.2' });
  if (document.errors.length) {
    fail(`${what} is not YAML: ${document.errors[0].message.split('\n')[0]}`);
  }
  const object = Object.freeze(objectOf(pairsOf(document.contents, what), what, streams));
  keep(line, object);
  return object;
}

/* the objects of a drawing as its lines gave them: the same line twice is one object, two different lines with one
   id are an error, and an end of a line that names what is not a shape of the drawing is loose where it last was */
function drawingOf(read: Array<{ object: ScribblesObject; line: number }>): ScribblesDocument {
  const seen = new Map<string, { line: number; object: ScribblesObject }>();
  const objects: ScribblesObject[] = [];
  for (const { object, line } of read) {
    const earlier = seen.get(object.id);
    if (earlier) {
      /* what the two hold is written out only here: a drawing of thousands of objects has no id twice */
      if (earlier.object !== object && written(earlier.object) !== written(object)) {
        fail(`The object "${object.id}" is there twice, on lines ${earlier.line} and ${line}; take one of them out.`);
      }
      continue;
    }
    seen.set(object.id, { line, object });
    objects.push(object);
  }
  const shapes = new Set(objects.filter(object => object.type === 'shape').map(object => object.id));
  const loose = (end: ScribblesEnd): ScribblesEnd =>
    end.object === undefined || shapes.has(end.object) ? end : { x: end.x, y: end.y };
  return {
    objects: objects.map(object => {
      if (object.type !== 'line') {
        return object;
      }
      const [from, to] = [loose(object.from), loose(object.to)];
      return from === object.from && to === object.to ? object : Object.freeze({ ...object, from, to });
    }),
  };
}

const OBJECT_LINE = /^ {2}- \{ .* \}$/;
/* a file in the writer's form, line by line; undefined where it is in another layout */
function byLine(source: string): ScribblesRead | undefined {
  const lines = source.split('\n');
  if (lines.pop() !== '') {
    return undefined;
  }
  const first = lines.indexOf('objects:');
  const head = first < 0 ? lines : lines.slice(0, first);
  if (head.some(line => !/^(#|[a-z][A-Za-z]*: \S)/.test(line))) {
    return undefined;
  }
  const body = first < 0 ? [] : lines.slice(first + 1);
  if (body.some(line => line !== 'objects:' && !OBJECT_LINE.test(line))) {
    return undefined;
  }
  const document = parseDocument(head.join('\n'), { uniqueKeys: false, schema: 'core', version: '1.2' });
  if (document.errors.length) {
    return undefined;
  }
  const identity = identityOf(once(pairsOf(document.contents, 'The file'), 'The file', IDENTITY), source);
  const read: Array<{ object: ScribblesObject; line: number }> = [];
  body.forEach((line, index) => {
    if (line !== 'objects:') {
      read.push({ object: lineOf(line, first + 2 + index), line: first + 2 + index });
    }
  });
  return { identity, drawing: drawingOf(read) };
}
/* a file in any layout of YAML, read whole */
function whole(source: string): ScribblesRead {
  const lines = new LineCounter();
  const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2', lineCounter: lines });
  if (document.errors.length) {
    fail(`It is not YAML: ${document.errors[0].message.split('\n')[0]}`);
  }
  const root = document.contents as Node | null;
  if (root == null) {
    fail('It is empty.');
  }
  const pairs = pairsOf(root, 'The file');
  const identity = identityOf(
    once(
      pairs.filter(([key]) => key !== 'objects'),
      'The file',
      IDENTITY,
    ),
    source,
  );
  const read: Array<{ object: ScribblesObject; line: number }> = [];
  for (const [, value] of pairs.filter(([key]) => key === 'objects')) {
    for (const item of value != null && isScalar(value) && value.value === null ? [] : listed(value, 'objects')) {
      const line = lines.linePos(item.range?.[0] ?? 0).line;
      read.push({ object: Object.freeze(objectOf(pairsOf(item, `Line ${line}`), `Line ${line}`)), line });
    }
  }
  return { identity, drawing: drawingOf(read) };
}

/* What a drawing's file holds, from its text. */
export function readScribbles(source: string): ScribblesRead {
  try {
    return byLine(source) ?? whole(source);
  } catch (error) {
    if (error instanceof Unreadable) {
      return { error: error.message };
    }
    throw error;
  }
}

/* ---- writing --------------------------------------------------------------------------------------------------- */

const braces = (parts: Array<string | false | undefined>): string => `{ ${parts.filter(Boolean).join(', ')} }`;
const num = (value: number): string => String(tenth(value));
const colour = (value: string): string => (COLOUR_VALUE.test(value) ? quoted(value) : value);
const boxText = (object: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
}): Array<string | false> => [
  `x: ${num(object.x)}`,
  `y: ${num(object.y)}`,
  object.width !== undefined && `width: ${num(object.width)}`,
  object.height !== undefined && `height: ${num(object.height)}`,
  !!object.rotation && tenth(object.rotation) !== 0 && `rotation: ${num(object.rotation)}`,
];
const lookText = (object: { size?: number; dash?: string; colour?: string }): Array<string | false> => [
  object.size !== undefined && object.size !== DEFAULTS.size && `size: ${num(object.size)}`,
  !!object.dash && object.dash !== DEFAULTS.dash && `dash: ${object.dash}`,
  !!object.colour && object.colour !== DEFAULTS.colour && `colour: ${colour(object.colour)}`,
];
const wordsText = (object: ScribblesWords, own: boolean): Array<string | false> =>
  object.text
    ? [
        `text: ${quoted(object.text)}`,
        !!object.font && object.font !== DEFAULTS.font && `font: ${object.font}`,
        object.textSize !== undefined && object.textSize !== DEFAULTS.textSize && `textSize: ${num(object.textSize)}`,
        !!object.weight && object.weight !== DEFAULTS.weight && `weight: ${object.weight}`,
        !!object.italic && 'italic: true',
        !!object.align && object.align !== (own ? 'centre' : 'left') && `align: ${object.align}`,
        own &&
          !!object.textColour &&
          object.textColour !== DEFAULTS.colour &&
          `textColour: ${colour(object.textColour)}`,
      ]
    : [];
const endText = (end: ScribblesEnd): string =>
  braces([
    end.object !== undefined && `object: ${word(end.object)}`,
    end.object !== undefined && end.anchor !== undefined && `anchor: ${word(end.anchor)}`,
    `x: ${num(end.x)}`,
    `y: ${num(end.y)}`,
  ]);
/* the keys of an object that are written, in their order, between braces */
function written(object: ScribblesObject): string {
  const first = [`id: ${word(object.id)}`, `type: ${object.type}`, `order: ${String(object.order)}`];
  if (object.type === 'stroke') {
    return braces([
      ...first,
      ...boxText(object),
      !!object.pen && object.pen !== DEFAULTS.pen && `pen: ${object.pen}`,
      ...lookText({ dash: object.dash }),
      ...lookText({ size: object.size, colour: object.colour }),
      `points: [${object.points.map(num).join(', ')}]`,
      object.pen === 'brush' && !!object.widths?.length && `widths: [${object.widths.map(num).join(', ')}]`,
    ]);
  }
  if (object.type === 'shape') {
    return braces([
      ...first,
      ...boxText(object),
      `primitive: ${object.primitive}`,
      !!object.fill && object.fill !== DEFAULTS.fill && `fill: ${colour(object.fill)}`,
      ...lookText({ size: object.size }),
      ...lookText({ dash: object.dash, colour: object.colour }),
      ...wordsText(object, true),
    ]);
  }
  if (object.type === 'line') {
    return braces([
      ...first,
      !!object.route && object.route !== DEFAULTS.route && `route: ${object.route}`,
      `from: ${endText(object.from)}`,
      `to: ${endText(object.to)}`,
      !!object.begin && object.begin !== DEFAULTS.end && `begin: ${object.begin}`,
      !!object.end && object.end !== DEFAULTS.end && `end: ${object.end}`,
      !!object.bend && `bend: [${num(object.bend[0])}, ${num(object.bend[1])}]`,
      ...lookText({ size: object.size }),
      ...lookText({ dash: object.dash, colour: object.colour }),
      ...wordsText(object, true),
    ]);
  }
  const memo = object.form === 'memo';
  return braces([
    ...first,
    ...boxText(memo ? object : { x: object.x, y: object.y, rotation: object.rotation }),
    memo && 'form: memo',
    memo && !!object.fill && object.fill !== DEFAULTS.fill && `fill: ${colour(object.fill)}`,
    ...wordsText(object, false),
    ...lookText({ colour: object.colour }),
  ]);
}
/* the line of an object; the one it was written as before, where it is the object it was */
function lineFor(object: ScribblesObject): string {
  let line = LINES.get(object);
  if (line === undefined) {
    line = '  - ' + written(object);
    LINES.set(object, line);
    /* what is read back from this line is this object, where nothing may change it any more */
    if (Object.isFrozen(object)) {
      keep(line, object);
    }
  }
  return line;
}

/* The lines of some objects as a file holds them, for what is copied (research R15). */
export const objectLines = (objects: readonly ScribblesObject[]): string[] => objects.map(lineFor);
/* The objects of such lines, read as the lines of a file are: an end of a line that names a shape that is not among
   them is loose where it last was. Nothing where a line is not what the writer writes, or holds what no object has. */
export function objectsOf(lines: readonly string[]): readonly ScribblesObject[] | undefined {
  if (lines.some(line => !OBJECT_LINE.test(line))) {
    return undefined;
  }
  try {
    return drawingOf(lines.map((line, at) => ({ object: lineOf(line, at + 1), line: at + 1 }))).objects;
  } catch (error) {
    if (error instanceof Unreadable) {
      return undefined;
    }
    throw error;
  }
}

/* One object from its line, as a line of a file is read, and nothing done to the ends of a line, which may name a
   shape the line does not hold: what a guest of a collaboration sends (spec 102). Nothing where the line is not what
   the writer writes, or holds what no object has. */
export function objectOfLine(line: string): ScribblesObject | undefined {
  if (!OBJECT_LINE.test(line)) {
    return undefined;
  }
  try {
    return lineOf(line, 1);
  } catch (error) {
    if (error instanceof Unreadable) {
      return undefined;
    }
    throw error;
  }
}
/* the line an object is written as in a file */
export const lineOfObject = (object: ScribblesObject): string => lineFor(object);

/* the text of a drawing's file: what identifies it, and every object on a line of its own */
export function writeScribbles(identity: DocumentIdentity, drawing: ScribblesDocument): string {
  const lines = identityLines(identity);
  if (drawing.objects.length) {
    lines.push('objects:', ...drawing.objects.map(lineFor));
  }
  return lines.join('\n') + '\n';
}

/* a drawing as the form of a project on disk reads and writes it (src/core/platform/disk.ts) */
export const form: DiskForm<ScribblesDocument> = {
  read: source => {
    const read = readScribbles(source);
    return 'error' in read ? read : { identity: read.identity, document: read.drawing };
  },
  write: writeScribbles,
  empty: () => ({ objects: [] }),
};
