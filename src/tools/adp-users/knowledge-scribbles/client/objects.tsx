/* What the objects of a drawing look like, each a template of its own. An object that is the same object as when it
   was last drawn is not drawn again: the form on disk gives the same object for a line of the file that did not
   change.

   A text is written by the browser, in an element of the page inside the drawing (research R14): a label over the
   lines it says, a memo wrapped in its box, the text of a shape wrapped in the part of its box its primitive has for
   one, and the text of a line at the middle of its route. The font is one of five names, for each of which the styles
   of the tool have a list of fonts of the person's system (view.css): no font is a file, and none is asked of
   another site. The text that is typed is the same element, which the browser edits where it lies, at the zoom and
   the turn of its object. */
import type { VNode } from 'preact';
import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import {
  COLOUR_VALUE,
  DEFAULTS,
  NO_FILL,
  type ScribblesAlign,
  type ScribblesLine,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesShape,
  type ScribblesStroke,
  type ScribblesText,
  type ScribblesWeight,
  type ScribblesWords,
} from '../document';
import {
  amongOf,
  brushOutline,
  dashesOf,
  PEN_LOOKS,
  routeOf,
  said,
  smoothPath,
  stacked,
  type Among,
  type Measure,
} from './geometry';
import { type Form, type Primitive, primitiveOf, type Stretched, stretched } from './primitives';
import { markOf, type Tip } from './routes';
import { type DeepReadonly } from '../../../../core/client/common/tool/kit';

/* the colours of the palette that are a colour the concept has under another name */
const NAMED: Record<string, string> = { ink: 'fg', grey: 'muted' };
/* a colour as it is drawn: one of the palette in the colour the theme that shows has for it, or its value */
export const colourOf = (colour: string | undefined): string => {
  const name = colour ?? DEFAULTS.colour;
  return COLOUR_VALUE.test(name) ? name : `var(--${NAMED[name] ?? name})`;
};

/* where an object is and how far it is turned about the middle of its box */
export const placed = (box: { x: number; y: number; width?: number; height?: number; rotation?: number }): string =>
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
  if (was) return was;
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
  ruler.textContent = words.text || '\u200b';
  const box = ruler.getBoundingClientRect();
  const is = [words.text ? box.width : 0, box.height] as const;
  if (MEASURED.size >= MOST_MEASURED) MEASURED.clear();
  MEASURED.set(key, is);
  return is;
};

/* A text that is typed in place (FR-034): the object it is the text of, by its id, where on the page the caret goes,
   which is where it was clicked, or the end of the text, and what is told once it is left: what it says then, and
   whether the focus went nowhere. */
export interface Typed {
  id: string;
  at?: { x: number; y: number };
  done: (text: string, nowhere: boolean) => void;
}
/* puts the caret into an element that is edited: at a place of the page that is within it, or at its end */
function caretAt(element: HTMLElement, at?: { x: number; y: number }): void {
  const selection = getSelection();
  if (!selection) return;
  let range: Range | null = null;
  if (at) {
    const page = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    const position = page.caretPositionFromPoint?.(at.x, at.y);
    if (position && element.contains(position.offsetNode)) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    } else {
      const found = page.caretRangeFromPoint?.(at.x, at.y);
      if (found && element.contains(found.startContainer)) range = found;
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
const untold = (event: Event): void => event.stopPropagation();
/* The text of an object while it is typed: the element it is drawn in, which the browser edits as plain text. What it
   says is put into it once, and nothing draws it again while it is typed in. Escape leaves it, and so does the focus
   going elsewhere; however it is left, what it says is told once. A press, a double click and the menu of the browser
   within it are its own and not the surface's. */
const Typing = ({
  says,
  written,
  wraps,
  typed,
}: {
  says: string;
  written: Written;
  wraps: boolean;
  typed: Typed;
}): VNode => {
  const field = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const leave = (nowhere: boolean): void => {
    if (left.current) return;
    left.current = true;
    typed.done(field.current?.innerText ?? says, nowhere);
  };
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return undefined;
    element.textContent = says;
    try {
      element.contentEditable = 'plaintext-only';
    } catch {
      /* a browser that edits no plain text edits what it has: what is pasted is put in as plain text below */
      element.contentEditable = 'true';
    }
    element.focus({ preventScroll: true });
    caretAt(element, typed.at);
    return () => leave(false);
  }, []);
  return (
    <div
      ref={field}
      class={`sc-text typed${wraps ? ' wraps' : ''}`}
      {...written}
      spellcheck={false}
      onBlur={event => leave(!event.relatedTarget)}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        field.current?.blur();
      }}
      onPaste={event => {
        const pasted = event.clipboardData?.getData('text/plain');
        if (pasted === undefined || field.current?.contentEditable === 'plaintext-only') return;
        event.preventDefault();
        document.execCommand('insertText', false, pasted);
      }}
      onPointerDown={untold}
      onDblClick={untold}
      onContextMenu={untold}
    />
  );
};
/* what an object says, written as it says: as it is, or as the element that is typed in */
const Words = ({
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
  back?: string;
  typed?: Typed;
}): VNode => {
  const written = writtenAs(words, colour, align, back);
  return typed ? (
    <Typing key="typed" says={words.text ?? ''} written={written} wraps={wraps} typed={typed} />
  ) : (
    <div class={`sc-text${wraps ? ' wraps' : ''}`} {...written}>
      {words.text}
    </div>
  );
};
/* What the background of a memo is drawn as: nothing for none, a value as it was chosen, and a colour of the palette
   as a tint of it on the surface, so that what the memo says is read on it in both themes whatever colour it is
   written in. */
