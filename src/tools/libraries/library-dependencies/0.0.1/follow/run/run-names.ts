/* The types, functions and places a run knows, by name. */
import {
  Ends,
  type Made,
  type Met,
  NO,
  NULL,
  OTHER,
  type Picked,
  type Place,
  type Registered,
  type Scope,
  type TypeAt,
  type Unread,
  type Value,
  YES,
  codeOf,
  isPlain,
  labelOf,
  plainOf,
  someOf,
  takenIn,
  unread,
  wordsOf,
} from '../../follow';
import type { Root, Take, WayIn } from '../../analysis';
import type { Expr, Fn, Module, Param, ProgramSeen, Step, TypeSeen } from '../../program';
import type { Spelling } from './run-shared';
import { leading } from '../../../../../../core/platform/present';

/** The types, functions and places a run knows, by name. */
export abstract class RunNames {
  protected abstract follow(steps: readonly Step[], scope: Scope): Value | undefined;
  readonly objects: Made[] = [];
  readonly registered: Registered[] = [];
  /* what the program itself asks a container for */
  readonly asked: Take[] = [];
  /* what a framework begins with, as a controller */
  readonly roots: Root[] = [];
  readonly met = new Map<string, Met>();
  /* it ended with an error of its own */
  failed = false;
  protected readonly modules: ReadonlyMap<string, Module>;
  private readonly scopes = new Map<string, Scope>();
  private readonly types = new Map<TypeSeen, TypeAt>();
  protected readonly shared = new Map<string, Map<string, Value>>();
  protected readonly calls: Fn[] = [];
  protected answers: Value[] = [];
  protected often = 0;
  protected maybe = 0;
  protected steps = 0;
  private readonly program: ProgramSeen;
  readonly words: Spelling;
  private readonly picked: Picked;
  constructor(program: ProgramSeen, words: Spelling, picked: Picked) {
    this.program = program;
    this.words = words;
    this.picked = picked;

    this.modules = new Map(program.modules.map(one => [one.id, one]));
  }
  /* what is followed until it ends the program */
  protected ending(follow: () => void): void {
    try {
      follow();
    } catch (error) {
      if (!(error instanceof Ends)) {
        throw error;
      }
      this.failed = error.how === 'fail';
    }
  }
  /* ---- names ---- */

  typeAt(type: TypeSeen, module: Module): TypeAt {
    const held = this.types.get(type) ?? { id: module.id + this.words.between + type.name, type, module };
    this.types.set(type, held);
    return held;
  }
  /** Every type of the program. */
  allTypes(): TypeAt[] {
    return this.program.modules.flatMap(module => module.types.map(type => this.typeAt(type, module)));
  }
  /** Every module of the program. */
  allModules(): readonly Module[] {
    return this.program.modules;
  }
  /** Every function of the program that is of no type. */
  allFunctions(): Array<{ readonly fn: Fn; readonly module: Module }> {
    return this.program.modules.flatMap(module => module.functions.map(fn => ({ fn, module })));
  }
  /** What a module holds, once it did what it does when it is first used. */
  scopeOf(module: Module): Scope {
    const held = this.scopes.get(module.id);
    if (held) {
      return held;
    }
    const scope: Scope = { module, names: new Map() };
    this.scopes.set(module.id, scope);
    const { often, maybe, answers } = this;
    this.often = 0;
    this.maybe = 0;
    this.answers = [];
    try {
      this.follow(module.body, scope);
    } finally {
      this.often = often;
      this.maybe = maybe;
      this.answers = answers;
    }
    return scope;
  }
  protected inModule(name: string, module: Module, seen: ReadonlySet<Module> = new Set()): Value | undefined {
    if (seen.has(module)) {
      return undefined;
    }
    const type = module.types.find(one => one.name === name);
    if (type) {
      return { is: 'type', at: this.typeAt(type, module) };
    }
    const fn = module.functions.find(one => one.name === name);
    if (fn) {
      return { is: 'function', fn, scope: this.scopeOf(module) };
    }
    const kept = this.scopeOf(module).names.get(name);
    if (kept) {
      return kept;
    }
    const before = new Set([...seen, module]);
    const from = module.imports.find(one => one.name === name);
    if (from) {
      const other = from.module === undefined ? undefined : this.modules.get(from.module);
      if (!other) {
        const path = from.what === undefined ? from.from : `${from.from}.${from.what}`;
        return unread(name, true, [], path);
      }
      if (from.what === undefined) {
        return { is: 'module', module: other };
      }
      return this.inModule(from.what, other, before) ?? unread(name, true);
    }
    for (const id of module.all ?? []) {
      const other = this.modules.get(id);
      const found = other && this.inModule(name, other, before);
      if (found) {
        return found;
      }
    }
    return undefined;
  }
  protected named(name: string, scope: Scope): Value {
    for (let at: Scope | undefined = scope; at; at = at.up) {
      const held = at.names.get(name);
      if (held) {
        return held;
      }
      if (at.type && name === 'Self') {
        return { is: 'type', at: at.type };
      }
    }
    return this.inModule(name, scope.module) ?? unread(name, true, [], name);
  }
  /** The type a name says in a module; also one of a longer name, as alarms.Alarm. */
  typeNamed(name: string | undefined, module: Module): TypeAt | undefined {
    if (name === undefined) {
      return undefined;
    }
    const [first, ...rest] = leading(name.split(/\.|::/), 1);
    let found = this.inModule(first, module);
    for (const one of rest) {
      found = found?.is === 'module' ? this.inModule(one, found.module) : undefined;
    }
    return found?.is === 'type' ? found.at : undefined;
  }
  protected basesOf(at: TypeAt): TypeAt[] {
    return at.type.bases.flatMap(one => this.typeNamed(one, at.module) ?? []).filter(one => one.id !== at.id);
  }
  /** A type and all it is a kind of, itself first. */
  lineOf(at: TypeAt, seen: ReadonlySet<string> = new Set()): TypeAt[] {
    return seen.has(at.id) ? [] : [at, ...this.basesOf(at).flatMap(one => this.lineOf(one, new Set([...seen, at.id])))];
  }
  functionOf(at: TypeAt, name: string): { fn: Fn; at: TypeAt } | undefined {
    for (const one of this.lineOf(at)) {
      const fn = one.type.functions.find(each => each.name === name);
      if (fn) {
        return { fn, at: one };
      }
    }
    return undefined;
  }
  makerOf(at: TypeAt): { fn: Fn; at: TypeAt } | undefined {
    for (const one of this.lineOf(at)) {
      if (one.type.makes) {
        return { fn: one.type.makes, at: one };
      }
    }
    return undefined;
  }
  /* ---- what is taken ---- */

