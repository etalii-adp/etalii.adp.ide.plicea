/* What the template objects.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { RefObject } from 'preact';
import type { PenLook } from './geometry/traced';
import type { ScribblesDash, ScribblesPen } from '../document';
import {
  DEFAULTS,
  COLOUR_VALUE,
  type ScribblesWeight,
  type ScribblesWords,
  type ScribblesAlign,
  NO_FILL,
  type ScribblesShape,
  type ScribblesLine,
  type ScribblesLineEnd,
  type ScribblesText,
  type ScribblesObject,
  type ScribblesStroke,
} from '../document';
import { said, dashesOf, PEN_LOOKS } from './geometry/traced';
import type { Measure } from './geometry/erased';
import { type Among, routeOf, amongOf } from './geometry';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import { type Stretched, type Form, primitiveOf, stretched, type Primitive } from './primitives/primitives';
import { type Tip, markOf } from './routes';
import { useRef, useLayoutEffect, useMemo } from 'preact/hooks';
import { nonEmpty } from '../../../../../core/platform/present';

/* the colours of the palette that are a colour the concept has under another name */
const NAMED: Record<string, string> = { ink: 'fg', grey: 'muted' };

/* a colour as it is drawn: one of the palette in the colour the theme that shows has for it, or its value */
export const colourOf = (colour: string | undefined): string => {
  const name = colour ?? DEFAULTS.colour;
  return COLOUR_VALUE.test(name) ? name : `var(--${NAMED[name] ?? name})`;
};

/* where an object is and how far it is turned about the middle of its box */
type Sized = Partial<Record<'width' | 'height' | 'rotation', number | undefined>>;
export const placed = (box: Sized & { x: number; y: number }): string =>
  `translate(${said(box.x)} ${said(box.y)})` +
  (box.rotation ? ` rotate(${said(box.rotation)} ${said((box.width ?? 0) / 2)} ${said((box.height ?? 0) / 2)})` : '');

/* ---- texts (research R14) --------------------------------------------------------------------------------------- */

/* how heavy the letters of a weight are */
export const WEIGHT_VALUES: Readonly<Record<ScribblesWeight, number>> = {
  light: 300,
  normal: 400,
  semibold: 600,
  bold: 700,
};

/* how the letters of a text are: their size, their weight and whether they are italic */
const lettersOf = (words: DeepReadonly<ScribblesWords>): string =>
  `font-size:${said(words.textSize ?? DEFAULTS.textSize)}px;` +
  `font-weight:${WEIGHT_VALUES[words.weight ?? DEFAULTS.weight]};` +
  `font-style:${words.italic ? 'italic' : 'normal'}`;

/* What a text is written with, as the element that holds it says it: its font by its name, its alignment, its
   letters and their colour, and the background of a memo that has one. */
export interface Written {
  'data-font': string;
  'data-align': string;
  style: string;
}

export const writtenAs = (
  words: DeepReadonly<ScribblesWords>,
  colour: string | undefined,
  align: ScribblesAlign,
  back?: string,
): Written => ({
  'data-font': words.font ?? DEFAULTS.font,
  'data-align': words.align ?? align,
  style: `${lettersOf(words)};color:${colourOf(colour)}${back ? `;background:${back}` : ''}`,
});

/* What measures a text in the page (Measure): an element that is written as a text is drawn and that nobody sees says
   how wide and how high it is. What was measured is kept, as the same texts are asked for with every drawing. */
let ruler: HTMLElement | null = null;

const MEASURED = new Map<string, readonly [number, number]>();

const MOST_MEASURED = 4000;

export const measure: Measure = (words, wrap) => {
  const letters = lettersOf(words);
  const font = words.font ?? DEFAULTS.font;
  const key = [font, letters, wrap ?? '', words.text ?? ''].join('\u0000');
  const was = MEASURED.get(key);
  if (was) {
    return was;
  }
  if (!ruler?.isConnected) {
    ruler = document.createElement('div');
    ruler.id = 'sc-ruler';
    ruler.setAttribute('aria-hidden', 'true');
    document.body.append(ruler);
  }
  ruler.className = wrap === undefined ? 'sc-text' : 'sc-text wraps';
  ruler.dataset.font = font;
  ruler.style.cssText = wrap === undefined ? letters : `${letters};width:${said(wrap)}px`;
  /* a text that says nothing is as high as a line of it */
  ruler.textContent = nonEmpty(words.text) ?? '\u200b';
  const box = ruler.getBoundingClientRect();
  const is = [words.text ? box.width : 0, box.height] as const;
  if (MEASURED.size >= MOST_MEASURED) {
    MEASURED.clear();
  }
  MEASURED.set(key, is);
  return is;
};

/* A text that is typed in place (FR-034): the object it is the text of, by its id, where on the page the caret goes,
   which is where it was clicked, or the end of the text, and what is told once it is left: what it says then, and
   whether the focus went nowhere. */
