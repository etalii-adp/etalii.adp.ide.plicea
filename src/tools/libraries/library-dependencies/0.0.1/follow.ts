/* Follows a program (program.ts) from where it begins, as far as its source says what happens, and keeps which objects it
   makes and what each of them is given. Nothing is run: what the source does not say is unread, and a choice between
   values the source names is followed as it was picked (choices.ts asks for every one of them). A choice on anything else
   is followed both ways, and what comes of it is one of several. */
import type { Given, Life, Root, Take, WayIn } from './analysis';
import type { Arg, Expr, Fn, Module, Param, Part, ProgramSeen, Start, Step, TypeSaid, TypeSeen } from './program';

/* ---- what something is ------------------------------------------------------------------------------------------ */

/* a type with the module it is in */
export interface TypeAt {
  readonly id: string;
  readonly type: TypeSeen;
  readonly module: Module;
}
export type Value =
  | { readonly is: 'made'; readonly one: Made }
  | { readonly is: 'text' | 'known' | 'case'; readonly text: string }
  | { readonly is: 'list'; readonly items: readonly Value[] }
  | { readonly is: 'object'; readonly entries: ReadonlyMap<string, Value> }
  | { readonly is: 'type'; readonly at: TypeAt }
  | { readonly is: 'function'; readonly fn: Fn; readonly scope: Scope; readonly self?: Value }
  | { readonly is: 'module'; readonly module: Module }
  /* one of these, and the source does not say which */
  | { readonly is: 'some'; readonly of: readonly Value[] }
  | Unread;
export interface Unread {
  readonly is: 'unread';
  /* what it is, as a program would write it: the same for the same thing */
  readonly code: string;
  /* what it is of a package, as tsyringe.container.resolve */
  readonly path?: string;
  /* it is the same for as long as the program runs, as its settings are */
  readonly steady: boolean;
  /* what was handed to it */
  readonly holds?: readonly Value[];
}
const NULL: Value = { is: 'known', text: 'null' };
export const unread = (code: string, steady: boolean, holds: readonly Value[] = [], path?: string): Unread => ({
  is: 'unread',
  code,
  steady,
  ...(holds.length ? { holds } : {}),
  ...(path === undefined ? {} : { path }),
});

export interface Place {
  readonly file: string;
  readonly line: number;
  readonly code: string;
}
/** The objects something is a dependency on: a text or a number that is asked of an object, as its address, is none. */
export const takenIn = (take: Take, value: Value): Made[] =>
  take.value && value.is === 'unread' ? [] : objectsIn(value);
/** An object the program makes. */
export class Made {
  /* what it was given, under the name of the parameter, the property or the field */
  readonly gives = new Map<string, { readonly value: Value; readonly take: Take }>();
  readonly fields = new Map<string, Value>();
  /* the types it was handed on as */
  readonly as = new Set<string>();
  /* it was handed to another object */
  handed = false;
  /* a container has it, which hands it on */
  contained = false;
  constructor(
    readonly at: TypeAt,
    readonly place: Place,
    /* it is made in a loop, or by a function that is called again and again */
    readonly often: boolean,
    /* the object that makes it, where one does */
    public owner: Made | undefined,
  ) {}
}
/** The objects in a value, those in a list and in what holds them too. */
export function objectsIn(value: Value | undefined): Made[] {
  switch (value?.is) {
    case 'made':
      return [value.one];
    case 'list':
      return value.items.flatMap(objectsIn);
    case 'object':
      return [...value.entries.values()].flatMap(objectsIn);
    case 'some':
      return value.of.flatMap(objectsIn);
    case 'unread':
      return (value.holds ?? []).flatMap(objectsIn);
    default:
      return [];
  }
}

export interface Scope {
  readonly module: Module;
  readonly names: Map<string, Value>;
  readonly up?: Scope;
  readonly self?: Value;
  /* the type a function is of, and the function with what it was handed */
  readonly type?: TypeAt;
  readonly fn?: Fn;
  readonly handed?: ReadonlyMap<string, Value>;
}

/* ---- the choices ------------------------------------------------------------------------------------------------ */

