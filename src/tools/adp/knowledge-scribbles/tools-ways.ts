/* The ways to work on a drawing, as the Toolbox offers them, and what is chosen for what is drawn next: the way, for
   each pen the stroke type, the size and the colour it draws with, for a connection line what is at its begin and at
   its end and how its line is drawn, for the area eraser how large its circle is, and for a label and a memo how
   they are written. What is chosen is of the window: it is in no file, and a window that is loaded again has the
   pen. */
import type { ToolboxGroup } from '../../../common/ide/toolbox.tsx';
import { PENS, ROUTES, SIZES, TEXT_SIZES, type ScribblesPen, type ScribblesRoute } from './tools-document';
import { allowed, type LineLook, type Look, type TextLook } from './tools-operations';

/* the way in which nothing is drawn: what is clicked is marked */
export const SELECT = 'select';
/* the ways in which a connection line is drawn: one for each route */
const LINE = 'line:';
export type LineWay = `line:${ScribblesRoute}`;
/* the two erasers (research R12): one that takes whole strokes, and one that takes what is under its circle */
export const STROKE_ERASER = 'eraser';
export const AREA_ERASER = 'area-eraser';
export type EraserWay = typeof STROKE_ERASER | typeof AREA_ERASER;
export const isEraser = (way: string): way is EraserWay => way === STROKE_ERASER || way === AREA_ERASER;
/* how large the circle of the area eraser can be, across, in pixels of the screen: as large under the hand at every
   zoom. The stroke eraser has the smallest. */
export const ERASER_SIZES = [8, 16, 24, 40, 64, 96] as const;
/* the two ways in which a text is typed (research R14): a label where the surface is clicked, a memo in a box */
export const LABEL = 'label';
export const MEMO = 'memo';
export type TextWay = typeof LABEL | typeof MEMO;
export const isText = (way: string): way is TextWay => way === LABEL || way === MEMO;
export type Way = typeof SELECT | ScribblesPen | EraserWay | LineWay | TextWay;
export const isPen = (way: string): way is ScribblesPen => (PENS as readonly string[]).includes(way);
export const isLine = (way: string): way is LineWay =>
  way.startsWith(LINE) && (ROUTES as readonly string[]).includes(way.slice(LINE.length));
export const lineWay = (route: ScribblesRoute): LineWay => `line:${route}`;
export const routeOfWay = (way: LineWay): ScribblesRoute => way.slice(LINE.length) as ScribblesRoute;

/* the ways as the Toolbox shows them, with the key that chooses one where it has one */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Draw',
    entries: [
      {
        id: SELECT,
        label: 'Select',
        icon: 'cursor',
        colour: 'muted',
        key: 'V',
        hint: 'Click an object to select it, drag it to move it, and drag with Shift held to select with a frame',
      },
      { id: 'pen', label: 'Pen', icon: 'pen', colour: 'orange', key: 'P' },
      { id: 'pencil', label: 'Pencil', icon: 'pencil', colour: 'orange' },
      { id: 'brush', label: 'Brush', icon: 'brush', colour: 'orange' },
      { id: 'marker', label: 'Marker', icon: 'marker', colour: 'orange' },
      { id: 'highlighter', label: 'Highlighter', icon: 'highlighter', colour: 'orange' },
      {
        id: STROKE_ERASER,
        label: 'Stroke eraser',
        icon: 'eraser',
        colour: 'pink',
        key: 'E',
        hint: 'Drag over strokes to take out each one it touches, as a whole',
      },
      {
        id: AREA_ERASER,
        label: 'Area eraser',
        icon: 'eraser-area',
        colour: 'pink',
        hint: 'Drag over strokes to rub out what is under the circle; [ and ] make the circle smaller and larger',
      },
    ],
  },
  {
    title: 'Connect',
    entries: [
      {
        id: lineWay('straight'),
        label: 'Line',
        icon: 'line-straight',
        colour: 'blue',
        key: 'L',
        hint: 'Drag from one shape to another to connect them: an end that is let go on a shape stays on its nearest anchor point, and one that is let go beside every shape is loose',
      },
      { id: lineWay('curve'), label: 'Curved line', icon: 'line-curve', colour: 'blue' },
      { id: lineWay('angled'), label: 'Angled line', icon: 'line-angled', colour: 'blue' },
      { id: lineWay('rounded'), label: 'Rounded line', icon: 'line-rounded', colour: 'blue' },
    ],
  },
  {
    title: 'Write',
    entries: [
      {
        id: LABEL,
        label: 'Label',
        icon: 'text-label',
        colour: 'green',
        key: 'T',
        hint: 'Click the surface and type: Enter starts a new line, and Escape or a click elsewhere ends the text. A double click on a text, a shape or a line types into it',
      },
      {
        id: MEMO,
        label: 'Memo',
        icon: 'text-memo',
        colour: 'green',
        hint: 'Drag a box and type: what is typed wraps inside the box',
      },
    ],
  },
];
/* the way a key chooses while the surface has the focus, by the key in lower case */
export const WAY_KEYS: Readonly<Record<string, Way>> = {
  v: SELECT,
  p: 'pen',
  e: STROKE_ERASER,
  l: lineWay('straight'),
  t: LABEL,
};
/* what a way is called */
const wayOf = (way: Way): ToolboxGroup['entries'][number] | undefined =>
  WAYS.flatMap(group => group.entries).find(entry => entry.id === way);
