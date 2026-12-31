/* A path dependency graph as a shared document (spec 102): each step, way and thing that gives gravity an object of its
   own, known by its id, so that a change is the objects it adds, changes or takes away, and two people who move two
   steps at once change two objects. Each keeps its place in its list by a number (collaborate's order), so that what
   one person adds and what another adds both stay. A way names its steps by their ids, so one whose step another person
   took away meanwhile stays, and is what the graph reports as naming none. */
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { PathDocument, PathGravity, PathStep, PathWay } from '../../document';
import { HAPPENED, ICON, ID, LEAST, MOST } from '../../disk/values';
import { freeId } from '../../format/operations';
import { fieldsOf, knownAs, namesIn } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

/* one part of the graph, its id after the letter of what it is, with the number of its place in its list */
type Placed<T extends string, O> = { id: string; t: T; order: number } & Omit<O, 'id'>;
export type PathObject = Placed<'s', PathStep> | Placed<'w', PathWay> | Placed<'g', PathGravity>;
type Letter = PathObject['t'];
export type PathShared = Shared<PathObject>;

const MOST_TEXT = 100_000;
type Test = (value: unknown) => boolean;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const place: Test = value => typeof value === 'number' && Number.isFinite(value);
const percent: Test = value => typeof value === 'number' && value >= LEAST && value <= MOST;
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const icon = orNone(value => typeof value === 'string' && ICON.test(value));

/* the members of each part beside its id, its letter and its order, in the order they are written, and what each is */
const MEMBERS: Readonly<Record<Letter, Readonly<Record<string, Test>>>> = {
  s: { name: text, x: place, y: place, when: orNone(text), note: orNone(text), icon },
  w: {
    from: id,
    to: id,
    happened: value => (HAPPENED as readonly unknown[]).includes(value),
    pull: percent,
    distance: percent,
    name: orNone(text),
    note: orNone(text),
    icon,
  },
  g: { name: text, step: id, strength: percent, x: place, y: place, note: orNone(text), icon },
};

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfPath(object: PathObject): string {
  const line: Record<string, unknown> = {};
  for (const key of ['id', 't', 'order', ...Object.keys(MEMBERS[object.t])]) {
    const value = fieldsOf(object)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a path dependency graph can hold */
export function pathOfLine(line: string): PathObject | undefined {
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
  return known && Object.entries(tests).every(([key, test]) => test(members[key])) ? (value as PathObject) : undefined;
}
export const PATH_LINES: Lines<PathObject> = { lineOf: lineOfPath, objectOf: pathOfLine };

/* the graph, made of its objects: each list by the numbers of their places */
export function pathDocOf(shared: PathShared): PathDocument {
  const listed = <O extends { id: string }>(letter: Letter): O[] =>
    shared.objects
      .filter(object => object.t === letter)
      .sort((a, b) => a.order - b.order)
      .map(({ id: called, t: _t, order: _order, ...members }) => knownAs<O>({ id: called.slice(2), ...members }));
  return { steps: listed<PathStep>('s'), ways: listed<PathWay>('w'), gravity: listed<PathGravity>('g') };
}

const partsOf = (doc: PathDocument): Array<{ id: string }> => [...doc.steps, ...doc.ways, ...doc.gravity];
/* The graph with an id for every part that has none it can be shared by: one held already by a part before it gets a
   new one, and what names a step by an id it no longer has names it by its new one. */
export function withIds(given: PathDocument): PathDocument {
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
  for (const way of doc.ways) {
    [way.from, way.to] = [now(way.from), now(way.to)];
  }
  for (const one of doc.gravity) {
    one.step = now(one.step);
  }
  return doc;
}
/* whether a graph is to be written once before it is shared: one with a part that has no id it can be shared by */
export function pathNeedsIds(doc: PathDocument): boolean {
  const parts = partsOf(doc);
  return parts.some(one => !ID.test(one.id)) || new Set(parts.map(one => one.id)).size < parts.length;
}

/* The objects of a graph a person changed, keeping the numbers of the parts that kept their places (collaborate's
   ordersOf, which it hands the tool's form). */
export function pathSharedOf(ordersOf: SharingKit['ordersOf'], given: PathDocument, before?: PathShared): PathShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const placed = (t: Letter, list: ReadonlyArray<{ id: string }>): PathObject[] => {
    const ids = list.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    return list.map((one, at) => knownAs<PathObject>({ ...one, id: nth(ids, at), t, order: nth(orders, at) }));
  };
  return { objects: [...placed('s', doc.steps), ...placed('w', doc.ways), ...placed('g', doc.gravity)] };
}

export const isPathDocument = (value: unknown): value is PathDocument =>
  typeof value === 'object' &&
  value !== null &&
  ['steps', 'ways', 'gravity'].every(list => Array.isArray((value as Record<string, unknown>)[list]));
