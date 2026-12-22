/* How a change of an SVG is written: the splices that set the attributes and the style of an element, put markup in an
   element, and take an element away, each touching only the text it is about. A new attribute is written as the ones
   beside it are, and new markup on a line of its own, indented as its neighbours, in a file that has lines. */
import {
  attributeOf,
  escaped,
  indentOf,
  indentStepOf,
  lineEndOf,
  lineSpanOf,
  type Splice,
} from '../../../../libraries/library-xml/0.0.1/public';
import { newShortGuid } from '../../../../../core/platform/ids';
import { prefixOf, readSvg, SVG, type SvgDocument, type SvgNode } from './read';
import { classesOf, ruledValue, styleWith, declarationsOf } from './style';

/* what is set of an element: each attribute's new value, or null to take it away */
export type Attributes = Readonly<Record<string, string | null>>;

/** An id for a new element: a name of XML starts with a letter, so the id of Plicea has one before it. */
export const newSvgId = (): string => 'a' + newShortGuid();

/* the white space a text ends in */
const spaceEnding = (text: string): string => text.slice(text.trimEnd().length);

/** The splices that set attributes of an element, leaving the others as they are. */
export function attributesSet(text: string, node: SvgNode, set: Attributes): Splice[] {
  const { element } = node;
  const splices: Splice[] = [];
  const last = element.attributes.at(-1);
  const after = last?.span.end ?? element.tag.start + 1 + element.name.length;
  /* the white space between the attributes, as the last one has it before it */
  const between = last ? spaceEnding(text.slice(element.tag.start, last.span.start)) : ' ';
  for (const [name, value] of Object.entries(set)) {
    const was = element.attributes.find(one => one.name === name);
    if (was && value === null) {
      const before = spaceEnding(text.slice(element.tag.start, was.span.start));
      splices.push({ start: was.span.start - before.length, end: was.span.end, text: '' });
    } else if (was && value !== null) {
      if (was.value !== value) {
        splices.push({ ...was.valueSpan, text: escaped(value).replaceAll("'", '&#39;') });
      }
    } else if (value !== null) {
      splices.push({ start: after, end: after, text: `${between || ' '}${name}="${escaped(value)}"` });
    }
  }
  return splices;
}

/** The splices that set properties of what an element looks like: in its style where that says them, or where a rule of
    a sheet would win of an attribute, else as attributes. null takes what the element says itself away. */
export function styleSet(document: SvgDocument, node: SvgNode, set: Attributes): Splice[] {
  const style = attributeOf(node.element, 'style') ?? '';
  const inline = new Set(declarationsOf(style).map(one => one.name));
  const classes = classesOf(attributeOf(node.element, 'class'));
  const attributes: Record<string, string | null> = {};
  const styles: Record<string, string | null> = {};
  for (const [name, value] of Object.entries(set)) {
    const ruled = ruledValue(document.rules, name, node.local, node.id, classes) !== undefined;
    if (inline.has(name) || (ruled && value !== null)) {
      styles[name] = value;
    } else {
      attributes[name] = value;
    }
  }
  if (Object.keys(styles).length) {
    const now = styleWith(style, styles);
    attributes.style = now || null;
  }
  return attributesSet(document.text, node, attributes);
}

/** Another name for an element, in its start tag and its end tag. */
export function renamedTo(node: SvgNode, local: string): Splice[] {
  const { element } = node;
  const name = prefixOf(element.name) + local;
  const from = element.tag.start + 1;
  const splices = [{ start: from, end: from + element.name.length, text: name }];
  if (element.close) {
    const close = element.close.start + 2;
    splices.push({ start: close, end: close + element.name.length, text: name });
  }
  return splices;
}

/** The markup of an element as it is written, without the indentation its lines share with it. */
export function markupOf(text: string, node: SvgNode): string {
  const indent = indentOf(text, node.element.span.start);
  return text
    .slice(node.element.span.start, node.element.span.end)
    .split(/\r?\n/)
    .map((line, i) => (i && line.startsWith(indent) ? line.slice(indent.length) : line))
    .join('\n');
}
const indented = (markup: string, indent: string, end: string): string => markup.split('\n').join(end + indent);

