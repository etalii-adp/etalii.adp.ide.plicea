/* The file of a Scribbles document (project-format.md): one `<name>.adp` that holds what identifies the document
   (identity.ts), every object on its surface and every note beside them, each on a line of its own, read from its text and written back. A
   drawing is written in one form: a file in that form that is read and written again is the same text, and a change
   differs in the lines of what changed and in no other.

   A drawing can be large, and is read after every change of it. So a line in the form the writer writes is read here,
   line by line: its streams of numbers without the YAML reader, and the rest of the line with it. A line that was read
   or written before gives the object it gave then, the same one, by which whoever draws knows that it did not change.
   A file in another layout of YAML is read whole. Nothing here reads a disk. */
import type { ScribblesDocument, ScribblesEnd, ScribblesObject, ScribblesWords } from '../document';
import { type ScribblesRead, keep, keepsLine, keptLineOf, keptObjectOf } from './shape-keys';
import {
  Unreadable,
  fail,
  list as listed,
  once,
  pairsOf,
  quoted,
  word,
} from '../../../../ide/ide-settings/0.0.1/disk/public';
import { LineCounter, type Node, isScalar, parse, parseDocument } from 'yaml';
import { objectOf, tenth } from './object-of';
import {
  type DocumentIdentity,
  IDENTITY,
  identityLines,
  identityOf,
} from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import { COLOR_VALUE, DEFAULTS } from './values';
import { noteLine } from '../../../../../core/platform/notes/notes-as-lines';
import { type KeptNote, isKeptNote } from '../../../../../core/platform/notes/notes';
import type { DiskForm } from '../../../../../core/platform/disk';
import { nth } from '../../../../../core/platform/present';

/* the streams of a line in the writer's form, and the line without them */
const STREAM = /, (points|widths): \[([^\][{}]*)\]/g;
/* an object's line as the writer writes it, read without the YAML reader where it holds numbers alone */
function lineOf(line: string, at: number): ScribblesObject {
  const kept = keptObjectOf(line);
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
    fail(`${what} is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}`);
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

/* a note of the file, from what YAML reads of it */
function noteOf(value: unknown, line: number): KeptNote {
  return isKeptNote(value)
    ? Object.freeze(value)
    : fail(`The note on line ${line} is wrong: it has an id, a text, a colour, x, y, a width and a height.`);
}
const withNotes = (drawing: ScribblesDocument, notes: KeptNote[]): ScribblesDocument =>
  notes.length ? { ...drawing, notes } : drawing;

const OBJECT_LINE = /^ {2}- \{ .* \}$/;
/* a file in the writer's form, line by line; undefined where it is in another layout */
function byLine(source: string): ScribblesRead | undefined {
  const all = source.split('\n');
  if (all.pop() !== '') {
    return undefined;
  }
  /* the notes are the last of the file, after every object */
  const last = all.lastIndexOf('notes:');
  const lines = last < 0 ? all : all.slice(0, last);
  const noted = last < 0 ? [] : all.slice(last + 1);
  if (noted.some(line => !OBJECT_LINE.test(line))) {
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
  const notes = noted.map((line, index) => noteOf(parse(line.slice(4)), last + 2 + index));
  return { identity, drawing: withNotes(drawingOf(read), notes) };
}
/* a file in any layout of YAML, read whole */
function whole(source: string): ScribblesRead {
  const lines = new LineCounter();
  const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2', lineCounter: lines });
  if (document.errors.length) {
    fail(`It is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}`);
  }
  const root = document.contents as Node | null;
  if (root == null) {
    fail('It is empty.');
  }
  const pairs = pairsOf(root, 'The file');
  const identity = identityOf(
    once(
      pairs.filter(([key]) => key !== 'objects' && key !== 'notes'),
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
  const notes: KeptNote[] = [];
  for (const [, value] of pairs.filter(([key]) => key === 'notes')) {
    for (const item of value != null && isScalar(value) && value.value === null ? [] : listed(value, 'notes')) {
      notes.push(noteOf(item.toJS(document), lines.linePos(item.range?.[0] ?? 0).line));
    }
  }
  return { identity, drawing: withNotes(drawingOf(read), notes) };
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
const colour = (value: string): string => (COLOR_VALUE.test(value) ? quoted(value) : value);
const boxText = (object: {
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number | undefined;
}): Array<string | false> => [
  `x: ${num(object.x)}`,
  `y: ${num(object.y)}`,
  object.width !== undefined && `width: ${num(object.width)}`,
  object.height !== undefined && `height: ${num(object.height)}`,
  !!object.rotation && tenth(object.rotation) !== 0 && `rotation: ${num(object.rotation)}`,
];
const lookText = (object: {
  size?: number | undefined;
  dash?: string | undefined;
  colour?: string | undefined;
}): Array<string | false> => [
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
  let line = keptLineOf(object);
  if (line === undefined) {
    line = '  - ' + written(object);
    keepsLine(object, line);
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

/* the text of a drawing's file: what identifies it, and every object and every note on a line of its own */
export function writeScribbles(identity: DocumentIdentity, drawing: ScribblesDocument): string {
  const lines = identityLines(identity);
  if (drawing.objects.length) {
    lines.push('objects:', ...drawing.objects.map(lineFor));
  }
  if (drawing.notes?.length) {
    lines.push('notes:', ...drawing.notes.map(noteLine));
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
