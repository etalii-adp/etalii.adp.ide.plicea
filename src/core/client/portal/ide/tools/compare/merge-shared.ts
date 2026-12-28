/* What merge.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Piece } from '../../../../../git/diff/words';

/* a file of "Conflicts": what it is known by, its name, where the item it is of is, and what each side did to it, in a
   word */

export interface ConflictRow {
  key: string;
  name: string;
  where: string;
  yours: string;
  theirs: string;
}

export interface ConflictsActions {
  /* selects a file; more says that the ones that are selected stay so */
  select: (key: string, more: boolean) => void;
  yours: () => void;
  theirs: () => void;
  /* merges the one file that is selected, or the one that is named */
  merge: (key?: string) => void;
  close: () => void;
}

export type MergeSide = 'yours' | 'theirs';

/* A part of a side as its pane shows it. change is the change it is of, counted from 0, or -1 where it is the same in
   all three texts; kind is what this side did there, or nothing where the change is the other side's alone; waits says
   that this side of the change was neither taken nor left out yet. */
export interface MergeBlock {
  change: number;
  kind: '' | 'changed' | 'added' | 'deleted' | 'conflict';
  waits: boolean;
  lines: readonly MergeLine[];
}

/* a line of a side: its number, its text, and where only some of it changed from what both started from, its pieces */
export interface MergeLine {
  number: number;
  text: string;
  pieces?: readonly Piece[];
}

export interface MergeShown {
  /* in the place of the panes: why they are not shown, or that the file is read */
  words: string;
  yours: readonly MergeBlock[];
  theirs: readonly MergeBlock[];
  /* the result as it stands, and what each of its lines is of: nothing, or the kind of a change that still waits */
  result: string;
  marks: readonly string[];
  /* how many changes and conflicts wait, in words */
  count: string;
  /* the change that was gone to, counted from 0, or -1 where none was */
  at: number;
}

export interface MergeActions {
  /* goes to the change before or after the one that was gone to */
  go: (by: -1 | 1) => void;
  take: (change: number, side: MergeSide) => void;
  ignore: (change: number, side: MergeSide) => void;
  /* takes every change that is no conflict: of one side, or of both */
  all: (which: MergeSide | 'all') => void;
  typed: (text: string) => void;
  /* resolves the whole file as one side has it */
  accept: (side: MergeSide) => void;
  cancel: () => void;
  apply: () => void;
}

/* what Pane shows and what its events do, worked out before it is drawn */
export function usePane({
  side,
  title,
  blocks,
  at,
  on,
}: {
  side: MergeSide;
  title: string;
  blocks: readonly MergeBlock[];
  at: number;
  on: MergeActions;
}): { side: MergeSide; title: string; blocks: readonly MergeBlock[]; at: number; on: MergeActions; left: boolean } {
  const left = side === 'yours';
  return { side, title, blocks, at, on, left };
}
