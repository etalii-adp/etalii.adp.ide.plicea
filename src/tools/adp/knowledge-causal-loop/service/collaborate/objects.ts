/* A causal loop diagram as a shared document (spec 102, applied to the causal loop diagram): its variables, its loops
   and its links, each an object of its own, so that a change is the objects it adds, changes or takes away, and two
   participants that change two variables at once change two objects. A variable and a loop keep their id in the file
   (`id`), which is how they are known again in the document a person changed; a link is known by the variables it
   joins, so its id is theirs, and its file names them by their place in the list, as the tool's document does. The
   order of the variables is the order of their objects, which every participant keeps alike: a new one comes last.
   Nothing here draws. */
import type { Lines, Shared } from '../../../../../core/storage/collaborate/patch';

/* a variable, a link and a loop as the file holds them, as the causal loop diagram's own tool has them */
export interface LoopsVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string;
}
export interface LoopsLink {
  from: number;
  to: number;
  sign: '+' | '-';
  delay?: boolean;
  flipped?: boolean;
}
export interface LoopsLoop {
  id?: string;
  name: string;
  type: 'R' | 'B';
  x: number;
  y: number;
  members?: string[];
}
export interface LoopsDocument {
  variables: LoopsVariable[];
  links: LoopsLink[];
  loops: LoopsLoop[];
}

/* the objects of a shared causal loop diagram: a variable (v), a link between two variables (l) and a loop (o), whose
   type is called loop here, as Undo leaves a member called type alone */
export type LoopsObject =
  | { id: string; t: 'v'; name: string; x: number; y: number; link?: string }
  | { id: string; t: 'l'; from: string; to: string; sign: '+' | '-'; delay?: true; flipped?: true }
  | { id: string; t: 'o'; name: string; loop: 'R' | 'B'; x: number; y: number; members?: string[] };
export type LoopsShared = Shared<LoopsObject>;

/* an id a variable or a loop may have: what an id of the protocol may be, of letters, digits, - and _, short enough
   that the id of a link, which joins two, is one too */
const ID = /^[A-Za-z0-9_-]{1,31}$/;
const ID_LENGTH = 12;
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
/* a new id of a variable or a loop, at random */
export const newLoopsId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(ID_LENGTH))].map(byte => DIGITS[byte % DIGITS.length]).join('');
/* the id of the link from one variable to another */
export const linkId = (from: string, to: string): string => `${from}.${to}`;

const MOST_TEXT = 100_000;
/* the most variables a loop runs through */
const MOST_MEMBERS = 1000;
const KEYS = {
  v: new Set(['id', 't', 'name', 'x', 'y', 'link']),
  l: new Set(['id', 't', 'from', 'to', 'sign', 'delay', 'flipped']),
  o: new Set(['id', 't', 'name', 'loop', 'x', 'y', 'members']),
} as const;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/* an object as one line: its members in one order, so that the same object is the same line */
export function lineOfLoops(object: LoopsObject): string {
  switch (object.t) {
    case 'v':
      return JSON.stringify({
        id: object.id,
        t: 'v',
        name: object.name,
        x: object.x,
        y: object.y,
        ...(object.link !== undefined ? { link: object.link } : {}),
      });
    case 'l':
      return JSON.stringify({
        id: object.id,
        t: 'l',
        from: object.from,
        to: object.to,
        sign: object.sign,
        ...(object.delay ? { delay: true } : {}),
        ...(object.flipped ? { flipped: true } : {}),
      });
    case 'o':
      return JSON.stringify({
        id: object.id,
        t: 'o',
        name: object.name,
        loop: object.loop,
        x: object.x,
        y: object.y,
        ...(object.members ? { members: object.members } : {}),
      });
  }
}
/* the object a line holds, where it is one a causal loop diagram can hold */
export function loopsOfLine(line: string): LoopsObject | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'v' && t !== 'l' && t !== 'o') return undefined;
  if (Object.keys(object).some(key => !KEYS[t].has(key))) return undefined;
  if (typeof object.id !== 'string') return undefined;
  if (t === 'l') {
    if (typeof object.from !== 'string' || !ID.test(object.from)) return undefined;
    if (typeof object.to !== 'string' || !ID.test(object.to) || object.to === object.from) return undefined;
    if (object.id !== linkId(object.from, object.to)) return undefined;
    if (object.sign !== '+' && object.sign !== '-') return undefined;
    if (object.delay !== undefined && object.delay !== true) return undefined;
    if (object.flipped !== undefined && object.flipped !== true) return undefined;
    return object as unknown as LoopsObject;
  }
  if (!ID.test(object.id) || !isText(object.name) || !isNumber(object.x) || !isNumber(object.y)) return undefined;
  if (t === 'v')
    return object.link === undefined || isText(object.link) ? (object as unknown as LoopsObject) : undefined;
  if (object.loop !== 'R' && object.loop !== 'B') return undefined;
  const members = object.members;
  if (
    members !== undefined &&
    !(
      Array.isArray(members) &&
      members.length <= MOST_MEMBERS &&
      members.every(member => typeof member === 'string' && ID.test(member))
    )
  )
    return undefined;
  return object as unknown as LoopsObject;
}

