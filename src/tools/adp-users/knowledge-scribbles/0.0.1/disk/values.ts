/* The values a key of a Scribbles document's file takes (project-format.md), as the reader of the file holds a file to
   them: the lists, the ranges and what a key holds where the file does not say. The form of a project on disk imports
   nothing of a tool, so these are the form's own; the tool has the same lists for what it offers (the
   document.ts of its folder), and a unit test holds the two to each other. */
export const OBJECT_TYPES = ['stroke', 'shape', 'line', 'text'] as const;
export const PENS = ['pen', 'pencil', 'brush', 'marker', 'highlighter'] as const;
export const DASHES = ['solid', 'dashed', 'dotted', 'dash-dot'] as const;
/* the colours of the palette; ink is the colour of text in the theme that shows */
export const PALETTE = [
  'ink',
  'grey',
  'red',
  'orange',
  'yellow',
  'lime',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
] as const;
/* a colour that is none of the palette: its value, drawn as chosen in both themes */
export const COLOUR_VALUE = /^#[0-9a-f]{6}$/;
export const NO_FILL = 'none';
export const ROUTES = ['straight', 'curve', 'angled', 'rounded'] as const;
export const LINE_ENDS = ['none', 'arrow', 'open-arrow', 'triangle', 'dot', 'diamond', 'bar'] as const;
export const TEXT_FORMS = ['label', 'memo'] as const;
export const FONTS = ['sans', 'serif', 'mono', 'hand', 'rounded'] as const;
export const WEIGHTS = ['light', 'normal', 'semibold', 'bold'] as const;
export const ALIGNS = ['left', 'centre', 'right'] as const;

/* the sizes a line is offered in, and the ones a file may hold */
export const SIZES = [1, 2, 3, 4, 6, 8, 12, 16, 24] as const;
export const SIZE_RANGE = [0.5, 64] as const;
export const TEXT_SIZES = [10, 12, 14, 16, 20, 24, 32, 48, 64] as const;
export const TEXT_SIZE_RANGE = [4, 256] as const;
/* the width of a brush at a point, as a part of its size */
export const WIDTH_RANGE = [0.2, 2] as const;
/* what the id of an object is: a ShortGuid (src/core/platform/ids.ts), or the ten characters of 0-9 and a-z drawings
   gave their objects before, which are read as they are */
export const OBJECT_ID = /^(?:[0-9a-z]{10}|[0-9a-z]{25})$/;

/* what a key holds where the file does not say */
export const DEFAULTS = {
  pen: 'pen',
  dash: 'solid',
  size: 2,
  colour: 'ink',
  fill: 'none',
  route: 'straight',
  end: 'none',
  form: 'label',
  font: 'sans',
  textSize: 16,
  weight: 'normal',
} as const;