export const memoBack = (fill: string | undefined): string | undefined => {
  const name = fill ?? DEFAULTS.fill;
  if (name === NO_FILL) return undefined;
  return COLOUR_VALUE.test(name) ? name : `color-mix(in srgb, ${colourOf(name)} 30%, var(--editor))`;
};
/* A label or a memo (FR-032): a label is as large as what it says, which is measured where it is drawn and handed
   with it (sizedBy), and a memo wraps what it says in its box, on its background. The background is that of the
   element that holds what the memo says, which is as high as the box at the least: while more is typed than the box
   holds, the background is under all of it. Both are turned about the middle of their box. */
const Text = ({ text, typed }: { text: DeepReadonly<ScribblesText>; typed?: Typed }): VNode => {
  const memo = (text.form ?? DEFAULTS.form) === 'memo';
  const [width, height] = [Math.max(1, text.width ?? 0), Math.max(1, text.height ?? 0)];
  return (
    <g
      data-el={text.id}
      data-item={text.id}
      data-type="text"
      data-form={memo ? 'memo' : 'label'}
      data-typed={typed ? '' : undefined}
      transform={placed(text)}
    >
      <foreignObject class="sc-words" width={width} height={height}>
        <Words
          words={text}
          colour={text.colour}
          align={text.align ?? 'left'}
          wraps={memo}
          back={memo ? memoBack(text.fill) : undefined}
          typed={typed}
        />
      </foreignObject>
    </g>
  );
};
/* The text a shape carries (FR-035): wrapped in the part of the box its primitive has for one, in the middle of it,
   and turned and moved with the shape, in whose drawing it is. */
const ShapeText = ({
  shape,
  primitive,
  typed,
}: {
  shape: DeepReadonly<ScribblesShape>;
  primitive: Primitive;
  typed?: Typed;
}): VNode => (
  <foreignObject
    class="sc-words"
    data-part="text"
    x={said(primitive.text.x * shape.width)}
    y={said(primitive.text.y * shape.height)}
    width={said(Math.max(1, primitive.text.width * shape.width))}
    height={said(Math.max(1, primitive.text.height * shape.height))}
  >
    <div class="sc-within">
      <Words words={shape} colour={shape.textColour} align={shape.align ?? 'centre'} wraps typed={typed} />
    </div>
  </foreignObject>
);
/* The text a connection line carries (FR-035): at the middle of its route, wherever its ends are, on the colour of
   the surface so that the line does not go through it. */
const LineText = ({
  line,
  at,
  typed,
}: {
  line: DeepReadonly<ScribblesLine>;
  at: readonly [number, number];
  typed?: Typed;
}): VNode => (
  <foreignObject class="sc-words" data-part="text" x={said(at[0])} y={said(at[1])} width="1" height="1">
    <div class="sc-about">
      <Words words={line} colour={line.textColour} align={line.align ?? 'centre'} wraps={false} typed={typed} />
    </div>
  </foreignObject>
);

/* A stroke: a line through its points, as its pen draws it. A brush is a filled outline; with a stroke type that is
   not solid it shows where the line through its points is drawn. */