/* The objects that are in the diagram: a link whose variable another took away while it was added is in it no more,
   at the host and at every guest alike. */
export function settledLoops(document: LoopsShared): LoopsShared {
  const variables = new Set(document.objects.filter(object => object.t === 'v').map(object => object.id));
  const objects = document.objects.filter(
    object => object.t !== 'l' || (variables.has(object.from) && variables.has(object.to)),
  );
  return objects.length === document.objects.length ? document : { ...document, objects };
}

export const LOOPS_LINES: Lines<LoopsObject> = {
  lineOf: lineOfLoops,
  objectOf: loopsOfLine,
  settled: settledLoops,
};

/* ---- the document, from the objects and back ---------------------------------------------------------------- */

/* the document of a causal loop diagram, made of its objects: the variables and loops in the order of their objects,
   and each link naming its variables by their place */
export function loopsDocOf(shared: LoopsShared): LoopsDocument {
  const variables = shared.objects.filter(object => object.t === 'v');
  const place = new Map(variables.map((variable, at) => [variable.id, at]));
  return {
    variables: variables.map(variable => ({
      id: variable.id,
      name: variable.name,
      x: variable.x,
      y: variable.y,
      ...(variable.link !== undefined ? { link: variable.link } : {}),
    })),
    links: shared.objects.flatMap(object =>
      object.t === 'l' && place.has(object.from) && place.has(object.to)
        ? [
            {
              from: place.get(object.from)!,
              to: place.get(object.to)!,
              sign: object.sign,
              ...(object.delay ? { delay: true } : {}),
              ...(object.flipped ? { flipped: true } : {}),
            },
          ]
        : [],
    ),
    loops: shared.objects.flatMap(object =>
      object.t === 'o'
        ? [
            {
              id: object.id,
              name: object.name,
              type: object.loop,
              x: object.x,
              y: object.y,
              ...(object.members ? { members: [...object.members] } : {}),
            },
          ]
        : [],
    ),
  };
}

/* The objects of a document a person changed, keeping the ids they had before. A variable or a loop without an id, as
   one a person typed into the text, gets one: the id of one that was there before with the same name and is gone
   otherwise, or a new one; one whose id another has already gets a new one. A link between two variables that another
   link joins already, or one that names a variable that is not there, is left out. */
export function loopsSharedOf(doc: LoopsDocument, before?: LoopsShared): LoopsShared {
  const taken = new Set<string>();
  const named = new Set([...doc.variables, ...doc.loops].flatMap(one => (one.id ? [one.id] : [])));
  const unclaimed = (before?.objects ?? []).filter(object => object.t !== 'l' && !named.has(object.id)) as Exclude<
    LoopsObject,
    { t: 'l' }
  >[];
  const was = new Set((before?.objects ?? []).map(object => object.id));
  const idOf = (one: { id?: string; name: string }, t: 'v' | 'o'): string => {
    if (one.id && ID.test(one.id) && !taken.has(one.id)) return one.id;
    const same = unclaimed.findIndex(object => object.t === t && object.name === one.name && !taken.has(object.id));
    if (same >= 0) return unclaimed.splice(same, 1)[0].id;
    let id = newLoopsId();
    while (taken.has(id) || was.has(id)) id = newLoopsId();
    return id;
  };
  const objects: LoopsObject[] = [];
  const ids = doc.variables.map(variable => {
    const id = idOf(variable, 'v');
    taken.add(id);
    objects.push({
      id,
      t: 'v',
      name: variable.name,
      x: variable.x,
      y: variable.y,
      ...(variable.link !== undefined ? { link: variable.link } : {}),
    });
    return id;
  });
  const joined = new Set<string>();
  for (const link of doc.links) {
    const [from, to] = [ids[link.from], ids[link.to]];
    if (!from || !to || from === to || joined.has(linkId(from, to))) continue;
    joined.add(linkId(from, to));
    objects.push({
      id: linkId(from, to),
      t: 'l',
      from,
      to,
      sign: link.sign,
      ...(link.delay ? { delay: true } : {}),
      ...(link.flipped ? { flipped: true } : {}),
    });
  }
  for (const loop of doc.loops) {
    const id = idOf(loop, 'o');
    taken.add(id);
    const members = loop.members?.filter(member => ID.test(member)).slice(0, MOST_MEMBERS);
    objects.push({
      id,
      t: 'o',
      name: loop.name,
      loop: loop.type,
      x: loop.x,
      y: loop.y,
      ...(members ? { members } : {}),
    });
  }
  return { objects };
}

/* whether a document has a variable or a loop without an id, or two of one id, which a collaboration gives one before
   it shares it */
export function loopsNeedIds(doc: LoopsDocument): boolean {
  const seen = new Set<string>();
  return [...doc.variables, ...doc.loops].some(one => {
    if (!one.id || !ID.test(one.id) || seen.has(one.id)) return true;
    seen.add(one.id);
    return false;
  });
}
