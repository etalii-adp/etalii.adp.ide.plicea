/* Reads the objects of a MIB file: their names, their numbers, what their values are and what they are for. A number is
   said from the object above it, which may be in another module: one that is known neither here nor among the objects
   there are already is told, with the module it comes from, so that a person knows which file to import first. */
import { Token, Tree } from '@etalii/lark';
import type { Access, MibObject } from '../document';
import { mibParser } from './mib-grammar';
import type { Mib } from './mib';
import { ROW_STATUS } from './values';
import { nth, present } from '../../../../../core/platform/present';

export interface MibRead {
  readonly module: string;
  readonly objects: MibObject[];
  /** the names whose numbers are not known, with the modules they come from */
  readonly missing: ReadonlyArray<{ readonly name: string; readonly module?: string | undefined }>;
}
/** The most objects that are taken from one file. */
export const MOST_OBJECTS = 5000;
const MOST_ABOUT = 240;

type One = Token | Tree;
interface Known {
  readonly is: string;
  readonly values?: string | undefined;
}
const TRUTH = 'true=1, false=2';
/* the types and the textual conventions nearly every module uses */
const TYPES: Readonly<Record<string, Known>> = {
  INTEGER: { is: 'integer' },
  Integer32: { is: 'integer' },
  InterfaceIndex: { is: 'integer' },
  InterfaceIndexOrZero: { is: 'integer' },
  InetAddressType: { is: 'integer', values: 'unknown=0, ipv4=1, ipv6=2, ipv4z=3, ipv6z=4, dns=16' },
  TestAndIncr: { is: 'integer' },
  TimeInterval: { is: 'integer' },
  TruthValue: { is: 'integer', values: TRUTH },
  RowStatus: { is: 'integer', values: ROW_STATUS },
  StorageType: { is: 'integer', values: 'other=1, volatile=2, nonVolatile=3, permanent=4, readOnly=5' },
  'OCTET STRING': { is: 'text' },
  DisplayString: { is: 'text' },
  SnmpAdminString: { is: 'text' },
  OwnerString: { is: 'text' },
  InetAddress: { is: 'hex' },
  BITS: { is: 'hex' },
  SnmpEngineID: { is: 'hex' },
  'OBJECT IDENTIFIER': { is: 'oid' },
  AutonomousType: { is: 'oid' },
  VariablePointer: { is: 'oid' },
  RowPointer: { is: 'oid' },
  IpAddress: { is: 'address' },
  NetworkAddress: { is: 'address' },
  Counter: { is: 'counter' },
  Counter32: { is: 'counter' },
  ZeroBasedCounter32: { is: 'counter' },
  Counter64: { is: 'counter64' },
  Gauge: { is: 'gauge' },
  Gauge32: { is: 'gauge' },
  Unsigned32: { is: 'gauge' },
  InetPortNumber: { is: 'gauge' },
  TimeTicks: { is: 'ticks' },
  TimeStamp: { is: 'ticks' },
  MacAddress: { is: 'mac' },
  PhysAddress: { is: 'mac' },
  DateAndTime: { is: 'moment' },
  Opaque: { is: 'opaque' },
};
/* where the numbers of all modules begin */
const ROOTS: Readonly<Record<string, string>> = {
  iso: '1',
  org: '1.3',
  dod: '1.3.6',
  internet: '1.3.6.1', // NOSONAR -- the number of an object, and no address of a computer
  directory: '1.3.6.1.1',
  mgmt: '1.3.6.1.2',
  'mib-2': '1.3.6.1.2.1',
  experimental: '1.3.6.1.3',
  private: '1.3.6.1.4',
  enterprises: '1.3.6.1.4.1',
  security: '1.3.6.1.5',
  snmpV2: '1.3.6.1.6',
  snmpModules: '1.3.6.1.6.3',
};
const ACCESS: Readonly<Record<string, Access>> = {
  'read-only': 'read',
  'accessible-for-notify': 'read',
  'read-write': 'write',
  'read-create': 'write',
  'write-only': 'write',
  'not-accessible': 'none',
};

const wordOf = (one: One | undefined): string => (one instanceof Token ? one.value : '');
const isBraces = (one: One | undefined): one is Tree => one instanceof Tree && one.data === 'braces';
const inside = (one: One | undefined): One[] => (one instanceof Tree ? (one.children as One[]) : []);
const textOf = (one: One | undefined): string => wordOf(one).replace(/^"|"$/g, '').replace(/\s+/g, ' ').trim();
/* the first sentence of a description */
function shortened(text: string): string {
  const end = text.indexOf('. ');
  const first = end < 0 ? text : text.slice(0, end + 1);
  return first.length > MOST_ABOUT ? `${first.slice(0, MOST_ABOUT - 1).trimEnd()}…` : first;
}

