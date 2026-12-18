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
  DEFAULTS,
  type ScribblesAlign,
  type ScribblesLine,
  type ScribblesObject,
  type ScribblesShape,
  type ScribblesStroke,
  type ScribblesText,
  type ScribblesWords,
} from '../document';
import { amongOf, brushOutline, dashesOf, PEN_LOOKS, said, smoothPath, stacked, type Among } from './geometry';
import { type Primitive, primitiveOf, type Stretched, stretched } from './primitives';
import type { DeepReadonly } from '../../../../core/client/common/tool/kit';
import {
  colourOf,
  placed,
  type Written,
  writtenAs,
  type Typed,
  caretAt,
  untold,
  memoBack,
  NONE,
  filled,
  shapeLook,
  SKETCH,
  type LineLook,
  lineLook,
} from './objects';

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
