/* Goes over the words of a Rust file, with its paths and attributes. */
import { type Token, tokensOf } from '../tokens';
import { type Names, type RustModule, Unread, blockOf } from '../parser';
import type { Expr, Step, TypeSaid } from '../../../../../libraries/library-dependencies/0.0.1/public';
import { leading, nth } from '../../../../../../core/platform/present';

/** Goes over the words of a Rust file, with its paths and attributes. */
export abstract class TokenParser {
  protected abstract alias(): void;
  protected readonly tokens: readonly Token[];
  /* where what is opened by a bracket is closed */
  protected readonly closes = new Map<number, number>();
  protected at = 0;
  protected end: number;
  /* the names of the generic types that stand here, by what they have to be */
  protected generics: Names[] = [];
  protected readonly aliases = new Map<string, TypeSaid>();
  /* the type the functions here are of */
  protected self: string | undefined;
  /* what a condition gives names to, as if let does */
  protected named: Step[] = [];
  readonly notes: Array<{ message: string; line: number }> = [];
  private readonly text: string;
  constructor(text: string) {
    this.text = text;
    this.tokens = tokensOf(text);
    this.end = this.tokens.length;
    const open: number[] = [];
    this.tokens.forEach((one, at) => {
      if (one.is === 'mark' && '([{'.includes(one.text)) {
        open.push(at);
      } else if (one.is === 'mark' && ')]}'.includes(one.text)) {
        const from = open.pop();
        if (from !== undefined) {
          this.closes.set(from, at);
        }
      }
    });
    this.alias();
  }
  /* ---- tokens ---- */

  protected peek(on = 0): string {
    const one = this.at + on < this.end ? this.tokens[this.at + on] : undefined;
    return one ? (one.is === 'text' ? '"' : one.text) : '';
  }
  protected get kind(): Token['is'] | undefined {
    return this.at < this.end ? nth(this.tokens, this.at).is : undefined;
  }
  protected get line(): number {
    return this.tokens.at(Math.min(this.at, this.tokens.length - 1))?.line ?? 1;
  }
  protected take(said: string): boolean {
    if (this.kind !== 'text' && this.peek() === said) {
      this.at += 1;
      return true;
    }
    return false;
  }
  protected must(said: string): void {
    if (!this.take(said)) {
      throw new Unread(`${said} is not here`);
    }
  }
  protected word(): string {
    if (this.kind !== 'word') {
      throw new Unread('no name');
    }
    this.at += 1;
    return nth(this.tokens, this.at - 1).text;
  }
  protected closing(): number {
    const close = this.closes.get(this.at);
    if (close === undefined) {
      throw new Unread('it is not closed');
    }
    return close;
  }
  /* reads what is between two brackets, and goes on after them */
  protected between<T>(read: () => T): T {
    const close = this.closing();
    const { end } = this;
    this.at += 1;
    this.end = close;
    try {
      return read();
    } finally {
      this.at = close + 1;
      this.end = end;
    }
  }
  /* reads one after another with a comma between them, to the end */
  protected each<T>(read: () => T): T[] {
    const all: T[] = [];
    while (this.at < this.end) {
      all.push(read());
      if (this.at < this.end) {
        this.must(',');
      }
    }
    return all;
  }
  protected codeFrom(from: number): string {
    const [first, last] = [nth(this.tokens, from), nth(this.tokens, Math.max(this.at - 1, from))];
    return this.text.slice(first.start, last.end).replace(/\s+/g, ' ');
  }
  /* goes past <…> */
  protected angles(): void {
    let deep = 0;
    do {
      if (this.peek() === '<') {
        deep += 1;
      } else if (this.peek() === '>') {
        deep -= 1;
      } else if (this.closes.has(this.at)) {
        this.at = this.closing();
      } else if (!this.peek()) {
        throw new Unread('it is not closed');
      }
      this.at += 1;
    } while (deep > 0);
  }
  /* ---- items ---- */

  protected attributes(): string[] {
    const found: string[] = [];
    while (this.peek() === '#') {
      this.at += 1;
      this.take('!');
      const from = this.at + 1;
      this.at = this.closing();
      found.push(this.codeFrom(Math.min(from, this.at)));
      this.at += 1;
    }
    return found;
  }
  /* goes past an item: to its ; or its body */
  protected pass(): void {
    const from = this.at;
    while (this.at < this.end) {
      const said = this.peek();
      if (this.closes.has(this.at)) {
        this.at = this.closing() + 1;
        if (said === '{') {
          return;
        }
      } else {
        this.at += 1;
        if (said === ';' && this.at > from) {
          return;
        }
      }
    }
  }
  protected use(before: readonly string[], into: RustModule): void {
    const path = [...before];
    this.take('::');
    for (;;) {
      if (this.peek() === '{') {
        this.between(() =>
          this.each(() => {
            this.use(path, into);
          }),
        );
        return;
      }
      if (this.take('*')) {
        into.uses.push({ name: '*', path, all: true });
        return;
      }
      path.push(this.word());
      if (!this.take('::')) {
        break;
      }
    }
    const whole = path.at(-1) === 'self' && path.length > 1 ? path.slice(0, -1) : path;
    const name = this.take('as') ? this.word() : (whole.at(-1) ?? '');
    into.uses.push({ name, path: whole });
  }
  protected skipWhere(): void {
    if (this.peek() === 'where') {
      while (this.at < this.end && !['{', ';'].includes(this.peek())) {
        this.at += 1;
      }
    }
  }
  protected readonly nested: RustModule[] = [];
  /* ---- expressions ---- */

  protected path(): string[] {
    this.take('::');
    const path = [this.word()];
    while (this.peek() === '::') {
      this.at += 1;
      if (this.peek() === '<') {
        this.angles();
      } else {
        path.push(this.word());
      }
    }
    return path;
  }
  protected said(from: number): { code: string; line: number } {
    return { code: this.codeFrom(from), line: nth(this.tokens, from).line };
  }
  /* what a path is: std::env::var is one name, of what is not in the source */
  protected pathOf(path: readonly string[], from: number): Expr {
    const said = this.said(from);
    if (['std', 'core', 'alloc'].includes(nth(path, 0))) {
      return { is: 'name', name: path.join('::'), ...said };
    }
    const [first, ...rest] = leading(path, 1);
    return rest.reduce<Expr>((of, name) => ({ is: 'member', of, name, ...said }), { is: 'name', name: first, ...said });
  }
  protected sign(): string {
    const said = this.kind === 'mark' ? this.peek() : '';
    const twice = (said === '<' || said === '>') && this.peek(1) === said;
    return twice && nth(this.tokens, this.at).end === nth(this.tokens, this.at + 1).start ? said + said : said;
  }
  protected joined(sign: string, left: Expr, right: Expr): Expr {
    switch (sign) {
      case '&&':
        return { is: 'and', left, right };
      case '||':
        return { is: 'or', left, right };
      case '==':
        return { is: 'same', left, right };
      case '!=':
        return { is: 'not', of: { is: 'same', left, right } };
      case '=':
        return blockOf({ is: 'set', target: left, to: right });
      default:
        return { is: 'other', parts: [left, right] };
    }
  }
}
