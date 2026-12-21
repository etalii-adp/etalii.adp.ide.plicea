/* A causal loop diagram as a shared document (spec 102, applied to the causal loop diagram): its variables, its loops
   and its links, each an object of its own, so that a change is the objects it adds, changes or takes away, and two
   participants that change two variables at once change two objects. A variable and a loop keep their id in the file
   (`id`), which is how they are known again in the document a person changed; a link is known by the variables it
   joins, so its id is theirs, and its file names them by their place in the list, as the tool's document does. The
   order of the variables is the order of their objects, which every participant keeps alike: a new one comes last.
   Nothing here draws. */
import type { Lines, Shared } from '../../../../../ide/ide-collaboration/0.0.1/public';
import type { Inspection } from '../../document';
import { newShortGuid } from '../../../../../../core/platform/ids';
import { present } from '../../../../../../core/platform/present';

/* a variable, a link and a loop as the file holds them, as the causal loop diagram's own tool has them */
export interface LoopsVariable {
  id?: string;
  name: string;
  x: number;
  y: number;
  link?: string;
  inspect?: Inspection;
  pressure?: number;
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
/* what a scenario overwrites of one variable, as the diagram's own tool has it */
export interface LoopsScenarioValue {
  variable: string;
  pressure?: number;
  impact?: number;
}
/* a variable, an arrow (by the ids of its variables) and a loop a scenario adds, takes away or says otherwise, as
   the diagram's own tool has them */
export interface LoopsScenarioVariable {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  x?: number;
  y?: number;
  link?: string;
  inspect?: Inspection;
}
export interface LoopsScenarioLink {
  from: string;
  to: string;
  added?: true;
  removed?: true;
  sign?: '+' | '-';
  delay?: boolean;
  flipped?: boolean;
}
export interface LoopsScenarioLoop {
  id: string;
  added?: true;
  removed?: true;
  name?: string;
  type?: 'R' | 'B';
  x?: number;
  y?: number;
  members?: string[];
}
/* what a scenario changes of the diagram, beside its values */
interface LoopsScenarioChanges {
  variables?: LoopsScenarioVariable[];
  links?: LoopsScenarioLink[];
  loops?: LoopsScenarioLoop[];
}
/* a scenario of the diagram, as the diagram's own tool has it */
export interface LoopsScenario extends LoopsScenarioChanges {
  id?: string;
  name: string;
  values?: LoopsScenarioValue[];
}
export interface LoopsDocument {
  variables: LoopsVariable[];
  links: LoopsLink[];
  loops: LoopsLoop[];
  scenarios?: LoopsScenario[];
  scenario?: string;
}

/* the objects of a shared causal loop diagram: a variable (v), a link between two variables (l) and a loop (o), whose
   type is called loop here, as Undo leaves a member called type alone, and a scenario of the diagram (s), of which at
   most one is said selected */
export type LoopsObject =
  | {
      id: string;
      t: 'v';
      name: string;
      x: number;
      y: number;
      link?: string;
      inspect?: Inspection;
      pressure?: number;
    }
  | { id: string; t: 'l'; from: string; to: string; sign: '+' | '-'; delay?: true; flipped?: true }
  | { id: string; t: 'o'; name: string; loop: 'R' | 'B'; x: number; y: number; members?: string[] }
  | ({ id: string; t: 's'; name: string; values?: LoopsScenarioValue[]; selected?: true } & LoopsScenarioChanges);
export type LoopsShared = Shared<LoopsObject>;

/* an id a variable or a loop may have: what an id of the protocol may be, of letters, digits, - and _, short enough
   that the id of a link, which joins two, is one too */
const ID = /^[A-Za-z0-9_-]{1,31}$/;
/* a new id of a variable or a loop: a ShortGuid, as every id (src/core/platform/ids.ts) */
export const newLoopsId = newShortGuid;
/* the id of the link from one variable to another */
export const linkId = (from: string, to: string): string => `${from}.${to}`;

const MOST_TEXT = 100_000;
/* the most variables a loop runs through */
const MOST_MEMBERS = 1000;
const INSPECTIONS = new Set(['neutral', 'full', 'empty', 'middle']);
const KEYS = {
  v: new Set(['id', 't', 'name', 'x', 'y', 'link', 'inspect', 'pressure']),
  l: new Set(['id', 't', 'from', 'to', 'sign', 'delay', 'flipped']),
  o: new Set(['id', 't', 'name', 'loop', 'x', 'y', 'members']),
  s: new Set(['id', 't', 'name', 'values', 'variables', 'links', 'loops', 'selected']),
} as const;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= MOST_TEXT;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
/* a value from 0 to 1, as a pressure is */
const isShare = (value: unknown): value is number => isNumber(value) && value >= 0 && value <= 1;
/* the overwrites of a scenario: each of a variable named by its id, a pressure from 0 to 1 and an impact */
const isValues = (value: unknown): value is LoopsScenarioValue[] =>
  Array.isArray(value) &&
  value.every(one => {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) {
      return false;
    }
    const each = one as LoopsScenarioValue;
    return (
      typeof each.variable === 'string' &&
      (each.pressure === undefined || isShare(each.pressure)) &&
      (each.impact === undefined || isNumber(each.impact))
    );
  });