export interface Typed {
  id: string;
  at?: { x: number; y: number } | undefined;
  done: (text: string, nowhere: boolean) => void;
}

/* puts the caret into an element that is edited: at a place of the page that is within it, or at its end */
export function caretAt(element: HTMLElement, at?: { x: number; y: number }): void {
  const selection = getSelection();
  if (!selection) {
    return;
  }
  let range: Range | null = null;
  if (at) {
    const page = document as Omit<Document, 'caretPositionFromPoint' | 'caretRangeFromPoint'> & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const position = page.caretPositionFromPoint?.(at.x, at.y);
    if (position && element.contains(position.offsetNode)) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    } else {
      const found = page.caretRangeFromPoint?.(at.x, at.y);
      if (found && element.contains(found.startContainer)) {
        range = found;
      }
    }
    range?.collapse(true);
  }
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

export const untold = (event: Event): void => {
  event.stopPropagation();
};

/* What the background of a memo is drawn as: nothing for none, a value as it was chosen, and a colour of the palette
   as a tint of it on the surface, so that what the memo says is read on it in both themes whatever colour it is
   written in. */
export const memoBack = (fill: string | undefined): string | undefined => {
  const name = fill ?? DEFAULTS.fill;
  if (name === NO_FILL) {
    return undefined;
  }
  return COLOUR_VALUE.test(name) ? name : `color-mix(in srgb, ${colourOf(name)} 30%, var(--editor))`;
};

/* How a shape looks: the forms of its primitive at the size of its box, each with what it is filled with, and the
   line all of them are drawn with. A form is brought to the size by its numbers and not by a scale of what is drawn,
   so the line is as wide at every size. Nothing for a shape of a primitive the tool has not, which is not handed to it
   (reads.ts). */
export interface ShapeLook {
  colour: string;
  width: number;
  dashes: string | undefined;
  forms: Array<{ form: Stretched; fill: string }>;
}

export const NONE = 'none';

/* what a form is filled with: the fill of its shape, which can be none, the colour of its line, or nothing */
export const filled = (form: DeepReadonly<Form>, fill: string, colour: string): string =>
  form.is === 'line' || form.paint === 'none' ? NONE : form.paint === 'line' ? colour : fill;

/* How a shape of a scribble is drawn: its outline, size and colours, or nothing where it is of no known primitive. */
export function shapeLook(shape: DeepReadonly<ScribblesShape>): ShapeLook | undefined {
  const primitive = primitiveOf(shape.primitive);
  if (!primitive) {
    return undefined;
  }
  const width = shape.size ?? DEFAULTS.size;
  const colour = colourOf(shape.colour);
  const fill = (shape.fill ?? DEFAULTS.fill) === NO_FILL ? NONE : colourOf(shape.fill);
  return {
    colour,
    width,
    dashes: dashesOf(shape.dash ?? DEFAULTS.dash, width, 'round'),
    forms: primitive.forms.map(form => ({
      form: stretched(form, shape.width, shape.height),
      fill: filled(form, fill, colour),
    })),
  };
}

/* how large a primitive is drawn where the Toolbox offers it, at most: so wide and so high */
export const SKETCH = [22, 16] as const;

/* What a connection line is drawn with (FR-020, FR-022, FR-023): its colour, the width of its line and its dash
   pattern, the path of its route from where its ends are now, the middle of that route, and what is drawn at its
   begin and at its end, each a path that is put where the end is and turned the way the line points there. */
export interface LineLook {
  colour: string;
  width: number;
  dashes: string | undefined;
  d: string;
  middle: readonly [number, number];
  marks: Array<{ at: 'begin' | 'end'; d: string; fill: string; placed: string }>;
}

/* How a line of a scribble is drawn: its route among the other objects, its colour, width and marks at its ends. */
export function lineLook(line: DeepReadonly<ScribblesLine>, among: Among): LineLook {
  const colour = colourOf(line.colour);
  const width = line.size ?? DEFAULTS.size;
  const route = routeOf(line, among);
  const marks: LineLook['marks'] = [];
  const mark = (at: 'begin' | 'end', type: ScribblesLineEnd, tip: Tip): void => {
    const of = markOf(type, width);
    if (of) {
      marks.push({
        at,
        d: of.d,
        fill: of.filled ? colour : NONE,
        placed: `translate(${said(tip.x)} ${said(tip.y)}) rotate(${said(tip.angle)})`,
      });
    }
  };
  mark('begin', line.begin ?? DEFAULTS.end, route.begin);
  mark('end', line.end ?? DEFAULTS.end, route.end);
  return {
    colour,
    width,
    dashes: dashesOf(line.dash ?? DEFAULTS.dash, width, 'round'),
    d: route.d,
    middle: route.middle,
    marks,
  };
}

