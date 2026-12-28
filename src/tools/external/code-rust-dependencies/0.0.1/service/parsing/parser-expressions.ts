/* Reads patterns and expressions of Rust. */
import { AND, BINARY, NONE, type Pattern, UNKNOWN, Unread, binds, blockOf, calledOf, holds } from '../parser';
import { nth } from '../../../../../../core/platform/present';
import type { Expr, Param, Step } from '../../../../../libraries/library-dependencies/0.0.1/public';
import { TypeParser } from './parser-types';

/** Reads patterns and expressions of Rust. */
export abstract class ExpressionParser extends TypeParser {
  protected abstract ifs(): Expr;
  protected abstract match(): Expr;
  protected abstract loop(): Expr;
  protected abstract leaves(said: string, bare: boolean): Expr;
  protected abstract pathed(from: number, bare: boolean): Expr;
  protected override patternOne(): Pattern {
    const one = this.patternHere();
    /* a range is not told apart here */
    if (this.take('..=') || this.take('..')) {
      if (['number', 'text', 'word'].includes(this.kind ?? '') && this.peek() !== 'if') {
        this.patternHere();
      }
      return { open: true };
    }
    return one;
  }
  private patternHere(): Pattern {
    while (this.take('&') || this.take('&&') || this.take('mut') || this.take('ref') || this.take('box')) {
      /* it is still what it refers to */
    }
    if (this.take('_') || this.take('..')) {
      return {};
    }
    if (this.take('..=')) {
      this.patternHere();
      return { open: true };
    }
    if (this.kind === 'text' || this.kind === 'number' || ['true', 'false', '-'].includes(this.peek())) {
      return { values: [this.primary(true)] };
    }
    if (this.peek() === '(' || this.peek() === '[') {
      const isList = this.peek() === '[';
      const parts = this.between(() => this.each(() => this.pattern()));
      return parts.length === 1 && !isList
        ? nth(parts, 0)
        : { parts: parts.map((of, key) => ({ key, of })), ...(isList ? { open: true } : {}) };
    }
    const from = this.at;
    const path = this.path();
    const last = nth(path, path.length - 1);
    if (path.length === 1 && this.take('@')) {
      return { ...this.pattern(), name: last };
    }
    if (last === 'None' && path.length < 3) {
      return { values: [NONE] };
    }
    if (this.peek() === '(') {
      const parts = this.between(() => this.each(() => this.pattern()));
      if (['Some', 'Ok'].includes(last) && parts.length === 1) {
        return nth(parts, 0).values ? nth(parts, 0) : { ...parts[0], some: true };
      }
      if (last === 'Err') {
        return { values: [NONE], parts: parts.map((of, key) => ({ key, of })) };
      }
      return { values: [this.pathOf(path, from)], parts: parts.map((of, key) => ({ key, of })) };
    }
    if (this.peek() === '{') {
      const parts = this.between(() =>
        this.each(() => {
          this.attributes();
          if (this.take('..')) {
            return { key: '', of: {} };
          }
          this.take('ref');
          this.take('mut');
          const key = this.word();
          return { key, of: this.take(':') ? this.pattern() : { name: key } };
        }),
      ).filter(one => one.key !== '');
      return path.length > 1 ? { values: [this.pathOf(path, from)], parts } : { parts };
    }
    return path.length === 1 && !/^\p{Lu}/u.test(last) ? { name: last } : { values: [this.pathOf(path, from)] };
  }
  protected override expr(least = 0, bare = false): Expr {
    const from = this.at;
    let left: Expr;
    if (this.take('..') || this.take('..=')) {
      const more = this.at < this.end && ![',', ';', '{'].includes(this.peek()) ? [this.expr(3, bare)] : [];
      left = { is: 'other', parts: more, ...this.said(from) };
    } else {
      left = this.after(this.primary(bare), from);
    }
    for (;;) {
      if (this.take('as')) {
        this.type();
        continue;
      }
      const sign = this.sign();
      const binds = BINARY[/^[-+*/%^&|]=$/.test(sign) ? '=' : sign] ?? 0;
      if (!binds || binds <= least) {
        return left;
      }
      this.at += sign === '<<' || sign === '>>' ? 2 : 1;
      if (sign.startsWith('..') && (this.at >= this.end || [',', ';', '{'].includes(this.peek()))) {
        left = { is: 'other', parts: [left], ...this.said(from) };
        continue;
      }
      const right = this.expr(sign === '=' ? 0 : binds, bare);
      left = { ...this.joined(sign, left, right), ...this.said(from) };
    }
  }
  /* what is asked of something: its members, its functions, and what is in it */
  private after(first: Expr, from: number): Expr {
    let of = first;
    for (;;) {
      if (this.take('?')) {
        continue;
      }
      if (this.take('.')) {
        if (this.take('await')) {
          continue;
        }
        const isPlace = this.kind === 'number';
        const name = this.tokens[this.at]?.text ?? '';
        this.at += 1;
        if (isPlace) {
          of =
            of.is === 'list'
              ? { is: 'item', of, at: { is: 'known', value: name }, ...this.said(from) }
              : { is: 'member', of, name, ...this.said(from) };
          continue;
        }
        if (this.peek() === '::') {
          this.at += 1;
          this.angles();
        }
        of = { is: 'member', of, name, ...this.said(from) };
        if (this.peek() === '(') {
          const args = this.between(() => this.each(() => this.expr()));
          of = { ...calledOf(of, args), ...this.said(from) };
        }
        continue;
      }
      if (this.peek() === '(') {
        const args = this.between(() => this.each(() => this.expr()));
        of = { is: 'call', of, args: args.map(value => ({ value })), ...this.said(from) };
        continue;
      }
      if (this.peek() === '[') {
        const at = this.between(() => this.expr());
        of = { is: 'item', of, at, ...this.said(from) };
        continue;
      }
      return of;
    }
  }
  protected override primary(bare: boolean): Expr {
    const from = this.at;
    const { kind } = this;
    const said = this.peek();
    if (kind === 'text') {
      this.at += 1;
      return { is: 'text', value: nth(this.tokens, from).text };
    }
    if (kind === 'number') {
      this.at += 1;
      return { is: 'known', value: said };
    }
    if (kind === 'life') {
      this.at += 1;
      this.must(':');
      return this.primary(bare);
    }
    if (kind === 'mark') {
      return this.marked(said, from, bare);
    }
    switch (said) {
      case 'true':
      case 'false':
        this.at += 1;
        return { is: 'known', value: said };
      case 'if':
        return this.ifs();
      case 'match':
        return this.match();
      case 'loop':
      case 'while':
      case 'for':
        return this.loop();
      case 'let': {
        this.at += 1;
        const pattern = this.pattern();
        this.must('=');
        const on = this.expr(AND, true);
        this.named.push(...binds(pattern, on));
        return holds(pattern, on) ?? { is: 'known', value: 'true' };
      }
      case 'return':
      case 'break':
        return this.leaves(said, bare);
      case 'continue':
        this.at += 1;
        if (this.kind === 'life') {
          this.at += 1;
        }
        return blockOf({ is: 'leave' });
      case 'unsafe':
      case 'async':
      case 'const':
      case 'move':
      case 'static':
        this.at += 1;
        return this.primary(bare);
      default:
        return this.pathed(from, bare);
    }
  }
  private marked(said: string, from: number, bare: boolean): Expr {
    switch (said) {
      case '(': {
        const { closes } = this;
        const last = nth(this.tokens, (closes.get(from) ?? 1) - 1);
        const parts = this.between(() => this.each(() => this.expr()));
        return parts.length === 1 && last.text !== ',' ? nth(parts, 0) : { is: 'list', items: parts };
      }
      case '[':
        return { is: 'list', items: this.between(() => this.listed()), ...this.said(from) };
      case '{':
        return blockOf(...this.block());
      case '&':
      case '&&':
        this.at += 1;
        this.take('mut');
        return this.after(this.primary(bare), this.at);
      case '*':
        this.at += 1;
        return this.after(this.primary(bare), this.at);
      case '-':
      case '!': {
        this.at += 1;
        const of = this.after(this.primary(bare), this.at);
        if (said === '!') {
          return { is: 'not', of, ...this.said(from) };
        }
        return of.is === 'known' ? { is: 'known', value: `-${of.value}` } : { is: 'other', parts: [of] };
      }
      case '|':
      case '||':
        return this.closure(from);
      case '<':
        this.angles();
        while (this.take('::')) {
          this.word();
        }
        return UNKNOWN;
      case '::':
        return this.pathed(from, bare);
      default:
        throw new Unread(`${said} is no beginning`);
    }
  }
  /* what is in a list: a, b, or a; 3 */
  protected listed(): Expr[] {
    if (this.at >= this.end) {
      return [];
    }
    const first = this.expr();
    if (this.take(';')) {
      this.expr();
      return [first];
    }
    if (this.at < this.end) {
      this.must(',');
    }
    return [first, ...this.each(() => this.expr())];
  }
  private closure(from: number): Expr {
    const params: Param[] = [];
    const parts: Step[] = [];
    if (!this.take('||')) {
      this.must('|');
      while (!this.take('|')) {
        const pattern = this.patternOne();
        const type = this.take(':') ? this.type() : undefined;
        const name = pattern.name !== undefined && !pattern.parts ? pattern.name : `_${params.length}`;
        params.push({ name, ...(type ? { type } : {}) });
        if (name !== pattern.name) {
          parts.push(...binds(pattern, { is: 'name', name }));
        }
        if (this.peek() !== '|') {
          this.must(',');
        }
      }
    }
    if (this.take('->')) {
      this.type();
    }
    const of = this.expr();
    return { is: 'function', of: { name: '', params, body: [...parts, { is: 'give', of }] }, ...this.said(from) };
  }
}
