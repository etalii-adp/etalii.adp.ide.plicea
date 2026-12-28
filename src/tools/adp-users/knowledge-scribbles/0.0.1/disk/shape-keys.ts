/* The keys of an object of Scribbles, in the order they are written. */
import type { DocumentIdentity } from '../../../../ide/ide-hierarchy/0.0.1/disk/public';
import type { ScribblesDocument, ScribblesObject } from '../document';
import type { Node } from 'yaml';
import { OBJECT_ID } from './values';

/* what a file read as: what identifies the document and the drawing; or why it cannot be read */
export type ScribblesRead = { identity: DocumentIdentity; drawing: ScribblesDocument } | { error: string };

/* ---- the lines that were read or written before ------------------------------------------------------------- */

/* the object a line read as, by the text of the line, for as many lines as a few large drawings have */
const KEPT = 60000;
const OBJECTS = new Map<string, ScribblesObject>();
/* the object a line was read as */
export const keptObjectOf = (key: string): ScribblesObject | undefined => OBJECTS.get(key);
/* the line an object is written as */
const LINES = new WeakMap<ScribblesObject, string>();
/* the line an object is written as */
export const keptLineOf = (object: ScribblesObject): string | undefined => LINES.get(object);
/* keeps the line an object is written as */
export const keepsLine = (object: ScribblesObject, value: string): void => void LINES.set(object, value);
/* Checks that only keys that are known are there. */
export function keep(line: string, object: ScribblesObject): void {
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

export type Keys = Map<string, Node | null>;
const COMMON = ['id', 'type', 'order'] as const;
const BOX = ['x', 'y', 'width', 'height', 'rotation'] as const;
export const WORDS = ['text', 'font', 'textSize', 'weight', 'italic', 'align'] as const;
export const KEYS: Record<ScribblesObject['type'], readonly string[]> = {
  stroke: [...COMMON, ...BOX, 'pen', 'dash', 'size', 'colour', 'points', 'widths'],
  shape: [...COMMON, ...BOX, 'primitive', 'fill', 'size', 'dash', 'colour', ...WORDS, 'textColour'],
  line: [...COMMON, 'route', 'from', 'to', 'begin', 'end', 'bend', 'size', 'dash', 'colour', ...WORDS, 'textColour'],
  text: [...COMMON, ...BOX, 'form', 'fill', ...WORDS, 'colour'],
};
export const EVERY = [...new Set(Object.values(KEYS).flat())];
export const ID = OBJECT_ID;
