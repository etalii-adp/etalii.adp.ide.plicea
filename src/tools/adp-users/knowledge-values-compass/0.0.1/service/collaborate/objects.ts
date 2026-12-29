/* A values compass as a shared document (spec 102): each value and comparison an object of its own, known by its id, and
   what the compass asks one object more, so that a change is the objects it adds, changes or takes away, and two people
   who answer two questions at once change two objects. Each value and comparison keeps its place in its list by a
   number (collaborate's order). Two people who answer the same question at once make two comparisons of it, of which
   the last counts, which the compass reports until one is taken away. */
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { CompassComparison, CompassDocument, CompassValue } from '../../document';
import { ID, REFLECT, SCALES, TEXTS, VERDICTS } from '../../disk/values';
import { freeId } from '../../format/operations';
import { fieldsOf, knownAs } from '../../../../../../core/platform/fields';
import { nth } from '../../../../../../core/platform/present';

type Asked = Pick<CompassDocument, 'scale' | 'reflect'>;
/* one part of the compass, its id after the letter of what it is, with the number of its place in its list */
type Placed<T extends string, O> = { id: string; t: T; order: number } & Omit<O, 'id'>;
export type CompassObject = Placed<'v', CompassValue> | Placed<'c', CompassComparison> | Placed<'d', Asked>;
type Letter = CompassObject['t'];
export type CompassShared = Shared<CompassObject>;
/* the id of the object that says what the compass asks */
const ASKED = 'd.asked';

const MOST_TEXT = 100_000;
type Test = (value: unknown) => boolean;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const textOrNone: Test = value => value === undefined || text(value);
const id: Test = value => typeof value === 'string' && ID.test(value);
const among =
  (words: readonly unknown[]): Test =>
  value =>
    words.includes(value);
const count: Test = value =>
  typeof value === 'number' && Number.isInteger(value) && value >= REFLECT.least && value <= REFLECT.most;

/* the members of each part beside its id, its letter and its order, in the order they are written, and what each is */
const MEMBERS: Readonly<Record<Letter, Readonly<Record<string, Test>>>> = {
  v: { name: text, ...Object.fromEntries(TEXTS.map(one => [one, textOrNone])) },
  c: { from: id, to: id, by: among(VERDICTS), because: textOrNone },
  d: { scale: among(SCALES), reflect: count },
};
const LETTERS: readonly Letter[] = ['v', 'c', 'd'];

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfCompass(object: CompassObject): string {
  const line: Record<string, unknown> = {};
  for (const key of ['id', 't', 'order', ...Object.keys(MEMBERS[object.t])]) {
    const value = fieldsOf(object)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one a values compass can hold */
export function compassOfLine(line: string): CompassObject | undefined {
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
  if ((letter === 'd' && called !== ASKED) || typeof order !== 'number' || !Number.isFinite(order)) {
    return undefined;
  }
  const tests = MEMBERS[letter];
  const known = Object.keys(members).every(key => Object.hasOwn(tests, key));
  return known && Object.entries(tests).every(([key, test]) => test(members[key]))
    ? (value as CompassObject)
    : undefined;
}
export const COMPASS_LINES: Lines<CompassObject> = { lineOf: lineOfCompass, objectOf: compassOfLine };

/* the compass, made of its objects: each list by the numbers of their places */
export function compassDocOf(shared: CompassShared): CompassDocument {
  const listed = <O extends { id: string }>(letter: Letter): O[] =>
    shared.objects
      .filter(object => object.t === letter)
      .sort((a, b) => a.order - b.order)
      .map(({ id: called, t: _t, order: _order, ...members }) => knownAs<O>({ id: called.slice(2), ...members }));
  const asked = shared.objects.find(object => object.t === 'd');
  return {
    scale: asked?.scale ?? 'choice',
    reflect: asked?.reflect ?? REFLECT.usual,
    values: listed<CompassValue>('v'),
    comparisons: listed<CompassComparison>('c'),
  };
}

/* The compass with an id for every part that has none it can be shared by: one held already by a part before it gets a
   new one, and what names a value by an id it no longer has names it by its new one. */
export function withIds(given: CompassDocument): CompassDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const part of [...doc.values, ...doc.comparisons]) {
    if (!ID.test(part.id) || taken.has(part.id)) {
      const fresh = freeId(doc);
      if (part.id && !renamed.has(part.id) && !taken.has(part.id)) {
        renamed.set(part.id, fresh);
      }
      part.id = fresh;
    }
    taken.add(part.id);
  }
  for (const one of doc.comparisons) {
    [one.from, one.to] = [renamed.get(one.from) ?? one.from, renamed.get(one.to) ?? one.to];
  }
  return doc;
}
/* whether a compass is to be written once before it is shared: one with a part that has no id it can be shared by */
export function compassNeedsIds(doc: CompassDocument): boolean {
  const ids = [...doc.values, ...doc.comparisons].map(one => one.id);
  return ids.some(one => !ID.test(one)) || new Set(ids).size < ids.length;
}

/* The objects of a compass a person changed, keeping the numbers of the parts that kept their places (collaborate's
   ordersOf, which it hands the tool's form). */
export function compassSharedOf(
  ordersOf: SharingKit['ordersOf'],
  given: CompassDocument,
  before?: CompassShared,
): CompassShared {
  const doc = withIds(given);
  const was = new Map((before?.objects ?? []).map(object => [object.id, object.order] as const));
  const placed = (t: 'v' | 'c', list: ReadonlyArray<{ id: string }>): CompassObject[] => {
    const ids = list.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    return list.map((one, at) => knownAs<CompassObject>({ ...one, id: nth(ids, at), t, order: nth(orders, at) }));
  };
  return {
    objects: [
      { id: ASKED, t: 'd', order: 0, scale: doc.scale, reflect: doc.reflect },
      ...placed('v', doc.values),
      ...placed('c', doc.comparisons),
    ],
  };
}

export const isCompassDocument = (value: unknown): value is CompassDocument =>
  typeof value === 'object' &&
  value !== null &&
  ['values', 'comparisons'].every(list => Array.isArray(fieldsOf(value)[list])) &&
  Object.entries(MEMBERS.d).every(([key, test]) => test(fieldsOf(value)[key]));
