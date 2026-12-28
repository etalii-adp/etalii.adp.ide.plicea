/* What the checks of the tools share (src/core/platform/service/statement.ts, DocumentChecks): the form of a file, said as
   what each member is, and every place where the file is not that form, by its path in the document and in words for
   the person who keeps the file. Unlike a tool's client/reads.ts, which says the first thing that keeps the tool from
   reading a document, a check says all it finds, up to a number, and a member the tool does not know is no fault: it is
   kept as it is. Nothing here reads a disk. */
import { present } from '../present';

/* a check of one value at a path, which adds what is wrong with it to what was found */
export type Check = (value: unknown, path: string, found: string[]) => void;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const where = (path: string): string => path || 'the document';

/* a value that is not what it should be */
const not =
  (what: string, fits: (value: unknown) => boolean): Check =>
  (value, path, found) => {
    if (!fits(value)) {
      found.push(`${where(path)} is not ${what}`);
    }
  };

export const text: Check = not('a text', value => typeof value === 'string');
export const flag: Check = not('true or false', value => typeof value === 'boolean');
export const number: Check = not('a number', isNumber);
export const whole: Check = not('a whole number', value => isNumber(value) && Number.isInteger(value));
/* a number from 0 to 1 */
export const share: Check = not('a number from 0 to 1', value => isNumber(value) && value >= 0 && value <= 1);
/* a whole number in a range */
export const wholeFrom = (least: number, most: number): Check =>
  not(
    `a whole number from ${least} to ${most}`,
    value => isNumber(value) && Number.isInteger(value) && value >= least && value <= most,
  );
/* a text that is one of some words */
export const oneOf = (...words: string[]): Check =>
  not(words.map(word => `"${word}"`).join(' or '), value => typeof value === 'string' && words.includes(value));
/* a text in a form, as a date */
export const textLike = (what: string, form: RegExp): Check =>
  not(what, value => typeof value === 'string' && form.test(value));

/* a value that is any of several forms: what the first says where none fits */
export const either =
  (...checks: Check[]): Check =>
  (value, path, found) => {
    const each = checks.map(check => {
      const own: string[] = [];
      check(value, path, own);
      return own;
    });
    if (each.every(own => own.length)) {
      found.push(...present(each[0], 'each[0]'));
    }
  };
/* a list, each entry of which is checked */
export const listOf =
  (each: Check): Check =>
  (value, path, found) => {
    if (!Array.isArray(value)) {
      return void found.push(`${where(path)} is not a list`);
    }
    value.forEach((entry: unknown, at) => {
      each(entry, `${path}[${at}]`, found);
    });
  };
/* an object: the members it needs, and those it may have, each checked where it is there */
export const objectOf =
  (members: Readonly<Record<string, Check>>, needed: readonly string[] = []): Check =>
  (value, path, found) => {
    if (!isObject(value)) {
      return void found.push(`${where(path)} is not an object`);
    }
    const at = (name: string): string => (path ? `${path}.${name}` : name);
    for (const name of needed) {
      if (value[name] === undefined) {
        found.push(`${at(name)} is missing`);
      }
    }
    for (const [name, check] of Object.entries(members)) {
      if (value[name] !== undefined && value[name] !== null) {
        check(value[name], at(name), found);
      }
    }
  };

/* The texts of a member that more than one entry of a list has, as ids: each such text once, in words. */
export function twice(
  list: unknown,
  path: string,
  member: string,
  found: string[],
  what = member,
): ReadonlySet<string> {
  const seen = new Set<string>();
  const doubled = new Set<string>();
  for (const entry of Array.isArray(list) ? list : []) {
    const value = isObject(entry) ? entry[member] : undefined;
    if (typeof value !== 'string' || !value) {
      continue;
    }
    if (seen.has(value)) {
      doubled.add(value);
    }
    seen.add(value);
  }
  for (const value of doubled) {
    found.push(`${path} has more than one entry with the ${what} "${value}"`);
  }
  return seen;
}
/* A member of the entries of a list that names something by a text that is not among some: each such entry. */
export function dangling(
  list: unknown,
  path: string,
  member: string,
  known: ReadonlySet<string>,
  found: string[],
  what: string,
): void {
  (Array.isArray(list) ? list : []).forEach((entry: unknown, at) => {
    const value = isObject(entry) ? entry[member] : undefined;
    if (typeof value === 'string' && value && !known.has(value)) {
      found.push(`${path}[${at}].${member} names ${what} "${value}", which is not there`);
    }
  });
}
/* A member of the entries of a list that names an entry of another list by its place: each place that is none. */
export function outOfRange(
  list: unknown,
  path: string,
  member: string | number,
  length: number,
  found: string[],
  what: string,
): void {
  (Array.isArray(list) ? list : []).forEach((entry: unknown, at) => {
    const value: unknown = Array.isArray(entry) ? entry[member as number] : isObject(entry) ? entry[member] : undefined;
    if (isNumber(value) && (!Number.isInteger(value) || value < 0 || value >= length)) {
      found.push(
        `${path}[${at}]${typeof member === 'number' ? `[${member}]` : `.${member}`} is no ${what}: there are ${length}`,
      );
    }
  });
}

/* the most a check says of one file: enough to put it right, few enough to read */
export const MOST_FOUND = 20;
/* what was found, at most MOST_FOUND and the number of the rest */
export function said(found: readonly string[]): string[] {
  if (found.length <= MOST_FOUND) {
    return [...found];
  }
  return [...found.slice(0, MOST_FOUND), `and ${found.length - MOST_FOUND} more`];
}
/* What is wrong with a document held to a form: of a file that is not JSON, that; and what checks of its own add. */
export function checked(
  document: unknown,
  form: Check,
  more?: (document: Record<string, unknown>, found: string[]) => void,
): string[] {
  if (document === undefined) {
    return ['it is not JSON'];
  }
  const found: string[] = [];
  form(document, '', found);
  if (more && isObject(document)) {
    more(document, found);
  }
  return said(found);
}

/** What a check looks for a file beside its document with, where the service hands it that. */
export interface Beside {
  readonly beside: ((path: string) => Promise<string | undefined>) | undefined;
  readonly besideBytes: ((path: string) => Promise<Uint8Array | undefined>) | undefined;
}
/** The file a link of a document leads to beside it, as pictures/map.png, where the project does not have it; none for an
    address of the web, a place in the document itself, a folder, and where files beside it cannot be looked for. */
export async function missingBeside(link: string, { beside, besideBytes }: Beside): Promise<string | undefined> {
  const [path = ''] = link.split(/[?#]/);
  if (!beside || !besideBytes || /^(?:[a-z][a-z0-9+.-]*:|\/|$)/i.test(path) || !/\.\w+$/.test(path)) {
    return undefined;
  }
  let named: string;
  try {
    named = decodeURIComponent(path);
  } catch {
    /* a % that is none of an address: the file is looked for as it is written */
    named = path;
  }
  return (await besideBytes(named)) === undefined && (await beside(named)) === undefined ? named : undefined;
}
