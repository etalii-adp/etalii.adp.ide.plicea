/* Changes the text of a TOML file, and leaves the rest of it as it was written. */

import { type Span, type TomlNode, type TomlEntry, lineStartOf, type TomlHeader, type TomlFault } from './toml-shared';
import { readToml, nodeOf } from '../toml';
const lineEndAfter = (text: string, offset: number): number => {
  const at = text.indexOf('\n', offset);
  return at < 0 ? text.length : at + 1;
};

const endingOf = (text: string): string => (text.includes('\r\n') ? '\r\n' : '\n');

const spliced = (text: string, span: Span, by: string): string => text.slice(0, span.start) + by + text.slice(span.end);

/** A text as TOML writes it. */
export const tomlText = (value: string): string =>
  `"${value
    .replace(/["\\]/g, '\\$&')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,
      one => `\\u${one.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )}"`;

/** A list of texts as TOML writes it on one line. */
export const tomlTexts = (values: readonly string[]): string => `[${values.map(tomlText).join(', ')}]`;

/** A key as TOML writes it: bare where it can be. */
export const tomlKey = (key: string): string => (/^[A-Za-z0-9_-]+$/.test(key) ? key : tomlText(key));

/* the text with a line added after another place in it, whose line may be the last one and have no ending */
function lineAfter(text: string, offset: number, line: string): string {
  const end = endingOf(text);
  const at = lineEndAfter(text, offset);
  const before = text.slice(0, at);
  return `${before}${before && !before.endsWith('\n') ? end : ''}${line}${end}${text.slice(at)}`;
}

/* the text with a key added to an inline table, by where that is written */
function inlineAdded(text: string, span: Span, line: string): string {
  const held = text.slice(span.start + 1, span.end - 1);
  const kept = held.trimEnd();
  if (!kept.trim()) {
    return spliced(text, span, `{ ${line} }`);
  }
  return spliced(text, span, `{${kept}${kept.endsWith(',') ? '' : ','} ${line}${held.slice(kept.length) || ' '}}`);
}

/** Sets what a path leads to, given as TOML writes it: in the place of its value where it has one, else in the way its
    table is written (after the last key under its header, in its inline table, beside its dotted keys), else under a
    new header at the end. A text that cannot be read is refused. */
export function withValue(text: string, path: readonly string[], value: string): string {
  const { root, faults } = readToml(text);
  refuseFaulty(faults);
  const key = path.at(-1) ?? '';
  const table = path.slice(0, -1);
  const there = nodeOf(root, path);
  if (there?.value) {
    return spliced(text, there.value.span, value);
  }
  if (there?.header ?? there?.tables ?? there?.entries.length) {
    /* it is written as a table: that is taken away, and the value written in its table's way */
    return withValue(cut(text, path), path, value);
  }
  const line = `${tomlKey(key)} = ${value}`;
  const holder = table.length ? nodeOf(root, table) : root;
  if (holder?.value?.kind === 'inline') {
    return inlineAdded(text, holder.value.span, line);
  }
  if (holder?.value) {
    throw new Error(`${table.join('.')} is no table, so it holds no ${key}.`);
  }
  if (holder?.header) {
    return lineAfter(text, lastOf(holder, holder.header.span.end, table), line);
  }
  const beside = holder?.entries.filter(one => one.own).at(-1);
  if (holder && holder !== root && beside) {
    /* dotted keys, as rand.workspace = true: another beside them, dotted from the same header */
    const dotted = table.slice(beside.table.length).map(tomlKey).join('.');
    return lineAfter(text, beside.span.end, `${dotted}.${line}`);
  }
  const end = endingOf(text);
  if (!table.length) {
    return `${line}${end}${text}`;
  }
  const body = text.trimEnd();
  return `${body}${body ? end + end : ''}[${table.map(tomlKey).join('.')}]${end}${line}${end}`;
}

/* where the last key under a header ends: the header itself where it holds none */
function lastOf(holder: TomlNode, otherwise: number, table: readonly string[]): number {
  let last = otherwise;
  for (const child of holder.children.values()) {
    for (const entry of child.entries) {
      if (entry.own && entry.table.length === table.length) {
        last = Math.max(last, entry.span.end);
      }
    }
  }
  return last;
}

/* the text without one entry: its line where it has one, else its part of its inline table with a comma beside it */
function withoutEntry(text: string, entry: TomlEntry): string {
  if (entry.own) {
    return spliced(text, { start: lineStartOf(text, entry.span.start), end: lineEndAfter(text, entry.span.end) }, '');
  }
  return withoutListed(text, entry.span);
}

/* the text without something of a list or an inline table, with the comma and the white space beside it; one that stands
   alone on its line goes with its line */
