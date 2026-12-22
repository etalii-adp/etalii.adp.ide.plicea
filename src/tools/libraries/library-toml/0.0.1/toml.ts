/* A TOML text (https://toml.io/en/v1.0.0) read with where each part is written, and changed by splices, so that
   everything else of the file (its comments, its order, its white space and its line endings) stays as a program or a
   person wrote it. A TOML file says one thing in several ways: a dependency of a Cargo.toml is a text, an inline table,
   a table with a header of its own or dotted keys. All of them are read into one tree (TomlNode), in which each node knows where its value is
   written and which lines made it, and a change finds the way the file has already and keeps to it. */

/** A part of the text, from its start up to its end. */
export interface Span {
  readonly start: number;
  readonly end: number;
}
/** Something that keeps the text from being read, with where it is. */
export interface TomlFault {
  readonly message: string;
  readonly offset: number;
}
/** What a value is. */
export type TomlKind = 'string' | 'number' | 'boolean' | 'date' | 'array' | 'inline';
/** A value as it is written. */
export interface TomlValue {
  readonly kind: TomlKind;
  readonly span: Span;
  /* a text, a number or a boolean as what it is, a date as its text; nothing for a list or an inline table */
  readonly value?: string | number | boolean;
  readonly items?: readonly TomlValue[];
}
/** A key and its value on their line, or in an inline table. */
export interface TomlEntry {
  /* from the start of its key to the end of its value */
  readonly span: Span;
  /* true where it stands on a line of its own rather than in an inline table */
  readonly own: boolean;
  /* the inline table it is written in, where it is */
  readonly within?: Span;
  /* the parts of its key, and the header it is under */
  readonly key: readonly string[];
  readonly table: readonly string[];
}
/** A header ([package]) with the part of the text it begins, up to the next header. */
export interface TomlHeader {
  readonly path: readonly string[];
  /* true for one of a list of tables, as [[bin]] */
  readonly listed: boolean;
  readonly span: Span;
  readonly section: Span;
}
/** What the file holds under a key: a value, or more keys. */
export interface TomlNode {
  /* where its key is written first */
  readonly offset: number;
  value?: TomlValue;
  readonly children: Map<string, TomlNode>;
  /* the tables of a list of them, as each [[bin]] is one */
  tables?: TomlNode[];
  header?: TomlHeader;
  /* the entries that said something of it or of what is under it */
  readonly entries: TomlEntry[];
}
/** A text of TOML as it is read. */
export interface TomlDocument {
  readonly root: TomlNode;
  readonly headers: readonly TomlHeader[];
  readonly faults: readonly TomlFault[];
}

class TomlStop extends Error {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

const nodeAt = (offset: number): TomlNode => ({ offset, children: new Map(), entries: [] });
const BARE = /[A-Za-z0-9_-]/;
const NUMBER =
  /^[+-]?(?:inf|nan|0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*|0o[0-7](?:_?[0-7])*|0b[01](?:_?[01])*|(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][+-]?\d(?:_?\d)*)?)$/;
const DATE =
  /^(?:\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}:\d{2}(?:\.\d+)?)/;
const ESCAPES: Readonly<Record<string, string>> = {
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  '"': '"',
  '\\': '\\',
};

/* reads the text from its start, line by line; a line that cannot be read is said and passed over */
class Reader {
  private at = 0;
  private readonly text: string;
  readonly root = nodeAt(0);
  readonly headers: TomlHeader[] = [];
  readonly faults: TomlFault[] = [];
  private table: TomlNode = this.root;
  private path: readonly string[] = [];

  constructor(text: string) {
    this.text = text;
  }

  read(): TomlDocument {
    if (this.text.startsWith('\uFEFF')) {
      this.at = 1;
    }
    while (this.at < this.text.length) {
      const line = this.at;
      try {
        this.line();
      } catch (error) {
        const fault = error instanceof TomlStop ? error : new TomlStop(String(error), line);
        this.faults.push({ message: fault.message, offset: fault.offset });
        const next = this.text.indexOf('\n', Math.max(fault.offset, line));
        this.at = next < 0 ? this.text.length : next + 1;
      }
    }
    return { root: this.root, headers: this.sections(), faults: this.faults };
  }

