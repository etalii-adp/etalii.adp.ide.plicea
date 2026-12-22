/* Turtle, the text an OWL ontology of this tool is kept in (W3C RDF 1.1 Turtle, 2014): its prefixes, its base and its
   triples, read with where each statement is in the text, so that a change rewrites the statements it changed and
   keeps every other line, comment and blank line as it was (write.ts). What is read is the whole of Turtle: the
   directives in both spellings (@prefix and PREFIX), IRIs relative to the base, prefixed names with their escapes,
   the four kinds of string with their escapes, language tags and datatypes, numbers, booleans, labelled and anonymous
   blank nodes, blank node property lists and collections. A text that breaks Turtle reads as its fault, with its line
   and column, and no triples. Nothing here knows OWL. */
import { present } from '../../../../../core/platform/present';

export type Term =
  | { readonly t: 'iri'; readonly v: string }
  | { readonly t: 'blank'; readonly v: string }
  | { readonly t: 'literal'; readonly v: string; readonly lang?: string; readonly dt?: string };
export type Iri = Extract<Term, { t: 'iri' }>;
export type Blank = Extract<Term, { t: 'blank' }>;
export type Literal = Extract<Term, { t: 'literal' }>;

/* a triple: a subject, the IRI of its predicate and an object */
export interface Triple {
  readonly s: Term;
  readonly p: string;
  readonly o: Term;
}

/* A statement of the text: where it starts and ends (its full stop included), and what it is. A statement of triples
   names its subject; every triple it holds, those of the blank nodes written inside it too, is its own. */
export interface Statement {
  readonly start: number;
  readonly end: number;
  readonly subject?: Term;
  readonly directive?: 'prefix' | 'base';
}

/* where a text breaks Turtle: in words, and at which line and column, each from 1 */
export interface TurtleFault {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

export interface TurtleDocument {
  /* the prefixes, by their names ('' for the one written ':'), in the order they were declared */
  readonly prefixes: Readonly<Record<string, string>>;
  readonly base?: string;
  readonly triples: readonly Triple[];
  /* the statement each triple is written in, by its place among the statements */
  readonly owners: readonly number[];
  readonly statements: readonly Statement[];
  readonly fault?: TurtleFault;
}

export const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
export const XSD = 'http://www.w3.org/2001/XMLSchema#';
export const RDF_TYPE = `${RDF}type`;
export const RDF_FIRST = `${RDF}first`;
export const RDF_REST = `${RDF}rest`;
export const RDF_NIL = `${RDF}nil`;
export const XSD_STRING = `${XSD}string`;
export const LANG_STRING = `${RDF}langString`;

export const iri = (v: string): Iri => ({ t: 'iri', v });
export const blank = (v: string): Blank => ({ t: 'blank', v });
export const literal = (v: string, lang?: string, dt?: string): Literal =>
  lang
    ? { t: 'literal', v, lang: lang.toLowerCase() }
    : dt && dt !== XSD_STRING
      ? { t: 'literal', v, dt }
      : { t: 'literal', v };

/** Whether two terms are the same: the same kind, value, language and datatype. */
export const sameTerm = (one: Term, other: Term): boolean =>
  one.t === other.t &&
  one.v === other.v &&
  (one.t !== 'literal' ||
    other.t !== 'literal' ||
    ((one.lang ?? '') === (other.lang ?? '') && (one.dt ?? '') === (other.dt ?? '')));

/** A term as one text, which is the same for the same term alone: what a triple is compared and counted by. */
export const termKey = (term: Term): string =>
  term.t === 'literal'
    ? `"${term.v}"@${term.lang ?? ''}^${term.dt ?? ''}`
    : `${term.t === 'iri' ? '<' : '_:'}${term.v}`;
export const tripleKey = (triple: Triple): string => `${termKey(triple.s)} <${triple.p}> ${termKey(triple.o)}`;

/* the labels of the blank nodes the text names (_:x) and those it writes without one ([ ] and collections) never meet */
const NAMED_BLANK = 'l.';
const MADE_BLANK = 'g.';

/* the characters of names, as Turtle's grammar has them (PN_CHARS_BASE and PN_CHARS) */
const BASE =
  'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';
const CHARS = `${BASE}_0-9\\-\\u00B7\\u0300-\\u036F\\u203F-\\u2040`;
const PREFIX_NAME = new RegExp(`^(?:[${BASE}](?:[${CHARS}.]*[${CHARS}])?)?:`, 'u');
const LOCAL_ESCAPE = "\\\\[_~.\\-!$&'()*+,;=/?#@%]";
const LOCAL_CHAR = `(?:[${CHARS}:]|%[0-9A-Fa-f]{2}|${LOCAL_ESCAPE})`;
const LOCAL_FIRST = `(?:[${BASE}_:0-9]|%[0-9A-Fa-f]{2}|${LOCAL_ESCAPE})`;
const LOCAL_NAME = new RegExp(`^(?:${LOCAL_FIRST}(?:(?:${LOCAL_CHAR}|\\.)*${LOCAL_CHAR})?)?`, 'u');
const BLANK_LABEL = new RegExp(`^_:[${BASE}_0-9](?:[${CHARS}.]*[${CHARS}])?`, 'u');
const LANGUAGE = /^@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*/;
const NUMBER = /^[+-]?(?:[0-9]+(?:\.[0-9]*[eE][+-]?[0-9]+|\.[0-9]+|[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)/;
const ESCAPES: Readonly<Record<string, string>> = {
  t: '\t',
  b: '\b',
  n: '\n',
  r: '\r',
  f: '\f',
  '"': '"',
  "'": "'",
  '\\': '\\',
};

class Broken extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
  }
}

/** Where an offset of a text is, as its line and column, each from 1. */
export function lineOf(text: string, at: number): { line: number; column: number } {
  let line = 1;
  let start = 0;
  for (let index = 0; index < at && index < text.length; index++) {
    if (text[index] === '\n') {
      line++;
      start = index + 1;
    }
  }
  return { line, column: at - start + 1 };
}

/* resolves an IRI against a base, as RFC 3986 does; an IRI that is absolute already, or one no base resolves, stays */
function resolved(value: string, base: string | undefined): string {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) || base === undefined) {
    return value;
  }
  try {
    return new URL(value, base).href.replace(/#$/, value.endsWith('#') ? '#' : '');
  } catch {
    return value;
  }
}