/* the names of the values between braces: { up(1), down(2) } */
const valuesIn = (braces: Tree): string =>
  inside(braces)
    .flatMap((one, at, all) => {
      const next = all[at + 1];
      return one instanceof Token && next instanceof Tree && next.data === 'parens'
        ? [`${one.value}=${wordOf(inside(next)[0])}`]
        : [];
    })
    .join(', ');

/* what a syntax is, and how many parts of the text it takes */
function syntaxAt(parts: readonly One[], from: number, types: ReadonlyMap<string, Known>): Known & { size: number } {
  let at = from;
  /* a tag, as [APPLICATION 0] IMPLICIT, says how it is sent and not what it is */
  if (wordOf(parts[at]) === '[') {
    while (at < parts.length && wordOf(parts[at]) !== ']') {
      at++;
    }
    at++;
  }
  if (wordOf(parts[at]) === 'IMPLICIT') {
    at++;
  }
  const first = wordOf(parts[at]);
  const second = wordOf(parts[at + 1]);
  if (first === 'SEQUENCE' && second === 'OF') {
    return { is: 'table', size: at + 3 - from };
  }
  if ((first === 'SEQUENCE' || first === 'CHOICE') && isBraces(parts[at + 1])) {
    return { is: first === 'SEQUENCE' ? 'row' : 'address', size: at + 2 - from };
  }
  const isTwo = (first === 'OCTET' && second === 'STRING') || (first === 'OBJECT' && second === 'IDENTIFIER');
  const name = isTwo ? `${first} ${second}` : first;
  at += isTwo ? 2 : 1;
  const known = types.get(name) ?? (Object.hasOwn(TYPES, name) ? present(TYPES[name], 'TYPES[name]') : { is: 'value' });
  const next = parts[at];
  if (next instanceof Tree) {
    const values = isBraces(next) && known.is === 'integer' ? valuesIn(next) : '';
    return { is: known.is, values: values || known.values, size: at + 1 - from };
  }
  return { ...known, size: at - from };
}

/* a definition of a value: a name, what it is, and its number after ::= */
interface Defined {
  readonly name: string;
  readonly parts: readonly One[];
  readonly number: Tree;
}
/* takes the definitions out of a module: the types by their names, and the values that have a number */
function definitions(parts: readonly One[]): { types: Map<string, Known>; defined: Defined[] } {
  const types = new Map<string, Known>();
  const waiting: Array<{ name: string; at: number }> = [];
  const defined: Defined[] = [];
  let from = 0;
  for (let at = 0; at < parts.length; at++) {
    const word = wordOf(parts[at]);
    if (word === 'IMPORTS' || word === 'EXPORTS') {
      while (at < parts.length && wordOf(parts[at]) !== ';') {
        at++;
      }
      from = at + 1;
    } else if (word === 'MACRO') {
      while (at < parts.length && wordOf(parts[at]) !== 'END') {
        at++;
      }
      from = at + 1;
    } else if (word === '::=') {
      const next = parts[at + 1];
      const segment = parts.slice(from, at);
      if (isBraces(next) && segment.length > 1) {
        defined.push({ name: wordOf(segment[0]), parts: segment.slice(1), number: next });
        at++;
      } else if (segment.length === 1) {
        /* a type: it ends where its syntax does, which may be one that is defined further on */
        let ahead = 1;
        if (wordOf(next) === 'TEXTUAL-CONVENTION') {
          while (at + ahead < parts.length && wordOf(parts[at + ahead]) !== 'SYNTAX') {
            ahead++;
          }
          ahead++;
        }
        waiting.push({ name: wordOf(segment[0]), at: at + ahead });
        at += ahead + syntaxAt(parts, at + ahead, types).size - 1;
      } else {
        /* a trap of SMIv1, whose number is one alone */
        at++;
      }
      from = at + 1;
    }
  }
  /* twice, so that a type that is made of one defined after it is known too */
  for (const one of [...waiting, ...waiting]) {
    const { is, values } = syntaxAt(parts, one.at, types);
    types.set(one.name, { is, ...(values ? { values } : {}) });
  }
  return { types, defined };
}

/* the modules the names come from that a module imports */
function importsOf(parts: readonly One[]): Map<string, string> {
  const from = new Map<string, string>();
  let names: string[] = [];
  const start = parts.findIndex(one => wordOf(one) === 'IMPORTS');
  for (let at = start + 1; start >= 0 && at < parts.length && wordOf(parts[at]) !== ';'; at++) {
    if (wordOf(parts[at]) === 'FROM') {
      const module = wordOf(parts[++at]);
      names.forEach(name => from.set(name, module));
      names = [];
    } else {
      names.push(wordOf(parts[at]));
    }
  }
  return from;
}

