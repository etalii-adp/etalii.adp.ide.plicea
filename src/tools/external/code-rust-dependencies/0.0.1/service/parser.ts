/* Reads a Rust file into the form in which a program is followed (library-dependencies, program.ts): its types with their
   functions, what it imports and what its functions do. It reads what the grammar of Rust says of these
   (https://doc.rust-lang.org/reference), and nothing of a macro but what is handed to it. What only holds a thing, as
   Box, Arc, Mutex and Option do, is read as the thing itself. */
import type {
  Arm,
  Expr,
  Field,
  Fn,
  Part,
  Step,
  TypeSaid,
} from '../../../../libraries/library-dependencies/0.0.1/public';
import { nth } from '../../../../../core/platform/present';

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

export const moduleOf = (name: string): RustModule => ({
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

/* Said where a Rust file cannot be read. */
export class Unread extends Error {}

/* ---- what is known of the standard library ------------------------------------------------------------------------ */

const words = (said: string): ReadonlySet<string> => new Set(said.split(' '));
/* a type around another that is still that one */
export const AROUND = words(
  'Box Arc Rc Mutex RwLock RefCell Cell Cow Pin OnceCell OnceLock LazyLock LazyCell Lazy Weak Ref RefMut MutexGuard Result Data State Extension Reverse ManuallyDrop UnsafeCell ArcSwap',
);
export const MANY = words('Vec VecDeque HashSet BTreeSet BinaryHeap LinkedList IndexSet SmallVec');
export const TABLES = words('HashMap BTreeMap IndexMap DashMap');
export const VALUES = words(
  'bool char str String f32 f64 u8 u16 u32 u64 u128 usize i8 i16 i32 i64 i128 isize PathBuf Path OsString OsStr Duration Instant SystemTime SocketAddr IpAddr Ipv4Addr Ipv6Addr Uuid Decimal DateTime NaiveDate NaiveDateTime Url Bytes PhantomData Ordering Range Fn FnMut FnOnce Regex AtomicBool AtomicU32 AtomicU64 AtomicUsize AtomicI64',
);
/* what a type may be sent or sized as is no word of what it does */
export const MARKERS = words(
  'Send Sync Sized Unpin Copy Clone Debug Display Default PartialEq Eq Hash Ord PartialOrd Any UnwindSafe',
);
/* a function that hands back what it is given, by the last two names of its path */
export const SAME = words(
  'Some Ok Box::new Box::pin Box::from Arc::new Arc::clone Arc::from Rc::new Rc::clone Rc::from Mutex::new RwLock::new RefCell::new Cell::new Cow::Borrowed Cow::Owned Cow::from String::from PathBuf::from OnceCell::from ArcSwap::from Data::new Extension State',
);
export const LATER = words('LazyLock::new LazyCell::new Lazy::new');
export const ENDS = words('panic todo unimplemented unreachable bail');
export const ITEMS = words('use mod struct enum trait impl fn const static type extern macro_rules');
/* of an expression that is a statement by itself */
export const BLOCKS = words('if match loop while for unsafe');
export const BINARY: Readonly<Record<string, number>> = {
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
export const AND = 4;

/* ---- expressions of its own --------------------------------------------------------------------------------------- */

export const NONE: Expr = { is: 'known', value: 'null' };
export const NOTHING: Expr = { is: 'list', items: [] };
/* what the source does not say */
export const UNKNOWN: Expr = { is: 'call', of: { is: 'text', value: '' }, args: [] };
export const blockOf = (...body: readonly Step[]): Expr => ({ is: 'block', body });
const both = (left: Expr | undefined, right: Expr | undefined): Expr | undefined =>
  left && right ? { is: 'and', left, right } : (left ?? right);

const oneOf = (all: readonly Expr[]): Expr | undefined =>
  all.reduce<Expr | undefined>((left, right) => (left ? { is: 'or', left, right } : right), undefined);

/* a pattern: what it is the same as, what it names, and what is in it */
export interface Pattern {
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
export const namesOf = (of: Pattern): string[] => [
  ...(of.name === undefined ? [] : [of.name]),
  ...(of.parts ?? []).flatMap(one => namesOf(one.of)),
];
/* what makes it hold; nothing where it always does */
export function holds(of: Pattern, on: Expr): Expr | undefined {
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
export function binds(of: Pattern, on: Expr): Step[] {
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
export const armOf = (of: Pattern, on: Expr, guard: Expr | undefined, gives: Expr): Arm => {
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

export type Names = ReadonlyMap<string, TypeSaid>;

/* a function that is asked of something. Whether one of the options is this, as args().any(|one| one == "--live"), is
   said as one of them being it. */
export function calledOf(of: Expr & { is: 'member' }, args: readonly Expr[]): Expr {
  const [first] = args;
  if (of.name === 'any' && first?.is === 'function' && first.of.params.length === 1) {
    const [last] = first.of.body.slice(-1);
    const so = last?.is === 'give' ? last.of : undefined;
    const isIt = (one: Expr): boolean => one.is === 'name' && one.name === nth(first.of.params, 0).name;
    if (so?.is === 'same' && (isIt(so.left) || isIt(so.right))) {
      return { is: 'among', left: isIt(so.left) ? so.right : so.left, right: of.of };
    }
  }
  return { is: 'call', of, args: args.map(value => ({ value })) };
}