  /** One thing that is taken, as the diagram says it. */
  takeOf(
    { name, type, line, rest, first }: Pick<Param, 'name' | 'type' | 'line' | 'rest' | 'first'>,
    module: Module,
    by: WayIn,
  ): Take {
    const found = this.typeNamed(type?.name, module);
    /* without a type, what it is when nothing is given says what it is */
    const plain = type ? undefined : plainOf(first);
    const value = !!type?.value || !!found?.type.data || !!plain;
    return {
      name,
      type: found?.id ?? type?.text ?? plain ?? 'unknown',
      by,
      ...(type?.many || rest ? { many: true } : {}),
      ...(type?.optional ? { optional: true } : {}),
      ...(value ? { value } : {}),
      ...(found || value || !type ? {} : { given: true }),
      ...(line === undefined ? {} : { line }),
    };
  }
  /* keeps what an object is given, and that what it is given is handed on */
  protected give(to: Made, take: Take, value: Value): void {
    to.gives.set(take.name, { value, take });
    for (const one of takenIn(take, value)) {
      if (one !== to) {
        one.handed = true;
        if (!take.value && !take.given && take.type !== 'unknown') {
          one.as.add(take.type);
        }
      }
    }
  }
  protected ends(how: Ends['how']): void {
    if (!this.maybe) {
      throw new Ends(how);
    }
  }
  /* a name, which is one of two things where it may have been given another */
  protected keep(names: Map<string, Value>, name: string, value: Value): void {
    const was = names.get(name);
    names.set(name, this.maybe && was ? someOf([was, value]) : value);
  }
  /* ---- expressions ---- */

  protected placeOf(expr: Expr, scope: Scope): Place {
    return { file: scope.module.file, line: expr.line ?? 0, code: expr.code ?? '' };
  }
  /** What a table has under something that is chosen on: { memory: …, file: … }[store] */
  pickOf(entries: ReadonlyMap<string, Value>, at: Value): Value {
    if (at.is !== 'unread' || !at.steady) {
      return someOf([...entries.values()]);
    }
    for (const [key, value] of entries) {
      if (this.same(at, { is: 'text', text: key }, at.code)) {
        return value;
      }
    }
    return NULL;
  }
  protected anyOf(tests: ReadonlyArray<() => boolean | undefined>): boolean | undefined {
    let open = false;
    for (const test of tests) {
      const so = test();
      if (so) {
        return true;
      }
      open ||= so === undefined;
    }
    return open ? undefined : false;
  }
  protected same(left: Value, right: Value, on: Expr | string, scope?: Scope): boolean | undefined {
    if (left.is === 'unread' && !isPlain(right) && right.is !== 'unread') {
      return undefined;
    }
    if (isPlain(left) && right.is === 'unread') {
      return this.same(right, left, codeOf(right), scope);
    }
    if (isPlain(left) && isPlain(right)) {
      return left.text === right.text;
    }
    if (left.is === 'unread' && left.steady && isPlain(right)) {
      const id = right.text === 'null' && right.is === 'known' ? 'None' : right.text;
      const met = this.meet(left.code, on, scope);
      met.values.set(id, right.is === 'case' ? wordsOf(id) : id);
      return this.picked[left.code] === id;
    }
    return right.is === 'known' && right.text === 'null' && !['unread', 'some'].includes(left.is) ? false : undefined;
  }
  protected flag(value: Unread, on: Expr, scope: Scope): boolean {
    const code = `${value.code}?`;
    const met = this.meet(code, on, scope);
    met.values.set(YES, YES);
    met.values.delete(OTHER);
    met.values.set(NO, NO);
    return this.picked[code] === YES;
  }
  private meet(code: string, on: Expr | string, scope?: Scope): Met {
    const held = this.met.get(code);
    if (held) {
      return held;
    }
    const met: Met = {
      code,
      /* a name for it that the source gave says less than what it is */
      said:
        typeof on === 'string'
          ? on
          : ['name', 'or'].includes(on.is) && !code.includes('…')
            ? code.replace(/\?$/, '')
            : (on.code ?? code),
      label: labelOf(code),
      file: scope?.module.file ?? '',
      line: typeof on === 'string' ? 0 : (on.line ?? 0),
      values: new Map([[OTHER, OTHER]]),
    };
    this.met.set(code, met);
    return met;
  }
}
