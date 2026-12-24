/* A sheet of mathematics as the designer reads it whenever it is drawn: the file read into its sheet (format/read.ts)
   and what is wrong in it (format/findings.ts). The last text read is kept, so that the many draws of one text (a
   caret that moves, a hover, another's pointer) read it once. */
import { findingsOf } from '../format/findings';
import { readMml, type MmlFinding, type MmlRead } from '../format/read';
import { present } from '../../../../../core/platform/present';

export interface Read {
  readonly text: string;
  readonly read: MmlRead;
  readonly findings: readonly MmlFinding[];
}

let last: Read | undefined;

/** A text read and checked; the same answer for the same text as the time before. */
export function readOf(text: string): Read {
  if (last?.text === text) {
    return last;
  }
  const read = readMml(text);
  last = { text, read, findings: findingsOf(read) };
  return last;
}

/** What an error that refused something says. */
export const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/* The keys of what can be selected on a sheet: a card, a step or a frame by its id, and an item of a step's formula
   by the step, the path to its row and its place there (s…@0.1#2). */
export const itemKey = (step: string, path: string, at: number): string => `${step}@${path}#${at}`;
/* The step, path and place a key of a MathML element names, or nothing where it is not one. */
export function partsOfKey(key: string): { step: string; path: string; at: number } | undefined {
  const found = /^([^@\s]+)@([^#\s]*)#(\d+)$/.exec(key);
  return found
    ? { step: present(found[1], 'found[1]'), path: present(found[2], 'found[2]'), at: Number(found[3]) }
    : undefined;
}
