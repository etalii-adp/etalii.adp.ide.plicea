/* XML as the tools that keep it in its own text read it (etalii.adp spec 121, R4, where the math tools first used it): a
   tree of elements, each with where it is written in the text (its whole, its start tag, its end tag, each attribute
   and its value), so that a change is a splice of the text it is about and everything else of a file stays byte for
   byte as it was. Read with saxes, which says where a text stops being well-formed XML: such a text is a fault at its
   line and column, with what was read before it. */
import { SaxesParser, type SaxesTagNS } from 'saxes';
import { present } from '../../../../core/platform/present';
import { ignored } from '../../../../core/log';

/* where something is in the text, as offsets into it: from start, up to end */
export interface Span {
  readonly start: number;
  readonly end: number;
}
/* where something starts, by line and column from 1 */
export interface XmlPlace {
  readonly line: number;
  readonly column: number;
}
/* an attribute as written, with where its value is between its quotes and where the whole of it is */
export interface XmlAttribute {
  readonly name: string;
  readonly value: string;
  readonly span: Span;
  readonly valueSpan: Span;
}
export interface XmlText {
  readonly kind: 'text';
  readonly text: string;
  readonly span: Span;
}
export interface XmlElement {
  readonly kind: 'element';
  /* its name as written, with its prefix, and without */
  readonly name: string;
  readonly local: string;
  readonly namespace?: string;
  readonly attributes: readonly XmlAttribute[];
  readonly children: readonly XmlNode[];
  /* the whole of it, its start tag, and its end tag where it is not self-closing */
  readonly span: Span;
  readonly tag: Span;
  readonly close?: Span;
  readonly line: number;
  readonly column: number;
}
export type XmlNode = XmlElement | XmlText;
export interface XmlFault extends XmlPlace {
  readonly message: string;
}
export interface XmlDocument {
  readonly text: string;
  readonly root?: XmlElement;
  readonly fault?: XmlFault;
}