  /* each header with the part of the text up to the next one */
  private sections(): TomlHeader[] {
    return this.headers.map((one, index) => {
      const next = this.headers[index + 1];
      const section = { start: one.span.start, end: next ? lineStartOf(this.text, next.span.start) : this.text.length };
      return Object.assign(one, { section });
    });
  }

  private line(): void {
    this.blank();
    const next = this.text[this.at];
    if (next === undefined) {
      return;
    }
    if (next === '[') {
      this.headed();
    } else if (next !== '#' && next !== '\n' && next !== '\r') {
      this.entry(this.table, this.path);
    }
    this.lineEnd();
  }

  /* spaces and tabs */
  private blank(): void {
    while (this.text[this.at] === ' ' || this.text[this.at] === '\t') {
      this.at++;
    }
  }
  /* white space, line ends and comments, as they may stand in a list */
  private loose(): void {
    for (;;) {
      while (this.at < this.text.length && /\s/.test(this.text.charAt(this.at))) {
        this.at++;
      }
      if (this.text[this.at] !== '#') {
        return;
      }
      this.comment();
    }
  }
  private comment(): void {
    while (this.at < this.text.length && this.text[this.at] !== '\n') {
      this.at++;
    }
  }
  private lineEnd(): void {
    this.blank();
    if (this.text[this.at] === '#') {
      this.comment();
    }
    if (this.text[this.at] === '\r') {
      this.at++;
    }
    if (this.at < this.text.length && this.text[this.at] !== '\n') {
      throw new TomlStop('Nothing but a comment may follow on this line.', this.at);
    }
    this.at++;
  }

  private headed(): void {
    const start = this.at;
    this.at++;
    const listed = this.text[this.at] === '[';
    if (listed) {
      this.at++;
    }
    const keys = this.keys();
    this.blank();
    if (!this.text.startsWith(listed ? ']]' : ']', this.at)) {
      throw new TomlStop(`The header is not closed with ${listed ? ']]' : ']'}.`, this.at);
    }
    this.at += listed ? 2 : 1;
    const path = keys.map(one => one.name);
    const span = { start, end: this.at };
    const header: TomlHeader = { path, listed, span, section: span };
    this.headers.push(header);
    this.path = path;
    /* what follows a header that is refused is read under a table of its own, so that one fault is said once */
    this.table = nodeAt(start);
    let node = this.root;
    for (const [index, key] of keys.entries()) {
      const last = index === keys.length - 1;
      const child: TomlNode = node.children.get(key.name) ?? nodeAt(key.offset);
      if (child.value) {
        throw new TomlStop(`${path.slice(0, index + 1).join('.')} has a value already, so it is no table.`, start);
      }
      node.children.set(key.name, child);
      if (last && listed) {
        if (child.header ?? (child.children.size && !child.tables)) {
          throw new TomlStop(`${path.join('.')} is a table already, so it is no list of tables.`, start);
        }
        const one = nodeAt(start);
        one.header = header;
        (child.tables ??= []).push(one);
        node = one;
      } else if (last) {
        if (child.header ?? child.tables ?? child.entries.length) {
          throw new TomlStop(`The table ${path.join('.')} is there twice.`, start);
        }
        child.header = header;
        node = child;
      } else {
        node = child.tables?.at(-1) ?? child;
      }
    }
    this.table = node;
  }

