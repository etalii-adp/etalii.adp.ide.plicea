/* Follows a program through its registrations: which service is made of which, and what is asked for. */
import {
  type Handed,
  type Marked,
  ONCE,
  type Picked,
  type Place,
  type Registered,
  type Scope,
  type TypeAt,
  type Unread,
  type Value,
  codeOf,
  isPlain,
  isSteady,
  objectsIn,
  serviceIn,
  someOf,
  unread,
  withMarks,
} from '../follow';
import type { Expr, Module, ProgramSeen, Start } from '../program';
import type { Given, Take } from '../analysis';
import { RunValues } from './run/run-values';
import type { Spelling } from './run/run-shared';

export interface Frameworks {
  /* what a call of a package does, by the path of what is called; nothing where it is not known here */
  readonly called?: (run: Run, path: string, args: readonly Handed[], place: Place, of?: Value) => Value | undefined;
  /* what the marks of a parameter or a field say of how it is taken; nothing where they say nothing of that */
  readonly marked?: (run: Run, marks: readonly Expr[], scope: Scope) => Marked | undefined;
  /* what the program says of a type by itself, as with a decorator, once it was followed */
  readonly ended?: (run: Run) => void;
}

export interface Words extends Spelling {
  readonly frameworks?: Frameworks;
}

/** One way through a program: from where it begins, with its choices as they were picked. */
export class Run extends RunValues {
  private readonly frameworks: Frameworks | undefined;

  constructor(program: ProgramSeen, words: Words, picked: Picked) {
    super(program, words, picked);
    this.frameworks = words.frameworks;
  }
  begin(start: Start): this {
    const module = this.modules.get(start.module);
    if (!module) {
      return this;
    }
    this.ending(() => {
      const scope = this.scopeOf(module);
      if (start.call !== undefined) {
        this.call(this.named(start.call, scope), [], { file: module.file, line: 0, code: start.call });
      }
    });
    this.frameworks?.ended?.(this);
    return this;
  }
  /** What a type takes by its constructor, and by the properties that are marked for it. */
  takesOf(at: TypeAt): Take[] {
    const maker = this.makerOf(at);
    const { module } = maker?.at ?? at;
    const taken = (maker?.fn.params ?? []).flatMap(param => {
      const parts = this.partsTaken(param, module);
      const marked = this.markedOf(param.marks, module);
      return (parts.length ? parts : [param]).map(one => withMarks(this.takeOf(one, module, 'constructor'), marked));
    });
    const fields = this.lineOf(at).flatMap(({ type, module: own }) =>
      type.fields.flatMap(field => {
        const marked = this.markedOf(field.marks, own);
        return marked ? [withMarks(this.takeOf(field, own, 'property'), marked)] : [];
      }),
    );
    return [...taken, ...fields];
  }
  private markedOf(marks: readonly Expr[] | undefined, module: Module): Marked | undefined {
    return marks?.length ? this.frameworks?.marked?.(this, marks, this.scopeOf(module)) : undefined;
  }
  /** What a value answers as what a container has: of which type it is, and what it was given for it. */
  answerOf(value: Value): Pick<Registered, 'type' | 'gives'> {
    const [one, ...more] = objectsIn(value);
    if (!one || more.length) {
      return {};
    }
    one.contained = true;
    const gives = [...one.gives].flatMap(([name, { value: given }]): Array<[string, Given]> => {
      const service = serviceIn(given);
      const [object] = objectsIn(given);
      return service !== undefined ? [[name, { service }]] : object ? [[name, { type: object.at.id }]] : [];
    });
    return { type: one.at, ...(gives.length ? { gives: Object.fromEntries(gives) } : {}) };
  }
  protected override outside(of: Unread, args: readonly Handed[], place: Place): Value {
    if (of.path !== undefined) {
      const known = this.frameworks?.called?.(this, of.path, args, place, of);
      if (known) {
        return known;
      }
    }
    const once = ONCE.has(of.code.slice(of.code.lastIndexOf('.') + 1));
    const holds = args.map(one => (one.value.is === 'function' ? this.laterOf(one.value, [], once) : one.value));
    const said = holds.map(one => (isPlain(one) ? codeOf(one) : '…'));
    const steady = of.steady && holds.every(isSteady);
    const path = of.path === undefined ? undefined : `${of.path}()`;
    const kept = [...(of.holds ?? []), ...holds].filter(one => objectsIn(one).length > 0);
    return unread(`${of.code}(${said.join(', ')})`, steady, kept, path);
  }
  /* ---- choices ---- */

  protected override choose({ on, arms }: Extract<Expr, { is: 'choose' }>, scope: Scope): Value {
    const value = on && this.valueOf(on, scope);
    const given: Value[] = [];
    for (const arm of arms) {
      const so =
        arm.when !== undefined
          ? this.whether(arm.when, scope)
          : arm.values && value
            ? this.anyOf(arm.values.map(one => () => this.same(value, this.valueOf(one, scope), on, scope)))
            : true;
      if (so === false) {
        continue;
      }
      if (so) {
        given.push(this.valueOf(arm.gives, scope));
        return someOf(given);
      }
      this.maybe += 1;
      try {
        given.push(this.valueOf(arm.gives, scope));
      } finally {
        this.maybe -= 1;
      }
    }
    return someOf(given);
  }
  /* whether something is so, or nothing where the source does not say it */
  protected override whether(expr: Expr, scope: Scope): boolean | undefined {
    switch (expr.is) {
      case 'not': {
        const so = this.whether(expr.of, scope);
        return so === undefined ? undefined : !so;
      }
      case 'and': {
        const left = this.whether(expr.left, scope);
        const right = left === false ? false : this.whether(expr.right, scope);
        return left === false || right === false ? false : left && right ? true : undefined;
      }
      case 'or':
        return this.anyOf([() => this.whether(expr.left, scope), () => this.whether(expr.right, scope)]);
      case 'same':
        return this.same(this.valueOf(expr.left, scope), this.valueOf(expr.right, scope), expr.left, scope);
      case 'among': {
        const left = this.valueOf(expr.left, scope);
        const right = this.valueOf(expr.right, scope);
        if (right.is === 'list') {
          return this.anyOf(right.items.map(one => () => this.same(left, one, expr.left, scope)));
        }
        return right.is === 'unread' && right.steady && isPlain(left)
          ? this.flag(unread(`${codeOf(left)} in ${right.code}`, true), expr, scope)
          : undefined;
      }
      default: {
        const value = this.valueOf(expr, scope);
        switch (value.is) {
          case 'known':
            return !['null', 'false', '0'].includes(value.text);
          case 'text':
            return value.text !== '';
          case 'list':
            return value.items.length > 0;
          case 'some':
            return undefined;
          case 'unread':
            return value.steady ? this.flag(value, expr, scope) : undefined;
          default:
            return true;
        }
      }
    }
  }
}
