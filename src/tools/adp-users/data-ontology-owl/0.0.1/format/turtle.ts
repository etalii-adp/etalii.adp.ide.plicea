/* Turtle, the text an OWL ontology of this tool is kept in (W3C RDF 1.1 Turtle, 2014): its prefixes, its base and its
   triples, read with where each statement is in the text, so that a change rewrites the statements it changed and
   keeps every other line, comment and blank line as it was (write.ts). What is read is the whole of Turtle: the
   directives in both spellings (@prefix and PREFIX), IRIs relative to the base, prefixed names with their escapes,
   the four kinds of string with their escapes, language tags and datatypes, numbers, booleans, labelled and anonymous
   blank nodes, blank node property lists and collections. A text that breaks Turtle reads as its fault, with its line
   and column, and no triples. Nothing here knows OWL. */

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
export const NAMED_BLANK = 'l.';
export const MADE_BLANK = 'g.';

/* the characters of names, as Turtle's grammar has them (PN_CHARS_BASE and PN_CHARS) */
const BASE =
  'A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';
const CHARS = `${BASE}_0-9\\-\\u00B7\\u0300-\\u036F\\u203F-\\u2040`;
export const PREFIX_NAME = new RegExp(`^(?:[${BASE}](?:[${CHARS}.]*[${CHARS}])?)?:`, 'u');
const LOCAL_ESCAPE = "\\\\[_~.\\-!$&'()*+,;=/?#@%]";
const LOCAL_CHAR = `(?:[${CHARS}:]|%[0-9A-Fa-f]{2}|${LOCAL_ESCAPE})`;
const LOCAL_FIRST = `(?:[${BASE}_:0-9]|%[0-9A-Fa-f]{2}|${LOCAL_ESCAPE})`;
export const LOCAL_NAME = new RegExp(`^(?:${LOCAL_FIRST}(?:(?:${LOCAL_CHAR}|\\.)*${LOCAL_CHAR})?)?`, 'u');
export const BLANK_LABEL = new RegExp(`^_:[${BASE}_0-9](?:[${CHARS}.]*[${CHARS}])?`, 'u');
export const LANGUAGE = /^@[a-zA-Z]+(?:-[a-zA-Z0-9]+)*/;
export const NUMBER =
  /^[+-]?(?:[0-9]+(?:\.[0-9]*[eE][+-]?[0-9]+|\.[0-9]+|[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)/;
export const ESCAPES: Readonly<Record<string, string>> = {
  t: '\t',
  b: '\b',
  n: '\n',
  r: '\r',
  f: '\f',
  '"': '"',
  "'": "'",
  '\\': '\\',
};

/* Said where a Turtle document cannot be read any further. */
export class Broken extends Error {
  readonly at: number;

  constructor(message: string, at: number) {
    super(message);
    this.at = at;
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
export function resolved(value: string, base: string | undefined): string {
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
export function codePoint(hex: string, at: number): string {
  const code = Number.parseInt(hex, 16);
  if (!Number.isFinite(code) || code > 0x10ffff) {
    throw new Broken(`\\u${hex} is no character`, at);
  }
  return String.fromCodePoint(code);
}
