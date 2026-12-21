/* The content dictionaries a sheet can use (etalii.adp spec 122, FR-012, FR-030, FR-033, R5): those the designer
   carries (cd/), read once, and the .ocd files of the project, added on top. Each dictionary gives its symbols with their
   role and description; the small type system signatures (.sts) give how many arguments a symbol of the role
   application takes. The index finds symbols by name and by the words of their descriptions, for the symbol list of the
   keyboard, the Toolbox, the agent and the checks. */
import {
  readXml,
  elementsOf,
  textOf,
  attributeOf,
  type XmlElement,
} from '../../../../libraries/library-math/0.0.1/public';
import { DICTIONARIES, SIGNATURES } from './cd/files';
import { present } from '../../../../../core/platform/present';

export type Role = 'application' | 'binder' | 'attribution' | 'semantic-attribution' | 'error' | 'constant' | 'unknown';

/* how many arguments a symbol applied takes; max is undefined where it takes any number */
export interface Arity {
  readonly min: number;
  readonly max?: number;
}
export interface SymbolEntry {
  readonly cd: string;
  readonly name: string;
  readonly role: Role;
  readonly description: string;
  readonly arity?: Arity;
}
export interface Dictionary {
  readonly name: string;
  readonly status: string;
  readonly description: string;
  readonly subject: string;
  readonly symbols: readonly SymbolEntry[];
  /* the OMOBJ elements of its examples and formal properties, as written, for the tests */
  readonly objects: readonly string[];
  /* carried by the designer, or a file of the project */
  readonly own: boolean;
}

/* the subject each carried dictionary is listed under in the Toolbox, in the order of the list */
const SUBJECTS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Arithmetic', ['arith1', 'nums1', 'integer1', 'rounding1', 'minmax1', 'bigfloat1', 'complex1', 'combinat1']],
  ['Relations and logic', ['relation1', 'relation3', 'logic1', 'quant1']],
  ['Algebra', ['alg1', 'linalg1', 'linalg2']],
  ['Calculus', ['calculus1', 'limit1', 'veccalc1', 'transc1', 'fns1', 'fns2']],
  ['Sets and lists', ['set1', 'setname1', 'setname2', 'multiset1', 'interval1', 'list1']],
  ['Statistics', ['s_data1', 's_dist1']],
  ['Cases and programs', ['piece1', 'prog1']],
  ['Markup and errors', ['altenc', 'mathmlattr', 'mathmlkeys', 'mathmltypes', 'error', 'moreerrors']],
  ['OpenMath itself', ['meta', 'metagrp', 'metasig', 'sts', 'scscp1', 'scscp2', 'plicea_sheet1']],
];
const SUBJECT_OF = new Map(SUBJECTS.flatMap(([subject, names]) => names.map(name => [name, subject] as const)));
export const SUBJECT_ORDER: readonly string[] = [...SUBJECTS.map(([subject]) => subject), 'In this project'];

const clean = (text: string): string => text.replace(/\s+/g, ' ').trim();
const child = (element: XmlElement, local: string): XmlElement | undefined =>
  elementsOf(element).find(one => one.local === local);
/* the text of a child element, cleaned, or nothing where there is no such child */
const said = (element: XmlElement, local: string): string => {
  const found = child(element, local);
  return found ? clean(textOf(found)) : '';
};

const ROLES = new Set<Role>(['application', 'binder', 'attribution', 'semantic-attribution', 'error', 'constant']);

/** A content dictionary read from its text, with the arities its signature file gives; undefined where it is none. */
export function readDictionary(text: string, signatures?: string, own = true): Dictionary | undefined {
  const document = readXml(text);
  const root = document.root;
  if (!root || root.local !== 'CD') {
    return undefined;
  }
  const name = said(root, 'CDName');
  const arities = signatures ? aritiesOf(signatures) : new Map<string, Arity | 'constant'>();
  const symbols: SymbolEntry[] = [];
  const objects: string[] = [];
  for (const definition of elementsOf(root).filter(one => one.local === 'CDDefinition')) {
    const symbol = said(definition, 'Name');
    const roleSaid = said(definition, 'Role');
    const signed = arities.get(symbol);
    const role: Role = ROLES.has(roleSaid as Role)
      ? (roleSaid as Role)
      : roleSaid === ''
        ? signed === 'constant'
          ? 'constant'
          : 'application'
        : 'unknown';
    const arity = signed && signed !== 'constant' && role === 'application' ? signed : undefined;
    symbols.push({
      cd: name,
      name: symbol,
      role,
      description: said(definition, 'Description'),
      ...(arity ? { arity } : {}),
    });
    for (const holder of elementsOf(definition).filter(one => one.local === 'Example' || one.local === 'FMP')) {
      for (const object of elementsOf(holder).filter(one => one.local === 'OMOBJ')) {
        objects.push(text.slice(object.span.start, object.span.end));
      }
    }
  }
  return {
    name,
    status: said(root, 'CDStatus'),
    description: said(root, 'Description'),
    subject: own ? 'In this project' : (SUBJECT_OF.get(name) ?? 'Other'),
    symbols,
    objects,
    own,
  };
}

/* the arity of each symbol of a signature file: mapsto with its arguments and its result; an argument nassoc(...) or nary(...)
   takes any number of its kind; a signature that is no mapsto is a constant's */
