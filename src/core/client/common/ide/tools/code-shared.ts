/* What code.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { DifferenceLine } from '../../../../git/diff/difference';

/* The commit that last changed a line, as it stands beside the line: its date and its author, with its message where
   the pointer rests. A line no commit has yet has nothing beside it. */
export interface BlameLine {
  hash: string;
  date: string;
  author: string;
  message: string;
}

/* the annotations of a text, a line of them to a line of the text; show is asked for the commit of a line */
export interface Blame {
  lines: ReadonlyArray<BlameLine | null>;
  show: (hash: string) => void;
}

/* what a person is asked when the file they are editing changed on disk */
export interface OnDisk {
  /* what the file is called */
  name: string;
  /* the difference between the file as it is on disk and the text here, where it is being shown */
  difference: readonly DifferenceLine[] | null;
  show: () => void;
  load: () => void;
  keep: () => void;
}
