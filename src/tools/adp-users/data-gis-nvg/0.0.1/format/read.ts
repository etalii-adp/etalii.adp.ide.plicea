/* An NVG file as the tool reads it (etalii.adp spec 117, FR-006, FR-012, data-model.md): its version and namespace,
   and its elements in the file's order, each with where its text is, so that every change is a splice of that text
   alone (write.ts). Read with saxes, which says where a text stops being well-formed XML: such a text is a fault at its
   line and column, and the tool keeps showing the last document it could read. What NVG does not know of, as
   comments, metadata, foreign attributes, extension and ExtendedData, is kept in the text and never read. */
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { present } from '../../../../../core/platform/present';

/* the namespace of NVG 2.0 */
export const NVG_NAMESPACE = 'https://tide.act.nato.int/schemas/2012/10/nvg';

/* the elements of NVG 2.0 the tool draws and changes, as its schema names them (nvg.data.2.0.xsd, ContentGroup) */
export const SHAPES = [
  'point',
  'multipoint',
  'polyline',
  'polygon',
  'circle',
  'ellipse',
  'rect',
  'arc',
  'arcband',
  'corridor',
  'orbit',
  'arrow',
  'text',
  'content-item',
] as const;
export const GROUPS = ['g', 'composite'] as const;
export type NvgType = (typeof SHAPES)[number] | (typeof GROUPS)[number];
const TYPES: ReadonlySet<string> = new Set([...SHAPES, ...GROUPS]);

/* the measures an element of NVG may have, in metres and degrees (nvg.data.2.0.xsd) */
const MEASURES = [
  'r',
  'rx',
  'ry',
  'minr',
  'maxr',
  'width',
  'startangle',
  'endangle',
  'rotation',
  'minaltitude',
  'maxaltitude',
  'z',
] as const;
export type Measure = (typeof MEASURES)[number];

/* where something is in the text, as offsets into it: from start, up to end */
export interface Span {
  readonly start: number;
  readonly end: number;
}
/* an attribute as written, with where its value is between its quotes and where the whole of it is */
export interface Attribute {
  readonly name: string;
  readonly value: string;
  readonly span: Span;
  readonly valueSpan: Span;
}
/* a symbol as `<scheme>:<code>` names it, as app6d:10031000001211000000 */
export interface SymbolCode {
  readonly scheme: string;
  readonly code: string;
}
export interface NvgElement {
  readonly type: NvgType;
  /* its uri where it has one, else @ and its place among its siblings from 1, under its group's: @3, @3.1 */
  readonly key: string;
  readonly uri?: string;
  readonly label?: string;
  readonly symbol?: SymbolCode;
  /* the modifiers of its symbol, by their names, from `name:value;name:value` */
  readonly modifiers: Readonly<Record<string, string>>;
  readonly style?: string;
  /* its places, longitude and latitude in degrees: its point, its centre, or the points of its line */
  readonly places: ReadonlyArray<readonly [number, number]>;
  readonly measures: Readonly<Partial<Record<Measure, number>>>;
  readonly time?: { readonly stamp?: string; readonly begin?: string; readonly end?: string };
  /* the text of a text element */
  readonly content?: string;
  readonly children?: readonly NvgElement[];
  /* the whole of it in the file, its start tag, and its attributes as written */
  readonly span: Span;
  readonly tag: Span;
  readonly attributes: readonly Attribute[];
  /* where it starts, by line and column from 1 */
  readonly line: number;
  readonly column: number;
}
/* where a text stops being well-formed XML, or is no NVG */
export interface NvgFault {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}
export interface NvgDocument {
  readonly text: string;
  /* the root's version, as written; nothing where it names none */
  readonly version?: string;
  readonly namespace?: string;
  readonly elements: readonly NvgElement[];
  /* the start tag of the root and where its content ends, for a splice that adds an element at its end */
  readonly root?: { readonly tag: Span; readonly attributes: readonly Attribute[]; readonly close?: Span };
  readonly fault?: NvgFault;
}