function aritiesOf(text: string): Map<string, Arity | 'constant'> {
  const found = new Map<string, Arity | 'constant'>();
  const root = readXml(text).root;
  if (!root) {
    return found;
  }
  for (const signature of elementsOf(root).filter(one => one.local === 'Signature')) {
    const name = attributeOf(signature, 'name');
    const object = elementsOf(signature).find(one => one.local === 'OMOBJ');
    const type = object ? elementsOf(object)[0] : undefined;
    if (!name || !type) {
      continue;
    }
    const parts = type.local === 'OMA' ? elementsOf(type) : [];
    const head = parts[0];
    if (!head || head.local !== 'OMS' || attributeOf(head, 'name') !== 'mapsto') {
      found.set(name, 'constant');
      continue;
    }
    const args = parts.slice(1, -1);
    const many = args.some(
      arg =>
        arg.local === 'OMA' &&
        elementsOf(arg)[0] &&
        ['nassoc', 'nary'].includes(attributeOf(present(elementsOf(arg)[0], 'elementsOf(arg)[0]'), 'name') ?? ''),
    );
    const fixed = args.length - (many ? 1 : 0);
    found.set(name, many ? { min: fixed } : { min: fixed, max: fixed });
  }
  return found;
}

/* ------------------------------------------------------------------------------------------------- the index */

export interface DictionaryIndex {
  readonly dictionaries: ReadonlyMap<string, Dictionary>;
  /** A symbol by its dictionary and name. */
  symbol: (cd: string, name: string) => SymbolEntry | undefined;
  /** Every symbol, in the order of the subjects and the dictionaries. */
  readonly symbols: readonly SymbolEntry[];
}

let carried: Dictionary[] | undefined;
/** The dictionaries the designer carries, read the first time they are asked for. */
export function carriedDictionaries(): readonly Dictionary[] {
  carried ??= Object.entries(DICTIONARIES).flatMap(([name, text]) => {
    const read = readDictionary(text, SIGNATURES[name], false);
    return read ? [read] : [];
  });
  return carried;
}

const subjectRank = (dictionary: Dictionary): number => {
  const at = SUBJECT_ORDER.indexOf(dictionary.subject);
  return at < 0 ? SUBJECT_ORDER.length : at;
};

/** The index of the carried dictionaries and those of a project (their texts), where a project's dictionary of the
    same name as a carried one takes its place. */
export function indexOf(project: readonly string[] = []): DictionaryIndex {
  const all = new Map<string, Dictionary>(carriedDictionaries().map(one => [one.name, one]));
  for (const text of project) {
    const read = readDictionary(text);
    if (read) {
      all.set(read.name, read);
    }
  }
  const ordered = [...all.values()].sort((a, b) => subjectRank(a) - subjectRank(b) || a.name.localeCompare(b.name));
  const bySymbol = new Map<string, SymbolEntry>();
  for (const dictionary of ordered) {
    for (const symbol of dictionary.symbols) {
      bySymbol.set(`${symbol.cd}.${symbol.name}`, symbol);
    }
  }
  return {
    dictionaries: new Map(ordered.map(one => [one.name, one])),
    symbol: (cd, name) => bySymbol.get(`${cd}.${name}`),
    symbols: [...bySymbol.values()],
  };
}

let base: DictionaryIndex | undefined;
/** The index of the carried dictionaries alone, kept. */
export const carriedIndex = (): DictionaryIndex => (base ??= indexOf());

/* words people search with for symbols whose names are short for them */
const NAMED: Readonly<Record<string, string>> = {
  sine: 'sin',
  cosine: 'cos',
  tangent: 'tan',
  logarithm: 'log',
  'natural logarithm': 'ln',
  exponential: 'exp',
  derivative: 'diff',
  differentiate: 'diff',
  integral: 'int',
  integrate: 'int',
  'square root': 'root',
  absolute: 'abs',
  'absolute value': 'abs',
  equals: 'eq',
  'less than': 'lt',
  'greater than': 'gt',
  'not equal': 'neq',
  'for all': 'forall',
  'there exists': 'exists',
  function: 'lambda',
  'greatest common divisor': 'gcd',
  'least common multiple': 'lcm',
};

/** The symbols that match what is typed: the name itself first, then names that start with it, names that hold it,
    cd.name that start with it, and descriptions that hold every word of it. A word people say for a symbol whose name
    is short for it, as sine or derivative, is searched as that name. */
export function searched(index: DictionaryIndex, query: string, limit = 20): SymbolEntry[] {
  const asked = NAMED[query.trim().toLowerCase()] ?? query.trim().toLowerCase();
  if (!asked) {
    return index.symbols.slice(0, limit);
  }
  const words = asked.split(/\s+/);
  const scored: Array<{ symbol: SymbolEntry; score: number; at: number }> = [];
  index.symbols.forEach((symbol, at) => {
    const name = symbol.name.toLowerCase();
    const whole = `${symbol.cd}.${symbol.name}`.toLowerCase();
    const description = symbol.description.toLowerCase();
    const score =
      name === asked || whole === asked
        ? 0
        : name.startsWith(asked)
          ? 1
          : whole.startsWith(asked)
            ? 2
            : name.includes(asked)
              ? 3
              : words.every(word => description.includes(word) || whole.includes(word))
                ? 4
                : -1;
    if (score >= 0) {
      scored.push({ symbol, score, at });
    }
  });
  return scored
    .sort((a, b) => a.score - b.score || a.at - b.at)
    .slice(0, limit)
    .map(one => one.symbol);
}
