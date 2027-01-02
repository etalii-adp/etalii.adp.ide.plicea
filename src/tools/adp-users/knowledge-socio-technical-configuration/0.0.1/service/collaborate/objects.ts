/* A socio-technical configuration as a shared document (spec 102): each topic, ring, segment, element and likeness an
   object of its own, known by its id, so that a change is the objects it adds, changes or takes away, and two people
   who change two elements at once change two objects. Each keeps its place in its list by a number (collaborate's
   order), so that what one person adds and what another adds both stay. An element names its place and its topics by
   their ids, so one whose topic another person took away meanwhile stays, and is what the configuration reports as
   naming none. */
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type {
  ConfigAlike,
  ConfigDocument,
  ConfigElement,
  ConfigRing,
  ConfigSegment,
  ConfigTopic,
} from '../../document';
import { COLORS, ICON, ID, STATES } from '../../disk/values';
import { LISTS, type Letter, freeId } from '../../format/parts';
import { fieldsOf, knownAs, namesIn } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/* one part of the configuration, its id after the letter of what it is, with the number of its place in its list */
type Placed<T extends string, O> = { id: string; t: T; order: number } & Omit<O, 'id'>;
export type ConfigObject =
  | Placed<'t', ConfigTopic>
  | Placed<'r', ConfigRing>
  | Placed<'s', ConfigSegment>
  | Placed<'e', ConfigElement>
  | Placed<'a', ConfigAlike>;
export type ConfigShared = Shared<ConfigObject>;

const MOST_TEXT = 100_000;
const MOST_TOPICS = 500;
type Test = (value: unknown) => boolean;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const place: Test = value => typeof value === 'number' && Number.isFinite(value);
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const icon = orNone(value => typeof value === 'string' && ICON.test(value));
const oneOf =
  (all: readonly string[]): Test =>
  value =>
    (all as readonly unknown[]).includes(value);

/* the members of each part beside its id, its letter and its order, in the order they are written, and what each is */
const MEMBERS: Readonly<Record<Letter, Readonly<Record<string, Test>>>> = {
  t: { name: text, color: oneOf(COLORS), x: orNone(place), y: orNone(place), note: orNone(text), icon },
  r: { name: text },
  s: { name: text, ring: id },
  e: {
    name: text,
    in: id,
    state: oneOf(STATES),
    topics: value => Array.isArray(value) && value.length <= MOST_TOPICS && value.every(id),
    note: orNone(text),
    icon,
  },
  a: { a: id, b: id, why: orNone(text) },
};

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfConfig(object: ConfigObject): string {
  const line: Record<string, unknown> = {};
  for (const key of ['id', 't', 'order', ...Object.keys(MEMBERS[object.t])]) {
    const value = fieldsOf(object)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a configuration can hold */
export function configOfLine(line: string): ConfigObject | undefined {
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
  const letter = namesIn(MEMBERS).find(one => one === t);
  if (!letter || typeof called !== 'string' || !called.startsWith(`${letter}.`) || !id(called.slice(2))) {
    return undefined;
  }
  const tests = MEMBERS[letter];
  const known = place(order) && Object.keys(members).every(key => Object.hasOwn(tests, key));
  return known && Object.entries(tests).every(([key, test]) => test(members[key]))
    ? (value as ConfigObject)
    : undefined;
}
export const CONFIG_LINES: Lines<ConfigObject> = { lineOf: lineOfConfig, objectOf: configOfLine };

/* the configuration, made of its objects: each list by the numbers of their places */
export function configDocOf(shared: ConfigShared): ConfigDocument {
  const listed = <O extends { id: string }>(letter: Letter): O[] =>
    shared.objects
      .filter(object => object.t === letter)
      .sort((a, b) => a.order - b.order)
      .map(({ id: called, t: _t, order: _order, ...members }) => knownAs<O>({ id: called.slice(2), ...members }));
  return {
    rings: listed<ConfigRing>('r'),
    segments: listed<ConfigSegment>('s'),
    topics: listed<ConfigTopic>('t'),
    elements: listed<ConfigElement>('e'),
    alike: listed<ConfigAlike>('a'),
  };
}

const partsOf = (doc: ConfigDocument): Array<{ id: string }> => [
  ...doc.topics,
  ...doc.rings,
  ...doc.segments,
  ...doc.elements,
  ...doc.alike,
];
/* The configuration with an id for every part that has none it can be shared by: one held already by a part before it
   gets a new one, and what names a part by an id it no longer has names it by its new one. */
export function withIds(given: ConfigDocument): ConfigDocument {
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
  for (const segment of doc.segments) {
    segment.ring = now(segment.ring);
  }
  for (const element of doc.elements) {
    element.in = now(element.in);
    element.topics = element.topics.map(now);
  }
  for (const one of doc.alike) {
    [one.a, one.b] = [now(one.a), now(one.b)];
  }
  return doc;
}
/* whether a configuration is to be written once before it is shared: one with a part that has no id it can be shared by */
export function configNeedsIds(doc: ConfigDocument): boolean {
  const parts = partsOf(doc);
  return parts.some(one => !ID.test(one.id)) || new Set(parts.map(one => one.id)).size < parts.length;
}

/* The objects of a configuration a person changed, keeping the numbers of the parts that kept their places
   (collaborate's ordersOf, which it hands the tool's form). */
export function configSharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: ConfigDocument,
  before?: ConfigShared,
): ConfigShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const placed = (t: Letter): ConfigObject[] => {
    const list: ReadonlyArray<{ id: string }> = doc[LISTS[t]];
    const ids = list.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    return list.map((one, at) => knownAs<ConfigObject>({ ...one, id: nth(ids, at), t, order: nth(orders, at) }));
  };
  return { objects: namesIn(LISTS).flatMap(placed) };
}

export const isConfigDocument = (value: unknown): value is ConfigDocument =>
  typeof value === 'object' &&
  value !== null &&
  Object.values(LISTS).every(list => Array.isArray((value as Record<string, unknown>)[list]));
