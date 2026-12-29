/* An SDG evaluation as a shared document (spec 102): the document it is about one object, and each passage, verdict and
   tension, and each target without a connection or with a link, an object of its own, so that a change is the objects it
   adds, changes or takes away, and two people who weigh two targets at once change two objects. Each keeps its place in
   its list by a number (collaborate's order). A verdict on a passage another person took away meanwhile stays, and is
   what the evaluation reports as naming none. */
import { fieldsOf, knownAs } from '../../../../../../core/platform/fields';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { nth } from '../../../../../../core/platform/present';
import type { Lines, Shared, SharingKit } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { SdgDocument, SdgLinkedTarget, SdgNoConnection, SdgPassage, SdgTension, SdgVerdict } from '../../document';
import { DIRECTIONS, ID, MOST_SCORE, SUBSTANCES } from '../../disk/values';

/* one part, its id after the letter of what it is, with the number of its place in its list */
type Placed<T extends string, O> = { id: string; t: T; order: number } & Omit<O, 'id'>;
export type SdgObject =
  | { id: 'd'; t: 'd'; document: string }
  | Placed<'p', SdgPassage>
  | Placed<'v', SdgVerdict>
  | Placed<'x', SdgTension>
  /* a target is known by its number */
  | Placed<'n', Omit<SdgNoConnection, 'target'>>
  | Placed<'l', { link: string }>;
export type SdgShared = Shared<SdgObject>;
type Letter = Exclude<SdgObject['t'], 'd'>;

const MOST_TEXT = 100_000;
type Test = (value: unknown) => boolean;
const text: Test = value => typeof value === 'string' && value.length <= MOST_TEXT;
const id: Test = value => typeof value === 'string' && ID.test(value);
const orNone =
  (test: Test): Test =>
  value =>
    value === undefined || test(value);
const among =
  (choices: readonly unknown[]): Test =>
  value =>
    choices.includes(value);
const only = among([true]);
const page: Test = value => Number.isInteger(value) && (value as number) > 0;
const score: Test = value => Number.isInteger(value) && Math.abs(value as number) <= MOST_SCORE;

/* the members of each part beside its id, its letter and its order, in the order they are written, and what each is */
const MEMBERS: Readonly<Record<Letter, Readonly<Record<string, Test>>>> = {
  p: { name: text, page: orNone(page), quote: text, before: orNone(text), after: orNone(text) },
  v: {
    passage: id,
    target: id,
    direction: among(DIRECTIONS),
    substance: orNone(among(SUBSTANCES)),
    reason: orNone(text),
    missing: orNone(text),
    by: orNone(text),
    proposed: orNone(only),
    accepted: orNone(text),
  },
  x: {
    a: id,
    b: id,
    score,
    reason: orNone(text),
    source: orNone(text),
    by: orNone(text),
    proposed: orNone(only),
    accepted: orNone(text),
  },
  n: { by: orNone(text), proposed: orNone(only) },
  l: { link: id },
};
const LETTERS: readonly Letter[] = ['p', 'v', 'x', 'n', 'l'];

/* an object as one line: its members in one order, so that the same object is the same line */
function lineOf(object: SdgObject): string {
  const keys = object.t === 'd' ? ['document'] : ['order', ...Object.keys(MEMBERS[object.t])];
  const line: Record<string, unknown> = {};
  for (const key of ['id', 't', ...keys]) {
    const value = fieldsOf(object)[key];
    if (value !== undefined) {
      line[key] = value;
    }
  }
  return JSON.stringify(line);
}
/* the object a line holds, where it is one an evaluation can hold */
function objectOf(line: string): SdgObject | undefined {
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
  if (t === 'd') {
    const whole = called === 'd' && order === undefined && Object.keys(members).join() === 'document';
    return whole && text(members.document) ? (value as SdgObject) : undefined;
  }
  const letter = LETTERS.find(one => one === t);
  const named = letter && typeof called === 'string' && called.startsWith(`${letter}.`) && id(called.slice(2));
  if (!named || typeof order !== 'number' || !Number.isFinite(order)) {
    return undefined;
  }
  const tests = MEMBERS[letter];
  const known = Object.keys(members).every(key => Object.hasOwn(tests, key));
  return known && Object.entries(tests).every(([key, test]) => test(members[key])) ? (value as SdgObject) : undefined;
}
export const SDG_LINES: Lines<SdgObject> = { lineOf, objectOf };

