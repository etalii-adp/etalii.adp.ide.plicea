/* A sheet of mathematics as the designer reads it whenever it is drawn: the file read into its sheet (format/read.ts)
   and what is wrong in it (format/findings.ts). The last text read is kept, so that the many draws of one text (a
   caret that moves, a hover, another's pointer) read it once. */
import { findingsOf } from '../format/findings';
import { readMml, type MmlFinding, type MmlRead } from '../format/read';
import { edited } from '../format/edit';
import type { Sheet } from '../../../../libraries/library-math/0.0.1/public';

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

/** The text of a file with its sheet changed by an operation. */
export const editedSheet = (text: string, operation: (sheet: Sheet) => Sheet): string =>
  edited(text, sheet => ({ sheet: operation(sheet) })).text;
