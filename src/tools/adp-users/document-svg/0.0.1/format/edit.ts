/* What a person or the agent does to an SVG, each from the text of the file to its text after it, with the keys of what
   is selected then. Everything is written by splices (write.ts, transform.ts), so what a change is not about stays byte
   for byte as it was: the ids, groups, definitions, styles, comments and white space of the file. What cannot be done is
   thrown as an Error that says why. */
import { type Box, type Point, moved, said } from './matrix';
import { placesIn, topmost, transformed, writePoints } from './transform';
import { type SvgDocument, type SvgNode, attribute, isShape, kindOf, nameOf, readSvg, viewOf } from './read';
import { type Segment, readPath, segmentsOf, writeSegments } from './path';
import { isPlain, lengthOf } from './style';
import { boxOfDrawing, pointsIn } from './geometry';
import { type Edited, added, changeable, nodeOf, setAttributes } from './elements';
import { type Splice, applied, escaped, placeOf } from '../../../../libraries/library-xml/0.0.1/public';
import { attributesSet, fragmentOf, markupOf, newSvgId, referring, renamedTo } from './write';
import { prefixesOf } from './arrange';

/** Puts the same room between elements, across or down; the first and the last stay where they are. */
export function distributed(text: string, boxes: ReadonlyMap<string, Box>, across: boolean): string {
  const start = (box: Box): number => (across ? box.x : box.y);
  const size = (box: Box): number => (across ? box.width : box.height);
  const row = [...boxes].sort(([, a], [, b]) => start(a) - start(b));
  const [first, last] = [row[0]?.[1], row.at(-1)?.[1]];
  if (row.length < 3 || !first || !last) {
    throw new Error('Three elements or more are needed to put the same room between them.');
  }
  const taken = row.reduce((sum, [, box]) => sum + size(box), 0);
  const room = (start(last) + size(last) - start(first) - taken) / (row.length - 1);
  let at = start(first);
  return transformed(
    text,
    new Map(
      row.map(([key, box]) => {
        const by = at - start(box);
        at += size(box) + room;
        return [key, across ? moved(by, 0) : moved(0, by)];
      }),
    ),
  );
}

/* ---- the points of a shape --------------------------------------------------------------------------------------------- */

