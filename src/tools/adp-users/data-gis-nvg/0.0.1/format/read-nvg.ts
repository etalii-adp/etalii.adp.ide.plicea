/* Reads an NVG document into its elements, with what cannot be read of it. */
import {
  type Attribute,
  MEASURES,
  type Measure,
  type NvgElement,
  type NvgFault,
  type NvgKind,
  type Span,
  type SymbolCode,
  TYPES,
} from './read';
import { present, nonEmpty } from '../../../../../core/platform/present';
import { SaxesParser, type SaxesTagNS } from 'saxes';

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
  type: NvgKind;
  key: string;
  attributes: Attribute[];
  tag: Span;
  line: number;
  column: number;
  children: NvgElement[];
  content: string;
  time: { stamp?: string; begin?: string; end?: string };
  /* the child element of it being read for its time, by its name */
  reading?: string | undefined;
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
    key: nonEmpty(uri) ?? open.key,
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
      if (local !== 'nvg') {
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
      type: local as NvgKind,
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
      if (open?.reading === local) {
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
