/* What the objects of a drawing look like, each a template of its own. An object that is the same object as when it
   was last drawn is not drawn again: the form on disk gives the same object for a line of the file that did not
   change. */
import type { VNode } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DeepReadonly } from '../../../ide/types';
import {
  COLOUR_VALUE,
  DEFAULTS,
  NO_FILL,
  type ScribblesLine,
  type ScribblesLineEnd,
  type ScribblesObject,
  type ScribblesShape,
  type ScribblesStroke,
} from './tools-document';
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
} from './tools-geometry';
import { type Form, type Primitive, primitiveOf, type Stretched, stretched } from './tools-primitives';
import { markOf, type Tip } from './tools-routes';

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
   (tools-reads.ts). */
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

/* A shape: the forms of its primitive, turned as the shape is. */
const Shape = ({ shape }: { shape: DeepReadonly<ScribblesShape> }): VNode | null => {
  const look = shapeLook(shape);
  if (!look) return null;
  return (
    <g
      data-el={shape.id}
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
    </g>
  );
};

/* What a connection line is drawn with (FR-020, FR-022, FR-023): its colour, the width of its line and its dash
   pattern, the path of its route from where its ends are now, and what is drawn at its begin and at its end, each a
   path that is put where the end is and turned the way the line points there. */
export interface LineLook {
  colour: string;
  width: number;
  dashes: string | undefined;
  d: string;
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
  return { colour, width, dashes: dashesOf(line.dash ?? DEFAULTS.dash, width, 'round'), d: route.d, marks };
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
   the shape was moved, turned or scaled. */
const Line = ({ line, among }: { line: DeepReadonly<ScribblesLine>; among: Among }): VNode => {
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
    </g>
  );
};

/* one object as it is drawn; a type the tool does not draw yet is not handed to it (tools-reads.ts) */
const drawn = (object: DeepReadonly<ScribblesObject>, among: Among): VNode | null =>
  object.type === 'stroke' ? (
    <Stroke stroke={object} />
  ) : object.type === 'shape' ? (
    <Shape shape={object} />
  ) : object.type === 'line' ? (
    <Line line={object} among={among} />
  ) : null;
/* An object is drawn again when it is another object than it was; a line also when a shape one of its ends is on is
   another one, as its route starts from where that shape is. */
const Drawn = ({ object, among }: { object: DeepReadonly<ScribblesObject>; among: Among }): VNode | null => {
  const [from, to] =
    object.type === 'line'
      ? [object.from.object && among.get(object.from.object), object.to.object && among.get(object.to.object)]
      : [undefined, undefined];
  return useMemo(() => drawn(object, among), [object, from, to]);
};

/* The objects of a drawing, from the one that lies under all to the one that lies over all. among is the objects an
   end of a line may be on, where those are more than the ones that are drawn here. */
export const Objects = ({
  objects,
  among,
}: {
  objects: readonly DeepReadonly<ScribblesObject>[];
  among?: Among;
}): VNode => {
  const all = useMemo(() => among ?? amongOf(objects), [objects, among]);
  return (
    <>
      {stacked(objects).map(object => (
        <Drawn key={object.id} object={object} among={all} />
      ))}
    </>
  );
};
