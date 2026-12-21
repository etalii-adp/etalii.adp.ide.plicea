/* What skeleton.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* rows of a tree, by their depth and the width of their name */
export const TREE: ReadonlyArray<[number, number]> = [
  [0, 120],
  [1, 90],
  [2, 70],
  [3, 150],
  [3, 130],
  [2, 80],
  [3, 110],
  [3, 96],
  [1, 74],
  [1, 88],
  [2, 104],
  [2, 66],
  [1, 92],
];

/* a text that is on its way: grey lines of the widths a text has, where its lines will be. It is no .code: what reads a
   text, a person's walk among them, waits for the text itself */
export const LINES = [38, 62, 0, 24, 70, 54, 66, 0, 30, 58, 74, 46, 0, 34, 64, 50];
