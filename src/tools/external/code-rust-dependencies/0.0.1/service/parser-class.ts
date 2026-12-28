/* Parses the text of a Rust file into its modules, types, functions and calls. */
import {
  ENDS,
  LATER,
  NONE,
  NOTHING,
  type RustModule,
  SAME,
  UNKNOWN,
  Unread,
  armOf,
  blockOf,
  moduleOf,
  namesOf,
} from './parser';
import type { Arm, Expr, Step } from '../../../../libraries/library-dependencies/0.0.1/public';
import { nth } from '../../../../../core/platform/present';
import { ExpressionParser } from './parsing/parser-expressions';

/* Goes through the words of a Rust file and gathers what it declares. */
export class Parser extends ExpressionParser {
  file(): RustModule {
    const module: RustModule = { ...moduleOf(''), aliases: this.aliases };
    this.items(module, this.end);
    return module;
  }
  /* the names a file gives to types are read first, since they stand anywhere in it */
  protected override alias(): void {
    this.tokens.forEach((one, at) => {
      if (one.is === 'word' && one.text === 'type' && this.tokens[at + 2]?.text === '=') {
        this.at = at + 3;
        try {
          this.aliases.set(nth(this.tokens, at + 1).text, this.type());
        } catch (error) {
          if (!(error instanceof Unread)) {
            throw error;
          }
        }
      }
    });
    this.at = 0;
  }
  protected override leaves(said: string, bare: boolean): Expr {
    this.at += 1;
    if (this.kind === 'life') {
      this.at += 1;
    }
    const isAlone = this.at >= this.end || [',', ';', '}', ')'].includes(this.peek());
    const of = isAlone ? undefined : this.expr(0, bare);
    return said === 'return'
      ? blockOf({ is: 'return', ...(of ? { of } : {}) })
      : blockOf(...(of ? [{ is: 'do' as const, of }] : []), { is: 'leave' });
  }
  /* a condition, with the names it gives to what it finds */
  private condition(): { when: Expr; named: Step[] } {
    const { named: before } = this;
    this.named = [];
    const when = this.expr(0, true);
    const { named } = this;
    this.named = before;
    return { when, named };
  }
  protected override ifs(): Expr {
    const from = this.at;
    this.at += 1;
    const { when, named } = this.condition();
    const arms: Arm[] = [{ when, gives: blockOf(...named, ...this.block()) }];
    if (this.take('else')) {
      arms.push({ gives: this.peek() === 'if' ? this.ifs() : blockOf(...this.block()) });
    }
    return { is: 'choose', arms, line: nth(this.tokens, from).line };
  }
  protected override match(): Expr {
    const from = this.at;
    this.at += 1;
    const on = this.expr(0, true);
    const arms = this.between(() => {
      const all: Arm[] = [];
      while (this.at < this.end) {
        this.attributes();
        const pattern = this.pattern();
        const guard = this.take('if') ? this.condition().when : undefined;
        this.must('=>');
        const isBlock = this.peek() === '{';
        const start = this.at;
        let gives = isBlock ? blockOf(...this.block()) : this.expr();
        if (isBlock && ['.', '?'].includes(this.peek())) {
          this.at = start;
          gives = this.expr();
        }
        all.push(armOf(pattern, on, guard, gives));
        if (this.at < this.end && !this.take(',') && !isBlock && nth(this.tokens, this.at - 1).text !== '}') {
          throw new Unread('a way of a match goes on');
        }
      }
      return all;
    });
    return { is: 'choose', on, arms, line: nth(this.tokens, from).line };
  }
  protected override loop(): Expr {
    const said = this.word();
    const { line } = this;
    if (said === 'for') {
      const names = namesOf(this.pattern());
      this.must('in');
      const over = this.expr(0, true);
      return blockOf({ is: 'loop', names, over, body: this.block(), line });
    }
    const { when, named } = said === 'while' ? this.condition() : { when: undefined, named: [] };
    const does = this.block();
    const body: Step[] = when ? [{ is: 'do', of: when }, ...named, ...does] : does;
    return blockOf({ is: 'loop', names: [], body, line });
  }
  /* what begins with a name: a thing, a macro, a call or an object that is written out */
  protected override pathed(from: number, bare: boolean): Expr {
    if (this.peek() === 'self' && this.peek(1) !== '::') {
      this.at += 1;
      return { is: 'self' };
    }
    const path = this.path();
    const last = nth(path, path.length - 1);
    if (this.peek() === '!' && this.closes.has(this.at + 1)) {
      this.at += 1;
      return this.macro(last, from);
    }
    if (this.peek() === '(') {
      const said = path.slice(-2).join('::');
      if (SAME.has(said) || SAME.has(last)) {
        const args = this.between(() => this.each(() => this.expr()));
        return args[0] ?? NOTHING;
      }
      if (LATER.has(said)) {
        const [of = UNKNOWN] = this.between(() => this.each(() => this.expr()));
        return { is: 'call', of, args: [], ...this.said(from) };
      }
      if (last === 'Err') {
        const [of] = this.between(() => this.each(() => this.expr()));
        return blockOf({ is: 'fail', ...(of ? { of } : {}) });
      }
    }
    if (last === 'None') {
      return NONE;
    }
    const isType = /^\p{Lu}/u.test(last) && /\p{Ll}|^\p{Lu}$/u.test(last);
    if (this.peek() === '{' && !bare && isType) {
      const entries = this.between(() =>
        this.each(() => {
          this.attributes();
          if (this.take('..')) {
            return { value: this.expr(), spread: true };
          }
          const at = this.at;
          const name = nth(this.tokens, this.at).text;
          this.at += 1;
          return { name, value: this.take(':') ? this.expr() : this.pathOf([name], at) };
        }),
      );
      return { is: 'object', type: path.join('::'), entries, ...this.said(from) };
    }
    /* a struct that holds nothing is written by its name alone */
    const isWhole = isType && this.peek() !== '(' && !/^\p{Lu}/u.test(path.at(-2) ?? '');
    return isWhole ? { is: 'object', type: path.join('::'), entries: [], ...this.said(from) } : this.pathOf(path, from);
  }
  private macro(name: string, from: number): Expr {
    const close = this.closing();
    const { end, named } = this;
    let parts: Expr[] = [];
    try {
      parts = this.between(() =>
        name === 'vec'
          ? this.listed()
          : this.each(() => {
              if (this.kind === 'word' && this.peek(1) === '=') {
                this.at += 2;
              }
              return this.expr();
            }),
      );
    } catch (error) {
      if (!(error instanceof Unread)) {
        throw error;
      }
      this.at = close + 1;
      this.end = end;
      this.named = named;
    }
    if (ENDS.has(name)) {
      return blockOf(...parts.map((of): Step => ({ is: 'do', of })), { is: 'fail' });
    }
    return name === 'vec'
      ? { is: 'list', items: parts, ...this.said(from) }
      : { is: 'other', parts: [UNKNOWN, ...parts], ...this.said(from) };
  }
}