/* the number between braces, { ifEntry 8 } or { iso org(3) dod(6) 1 }; the name that is not known where it has one */
function numberOf(braces: Tree, known: (name: string) => string | undefined): { oid?: string; missing?: string } {
  let oid = '';
  const parts = inside(braces);
  for (let at = 0; at < parts.length; at++) {
    const one = nth(parts, at);
    if (one instanceof Tree) {
      continue;
    }
    const next = parts[at + 1];
    const said = next instanceof Tree ? wordOf(inside(next)[0]) : one.value;
    if (/^\d+$/.test(said) && (oid || /^\d+$/.test(one.value))) {
      oid = oid ? `${oid}.${said}` : said;
    } else {
      const found = known(one.value) ?? (next instanceof Tree && !oid ? said : undefined);
      if (!found) {
        return { missing: one.value };
      }
      oid = found;
    }
  }
  return { oid };
}

const CLAUSES = new Set(['SYNTAX', 'ACCESS', 'MAX-ACCESS', 'UNITS', 'DESCRIPTION', 'INDEX', 'AUGMENTS']);
/* what an OBJECT-TYPE says of its object */
function described(parts: readonly One[], types: ReadonlyMap<string, Known>): Partial<MibObject> {
  const clauses = new Map<string, number>();
  parts.forEach((one, at) => {
    if (CLAUSES.has(wordOf(one)) && !clauses.has(wordOf(one))) {
      clauses.set(wordOf(one), at + 1);
    }
  });
  const partAt = (clause: string): One | undefined => {
    const at = clauses.get(clause);
    return at === undefined ? undefined : parts[at];
  };
  const syntax = clauses.get('SYNTAX');
  const known = syntax === undefined ? undefined : syntaxAt(parts, syntax, types);
  const indexed = partAt('INDEX') ?? partAt('AUGMENTS');
  const index = inside(indexed)
    .map(wordOf)
    .filter(word => /^[A-Za-z]/.test(word) && word !== 'IMPLIED')
    .join(', ');
  const access = wordOf(partAt('MAX-ACCESS') ?? partAt('ACCESS'));
  const about = shortened(textOf(partAt('DESCRIPTION')));
  const unit = textOf(partAt('UNITS'));
  return {
    ...(known ? { is: index && known.is !== 'table' ? 'row' : known.is } : {}),
    ...(Object.hasOwn(ACCESS, access) ? { access: ACCESS[access] } : {}),
    ...(known?.values && !index ? { values: known.values } : {}),
    ...(index ? { index } : {}),
    ...(unit ? { unit } : {}),
    ...(about ? { about } : {}),
  };
}

const NUMBERED = new Set(['OBJECT', 'OBJECT-TYPE', 'MODULE-IDENTITY', 'OBJECT-IDENTITY']);
/** Reads the text of a MIB file, whose numbers may start at objects that are known already. Throws, in words, where it is
    none. */
export function readMib(text: string, mib: Mib): MibRead {
  let parts: One[];
  try {
    parts = mibParser().parse(text).children as One[];
  } catch (error) {
    throw new Error(`This is no MIB file: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`, {
      cause: error,
    });
  }
  const begins = parts.findIndex(one => wordOf(one) === 'BEGIN');
  const module = wordOf(parts[0]);
  if (begins < 0 || !parts.slice(0, begins).some(one => wordOf(one) === 'DEFINITIONS')) {
    throw new Error('This is no MIB file: it does not begin with the name of its module and DEFINITIONS ::= BEGIN.');
  }
  const body = parts.slice(begins + 1);
  const { types, defined } = definitions(body);
  const imports = importsOf(body);
  const numbers = new Map<string, string>();
  const known = (name: string): string | undefined =>
    numbers.get(name) ?? (Object.hasOwn(ROOTS, name) ? ROOTS[name] : mib.named(name)?.oid);
  const objects: MibObject[] = [];
  let left = defined.filter(one => NUMBERED.has(wordOf(one.parts[0])));
  /* an object may be defined before the one its number starts at, so what is left is tried until nothing more is found */
  for (let before = -1; left.length && left.length !== before;) {
    before = left.length;
    left = left.filter(one => {
      const { oid } = numberOf(one.number, known);
      if (!oid) {
        return true;
      }
      numbers.set(one.name, oid);
      objects.push({ name: one.name, oid, module, ...described(one.parts, types) });
      return false;
    });
  }
  const names = new Set(left.flatMap(one => numberOf(one.number, known).missing ?? []));
  const own = new Set(left.map(one => one.name));
  if (objects.length > MOST_OBJECTS) {
    throw new Error(`${module} has ${objects.length} objects, and at most ${MOST_OBJECTS} are taken from one file.`);
  }
  return {
    module,
    objects,
    missing: [...names]
      .filter(name => !own.has(name))
      .map(name => ({ name, ...(imports.has(name) ? { module: imports.get(name) } : {}) })),
  };
}
