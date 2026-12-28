import { WordReader } from './toml/toml-words';
import {
  nodeAt,
  type TomlNode,
  type TomlValue,
  type Span,
  type TomlHeader,
  type TomlEntry,
  type TomlFault,
  TomlStop,
} from './toml/toml-shared';
export {
  type TomlNode,
  type TomlValue,
  type TomlKind,
  type Span,
  type TomlHeader,
  type TomlEntry,
  type TomlFault,
} from './toml/toml-shared'; /* A TOML text (https://toml.io/en/v1.0.0) read with where each part is written, and changed by splices, so that
   everything else of the file (its comments, its order, its white space and its line endings) stays as a program or a
   person wrote it. A TOML file says one thing in several ways: a dependency of a Cargo.toml is a text, an inline table,
   a table with a header of its own or dotted keys. All of them are read into one tree (TomlNode), in which each node knows where its value is
   written and which lines made it, and a change finds the way the file has already and keeps to it. */

/** A text of TOML as it is read. */
export interface TomlDocument {
  readonly root: TomlNode;
  readonly headers: readonly TomlHeader[];
  readonly faults: readonly TomlFault[];
}

const NUMBER =
  /^[+-]?(?:inf|nan|0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*|0o[0-7](?:_?[0-7])*|0b[01](?:_?[01])*|(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][+-]?\d(?:_?\d)*)?)$/;
const DATE =
  /^(?:\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}:\d{2}(?:\.\d+)?)/;

/* reads the text from its start, line by line; a line that cannot be read is said and passed over */
class Reader extends WordReader {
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
