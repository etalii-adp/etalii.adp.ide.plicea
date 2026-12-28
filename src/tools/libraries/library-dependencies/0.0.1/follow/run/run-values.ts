/* Works out the values of a run. */
import type { Arg, Expr } from '../../program';
import {
  type Handed,
  Made,
  NULL,
  SAME,
  type Scope,
  type Value,
  codeOf,
  isPlain,
  isSteady,
  makerIn,
  objectsIn,
  scopedType,
  selfOf,
  someOf,
  uncapped,
  unread,
} from '../../follow';
import { RunCalls } from './run-calls';

/** Works out the values of a run. */
export abstract class RunValues extends RunCalls {
  protected abstract choose(given: Extract<Expr, { is: 'choose' }>, scope: Scope): Value;
  protected abstract whether(expr: Expr, scope: Scope): boolean | undefined;
  protected override set(target: Expr, value: Value, scope: Scope, line?: number): void {
    if (target.is === 'name') {
      let at: Scope | undefined = scope;
      while (at && !at.names.has(target.name)) {
        at = at.up;
      }
      this.keep((at ?? scope).names, target.name, value);
      return;
    }
    if (target.is === 'item') {
      const of = this.valueOf(target.of, scope);
      const key = this.valueOf(target.at, scope);
      if (of.is === 'object' && (key.is === 'text' || key.is === 'case')) {
        this.keep(of.entries as Map<string, Value>, key.text, value);
      }
      return;
    }
    const of = target.is === 'member' ? this.valueOf(target.of, scope) : undefined;
    if (target.is !== 'member' || !of) {
      return;
    }
    if (of.is === 'object') {
      this.keep(of.entries as Map<string, Value>, target.name, value);
    }
    if (of.is === 'made') {
      const { one } = of;
      this.keep(one.fields, target.name, value);
      const itself = scope.self?.is === 'made' && scope.self.one === one;
      const makes = scope.fn !== undefined && scope.fn === this.makerOf(one.at)?.fn;
      /* what it is given from outside: where another sets it, or through a method that is called for it */
      if (!makes && objectsIn(value).some(each => each !== one && !(itself && each.owner === one))) {
        const field = this.lineOf(one.at)
          .flatMap(each => each.type.fields.map(field => ({ field, module: each.module })))
          .find(each => each.field.name === target.name);
        const take = this.takeOf(
          {
            ...(field?.field ?? {}),
            name: target.name,
            ...(line === undefined ? {} : { line: field?.field.line ?? line }),
          },
          field?.module ?? one.at.module,
          'property',
        );
        this.give(one, take, value);
      }
    }
  }
  /** What an expression is. */
  override valueOf(expr: Expr, scope: Scope): Value {
    switch (expr.is) {
      case 'text':
        return { is: 'text', text: expr.value };
      case 'known':
        return { is: 'known', text: expr.value };
      case 'name':
        return this.named(expr.name, scope);
      case 'self':
        return selfOf(scope) ?? unread('self', false);
      case 'member':
        return this.memberOf(this.valueOf(expr.of, scope), expr.name);
      case 'item':
        return this.itemOf(this.valueOf(expr.of, scope), this.valueOf(expr.at, scope));
      case 'call':
        return this.called(expr, scope);
      case 'list':
        return { is: 'list', items: expr.items.map(one => this.valueOf(one, scope)) };
      case 'object':
        return this.literal(expr, scope);
      case 'function':
        return { is: 'function', fn: expr.of, scope };
      case 'block':
        return this.follow(expr.body, { ...scope, names: new Map(), up: scope }) ?? NULL;
      case 'choose':
        return this.choose(expr, scope);
      case 'or': {
        const left = this.valueOf(expr.left, scope);
        /* a default in place of nothing: it is still the same thing that is chosen on */
        const fallen = left.is === 'known' && ['null', 'false'].includes(left.text);
        if (left.is === 'unread' && left.steady && isPlain(this.valueOf(expr.right, scope))) {
          return left;
        }
        if (fallen) {
          return this.valueOf(expr.right, scope);
        }
        return left.is === 'unread' ? someOf([left, this.valueOf(expr.right, scope)]) : left;
      }
      case 'same':
      case 'among':
      case 'not':
      case 'and': {
        const so = this.whether(expr, scope);
        return so === undefined ? unread(expr.code ?? '…', false) : { is: 'known', text: String(so) };
      }
      case 'other': {
        const parts = expr.parts.map(one => this.valueOf(one, scope));
        const held = parts.filter(one => objectsIn(one).length > 0);
        return unread(expr.code ?? '…', parts.every(isSteady), held);
      }
    }
  }
  private called(expr: Extract<Expr, { is: 'call' }>, scope: Scope): Value {
    const place = this.placeOf(expr, scope);
    const by = selfOf(scope);
    const args = expr.args.flatMap((one): Handed[] => this.argOf(one, scope));
    if (expr.of.is === 'name' && expr.of.name === 'super') {
      return this.callBase(args, scope);
    }
    if (expr.of.is === 'member') {
      const { name } = expr.of;
      const of = this.valueOf(expr.of.of, scope);
      const own = of.is === 'object' || (of.is === 'made' && this.functionOf(of.one.at, name));
      if (SAME.has(name) && !own && (of.is !== 'unread' || of.steady) && of.is !== 'module' && of.is !== 'type') {
        return of;
      }
      if (of.is === 'function' && ['bind', 'call', 'apply'].includes(name)) {
        return name === 'bind' ? of : this.call(of, args.slice(1), place, by);
      }
      if (of.is === 'list') {
        return this.ofList(of.items, name, args);
      }
      /* a default beside the key is no part of what is asked for: the same as without it */
      const [key, first] = args;
      const asks = ['get', 'getenv', 'getOrDefault'].includes(name) && of.is === 'unread' && args.length === 2;
      const handed = asks && key && first && isPlain(key.value) && isPlain(first.value) ? [key] : args;
      /* whether one of what was given to the program is this: args.includes('--live') */
      if (['includes', 'contains', 'has'].includes(name) && of.is === 'unread' && key && args.length === 1) {
        return unread(`${codeOf(key.value)} in ${codeOf(of)}`, of.steady && isPlain(key.value));
      }
      return this.call(this.memberOf(of, name), handed, place, by);
    }
    const of = this.valueOf(expr.of, scope);
    const [key, first] = args;
    const asks = of.is === 'unread' && of.code.endsWith('getenv') && args.length === 2 && first && isPlain(first.value);
    return this.call(of, asks && key ? [key] : args, place, by);
  }
  private argOf({ name, value, spread }: Arg, scope: Scope): Handed[] {
    const held = this.valueOf(value, scope);
    if (spread && held.is === 'list') {
      return held.items.map(one => ({ value: one }));
    }
    if (spread && held.is === 'object') {
      return [...held.entries].map(([key, one]) => ({ name: key, value: one }));
    }
    return [{ ...(name === undefined ? {} : { name }), value: held }];
  }
  /* the constructor of what a type is a kind of, called by its own */
  private callBase(args: readonly Handed[], scope: Scope): Value {
    const self = selfOf(scope);
    const base = scope.type && this.basesOf(scope.type).find(one => this.makerOf(one));
    const maker = base && this.makerOf(base);
    if (maker && self?.is === 'made') {
      this.construct(maker, this.handedTo(maker.fn, args, { module: maker.at.module, names: new Map() }), self);
    }
    return NULL;
  }
  private ofList(items: readonly Value[], name: string, args: readonly Handed[]): Value {
    const each = someOf(items);
    const got = args.map(one => this.laterOf(one.value, [{ value: each }], false));
    if (['push', 'append', 'add', 'insert', 'extend', 'unshift'].includes(name)) {
      (items as Value[]).push(...got.flatMap(one => (one.is === 'list' ? one.items : [one])));
      return NULL;
    }
    if (['map', 'flatMap'].includes(name)) {
      return { is: 'list', items: got };
    }
    return ['filter', 'slice', 'concat', 'iter', 'into_iter', 'collect', 'values', 'sort', 'reverse'].includes(name)
      ? { is: 'list', items: [...items, ...got.filter(one => objectsIn(one).length > 0)] }
      : unread(`[…].${name}(…)`, false, items);
  }
  protected override memberOf(of: Value, name: string): Value {
    switch (of.is) {
      case 'made': {
        const held = of.one.fields.get(name);
        if (held) {
          return held;
        }
        const found = this.functionOf(of.one.at, name);
        if (found) {
          const scope: Scope = { module: found.at.module, names: new Map(), self: of, type: found.at };
          const value: Value = { is: 'function', fn: found.fn, scope, self: of };
          return found.fn.read ? this.call(value, [], { file: '', line: 0, code: '' }) : value;
        }
        return unread(`${uncapped(of.one.at.type.name)}.${name}`, true, [of]);
      }
      case 'type': {
        const found = this.functionOf(of.at, name);
        if (found) {
          return {
            is: 'function',
            fn: found.fn,
            scope: { module: found.at.module, names: new Map(), type: of.at },
          };
        }
        const field = this.lineOf(of.at)
          .flatMap(one => one.type.fields.map(each => ({ each, module: one.module })))
          .find(one => one.each.name === name);
        if (of.at.type.form === 'enum') {
          return { is: 'case', text: name };
        }
        return field?.each.first
          ? this.words.fieldsByName
            ? (this.fieldsShared(of.at).get(name) ?? NULL)
            : this.valueOf(field.each.first, { module: field.module, names: new Map() })
          : unread(`${of.at.type.name}.${name}`, true);
      }
      case 'object':
        return of.entries.get(name) ?? NULL;
      case 'module':
        return this.inModule(name, of.module) ?? unread(`${of.module.id}.${name}`, true);
      case 'some':
        return someOf(of.of.map(one => this.memberOf(one, name)));
      case 'case':
        /* the value and the name of a case tell it apart as it does itself */
        return of;
      case 'unread':
        return unread(
          `${of.code}.${name}`,
          of.steady,
          of.holds,
          of.path === undefined ? undefined : `${of.path}.${name}`,
        );
      default:
        return unread(`….${name}`, isSteady(of), of.is === 'list' ? of.items : []);
    }
  }
  private itemOf(of: Value, at: Value): Value {
    if (at.is === 'text' || at.is === 'case') {
      return of.is === 'unread' ? unread(`${of.code}["${at.text}"]`, of.steady, of.holds) : this.memberOf(of, at.text);
    }
    if (of.is === 'object') {
      return this.pickOf(of.entries, at);
    }
    return at.is === 'known'
      ? this.partOf(of, Number(at.text))
      : unread(`${codeOf(of)}[${codeOf(at)}]`, isSteady(of) && isSteady(at), objectsIn(of).length ? [of] : []);
  }
  private literal(expr: Extract<Expr, { is: 'object' }>, scope: Scope): Value {
    const entries = new Map<string, Value>();
    for (const one of expr.entries) {
      const value = this.valueOf(one.value, scope);
      if (one.spread && value.is === 'object') {
        value.entries.forEach((each, key) => entries.set(key, each));
      } else if (one.name !== undefined) {
        entries.set(one.name, value);
      }
    }
    if (expr.type === undefined) {
      return { is: 'object', entries };
    }
    const of = expr.type === 'Self' ? scopedType(scope) : this.typeNamed(expr.type, scope.module);
    if (!of) {
      return unread(
        expr.type,
        false,
        [...entries.values()].filter(one => objectsIn(one).length > 0),
      );
    }
    const by = selfOf(scope);
    const made = new Made(of, this.placeOf(expr, scope), this.often > 0, by?.is === 'made' ? by.one : undefined);
    this.objects.push(made);
    entries.forEach((value, key) => made.fields.set(key, value));
    const maker = makerIn(scope, of);
    if (maker) {
      /* made by a function of its own: what that takes is what it takes, and the rest it makes itself */
      this.giveAll(made, maker.fn, of.module, maker.handed);
      const given = new Set([...maker.handed.values()].flatMap(objectsIn));
      for (const one of [...entries.values()].flatMap(objectsIn)) {
        if (!given.has(one) && one.owner === undefined && one !== made) {
          one.owner = made;
        }
      }
    } else {
      for (const field of of.type.fields) {
        this.give(made, this.takeOf(field, of.module, 'field'), entries.get(field.name) ?? unread(field.name, false));
      }
    }
    return { is: 'made', one: made };
  }
}
