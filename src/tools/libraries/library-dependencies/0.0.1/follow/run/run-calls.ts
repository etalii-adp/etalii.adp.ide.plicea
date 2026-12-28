/* Makes objects and follows the calls of a run. */
import type { Expr, Fn, Module, Param, Part, Step } from '../../program';
import {
  DEEP,
  Ends,
  type Handed,
  Made,
  NULL,
  type Place,
  STEPS,
  type Scope,
  type TypeAt,
  type Unread,
  type Value,
  codeOf,
  isSteady,
  objectsIn,
  someOf,
  unread,
} from '../../follow';
import { nth } from '../../../../../../core/platform/present';
import { RunNames } from './run-names';

/** Makes objects and follows the calls of a run. */
export abstract class RunCalls extends RunNames {
  abstract override valueOf(expr: Expr, scope: Scope): Value;
  protected abstract outside(of: Unread, args: readonly Handed[], place: Place): Value;
  protected abstract set(target: Expr, value: Value, scope: Scope, line?: number): void;
  protected abstract memberOf(of: Value, name: string): Value;
  /* an object or a list of what is taken, as one thing each, where its type says what they are: { store, clock }: Deps */
  protected partsTaken(param: Param, module: Module): Param[] {
    const of = this.typeNamed(param.type?.name, module);
    const fields = of && !param.type?.many && ['interface', 'data'].includes(of.type.form) ? of.type.fields : [];
    const serves = fields.some(one => {
      const type = this.typeNamed(one.type?.name, of?.module ?? module);
      return type && !type.type.data && type.type.functions.length > 0;
    });
    return of?.type.data && serves
      ? fields.map(({ name, type, line }) => ({
          name,
          ...(type ? { type } : {}),
          ...(line === undefined ? {} : { line }),
        }))
      : [];
  }
  protected giveAll(to: Made, fn: Fn, module: Module, handed: ReadonlyMap<string, Value>): void {
    for (const param of fn.params) {
      const value = handed.get(param.name) ?? unread(param.name, false);
      const parts = this.partsTaken(param, module);
      if (parts.length) {
        for (const part of parts) {
          this.give(to, this.takeOf(part, module, 'constructor'), this.partOf(value, part.name, false));
        }
      } else {
        this.give(to, this.takeOf(param, module, 'constructor'), value);
      }
    }
  }
  /* ---- what is made and called ---- */

  /** Makes an object of a type, as the program does. */
  make(at: TypeAt, args: readonly Handed[], place: Place, by?: Value): Value {
    const made = new Made(at, place, this.often > 0, by?.is === 'made' ? by.one : undefined);
    this.objects.push(made);
    const self: Value = { is: 'made', one: made };
    const maker = this.makerOf(at);
    this.fieldsOf(at, made, self);
    if (maker) {
      const handed = this.handedTo(maker.fn, args, { module: maker.at.module, names: new Map() });
      this.giveAll(made, maker.fn, maker.at.module, handed);
      this.construct(maker, handed, self);
    }
    return self;
  }
  protected construct(maker: { fn: Fn; at: TypeAt }, handed: ReadonlyMap<string, Value>, self: Value): void {
    const { one } = self as { one: Made };
    for (const param of maker.fn.params) {
      if (param.kept) {
        one.fields.set(param.name, handed.get(param.name) ?? NULL);
      }
    }
    this.invoke(maker.fn, handed, { module: maker.at.module, names: new Map(), self, type: maker.at });
  }
  /* what the fields of a type are where it is asked for them itself, and not an object of it */
  protected fieldsShared(at: TypeAt): ReadonlyMap<string, Value> {
    const held = this.shared.get(at.id);
    if (held) {
      return held;
    }
    const names = new Map<string, Value>();
    this.shared.set(at.id, names);
    for (const { type, module } of this.lineOf(at).reverse()) {
      for (const { name, first } of type.fields) {
        if (first) {
          names.set(name, this.valueOf(first, { module, names }));
        }
      }
    }
    return names;
  }
  private fieldsOf(at: TypeAt, made: Made, self: Value): void {
    for (const one of this.lineOf(at).reverse()) {
      const names = this.words.fieldsByName ? made.fields : new Map<string, Value>();
      const scope: Scope = { module: one.module, names, self, type: one };
      for (const field of one.type.fields) {
        if (field.first && !field.shared) {
          made.fields.set(field.name, this.valueOf(field.first, scope));
        }
      }
    }
  }
  /* what each parameter is, of what a call hands on */
  protected handedTo(fn: Fn, args: readonly Handed[], scope: Scope): Map<string, Value> {
    const handed = new Map<string, Value>();
    const inOrder = args.filter(one => one.name === undefined);
    let at = 0;
    for (const param of fn.params) {
      const named = args.find(one => one.name === param.name);
      if (named) {
        handed.set(param.name, named.value);
      } else if (param.rest) {
        handed.set(param.name, { is: 'list', items: inOrder.slice(at).map(one => one.value) });
        at = inOrder.length;
      } else if (at < inOrder.length) {
        handed.set(param.name, nth(inOrder, at).value);
        at += 1;
      } else {
        handed.set(param.name, param.first ? this.valueOf(param.first, scope) : NULL);
      }
    }
    return handed;
  }
  /* does what a function does, and answers what it answers */
  private invoke(fn: Fn, handed: ReadonlyMap<string, Value>, scope: Scope): Value {
    if (this.calls.length > DEEP || this.calls.filter(one => one === fn).length > 1) {
      return unread(`${fn.name}(…)`, false);
    }
    const within: Scope = { ...scope, names: new Map(handed), fn, handed };
    for (const param of fn.params) {
      this.take(param.parts ?? [], handed.get(param.name) ?? NULL, within);
    }
    const { answers, maybe } = this;
    this.answers = [];
    this.maybe = 0;
    this.calls.push(fn);
    try {
      const last = this.follow(fn.body, within);
      if (last) {
        this.answers.push(last);
      }
    } catch (error) {
      if (!(error instanceof Ends) || (error.how === 'fail' && !maybe)) {
        throw error;
      }
    } finally {
      this.calls.pop();
      this.maybe = maybe;
    }
    const answered = this.answers;
    this.answers = answers;
    return someOf(answered);
  }
  /* what a function is handed while the program runs on, as one that answers requests, does it again and again */
  laterOf(value: Value, args: readonly Handed[], once: boolean): Value {
    if (value.is !== 'function') {
      return value;
    }
    this.often += once ? 0 : 1;
    try {
      const given = value.fn.params.map((one, at) => args[at] ?? { value: unread(one.name, false) });
      return this.call(value, given, { file: '', line: 0, code: '' });
    } catch (error) {
      if (!(error instanceof Ends)) {
        throw error;
      }
      if (once && error.how === 'fail') {
        throw error;
      }
      return unread('…', false);
    } finally {
      this.often -= once ? 0 : 1;
    }
  }
  /** Calls something, as the program does. */
  call(of: Value, args: readonly Handed[], place: Place, by?: Value): Value {
    switch (of.is) {
      case 'type':
        return this.make(of.at, args, place, by);
      case 'function': {
        const { fn, scope, self } = of;
        const handed = this.handedTo(fn, args, scope);
        return this.invoke(fn, handed, {
          module: scope.module,
          names: new Map(),
          up: scope,
          ...(self?.is === 'made' ? { self } : scope.self ? { self: scope.self } : {}),
          ...(scope.type ? { type: scope.type } : {}),
        });
      }
      case 'some':
        return someOf(of.of.map(one => this.call(one, args, place, by)));
      case 'unread':
        return this.outside(of, args, place);
      default:
        return unread('…', false, [of, ...args.map(one => one.value)]);
    }
  }
  /* ---- steps ---- */