/* what Typing shows and what its events do, worked out before it is drawn */
export function useTyping({
  says,
  written,
  wraps,
  typed,
}: {
  says: string;
  written: Written;
  wraps: boolean;
  typed: Typed;
}): { field: RefObject<HTMLDivElement | null>; leave: (nowhere: boolean) => void; written: Written; wraps: boolean } {
  const field = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const leave = (nowhere: boolean): void => {
    if (left.current) {
      return;
    }
    left.current = true;
    typed.done(field.current?.innerText ?? says, nowhere);
  };
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) {
      return undefined;
    }
    element.textContent = says;
    try {
      element.contentEditable = 'plaintext-only';
    } catch {
      /* a browser that edits no plain text edits what it has: what is pasted is put in as plain text below */
      element.contentEditable = 'true';
    }
    element.focus({ preventScroll: true });
    caretAt(element, typed.at);
    return () => {
      leave(false);
    };
  }, []);
  return { field, leave, written, wraps };
}

/* what Words shows and what its events do, worked out before it is drawn */
export function useWords({
  words,
  colour,
  align,
  wraps,
  back,
  typed,
}: {
  words: DeepReadonly<ScribblesWords>;
  colour: string | undefined;
  align: ScribblesAlign;
  wraps: boolean;
  back?: string | undefined;
  typed?: Typed | undefined;
}): { written: Written; words: DeepReadonly<ScribblesWords>; wraps: boolean; typed: Typed | undefined } {
  const written = writtenAs(words, colour, align, back);
  return { written, words, wraps, typed };
}

/* what Text shows and what its events do, worked out before it is drawn */
export function useText({ text, typed }: { text: DeepReadonly<ScribblesText>; typed?: Typed | undefined }): {
  memo: boolean;
  width: number;
  height: number;
  text: DeepReadonly<ScribblesText>;
  typed: Typed | undefined;
} {
  const memo = (text.form ?? DEFAULTS.form) === 'memo';
  const [width, height] = [Math.max(1, text.width ?? 0), Math.max(1, text.height ?? 0)];
  return { memo, width, height, text, typed };
}

/* what Sketch shows and what its events do, worked out before it is drawn */
export function useSketch({ primitive }: { primitive: Primitive }): {
  width: number;
  height: number;
  primitive: Primitive;
} {
  const by = Math.min(SKETCH[0] / primitive.width, SKETCH[1] / primitive.height);
  const [width, height] = [primitive.width * by, primitive.height * by];
  return { width, height, primitive };
}

/* what Line shows and what its events do, worked out before it is drawn */
export function useLine(props: { line: DeepReadonly<ScribblesLine>; among: Among; typed?: Typed | undefined }): {
  look: LineLook;
  line: DeepReadonly<ScribblesLine>;
  typed: Typed | undefined;
} {
  const { line, among, typed } = props;
  const look = lineLook(line, among);
  return { look, line, typed };
}

/* what Objects shows and what its events do, worked out before it is drawn */
export function useObjects({
  objects,
  among,
  typed,
}: {
  objects: ReadonlyArray<DeepReadonly<ScribblesObject>>;
  among?: Among | undefined;
  typed?: Typed | undefined;
}): { all: Among; objects: ReadonlyArray<DeepReadonly<ScribblesObject>>; typed: Typed | undefined } {
  const all = useMemo(() => among ?? amongOf(objects), [objects, among]);
  return { all, objects, typed };
}

/* what Stroke is drawn with (useStroke) */
export interface DrawnStroke {
  stroke: DeepReadonly<ScribblesStroke>;
  look: PenLook;
  width: number;
  dash: ScribblesDash;
  dashes: string | undefined;
  colour: string;
  marks: { 'data-el': string; 'data-type': string; 'data-pen': ScribblesPen; 'data-dash': ScribblesDash };
}

/* what Stroke shows and what its events do, worked out before it is drawn */
export function useStroke({ stroke }: { stroke: DeepReadonly<ScribblesStroke> }): DrawnStroke {
  const pen = stroke.pen ?? DEFAULTS.pen;
  const look = PEN_LOOKS[pen];
  const width = (stroke.size ?? DEFAULTS.size) * look.times;
  const dash = stroke.dash ?? DEFAULTS.dash;
  const dashes = dashesOf(dash, width, look.ends);
  const colour = colourOf(stroke.colour);
  const marks = { 'data-el': stroke.id, 'data-type': 'stroke', 'data-pen': pen, 'data-dash': dash };
  return { stroke, look, width, dash, dashes, colour, marks };
}

/* what Shape shows and what its events do, worked out before it is drawn */
export function useShape({ shape, typed }: { shape: DeepReadonly<ScribblesShape>; typed?: Typed | undefined }): {
  shape: DeepReadonly<ScribblesShape>;
  typed: Typed | undefined;
  look: ShapeLook | undefined;
  primitive: Primitive | undefined;
} {
  const look = shapeLook(shape);
  const primitive = primitiveOf(shape.primitive);
  return { shape, typed, look, primitive };
}
