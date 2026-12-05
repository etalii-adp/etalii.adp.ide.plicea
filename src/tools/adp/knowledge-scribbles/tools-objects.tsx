/* What the objects of a drawing look like, each a template of its own. An object that is the same object as when it
   was last drawn is not drawn again: the form on disk gives the same object for a line of the file that did not
   change. */
import type { VNode } from 'preact';
import { useMemo } from 'preact/hooks';
import type { DeepReadonly } from '../../../ide/types';
import { COLOUR_VALUE, DEFAULTS, type ScribblesObject, type ScribblesStroke } from './tools-document';
import { brushOutline, dashesOf, PEN_LOOKS, said, smoothPath, stacked } from './tools-geometry';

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

/* one object as it is drawn; a type the tool does not draw yet is not handed to it (tools-reads.ts) */
const drawn = (object: DeepReadonly<ScribblesObject>): VNode | null =>
  object.type === 'stroke' ? <Stroke stroke={object} /> : null;
const Drawn = ({ object }: { object: DeepReadonly<ScribblesObject> }): VNode | null =>
  useMemo(() => drawn(object), [object]);

/* the objects of a drawing, from the one that lies under all to the one that lies over all */
export const Objects = ({ objects }: { objects: readonly DeepReadonly<ScribblesObject>[] }): VNode => (
  <>
    {stacked(objects).map(object => (
      <Drawn key={object.id} object={object} />
    ))}
  </>
);
