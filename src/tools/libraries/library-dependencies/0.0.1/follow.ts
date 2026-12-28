/* Follows a program (program.ts) from where it begins, as far as its source says what happens, and keeps which objects it
   makes and what each of them is given. Nothing is run: what the source does not say is unread, and a choice between
   values the source names is followed as it was picked (choices.ts asks for every one of them). A choice on anything else
   is followed both ways, and what comes of it is one of several. */
import type { Expr, Fn, Module, TypeSaid, TypeSeen } from './program';
import type { Given, Life, Take } from './analysis';
import { nonEmpty, nth } from '../../../../core/platform/present';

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
export const NULL: Value = { is: 'known', text: 'null' };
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
  readonly at: TypeAt;
  readonly place: Place;
  /* it is made in a loop, or by a function that is called again and again */
  readonly often: boolean;
  /* the object that makes it, where one does */
  owner: Made | undefined;

  constructor(at: TypeAt, place: Place, often: boolean, owner: Made | undefined) {
    this.at = at;
    this.place = place;
    this.often = often;
    this.owner = owner;
  }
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
export interface Handed {
  readonly name?: string;
  readonly value: Value;
}

/* ---- the run ------------------------------------------------------------------------------------------------------ */

/* how a step ends more than itself */
export class Ends extends Error {
  readonly how: 'return' | 'leave' | 'fail';

  constructor(how: 'return' | 'leave' | 'fail') {
    super(how);
    this.how = how;
  }
}
/* how many steps are followed at most, and how deep */
export const STEPS = 60_000;
export const DEEP = 60;
/* what a method answers is the object it is called on, or is told apart by the same values */
export const SAME: ReadonlySet<string> = new Set(
  'toLowerCase toUpperCase trim lower upper strip casefold to_lowercase to_uppercase to_string to_owned as_str as_deref as_ref as_mut ok clone into unwrap expect unwrap_or unwrap_or_default unwrap_or_else get_secret_value __enter__'.split(
    ' ',
  ),
);
/* what it is handed is called once, right then or a little later */
export const ONCE: ReadonlySet<string> = new Set([
  'then',
  'catch',
  'finally',
  'unwrap_or_else',
  'map_err',
  'run',
  'block_on',
]);

export const wordsOf = (name: string): string => {
  const words = name
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return words ? nth(words, 0).toUpperCase() + words.slice(1) : name;
};
export const uncapped = (name: string): string => nth(name, 0).toLowerCase() + name.slice(1);

/* ---- what a container answers -------------------------------------------------------------------------------------- */

export const CONTAINED = 'a container has ';
const typeSaid = (value: string): string => (/^(?:true|false)$/i.test(value) ? 'boolean' : 'number');
/* text, a number or yes or no, as an expression says it by itself */
export const plainOf = (one: Expr | undefined): string | undefined =>
  one?.is === 'text'
    ? 'string'
    : one?.is === 'known' && !/^(?:null|None)$/.test(one.value)
      ? typeSaid(one.value)
      : undefined;
export const serviceIn = (value: Value): string | undefined =>
  value.is === 'unread' && value.path?.startsWith(CONTAINED) ? value.path.slice(CONTAINED.length) : undefined;
/* A type with the marks a registration gives it. */
export function withMarks(take: Take, marked: Marked | undefined): Take {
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
export const isSteady = (value: Value): boolean =>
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
  return told.length === 1 ? nth(told, 0) : told.length ? { is: 'some', of: told } : NULL;
}
const isSame = (a: Value, b: Value): boolean =>
  a === b ||
  (a.is === 'made' && b.is === 'made' && a.one === b.one) ||
  (isPlain(a) && isPlain(b) && a.is === b.is && a.text === b.text);
/* The registration a type makes of itself. */
export function selfOf(scope: Scope | undefined): Value | undefined {
  for (let at = scope; at; at = at.up) {
    if (at.self) {
      return at.self;
    }
  }
  return undefined;
}
/* The type a scope makes. */
export function scopedType(scope: Scope | undefined): TypeAt | undefined {
  for (let at = scope; at; at = at.up) {
    if (at.type) {
      return at.type;
    }
  }
  return undefined;
}
/* the function of a type that an object of that type is made in, as new() of a struct of Rust */
export function makerIn(scope: Scope, of: TypeAt): { fn: Fn; handed: ReadonlyMap<string, Value> } | undefined {
  for (let at: Scope | undefined = scope; at; at = at.up) {
    if (at.fn && at.handed) {
      return at.fn.shared && at.type?.id === of.id ? { fn: at.fn, handed: at.handed } : undefined;
    }
  }
  return undefined;
}
/* what is chosen on, in a word: Store of process.env.STORE, Live of "--live" in sys.argv, Command of options.command */
export function labelOf(code: string): string {
  const texts = [...code.matchAll(/"([^"]+)"/g)];
  const said = texts.at(-1)?.[1];
  const last = code
    .replace(/\?$/, '')
    .replace(/\(…?\)$/, '')
    .split(/[^\p{L}\p{N}_$]/u)
    .at(-1);
  return wordsOf(nonEmpty(/[)\]]\??$/.test(code) || code.includes('" in ') ? (said ?? last) : last) ?? code);
}
export type { TypeSaid };
