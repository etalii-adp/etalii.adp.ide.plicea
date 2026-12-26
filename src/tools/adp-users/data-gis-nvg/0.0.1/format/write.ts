/* Every change of an NVG file as one splice of its text (etalii.adp spec 117, FR-007, SC-006): an element replaced, one
   added before the end tag of the root or a group with the indentation of its siblings, one taken out with its line, an
   attribute set or taken out where it is written. Everything else of the file, comments, foreign attributes, metadata,
   extension and ExtendedData, stays byte for byte as it was. */
import { allOf, type NvgDocument } from './read-nvg';
import type { NvgElement } from './read';
import { present } from '../../../../../core/platform/present';

/* what replaces the text from start up to end */
export interface Splice {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}
export const applied = (text: string, splice: Splice): string =>
  text.slice(0, splice.start) + splice.text + text.slice(splice.end);

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/* a value as it is written between double quotes */
export const escaped = (value: string): string =>
  value.replace(/[&<>"]/g, found => present(ESCAPES[found], 'ESCAPES[found]'));

/* the element of a key, wherever it is */
export const elementOf = (document: NvgDocument, key: string): NvgElement | undefined =>
  allOf(document.elements).find(element => element.key === key);
const needed = (document: NvgDocument, key: string): NvgElement => {
  const element = elementOf(document, key);
  if (!element) {
    throw new Error(`The file holds no element ${key}.`);
  }
  return element;
};

/* the white space a line starts with, of the line an offset is on */
function indentOf(text: string, offset: number): string {
  const start = text.lastIndexOf('\n', offset - 1) + 1;
  return present(/^[ \t]*/.exec(text.slice(start)), '/^[ \\t]*/.exec(text.slice(start))')[0];
}
/* the line ending the text uses */
const endOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');

/** An element written anew in the place of what it was. */
export function replaced(document: NvgDocument, key: string, xml: string): Splice {
  const { span } = needed(document, key);
  return { start: span.start, end: span.end, text: xml };
}

/** An element added as the last of the root, or of a group, on a line of its own with the indentation of its siblings. */
export function inserted(document: NvgDocument, xml: string, into?: string): Splice {
  const text = document.text;
  const group = into ? needed(document, into) : undefined;
  const close = group ? closeOf(text, group) : document.root?.close;
  if (!close) {
    throw new Error('The file has no end tag to add an element before.');
  }
  const siblings = group ? (group.children ?? []) : document.elements;
  const last = siblings.at(-1);
  const outer = indentOf(text, close.start);
  const indent = last ? indentOf(text, last.span.start) : outer + '  ';
  const eol = endOf(text);
  /* after the last sibling, or after the start tag of an empty root or group */
  const after = last ? last.span.end : group ? group.tag.end : present(document.root, 'document.root').tag.end;
  return { start: after, end: after, text: `${eol}${indent}${xml}` };
}
/* the end tag of a group */
function closeOf(text: string, group: NvgElement): { start: number; end: number } {
  const end = group.span.end;
  const start = text.lastIndexOf('</', end);
  return { start, end };
}

/** An element taken out, and with it its line where it is the only thing on it. */
export function removed(document: NvgDocument, key: string): Splice {
  const text = document.text;
  const { span } = needed(document, key);
  const lineStart = text.lastIndexOf('\n', span.start - 1) + 1;
  const before = text.slice(lineStart, span.start);
  const lineEnd = text.indexOf('\n', span.end);
  const after = text.slice(span.end, lineEnd < 0 ? text.length : lineEnd);
  if (/^[ \t]*$/.test(before) && /^[ \t\r]*$/.test(after)) {
    return { start: lineStart, end: lineEnd < 0 ? text.length : lineEnd + 1, text: '' };
  }
  return { start: span.start, end: span.end, text: '' };
}

/** An attribute of an element set where it is written, added at the end of its start tag where it is not, or taken out
    with the space before it where its value is nothing. */
export function attributeSet(document: NvgDocument, key: string, name: string, value: string | undefined): Splice {
  const text = document.text;
  const element = needed(document, key);
  const there = element.attributes.find(one => one.name === name);
  if (value === undefined) {
    if (!there) {
      return { start: element.tag.start, end: element.tag.start, text: '' };
    }
    let start = there.span.start;
    while (start > element.tag.start && /[ \t\r\n]/.test(present(text[start - 1], 'text[start - 1]'))) {
      start--;
    }
    return { start, end: there.span.end, text: '' };
  }
  if (there) {
    return { start: there.valueSpan.start, end: there.valueSpan.end, text: escaped(value) };
  }
  /* before the > or the /> that ends the start tag */
  const tag = text.slice(element.tag.start, element.tag.end);
  const at = element.tag.start + tag.length - (tag.endsWith('/>') ? 2 : 1);
  let end = at;
  while (end > element.tag.start && /[ \t]/.test(present(text[end - 1], 'text[end - 1]'))) {
    end--;
  }
  return { start: end, end, text: ` ${name}="${escaped(value)}"` };
}