/* the attributes of a start tag as written, with where each is */
const ATTRIBUTE = /(?<![^\s=/>"'])([^\s=/>"']+)\s*=\s*("([^"]*)"|'([^']*)')/g;
/* The attributes of an XML tag of a text, each with where its name and value are. */
export function attributesOf(text: string, tag: Span): XmlAttribute[] {
  const inside = text.slice(tag.start, tag.end);
  const found: XmlAttribute[] = [];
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
/** A text with its references to characters and the five entities of XML read. */
export const unescaped = (value: string): string =>
  value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, name: string) =>
    name.startsWith('#x')
      ? String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      : name.startsWith('#')
        ? String.fromCodePoint(Number.parseInt(name.slice(1), 10))
        : present(ENTITIES[name], 'ENTITIES[name]'),
  );
const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** A value as it is written between double quotes, or as the text of an element. */
export const escaped = (value: string): string =>
  value.replace(/[&<>"]/g, found => present(ESCAPES[found], 'ESCAPES[found]'));

/** The line and column of an offset, from 1. */
export function placeOf(text: string, offset: number): XmlPlace {
  return placesOf(text)(offset);
}

/* what is being read of an element until its end tag */
interface Open {
  name: string;
  local: string;
  namespace?: string;
  tag: Span;
  place: XmlPlace;
  attributes: XmlAttribute[];
  children: XmlNode[];
}

/* the line and column, from 1, of offsets that are asked for from the first to the last: each line is counted once,
   since counting from the start of the text for each element makes a file of many thousands of them wait minutes */
function placesOf(text: string): (offset: number) => XmlPlace {
  let line = 1;
  let start = 0;
  let next = text.indexOf('\n');
  return offset => {
    while (next >= 0 && next < offset) {
      line++;
      start = next + 1;
      next = text.indexOf('\n', start);
    }
    return { line, column: offset - start + 1 };
  };
}

/* saxes counts its position in characters; a character outside the Basic Multilingual Plane (the mathematical
   alphanumerics, 𝑥) is two units of a JavaScript string, so positions are turned into offsets of the text */
function offsetsOf(text: string): (position: number) => number {
  if (!/[\uD800-\uDBFF]/.test(text)) {
    return position => position;
  }
  const units: number[] = [];
  let unit = 0;
  for (const character of text) {
    units.push(unit);
    unit += character.length;
  }
  units.push(unit);
  return position =>
    present(units[Math.min(position, units.length - 1)], 'units[Math.min(position, units.length - 1)]');
}

/** The elements of an XML text, from its text. A text that is not well-formed is a fault, with what was read before it. */
export function readXml(text: string): XmlDocument {
  const parser = new SaxesParser({ xmlns: true, position: true });
  const offset = offsetsOf(text);
  const place = placesOf(text);
  const stack: Open[] = [];
  let root: XmlElement | undefined;
  let fault: XmlFault | undefined;
  let tagStart = 0;
  let textStart = 0;
  parser.on('error', error => {
    if (fault) {
      return;
    }
    fault = { message: error.message.replace(/^\d+:\d+: /, ''), line: parser.line, column: parser.column };
  });
  parser.on('opentagstart', tag => {
    tagStart = text.lastIndexOf('<' + tag.name, offset(parser.position));
  });
  parser.on('opentag', (tag: SaxesTagNS) => {
    if (fault) {
      return;
    }
    const span = { start: tagStart, end: offset(parser.position) };
    stack.push({
      name: tag.name,
      local: tag.local,
      ...(tag.uri ? { namespace: tag.uri } : {}),
      tag: span,
      place: place(span.start),
      attributes: attributesOf(text, span),
      children: [],
    });
    textStart = span.end;
  });
  parser.on('text', said => {
    if (fault || !stack.length) {
      return;
    }
    /* character data runs up to the next markup */
    const next = text.indexOf('<', textStart);
    const end = next < 0 ? text.length : next;
    present(stack.at(-1), 'stack.at(-1)').children.push({ kind: 'text', text: said, span: { start: textStart, end } });
    textStart = end;
  });
  parser.on('cdata', said => {
    if (fault || !stack.length) {
      return;
    }
    const end = offset(parser.position);
    present(stack.at(-1), 'stack.at(-1)').children.push({
      kind: 'text',
      text: said,
      span: { start: end - said.length - 12, end },
    });
  });
  parser.on('closetag', tag => {
    if (fault) {
      return;
    }
    const open = stack.pop();
    if (!open) {
      return;
    }
    const end = offset(parser.position);
    const close = tag.isSelfClosing ? undefined : { start: text.lastIndexOf('</', end - 1), end };
    const element: XmlElement = {
      kind: 'element',
      name: open.name,
      local: open.local,
      ...(open.namespace ? { namespace: open.namespace } : {}),
      attributes: open.attributes,
      children: open.children,
      span: { start: open.tag.start, end },
      tag: open.tag,
      ...(close ? { close } : {}),
      ...open.place,
    };
    if (stack.length) {
      present(stack.at(-1), 'stack.at(-1)').children.push(element);
    } else {
      root ??= element;
    }
    textStart = end;
  });
  parser.on('comment', () => {
    textStart = offset(parser.position);
  });
  parser.on('processinginstruction', () => {
    textStart = offset(parser.position);
  });
  try {
    parser.write(text).close();
  } catch (error) {
    /* the fault is kept by the error handler */ ignored('library-xml/xml')(error);
  }
  if (!fault && !root) {
    fault = { message: 'The text holds no element.', line: 1, column: 1 };
  }
  return { text, ...(root ? { root } : {}), ...(fault ? { fault } : {}) };
}

/** The value of an attribute of an element, by its name as written. */
export const attributeOf = (element: XmlElement, name: string): string | undefined =>
  element.attributes.find(one => one.name === name)?.value;

/** The child elements of an element. */
export const elementsOf = (element: XmlElement): XmlElement[] =>
  element.children.filter((one): one is XmlElement => one.kind === 'element');

/** The text of an element and of all within it. */
export const textOf = (node: XmlNode): string =>
  node.kind === 'text' ? node.text : node.children.map(textOf).join('');

/* what replaces the text from start up to end */
export interface Splice {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
/** The text with every splice made, from the last to the first so that the places of the others stay what they named. */
export function applied(text: string, splices: readonly Splice[]): string {
  const ordered = splices
    .map((splice, at) => ({ splice, at }))
    .sort((a, b) => b.splice.start - a.splice.start || b.splice.end - a.splice.end || b.at - a.at);
  let now = text;
  for (const { splice } of ordered) {
    now = now.slice(0, splice.start) + splice.text + now.slice(splice.end);
  }
  return now;
}

/** The white space the line an offset is on starts with. */
export function indentOf(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return present(/^[ \t]*/.exec(text.slice(start)), '/^[ \\t]*/.exec(text.slice(start))')[0];
}
/** The line ending a text uses. */
export const lineEndOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');
/** One step of indentation as a text indents: what its second level has more than its first, else two spaces. */
export function indentStepOf(text: string): string {
  const found = /\n([ \t]+)<[^/!?]/.exec(text);
  return found ? present(found[1], 'found[1]').slice(0, Math.min(present(found[1], 'found[1]').length, 4)) : '  ';
}
/** The span of an element with the white space before it on its line and its line end, where it stands alone on its
    lines, so that taking it away takes its lines; else the element alone. */
export function lineSpanOf(text: string, span: Span): Span {
  const lineStart = text.lastIndexOf('\n', span.start - 1) + 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart, span.start))) {
    return span;
  }
  const after = present(
    /^[ \t]*(\r?\n)?/.exec(text.slice(span.end)),
    '/^[ \\t]*(\\r?\\n)?/.exec(text.slice(span.end))',
  );
  if (!after[1]) {
    return span;
  }
  return { start: lineStart, end: span.end + after[0].length };
}