/* a list of objects, each of only the members it may have, each of what it may be */
const isListOf = (
  value: unknown,
  keys: ReadonlySet<string>,
  fits: (one: Record<string, unknown>) => boolean,
): boolean =>
  Array.isArray(value) &&
  value.length <= MOST_MEMBERS &&
  value.every(
    one =>
      typeof one === 'object' &&
      one !== null &&
      !Array.isArray(one) &&
      Object.keys(one).every(key => keys.has(key)) &&
      fits(one as Record<string, unknown>),
  );
const isTrue = (value: unknown): boolean => value === undefined || value === true;
const isMaybe = (value: unknown, is: (value: unknown) => boolean): boolean => value === undefined || is(value);
const isMembers = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= MOST_MEMBERS &&
  value.every(member => typeof member === 'string' && ID.test(member));
/* what a scenario changes of the variables, the arrows and the loops of the diagram */
const isScenarioVariables = (value: unknown): value is LoopsScenarioVariable[] =>
  isListOf(
    value,
    new Set(['id', 'added', 'removed', 'name', 'x', 'y', 'link', 'inspect']),
    one =>
      typeof one.id === 'string' &&
      ID.test(one.id) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.name, isText) &&
      isMaybe(one.x, isNumber) &&
      isMaybe(one.y, isNumber) &&
      isMaybe(one.link, isText) &&
      isMaybe(one.inspect, inspect => typeof inspect === 'string' && INSPECTIONS.has(inspect)),
  );
const isScenarioLinks = (value: unknown): value is LoopsScenarioLink[] =>
  isListOf(
    value,
    new Set(['from', 'to', 'added', 'removed', 'sign', 'delay', 'flipped']),
    one =>
      typeof one.from === 'string' &&
      ID.test(one.from) &&
      typeof one.to === 'string' &&
      ID.test(one.to) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.sign, sign => sign === '+' || sign === '-') &&
      isMaybe(one.delay, delay => typeof delay === 'boolean') &&
      isMaybe(one.flipped, flipped => typeof flipped === 'boolean'),
  );
const isScenarioLoops = (value: unknown): value is LoopsScenarioLoop[] =>
  isListOf(
    value,
    new Set(['id', 'added', 'removed', 'name', 'type', 'x', 'y', 'members']),
    one =>
      typeof one.id === 'string' &&
      ID.test(one.id) &&
      isTrue(one.added) &&
      isTrue(one.removed) &&
      isMaybe(one.name, isText) &&
      isMaybe(one.type, type => type === 'R' || type === 'B') &&
      isMaybe(one.x, isNumber) &&
      isMaybe(one.y, isNumber) &&
      isMaybe(one.members, isMembers),
  );
