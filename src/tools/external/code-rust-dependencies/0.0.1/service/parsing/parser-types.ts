/* Reads types, functions and statements of Rust. */
import type { Expr, Fn, Param, Step, TypeSaid } from '../../../../../libraries/library-dependencies/0.0.1/public';
import { nth } from '../../../../../../core/platform/present';
import {
  AROUND,
  BLOCKS,
  ITEMS,
  MANY,
  type Pattern,
  type RustModule,
  TABLES,
  UNKNOWN,
  Unread,
  VALUES,
  binds,
  namesOf,
} from '../parser';
import { ItemParser } from './parser-items';

/** Reads types, functions and statements of Rust. */
export abstract class TypeParser extends ItemParser {
  protected abstract primary(bare: boolean): Expr;
  protected abstract patternOne(): Pattern;
  protected override typeHere(): TypeSaid {
    const { at } = this;
    if (this.take('&') || this.take('&&')) {
      if (this.kind === 'life') {
        this.at += 1;
      }
      this.take('mut');
      return this.typeHere();
    }
    if (this.take('*')) {
      this.at += 1;
      return this.typeHere();
    }
    if (this.peek() === '(') {
      const parts = this.between(() => this.each(() => this.type()));
      return parts.length === 1 ? nth(parts, 0) : { text: '', value: parts.every(one => one.value) };
    }
    if (this.peek() === '[') {
      return {
        ...this.between(() => {
          const of = this.type();
          this.at = this.end;
          return of;
        }),
        many: true,
      };
    }
    if (this.take('dyn') || this.take('impl')) {
      return this.bounds().at(0) ?? { text: '' };
    }
    if (this.take('for')) {
      this.angles();
      return this.typeHere();
    }
    if (this.take('unsafe') || this.take('extern')) {
      return this.typeHere();
    }
    if (this.peek() === 'fn') {
      this.at += 1;
      this.calledWith();
      return { text: '', value: true };
    }
    if (this.take('!')) {
      return { text: '!', value: true };
    }
    if (this.peek() === '<') {
      this.angles();
      while (this.take('::')) {
        this.word();
      }
      return { text: '' };
    }
    return this.typePath(at);
  }
  /* the parameters and the answer of a type of functions */
  private calledWith(): void {
    if (this.peek() === '(') {
      this.at = this.closing() + 1;
    }
    if (this.take('->')) {
      this.type();
    }
  }
  private typePath(from: number): TypeSaid {
    this.take('::');
    const path = [this.word()];
    let of: TypeSaid[] = [];
    for (;;) {
      if (this.peek() === '<' || (this.peek() === '::' && this.peek(1) === '<')) {
        this.take('::');
        of = this.typeArgs();
      }
      if (!this.take('::')) {
        break;
      }
      path.push(this.word());
    }
    const last = nth(path, path.length - 1);
    if (path.length === 1) {
      if (last === 'Self' && this.self !== undefined) {
        return { text: this.self, name: this.self };
      }
      const own = [...this.generics].reverse().find(one => one.has(last));
      const known = own?.get(last) ?? this.aliases.get(last);
      if (known) {
        return known;
      }
    }
    if (['Fn', 'FnMut', 'FnOnce'].includes(last)) {
      this.calledWith();
      return { text: '', value: true };
    }
    if (AROUND.has(last) && of.length) {
      return nth(of, 0);
    }
    if (last === 'Option' && of.length) {
      return { ...nth(of, 0), optional: true };
    }
    if (MANY.has(last) && of.length) {
      return { ...nth(of, 0), many: true };
    }
    if (TABLES.has(last) && of.length > 1) {
      return { ...nth(of, 1), many: true };
    }
    if (VALUES.has(last)) {
      return { text: last, value: true };
    }
    /* what a generic type has of its own: S::Error */
    if (path.length > 1 && this.generics.some(one => one.has(nth(path, 0)))) {
      return { text: this.codeFrom(from) };
    }
    return { text: path.join('::'), name: path.join('::') };
  }
  private typeArgs(): TypeSaid[] {
    const all: TypeSaid[] = [];
    this.must('<');
    while (!this.take('>')) {
      if (this.kind === 'life') {
        this.at += 1;
      } else if (this.kind === 'number' || this.peek() === '{') {
        this.primary(true);
      } else if (this.kind === 'word' && this.peek(1) === '=') {
        /* Item = Reading: what it holds, as an iterator does */
        this.at += 2;
        all.push(this.type());
      } else {
        all.push(this.type());
      }
      if (this.peek() !== '>') {
        this.must(',');
      }
    }
    return all;
  }
  /* ---- functions ---- */

