/* What diff.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Piece } from '../../../../../git/diff/words';
import { nth } from '../../../../../platform/present';

/* a line of one text: its number, its text, and where only some of it changed, its pieces */
export interface DiffLine {
  number: number;
  text: string;
  pieces?: readonly Piece[];
}

/* A line of the viewer. Side by side it is a line of each text, or of one alone; unified it is a line of one. kind
   says what it is: the same in both, changed, added, or deleted; at is the difference it is of, counted from 0. */
export interface DiffRow {
  kind: '' | 'changed' | 'added' | 'deleted';
  at: number;
  /* the line's number and text before, and after: nothing where that text has no such line */
  before?: DiffLine;
  after?: DiffLine;
}

export interface DiffShown {
  /* what each text is called */
  before: string;
  after: string;
  /* in the place of the texts: why they are not shown, or that they are read */
  words: string;
  rows: readonly DiffRow[];
  /* how many differences there are, in words */
  count: string;
  unified: boolean;
  /* the difference that was gone to, counted from 0, or -1 where none was */
  at: number;
}

export interface DiffActions {
  view: (unified: boolean) => void;
  /* goes to the difference before or after the one that shows */
  go: (by: -1 | 1) => void;
}

/* the first row of a difference is found by its number: between two differences is a line both texts have */
export const first = (rows: readonly DiffRow[], at: number): boolean => at === 0 || !nth(rows, at - 1).kind;

/* the first row of the difference that was gone to is marked */
export const marked = (shown: DiffShown, at: number): string | undefined =>
  nth(shown.rows, at).kind && nth(shown.rows, at).at === shown.at && first(shown.rows, at) ? 'at' : undefined;
