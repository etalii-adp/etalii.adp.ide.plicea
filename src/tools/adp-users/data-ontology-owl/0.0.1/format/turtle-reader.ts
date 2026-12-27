/* Reads the words of a Turtle document into its triples. */
import {
  BLANK_LABEL,
  type Blank,
  Broken,
  ESCAPES,
  LANGUAGE,
  LOCAL_NAME,
  type Literal,
  MADE_BLANK,
  NAMED_BLANK,
  NUMBER,
  PREFIX_NAME,
  RDF_FIRST,
  RDF_NIL,
  RDF_REST,
  RDF_TYPE,
  type Statement,
  type Term,
  type Triple,
  type TurtleDocument,
  XSD,
  blank,
  codePoint,
  iri,
  literal,
  resolved,
} from './turtle';
import { present } from '../../../../../core/platform/present';

/* the reader of one text: where it is, and what it has read */
export class Reader {
  private at = 0;
  private made = 0;
  private statement = 0;
  private readonly prefixes: Record<string, string> = {};
  private base: string | undefined;
  private readonly triples: Triple[] = [];
  private readonly owners: number[] = [];
  private readonly statements: Statement[] = [];

  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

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
    this.skip();
    while (this.at < this.text.length) {
      this.readStatement();
      this.skip();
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
    this.skip();
    while (this.next() !== ')') {
      if (this.at >= this.text.length) {
        this.broken('A collection that starts with ( ends with )', start);
      }
      items.push(this.readObject());
      this.skip();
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
