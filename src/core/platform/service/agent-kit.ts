/* What the agent statements of the tools (src/core/platform/service/agent.ts) share: a function made of its parts, the
   arguments it was given read as what they are, and a thing of a document found by its id or its name. A mistake is
   thrown as an Error, whose words the agent is answered with. */
import type { AgentFunction, AgentFunctionMeta, AgentParameter } from './agent';
import { newShortGuid } from '../ids';
import { present } from '../present';

/** A function of a tool's agent statement, from its name, what it does, its parameters and what it runs. */
export const agentFunction = <D>(
  name: string,
  description: string,
  properties: Readonly<Record<string, AgentParameter>>,
  required: readonly string[],
  run: AgentFunction<D>['run'],
): AgentFunction<D> => ({ name, description, parameters: { type: 'object', properties, required }, run });

/** The functions of a tool's agent statement, each with what it tells the agent beside its name, description and
    parameters, by its name. A function that has none, or a name no function has, is refused while the module loads,
    so that a function added to a tool cannot reach the agent without it. */
export function withMeta<D>(
  functions: ReadonlyArray<AgentFunction<D>>,
  metas: Readonly<Record<string, AgentFunctionMeta>>,
): ReadonlyArray<AgentFunction<D>> {
  const names = new Set(functions.map(one => one.name));
  const stray = Object.keys(metas).filter(name => !names.has(name));
  const missing = [...names].filter(name => !Object.hasOwn(metas, name));
  if (stray.length || missing.length) {
    throw new Error(
      `The agent functions and what they tell the agent differ: ${[...missing.map(name => `${name} tells nothing`), ...stray.map(name => `there is no ${name}`)].join(', ')}.`,
    );
  }
  return functions.map(one => ({ ...one, meta: metas[one.name] }));
}

type Args = Readonly<Record<string, unknown>>;
/** A text that is not empty, or, where optional, empty where it was not given. */
export function textArg(args: Args, name: string, optional = false): string {
  const value = args[name];
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (optional && (value === undefined || value === null || value === '')) {
    return '';
  }
  throw new Error(`${name} is a text that is not empty.`);
}
/** A number, rounded where whole is asked; undefined where it was not given. */
export function numberArg(args: Args, name: string, whole = false): number | undefined {
  const value = args[name];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return whole ? Math.round(value) : value;
  }
  throw new Error(`${name} is a number.`);
}
/** A list of texts; empty where it was not given. */
export function textsArg(args: Args, name: string): string[] {
  const value = args[name];
  if (value === undefined || value === null) {
    return [];
  }
  if (Array.isArray(value) && value.every(one => typeof one === 'string')) {
    return value.map(one => one.trim());
  }
  throw new Error(`${name} is a list of texts.`);
}
/** A copy of a document, which a function changes and answers, leaving the one it was given as it was. */
export const copyOf = <D>(doc: D): D => structuredClone(doc);

/** A new id: a ShortGuid, as every id (src/core/platform/ids.ts). */
export const randomId = (): string => newShortGuid();

/** The place in a list of the one named: by its id, or by its name, case aside, where no other has that name. What says
    which and what it is called are given; refused where none or two have it, with the names it has. */
export function namedIn<T>(
  list: readonly T[],
  named: string,
  what: string,
  idOf: (one: T) => string | undefined,
  nameOf: (one: T) => string,
  whats = `${what}s`,
): number {
  const byId = list.findIndex(one => idOf(one) === named);
  if (byId >= 0) {
    return byId;
  }
  const lower = named.toLowerCase();
  const found = list.flatMap((one, at) => (nameOf(one).toLowerCase() === lower ? [at] : []));
  if (found.length === 1) {
    return present(found[0], 'found[0]');
  }
  if (found.length > 1) {
    throw new Error(`${found.length} ${whats} are called "${named}": name one by its id.`);
  }
  const names = list.map(one => `"${nameOf(one)}"`);
  const listed =
    names.length > 40 ? `${names.slice(0, 40).join(', ')} and ${names.length - 40} more` : names.join(', ');
  throw new Error(`No ${what} is called "${named}". The ${whats} are: ${listed || 'none yet'}.`);
}

/** What an import of many things at once did: how many it took, and each one it refused, by its place in the list
    (counted from 1) and why. */
export interface Imported {
  readonly taken: number;
  readonly refused: readonly string[];
}
/** The most things one call imports; more go in another call. */
export const MOST_IMPORTED = 500;
/** Imports the entries of a list one by one, in their order: each that is wrong is refused alone, with its place and
    why, and the others are taken. take answers nothing, or throws the reason an entry is refused; it leaves the
    document as it was for an entry it refuses. A list that is not one, is empty or is longer than most is refused as
    a whole, and so is a list of which every entry was refused, so that a call that took nothing changes nothing. */
const isObject = (entry: unknown): entry is Args =>
  typeof entry === 'object' && entry !== null && !Array.isArray(entry);
/* Takes each entry of a list argument of an agent function, up to the most there may be, and says how many were
   taken. */
export function importEach<E = Args>(
  args: Args,
  name: string,
  take: (entry: E, place: number) => void,
  most = MOST_IMPORTED,
  isEntry: (entry: unknown) => entry is E = isObject as (entry: unknown) => entry is E,
): Imported {
  const list = args[name];
  if (!Array.isArray(list) || !list.length) {
    throw new Error(`${name} is a list of one thing to import at least.`);
  }
  if (list.length > most) {
    throw new Error(
      `${name} holds ${list.length}: one call imports ${most} at most. Import the first ${most}, then the rest in further calls.`,
    );
  }
  const refused: string[] = [];
  let taken = 0;
  list.forEach((entry: unknown, at) => {
    try {
      if (!isEntry(entry)) {
        throw new Error('it is not of the form the list asks for');
      }
      take(entry, at + 1);
      taken++;
    } catch (error) {
      refused.push(`${at + 1}: ${(error instanceof Error ? error.message : String(error)).replace(/\.$/, '')}`);
    }
  });
  if (!taken) {
    throw new Error(`Nothing was imported: every one of the ${list.length} was refused. ${refusedSaid(refused)}`);
  }
  return { taken, refused };
}
/** What was refused, in a sentence the agent can act on; nothing where nothing was. */
export function refusedSaid(refused: readonly string[]): string {
  if (!refused.length) {
    return '';
  }
  const shown = refused.slice(0, 40).join('; ');
  const more = refused.length > 40 ? `; and ${refused.length - 40} more` : '';
  return `Refused ${refused.length} (by their place in the list, counted from 1): ${shown}${more}. Correct those and import them again; what was taken stays.`;
}