  /* what the last step of them gives */
  protected override follow(steps: readonly Step[], scope: Scope): Value | undefined {
    let given: Value | undefined;
    for (const one of steps) {
      if (++this.steps > STEPS) {
        throw new Ends('fail');
      }
      given = this.step(one, scope) ?? given;
    }
    return given;
  }
  private step(one: Step, scope: Scope): Value | undefined {
    switch (one.is) {
      case 'let': {
        const value = one.to ? this.valueOf(one.to, scope) : NULL;
        const type = this.typeNamed(one.type?.name, scope.module);
        if (value.is === 'made' && type && type.id !== value.one.at.id && !type.type.data) {
          value.one.as.add(type.id);
        }
        this.keep(scope.names, one.name, value);
        return undefined;
      }
      case 'parts':
        this.take(one.names, this.valueOf(one.to, scope), scope);
        return undefined;
      case 'set':
        this.set(one.target, this.valueOf(one.to, scope), scope, one.line);
        return undefined;
      case 'do':
        this.valueOf(one.of, scope);
        return undefined;
      case 'give':
        return this.valueOf(one.of, scope);
      case 'return':
        this.answers.push(one.of ? this.valueOf(one.of, scope) : NULL);
        this.ends('return');
        return undefined;
      case 'fail':
        if (one.of) {
          this.valueOf(one.of, scope);
        }
        this.ends('fail');
        return undefined;
      case 'leave':
        this.ends('leave');
        return undefined;
      case 'loop':
        this.loop(one, scope);
        return undefined;
      case 'try':
        return this.try(one, scope);
    }
  }
  private loop({ names, over, body }: Extract<Step, { is: 'loop' }>, scope: Scope): void {
    const all = over && this.valueOf(over, scope);
    const each = all?.is === 'list' ? someOf(all.items) : unread(names.join(', '), false, all ? [all] : []);
    names.forEach(name => scope.names.set(name, names.length === 1 ? each : unread(name, false)));
    this.often += 1;
    try {
      this.follow(body, scope);
    } catch (error) {
      if (!(error instanceof Ends) || error.how !== 'leave') {
        throw error;
      }
    } finally {
      this.often -= 1;
    }
  }
  private try(one: Extract<Step, { is: 'try' }>, scope: Scope): Value | undefined {
    let given: Value | undefined;
    try {
      given = this.follow(one.body, scope);
    } catch (error) {
      if (!(error instanceof Ends) || error.how !== 'fail') {
        this.follow(one.after, scope);
        throw error;
      }
      given = this.follow(one.else, scope);
    }
    this.follow(one.after, scope);
    return given;
  }
  private take(parts: readonly Part[], value: Value, scope: Scope): void {
    for (const { name, key } of parts) {
      scope.names.set(name, this.partOf(value, key));
    }
  }
  protected partOf(value: Value, key: string | number, steady = true): Value {
    if (value.is === 'list') {
      const at = Number(key);
      return Number.isInteger(at) ? (value.items[at] ?? NULL) : unread('…', false, value.items);
    }
    if (value.is === 'object' || value.is === 'made') {
      return this.memberOf(value, String(key));
    }
    const code = typeof key === 'number' ? `${codeOf(value)}[${key}]` : `${codeOf(value)}.${key}`;
    return unread(code, steady && isSteady(value), objectsIn(value).length ? [value] : []);
  }
}