  /* a key and its value, put under a node; what every node on its way holds is told of it */
  private entry(under: TomlNode, table: readonly string[], within?: Span): void {
    const start = this.at;
    const keys = this.keys();
    this.blank();
    if (this.text[this.at] !== '=') {
      throw new TomlStop('An = is expected after the key.', this.at);
    }
    this.at++;
    this.blank();
    let node = under;
    const passed: TomlNode[] = [];
    for (const key of keys) {
      if (node.value) {
        throw new TomlStop(`${key.name} is set in what has a value already.`, key.offset);
      }
      const child: TomlNode = node.children.get(key.name) ?? nodeAt(key.offset);
      node.children.set(key.name, child);
      passed.push(child);
      node = child;
    }
    const twice = !!node.value || node.children.size > 0 || !!node.header || !!node.tables;
    /* an inline table is a value whose keys are read under its node */
    const value = this.value(twice ? nodeAt(start) : node, [...table, ...keys.map(one => one.name)]);
    const key = keys.map(one => one.name);
    if (twice) {
      this.faults.push({ message: `${key.join('.')} is there twice.`, offset: start });
      return;
    }
    node.value = value;
    const entry: TomlEntry = {
      span: { start, end: this.at },
      own: !within,
      ...(within ? { within } : {}),
      key,
      table,
    };
    for (const one of passed) {
      one.entries.push(entry);
    }
  }

  private keys(): Array<{ readonly name: string; readonly offset: number }> {
    const found: Array<{ name: string; offset: number }> = [];
    for (;;) {
      this.blank();
      const offset = this.at;
      const next = this.text[this.at];
      let name = '';
      if (next === '"' || next === "'") {
        name = this.quoted();
      } else {
        while (this.at < this.text.length && BARE.test(this.text.charAt(this.at))) {
          name += this.text.charAt(this.at++);
        }
        if (!name) {
          throw new TomlStop('A key is expected here.', offset);
        }
      }
      found.push({ name, offset });
      this.blank();
      if (this.text[this.at] !== '.') {
        return found;
      }
      this.at++;
    }
  }

  private value(node: TomlNode, path: readonly string[]): TomlValue {
    const start = this.at;
    const next = this.text[this.at];
    if (next === '"' || next === "'") {
      const triple = next.repeat(3);
      const value = this.text.startsWith(triple, this.at) ? this.long(triple) : this.quoted();
      return { kind: 'string', value, span: { start, end: this.at } };
    }
    if (next === '[') {
      return this.list(start);
    }
    if (next === '{') {
      return this.inline(start, node, path);
    }
    const date = DATE.exec(this.text.slice(this.at, this.at + 40));
    if (date) {
      this.at += date[0].length;
      return { kind: 'date', value: date[0], span: { start, end: this.at } };
    }
    const word = /^[^\s,\]}#=]+/.exec(this.text.slice(this.at, this.at + 200))?.[0] ?? '';
    if (word === 'true' || word === 'false') {
      this.at += word.length;
      return { kind: 'boolean', value: word === 'true', span: { start, end: this.at } };
    }
    if (word && NUMBER.test(word)) {
      this.at += word.length;
      return { kind: 'number', value: Number(word.replace(/_/g, '')), span: { start, end: this.at } };
    }
    throw new TomlStop(word ? `${word} is no value of TOML: a text stands in quotes.` : 'A value is expected.', start);
  }

  private list(start: number): TomlValue {
    this.at++;
    const items: TomlValue[] = [];
    for (;;) {
      this.loose();
      if (this.text[this.at] === ']') {
        this.at++;
        return { kind: 'array', items, span: { start, end: this.at } };
      }
      if (this.at >= this.text.length) {
        throw new TomlStop('The list is not closed with ].', start);
      }
      items.push(this.value(nodeAt(this.at), []));
      this.loose();
      if (this.text[this.at] === ',') {
        this.at++;
      } else if (this.text[this.at] !== ']') {
        throw new TomlStop('A comma or ] is expected in the list.', this.at);
      }
    }
  }

  private inline(start: number, node: TomlNode, path: readonly string[]): TomlValue {
    this.at++;
    const close = { start, end: start };
    this.loose();
    while (this.text[this.at] !== '}') {
      if (this.at >= this.text.length) {
        throw new TomlStop('The inline table is not closed with }.', start);
      }
      this.entry(node, path, close);
      this.loose();
      if (this.text[this.at] === ',') {
        this.at++;
        this.loose();
      } else if (this.text[this.at] !== '}') {
        throw new TomlStop('A comma or } is expected in the inline table.', this.at);
      }
    }
    this.at++;
    close.end = this.at;
    return { kind: 'inline', span: { start, end: this.at } };
  }

  /* a text in one pair of quotes: with escapes in double quotes, as it is in single ones */
  private quoted(): string {
    const start = this.at;
    const quote = this.text.charAt(this.at++);
    let value = '';
    for (;;) {
      const next = this.text[this.at];
      if (next === undefined || next === '\n') {
        throw new TomlStop('The text is not closed on its line.', start);
      }
      this.at++;
      if (next === quote) {
        return value;
      }
      value += next === '\\' && quote === '"' ? this.escape() : next;
    }
  }
  private escape(): string {
    const at = this.at - 1;
    const next = this.text.charAt(this.at++);
    if (next === 'u' || next === 'U') {
      const length = next === 'u' ? 4 : 8;
      const digits = this.text.slice(this.at, this.at + length);
      const code = Number.parseInt(digits, 16);
      if (!/^[0-9A-Fa-f]+$/.test(digits) || digits.length !== length || code > 0x10ffff) {
        throw new TomlStop(`\\${next}${digits} is no character.`, at);
      }
      this.at += length;
      return String.fromCodePoint(code);
    }
    const plain = ESCAPES[next];
    if (plain === undefined) {
      throw new TomlStop(`\\${next} is no escape of TOML; a path is easiest in single quotes.`, at);
    }
    return plain;
  }
  /* a text over several lines, in three quotes */
  private long(triple: string): string {
    const start = this.at;
    this.at += 3;
    if (this.text.startsWith('\r\n', this.at)) {
      this.at += 2;
    } else if (this.text[this.at] === '\n') {
      this.at++;
    }
    let value = '';
    for (;;) {
      if (this.at >= this.text.length) {
        throw new TomlStop(`The text is not closed with ${triple}.`, start);
      }
      if (this.text.startsWith(triple, this.at)) {
        this.at += 3;
        /* up to two quotes may stand before the closing ones */
        for (let more = 0; more < 2 && this.text[this.at] === triple[0]; more++) {
          value += triple.charAt(0);
          this.at++;
        }
        return value;
      }
      const next = this.text.charAt(this.at++);
      if (next !== '\\' || triple === "'''") {
        value += next;
      } else if (/^[ \t]*\r?\n/.test(this.text.slice(this.at, this.at + 200))) {
        /* a backslash at the end of a line joins the next one that holds something */
        while (/\s/.test(this.text.charAt(this.at))) {
          this.at++;
        }
      } else {
        value += this.escape();
      }
    }
  }
}