function withoutListed(text: string, span: Span): string {
  const start = lineStartOf(text, span.start);
  if (!text.slice(start, span.start).trim() && /^[ \t]*(?:,[ \t]*)?(?:#[^\n]*)?\r?\n/.test(text.slice(span.end))) {
    return spliced(text, { start, end: lineEndAfter(text, span.end) }, '');
  }
  const after = /^\s*,[ \t]*/.exec(text.slice(span.end));
  if (after) {
    return spliced(text, { start: span.start, end: span.end + after[0].length }, '');
  }
  const before = /(?:,|(?<![ \t,]))[ \t]*$/.exec(text.slice(0, span.start))?.[0].length ?? 0;
  return spliced(text, { start: span.start - before, end: span.end }, '');
}

/** Takes away what a path leads to, however it is written: its line, its dotted keys, or its headers with what is under
    them. A header that holds nothing afterwards goes too. */
export function withoutPath(text: string, path: readonly string[]): string {
  const left = cut(text, path);
  return path.length > 1 ? withoutEmpty(left, path.slice(0, -1)) : left;
}

function cut(text: string, path: readonly string[]): string {
  const read = readToml(text);
  refuseFaulty(read.faults);
  const node = nodeOf(read.root, path);
  if (!node) {
    throw new Error(`There is no ${path.join('.')}.`);
  }
  let left = text;
  /* from the last to the first, so that the places before stay */
  const headed = read.headers.filter(one => path.every((key, at) => one.path[at] === key));
  const cuts = [
    ...headed.map(one => ({ at: one.span.start, take: () => spliced(left, sectionOf(text, one), '') })),
    ...node.entries
      .filter(one => !headed.some(header => one.span.start > header.span.start && one.span.start < header.section.end))
      .map(one => ({ at: one.span.start, take: () => withoutEntry(left, one) })),
  ].sort((a, b) => b.at - a.at);
  for (const one of cuts) {
    left = one.take();
  }
  return left;
}

/* a header with its lines; the comment right above the next header stays, which is that header's */
function sectionOf(text: string, header: TomlHeader): Span {
  const start = lineStartOf(text, header.span.start);
  const held = text.slice(header.section.start, header.section.end);
  const kept = header.section.end < text.length ? (/(?:^|\n)((?:[ \t]*#[^\n]*\n)+)$/.exec(held)?.[1]?.length ?? 0) : 0;
  return { start, end: header.section.end - kept };
}

/* the text without a header under which nothing is written any more, not even a comment */
function withoutEmpty(text: string, table: readonly string[]): string {
  const read = readToml(text);
  const header = nodeOf(read.root, table)?.header;
  if (!header || text.slice(header.span.end, header.section.end).trim()) {
    return text;
  }
  const left = spliced(text, { start: lineStartOf(text, header.span.start), end: header.section.end }, '');
  return header.section.end < text.length ? left : left.trimEnd() + endingOf(text);
}

/** Adds a text to the list a path leads to, in the way the list is written (one line, or a line for each); a list that
    is not there is made. */
export function withListed(text: string, path: readonly string[], value: string): string {
  const read = readToml(text);
  refuseFaulty(read.faults);
  const list = nodeOf(read.root, path)?.value;
  if (!list) {
    return withValue(text, path, tomlTexts([value]));
  }
  if (!list.items) {
    throw new Error(`${path.join('.')} is no list.`);
  }
  const last = list.items.at(-1);
  if (!last) {
    return spliced(text, list.span, tomlTexts([value]));
  }
  const rest = text.slice(last.span.end, list.span.end);
  const comma = /^\s*,/.exec(rest);
  if (!text.slice(list.span.start, list.span.end).includes('\n')) {
    const at = last.span.end + (comma?.[0].length ?? 0);
    return spliced(text, { start: at, end: at }, `${comma ? '' : ','} ${tomlText(value)}`);
  }
  /* on a line of its own after the last one, indented as that is, past the comment on its line */
  const indent = /^[ \t]*/.exec(text.slice(lineStartOf(text, last.span.start)))?.[0] ?? '';
  const commad = comma ? text : spliced(text, { start: last.span.end, end: last.span.end }, ',');
  return lineAfter(commad, last.span.end, `${indent || '    '}${tomlText(value)},`);
}

/** Takes a text out of the list a path leads to. */
export function withoutText(text: string, path: readonly string[], value: string): string {
  const read = readToml(text);
  refuseFaulty(read.faults);
  const one = nodeOf(read.root, path)?.value?.items?.find(item => item.kind === 'string' && item.value === value);
  if (!one) {
    throw new Error(`${value} is not in ${path.join('.')}.`);
  }
  return withoutListed(text, one.span);
}

/** Writes another text in the place of one of the list a path leads to; the rest of the list stays as it is written. */
export function withTextFor(text: string, path: readonly string[], value: string, by: string): string {
  const read = readToml(text);
  refuseFaulty(read.faults);
  const one = nodeOf(read.root, path)?.value?.items?.find(item => item.kind === 'string' && item.value === value);
  if (!one) {
    throw new Error(`${value} is not in ${path.join('.')}.`);
  }
  return spliced(text, one.span, tomlText(by));
}

function refuseFaulty(faults: readonly TomlFault[]): void {
  const first = faults[0];
  if (first) {
    throw new Error(`The file cannot be changed until it is read: ${first.message}`);
  }
}