/* the text of a code point, \uXXXX or \UXXXXXXXX */
function codePoint(hex: string, at: number): string {
  const code = Number.parseInt(hex, 16);
  if (!Number.isFinite(code) || code > 0x10ffff) {
    throw new Broken(`\\u${hex} is no character`, at);
  }
  return String.fromCodePoint(code);
}

/** Reads a Turtle text. A text that breaks Turtle reads as its fault, with where it is. */
export function readTurtle(text: string): TurtleDocument {
  const reader = new Reader(text);
  try {
    reader.read();
    return reader.document();
  } catch (error) {
    if (!(error instanceof Broken)) {
      throw error;
    }
    const { line, column } = lineOf(text, error.at);
    return { prefixes: {}, triples: [], owners: [], statements: [], fault: { message: error.message, line, column } };
  }
}

/* the reader of one text: where it is, and what it has read */
class Reader {
  private at = 0;
  private made = 0;
  private statement = 0;
  private readonly prefixes: Record<string, string> = {};
  private base: string | undefined;
  private readonly triples: Triple[] = [];
  private readonly owners: number[] = [];
  private readonly statements: Statement[] = [];

  constructor(private readonly text: string) {}

  document(): TurtleDocument {
    return {
      prefixes: this.prefixes,
      ...(this.base !== undefined ? { base: this.base } : {}),
      triples: this.triples,
      owners: this.owners,
      statements: this.statements,
    };
  }

  read(): void {
    for (this.skip(); this.at < this.text.length; this.skip()) {
      this.readStatement();
    }
  }