/* the attributes of a start tag as written, with where each is */
const ATTRIBUTE = /(?<![^\s=/>"'])([^\s=/>"']+)\s*=\s*("([^"]*)"|'([^']*)')/g;
/* The attributes of an XML tag of an NVG text, each with where its name and value are. */
export function attributesOf(text: string, tag: Span): Attribute[] {
  const inside = text.slice(tag.start, tag.end);
  const found: Attribute[] = [];
  ATTRIBUTE.lastIndex = 0;
  for (let match = ATTRIBUTE.exec(inside); match; match = ATTRIBUTE.exec(inside)) {
    const start = tag.start + match.index;
    const quoted = present(match[2], 'match[2]');
    const valueStart = start + match[0].length - quoted.length + 1;
    found.push({
      name: present(match[1], 'match[1]'),
      value: unescaped(match[3] ?? match[4] ?? ''),
      span: { start, end: start + match[0].length },
      valueSpan: { start: valueStart, end: valueStart + quoted.length - 2 },
    });
  }
  return found;
}
const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescaped = (value: string): string =>
  value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, name: string) =>
    name.startsWith('#x')
      ? String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      : name.startsWith('#')
        ? String.fromCodePoint(Number.parseInt(name.slice(1), 10))
        : present(ENTITIES[name], 'ENTITIES[name]'),
  );

/* `x,y x,y`: longitude and latitude pairs; nothing of a pair that is not two numbers */
export function placesOf(points: string): Array<[number, number]> {
  return points
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap(pair => {
      const [x, y] = pair.split(',').map(Number);
      return pair.split(',').length === 2 && Number.isFinite(x) && Number.isFinite(y)
        ? [[present(x, 'x'), present(y, 'y')] as [number, number]]
        : [];
    });
}
/* `name:value;name:value`, as a symbol's modifiers are written */
export function modifiersOf(said: string | undefined): Record<string, string> {
  const found: Record<string, string> = {};
  for (const part of (said ?? '').split(';')) {
    const colon = part.indexOf(':');
    if (colon > 0) {
      found[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
    }
  }
  return found;
}
/* `<scheme>:<code>` (SymbolCodeType); nothing of one that is not that, or of NVG's own unknown:unknown */
export function symbolOf(said: string | undefined): SymbolCode | undefined {
  const found = said ? /^([a-zA-Z0-9]+):(.+)$/.exec(said.trim()) : null;
  if (!found || (found[1] === 'unknown' && found[2] === 'unknown')) {
    return undefined;
  }
  return { scheme: present(found[1], 'found[1]').toLowerCase(), code: present(found[2], 'found[2]') };
}

/* what is being read of an element until its end tag */
interface Open {
  type: NvgType;
  key: string;
  attributes: Attribute[];
  tag: Span;
  line: number;
  column: number;
  children: NvgElement[];
  content: string;
  time: { stamp?: string; begin?: string; end?: string };
  /* the child element of it being read for its time, by its name */
  reading?: string;
}
const localOf = (tag: { name: string; local?: string }): string => tag.local ?? tag.name.replace(/^.*:/, '');

/* an element as read, from its start tag, its children and its end */
function elementOf(open: Open, end: number): NvgElement {
  const value = (name: string): string | undefined => open.attributes.find(one => one.name === name)?.value;
  const number = (name: string): number | undefined => {
    const said = value(name);
    const found = said === undefined ? Number.NaN : Number(said);
    return Number.isFinite(found) ? found : undefined;
  };
  const places: Array<[number, number]> = [];
  const points = value('points');
  if (points !== undefined) {
    places.push(...placesOf(points));
  } else {
    const x = number('x') ?? number('cx');
    const y = number('y') ?? number('cy');
    if (x !== undefined && y !== undefined) {
      places.push([x, y]);
    }
  }
  const measures: Partial<Record<Measure, number>> = {};
  for (const measure of MEASURES) {
    const found = number(measure);
    if (found !== undefined) {
      measures[measure] = found;
    }
  }
  const uri = value('uri');
  const label = value('label');
  const style = value('style');
  const symbol = symbolOf(value('symbol'));
  const time = open.time.stamp || open.time.begin || open.time.end ? open.time : undefined;
  return {
    type: open.type,
    key: uri || open.key,
    ...(uri ? { uri } : {}),
    ...(label !== undefined ? { label } : {}),
    ...(symbol ? { symbol } : {}),
    modifiers: modifiersOf(value('modifiers')),
    ...(style !== undefined ? { style } : {}),
    places,
    measures,
    ...(time ? { time } : {}),
    ...(open.type === 'text' ? { content: open.content.trim() } : {}),
    ...(open.type === 'g' || open.type === 'composite' ? { children: open.children } : {}),
    span: { start: open.tag.start, end },
    tag: open.tag,
    attributes: open.attributes,
    line: open.line,
    column: open.column,
  };
}

/* the line and column of an offset, from 1 */
export function placeOf(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let start = 0;
  for (let at = text.indexOf('\n'); at >= 0 && at < offset; at = text.indexOf('\n', at + 1)) {
    line++;
    start = at + 1;
  }
  return { line, column: offset - start + 1 };
}

/** What an NVG file holds, from its text. A text that is not well-formed is a fault, with what was read before it. */
export function readNvg(text: string): NvgDocument {
  const parser = new SaxesParser({ xmlns: true, position: true });
  const stack: Open[] = [];
  const top: NvgElement[] = [];
  /* how many elements each level holds so far, for the keys of those without a uri */
  const counts: number[] = [0];
  let version: string | undefined;
  let namespace: string | undefined;
  let root: { tag: Span; attributes: Attribute[]; close?: Span } | undefined;
  let fault: NvgFault | undefined;
  /* where the text stopped being well-formed: an element that ends there or later was closed by the reader, not by
     the file */
  let faultAt = Infinity;
  let tagStart = 0;
  /* how deep the reader is in what NVG does not draw (metadata, extension, ExtendedData, a foreign element) */
  let foreign = 0;
  let depth = 0;
  parser.on('error', error => {
    if (fault) {
      return;
    }
    fault = { message: error.message.replace(/^\d+:\d+: /, ''), line: parser.line, column: parser.column };
    faultAt = parser.position;
  });
  parser.on('opentagstart', tag => {
    /* the position is past the name and the character that ended it */
    tagStart = parser.position - tag.name.length - 2;
  });
  parser.on('opentag', (tag: SaxesTagNS) => {
    /* nothing after a fault is read: the elements before it are what the file still says */
    if (fault) {
      return;
    }
    const span = { start: tagStart, end: parser.position };
    const local = localOf(tag);
    depth++;
    if (depth === 1) {
      namespace = tag.uri;
      const attributes = attributesOf(text, span);
      version = attributes.find(one => one.name === 'version')?.value;
      root = { tag: span, attributes };
      if (local !== 'nvg' && !fault) {
        const at = placeOf(text, span.start);
        fault = { message: `The root element is ${tag.name}, and an NVG file's is nvg.`, ...at };
      }
      return;
    }
    const parent = stack.at(-1);
    /* the time of an element: its TimeStamp, or the begin and end of its TimeSpan */
    if (
      parent &&
      ((!foreign && (local === 'TimeStamp' || local === 'TimeSpan')) ||
        (foreign === 1 && parent.reading === 'TimeSpan' && (local === 'begin' || local === 'end')))
    ) {
      parent.reading = local;
      foreign++;
      return;
    }
    if (foreign || !TYPES.has(local) || (parent && parent.type !== 'g' && parent.type !== 'composite')) {
      foreign++;
      return;
    }
    const at = placeOf(text, span.start);
    const count = (counts.at(-1) ?? 0) + 1;
    counts[counts.length - 1] = count;
    const open: Open = {
      type: local as NvgType,
      key: `${parent ? parent.key + '.' : '@'}${count}`,
      attributes: attributesOf(text, span),
      tag: span,
      line: at.line,
      column: at.column,
      children: [],
      content: '',
      time: {},
    };
    stack.push(open);
    counts.push(0);
  });
  parser.on('text', said => {
    if (fault) {
      return;
    }
    const open = stack.at(-1);
    if (!open) {
      return;
    }
    if (open.reading === 'TimeStamp') {
      open.time.stamp = (open.time.stamp ?? '') + said.trim();
    } else if (open.reading === 'begin') {
      open.time.begin = (open.time.begin ?? '') + said.trim();
    } else if (open.reading === 'end') {
      open.time.end = (open.time.end ?? '') + said.trim();
    } else if (!foreign) {
      open.content += said;
    }
  });
  parser.on('closetag', tag => {
    if (fault) {
      return;
    }
    depth--;
    if (depth === 0) {
      if (root) {
        root.close = { start: parser.position - tag.name.length - 3, end: parser.position };
      }
      return;
    }
    if (foreign) {
      foreign--;
      const open = stack.at(-1);
      const local = localOf(tag);
      if (open && open.reading === local) {
        open.reading = local === 'begin' || local === 'end' ? 'TimeSpan' : undefined;
      }
      return;
    }
    const open = stack.pop();
    counts.pop();
    if (!open) {
      return;
    }
    const element = elementOf(open, parser.position);
    const parent = stack.at(-1);
    if (parent) {
      parent.children.push(element);
    } else {
      top.push(element);
    }
  });
  try {
    parser.write(text).close();
  } catch (error) {
    if (!fault) {
      const message = error instanceof Error ? error.message.replace(/^\d+:\d+: /, '') : String(error);
      fault = { message, line: parser.line, column: parser.column };
    }
  }
  const whole = (elements: NvgElement[]): NvgElement[] =>
    elements
      .filter(element => element.span.end < faultAt)
      .map(element => (element.children ? { ...element, children: whole([...element.children]) } : element));
  if (!root && !fault) {
    fault = { message: 'The file holds no element.', line: 1, column: 1 };
  }
  return {
    text,
    ...(version !== undefined ? { version } : {}),
    ...(namespace !== undefined ? { namespace } : {}),
    elements: whole(top),
    ...(root ? { root } : {}),
    ...(fault ? { fault } : {}),
  };
}

/* every element of a document, a group before its parts */
export const allOf = (elements: readonly NvgElement[]): NvgElement[] =>
  elements.flatMap(element => [element, ...allOf(element.children ?? [])]);