/* the evaluation, made of its objects: each list by the numbers of their places */
export function sdgDocOf(shared: SdgShared): SdgDocument {
  const listed = <T extends Letter>(letter: T): Array<Extract<SdgObject, { t: T }> & { named: string }> =>
    shared.objects
      .filter((object): object is Extract<SdgObject, { t: T }> => object.t === letter)
      .sort((a, b) => (fieldsOf(a).order as number) - (fieldsOf(b).order as number))
      .map(object => ({ ...object, named: (object as { id: string }).id.slice(2) }));
  /* a part as the file has it: its own id, and none of what only the sharing needs */
  const parts = <O extends object>(letter: 'p' | 'v' | 'x'): O[] =>
    listed(letter).map(({ id: _id, t: _t, order: _order, named, ...members }) => knownAs<O>({ id: named, ...members }));
  return {
    document: shared.objects.find(object => object.t === 'd')?.document ?? '',
    passages: parts<SdgPassage>('p'),
    verdicts: parts<SdgVerdict>('v'),
    noConnection: listed('n').map(({ named, by, proposed }) => ({
      target: named,
      ...(by === undefined ? {} : { by }),
      ...(proposed ? { proposed } : {}),
    })),
    linkedTargets: listed('l').map(({ named, link }): SdgLinkedTarget => ({ target: named, id: link })),
    tensions: parts<SdgTension>('x'),
  };
}

/* The evaluation with an id for every part that has none it can be shared by: one that a part before it has gets a new
   one. A verdict goes on naming the first passage with the id it names. */
function withIds(given: SdgDocument): SdgDocument {
  const doc = structuredClone(given);
  const taken = new Set<string>();
  for (const part of [...doc.passages, ...doc.verdicts, ...doc.tensions]) {
    if (!ID.test(part.id) || taken.has(part.id)) {
      part.id = newShortGuid();
    }
    taken.add(part.id);
  }
  return doc;
}
/* whether an evaluation is to be written once before it is shared: one with a part that has no id it can be shared by */
export function sdgNeedsIds(doc: SdgDocument): boolean {
  const ids = [...doc.passages, ...doc.verdicts, ...doc.tensions].map(one => one.id);
  return ids.some(one => !ID.test(one)) || new Set(ids).size < ids.length;
}

/* The objects of an evaluation a person changed, keeping the numbers of the parts that kept their places (collaborate's
   ordersOf, which it hands the tool's form). What does not hold is shared as not there. */
export function sdgSharedOf(ordersOf: SharingKit['ordersOf'], given: SdgDocument, before?: SdgShared): SdgShared {
  const doc = withIds(given);
  const was = new Map(
    (before?.objects ?? []).flatMap(object => (object.t === 'd' ? [] : [[object.id, object.order] as const])),
  );
  const placed = (t: Letter, list: ReadonlyArray<{ id: string }>): SdgObject[] => {
    const known = new Set<string>();
    const once = list.filter(one => known.size < known.add(one.id).size);
    const ids = once.map(one => `${t}.${one.id}`);
    const orders = ordersOf(ids, was);
    return once.map((one, at) => {
      const object: Record<string, unknown> = { ...one, id: nth(ids, at), t, order: nth(orders, at) };
      if (object.proposed === false) {
        delete object.proposed;
      }
      return knownAs<SdgObject>(object);
    });
  };
  return {
    objects: [
      { id: 'd', t: 'd', document: doc.document },
      ...placed('p', doc.passages),
      ...placed('v', doc.verdicts),
      ...placed(
        'n',
        doc.noConnection.map(({ target, ...one }) => ({ ...one, id: target })),
      ),
      ...placed(
        'l',
        doc.linkedTargets.map(one => ({ id: one.target, link: one.id })),
      ),
      ...placed('x', doc.tensions),
    ],
  };
}

export const isSdgDocument = (value: unknown): value is SdgDocument =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as SdgDocument).document === 'string' &&
  ['passages', 'verdicts', 'noConnection', 'linkedTargets', 'tensions'].every(list =>
    Array.isArray((value as Record<string, unknown>)[list]),
  );
