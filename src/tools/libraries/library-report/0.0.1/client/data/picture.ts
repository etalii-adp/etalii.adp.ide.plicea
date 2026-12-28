/* How a part of a report is placed and styled in the picture of it. */

/* What something is painted with is said in its style, all of it: the diagrams' own style sheet has colours and letters
   for every shape on a plane, which a report on white paper takes nothing of. */
export type Paint = Readonly<Record<string, string | number | undefined>>;

export const PAINT = {
  fill: 'none',
  stroke: 'none',
  'stroke-width': '1',
  'fill-opacity': '1',
  'stroke-linecap': 'butt',
  'stroke-linejoin': 'miter',
  'stroke-dasharray': 'none',
} as const;

export const LETTERS = {
  ...PAINT,
  fill: '#1c2430',
  'font-family': 'Arial, Helvetica, sans-serif',
  'font-size': '9',
  'font-weight': 'normal',
  'font-style': 'normal',
  'text-anchor': 'start',
  'text-decoration': 'none',
} as const;

export const FONTS: Readonly<Record<string, string>> = { '': 'Arial, Helvetica, sans-serif' };

export const styled = (at: Paint, like: Paint): string =>
  Object.entries(like)
    .map(([name, value]) => `${name}:${at[name] ?? value}${name === 'font-size' ? 'px' : ''}`)
    .join(';');

export const placeOf = (at: Paint): Paint =>
  Object.fromEntries(Object.entries(at).filter(([name]) => !(name in LETTERS)));

export const fontOf = (name: string): string =>
  FONTS[name] ?? `'${name.replace(/['";:]/g, '')}', Arial, Helvetica, sans-serif`;
