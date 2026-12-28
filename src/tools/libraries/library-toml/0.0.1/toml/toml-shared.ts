/* What the parts of this share. */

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

/** Ends the reading of a TOML file at a place it cannot be read from. */
export class TomlStop extends Error {
  readonly offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

export const nodeAt = (offset: number): TomlNode => ({ offset, children: new Map(), entries: [] });

export const BARE = /[A-Za-z0-9_-]/;

export const ESCAPES: Readonly<Record<string, string>> = {
  b: '\b',
  t: '\t',
  n: '\n',
  f: '\f',
  r: '\r',
  '"': '"',
  '\\': '\\',
};

/* the start of the line an offset is on, and the offset after its line ending */
export const lineStartOf = (text: string, offset: number): number => text.lastIndexOf('\n', offset - 1) + 1;