const Stroke = ({ stroke }: { stroke: DeepReadonly<ScribblesStroke> }): VNode => {
  const pen = stroke.pen ?? DEFAULTS.pen;
  const look = PEN_LOOKS[pen];
  const width = (stroke.size ?? DEFAULTS.size) * look.times;
  const dash = stroke.dash ?? DEFAULTS.dash;
  const dashes = dashesOf(dash, width, look.ends);
  const colour = colourOf(stroke.colour);
  const marks = { 'data-el': stroke.id, 'data-type': 'stroke', 'data-pen': pen, 'data-dash': dash };
  if (!look.outline)
    return (
      <path
        {...marks}
        transform={placed(stroke)}
        d={smoothPath(stroke.points)}
        fill="none"
        stroke={colour}
        stroke-width={width}
        stroke-linecap={look.ends}
        stroke-linejoin="round"
        stroke-dasharray={dashes}
        opacity={look.opacity === 1 ? undefined : look.opacity}
      />
    );
  const outline = <path d={brushOutline(stroke.points, stroke.widths, width)} fill={colour} stroke="none" />;
  if (!dashes)
    return (
      <g {...marks} transform={placed(stroke)}>
        {outline}
      </g>
    );
  const widest = width * Math.max(1, ...(stroke.widths ?? []));
  return (
    <g {...marks} transform={placed(stroke)}>
      <mask
        id={`sc-dash-${stroke.id}`}
        maskUnits="userSpaceOnUse"
        x={-widest}
        y={-widest}
        width={stroke.width + 2 * widest}
        height={stroke.height + 2 * widest}
      >
        <path
          d={smoothPath(stroke.points)}
          fill="none"
          stroke="#fff"
          stroke-width={widest + 2}
          stroke-linecap="butt"
          stroke-dasharray={dashesOf(dash, width, 'butt')}
        />
      </mask>
      <g mask={`url(#sc-dash-${stroke.id})`}>{outline}</g>
    </g>
  );
};

/* How a shape looks: the forms of its primitive at the size of its box, each with what it is filled with, and the
   line all of them are drawn with. A form is brought to the size by its numbers and not by a scale of what is drawn,
   so the line is as wide at every size. Nothing for a shape of a primitive the tool has not, which is not handed to it
   (reads.ts). */
export interface ShapeLook {
  colour: string;
  width: number;
  dashes: string | undefined;
  forms: { form: Stretched; fill: string }[];
}
const NONE = 'none';
/* what a form is filled with: the fill of its shape, which can be none, the colour of its line, or nothing */
const filled = (form: DeepReadonly<Form>, fill: string, colour: string): string =>
  form.is === 'line' || form.paint === 'none' ? NONE : form.paint === 'line' ? colour : fill;
export function shapeLook(shape: DeepReadonly<ScribblesShape>): ShapeLook | undefined {
  const primitive = primitiveOf(shape.primitive);
  if (!primitive) return undefined;
  const width = shape.size ?? DEFAULTS.size;
  const colour = colourOf(shape.colour);
  const fill = (shape.fill ?? DEFAULTS.fill) === NO_FILL ? NONE : colourOf(shape.fill);
  return {
    colour,
    width,
    dashes: dashesOf(shape.dash ?? DEFAULTS.dash, width, 'round'),
    forms: primitive.forms.map(form => ({
      form: stretched(form as Form, shape.width, shape.height),
      fill: filled(form, fill, colour),
    })),
  };
}
/* a form as the SVG has it */
const formed = (form: Stretched, fill: string): VNode => {
  switch (form.is) {
    case 'path':
      return <path d={form.d} fill={fill} />;
    case 'rect':
      return <rect x={form.x} y={form.y} width={form.width} height={form.height} rx={form.rx} fill={fill} />;
    case 'ellipse':
      return <ellipse cx={form.cx} cy={form.cy} rx={form.rx} ry={form.ry} fill={fill} />;
    case 'polygon':
      return <polygon points={form.points} fill={fill} />;
    case 'line':
      return <line x1={form.x1} y1={form.y1} x2={form.x2} y2={form.y2} />;
  }
};
/* how large a primitive is drawn where the Toolbox offers it, at most: so wide and so high */
const SKETCH = [22, 16] as const;
/* A primitive as the Toolbox shows it (FR-015): its forms, as large as fits with the proportions it is dropped with,
   in the colour of the text beside it. What a shape fills is not filled, and what is filled with the line is. */
export const Sketch = ({ primitive }: { primitive: Primitive }): VNode => {
  const by = Math.min(SKETCH[0] / primitive.width, SKETCH[1] / primitive.height);
  const [width, height] = [primitive.width * by, primitive.height * by];
  return (
    <svg
      class="sc-sketch"
      viewBox={`-1 -1 ${SKETCH[0] + 2} ${SKETCH[1] + 2}`}
      width={SKETCH[0] + 2}
      height={SKETCH[1] + 2}
      aria-hidden="true"
    >
      <g
        transform={`translate(${said((SKETCH[0] - width) / 2)} ${said((SKETCH[1] - height) / 2)})`}
        fill="none"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        {primitive.forms.map(form => formed(stretched(form, width, height), filled(form, NONE, 'currentColor')))}
      </g>
    </svg>
  );
};