export const wayName = (way: Way): string => wayOf(way)?.label ?? way;
export const wayIcon = (way: Way): string => wayOf(way)?.icon ?? '';

/* how a pen draws next: everything of a look but which pen, and but a fill, which a line has none of */
type Drawing = Required<Pick<Look, 'dash' | 'size' | 'colour'>>;
/* how a connection line is drawn next: everything of its look but its route, which is the way that is chosen */
type Joining = Required<Omit<LineLook, 'route'>>;
/* how a text is written next: a label and a memo alike, and the background of a memo, which a label has none of */
type Writing = Required<TextLook>;
/* what a window has chosen: the way, how each pen draws, how a line is drawn, how large the area eraser is, and how
   a text is written */
export interface Chosen {
  way: Way;
  looks: Record<ScribblesPen, Drawing>;
  line: Joining;
  eraser: number;
  text: Writing;
}
/* what a window has before anything is chosen in it: the pen, and each pen as it is first picked up */
export const unchosen = (): Chosen => ({
  way: 'pen',
  looks: {
    pen: { dash: 'solid', size: 2, colour: 'ink' },
    pencil: { dash: 'solid', size: 2, colour: 'ink' },
    brush: { dash: 'solid', size: 4, colour: 'ink' },
    marker: { dash: 'solid', size: 4, colour: 'blue' },
    highlighter: { dash: 'solid', size: 6, colour: 'yellow' },
  },
  line: { begin: 'none', end: 'arrow', dash: 'solid', size: 2, colour: 'ink' },
  eraser: 24,
  text: { font: 'sans', textSize: 16, weight: 'normal', italic: false, align: 'left', colour: 'ink', fill: 'yellow' },
});
/* what this window has chosen */
export const chosen = unchosen();

/* another way is chosen; answers whether it is another one than was */
export function chooseWay(of: Chosen, way: string): boolean {
  if (way === of.way || (way !== SELECT && !isPen(way) && !isEraser(way) && !isLine(way) && !isText(way))) return false;
  of.way = way;
  return true;
}
/* how a pen draws: which pen, and the look of its line */
export type PenLook = Required<Pick<Look, 'pen' | 'dash' | 'size' | 'colour'>>;
export const lookOf = (of: Chosen, pen: ScribblesPen): PenLook => ({ pen, ...of.looks[pen] });
/* A pen draws otherwise from here on: only what is said changes, and only to what a file may hold. Answers whether it
   draws otherwise than it did. */