/** Reads a text of TOML: the tree of what it holds, its headers, and what is wrong in it. */
export const readToml = (text: string): TomlDocument => new Reader(text).read();

/** The line and the column of an offset, from 1. */
export function placeIn(text: string, offset: number): { readonly line: number; readonly column: number } {
  const before = text.slice(0, offset);
  return { line: before.split('\n').length, column: offset - before.lastIndexOf('\n') };
}

/** What a path leads to; nothing where the file does not say it. */
export function nodeOf(root: TomlNode, path: readonly string[]): TomlNode | undefined {
  let node: TomlNode | undefined = root;
  for (const key of path) {
    node = node?.children.get(key);
  }
  return node;
}
/** The text of a node; nothing where it holds none. */
export const stringOf = (node: TomlNode | undefined): string | undefined =>
  node?.value?.kind === 'string' ? String(node.value.value) : undefined;
/** The boolean of a node; nothing where it holds none. */
export const booleanOf = (node: TomlNode | undefined): boolean | undefined =>
  node?.value?.kind === 'boolean' ? node.value.value === true : undefined;
/** The texts of a node's list; nothing where it is no list. */
export const stringsOf = (node: TomlNode | undefined): string[] | undefined =>
  node?.value?.items?.flatMap(one => (one.kind === 'string' ? [String(one.value)] : []));

/* the start of the line an offset is on, and the offset after its line ending */
const lineStartOf = (text: string, offset: number): number => text.lastIndexOf('\n', offset - 1) + 1;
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
  if (there && (there.header ?? there.tables ?? there.entries.length)) {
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
