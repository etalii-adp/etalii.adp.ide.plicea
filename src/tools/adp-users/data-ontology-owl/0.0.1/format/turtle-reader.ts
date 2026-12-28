/* Reads the words of a Turtle document into its triples. */
import { PREFIX_NAME, type Term, iri } from './turtle';
import { ObjectReader } from './turtle-reader/turtle-objects';

/* the reader of one text: where it is, and what it has read */
export class Reader extends ObjectReader {
  read(): void {
    this.skip();
    while (this.at < this.text.length) {
      this.readStatement();
      this.skip();
    }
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
}