/* what was picked, by the code of what is chosen on */
export type Picked = Readonly<Record<string, string>>;
export const OTHER = 'Other';
export const YES = 'Yes';
export const NO = 'No';
/* something a run met that a choice is made on */
export interface Met {
  readonly code: string;
  readonly said: string;
  readonly label: string;
  readonly file: string;
  readonly line: number;
  readonly values: Map<string, string>;
}

/* ---- what a framework says of itself ------------------------------------------------------------------------------ */

/* what is registered to answer for something, in the words of the diagram */
export interface Registered {
  readonly service: string;
  key?: string;
  readonly type?: TypeAt;
  life: Life;
  readonly how: string;
  readonly same?: string;
  readonly gives?: Readonly<Record<string, Given>>;
  readonly place: Place;
}
/* how something is taken that is marked, as by @Inject(STORE): of what, under which key */
export interface Marked {
  readonly type?: string;
  readonly key?: string;
  readonly optional?: boolean;
  readonly given?: boolean;
}
export interface Frameworks {
  /* what a call of a package does, by the path of what is called; nothing where it is not known here */
  readonly called?: (run: Run, path: string, args: readonly Handed[], place: Place, of?: Value) => Value | undefined;
  /* what the marks of a parameter or a field say of how it is taken; nothing where they say nothing of that */
  readonly marked?: (run: Run, marks: readonly Expr[], scope: Scope) => Marked | undefined;
  /* what the program says of a type by itself, as with a decorator, once it was followed */
  readonly ended?: (run: Run) => void;
}
export interface Handed {
  readonly name?: string;
  readonly value: Value;
}
export interface Words {
  /* between the names of modules, types and what is in them */
  readonly between: string;
  /* a field of a type is made with those before it by their bare names, as in a class of Python */
  readonly fieldsByName?: boolean;
  readonly frameworks?: Frameworks;
}

/* ---- the run ------------------------------------------------------------------------------------------------------ */

/* how a step ends more than itself */
class Ends extends Error {
  constructor(readonly how: 'return' | 'leave' | 'fail') {
    super(how);
  }
}
/* how many steps are followed at most, and how deep */
const STEPS = 60_000;
const DEEP = 60;
/* what a method answers is the object it is called on, or is told apart by the same values */
const SAME = new Set(
  'toLowerCase toUpperCase trim lower upper strip casefold to_lowercase to_uppercase to_string to_owned as_str as_deref as_ref as_mut ok clone into unwrap expect unwrap_or unwrap_or_default unwrap_or_else get_secret_value __enter__'.split(
    ' ',
  ),
);
/* what it is handed is called once, right then or a little later */
const ONCE = new Set(['then', 'catch', 'finally', 'unwrap_or_else', 'map_err', 'run', 'block_on']);

export const wordsOf = (name: string): string => {
  const words = name
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : name;
};
export const uncapped = (name: string): string => name[0].toLowerCase() + name.slice(1);

/** One way through a program: from where it begins, with its choices as they were picked. */
export class Run {
  readonly objects: Made[] = [];
  readonly registered: Registered[] = [];
  /* what the program itself asks a container for */
  readonly asked: Take[] = [];
  /* what a framework begins with, as a controller */
  readonly roots: Root[] = [];
  readonly met = new Map<string, Met>();
  /* it ended with an error of its own */
  failed = false;
  private readonly modules: ReadonlyMap<string, Module>;
  private readonly scopes = new Map<string, Scope>();
  private readonly types = new Map<TypeSeen, TypeAt>();
  private readonly shared = new Map<string, Map<string, Value>>();
  private readonly calls: Fn[] = [];
  private answers: Value[] = [];
  private often = 0;
  private maybe = 0;
  private steps = 0;