  /* skips white space and comments */
  private skip(): void {
    const text = this.text;
    while (this.at < text.length) {
      const char = present(text[this.at], 'text[this.at]');
      if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
        this.at++;
      } else if (char === '#') {
        while (this.at < text.length && text[this.at] !== '\n') {
          this.at++;
        }
      } else {
        break;
      }
    }
  }

  private broken(message: string, at = this.at): never {
    throw new Broken(message, at);
  }

  private next(): string {
    return this.text[this.at] ?? '';
  }

  private expect(char: string, what: string): void {
    this.skip();
    if (this.next() !== char) {
      this.broken(`${what}, not ${this.said()}`);
    }
    this.at++;
  }

  /* what is at the reader, as a fault names it */
  private said(): string {
    if (this.at >= this.text.length) {
      return 'the end of the text';
    }
    const word = /^\S{1,20}/.exec(this.text.slice(this.at))?.[0] ?? this.next();
    return `"${word}"`;
  }

  private keyword(word: string, anyCase: boolean): boolean {
    const found = this.text.slice(this.at, this.at + word.length);
    if (anyCase ? found.toLowerCase() !== word.toLowerCase() : found !== word) {
      return false;
    }
    return !/[A-Za-z0-9_:-]/.test(this.text[this.at + word.length] ?? '');
  }

  private readStatement(): void {
    const start = this.at;
    if (this.keyword('@prefix', false) || this.keyword('PREFIX', true)) {
      const sparql = this.next() !== '@';
      this.at += sparql ? 6 : 7;
      this.skip();
      const name = PREFIX_NAME.exec(this.text.slice(this.at))?.[0];
      if (name === undefined) {
        this.broken(`A prefix is declared with its name and a colon, not ${this.said()}`);
      }
      this.at += name.length;
      this.skip();
      this.prefixes[name.slice(0, -1)] = this.readIriRef();
      if (!sparql) {
        this.expect('.', 'A prefix declaration ends with a full stop');
      }
      this.statements.push({ start, end: this.at, directive: 'prefix' });
      return;
    }
    if (this.keyword('@base', false) || this.keyword('BASE', true)) {
      const sparql = this.next() !== '@';
      this.at += sparql ? 4 : 5;
      this.skip();
      this.base = this.readIriRef();
      if (!sparql) {
        this.expect('.', 'A base declaration ends with a full stop');
      }
      this.statements.push({ start, end: this.at, directive: 'base' });
      return;
    }
    this.statement = this.statements.length;
    /* the statement is placed before its triples are read, so that they are its own */
    this.statements.push({ start, end: start });
    let subject: Term;
    if (this.next() === '[') {
      subject = this.readBlankList();
      this.skip();
      if (this.next() !== '.') {
        this.readPredicates(subject);
      }
    } else {
      subject = this.readSubject();
      this.skip();
      this.readPredicates(subject);
    }
    this.expect('.', 'A statement ends with a full stop');
    this.statements[this.statement] = { start, end: this.at, subject };
  }

  private add(s: Term, p: string, o: Term): void {
    this.triples.push({ s, p, o });
    this.owners.push(this.statement);
  }

  private readSubject(): Term {
    const char = this.next();
    if (char === '(') {
      return this.readCollection();
    }
    if (char === '_') {
      return this.readBlankLabel();
    }
    if (char === '"' || char === "'" || /[0-9+\-.]/.test(char)) {
      this.broken('A subject is an IRI or a blank node, never a literal');
    }
    return iri(this.readIri());
  }

  private readPredicates(subject: Term): void {
    for (;;) {
      this.skip();
      const predicate = this.readVerb();
      for (;;) {
        this.skip();
        this.add(subject, predicate, this.readObject());
        this.skip();
        if (this.next() !== ',') {
          break;
        }
        this.at++;
      }
      this.skip();
      if (this.next() !== ';') {
        return;
      }
      while (this.next() === ';') {
        this.at++;
        this.skip();
      }
      if (this.next() === '.' || this.next() === ']' || this.at >= this.text.length) {
        return;
      }
    }
  }

  private readVerb(): string {
    if (this.next() === 'a' && /[\s<"'[(_]/.test(this.text[this.at + 1] ?? ' ')) {
      this.at++;
      return RDF_TYPE;
    }
    if (this.at >= this.text.length) {
      this.broken('A predicate is missing at the end of the text');
    }
    if (!/[<A-Za-z\u00C0-\uFFFF:]/.test(this.next())) {
      this.broken(`A predicate is an IRI, not ${this.said()}`);
    }
    return this.readIri();
  }

  private readObject(): Term {
    const char = this.next();
    if (char === '[') {
      return this.readBlankList();
    }
    if (char === '(') {
      return this.readCollection();
    }
    if (char === '_') {
      return this.readBlankLabel();
    }
    if (char === '"' || char === "'") {
      return this.readLiteral();
    }
    if (/[0-9+\-.]/.test(char)) {
      return this.readNumber();
    }
    if (this.keyword('true', false) || this.keyword('false', false)) {
      const value = this.keyword('true', false) ? 'true' : 'false';
      this.at += value.length;
      return literal(value, undefined, `${XSD}boolean`);
    }
    if (this.at >= this.text.length) {
      this.broken('An object is missing at the end of the text');
    }
    return iri(this.readIri());
  }

  private readIri(): string {
    if (this.next() === '<') {
      return this.readIriRef();
    }
    const name = PREFIX_NAME.exec(this.text.slice(this.at))?.[0];
    if (name === undefined) {
      this.broken(`An IRI is written <...> or as a prefixed name, not ${this.said()}`);
    }
    const prefix = name.slice(0, -1);
    if (!(prefix in this.prefixes)) {
      this.broken(`The prefix ${prefix || '(empty)'}: is not declared`);
    }
    this.at += name.length;
    const local = LOCAL_NAME.exec(this.text.slice(this.at))?.[0] ?? '';
    this.at += local.length;
    return this.prefixes[prefix] + local.replace(/\\(.)/g, '$1');
  }

  private readIriRef(): string {
    if (this.next() !== '<') {
      this.broken(`An IRI is written between < and >, not ${this.said()}`);
    }
    const start = this.at;
    this.at++;
    let value = '';
    for (;;) {
      const char = this.next();
      if (char === '>') {
        break;
      }
      if (!char || /[\u0000-\u0020<"{}|^`]/.test(char)) {
        this.broken('An IRI between < and > holds no space and no < " { } | ^ `', start);
      }
      if (char === '\\') {
        const kind = this.text[this.at + 1];
        const length = kind === 'u' ? 4 : kind === 'U' ? 8 : 0;
        if (!length) {
          this.broken('In an IRI a backslash starts \\u or \\U alone');
        }
        value += codePoint(this.text.slice(this.at + 2, this.at + 2 + length), this.at);
        this.at += 2 + length;
        continue;
      }
      value += char;
      this.at++;
    }
    this.at++;
    return resolved(value, this.base);
  }

  private readBlankLabel(): Blank {
    const label = BLANK_LABEL.exec(this.text.slice(this.at))?.[0];
    if (!label) {
      this.broken(`A blank node is written _:name, not ${this.said()}`);
    }
    this.at += label.length;
    return blank(NAMED_BLANK + label.slice(2));
  }

  private madeBlank(): Blank {
    return blank(`${MADE_BLANK}${++this.made}`);
  }

  /* [ ] or [ predicates ] */
  private readBlankList(): Blank {
    const start = this.at;
    this.at++;
    this.skip();
    const node = this.madeBlank();
    if (this.next() === ']') {
      this.at++;
      return node;
    }
    this.readPredicates(node);
    this.skip();
    if (this.next() !== ']') {
      this.broken(`A blank node that starts with [ ends with ], not ${this.said()}`, start);
    }
    this.at++;
    return node;
  }

  /* ( objects ), as rdf:first and rdf:rest */
  private readCollection(): Term {
    const start = this.at;
    this.at++;
    const items: Term[] = [];
    for (this.skip(); this.next() !== ')'; this.skip()) {
      if (this.at >= this.text.length) {
        this.broken('A collection that starts with ( ends with )', start);
      }
      items.push(this.readObject());
    }
    this.at++;
    if (!items.length) {
      return iri(RDF_NIL);
    }
    const nodes = items.map(() => this.madeBlank());
    nodes.forEach((node, index) => {
      this.add(node, RDF_FIRST, present(items[index], 'items[index]'));
      this.add(node, RDF_REST, nodes[index + 1] ?? iri(RDF_NIL));
    });
    return present(nodes[0], 'nodes[0]');
  }

  private readLiteral(): Literal {
    const start = this.at;
    const quote = this.next();
    const long = this.text.startsWith(quote.repeat(3), this.at);
    this.at += long ? 3 : 1;
    let value = '';
    for (;;) {
      if (this.at >= this.text.length) {
        this.broken('A string is not closed', start);
      }
      const char = this.next();
      if (long ? this.text.startsWith(quote.repeat(3), this.at) : char === quote) {
        /* a long string may end with quotes of its own just before its closing three */
        if (long) {
          while (this.text[this.at + 3] === quote) {
            value += this.text[this.at++];
          }
        }
        this.at += long ? 3 : 1;
        break;
      }
      if (!long && (char === '\n' || char === '\r')) {
        this.broken('A string between single quotes is one line; three quotes start a longer one', start);
      }
      if (char === '\\') {
        const kind = this.text[this.at + 1] ?? '';
        if (kind === 'u' || kind === 'U') {
          const length = kind === 'u' ? 4 : 8;
          value += codePoint(this.text.slice(this.at + 2, this.at + 2 + length), this.at);
          this.at += 2 + length;
          continue;
        }
        const escaped = ESCAPES[kind];
        if (escaped === undefined) {
          this.broken(`\\${kind} is no escape in a string`);
        }
        value += escaped;
        this.at += 2;
        continue;
      }
      value += char;
      this.at++;
    }
    const lang = LANGUAGE.exec(this.text.slice(this.at))?.[0];
    if (lang) {
      this.at += lang.length;
      return literal(value, lang.slice(1));
    }
    if (this.text.startsWith('^^', this.at)) {
      this.at += 2;
      return literal(value, undefined, this.readIri());
    }
    return literal(value);
  }

  private readNumber(): Literal {
    const found = NUMBER.exec(this.text.slice(this.at))?.[0];
    if (!found) {
      this.broken(`${this.said()} is no number`);
    }
    this.at += found.length;
    const type = /[eE]/.test(found) ? 'double' : found.includes('.') ? 'decimal' : 'integer';
    return literal(found, undefined, `${XSD}${type}`);
  }
}