/* what a scenario changes, each of its members in one order, so that the same change is the same line */
const changesOf = (scenario: LoopsScenarioChanges): LoopsScenarioChanges => ({
  ...(scenario.variables?.length
    ? {
        variables: scenario.variables.map(one => ({
          id: one.id,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.name !== undefined ? { name: one.name } : {}),
          ...(one.x !== undefined ? { x: one.x } : {}),
          ...(one.y !== undefined ? { y: one.y } : {}),
          ...(one.link !== undefined ? { link: one.link } : {}),
          ...(one.inspect !== undefined ? { inspect: one.inspect } : {}),
        })),
      }
    : {}),
  ...(scenario.links?.length
    ? {
        links: scenario.links.map(one => ({
          from: one.from,
          to: one.to,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.sign !== undefined ? { sign: one.sign } : {}),
          ...(one.delay !== undefined ? { delay: one.delay } : {}),
          ...(one.flipped !== undefined ? { flipped: one.flipped } : {}),
        })),
      }
    : {}),
  ...(scenario.loops?.length
    ? {
        loops: scenario.loops.map(one => ({
          id: one.id,
          ...(one.added ? { added: true as const } : {}),
          ...(one.removed ? { removed: true as const } : {}),
          ...(one.name !== undefined ? { name: one.name } : {}),
          ...(one.type !== undefined ? { type: one.type } : {}),
          ...(one.x !== undefined ? { x: one.x } : {}),
          ...(one.y !== undefined ? { y: one.y } : {}),
          ...(one.members ? { members: [...one.members] } : {}),
        })),
      }
    : {}),
});
/* the ids of the variables a scenario adds */
const addedBy = (scenario: LoopsScenarioChanges): string[] =>
  (scenario.variables ?? []).flatMap(one => (one.added ? [one.id] : []));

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
        ...(object.inspect !== undefined ? { inspect: object.inspect } : {}),
        ...(object.pressure !== undefined ? { pressure: object.pressure } : {}),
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
    case 's':
      return JSON.stringify({
        id: object.id,
        t: 's',
        name: object.name,
        ...(object.values?.length
          ? {
              values: object.values.map(one => ({
                variable: one.variable,
                ...(one.pressure !== undefined ? { pressure: one.pressure } : {}),
                ...(one.impact !== undefined ? { impact: one.impact } : {}),
              })),
            }
          : {}),
        ...changesOf(object),
        ...(object.selected ? { selected: true } : {}),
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
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const object = value as Record<string, unknown>;
  const t = object.t;
  if (t !== 'v' && t !== 'l' && t !== 'o' && t !== 's') {
    return undefined;
  }
  if (Object.keys(object).some(key => !KEYS[t].has(key))) {
    return undefined;
  }
  if (typeof object.id !== 'string') {
    return undefined;
  }
  if (t === 'l') {
    if (typeof object.from !== 'string' || !ID.test(object.from)) {
      return undefined;
    }
    if (typeof object.to !== 'string' || !ID.test(object.to) || object.to === object.from) {
      return undefined;
    }
    if (object.id !== linkId(object.from, object.to)) {
      return undefined;
    }
    if (object.sign !== '+' && object.sign !== '-') {
      return undefined;
    }
    if (object.delay !== undefined && object.delay !== true) {
      return undefined;
    }
    if (object.flipped !== undefined && object.flipped !== true) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (t === 's') {
    if (!ID.test(object.id) || !isText(object.name)) {
      return undefined;
    }
    if (object.values !== undefined && !isValues(object.values)) {
      return undefined;
    }
    if (object.variables !== undefined && !isScenarioVariables(object.variables)) {
      return undefined;
    }
    if (object.links !== undefined && !isScenarioLinks(object.links)) {
      return undefined;
    }
    if (object.loops !== undefined && !isScenarioLoops(object.loops)) {
      return undefined;
    }
    if (object.selected !== undefined && object.selected !== true) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (!ID.test(object.id) || !isText(object.name) || !isNumber(object.x) || !isNumber(object.y)) {
    return undefined;
  }
  if (t === 'v') {
    if (object.link !== undefined && !isText(object.link)) {
      return undefined;
    }
    if (object.inspect !== undefined && (typeof object.inspect !== 'string' || !INSPECTIONS.has(object.inspect))) {
      return undefined;
    }
    if (object.pressure !== undefined && !isShare(object.pressure)) {
      return undefined;
    }
    return object as unknown as LoopsObject;
  }
  if (object.loop !== 'R' && object.loop !== 'B') {
    return undefined;
  }
  const members = object.members;
  if (
    members !== undefined &&
    !(
      Array.isArray(members) &&
      members.length <= MOST_MEMBERS &&
      members.every(member => typeof member === 'string' && ID.test(member))
    )
  ) {
    return undefined;
  }
  return object as unknown as LoopsObject;
}

/* The objects that are in the diagram: a link whose variable another took away while it was added is in it no more,
   at the host and at every guest alike; a scenario's overwrite of a variable that is gone goes with it, and only the
   first scenario said selected stays selected. */
export function settledLoops(document: LoopsShared): LoopsShared {
  const variables = new Set(document.objects.filter(object => object.t === 'v').map(object => object.id));
  const kept = document.objects.filter(
    object => object.t !== 'l' || (variables.has(object.from) && variables.has(object.to)),
  );
  let changed = kept.length !== document.objects.length;
  let picked = false;
  const objects = kept.flatMap((object): LoopsObject[] => {
    if (object.t !== 's') {
      return [object];
    }
    const added = new Set(addedBy(object));
    const values = object.values?.filter(one => variables.has(one.variable) || added.has(one.variable));
    const selected = !!object.selected && !picked;
    if (object.selected) {
      picked = true;
    }
    if ((values?.length ?? 0) !== (object.values?.length ?? 0) || selected !== !!object.selected) {
      changed = true;
    }
    return [
      {
        id: object.id,
        t: 's',
        name: object.name,
        ...(values?.length ? { values } : {}),
        ...changesOf(object),
        ...(selected ? { selected: true as const } : {}),
      },
    ];
  });
  return changed ? { ...document, objects } : document;
}

export const LOOPS_LINES: Lines<LoopsObject> = {
  lineOf: lineOfLoops,
  objectOf: loopsOfLine,
  settled: settledLoops,
};

/* ---- the document, from the objects and back ---------------------------------------------------------------- */

/* the document of a causal loop diagram, made of its objects: the variables and loops in the order of their objects,
   each link naming its variables by their place, and the scenarios of which one is said selected */
export function loopsDocOf(shared: LoopsShared): LoopsDocument {
  const variables = shared.objects.filter(object => object.t === 'v');
  const scenarios = shared.objects.filter(object => object.t === 's');
  const place = new Map(variables.map((variable, at) => [variable.id, at]));
  const selected = scenarios.find(object => object.selected);
  return {
    variables: variables.map(variable => ({
      id: variable.id,
      name: variable.name,
      x: variable.x,
      y: variable.y,
      ...(variable.link !== undefined ? { link: variable.link } : {}),
      ...(variable.inspect !== undefined ? { inspect: variable.inspect } : {}),
      ...(variable.pressure !== undefined ? { pressure: variable.pressure } : {}),
    })),
    links: shared.objects.flatMap(object =>
      object.t === 'l' && place.has(object.from) && place.has(object.to)
        ? [
            {
              from: present(place.get(object.from), 'place.get(object.from)'),
              to: present(place.get(object.to), 'place.get(object.to)'),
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
    ...(scenarios.length
      ? {
          scenarios: scenarios.map(object => ({
            id: object.id,
            name: object.name,
            ...(object.values ? { values: object.values.map(one => ({ ...one })) } : {}),
            ...changesOf(object),
          })),
        }
      : {}),
    ...(selected ? { scenario: selected.id } : {}),
  };
}

/* The objects of a document a person changed, keeping the ids they had before. A variable or a loop without an id, as
   one a person typed into the text, gets one: the id of one that was there before with the same name and is gone
   otherwise, or a new one; one whose id another has already gets a new one. A link between two variables that another
   link joins already, or one that names a variable that is not there, is left out. */
export function loopsSharedOf(doc: LoopsDocument, before?: LoopsShared): LoopsShared {
  const taken = new Set<string>();
  const named = new Set(
    [...doc.variables, ...doc.loops, ...(doc.scenarios ?? [])].flatMap(one => (one.id ? [one.id] : [])),
  );
  const unclaimed = (before?.objects ?? []).filter(object => object.t !== 'l' && !named.has(object.id)) as Array<
    Exclude<LoopsObject, { t: 'l' }>
  >;
  const was = new Set((before?.objects ?? []).map(object => object.id));
  const idOf = (one: { id?: string; name: string }, t: 'v' | 'o' | 's'): string => {
    if (one.id && ID.test(one.id) && !taken.has(one.id)) {
      return one.id;
    }
    const same = unclaimed.findIndex(object => object.t === t && object.name === one.name && !taken.has(object.id));
    if (same >= 0) {
      return unclaimed.splice(same, 1)[0].id;
    }
    let id = newLoopsId();
    while (taken.has(id) || was.has(id)) {
      id = newLoopsId();
    }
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
      ...(variable.inspect !== undefined ? { inspect: variable.inspect } : {}),
      ...(variable.pressure !== undefined ? { pressure: variable.pressure } : {}),
    });
    return id;
  });
  const joined = new Set<string>();
  for (const link of doc.links) {
    const [from, to] = [ids[link.from], ids[link.to]];
    if (!from || !to || from === to || joined.has(linkId(from, to))) {
      continue;
    }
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
  /* the scenarios, of which the one that is selected is said selected; an overwrite of a variable that the document
     has no more is left out */
  const held = new Set(ids);
  for (const scenario of doc.scenarios ?? []) {
    const id = idOf(scenario, 's');
    taken.add(id);
    const added = new Set(addedBy(scenario));
    const values = scenario.values
      ?.filter(one => typeof one.variable === 'string' && (held.has(one.variable) || added.has(one.variable)))
      .map(one => ({
        variable: one.variable,
        ...(one.pressure !== undefined && one.pressure >= 0 && one.pressure <= 1 ? { pressure: one.pressure } : {}),
        ...(one.impact !== undefined && Number.isFinite(one.impact) ? { impact: one.impact } : {}),
      }));
    objects.push({
      id,
      t: 's',
      name: scenario.name,
      ...(values?.length ? { values } : {}),
      ...changesOf({
        variables: isScenarioVariables(scenario.variables) ? scenario.variables : undefined,
        links: isScenarioLinks(scenario.links) ? scenario.links : undefined,
        loops: isScenarioLoops(scenario.loops) ? scenario.loops : undefined,
      }),
      ...(scenario.id && scenario.id === doc.scenario ? { selected: true as const } : {}),
    });
  }
  return { objects };
}

/* whether a document has a variable, a loop or a scenario without an id, or two of one id, which a collaboration
   gives one before it shares it */
export function loopsNeedIds(doc: LoopsDocument): boolean {
  const seen = new Set<string>();
  return [...doc.variables, ...doc.loops, ...(doc.scenarios ?? [])].some(one => {
    if (!one.id || !ID.test(one.id) || seen.has(one.id)) {
      return true;
    }
    seen.add(one.id);
    return false;
  });
}