  constructor(
    private readonly program: ProgramSeen,
    readonly words: Words,
    private readonly picked: Picked,
  ) {
    this.modules = new Map(program.modules.map(one => [one.id, one]));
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
    this.words.frameworks?.ended?.(this);
    return this;
  }
  /* what is followed until it ends the program */
  private ending(follow: () => void): void {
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
  private inModule(name: string, module: Module, seen: ReadonlySet<Module> = new Set()): Value | undefined {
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
  private named(name: string, scope: Scope): Value {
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
    const [first, ...rest] = name.split(/\.|::/);
    let found = this.inModule(first, module);
    for (const one of rest) {
      found = found?.is === 'module' ? this.inModule(one, found.module) : undefined;
    }
    return found?.is === 'type' ? found.at : undefined;
  }
  private basesOf(at: TypeAt): TypeAt[] {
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
  /* an object or a list of what is taken, as one thing each, where its type says what they are: { store, clock }: Deps */
  private partsTaken(param: Param, module: Module): Param[] {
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
    return marks?.length ? this.words.frameworks?.marked?.(this, marks, this.scopeOf(module)) : undefined;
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
  /* keeps what an object is given, and that what it is given is handed on */
  private give(to: Made, take: Take, value: Value): void {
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
  private giveAll(to: Made, fn: Fn, module: Module, handed: ReadonlyMap<string, Value>): void {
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
  private construct(maker: { fn: Fn; at: TypeAt }, handed: ReadonlyMap<string, Value>, self: Value): void {
    const { one } = self as { one: Made };
    for (const param of maker.fn.params) {
      if (param.kept) {
        one.fields.set(param.name, handed.get(param.name) ?? NULL);
      }
    }
    this.invoke(maker.fn, handed, { module: maker.at.module, names: new Map(), self, type: maker.at });
  }
  /* what the fields of a type are where it is asked for them itself, and not an object of it */
  private fieldsShared(at: TypeAt): ReadonlyMap<string, Value> {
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
  private handedTo(fn: Fn, args: readonly Handed[], scope: Scope): Map<string, Value> {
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
        handed.set(param.name, inOrder[at].value);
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
  private outside(of: Unread, args: readonly Handed[], place: Place): Value {
    if (of.path !== undefined) {
      const known = this.words.frameworks?.called?.(this, of.path, args, place, of);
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

  /* ---- steps ---- */

  /* what the last step of them gives */
  private follow(steps: readonly Step[], scope: Scope): Value | undefined {
    let given: Value | undefined;
    for (const one of steps) {
      if (++this.steps > STEPS) {
        throw new Ends('fail');
      }
      given = this.step(one, scope) ?? given;
    }
    return given;
  }
  private ends(how: Ends['how']): void {
    if (!this.maybe) {
      throw new Ends(how);
    }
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
  /* a name, which is one of two things where it may have been given another */
  private keep(names: Map<string, Value>, name: string, value: Value): void {
    const was = names.get(name);
    names.set(name, this.maybe && was ? someOf([was, value]) : value);
  }
  private take(parts: readonly Part[], value: Value, scope: Scope): void {
    for (const { name, key } of parts) {
      scope.names.set(name, this.partOf(value, key));
    }
  }
  private partOf(value: Value, key: string | number, steady = true): Value {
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
  private set(target: Expr, value: Value, scope: Scope, line?: number): void {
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

  /* ---- expressions ---- */

  private placeOf(expr: Expr, scope: Scope): Place {
    return { file: scope.module.file, line: expr.line ?? 0, code: expr.code ?? '' };
  }
  /** What an expression is. */
  valueOf(expr: Expr, scope: Scope): Value {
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
      const handed = asks && isPlain(key.value) && isPlain(first.value) ? [key] : args;
      /* whether one of what was given to the program is this: args.includes('--live') */
      if (['includes', 'contains', 'has'].includes(name) && of.is === 'unread' && args.length === 1) {
        return unread(`${codeOf(key.value)} in ${codeOf(of)}`, of.steady && isPlain(key.value));
      }
      return this.call(this.memberOf(of, name), handed, place, by);
    }
    const of = this.valueOf(expr.of, scope);
    const [key, first] = args;
    const asks = of.is === 'unread' && of.code.endsWith('getenv') && args.length === 2 && isPlain(first.value);
    return this.call(of, asks ? [key] : args, place, by);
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
  private memberOf(of: Value, name: string): Value {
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

  /* ---- choices ---- */

  private choose({ on, arms }: Extract<Expr, { is: 'choose' }>, scope: Scope): Value {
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
  private anyOf(tests: ReadonlyArray<() => boolean | undefined>): boolean | undefined {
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
  /* whether something is so, or nothing where the source does not say it */
  private whether(expr: Expr, scope: Scope): boolean | undefined {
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
  private same(left: Value, right: Value, on: Expr | string, scope?: Scope): boolean | undefined {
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
  private flag(value: Unread, on: Expr, scope: Scope): boolean {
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

/* ---- what a container answers -------------------------------------------------------------------------------------- */

const CONTAINED = 'a container has ';
/** What a container answers for a service, before it is known what that is. */
export const contained = (service: string): Value => unread(service, false, [], CONTAINED + service);
const typeSaid = (value: string): string => (/^(?:true|false)$/i.test(value) ? 'boolean' : 'number');
/* text, a number or yes or no, as an expression says it by itself */
const plainOf = (one: Expr | undefined): string | undefined =>
  one?.is === 'text'
    ? 'string'
    : one?.is === 'known' && !/^(?:null|None)$/.test(one.value)
      ? typeSaid(one.value)
      : undefined;
const serviceIn = (value: Value): string | undefined =>
  value.is === 'unread' && value.path?.startsWith(CONTAINED) ? value.path.slice(CONTAINED.length) : undefined;
function withMarks(take: Take, marked: Marked | undefined): Take {
  if (!marked) {
    return take;
  }
  const { value, given, ...rest } = take;
  const { type, key, optional } = marked;
  return {
    ...rest,
    ...(type === undefined ? (value ? { value } : given ? { given } : {}) : { type }),
    ...(key === undefined ? {} : { key }),
    ...(optional ? { optional } : {}),
    ...(marked.given ? { given: true } : {}),
  };
}

/* ---- small things -------------------------------------------------------------------------------------------------- */

type Plain = Extract<Value, { is: 'text' | 'known' | 'case' }>;
export const isPlain = (value: Value): value is Plain =>
  value.is === 'text' || value.is === 'known' || value.is === 'case';
/* whether something is the same for as long as the program runs */
const isSteady = (value: Value): boolean =>
  value.is === 'unread'
    ? value.steady
    : value.is === 'list'
      ? value.items.every(isSteady)
      : value.is === 'object'
        ? [...value.entries.values()].every(isSteady)
        : value.is !== 'some';
/** What the source says a plain value is, for what is chosen on. */
export function codeOf(value: Value): string {
  switch (value.is) {
    case 'text':
      return `"${value.text}"`;
    case 'known':
    case 'case':
      return value.text;
    case 'unread':
      return value.code;
    default:
      return '…';
  }
}
/** One of several values, each once; the value itself where it is only one. */
export function someOf(values: readonly Value[]): Value {
  const all = values.flatMap(one => (one.is === 'some' ? one.of : [one]));
  const told = all.filter((one, at) => all.findIndex(each => isSame(each, one)) === at);
  return told.length === 1 ? told[0] : told.length ? { is: 'some', of: told } : NULL;
}
const isSame = (a: Value, b: Value): boolean =>
  a === b ||
  (a.is === 'made' && b.is === 'made' && a.one === b.one) ||
  (isPlain(a) && isPlain(b) && a.is === b.is && a.text === b.text);
function selfOf(scope: Scope | undefined): Value | undefined {
  for (let at = scope; at; at = at.up) {
    if (at.self) {
      return at.self;
    }
  }
  return undefined;
}
function scopedType(scope: Scope | undefined): TypeAt | undefined {
  for (let at = scope; at; at = at.up) {
    if (at.type) {
      return at.type;
    }
  }
  return undefined;
}
/* the function of a type that an object of that type is made in, as new() of a struct of Rust */
function makerIn(scope: Scope, of: TypeAt): { fn: Fn; handed: ReadonlyMap<string, Value> } | undefined {
  for (let at: Scope | undefined = scope; at; at = at.up) {
    if (at.fn && at.handed) {
      return at.fn.shared && at.type?.id === of.id ? { fn: at.fn, handed: at.handed } : undefined;
    }
  }
  return undefined;
}
/* what is chosen on, in a word: Store of process.env.STORE, Live of "--live" in sys.argv, Command of options.command */
function labelOf(code: string): string {
  const texts = [...code.matchAll(/"([^"]+)"/g)];
  const said = texts.at(-1)?.[1];
  const last = code
    .replace(/\?$/, '')
    .replace(/\(…?\)$/, '')
    .split(/[^\p{L}\p{N}_$]/u)
    .at(-1);
  return wordsOf((/[)\]]\??$/.test(code) || code.includes('" in ') ? (said ?? last) : last) || code);
}
export type { TypeSaid };