/* A shape: the forms of its primitive, turned as the shape is, and over them what it says. */
const Shape = ({ shape, typed }: { shape: DeepReadonly<ScribblesShape>; typed?: Typed }): VNode | null => {
  const look = shapeLook(shape);
  const primitive = primitiveOf(shape.primitive);
  if (!look || !primitive) return null;
  return (
    <g
      data-el={shape.id}
      data-item={shape.id}
      data-type="shape"
      data-primitive={shape.primitive}
      data-dash={shape.dash ?? DEFAULTS.dash}
      transform={placed(shape)}
      stroke={look.colour}
      stroke-width={look.width}
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-dasharray={look.dashes}
    >
      {look.forms.map(part => formed(part.form, part.fill))}
      {shape.text || typed ? <ShapeText shape={shape} primitive={primitive} typed={typed} /> : null}
    </g>
  );
};

/* What a connection line is drawn with (FR-020, FR-022, FR-023): its colour, the width of its line and its dash
   pattern, the path of its route from where its ends are now, the middle of that route, and what is drawn at its
   begin and at its end, each a path that is put where the end is and turned the way the line points there. */
export interface LineLook {
  colour: string;
  width: number;
  dashes: string | undefined;
  d: string;
  middle: readonly [number, number];
  marks: { at: 'begin' | 'end'; d: string; fill: string; placed: string }[];
}
export function lineLook(line: DeepReadonly<ScribblesLine>, among: Among): LineLook {
  const colour = colourOf(line.colour);
  const width = line.size ?? DEFAULTS.size;
  const route = routeOf(line, among);
  const marks: LineLook['marks'] = [];
  const mark = (at: 'begin' | 'end', type: ScribblesLineEnd, tip: Tip): void => {
    const of = markOf(type, width);
    if (of)
      marks.push({
        at,
        d: of.d,
        fill: of.filled ? colour : NONE,
        placed: `translate(${said(tip.x)} ${said(tip.y)}) rotate(${said(tip.angle)})`,
      });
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
/* a line as its look says: its route, which alone has the stroke type, and what is at its ends */
export const LineDrawn = ({ look }: { look: LineLook }): VNode => (
  <>
    <path data-part="route" d={look.d} stroke-dasharray={look.dashes} />
    {look.marks.map(mark => (
      <path key={mark.at} data-part={mark.at} d={mark.d} fill={mark.fill} transform={mark.placed} />
    ))}
  </>
);
/* A connection line, between where its ends are now: an end that is on an anchor point of a shape is there however
   the shape was moved, turned or scaled. What it says is at the middle of its route. */
const Line = ({ line, among, typed }: { line: DeepReadonly<ScribblesLine>; among: Among; typed?: Typed }): VNode => {
  const look = lineLook(line, among);
  return (
    <g
      data-el={line.id}
      data-type="line"
      data-route={line.route ?? DEFAULTS.route}
      data-dash={line.dash ?? DEFAULTS.dash}
      data-begin={line.begin ?? DEFAULTS.end}
      data-end={line.end ?? DEFAULTS.end}
      fill="none"
      stroke={look.colour}
      stroke-width={look.width}
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <LineDrawn look={look} />
      {line.text || typed ? <LineText line={line} at={look.middle} typed={typed} /> : null}
    </g>
  );
};

/* one object as it is drawn, and as it is typed into where it is */
const drawn = (object: DeepReadonly<ScribblesObject>, among: Among, typed?: Typed): VNode | null =>
  object.type === 'stroke' ? (
    <Stroke stroke={object} />
  ) : object.type === 'shape' ? (
    <Shape shape={object} typed={typed} />
  ) : object.type === 'line' ? (
    <Line line={object} among={among} typed={typed} />
  ) : (
    <Text text={object} typed={typed} />
  );
/* An object is drawn again when it is another object than it was; a line also when a shape one of its ends is on is
   another one, as its route starts from where that shape is; and the object that is typed into when that begins and
   ends. */
const Drawn = ({
  object,
  among,
  typed,
}: {
  object: DeepReadonly<ScribblesObject>;
  among: Among;
  typed?: Typed;
}): VNode | null => {
  const [from, to] =
    object.type === 'line'
      ? [object.from.object && among.get(object.from.object), object.to.object && among.get(object.to.object)]
      : [undefined, undefined];
  return useMemo(() => drawn(object, among, typed), [object, from, to, typed]);
};

/* The objects of a drawing, from the one that lies under all to the one that lies over all. among is the objects an
   end of a line may be on, where those are more than the ones that are drawn here; typed is the text that is typed in
   place, of the object of these it is the text of. */
export const Objects = ({
  objects,
  among,
  typed,
}: {
  objects: readonly DeepReadonly<ScribblesObject>[];
  among?: Among;
  typed?: Typed;
}): VNode => {
  const all = useMemo(() => among ?? amongOf(objects), [objects, among]);
  return (
    <>
      {stacked(objects).map(object => (
        <Drawn
          key={object.id}
          object={object}
          among={all}
          typed={typed && typed.id === object.id ? typed : undefined}
        />
      ))}
    </>
  );
};