  protected override fn(into: RustModule): Fn {
    this.must('fn');
    const { line } = this;
    const name = this.word();
    let made: Fn | undefined;
    this.within(undefined, () => {
      let shared = true;
      const params = this.between(() =>
        this.each((): Param[] => {
          this.attributes();
          const { line: at } = this;
          const from = this.at;
          while (['&', 'mut'].includes(this.peek()) || this.kind === 'life') {
            this.at += 1;
          }
          if (this.peek() === 'self' && this.peek(1) !== '::') {
            this.at += 1;
            shared = false;
            if (this.take(':')) {
              this.type();
            }
            return [];
          }
          this.at = from;
          const [first = '_', ...more] = this.paramName();
          this.must(':');
          return [{ name: more.length ? '_' : first, type: this.type(), line: at }];
        }),
      ).flat();
      const gives = this.take('->') ? this.type() : undefined;
      this.skipWhere();
      const body = this.take(';') ? [] : this.bodyOf(into);
      made = {
        name,
        params,
        body,
        line,
        ...(gives ? { gives } : {}),
        ...(this.self !== undefined ? { shared } : {}),
      };
    });
    if (!made) {
      throw new Unread('no function');
    }
    return made;
  }
  private paramName(): string[] {
    return namesOf(this.pattern());
  }
  /* what a function does; nothing, and a note, where it could not be read */
  private bodyOf(into: RustModule): readonly Step[] {
    const close = this.closing();
    const { line, end, named } = this;
    try {
      return this.block(into);
    } catch (error) {
      if (!(error instanceof Unread)) {
        throw error;
      }
      this.notes.push({ message: 'What this function does could not be read', line });
      this.at = close + 1;
      this.end = end;
      this.named = named;
      return [];
    }
  }
  protected block(into?: RustModule): Step[] {
    if (into) {
      this.nested.push(into);
    }
    try {
      return this.between(() => {
        const steps: Step[] = [];
        while (this.at < this.end) {
          steps.push(...this.statement());
        }
        return steps;
      });
    } finally {
      if (into) {
        this.nested.pop();
      }
    }
  }
  private statement(): Step[] {
    if (this.take(';')) {
      return [];
    }
    const { at, line } = this;
    const marks = this.attributes();
    const isItem =
      ITEMS.has(this.peek()) || (['unsafe', 'async', 'pub'].includes(this.peek()) && this.peek(1) === 'fn');
    const into = this.nested.at(-1);
    if (isItem && into) {
      this.at = at;
      this.item(into);
      return [];
    }
    if (marks.some(one => /^cfg\b.*\btest\b/.test(one) && !one.includes('not('))) {
      this.pass();
      return [];
    }
    if (this.take('let')) {
      return this.lets(line);
    }
    const isBlock = this.peek() === '{' || BLOCKS.has(this.peek()) || (this.kind === 'life' && this.peek(1) === ':');
    const from = this.at;
    let of = isBlock ? this.primary(false) : this.expr();
    if (isBlock && (this.peek() === '.' || this.peek() === '?')) {
      this.at = from;
      of = this.expr();
    }
    if (this.take(';')) {
      return [{ is: 'do', of, line }];
    }
    if (this.at >= this.end) {
      return [{ is: 'give', of, line }];
    }
    if (isBlock || nth(this.tokens, this.at - 1).text === '}') {
      return [{ is: 'do', of, line }];
    }
    throw new Unread('a statement goes on');
  }
  private lets(line: number): Step[] {
    const pattern = this.pattern();
    const type = this.take(':') ? this.type() : undefined;
    const to = this.take('=') ? this.expr() : undefined;
    if (this.take('else')) {
      this.block();
    }
    this.must(';');
    if (pattern.name !== undefined && !pattern.parts) {
      return [{ is: 'let', name: pattern.name, line, ...(type ? { type } : {}), ...(to ? { to } : {}) }];
    }
    const steps = binds(pattern, to ?? UNKNOWN);
    return steps.length || !to ? steps : [{ is: 'do', of: to, line }];
  }
  /* ---- patterns ---- */

  protected pattern(): Pattern {
    this.take('|');
    const any = [this.patternOne()];
    while (this.take('|')) {
      any.push(this.patternOne());
    }
    if (any.length === 1) {
      return nth(any, 0);
    }
    return any.every(one => one.values && !one.some && !one.parts?.length)
      ? { values: any.flatMap(one => one.values ?? []) }
      : { any };
  }
}