/** The splice that puts markup in an element: after one it holds, or in front of everything it holds. */
export function inserted(text: string, into: SvgNode, markups: readonly string[], after?: SvgNode): Splice {
  const { element } = into;
  const end = lineEndOf(text);
  const outer = indentOf(text, element.span.start);
  const beside = after ?? into.children.at(-1);
  const inner = beside ? indentOf(text, beside.element.span.start) : outer + indentStepOf(text);
  const lines = markups.map(one => end + inner + indented(one, inner, end)).join('');
  if (!element.close) {
    /* an element that held nothing is opened */
    const slash = text.lastIndexOf('/', element.tag.end);
    return { start: slash, end: element.tag.end, text: `>${lines}${end}${outer}</${element.name}>` };
  }
  const at = beside?.element.span.end ?? element.tag.end;
  const holds = text.slice(element.tag.end, element.close.start);
  if (!beside && !holds.trim() && !holds.includes('\n')) {
    return { start: element.tag.end, end: element.close.start, text: `${lines}${end}${outer}` };
  }
  /* a file written on one line stays so */
  return holds.includes('\n') || !beside
    ? { start: at, end: at, text: lines }
    : { start: at, end: at, text: markups.map(one => one.replace(/\n\s*/g, ' ')).join('') };
}
/** The splice that takes an element away, with its line where it is alone on it. */
export const removed = (text: string, node: SvgNode): Splice => ({ ...lineSpanOf(text, node.element.span), text: '' });

/* ---- markup from elsewhere ---------------------------------------------------------------------------------------- */

const URLS = /url\(([^()]*)\)/g;
/* the id that what stands between the brackets of a url refers to in the same file, and the quote it is written in */
function referred(inside: string): { id: string; quote: string } | undefined {
  const [, quote = '', id = ''] = /^(["']?)#([^"']+)\1$/.exec(inside.trim()) ?? [];
  return id.trim() ? { id: id.trim(), quote } : undefined;
}
/** The ids a value refers to: url(#id), or #id where the attribute is a link. */
export function referredIn(name: string, value: string): string[] {
  const found = [...value.matchAll(URLS)].flatMap(match => referred(match[1] ?? '')?.id ?? []);
  if (/^(?:\w+:)?href$/.test(name) && value.trim().startsWith('#')) {
    found.push(value.trim().slice(1));
  }
  if (name === 'aria-labelledby' || name === 'aria-describedby') {
    found.push(...classesOf(value));
  }
  return found;
}
/** A value that refers to ids by other names. */
export function referring(name: string, value: string, ids: ReadonlyMap<string, string>): string {
  const now = value.replace(URLS, (whole, inside: string) => {
    const at = referred(inside);
    const to = at && ids.get(at.id);
    return to ? `url(${at.quote}#${to}${at.quote})` : whole;
  });
  if (/^(?:\w+:)?href$/.test(name) && now.trim().startsWith('#')) {
    const to = ids.get(now.trim().slice(1));
    return to ? `#${to}` : now;
  }
  if (name === 'aria-labelledby' || name === 'aria-describedby') {
    return classesOf(now)
      .map(id => ids.get(id) ?? id)
      .join(' ');
  }
  return now;
}

/** Markup read as the elements of an SVG, whatever prefixes it uses: the document of it, and what it starts after. */
export function fragmentOf(markup: string): SvgDocument & { readonly before: number } {
  const prefixes = new Set([...markup.matchAll(/[<\s/]([A-Za-z_][\w.-]*):[A-Za-z_]/g)].map(match => match[1]));
  prefixes.delete('xml');
  prefixes.delete('xmlns');
  const declared = [...prefixes]
    .map(one => ` xmlns:${one}="${one === 'xlink' ? 'http://www.w3.org/1999/xlink' : `urn:${one}`}"`)
    .join('');
  const before = `<svg xmlns="${SVG}"${declared}>`;
  return { ...readSvg(`${before}${markup}</svg>`), before: before.length };
}
