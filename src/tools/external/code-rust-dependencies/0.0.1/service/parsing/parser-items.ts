/* Reads the items of a Rust file: modules, structs, traits and functions. */
import { AND, MARKERS, type Names, type RustModule, Unread, moduleOf } from '../parser';
import { nth } from '../../../../../../core/platform/present';
import type { Expr, Field, Fn, TypeSaid } from '../../../../../libraries/library-dependencies/0.0.1/public';
import { TokenParser } from './parser-tokens';

/** Reads the items of a Rust file: modules, structs, traits and functions. */
export abstract class ItemParser extends TokenParser {
  protected abstract fn(into: RustModule): Fn;
  protected abstract expr(least?: number, bare?: boolean): Expr;
  protected abstract typeHere(): TypeSaid;
  protected items(into: RustModule, end: number): void {
    while (this.at < end) {
      const from = this.at;
      try {
        this.item(into);
      } catch (error) {
        if (!(error instanceof Unread)) {
          throw error;
        }
        this.notes.push({ message: 'What begins here could not be read', line: nth(this.tokens, from).line });
        this.at = from;
        this.pass();
      }
    }
  }
  protected item(into: RustModule): void {
    const marks = this.attributes();
    if (this.at >= this.end || this.take(';')) {
      return;
    }
    if (marks.some(one => /^(?:\w+::)?test\b/.test(one) || (/^cfg\b.*\btest\b/.test(one) && !one.includes('not(')))) {
      this.pass();
      return;
    }
    if (this.take('pub') && this.peek() === '(') {
      this.at = this.closing() + 1;
    }
    const { line } = this;
    while (['default', 'unsafe', 'async', 'auto'].includes(this.peek()) && this.peek(1) !== '{') {
      this.at += 1;
    }
    if (this.peek() === 'const' && ['fn', 'unsafe', 'async', 'extern'].includes(this.peek(1))) {
      this.at += 1;
      this.take('unsafe');
      this.take('async');
    }
    switch (this.peek()) {
      case 'use':
        this.at += 1;
        this.use([], into);
        this.must(';');
        return;
      case 'mod':
        this.mod(into);
        return;
      case 'struct':
      case 'union':
        this.struct(into, marks, line);
        return;
      case 'enum': {
        this.at += 1;
        const name = this.word();
        this.pass();
        into.types.push({ name, form: 'enum', bases: [], fields: [], derives: [], functions: [], line });
        return;
      }
      case 'trait':
        this.trait(into, line);
        return;
      case 'impl':
        this.impl(into);
        return;
      case 'const':
      case 'static':
        this.at += 1;
        this.take('mut');
        this.kept(into, line);
        return;
      case 'extern':
        this.at += 1;
        if (this.kind === 'text') {
          this.at += 1;
        }
        if (this.peek() === 'fn') {
          into.functions.push(this.fn(into));
        } else {
          this.pass();
        }
        return;
      case 'fn':
        into.functions.push(this.fn(into));
        return;
      default:
        /* an alias was read before the rest, and a macro says nothing here */
        this.pass();
    }
  }
  private mod(into: RustModule): void {
    this.at += 1;
    const name = this.word();
    if (this.take(';')) {
      into.declared.push(name);
      return;
    }
    const module = moduleOf(name);
    into.inline.push(module);
    this.between(() => {
      this.items(module, this.end);
    });
  }
  private kept(into: RustModule, line: number): void {
    const name = this.word();
    this.must(':');
    const type = this.type();
    if (this.take('=')) {
      into.body.push({ is: 'let', name, type, to: this.expr(), line });
    }
    this.must(';');
  }
  private struct(into: RustModule, marks: readonly string[], line: number): void {
    this.at += 1;
    const name = this.word();
    const derives = marks.flatMap(one => (one.startsWith('derive(') ? one.slice(7, -1).split(/[\s,]+/) : []));
    this.within(name, () => {
      this.skipWhere();
      const tuple = this.peek() === '(';
      const fields = ['(', '{'].includes(this.peek())
        ? this.between(() => {
            let place = 0;
            return this.each((): Field => {
              this.attributes();
              const { line: at } = this;
              if (this.take('pub') && this.peek() === '(') {
                this.at = this.closing() + 1;
              }
              const said = tuple ? String(place++) : this.word();
              if (!tuple) {
                this.must(':');
              }
              return { name: said, type: this.type(), line: at };
            });
          })
        : [];
      if (tuple || this.peek() !== '') {
        this.skipWhere();
      }
      this.take(';');
      into.types.push({
        name,
        form: 'struct',
        bases: [],
        fields,
        ...(tuple ? { tuple } : {}),
        derives,
        functions: [],
        line,
      });
    });
  }
  private trait(into: RustModule, line: number): void {
    this.at += 1;
    const name = this.word();
    this.within(name, () => {
      const bases = this.take(':') ? this.bounds().flatMap(one => one.name ?? []) : [];
      this.skipWhere();
      const functions = this.functions(into);
      into.types.push({ name, form: 'trait', bases, fields: [], derives: [], functions, line });
    });
  }
  private impl(into: RustModule): void {
    this.at += 1;
    this.within(undefined, () => {
      this.take('!');
      const first = this.type();
      const of = this.take('for') ? this.type() : undefined;
      this.skipWhere();
      this.self = (of ?? first).name;
      const functions = this.functions(into);
      const type = of ?? first;
      if (type.name !== undefined && !type.many && !type.value) {
        into.impls.push({ of: type.name, ...(of && first.name !== undefined ? { trait: first.name } : {}), functions });
      }
    });
  }
  private functions(into: RustModule): Fn[] {
    return this.between(() => {
      const held = moduleOf('');
      this.items(held, this.end);
      into.types.push(...held.types);
      return held.functions;
    });
  }
  /* reads what has generic types of its own, which come first */
  protected within(self: string | undefined, read: () => void): void {
    const { generics, self: before } = this;
    this.self = self ?? this.self;
    this.generics = [...generics, this.genericsHere()];
    try {
      read();
    } finally {
      this.generics = generics;
      this.self = before;
    }
  }
  private genericsHere(): Names {
    const names = new Map<string, TypeSaid>();
    if (this.take('<')) {
      while (!this.take('>')) {
        this.attributes();
        const isAmount = this.take('const');
        const life = this.kind === 'life';
        const name = nth(this.tokens, this.at).text;
        this.at += 1;
        /* one may name another that comes after it */
        const bounds = this.take(':') ? (isAmount ? [this.type()] : this.bounds()) : [];
        if (this.take('=')) {
          if (isAmount) {
            this.expr(AND);
          } else {
            this.type();
          }
        }
        if (!life) {
          names.set(name, isAmount ? { text: name, value: true } : (bounds.at(0) ?? { text: name }));
        }
        if (this.peek() !== '>') {
          this.must(',');
        }
      }
    }
    /* where S: Store says it later */
    const { at } = this;
    while (this.at < this.end && !['{', ';', 'where'].includes(this.peek())) {
      this.at = this.closes.has(this.at) ? this.closing() + 1 : this.at + 1;
    }
    if (this.take('where')) {
      while (this.at < this.end && !['{', ';'].includes(this.peek())) {
        const name = this.peek();
        if (this.peek(1) === ':' && this.kind === 'word') {
          this.at += 2;
          const [bound] = this.bounds();
          if (bound && names.has(name)) {
            names.set(name, bound);
          }
        } else {
          this.at += 1;
        }
        this.take(',');
      }
    }
    this.at = at;
    return names;
  }
  /* ---- types ---- */

  /* what a type has to be, without what says nothing of what it does */
  protected bounds(): TypeSaid[] {
    const all: TypeSaid[] = [];
    do {
      if (this.kind === 'life') {
        this.at += 1;
        continue;
      }
      if (this.take('?')) {
        this.type();
        continue;
      }
      if (this.peek() === '(') {
        all.push(...this.between(() => this.bounds()));
        continue;
      }
      if (this.kind !== 'word') {
        break;
      }
      const one = this.type();
      if (!MARKERS.has(one.name?.split('::').at(-1) ?? '')) {
        all.push(one);
      }
    } while (this.take('+'));
    return all;
  }
  protected type(): TypeSaid {
    const from = this.at;
    const read = this.typeHere();
    return { ...read, text: read.name === undefined || read.value ? this.codeFrom(from) : read.text };
  }
}
