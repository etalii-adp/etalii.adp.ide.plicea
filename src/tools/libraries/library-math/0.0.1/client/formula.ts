/* Where a part of a drawn formula is, as its attributes say it, and the attributes that are safe to draw. */

import { type Path, pathKey } from '../formula';

/* what the drawing marks besides the formula itself */
export interface Marks {
  /* the folds drawn open, by name; the others show their name */
  readonly open?: ReadonlySet<string>;
  /* the items to mark, by the key of their row and their place: as a definition, a use or a problem */
  readonly marked?: ReadonlyMap<string, string>;
}

/* the attributes that only say how something looks */
export const ATTRIBUTES =
  /^(mathvariant|mathsize|mathcolor|mathbackground|displaystyle|scriptlevel|fence|separator|stretchy|symmetric|largeop|movablelimits|accent|accentunder|lspace|rspace|minsize|maxsize|linethickness|width|height|depth|voffset|columnalign|rowalign|columnspan|rowspan|columnspacing|rowspacing|columnlines|rowlines|frame|notation|open|close|separators|form|dir|display)$/;

const placeKey = (path: Path, at: number): string => `${pathKey(path)}#${at}`;

/** The key a place of an item is marked by. */
export const markKey = placeKey;

/* the attributes of an item that place it */
export const placed = (
  path: Path,
  at: number,
  marks: Marks,
  more: Record<string, string> = {},
): Record<string, string> => {
  const mark = marks.marked?.get(placeKey(path, at));
  return {
    'data-r': pathKey(path),
    'data-i': String(at),
    ...more,
    ...(mark ? { class: ((more.class ?? '') + ' ' + mark).trim() } : {}),
  };
};

/** The attributes of an item that may be drawn: those that say how it looks, never a handler, a link or a style. */
export const safeAttributes = (attributes: Readonly<Record<string, string>>): Record<string, string> =>
  Object.fromEntries(Object.entries(attributes).filter(([name]) => ATTRIBUTES.test(name)));

export const TAGS: Readonly<Record<string, string>> = {
  frac: 'mfrac',
  root: 'mroot',
  sup: 'msup',
  sub: 'msub',
  subsup: 'msubsup',
  under: 'munder',
  over: 'mover',
  underover: 'munderover',
};

export const GROUP_TAGS: ReadonlySet<string> = new Set(['mrow', 'mstyle', 'mpadded', 'mphantom', 'menclose', 'merror']);

/* the elements of MathML Core and the few of MathML 3 that browsers draw; nothing else of a file is drawn */
export const ELEMENTS: ReadonlySet<string> = new Set([
  'math',
  'mi',
  'mn',
  'mo',
  'mtext',
  'ms',
  'mspace',
  'mrow',
  'mfrac',
  'msqrt',
  'mroot',
  'msup',
  'msub',
  'msubsup',
  'munder',
  'mover',
  'munderover',
  'mmultiscripts',
  'mprescripts',
  'none',
  'mtable',
  'mtr',
  'mtd',
  'mstyle',
  'mpadded',
  'mphantom',
  'menclose',
  'merror',
  'semantics',
  'annotation',
  'maction',
  'mlabeledtr',
  'mfenced',
]);
