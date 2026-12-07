/* The canvas of a level, an area or a group, as a shared document (Collaborate on an area or a group, Peter 2026-12-07): where
   each card is, the arrows between the cards, and the notes on it, each an object of its own, so that two people who
   move two cards at once move two objects. A card is known by the id of its item, an arrow by the two it joins and a
   note by its own id. Nothing here reads a disk, draws, or knows a network. */
import type { DocumentIdentity } from '../../service/disk/identity';
import type { SharedForm } from './forms';
import type { Lines, Shared } from './patch';

/* a canvas as a page holds it: the place of each card that shows, the arrows, and the notes */
export interface CanvasDocument {
  places: { item: string; x: number; y: number }[];
  flows: [from: string, to: string][];
  notes: CanvasNote[];
}
export interface CanvasNote {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  colour: string;
  text: string;
  author: string;
  addedAt: string;
}

/* the objects of a shared canvas: the place of a card (p), an arrow (f) and a note (n) */
export type CanvasObject =
  | { id: string; t: 'p'; x: number; y: number }
  | { id: string; t: 'f'; from: string; to: string }
  | ({ t: 'n' } & CanvasNote);
export type CanvasShared = Shared<CanvasObject>;

/* an id of an item or a note: letters, digits, - and _ */
const ID = /^[A-Za-z0-9_-]{1,30}$/;
const MOST_TEXT = 100_000;
const KEYS = {
  p: ['id', 't', 'x', 'y'],
  f: ['id', 't', 'from', 'to'],
  n: ['id', 't', 'x', 'y', 'width', 'height', 'colour', 'text', 'author', 'addedAt'],
} as const;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
export const placeId = (item: string): string => `p.${item}`;
export const flowId = (from: string, to: string): string => `f.${from}.${to}`;
export const noteId = (note: string): string => `n.${note}`;

export function lineOfCanvas(object: CanvasObject): string {
  return JSON.stringify(Object.fromEntries(KEYS[object.t].map(key => [key, object[key as keyof CanvasObject]])));
}
export function canvasOfLine(line: string): CanvasObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'p' && t !== 'f' && t !== 'n') return undefined;
  const keys: readonly string[] = KEYS[t];
  if (Object.keys(object).some(key => !keys.includes(key)) || keys.some(key => !(key in object))) return undefined;
  if (typeof object.id !== 'string') return undefined;
  if (t === 'p')
    return object.id.startsWith('p.') && ID.test(object.id.slice(2)) && isNumber(object.x) && isNumber(object.y)
      ? (object as unknown as CanvasObject)
      : undefined;
  if (t === 'f')
    return typeof object.from === 'string' &&
      typeof object.to === 'string' &&
      ID.test(object.from) &&
      ID.test(object.to) &&
      object.from !== object.to &&
      object.id === flowId(object.from, object.to)
      ? (object as unknown as CanvasObject)
      : undefined;
  return object.id.startsWith('n.') &&
    ID.test(object.id.slice(2)) &&
    [object.x, object.y, object.width, object.height].every(isNumber) &&
    [object.colour, object.text, object.author, object.addedAt].every(isText)
    ? (object as unknown as CanvasObject)
    : undefined;
}

export const CANVAS_LINES: Lines<CanvasObject> = { lineOf: lineOfCanvas, objectOf: canvasOfLine };

/* the objects of a canvas, and the canvas of objects */
export function canvasSharedOf(doc: CanvasDocument): CanvasShared {
  const seen = new Set<string>();
  const objects: CanvasObject[] = [];
  const add = (object: CanvasObject): void => {
    if (seen.has(object.id)) return;
    seen.add(object.id);
    objects.push(object);
  };
  for (const place of doc.places) add({ id: placeId(place.item), t: 'p', x: place.x, y: place.y });
  for (const [from, to] of doc.flows) add({ id: flowId(from, to), t: 'f', from, to });
  for (const note of doc.notes) add({ ...note, id: noteId(note.id), t: 'n' });
  return { objects };
}
export function canvasDocOf(shared: CanvasShared): CanvasDocument {
  const doc: CanvasDocument = { places: [], flows: [], notes: [] };
  for (const object of shared.objects)
    if (object.t === 'p') doc.places.push({ item: object.id.slice(2), x: object.x, y: object.y });
    else if (object.t === 'f') doc.flows.push([object.from, object.to]);
    else {
      const { t: _t, id, ...note } = object;
      doc.notes.push({ id: id.slice(2), ...note });
    }
  return doc;
}

const isCanvas = (value: unknown): value is CanvasDocument =>
  typeof value === 'object' &&
  value !== null &&
  Array.isArray((value as CanvasDocument).places) &&
  Array.isArray((value as CanvasDocument).flows) &&
  Array.isArray((value as CanvasDocument).notes);
const EMPTY: CanvasDocument = { places: [], flows: [], notes: [] };

/* How the canvas of a kind of item that holds items is shared: its objects, sent as lines, and read back. A guest's page
   keeps a canvas in its levels and not as a text, so the text of one is its objects too. */
export const canvasForm = (kind: string, fileKind: string, called: string): SharedForm => ({
  kind,
  fileKind,
  called,
  lines: CANVAS_LINES as unknown as Lines,
  sharedOf: doc => canvasSharedOf(isCanvas(doc) ? doc : EMPTY),
  docOf: shared => canvasDocOf(shared as CanvasShared),
  welcomeText: (identity, shared) =>
    JSON.stringify({
      identity: { id: identity.id, name: identity.name, kind: identity.kind },
      objects: (shared as CanvasShared).objects.map(lineOfCanvas),
    }),
  welcomed: text => {
    try {
      const read = JSON.parse(text) as { identity?: Partial<DocumentIdentity>; objects?: unknown };
      const { id, name, kind: told } = read.identity ?? {};
      if (
        typeof id !== 'string' ||
        typeof name !== 'string' ||
        typeof told !== 'string' ||
        !Array.isArray(read.objects)
      )
        return { error: `The canvas of the ${called} cannot be read.` };
      const objects: CanvasObject[] = [];
      for (const line of read.objects) {
        const object = typeof line === 'string' ? canvasOfLine(line) : undefined;
        if (!object) return { error: `A part of the canvas of the ${called} cannot be read.` };
        objects.push(object);
      }
      return { identity: { header: [], id, name, kind: told }, shared: { objects } };
    } catch {
      return { error: `The canvas of the ${called} cannot be read.` };
    }
  },
  pageText: (_identity, shared) => JSON.stringify(canvasDocOf(shared as CanvasShared)),
  pageDoc: text => {
    try {
      const doc: unknown = JSON.parse(text);
      return isCanvas(doc) ? { doc } : { error: `The canvas of the ${called} cannot be read.` };
    } catch {
      return { error: `The canvas of the ${called} cannot be read.` };
    }
  },
});
