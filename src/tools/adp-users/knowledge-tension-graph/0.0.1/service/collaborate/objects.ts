/* A tension graph as a shared document (spec 102): each value, party, wish, influence and attempt an object of its own,
   known by its id, so that a change is the objects it adds, changes or takes away, and two people who set two values at
   once change two objects. Each keeps its place in its list by a number (collaborate's order), so that what one person
   adds and what another adds both stay, each where it was put. A wish names its party and its value by their ids, so
   one whose party another person took away meanwhile stays, and is what the graph reports as naming nobody. */
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type {
  TensionAttempt,
  TensionDocument,
  TensionInfluence,
  TensionParty,
  TensionValue,
  TensionWish,
} from '../../document';
import { CERTAINTIES, ID, LEAST, MOST, MOST_ROOM, STRENGTHS } from '../../disk/values';
import { freeId } from '../../format/operations';
import { fieldsOf, knownAs } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/* one part of the graph, its id after the letter of what it is, with the number of its place in its list */
type Placed<T extends string, O> = { id: string; t: T; order: number } & Omit<O, 'id'>;
export type TensionObject =
  | Placed<'v', TensionValue>
  | Placed<'p', TensionParty>
  | Placed<'w', TensionWish>
  | Placed<'i', TensionInfluence>
  | Placed<'a', TensionAttempt>;
type Letter = TensionObject['t'];
export type TensionShared = Shared<TensionObject>;

const MOST_TEXT = 100_000;
const MOST_SETTINGS = 1000;
type Test = (value: unknown) => boolean;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const between =
  (least: number, most: number): Test =>
  value =>
    typeof value === 'number' && value >= least && value <= most;
const percent = between(LEAST, MOST);
/* a member that is there only where it holds */
const only: Test = value => value === true;
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const settings: Test = value =>
  Array.isArray(value) &&
  value.length <= MOST_SETTINGS &&
  value.every(
    (one: unknown) =>
      typeof one === 'object' &&
      one !== null &&
      Object.keys(one).every(key => key === 'value' || key === 'at') &&
      id((one as Record<string, unknown>).value) &&
      percent((one as Record<string, unknown>).at),
  );

/* the members of each part beside its id, its letter and its order, in the order they are written, and what each is */
const MEMBERS: Readonly<Record<Letter, Readonly<Record<string, Test>>>> = {
  v: { name: text, low: text, high: text, at: percent, decided: orNone(only) },
  p: { name: text, need: orNone(only) },
  w: {
    party: id,
    value: id,
    wants: percent,
    room: between(0, MOST_ROOM),
    strength: between(STRENGTHS.least, STRENGTHS.most),
    because: orNone(text),
  },
  i: {
    from: id,
    to: id,
    effect: between(-MOST, MOST),
    certainty: value => (CERTAINTIES as readonly unknown[]).includes(value),
    claimed: orNone(text),
  },
  a: { name: text, settings },
};
const LETTERS: readonly Letter[] = ['v', 'p', 'w', 'i', 'a'];

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfTension(object: TensionObject): string {
  const line: Record<string, unknown> = {};
  for (const key of ['id', 't', 'order', ...Object.keys(MEMBERS[object.t])]) {
    const value = fieldsOf(object)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a tension graph can hold */
export function tensionOfLine(line: string): TensionObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const { id: called, t, order, ...members } = value as Record<string, unknown>;
  const letter = LETTERS.find(one => one === t);
  if (!letter || typeof called !== 'string' || !called.startsWith(`${letter}.`) || !id(called.slice(2))) {
    return undefined;
  }
  if (typeof order !== 'number' || !Number.isFinite(order)) {
    return undefined;
  }
  const tests = MEMBERS[letter];
  const known = Object.keys(members).every(key => Object.hasOwn(tests, key));
  return known && Object.entries(tests).every(([key, test]) => test(members[key]))
    ? (value as TensionObject)
    : undefined;
}
export const TENSION_LINES: Lines<TensionObject> = { lineOf: lineOfTension, objectOf: tensionOfLine };

/* the graph, made of its objects: each list by the numbers of their places */
export function tensionDocOf(shared: TensionShared): TensionDocument {
  const listed = <O extends { id: string }>(letter: Letter): O[] =>
    shared.objects
      .filter(object => object.t === letter)
      .sort((a, b) => a.order - b.order)
      .map(({ id: called, t: _t, order: _order, ...members }) => knownAs<O>({ id: called.slice(2), ...members }));
  return {
    values: listed<TensionValue>('v'),
    parties: listed<TensionParty>('p'),
    wishes: listed<TensionWish>('w'),
    influences: listed<TensionInfluence>('i'),
    attempts: listed<TensionAttempt>('a'),
  };
}

const partsOf = (doc: TensionDocument): Array<{ id: string }> => [
  ...doc.values,
  ...doc.parties,
  ...doc.wishes,
  ...doc.influences,
  ...doc.attempts,
];
/* The graph with an id for every part that has none it can be shared by: one held already by a part before it gets a
   new one, and what names a value or a party by an id it no longer has names it by its new one. */
export function withIds(given: TensionDocument): TensionDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const part of partsOf(doc)) {
    if (!ID.test(part.id) || taken.has(part.id)) {
      const fresh = freeId(doc);
      if (part.id && !renamed.has(part.id) && !taken.has(part.id)) {
        renamed.set(part.id, fresh);
      }
      part.id = fresh;
    }
    taken.add(part.id);
  }
  const now = (old: string): string => renamed.get(old) ?? old;
  for (const wish of doc.wishes) {
    [wish.party, wish.value] = [now(wish.party), now(wish.value)];
  }
  for (const influence of doc.influences) {
    [influence.from, influence.to] = [now(influence.from), now(influence.to)];
  }
  for (const attempt of doc.attempts) {
    attempt.settings = attempt.settings.map(one => ({ value: now(one.value), at: one.at }));
  }
  return doc;
}
/* whether a graph is to be written once before it is shared: one with a part that has no id it can be shared by */
export function tensionNeedsIds(doc: TensionDocument): boolean {
  const parts = partsOf(doc);
  return parts.some(one => !ID.test(one.id)) || new Set(parts.map(one => one.id)).size < parts.length;
}

/* The objects of a graph a person changed, keeping the numbers of the parts that kept their places (collaborate's
   ordersOf, which it hands the tool's form). What does not hold is shared as not there. */
export function tensionSharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: TensionDocument,
  before?: TensionShared,
): TensionShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const placed = (t: Letter, list: ReadonlyArray<{ id: string }>): TensionObject[] => {
    const ids = list.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    return list.map((one, at) => {
      const object: Record<string, unknown> = { ...one, id: nth(ids, at), t, order: nth(orders, at) };
      for (const flag of ['decided', 'need']) {
        if (object[flag] === false) {
          Reflect.deleteProperty(object, flag);
        }
      }
      return knownAs<TensionObject>(object);
    });
  };
  return {
    objects: [
      ...placed('v', doc.values),
      ...placed('p', doc.parties),
      ...placed('w', doc.wishes),
      ...placed('i', doc.influences),
      ...placed('a', doc.attempts),
    ],
  };
}

export const isTensionDocument = (value: unknown): value is TensionDocument =>
  typeof value === 'object' &&
  value !== null &&
  ['values', 'parties', 'wishes', 'influences', 'attempts'].every(list =>
    Array.isArray((value as Record<string, unknown>)[list]),
  );
