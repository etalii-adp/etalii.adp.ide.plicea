/* Reads a Rust file into the form in which a program is followed (library-dependencies, program.ts): its types with their
   functions, what it imports and what its functions do. It reads what the grammar of Rust says of these
   (https://doc.rust-lang.org/reference), and nothing of a macro but what is handed to it. What only holds a thing, as
   Box, Arc, Mutex and Option do, is read as the thing itself. */
import type {
  Arm,
  Expr,
  Field,
  Fn,
  Param,
  Part,
  Step,
  TypeSaid,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { tokensOf, type Token } from './tokens';

/* a name of a module: the path it leads to, or every name of that path */
export interface Use {
  readonly name: string;
  readonly path: readonly string[];
  readonly all?: boolean;
}
export interface RustDeclaration {
  readonly name: string;
  readonly form: 'struct' | 'enum' | 'trait';
  readonly bases: readonly string[];
  readonly fields: readonly Field[];
  /* its fields have places and no names */
  readonly tuple?: boolean;
  readonly derives: readonly string[];
  readonly functions: readonly Fn[];
  readonly line: number;
}
/* functions of a type, and the trait it has by them */
export interface Impl {
  readonly of: string;
  readonly trait?: string;
  readonly functions: readonly Fn[];
}
export interface RustModule {
  readonly name: string;
  readonly uses: Use[];
  readonly types: RustDeclaration[];
  readonly impls: Impl[];
  readonly functions: Fn[];
  /* the names it gives to types: type Shared = Arc<dyn Store> */
  readonly aliases: Map<string, TypeSaid>;
  readonly body: Step[];
  /* the modules within it: those in files of their own, and those in this one */
  readonly declared: string[];
  readonly inline: RustModule[];
}
export interface RustFile {
  readonly module: RustModule;
  readonly notes: ReadonlyArray<{ readonly message: string; readonly line: number }>;
}

const moduleOf = (name: string): RustModule => ({
  name,
  uses: [],
  types: [],
  impls: [],
  functions: [],
  aliases: new Map(),
  body: [],
  declared: [],
  inline: [],
});

class Unread extends Error {}

/* ---- what is known of the standard library ------------------------------------------------------------------------ */

const words = (said: string): ReadonlySet<string> => new Set(said.split(' '));
/* a type around another that is still that one */
const AROUND = words(
  'Box Arc Rc Mutex RwLock RefCell Cell Cow Pin OnceCell OnceLock LazyLock LazyCell Lazy Weak Ref RefMut MutexGuard Result Data State Extension Reverse ManuallyDrop UnsafeCell ArcSwap',
);
const MANY = words('Vec VecDeque HashSet BTreeSet BinaryHeap LinkedList IndexSet SmallVec');
const TABLES = words('HashMap BTreeMap IndexMap DashMap');
const VALUES = words(
  'bool char str String f32 f64 u8 u16 u32 u64 u128 usize i8 i16 i32 i64 i128 isize PathBuf Path OsString OsStr Duration Instant SystemTime SocketAddr IpAddr Ipv4Addr Ipv6Addr Uuid Decimal DateTime NaiveDate NaiveDateTime Url Bytes PhantomData Ordering Range Fn FnMut FnOnce Regex AtomicBool AtomicU32 AtomicU64 AtomicUsize AtomicI64',
);
/* what a type may be sent or sized as is no word of what it does */
const MARKERS = words(
  'Send Sync Sized Unpin Copy Clone Debug Display Default PartialEq Eq Hash Ord PartialOrd Any UnwindSafe',
);
/* a function that hands back what it is given, by the last two names of its path */
const SAME = words(
  'Some Ok Box::new Box::pin Box::from Arc::new Arc::clone Arc::from Rc::new Rc::clone Rc::from Mutex::new RwLock::new RefCell::new Cell::new Cow::Borrowed Cow::Owned Cow::from String::from PathBuf::from OnceCell::from ArcSwap::from Data::new Extension State',
);
const LATER = words('LazyLock::new LazyCell::new Lazy::new');
const ENDS = words('panic todo unimplemented unreachable bail');
const ITEMS = words('use mod struct enum trait impl fn const static type extern macro_rules');
/* of an expression that is a statement by itself */
const BLOCKS = words('if match loop while for unsafe');
const BINARY: Readonly<Record<string, number>> = {
  '*': 11,
  '/': 11,
  '%': 11,
  '+': 10,
  '-': 10,
  '<<': 9,
  '>>': 9,
  '&': 8,
  '^': 7,
  '|': 6,
  '==': 5,
  '!=': 5,
  '<': 5,
  '>': 5,
  '<=': 5,
  '>=': 5,
  '&&': 4,
  '||': 3,
  '..': 2,
  '..=': 2,
  '=': 1,
};
const AND = 4;

/* ---- expressions of its own --------------------------------------------------------------------------------------- */

const NONE: Expr = { is: 'known', value: 'null' };
const NOTHING: Expr = { is: 'list', items: [] };
/* what the source does not say */
const UNKNOWN: Expr = { is: 'call', of: { is: 'text', value: '' }, args: [] };
const blockOf = (...body: readonly Step[]): Expr => ({ is: 'block', body });
const both = (left: Expr | undefined, right: Expr | undefined): Expr | undefined =>
  left && right ? { is: 'and', left, right } : (left ?? right);

const oneOf = (all: readonly Expr[]): Expr | undefined =>
  all.reduce<Expr | undefined>((left, right) => (left ? { is: 'or', left, right } : right), undefined);

/* a pattern: what it is the same as, what it names, and what is in it */
interface Pattern {
  /* it is one of these */
  readonly values?: readonly Expr[];
  /* it is Some or Ok of something */
  readonly some?: boolean;
  /* the source does not say when it holds, as of a range */
  readonly open?: boolean;
  readonly name?: string;
  readonly parts?: ReadonlyArray<{ readonly key: string | number; readonly of: Pattern }>;
  readonly any?: readonly Pattern[];
}
const namesOf = (of: Pattern): string[] => [
  ...(of.name === undefined ? [] : [of.name]),
  ...(of.parts ?? []).flatMap(one => namesOf(one.of)),
];
/* what makes it hold; nothing where it always does */
function holds(of: Pattern, on: Expr): Expr | undefined {
  if (of.open) {
    return UNKNOWN;
  }
  if (of.any) {
    const each = of.any.flatMap(one => holds(one, on) ?? []);
    return each.length < of.any.length ? undefined : oneOf(each);
  }
  const some: Expr | undefined = of.some
    ? { is: 'not', of: { is: 'same', left: on, right: NONE, ...(on.line === undefined ? {} : { line: on.line }) } }
    : undefined;
  const values = of.values?.map((right): Expr => ({ is: 'same', left: on, right }));
  const same = values && oneOf(values);
  /* of a pair that is written out, each part by itself */
  const parts =
    on.is === 'list'
      ? (of.parts ?? []).map(({ key, of: part }) => {
          const item = on.items[Number(key)];
          return item ? holds(part, item) : UNKNOWN;
        })
      : (of.parts ?? []).map(one => (holds(one.of, UNKNOWN) ? UNKNOWN : undefined));
  return parts.reduce((held, part) => both(held, part), both(some, same));
}
/* the names it gives to what it is matched with */
function binds(of: Pattern, on: Expr): Step[] {
  const parts = (of.parts ?? []).flatMap((one): Part[] =>
    one.of.name === undefined ? [] : [{ name: one.of.name, key: one.key }],
  );
  const deeper = (of.parts ?? []).flatMap(one => (one.of.name === undefined ? namesOf(one.of) : []));
  return [
    ...(of.name === undefined ? [] : [{ is: 'let' as const, name: of.name, to: on }]),
    ...(parts.length ? [{ is: 'parts' as const, names: parts, to: on }] : []),
    ...deeper.map((name): Step => ({ is: 'let', name, to: UNKNOWN })),
  ];
}
const armOf = (of: Pattern, on: Expr, guard: Expr | undefined, gives: Expr): Arm => {
  const named = namesOf(of).length > 0;
  const body = named ? blockOf(...binds(of, on), { is: 'give', of: gives }) : gives;
  if (guard) {
    return { when: both(holds(of, on), named ? UNKNOWN : guard) ?? guard, gives: body };
  }
  if (of.values && !of.some && !of.parts?.length) {
    return { values: of.values, gives: body };
  }
  const when = holds(of, on);
  return { ...(when ? { when } : {}), gives: body };
};

/* ---- the file ------------------------------------------------------------------------------------------------------ */

type Names = ReadonlyMap<string, TypeSaid>;

class Parser {
  private readonly tokens: readonly Token[];
  /* where what is opened by a bracket is closed */
  private readonly closes = new Map<number, number>();
  private at = 0;
  private end: number;
  /* the names of the generic types that stand here, by what they have to be */
  private generics: Names[] = [];
  private readonly aliases = new Map<string, TypeSaid>();
  /* the type the functions here are of */
  private self: string | undefined;
  /* what a condition gives names to, as if let does */
  private named: Step[] = [];
  readonly notes: Array<{ message: string; line: number }> = [];

  constructor(private readonly text: string) {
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
  file(): RustModule {
    const module: RustModule = { ...moduleOf(''), aliases: this.aliases };
    this.items(module, this.end);
    return module;
  }

  /* ---- tokens ---- */

  private peek(on = 0): string {
    const one = this.at + on < this.end ? this.tokens[this.at + on] : undefined;
    return one ? (one.is === 'text' ? '"' : one.text) : '';
  }
  private get kind(): Token['is'] | undefined {
    return this.at < this.end ? this.tokens[this.at].is : undefined;
  }
  private get line(): number {
    return this.tokens.at(Math.min(this.at, this.tokens.length - 1))?.line ?? 1;
  }
  private take(said: string): boolean {
    if (this.kind !== 'text' && this.peek() === said) {
      this.at += 1;
      return true;
    }
    return false;
  }
  private must(said: string): void {
    if (!this.take(said)) {
      throw new Unread(`${said} is not here`);
    }
  }
  private word(): string {
    if (this.kind !== 'word') {
      throw new Unread('no name');
    }
    this.at += 1;
    return this.tokens[this.at - 1].text;
  }
  private closing(): number {
    const close = this.closes.get(this.at);
    if (close === undefined) {
      throw new Unread('it is not closed');
    }
    return close;
  }
  /* reads what is between two brackets, and goes on after them */
  private between<T>(read: () => T): T {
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
  private each<T>(read: () => T): T[] {
    const all: T[] = [];
    while (this.at < this.end) {
      all.push(read());
      if (this.at < this.end) {
        this.must(',');
      }
    }
    return all;
  }
  private codeFrom(from: number): string {
    const [first, last] = [this.tokens[from], this.tokens[Math.max(this.at - 1, from)]];
    return this.text.slice(first.start, last.end).replace(/\s+/g, ' ');
  }
  /* goes past <…> */
  private angles(): void {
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

  private attributes(): string[] {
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
  private items(into: RustModule, end: number): void {
    while (this.at < end) {
      const from = this.at;
      try {
        this.item(into);
      } catch (error) {
        if (!(error instanceof Unread)) {
          throw error;
        }
        this.notes.push({ message: 'What begins here could not be read', line: this.tokens[from].line });
        this.at = from;
        this.pass();
      }
    }
  }
  /* goes past an item: to its ; or its body */
  private pass(): void {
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
  private item(into: RustModule): void {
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
  /* the names a file gives to types are read first, since they stand anywhere in it */
  private alias(): void {
    this.tokens.forEach((one, at) => {
      if (one.is === 'word' && one.text === 'type' && this.tokens[at + 2]?.text === '=') {
        this.at = at + 3;
        try {
          this.aliases.set(this.tokens[at + 1].text, this.type());
        } catch (error) {
          if (!(error instanceof Unread)) {
            throw error;
          }
        }
      }
    });
    this.at = 0;
  }
  private use(before: readonly string[], into: RustModule): void {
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
  private skipWhere(): void {
    if (this.peek() === 'where') {
      while (this.at < this.end && !['{', ';'].includes(this.peek())) {
        this.at += 1;
      }
    }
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
  private within(self: string | undefined, read: () => void): void {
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
        const name = this.tokens[this.at].text;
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
  private bounds(): TypeSaid[] {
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
  private type(): TypeSaid {
    const from = this.at;
    const read = this.typeHere();
    return { ...read, text: read.name === undefined || read.value ? this.codeFrom(from) : read.text };
  }
  private typeHere(): TypeSaid {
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
      return parts.length === 1 ? parts[0] : { text: '', value: parts.every(one => one.value) };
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
    const last = path[path.length - 1];
    if (path.length === 1) {
      if (last === 'Self' && this.self !== undefined) {
        return { text: this.self, name: this.self };
      }
      const known =
        [...this.generics]
          .reverse()
          .find(one => one.has(last))
          ?.get(last) ?? this.aliases.get(last);
      if (known) {
        return known;
      }
    }
    if (['Fn', 'FnMut', 'FnOnce'].includes(last)) {
      this.calledWith();
      return { text: '', value: true };
    }
    if (AROUND.has(last) && of.length) {
      return of[0];
    }
    if (last === 'Option' && of.length) {
      return { ...of[0], optional: true };
    }
    if (MANY.has(last) && of.length) {
      return { ...of[0], many: true };
    }
    if (TABLES.has(last) && of.length > 1) {
      return { ...of[1], many: true };
    }
    if (VALUES.has(last)) {
      return { text: last, value: true };
    }
    /* what a generic type has of its own: S::Error */
    if (path.length > 1 && this.generics.some(one => one.has(path[0]))) {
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

  private fn(into: RustModule): Fn {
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
        ...(shared && this.self !== undefined ? { shared } : {}),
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
  private readonly nested: RustModule[] = [];
  private block(into?: RustModule): Step[] {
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
    if (isBlock || this.tokens[this.at - 1].text === '}') {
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

  private pattern(): Pattern {
    this.take('|');
    const any = [this.patternOne()];
    while (this.take('|')) {
      any.push(this.patternOne());
    }
    if (any.length === 1) {
      return any[0];
    }
    return any.every(one => one.values && !one.some && !one.parts?.length)
      ? { values: any.flatMap(one => one.values ?? []) }
      : { any };
  }
  private patternOne(): Pattern {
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
        ? parts[0]
        : { parts: parts.map((of, key) => ({ key, of })), ...(isList ? { open: true } : {}) };
    }
    const from = this.at;
    const path = this.path();
    const last = path[path.length - 1];
    if (path.length === 1 && this.take('@')) {
      return { ...this.pattern(), name: last };
    }
    if (last === 'None' && path.length < 3) {
      return { values: [NONE] };
    }
    if (this.peek() === '(') {
      const parts = this.between(() => this.each(() => this.pattern()));
      if (['Some', 'Ok'].includes(last) && parts.length === 1) {
        return parts[0].values ? parts[0] : { ...parts[0], some: true };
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

  /* ---- expressions ---- */

  private path(): string[] {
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
  private said(from: number): { code: string; line: number } {
    return { code: this.codeFrom(from), line: this.tokens[from].line };
  }
  /* what a path is: std::env::var is one name, of what is not in the source */
  private pathOf(path: readonly string[], from: number): Expr {
    const said = this.said(from);
    if (['std', 'core', 'alloc'].includes(path[0])) {
      return { is: 'name', name: path.join('::'), ...said };
    }
    const [first, ...rest] = path;
    return rest.reduce<Expr>((of, name) => ({ is: 'member', of, name, ...said }), { is: 'name', name: first, ...said });
  }
  private expr(least = 0, bare = false): Expr {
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
  private sign(): string {
    const said = this.kind === 'mark' ? this.peek() : '';
    const twice = (said === '<' || said === '>') && this.peek(1) === said;
    return twice && this.tokens[this.at].end === this.tokens[this.at + 1].start ? said + said : said;
  }
  private joined(sign: string, left: Expr, right: Expr): Expr {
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
  private primary(bare: boolean): Expr {
    const from = this.at;
    const { kind } = this;
    const said = this.peek();
    if (kind === 'text') {
      this.at += 1;
      return { is: 'text', value: this.tokens[from].text };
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
        const last = this.tokens[(closes.get(from) ?? 1) - 1];
        const parts = this.between(() => this.each(() => this.expr()));
        return parts.length === 1 && last.text !== ',' ? parts[0] : { is: 'list', items: parts };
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
  private listed(): Expr[] {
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
  private leaves(said: string, bare: boolean): Expr {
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
  private ifs(): Expr {
    const from = this.at;
    this.at += 1;
    const { when, named } = this.condition();
    const arms: Arm[] = [{ when, gives: blockOf(...named, ...this.block()) }];
    if (this.take('else')) {
      arms.push({ gives: this.peek() === 'if' ? this.ifs() : blockOf(...this.block()) });
    }
    return { is: 'choose', arms, line: this.tokens[from].line };
  }
  private match(): Expr {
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
        if (this.at < this.end && !this.take(',') && !isBlock && this.tokens[this.at - 1].text !== '}') {
          throw new Unread('a way of a match goes on');
        }
      }
      return all;
    });
    return { is: 'choose', on, arms, line: this.tokens[from].line };
  }
  private loop(): Expr {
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
  private pathed(from: number, bare: boolean): Expr {
    if (this.peek() === 'self' && this.peek(1) !== '::') {
      this.at += 1;
      return { is: 'self' };
    }
    const path = this.path();
    const last = path[path.length - 1];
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
          const name = this.tokens[this.at].text;
          this.at += 1;
          return { name, value: this.take(':') ? this.expr() : this.pathOf([name], at) };
        }),
      );
      return { is: 'object', type: path.join('::'), entries, ...this.said(from) };
    }
    /* a struct that holds nothing is written by its name alone */
    const isWhole = isType && this.peek() !== '(' && (path.length === 1 || !/^\p{Lu}/u.test(path[path.length - 2]));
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

/* a function that is asked of something. Whether one of the options is this, as args().any(|one| one == "--live"), is
   said as one of them being it. */
function calledOf(of: Expr & { is: 'member' }, args: readonly Expr[]): Expr {
  const [first] = args;
  if (of.name === 'any' && first?.is === 'function' && first.of.params.length === 1) {
    const [last] = first.of.body.slice(-1);
    const so = last?.is === 'give' ? last.of : undefined;
    const isIt = (one: Expr): boolean => one.is === 'name' && one.name === first.of.params[0].name;
    if (so?.is === 'same' && (isIt(so.left) || isIt(so.right))) {
      return { is: 'among', left: isIt(so.left) ? so.right : so.left, right: of.of };
    }
  }
  return { is: 'call', of, args: args.map(value => ({ value })) };
}

/** What a Rust file says. */
export function readRust(text: string): RustFile {
  const parser = new Parser(text);
  const module = parser.file();
  return { module, notes: parser.notes };
}