export function setLookOf(of: Chosen, pen: ScribblesPen, look: Omit<Look, 'pen'>): boolean {
  const { dash, size, colour } = allowed(look);
  const to: Partial<Drawing> = {
    ...(dash !== undefined ? { dash } : {}),
    ...(size !== undefined ? { size } : {}),
    ...(colour !== undefined ? { colour } : {}),
  };
  const was = of.looks[pen];
  const is = { ...was, ...to };
  if (is.dash === was.dash && is.size === was.size && is.colour === was.colour) return false;
  of.looks[pen] = is;
  return true;
}
/* how a line is drawn next: the route of the way, and the look of a line */
export const lineLookOf = (of: Chosen, way: LineWay): Required<LineLook> => ({ route: routeOfWay(way), ...of.line });
/* A line is drawn otherwise from here on: only what is said changes, and only to what a file may hold. Its route is
   the way that is chosen, and is not changed here. Answers whether it is drawn otherwise than it was. */
export function setLineLookOf(of: Chosen, look: Omit<LineLook, 'route'>): boolean {
  const { begin, end, dash, size, colour } = allowed(look);
  const was = of.line;
  const is: Joining = {
    begin: begin ?? was.begin,
    end: end ?? was.end,
    dash: dash ?? was.dash,
    size: size ?? was.size,
    colour: colour ?? was.colour,
  };
  if ((Object.keys(is) as (keyof Joining)[]).every(key => is[key] === was[key])) return false;
  of.line = is;
  return true;
}
/* An eraser as it erases: whether it takes strokes whole, and how large its circle is across, in pixels of the
   screen. None for a way that is no eraser. */
export interface Eraser {
  whole: boolean;
  size: number;
}
export const eraserOf = (of: Chosen, way: Way): Eraser | null =>
  way === STROKE_ERASER
    ? { whole: true, size: ERASER_SIZES[0] }
    : way === AREA_ERASER
      ? { whole: false, size: of.eraser }
      : null;
/* the area eraser is another size from here on, of the ones it can be; answers whether it is another than it was */
export function setEraserOf(of: Chosen, size: number): boolean {
  if (size === of.eraser || !(ERASER_SIZES as readonly number[]).includes(size)) return false;
  of.eraser = size;
  return true;
}
/* how a label or a memo is written next: a memo on its background, a label on none */
export function textLookOf(of: Chosen, way: TextWay): TextLook {
  const { fill, ...written } = of.text;
  return way === MEMO ? { ...written, fill } : written;
}
/* A text is written otherwise from here on, a label and a memo alike: only what is said changes, and only to what a
   file may hold. Answers whether it is written otherwise than it was. */
export function setTextLookOf(of: Chosen, look: TextLook): boolean {
  const { font, textSize, weight, italic, align, colour, fill } = allowed(look);
  const was = of.text;
  const is: Writing = {
    font: font ?? was.font,
    textSize: textSize ?? was.textSize,
    weight: weight ?? was.weight,
    italic: italic ?? was.italic,
    align: align ?? was.align,
    colour: colour ?? was.colour,
    fill: fill ?? was.fill,
  };
  if ((Object.keys(is) as (keyof Writing)[]).every(key => is[key] === was[key])) return false;
  of.text = is;
  return true;
}
/* a pen, or the line, draws a size wider (1) or narrower (-1), of the sizes that are offered, the circle of the area
   eraser is one larger or smaller, and the letters of a text are; answers whether there was one. Select and the
   stroke eraser have no size. */
export function sized(of: Chosen, way: Way, by: 1 | -1): boolean {
  if (way === AREA_ERASER) {
    const next = ERASER_SIZES[ERASER_SIZES.indexOf(of.eraser as (typeof ERASER_SIZES)[number]) + by];
    return next !== undefined && setEraserOf(of, next);
  }
  if (isText(way)) {
    const { textSize } = of.text;
    const next =
      by > 0 ? TEXT_SIZES.find(one => one > textSize) : [...TEXT_SIZES].reverse().find(one => one < textSize);
    return next !== undefined && setTextLookOf(of, { textSize: next });
  }
  if (!isPen(way) && !isLine(way)) return false;
  const { size } = isPen(way) ? of.looks[way] : of.line;
  const next = by > 0 ? SIZES.find(one => one > size) : [...SIZES].reverse().find(one => one < size);
  if (next === undefined) return false;
  return isPen(way) ? setLookOf(of, way, { size: next }) : setLineLookOf(of, { size: next });
}
