/* A drawing, as a Scribbles document holds it beside what identifies it (project-format.md): objects of four types,
   each with an id that is its own within the document and a place in the order in which they lie over each other. A
   stroke keeps the places the pen was at as a stream of numbers, counted from its box. A shape names the primitive it
   is made of, which is the tool's and not in the file. A connection line is where its two ends are, each attached to
   an anchor point of a shape or loose. A text is a label, which grows with what it says, or a memo, which wraps it in
   its box. A key that is not there has its default. */
import type { Noted } from '../../../../core/platform/notes/notes';
import { LINE_ENDS, type LineEnd, type RouteName, ROUTES } from '../../../libraries/library-shapes/0.0.1/public';

export const OBJECT_TYPES = ['stroke', 'shape', 'line', 'text'] as const;
export type ScribblesKind = (typeof OBJECT_TYPES)[number];
export const PENS = ['pen', 'pencil', 'brush', 'marker', 'highlighter'] as const;
export type ScribblesPen = (typeof PENS)[number];
export const DASHES = ['solid', 'dashed', 'dotted', 'dash-dot'] as const;
export type ScribblesDash = (typeof DASHES)[number];
/* the colors of the palette; ink is the color of text in the theme that shows */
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
/* a color that is none of the palette: its value, drawn as chosen in both themes */
export const COLOR_VALUE = /^#[0-9a-f]{6}$/;
export const NO_FILL = 'none';
/* the routes a connection line can take, and what can be drawn at its ends */
export { LINE_ENDS, ROUTES };
export type ScribblesRoute = RouteName;
export type ScribblesLineEnd = LineEnd;
export const TEXT_FORMS = ['label', 'memo'] as const;
export type ScribblesTextForm = (typeof TEXT_FORMS)[number];
export const FONTS = ['sans', 'serif', 'mono', 'hand', 'rounded'] as const;
export type ScribblesFont = (typeof FONTS)[number];
export const WEIGHTS = ['light', 'normal', 'semibold', 'bold'] as const;
export type ScribblesWeight = (typeof WEIGHTS)[number];
export const ALIGNS = ['left', 'centre', 'right'] as const;
export type ScribblesAlign = (typeof ALIGNS)[number];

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

/* what every object has */
interface Placed {
  id: string;
  /* an object with a higher one lies over one with a lower one; the id decides between two that have the same */
  order: number;
}
/* a box before turning, and how far it is turned about its middle, in degrees clockwise */
interface Boxed {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number | undefined;
}
/* the text of a label and a memo, and the one a shape and a line carry of their own */
export interface ScribblesWords {
  text?: string;
  font?: ScribblesFont;
  textSize?: number;
  weight?: ScribblesWeight;
  italic?: true;
  align?: ScribblesAlign;
  /* the color of a shape's and a line's own text; a label and a memo have it as their color */
  textColour?: string;
}
export interface ScribblesStroke extends Placed, Boxed {
  type: 'stroke';
  pen?: ScribblesPen;
  dash?: ScribblesDash;
  size?: number;
  colour?: string;
  /* x, y, x, y and so on, counted from the top left corner of the box */
  points: number[];
  /* for a brush: the width at each point, as a part of its size */
  widths?: number[];
}
export interface ScribblesShape extends Placed, Boxed, ScribblesWords {
  type: 'shape';
  /* <group>/<id> of the primitive it is made of */
  primitive: string;
  fill?: string;
  size?: number;
  dash?: ScribblesDash;
  colour?: string;
}
/* an end of a line: on an anchor point of a shape, with the place it last had, or loose at a place */
export interface ScribblesEnd {
  object?: string | undefined;
  anchor?: string | undefined;
  x: number;
  y: number;
}
export interface ScribblesLine extends Placed, ScribblesWords {
  type: 'line';
  route?: ScribblesRoute | undefined;
  from: ScribblesEnd;
  to: ScribblesEnd;
  begin?: ScribblesLineEnd | undefined;
  end?: ScribblesLineEnd | undefined;
  /* the handle of a curve, counted from the middle between its ends */
  bend?: [number, number];
  size?: number | undefined;
  dash?: ScribblesDash | undefined;
  colour?: string | undefined;
}
export interface ScribblesText extends Placed, Omit<ScribblesWords, 'textColour'> {
  type: 'text';
  form?: ScribblesTextForm;
  x: number;
  y: number;
  /* a memo has a box; a label is as large as its text measures */
  width?: number;
  height?: number;
  rotation?: number;
  /* the background of a memo */
  fill?: string;
  colour?: string;
  text: string;
}
export type ScribblesObject = ScribblesStroke | ScribblesShape | ScribblesLine | ScribblesText;
export interface ScribblesDocument extends Noted {
  objects: ScribblesObject[];
}