/** The path of a shape that is worked on by its points: a path, a line or a polygon; none for any other. */
export function pathOf(node: SvgNode): Segment[] | undefined {
  if (node.local === 'path') {
    const { commands, at } = readPath(attribute(node, 'd') ?? '');
    return at === undefined && commands.length ? segmentsOf(commands) : undefined;
  }
  if (node.local === 'line') {
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(name => lengthOf(attribute(node, name)) ?? 0);
    return [
      { type: 'M', to: { x: x1 ?? 0, y: y1 ?? 0 } },
      { type: 'L', to: { x: x2 ?? 0, y: y2 ?? 0 } },
    ];
  }
  if (node.local !== 'polyline' && node.local !== 'polygon') {
    return undefined;
  }
  const points = pointsIn(attribute(node, 'points'));
  const first = points[0];
  return first
    ? [
        ...points.map((to, i): Segment => ({ type: i ? 'L' : 'M', to })),
        ...(node.local === 'polygon' ? [{ type: 'Z', to: first } as const] : []),
      ]
    : undefined;
}
/** Writes a path back into its element, which stays what it is where that can still say it, and becomes a path else. */
export function setPath(text: string, key: string, segments: readonly Segment[]): string {
  const document = changeable(text);
  const node = nodeOf(document, key);
  const places = placesIn(document, node);
  const drawn = segments.filter(one => one.type !== 'Z');
  const straight = drawn.every((one, i) => one.type === (i ? 'L' : 'M'));
  const closes = segments.at(-1)?.type === 'Z';
  if (node.local === 'line' && straight && drawn.length === 2 && !closes) {
    const [from, to] = drawn.map(one => one.to);
    return setAttributes(text, key, {
      x1: said(from?.x ?? 0, places),
      y1: said(from?.y ?? 0, places),
      x2: said(to?.x ?? 0, places),
      y2: said(to?.y ?? 0, places),
    });
  }
  if ((node.local === 'polyline' || node.local === 'polygon') && straight && closes === (node.local === 'polygon')) {
    return setAttributes(text, key, {
      points: writePoints(
        drawn.map(one => one.to),
        places,
      ),
    });
  }
  const d = writeSegments(segments, places);
  return node.local === 'path' ? setAttributes(text, key, { d }) : asPath(text, node, d);
}
const GEOMETRY = ['x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'points'];
function asPath(text: string, node: SvgNode, d: string): string {
  const gone = Object.fromEntries(
    GEOMETRY.flatMap(name => (attribute(node, name) === undefined ? [] : [[name, null]])),
  );
  return applied(text, [...attributesSet(text, node, { ...gone, d }), ...renamedTo(node, 'path')]);
}
/** Turns shapes into paths, whose points can then be worked on. */
export function toPath(text: string, keys: readonly string[]): string {
  let now = text;
  for (const key of keys) {
    const document = changeable(now);
    const node = nodeOf(document, key);
    if (!isShape(node)) {
      throw new Error(`${nameOf(node)} is no shape, so it cannot become a path.`);
    }
    if (node.local === 'path') {
      continue;
    }
    if (!GEOMETRY.every(name => name === 'points' || isPlain(attribute(node, name)))) {
      throw new Error(
        `${nameOf(node)} is placed in other units than those of the drawing, so it cannot become a path.`,
      );
    }
    const segments = pathOf(node) ?? outlineOf(node);
    now = asPath(now, node, writeSegments(segments, placesIn(document, node)));
  }
  return now;
}
/* the outline of a rectangle, a circle or an ellipse */
function outlineOf(node: SvgNode): Segment[] {
  const n = (name: string): number | undefined => lengthOf(attribute(node, name));
  const arc = (rx: number, ry: number, x: number, y: number): Segment => ({
    type: 'A',
    rx,
    ry,
    angle: 0,
    large: false,
    sweep: true,
    to: { x, y },
  });
  const line = (x: number, y: number): Segment => ({ type: 'L', to: { x, y } });
  if (node.local !== 'rect') {
    const [cx, cy] = [n('cx') ?? 0, n('cy') ?? 0];
    const rx = n('r') ?? n('rx') ?? 0;
    const ry = n('r') ?? n('ry') ?? 0;
    const start = { x: cx - rx, y: cy };
    return [
      { type: 'M', to: start },
      arc(rx, ry, cx, cy - ry),
      arc(rx, ry, cx + rx, cy),
      arc(rx, ry, cx, cy + ry),
      arc(rx, ry, cx - rx, cy),
      { type: 'Z', to: start },
    ];
  }
  const [x, y, w, h] = [n('x') ?? 0, n('y') ?? 0, n('width') ?? 0, n('height') ?? 0];
  const rx = Math.min(n('rx') ?? n('ry') ?? 0, w / 2);
  const ry = Math.min(n('ry') ?? n('rx') ?? 0, h / 2);
  const start = { x: x + rx, y };
  if (!rx || !ry) {
    const corner = { x, y };
    return [{ type: 'M', to: corner }, line(x + w, y), line(x + w, y + h), line(x, y + h), { type: 'Z', to: corner }];
  }
  return [
    { type: 'M', to: start },
    line(x + w - rx, y),
    arc(rx, ry, x + w, y + ry),
    line(x + w, y + h - ry),
    arc(rx, ry, x + w - rx, y + h),
    line(x + rx, y + h),
    arc(rx, ry, x, y + h - ry),
    line(x, y + ry),
    arc(rx, ry, x + rx, y),
    { type: 'Z', to: start },
  ];
}

/* ---- new shapes --------------------------------------------------------------------------------------------------------- */

export type NewShape =
  | ({ readonly what: 'rect' | 'ellipse' } & Box)
  | { readonly what: 'line'; readonly from: Point; readonly to: Point }
  | { readonly what: 'text'; readonly at: Point; readonly text: string; readonly size: number }
  | { readonly what: 'path'; readonly segments: readonly Segment[] };
/** The markup of a new shape, in the units of the drawing, with what it looks like. */
export function shapeMarkup(shape: NewShape, look: Readonly<Record<string, string>>, places: number): string {
  const n = (value: number): string => said(value, places);
  const written = (name: string, set: Readonly<Record<string, string>>, holds = ''): string => {
    const attributes = Object.entries({ id: newSvgId(), ...set, ...look })
      .map(([key, value]) => ` ${key}="${escaped(value)}"`)
      .join('');
    return holds ? `<${name}${attributes}>${holds}</${name}>` : `<${name}${attributes}/>`;
  };
  switch (shape.what) {
    case 'rect':
      return written('rect', { x: n(shape.x), y: n(shape.y), width: n(shape.width), height: n(shape.height) });
    case 'ellipse': {
      const [rx, ry] = [shape.width / 2, shape.height / 2];
      const middle = { cx: n(shape.x + rx), cy: n(shape.y + ry) };
      return n(rx) === n(ry)
        ? written('circle', { ...middle, r: n(rx) })
        : written('ellipse', { ...middle, rx: n(rx), ry: n(ry) });
    }
    case 'line':
      return written('line', { x1: n(shape.from.x), y1: n(shape.from.y), x2: n(shape.to.x), y2: n(shape.to.y) });
    case 'text': {
      const lines = shape.text.split('\n');
      const holds =
        lines.length === 1
          ? escaped(shape.text)
          : lines
              .map((line, i) => `<tspan x="${n(shape.at.x)}" dy="${i ? '1.2em' : '0'}">${escaped(line) || ' '}</tspan>`)
              .join('');
      return written('text', { x: n(shape.at.x), y: n(shape.at.y), 'font-size': n(shape.size) }, holds);
    }
    default:
      return written('path', { d: writeSegments(shape.segments, places) });
  }
}
/** Adds a new shape in front of what a group holds. */
export function addedShape(
  text: string,
  shape: NewShape,
  look: Readonly<Record<string, string>>,
  into?: string,
): Edited {
  const document = changeable(text);
  return added(text, [shapeMarkup(shape, look, placesIn(document, undefined))], into);
}

/* ---- the drawing itself --------------------------------------------------------------------------------------------------- */

/** Sets the part of the plane a drawing shows. Its width and height, where it says them, follow it in its proportions. */
export function setView(text: string, view: Box): string {
  const { root } = changeable(text);
  if (!(view.width > 0) || !(view.height > 0)) {
    throw new Error('A drawing is wider and higher than nothing.');
  }
  const was = viewOf(root);
  const n = (value: number): string => said(value, 3);
  const set: Record<string, string> = { viewBox: [view.x, view.y, view.width, view.height].map(n).join(' ') };
  for (const [name, now, before] of [
    ['width', view.width, was.width],
    ['height', view.height, was.height],
  ] as const) {
    const match = /^([\d.]+)\s*([a-z]*)$/i.exec((attribute(root, name) ?? '').trim());
    if (match) {
      set[name] = `${n((Number(match[1]) * now) / before)}${match[2] ?? ''}`;
    }
  }
  return applied(text, attributesSet(text, root, set));
}
/** Makes the drawing as large as what is drawn, with some room around it. */
export function fitted(text: string, box: Box | undefined, room = 0): string {
  const document = changeable(text);
  const around = box ?? boxOfDrawing(document);
  if (!around || !(around.width + around.height > 0)) {
    throw new Error('There is nothing drawn to fit the drawing to.');
  }
  return setView(text, {
    x: around.x - room,
    y: around.y - room,
    width: around.width + 2 * room,
    height: around.height + 2 * room,
  });
}

/** Markup a person pasted or the agent wrote, as the elements it is put in with: what is wrong or not taken is refused. */
export function markupsOf(markup: string, document: SvgDocument): string[] {
  const inside = markup
    .trim()
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .replace(/^<!DOCTYPE[^>]*>\s*/i, '');
  const fragment = fragmentOf(inside);
  if (fragment.fault || !fragment.root) {
    const line = placeOf(fragment.text, 0).line + (fragment.fault?.line ?? 1) - 1;
    throw new Error(
      `The markup is no well-formed XML: ${fragment.fault?.message ?? 'it holds nothing'} (line ${line})`,
    );
  }
  const wrong = [...fragment.byKey.values()].find(
    one =>
      ['script', 'foreignObject', 'iframe'].includes(one.local) ||
      one.element.attributes.some(({ name, value }) => /^on/i.test(name) || /^\s*javascript:/i.test(value)),
  );
  if (wrong) {
    throw new Error('Scripts, handlers of events and foreignObject are not put in a drawing.');
  }
  /* a whole drawing is put in as what it holds */
  const [only] = fragment.root.children;
  const from = fragment.root.children.length === 1 && only?.local === 'svg' ? only : fragment.root;
  const known = prefixesOf(document);
  /* an id the drawing has already gets another one here; what a program the drawing says nothing of wrote is left out */
  const ids = new Map([...fragment.byId.keys()].filter(id => document.byId.has(id)).map(id => [id, newSvgId()]));
  const splices = [...fragment.byKey.values()].slice(1).flatMap(node =>
    node.element.attributes.flatMap(({ name, value, span, valueSpan }): Splice[] => {
      const prefix = /^([\w-]+):/.exec(name)?.[1];
      const now = name === 'id' ? (ids.get(value) ?? value) : referring(name, value, ids);
      if (!prefix || prefix === 'xml' || known.has(prefix)) {
        return now === value ? [] : [{ ...valueSpan, text: escaped(now) }];
      }
      return [{ ...span, text: name === 'xlink:href' ? `href="${escaped(now)}"` : '' }];
    }),
  );
  const way = from === fragment.root ? [] : [0];
  const read = readSvg(applied(fragment.text, splices));
  const holds = way.length ? read.root?.children[0] : read.root;
  if (!holds?.children.length) {
    throw new Error('The markup holds no element.');
  }
  return holds.children.map(one => markupOf(read.text, one));
}

/** What a selection is called in a command: the name of the one, or how many. */
export function calledIn(document: SvgDocument, keys: readonly string[]): string {
  const nodes = topmost(document, keys);
  const [only] = nodes;
  return nodes.length === 1 && only ? nameOf(only) || kindOf(only) : `${nodes.length} elements`;
}
