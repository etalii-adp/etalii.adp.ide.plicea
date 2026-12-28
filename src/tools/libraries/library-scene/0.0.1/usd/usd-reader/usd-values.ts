/* Reads the values and metadata of a USD file. */
import {
  Failed,
  LIST_OPS,
  type ListOp,
  type Span,
  type UsdDictionary,
  type UsdMeta,
  type UsdTuple,
  type UsdValue,
} from '../read';
import { WordReader } from './usd-words';

/** Reads the values and metadata of a USD file. */
export abstract class ValueReader extends WordReader {
  value(): UsdValue {
    this.skip(false);
    const char = this.peek();
    if (char === '"' || char === "'") {
      return this.string();
    }
    if (char === '@') {
      const asset = this.asset();
      this.afterItem();
      return asset;
    }
    if (char === '<') {
      const path = this.path();
      this.afterItem();
      return path;
    }
    if (char === '(') {
      return this.tuple();
    }
    if (char === '[') {
      return this.list();
    }
    if (char === '{') {
      return this.dictionary();
    }
    const number = this.number();
    if (number !== undefined) {
      return number;
    }
    const word = this.word();
    if (!word) {
      throw new Failed('a value is expected', this.at);
    }
    return word === 'None' ? null : word === 'true' ? true : word === 'false' ? false : word;
  }
  private tuple(): UsdTuple {
    this.at++;
    const tuple: UsdValue[] = [];
    for (;;) {
      this.skip();
      if (this.take(')')) {
        return { tuple };
      }
      tuple.push(this.value());
      this.skip();
      if (!this.take(',') && this.peek() !== ')') {
        throw new Failed('"," or ")" is expected in a tuple', this.at);
      }
    }
  }
  private list(): UsdValue {
    const from = this.at;
    this.at++;
    /* a list of numbers, or of tuples of numbers, is read without making a thing of each */
    const numbers: number[] = [];
    let width = 0;
    const { text } = this;
    fast: for (;;) {
      this.skipFast();
      const char = text[this.at];
      if (char === ']') {
        if (!numbers.length) {
          break;
        }
        this.at++;
        return { numbers, width: width || 1 };
      }
      if (char === '(') {
        this.at++;
        let count = 0;
        for (;;) {
          this.skipFast();
          const number = this.number();
          if (number === undefined) {
            break fast;
          }
          numbers.push(number);
          count++;
          this.skipFast();
          if (text[this.at] === ',') {
            this.at++;
          } else if (text[this.at] === ')') {
            this.at++;
            break;
          } else {
            break fast;
          }
        }
        if (width && width !== count) {
          break;
        }
        width = count;
      } else {
        const number = width > 1 ? undefined : this.number();
        if (number === undefined) {
          break;
        }
        numbers.push(number);
        width = 1;
      }
      this.skipFast();
      if (text[this.at] === ',') {
        this.at++;
      } else if (text[this.at] !== ']') {
        break;
      }
    }
    /* anything else: read again as a list of values */
    this.at = from + 1;
    const list: UsdValue[] = [];
    for (;;) {
      this.skip();
      if (this.take(']')) {
        return list;
      }
      list.push(this.value());
      this.skip();
      if (!this.take(',') && this.peek() !== ']') {
        throw new Failed('"," or "]" is expected in a list', this.at);
      }
    }
  }
  /* { string colour = "red"; dictionary more = { … } }, and the time samples { 0: (0, 0, 0), 24: (1, 0, 0) } */
  private dictionary(): UsdDictionary {
    this.at++;
    const dictionary: Record<string, UsdValue> = {};
    for (;;) {
      this.skip();
      if (this.take('}')) {
        return { dictionary };
      }
      const from = this.at;
      const number = this.number();
      if (number !== undefined && (this.skip(false), this.take(':'))) {
        dictionary[String(number)] = this.value();
      } else {
        this.at = from;
        let name: string;
        if (this.peek() === '"' || this.peek() === "'") {
          name = this.string();
        } else {
          this.word();
          if (this.take('[')) {
            this.expect(']', 'after "["');
          }
          this.skip(false);
          name = this.peek() === '"' || this.peek() === "'" ? this.string() : this.word();
        }
        if (!name) {
          throw new Failed('an entry of a dictionary is expected', this.at);
        }
        this.skip(false);
        if (!this.take('=') && !this.take(':')) {
          throw new Failed(`"=" is missing after ${name}`, this.at);
        }
        dictionary[name] = this.value();
      }
      this.skip();
      this.take(',');
    }
  }
  /* ( "a comment"  kind = "component"  prepend references = @a.usda@ ) */
  metadata(): { entries: UsdMeta[]; span: Span } {
    const start = this.at;
    this.at++;
    const entries: UsdMeta[] = [];
    for (;;) {
      this.skip();
      if (this.done) {
        throw new Failed('"(" is not closed', start);
      }
      if (this.take(')')) {
        return { entries, span: { start, end: this.at } };
      }
      const from = this.at;
      if (this.peek() === '"' || this.peek() === "'") {
        const value = this.string();
        entries.push({
          name: 'comment',
          value,
          span: { start: from, end: this.at },
          valueSpan: { start: from, end: this.at },
          line: this.lineOf(from).line,
        });
        continue;
      }
      let name = this.word();
      let listOp: ListOp | undefined;
      this.skip(false);
      if (LIST_OPS.has(name) && /[A-Za-z_]/.test(this.peek())) {
        listOp = name as ListOp;
        name = this.word();
        this.skip(false);
      }
      if (!name) {
        throw new Failed('the name of a piece of metadata is expected', this.at);
      }
      if (!this.take('=')) {
        throw new Failed(`"=" is missing after ${name}`, this.at);
      }
      this.skip(false);
      const valueStart = this.at;
      const value = this.value();
      entries.push({
        name,
        ...(listOp ? { listOp } : {}),
        value,
        span: { start: from, end: this.at },
        valueSpan: { start: valueStart, end: this.at },
        line: this.lineOf(from).line,
      });
    }
  }
}
